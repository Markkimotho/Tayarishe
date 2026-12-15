/** Every API call goes through here: the access token is attached, a 401 sends the learner to sign-in. */
import { fetch as streamingFetch } from 'expo/fetch';

import { API_URL } from '@/constants/config';
import { scoped } from './scope';
import { accessToken, sessionVersion } from './session';
import { createSseParser } from './sse';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

let signedOutListener: (() => void) | null = null;
export function onSignedOut(listener: (() => void) | null) { signedOutListener = listener; }

function creditsMessage(body: { detail?: string; balance_credits?: number; required_credits?: number }) {
  const parts = [body.detail ?? 'Not enough credits for this action.'];
  if (typeof body.balance_credits === 'number' && typeof body.required_credits === 'number') {
    parts.push(`You have ${body.balance_credits} credits and this needs about ${body.required_credits}.`);
  }
  return parts.join(' ');
}

async function authorised() {
  const version = sessionVersion();
  const token = await accessToken();
  if (version !== sessionVersion()) throw new ApiError('Sign-in changed.', 401);
  if (!token) { signedOutListener?.(); throw new ApiError('Sign in to continue.', 401); }
  return { token, scope: scoped('') };
}

async function failure(response: { status: number; statusText?: string; json: () => Promise<unknown> }, scope: string): Promise<ApiError> {
  let body: Record<string, unknown> = {};
  try { body = (await response.json()) as Record<string, unknown>; } catch { /* not JSON */ }
  if (scope !== scoped('')) return new ApiError('Sign-in changed.', 401);
  if (response.status === 401) signedOutListener?.();
  const message = response.status === 402 ? creditsMessage(body) : String(body.detail ?? response.statusText ?? 'Request failed');
  return new ApiError(message, response.status);
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token, scope } = await authorised();
  if (scope !== scoped('')) throw new ApiError('Sign-in changed.', 401);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init.signal?.aborted) throw new Error('Request cancelled.');
  init.signal?.addEventListener('abort', abort);
  const timeout = setTimeout(abort, 120000);
  try {
    const response = await fetch(`${API_URL}${path}`, { ...init, signal: controller.signal,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } });
    if (scope !== scoped('')) throw new ApiError('Sign-in changed.', 401);
    if (!response.ok) throw await failure(response, scope);
    const result = response.status === 204 ? undefined : await response.json();
    if (scope !== scoped('')) throw new ApiError('Sign-in changed.', 401);
    return result as T;
  } finally { clearTimeout(timeout); init.signal?.removeEventListener('abort', abort); }
}

export const getJson = <T>(path: string) => request<T>(path);
export const postJson = <T>(path: string, body: unknown, signal?: AbortSignal) =>
  request<T>(path, { signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const putJson = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const deleteRequest = (path: string) => request<void>(path, { method: 'DELETE' });

export type StreamEvent = { type: 'token'; text: string } | { type: 'sources'; sources: { source: string; page?: number | string }[] }
  | { type: 'tool'; name: string } | { type: 'error'; message: string } | { type: 'done' };

/** POST and read a Server-Sent Events answer as it arrives. A dropped connection rejects after the partial answer. */
export async function stream(path: string, body: unknown, onEvent: (event: StreamEvent) => void, signal?: AbortSignal): Promise<void> {
  const { token, scope } = await authorised();
  if (scope !== scoped('')) throw new ApiError('Sign-in changed.', 401);
  const response = await streamingFetch(`${API_URL}${path}`, {
    method: 'POST', signal, body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
  });
  if (scope !== scoped('')) throw new ApiError('Sign-in changed.', 401);
  if (!response.ok) throw await failure(response as unknown as Response, scope);
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let finished = false;
  const push = createSseParser(frame => {
    if (frame.type === 'done') finished = true;
    onEvent(frame as StreamEvent);
  });
  const disconnected = () => new ApiError('The connection dropped before the answer finished. Check your connection and try again.', 0);
  for (;;) {
    const { done, value } = await reader.read().catch(error => {
      if (error?.name === 'AbortError') throw error;
      throw disconnected();
    });
    if (scope !== scoped('')) throw new ApiError('Sign-in changed.', 401);
    if (signal?.aborted) return;
    if (done && !finished) throw disconnected();
    if (done) break;
    push(decoder.decode(value, { stream: true }));
  }
}
