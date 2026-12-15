import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, AppState, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { FormattedStudy, questionText } from '@/components/formatted-study';
import { Celebration } from '@/components/celebration';
import { NoteSource } from '@/components/note-source';
import { TopicChips } from '@/components/topic-chips';
import { ModelButton } from '@/components/model-button';
import { Body, Button, Card, Field, Icon, Notice, OptionButton, ProgressBar, Screen, Segmented, type IconName } from '@/components/ui';
import { REVEAL, SUBTLE_REVEAL } from '@/constants/motion';
import { Fonts } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { useModel } from '@/hooks/use-model';
import { useTheme } from '@/hooks/use-theme';
import { getJson, postJson } from '@/utils/api';
import { cached, writeScoped } from '@/utils/cache';
import type { Deck } from './cards';
import { haptics } from '@/utils/haptics';
import { scoped } from '@/utils/scope';
import { recordStudy } from '@/utils/streak';
import { coachModeFor } from '@/utils/suggestions';

type Mode = 'recap' | 'exam' | 'interview' | 'review';
interface Question { key?: string; probe?: boolean; type: string; question: string; options?: Record<string, string> }
interface Dimensions { reasoning: number; accuracy: number; clarity: number }
interface Answer { answer_text?: string; topic?: string; confidence?: number; citation?: { source: string; page: string | number; quote: string }; question?: string; answer?: string; reference?: string; reference_text?: string; explanation?: string; result: { rubric?: Dimensions; key_missed?: string[]; score: number; feedback: string; hint?: string } }
interface Session {
  disputed?: number[]; source?: string | null;
  topic: string; subject?: string; mode: Mode; deadline: number; grounding: string; sources?: {source: string; page: string | number}[];
  revision_plan?: { average_seconds: number | null; review_seconds: number } | null;
  revision?: number; server_time?: number; planned?: number; base_answered?: number;
  id: string; index: number; total: number; done: boolean; question: Question | null; answers: Answer[];
  notice?: string; pending?: boolean; retry_grade?: { answer: string; confidence: number } | null;
  summary: { scored?: number; attempted?: number; missed?: number; timed_out?: number; dimensions?: Dimensions; topics?: { topic: string; attempts?: number; score: number; unanswered: number }[]; skipped?: { question: string; reference: string; explanation?: string; citation?: Answer['citation'] }[]; unanswered?: number; score: number; next_actions: string[] } | null;
}

// A remounted screen can retry before its predecessor receives a reply.
const starts = new Map<string, Promise<Session>>();

async function startPractice(body: Record<string, unknown>) {
  const scope = scoped('coach-start:');
  const checkLogin = () => {
    if (scoped('coach-start:') !== scope) throw new Error('Sign-in changed. Reopen practice.');
  };
  // Keep topics and filenames out of the recovery record.
  const key = scope + await digestStringAsync(CryptoDigestAlgorithm.SHA256, JSON.stringify([scope, body]));
  checkLogin();
  const existing = starts.get(key);
  if (existing) return existing;

  const send = async () => {
    const saved = await AsyncStorage.getItem(key).catch(() => {
      throw new Error('Could not check for an earlier attempt. Check recent sessions before retrying.');
    });
    checkLogin();
    if (saved !== null && !/^[a-zA-Z0-9_-]{16,80}$/.test(saved)) {
      throw new Error('Invalid recovery details. Check recent sessions or sign in again.');
    }
    const id = saved ?? randomUUID();
    if (saved === null) {
      await AsyncStorage.setItem(key, id).catch(() => {
        throw new Error('Could not save recovery details. Free up space and try again.');
      });
      if (scoped('coach-start:') !== scope) await AsyncStorage.removeItem(key).catch(() => undefined);
      checkLogin();
    }
    const session = await postJson<Session>('/api/coach/sessions', { ...body, start_key: id });
    // A failed cleanup should replay this session rather than risk a second charge.
    await AsyncStorage.removeItem(key).catch(() => undefined);
    checkLogin();
    return session;
  };
  const request = send().finally(() => starts.delete(key));
  starts.set(key, request);
  return request;
}

