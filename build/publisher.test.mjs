/**
 * Publisher regression tests. Every GitHub request is mocked; this suite never
 * needs credentials and cannot read or write a real repository.
 * Run with: node --test build/publisher.test.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { after } from 'node:test';

// The production file is a browser ES module in a CommonJS build package.
// A data URL avoids depending on Node's package-type inference or absolute paths.
const source = await readFile(new URL('../site/editor/publish.js', import.meta.url));
const publisher = await import(`data:text/javascript;base64,${source.toString('base64')}`);

const originalFetch = globalThis.fetch;
globalThis.fetch = async () => {
  throw new Error('Real network access is forbidden in publisher tests. Inject a mock fetch.');
};
after(() => { globalThis.fetch = originalFetch; });

// Deliberately fake. No actual credential belongs in this file.
const token = 'github_pat_TEST_ONLY_NOT_A_REAL_TOKEN';
const oldSha = 'a'.repeat(40);
const newSha = 'b'.repeat(40);
const commitSha = 'c'.repeat(40);
const repository = {
  full_name: 'adrian-chu/adrian-chu.github.io',
  permissions: { push: true }
};
const receipt = { content: { sha: newSha }, commit: { sha: commitSha } };

function draft(slug) {
  return {
    slug,
    title: 'Test α',
    summary: 'A summary',
    body: 'Let $S^2 \\times S^2$ be given.\n漢字'
  };
}

function contents(post) {
  return {
    type: 'file',
    encoding: 'base64',
    sha: oldSha,
    content: Buffer.from(JSON.stringify(post)).toString('base64')
  };
}

function mockFetch(responses) {
  const queue = [...responses];
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const next = queue.shift();
    if (next instanceof Error) throw next;
    assert.ok(next, `Unexpected extra request to ${url}`);
    const status = next.status || 200;
    return { status, ok: status < 300, json: async () => next.json };
  };
  return { fetchImpl, calls };
}

await test('new post commits UTF-8 JSON without a previous-file SHA', async () => {
  const mock = mockFetch([{ json: repository }, { status: 404 }, { json: receipt }]);
  const post = draft('new-one');
  const result = await publisher.commitPost(post, { token, fetchImpl: mock.fetchImpl });

  assert.equal(result.blobSha, newSha);
  assert.equal(result.commitSha, commitSha);
  assert.equal(result.deployment, 'pending');
  assert.equal(mock.calls.length, 3);
  const write = mock.calls[2];
  assert.equal(write.url, 'https://api.github.com/repos/adrian-chu/adrian-chu.github.io/contents/posts/new-one.json');
  assert.equal(write.options.method, 'PUT');
  assert.equal(write.options.credentials, 'omit');
  assert.equal(write.options.redirect, 'error');
  assert.equal(write.options.referrerPolicy, 'no-referrer');
  const body = JSON.parse(write.options.body);
  assert.equal(body.sha, undefined);
  assert.equal(body.branch, 'main');
  assert.deepEqual(JSON.parse(Buffer.from(body.content, 'base64').toString('utf8')), post);
});

await test('existing update sends the exact source SHA checked on opening', async () => {
  const original = draft('existing-one');
  const mock = mockFetch([{ json: repository }, { json: contents(original) }, { json: receipt }]);
  await publisher.commitPost({ ...original, title: 'Updated' }, {
    token, base: { sha: oldSha, post: original }, fetchImpl: mock.fetchImpl
  });
  assert.equal(mock.calls.length, 3);
  assert.equal(JSON.parse(mock.calls[2].options.body).sha, oldSha);
});

await test('stale base version prevents any write', async () => {
  const post = draft('stale-one');
  const mock = mockFetch([{ json: repository }, { json: contents(post) }]);
  await assert.rejects(publisher.commitPost(post, {
    token, base: { sha: 'd'.repeat(40) }, fetchImpl: mock.fetchImpl
  }), { code: 'conflict' });
  assert.equal(mock.calls.length, 2);
  assert.ok(mock.calls.every(call => call.options.method === 'GET'));
});

await test('a new post cannot overwrite an occupied URL name', async () => {
  const post = draft('occupied');
  const mock = mockFetch([{ json: repository }, { json: contents(post) }]);
  await assert.rejects(publisher.commitPost(post, {
    token, base: { sha: null }, fetchImpl: mock.fetchImpl
  }), { code: 'conflict' });
  assert.equal(mock.calls.length, 2);
});

await test('a deleted source is not silently recreated by an old draft', async () => {
  const post = draft('deleted');
  const mock = mockFetch([{ json: repository }, { status: 404 }]);
  await assert.rejects(publisher.commitPost(post, {
    token, base: { sha: oldSha, post }, fetchImpl: mock.fetchImpl
  }), { code: 'conflict' });
  assert.equal(mock.calls.length, 2);
});

await test('a concurrent-write conflict is never retried automatically', async () => {
  const post = draft('race');
  const mock = mockFetch([{ json: repository }, { json: contents(post) }, { status: 409 }]);
  await assert.rejects(publisher.commitPost(post, {
    token, base: { sha: oldSha }, fetchImpl: mock.fetchImpl
  }), { code: 'conflict' });
  assert.equal(mock.calls.length, 3);
  assert.equal(mock.calls.filter(call => call.options.method === 'PUT').length, 1);
});

await test('an uncertain write blocks a second attempt in the same tab', async () => {
  const post = draft('uncertain');
  const mock = mockFetch([{ json: repository }, { status: 404 }, new Error('Network dropped')]);
  const options = { token, fetchImpl: mock.fetchImpl };
  await assert.rejects(publisher.commitPost(post, options), { code: 'uncertain' });
  await assert.rejects(publisher.commitPost(post, options), { code: 'uncertain' });
  assert.equal(mock.calls.length, 3);
  assert.equal(mock.calls.filter(call => call.options.method === 'PUT').length, 1);
});

await test('missing authorization and accounts without push access never PUT', async () => {
  const mock = mockFetch([{ json: { ...repository, permissions: { push: false } } }]);
  await assert.rejects(publisher.commitPost(draft('unauthorized'), {
    token: '', fetchImpl: mock.fetchImpl
  }), { code: 'authorization' });
  assert.equal(mock.calls.length, 0);
  await assert.rejects(publisher.commitPost(draft('unauthorized'), {
    token, fetchImpl: mock.fetchImpl
  }), { code: 'authorization' });
  assert.equal(mock.calls.length, 1);
  assert.equal(mock.calls[0].options.method, 'GET');
});

await test('malformed existing source cannot be overwritten', async () => {
  const mock = mockFetch([
    { json: repository },
    { json: { type: 'file', encoding: 'base64', sha: oldSha, content: 'e30=' } }
  ]);
  await assert.rejects(publisher.commitPost(draft('bad-source'), {
    token, base: { sha: oldSha }, fetchImpl: mock.fetchImpl
  }), { code: 'source' });
  assert.equal(mock.calls.length, 2);
});

await test('optional summary and shared post validation boundaries', () => {
  assert.equal(publisher.normalizePost({ ...draft('valid'), summary: undefined }).summary, '');
  for (const slug of ['editor', 'preview', '../x', 'X', 'two--parts', 'a'.repeat(81)]) {
    assert.throws(() => publisher.normalizePost(draft(slug)), { code: 'invalid' });
  }
  assert.throws(() => publisher.normalizePost({ ...draft('valid'), body: 'é'.repeat(150001) }), { code: 'invalid' });
  assert.throws(() => publisher.normalizePost({ ...draft('valid'), title: 'a'.repeat(201) }), { code: 'invalid' });
  assert.throws(() => publisher.normalizePost({ ...draft('valid'), summary: 'a'.repeat(601) }), { code: 'invalid' });
  assert.throws(() => publisher.normalizePost({ ...draft('valid'), body: '   ' }), { code: 'invalid' });
});

await test('GitHub handoff and token-setup URLs exclude draft bodies and credentials', () => {
  const post = { ...draft('secret-free'), body: 'DO_NOT_PUT_IN_URL' };
  const urls = [
    publisher.githubEditorURL(post, false),
    publisher.githubEditorURL(post, true),
    publisher.tokenSetupURL()
  ];
  for (const url of urls) {
    assert.ok(!url.includes('DO_NOT_PUT_IN_URL'));
    assert.ok(!url.includes(token));
    assert.equal(new URL(url).hostname, 'github.com');
  }
});

await test('legacy semantic baseline rejects changed source content', () => {
  const post = draft('semantic');
  publisher.assertUnchanged(post, { sha: oldSha, post }, { post });
  assert.throws(() => publisher.assertUnchanged(post, {
    sha: oldSha, post: { ...post, title: 'Changed' }
  }, { post }), { code: 'conflict' });
});

const initialHome = { title: 'Math notebook', summary: 'Surfaces', body: '' };

await test('homepage edits update the fixed file, authorized branch and actual root URL', async () => {
  const updated = { ...initialHome, body: 'A formula $x^2$.' };
  const mock = mockFetch([{ json: repository }, { json: contents(initialHome) }, { json: receipt }]);
  const result = await publisher.commitHome(updated, { token, base: { sha: oldSha }, fetchImpl: mock.fetchImpl });
  assert.equal(result.blobSha, newSha);
  assert.equal(result.url, 'https://adrian-chu.github.io/');
  assert.ok(result.fileUrl.endsWith('/blob/main/pages/home.json'));
  assert.ok(mock.calls[1].url.endsWith('/contents/pages/home.json?ref=main'));
  assert.ok(mock.calls[2].url.endsWith('/contents/pages/home.json'));
  assert.equal(mock.calls[2].options.method, 'PUT');
  const request = JSON.parse(mock.calls[2].options.body);
  assert.equal(request.sha, oldSha);
  assert.equal(request.branch, 'main');
  assert.deepEqual(JSON.parse(Buffer.from(request.content, 'base64').toString('utf8')), updated);
});

await test('a homepage draft cannot overwrite a newer or missing source or an unrecognized schema', async () => {
  for (const [response, base, code] of [
    [{ json: contents(initialHome) }, { sha: newSha }, 'conflict'],
    [{ json: contents(initialHome) }, { sha: null }, 'conflict'],
    [{ status: 404 }, { sha: oldSha }, 'conflict'],
    [{ json: contents({ ...initialHome, body: 'Other writer' }) }, { post: initialHome }, 'conflict'],
    [{ json: contents({ ...initialHome, links: [] }) }, { sha: oldSha }, 'source']
  ]) {
    const mock = mockFetch([{ json: repository }, response]);
    await assert.rejects(publisher.commitHome(initialHome, { token, base, fetchImpl: mock.fetchImpl }), { code });
    assert.ok(mock.calls.every(call => call.options.method === 'GET'));
  }
});

await test('GitHub rejects racing homepage update without an automatic retry', async () => {
  const mock = mockFetch([{ json: repository }, { json: contents(initialHome) }, { status: 409 }]);
  await assert.rejects(publisher.commitHome(initialHome, { token, base: { sha: oldSha }, fetchImpl: mock.fetchImpl }), { code: 'conflict' });
  assert.equal(mock.calls.filter(call => call.options.method === 'PUT').length, 1);
});

await test('homepage can omit visible subtitle and body, and still requires a valid title', () => {
  assert.deepEqual(publisher.normalizeHome({ title: ' Blog ', summary: '', body: '' }), {title:'Blog',summary:'',body:''});
  assert.throws(() => publisher.normalizeHome({ ...initialHome, title: '   ' }), { code: 'invalid' });
  assert.throws(() => publisher.normalizeHome({ ...initialHome, body: '漢'.repeat(100001) }), { code: 'invalid' });
});
