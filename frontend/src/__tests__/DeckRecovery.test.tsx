import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { DeckEditor } from '../sections/Flashcards/DeckEditor';
import { Flashcards } from '../sections/Flashcards';

vi.mock('../context/KnowledgeBaseContext', () => ({ useKnowledgeBase: () => ({ count: 0 }) }));
vi.mock('../context/ModelContext', () => ({ useModelContext: () => ({ selected: '' }) }));
afterEach(() => vi.restoreAllMocks());

it('keeps the library failure distinct from an empty list and retries', async () => {
  vi.spyOn(api, 'decks').mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ decks: [] });
  render(<Flashcards />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/load your decks/);
  expect(screen.queryByText('No decks yet')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('No decks yet')).toBeInTheDocument();
});

it('can retry opening a deck and keeps both fields after a failed write', async () => {
  vi.spyOn(api, 'deck').mockRejectedValueOnce(new Error('offline')).mockResolvedValue({
    id: 'd', name: 'Revision', cards: [], created_at: 0,
  });
  vi.spyOn(api, 'addCard').mockRejectedValue(new Error('offline'));
  render(<DeckEditor deckId="d" onBack={vi.fn()} onStudy={vi.fn()} onChanged={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  await userEvent.type(await screen.findByPlaceholderText(/Front/), 'Capital?');
  await userEvent.type(screen.getByPlaceholderText(/Back/), 'Nairobi');
  await userEvent.click(screen.getByRole('button', { name: 'Add card' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/save/);
  expect(screen.getByDisplayValue('Capital?')).toBeInTheDocument();
  expect(screen.getByDisplayValue('Nairobi')).toBeInTheDocument();
});
