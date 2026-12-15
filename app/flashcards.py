"""Flashcard decks — a simple persisted store plus LLM generation from the KB.

Decks live in a single JSON file (one small store; no DB needed) guarded by a
process lock. Cards can be created by hand or auto-generated from the knowledge
base. The store path is configurable so it can live on a mounted volume.
"""

import json
import logging
import os
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Any
from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.generation import GenerationFailed, reject_instruction_echo, validated_batches

from langchain_core.messages import HumanMessage
from app.llm import chat_model

from app.api_models import Deck
from app import closures
from app import db
from app import evidence
from app.config import get_settings
from app.workspace import workspace_id
from app.prompt_library import PromptProfile, render_prompt
from app.quiz import _extract_json  # robust JSON parsing shared with quiz gen
from app.retriever import get_retriever
from app.safety import SafetyError

logger = logging.getLogger(__name__)

_lock = threading.Lock()


def _store_path() -> Path:
    settings = get_settings()
    path = Path(settings.flashcards_dir) / "decks.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


class StoreUnavailable(Exception):
    """An existing library could not be read or safely replaced."""


def _load() -> list[dict]:
    try:
        path = _store_path()
        try:
            raw = path.read_text(encoding='utf-8')
        except FileNotFoundError:
            if path.is_symlink():
                raise
            return []
        decks = json.loads(raw)
        if not isinstance(decks, list):
            raise ValueError('Invalid library')
        seen = set()
        for row in decks:
            deck = Deck.model_validate(row, strict=True)
            if not deck.id or deck.id in seen or 'cards' not in row:
                raise ValueError('Invalid deck')
            if len({card.id for card in deck.cards if card.id}) != len(deck.cards):
                raise ValueError('Invalid card identities')
            seen.add(deck.id)
        return decks  # Keep unknown fields across version changes.
    except (OSError, ValueError, RecursionError):
        logger.error('Flashcard library could not be loaded')
        raise StoreUnavailable() from None


def _save(decks: list[dict]) -> None:
    with closures.writing(workspace_id.get()):
        tmp = None
        try:
            path = _store_path()
            with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent,
                                             prefix='.decks-', delete=False) as handle:
                tmp = Path(handle.name)
                json.dump(decks, handle, indent=2, allow_nan=False)
                handle.flush()
                os.fsync(handle.fileno())
            tmp.replace(path)
        except (OSError, ValueError, RecursionError):
            if tmp is not None:
                try:
                    tmp.unlink(missing_ok=True)
                except OSError:
                    logger.error('Temporary library cleanup failed')
            raise StoreUnavailable() from None


def _new_id() -> str:
    return uuid.uuid4().hex[:12]


def _summary(deck: dict) -> dict:
    return {
        "id": deck["id"],
        "name": deck["name"],
        "card_count": len(deck.get("cards", [])),
        "created_at": deck.get("created_at", 0),
    }


# ── CRUD ──────────────────────────────────────────────────────────────────────


def _pg_mutate(deck_id: str, change):
    """Lock one deck row, let `change(deck)` edit it in place, save it. Returns change's result, or None if no such deck."""
    with db.transaction() as conn:
        row = conn.execute('SELECT body FROM app.flashcard_decks WHERE workspace = %s AND id = %s FOR UPDATE',
                           (workspace_id.get(), deck_id)).fetchone()
        if row is None:
            return None
        deck = row['body']
        result = change(deck)
        if result:
            conn.execute('UPDATE app.flashcard_decks SET body = %s::jsonb WHERE workspace = %s AND id = %s',
                         (json.dumps(deck), workspace_id.get(), deck_id))
        return result


def list_decks() -> list[dict]:
    if db.enabled():
        with db.transaction() as conn:
            decks = [r['body'] for r in conn.execute('SELECT body FROM app.flashcard_decks WHERE workspace = %s', (workspace_id.get(),))]
    else:
        with _lock:
            decks = _load()
    return [_summary(d) for d in sorted(decks, key=lambda d: -d.get("created_at", 0))]


def get_deck(deck_id: str) -> dict | None:
    if db.enabled():
        with db.transaction() as conn:
            row = conn.execute('SELECT body FROM app.flashcard_decks WHERE workspace = %s AND id = %s', (workspace_id.get(), deck_id)).fetchone()
        return row['body'] if row else None
    with _lock:
        for d in _load():
            if d["id"] == deck_id:
                return d
    return None


def create_deck(name: str, cards: list[dict] | None = None, *, deck_id: str | None = None) -> dict:
    deck = {
        "id": deck_id or _new_id(),
        "name": name.strip() or "Untitled deck",
        "created_at": time.time(),
        "cards": [
            {
                "id": _new_id(),
                "front": c["front"],
                "back": c["back"],
                **({"citation": c["citation"]} if c.get("citation") else {}),
                "created_at": time.time(),
            }
            for c in (cards or [])
        ],
    }
    if db.enabled():
        with closures.writing(workspace_id.get()) as conn:
            conn.execute('INSERT INTO app.flashcard_decks (workspace, id, body) VALUES (%s, %s, %s::jsonb) '
                         'ON CONFLICT (workspace, id) DO NOTHING',
                         (workspace_id.get(), deck["id"], json.dumps(deck)))
            return conn.execute('SELECT body FROM app.flashcard_decks WHERE workspace=%s AND id=%s',
                                (workspace_id.get(), deck["id"])).fetchone()['body']
    with _lock:
        decks = _load()
        for existing in decks:
            if existing['id'] == deck['id']:
                return existing
        decks.append(deck)
        _save(decks)
    return deck


