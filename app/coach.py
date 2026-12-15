"""Persistent local preparation sessions; answers and timers are server-owned."""
import hashlib
import json
import sqlite3
import time
import uuid
from copy import deepcopy
from contextlib import contextmanager
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from langchain_core.messages import HumanMessage
from pydantic import BaseModel, Field, model_validator

from app import db as pgdb
from app import evidence
from app.config import get_settings
from app.session_stores import PgSessions, SqliteSessions, open_postgres, open_sqlite, personal_workspace, sqlite_sessions
from app.workspace import workspace_id
from app.metering import current_meter
from app.model_catalog import require_model
from app.quiz import _build_context, _extract_json, _get_llm, validate_answer
from app.retriever import get_retriever
from app.prompt_library import PROMPT_VERSION, PromptProfile, render_prompt
from app.generation import GenerationBudget, identity, reject_instruction_echo, validation_feedback
from app.safety import SafetyError
from app.drawing_requirements import normalize_requirement

router = APIRouter(prefix='/api/coach', tags=['Preparation coach'])


class Start(BaseModel):
    start_key: str | None = Field(default=None, pattern=r'^[a-zA-Z0-9_-]{16,80}$')
    source: str | None = Field(default=None, min_length=1, max_length=512)
    profile: PromptProfile = Field(default_factory=PromptProfile)
    learner: str = Field(min_length=1, max_length=100)
    topic: str = Field(min_length=1, max_length=500)
    evidence: Literal['auto', 'notes', 'general'] = 'auto'
    supports_drawing: bool = True
    mode: Literal['recap', 'exam', 'interview', 'review'] = 'recap'
    difficulty: Literal['easy', 'medium', 'hard', 'mixed'] = 'medium'
    n: int = Field(default=5, ge=2, le=20)
    minutes: int = Field(default=0, ge=0, le=180)
    revision_minutes: Literal[5, 10, 20] | None = None
    model: str | None = None
    question_type: Literal['mixed', 'mcq', 'true_false', 'short_answer', 'free_response'] = 'mixed'

    @model_validator(mode='after')
    def validate_revision(self):
        if self.revision_minutes and (self.mode != 'exam' or self.minutes != self.revision_minutes * 4 // 5):
            raise ValueError('A revision exam reserves one fifth of the time for corrections.')
        return self


class Question(BaseModel):
    quote: str | None = evidence.quote_field()
    type: Literal['mcq', 'true_false', 'short_answer', 'free_response']
    question: str = Field(min_length=1)
    drawing_required: bool = False
    drawing_prompt: str = Field(default='', max_length=1000)
    topic: str = Field(min_length=1)
    answer: str = Field(min_length=1)
    options: dict[str, str] = {}
    explanation: str = ''

    @model_validator(mode='after')
    def validate_answer_shape(self):
        reject_instruction_echo(self.question, self.answer, self.topic, self.explanation, self.drawing_prompt,
                                *self.options.values())
        normalize_requirement(self)
        if self.drawing_required and self.type in ('mcq', 'true_false'):
            raise ValueError('Drawing tasks require a written-answer question')
        if self.type != 'mcq' and self.options:
            raise ValueError('Only multiple choice questions can include choices')
        if self.type == 'mcq' and (set(self.options) != set('ABCD') or self.answer not in self.options):
            raise ValueError('MCQ requires four options and a matching answer')
        if not all(x.strip() for x in (self.question, self.topic, self.answer)):
            raise ValueError('Question, topic and answer cannot be blank')
        if self.type in ('mcq', 'true_false') and not self.explanation.strip():
            raise ValueError('Explain the expected answer')
        if self.type == 'mcq':
            choices = {' '.join(v.casefold().split()) for v in self.options.values()}
            if len(choices) != 4 or '' in choices:
                raise ValueError('Use four distinct nonempty options')
        if self.type == 'true_false' and self.answer.lower() not in ('true', 'false'):
            raise ValueError('True/false reference must be True or False')
        return self


class Answer(BaseModel):
    revision: int = Field(default=0, ge=0)
    learner: str = Field(min_length=1, max_length=100)
    answer: str = Field(max_length=20000)
    confidence: int = Field(default=3, ge=1, le=5)
    index: int = Field(ge=0)


class QuestionBatch(BaseModel):
    questions: list[Question] = Field(min_length=1, max_length=2)


def generate_questions(req: Start, model: str, context: str, focus: str, material=None) -> list[dict]:
    """Keep each response within the configured output budget, never accept partial JSON."""
    budget = GenerationBudget()
    questions = []
    schema = QuestionBatch.model_json_schema()
    schema['$defs']['Question']['required'] += ['drawing_required', 'drawing_prompt', 'explanation']
    if req.evidence == 'notes':
        evidence.require_quote(schema['$defs']['Question'])
    if not req.supports_drawing:
        schema['$defs']['Question']['properties']['drawing_required'] = {'type': 'boolean', 'const': False}
    required_type = 'free_response' if req.mode == 'interview' else req.question_type
    if required_type != 'mixed':
        properties = schema['$defs']['Question']['properties']
        properties['type']['enum'] = [required_type]
        if required_type != 'mcq':
            properties['options'] = dict(type='object', additionalProperties=False)
        if required_type == 'mcq':
            properties['answer']['enum'] = list('ABCD')
            properties['options'] = dict(type='object', properties={key: {'type': 'string'} for key in 'ABCD'},
                                         required=list('ABCD'), additionalProperties=False)
    llm = _get_llm(model, response_format=schema)
    while len(questions) < req.n:
        count = min(2, req.n - len(questions))
        batch_schema = deepcopy(schema)
        batch_schema['properties']['questions'].update(minItems=count, maxItems=count)
        feedback = None
        for attempt in range(2):
            try:
                budget.check()
                if attempt and material:
                    evidence.constrain_repair(batch_schema['$defs']['Question'], material)
                prompt = render_prompt('coach_questions', profile=req.profile, topic=focus,
                    response_capabilities='text and diagrams' if req.supports_drawing else 'text only, no drawing tasks',
                    mode=req.mode, difficulty=req.difficulty, question_type=required_type,
                    count=count, context=context, schema=batch_schema, repair=bool(attempt),
                    validation_feedback=feedback,
                    evidence_mode='documents' if context else 'general',
                    already_covered=[q['question'] for q in questions],
                    preferred_types=['mcq', 'short_answer'] if req.mode == 'exam' and required_type == 'mixed' and count == 2 else [])
                response = llm.invoke([HumanMessage(content=prompt)], format=batch_schema)
                if getattr(response, 'response_metadata', {}).get('done_reason') == 'length':
                    raise ValueError('Output limit reached')
                raw = _extract_json(response.content)
                # Some older local runners ignore the wrapper schema but emit a valid array.
                batch = QuestionBatch.model_validate({'questions': raw} if isinstance(raw, list) else raw)
                if len(batch.questions) != count:
                    raise ValueError('Wrong question count')
                existing = {identity(q['question']) for q in questions}
                checked = []
                for q in batch.questions:
                    item = q.model_dump()
                    if material:
                        item['citation'] = evidence.locate(q.quote, material)
                    checked.append(item)
                    if q.drawing_required and not req.supports_drawing:
                        raise ValueError('Use a text-only task. This learner cannot submit a drawing.')
                    if identity(q.question) in existing:
                        raise ValueError('Repeated question')
                    existing.add(identity(q.question))
                    if req.mode == 'interview' and q.type != 'free_response':
                        raise ValueError('Interview requires written questions')
                    if req.mode != 'interview' and req.question_type != 'mixed' and q.type != req.question_type:
                        raise ValueError('Wrong question format')
                questions.extend(checked)
                break
            except (ValueError, TypeError) as exc:
                feedback = validation_feedback(exc)
                if attempt:
                    raise
    return questions


@contextmanager
def connect():
    """A session store for the current workspace: SQLite file (self-hosted) or Postgres (hosted)."""
    if pgdb.enabled():
        with open_postgres(PgSessions) as store:
            yield store
        return
    with open_sqlite(sqlite_sessions, Path(get_settings().coach_db), SqliteSessions) as store:
        yield store


def load(db, session_id: str, learner: str, for_update: bool = False) -> dict:
    session = db.get(session_id, learner, for_update=for_update)
    if session is None:
        raise HTTPException(404, 'Session not found')
    return session


def save(db, session: dict):
    db.put(session)


def _included(session: dict) -> dict:
    # Preserve the original answers and question order for review and undo.
    excluded = set(session.get('disputed', []))
    if not excluded:
        return session
    return dict(session, **{field: [item for i, item in enumerate(session[field]) if i not in excluded]
                            for field in ('questions', 'answers')})


def summary(session: dict) -> dict:
    session = _included(session)
    topics = {}
    for i, question in enumerate(session['questions']):
        entry = topics.setdefault(question.get('topic', session['topic']), {'attempts': 0, 'unanswered': 0,
                                  'score': 0, 'missed': [], 'overconfident': 0})
        if i >= len(session['answers']):
            entry['unanswered'] += 1
            continue
        answer = session['answers'][i]
        entry['attempts'] += 1
        entry['score'] += answer['result']['score']
        entry['overconfident'] += int(answer.get('confidence', 3) >= 4 and answer['result']['score'] < 70)
        entry['missed'].extend(answer['result'].get('key_missed', []))
    breakdown = [dict(topic=topic, attempts=e['attempts'], unanswered=e['unanswered'],
                      overconfident=e['overconfident'], score=round(e['score'] / (e['attempts'] + e['unanswered'])),
                      missed=list(dict.fromkeys(e['missed']))) for topic, e in topics.items()]
    weak = sorted([e for e in breakdown if e['attempts'] and topics[e['topic']]['score'] / e['attempts'] < 70], key=lambda e: e['score'])
    unanswered = len(session['questions']) - len(session['answers'])
    actions = []
    for entry in weak:
        concepts = ', '.join(entry['missed'][:3]) or entry['topic']
        if entry['overconfident']:
            actions.append(f"Recheck {concepts}. You were confident in a missed answer. Explain the correction without notes.")
        else:
            actions.append(f"Review {concepts}, then practise {entry['topic']} again.")
    if session.get('mode') == 'interview' and session['answers']:
        # Give a concrete practice target even when the mean hides an individual gap.
        minimum = min(session['answers'], key=lambda a: a['result']['score'])
        if minimum['result']['score'] < 85 and minimum['result'].get('hint'):
            actions.insert(0, f"Try again on {minimum['topic']}. {minimum['result']['hint']}")
    if unanswered:
        actions.insert(0, f'{unanswered} unanswered. Try a shorter set and review your pacing before increasing difficulty.')
    elif session.get('disputed'):
        actions.append('Try a fresh set to confirm your progress. Disputed questions are excluded.')
    elif not actions and len(session['answers']) >= 3 and all(a['result']['score'] >= 80 for a in session['answers']):
        actions.append('Revisit this topic at a higher difficulty.')
    elif not actions:
        actions.append('Check your reasoning on a new set before increasing difficulty.')
    rubrics = [a['result']['rubric'] for a in session['answers'] if a['result'].get('rubric')]
    dimensions = {k: round(sum(r[k] for r in rubrics) / len(rubrics), 1)
                  for k in ('reasoning', 'accuracy', 'clarity')} if rubrics else None
    return dict(scored=len(session['questions']), missed=sum(a['result']['score'] < 70 for a in session['answers']),
                timed_out=unanswered if session.get('deadline') and not session.get('finished') else 0,
                dimensions=dimensions, graded_written=len(rubrics), attempted=len(session['answers']), unanswered=unanswered, score=round(sum(a['result']['score'] for a in session['answers']) /
                            max(1, len(session['questions']))), topics=breakdown, weak=weak,
                skipped=[dict(question=q['question'], reference=q.get('options', {}).get(q['answer'], q['answer']),
                              explanation=q.get('explanation'), citation=q.get('citation'))
                         for q in session['questions'][len(session['answers']):]],
                next_actions=actions)


def _done(session: dict, now: float) -> bool:
    return bool(session.get('finished') or len(session['answers']) >= len(session['questions'])
                or (not session.get('grading') and session['deadline'] and now >= session['deadline']))


def public(session: dict) -> dict:
    index = len(session['answers'])
    now = time.time()
    claim = session.get('grading')
    done = _done(session, now)
    retry = None
    if claim and now >= claim['until']:
        retry = dict(answer=claim['answer'], confidence=claim['confidence'])
    question = None
    if not done:
        question = {k: v for k, v in session['questions'][index].items()
                    if k not in ('answer', 'explanation', 'quote', 'citation')}
    plan = None
    if session.get('revision_minutes'):
        # Timing is safe to share during an exam. Never include prior outcomes here.
        durations = [max(0, a['seconds']) for a in session['answers']]
        plan = dict(review_seconds=session['revision_minutes'] * 12,
                    average_seconds=round(sum(durations) / len(durations)) if durations else None)
    return dict(id=session['id'], source=session.get('source'), disputed=session.get('disputed', []), revision_plan=plan, topic=session['topic'], subject=session.get('subject', session['topic']), mode=session['mode'],
                model=session['model'], index=index, revision=session.get('revision', 0), server_time=now,
                pending=bool(claim and not retry), retry_grade=retry,
                base_answered=sum(not q.get('probe') for q in session['questions'][:index]),
                planned=session.get('planned', len(session['questions'])), probes=session.get('probes', 0), total=len(session['questions']),
                deadline=session['deadline'], question=question, done=done, notice=session.get('notice'),
                grounding=session['grounding'], sources=session['sources'],
                answers=session['answers'] if done or session['mode'] != 'exam' else [], summary=summary(session) if done else None)


def _recent(db, learner):
    # An expiry read must serialize with a timely claim still being committed.
    # Lock only potential expiries, in a consistent order across readers.
    now = time.time()
    sessions = db.recent(learner, 100)
    for item in sorted(sessions, key=lambda s: s['id']):
        if (item.get('deadline') and now >= item['deadline'] and not item.get('finished')
                and not item.get('grading') and len(item['answers']) < len(item['questions'])):
            item.update(load(db, item['id'], learner, for_update=True))
    return sessions, now


# Match whole labels only. Punctuation and exponents distinguish technical topics.
_TOPIC_ALIASES = {
    'artificial intelligence': 'ai', 'machine learning': 'ml',
    'structured query language': 'sql', 'c plus plus': 'c++', 'c sharp': 'c#',
}


def _topic_key(label: str) -> str:
    key = ' '.join(label.casefold().split())
    return _TOPIC_ALIASES.get(key, key)


def weak_topics(db, learner: str, topic: str = "", source: str | None = None) -> list[str]:
    return _weak_topics(*_recent(db, learner), topic, source)


def _weak_topics(sessions, now, topic="", source=None):
    totals = {}
    labels = {}
    subject = _topic_key(topic)

    def record(item, fallback, score):
        if source is not None and (item.get('citation') or {}).get('source') != source:
            return
        label = ' '.join((item.get('topic') or fallback).split())
        key = _topic_key(label)
        labels.setdefault(key, label)
        scores = totals.setdefault(key, [])
        if len(scores) < 5:
            scores.append(score)

    # Both stores return recently updated sessions first. Keep the newest
    # spelling for display and never expose marks from an active exam.
    for session in sessions:
        if session['mode'] == 'exam' and not _done(session, now):
            continue
        if subject and _topic_key(session.get('subject', session['topic'])) != subject:
            continue
        session = _included(session)
        if session['mode'] == 'exam':
            for question in session['questions'][len(session['answers']):]:
                record(question, session['topic'], 0)
        for answer in reversed(session['answers']):
            record(answer, session['topic'], answer['result']['score'])
    averages = {key: sum(scores) / len(scores) for key, scores in totals.items()}
    return [labels[key] for key in sorted(averages, key=averages.get) if averages[key] < 70][:5]


@router.get('/history')
def history(learner: str):
    with connect() as db:
        sessions, now = _recent(db, learner)
        return dict(sessions=[dict(id=s['id'], topic=s['topic'], mode=s['mode'],
                                   completed=_done(s, now)) for s in sessions[:30]],
                    weak_topics=_weak_topics(sessions, now))


def _start_identity(req: Start) -> tuple[str, str]:
    key = hashlib.sha256(json.dumps([req.learner, req.start_key]).encode()).hexdigest()
    settings = req.model_dump(mode='json')
    if req.revision_minutes is None:
        settings.pop('revision_minutes')  # Match replay keys created before revision plans.
    return key, hashlib.sha256(json.dumps(settings, sort_keys=True).encode()).hexdigest()


@router.post('/sessions')
def start(req: Start):
    # The authenticated workspace owns hosted work. A browser reset must not create
    # a new owner or turn a retry into another generation and charge.
    original = req
    if personal_workspace():
        req = req.model_copy(update={'learner': workspace_id.get()})
    if not req.start_key:
        session = _generate(req)
        with connect() as db:
            save(db, session)
        return public(session)

    key, fingerprint = _start_identity(req)
    token = uuid.uuid4().hex
    meter = current_meter()
    if meter:
        meter.billable = False
    with connect() as db:
        if not db.reserve_start(key, token, time.time(), START_LEASE_SECONDS):
            raise HTTPException(409, 'Still preparing this session. Check recent sessions or retry shortly.')
        previous = db.get(key, req.learner, for_update=True)
        expected = fingerprint
        if not previous and original.learner != req.learner:
            # A pre-upgrade client may be retrying its original browser/phone key.
            # The store still binds this lookup to the signed-in workspace.
            legacy_key, legacy_fingerprint = _start_identity(original)
            previous = db.get(legacy_key, req.learner, for_update=True)
            expected = legacy_fingerprint
        if previous:
            if previous.get('start_fingerprint') != expected:
                raise HTTPException(409, 'These settings differ from the original request.')
            db.release_start(key, token)
            return public(previous)
    try:
        session = _generate(req)
        session.update(id=key, start_fingerprint=fingerprint)
        with connect() as db:
            if not db.release_start(key, token):
                raise HTTPException(409, 'This request was superseded. Check recent sessions.')
            save(db, session)
    except Exception:
        with connect() as db:
            db.release_start(key, token)
        raise
    if meter:
        meter.billable = True
    return public(session)


START_LEASE_SECONDS = 600


def _generate(req: Start):
    from app import profile as profile_store
    req = req.model_copy(update={'profile': profile_store.tailor(req.profile)})   # pitched to the learner's profile
    if req.source is not None and req.evidence != 'notes':
        raise HTTPException(422, 'Use notes-only practice with a selected source.')
    model = require_model(req.model)
    with connect() as db:
        weak = weak_topics(db, req.learner, req.topic, req.source) if req.mode == 'review' else []
    focus = ', '.join(weak) if weak else req.topic.strip()
    try:
        candidates = [] if req.evidence == 'general' else evidence.retrieve(get_retriever, focus, 8, req.source)
    except evidence.NotesUnavailable as exc:
        raise HTTPException(503, 'Notes are unavailable. Retry or explicitly choose general practice.') from exc
    docs = evidence.fitting(candidates, _build_context)
    if req.evidence == 'notes' and not docs:
        raise HTTPException(422, 'No matching indexed notes. Check upload status or choose a more specific topic.')
    material = evidence.passages(docs) if req.evidence == 'notes' else []
    context = _build_context(docs)
    grounding = 'documents' if docs else 'model-general knowledge'
    try:
        questions = generate_questions(req, model, context, focus, material)
        if len(questions) != req.n:
            raise ValueError(f'Expected {req.n} questions; received {len(questions)}')
        for q in questions:
            if material and not q.get('citation'):
                raise ValueError('Missing evidence')
            if q['type'] == 'mcq' and (set(q['options']) != set('ABCD') or q['answer'] not in q['options']):
                raise ValueError('Invalid MCQ options')
            if q['type'] == 'true_false' and q['answer'].lower() not in ('true', 'false'):
                raise ValueError('Invalid true/false answer')
        if req.mode == 'interview' and any(q['type'] != 'free_response' for q in questions):
            raise ValueError('Interview requires written reasoning questions; retry')
        if req.mode != 'interview' and req.question_type != 'mixed' and any(
                q['type'] != req.question_type for q in questions):
            raise ValueError('Model did not follow the requested question format; retry')
        if req.mode == 'exam' and req.question_type == 'mixed' and len({q['type'] for q in questions}) < 2:
            raise ValueError('Exam model output must include mixed formats; retry')
    except Exception as exc:
        if isinstance(exc, SafetyError):
            raise
        raise HTTPException(502, 'The model could not finish a valid question set. Try fewer questions or choose another installed model. Your topic and settings have been kept.') from exc
    if req.mode == 'exam':
        for item in questions:
            item['key'] = uuid.uuid4().hex
    now = time.time()
    session = dict(planned=req.n, revision_minutes=req.revision_minutes, id=uuid.uuid4().hex, learner=req.learner, topic=focus, subject=req.topic.strip(), mode=req.mode,
                   supports_drawing=req.supports_drawing, source=req.source,
                   profile=req.profile.model_dump(), prompt_version=PROMPT_VERSION,
                   model=model, questions=questions, answers=[], started=now, last_answer=now,
                   deadline=now + req.minutes * 60 if req.mode == 'exam' and req.minutes else 0,
                   context=context, material=material, grounding=grounding, sources=[dict(source=d.metadata.get('source', 'unknown'),
                   page=d.metadata.get('page', '?')) for d in docs], followed_up=False)
    return session


@router.get('/sessions/{session_id}')
def get_session(session_id: str, learner: str):
    with connect() as db:
        return public(load(db, session_id, learner, for_update=True))


# A crashed worker may be replaced, but only for the original timed submission.
GRADE_LEASE_SECONDS = 240


def _claim(session: dict, req: Answer) -> dict:
    now = time.time()
    index = len(session['answers'])
    previous = session.get('grading')
    if (session.get('finished') or index >= len(session['questions']) or req.index != index
            or req.revision != session.get('revision', 0)):
        raise HTTPException(409, 'Question changed. Refresh the session.')
    if previous:
        if now < previous['until']:
            raise HTTPException(409, 'Grading in progress. Refresh the session.')
        if session['deadline'] and (req.answer, req.confidence) != (previous['answer'], previous['confidence']):
            raise HTTPException(409, 'Only the saved submission can be retried.')
    elif session['deadline'] and now >= session['deadline']:
        raise HTTPException(409, 'Session has finished. Open the results.')
    q = session['questions'][index]
    if not req.answer.strip():
        raise HTTPException(422, 'Enter an answer before submitting.')
    if q['type'] == 'mcq' and req.answer.strip().upper() not in q['options']:
        raise HTTPException(422, 'Select one of the available choices.')
    if q['type'] == 'true_false' and req.answer.strip().lower() not in ('true', 'false'):
        raise HTTPException(422, 'Select True or False.')
    return dict(token=uuid.uuid4().hex, until=now + GRADE_LEASE_SECONDS,
                submitted=previous['submitted'] if previous else now,
                answer=req.answer, confidence=req.confidence)


@router.post('/sessions/{session_id}/answers')
def answer(session_id: str, req: Answer):
    with connect() as db:
        session = load(db, session_id, req.learner, for_update=True)
        claim = session['grading'] = _claim(session, req)
        save(db, session)

    # The learner pays only for the winning, durably committed grade.
    meter = current_meter()
    if meter:
        meter.billable = False
    try:
        _grade(session, req, claim['submitted'])
    except Exception:
        with connect() as db:
            current = db.get(session_id, req.learner, for_update=True)
            if current and current.get('grading') == claim:
                if current['deadline']:
                    current['grading']['until'] = 0
                else:
                    current.pop('grading')
                save(db, current)
        raise

    with connect() as db:
        latest = load(db, session_id, req.learner, for_update=True)
        if (latest.get('grading') != claim or latest.get('finished')
                or len(latest['answers']) != req.index or latest.get('revision', 0) != req.revision):
            raise HTTPException(409, 'Grading attempt superseded. Refresh this session.')
        session.pop('grading')
        session['last_answer'] = time.time()
        if session['deadline']:
            session['deadline'] += max(0, session['last_answer'] - claim['submitted'])
        save(db, session)
    if meter:
        meter.billable = True
    return public(session)


def _interview_guidance(result: dict, confidence: int) -> tuple[str, str]:
    """Pair the interviewer prompt with a learner action if no hint was supplied."""
    if result['score'] < 70 and confidence >= 4:
        return ('Ask for a counterexample that tests the most confident unsupported claim.',
                'Try to break your claim with a counterexample. State when your conclusion would change.')
    if result.get('key_missed'):
        return ('Ask for a worked example of the first missed concept.',
                f"Work through one small example of {result['key_missed'][0]}. Predict the outcome before checking it.")
    marks = result.get('rubric')
    if not marks:
        return ('Ask which assumption would change the conclusion.',
                'State one assumption and explain what changes if it fails.')
    caps = {'reasoning': 40, 'accuracy': 40, 'clarity': 20}
    weakest = min(caps, key=lambda key: marks[key] / caps[key])
    if marks[weakest] >= 0.85 * caps[weakest]:
        return ('Change one constraint and ask whether the tradeoff still holds.',
                'Change one constraint. Explain whether your original tradeoff still holds and how to verify it.')
    return {
        'reasoning': ('Ask for the causal steps connecting the stated assumption to the conclusion.',
                      'Show the causal steps from your assumption to your conclusion. Justify each step.'),
        'accuracy': ('Ask for a small numerical example or execution trace to check the disputed claim.',
                     'Check your claim with a small numerical example or execution trace. Compare it with your prediction.'),
        'clarity': ('Ask for a precise prediction with an explicit assumption and observable outcome.',
                    'Give one sentence naming your assumption, prediction and the observable outcome that would test it.'),
    }[weakest]


def _grade(session: dict, req: Answer, submitted_at: float):
    index = req.index
    q = session['questions'][index]
    require_model(session['model'])
    profile = PromptProfile.model_validate(session.get('profile', {}))
    result = validate_answer(q['question'], q['answer'], req.answer, q['type'], session['model'],
                             profile=profile, evidence_context=session.get('context', ''),
                             require_rubric=session['mode'] in ('exam', 'interview'))
    if q['type'] in ('mcq', 'true_false') and result.get('score', 0) < 70:
        result['key_missed'] = [q['topic']]
        if not result['feedback'].startswith('Could not grade answer:'):
            options = q.get('options', {})
            choice = options.get(req.answer.strip().upper(), req.answer.strip())
            expected = options.get(q['answer'], q['answer'])
            result['feedback'] = f"You chose {choice}. The expected answer is {expected}. {q.get('explanation', '')}".strip()
    if result['feedback'].startswith('Could not grade answer:'):
        raise HTTPException(502, 'Grading unavailable. No score recorded. Retry your answer.')
    result['score'] = max(0, min(100, int(result['score'])))
    focus = None
    if session['mode'] == 'interview':
        focus, fallback = _interview_guidance(result, req.confidence)
        result['hint'] = (result.get('hint') or '').strip() or fallback
    else:
        result['hint'] = result.get('hint') or f"Compare your reasoning with: {q['explanation'] or q['answer']}"
    session['answers'].append(dict(question=q['question'], topic=q['topic'],
        answer_text=q.get('options', {}).get(req.answer.strip().upper(), req.answer),
        answer=req.answer, confidence=req.confidence, seconds=round(submitted_at - session['last_answer']),
        question_type=q['type'], grounding=session['grounding'],
        result=result, citation=q.get('citation'), reference=q['answer'],
        reference_text=q.get('options', {}).get(q['answer'], q['answer']), explanation=q['explanation']))
    session.pop('notice', None)
    probes = session.get('probes', int(session.get('followed_up', False)))
    # Preserve a second probe for later reasoning on longer interviews.
    final_base = index == len(session['questions']) - 1
    late_gap = result['score'] < 70 or bool(result.get('key_missed'))
    probe = (session['mode'] == 'interview' and not q.get('probe') and probes < 2
             and (probes == 0 or late_gap or final_base))
    adapt = session['mode'] in ('recap', 'review') and result['score'] < 70 and index + 1 < len(session['questions'])
    if probe or adapt:
        expected = 'free_response' if probe else session['questions'][index + 1]['type']
        schema = Question.model_json_schema()
        schema['properties']['type']['enum'] = [expected]
        if expected != 'mcq':
            schema['properties']['options'] = dict(type='object', additionalProperties=False)
        if session.get('material'):
            evidence.require_quote(schema)
        if not session.get('supports_drawing', True):
            schema['properties']['drawing_required'] = {'type': 'boolean', 'const': False}
        prior = [dict(question=a['question'][:500], response=a['answer'][:1000],
                      feedback=a['result']['feedback'][:500]) for a in session['answers'][-4:-1]]
        prompt = render_prompt('interview_followup' if probe else 'adaptive_question',
            profile=profile, question=q['question'], student_answer=req.answer, prior_turns=prior,
            probe_focus=focus if probe else None,
            dimensions=result.get('rubric'), reference=q['answer'][:2000],
            topic=q['topic'], misconceptions=result.get('key_missed', []), feedback=result['feedback'],
            confidence=req.confidence, expected_type=expected, context=session.get('context', ''),
            evidence_mode='documents' if session.get('context') else 'general', schema=schema)
        try:
            candidate = Question.model_validate(_extract_json(
                _get_llm(session['model'], response_format=schema).invoke([HumanMessage(content=prompt)]).content))
            if candidate.type != expected or (candidate.drawing_required and not session.get('supports_drawing', True)):
                raise ValueError('Incompatible question')
            if any(identity(candidate.question) == identity(old['question']) for old in session['questions']):
                raise ValueError('Repeated question')
            item = candidate.model_dump()
            if session.get('material'):
                item['citation'] = evidence.locate(candidate.quote, session['material'])
            if probe:
                session['questions'].insert(index + 1, dict(item, probe=True))
                session['probes'] = probes + 1
            else:
                session['questions'][index + 1] = dict(item, adaptive=True)
        except Exception:
            # This is an optional, unpublished follow-up. Discard any unsafe or
            # unavailable candidate. Errors from grading itself still propagate.
            session['notice'] = 'No valid follow-up was available. Your answer was graded and the original set was kept.'


class SessionOwner(BaseModel):
    learner: str = Field(min_length=1, max_length=100)


class Finish(SessionOwner):
    revision: int = Field(default=0, ge=0)
    index: int = Field(ge=0)


@router.post('/sessions/{session_id}/defer')
def defer_question(session_id: str, req: Finish):
    with connect() as db:
        session = load(db, session_id, req.learner, for_update=True)
        index = len(session['answers'])
        if (session.get('grading') or session['mode'] != 'exam' or public(session)['done'] or req.index != index
                or req.revision != session.get('revision', 0) or index + 1 >= len(session['questions'])):
            raise HTTPException(409, 'Cannot skip this question. Refresh the exam.')
        session['questions'].append(session['questions'].pop(index))
        session['revision'] = req.revision + 1
        save(db, session)
        return public(session)


@router.post('/sessions/{session_id}/finish')
def finish_exam(session_id: str, req: Finish):
    with connect() as db:
        session = load(db, session_id, req.learner, for_update=True)
        if session.get('grading'):
            raise HTTPException(409, 'Resolve the submitted answer before finishing.')
        if session['mode'] != 'exam':
            raise HTTPException(409, 'Only an exam can be submitted early.')
        if not public(session)['done']:
            if req.index != len(session['answers']) or req.revision != session.get('revision', 0):
                raise HTTPException(409, 'This exam changed. Refresh before submitting.')
            session['finished'] = True
            save(db, session)
        return public(session)


class Dispute(SessionOwner):
    index: int = Field(ge=0)
    disputed: bool


@router.post('/sessions/{session_id}/dispute')
def dispute(session_id: str, req: Dispute):
    with connect() as db:
        session = load(db, session_id, req.learner, for_update=True)
        if not _done(session, time.time()):
            raise HTTPException(409, 'Finish practice before reviewing questions.')
        if req.index >= len(session['answers']):
            raise HTTPException(422, 'Choose a submitted answer.')
        disputed = set(session.get('disputed', []))
        if req.disputed:
            disputed.add(req.index)
        else:
            disputed.discard(req.index)
        session['disputed'] = sorted(disputed)
        save(db, session)
        return public(session)


@router.post('/sessions/{session_id}/corrections')
def correction_cards(session_id: str, req: SessionOwner):
    from app.flashcards import create_deck
    with connect() as db:
        session = load(db, session_id, req.learner, for_update=True)
        if not public(session)['done']:
            raise HTTPException(409, 'Finish practice before creating cards.')
    session = _included(session)
    cards = []
    for index, q in enumerate(session['questions']):
        if index < len(session['answers']) and session['answers'][index]['result']['score'] >= 70:
            continue
        choices = q.get('options', {}) if q['type'] == 'mcq' else {}
        front = '\n'.join([q['question'], *[f'{k}. {v}' for k, v in sorted(choices.items())]])
        reference = choices.get(q['answer'], q['answer'])
        back = '\n'.join(dict.fromkeys(filter(None, (reference, q.get('explanation')))))
        cards.append(dict(front=front, back=back, citation=q.get('citation')))
    if not cards:
        raise HTTPException(422, 'No missed questions to review.')
    deck_id = 'review-' + session['id']
    if session.get('disputed'):
        deck_id += '-' + hashlib.sha256(json.dumps(session['disputed']).encode()).hexdigest()[:12]
    return create_deck(f"Corrections · {session['topic']}", cards, deck_id=deck_id)
