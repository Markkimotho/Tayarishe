import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { setScope } from '@/utils/scope';
import { getJson, putJson } from '@/utils/api';
import { DEFAULT_PROFILE, ProfileProvider, useAccent, useProfile } from './use-profile';

jest.mock('@/utils/api', () => ({ getJson: jest.fn(), putJson: jest.fn() }));

const SERVER = { ...DEFAULT_PROFILE, display_name: 'Amani', accent: 'green', onboarded: true, updated_at: 'x' };
let exposed: ReturnType<typeof useProfile>;
function Probe() {
  const value = useProfile();
  useEffect(() => { exposed = value; }, [value]);
  const accent = useAccent();
  return <Text>{`${value.status}|${value.profile.display_name}|${accent}`}</Text>;
}

beforeEach(async () => { jest.clearAllMocks(); await AsyncStorage.clear(); });
const api = (profile: object) => (getJson as jest.Mock).mockImplementation(async (path: string) => path === '/api/profile' ? profile : { workspace: 'u-x' });

test('loads the profile, exposes the accent and keeps a copy for offline', async () => {
  api(SERVER);
  await render(<ProfileProvider><Probe /></ProfileProvider>);
  await waitFor(() => expect(screen.getByText('ready|Amani|green')).toBeTruthy());
  expect(JSON.parse((await AsyncStorage.getItem('cache:profile'))!).display_name).toBe('Amani');
  expect(exposed.workspace).toBe('u-x');
});

test('offline, the saved copy keeps the app personal', async () => {
  await AsyncStorage.setItem('cache:profile', JSON.stringify(SERVER));
  (getJson as jest.Mock).mockRejectedValue(new TypeError('Network request failed'));
  await render(<ProfileProvider><Probe /></ProfileProvider>);
  await waitFor(() => expect(screen.getByText('ready|Amani|green')).toBeTruthy());
});

test('a cached profile that is not set up waits for the server instead of showing setup by mistake', async () => {
  await AsyncStorage.setItem('cache:profile', JSON.stringify({ ...DEFAULT_PROFILE, display_name: 'Old' }));
  let answer!: (v: object) => void;
  (getJson as jest.Mock).mockImplementation((path: string) => path === '/api/profile' ? new Promise(r => { answer = r; }) : Promise.resolve({ workspace: 'u-x' }));
  await render(<ProfileProvider><Probe /></ProfileProvider>);
  await waitFor(() => expect(screen.getByText('loading|Old|blue')).toBeTruthy());
  await act(async () => { answer(SERVER); });
  await waitFor(() => expect(screen.getByText('ready|Amani|green')).toBeTruthy());
});

test('offline with nothing saved, the app still opens (unavailable, defaults)', async () => {
  (getJson as jest.Mock).mockRejectedValue(new TypeError('Network request failed'));
  await render(<ProfileProvider><Probe /></ProfileProvider>);
  await waitFor(() => expect(screen.getByText('unavailable||blue')).toBeTruthy());
});

test('saving changes at once, and a refused save rolls back', async () => {
  api(SERVER);
  await render(<ProfileProvider><Probe /></ProfileProvider>);
  await waitFor(() => expect(screen.getByText('ready|Amani|green')).toBeTruthy());
  (putJson as jest.Mock).mockResolvedValueOnce({ ...SERVER, accent: 'coral' });
  await act(() => exposed.save({ accent: 'coral' }));
  expect(screen.getByText('ready|Amani|coral')).toBeTruthy();
  expect((putJson as jest.Mock).mock.calls[0]).toEqual(['/api/profile', expect.objectContaining({ accent: 'coral', display_name: 'Amani' })]);
  (putJson as jest.Mock).mockRejectedValueOnce(new Error('Invalid'));
  await act(async () => { await expect(exposed.save({ accent: 'amber' })).rejects.toThrow('Invalid'); });
  expect(screen.getByText('ready|Amani|coral')).toBeTruthy();
});

test('outside a signed-in session it falls back to defaults instead of throwing', async () => {
  await render(<Probe />);
  expect(screen.getByText('unavailable||blue')).toBeTruthy();
});

test('a late background profile read cannot undo an acknowledged edit', async () => {
  await AsyncStorage.setItem('cache:profile', JSON.stringify(SERVER));
  let finish!: (value: object) => void;
  (getJson as jest.Mock).mockImplementation((path: string) => path === '/api/profile'
    ? new Promise(resolve => { finish = resolve; }) : Promise.resolve({ workspace: 'u-x' }));
  (putJson as jest.Mock).mockResolvedValueOnce({ ...SERVER, display_name: 'New' });
  await render(<ProfileProvider><Probe /></ProfileProvider>);
  await waitFor(() => expect(exposed.status).toBe('ready'));
  await act(() => exposed.save({ display_name: 'New' }));
  await act(async () => { finish(SERVER); });
  expect(exposed.profile.display_name).toBe('New');
  expect(JSON.parse((await AsyncStorage.getItem('cache:profile'))!).display_name).toBe('New');
});

test('logout while saving rejects a late acknowledgement without rewriting either account', async () => {
  api(SERVER);
  await render(<ProfileProvider><Probe /></ProfileProvider>);
  await waitFor(() => expect(exposed.status).toBe('ready'));
  (putJson as jest.Mock).mockImplementationOnce(async () => {
    setScope('second');
    await AsyncStorage.clear();
    return SERVER;
  });
  try {
    await expect(exposed.save({ onboarded: true })).rejects.toThrow('Sign-in changed');
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  } finally { setScope(''); }
});

test('stalled profile with incomplete setup times out and retry recovers remote setup', async () => {
  jest.useFakeTimers();
  try {
    await AsyncStorage.setItem('cache:profile', JSON.stringify(DEFAULT_PROFILE));
    (getJson as jest.Mock).mockImplementation(() => new Promise(() => {}));
    await render(<ProfileProvider><Probe /></ProfileProvider>);
    await act(async () => { await jest.advanceTimersByTimeAsync(12001); });
    expect(exposed.status).toBe('unavailable');
    api(SERVER);
    await act(() => exposed.retry());
    expect(exposed.status).toBe('ready');
    expect(exposed.profile.onboarded).toBe(true);
  } finally { jest.useRealTimers(); }
});
