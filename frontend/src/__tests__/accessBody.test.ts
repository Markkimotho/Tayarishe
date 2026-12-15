// @vitest-environment node
import { createServer, type ServerResponse } from 'node:http';
import { once } from 'node:events';
import { afterEach, expect, it } from 'vitest';
import { apiFetch, resetAccessForTests, setAccessKey, setTokenProvider } from '../api/access';

afterEach(resetAccessForTests);

it.each(['sign-out', 'switch', 'key', 'cancel'])('stops a real response body during %s', async action => {
  let writer: ServerResponse | undefined;
  const server = createServer((_req, response) => {
    writer = response;
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    response.write('first');
  });
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP listener');
    if (action === 'key') setAccessKey('first');
    else setTokenProvider(async () => 'first');
    const controller = new AbortController();
    const response = await apiFetch(`http://127.0.0.1:${address.port}/stream`, { signal: controller.signal });
    const reader = response.body!.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe('first');
    const pending = reader.read();
    if (action === 'cancel') controller.abort();
    else if (action === 'key') setAccessKey('second');
    else setTokenProvider(action === 'switch' ? async () => 'second' : null);
    writer!.end('private continuation');
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
