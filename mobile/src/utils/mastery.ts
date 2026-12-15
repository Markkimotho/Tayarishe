/**
 * Which cards a learner has marked "Got it", per deck, kept on the phone. "Still learning"
 * removes a card from the known set, so mastery always reflects the latest answer.
 * Stored under `cache:` so signing out clears it with the rest of the learner's local data.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { writeScoped } from './cache';
import { scoped } from './scope';
const key = (deckId: string) => scoped(`mastery:${deckId}`);

async function read(storageKey: string): Promise<Set<string>> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(storageKey)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export async function knownCards(deckId: string): Promise<Set<string>> {
  const storageKey = key(deckId);
  const result = await read(storageKey);
  return storageKey === key(deckId) ? result : new Set();
}

// Serialize read-modify-write operations per deck, including after a storage failure.
const writes = new Map<string, Promise<void>>();

export function recordAnswer(deckId: string, cardId: string, known: boolean): Promise<void> {
  const storageKey = key(deckId);
  const previous = writes.get(storageKey) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(async () => {
    if (storageKey !== key(deckId)) return;
    const raw = await AsyncStorage.getItem(storageKey);
    const existing: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(existing)) throw new Error('Invalid saved progress.');
    const ids = new Set(existing.filter((id): id is string => typeof id === 'string'));
    if (known) ids.add(cardId); else ids.delete(cardId);
    if (storageKey === key(deckId)) await writeScoped(storageKey, JSON.stringify([...ids]));
  }).finally(() => { if (writes.get(storageKey) === next) writes.delete(storageKey); });
  writes.set(storageKey, next);
  return next;
}

/** Mastered cards per deck, capped at the deck's size (cards may have been deleted since). */
export async function masteryFor(decks: readonly { id: string; card_count: number }[]): Promise<Record<string, number>> {
  const scope = scoped('');
  const pairs = await AsyncStorage.multiGet(decks.map(d => key(d.id)));
  if (scope !== scoped('')) return {};
  const result: Record<string, number> = {};
  decks.forEach((d, i) => {
    let count = 0;
    try { const raw = JSON.parse(pairs[i][1] ?? '[]'); count = Array.isArray(raw) ? raw.length : 0; } catch { count = 0; }
    result[d.id] = Math.min(count, d.card_count);
  });
  return result;
}
