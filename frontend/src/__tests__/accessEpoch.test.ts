import { afterEach, expect, it, vi } from 'vitest';
import { apiFetch, resetAccessForTests, setTokenProvider, setUnauthorizedHandler } from '../api/access';

afterEach(() => { resetAccessForTests(); vi.unstubAllGlobals(); });

it('does not send an obsolete credential even when both logins use the same provider', async () => {
  const request = vi.fn(async () => new Response());
  vi.stubGlobal('fetch', request);
  const token = async () => 'first';
  setTokenProvider(token);
  const pending = apiFetch('/api/coach/start', { method: 'POST' });
  setTokenProvider(null);
  setTokenProvider(token);
  expect((await pending).status).toBe(401);
  expect(request).not.toHaveBeenCalled();
});

it.each([200, 401])('discards a late %i without leaking data or logging out the next learner', async status => {
  const expire = vi.fn();
  setUnauthorizedHandler(expire);
  setTokenProvider(async () => 'first');
  vi.stubGlobal('fetch', async () => {
    setTokenProvider(async () => 'second');
    return new Response('first profile', { status });
  });
  const response = await apiFetch('/api/profile');
  expect(await response.text()).not.toContain('first profile');
  expect(expire).not.toHaveBeenCalled();
});
