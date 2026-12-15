import { StudyArt } from '@/components/study-art';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { FormattedStudy, questionText } from '@/components/formatted-study';
import { Celebration } from '@/components/celebration';
import { NoteSource } from '@/components/note-source';
import { TopicChips } from '@/components/topic-chips';
import { ModelButton } from '@/components/model-button';
import { Body, Button, Card, Field, Notice, OptionButton, ProgressBar, Screen, Segmented, type OptionState } from '@/components/ui';
import { CASCADE, REVEAL, SUBTLE_REVEAL } from '@/constants/motion';
import { Fonts } from '@/constants/theme';
import { useModel } from '@/hooks/use-model';
import { useTheme } from '@/hooks/use-theme';
import { postJson } from '@/utils/api';
import { haptics } from '@/utils/haptics';
import { recordStudy } from '@/utils/streak';

interface Question { citation?: { source: string; page: string | number; quote: string }; question: string; options: Record<string, string>; correct: string; explanation?: string; source?: string }

function usable(q: Question) {
  if (!q || typeof q.question !== 'string' || !q.question.trim() ||
      typeof q.correct !== 'string' || !q.options || typeof q.options !== 'object' ||
      !Object.prototype.hasOwnProperty.call(q.options, q.correct)) return false;
  const options = Object.entries(q.options);
  if (options.length < 2 || options.some(([key, text]) =>
    !/^[A-Z]$/.test(key) || typeof text !== 'string' || !text.trim())) return false;
  if (q.explanation != null && typeof q.explanation !== 'string') return false;
  if (q.citation != null && (typeof q.citation.source !== 'string' ||
      typeof q.citation.quote !== 'string' || !['string', 'number'].includes(typeof q.citation.page))) return false;
  return new Set(options.map(([, text]) => text.trim().replace(/\s+/g, ' ').toLowerCase())).size === options.length;
}

