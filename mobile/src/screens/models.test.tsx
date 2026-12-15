import { fireEvent, render, screen } from '@testing-library/react-native';

import { ModelProvider } from '@/hooks/use-model';
import { getJson, postJson } from '@/utils/api';
import { Models } from './models';
import { Quiz } from './quiz';

jest.mock('expo-router', () => ({ router: { canGoBack: () => true, back: jest.fn() } }));
jest.mock('@/components/markdown', () => () => null);
jest.mock('@/utils/api', () => ({ getJson: jest.fn(), postJson: jest.fn() }));

const hosted = {
  id: 'premium-gpt', installed: true, tier: 'premium', pullable: false, recommended_use: 'Detailed coding',
  cost: { status: 'metered', input_per_k: '2.18', output_per_k: '17.5', cached_per_k: '0.15',
    example_credits: '15.95', input_tokens: 2500, output_tokens: 600 },
  local_reference: { tag: 'gpt-oss:120b', parameters: '120B', download_gb: 65, memory_gb: 96 },
};

beforeEach(() => jest.clearAllMocks());

test('inspecting a premium route is free of side effects and a confirmed choice reaches the quiz', async () => {
  (getJson as jest.Mock).mockResolvedValue({ default_model: 'open-default', catalogue: [hosted] });
  (postJson as jest.Mock).mockResolvedValue([]);
  await render(<ModelProvider><Models /><Quiz /></ModelProvider>);
  await fireEvent.press(await screen.findByRole('button', { name: 'Details for premium-gpt' }));
  expect(screen.getByText(/15.95 credits/)).toBeTruthy();
  expect(screen.getByText(/Cached input.*0.15/)).toBeTruthy();
  expect(screen.getByText(/96 GB RAM target/)).toBeTruthy();
  expect(screen.getByText(/requires purchased credits/)).toBeTruthy();
  expect(screen.getByText('Current · open-default')).toBeTruthy();
  expect(postJson).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Use premium-gpt' }));
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Indexes');
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  expect(postJson).toHaveBeenCalledWith('/api/quiz/generate', expect.objectContaining({ model: 'premium-gpt' }), expect.anything());
  await fireEvent.press(screen.getByRole('button', { name: 'Use server default' }));
  expect(screen.getByText('Current · open-default')).toBeTruthy();
});

test('uninstalled models show hardware without offering selection and the catalogue can recover', async () => {
  (getJson as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    catalogue: [{ ...hosted, id: 'gpt-oss:120b', pullable: true, installed: false, tier: null, cost: { status: 'local' } }],
  });
  await render(<ModelProvider><Models /></ModelProvider>);
  await fireEvent.press(await screen.findByRole('button', { name: 'Retry models' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Details for gpt-oss:120b' }));
  expect(screen.getByText('0 Tayarishe credits')).toBeTruthy();
  expect(screen.getByText(/65 GB download/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Use gpt-oss:120b' })).toBeNull();
});

test('unavailable rates stay unknown and a fresh sign-in forgets the selected model', async () => {
  (getJson as jest.Mock).mockResolvedValue({ catalogue: [{ ...hosted, cost: { status: 'unavailable' } }] });
  const tree = await render(<ModelProvider key="one"><Models /></ModelProvider>);
  await fireEvent.press(await screen.findByRole('button', { name: 'Details for premium-gpt' }));
  expect(screen.getByText('Price unavailable')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Use premium-gpt' }));
  expect(screen.getByText('Current · premium-gpt')).toBeTruthy();
  await tree.rerender(<ModelProvider key="two"><Models /></ModelProvider>);
  expect(await screen.findByText('Price unavailable')).toBeTruthy();
  expect(screen.queryByText('Current · premium-gpt')).toBeNull();
});