function RevisionReview({ session }: { session: Session }) {
  if (!session.revision_plan || !session.summary) return null;
  const topics = session.summary.topics ?? [];
  const untested = topics.filter(t => t.attempts === 0).map(t => t.topic);
  const partial = topics.filter(t => t.attempts && t.unanswered).map(t => t.topic);
  const corrections = session.answers.filter((a, i) => !session.disputed?.includes(i) && a.result.score < 70 && a.topic).sort((a, b) =>
    Number((b.confidence ?? 0) >= 4) - Number((a.confidence ?? 0) >= 4) || a.result.score - b.result.score);
  const minutes = session.revision_plan.review_seconds / 60;
  const targets = Array.from(new Set(corrections.map(a => a.topic))).slice(0, minutes);
  return <Card>
    <Body>{minutes} {minutes === 1 ? 'minute' : 'minutes'} for corrections · {session.index} of {session.total} attempted</Body>
    {targets.length > 0 && <Body>Correct first · {targets.join(', ')}. Explain the fix from memory, then compare with the reference.</Body>}
    {partial.length > 0 && <Body>Partly covered · {partial.join(', ')}</Body>}
    {untested.length > 0 && <Body>Still untested · {untested.join(', ')}</Body>}
    <Body muted>This sample covers only the questions you tried. Check your understanding on fresh questions before judging readiness.</Body>
  </Card>;
}

