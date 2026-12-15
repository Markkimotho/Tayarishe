import { act, renderHook, waitFor } from '@testing-library/react-native';
import { endPurchases } from '@/utils/purchases';
import { clearCache } from '@/utils/cache';
import { accessToken, signOut } from '@/utils/session';
import { SessionProvider, useSession } from './use-session';

let mockExpire: () => void;
jest.mock('@/utils/api', () => ({ onSignedOut: (fn: () => void) => { mockExpire = fn; } }));
jest.mock('@/utils/purchases', () => ({ endPurchases: jest.fn(async () => {}) }));
jest.mock('@/utils/cache', () => ({ clearCache: jest.fn(async () => {}), clearInactiveCaches: jest.fn(async () => {}) }));
jest.mock('@/utils/session', () => ({ accessToken: jest.fn(), signOut: jest.fn(async () => {}) }));

beforeEach(() => jest.clearAllMocks());

test('offline startup can retry without clearing credentials or the saved decks', async () => {
  (accessToken as jest.Mock).mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce('restored');
  const { result } = await renderHook(useSession, { wrapper: SessionProvider });
  await waitFor(() => expect(result.current.state).toBe('unavailable'));
  expect(signOut).not.toHaveBeenCalled();
  expect(clearCache).not.toHaveBeenCalled();
  await act(() => result.current.retry());
  await waitFor(() => expect(result.current.state).toBe('signed-in'));
  await act(() => mockExpire());
  expect(result.current.state).toBe('signed-out');
  expect(endPurchases).toHaveBeenCalledTimes(1);
  expect(clearCache).toHaveBeenCalledTimes(1);
  expect(signOut).toHaveBeenCalledTimes(1);
});

test('startup revocation detaches purchases and gives a failed credential deletion a retry', async () => {
  (accessToken as jest.Mock).mockResolvedValueOnce(null);
  (signOut as jest.Mock).mockRejectedValueOnce(new Error('keychain unavailable'));
  const { result } = await renderHook(useSession, { wrapper: SessionProvider });
  await waitFor(() => expect(result.current.state).toBe('unavailable'));
  expect(result.current.notice).toContain('Retry sign-out');
  expect(endPurchases).toHaveBeenCalledTimes(1);
  expect(clearCache).toHaveBeenCalledTimes(1);
  await act(() => result.current.signOut());
  expect(result.current.state).toBe('signed-out');
  expect(signOut).toHaveBeenCalledTimes(2);
});
