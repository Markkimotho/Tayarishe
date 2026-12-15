import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { resetAccessForTests, setTokenProvider } from '../api/access';
import { ProfileProvider } from '../profile/ProfileContext';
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
afterEach(() => { resetAccessForTests(); sessionStorage.clear(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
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

it('recovers hosted phone history after reconnect without relying on a local learner or another workspace draft', async () => {
  setTokenProvider(async () => 'jwt');
  localStorage.setItem('tayarishe.learner', 'old-browser');
  sessionStorage.setItem('coach-draft:u-first:session1:q1', 'private');
  const saved = { ...session, question: { ...session.question, key: 'q1', type: 'free_response', options: {} } };
  let offline = true;
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes('/history') && offline) throw new TypeError('offline');
    const data = url.includes('/history') ? { sessions: [saved], weak_topics: [] }
      : url.endsWith('/me') ? { workspace: 'u-second' } : url.endsWith('/profile') ? { onboarded: true } : saved;
    return new Response(JSON.stringify(data));
  });
  render(<MemoryRouter><ProfileProvider><Coach /></ProfileProvider></MemoryRouter>);
  await screen.findByText('Retry history');
  offline = false;
  window.dispatchEvent(new Event('online'));
  await userEvent.click(await screen.findByText(/Resume/));
  const field = await screen.findByLabelText('Your reasoning');
  expect(field).toHaveValue('');
  await userEvent.type(field, 'second');
  expect(sessionStorage.getItem('coach-draft:u-second:session1:q1')).toBe('second');
  expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/coach/history?learner=me');
  expect(localStorage.getItem('tayarishe.learner')).toBe('old-browser');
});

it('self-hosted practice remains usable when local storage is blocked', async () => {
  const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  try {
    setup();
    await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Physics');
    await userEvent.click(screen.getByRole('button', { name: 'Start preparation' }));
    expect(await screen.findByText('Which unit measures energy?')).toBeInTheDocument();
  } finally { get.mockRestore(); }
});

it('revisits a skipped exam draft by question key and confirms early submission', async () => {
  const first = { ...session, revision: 0, question: { ...session.question, key: 'energy', type: 'free_response' } };
  const second = { ...first, revision: 1, question: { ...first.question, key: 'power', question: 'What is power?' } };
  const finished = { ...first, disputed: [], done: true, index: 1, question: null,
    answers: [{ question: 'What is power?', answer: 'Joule', reference: 'Watt', result: { score: 0, feedback: 'Check power.' } }],
    summary: { score: 0, missed: 1, unanswered: 1, timed_out: 0, topics: [], next_actions: [],
      skipped: [{ question: 'What is energy?', reference: 'Joule' }] } };
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const resource = url.split('/').pop();
    if (resource?.startsWith('history')) return Response.json({ sessions: [], weak_topics: [] });
    const body = JSON.parse(String(init?.body ?? '{}'));
    if (resource === 'defer') return Response.json(second);
    if (resource === 'answers') return Response.json({ ...first, index: 1, revision: 1 });
    if (resource === 'finish') return Response.json(finished);
    if (resource === 'dispute') return Response.json({ ...finished, disputed: body.disputed ? [0] : [] });
    return Response.json(first);
  });
  setup();
  const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
  await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Physics');
  await click('Start preparation');
  await userEvent.type(await screen.findByLabelText('Your reasoning'), 'draft');
  await click('Skip and revisit');
  expect(await screen.findByLabelText('Your reasoning')).toHaveValue('');
  await userEvent.type(screen.getByLabelText('Your reasoning'), 'Joule');
  await click('Submit answer');
  expect(await screen.findByLabelText('Your reasoning')).toHaveValue('draft');
  await click('Finish exam');
  expect(screen.getByRole('alert')).toHaveTextContent('1 unanswered');
  await click('Submit exam now');
  expect(await screen.findByText(/Unanswered · What is energy/)).toBeInTheDocument();
  await userEvent.click(screen.getByText(/1. What is power/));
  await click('Dispute and exclude from score');
  expect(await screen.findByText(/1 excluded from progress/)).toBeInTheDocument();
  await click('Restore question');
  expect(screen.queryByText(/excluded from progress/)).toBeNull();
});

it.each([0, 5])('explains a zero score after %i attempts without recommending harder practice', async attempts => {
  const unanswered = 5 - attempts;
  const result = { ...session, done: true, total: 5, index: attempts, question: null,
    answers: Array.from({ length: attempts }, (_, i) => ({ question: 'Q' + i, reference: 'Joule',
      explanation: 'Units', result: { score: 0, feedback: 'Revise units.' } })),
    summary: { score: 0, attempted: attempts, missed: attempts, unanswered, timed_out: unanswered,
      topics: [{ topic: 'Units', score: 0, attempts, unanswered, missed: [] }],
      next_actions: [attempts ? 'Revise units.' : 'Practise pacing.'] } };
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => ({
    ok: true, json: async () => init ? result : { sessions: [], weak_topics: [] },
  }));
  setup();
  await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Physics');
  await userEvent.click(screen.getByRole('button', { name: 'Start preparation' }));
  expect(await screen.findByText(`${attempts} missed · ${unanswered} unanswered · ${unanswered} timed out`)).toBeVisible();
  expect(screen.getByText(`${attempts} attempted · ${unanswered} unanswered`)).toBeVisible();
  expect(screen.queryByText(/higher difficulty/i)).toBeNull();
});

it('offers a deliberate recap across subjects without starting a paid request', async () => {
  setup();
  await userEvent.type(screen.getByLabelText('Topic, subject, or syllabus focus'), 'Databases');
  await userEvent.click(screen.getByRole('button', { name: /Weak-area review/ }));
  expect(screen.getByLabelText('Topic, subject, or syllabus focus')).toHaveValue('Databases');
  await userEvent.click(await screen.findByText('Recent weak areas across subjects'));
  await userEvent.click(screen.getByRole('button', { name: 'Practise Thermodynamics' }));
  expect(screen.getByLabelText('Topic, subject, or syllabus focus')).toHaveValue('Thermodynamics');
  expect(screen.getByRole('button', { name: /Learn & recap/ })).toHaveAttribute('aria-pressed', 'true');
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
});
