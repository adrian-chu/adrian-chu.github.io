const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { renderPost, renderInlineLabel, MAX_BODY } = require('../frontend/renderer.cjs');

test('all math delimiters, paragraphs, tables, heading anchors and source lines', () => {
  const result = renderPost({ body: String.raw`## Existence of geodesics in $S^2$

Inline $x_1$ and \(y^2\).

$$\begin{aligned}x&=1\\y&=2\end{aligned}$$

\[\mathbb{R}\]

| Name | Value |
|---|---|
| Area | $\pi r^2$ |` });
  assert.equal(result.equationCount, 6);
  assert.equal(result.headings[0].id, 'existence-of-geodesics-in-s2');
  assert.match(result.html, /data-source-line="0"/);
  assert.match(result.html, /data-source-line="2"/);
  assert.match(result.html, /class="table-scroll"/);
  assert.match(result.html, /class="katex-mathml"/);
});

test('safe legacy anchors, nested citation labels, explicit heading ids and duplicate diagnostics', () => {
  const result = renderPost({ body: '<span id="bib.gro03"></span>\n\n[[Gro03]](#bib.gro03)\n\n## A heading {#old-heading}\n\n## A heading' });
  assert.match(result.html, /<span id="bib.gro03" class="fragment-anchor"><\/span>/);
  assert.match(result.html, /href="#bib.gro03">\[Gro03\]/);
  assert.deepEqual(result.headings.map(heading => heading.id), ['old-heading', 'a-heading']);
  assert.doesNotMatch(result.html, /\{#old-heading\}/);
  assert.throws(() => renderPost({ body: '<span id="x"></span>\n\n<span id="x"></span>' }), /more than once/);
});

test('raw HTML and unsafe URLs cannot become active markup', () => {
  const body = '<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1))\n\n![bad](data:image/svg+xml;base64,AAAA)\n\n[safe](https://example.com)';
  const { html } = renderPost({ body });
  assert.doesNotMatch(html, /<script\b|<img\b|href="javascript:/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.throws(() => renderPost({ body: String.raw`$\htmlStyle{position:fixed}{x}$` }), /not allowed/);
  assert.throws(() => renderPost({ body: String.raw`$\href{javascript:alert(1)}{x}$` }), /not allowed/);
});

test('useful equation errors, escaped dollars, code fences and macro isolation', () => {
  assert.throws(() => renderPost({ body: '$x' }), /missing its closing/);
  assert.throws(() => renderPost({ body: '$$\nx+1' }), /line 1.*missing/);
  assert.throws(() => renderPost({ body: String.raw`$\notARealCommand{x}$` }), /Equation 1.*Undefined control/);
  assert.equal(renderPost({ body: 'Cost $5 or $10. Use \\$ for dollars.\n\n```tex\n$bad\n```' }).equationCount, 0);
  assert.equal(renderPost({ body: String.raw`$\gdef\foo{x}\foo$` }).equationCount, 1);
  assert.throws(() => renderPost({ body: String.raw`$\foo$` }), /Undefined control/);
  assert.equal(renderPost({ body: '$x$' }).equationCount, 1);
});

test('title and summary renderer accepts only escaped prose and inline math', () => {
  const html = renderInlineLabel('On $S^2$ <script>alert(1)</script> [link](https://example.com)');
  assert.match(html, /class="katex"/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script\b|<a\b/);
  assert.throws(() => renderInlineLabel('Title $$x$$'), /Use inline/);
  assert.throws(() => renderInlineLabel('Title $x'), /missing its closing/);
});

test('UTF-8 byte limit agrees with publisher validation', () => {
  assert.equal(MAX_BODY, 300000);
  assert.doesNotThrow(() => renderPost({ body: 'a'.repeat(300000) }));
  assert.throws(() => renderPost({ body: 'a'.repeat(300001) }), /300,000 UTF-8 bytes/);
  assert.throws(() => renderPost({ body: '中'.repeat(100001) }), /300,000 UTF-8 bytes/);
});

test('both imported posts render and all local fragment references have targets', () => {
  for (const slug of ['enumerative', 'p-widths']) {
    const file = path.join(__dirname, '../posts', `${slug}.json`);
    if (!fs.existsSync(file)) continue;
    const result = renderPost(JSON.parse(fs.readFileSync(file, 'utf8')));
    assert.ok(result.equationCount > 10);
    const ids = new Set([...result.html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
    for (const match of result.html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(match[1]), `Missing ${slug}#${match[1]}`);
  }
});

test('CLI emits HTML by default and structured title/summary HTML with --json', () => {
  const post = { slug: 'test', title: 'On $S^2$', summary: 'An $n$-dimensional example.', body: 'Hello $x$.' };
  const cli = path.join(__dirname, 'render.cjs');
  const plain = execFileSync(process.execPath, [cli], { input: JSON.stringify(post), encoding: 'utf8' });
  assert.match(plain, /^<p/);
  const structured = JSON.parse(execFileSync(process.execPath, [cli, '--json'], { input: JSON.stringify(post), encoding: 'utf8' }));
  assert.equal(structured.html, plain);
  assert.match(structured.titleHtml, /class="katex"/);
  assert.match(structured.summaryHtml, /class="katex"/);
});
