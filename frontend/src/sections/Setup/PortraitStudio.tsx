import type { Accent, Profile } from '../../api/profile';
import { ACCENT_COLOURS } from '../../api/profile';
import { Avatar } from '../../profile/Avatar';
import { portraits, portraitSeed, readPortrait, recolour, surprise, turn, type Portrait } from '../../../../mobile/portraits/catalog';
import styles from './Setup.module.css';

const paths = {
  pencil: 'M15 5l4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z',
  shuffle: 'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q2-3 4-3h2m-3-3 3 3-3 3',
  check: 'm5 12 4 4L19 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  exam: 'm2 9 10-5 10 5-10 5zm4 2v6q6 5 12 0v-6m4-2v7',
  interview: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 5h8m-8 4h5',
  understand: 'M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8zm1 4h4m-2-4v-6m-2-2 2 2 2-2',
  left: 'm13 4-4 4 4 4M9 8c8 0 13 2 13 5s-5 5-10 5S2 16 2 13q0-2 2-3',
  right: 'm11 4 4 4-4 4m4-4C7 8 2 10 2 13s5 5 10 5 10-2 10-5q0-2-2-3',
};

export function Glyph({ icon }: { icon: keyof typeof paths }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[icon]} /></svg>;
}

interface Props {
  draft: Profile;
  set: (changes: Partial<Profile>) => void;
}

export function Preview({ draft, set, workspace, open, picking }: Props & {
  workspace: string; open: () => void; picking: boolean;
}) {
  const name = draft.display_name.trim();
  const look = readPortrait(draft.avatar_seed);
  const rotate = (delta: -1 | 1) => {
    if (look) set({ avatar_seed: portraitSeed(look.portrait, draft.accent, turn(look.pose, delta)) });
  };
  return <div className={styles.studio}>
    <div className={styles.orbit}>
      <div className={styles.disc} key={look?.portrait.id}>
        <Avatar seed={workspace + ':' + draft.avatar_seed} name={name} size={320} label={'Your avatar' + (name ? ', ' + name : '')} />
      </div>
      <svg className={styles.stars} viewBox="0 0 320 320" aria-hidden>
        <path d="M33 32Q36 53 55 56Q36 58 33 80Q30 58 11 56Q30 53 33 32" fill="#ffb72e"/>
        <path d="M61 20Q62 30 71 31Q62 32 61 43Q59 32 51 31Q59 30 61 20" fill="white"/>
        <path d="M284 229Q287 249 303 251Q286 254 284 273Q281 254 265 251Q281 249 284 229" fill="white"/>
        <circle cx="291" cy="87" r="7" fill="#ff8363"/><circle cx="51" cy="249" r="6" fill="var(--setup-vivid)"/>
      </svg>
    </div>
    {picking && look ? <div className={styles.pose}>
      <button type="button" aria-label="Turn left" onClick={() => rotate(-1)}><Glyph icon="left" /></button>
      <span aria-live="polite">{look.portrait.name}<span className={styles.hidden}>, {look.pose} pose</span></span>
      <button type="button" aria-label="Turn right" onClick={() => rotate(1)}><Glyph icon="right" /></button>
    </div> : !picking && <button type="button" className={styles.editAvatar} onClick={open}><Glyph icon="pencil" />Pick avatar</button>}
  </div>;
}

export function Gallery({ draft, set, original }: Props & { original: string | undefined }) {
  const look = readPortrait(draft.avatar_seed);
  const select = (p: Portrait) => set({ avatar_seed: portraitSeed(p, draft.accent, look?.pose) });
  const accent = (a: Accent) => set({ accent: a, avatar_seed: recolour(draft.avatar_seed, a) });
  return <>
    <div className={styles.galleryBar}>
      <strong>Character</strong>
      <button type="button" onClick={() => select(surprise(draft.avatar_seed))} aria-label="Shuffle avatar">
        <Glyph icon="shuffle" />Shuffle
      </button>
    </div>
    <div className={styles.gallery} role="group" aria-label="Choose your avatar">
      {portraits.map(p => <button type="button" className={styles.portrait} key={p.id}
        aria-pressed={p === look?.portrait} aria-label={p.name + ', ' + p.detail} onClick={() => select(p)}>
        <Avatar seed={portraitSeed(p, draft.accent)} name="" size={96} tint={p.tint} />
        {p === look?.portrait && <span><Glyph icon="check" /></span>}
      </button>)}
    </div>
    {original !== undefined && !readPortrait(original) && look &&
      <button type="button" className={styles.ghost} onClick={() => set({ avatar_seed: original })}>Restore my monogram</button>}
    <div className={styles.colours}><strong>Accent colour</strong>
      <div role="radiogroup" aria-label="Your colour" className={styles.swatches}>
        {(Object.keys(ACCENT_COLOURS) as Accent[]).map(a =>
          <button key={a} type="button" role="radio" aria-checked={draft.accent === a} aria-label={a + ' colour'}
            className={styles.swatch} onClick={() => accent(a)}>
            <span style={{ backgroundColor: ACCENT_COLOURS[a].vivid }}>{draft.accent === a && <Glyph icon="check" />}</span>
          </button>)}
      </div>
    </div>
  </>;
}
