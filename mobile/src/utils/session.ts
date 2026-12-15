/**
 * Sign-in for the phone apps: standard OIDC authorization code + PKCE against Logto, through the
 * system browser. Tokens live only in the device keychain (expo-secure-store). The access token is
 * for our API resource; a refresh token keeps the learner signed in.
 */
import * as AuthSession from 'expo-auth-session';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { withDeadline } from './deadline';
import { setScope } from './scope';
import { API_URL, APP_SCHEME } from '@/constants/config';

interface NativeConfig { endpoint: string; client_id: string; resource: string }
interface Stored { scope?: string; accessToken: string; refreshToken?: string; expiresAt: number }

const KEY = 'tayarishe.tokens';
let active: Promise<string | null> | null = null;
let generation = 0;
let detached = false;
export const sessionVersion = () => generation;

// Serialize keychain mutations. A logout must finish deleting the old credential
// before a new login can write, even if refresh is still returning.
let writes = Promise.resolve();
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const pending = writes.then(work);
  writes = pending.then(() => undefined, () => undefined);
  return pending;
}
function invalidate() {
  generation++;
  detached = true;
  active = null;
  setScope('signed-out');
}
const EARLY = 60_000;              // refresh a minute before expiry
let config: NativeConfig | null = null;
let discovery: AuthSession.DiscoveryDocument | null = null;

export function resetForTests() { config = null; discovery = null; detached = false; }

async function setup(): Promise<{ config: NativeConfig; discovery: AuthSession.DiscoveryDocument }> {
  if (!config) {
    const status = await withDeadline(fetch(`${API_URL}/api/auth/status`).then(response => {
      if (!response.ok) throw new Error('Could not reach sign-in. Please retry.');
      return response.json();
    }));
    if (status.mode !== 'oidc' || !status.native?.client_id) throw new Error('Sign-in is not set up on this server yet.');
    config = status.native as NativeConfig;
  }
  discovery ??= await withDeadline(AuthSession.fetchDiscoveryAsync(`${config.endpoint}/oidc`));
  return { config, discovery };
}

async function save(tokens: { accessToken: string; refreshToken?: string; expiresIn?: number }, previousRefresh?: string, scope = randomUUID()) {
  const stored: Stored = { scope, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken ?? previousRefresh,
    expiresAt: Date.now() + (tokens.expiresIn ?? 3600) * 1000 };
  await SecureStore.setItemAsync(KEY, JSON.stringify(stored));
}

async function load(): Promise<Stored | null> {
  const raw = await withDeadline(SecureStore.getItemAsync(KEY));
  try { return raw ? (JSON.parse(raw) as Stored) : null; } catch { return null; }
}

export const redirectUri = () => AuthSession.makeRedirectUri({ scheme: APP_SCHEME, path: 'auth/callback' });

/** Opens the sign-in page. Resolves true when signed in, false if the learner cancelled. */
export async function signIn(): Promise<boolean> {
  const epoch = generation;
  const { config: c, discovery: d } = await setup();
  if (epoch !== generation) return false;
  const request = new AuthSession.AuthRequest({
    clientId: c.client_id, redirectUri: redirectUri(), usePKCE: true, prompt: AuthSession.Prompt.Consent,
    scopes: ['openid', 'offline_access', 'profile', 'email', 'roles'], extraParams: { resource: c.resource },
  });
  const result = await request.promptAsync(d);
  if (epoch !== generation || result.type !== 'success') return false;
  const tokens = await withDeadline(AuthSession.exchangeCodeAsync({
    clientId: c.client_id, code: result.params.code, redirectUri: redirectUri(),
    extraParams: { code_verifier: request.codeVerifier ?? '', resource: c.resource },
  }, d));
  if (epoch !== generation) return false;
  // Bind new offline data to a verified account AND a fresh login, even on a shared phone.
  const workspace = await withDeadline(fetch(`${API_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  }).then(async response => {
    // The learner still needs access to Account to finish a pending deletion.
    if (response.status === 409) return 'closing';
    if (response.ok) {
      const me = await response.json();
      if (typeof me.workspace === 'string' && /^u-[a-z0-9-]+$/.test(me.workspace)) return me.workspace;
    }
    throw new Error('Could not verify this account. Please sign in again.');
  }));
  if (epoch !== generation) return false;
  invalidate();
  const login = generation;
  await serialize(() => save(tokens, undefined, `${workspace}.${randomUUID()}`));
  if (login !== generation) return false;
  detached = false;
  return true;
}

/** A valid access token, refreshed if needed, or null when the learner must sign in again. */
export function accessToken(): Promise<string | null> {
  if (detached) return Promise.resolve(null);
  if (!active) {
    const epoch = generation;
    active = readToken(epoch).finally(() => { if (generation === epoch) active = null; });
  }
  return active;
}

async function readToken(epoch: number): Promise<string | null> {
  await writes;
  const stored = await load();
  if (!stored || epoch !== generation) return null;
  if (!stored.scope) {
    stored.scope = randomUUID();
    await serialize(() => SecureStore.setItemAsync(KEY, JSON.stringify(stored)));
    if (epoch !== generation) return null;
  }
  setScope(stored.scope);
  if (stored.expiresAt - EARLY > Date.now()) return stored.accessToken;
  if (!stored.refreshToken) return stored.expiresAt > Date.now() ? stored.accessToken : expire();
  try {
    const { config: c, discovery: d } = await setup();
    if (epoch !== generation) return null;
    const fresh = await withDeadline(AuthSession.refreshAsync({ clientId: c.client_id, refreshToken: stored.refreshToken, extraParams: { resource: c.resource } }, d));
    if (epoch !== generation) return null;
    await serialize(() => save(fresh, stored.refreshToken, stored.scope));
    return epoch === generation ? fresh.accessToken : null;
  } catch (error) {
    if (epoch !== generation) return null;
    if ((error as { code?: string }).code === 'invalid_grant' || (error as Error).message === 'invalid_grant') return expire();
    // An early refresh can fail while the existing credential is still usable.
    if (stored.expiresAt > Date.now()) return stored.accessToken;
    throw error;
  }
}

async function expire(): Promise<null> {
  detached = true;
  setScope('signed-out');
  await serialize(() => SecureStore.deleteItemAsync(KEY)).catch(() => undefined);
  return null;
}

export async function signOut(): Promise<void> {
  invalidate();
  const stored = await serialize(async () => {
    const previous = await load().catch(() => null);
    await SecureStore.deleteItemAsync(KEY);
    return previous;
  });
  try {
    if (stored?.refreshToken) {
      const { config: c, discovery: d } = await setup();
      await withDeadline(AuthSession.revokeAsync({ token: stored.refreshToken, clientId: c.client_id }, d));
    }
  } catch {
    /* offline or already revoked: still sign out locally */
  }
}
