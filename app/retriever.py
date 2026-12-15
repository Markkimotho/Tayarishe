"""Filter vector neighbours using terms from the learner's question."""
import re

from langchain_core.runnables import RunnableLambda

from app.config import get_settings
from app.diagnostics import RETRIEVAL_FAILURES
from app.vectorstore import get_vectorstore

_STOP = set('a an the is are was were of to for in on and or with from about me my what which how explain describe generate create make quiz questions question exam test practice main topics knowledge material please'.split())
# Normalize spelling variants before tokenization. Keep technical punctuation
# intact so that C#, C++, and O(n) cannot collapse into the same tokens.
_TOPICS = {
    'ai': r'ai|artificial\s+intelligence',
    'ml': r'ml|machine\s+learning',
    'c++': r'c\+\+(?:\d{2})?|c\s+plus\s+plus|cpp',
    'c#': r'c#|c\s*sharp',
    'go': r'go|golang',
    'o(n)': r'o\s*\(\s*n\s*\)|linear\s+time',
    'sql': r'sql|structured\s+query\s+language',
}
_PATTERNS = {name: re.compile(r'(?<!\w)(?:' + pattern + r')(?!\w)', re.I)
             for name, pattern in _TOPICS.items()}
_INITIALS = re.compile(r'\b(?:(?:ai|ml)\s+initials|initials(?:\s+are|\s*:)?\s+(?:ai|ml))\b', re.I)
_GO_CONTEXT = re.compile(r'\b(golang|goroutines?|channels?|interfaces?|packages?|func|programming|compiler|concurrency|language)\b', re.I)


def technical_topics(text, *, query=False):
    if not query:
        # Remove only the explicit attribution. A later subject mention in the
        # same passage must still match, including a spelled-out expansion.
        text = _INITIALS.sub(' ', text)
    found = {term for term, pattern in _PATTERNS.items() if pattern.search(text)}
    if 'go' in found and not _GO_CONTEXT.search(text):
        # Lowercase "go" in ordinary prose is a verb. Keep standalone searches.
        if (re.search(r'\bgo\s+(?:to|for|out|home|back|away|outside|shopping)\b', text, re.I)
                or not re.search(r'\b(?:Go|GO)\b', text) and not (query and text.strip().lower() == 'go')):
            found.remove('go')
    if 'ml' in found and not query:
        without_measures = re.sub(r'\b\d+(?:\.\d+)?\s*ml\b', '', text, flags=re.I)
        if not _PATTERNS['ml'].search(without_measures):
            found.remove('ml')
    if 'c#' in found and not query and re.search(r'\b(?:chord|piano|music|minor|major|scale|semitone)\b', text, re.I):
        if not re.search(r'(?:\.net|\b(?:compiler|async|programming|class|linq|runtime)\b)', text, re.I):
            found.remove('c#')
    return found


def _words(text):
    tokens = re.findall(r'(?<!\w)(?:[a-z]+\d+|[^\W\d_]+)(?!\w)', text.casefold())
    return {word.removesuffix('s') for word in tokens if word not in _STOP and
            (len(word) >= 3 or word in {'ui', 'ux', 'os', 'db', 'js', 'ip'})}


def relevant_documents(query, docs):
    """A generic overlap such as 'programming' cannot replace an explicit topic."""
    topics = technical_topics(query, query=True)
    if topics:
        return [d for d in docs if topics & technical_topics(d.page_content)]
    terms = _words(query)
    return [doc for doc in docs if terms & _words(doc.page_content)]


def get_retriever(top_k: int | None = None, *, inventory: bool = False, source: str | None = None):
    k = top_k if top_k is not None else get_settings().top_k
    try:
        store = get_vectorstore()
        filters = {"filter": {"source": source}} if source is not None else {}
        retriever = store.as_retriever(search_type="similarity", search_kwargs={"k": k, **filters})
        if inventory:
            return retriever

        def retrieve(query):
            try:
                # Embedders can tie the symbols in C# and C++. Filter before
                # cutting the result to k, without an extra embedding request.
                if technical_topics(query, query=True):
                    candidates = store.similarity_search(query, k=max(k, 64), **filters)
                else:
                    candidates = retriever.invoke(query)
                if source is not None:
                    candidates = [d for d in candidates if d.metadata.get('source') == source]
                return relevant_documents(query, candidates)[:k]
            except Exception:
                RETRIEVAL_FAILURES.inc()
                raise
        return RunnableLambda(retrieve)
    except Exception:
        RETRIEVAL_FAILURES.inc()
        raise
