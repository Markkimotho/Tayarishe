import AsyncStorage from '@react-native-async-storage/async-storage';
import { cached } from './cache';
import { setScope } from './scope';

test('an old request resolving after sign-out cannot populate the next login', async () => {
  setScope('first');
  const pending = cached('decks', async () => ['private']);
  setScope('second');
  await pending;
  await expect(cached('decks', async () => { throw new Error('offline'); })).rejects.toThrow('offline');
  expect(await AsyncStorage.getItem('cache:second:decks')).toBeNull();
});
