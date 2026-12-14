/**
 * Every API request goes through apiFetch.
 * - Self-hosted: a workspace key held in memory only (never in local or session storage).
 * - Hosted: a sign-in access token from the session, fetched fresh for each request.
 * A 401, or a token that can no longer be refreshed, tells the app the learner must sign in again.
 */
let generation = 0;
let accessKey = '';
let tokenProvider: (() => Promise<string | null>) | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAccessKey(key: string) { generation++; accessKey = key; }
export function setTokenProvider(provider: (() => Promise<string | null>) | null) { generation++; tokenProvider = provider; }
export function setUnauthorizedHandler(handler: (() => void) | null) { onUnauthorized = handler; }
export function resetAccessForTests() { generation++; accessKey = ''; tokenProvider = null; onUnauthorized = null; }

const signedOut = () => new Response(JSON.stringify({ detail: 'Sign in to continue.' }),
  { status: 401, headers: { 'Content-Type': 'application/json' } });

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const epoch = generation;
  let bearer = accessKey;
  if (!bearer && tokenProvider) {
    bearer = (await tokenProvider()) ?? '';
    if (epoch !== generation) return signedOut();
    if (!bearer) { onUnauthorized?.(); return signedOut(); }
  }
  if (!bearer) return fetch(path, Object.keys(init).length ? init : undefined);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${bearer}`);
  const response = await fetch(path, { ...init, headers });
  if (epoch !== generation) return signedOut();
  if (response.status === 401 && tokenProvider) onUnauthorized?.();
  return response;
}
