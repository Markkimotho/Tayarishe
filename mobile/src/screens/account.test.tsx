import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { deleteRequest, getJson, postJson } from '@/utils/api';
import { buy, purchasesAvailable, startPurchases } from '@/utils/purchases';
import { Account } from './account';

const mockReceipts: Record<string, string> = {};
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockReceipts[key] ?? null,
  setItemAsync: async (key: string, value: string) => { mockReceipts[key] = value; },
  deleteItemAsync: async (key: string) => { delete mockReceipts[key]; },
}));

const mockSignOut = jest.fn(async () => undefined);
jest.mock('@/hooks/use-session', () => ({ useSession: () => ({ signOut: mockSignOut }) }));
jest.mock('@/utils/api', () => ({ postJson: jest.fn(), getJson: jest.fn(), deleteRequest: jest.fn() }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]), router: { push: (...args: unknown[]) => mockPush(...args) } }));
let mockProfile: Record<string, unknown> | null = null;
jest.mock('@/hooks/use-profile', () => {
  const actual = jest.requireActual('@/hooks/use-profile');
  return { ...actual, useProfile: () => ({ ...actual.useProfile(), ...(mockProfile ? { profile: mockProfile, workspace: 'u-x' } : {}) }) };
});
jest.mock('@/utils/purchases', () => ({
  purchasesAvailable: jest.fn(() => true), startPurchases: jest.fn(async () => true),
  storePrices: jest.fn(async () => ({ credits_5000: 'KES 650.00' })), buy: jest.fn(),
}));

const api = getJson as jest.Mock;
beforeEach(() => {
  jest.clearAllMocks();
  for (const key of Object.keys(mockReceipts)) delete mockReceipts[key];
  (postJson as jest.Mock).mockResolvedValue({ status: 'pending' });
  (purchasesAvailable as jest.Mock).mockReturnValue(true);
  api.mockImplementation(async (path: string) => ({
    '/api/billing/balance': { available_credits: 1234, reserved_credits: 0, starter_credits: 200 },
    '/api/billing/history': { entries: [{ id: 1, when: '2026-11-17', label: 'Credits purchased', credits: 5000 }] },
    '/api/billing/packs?channel=store': { packs: [{ id: 'store-5', price: '$4.99', credits: 5000, available: true, product_id: 'credits_5000' },
                                                  { id: 'store-10', price: '$9.99', credits: 10000, available: false, product_id: null }] },
    '/api/auth/me': { workspace: 'u-abc' },
  } as Record<string, unknown>)[path]);
});

test('shows the balance, history and store packs in the local price, tied to this account', async () => {
  await render(<Account />);
  expect(await screen.findByText('1,234')).toBeTruthy();
  expect(screen.getByText('+5,000')).toBeTruthy();
  expect(await screen.findByRole('button', { name: '5,000 credits for KES 650.00' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '10,000 credits for $9.99' })).toBeDisabled();
  expect(startPurchases).toHaveBeenCalledWith('u-abc');
});

test('an unconfirmed store payment refreshes history and prevents a second payment', async () => {
  (buy as jest.Mock).mockResolvedValueOnce({ transactionId: 'txn1' });
  await render(<Account />);
  await fireEvent.press(await screen.findByRole('button', { name: '5,000 credits for KES 650.00' }));
  expect(await screen.findByText(/Store purchase received/)).toBeTruthy();
  expect(buy).toHaveBeenCalledWith('credits_5000', 'u-abc', expect.any(Function));
  expect(postJson).toHaveBeenCalledWith('/api/billing/store-receipt', { transaction_id: 'txn1' });
  await waitFor(() => expect(api.mock.calls.filter(c => c[0] === '/api/billing/balance').length).toBeGreaterThan(1));
  await fireEvent.press(screen.getByRole('button', { name: '5,000 credits for KES 650.00' }));
  expect(buy).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alert')).toBeNull();
});

test('without store keys the app points to the website instead of failing', async () => {
  (purchasesAvailable as jest.Mock).mockReturnValue(false);
  await render(<Account />);
  expect(await screen.findByText(/top up on the website/)).toBeTruthy();
});

