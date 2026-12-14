const { getDefaultConfig } = require('expo/metro-config');
const fs = require('node:fs');
const path = require('node:path');

// The DOM bundle loads inside a WebView. It cannot resolve KaTeX's relative
// node_modules URLs from a native export, so embed only the WOFF2 variants.
const source = require.resolve('katex/dist/katex.min.css');
const css = fs.readFileSync(source, 'utf8').replace(/src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g, (_, font) => {
  const bytes = fs.readFileSync(path.resolve(path.dirname(source), font));
  return `src:url(data:font/woff2;base64,${bytes.toString('base64')}) format("woff2")`;
});
if (css.includes('url(fonts/') || !css.includes('data:font/woff2')) throw new Error('Unresolved KaTeX fonts');
const target = path.join(__dirname, 'src/components/katex.generated.css');
if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== css) fs.writeFileSync(target, css);
module.exports = getDefaultConfig(__dirname);
