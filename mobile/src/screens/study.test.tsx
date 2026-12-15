import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { getJson, postJson, stream } from '@/utils/api';
import { Study } from './study';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/components/markdown', () => { const { Text } = jest.requireActual('react-native'); return function MockMarkdown({ text }: { text: string }) { return <Text>{text}</Text>; }; });
jest.mock('@/utils/upload', () => ({ pickAndUpload: jest.fn(async () => ({ id: 'one', state: 'running' })) }));
jest.mock('@/utils/api', () => ({ getJson: jest.fn(async () => ({ jobs: [] })), stream: jest.fn(), postJson: jest.fn() }));

const mockStream = stream as jest.Mock;
beforeEach(() => jest.clearAllMocks());

test('an answer streams in, with its sources', async () => {
  mockStream.mockImplementation(async (_p: string, _b: unknown, onEvent: (e: unknown) => void) => {
    onEvent({ type: 'token', text: 'Force equals ' }); onEvent({ type: 'token', text: 'mass times acceleration.' });
    onEvent({ type: 'sources', sources: [{ source: 'physics.pdf' }] }); onEvent({ type: 'done' });
  });
  await render(<Study />);
  await fireEvent.changeText(screen.getByLabelText('Your question'), "What is Newton's second law?");
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByText('Force equals mass times acceleration.')).toBeTruthy();
  expect(screen.getByText('Sources: physics.pdf')).toBeTruthy();
  expect(mockStream).toHaveBeenCalledWith('/api/chat/stream', expect.objectContaining({ question: "What is Newton's second law?" }), expect.any(Function), expect.anything());
});

test('the tutor and code modes use their own endpoints', async () => {
  mockStream.mockResolvedValue(undefined);
  await render(<Study />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Tutor' }));
  await fireEvent.changeText(screen.getByLabelText('Your question'), 'Quiz me');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(mockStream).toHaveBeenCalledWith('/api/agent/stream', expect.objectContaining({ message: 'Quiz me' }), expect.any(Function), expect.anything()));
});

test('a dropped connection keeps the partial answer and explains what happened', async () => {
  mockStream.mockImplementation(async (_p: string, _b: unknown, onEvent: (e: unknown) => void) => {
    onEvent({ type: 'token', text: 'Partial answer' });
    throw new Error('The connection dropped before the answer finished. Check your connection and try again.');
  });
  await render(<Study />);
  await fireEvent.changeText(screen.getByLabelText('Your question'), 'q');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/connection dropped/);
  expect(screen.getByText('Partial answer')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();         // not stuck on a spinner
});

test('a credit shortfall is shown, not swallowed', async () => {
  mockStream.mockRejectedValue(new Error('Not enough credits for this action. You have 2 credits and this needs about 13.'));
  await render(<Study />);
  await fireEvent.changeText(screen.getByLabelText('Your question'), 'q');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/needs about 13/);
});

test('adding notes uploads a file and says what happens next', async () => {
  await render(<Study />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add notes (PDF or photo)' }));
  expect(await screen.findByText(/being read/)).toBeTruthy();
});

test('switching stops the old request, drains its pending tokens and isolates drafts and late frames', async () => {
  mockStream.mockImplementationOnce(async (_p, _b, emit) => {
    emit({ type: 'token', text: 'First' });
    emit({ type: 'token', text: ' part' });
    return new Promise(() => {});
  });
  await render(<Study />);
  const tab = (name: string) => fireEvent.press(screen.getByRole('tab', { name }));
  const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
  await fireEvent.changeText(screen.getByLabelText('Your question'), 'Old question');
  await press('Send');
  const [, body, late, signal] = mockStream.mock.calls[0];
  await tab('Tutor');
  expect(signal.aborted).toBe(true);
  late({ type: 'token', text: 'Late' });
  expect(screen.queryByText('First part')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Your question'), 'Tutor draft');
  await tab('My notes');
  expect(screen.getByText('First part')).toBeTruthy();
  expect(screen.getByText('Stopped · incomplete reply')).toBeTruthy();
  expect(screen.getByLabelText('Your question').props.value).toBe('');
  await press('Edit and retry');
  expect(screen.getByLabelText('Your question').props.value).toBe('Old question');
  expect(mockStream).toHaveBeenCalledTimes(1);
  await tab('Tutor');
  expect(screen.getByLabelText('Your question').props.value).toBe('Tutor draft');
  await tab('My notes');
  await press('New conversation');
  expect(screen.queryByText('First part')).toBeNull();
  mockStream.mockResolvedValueOnce(undefined);
  await press('Send');
  expect(mockStream.mock.calls[1][1].session_id).not.toBe(body.session_id);
});

test('an error followed by done retains the failure and never replaces a new draft', async () => {
  mockStream.mockImplementationOnce(async (_p, _b, emit) => {
    emit({ type: 'token', text: 'Fragment' });
    emit({ type: 'error', message: 'Provider unavailable' });
    emit({ type: 'done' });
  });
  await render(<Study />);
  await fireEvent.changeText(screen.getByLabelText('Your question'), 'Original');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByText('Failed · incomplete reply')).toBeTruthy();
  expect(screen.getByText('Fragment')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Your question'), 'New draft');
  expect(screen.queryByRole('button', { name: 'Edit and retry' })).toBeNull();
});

test('reopens a mixed queue and retries only the failed scan, without reporting empty work as ready', async () => {
  (getJson as jest.Mock).mockResolvedValueOnce({ jobs: [
    { id: 'a', source: 'blank.pdf', state: 'completed', result: { chunks_added: 0 } },
    { id: 'b', source: 'scan.jpg', state: 'failed', error: 'No readable text.' },
    { id: 'c', source: 'notes.pdf', state: 'completed', result: { chunks_added: 5 } },
  ] });
  (postJson as jest.Mock).mockResolvedValueOnce({ id: 'b', source: 'scan.jpg', state: 'pending' });
  await render(<Study />);
  expect(await screen.findByText(/No new text indexed/)).toBeTruthy();
  expect(screen.getByText('Indexed · 5 new chunks.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry indexing scan.jpg' }));
  expect(postJson).toHaveBeenCalledWith('/api/kb/jobs/b/retry', {});
  expect(await screen.findByText('Queued for indexing.')).toBeTruthy();
  expect(screen.getByText('blank.pdf')).toBeTruthy();
});

test('a scan preview is requested on demand and uncertain labels stay separate', async () => {
  (getJson as jest.Mock).mockResolvedValueOnce({ jobs: [
    { id: 'scan', source: 'notes.jpg', state: 'completed', result: { chunks_added: 1, ocr_preview: true } },
  ] }).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    text: 'Force = mass x acceleration', possible_labels: 'Input and Output',
  });
  await render(<Study />);
  const button = await screen.findByRole('button', { name: 'Check extracted text from notes.jpg' });
  expect(getJson).not.toHaveBeenCalledWith('/api/kb/jobs/scan/preview');
  await fireEvent.press(button);
  expect(await screen.findByText(/Could not load this scan/)).toBeTruthy();
  await fireEvent.press(button);
  expect(getJson).toHaveBeenCalledWith('/api/kb/jobs/scan/preview');
  expect(await screen.findByText('Force = mass x acceleration')).toBeTruthy();
  expect(screen.getByText(/Unverified labels/)).toBeTruthy();
  expect(screen.getByText('Input and Output')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Hide extracted text' }));
  expect(screen.queryByText('Input and Output')).toBeNull();
});
