import { AppState } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setScope } from '@/utils/scope';
import { getJson, postJson } from '@/utils/api';
import { Coach } from './coach';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-crypto', () => ({
  randomUUID: jest.requireActual('node:crypto').randomUUID,
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: async (algorithm: string, text: string) =>
    jest.requireActual('node:crypto').createHash(algorithm).update(text).digest('hex'),
}));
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

test.each([[5, 2], [10, 5], [20, 10]])('a %i minute diagnostic reserves correction time and adjusts the pace', async (budget, total) => {
  const server = { id: 'plan', mode: 'exam', index: 0, total, done: false, answers: [], server_time: 1000,
    deadline: 1000 + budget * 48, revision_plan: { average_seconds: null, review_seconds: budget * 12 },
    question: question('Explain the tradeoff.') };
  (postJson as jest.Mock).mockResolvedValueOnce(server)
    .mockResolvedValueOnce({ ...server, index: 1, server_time: 1200, question: question('What if memory halves?'),
      revision_plan: { average_seconds: 200, review_seconds: budget * 12 } });
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Worker pools');
  await fireEvent.press(screen.getByRole('tab', { name: 'Exam' }));
  await fireEvent.press(screen.getByRole('tab', { name: budget + ' min' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(postJson).toHaveBeenLastCalledWith('/api/coach/sessions', expect.objectContaining({
    minutes: budget * 0.8, revision_minutes: budget, n: total,
  }));
  expect(await screen.findByText(/seconds per remaining question/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Your answer'), 'Compare CPU and I/O.');
  await fireEvent.press(screen.getByRole('button', { name: 'Submit answer' }));
  expect(await screen.findByText(/averaged 200 seconds/)).toBeTruthy();
  expect(screen.queryByText(/Overall/)).toBeNull();
});

test('returning to a finished diagnostic separates untested material from priority corrections', async () => {
  (getJson as jest.Mock).mockResolvedValueOnce({ sessions: [{ id: 'past', completed: true, topic: 'SQL', mode: 'exam' }] })
    .mockResolvedValueOnce({ id: 'past', mode: 'exam', index: 1, total: 2, done: true, deadline: 1000,
      revision_plan: { average_seconds: 45, review_seconds: 60 },
      answers: [{ question: 'Join?', topic: 'Joins', result: { feedback: 'Check nulls.', score: 0 } }],
      summary: { score: 0, next_actions: [], topics: [
        { topic: 'Joins', attempts: 1, score: 0, unanswered: 0 },
        { topic: 'Indexes', attempts: 0, score: 0, unanswered: 1 }] } });
  await render(<Coach />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Results · SQL · exam' }));
  expect(await screen.findByText(/Correct first · Joins/)).toBeTruthy();
  expect(screen.getByText(/Still untested · Indexes/)).toBeTruthy();
  expect(screen.queryByText('Indexes · 0/100 · 1 unanswered')).toBeNull();
});

test('a lost start survives remount only for the same login and clears after confirmation', async () => {
  const mock = postJson as jest.Mock;
  mock.mockClear().mockRejectedValue(new Error('Lost response'));
  const retry = async () => {
    const view = await render(<Coach />);
    await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Private interview');
    await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
    await view.unmount();
    return mock.mock.calls.at(-1)[1].start_key;
  };
  try {
    setScope('scopeA');
    const first = await retry();
    const keys = await AsyncStorage.getAllKeys();
    expect(JSON.stringify(await AsyncStorage.multiGet(keys))).not.toContain('Private interview');
    setScope('scopeB');
    expect(await retry()).not.toBe(first);
    setScope('scopeA');
    mock.mockResolvedValueOnce({ id: 'replay', index: 0, total: 1, done: false,
      question: question('Describe a pool.'), answers: [], summary: null });
    expect(await retry()).toBe(first);
    expect(await retry()).not.toBe(first);
  } finally { setScope(''); }
});

test('does not send a start if recovery cannot be saved or the login changed during storage', async () => {
  (postJson as jest.Mock).mockClear();
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Retries');
  const start = () => fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('Disk full'));
  await start();
  expect(postJson).not.toHaveBeenCalled();
  expect(screen.getByText(/free up space/i)).toBeTruthy();
  try {
    (AsyncStorage.setItem as jest.Mock).mockImplementationOnce(async () => { setScope('another'); });
    await start();
    expect(postJson).not.toHaveBeenCalled();
  } finally { setScope(''); }
});

test('remount while preparing shares the same request and result', async () => {
  let finish!: (value: unknown) => void;
  const pending = new Promise(resolve => { finish = resolve; });
  (postJson as jest.Mock).mockClear().mockReturnValueOnce(pending);
  const open = async () => {
    const view = await render(<Coach />);
    await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Shared generation');
    await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
    return view;
  };
  const first = await open();
  await first.unmount();
  await open();
  expect(postJson).toHaveBeenCalledTimes(1);
  await act(async () => finish({ id: 'once', index: 0, total: 1, done: false,
    question: question('How do retries work?'), answers: [], summary: null }));
  expect(await screen.findByText('How do retries work?')).toBeTruthy();
});

test.each(['read error', 'invalid key'])('checks recent sessions before risking a duplicate on %s', async problem => {
  (postJson as jest.Mock).mockClear();
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Recovery');
  const load = AsyncStorage.getItem as jest.Mock;
  if (problem === 'read error') load.mockRejectedValueOnce(new Error('I/O error'));
  else load.mockResolvedValueOnce('broken');
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(await screen.findByText(/Check recent sessions/)).toBeTruthy();
  expect(postJson).not.toHaveBeenCalled();
});

test('foreground history recovers web work and ignores an older response', async () => {
  const alreadyMocked = jest.isMockFunction(AppState.addEventListener);
  const listener = jest.spyOn(AppState, 'addEventListener');
  const get = getJson as jest.Mock;
  let finish!: (value: object) => void;
  get.mockRejectedValueOnce(new Error('offline'))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ sessions: [{ id: 'web', topic: 'Algorithms', mode: 'exam', completed: false }] });
  try {
    await render(<Coach />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Retry history' }));
    const active = listener.mock.calls.filter(([name]) => name === 'change').at(-1)![1];
    await act(async () => { active('active'); });
    await act(async () => { finish({ sessions: [] }); });
    expect(screen.getByRole('button', { name: 'Resume · Algorithms · exam' })).toBeTruthy();
    expect(screen.queryByText('Could not load practice history.')).toBeNull();
  } finally { if (!alreadyMocked) listener.mockRestore(); }
});

test('disputing a completed question updates progress only on acknowledgement and can be undone', async () => {
  const done = { id: 'completed', topic: 'Units', index: 1, total: 1, mode: 'exam', done: true, disputed: [],
    answers: [{ question: 'Unit?', answer: 'B', answer_text: 'Watt', result: { score: 0, feedback: 'Check.' } }],
    summary: { scored: 1, score: 0, next_actions: [] } };
  const post = postJson as jest.Mock;
  post.mockResolvedValueOnce(done).mockResolvedValueOnce({ ...done, disputed: [0], summary: { ...done.summary, scored: 0 } })
    .mockResolvedValueOnce(done);
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Units');
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(await screen.findByText('Your answer · Watt')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Dispute question 1 and exclude from score' }));
  expect(post).toHaveBeenLastCalledWith('/api/coach/sessions/completed/dispute', { learner: 'me', index: 0, disputed: true });
  expect(await screen.findByText('No questions left to score.')).toBeTruthy();
  expect(screen.queryByText('Save correction cards')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Restore question 1' }));
  expect(post).toHaveBeenLastCalledWith('/api/coach/sessions/completed/dispute', { learner: 'me', index: 0, disputed: false });
  expect(await screen.findByText('Overall 0/100')).toBeTruthy();
});

test.each([0, 5])('separates timeout from mistakes after %i attempts on a zero-score exam', async attempts => {
  const unanswered = 5 - attempts;
  (postJson as jest.Mock).mockResolvedValueOnce({
    id: 'zero', mode: 'exam', done: true, total: 5, index: attempts, question: null,
    answers: Array.from({ length: attempts }, (_, i) => ({ question: 'Q' + i, reference: 'Joule',
      explanation: 'Units', result: { score: 0, feedback: 'Revise units.' } })),
    summary: { score: 0, attempted: attempts, missed: attempts, unanswered, timed_out: unanswered,
      topics: [{ topic: 'Units', score: 0, attempts, unanswered }],
      next_actions: [attempts ? 'Revise units.' : 'Practise pacing.'] },
  });
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Physics');
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(await screen.findByText(`${attempts} attempted · ${attempts} missed · ${unanswered} unanswered · ${unanswered} timed out`)).toBeTruthy();
  expect(screen.queryByText(/higher difficulty/i)).toBeNull();
});

test('a missed item prepares a short recap using its exact notes before generation', async () => {
  const post = postJson as jest.Mock;
  post.mockResolvedValueOnce({ id: 'weak', topic: 'Physics', index: 1, total: 1, mode: 'exam', done: true,
    grounding: 'documents', answers: [{ question: 'Unit?', topic: 'Energy', answer: 'B',
      citation: { source: 'Units.pdf', page: 1, quote: 'Energy is measured in joules.' },
      result: { score: 0, feedback: 'Check.' } }], summary: { score: 0, next_actions: [] } })
    .mockRejectedValueOnce(new Error('Stopped'));
  await render(<Coach />);
  await fireEvent.changeText(screen.getByLabelText('What are you preparing for?'), 'Physics');
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(await screen.findByText('Confidence unknown')).toBeTruthy();
  const previous = post.mock.calls.length;
  await fireEvent.press(screen.getByRole('button', { name: 'Practise question 1 topic · Energy' }));
  expect(post.mock.calls.length).toBe(previous);
  await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
  expect(post).toHaveBeenLastCalledWith('/api/coach/sessions', expect.objectContaining({
    topic: 'Energy', source: 'Units.pdf', n: 2, mode: 'recap', evidence: 'notes' }));
});