const LEARNER = 'me';   // each signed-in account is its own private workspace
const MODES: { value: Mode; label: string; icon: IconName; about: string }[] = [
  { value: 'recap', label: 'Recap', icon: { ios: 'arrow.counterclockwise', android: 'history' }, about: 'Quick questions to lock in what you studied.' },
  { value: 'exam', label: 'Exam', icon: { ios: 'doc.text.fill', android: 'description' }, about: 'Exam-style questions, scored the way a marker would.' },
  { value: 'interview', label: 'Interview', icon: { ios: 'person.2.fill', android: 'groups' }, about: 'Answer out loud in your head, then type it. Get interviewer feedback.' },
  { value: 'review', label: 'Review', icon: { ios: 'book.fill', android: 'book' }, about: 'Revisit weaker areas from this subject.' },
];
type Recent = Pick<Session, 'id' | 'topic' | 'mode'> & { completed: boolean };
const fetchSession = (id: string) => getJson<Session>(`/api/coach/sessions/${id}?learner=me`);
export function Coach() {
  const { model } = useModel();
  const colors = useTheme();
  const reduced = useReducedMotion();
  const [source, setSource] = useState('');
  const [topic, setTopic] = useState('');
  const { profile, workspace } = useProfile();
  const [mode, setMode] = useState<Mode>(() => coachModeFor(profile.goal));   // starts on the learner's goal
  const [session, setSession] = useState<Session | null>(null);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [savedSession, setSavedSession] = useState('');
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [weakTopics, setWeakTopics] = useState<string[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [evidence, setEvidence] = useState<'notes' | 'general'>('notes');
  const [budget, setBudget] = useState('');
  const [minutes, setMinutes] = useState('10');
  const [count, setCount] = useState('5');
  const [confidence, setConfidence] = useState('3');
  const [format, setFormat] = useState('mixed');
  const inFlight = useRef(false);
  const generation = useRef(0);
  const [offset, setOffset] = useState(0);
  const [difficulty, setDifficulty] = useState('medium');
  const [now, setNow] = useState(() => performance.now());
  const draft = (s: Session) => scoped(`draft:${workspace}:${s.id}:${s.question?.key ?? s.index}`);

  useEffect(() => {
    if (session) return;
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      getJson<{ sessions: Recent[]; weak_topics?: string[] }>('/api/coach/history?learner=me')
        .then(data => {
          if (request !== revision) return;
          setRecent(data.sessions);
          setWeakTopics((data.weak_topics ?? []).filter(label => label.trim() && label.length <= 500));
          setHistoryFailed(false);
        })
        .catch(() => { if (request === revision) setHistoryFailed(true); });
    };
    refresh();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { revision++; listener.remove(); };
  }, [session, historyAttempt]);

  const display = async (next: Session, version: number) => {
    const moved = !session || next.id !== session.id || next.index !== session.index ||
      next.revision !== session.revision || next.done;
    const saved = moved && !next.done && workspace ? await AsyncStorage.getItem(draft(next)).catch(() => null) : null;
    if (generation.current !== version) return;
    if (session && session.id === next.id && (session.index < next.index || next.done)) {
      void AsyncStorage.removeItem(draft(session)).catch(() => undefined);
    }
    const at = performance.now();
    setOffset((next.server_time ? next.server_time * 1000 : Date.now()) - at);
    setNow(at);
    if (moved) { setConfidence('3'); setAnswer(saved ?? ''); }
    setSession(next);
  };
  const run = async (work: () => Promise<Session>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    const version = ++generation.current;
    setBusy(true); setError('');
    try { await display(await work(), version); }
    catch (e) {
      setError((e as Error).message);
      if (session) {
        try {
          const latest = await fetchSession(session.id);
          if (latest.id === session.id) {
            await display(latest, version);
            if (latest.done || latest.pending || latest.retry_grade || latest.index > session.index ||
                latest.revision !== session.revision) setError('');
          }
        } catch { /* Keep the local answer until reconnect. */ }
      }
    } finally { inFlight.current = false; setBusy(false); }
  };
  const deadline = session?.deadline ?? 0;
  const remaining = Math.max(0, Math.ceil(deadline - (now + offset) / 1000));
  const acceptRefresh = useEffectEvent(display);
  useEffect(() => {
    if (!session || session.done || busy) return;
    let live = true;
    let checking = false;
    const version = generation.current;
    const sync = async () => {
      if (checking || inFlight.current) return;
      checking = true;
      try {
        const latest = await fetchSession(session.id);
        if (!live || version !== generation.current || latest.id !== session.id) return;
        await acceptRefresh(latest, version);
        if (version === generation.current) setError('');
      } catch {
        if (live && version === generation.current) setError('Reconnect and refresh this session.');
      } finally { checking = false; }
    };
    const timer = session.pending ? setInterval(() => void sync(), 4000)
      : deadline && !session.retry_grade ? setInterval(() => {
        const at = performance.now();
        setNow(at);
        if (at + offset >= deadline * 1000) {
          clearInterval(timer);
          void sync();
        }
      }, 1000) : undefined;
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void sync(); });
    return () => { live = false; clearInterval(timer); listener.remove(); };
  }, [deadline, session, busy, offset]);

  const sprint = (time: string) => {
    setBudget(time); setMode('exam');
    setCount(time === '5' ? '2' : time === '10' ? '5' : '10');
    setMinutes(String(Math.floor(Number(time) * 0.8)));
  };
  const start = () => run(async () => {
    const body = {
      ...(model ? { model } : {}), learner: LEARNER, topic: topic.trim(), mode, n: Number(count), difficulty,
      ...(mode === 'exam' ? { question_type: format } : {}),
      ...(mode === 'exam' && budget ? { revision_minutes: Number(budget) } : {}),
      minutes: mode === 'exam' ? Number(minutes) : 0, evidence, supports_drawing: false,
      ...(evidence === 'notes' && source ? { source } : {}),
    };
    return startPractice(body);
  });
  const submit = (text: string) => run(async () => {
    const next = await postJson<Session>(`/api/coach/sessions/${session!.id}/answers`, { learner: LEARNER, answer: text, index: session!.index, ...(session!.revision ? { revision: session!.revision } : {}), confidence: session!.retry_grade?.confidence ?? Number(confidence) });
    const graded = next.answers[next.answers.length - 1]?.result;
    if (graded && graded.score >= 70 && !next.done) haptics.success();
    recordStudy().catch(() => undefined);
    return next;
  });

  const dispute = async (index: number) => {
    if (!session?.done || inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError('');
    const disputed = !session.disputed?.includes(index);
    try {
      const updated = await postJson<Session>(`/api/coach/sessions/${session.id}/dispute`, { learner: LEARNER, index, disputed });
      setSession(updated);
      setSavedSession('');
    } catch (e) {
      setError((e as Error).message || 'Could not confirm that change. Please retry.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const saveCards = async () => {
    if (busy || !session?.done) return;
    setBusy(true); setError('');
    try {
      const deck = await postJson<Deck>(`/api/coach/sessions/${session.id}/corrections`, { learner: LEARNER });
      await cached(`deck:${deck.id}`, async () => deck);
      setSavedSession(session.id);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const finish = () => {
    if (!session || busy || session.done) return;
    Alert.alert('Submit exam now?', `${session.total - session.index} unanswered questions will score zero. You cannot reopen the exam.`, [
      { text: 'Keep working', style: 'cancel' },
      { text: 'Submit exam', style: 'destructive', onPress: () => void run(() =>
        postJson<Session>(`/api/coach/sessions/${session.id}/finish`, { learner: LEARNER, index: session.index, revision: session.revision ?? 0 })) },
    ]);
  };

  const last = session?.done ? undefined : session?.answers[session.answers.length - 1]?.result;
  const interview = session?.mode === 'interview' && !!session.planned;
  const completed = interview ? (session.base_answered ?? session.index) : (session?.index ?? 0);
  const planned = interview ? session.planned! : (session?.total ?? 1);
  const pace = session ? Math.floor(remaining / Math.max(1, session.total - session.index)) : 0;
  const average = session?.revision_plan?.average_seconds;
  const about = MODES.find(m => m.value === mode)!;
  const good = !session?.disputed?.length && (session?.summary?.score ?? 0) >= 70;

  return <Screen title="Coach" subtitle="Practise for the real thing." accent="coral">
    {!session && <Card>
      <ModelButton />
      <Field label="What are you preparing for?" accent="coral" value={topic} onChangeText={setTopic} placeholder="Data structures interview" />
      <TopicChips value={topic} onPick={setTopic} accent="coral" />
      <Segmented accent="coral" options={MODES.map(m => ({ value: m.value, label: m.label }))} value={mode} onChange={setMode} />
      <View style={[styles.about, { backgroundColor: colors.coralSoft }]}>
        <Icon name={about.icon} size={18} color={colors.coralDeep} />
        <Text style={[styles.aboutText, { color: colors.text }]}>{about.about}</Text>
      </View>
      {mode === 'review' && !historyFailed && (evidence !== 'notes' || !source) && weakTopics.length > 0 && <>
        <Body>Recent weak areas across subjects</Body>
        <Body muted>Choose one for a short recap. You can check the source before starting.</Body>
        {weakTopics.map(label => <Button key={label} variant="secondary" disabled={busy}
          label={`Practise ${label}`} onPress={() => { setTopic(label); setCount('2'); setMode('recap'); }} />)}
      </>}
      <Body>Question source</Body>
      <Segmented options={[{ value: 'notes', label: 'My notes' }, { value: 'general', label: 'General knowledge' }]} value={evidence} onChange={setEvidence} />
      {evidence === 'notes' && <NoteSource source={source} onChange={setSource} disabled={busy} />}
      {mode === 'exam' && <>
        <Body>Quick diagnostic with time for corrections</Body>
        <Segmented options={['5', '10', '20'].map(value => ({ value, label: value + ' min' }))} value={budget} onChange={sprint} />
        {budget && <Body>{count} questions · {minutes} minutes to answer · {Number(budget) - Number(minutes)} minutes for corrections. Generation and grading take extra time.</Body>}
      </>}
      <Body>Questions</Body>
      <Segmented options={['2', '5', '10'].map(value => ({ value, label: value }))} value={count} onChange={value => { if (budget) setMinutes(budget); setBudget(''); setCount(value); }} />
      <Segmented options={['easy', 'medium', 'hard'].map(value => ({ value, label: value }))} value={difficulty} onChange={setDifficulty} />
      {mode === 'exam' && <>
        <Body>Question format</Body>
        <Segmented options={[{ value: 'mixed', label: 'Mixed' }, { value: 'mcq', label: 'Choice' }, { value: 'short_answer', label: 'Written' }]} value={format} onChange={setFormat} />
      </>}
      {mode === 'interview' && <Body>{count} main questions and up to two follow-ups based on your answers.</Body>}
      {mode === 'exam' && !budget && <>
        <Body>Minutes to answer. Feedback appears at the end.</Body>
        <Segmented options={['5', '10', '20'].map(value => ({ value, label: value }))} value={minutes} onChange={value => { setBudget(''); setMinutes(value); }} />
      </>}
      <Button label={busy ? 'Preparing questions…' : 'Start practice'} accent="coral" icon={{ ios: 'play.fill', android: 'play_arrow' }}
        busy={busy} disabled={!topic.trim()} onPress={() => void start()} />
    </Card>}
    {!session && historyFailed && <>
      <Notice kind="error" text="Could not load practice history." />
      <Button label="Retry history" variant="secondary" disabled={busy} onPress={() => setHistoryAttempt(n => n + 1)} />
    </>}
    {!session && recent.map(item => <Button key={item.id} variant="secondary" disabled={busy}
      label={`${item.completed ? 'Results' : 'Resume'} · ${item.topic} · ${item.mode}`}
      onPress={() => void run(() => fetchSession(item.id))} />)}
    {session && <Card>
      <Body>{session.grounding === 'documents' ? 'From your notes' : 'General knowledge'}</Body>
      {session.sources?.map((s, i) => <Body key={i} muted>{s.source} · {s.page}</Body>)}
      {!!deadline && !session.done && !session.pending && !session.retry_grade && <Body>{remaining} seconds left · Marks shown at the end</Body>}
      {!!session.revision_plan && !session.done && !session.pending && !session.retry_grade && remaining > 0 &&
        <Body muted>About {pace} seconds per remaining question · {session.revision_plan.review_seconds / 60} min for corrections.
          {average != null && ` You averaged ${average} seconds.`}
          {average != null && average > pace && (session.total - session.index > 1
            ? ' Skip a hard question and return after the shorter ones.'
            : ' Give your conclusion first, then use the remaining time to explain it.')}
        </Body>}
      {session.pending && <Body>Answer received. Grading is in progress.</Body>}
      {session.retry_grade && <>
        <Body>Grading was interrupted. Your answer is saved and has no score yet.</Body>
        <Button label="Retry grading" busy={busy} onPress={() => void submit(session.retry_grade!.answer)} />
      </>}
      {!session.done && (session.pending || !!error) &&
        <Button label="Refresh session" disabled={busy} variant="secondary" onPress={() => void run(() => fetchSession(session.id))} />}
      <Button label="Practice history" variant="secondary" disabled={busy} onPress={() => { generation.current++; setError(''); setAnswer(''); setSession(null); }} />
    </Card>}
    {!!session?.notice && <Notice text={session.notice} />}
    <Notice text={error} kind="error" />

    {session && !session.done && <View style={styles.progress}>
      <Text style={[styles.progressText, { color: colors.textSecondary }]}>{session.question?.probe ? `Follow-up to question ${completed} of ${planned}` : `Question ${completed + 1} of ${planned}`}</Text>
      <ProgressBar value={completed / planned} accent="coral" label="Practice progress" />
    </View>}

    {last && <Animated.View key={`fb-${session?.answers.length}`} entering={reduced ? undefined : SUBTLE_REVEAL}>
      <Card tone="soft" accent={last.score >= 70 ? 'green' : 'amber'}>
        <View style={styles.scoreRow}>
          <ScoreBadge score={last.score} />
          <Text accessibilityRole="header" style={[styles.scoreTitle, { color: colors.text }]}>{`Score ${last.score}/100`}</Text>
        </View>
        <Body>{last.feedback}</Body>
        <FormattedStudy text={[last.feedback, last.hint].filter(Boolean).join('\n\n')} label="feedback" />
        {last.hint && <Body muted>{last.hint}</Body>}
      </Card>
    </Animated.View>}

    {session && !session.done && !session.pending && !session.retry_grade && session.question && <Animated.View key={session.question.key ?? `q-${session.index}`} entering={reduced ? undefined : REVEAL}>
      <Card>
        <Text accessibilityRole="header" style={[styles.question, { color: colors.text }]}>{session.question.question}</Text>
        <FormattedStudy text={questionText(session.question)} label="question" />
        <Body>Confidence</Body>
        <Segmented options={[{value: '1', label: 'Low'}, {value: '3', label: 'Medium'}, {value: '5', label: 'High'}]} value={confidence} onChange={setConfidence} />
        {session.question.type === 'true_false' || session.question.type === 'mcq'
          ? <ChoiceAnswers question={session.question} busy={busy} onSelect={submit} /> : <>
          <Field label="Your answer" accent="coral" value={answer} editable={!busy} onChangeText={text => {
            setAnswer(text);
            if (workspace) void writeScoped(draft(session), text).catch(() => setError('Could not save this draft.'));
          }} multiline style={styles.answer} />
          <Button label="Submit answer" accent="coral" icon={{ ios: 'paperplane.fill', android: 'send' }} busy={busy} disabled={!answer.trim()} onPress={() => void submit(answer.trim())} />
        </>}
        {session.mode === 'exam' && session.question.key && session.index + 1 < session.total &&
          <Button variant="secondary" label="Skip and revisit" disabled={busy} onPress={() => void run(() =>
            postJson<Session>(`/api/coach/sessions/${session.id}/defer`, { learner: LEARNER, index: session.index, revision: session.revision ?? 0 }))} />}
        {session.mode === 'exam' && <Button variant="secondary" label="Finish exam early" disabled={busy} onPress={finish} />}
      </Card>
    </Animated.View>}

    {session?.done && session.summary && <Animated.View entering={reduced ? undefined : REVEAL}><Card tone="soft" accent={good ? 'green' : 'coral'} style={styles.summary}>
      <Celebration play={good} />
      {session.summary.scored === 0 ? <Body>No questions left to score.</Body> : <>
      <ScoreBadge score={session.summary.score} large />
      <Text accessibilityRole="header" style={[styles.overall, { color: colors.text }]}>{`Overall ${session.summary.score}/100`}</Text></>}
      {!!session.disputed?.length && <Body muted>Excluded from progress · {session.disputed.length}. Saved decks stay unchanged.</Body>}
      {session.summary.attempted != null && <Body>{session.summary.attempted} attempted · {session.summary.missed} missed · {session.summary.unanswered} unanswered · {session.summary.timed_out} timed out</Body>}
      {session.summary.dimensions && <Card>
        <Body>Average written marks</Body>
        <Body>Reasoning {session.summary.dimensions.reasoning}/40 · Accuracy {session.summary.dimensions.accuracy}/40 · Clarity {session.summary.dimensions.clarity}/20</Body>
      </Card>}
      <RevisionReview session={session} />
      {session.summary.topics?.filter(t => !session.revision_plan || t.attempts !== 0).map(t => <Body key={t.topic}>{t.topic} · {t.score}/100 · {t.unanswered} unanswered</Body>)}
      {session.answers.map((a, i) => <View key={i} style={styles.actions}>
        <Body>{i + 1}. {a.question} · {session.disputed?.includes(i) ? 'Excluded' : `${a.result.score}/100`}</Body>
        <Body>Your answer · {a.answer_text ?? a.answer}</Body>
        <Body muted>{a.confidence ? `Confidence ${a.confidence}/5` : 'Confidence unknown'}</Body>
        {!!a.result.key_missed?.length && <Body>Review · {a.result.key_missed.join(', ')}</Body>}
        <FormattedStudy label={`review ${i + 1}`} text={[a.question, a.answer_text ?? a.answer, a.result.feedback, a.reference_text, a.explanation, a.result.hint].filter(Boolean).join('\n\n')} />
        <Body>{a.result.feedback}</Body>
        {a.citation && <Body muted>{a.citation.source} · {a.citation.page} · “{a.citation.quote}”</Body>}
        {a.reference && <Body>Reference · {a.reference_text ?? a.reference}</Body>}
        {a.explanation && <Body>{a.explanation}</Body>}
        {a.result.hint && <Body muted>{a.result.hint}</Body>}
        {a.result.rubric && <Body muted>Reasoning {a.result.rubric.reasoning}/40 · Accuracy {a.result.rubric.accuracy}/40 · Clarity {a.result.rubric.clarity}/20</Body>}
        {!session.disputed?.includes(i) && a.result.score < 70 && a.topic && a.topic.length <= 500 &&
          <Button label={`Practise question ${i + 1} topic · ${a.topic}`} variant="secondary" disabled={busy} onPress={() => {
            setSource(a.citation?.source || session.source || '');
            setEvidence(a.citation || session.grounding !== 'model-general knowledge' ? 'notes' : 'general');
            setTopic(a.topic!); setMode('recap'); setCount('2'); setSession(null);
          }} />}
        {session.disputed && <Button variant="secondary" disabled={busy}
          label={session.disputed.includes(i) ? `Restore question ${i + 1}` : `Dispute question ${i + 1} and exclude from score`}
          onPress={() => void dispute(i)} />}
      </View>)}
      {session.summary.skipped?.map((q, i) => <View key={i} style={styles.actions}>
        <Body>Unanswered · {q.question}</Body>
        <Body>Reference · {q.reference}</Body>
        {!!q.explanation && <Body>{q.explanation}</Body>}
        {q.citation && <Body muted>{q.citation.source} · {q.citation.page} · “{q.citation.quote}”</Body>}
      </View>)}
      <View style={styles.actions}>
        <Text style={[styles.actionsTitle, { color: colors.textSecondary }]}>What to do next</Text>
        {session.summary.next_actions.map((a, i) => <Body key={i}>{`• ${a}`}</Body>)}
      </View>
      {(session.answers.some((a, i) => !session.disputed?.includes(i) && a.result.score < 70) || !!session.summary.unanswered) &&
        (savedSession === session.id ? <Body>Corrections saved in Flashcards.</Body> :
          <Button label="Save correction cards" busy={busy} onPress={() => void saveCards()} />)}
      <Button disabled={busy} label="Review weak areas" accent="coral" onPress={() => {
        setSource(session.source ?? ''); setTopic(session.subject || session.topic || topic); setMode('review'); setCount('2');
        setEvidence(session.grounding === 'documents' ? 'notes' : 'general'); setSession(null);
      }} />
      <Button disabled={busy} label="Practise again" variant="secondary" accent="coral" icon={{ ios: 'arrow.clockwise', android: 'refresh' }} onPress={() => setSession(null)} />
    </Card></Animated.View>}
  </Screen>;
}

function ScoreBadge({ score, large }: { score: number; large?: boolean }) {
  const colors = useTheme();
  const color = score >= 70 ? colors.green : score >= 40 ? colors.amber : colors.coral;
  const size = large ? 76 : 44;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.badge, { width: size, height: size, borderRadius: size / 2, borderColor: color }]}>
    <Text style={[styles.badgeText, { color, fontSize: large ? 26 : 16 }]}>{score}</Text>
  </View>;
}

const styles = StyleSheet.create({
  about: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 12 },
  aboutText: { flex: 1, fontFamily: Fonts.body, fontSize: 15, lineHeight: 21 },
  progress: { gap: 8 },
  progressText: { fontFamily: Fonts.bodySemi, fontSize: 14 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scoreTitle: { fontFamily: Fonts.heading, fontSize: 18 },
  question: { fontFamily: Fonts.heading, fontSize: 20, lineHeight: 27, letterSpacing: -0.2, marginBottom: 4 },
  answer: { minHeight: 120, textAlignVertical: 'top' },
  summary: { alignItems: 'center', gap: 12, paddingVertical: 24, overflow: 'visible' },
  overall: { fontFamily: Fonts.display, fontSize: 26, letterSpacing: -0.6 },
  actions: { alignSelf: 'stretch', gap: 6 },
  actionsTitle: { fontFamily: Fonts.bodyBold, fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase' },
  badge: { borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: Fonts.display },
});


function ChoiceAnswers({ question, busy, onSelect }: {
  question: Question; busy: boolean; onSelect: (text: string) => void;
}) {
  if (question.type === 'true_false') return <>{['True', 'False'].map(text =>
    <Button key={text} label={text} disabled={busy} onPress={() => onSelect(text)} />)}</>;
  const choices = Object.entries(question.options ?? {});
  if (!choices.length) return <Notice kind="error" text="Options are missing. Reopen the session from practice history." />;
  return <>{choices.map(([letter, text]) =>
    <OptionButton key={letter} letter={letter} text={text} accent="coral" disabled={busy} onPress={() => onSelect(letter)} />)}</>;
}
