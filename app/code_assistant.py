"""Programming assistant — a coding-focused chat with conversation memory.

Unlike the RAG chat and the quiz agent, this assistant does NOT touch the
document knowledge base. It is a pure code companion: a strong system prompt
plus per-thread conversation memory, backed by a local Ollama model.

A module-level MemorySaver keeps conversation threads alive across requests for
as long as the process lives, keyed by thread_id (mirrors app/quiz_agent.py).
"""

import logging
import re
from collections.abc import Iterator

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.language_models import BaseChatModel
from app.llm import chat_model
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import START, MessagesState, StateGraph

from app.config import get_settings
from app.prompt_library import PromptProfile, render_prompt
from app.workspace import scoped_thread
from app.retriever import get_retriever
from app.safety import SafetyError

logger = logging.getLogger(__name__)

# Shared checkpointer — keeps thread history across requests for the process life.
_checkpointer = MemorySaver()

SYSTEM_PROMPT = render_prompt('code_assistant')

_graph = None

# The local model can copy the tail of the system message. The graph emits
# chunks before invoke returns, so check both the stream and the saved turn.
_ECHOES = ('<task_data>', '</task_data>', 'apply the task and output contract above')
_ECHO_PATTERN = re.compile('|'.join(map(re.escape, _ECHOES)), re.ASCII | re.IGNORECASE)
_PREFIXES = frozenset(marker[:i] for marker in _ECHOES for i in range(1, len(marker)))
_MAX_PREFIX = max(map(len, _PREFIXES))
_ERROR = 'Code assistant error. The reply was incomplete. Retry or choose another model.'


def _echo_start(text: str) -> int:
    match = _ECHO_PATTERN.search(text)
    return match.start() if match else -1


def _hold_prefix(text: str) -> int:
    for n in range(min(len(text), _MAX_PREFIX), 0, -1):
        if text[-n:].lower() in _PREFIXES:
            return n
    return 0


def _get_llm(model: str | None = None) -> BaseChatModel:
    settings = get_settings()
    return chat_model(
        model=model or settings.ollama_model,
        temperature=0.2,
    )


def _retrieve_context(query: str, top_k: int | None = None) -> str:
    """Pull relevant chunks from the knowledge base for grounding (best-effort)."""
    try:
        docs = get_retriever(top_k=top_k).invoke(query)
    except Exception:
        logger.exception("KB retrieval failed in code assistant")
        return ""
    if not docs:
        return ""
    return "\n\n---\n\n".join(
        f"[{d.metadata.get('source', 'doc')}] {d.page_content}" for d in docs
    )


def _build_graph():
    """A minimal single-node chat graph with persistent message history.

    The system prompt is prepended on every call; the checkpointer stores the
    running human/assistant turns per thread_id. When `use_kb` is set, relevant
    chunks from the uploaded documents are injected as an ephemeral context
    message (not persisted to memory).
    """
    builder = StateGraph(MessagesState)

    def call_model(state: MessagesState, config) -> dict:
        cfg = config.get("configurable", {})
        llm = _get_llm(cfg.get("model"))
        instructions = render_prompt('code_assistant', profile=cfg.get('profile'))
        if len(state['messages']) > 1:
            instructions += ('\nAnswer the latest user message using the preceding conversation. '
                             'For a recall question give the remembered detail directly. '
                             'Never repeat the system message or learner profile.')
        messages = [SystemMessage(content=instructions)]

        if cfg.get("use_kb"):
            last_human = next(
                (m for m in reversed(state["messages"]) if m.type == "human"), None
            )
            if last_human:
                context = _retrieve_context(last_human.content, cfg.get("top_k"))
                if context:
                    messages.append(
                        SystemMessage(
                            content=(
                                "Relevant excerpts from the user's uploaded documents:\n\n"
                                f"{context}\n\n"
                                "Use these when they help answer the question. If they "
                                "are not relevant, answer from your own knowledge."
                            )
                        )
                    )

        messages.extend(state["messages"])
        response = llm.invoke(messages)
        if not isinstance(response.content, str) or _echo_start(response.content) >= 0:
            raise ValueError('Invalid code reply')
        return {"messages": [response]}

    builder.add_node("call_model", call_model)
    builder.add_edge(START, "call_model")
    return builder.compile(checkpointer=_checkpointer)


def get_graph():
    global _graph
    if _graph is None:
        _graph = _build_graph()
    return _graph


def invoke_code_assistant(
    message: str,
    thread_id: str = "default",
    model: str | None = None,
    use_kb: bool = False,
    profile: PromptProfile | None = None,
) -> str:
    """Return the assistant's full response for one message (non-streaming)."""
    graph = get_graph()
    try:
        result = graph.invoke(
            {"messages": [HumanMessage(content=message)]},
            config={"configurable": {"thread_id": scoped_thread(thread_id), "model": model, "use_kb": use_kb,
                                     "profile": profile.model_dump() if profile else {}}},
        )
        messages = result.get("messages", [])
        return messages[-1].content if messages else "No response."
    except Exception as exc:
        logger.exception("Code assistant invocation failed")
        if isinstance(exc, SafetyError):
            return str(exc)
        return _ERROR


def stream_code_assistant(
    message: str,
    thread_id: str = "default",
    model: str | None = None,
    use_kb: bool = False,
    profile: PromptProfile | None = None,
) -> Iterator[tuple[str, object]]:
    """Stream the assistant's response token-by-token.

    Yields ("token", str) for each delta. Errors surface as ("error", str).
    Conversation memory is persisted by the graph checkpointer. When `use_kb`
    is set, responses are grounded in the uploaded documents.
    """
    graph = get_graph()
    try:
        pending = ''
        for msg_chunk, _metadata in graph.stream(
            {"messages": [HumanMessage(content=message)]},
            config={"configurable": {"thread_id": scoped_thread(thread_id), "model": model, "use_kb": use_kb,
                                     "profile": profile.model_dump() if profile else {}}},
            stream_mode="messages",
        ):
            token = getattr(msg_chunk, "content", "")
            if not token:
                continue
            pending += token
            start = _echo_start(pending)
            if start >= 0:
                if start:
                    yield ("token", pending[:start])
                yield ("error", _ERROR)
                return
            safe = len(pending) - _hold_prefix(pending)
            if safe:
                yield ("token", pending[:safe])
                pending = pending[safe:]
        if pending:
            yield ("token", pending)
    except Exception as exc:
        logger.exception("Code assistant stream failed")
        if isinstance(exc, SafetyError):
            raise
        yield ("error", _ERROR)
