"""Shared fixtures for the paid LLM eval suite.

Evals require a running Ollama with the default chat + embedding models pulled, or
INFERENCE_BACKEND=gateway with a reachable gateway (EVAL_MODELS picks the aliases, in
preference order, default open-default,open-fast,open-reasoning). When the backend is
unreachable, every eval is skipped (not failed) so the gate-test lane stays green on
machines without a model server.
"""

from collections import Counter
import os

from evals.release import missing_cases, release_models

import httpx
import pytest

from app.config import get_base_settings, get_settings

try:
    RELEASE_MODELS = release_models()
except ValueError as exc:
    raise pytest.UsageError(str(exc)) from exc

# Preference order for the chat model an eval will use. The first one that is
# actually installed wins, so evals run against whatever is pulled.
_PREFERRED = ["qwen2.5:7b", "llama3.1:8b", "mistral", "gemma2:9b"]
_GATEWAY_PREFERRED = [m for m in os.environ.get("EVAL_MODELS", "open-default,open-fast,open-reasoning").split(",") if m]


def _gateway() -> bool:
    return get_settings().inference_backend == "gateway"


def _installed_models() -> set[str]:
    settings = get_settings()
    if _gateway():
        from app.gateway_models import all_ids
        return all_ids()
    try:
        r = httpx.get(f"{settings.ollama_base_url}/api/tags", timeout=3)
        r.raise_for_status()
        return {m["name"] for m in r.json().get("models", [])}
    except Exception:
        return set()


def _pick_chat_model(names: set[str]) -> str | None:
    chat = [n for n in names if "embed" not in n]
    for pref in (_GATEWAY_PREFERRED if _gateway() else _PREFERRED):
        for n in chat:
            if n.startswith(pref):
                return n
    return chat[0] if chat else None


@pytest.fixture(scope="session", params=RELEASE_MODELS or (None,))
def chat_model(request) -> str:
    """An installed, non-embedding chat model to drive evals with."""
    model = request.param or _pick_chat_model(_installed_models())
    assert model, "no installed chat model"
    return model


@pytest.fixture(scope="session", autouse=True)
def disposable_workspace(tmp_path_factory):
    settings = get_base_settings()
    if settings.storage_backend != 'files' or settings.billing_enabled or settings.auth_mode != 'tokens':
        pytest.fail('Evals require isolated files storage, token mode and disabled app billing.')
    temp = tmp_path_factory.mktemp('synthetic-evals')
    with pytest.MonkeyPatch.context() as patch:
        for field in ('chroma_persist_dir', 'coach_db', 'jobs_dir', 'profiles_dir', 'usage_db', 'flashcards_dir'):
            patch.setattr(settings, field, str(temp / field))
        patch.setattr(settings, 'embedded_worker', False)
        yield


@pytest.fixture(scope="session", autouse=True)
def require_ollama(disposable_workspace):
    names = _installed_models()
    has_embed = (get_settings().embedding_alias in names) if _gateway() else any("embed" in n for n in names)
    has_chat = _pick_chat_model(names) is not None
    required = RELEASE_MODELS
    if required:
        from app.analysis import get_installed_models
        settings = get_settings()
        embedding = settings.ollama_embedding_model
        if not _gateway():
            has_embed = bool({embedding, embedding + ':latest'} & names)
        if set(required) - get_installed_models() or not has_embed:
            pytest.fail('Required release chat models or configured embedding model unavailable.')
    if not (has_embed and has_chat):
        pytest.skip(
            "Ollama not ready: need an embedding model + a chat model pulled.",
            allow_module_level=False,
        )


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    if RELEASE_MODELS and report.when == 'call' and report.passed and not hasattr(report, 'wasxfail'):
        params = getattr(getattr(item, "callspec", None), "params", {})
        model = params.get('model', params.get('chat_model'))
        _passed[model, item.originalname] += 1


_passed = Counter()


def pytest_sessionfinish(session, exitstatus):
    models = RELEASE_MODELS
    if models and not exitstatus:
        missing = missing_cases(models, _passed)
        if missing:
            session.exitstatus = pytest.ExitCode.TESTS_FAILED
            reporter = session.config.pluginmanager.get_plugin('terminalreporter')
            if reporter:
                reporter.write_line(f'Missing required release passes: {missing}', red=True)
