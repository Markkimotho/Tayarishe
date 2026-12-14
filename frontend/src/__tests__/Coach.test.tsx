import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { Coach } from '../sections/Coach';

vi.mock('../context/ModelContext', () => ({ useModelContext: () => ({ selected: 'deepseek-r1:7b' }) }));
const session = {
  id: 'session1', topic: 'Physics', mode: 'exam', model: 'deepseek-r1:7b', index: 0,
  total: 2, deadline: 0, done: false, grounding: 'model-general knowledge', sources: [], answers: [], summary: null,
  question: { type: 'mcq', question: 'Which unit measures energy?', topic: 'Units', options: { A: 'Joule', B: 'Watt' } },
};
const fetchMock = vi.fn();
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => ({
    ok: true, json: async () => init ? session : { sessions: [], weak_topics: ['Thermodynamics'] },
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
const setup = () => render(<MemoryRouter><Coach /></MemoryRouter>);

describe('Preparation coach', () => {
  it('starts a topic session with the exact selected model and format', async () => {
    setup();
    await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Physics');
    await userEvent.click(screen.getByRole('button', { name: 'Exam practice Mixed questions, with an optional timer.' }));
    await userEvent.click(screen.getByRole('button', { name: 'Time limit' }));
    await userEvent.click(screen.getByRole('option', { name: '10 minutes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start preparation' }));
    expect(await screen.findByText('Which unit measures energy?')).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([_url, init]) => Boolean(init));
    expect(JSON.parse(call![1].body as string)).toMatchObject({ topic: 'Physics', mode: 'exam', minutes: 10, question_type: 'mixed', model: 'deepseek-r1:7b' });
    expect(screen.getByText(/General model knowledge/)).toBeInTheDocument();
  });

  it('shows actionable grading feedback and a revision plan', async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => ({
      ok: true, json: async () => url.endsWith('/answers') ? { ...session, done: true, index: 1, question: null,
        answers: [{ question: 'Q', reference: 'Joule', explanation: 'Energy units', result: { score: 50, feedback: 'Review energy units.', key_missed: ['Units'], hint: 'Compare work and power.' } }],
        summary: { score: 25, topics: [{ topic: 'Units', score: 50, missed: ['Units'] }], next_actions: ['Practise unit conversions.'] },
      } : init ? session : { sessions: [], weak_topics: [] },
    }));
    setup();
    await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Physics');
    await userEvent.click(screen.getByRole('button', { name: 'Start preparation' }));
    await userEvent.click(await screen.findByLabelText('A: Joule'));
    await userEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(await screen.findByText('Review energy units.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'View results' }));
    expect(screen.getByText('Practise unit conversions.')).toBeInTheDocument();
  });

  it('surfaces missing-model recovery without losing topic input', async () => {
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => ({
      ok: !init, json: async () => init ? { detail: 'Model missing. Choose Pull, then retry.' } : { sessions: [], weak_topics: [] },
    }));
    setup();
    await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Biology');
    await userEvent.click(screen.getByRole('button', { name: 'Start preparation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose Pull');
    expect(screen.getByLabelText('Topic, subject, or syllabus focus')).toHaveValue('Biology');
  });
});

it('reconciles a lost grade and restores the saved submission after reopening', async () => {
  let retry = false;
  const current = { ...session, deadline: 1060, server_time: 1059, revision: 1,
    question: { ...session.question, key: 'q1', type: 'free_response', options: {} } };
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/answers')) throw new Error('offline');
    if (url.includes('/history')) return { ok: true, json: async () => ({ sessions: [current], weak_topics: [] }) };
    return { ok: true, json: async () => init?.method === 'POST' ? current :
      { ...current, server_time: 1350, pending: !retry, retry_grade: retry ? { answer: 'Joule', confidence: 3 } : null } };
  });
  setup();
  await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Physics');
  await userEvent.click(screen.getByRole('button', { name: 'Start preparation' }));
  await userEvent.type(await screen.findByLabelText('Your reasoning'), 'Joule');
  await userEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
  expect(await screen.findByText(/Grading is in progress/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Submit answer' })).toBeNull();
  retry = true;
  await userEvent.click(screen.getByText('Back to preparation'));
  await userEvent.click(await screen.findByText(/Resume/));
  await userEvent.click(await screen.findByText('Retry grading'));
  const sent = fetchMock.mock.calls.filter(([url]) => url.endsWith('/answers'));
  expect(sent).toHaveLength(2);
  expect(JSON.parse(sent[1][1].body)).toMatchObject({ answer: 'Joule', index: 0, revision: 1, confidence: 3 });
});

it('retries lost starts with the original key until the settings change', async () => {
  fetchMock.mockImplementation(async (_url, init) => {
    if (init?.method === 'POST') throw new Error('Offline');
    return { ok: true, json: async () => ({ sessions: [], weak_topics: [] }) };
  });
  setup();
  const topic = screen.getByLabelText('Topic, subject, or syllabus focus');
  const start = () => userEvent.click(screen.getByRole('button', { name: 'Start preparation' }));
  await userEvent.type(topic, 'SQL');
  await start();
  await start();
  await userEvent.type(topic, ' joins');
  await start();
  const keys = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').map(([, init]) => JSON.parse(init.body).start_key);
  expect(keys).toHaveLength(3);
  expect(keys[0]).toBeTruthy();
  expect(keys[0]).toBe(keys[1]);
  expect(keys[2]).not.toBe(keys[0]);
});
