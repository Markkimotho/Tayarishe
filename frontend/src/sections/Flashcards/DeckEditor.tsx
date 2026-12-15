import { ArrowLeft, Download, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Deck } from "../../api/types";
import { Spinner } from "../../components/Spinner";
import { StudyExport } from '../../components/StudyExport';
import styles from "./Flashcards.module.css";

interface Props {
  deckId: string;
  onBack: () => void;
  onStudy: (deck: Deck) => void;
  onChanged: () => void;
}

export function DeckEditor({ deckId, onBack, onStudy, onChanged }: Props) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    api.deck(deckId).then(data => {
      if (live) setDeck(data);
    }).catch(() => {
      if (live) setError("Could not open this deck.");
    });
    return () => { live = false; };
  }, [deckId, attempt]);

  const write = async (operation: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await operation();
      onChanged();
    } catch {
      setError("Could not save this change. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const addCard = () => {
    if (!front.trim() || !back.trim()) return;
    return write(async () => {
      setDeck(await api.addCard(deckId, front.trim(), back.trim()));
      setFront("");
      setBack("");
    });
  };

  const removeCard = (cardId: string) => write(async () => {
    setDeck(await api.deleteCard(deckId, cardId));
  });

  const removeDeck = () => write(async () => {
    await api.deleteDeck(deckId);
    onBack();
  });

  const backButton = <button type="button" className={styles.linkBtn} disabled={busy} onClick={onBack}>
    <ArrowLeft size={17} aria-hidden /> All decks
  </button>;
  if (!deck) {
    return <div className={styles.editor}>
      {backButton}
      {error ? <div role="alert" className={styles.error}>
        {error} <button type="button" className={styles.secondary} onClick={() => {
          setError(""); setAttempt(n => n + 1);
        }}>Retry</button>
      </div> : <Spinner label="Loading deck…" />}
    </div>;
  }

  return (
    <div className={styles.editor}>
      <div className={styles.editorTop}>
        {backButton}
        <div className={styles.editorActions}>
          <button
            type="button"
            className={styles.danger}
            disabled={busy} onClick={removeDeck}
          >
            Delete deck
          </button>
          <button
            type="button"
            className={styles.primary}
            disabled={busy || deck.cards.length === 0}
            onClick={() => onStudy(deck)}
          >
            Study ({deck.cards.length})
          </button>
        </div>
      </div>

      {error && <div role="alert" className={styles.error}>{error}</div>}
      <h2 className={styles.editorTitle}>{deck.name}</h2>
      {deck.cards.length > 0 && <details className={styles.pack}>
        <summary><Download size={17} aria-hidden /> Export study pack</summary>
        <StudyExport title={deck.name} deckId={deck.id} />
      </details>}

      <div className={styles.addCard}>
        <input
          className={styles.input}
          disabled={busy}
          placeholder="Front (question / term)"
          value={front}
          onChange={(e) => setFront(e.target.value)}
        />
        <input
          className={styles.input}
          disabled={busy}
          placeholder="Back (answer)"
          value={back}
          onChange={(e) => setBack(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addCard()}
        />
        <button
          type="button"
          className={styles.primary}
          disabled={!front.trim() || !back.trim() || busy}
          onClick={addCard}
        >
          Add card
        </button>
      </div>

      {deck.cards.length === 0 ? (
        <p className={styles.hint}>No cards yet. Add one above.</p>
      ) : (
        <ul className={styles.cardList}>
          {deck.cards.map((c) => (
            <li key={c.id} className={styles.cardRow}>
              <span className={styles.cardFront}>{c.front}</span>
              <span className={styles.cardBack}>{c.back}</span>
              <button
                type="button"
                className={styles.cardDelete}
                disabled={busy} aria-label="Delete card"
                onClick={() => removeCard(c.id)}
              >
                <Trash2 size={17} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
