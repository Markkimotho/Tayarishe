import { Coins, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ACCENT_COLOURS, type Profile } from '../../api/profile';
import { Avatar } from '../../profile/Avatar';
import { useProfile } from '../../profile/ProfileContext';
import { deleteAccount, startCheckout, type Pack } from '../../api/billing';
import { useStatement } from './useStatement';
import { hasHostedSession } from '../../api/access';
import { session } from '../../auth/session';
import { openCheckout } from '../../payments/paddle';
import sectionStyles from '../Section.module.css';
import styles from './Account.module.css';

/** Pack tiles cycle through the area colours, as on the phone. */
const TONES = ['blue', 'amber', 'green', 'coral'] as const;
const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });
const signed = (n: number) => (n > 0 ? `+${number(n)}` : number(n));

export function Account() {
  const { balance, balanceState, packs, packState, history, historyState, nextBefore, unavailable, refresh, more } = useStatement();
  const mounted = useRef(false);
  const pollTimer = useRef<number | undefined>(undefined);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [buying, setBuying] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(pollTimer.current);
    };
  }, []);

  const buy = async (pack: Pack) => {
    setError(''); setNotice(''); setBuying(pack.id);
    try {
      const checkout = await startCheckout(pack.id);
      if (!mounted.current) return;
      await openCheckout(checkout, () => {
        if (!mounted.current) return;
        window.clearTimeout(pollTimer.current);
        setNotice('Payment received by checkout. Check your balance and history before buying again.');
        // The payment provider confirms to our server separately; poll briefly for the new balance.
        let tries = 0;
        const poll = () => { tries += 1; refresh(); if (tries < 5) pollTimer.current = window.setTimeout(poll, 2000); };
        poll();
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBuying('');
    }
  };

  const remove = async () => {
    setError(''); setDeleting(true);
    try {
      await deleteAccount();
      await session.signOut();
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  };

  if (unavailable && !hasHostedSession()) {
    return <section className={sectionStyles.section}><div className={styles.page}><h1>Account</h1>
      <ProfileCard />
      <p>Credits and account settings are available on hosted Tayarishe. This installation does not have billing enabled.</p>
    </div></section>;
  }

  return <section className={sectionStyles.section}><div className={styles.page}>
    <h1>Account</h1>
    <ProfileCard />
    <button type="button" className={sectionStyles.chip} onClick={refresh}>Refresh account</button>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}

    {unavailable ? <p role="status">Billing is unavailable. Your account controls are still available.</p> : <>
    {/* The balance, as on the phone: a gradient card in the learner's colour. */}
    <div className={styles.hero} aria-label="Credit balance">
      <span className={styles.ring} aria-hidden /><span className={`${styles.ring} ${styles.ringSmall}`} aria-hidden />
      <h2 className={styles.heroLabel}><span aria-hidden>⚡</span> Credits</h2>
      {balanceState === 'failed' && <p role="alert">{balance ? 'Last known balance. It may be out of date.' : 'Balance unavailable. Refresh to retry.'}</p>}
      {balance ? <>
        <p className={styles.big}>{number(balance.available_credits)}</p>
        <p className={styles.heroNote}>
          {balance.starter_credits > 0 && `${number(balance.starter_credits)} of these are free starter credits, usable with open models. `}
          {balance.reserved_credits > 0 && `${number(balance.reserved_credits)} are held for a request in progress.`}
        </p>
      </> : balanceState === 'loading' && <p role="status" className={styles.heroNote}>Loading balance…</p>}
      <a href="/help">Account help, privacy and terms</a>
      <p className={styles.heroNote}>Cost varies by model and study activity.</p>
    </div>

    <section className={styles.block} aria-labelledby="buy-credits">
      <h2 id="buy-credits" className={styles.blockTitle}>Buy credits</h2>
      {packState === 'failed' && <p role="alert">Could not verify current prices. Refresh to retry.</p>}
      {packState === 'loading' && !packs.length && <p>Checking prices…</p>}
      {packState === 'ready' && !packs.length && <p>No packs are available.</p>}
      <div className={styles.packs}>
        {packs.map((pack, i) => <button key={pack.id} type="button" className={styles.pack} data-tone={TONES[i % TONES.length]}
          disabled={packState !== 'ready' || !pack.available || buying !== ''} onClick={() => void buy(pack)}
          aria-label={buying === pack.id ? 'Opening checkout…' : `Buy ${number(pack.credits)} credits for ${pack.price}`}>
          <span className={styles.packIcon} aria-hidden>⚡</span>
          <span className={styles.packCredits}>{number(pack.credits)}</span>
          <span className={styles.packUnit}>credits</span>
          <span className={styles.price}>{buying === pack.id ? 'Opening…' : pack.price}</span>
        </button>)}
      </div>
      <p className={styles.muted}>Check the final price, currency and taxes at checkout.</p>
    </section>

    <section className={styles.block} aria-labelledby="history">
      <h2 id="history" className={styles.blockTitle}>History</h2>
      <div className={styles.card}>
      {historyState === 'failed' && <p role="alert">{history.length ? 'Could not update activity. The list may be out of date.' : 'Could not load activity. Refresh to retry.'}</p>}
      {historyState === 'loading' && <p>Checking activity…</p>}
      {historyState === 'ready' && !history.length && !nextBefore && <p className={styles.muted}>No activity yet.</p>}
      {history.length > 0 &&
        <ul className={styles.history}>{history.map(entry => <li key={entry.id}>
          <span className={`${styles.rowIcon} ${entry.credits > 0 ? styles.rowPlus : ''}`} aria-hidden>{entry.credits > 0 ? <Plus size={18} /> : <Coins size={18} />}</span>
          <span className={styles.rowText}>{entry.label}<span className={styles.muted}>{new Date(entry.when).toLocaleString()}</span></span>
          <span className={entry.credits > 0 ? styles.plus : styles.minus}>{signed(entry.credits)}</span>
        </li>)}</ul>}
      {nextBefore && <button type="button" className={sectionStyles.chip} disabled={historyState === 'loading'}
        onClick={more}>Show older activity</button>}
    </div>

    </section>

    </>}
    <button type="button" className={styles.signOut} onClick={() => void session.signOut()}>Sign out</button>

    <div className={`${styles.card} ${styles.danger}`}>
      <h2>Delete account</h2>
      {!confirming ? <button type="button" className={styles.dangerButton} onClick={() => { refresh(); setConfirming(true); }}>Delete my account</button> : <>
        <p>This permanently deletes your notes, documents, decks, practice sessions and drawings, and closes your sign-in.
          {balanceState === 'ready' && balance && balance.available_credits > 0
            ? <strong> Your {number(balance.available_credits)} remaining credits will be lost and cannot be refunded.</strong>
            : <strong> Any remaining credits will be lost. Check your balance and pending purchases first.</strong>}
        </p>
        {balanceState === 'loading' && <p>Checking your latest balance and holds…</p>}
        {balanceState === 'failed' && <p role="alert">Cannot verify your current balance or holds. Any unused purchased credits will be lost.</p>}
        {balanceState === 'ready' && balance && <>
          {balance.available_credits === 0 && <p>Available balance is zero.</p>}
          {balance.reserved_credits > 0 && <p>{number(balance.reserved_credits)} credits are still held for work in progress.</p>}
        </>}
        <p>Wait for pending purchases to appear before closing your account.</p>
        <div className={styles.row}>
          <label htmlFor="confirm-delete">Type DELETE to confirm</label>
          <input id="confirm-delete" className={styles.input} value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" />
          <button type="button" className={styles.dangerButton} disabled={typed !== 'DELETE' || deleting || balanceState === 'loading'} onClick={() => void remove()}>
            {deleting ? 'Deleting…' : 'Permanently delete my account'}
          </button>
          <button type="button" className={sectionStyles.chip} onClick={() => { setConfirming(false); setTyped(''); }}>Cancel</button>
        </div>
      </>}
    </div>
  </div></section>;
}

const GOAL_LINE: Record<Profile['goal'], string> = { exam: 'Preparing for an exam', interview: 'Preparing for interviews', understand: 'Learning to understand deeply' };

/** Who the learner is, as the app sees them; the way back into "Make it yours". */
function ProfileCard() {
  const { profile, status, workspace } = useProfile();
  if (status !== 'ready') return null;
  const name = profile.display_name.trim();
  const colour = ACCENT_COLOURS[profile.accent];
  const goal = profile.goal === 'exam' && profile.exam_context.trim() ? `Preparing for ${profile.exam_context.trim()}` : GOAL_LINE[profile.goal];
  return <div className={`${styles.card} ${styles.profile}`} aria-label="Your profile">
    <Link className={styles.changeAvatar} aria-label="Change avatar" to="/setup?edit=1&avatar=1">
      <Avatar seed={`${workspace}:${profile.avatar_seed}`} name={name} size={64} label={name ? `${name}'s avatar` : 'Your avatar'} />
      <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M15 5l4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z" />
      </svg>
    </Link>
    <div className={styles.profileText}>
      <h2>{name || 'Your profile'}</h2>
      <p className={styles.muted}>{`${goal} · ${profile.level[0].toUpperCase()}${profile.level.slice(1)} · ${profile.daily_goal} a day`}</p>
      {profile.subjects.length > 0 && <ul className={styles.subjects} aria-label="Subjects">
        {profile.subjects.map(s => <li key={s} style={{ background: colour.soft, color: colour.deep }}>{s}</li>)}
      </ul>}
    </div>
    <Link to="/setup?edit=1" className={styles.edit} style={{ borderColor: colour.main, color: colour.deep, background: colour.soft }}>
      {profile.onboarded ? 'Edit profile' : 'Make it yours'}
    </Link>
  </div>;
}
