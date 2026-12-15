import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { answerBuffer, followReader } from '@/utils/answer-flow';
import { Avatar } from '@/components/avatar';
import { MasteryDial } from '@/components/illustrations';
import Markdown from '@/components/markdown';
import { Body, Button, Card, Field, Icon, Notice, Pill, PressableScale, Screen, Segmented, type IconName } from '@/components/ui';
import { EASE_IN_OUT, EASE_OUT } from '@/constants/motion';
import { accentColors, Fonts, Radius } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { getJson, postJson, stream } from '@/utils/api';
import { haptics } from '@/utils/haptics';
import { currentStreak, recordStudy, todayCount } from '@/utils/streak';
import { studyIdeas } from '@/utils/suggestions';
import { pickAndUpload, type Job } from '@/utils/upload';

type Mode = 'notes' | 'tutor' | 'code';
interface Message { role: 'you' | 'pal'; text: string; sources?: string[]; incomplete?: 'Stopped' | 'Failed' | 'Interrupted' }

const MODES: Record<Mode, { label: string; icon: IconName; path: string; body: (text: string, thread: string) => object; hint: string }> = {
  notes: { label: 'My notes', icon: { ios: 'doc.text.fill', android: 'description' }, path: '/api/chat/stream',
    body: (q, t) => ({ question: q, session_id: t }), hint: 'Ask about the notes you added.' },
  tutor: { label: 'Tutor', icon: { ios: 'graduationcap.fill', android: 'school' }, path: '/api/agent/stream',
    body: (m, t) => ({ message: m, thread_id: t }), hint: 'A tutor that can quiz you and explain.' },
  code: { label: 'Code', icon: { ios: 'chevron.left.forwardslash.chevron.right', android: 'code' }, path: '/api/code-chat/stream',
    body: (m, t) => ({ message: m, thread_id: t }), hint: 'Debugging, design and trade-offs.' },
};
const AnswerMarkdown = memo(function AnswerMarkdown({ text, dark }: { text: string; dark: boolean }) {
  return <Markdown text={text} dark={dark} dom={{ matchContents: true, scrollEnabled: false }} />;
});

const isActive = (j: Job) => j.state === 'running' || j.state === 'pending';
const newThread = () => Math.random().toString(36).slice(2, 12);
const greeting = (hour: number) => hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
const ENTER_BUBBLE = FadeInDown.duration(150).easing(EASE_OUT).withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] });

