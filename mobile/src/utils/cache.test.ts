import AsyncStorage from '@react-native-async-storage/async-storage';
import { cached, clearCache, clearInactiveCaches } from './cache';
import { setScope } from './scope';

test('an old request resolving after sign-out cannot populate the next login', async () => {
  setScope('first');
  const pending = cached('decks', async () => ['private']);
  setScope('second');
  expect((await pending).value).toBeNull();
  await expect(cached('decks', async () => { throw new Error('offline'); })).rejects.toThrow('offline');
  expect(await AsyncStorage.getItem('cache:second:decks')).toBeNull();
});

test('returns fresh data and reports unavailable offline storage', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
  await expect(cached('deck', async () => ['new'])).resolves.toEqual({ value: ['new'], offline: false, saved: false });
});

test('a delayed offline lookup cannot return a previous account’s data', async () => {
  setScope('first');
  jest.spyOn(AsyncStorage, 'getItem').mockImplementationOnce(async () => {
    setScope('second');
    return '["private"]';
  });
  const result = await cached('deck', async () => { throw new TypeError('offline'); });
  expect(result.value).toBeNull();
});

test('cleanup in flight preserves a newer login, including writes after enumeration', async () => {
  setScope('first');
  await AsyncStorage.setItem('cache:first:profile', 'old');
  await AsyncStorage.setItem('cache:second:profile', 'new');
  const clearing = clearCache();
  setScope('second');
  await clearing;
  expect(await AsyncStorage.getItem('cache:second:profile')).toBe('new');
  expect(await AsyncStorage.getItem('cache:first:profile')).toBeNull();
  const purge = clearInactiveCaches();
  setScope('third');
  await AsyncStorage.setItem('cache:third:profile', 'current');
  await purge;
  expect(await AsyncStorage.getItem('cache:third:profile')).toBe('current');
});
