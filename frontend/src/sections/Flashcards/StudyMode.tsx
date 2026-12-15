import { useCallback, useEffect, useRef, useState } from "react";
import type { Flashcard } from "../../api/types";
import { ArrowLeft, Check, Undo2 } from "lucide-react";
import { StudyArt } from "../../components/StudyArt";
import { FlipCard, type StudyControls } from "./FlipCard";
import styles from "./Flashcards.module.css";

interface Props {
  deckName: string;
  cards: Flashcard[];
  onExit: () => void;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function StudyMode({ deckName, cards, onExit }: Props) {
  const controls = useRef<StudyControls>(null);
  const [order, setOrder] = useState(() => shuffle(cards));
  const [missed, setMissed] = useState<Flashcard[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);
  const [done, setDone] = useState(false);

  const current = order[idx];
  const total = order.length;

  const next = useCallback(
    (gotIt: boolean) => {
      if (gotIt) setKnown((k) => k + 1);
      else setMissed(list => [...list, current]);
      if (idx + 1 >= total) {
        setDone(true);
      } else {
        setIdx((i) => i + 1);
        setFlipped(false);
      }
    },
    [idx, total, current],
  );

  const restart = (round: Flashcard[]) => {
    setOrder(shuffle(round));
    setMissed([]);
    setIdx(0);
    setFlipped(false);
    setKnown(0);
    setDone(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
      const target = e.target as HTMLElement | null;
      // Native controls own Enter/Space; global shortcuts must not hijack Exit,
      // model selection, or text editing elsewhere in the workspace.
      const cardArrow = target?.closest('[data-flipped]') && ['ArrowRight', 'ArrowLeft'].includes(e.key);
      if (!cardArrow && target?.closest('button, input, textarea, select, a, [contenteditable="true"]')) return;
      if (e.code === "Space") {
        e.preventDefault();
        controls.current?.flip();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        controls.current?.decide(true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        controls.current?.decide(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [done]);

  if (done || !current) {
    const pct = total ? Math.round((known / total) * 100) : 0;
    return (
      <div className={styles.studyDone}>
        <StudyArt name={pct >= 70 ? "trophy" : "sprout"} size={126} />
        <div role="status" className={styles.doneScore}>{pct}%</div>
        <div className={styles.doneSub}>
          You knew {known} of {total} cards in “{deckName}”
        </div>
        <div className={styles.doneActions}>
          <button type="button" className={styles.secondary} onClick={onExit}>
            Back to deck
          </button>
          {!!missed.length && <button type="button" className={styles.primary} onClick={() => restart(missed)}>
            Review missed ({missed.length})
          </button>}
          <button type="button" className={missed.length ? styles.secondary : styles.primary} onClick={() => restart(cards)}>
            Study again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.study}>
      <div className={styles.studyTop}>
        <button type="button" className={styles.linkBtn} onClick={onExit}>
          <ArrowLeft size={18} aria-hidden /> Exit
        </button>
        <strong className={styles.studyName}>{deckName}</strong>
        <span className={styles.studyCounter} role="status">
          {idx + 1} / {total} · known {known}
        </span>
      </div>
      <div className={styles.progressTrack} role="progressbar" aria-label="Cards completed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={idx}>
        <div
          className={styles.progressFill}
          style={{ transform: `translateX(${(idx / total - 1) * 100}%)` }}
        />
      </div>

      <FlipCard key={current.id} controls={controls} card={current} waiting={order[idx + 1]}
        flipped={flipped} onFlip={() => setFlipped(f => !f)} onAnswer={next} />

      {flipped && current.citation && <blockquote>{current.citation.quote} · {current.citation.source}, page {current.citation.page}</blockquote>}
      <div className={styles.studyControls}>
        <button
          type="button"
          className={styles.again}
          onClick={() => controls.current?.decide(false)}
        >
          <Undo2 size={20} aria-hidden /> Again
        </button>
        <button
          type="button"
          className={styles.gotIt}
          onClick={() => controls.current?.decide(true)}
        >
          <Check size={20} aria-hidden /> Got it
        </button>
      </div>
      <p className={styles.kbdHint}>
        Swipe left to practise again or right if you knew it.
        <span> Space to flip · ← Again · → Got it</span>
      </p>
    </div>
  );
}
