import { fireEvent, render, screen } from '@testing-library/react-native';
import { getJson, postJson } from '@/utils/api';
import { Coach } from './coach';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/components/markdown', () => { const { Text } = jest.requireActual('react-native'); return function MockMarkdown({ text }: { text: string }) { return <Text testID="formatted">{text}</Text>; }; });
jest.mock('@/utils/api', () => ({ getJson: jest.fn(async (path: string) => { if (path.includes('/history')) return { sessions: [] }; throw new Error('offline'); }), postJson: jest.fn() }));

const question = (q: string, options?: Record<string, string>) => ({ type: options ? 'mcq' : 'short_answer', question: q, options });

test('practise: start, answer, read feedback, finish with a summary', async () => {
  const mock = postJson as jest.Mock;
  mock.mockResolvedValueOnce({ id: 's1', index: 0, total: 2, done: false, question: question('Big-O of binary search?', { A: 'O(n)', B: 'O(log n)' }), answers: [], summary: null })
    .mockResolvedValueOnce({ id: 's1', index: 1, total: 2, done: false, question: { type: 'free_response', question: 'Explain a hash collision.', options: {} },
      answers: [{ result: { score: 100, feedback: 'Exactly right.' } }], summary: null })
    .mockResolvedValueOnce({ id: 's1', index: 2, total: 2, done: true, question: null,
      answers: [{ result: { score: 100, feedback: 'Exactly right.' } }, { result: { score: 60, feedback: 'Mention chaining.', hint: 'Compare open addressing.' } }],
      summary: { score: 80, next_actions: ['Review hashing, then practise again.'] } });
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Algorithms');
  await fireEvent.press(screen.getByRole('tab', { name: 'Recap' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(mock).toHaveBeenLastCalledWith('/api/coach/sessions', { start_key: expect.stringMatching(/^[a-zA-Z0-9_-]{16,80}$/), learner: 'me', topic: 'Algorithms', mode: 'recap', n: 5, evidence: 'notes', supports_drawing: false, difficulty: 'medium', minutes: 0 });
  await fireEvent.press(await screen.findByRole('button', { name: 'B. O(log n)' }));
  expect(mock).toHaveBeenLastCalledWith('/api/coach/sessions/s1/answers', { learner: 'me', answer: 'B', index: 0, confidence: 3 });
  expect(await screen.findByText('Exactly right.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Your answer'), 'Two keys hash to the same slot.');
  await fireEvent.press(screen.getByRole('button', { name: 'Submit answer' }));
  expect(await screen.findByText('Overall 80/100')).toBeTruthy();
  expect(screen.getByText('• Review hashing, then practise again.')).toBeTruthy();
  expect(screen.getByText('Compare open addressing.')).toBeTruthy();
  mock.mockResolvedValueOnce({ id: 'd', cards: [{ front: 'Hashing?', back: 'Chaining' }] });
  await fireEvent.press(screen.getByRole('button', { name: 'Save correction cards' }));
  expect(mock).toHaveBeenLastCalledWith('/api/coach/sessions/s1/corrections', { learner: 'me' });
  expect(await screen.findByText('Corrections saved in Flashcards.')).toBeTruthy();
});

test('interview answers with empty options are writable and a failed grade preserves the draft', async () => {
  const mock = postJson as jest.Mock;
  mock.mockResolvedValueOnce({ id: 'i', index: 0, total: 2, done: false, answers: [], mode: 'interview',
    question: { type: 'free_response', options: {}, question: 'Explain a race condition.' } })
    .mockRejectedValueOnce(new Error('Retry grading'));
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Concurrency');
  await fireEvent.press(screen.getByRole('tab', { name: 'Interview' }));
  await fireEvent.press(screen.getByRole('tab', { name: 'General knowledge' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(mock).toHaveBeenLastCalledWith('/api/coach/sessions', expect.objectContaining({ mode: 'interview', evidence: 'general' }));
  await fireEvent.changeText(await screen.findByLabelText('Your answer'), 'Outcomes depend on timing.');
  await fireEvent.press(screen.getByRole('button', { name: 'Submit answer' }));
  expect(await screen.findByDisplayValue('Outcomes depend on timing.')).toBeTruthy();
  expect(screen.getByText('Retry grading')).toBeTruthy();
});

test('an exam defers a question and submits the next answer with the new revision', async () => {
  const mock = postJson as jest.Mock;
  const exam = { id: 'timed', mode: 'exam', index: 0, total: 2, answers: [], deadline: Date.now() / 1000 + 300 };
  mock.mockResolvedValueOnce({ ...exam, question: { ...question('Explain locks.'), key: 'a' } })
    .mockResolvedValueOnce({ ...exam, revision: 1, question: { ...question('Name a queue.', { A: 'FIFO' }), key: 'b' } })
    .mockResolvedValueOnce({ ...exam, revision: 1, index: 1, question: { ...question('Explain locks.'), key: 'a' } });
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Workers');
  await fireEvent.press(screen.getByRole('tab', { name: 'Exam' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(mock).toHaveBeenLastCalledWith('/api/coach/sessions', expect.objectContaining({ minutes: 10, question_type: 'mixed' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Skip and revisit' }));
  expect(mock).toHaveBeenLastCalledWith('/api/coach/sessions/timed/defer', { learner: 'me', index: 0, revision: 0 });
  await fireEvent.press(await screen.findByRole('button', { name: 'A. FIFO' }));
  expect(mock).toHaveBeenLastCalledWith('/api/coach/sessions/timed/answers', expect.objectContaining({ revision: 1, answer: 'A' }));
  expect(await screen.findByText('Explain locks.')).toBeTruthy();
  expect(screen.queryByText('Skip and revisit')).toBeNull();
});

test('lost response reconciles with a pending grade and retries only the accepted answer', async () => {
  const state = { id: 'slow', topic: 'Concurrency', mode: 'exam', index: 0, revision: 2, total: 2,
    deadline: 1060, server_time: 1059, grounding: 'documents', sources: [], answers: [], done: false,
    summary: null, question: { type: 'free_response', key: 'q1', question: 'Explain locking.', options: {} } };
  (postJson as jest.Mock).mockResolvedValueOnce(state).mockRejectedValueOnce(new Error('Disconnected'))
    .mockResolvedValueOnce({ ...state, deadline: 1401, server_time: 1400, index: 1,
      question: { ...state.question, key: 'q2', question: 'Explain backpressure.' } });
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Workers');
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  await fireEvent.changeText(await screen.findByLabelText('Your answer'), 'Serialize writers');
  (getJson as jest.Mock).mockResolvedValueOnce({ ...state, server_time: 1061, pending: true })
    .mockResolvedValueOnce({ ...state, server_time: 1399, retry_grade: { answer: 'Serialize writers', confidence: 3 } });
  await fireEvent.press(screen.getByRole('button', { name: 'Submit answer' }));
  expect(await screen.findByText(/Grading is in progress/)).toBeTruthy();
  expect(screen.queryByText('Finish exam early')).toBeNull();
  expect(screen.queryByText('Submit answer')).toBeNull();
  await fireEvent.press(screen.getByText('Refresh session'));
  await fireEvent.press(await screen.findByText('Retry grading'));
  expect(postJson).toHaveBeenLastCalledWith('/api/coach/sessions/slow/answers',
    { learner: 'me', answer: 'Serialize writers', confidence: 3, revision: 2, index: 0 });
  expect(await screen.findByText('Explain backpressure.')).toBeTruthy();
  expect(screen.queryByDisplayValue('Serialize writers')).toBeNull();
});

test('selects only indexed notes and excludes the selection from general practice', async () => {
  await render(<Coach />);
  (getJson as jest.Mock).mockResolvedValueOnce({ sources: [
    { source: 'workers.pdf', chunks: 3 }, { source: 'blank.pdf', chunks: 0 },
  ] });
  await fireEvent.press(screen.getByText('Choose notes'));
  expect(screen.queryByText('blank.pdf')).toBeNull();
  await fireEvent.press(await screen.findByText('workers.pdf'));
  expect(screen.getByText('Only notes named workers.pdf')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Workers');
  (postJson as jest.Mock).mockRejectedValueOnce(new Error('No matches')).mockRejectedValueOnce(new Error('Busy'));
  await fireEvent.press(screen.getByText('Start practice'));
  expect(postJson).toHaveBeenLastCalledWith('/api/coach/sessions', expect.objectContaining({ source: 'workers.pdf', evidence: 'notes' }));
  await fireEvent.press(screen.getByText('General knowledge'));
  await fireEvent.press(screen.getByText('Start practice'));
  expect((postJson as jest.Mock).mock.calls.at(-1)[1].source).toBeUndefined();
});

test('reuses the start key after timeout and changes it when the learner changes settings', async () => {
  const mock = postJson as jest.Mock;
  mock.mockClear().mockRejectedValue(new Error('Timed out'));
  await render(<Coach />);
  const edit = (s: string) => fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), s);
  const start = () => fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  await edit('Worker pools');
  await start();
  await start();
  await edit('SQL');
  await start();
  const keys = mock.mock.calls.map(([, body]) => body.start_key);
  expect(keys).toHaveLength(3);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});
