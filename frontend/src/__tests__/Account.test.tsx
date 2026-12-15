import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getBalance: vi.fn(), getPacks: vi.fn(), getHistory: vi.fn(), startCheckout: vi.fn(), deleteAccount: vi.fn(),
}));
const pay = vi.hoisted(() => ({ openCheckout: vi.fn() }));
const auth = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock('../api/billing', () => api);
vi.mock('../payments/paddle', () => pay);
vi.mock('../auth/session', () => ({ session: auth }));

import { Account } from '../sections/Account/Account';

const balance = { available_credits: 1234, reserved_credits: 0, starter_credits: 200, top_up_url: '' };
beforeEach(() => {
  vi.clearAllMocks();
  api.getBalance.mockResolvedValue(balance);
  api.getPacks.mockResolvedValue({ packs: [{ id: 'web-5', price: '$5', credits: 5000, available: true },
                                           { id: 'web-10', price: '$10', credits: 10500, available: false }] });
  api.getHistory.mockResolvedValue({ entries: [{ id: 2, when: '2026-11-17T10:00:00Z', label: 'Credits purchased', credits: 5000 },
                                               { id: 1, when: '2026-11-16T10:00:00Z', label: 'Study activity', credits: -1.5 }], next_before_id: null });
});

it('shows the balance, the free part of it, and readable history', async () => {
  render(<Account />);
  expect(await screen.findByText('1,234')).toBeInTheDocument();
  expect(screen.getByText(/200 of these are free starter credits/)).toBeInTheDocument();
  expect(screen.getByText('Credits purchased')).toBeInTheDocument();
  expect(screen.getByText('+5,000')).toBeInTheDocument();
  expect(screen.getByText('-1.5')).toBeInTheDocument();
});

it('buys a pack through checkout and refreshes the balance when payment completes', async () => {
  api.startCheckout.mockResolvedValue({ transaction_id: 'txn_1', client_token: 'live_tok', environment: 'live' });
  pay.openCheckout.mockImplementation(async (_checkout: unknown, onComplete: () => void) => { onComplete(); });
  render(<Account />);
  await userEvent.click(await screen.findByRole('button', { name: 'Buy 5,000 credits for $5' }));
  expect(api.startCheckout).toHaveBeenCalledWith('web-5');
  expect(pay.openCheckout).toHaveBeenCalledWith({ transaction_id: 'txn_1', client_token: 'live_tok', environment: 'live' }, expect.any(Function));
  expect(await screen.findByRole('status')).toHaveTextContent('Payment received');
  await waitFor(() => expect(api.getBalance.mock.calls.length).toBeGreaterThan(1));
})

it('does not offer packs that are not on sale', async () => {
  render(<Account />);
  expect(await screen.findByRole('button', { name: 'Buy 10,500 credits for $10' })).toBeDisabled();
});

