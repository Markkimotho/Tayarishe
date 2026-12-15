/** Exercise Expo's real refresh request format against a single-use loopback issuer. */
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';

import { getJson } from './api';
import { resetForTests } from './session';

let mockCredential: string;
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => mockCredential,
  setItemAsync: async (_key: string, value: string) => { mockCredential = value; },
}));

test('simultaneous profile, balance and decks share one rotating refresh at each expiry', async () => {
  resetForTests();
  let issued = 0;
  const attempts: string[] = [];
  const issuer = createServer((req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const fields = new URLSearchParams(body);
      const token = fields.get('refresh_token') ?? '';
      attempts.push(token);
      res.setHeader('content-type', 'application/json');
      if (fields.get('grant_type') !== 'refresh_token' || token !== `rt-${issued}`) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'invalid_grant' }));
        return;
      }
      issued++;
      res.end(JSON.stringify({ access_token: `at-${issued}`, refresh_token: `rt-${issued}`, expires_in: 3600, token_type: 'Bearer' }));
    });
  });
  await new Promise<void>(resolve => issuer.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${(issuer.address() as AddressInfo).port}`;
  const original = global.fetch;
  try {
    // Jest's native fetch has no network transport. Send just the token POST over HTTP.
    global.fetch = (async (input, init) => {
      const path = String(input);
      const json = (body: unknown) => ({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => body });
      if (path.endsWith('/auth/status')) return json({ mode: 'oidc', native: { endpoint, client_id: 'phone', resource: 'test' } });
      if (path.includes('openid-configuration')) return json({ token_endpoint: endpoint + '/token' });
      if (path === endpoint + '/token') return new Promise((resolve, reject) => {
        const post = request(path, { method: init?.method }, res => {
          let body = '';
          res.on('data', chunk => { body += chunk; });
          res.on('end', () => resolve(json(JSON.parse(body)) as Response));
        });
        post.on('error', reject);
        post.end(init?.body);
      });
      return json((init?.headers as Record<string, string>).Authorization);
    }) as typeof fetch;
    mockCredential = JSON.stringify({ scope: 'first', accessToken: 'expired', expiresAt: 1, refreshToken: 'rt-0' });
    for (const round of [1, 2]) {
      mockCredential = JSON.stringify({ ...JSON.parse(mockCredential), expiresAt: 1 });
      const responses = await Promise.all(['/api/profile', '/api/billing/balance', '/api/flashcards'].map(path => getJson(path)));
      expect(responses).toEqual(Array(3).fill(`Bearer at-${round}`));
      expect(JSON.parse(mockCredential).refreshToken).toBe(`rt-${round}`);
    }
    expect(attempts).toEqual(['rt-0', 'rt-1']);
  } finally {
    global.fetch = original;
    await new Promise<void>(resolve => issuer.close(() => resolve()));
  }
});
