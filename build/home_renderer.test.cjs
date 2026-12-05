const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderHome } = require('../frontend/home.cjs');

test('homepage renders math and Markdown before the automatically generated post links', () => {
  const home = { title: 'My $S^2$ notes', summary: 'Welcome', body: '## Reading\n\nLearn about $x^2$.' };
  const posts = [{ slug: 'one', title: 'A $p$-width', summary: 'A table' }, {slug: 'two', title: '<safe>', summary: ''}];
  const view = renderHome(home, posts);
  for (const fragment of [view.titleHtml, view.html, view.entriesHtml]) assert.match(fragment, /class="katex"/);
  assert.match(view.html, /<h2[^>]*>Reading<\/h2>/);
  assert.match(view.entriesHtml, /href="\/one\/"/);
  assert.match(view.entriesHtml, /href="\/two\/"/);
  assert.match(view.entriesHtml, /&lt;safe&gt;/);
  assert.ok(view.entriesHtml.indexOf('/one/') < view.entriesHtml.indexOf('/two/'));
});

test('homepage supports an empty introduction and rejects an invalid post-list path', () => {
  const home = { title: 'Blog', body: '', summary: '' };
  assert.equal(renderHome(home).html, '');
  assert.equal(renderHome(home, []).entriesHtml, '');
  assert.throws(() => renderHome(home, [{ slug: '../outside', title: 'Oops' }]), /Invalid post address/);
});
