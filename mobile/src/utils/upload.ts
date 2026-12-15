/** Pick a PDF or image and queue it for the learner's notes (the server extracts and indexes it). */
import { randomUUID } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';

import { scoped } from './scope';
import { request } from './api';

export interface Job { id: string; source?: string | null; state: 'pending' | 'running' | 'completed' | 'failed'; error?: string; result?: { chunks_added?: number; ocr_preview?: boolean } }

export async function pickAndUpload(): Promise<Job | null> {
  const scope = scoped('');
  const picked = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/tiff'], copyToCacheDirectory: true, multiple: false });
  if (picked.canceled || !picked.assets?.length) return null;
  const form = new FormData();
  for (const asset of picked.assets) {
    if (!/\.(pdf|png|jpe?g|gif|webp|bmp|tiff?)$/i.test(asset.name)) throw new Error('Choose a PDF or supported image. Convert HEIC photos to JPEG first.');
    if (asset.size === 0 || (asset.size ?? 0) > 20 * 1024 * 1024) throw new Error('Choose a nonempty file of up to 20 MB.');
    form.append('files', { uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/octet-stream' } as unknown as Blob);
  }
  const key = randomUUID();
  const send = () => {
    if (scope !== scoped('')) throw new Error('Sign-in changed. Choose your file again.');
    return request<{ jobs: Job[] }>('/api/kb/jobs/upload', {
      method: 'POST', headers: { 'Idempotency-Key': key }, body: form,
    });
  };
  const result = await send().catch(error => {
    if (error instanceof TypeError || error instanceof SyntaxError) return send();
    throw error;
  });
  if (!result.jobs[0]) throw new Error('The server did not accept a file.');
  return result.jobs[0];
}
