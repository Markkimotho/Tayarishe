/** Per-login study data only. Tokens live in SecureStore. */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { scoped } from './scope';

export async function writeScoped(storageKey: string, value: string): Promise<boolean> {
  if (!storageKey.startsWith(scoped(''))) return false;
  await AsyncStorage.setItem(storageKey, value);
  if (storageKey.startsWith(scoped(''))) return true;
  // Logout may have finished enumerating keys before this write reached disk.
  await AsyncStorage.removeItem(storageKey).catch(() => undefined);
  return false;
}

export async function cached<T>(key: string, load: () => Promise<T>): Promise<{ value: T | null; offline: boolean; saved: boolean }> {
  const storageKey = scoped(key);
  const stale = { value: null, offline: false, saved: false };
  let value: T;
  try {
    value = await load();
  } catch (error) {
    if (storageKey !== scoped(key)) return stale;
    if ((error as { status?: number }).status) throw error;
    const raw = await AsyncStorage.getItem(storageKey);
    if (storageKey !== scoped(key)) return stale;
    if (raw === null) throw error;
    return { value: JSON.parse(raw) as T, offline: true, saved: true };
  }
  if (storageKey !== scoped(key)) return stale;
  const saved = await writeScoped(storageKey, JSON.stringify(value)).catch(() => false);
  return storageKey === scoped(key) ? { value, offline: false, saved } : stale;
}

/** Login namespaces are unique. A delayed purge must spare a newer login. */
export async function clearCache(): Promise<void> {
  const prefix = scoped('');
  const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(prefix));
  if (prefix !== 'cache:' && keys.length) await AsyncStorage.multiRemove(keys);
}

export async function clearInactiveCaches(): Promise<void> {
  const prefix = scoped('');
  const keys = await AsyncStorage.getAllKeys();
  if (prefix !== scoped('')) return;
  const stale = keys.filter(k => k.startsWith('cache:') && !k.startsWith(prefix));
  if (stale.length) await AsyncStorage.multiRemove(stale);
}