function ScanPreview({ job }: { job: Job }) {
  const [preview, setPreview] = useState<{ text: string; possible_labels: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const check = async () => {
    if (preview) { setPreview(null); return; }
    setFailed(false);
    setLoading(true);
    try {
      setPreview(await getJson<{ text: string; possible_labels: string }>(
        `/api/kb/jobs/${encodeURIComponent(job.id)}/preview`));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };
  return <>
    <Button variant="secondary" busy={loading} label={preview ? 'Hide extracted text' :
      `Check extracted text from ${job.source || 'scan'}`} onPress={() => void check()} />
    {failed && <Notice kind="error" text="Could not load this scan. Check your connection or upload a clearer copy." />}
    {preview && <>
      <Body muted>First excerpt only. Check symbols and numbers against your original before practising.</Body>
      <Body>{preview.text}</Body>
      {!!preview.possible_labels && <>
        <Body muted>Unverified labels · excluded from practice</Body>
        <Body>{preview.possible_labels}</Body>
      </>}
    </>}
  </>;
}

export function Study() {
  const colors = useTheme();
  const dark = useColorScheme() === 'dark';
  const { profile, workspace } = useProfile();
  const accent = profile.accent;
  const { gradient, ink } = accentColors(colors, accent);
  const name = profile.display_name.trim();
  const [mode, setMode] = useState<Mode>('notes');
  const [threads, setThreads] = useState<Record<Mode, string>>(() => ({ notes: newThread(), tutor: newThread(), code: newThread() }));
  const [histories, setHistories] = useState<Record<Mode, Message[]>>({ notes: [], tutor: [], code: [] });
  const messages = histories[mode];
  // Each queued update belongs to the originating conversation, even across a tab change.
  const setMessages = (change: (rows: Message[]) => Message[]) =>
    setHistories(all => ({ ...all, [mode]: change(all[mode]) }));
  const appendToLast = (change: (m: Message) => Message) =>
    setMessages(rows => rows.length ? [...rows.slice(0, -1), change(rows[rows.length - 1])] : rows);
  const drafts = useRef<Partial<Record<Mode, string>>>({});
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobError, setJobError] = useState('');
  const [reload, setReload] = useState(0);
  const remember = (job: Job) => setJobs(old => [job, ...old.filter(j => j.id !== job.id)]);
  const [uploading, setUploading] = useState(false);
  const activeIds = jobs.filter(isActive).map(j => j.id).sort().join(',');
  const indexing = !!activeIds;
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [streak, setStreak] = useState(0);
  const [today, setToday] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const reduced = useReducedMotion();
  const [showLatest, setShowLatest] = useState(false);
  const [reader] = useState(() => followReader(setShowLatest));
  const followAnswer = useCallback(() => reader.changed(animated => scroll.current?.scrollToEnd({ animated })), [reader]);
  const buffer = useRef<ReturnType<typeof answerBuffer> | null>(null);
  const scrollEvents = useMemo(() => {
    const position = ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>, end = false) =>
      reader.position(e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y - (e.contentInset?.bottom ?? 0), end);
    return { onScrollBeginDrag: reader.begin, onScroll: position, scrollEventThrottle: 32,
      onScrollEndDrag: (e: NativeSyntheticEvent<NativeScrollEvent>) => position(e, true),
      onMomentumScrollEnd: (e: NativeSyntheticEvent<NativeScrollEvent>) => position(e, true) };
  }, [reader]);

  const refreshProgress = useCallback(() => {
    currentStreak().then(s => setStreak(s.days)).catch(() => undefined);
    todayCount().then(setToday).catch(() => undefined);
  }, []);
  useEffect(() => { refreshProgress(); }, [refreshProgress]);
  const hello = useMemo(() => greeting(new Date().getHours()), []);

  useEffect(() => () => {
    reader.cancel(); buffer.current?.cancel(); abort.current?.abort(); abort.current = null;
  }, [reader]);

  // The workspace queue survives a process restart. Never let an earlier list overwrite
  // an upload or retry that was accepted in the meantime.
  useEffect(() => {
    if (uploading || mode !== 'notes') return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const { jobs: next } = await getJson<{ jobs: Job[] }>('/api/kb/jobs');
        if (!live) return;
        setJobs(next);
        setJobError('');
        if (next.some(isActive)) timer = setTimeout(check, 3000);
        if (indexing && next.some(j => activeIds.split(',').includes(j.id) && j.state === 'completed' && (j.result?.chunks_added ?? 0) > 0)) haptics.success();
      } catch {
        if (!live) return;
        setJobError('Indexing status unavailable. Check your connection before uploading again.');
        if (indexing) timer = setTimeout(check, 10000);
      }
    };
    if (indexing) timer = setTimeout(check, 3000);
    else void check();
    return () => { live = false; clearTimeout(timer); };
  }, [activeIds, indexing, uploading, mode, reload]);

  const stop = () => {
    if (!abort.current) return;
    abort.current.abort();
    abort.current = null;
    buffer.current?.finish();
    buffer.current = null;
    appendToLast(m => ({ ...m, incomplete: 'Stopped' }));
    setBusy(false);
  };

  const send = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy || abort.current) return;
    if (mode === 'notes' && (uploading || indexing)) { setNotice('Wait for indexing to finish before asking about this file.'); return; }
    reader.reset(!reduced);
    setInput(''); setError(''); setBusy(true);
    setMessages(m => [...m, { role: 'you', text }, { role: 'pal', text: '' }]);
    let failed = false, received = false;
    const controller = new AbortController();
    abort.current = controller;
    const chunks = answerBuffer(chunk => appendToLast(m => ({ ...m, text: m.text + chunk })));
    buffer.current = chunks;
    try {
      await stream(MODES[mode].path, MODES[mode].body(text, threads[mode]), event => {
        if (controller.signal.aborted || failed) return;
        if (event.type === 'token' && event.text.trim()) received = true;
        if (event.type === 'token') chunks.push(event.text);
        if (event.type === 'sources') appendToLast(m => ({ ...m, sources: event.sources.map(s => s.source) }));
        if (event.type === 'error') { failed = true; setError(event.message); }
      }, controller.signal);
      if (controller.signal.aborted) return;
      if (received && !failed) recordStudy().then(refreshProgress).catch(() => undefined);
      else {
        appendToLast(m => ({ ...m, incomplete: 'Failed' }));
        if (!failed) setError('No answer was returned. Try again.');
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        const reason = received && !failed ? 'Interrupted' : 'Failed';
        appendToLast(m => ({ ...m, incomplete: reason }));
        if (!failed) setError((e as Error).message);
      }
    } finally {
      if (abort.current === controller) {
        chunks.finish();
        buffer.current = null;
        setBusy(false);
        abort.current = null;
      }
    }
  };

  const upload = async () => {
    setError(''); setNotice(''); setUploading(true);
    try {
      const queued = await pickAndUpload();
      if (queued) remember(queued);
    } catch (e) {
      setError((e as Error).message);
    } finally { setUploading(false); }
  };

  const current = MODES[mode];
  const ideas = studyIdeas(mode, profile);
  const goalDone = today >= profile.daily_goal;

  const latest = showLatest && messages.length > 0 ? (
    <Animated.View entering={reduced ? undefined : ENTER_BUBBLE}>
      <Button variant="secondary" compact label="Latest reply" accent={accent}
        icon={{ ios: 'arrow.down', android: 'arrow_downward' }}
        onPress={() => { reader.reset(!reduced); followAnswer(); }} />
    </Animated.View>
  ) : undefined;
  return <Screen floating={latest} title="Study" accent={accent} scrollRef={scroll} scrollEvents={scrollEvents} onContentSizeChange={messages.length ? followAnswer : undefined}
    eyebrow={<Text style={[styles.eyebrow, { color: colors.textSecondary }]}>{name ? `${hello}, ${name}` : hello}</Text>}
    right={<Avatar seed={`${workspace}:${profile.avatar_seed}`} name={name} size={46} label={name ? `${name}'s avatar` : 'Your avatar'} />}>
    {messages.length === 0 && <Card style={styles.today}>
      <MasteryDial value={Math.min(1, today / Math.max(1, profile.daily_goal))} size={84} color={colors[accent]} track={colors.backgroundSelected}>
        <Text style={[styles.todayCount, { color: colors.text }]}>{today}</Text>
      </MasteryDial>
      <View style={styles.flex}>
        <Text style={[styles.todayTitle, { color: colors.text }]}>{goalDone ? 'Daily goal reached' : `${Math.max(0, profile.daily_goal - today)} to go today`}</Text>
        <Text style={[styles.todayDetail, { color: colors.textSecondary }]}>{`${today} of ${profile.daily_goal} today`}</Text>
        <Pill accent={streak > 0 ? 'amber' : accent} icon={{ ios: 'flame.fill', android: 'local_fire_department' }}
          label={streak > 0 ? `${streak}-day streak` : 'Start a streak today'} />
      </View>
    </Card>}
    <Segmented accent={accent} options={(Object.keys(MODES) as Mode[]).map(m => ({ value: m, label: MODES[m].label, icon: MODES[m].icon }))} value={mode}
      onChange={m => {
        if (m === mode) return;
        stop();
        reader.reset(false);
        drafts.current[mode] = input;
        setInput(drafts.current[m] ?? '');
        setMode(m);
        setError('');
      }} />
    {!!messages.length && !busy && <Button label="New conversation" variant="ghost" compact accent={accent} onPress={() => {
      reader.reset(false);
      setThreads(all => ({ ...all, [mode]: newThread() }));
      setMessages(() => []);
      setError('');
    }} />}

    {messages.length === 0 ? <Card tone="soft" accent={accent} style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: gradient[0] }]}><Icon name={current.icon} size={26} color="#ffffff" /></View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{current.hint}</Text>
      <View style={styles.ideas}>
        {ideas.map(idea => <PressableScale key={idea} onPress={() => setInput(idea)} accessibilityLabel={`Use suggestion: ${idea}`}
          style={[styles.idea, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Icon name={{ ios: 'sparkle', android: 'auto_awesome' }} size={14} color={ink} />
          <Text style={[styles.ideaText, { color: colors.text }]}>{idea}</Text>
        </PressableScale>)}
      </View>
      {mode === 'notes' && <Button label="Add notes (PDF or photo)" variant="secondary" accent={accent} icon={{ ios: 'plus.circle.fill', android: 'add_circle' }} disabled={uploading || indexing} onPress={() => void upload()} />}
    </Card> : messages.map((m, i) => <Animated.View key={`${mode}-${i}`} entering={reduced || i < messages.length - 2 ? undefined : ENTER_BUBBLE}>
      {m.role === 'you'
        ? <View style={[styles.mine, { backgroundColor: gradient[0] }]}><Text style={styles.mineText}>{m.text}</Text></View>
        : <View style={styles.palRow}>
          <View style={[styles.avatar, { backgroundColor: colors.brand }]}><View style={[styles.avatarInner, { backgroundColor: colors.mint }]} /></View>
          <View style={[styles.theirs, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {m.text ? <AnswerMarkdown text={m.text} dark={dark} />
              : busy && i === messages.length - 1 ? <Typing color={ink} /> : null}
            {m.incomplete && <Body muted>{m.incomplete} · incomplete reply</Body>}
            {m.incomplete && i === messages.length - 1 && !busy && !input && <Button variant="secondary" compact
              label="Edit and retry" onPress={() => setInput(messages[i - 1].text)} />}
            {!!m.sources?.length && <View style={styles.sources}>
              <Icon name={{ ios: 'doc.text', android: 'description' }} size={13} color={colors.textSecondary} />
              <Text style={[styles.sourcesText, { color: colors.textSecondary }]}>Sources: {m.sources.join(', ')}</Text>
            </View>}
          </View>
        </View>}
    </Animated.View>)}

    {mode === 'notes' && <>
      <Notice text={notice} />
      {jobError && <>
        <Notice text={jobError} kind="error" />
        <Button label="Check indexing" variant="secondary" onPress={() => setReload(n => n + 1)} />
      </>}
      {jobs.filter((job, i) => i < 3 || job.state !== 'completed').map(job => <Card key={job.id}>
        <Body>{job.source || `Job ${job.id.slice(0, 8)}`}</Body>
        {isActive(job) && <Body>{job.state === 'pending' ? 'Queued for indexing.' : 'Your file is being read.'}</Body>}
        {job.state === 'completed' && <Body>{(job.result?.chunks_added ?? 0) > 0
          ? `Indexed · ${job.result?.chunks_added} new chunks.`
          : 'No new text indexed. Check existing sources or try a clearer copy.'}</Body>}
        {job.state === 'completed' && job.result?.ocr_preview && <ScanPreview job={job} />}
        {job.state === 'failed' && <>
          <Notice kind="error" text={job.error || 'Indexing failed.'} />
          <Button label={`Retry indexing ${job.source || job.id.slice(0, 8)}`} disabled={uploading} onPress={() => {
            setUploading(true);
            setError('');
            postJson<Job>(`/api/kb/jobs/${job.id}/retry`, {}).then(remember)
              .catch(e => setError(e.message)).finally(() => setUploading(false));
          }} />
        </>}
      </Card>)}
    </>}
    <Notice text={error} kind="error" />
    {messages.length > 0 && mode === 'notes' && <Button label="Add notes (PDF or photo)" variant="ghost" accent={accent} compact icon={{ ios: 'plus.circle', android: 'add_circle' }} disabled={uploading || indexing} onPress={() => void upload()} />}

    <View style={[styles.composer, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow }]}>
      <View style={styles.flex}>
        <Field label="Your question" hideLabel value={input} onChangeText={setInput} multiline editable={!busy}
          placeholder="Ask anything…" style={styles.composerInput} />
      </View>
      {busy
        ? <SendButton label="Stop" icon={{ ios: 'stop.fill', android: 'stop' }} color={accentColors(colors, 'coral').gradient[0]} onPress={stop} />
        : <SendButton label="Send" icon={{ ios: 'arrow.up', android: 'arrow_upward' }} color={gradient[0]} disabled={!input.trim()} onPress={() => void send()} />}
    </View>
  </Screen>;
}

function SendButton({ label, icon, color, onPress, disabled }: { label: string; icon: IconName; color: string; onPress: () => void; disabled?: boolean }) {
  return <PressableScale onPress={onPress} disabled={disabled} accessibilityLabel={label} style={[styles.send, { backgroundColor: color }, disabled && styles.dim]}>
    <Icon name={icon} size={20} color="#ffffff" />
  </PressableScale>;
}

/** Three dots that bounce while the first words are on their way (screen readers hear "Thinking…"). */
function Typing({ color }: { color: string }) {
  return <View accessible accessibilityLabel="Thinking…" style={styles.typing}>{[0, 1, 2].map(i => <Dot key={i} index={i} color={color} />)}</View>;
}

function Dot({ index, color }: { index: number; color: string }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    y.set(withDelay(index * 120, withRepeat(withSequence(withTiming(-5, { duration: 260, easing: EASE_OUT }), withTiming(0, { duration: 260, easing: EASE_IN_OUT }), withTiming(0, { duration: 300 })), -1)));
  }, [index, reduced, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }], opacity: 0.45 + Math.abs(y.get()) / 10 }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  eyebrow: { fontFamily: Fonts.bodySemi, fontSize: 15 },
  today: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  todayCount: { fontFamily: Fonts.display, fontSize: 24, letterSpacing: -0.6 },
  todayTitle: { fontFamily: Fonts.heading, fontSize: 18 },
  todayDetail: { fontFamily: Fonts.body, fontSize: 15, marginBottom: 6 },
  empty: { alignItems: 'center', gap: 14, paddingVertical: 24 },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', transform: [{ rotateZ: '-6deg' }] },
  emptyTitle: { fontFamily: Fonts.heading, fontSize: 18, textAlign: 'center' },
  ideas: { alignSelf: 'stretch', gap: 8 },
  idea: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: Radius.md, borderWidth: StyleSheet.hairlineWidth },
  ideaText: { flex: 1, fontFamily: Fonts.bodySemi, fontSize: 15 },
  mine: { alignSelf: 'flex-end', maxWidth: '85%', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 20, borderBottomRightRadius: 6 },
  mineText: { color: '#ffffff', fontFamily: Fonts.body, fontSize: 17, lineHeight: 23 },
  palRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  avatar: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', transform: [{ rotateZ: '45deg' }], marginTop: 4 },
  avatarInner: { width: 13, height: 13, borderRadius: 3 },
  theirs: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 20, borderTopLeftRadius: 6, borderWidth: StyleSheet.hairlineWidth, gap: 8 },
  sources: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sourcesText: { fontFamily: Fonts.bodySemi, fontSize: 13 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 6, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  composerInput: { borderWidth: 0, minHeight: 44, maxHeight: 140, backgroundColor: 'transparent', paddingVertical: 10 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.4 },
  typing: { flexDirection: 'row', gap: 5, paddingVertical: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
