import { useEffect, useId, useImperativeHandle, useRef, type PointerEvent, type Ref } from 'react';
import { Rotate3D } from 'lucide-react';
import type { Flashcard } from '../../api/types';
import styles from './Flashcards.module.css';

export interface StudyControls { flip(): void; decide(known: boolean): void }
interface Props {
  controls: Ref<StudyControls>;
  card: Flashcard;
  waiting?: Flashcard;
  flipped: boolean;
  onFlip: () => void;
  onAnswer: (known: boolean) => void;
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
type Drag = { id: number; x: number; y: number; axis?: 'x' | 'y' };

/** One owner for the top card. Pointer events move the stack without a React render per frame. */
export function FlipCard({ card, waiting, controls, flipped, onFlip, onAnswer }: Props) {
  const stack = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>();
  const blockClick = useRef(false);
  const leaving = useRef(false);
  const description = useId();
  const flight = useRef<Animation>();
  useEffect(() => () => flight.current?.cancel(), []);

  function flip() {
    if (!leaving.current && !drag.current) onFlip();
  }
  function decide(known: boolean) {
    const node = top.current;
    const base = stack.current;
    if (!node || !base || leaving.current || drag.current) return;
    leaving.current = true;
    if (reduced() || !node.animate) {
      onAnswer(known);
      return;
    }
    base.dataset.choice = known ? 'known' : 'again';
    base.style.setProperty('--rise', '1');
    const side = known ? 1 : -1;
    const animation = node.animate([
      { transform: getComputedStyle(node).transform, opacity: 1 },
      { transform: `translateX(${side * 109}%) rotate(${side * 14}deg)`, opacity: 0 },
    ], { duration: 245, easing: 'cubic-bezier(.32,.04,.24,1)', fill: 'forwards' });
    flight.current = animation;
    // The component is keyed by card. Exit/unmount must never grade a later card.
    const finish = () => {
      if (top.current === node) onAnswer(known);
    };
    animation.finished.then(finish, finish);
  }
  useImperativeHandle(controls, () => ({ flip, decide }));

  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || leaving.current) return;
    blockClick.current = false;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    const base = stack.current;
    if (!d || d.id !== e.pointerId || !base) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.axis && Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
    blockClick.current = true;
    d.axis ??= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (d.axis !== 'x') return;
    const progress = Math.min(1, Math.abs(dx) / (base.clientWidth * .4));
    base.dataset.drag = 'true';
    base.dataset.choice = progress >= .55 ? (dx > 0 ? 'known' : 'again') : '';
    if (reduced()) return;
    base.style.setProperty('--dx', dx + 'px');
    base.style.setProperty('--tilt', Math.sign(dx) * progress * 7 + 'deg');
    base.style.setProperty('--rise', String(progress));
  }
  function end(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    const base = stack.current;
    if (!d || d.id !== e.pointerId || !base) return;
    drag.current = undefined;
    delete base.dataset.drag;
    const dx = e.clientX - d.x;
    if (e.type === 'pointerup' && d.axis === 'x' && Math.abs(dx) >= base.clientWidth * .3) {
      decide(dx > 0);
    } else {
      delete base.dataset.choice;
      for (const key of ['--dx', '--tilt', '--rise']) base.style.removeProperty(key);
    }
  }

  return <div className={styles.stack} ref={stack}>
    {waiting && <div className={styles.waiting} aria-hidden>
      <span className={styles.faceTag}>Question</span>
      <span className={styles.faceText}>{waiting.front}</span>
    </div>}
    <div className={styles.moving} ref={top}>
      <button type="button" className={styles.flipCard} data-flipped={flipped}
        aria-label={flipped ? 'Show question' : 'Show answer'} aria-describedby={description}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        onClick={e => { if (!blockClick.current || e.detail === 0) flip(); }}
        onKeyDown={e => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          document.getElementById(description)?.scrollBy(0, e.key === 'ArrowDown' ? 64 : -64);
        }}>
        <span className={styles.flipInner}>
          {[false, true].map(back => <span key={String(back)} className={back ? styles.faceBack : styles.faceFront} aria-hidden={flipped !== back}>
            <img className={styles.cornerMark} src="/favicon.svg" alt="" draggable={false} />
            <span className={styles.faceTag}>{back ? 'Answer' : 'Question'}</span>
            <span className={styles.faceText} id={back === flipped ? description : undefined}>{back ? card.back : card.front}</span>
            <span className={styles.faceHint}><Rotate3D size={17} aria-hidden /> Tap to flip</span>
          </span>)}
        </span>
      </button>
      <span className={styles.knownStamp} aria-hidden>Got it</span>
      <span className={styles.againStamp} aria-hidden>Again</span>
    </div>
  </div>;
}
