import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Coach } from '../sections/Coach';
import { QuizPrep } from '../sections/QuizPrep';
import { DeckList } from '../sections/Flashcards/DeckList';
import { api } from '../api/client';

vi.mock('../context/ModelContext', () => ({ useModelContext: () => ({ selected: 'model' }) }));
vi.mock('../context/KnowledgeBaseContext', () => {
  const sources = [{ source: 'Physics.pdf' }, { source: 'Other.pdf' }];
  return { useKnowledgeBase: () => ({ count: 2, sources }), useNoteSources: () => sources };
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function pick() {
  await userEvent.click(screen.getByRole('button', { name: 'Notes file' }));
  await userEvent.click(screen.getByRole('option', { name: 'Physics.pdf' }));
}

it('sets an explicit Coach document filter', async () => {
  const send = vi.fn(async (url: string, _init?: RequestInit) => url.includes('history')
    ? Response.json({ sessions: [], weak_topics: [] }) : Response.json({ detail: 'No evidence' }, { status: 422 }));
  vi.stubGlobal('fetch', send);
  render(<MemoryRouter><Coach /></MemoryRouter>);
  await pick();
  await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Force');
  await userEvent.click(screen.getByRole('button', { name: 'Start preparation' }));
  expect(JSON.parse(String(send.mock.calls.at(-1)?.[1]?.body))).toMatchObject({ source: 'Physics.pdf' });
});

it('reports a short quiz and sends the chosen file to generation', async () => {
  const generate = vi.spyOn(api, 'quizGenerate').mockResolvedValue([{ type: 'mcq', question: 'Unit of force?',
    options: { A: 'Newton', B: 'Joule', C: 'Second', D: 'Kelvin' }, correct: 'A', explanation: 'Force uses newtons.' }]);
  render(<MemoryRouter><QuizPrep /></MemoryRouter>);
  await pick();
  await userEvent.type(screen.getByLabelText('Topic'), 'Force');
  await userEvent.click(screen.getByRole('button', { name: 'Generate quiz' }));
  expect(generate).toHaveBeenCalledWith(expect.objectContaining({ source: 'Physics.pdf' }), expect.any(AbortSignal));
  expect(await screen.findByText(/1 of 10 questions were ready/)).toBeInTheDocument();
  generate.mockResolvedValueOnce([{ type: 'mcq', question: 'UNIT of  force?', correct: 'A' },
    { type: 'mcq', question: 'Unit of energy?', correct: 'B' }]);
  await userEvent.click(screen.getByRole('button', { name: /Generate remaining 9/ }));
  expect(generate).toHaveBeenLastCalledWith(expect.objectContaining({
    n: 9, source: 'Physics.pdf', exclude_questions: ['Unit of force?'],
  }), expect.any(AbortSignal));
  expect(await screen.findByText(/2 of 10 questions were ready/)).toBeInTheDocument();
});

it('opens a partial deck with an accurate count', async () => {
  const open = vi.fn();
  const generate = vi.spyOn(api, 'generateDeck').mockResolvedValue({ id: 'deck', name: 'Force', created_at: 1,
    cards: [{ id: 'item', front: 'Force?', back: 'Newton', created_at: 1 }] });
  render(<DeckList decks={[]} loading={false} failed={false} onOpen={open} onChanged={vi.fn()} />);
  await pick();
  await userEvent.type(screen.getByPlaceholderText(/Topic, e.g./), 'Force');
  await userEvent.click(screen.getByRole('button', { name: 'Generate' }));
  expect(generate).toHaveBeenCalledWith(expect.objectContaining({ source: 'Physics.pdf' }));
  expect(open).toHaveBeenCalledWith('deck', expect.stringContaining('1 of 10 requested cards'));
});

it('cancels the generation request and allows another attempt', async () => {
  const generate = vi.spyOn(api, 'quizGenerate').mockImplementation(() => new Promise(() => {}));
  render(<MemoryRouter><QuizPrep /></MemoryRouter>);
  await userEvent.type(screen.getByLabelText('Topic'), 'Force');
  await userEvent.click(screen.getByRole('button', { name: 'Generate quiz' }));
  await userEvent.click(screen.getByRole('button', { name: /Stop waiting/ }));
  expect(generate.mock.calls[0][1]?.aborted).toBe(true);
  expect(screen.getByRole('button', { name: 'Generate quiz' })).toBeEnabled();
});
