import { router } from 'expo-router';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { postJson } from '@/utils/api';
import { Quiz } from './quiz';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/components/markdown', () => { const { Text } = jest.requireActual('react-native'); return function MockMarkdown({ text }: { text: string }) { return <Text testID="formatted">{text}</Text>; }; });
jest.mock('@/utils/api', () => ({ postJson: jest.fn() }));

test('make a quiz, answer it, see the score', async () => {
  (postJson as jest.Mock).mockResolvedValue([
    { question: 'Unit of force?', options: { A: 'Newton', B: 'Joule' }, correct: 'A', explanation: 'F = ma, in newtons.' },
    { question: 'Unit of energy?', options: { A: 'Watt', B: 'Joule' }, correct: 'B', explanation: 'Energy is in joules.' },
  ]);
  await render(<Quiz />);
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Mechanics');
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  expect(postJson).toHaveBeenCalledWith('/api/quiz/generate', { topic: 'Mechanics', n: 5, question_type: 'mcq' }, expect.any(AbortSignal));
  await fireEvent.press(await screen.findByRole('button', { name: 'A. Newton' }));
  expect(screen.getByText(/Correct\./)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'A. Watt' }));
  expect(screen.getByText(/Not quite: the answer is B/)).toBeTruthy();
  expect(screen.getByText('You scored 1 of 2.')).toBeTruthy();
});

test('right and wrong answers each get their own haptic, and a good score celebrates', async () => {
  const Haptics = jest.requireMock('expo-haptics');
  jest.clearAllMocks();
  (postJson as jest.Mock).mockResolvedValue([
    { question: 'Unit of force?', options: { A: 'Newton', B: 'Joule' }, correct: 'A' },
    { question: 'Unit of power?', options: { A: 'Watt', B: 'Volt' }, correct: 'A' },
    { question: 'Unit of charge?', options: { A: 'Coulomb', B: 'Tesla' }, correct: 'A' },
  ]);
  await render(<Quiz />);
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Units');
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'A. Newton' }));
  expect(Haptics.notificationAsync).toHaveBeenLastCalledWith('success');
  await fireEvent.press(screen.getByRole('button', { name: 'B. Volt' }));
  expect(Haptics.notificationAsync).toHaveBeenLastCalledWith('error');
  expect(screen.getByRole('button', { name: 'A. Newton' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'A. Coulomb' }));
  expect(screen.getByText('67%')).toBeTruthy();
  expect(screen.getByText('You scored 2 of 3.')).toBeTruthy();
  expect(Haptics.notificationAsync).toHaveBeenLastCalledWith('success');
  expect(Haptics.notificationAsync).toHaveBeenCalledTimes(3);      // one per answer; the celebration stays silent
});

test('a formatted question cannot disclose its explanation before answering', async () => {
  (postJson as jest.Mock).mockResolvedValue([
    { question: 'Find $x$ when $2x=4$', options: { A: '2', B: '3' }, correct: 'A', explanation: 'Divide both sides by $2$.' },
  ]);
  await render(<Quiz />);
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Algebra');
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'View formatted question 1' }));
  expect(screen.getByTestId('formatted').props.children).toContain('2x=4');
  expect(screen.getByTestId('formatted').props.children).not.toContain('Divide');
  await fireEvent.press(screen.getByRole('button', { name: 'Back to practice' }));
  await fireEvent.press(screen.getByRole('button', { name: 'A. 2' }));
  expect(screen.getByRole('button', { name: 'View formatted explanation 1' })).toBeTruthy();
});

test('a malformed answer key never replaces a usable quiz or creates an unanswerable row', async () => {
  (postJson as jest.Mock).mockResolvedValueOnce([
    { question: 'Unit of energy?', options: { A: 'Watt', B: 'Joule' }, correct: 'B' },
    { question: 'Broken', options: { A: 'A', B: 'B' }, correct: 'D' },
    { question: 'Ambiguous', options: { A: 'Watt', B: '  watt' }, correct: 'B' },
    null,
  ]).mockResolvedValueOnce([{ question: 'No options' }]);
  await render(<Quiz />);
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Units');
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  expect(await screen.findByText(/Only 1 of 5 questions/)).toBeTruthy();
  expect(screen.queryByText('Broken')).toBeNull();
  expect(screen.queryByText('Ambiguous')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  expect(await screen.findByText(/No usable questions/)).toBeTruthy();
  expect(screen.getByText('Unit of energy?')).toBeTruthy();
});

test('retries just the misses locally without counting repeat answers toward the daily goal', async () => {
  const study = jest.spyOn(jest.requireActual('@/utils/streak'), 'recordStudy').mockResolvedValue(1);
  jest.clearAllMocks();
  (postJson as jest.Mock).mockResolvedValue([
    { question: 'Unit of force?', options: { A: 'Newton', B: 'Joule' }, correct: 'A' },
    { question: 'Unit of energy?', options: { A: 'Watt', B: 'Joule' }, correct: 'B' },
  ]);
  await render(<Quiz />);
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Units');
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'A. Newton' }));
  await fireEvent.press(screen.getByRole('button', { name: 'A. Watt' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Retry missed questions' }));
  expect(screen.queryByText('Unit of force?')).toBeNull();
  expect(screen.queryByText(/Not quite/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'B. Joule' }));
  expect(screen.getByText(/Retry score 1 of 1/)).toBeTruthy();
  expect(screen.getByText(/First attempt 1 of 2/)).toBeTruthy();
  expect(study).toHaveBeenCalledTimes(2);
  expect(postJson).toHaveBeenCalledTimes(1);
  study.mockRestore();
});

test('continuation keeps the original topic and answers and rejects duplicates', async () => {
  const first = { question: 'Force?', options: { A: 'Newton', B: 'Joule' }, correct: 'A' };
  (postJson as jest.Mock).mockResolvedValueOnce([first]).mockResolvedValueOnce([
    { ...first, question: ' FORCE? ' }, { ...first, question: 'Energy?', correct: 'B' },
  ]);
  await render(<Quiz />);
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Units');
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'A. Newton' }));
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Changed');
  await fireEvent.press(screen.getByRole('button', { name: 'Generate remaining 4' }));
  expect(postJson).toHaveBeenLastCalledWith('/api/quiz/generate', {
    topic: 'Units', n: 4, question_type: 'mcq', exclude_questions: ['Force?'],
  }, expect.any(AbortSignal));
  expect(await screen.findByText('1 of 2 answered')).toBeTruthy();
  expect(screen.getByText('Energy?')).toBeTruthy();
});

test('stop waiting cancels the active request and frees the controls', async () => {
  (postJson as jest.Mock).mockImplementationOnce(() => new Promise(() => {}));
  await render(<Quiz />);
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Units');
  await fireEvent.press(screen.getByRole('button', { name: 'Make a quiz' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Stop waiting' }));
  expect((postJson as jest.Mock).mock.calls.at(-1)[2].aborted).toBe(true);
  expect(screen.getByRole('button', { name: 'Make a quiz' })).toBeEnabled();
});

test('model comparison is reachable before generating a quiz', async () => {
  await render(<Quiz />);
  await fireEvent.press(screen.getByRole('button', { name: 'Model info' }));
  expect(router.push).toHaveBeenCalledWith('/models');
});