export function Quiz() {
  const { model } = useModel();
  const colors = useTheme();
  const reduced = useReducedMotion();
  const [source, setSource] = useState('');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState<'5' | '10'>('5');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [firstAttempt, setFirstAttempt] = useState('');
  const generating = useRef<AbortController | null>(null);
  const [plan, setPlan] = useState<{ topic: string; source: string; n: number } | null>(null);
  useEffect(() => () => generating.current?.abort(), []);
  const cancel = () => {
    generating.current?.abort();
    generating.current = null;
    setBusy(false);
  };
  const answeredRows = useRef(new Set<number>());

  const begin = (rows: Question[], original = '') => {
    answeredRows.current = new Set();
    setQuestions(rows);
    setAnswers({});
    setFirstAttempt(original);
    setError('');
  };

  const generate = async (append = false) => {
    const target = append ? plan : { topic: topic.trim(), source, n: Number(count) };
    if (generating.current || !target?.topic) return;
    const controller = new AbortController();
    generating.current = controller;
    const previous = append ? questions : [];
    const remaining = target.n - previous.length;
    setBusy(true); setError('');
    try {
      const response = await postJson<Question[]>('/api/quiz/generate', {
        ...(model ? { model } : {}), topic: target.topic, ...(target.source ? { source: target.source } : {}), n: remaining,
        ...(append ? { exclude_questions: previous.map(q => q.question) } : {}), question_type: 'mcq',
      }, controller.signal);
      if (controller.signal.aborted) return;
      const normalize = (q: Question) => q.question.trim().replace(/\s+/g, ' ').toLowerCase();
      const seen = new Set(previous.map(normalize));
      const next = Array.isArray(response) ? response.filter(usable).filter(q => {
        const key = normalize(q);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, remaining) : [];
      if (!next.length) throw new Error('No usable questions returned. Check your notes and try again.');
      setPlan(target);
      if (append) setQuestions([...previous, ...next]);
      else begin(next);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      if (generating.current === controller) {
        generating.current = null; setBusy(false);
      }
    }
  };

  const choose = (i: number, letter: string) => {
    const rows = answeredRows.current;
    if (generating.current || rows.has(i)) return;
    rows.add(i);
    if (letter === questions[i].correct) haptics.success(); else haptics.error();
    setAnswers(a => ({ ...a, [i]: letter }));
    if (!firstAttempt) void recordStudy().catch(() => {
      if (rows === answeredRows.current) setError('Answer marked. Could not save daily progress on this device.');
    });
  };

  const answered = Object.keys(answers).length;
  const score = questions.reduce((n, q, i) => n + (answers[i] && answers[i] === q.correct ? 1 : 0), 0);
  const finished = questions.length > 0 && answered === questions.length;
  const ratio = questions.length ? score / questions.length : 0;
  const stateOf = (q: Question, i: number, letter: string): OptionState => {
    const chosen = answers[i];
    if (!chosen) return 'idle';
    if (letter === q.correct) return 'correct';
    return letter === chosen ? 'wrong' : 'dim';
  };

  return <Screen title="Quiz" subtitle="Test yourself in a few minutes." accent="amber" right={<StudyArt name="quiz" size={62} />}>
    <Card>
      <ModelButton />
      <Field label="Topic" accent="amber" value={topic} onChangeText={setTopic} placeholder="Photosynthesis, SQL joins, …" />
      <TopicChips value={topic} onPick={setTopic} accent="amber" />
      <NoteSource source={source} onChange={setSource} disabled={busy} />
      <Segmented accent="amber" options={[{ value: '5', label: '5 questions' }, { value: '10', label: '10 questions' }]} value={count} onChange={setCount} />
      <Button label={busy ? 'Writing your quiz…' : 'Make a quiz'} accent="amber" icon={{ ios: 'wand.and.stars', android: 'auto_fix_high' }}
        busy={busy} disabled={!topic.trim()} onPress={() => void generate()} />
    </Card>
    {busy && <Card>
      <Body muted>Work already started may use credits.</Body>
      <Button label="Stop waiting" variant="secondary" onPress={cancel} />
    </Card>}
    <Notice text={error} kind="error" />
    {plan && !firstAttempt && questions.length > 0 && questions.length < plan.n && <Card>
      <Body muted>{`Only ${questions.length} of ${plan.n} questions were ready for ${plan.topic}. Extra questions may use credits.`}</Body>
      <Button label={`Generate remaining ${plan.n - questions.length}`} variant="secondary"
        disabled={busy} onPress={() => void generate(true)} />
    </Card>}

    {!!firstAttempt && <Body muted>{firstAttempt} · Practising missed questions only.</Body>}
    {questions.length > 0 && <View style={styles.progress}>
      <Text style={[styles.progressText, { color: colors.textSecondary }]}>{`${answered} of ${questions.length} answered`}</Text>
      <ProgressBar value={answered / questions.length} accent="amber" label="Quiz progress" />
    </View>}

    {questions.map((q, i) => <Animated.View key={`${firstAttempt}-${q.question}-${i}`} entering={reduced ? undefined : CASCADE[Math.min(i, CASCADE.length - 1)]}>
      <Card>
        <View style={styles.qHead}>
          <View style={[styles.number, { backgroundColor: colors.amberSoft }]}><Text style={[styles.numberText, { color: colors.amberDeep }]}>{i + 1}</Text></View>
          <Text accessibilityRole="header" style={[styles.question, { color: colors.text }]}>{q.question}</Text>
        </View>
        <FormattedStudy text={questionText(q)} label={`question ${i + 1}`} />
        {answers[i] && q.citation && <Body muted>{q.citation.source} · {q.citation.page} · “{q.citation.quote}”</Body>}
        {Object.entries(q.options ?? {}).map(([letter, text]) => <OptionButton key={letter} letter={letter} text={text} accent="amber"
          state={stateOf(q, i, letter)} disabled={busy || !!answers[i]} onPress={() => choose(i, letter)} />)}
        {answers[i] && <Animated.View entering={reduced ? undefined : SUBTLE_REVEAL} style={[styles.feedback, { backgroundColor: answers[i] === q.correct ? colors.successSoft : colors.dangerSoft }]}>
          <Body>{answers[i] === q.correct ? 'Correct.' : `Not quite: the answer is ${q.correct}.`} {q.explanation ?? ''}</Body>
          <FormattedStudy text={q.explanation ?? ''} label={`explanation ${i + 1}`} />
        </Animated.View>}
      </Card>
    </Animated.View>)}

    {finished && <Animated.View entering={reduced ? undefined : REVEAL}><Card tone="soft" accent={ratio >= 0.6 ? 'green' : 'amber'} style={styles.result}>
      {/* Silent: the last answer already gave its haptic in this same moment. */}
      <Celebration play={ratio >= 0.6} haptic={false} />
      <StudyArt name={ratio >= 0.6 ? 'trophy' : 'sprout'} size={92} />
      <Text style={[styles.scoreBig, { color: colors.text }]}>{`${Math.round(ratio * 100)}%`}</Text>
      <Notice text={`${firstAttempt ? 'Retry score' : 'You scored'} ${score} of ${questions.length}.`} />
      <Body muted center>{ratio === 1 ? 'All correct this round. Try fresh questions to check your understanding.' : ratio >= 0.6 ? 'Nice work. Review the ones you missed and go again.' : 'Every miss is a lesson. Try another round.'}</Body>
      {score < questions.length && <Button label="Retry missed questions" disabled={busy} accent="amber"
        onPress={() => begin(questions.filter((q, i) => answers[i] !== q.correct),
          firstAttempt || `First attempt ${score} of ${questions.length}`)} />}
      <Button label="New quiz" variant="secondary" disabled={busy} accent="amber" onPress={() => begin([])} />
    </Card></Animated.View>}
  </Screen>;
}

const styles = StyleSheet.create({
  progress: { gap: 8 },
  progressText: { fontFamily: Fonts.bodySemi, fontSize: 14 },
  qHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginBottom: 4 },
  number: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontFamily: Fonts.display, fontSize: 15 },
  question: { flex: 1, fontFamily: Fonts.heading, fontSize: 18, lineHeight: 24 },
  feedback: { borderRadius: 12, padding: 12 },
  result: { alignItems: 'center', gap: 12, paddingVertical: 24, overflow: 'visible' },
  scoreBig: { fontFamily: Fonts.display, fontSize: 44, letterSpacing: -1.5 },
});
