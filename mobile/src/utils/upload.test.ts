import { getDocumentAsync } from 'expo-document-picker';
import { request } from './api';
import { setScope } from './scope';
import { pickAndUpload } from './upload';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('./api', () => ({ request: jest.fn() }));
const file = { name: 'notes.jpg', uri: 'file:///notes.jpg', size: 300 };

beforeEach(() => {
  jest.clearAllMocks();
  setScope('first');
  (getDocumentAsync as jest.Mock).mockResolvedValue({ assets: [file] });
});

test('a lost response retries the same upload once with the same key', async () => {
  const send = request as jest.Mock;
  send.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce({ jobs: [{ id: 'one' }] });
  expect(await pickAndUpload()).toEqual({ id: 'one' });
  expect(send).toHaveBeenCalledTimes(2);
  const keys = send.mock.calls.map(([, init]) => init.headers['Idempotency-Key']);
  expect(keys[0]).toHaveLength(36);
  expect(keys[1]).toBe(keys[0]);
});

test('neither the open picker nor a retry can upload private notes to a new account', async () => {
  (getDocumentAsync as jest.Mock).mockImplementationOnce(async () => {
    setScope('second');
    return { assets: [file] };
  });
  await expect(pickAndUpload()).rejects.toThrow('Sign-in changed');
  expect(request).not.toHaveBeenCalled();
  (request as jest.Mock).mockImplementationOnce(async () => {
    setScope('third');
    throw new TypeError('lost response');
  });
  await expect(pickAndUpload()).rejects.toThrow('Sign-in changed');
  expect(request).toHaveBeenCalledTimes(1);
});

test.each([{ name: 'photo.heic' }, { size: 0 }, { size: 21 * 1024 * 1024 }])('rejects unsupported phone files before uploading %o', async change => {
  (getDocumentAsync as jest.Mock).mockResolvedValueOnce({ assets: [{ ...file, ...change }] });
  await expect(pickAndUpload()).rejects.toThrow('Choose');
  expect(request).not.toHaveBeenCalled();
});
