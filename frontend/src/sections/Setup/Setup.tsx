/**
 * "Make it yours" on the web: the same five steps as the phone app (name, goal, subjects and level,
 * daily goal, look). Shown after sign-in until the profile is set up, and at /setup?edit=1 to edit.
 * Steps enter from the side they come from (240ms strong ease-out; none under reduced motion), focus
 * moves to each step's heading for keyboard and screen-reader users, and Enter continues.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ACCENT_COLOURS, type Profile } from '../../api/profile';
import { Gallery, Glyph, Preview } from './PortraitStudio';
import { portraitSeed, portraits } from '../../../../mobile/portraits/catalog';
import { useProfile } from '../../profile/ProfileContext';
import styles from './Setup.module.css';

export const POPULAR_SUBJECTS = ['Biology', 'Chemistry', 'Physics', 'Mathematics', 'Computer science', 'Economics',
  'Business', 'History', 'Medicine', 'Law', 'English', 'Engineering'];
const GOALS: { value: Profile['goal']; title: string; detail: string }[] = [
  { value: 'exam', title: 'Ace an exam', detail: 'Recall, exam-style questions and timing.' },
  { value: 'interview', title: 'Nail interviews', detail: 'Explain clearly and handle follow-ups.' },
  { value: 'understand', title: 'Understand deeply', detail: 'Intuition first, then the detail.' },
];
const PACES = [{ value: 5, title: 'Light' }, { value: 10, title: 'Steady' }, { value: 20, title: 'Focused' }, { value: 40, title: 'Intense' }];
const LEVELS: Profile['level'][] = ['beginner', 'intermediate', 'advanced'];
const STEPS = 5;

export function Setup() {
  const context = useProfile();
  if (context.status === 'loading') return <main className={styles.loading} role="status">Loading your profile…</main>;
  if (context.status !== 'ready') return <main className={styles.loading}>
    <p role="alert">Couldn’t load your profile. Your settings are safe.</p>
    <button className={styles.ghost} onClick={() => window.location.reload()}>Try again</button>
  </main>;
  return <Editor key={context.workspace} {...context} />;
}

function Editor({ profile, workspace, save }: ReturnType<typeof useProfile>) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editing = params.get('edit') === '1';
  const direct = editing && profile.onboarded && params.get('avatar') === '1';
  const [draft, setDraft] = useState<Profile>(() => ({ ...profile, avatar_seed: profile.onboarded || profile.avatar_seed ? profile.avatar_seed : portraitSeed(portraits[0], profile.accent) }));
  const [step, setStep] = useState(direct ? 4 : 0);
  const [returnTo, setReturnTo] = useState<number | null>(null);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  const set = (changes: Partial<Profile>) => setDraft(d => ({ ...d, ...changes }));
  const colour = ACCENT_COLOURS[draft.accent];

  useEffect(() => {                                 // move focus to the new step (not on first paint)
    if (previous.current === step) return;
    previous.current = step;
    heading.current?.focus();
  }, [step]);
  useEffect(() => { document.title = `${editing ? 'Edit profile' : 'Make it yours'} · Tayarishe`; }, [editing]);
  useEffect(() => {                                 // first-time setup hands over once the profile is set up
    if (!editing && !busy && profile.onboarded) navigate('/prepare', { replace: true });
  }, [editing, busy, profile.onboarded, navigate]);

  const go = (to: number) => { setError(''); setDirection(to > step ? 'forward' : 'back'); setStep(to); };
  const canContinue = step === 0 ? draft.display_name.trim().length > 0 : step === 2 ? draft.subjects.length > 0 : true;
  const saving = useRef(false);
  const finish = async (asIs = false) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true); setError('');
    try {
      await save(direct ? { avatar_seed: draft.avatar_seed, accent: draft.accent }
        : { ...(asIs ? profile : draft), avatar_seed: draft.avatar_seed, accent: draft.accent, onboarded: true });
      navigate(editing ? '/account' : '/prepare', { replace: true });
    } catch (e) {
      setError((e as Error).message || 'Could not save. Please retry.');
      saving.current = false;
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canContinue || busy) return;
    if (returnTo !== null) { go(returnTo); setReturnTo(null); return; }
    if (step < STEPS - 1) go(step + 1); else void finish();
  };
  const has = (s: string) => draft.subjects.some(x => x.toLowerCase() === s.toLowerCase());
  const toggle = (s: string) => set({
    subjects: has(s) ? draft.subjects.filter(x => x.toLowerCase() !== s.toLowerCase()) : draft.subjects.length < 6 ? [...draft.subjects, s] : draft.subjects,
  });
  const addCustom = () => { const s = custom.trim().slice(0, 60); if (s) { if (!has(s)) toggle(s); setCustom(''); } };
  const name = draft.display_name.trim();

  const titles = [
    ['What should we call you?', 'Choose a name for your study space.'],
    [`What are you working toward${name ? `, ${name}` : ''}?`, 'Your tutor adapts its questions and feedback to this.'],
    ['What are you studying?', 'Pick up to six. Your answers, quizzes and cards start here.'],
    ['How much each day?', 'Answers, cards and questions all count. You can change this any time.'],
    ['Pick your avatar', 'Choose a character, pose and colour.'],
  ];

  const picking = step === 4;
  const progress = returnTo ?? step;
  const action = returnTo !== null ? 'Done' : !picking ? 'Continue' : busy ? 'Saving…' : editing ? 'Save changes' : 'Start learning';
  const back = () => {
    if (returnTo !== null) { go(returnTo); setReturnTo(null); }
    else if (direct || step === 0) navigate('/account');
    else go(step - 1);
  };
  return <main className={styles.page} style={{ '--setup-vivid': colour.vivid, '--setup-accent': colour.main,
      '--setup-soft': colour.soft, '--setup-deep': colour.deep } as React.CSSProperties}>
    <header className={styles.header}>
      <img alt="Tayarishe" width="140" height="36" src="/brand/logo.png" />
      {editing ? <button type="button" className={styles.ghost} onClick={() => navigate('/account')} disabled={busy}>Cancel</button>
        : <button type="button" className={styles.ghost} onClick={() => void finish(true)} disabled={busy}>Skip for now</button>}
    </header>
    <form onSubmit={submit} noValidate className={styles.shell}>
      <fieldset className={styles.layout} disabled={busy} data-preview={step === 0 || picking}>
        <Preview draft={draft} set={set} workspace={workspace} picking={picking} open={() => { setReturnTo(step); go(4); }} />
        <div className={styles.controls}>
          {!direct && <div className={styles.top}>
            {step > 0 && returnTo === null && <button type="button" className={styles.ghost} onClick={back}>‹ Back</button>}
            <div className={styles.progress} role="progressbar" aria-label={`Step ${progress + 1} of ${STEPS}`} aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={progress + 1}>
              {titles.map((_,i) => <span key={i} data-active={i <= progress} />)}
            </div>
            <span>{progress + 1} / {STEPS}</span>
          </div>}
          <section key={step} className={`${styles.step} ${direction === 'forward' ? styles.fromRight : styles.fromLeft}`} aria-labelledby="setup-title">
            <h1 id="setup-title" ref={heading} tabIndex={-1} className={styles.title}>{titles[step][0]}</h1>
            <p className={styles.sub}>{titles[step][1]}</p>

            {step === 0 && <><label htmlFor="setup-name" className={styles.hidden}>Your name</label>
              <input id="setup-name" className={styles.input} value={draft.display_name} maxLength={40} autoComplete="given-name"
                autoFocus={!editing && (typeof window.matchMedia !== 'function' || !window.matchMedia('(pointer: coarse)').matches)} placeholder="Your first name" onChange={e => set({ display_name: e.target.value })} /></>}

            {step === 1 && <div role="radiogroup" aria-label="Your goal" className={styles.list}>
              {GOALS.map(g => <button key={g.value} type="button" role="radio" aria-checked={draft.goal === g.value}
                className={styles.choice} onClick={() => set({ goal: g.value })}>
                <span className={styles.goalIcon}><Glyph icon={g.value} /></span>
                <span className={styles.goalCopy}><strong>{g.title}</strong><span className={styles.detail}>{g.detail}</span></span>
                <span className={styles.radio} aria-hidden />
              </button>)}
            </div>}

            {step === 2 && <>
              <div className={styles.chips} role="group" aria-label="Subjects">
                {[...POPULAR_SUBJECTS, ...draft.subjects.filter(s => !POPULAR_SUBJECTS.some(p => p.toLowerCase() === s.toLowerCase()))].map(s =>
                  <button key={s} type="button" aria-pressed={has(s)} className={styles.chip} onClick={() => toggle(s)}>{has(s) ? '✓ ' : ''}{s}</button>)}
              </div>
              <div className={styles.addRow}>
                <label htmlFor="setup-custom" className={styles.hidden}>Add your own subject</label>
                <input id="setup-custom" className={styles.input} value={custom} maxLength={60} placeholder="Add your own…"
                  onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} />
                <button type="button" className={styles.secondary} onClick={addCustom} disabled={!custom.trim()}>Add</button>
              </div>
              <span className={styles.label} id="setup-level">Your level</span>
              <div role="radiogroup" aria-labelledby="setup-level" className={styles.segmented}>
                {LEVELS.map(l => <button key={l} type="button" role="radio" aria-checked={draft.level === l} onClick={() => set({ level: l })}>
                  {l[0].toUpperCase() + l.slice(1)}</button>)}
              </div>
              {draft.goal === 'exam' && <><label htmlFor="setup-exam" className={styles.label}>Which exam, and when?</label>
                <input id="setup-exam" className={styles.input} value={draft.exam_context} maxLength={200} placeholder="KCSE, November 2027"
                  onChange={e => set({ exam_context: e.target.value })} /></>}
            </>}

            {step === 3 && <div role="radiogroup" aria-label="Daily goal" className={styles.paces}>
              {PACES.map(p => <button key={p.value} type="button" role="radio" aria-checked={draft.daily_goal === p.value}
                aria-label={`${p.title}, ${p.value} a day`} className={styles.pace} onClick={() => set({ daily_goal: p.value })}>
                <span className={styles.paceValue}>{p.value}</span><span>{p.title} · per day</span>
              </button>)}
            </div>}

            {picking && <Gallery draft={draft} set={set} original={profile.onboarded ? profile.avatar_seed : undefined} />}
          </section>
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <button type="submit" className={styles.primary} disabled={!canContinue || busy}>
            {action}{!busy && <Glyph icon={picking ? 'check' : 'arrow'} />}
          </button>
        </div>
      </fieldset>
    </form>
  </main>;
}
