import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ModelPicker } from '../components/ModelPicker';
import type { ModelInfo } from '../api/types';
const mocks = vi.hoisted(() => ({ refresh: vi.fn(), stream: vi.fn(), catalogue: [] as ModelInfo[] }));
vi.mock('../context/ModelContext', () => ({ useModelContext: () => ({
  supported: ['glm4:9b'], installed: [], selected: 'glm4:9b', setSelected: vi.fn(),
  refresh: mocks.refresh, online: true, catalogue: mocks.catalogue,
}) }));
vi.mock('../api/stream', () => ({ streamPost: mocks.stream }));

it('shows a failed download and preserves the selected model for retry', async () => {
  mocks.stream.mockImplementation(async (_path, body, handlers) => {
    expect(body.model).toBe('glm4:9b');
    handlers.onEvent({ type: 'progress', status: 'Downloading', completed: 10, total: 20 });
    handlers.onEvent({ type: 'error', message: 'Download failed. Check the model tag.' });
  });
  render(<ModelPicker />);
  await userEvent.click(screen.getByRole('button', { name: 'Pull' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Download failed');
  expect(screen.getByRole('button', { name: 'Pull' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Model' })).toHaveTextContent('glm4:9b');
});

it('opens model details in a labelled dialog and closes without expanding the toolbar', async () => {
  mocks.catalogue = [{ id: 'glm4:9b', installed: false, availability: 'not installed', tools: null,
    structured_output: true, recommended_use: 'Technical explanations.', resources: 'Requires local memory.' }];
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  render(<ModelPicker />);
  await userEvent.click(screen.getByRole('button', { name: 'Model info' }));
  expect(screen.getByRole('dialog', { name: 'glm4:9b' })).toBeInTheDocument();
  expect(screen.getByText('Not verified')).toBeInTheDocument();
  expect(screen.getByText('Technical explanations.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Close model info' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('hides Pull for hosted models and describes them as available', async () => {
  mocks.catalogue = [{ id: 'glm4:9b', installed: true, availability: 'installed', tools: null, structured_output: null,
    recommended_use: 'Everyday study.', resources: 'Balanced speed and cost', tier: 'open', pullable: false }];
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  render(<ModelPicker />);
  expect(screen.queryByRole('button', { name: 'Pull' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Model info' }));
  expect(screen.getByText('Available')).toBeInTheDocument();
});

it('keeps Pull for self-hosted models that are not installed', () => {
  mocks.catalogue = [{ id: 'glm4:9b', installed: false, availability: 'downloadable', tools: null, structured_output: null,
    recommended_use: 'Study.', resources: 'Local memory', tier: null, pullable: true }];
  render(<ModelPicker />);
  expect(screen.getByRole('button', { name: 'Pull' })).toBeInTheDocument();
});

it('prices a hosted example separately from local hardware and never offers a hosted download', async () => {
  mocks.catalogue = [{ id: 'glm4:9b', installed: true, availability: 'installed', tools: null, structured_output: null,
    recommended_use: 'Study.', resources: 'Hosted', tier: 'premium', pullable: false,
    cost: { status: 'metered', input_per_k: '0.1815', output_per_k: '0.30315', cached_per_k: '0.015',
      input_tokens: 2500, output_tokens: 600, example_credits: '0.636' },
    local_reference: { tag: 'qwen3:235b', parameters: '235B', download_gb: 142, memory_gb: 192 } }];
  render(<ModelPicker />);
  await userEvent.click(screen.getByRole('button', { name: 'Model info' }));
  expect(screen.getByText(/0.636 credits/)).toBeVisible();
  expect(screen.getByText('0.1815')).toBeVisible();
  expect(screen.getByText('0.30315')).toBeVisible();
  expect(screen.getByText(/requires purchased credits/)).toBeVisible();
  expect(screen.getByText('Self-hosted alternative')).toBeVisible();
  expect(screen.getByText('192 GB')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Pull' })).toBeNull();
});

it('shows an unavailable price without suggesting free use', async () => {
  mocks.catalogue = [{ id: 'glm4:9b', installed: true, availability: 'installed', tools: null, structured_output: null,
    recommended_use: 'Study.', resources: 'Hosted', tier: 'open', pullable: false, cost: { status: 'unavailable' } }];
  render(<ModelPicker />);
  await userEvent.click(screen.getByRole('button', { name: 'Model info' }));
  expect(screen.getByText(/Price unavailable/)).toBeVisible();
  expect(screen.queryByText(/0 Tayarishe credits/)).toBeNull();
});

it('previews another size without changing the selection and allows cancelling a large download', async () => {
  const entry = { id: 'glm4:9b', installed: false, availability: 'downloadable', tools: null, structured_output: null,
    recommended_use: 'Study.', resources: 'Local', pullable: true,
    local_reference: { tag: 'glm4:9b', parameters: '9B', download_gb: 10, memory_gb: 16 } };
  mocks.catalogue = [entry, { ...entry, id: 'qwen3:235b',
    local_reference: { tag: 'qwen3:235b', parameters: '235B', download_gb: 142, memory_gb: 192 } }];
  render(<ModelPicker />);
  await userEvent.click(screen.getByRole('button', { name: 'Model info' }));
  await userEvent.selectOptions(screen.getByLabelText('Compare models'), 'qwen3:235b');
  expect(screen.getByText('~142 GB')).toBeVisible();
  expect(screen.getByText('0 Tayarishe credits')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Close model info' }));
  expect(screen.getByRole('button', { name: 'Model' })).toHaveTextContent('glm4:9b');
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  mocks.stream.mockClear();
  await userEvent.click(screen.getByRole('button', { name: 'Pull' }));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('10 GB'));
  expect(mocks.stream).not.toHaveBeenCalled();
  confirm.mockRestore();
});
