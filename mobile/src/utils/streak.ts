/**
 * A daily study streak, kept on the phone. Any study action (a question, a quiz answer, a card,
 * a practice answer) marks today. The streak is the run of consecutive days ending today, or
 * yesterday if the learner has not studied yet today (so the streak is not lost at midnight).
 * Stored under `cache:` so signing out clears it with the rest of the learner's local data.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { writeScoped } from './cache';
import { scoped } from './scope';
const KEY = () => scoped('streak-days');
const COUNTS = () => scoped('study-counts');      // day -> study actions that day (for the daily goal)
const KEEP = 120;

/** The local calendar day, YYYY-MM-DD (not UTC: a learner in Nairobi studying at 1am is on today). */
export function dayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function previous(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayOf(new Date(y, m - 1, d - 1));
}

export function streakLength(days: readonly string[], today: Date): number {
  const studied = new Set(days);
  let day = dayOf(today);
  if (!studied.has(day)) day = previous(day);
  let length = 0;
  while (studied.has(day)) { length += 1; day = previous(day); }
  return length;
}

async function load(): Promise<string[]> {
  try {
    const storageKey = KEY();
    const raw = JSON.parse((await AsyncStorage.getItem(storageKey)) ?? '[]');
    if (storageKey !== KEY()) return [];
    return Array.isArray(raw) ? raw.filter((d): d is string => typeof d === 'string') : [];
  } catch {
    return [];
  }
}

export async function currentStreak(now = new Date()): Promise<{ days: number; studiedToday: boolean }> {
  const days = await load();
  return { days: streakLength(days, now), studiedToday: days.includes(dayOf(now)) };
}

async function counts(): Promise<Record<string, number>> {
  try {
    const storageKey = COUNTS();
    const raw = JSON.parse((await AsyncStorage.getItem(storageKey)) ?? '{}');
    if (storageKey !== COUNTS()) return {};
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** How many study actions (questions, answers, cards) the learner did today. */
export async function todayCount(now = new Date()): Promise<number> {
  const value = (await counts())[dayOf(now)];
  return typeof value === 'number' && value > 0 ? value : 0;
}

/** Mark today as a study day and count one action. Returns the streak after marking. */
let writes = Promise.resolve(0);
export function recordStudy(now = new Date()): Promise<number> {
  const countsKey = COUNTS(), daysKey = KEY();
  writes = writes.catch(() => 0).then(() => increment(now, countsKey, daysKey));
  return writes;
}

async function increment(now: Date, countsKey: string, daysKey: string) {
  if (daysKey !== KEY()) return 0;
  const today = dayOf(now);
  const all = await counts();
  const kept = Object.fromEntries(Object.entries(all).filter(([day]) => day >= dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30))));
  kept[today] = (typeof kept[today] === 'number' ? kept[today] : 0) + 1;
  if (!await writeScoped(countsKey, JSON.stringify(kept)) || daysKey !== KEY()) return 0;
  const days = await load();
  if (daysKey !== KEY()) return 0;
  if (!days.includes(today)) {
    days.push(today);
    days.sort();
    if (!await writeScoped(daysKey, JSON.stringify(days.slice(-KEEP)))) return 0;
  }
  return streakLength(days, now);
}
