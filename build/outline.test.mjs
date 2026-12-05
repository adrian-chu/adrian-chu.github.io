import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
const src = await readFile(new URL('../site/editor/outline.js', import.meta.url));
const {sectionOutline, arrangeSections} = await import('data:text/javascript;base64,' + src.toString('base64'));
const titles = body => sectionOutline(body).sections.map(s => s.title);

test('moves section contents while keeping the introduction, separators and EOF intact', () => {
  const intro = 'Before 🙂\r\n\r\n';
  const a = '<span id="a"></span>\r\n\r\n## Alpha {#alpha}\r\n\r\n### Subheading\r\n\r\n- A\r\n\r\n[source]: /pdf';
  const b = '## Beta\r\n\r\n$$\r\nx^2\r\n$$';
  const src = intro + a + '\r\n \t\r\n' + b;
  const model = sectionOutline(src);
  assert.equal(model.intro, intro);
  assert.deepEqual(titles(src), ['Alpha', 'Beta']);
  assert.equal(arrangeSections(model, [0, 1]).body, src);
  const next = arrangeSections(model, [1, 0]);
  assert.equal(next.body, intro + b + '\r\n \t\r\n' + a);
  assert.equal(next.body.slice(next.offsets[0], next.offsets[0]+8), '## Alpha');
  assert.equal(next.body.slice(next.offsets[1], next.offsets[1]+7), '## Beta');
});

test('ignores headings in backtick and tilde fences, math, lists, quotes and code', () => {
  const body = ['# Not a section','## First','````js','## Fake','```','## Still in fence','````',
    '~~~','## Tilde','~~~', '$$','## Not math heading','$$',String.raw`\[`,'## Still not a heading',String.raw`\]`,
    '    ## Not code heading','- item','  ## List heading', '> ## Quote','## Next'].join('\n');
  assert.deepEqual(titles(body), ['First','Next']);
});
test('selects H1 or H3 when H2 is absent and supports setext headings', () => {
  assert.deepEqual(titles('# Main\n\n### A\n### B'), ['Main']);
  assert.deepEqual(titles('### A\n\n#### nested\n\n### B'), ['A','B']);
  assert.deepEqual(titles('One\n===\n\nDepth two\n---\n\nText\n\n---\n\nAnother\n---\n'), ['Depth two','Another']);
  for (const body of ['', 'plain text', '## No trailing newline', '## A\n## B\n\n', '### Solid\r\n\r\n### State  ']) {
    const m = sectionOutline(body);
    assert.equal(arrangeSections(m, m.sections.map(s => s.id)).body, body);
  }
});
test('original anchors, heading syntax and untrusted HTML-looking labels stay in the source', () => {
  const body = '## <img onerror=x> ###\n\nHi\n\n<a id="second"></a>\n\n<span id="another"></span>\n## Safe\nparagraph\n';
  const m = sectionOutline(body);
  assert.deepEqual(titles(body), ['<img onerror=x>','Safe']);
  assert.equal(arrangeSections(m,[1,0]).body, '<a id="second"></a>\n\n<span id="another"></span>\n## Safe\nparagraph\n\n## <img onerror=x> ###\n\nHi\n');
  assert.throws(() => arrangeSections(m,[0,0]), /Invalid/);
});
