// Exercise the real DOM markdown plugin chain, including the shared KaTeX version.
// Native font coverage is checked separately in the exported WebView assets.
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

const render = text => renderToStaticMarkup(createElement(Markdown, {
  remarkPlugins: [remarkGfm, remarkMath], rehypePlugins: [rehypeKatex],
}, text));

const output = render('Time $O(n^2)$\n\n$$\n\\frac{a}{b} + \\sqrt{x}\n$$\n\n```sql\n  SELECT COUNT(*)\n```');
assert.match(output, /<msup>/);
assert.match(output, /<mfrac>/);
assert.match(output, /<msqrt>/);
assert.match(output, /class="katex-display"/);
assert.match(output, /class="language-sql">  SELECT COUNT\(\*\)/);
assert.doesNotMatch(output, /katex-error/);
assert.doesNotMatch(render('$\\href{https://example.invalid}{link}$'), /<a\s/);
console.log('Verified inline and display math, code indentation and untrusted math links.');
