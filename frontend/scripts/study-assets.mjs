// Stable filenames for the JavaScript-free landing page and web illustrations.
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
mkdirSync(root + 'public/study', { recursive: true });
for (const name of ['cards', 'code', 'notes', 'quiz', 'sprout', 'trophy', 'tutor']) {
  cpSync(root + '../mobile/assets/study/' + name + '.webp', root + 'public/study/' + name + '.webp');
}
for (const name of ['zuri', 'kai', 'nuru', 'remy', 'imani']) {
  cpSync(root + '../mobile/portraits/' + name + '-studio.webp', root + 'public/study/' + name + '.webp');
}
