// Run against the packaged DOM stylesheet. Every KaTeX face must resolve offline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(process.argv[2] || 'dist', 'www.bundle');
const css = fs.readdirSync(dir).filter(name => name.endsWith('.css')).map(name => fs.readFileSync(path.join(dir, name), 'utf8')).join('\n');
const faces = (css.match(/@font-face\s*\{[^}]+\}/g) || []).filter(rule => rule.includes('KaTeX'));
assert.ok(faces.length >= 20, 'Expected all KaTeX font faces');
for (const rule of faces) {
  const font = rule.match(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/);
  assert.ok(font, 'Missing embedded KaTeX font');
  assert.equal(Buffer.from(font[1], 'base64').subarray(0, 4).toString(), 'wOF2');
}
assert.ok(!css.includes('url(fonts/KaTeX'), 'Unresolved local font URL');
console.log('Verified ' + faces.length + ' offline KaTeX faces.');
