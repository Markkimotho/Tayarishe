import { StudyArt } from "./StudyArt";
import { useEffect, useState, type ReactNode } from 'react';
import { bounded, observeLogin, sameLogin } from '../auth/lifetime';
import { apiFetch, clearDrafts, endSession, setAccessKey, setTokenProvider, setUnauthorizedHandler } from '../api/access';
import { configureSession, session, type WebAuthConfig } from '../auth/session';

type State = 'loading' | 'unavailable' | 'locked' | 'signin' | 'open';
interface Status { enabled: boolean; mode?: 'tokens' | 'oidc'; web?: WebAuthConfig }

export function AccessGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('loading');
  const [attempt, setAttempt] = useState(0);
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    (async () => {
      const r = await fetch('/api/auth/status', { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('Could not check workspace access. Reload to retry.');
      const status: Status = await r.json();
      if (cancelled) return;
      if (!status.enabled) { setAccessKey(''); return setState('open'); }
      if (status.mode !== 'oidc') return setState('locked');
      if (!status.web?.client_id) {
        setError('Sign-in is not set up yet. Ask the administrator to finish the sign-in configuration.');
        return setState('signin');
      }
      configureSession(status.web);
      unsubscribe = observeLogin(() => { if (!cancelled) endSession(); });
      setUnauthorizedHandler(() => {
        setNotice('Your session ended. Sign in again to continue.');
        setState('signin');
      });
      if (window.location.pathname === '/auth/callback') {
        try {
          clearDrafts();
          await bounded(session.handleCallback(window.location.href));
        } catch {
          if (cancelled) return;
          setError('Sign-in did not complete. Please try again.');
          return setState('signin');
        } finally {
          if (!cancelled) window.history.replaceState(null, '', '/prepare');
        }
      }
      if (cancelled) return;
      const signedIn = await bounded(session.isSignedIn());
      if (cancelled) return;
      if (signedIn && sameLogin()) {
        setTokenProvider(session.token);
        setState('open');
      } else {
        setState('signin');
      }
    })().catch(() => { if (!cancelled) setState('unavailable'); });
    return () => { cancelled = true; unsubscribe?.(); setUnauthorizedHandler(null); setTokenProvider(null); };
  }, [attempt]);

  if (state === 'unavailable') return <main className="access-page"><section className="access-card">
    <h1>Tayarishe</h1>
    <p role="alert">Could not check workspace access. Check your connection and try again.</p>
    <button type="button" onClick={() => { setState('loading'); setAttempt(n => n + 1); }}>Retry</button>
  </section></main>;

  if (state === 'open') return <>{children}</>;

  if (state === 'signin') {
    return <main className="access-page"><section className="access-card access-welcome">
      <div className="access-brand"><span className="access-logo" aria-hidden />Tayarishe</div>
      <h1>Study deeply.<br />Prepare confidently.</h1>
      <p>Sign in to keep your notes, decks and progress in one place, on the web and on your phone.</p>
      <ul className="access-promises" aria-label="What you get">
        <li><StudyArt name="notes" size={36} />Answers from your own notes, with sources</li>
        <li><StudyArt name="cards" size={36} />Flashcards and quizzes that explain</li>
        <li><StudyArt name="tutor" size={36} />Exam and interview practice with a coach</li>
        <li><StudyArt name="trophy" size={36} />Track your progress as you study</li>
      </ul>
      {notice && <p role="status">{notice}</p>}
      <button type="button" disabled={busy || !!error && error.startsWith('Sign-in is not set up')}
        onClick={async () => { setBusy(true); try { await session.signIn(); } catch { setError('Could not reach the sign-in page. Please retry.'); setBusy(false); } }}>
        {busy ? 'Opening sign-in…' : 'Sign in or create an account'}
      </button>
      {error && <p role="alert">{error}</p>}
    </section></main>;
  }

  return <main className="access-page"><form className="access-card" onSubmit={async e => {
    e.preventDefault(); setBusy(true); setError(''); setAccessKey(key.trim());
    try {
      const r = await apiFetch('/api/auth/me');
      if (!r.ok) throw new Error('Invalid or revoked access key. Contact your workspace administrator.');
      setKey(''); setState('open');
    } catch (e) { setAccessKey(''); setError((e as Error).message); }
    finally { setBusy(false); }
  }}><h1>Tayarishe</h1><p>Sign in to your study workspace.</p>
    {state === 'loading' ? <p role="status">Checking access…</p> : <>
      <label htmlFor="access-key">Workspace access key</label>
      <input id="access-key" type="password" autoComplete="off" required value={key} onChange={e => setKey(e.target.value)} />
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <p>Your key stays in this tab’s memory. Reloading signs you out.</p>
    </>}{error && <p role="alert">{error}</p>}</form></main>;
}
