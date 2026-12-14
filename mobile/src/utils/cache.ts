/** Small JSON cache on the device so flashcards stay studyable offline. Never stores tokens. */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { scoped } from './scope';

export async function cached<T>(key: string, load: () => Promise<T>): Promise<{ value: T | null; offline: boolean; saved: boolean }> {
  const storageKey = scoped(key);
  try {
    const value = await load();
    const saved = await AsyncStorage.setItem(storageKey, JSON.stringify(value)).then(() => true, () => false);
    return { value, offline: false, saved };
  } catch (error) {
    if ((error as { status?: number }).status && (error as { status: number }).status !== 0) throw error;   // a real API answer, not offline
    const raw = await AsyncStorage.getItem(storageKey);
    if (raw === null) throw error;
    return { value: JSON.parse(raw) as T, offline: true, saved: true };
  }
}

export async function clearCache(): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith('cache:'));
  await AsyncStorage.multiRemove(keys);
}