it('explains a checkout that could not start', async () => {
  api.startCheckout.mockRejectedValue(new Error('The payment provider could not start a checkout. Please retry.'));
  render(<Account />);
  await userEvent.click(await screen.findByRole('button', { name: 'Buy 5,000 credits for $5' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('could not start a checkout');
  expect(pay.openCheckout).not.toHaveBeenCalled();
});

it('requires typing DELETE, warns about the remaining balance, then deletes and signs out', async () => {
  api.deleteAccount.mockResolvedValue(undefined);
  render(<Account />);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
  expect(screen.getByText(/1,234 remaining credits will be lost/)).toBeInTheDocument();
  const confirm = screen.getByRole('button', { name: 'Permanently delete my account' });
  expect(confirm).toBeDisabled();
  await userEvent.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  await userEvent.click(confirm);
  expect(api.deleteAccount).toHaveBeenCalled();
  await waitFor(() => expect(auth.signOut).toHaveBeenCalled());
});

it('keeps the learner signed in and explains when deletion fails', async () => {
  api.deleteAccount.mockRejectedValue(new Error('Billing is temporarily unavailable. Nothing was deleted; please retry.'));
  render(<Account />);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
  await userEvent.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  await userEvent.click(screen.getByRole('button', { name: 'Permanently delete my account' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was deleted');
  expect(auth.signOut).not.toHaveBeenCalled();
});

it('explains that credits are a hosted feature when billing is off', async () => {
  api.getBalance.mockRejectedValue(Object.assign(new Error('Billing is not enabled.'), { status: 404 }));
  render(<Account />);
  expect(await screen.findByText(/Credits and account settings are available on hosted Tayarishe/)).toBeInTheDocument();
});

it('shows who the learner is and links to edit the profile', async () => {
  const { MemoryRouter } = await import('react-router-dom');
  const profile = await import('../profile/ProfileContext');
  const { DEFAULT_PROFILE } = await import('../api/profile');
  const spy = vi.spyOn(profile, 'useProfile').mockReturnValue({ status: 'ready', workspace: 'u-x', save: vi.fn(),
    profile: { ...DEFAULT_PROFILE, display_name: 'Amani', goal: 'exam', exam_context: 'KCSE 2027', level: 'advanced', subjects: ['Chemistry'], accent: 'coral', onboarded: true } });
  render(<MemoryRouter><Account /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Amani' })).toBeInTheDocument();
  expect(screen.getByText('Preparing for KCSE 2027 · Advanced · 10 a day')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: "Amani's avatar" })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Edit profile' })).toHaveAttribute('href', '/setup?edit=1');
  spy.mockRestore();
});

it('keeps the balance available when history fails and retries after reconnect', async () => {
  api.getHistory.mockRejectedValueOnce(new Error('offline'));
  render(<Account />);
  expect(await screen.findByText('1,234')).toBeVisible();
  expect(screen.getByText(/Could not load activity/)).toBeVisible();
  expect(screen.queryByText('No activity yet.')).toBeNull();
  window.dispatchEvent(new Event('online'));
  await screen.findByText('Credits purchased');
  expect(screen.queryByText(/Could not load activity/)).toBeNull();
});

it('distinguishes an unknown closing balance from zero and keeps deletion available', async () => {
  api.getBalance.mockRejectedValue(new Error('offline'));
  render(<Account />);
  await screen.findByText('Credits purchased');
  await userEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
  expect(await screen.findByText(/Cannot verify your current balance or holds/)).toBeVisible();
  await userEvent.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  expect(screen.getByRole('button', { name: 'Permanently delete my account' })).toBeEnabled();
});

it('rechecks held credits on confirmation and warns after a stale balance', async () => {
  render(<Account />);
  await screen.findByText('1,234');
  api.getBalance.mockResolvedValue({ ...balance, available_credits: 0, reserved_credits: 0.125 });
  await userEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
  expect(await screen.findByText(/0.125 credits are still held/)).toBeVisible();
  expect(screen.queryByText(/1,234 remaining credits/)).toBeNull();
  api.getBalance.mockRejectedValueOnce(new Error('offline'));
  window.dispatchEvent(new Event('focus'));
  expect(await screen.findByText(/Cannot verify your current balance or holds/)).toBeVisible();
  expect(screen.queryByText(/0.125 credits are still held/)).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Refresh account' }));
  expect(await screen.findByText(/0.125 credits are still held/)).toBeVisible();
});

it('follows empty history pages without duplicating entries or falsely reporting no activity', async () => {
  const entry = { id: 3, when: '2026-11-17', label: 'Usage correction', credits: 1 };
  api.getHistory.mockResolvedValueOnce({ entries: [], next_before_id: 6 })
    .mockResolvedValueOnce({ entries: [entry], next_before_id: 3 })
    .mockResolvedValueOnce({ entries: [entry, { ...entry, id: 1, label: 'Refund' }], next_before_id: null });
  render(<Account />);
  await screen.findByText('1,234');
  expect(screen.queryByText('No activity yet.')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Show older activity' }));
  await screen.findByText('Usage correction');
  await userEvent.click(screen.getByRole('button', { name: 'Show older activity' }));
  expect(await screen.findByText('Refund')).toBeVisible();
  expect(screen.getAllByText('Usage correction')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Show older activity' })).toBeNull();
});

it('keeps account closure available to an authenticated learner without billing', async () => {
  const { setTokenProvider, resetAccessForTests } = await import('../api/access');
  setTokenProvider(async () => 'hosted');
  try {
    api.getBalance.mockRejectedValueOnce(Object.assign(new Error('Billing is not enabled.'), { status: 404 }));
    render(<Account />);
    await screen.findByText(/Billing is unavailable/);
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Buy 5,000/ })).toBeNull();
  } finally {
    resetAccessForTests();
  }
});

it('does not refresh a different account from a late checkout callback', async () => {
  api.startCheckout.mockResolvedValue({ transaction_id: 'txn_2', client_token: 'client', environment: 'sandbox' });
  pay.openCheckout.mockResolvedValueOnce(undefined);
  const view = render(<Account />);
  await userEvent.click(await screen.findByRole('button', { name: 'Buy 5,000 credits for $5' }));
  await waitFor(() => expect(pay.openCheckout).toHaveBeenCalledOnce());
  view.unmount();
  pay.openCheckout.mock.calls[0][1]();
  expect(api.getBalance).toHaveBeenCalledOnce();
});

it('keeps the local avatar editor after billing reports disabled', async () => {
  const { MemoryRouter } = await import('react-router-dom');
  const profile = await import('../profile/ProfileContext');
  const { DEFAULT_PROFILE } = await import('../api/profile');
  const spy = vi.spyOn(profile, 'useProfile').mockReturnValue({ status: 'ready', workspace: 'local', save: vi.fn(),
    profile: { ...DEFAULT_PROFILE, display_name: 'Tay', avatar_seed: 'tp3d01bl', onboarded: true } });
  api.getBalance.mockRejectedValue(Object.assign(new Error('Billing is not enabled.'), { status: 404 }));
  try {
    render(<MemoryRouter><Account /></MemoryRouter>);
    await screen.findByText(/does not have billing enabled/);
    expect(screen.getByRole('link', { name: 'Change avatar' })).toHaveAttribute('href', '/setup?edit=1&avatar=1');
    expect(screen.getByRole('link', { name: 'Edit profile' })).toBeInTheDocument();
    expect(screen.queryByText('Buy credits')).toBeNull();
    expect(screen.queryByText(/Delete my account/i)).toBeNull();
  } finally { spy.mockRestore(); }
});
