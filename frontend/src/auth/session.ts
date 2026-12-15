/**
 * Sign-in for hosted deployments. The only file that knows the provider is Logto: swap it here.
 * The app asks for an access token for our API resource only; the server verifies it.
 */
import LogtoClient from '@logto/browser';
import { bounded, changeLogin, sameLogin } from './lifetime';
import { endSession } from '../api/access';

export interface WebAuthConfig { endpoint: string; client_id: string; resource: string }

let client: LogtoClient | null = null;
let resource = '';
let pending: Promise<string | null> | null = null;

// The SDK updates shared browser storage during refresh. Serialize it with
// callbacks and logout across tabs on browsers supporting the Web Locks API.
async function exclusive<T>(work: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request('tayarishe.auth', work) : work();
}

export function configureSession(config: WebAuthConfig) {
  pending = null;
  resource = config.resource;
  client = new LogtoClient({ endpoint: config.endpoint, appId: config.client_id, resources: [config.resource], scopes: ['email', 'roles'] });
}

export function resetSessionForTests() { client = null; resource = ''; }

function required(): LogtoClient {
  if (!client) throw new Error('Sign-in is not configured');
  return client;
}

export const session = {
  isSignedIn: () => required().isAuthenticated(),
  signIn: async () => required().signIn(`${window.location.origin}/auth/callback`),
  handleCallback: (url: string) => {
    const provider = required();
    return exclusive(async () => {
      changeLogin();
      await provider.handleSignInCallback(url);
      changeLogin();
    });
  },
  token: (): Promise<string | null> => {
    if (pending) return pending;
    const provider = required();
    const audience = resource;
    const request = bounded(exclusive(async () => {
      if (!sameLogin() || provider !== client) return null;
      try {
        const token = await provider.getAccessToken(audience);
        return sameLogin() && provider === client ? token : null;
      } catch (error) {
        const failure = error as { status?: number; name?: string; code?: string; error?: string };
        if (error instanceof TypeError || failure.name === 'AbortError' || failure.name === 'TimeoutError'
          || failure.status === 429 || (failure.status ?? 0) >= 500
          || ['server_error', 'temporarily_unavailable'].includes(failure.error ?? failure.code ?? '')) throw error;
        return null;
      }
    })).finally(() => { if (pending === request) pending = null; });
    pending = request;
    return request;
  },
  signOut: async () => {
    const provider = required();
    endSession();
    pending = null;
    return exclusive(async () => {
      if (!sameLogin() || provider !== client) return;
      changeLogin();
      await provider.signOut(window.location.origin);
    });
  },
};
