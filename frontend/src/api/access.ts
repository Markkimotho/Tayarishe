/**
 * Every API request goes through apiFetch.
 * - Self-hosted: a workspace key held in memory only (never in local or session storage).
 * - Hosted: a sign-in access token from the session, fetched fresh for each request.
 * A 401, or a token that can no longer be refreshed, tells the app the learner must sign in again.
 */
let credentials = new AbortController();
let locked = false;
let accessKey = '';
let tokenProvider: (() => Promise<string | null>) | null = null;
let onUnauthorized: (() => void) | null = null;

function invalidate() {
  const previous = credentials;
  credentials = new AbortController();
  previous.abort();
}

export function setAccessKey(key: string) {
  locked = false;
  accessKey = key;
  tokenProvider = null;
  invalidate();
}
export function setTokenProvider(provider: (() => Promise<string | null>) | null) {
  locked = provider === null;
  tokenProvider = provider;
  accessKey = '';
  invalidate();
}
export function setUnauthorizedHandler(handler: (() => void) | null) { onUnauthorized = handler; }
export function credentialLifetime() { return credentials.signal; }
export function hasHostedSession() { return tokenProvider !== null; }
export function clearDrafts() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('coach-draft:')) sessionStorage.removeItem(key);
    }
  } catch { /* Storage restrictions must never block logout. */ }
}
export function endSession() {
  clearDrafts();
  setTokenProvider(null);
  onUnauthorized?.();
}
export function resetAccessForTests() { onUnauthorized = null; setAccessKey(''); }

const signedOut = () => new Response(JSON.stringify({ detail: 'Sign in to continue.' }),
  { status: 401, headers: { 'Content-Type': 'application/json' } });

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (locked) return signedOut();
  const lifetime = credentials.signal;
  let bearer = accessKey;
  if (!bearer && tokenProvider) {
    bearer = (await tokenProvider()) ?? '';
    if (lifetime.aborted) return signedOut();
    if (!bearer) { endSession(); return signedOut(); }
  }
  if (!bearer) return fetch(path, Object.keys(init).length ? init : undefined);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${bearer}`);
  // Keep the same cancellation boundary after fetch resolves, while JSON,
  // downloads and streamed replies are still being read by the caller.
  const signal = init.signal ? AbortSignal.any([lifetime, init.signal]) : lifetime;
  const response = await fetch(path, { ...init, headers, signal });
  if (lifetime.aborted) return signedOut();
  if (response.status === 401 && tokenProvider) { endSession(); return signedOut(); }
  return response;
}
