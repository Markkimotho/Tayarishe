import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useModelContext } from '../context/ModelContext';
import { Markdown } from '../components/Markdown';
import { Select } from '../components/Select';
import { StudyExport } from '../components/StudyExport';
import { DrawingWorkspace } from '../components/DrawingWorkspace';
import styles from './Coach.module.css';
import { NoteSource } from '../components/NoteSource';
import { useNoteSources } from '../context/KnowledgeBaseContext';
import { useProfile } from '../profile/ProfileContext';
import { apiFetch, hasHostedSession } from '../api/access';

interface Result { score: number; feedback: string; key_missed: string[]; hint: string; rubric?: { reasoning: number; accuracy: number; clarity: number } | null }
interface Session {
  disputed?: number[]; subject?: string; source?: string | null;
  base_answered?: number; planned?: number; probes?: number;
  id: string; topic: string; mode: string; model: string; index: number; total: number;
  server_time?: number; pending?: boolean; retry_grade?: { answer: string; confidence: number } | null;
  revision?: number; notice?: string; deadline: number; done: boolean; grounding: string;
  sources: { source: string; page: string | number }[];
  question: { key?: string; type: string; question: string; topic: string; options: Record<string, string>; adaptive?: boolean; probe?: boolean; drawing_required?: boolean; drawing_prompt?: string } | null;
  answers: { topic?: string; answer?: string; answer_text?: string; confidence?: number; reference_text?: string; citation?: { source: string; page: string | number; quote: string }; question: string; reference: string; explanation: string; result: Result }[];
  summary: { scored?: number; attempted?: number; unanswered?: number; dimensions?: Result['rubric'];
    skipped?: { question: string; reference: string; explanation?: string }[]; missed?: number; timed_out?: number; score: number; topics: { topic: string; score: number; attempts?: number; unanswered?: number; missed: string[] }[]; next_actions: string[] } | null;
}
const learnerKey = 'tayarishe.learner';
function learnerId() {
  if (hasHostedSession()) return 'me';
  try {
    const existing = localStorage.getItem(learnerKey);
    if (existing) return existing;
  } catch { /* In restricted browsers keep the learner in memory. */ }
  const id = crypto.randomUUID();
  try { localStorage.setItem(learnerKey, id); } catch { /* Session only. */ }
  return id;
}
async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const r = await apiFetch(`/api/coach${path}`, body ? {
    method: 'POST', signal: AbortSignal.timeout(120000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : signal ? { signal } : undefined);
  const data = await r.json();
  if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Please check your settings and retry.');
  return data;
}

export function Coach() {
  const { selected } = useModelContext();
  const [learner] = useState(learnerId);
  const { workspace } = useProfile();
  const draftOwner = hasHostedSession() ? workspace : learner;
  const sources = useNoteSources();
  const [source, setSource] = useState('');
  const [topic, setTopic] = useState('');
  const [evidence, setEvidence] = useState('notes');
  const [mode, setMode] = useState('recap');
  const [difficulty, setDifficulty] = useState('medium');
  const [questionType, setQuestionType] = useState('mixed');
  const [n, setN] = useState(5);
  const [minutes, setMinutes] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [answer, setAnswer] = useState('');
  const [confidence, setConfidence] = useState(3);
  const [feedback, setFeedback] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [clock, setClock] = useState(0);
  const offset = useRef(0);
  const active = useRef(false);
  const pendingStart = useRef<{ signature: string; key: string } | null>(null);
  const reader = useRef<AbortController | null>(null);
  const draftKey = (s: Session) => `coach-draft:${draftOwner}:${s.id}:${s.question?.key ?? s.index}`;
  function edit(text: string) {
    setAnswer(text);
    if (!session || !draftOwner) return;
    try { sessionStorage.setItem(draftKey(session), text); }
    catch { setError('Draft storage is unavailable. Keep this tab open.'); }
  }
  function display(next: Session) {
    if (session && next.id !== session.id) return;
    offset.current = (next.server_time ? next.server_time * 1000 : Date.now()) - performance.now();
    setClock(performance.now() + offset.current);
    if (!session || next.done || next.index !== session.index || next.revision !== session.revision) {
      let saved = '';
      try {
        if (draftOwner && session && (next.done || next.index > session.index)) sessionStorage.removeItem(draftKey(session));
        if (draftOwner && !next.done) saved = sessionStorage.getItem(draftKey(next)) ?? '';
      } catch { setError('Draft storage is unavailable. Keep this tab open.'); }
      setAnswer(saved); setConfidence(3); setFeedback(false);
    }
    setFinishing(false);
    setSession(next);
  }
  const [history, setHistory] = useState<{ sessions: { id: string; topic: string; mode: string; completed: boolean }[]; weak_topics: string[] }>({ sessions: [], weak_topics: [] });
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  useEffect(() => {
    if (session) return;
    let version = 0;
    function refresh() {
      if (document.hidden) return;
      const current = ++version;
      request<typeof history>(`/history?learner=${encodeURIComponent(learner)}`)
        .then(data => {
          if (current !== version) return;
          setHistory(data);
          setHistoryFailed(false);
        })
        .catch(() => { if (current === version) setHistoryFailed(true); });
    }
    refresh();
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      version++;
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [session, learner, historyAttempt]);
  const expired = Boolean(session?.deadline && clock >= session.deadline * 1000);
  const read = (id: string, signal?: AbortSignal) =>
    request<Session>(`/sessions/${id}?learner=${encodeURIComponent(learner)}`, undefined, signal);
  useEffect(() => {
    if (!session || session.done || busy) return;
    const controller = new AbortController();
    reader.current = controller;
    let checking = false;
    const sync = async () => {
      if (checking || active.current || document.hidden) return;
      checking = true;
      try {
        const latest = await read(session.id, controller.signal);
        if (!controller.signal.aborted) { setError(''); display(latest); }
      } catch {
        if (!controller.signal.aborted) setError('Reconnect and refresh this session.');
      } finally { checking = false; }
    };
    const timer = session.pending ? window.setInterval(sync, 4000)
      : session.deadline && !session.retry_grade ? window.setInterval(() => {
        const now = performance.now() + offset.current;
        setClock(now);
        if (now >= session.deadline * 1000) { clearInterval(timer); void sync(); }
      }, 1000) : undefined;
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
    };
  }, [session, learner, busy]);
  async function run(action: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    reader.current?.abort();
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError((e as Error).message); }
    finally { active.current = false; setBusy(false); }
  }
  function resume(id: string) { void run(async () => display(await read(id))); }
  function examAction(action: 'defer' | 'finish') {
    if (!session || session.done) return;
    void run(async () => {
      const body = { learner, index: session.index, revision: session.revision ?? 0 };
      try { display(await request<Session>(`/sessions/${session.id}/${action}`, body)); }
      catch (error) {
        const next = await read(session.id).catch(() => null);
        if (next) display(next);
        if (!next || (!next.done && next.revision === session.revision)) throw error;
      }
    });
  }
  function submit() {
    if (!session) return;
    void run(async () => {
      const body = { learner, index: session.index, answer, confidence, ...session.retry_grade, revision: session.revision ?? 0 };
      try {
        const next = await request<Session>(`/sessions/${session.id}/answers`, body);
        display(next);
        setFeedback(next.answers.length > 0 && !next.pending && !next.retry_grade);
      } catch (err) {
        const next = await read(session.id).catch(() => null);
        if (next) display(next);
        if (!next || !(next.pending || next.retry_grade || next.done || next.index > session.index ||
            next.revision !== session.revision)) throw err;
      }
    });
  }
  return <div className={styles.scroll}><div className={styles.container}>
    <header className={styles.hero}>
      <h2>What would you like to practise?</h2><p>Choose a topic, answer questions, and review the concepts you missed.</p></header>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {session && <StudyExport title={session.topic} sessionId={session.id} learner={learner} answersAvailable={session.done} />}
    <p className="sr-only" role="status">{busy ? 'Working with your local model. This may take a moment.' : 'Ready'}</p>
    {!session ? <>
      <form className={styles.card} onSubmit={e => { e.preventDefault(); run(async () => {
        const body = { learner, topic, mode, evidence, ...(source && evidence === 'notes' ? { source } : {}), difficulty, n, minutes: mode === 'exam' ? minutes : 0,
          question_type: mode === 'interview' ? 'free_response' : questionType, model: selected || undefined };
        const signature = JSON.stringify(body);
        if (pendingStart.current?.signature !== signature) pendingStart.current = { signature, key: crypto.randomUUID() };
        display(await request<Session>('/sessions', { ...body, start_key: pendingStart.current.key }));
        pendingStart.current = null;
        setFeedback(false);
      }); }}>
        <h3>Study session</h3>
        <div className={styles.modes}>{[
          ['recap', 'Learn & recap', 'Build understanding, then test recall.'],
          ['exam', 'Exam practice', 'Mixed questions, with an optional timer.'],
          ['interview', 'Technical interview', 'Explain your reasoning and tackle follow-ups.'],
          ['review', 'Weak-area review', 'Return to the concepts you missed.'],
        ].map(([id, title, description]) => <button key={id} type="button" disabled={busy} aria-pressed={mode === id}
          className={mode === id ? styles.active : ''} onClick={() => setMode(id)}>
          <strong>{title}</strong><span>{description}</span></button>)}</div>
        <label>Topic, subject, or syllabus focus<input required disabled={busy} maxLength={500} value={topic}
          placeholder="Thermodynamics, molecular biology, quantum mechanics…" onChange={e => setTopic(e.target.value)} /></label>
        <div className={styles.row}>
          {mode !== 'interview' && <Select label="Question format" value={questionType} onChange={setQuestionType}
            disabled={busy} options={Object.entries({ mixed: 'Mixed', mcq: 'Multiple choice', true_false: 'True / false', short_answer: 'Short answer', free_response: 'Extended reasoning' }).map(([value, label]) => ({ value, label }))} />}
          <Select label="Difficulty" value={difficulty} onChange={setDifficulty} disabled={busy}
            options={['easy', 'medium', 'hard', 'mixed'].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }))} />
          <Select label="Questions" value={String(n)} onChange={value => setN(Number(value))} disabled={busy}
            options={[3, 5, 10, 15, 20].map(value => ({ value: String(value), label: String(value) }))} />
          {mode === 'exam' && <Select label="Time limit" value={String(minutes)} onChange={value => setMinutes(Number(value))} disabled={busy}
            options={[0, 10, 20, 30, 60].map(value => ({ value: String(value), label: value ? `${value} minutes` : 'Untimed' }))} />}
        </div>
        {mode === 'review' && <p>Practice focuses on recent mistakes in your chosen topic and file. If there are none, you’ll get a fresh set on that topic.</p>}
        {mode === 'review' && !historyFailed && (evidence !== 'notes' || !source) && !!history.weak_topics?.length && <details>
          <summary>Recent weak areas across subjects</summary>
          <p>Choose one for a short recap. Check your source before starting.</p>
          {history.weak_topics.filter(label => label.trim() && label.length <= 500).map(label =>
            <button key={label} type="button" disabled={busy} className={styles.history}
              onClick={() => { setTopic(label); setMode('recap'); setN(3); }}>Practise {label}</button>)}
        </details>}
        <label>Question source <select value={evidence} disabled={busy} onChange={e => setEvidence(e.target.value)}>
          <option value="notes">My indexed notes only</option>
          <option value="general">General model knowledge</option>
        </select></label>
        {evidence === 'notes' && <NoteSource sources={sources} value={source} onChange={setSource} disabled={busy} />}
        <button className={styles.primary} disabled={busy || !topic.trim()}>{busy ? 'Preparing your session…' : 'Start preparation'}</button>
      </form>
      {historyFailed && <p role="alert">Could not load practice history.{' '}
        <button type="button" onClick={() => setHistoryAttempt(n => n + 1)}>Retry history</button></p>}
      {history.sessions.length > 0 && <section className={styles.card}><h3>Your recent sessions</h3>
        {history.sessions.map(s => <button className={styles.history} key={s.id} disabled={busy} onClick={() => resume(s.id)}>
          <span>{s.topic}</span><span>{s.mode} · {s.completed ? 'Results' : 'Resume'} →</span></button>)}</section>}
    </> : <section className={styles.card}>
      <div className={styles.row}><p>{session.mode} · {session.model}</p>
        <button disabled={busy} onClick={() => { setSession(null); setAnswer(''); }}>Back to preparation</button></div>
      <p className={styles.grounding}>{session.grounding === 'documents' ? 'Grounded in your documents' : 'General model knowledge · verify important facts'}</p>
      {session.sources.length > 0 && <details><summary>Source material</summary><ul>{session.sources.map((s, i) => <li key={i}>{s.source} · page {s.page}</li>)}</ul></details>}
      {session.deadline > 0 && !session.done && !session.pending && !session.retry_grade && <p role="timer">Time remaining: {Math.max(0, Math.ceil((session.deadline * 1000 - clock) / 1000))} seconds</p>}
      {error && !session.done && <button disabled={busy} onClick={() => resume(session.id)}>Refresh session</button>}
      {session.notice && <p role="status">{session.notice}</p>}
      {session.pending ? <p role="status">Answer received. Grading is in progress.</p> : session.retry_grade ? <>
        <p role="status">Your answer is saved. Grading was interrupted and no score was recorded.</p>
        <button className={styles.primary} disabled={busy} onClick={submit}>Retry grading</button>
      </> : feedback && session.answers.length > 0 ? <div className={styles.reveal}>
        <h3>Answer feedback · {session.answers[session.answers.length - 1].result.score}/100</h3>
        {session.answers[session.answers.length - 1].result.rubric && <div className={styles.row}>
          <p>Reasoning: {session.answers[session.answers.length - 1].result.rubric!.reasoning}/40</p>
          <p>Accuracy & units: {session.answers[session.answers.length - 1].result.rubric!.accuracy}/40</p>
          <p>Clarity: {session.answers[session.answers.length - 1].result.rubric!.clarity}/20</p>
        </div>}
        <Markdown>{session.answers[session.answers.length - 1].result.feedback}</Markdown>
        <p>{session.answers[session.answers.length - 1].result.hint}</p>
        <details><summary>Reference answer and solution</summary><Markdown>{(session.answers[session.answers.length - 1].reference_text ?? session.answers[session.answers.length - 1].reference) + '\n\n' + session.answers[session.answers.length - 1].explanation}</Markdown></details>
        <button className={styles.primary} onClick={() => { setFeedback(false); setAnswer(''); setConfidence(3); }}> {session.done ? 'View results' : 'Next question'} </button>
      </div> : session.done && session.summary ? <>
        <h3 className={styles.reveal}>Session results · {session.summary.scored === 0 ? 'No questions left to score' : `${session.summary.score}%`}</h3>
        <p>{session.answers.length} of {session.total} questions answered. Unanswered questions count as zero.</p>
        {!!session.disputed?.length && <p role="status">{session.disputed.length} excluded from progress. Saved decks stay unchanged.</p>}
        {session.summary.missed != null && <p>{session.summary.missed} missed · {session.summary.unanswered ?? 0} unanswered · {session.summary.timed_out} timed out</p>}
        {session.summary.dimensions && <p>Average written marks · Reasoning {session.summary.dimensions.reasoning}/40 · Accuracy {session.summary.dimensions.accuracy}/40 · Clarity {session.summary.dimensions.clarity}/20</p>}
        {session.summary.topics.map(t => <div key={t.topic} className={styles.history}><strong>{t.topic}: {t.score}%</strong>
          {t.attempts != null && <p>{t.attempts} attempted · {t.unanswered ?? 0} unanswered</p>}
          <p>{t.missed.join(', ')}</p></div>)}
        {session.answers.map((a, i) => <details key={i}><summary>{i + 1}. {a.question} · {session.disputed?.includes(i) ? 'Excluded' : `${a.result.score}%`}</summary>
          {a.answer && <p>Your answer · {a.answer_text ?? a.answer}</p>}
          <p>{a.confidence ? `Confidence ${a.confidence}/5` : 'Confidence unknown'}</p>
          {!!a.result.key_missed?.length && <p>Review · {a.result.key_missed.join(', ')}</p>}
          {a.citation && <blockquote>{a.citation.quote} · {a.citation.source}, page {a.citation.page}</blockquote>}
          <Markdown>{a.result.feedback}</Markdown>
          <p>Reference answer</p><Markdown>{a.reference_text ?? a.reference}</Markdown>
          {a.explanation && <Markdown>{a.explanation}</Markdown>}
          {a.result.hint && <p>{a.result.hint}</p>}
          {!session.disputed?.includes(i) && a.result.score < 70 && a.topic && a.topic.length <= 500 &&
            <button disabled={busy} onClick={() => {
              setSource(a.citation?.source || session.source || '');
              setEvidence(a.citation || session.grounding !== 'model-general knowledge' ? 'notes' : 'general');
              setTopic(a.topic!); setMode('recap'); setN(3); setSession(null);
            }}>Practise {a.topic}</button>}
          {session.disputed && <button disabled={busy} onClick={() => run(async () => {
            display(await request<Session>(`/sessions/${session.id}/dispute`, { learner, index: i, disputed: !session.disputed?.includes(i) }));
          })}>{session.disputed.includes(i) ? 'Restore question' : 'Dispute and exclude from score'}</button>}
        </details>)}
        {session.summary.skipped?.map((item, i) => <details key={i}>
          <summary>Unanswered · {item.question}</summary>
          <Markdown>{item.reference}</Markdown>{item.explanation && <Markdown>{item.explanation}</Markdown>}
        </details>)}
        <h3>Your revision plan</h3><ul>{session.summary.next_actions.map(a => <li key={a}>{a}</li>)}</ul>
        <div className={styles.row}><button onClick={() => { setSource(session.source ?? ''); setTopic(session.subject || session.topic); setEvidence(session.grounding === 'documents' ? 'notes' : 'general'); setMode('review'); setSession(null); }}>Practise weak areas</button>
          <Link to="/flashcards">Make revision flashcards →</Link><Link to="/agent">Explain with Study Agent →</Link></div>
      </> : session.question && <form key={session.question.key ?? session.index} className={styles.reveal} onSubmit={e => { e.preventDefault(); submit(); }}>
        {session.mode === 'interview' && session.planned ? <p>{session.question.probe ? 'Follow-up' : 'Interview'} · {session.base_answered ?? 0} of {session.planned} core questions complete · {session.question.topic}</p>
          : <p>Question {session.index + 1} / {session.total} · {session.question.topic}</p>}
        {session.question.adaptive && <p>A targeted question to reinforce the concept you just missed.</p>}
        <Markdown>{session.question.question}</Markdown>
        {['mcq', 'true_false'].includes(session.question.type) ? <fieldset disabled={busy}><legend>Your answer</legend>
          {Object.entries(session.question.type === 'true_false' ? { True: 'True', False: 'False' } : session.question.options).map(([key, value]) =>
            <label className={styles.choice} key={key}><input type="radio" name="answer" value={key} required checked={answer === key} onChange={() => edit(key)} />{key}: {value}</label>)}
        </fieldset> : <label>Your reasoning<textarea disabled={busy} required rows={7} maxLength={20000} value={answer} onChange={e => edit(e.target.value)} placeholder="Show assumptions, steps, units, and conclusions." /></label>}
        <DrawingWorkspace question={session.question.question}
          required={session.question.drawing_required} brief={session.question.drawing_prompt} sessionId={session.id} learner={learner} index={session.index} model={selected} />
        <Select label="Confidence" value={String(confidence)} onChange={value => setConfidence(Number(value))} disabled={busy}
          options={[1, 2, 3, 4, 5].map(value => ({ value: String(value), label: `${value} / 5${value === 1 ? ' — guessing' : value === 5 ? ' — confident' : ''}` }))} />
        {session.mode === 'exam' && session.question.key && <div className={styles.row}>
          {session.index + 1 < session.total && <button type="button" disabled={busy || expired} onClick={() => examAction('defer')}>Skip and revisit</button>}
          {finishing ? <>
            <p role="alert">{session.total - session.index} unanswered questions will score zero. You cannot reopen the exam.</p>
            <button type="button" disabled={busy} onClick={() => setFinishing(false)}>Keep working</button>
            <button type="button" disabled={busy} onClick={() => examAction('finish')}>Submit exam now</button>
          </> : <button type="button" disabled={busy || expired} onClick={() => setFinishing(true)}>Finish exam</button>}
        </div>}
        <button className={styles.primary} disabled={busy || finishing || !answer.trim() || expired}>{busy ? 'Evaluating your answer…' : 'Submit answer'}</button>
      </form>}
    </section>}
  </div></div>;
}
