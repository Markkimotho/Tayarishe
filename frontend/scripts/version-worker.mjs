// Give each built shell its own worker and caches. An incomplete download must
// never replace files used by the currently active worker.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dist = resolve('dist');
const worker = resolve(dist, 'sw.js');
const source = readFileSync(worker, 'utf8');
const marker = '__SHELL_REVISION__';
if (!source.includes(marker)) throw new Error('Missing service worker revision marker');
const digest = createHash('sha256');
const precache = source.match(/var PRECACHE = \[([\s\S]*?)\];/)?.[1];
if (!precache) throw new Error('Missing shell precache list');
const paths = ['sw.js', 'sw-strategy.js', 'index.html', ...Array.from(
  precache.matchAll(/'\/([^']+)'/g), ([, path]) => path,
).filter(path => path !== 'prepare')];
for (const path of paths) digest.update(path).update(readFileSync(resolve(dist, path)));
writeFileSync(worker, source.replace(marker, digest.digest('hex').slice(0, 24)));
