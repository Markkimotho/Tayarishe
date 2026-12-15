import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { resetAccessForTests, setAccessKey } from '../api/access';

const files = [new File(['test'], 'notes.pdf')];
afterEach(() => { resetAccessForTests(); vi.unstubAllGlobals(); });

it('reuses one key on a dropped upload and starts a new key on a deliberate new batch', async () => {
  const send = vi.fn().mockRejectedValueOnce(new TypeError('network'))
    .mockImplementation(async () => new Response(JSON.stringify({ jobs: [{ id: 'saved' }] })));
  vi.stubGlobal('fetch', send);
  await api.kbUpload(files);
  await api.kbUpload(files);
  const keys = send.mock.calls.map(([, init]) => new Headers(init.headers).get('Idempotency-Key'));
  expect(keys).toHaveLength(3);
  expect(keys[0]).toHaveLength(36);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

it('never replays a private upload across a credential change or after an explicit rejection', async () => {
  const send = vi.fn().mockImplementationOnce(async () => { setAccessKey('second'); throw new TypeError('offline'); })
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'File 2 was rejected' }), { status: 415 }));
  vi.stubGlobal('fetch', send);
  await expect(api.kbUpload(files)).rejects.toThrow('offline');
  await expect(api.kbUpload(files)).rejects.toThrow('File 2');
  expect(send).toHaveBeenCalledTimes(2);
});
