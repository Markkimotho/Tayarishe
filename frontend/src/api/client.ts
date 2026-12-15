import { creditsMessage } from "./billing";
// Typed fetch wrapper for the JSON routes. Streaming routes live in stream.ts.
import { apiFetch, credentialLifetime } from './access';

import type {
  ChatMode,
  CountResponse,
  Deck,
  DeckSummary,
  Difficulty,
  Health,
  IngestResponse,
  IngestionJob,
  Models,
  PullResponse,
  QuestionType,
  QuizQuestion,
  PromptProfile,
  SourcesResponse,
  ValidationResult,
} from "./types";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(path, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = res.status === 402 ? creditsMessage(body) : body.detail ?? detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<Health>("/api/health"),
  models: () => request<Models>("/api/models"),
  pullModel: (model: string) =>
    request<PullResponse>("/api/models/pull", {
      method: "POST",
      body: JSON.stringify({ model }),
    }),

  kbCount: () => request<CountResponse>("/api/kb/count", { signal: AbortSignal.timeout(15000) }),
  kbSources: () => request<SourcesResponse>("/api/kb/sources", { signal: AbortSignal.timeout(15000) }),
  kbScrape: (topic: string, num_results = 3) =>
    request<IngestResponse | { jobs: IngestionJob[] }>("/api/kb/jobs/scrape", {
      method: "POST",
      body: JSON.stringify({ topic, num_results }),
    }),
  kbClear: () =>
    request<{ cleared: boolean }>("/api/kb", { method: "DELETE" }),
  kbUpload: async (files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    // Let the browser set the multipart boundary; do not send JSON header.
    const lifetime = credentialLifetime();
    const key = crypto.randomUUID();
    const send = () => request<IngestResponse | { jobs: IngestionJob[] }>("/api/kb/jobs/upload", {
      method: "POST", headers: { 'Idempotency-Key': key }, body: form,
      signal: AbortSignal.timeout(120000),
    });
    try { return await send(); }
    catch (error) {
      if (lifetime.aborted || !(error instanceof TypeError || error instanceof SyntaxError)) throw error;
      return send();
    }
  },

  kbJobs: () => request<{ jobs: IngestionJob[] }>('/api/kb/jobs', { signal: AbortSignal.timeout(15000) }),
  kbJob: (id: string) => request<IngestionJob>(`/api/kb/jobs/${id}`),
  kbRetryJob: (id: string) => request<IngestionJob>(`/api/kb/jobs/${id}/retry`, { method: 'POST' }),

  quizGenerate: (body: {
    exclude_questions?: string[];
    source?: string;
    profile?: PromptProfile;
    topic: string;
    question_type: QuestionType;
    n: number;
    difficulty: Difficulty;
    exam_type: string;
    model?: string;
  }, signal?: AbortSignal) =>
    request<QuizQuestion[]>("/api/quiz/generate", {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000),
      method: "POST",
      body: JSON.stringify(body),
    }),
  quizValidate: (body: {
    profile?: PromptProfile;
    question: string;
    correct_answer: unknown;
    student_answer: string;
    question_type: "mcq" | "true_false" | "short_answer";
    model?: string;
  }) =>
    request<ValidationResult>("/api/quiz/validate", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  clearChat: (sessionId: string) =>
    request<{ cleared: boolean }>(`/api/chat/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    }),

  // ── Flashcards ──────────────────────────────────────────────────────────
  decks: () => request<{ decks: DeckSummary[] }>("/api/flashcards"),
  deck: (id: string) => request<Deck>(`/api/flashcards/${id}`),
  createDeck: (name: string) =>
    request<Deck>("/api/flashcards", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  generateDeck: (body: {
    source?: string;
    profile?: PromptProfile;
    topic: string;
    n: number;
    model?: string;
    deck_name?: string;
  }) =>
    request<Deck>("/api/flashcards/generate", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteDeck: (id: string) =>
    request<{ cleared: boolean }>(`/api/flashcards/${id}`, { method: "DELETE" }),
  addCard: (deckId: string, front: string, back: string) =>
    request<Deck>(`/api/flashcards/${deckId}/cards`, {
      method: "POST",
      body: JSON.stringify({ front, back }),
    }),
  updateCard: (deckId: string, cardId: string, front: string, back: string) =>
    request<Deck>(`/api/flashcards/${deckId}/cards/${cardId}`, {
      method: "PUT",
      body: JSON.stringify({ front, back }),
    }),
  deleteCard: (deckId: string, cardId: string) =>
    request<Deck>(`/api/flashcards/${deckId}/cards/${cardId}`, {
      method: "DELETE",
    }),
};

export type { ChatMode };