test('deleting needs DELETE typed, warns about remaining credits, then signs out', async () => {
  (deleteRequest as jest.Mock).mockResolvedValue(undefined);
  await render(<Account />);
  await screen.findByText('1,234');
  await fireEvent.press(screen.getByRole('button', { name: 'Delete my account' }));
  expect(screen.getByText(/1,234 remaining credits will be lost/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Permanently delete my account' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  await fireEvent.press(screen.getByRole('button', { name: 'Permanently delete my account' }));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
  expect(deleteRequest).toHaveBeenCalledWith('/api/account');
});

test('a failed deletion keeps the learner signed in and explains why', async () => {
  (deleteRequest as jest.Mock).mockRejectedValue(new Error('Billing is temporarily unavailable. Nothing was deleted; please retry.'));
  await render(<Account />);
  await screen.findByText('1,234');
  await fireEvent.press(screen.getByRole('button', { name: 'Delete my account' }));
  await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  await fireEvent.press(screen.getByRole('button', { name: 'Permanently delete my account' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/Nothing was deleted/);
  expect(mockSignOut).not.toHaveBeenCalled();
});

test('the profile card shows who the learner is and opens the editor', async () => {
  const { DEFAULT_PROFILE } = jest.requireActual('@/hooks/use-profile');
  mockProfile = { ...DEFAULT_PROFILE, display_name: 'Amani', goal: 'exam', exam_context: 'KCSE 2027', level: 'advanced',
    subjects: ['Organic chemistry', 'Statistics'], accent: 'coral', onboarded: true };
  await render(<Account />);
  expect(screen.getByText('Amani')).toBeTruthy();
  expect(screen.getByText('Preparing for KCSE 2027 · Advanced')).toBeTruthy();
  expect(screen.getByText('Organic chemistry')).toBeTruthy();
  expect(screen.getByLabelText("Amani's avatar")).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit profile' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/setup', params: { edit: '1' } });
  mockProfile = null;
});

test('restores the exact pending receipt after restart and releases the button only on confirmation', async () => {
  mockReceipts['tayarishe.receipt.u-abc'] = 'persisted';
  await render(<Account />);
  await screen.findByText(/Store purchase received/);
  const pack = await screen.findByRole('button', { name: '5,000 credits for KES 650.00' });
  expect(pack).toBeDisabled();
  expect(postJson).toHaveBeenCalledWith('/api/billing/store-receipt', { transaction_id: 'persisted' });
  (postJson as jest.Mock).mockResolvedValue({ status: 'completed' });
  await fireEvent.press(screen.getByRole('button', { name: 'Refresh balance' }));
  await screen.findByText(/Purchase confirmed/);
  expect(mockReceipts['tayarishe.receipt.u-abc']).toBeUndefined();
  expect(pack).toBeEnabled();
});

test('an activity outage preserves the available balance and recovers on manual refresh', async () => {
  const serve = api.getMockImplementation()!;
  api.mockImplementation(async (path: string) => {
    if (path === '/api/billing/history') throw new Error('activity offline');
    return serve(path);
  });
  await render(<Account />);
  expect(await screen.findByText('1,234')).toBeTruthy();
  expect(await screen.findByText(/Could not load activity/)).toBeTruthy();
  expect(screen.queryByText('No activity yet.')).toBeNull();
  api.mockImplementation(serve);
  await fireEvent.press(screen.getByRole('button', { name: 'Refresh balance' }));
  expect(await screen.findByText('Credits purchased')).toBeTruthy();
  expect(screen.queryByText(/Could not load activity/)).toBeNull();
});

test('displays fractional holds at closure and warns when an updated balance is unavailable', async () => {
  const serve = api.getMockImplementation()!;
  await render(<Account />);
  await screen.findByText('1,234');
  api.mockImplementation(async (path: string) => path === '/api/billing/balance'
    ? { available_credits: 0, reserved_credits: 0.125, starter_credits: 0 } : serve(path));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete my account' }));
  expect(await screen.findByText(/0.125 credits are still held/)).toBeTruthy();
  expect(screen.queryByText(/1,234 remaining credits/)).toBeNull();
  api.mockImplementation(async (path: string) => {
    if (path === '/api/billing/balance') throw new Error('offline');
    return serve(path);
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Refresh balance' }));
  expect(await screen.findByText(/Cannot verify your current balance or holds/)).toBeTruthy();
  expect(screen.queryByText(/0.125 credits are still held/)).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  expect(screen.getByRole('button', { name: 'Permanently delete my account' })).toBeEnabled();
});

test('a packs outage cannot hide a pending receipt or prevent reconciliation', async () => {
  const serve = api.getMockImplementation()!;
  mockReceipts['tayarishe.receipt.u-abc'] = 'persisted';
  api.mockImplementation(async (path: string) => {
    if (path.includes('/packs')) throw new Error('no packs');
    return serve(path);
  });
  await render(<Account />);
  expect(await screen.findByText(/Store purchase received/)).toBeTruthy();
  expect(postJson).toHaveBeenCalledWith('/api/billing/store-receipt', { transaction_id: 'persisted' });
  (postJson as jest.Mock).mockResolvedValue({ status: 'refunded' });
  api.mockImplementation(serve);
  await fireEvent.press(screen.getByRole('button', { name: 'Refresh balance' }));
  expect(await screen.findByText(/store reported a refund/)).toBeTruthy();
  expect(mockReceipts['tayarishe.receipt.u-abc']).toBeUndefined();
  expect(await screen.findByRole('button', { name: '5,000 credits for KES 650.00' })).toBeEnabled();
});