def delete_deck(deck_id: str) -> bool:
    if db.enabled():
        with db.transaction() as conn:
            return bool(conn.execute('DELETE FROM app.flashcard_decks WHERE workspace = %s AND id = %s', (workspace_id.get(), deck_id)).rowcount)
    with _lock:
        decks = _load()
        remaining = [d for d in decks if d["id"] != deck_id]
        if len(remaining) == len(decks):
            return False
        _save(remaining)
    return True


def add_card(deck_id: str, front: str, back: str) -> dict | None:
    card = {"id": _new_id(), "front": front, "back": back, "created_at": time.time()}
    if db.enabled():
        return _pg_mutate(deck_id, lambda deck: deck.setdefault("cards", []).append(card) or card)
    with _lock:
        decks = _load()
        for d in decks:
            if d["id"] == deck_id:
                d.setdefault("cards", []).append(card)
                _save(decks)
                return card
    return None


def update_card(deck_id: str, card_id: str, front: str, back: str) -> dict | None:
    if db.enabled():
        def change(deck):
            for c in deck.get("cards", []):
                if c["id"] == card_id:
                    c["front"], c["back"] = front, back
                    return c
            return None
        return _pg_mutate(deck_id, change)
    with _lock:
        decks = _load()
        for d in decks:
            if d["id"] == deck_id:
                for c in d.get("cards", []):
                    if c["id"] == card_id:
                        c["front"], c["back"] = front, back
                        _save(decks)
                        return c
    return None


def delete_card(deck_id: str, card_id: str) -> bool:
    if db.enabled():
        def change(deck):
            before = len(deck.get("cards", []))
            deck["cards"] = [c for c in deck.get("cards", []) if c["id"] != card_id]
            return len(deck["cards"]) != before
        return bool(_pg_mutate(deck_id, change))
    with _lock:
        decks = _load()
        for d in decks:
            if d["id"] == deck_id:
                before = len(d.get("cards", []))
                d["cards"] = [c for c in d.get("cards", []) if c["id"] != card_id]
                if len(d["cards"]) != before:
                    _save(decks)
                    return True
    return False


# ── LLM generation from the knowledge base ──────────────────────────────────


class RecallCard(BaseModel):
    quote: str | None = evidence.quote_field()
    model_config = ConfigDict(str_strip_whitespace=True)
    front: str = Field(min_length=1)
    back: str = Field(min_length=1)

    @model_validator(mode='after')
    def original_material(self):
        reject_instruction_echo(self.front, self.back)
        return self


class CardBatch(BaseModel):
    cards: list[RecallCard] = Field(max_length=2)



def generate_cards(
    topic: str, n: int = 10, model: str | None = None, top_k: int = 8,
    profile: 'PromptProfile | None' = None, strict: bool = False, source: str | None = None,
) -> list[dict]:
    """Generate flashcards from KB context. Returns [] if nothing usable."""
    settings = get_settings()
    docs = evidence.retrieve(get_retriever, topic, top_k, source)
    if not docs:
        return []
    from app.quiz import _build_context
    selected = evidence.fitting(docs, _build_context)
    if not selected:
        return []
    material = evidence.passages(selected)
    context = _build_context(selected)
    schema = CardBatch.model_json_schema()
    if strict:
        evidence.require_quote(schema['$defs']['RecallCard'])

    def validate(item):
        if strict:
            item['citation'] = evidence.locate(item['quote'], material)

    llm = chat_model(
        model=model or settings.ollama_model,
        temperature=0.3,
        format=schema,
    )
    def prompt(count, existing, repair, batch_schema, feedback):
        if strict and repair:
            evidence.constrain_repair(batch_schema['$defs']['RecallCard'], material)
        return render_prompt('flashcards', profile=profile, count=count, topic=topic, context=context,
            evidence_mode='documents', schema=batch_schema, repair=repair,
            existing_fronts=[card['front'] for card in existing], validation_feedback=feedback)
    try:
        return validated_batches(llm, prompt, _extract_json, CardBatch, n, 'cards', 'front', validate, schema=schema)
    except Exception as exc:
        if isinstance(exc, SafetyError):
            raise
        if strict:
            raise GenerationFailed() from exc
        logger.warning('Flashcard generation failed', extra={'error_type': type(exc).__name__})
        return []


def generate_deck(
    topic: str, n: int = 10, model: str | None = None, deck_name: str | None = None,
    profile: 'PromptProfile | None' = None, source: str | None = None,
) -> dict:
    """Generate cards from the KB and persist them as a new deck."""
    from app.generation import NoEvidence
    cards = generate_cards(topic, n=n, model=model, profile=profile, strict=True, source=source)
    if not cards:
        raise NoEvidence()
    name = (deck_name or topic).strip() or topic
    return create_deck(name=name, cards=cards)
