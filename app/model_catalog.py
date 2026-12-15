"""One catalogue for all UI surfaces. Unknown capabilities stay unknown."""
from decimal import Decimal, DecimalException, ROUND_CEILING

import httpx
from fastapi import HTTPException

from app.analysis import get_installed_models
from app.billing_client import BillingUnavailable, get_client
from app.config import SUPPORTED_MODELS, get_settings
from app.model_profiles import ADVANCED, profile_for


TYPICAL_TOKENS = (2500, 600)
# Gateway routes can change providers. The local reference is a comparison only.
GATEWAY_NOTES = {
    'open-default': ('Everyday study, quizzes and recap.', 'qwen2.5:7b'),
    'open-fast': ('Quick answers, flashcards and short drills.', 'qwen3:14b'),
    'open-reasoning': ('Multi-step reasoning, proofs and technical interviews.', 'qwen3:235b'),
    'premium-claude': ('Detailed critiques, writing and design trade-offs.', 'llama3.3:70b'),
    'premium-gpt': ('Complex coding tasks, debugging and multi-part problems.', 'gpt-oss:120b'),
    'premium-grok': ('Exploring alternative explanations and challenging assumptions.', 'deepseek-r1:70b'),
}


def _quotes(aliases: set[str]) -> dict[str, dict]:
    """Only expose learner credits, with the same per-call rounding as billing.charge_micros."""
    if not aliases:
        return {}
    try:
        snapshot = get_client().prices()
        rows = snapshot['prices']
        if not isinstance(rows, list):
            return {}
    except (BillingUnavailable, ValueError, KeyError, TypeError):
        return {}
    quotes = {}
    for row in rows:
        try:
            alias = row['alias']
            if alias not in aliases:
                continue
            rates = [Decimal(row[k]) for k in ('input_per_m', 'output_per_m', 'cache_read_per_m', 'multiplier')]
            if any(not v.is_finite() or v < 0 for v in rates) or rates[-1] < 1:
                continue
            # One credit is 1,000 micros. Micros/token equals credits/1,000 tokens.
            prompt, output, cached = [v * rates[-1] for v in rates[:3]]
            tokens_in, tokens_out = TYPICAL_TOKENS
            micros = (prompt * tokens_in + output * tokens_out).to_integral_value(rounding=ROUND_CEILING)
            quotes[alias] = dict(status='metered', input_per_k=str(prompt), output_per_k=str(output),
                                 cached_per_k=str(cached), example_credits=str(micros / 1000),
                                 input_tokens=tokens_in, output_tokens=tokens_out)
        except (KeyError, TypeError, ValueError, DecimalException):
            continue
    return quotes


def _gateway_catalogue(installed: set[str]) -> list[dict]:
    from app.gateway_models import ordered, tier_of
    billed = get_settings().billing_enabled
    quotes = _quotes(installed) if billed else {}
    result = []
    for alias in ordered(installed):
        use, reference = GATEWAY_NOTES.get(alias, ('General study. Check suitability for your task.', None))
        profile = profile_for(reference) if reference else None
        result.append(dict(id=alias, installed=True, availability='installed', recommended_use=use, tools=None,
                           structured_output=None, resources='Internet connection required. No local GPU or download.',
                           tier=tier_of(alias), pullable=False,
                           cost=quotes.get(alias, dict(status='unavailable' if billed else 'unmetered')),
                           local_reference=profile.requirements(reference) if profile else None))
    return result


def catalogue(installed: set[str], supported: list[str] | None = None) -> list[dict]:
    settings = get_settings()
    if settings.inference_backend == 'gateway':
        return _gateway_catalogue(installed)
    recommendations = [
        *(supported if supported is not None else SUPPORTED_MODELS),
        settings.glm_model, settings.deepseek_model, *ADVANCED, *settings.extra_models,
    ]
    result = []
    for name in dict.fromkeys([*recommendations, *sorted(installed)]):
        profile = profile_for(name)
        use = profile.use if profile else 'General study. Check suitability for your task.'
        present = name in installed or (":" not in name and f"{name}:latest" in installed)
        result.append(dict(id=name, installed=present,
                           availability="installed" if present else ('unknown' if name in settings.extra_models else 'downloadable'),
                           recommended_use=use, tools=True if name in ('qwen2.5:7b', 'llama3.1:8b') else None,
                           structured_output=None, resources='Ollama on your own computer or server.',
                           cost=dict(status='local'), local_reference=profile.requirements(name) if profile else None,
                           tier=None, pullable=True))
    return result


def require_model(model: str | None) -> str:
    settings = get_settings()
    name = model or settings.ollama_model
    installed = get_installed_models()
    if settings.inference_backend == 'gateway':
        if name not in installed:
            from app.gateway_models import ordered
            raise HTTPException(409, detail=f"Model '{name}' is not available. "
                                f"Choose one of: {', '.join(ordered(installed)) or 'none right now'}.")
        return name
    if name not in installed and not (":" not in name and f"{name}:latest" in installed):
        raise HTTPException(409, detail=f"Model '{name}' is not installed or Ollama is offline. "
                            "Select it in the model picker and choose Pull, then retry.")
    return name


def guard_model(requested: str | None) -> str:
    """The model that moderates text. Gateway mode ignores the caller's choice."""
    settings = get_settings()
    return settings.guard_alias if settings.inference_backend == 'gateway' else require_model(requested)


def supports_vision(model: str) -> bool:
    settings = get_settings()
    if settings.inference_backend == 'gateway':
        return model == settings.vision_alias
    response = httpx.post(f'{settings.ollama_base_url}/api/show', json={'model': model}, timeout=10)
    response.raise_for_status()
    return 'vision' in response.json().get('capabilities', [])
