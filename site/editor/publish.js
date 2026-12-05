/**
 * Publishing is deliberately separate from local authoring.
 * No credentials are saved to storage, included in URLs, or sent anywhere except
 * https://api.github.com. GitHub, not this public page, authorizes every write.
 */
export const PUBLISH_CONFIG = Object.freeze({
  owner: 'adrian-chu',
  repository: 'adrian-chu/adrian-chu.github.io',
  branch: 'main',
  publicBase: 'https://adrian-chu.github.io/'
});

const API_ROOT = `https://api.github.com/repos/${PUBLISH_CONFIG.repository}`;
const WEB_ROOT = `https://github.com/${PUBLISH_CONFIG.repository}`;
const bases = new Map();
const uncertainWrites = new Set();
let accessToken = '';
let activeDialog = false;
let publishing = false;

export class PublishError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PublishError';
    this.code = code;
  }
}

export function getPublishState() {
  return Object.freeze({
    authorized: Boolean(accessToken),
    repository: PUBLISH_CONFIG.repository,
    branch: PUBLISH_CONFIG.branch,
    mode: accessToken ? 'token' : 'web'
  });
}

export function forgetPublishAuthorization() {
  accessToken = '';
}

export function normalizePost(input) {
  if (!input || typeof input !== 'object') throw new PublishError('invalid', 'Choose a post to publish.');
  const post = {};
  for (const field of ['slug', 'title', 'summary', 'body']) {
    const value = field === 'summary' && input[field] == null ? '' : input[field];
    if (typeof value !== 'string') throw new PublishError('invalid', `The post needs a ${field}.`);
    post[field] = value;
  }
  post.slug = post.slug.trim();
  post.title = post.title.trim();
  post.summary = post.summary.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) || post.slug.length > 80) {
    throw new PublishError('invalid', 'Use a URL name containing lowercase letters, numbers, and single hyphens.');
  }
  if (['editor', 'preview', 'assets', 'post-data', 'posts', 'home-page', 'the-p-widths-database', 'enumerative-differential-geometry', 'blog-index'].includes(post.slug)) {
    throw new PublishError('invalid', 'That URL name is reserved. Choose another.');
  }
  if (!post.title || !post.body.trim()) throw new PublishError('invalid', 'Add a title and some post text before publishing.');
  if (post.title.length > 200 || post.summary.length > 600) {
    throw new PublishError('invalid', 'Keep the title at most 200 characters and the summary at most 600 characters.');
  }
  if (new TextEncoder().encode(post.body).length > 300000) {
    throw new PublishError('invalid', 'This post is too large for the editor. Keep the body at most 300,000 UTF-8 bytes.');
  }
  return post;
}

export function serializePost(post) {
  return `${JSON.stringify(normalizePost(post), null, 2)}\n`;
}

export function recordPostBase(slug, base = {}) {
  if (typeof slug !== 'string') return;
  if (base.sha != null && !/^[a-f0-9]{40,64}$/.test(base.sha)) {
    throw new PublishError('invalid-base', 'The saved version identifier is invalid. Reopen the published post.');
  }
  bases.set(slug, {
    ...(Object.hasOwn(base, 'sha') ? { sha: base.sha } : {}),
    ...(base.post ? { post: normalizePost(base.post) } : {})
  });
}

export function normalizeHome(input) {
  if (!input || typeof input !== 'object' || typeof input.title !== 'string' || typeof input.summary !== 'string' || typeof input.body !== 'string') {
    throw new PublishError('invalid', 'The homepage needs a title, subtitle and body.');
  }
  const home = { title: input.title.trim(), summary: input.summary.trim(), body: input.body };
  if (!home.title || home.title.length > 200 || home.summary.length > 600) {
    throw new PublishError('invalid', 'Add a homepage title up to 200 characters and keep the subtitle within 600 characters.');
  }
  if (new TextEncoder().encode(home.body).length > 300000) {
    throw new PublishError('invalid', 'Keep the homepage body at most 300,000 UTF-8 bytes.');
  }
  return home;
}

const POST = {
  name: 'post', normalize: normalizePost, key: post => post.slug,
  path: post => `posts/${post.slug}.json`, url: post => PUBLISH_CONFIG.publicBase + post.slug + '/'
};
const HOME = {
  name: 'homepage', normalize: normalizeHome, key: () => '/', path: () => 'pages/home.json',
  url: () => PUBLISH_CONFIG.publicBase
};

function serializeDocument(document, type) {
  return JSON.stringify(type.normalize(document), null, 2) + '\n';
}

function resolveBase(post, options, type) {
  const original = options.baseHome || options.basePost;
  const initial = original ? { post: type.normalize(original) } : {};
  if (Object.hasOwn(options, 'baseSha')) return { ...initial, sha: options.baseSha };
  return original ? initial : bases.get(type.key(post)) || { sha: null };
}

export function assertUnchanged(post, current, base, type = POST) {
  if (!current) {
    if (base?.sha || base?.post || type === HOME) {
      throw new PublishError('conflict', 'The published source was deleted or moved after you opened it. Save your draft, then reopen the latest published version.');
    }
    return;
  }
  if (Object.hasOwn(base || {}, 'sha')) {
    if (!base.sha) throw new PublishError('conflict', type === HOME ? 'Open the current homepage before publishing changes.' : 'That URL name already belongs to a post. Choose another name, or open that published post to edit it.');
    if (base.sha !== current.sha) {
      throw new PublishError('conflict', `This ${type.name} changed on GitHub after you opened it. Your draft is safe. Reopen the latest published version and merge your changes before publishing.`);
    }
  } else if (!base?.post || serializeDocument(base.post, type) !== serializeDocument(current.post, type)) {
    throw new PublishError('conflict', `The published ${type.name} no longer matches the version you started with. Reopen it and merge your draft before publishing.`);
  }
  if (type === POST && base?.post && base.post.slug !== post.slug) {
    throw new PublishError('conflict', 'The URL name differs from the original post. Save this as a new draft to create a separate post.');
  }
}

function encodeUTF8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function decodeUTF8(encoded) {
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(encoded.replace(/\s/g, '')), c => c.charCodeAt(0)));
}

async function github(path, { token = '', method = 'GET', body, fetchImpl = globalThis.fetch } = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetchImpl(`${API_ROOT}${path}`, {
      method, headers, ...(body ? { body: JSON.stringify(body) } : {}),
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer'
    });
  } catch {
    throw new PublishError(method === 'PUT' ? 'uncertain' : 'network', method === 'PUT'
      ? 'GitHub did not confirm the result. The commit may have succeeded. Check the repository before retrying; your draft is still here.'
      : 'Could not reach GitHub. Your local draft is unchanged. Check your connection and try again.');
  }
  if (response.status === 404 && method === 'GET') return null;
  if (!response.ok) {
    if (response.status === 401) throw new PublishError('authorization', 'GitHub rejected the token. Create a new fine-grained token and try again.');
    if (response.status === 403 || response.status === 429) {
      throw new PublishError('authorization', 'GitHub refused this request. Check repository access, Contents read/write permission, token approval, and GitHub rate limits.');
    }
    if (response.status === 409 || response.status === 422) {
      throw new PublishError('conflict', 'GitHub did not accept this revision. The file may have changed, or the branch may be protected. No automatic overwrite or retry was attempted. Reopen the current file on GitHub.');
    }
    if (method === 'PUT' && response.status >= 500) {
      throw new PublishError('uncertain', 'GitHub returned a server error after receiving the file. Check the repository before retrying because the commit may have succeeded.');
    }
    throw new PublishError('github', `GitHub returned status ${response.status}. Your local draft is unchanged.`);
  }
  try { return await response.json(); }
  catch {
    throw new PublishError(method === 'PUT' ? 'uncertain' : 'github', method === 'PUT'
      ? 'GitHub accepted the request but its response could not be read. Check the repository before retrying.'
      : 'GitHub returned an unreadable response. Try again later.');
  }
}

export async function readCurrentPost(slug, options = {}) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new PublishError('invalid', 'Invalid post URL name.');
  return readSource({ slug }, POST, options);
}

async function readSource(document, type, { token = '', fetchImpl } = {}) {
  const result = await github(`/contents/${type.path(document)}?ref=main`, { token, fetchImpl });
  if (!result) return null;
  if (result.type !== 'file' || typeof result.sha !== 'string' || result.encoding !== 'base64' || typeof result.content !== 'string') {
    throw new PublishError('source', `The repository source is not a supported ${type.name} file. No changes were made.`);
  }
  let post;
  try {
    const source = JSON.parse(decodeUTF8(result.content));
    if (type === HOME && Object.keys(source).sort().join(',') !== 'body,summary,title') throw new Error('Unrecognized home fields');
    post = type.normalize(source);
  }
  catch { throw new PublishError('source', `The existing ${type.name} source cannot be read safely. Open it on GitHub before making changes.`); }
  return { sha: result.sha, post };
}

/** Low-level writer exported for mocked tests; no UI or storage access. */
export function commitPost(input, options) { return commitDocument(input, POST, options); }
export function commitHome(input, options) { return commitDocument(input, HOME, options); }

async function commitDocument(input, type, { token, base = { sha: null }, onStatus = () => {}, fetchImpl } = {}) {
  const post = type.normalize(input);
  const key = type.key(post);
  if (publishing) throw new PublishError('busy', 'A change is already being sent to GitHub. Wait for it to finish.');
  if (uncertainWrites.has(key)) throw new PublishError('uncertain', 'The previous commit result is uncertain. Check the file on GitHub and reload the editor before another attempt.');
  if (!/^github_pat_[A-Za-z0-9_]+$/.test(token || '')) {
    throw new PublishError('authorization', 'Use a fine-grained GitHub token beginning with github_pat_.');
  }
  publishing = true;
  try {
    onStatus('Checking repository access…');
    const repository = await github('', { token, fetchImpl });
    if (!repository || repository.full_name?.toLowerCase() !== PUBLISH_CONFIG.repository.toLowerCase() || !repository.permissions?.push) {
      throw new PublishError('authorization', 'This account does not have write access to the blog repository. Local drafting remains available.');
    }
    onStatus('Checking that the published version has not changed…');
    const current = await readSource(post, type, { token, fetchImpl });
    assertUnchanged(post, current, base, type);
    onStatus(`Saving the reviewed ${type.name} to GitHub…`);
    let result;
    try {
      result = await github(`/contents/${type.path(post)}`, {
        token, method: 'PUT', fetchImpl,
        body: {
          message: `${current ? 'Update' : 'Publish'} ${type.name}: ${post.title}`,
          content: encodeUTF8(serializeDocument(post, type)), branch: 'main',
          ...(current ? { sha: current.sha } : {})
        }
      });
    } catch (error) {
      if (error.code === 'uncertain') uncertainWrites.add(key);
      throw error;
    }
    if (!result?.content?.sha || !result?.commit?.sha) {
      uncertainWrites.add(key);
      throw new PublishError('uncertain', 'GitHub returned an incomplete commit receipt. Check the repository before another attempt.');
    }
    bases.set(key, { sha: result.content.sha, post });
    onStatus('Saved to GitHub. The website rebuild is starting.');
    return {
      status: 'published', deployment: 'pending', ...(type === POST ? { slug: post.slug } : {}),
      sha: result.content.sha, blobSha: result.content.sha, commitSha: result.commit.sha,
      url: type.url(post),
      fileUrl: `${WEB_ROOT}/blob/main/${type.path(post)}`,
      actionsUrl: `${WEB_ROOT}/actions`
    };
  } finally { publishing = false; }
}

export function tokenSetupURL() {
  const url = new URL('https://github.com/settings/personal-access-tokens/new');
  url.search = new URLSearchParams({
    name: 'Math blog publishing', description: 'Publish math blog posts from the browser editor',
    target_name: PUBLISH_CONFIG.owner, expires_in: '30', contents: 'write'
  }).toString();
  return url.href;
}

export function githubEditorURL(post, exists) {
  const slug = normalizePost(post).slug;
  return exists
    ? `${WEB_ROOT}/edit/main/posts/${slug}.json`
    : `${WEB_ROOT}/new/main/posts?filename=${encodeURIComponent(`${slug}.json`)}`;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(label, url) {
  const node = element('a', label);
  node.href = url;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
  node.referrerPolicy = 'no-referrer';
  return node;
}

function button(text, handler, className) {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}

function addDialogStyle() {
  if (document.getElementById('publish-dialog-style')) return;
  const style = element('style');
  style.id = 'publish-dialog-style';
  style.textContent = `
    .publish-dialog{box-sizing:border-box;width:min(640px,calc(100vw - 32px));max-height:88vh;padding:0;border:1px solid #d9e0e9;border-radius:18px;background:#fff;color:#172a3a;font:15px/1.6 system-ui,sans-serif;box-shadow:0 24px 80px #10243933}
    .publish-dialog::backdrop{background:#14263780;backdrop-filter:blur(3px)}
    .publish-dialog .pd-inner{padding:28px}.publish-dialog h2{font:600 25px/1.2 Georgia,serif;margin:0 0 10px}.publish-dialog h3{font-size:16px;margin:0 0 8px}
    .publish-dialog p{margin:10px 0}.publish-dialog a{color:#145f78;text-underline-offset:3px}.publish-dialog button{font:600 14px/1.3 system-ui,sans-serif;border:1px solid #cbd5df;background:#fff;color:#1c3a4d;border-radius:9px;padding:11px 15px;cursor:pointer}.publish-dialog button:disabled{opacity:.55;cursor:wait}
    .publish-dialog .pd-primary{background:#175a6e;color:#fff;border-color:#175a6e}.publish-dialog .pd-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:16px 0 4px}.publish-dialog .pd-section{border-top:1px solid #e2e7eb;margin-top:20px;padding-top:18px}
    .publish-dialog .pd-small{font-size:13px;color:#526474}.publish-dialog .pd-status{font-size:14px;min-height:22px;margin:14px 0 0;overflow-wrap:anywhere}.publish-dialog .pd-error{color:#a3382b}.publish-dialog input[type=password]{box-sizing:border-box;width:100%;font:15px system-ui;border:1px solid #bbc7d1;border-radius:7px;padding:11px;margin:8px 0}.publish-dialog .pd-check{display:flex;gap:9px;align-items:flex-start;font-size:13px}.publish-dialog .pd-check input{margin-top:5px}
    .publish-dialog .pd-review{background:#f3f6f8;border-radius:10px;padding:13px 16px;margin:16px 0;overflow-wrap:anywhere}.publish-dialog .pd-review strong{display:block}.publish-dialog summary{cursor:pointer;font-weight:600}.publish-dialog textarea{box-sizing:border-box;width:100%;min-height:180px;font:12px/1.5 ui-monospace,monospace;resize:vertical;border:1px solid #ccd5dd;border-radius:7px;padding:10px}.publish-dialog .pd-source{margin-top:12px}.publish-dialog .pd-close{margin-left:auto}.publish-dialog ol{padding-left:22px}.publish-dialog label{display:block}
    .publish-dialog :focus-visible{outline:3px solid #55a5ba;outline-offset:3px}
  `;
  document.head.append(style);
}

/** Final review and authorization. Never writes merely because the page loaded. */
export function publishPost(input, options) { return publishDocument(input, POST, options); }
export function publishHome(input, options) { return publishDocument(input, HOME, options); }

async function publishDocument(input, type, options = {}) {
  const post = type.normalize(input);
  const base = resolveBase(post, options, type);
  const editorURL = exists => type === HOME ? `${WEB_ROOT}/edit/main/${type.path(post)}` : githubEditorURL(post, exists);
  if (activeDialog) throw new PublishError('busy', 'Finish the open publishing dialog first.');
  activeDialog = true;
  addDialogStyle();
  const dialog = element('dialog', null, 'publish-dialog');
  dialog.setAttribute('aria-labelledby', 'publish-dialog-title');
  const inner = element('div', null, 'pd-inner');
  dialog.append(inner);
  const title = element('h2', 'Review & publish');
  title.id = 'publish-dialog-title';
  inner.append(title, element('p', 'Your draft is saved only in this browser until you commit it to the blog repository.', 'pd-small'));
  const review = element('div', null, 'pd-review');
  review.append(element('strong', post.title), element('div', type.url(post)), element('div', `${type.path(post)} · ${PUBLISH_CONFIG.repository} · main`, 'pd-small'));
  inner.append(review);
  const source = element('details', null, 'pd-source');
  const sourceText = element('textarea');
  sourceText.readOnly = true;
  sourceText.value = serializeDocument(post, type);
  sourceText.setAttribute('aria-label', `Exact ${type.name} JSON to publish`);
  source.append(element('summary', `Review the exact ${type.name} file`), sourceText);
  inner.append(source);
  const status = element('p', '', 'pd-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const onStatus = text => {
    status.textContent = text;
    status.classList.remove('pd-error');
    if (options.onStatus) options.onStatus(text);
  };
  const showError = error => {
    onStatus(error instanceof PublishError ? error.message : 'Something went wrong. Your local draft remains unchanged.');
    status.classList.add('pd-error');
  };

  return new Promise(resolve => {
    let busy = false;
    let prepared = null;
    let copied = false;
    let committedResult = null;
    const controls = [];
    let finished = false;
    const done = result => {
      if (finished || busy) return;
      finished = true;
      tokenInput.value = '';
      dialog.close();
      dialog.remove();
      activeDialog = false;
      resolve(result);
    };
    const setBusy = value => {
      busy = value;
      for (const control of controls) control.disabled = value;
      openGitHubButton.disabled = value || !prepared;
    };
    const webSection = element('section', null, 'pd-section');
    webSection.append(element('h3', 'Continue on GitHub — no token needed'), element('p', `Copy this ${type.name} file, then paste it into GitHub’s editor. GitHub will ask you to sign in and review the commit. This page does not receive your password.`, 'pd-small'));
    const webActions = element('div', null, 'pd-actions');
    const prepareButton = button(`Check & copy ${type.name}`, async () => {
      setBusy(true);
      try {
        onStatus(`Checking the current ${type.name} on GitHub…`);
        const current = await readSource(post, type);
        assertUnchanged(post, current, base, type);
        prepared = { exists: Boolean(current), sha: current?.sha || null, at: Date.now() };
        try {
          await navigator.clipboard.writeText(serializeDocument(post, type));
          copied = true;
          onStatus('File copied. Open GitHub, paste the full file, review the changes, and commit to main.');
        } catch {
          copied = false;
          source.open = true;
          sourceText.focus();
          sourceText.select();
          onStatus('Clipboard access is unavailable. Copy the selected file yourself, then open GitHub.');
        }
        webInstructions.textContent = current
          ? 'On GitHub: compare the current file with the version you started from, replace its contents with the copied JSON, then review and commit. If someone changed it meanwhile, merge those changes first.'
          : `On GitHub: confirm the filename is ${post.slug}.json inside posts/, paste the copied JSON, then review and commit. If the file already exists, stop and choose another URL name.`;
      } catch (error) { prepared = null; showError(error); }
      finally { setBusy(false); }
    }, 'pd-primary');
    const openGitHubButton = button('Open GitHub editor', () => {
      if (!prepared) return;
      if (Date.now() - prepared.at > 300000) {
        prepared = null;
        openGitHubButton.disabled = true;
        onStatus('The last version check is over five minutes old. Check & copy again before opening GitHub.');
        return;
      }
      window.open(editorURL(prepared.exists), '_blank', 'noopener,noreferrer');
      onStatus(copied ? 'Continue in the GitHub tab: paste, review, and commit. Nothing has been published by this page.' : 'Continue in the GitHub tab with the JSON you copied. Nothing has been published by this page.');
      handoffButton.hidden = false;
    });
    openGitHubButton.disabled = true;
    controls.push(prepareButton);
    const webInstructions = element('p', 'Only an account with permission to write to this repository can publish directly.', 'pd-small');
    webActions.append(prepareButton, openGitHubButton);
    webSection.append(webActions, webInstructions);
    inner.append(webSection);

    const tokenSection = element('details', null, 'pd-section');
    tokenSection.append(element('summary', accessToken ? 'Publish directly — authorization ready for this tab' : 'Publish directly with a fine-grained token'));
    tokenSection.open = Boolean(accessToken);
    tokenSection.append(element('p', 'For repeated publishing, authorize this tab with a repository-specific token. It stays in memory until you reload, close the tab, or forget it. It is sent only to GitHub’s API.', 'pd-small'));
    const setup = element('p', null, 'pd-small');
    setup.append(link('Create a fine-grained token on GitHub', tokenSetupURL()), document.createTextNode(`. Select “Only select repositories” → adrian-chu.github.io, with “Contents: Read and write”. No other write permission is needed.`));
    tokenSection.append(setup);
    const tokenLabel = element('label', 'Fine-grained token');
    const tokenInput = element('input');
    tokenInput.type = 'password';
    tokenInput.autocomplete = 'off';
    tokenInput.spellcheck = false;
    tokenInput.placeholder = accessToken ? 'Already authorized in this tab' : 'github_pat_…';
    tokenInput.setAttribute('aria-label', 'Fine-grained GitHub token');
    tokenInput.setAttribute('data-lpignore', 'true');
    tokenLabel.append(tokenInput);
    const scopeLabel = element('label', null, 'pd-check');
    const scopeCheck = element('input');
    scopeCheck.type = 'checkbox';
    scopeCheck.checked = Boolean(accessToken);
    scopeLabel.append(scopeCheck, element('span', 'This token is limited to adrian-chu.github.io with Contents read/write permission.'));
    const tokenActions = element('div', null, 'pd-actions');
    const publishButton = button(`Commit reviewed ${type.name}`, async () => {
      if (!scopeCheck.checked) { showError(new PublishError('authorization', 'Limit the token to this repository and confirm its permissions first.')); return; }
      const candidate = tokenInput.value.trim() || accessToken;
      if (!candidate) { tokenInput.focus(); showError(new PublishError('authorization', 'Enter your fine-grained token, or use the GitHub editor option above.')); return; }
      setBusy(true);
      try {
        const result = await commitDocument(post, type, { token: candidate, base, onStatus });
        accessToken = candidate;
        tokenInput.value = '';
        committedResult = result;
        setBusy(false);
        done(result);
      } catch (error) {
        if (error.code === 'authorization') accessToken = '';
        tokenInput.value = '';
        showError(error);
        setBusy(false);
      }
    }, 'pd-primary');
    const forgetButton = button('Forget token', () => {
      forgetPublishAuthorization();
      tokenInput.value = '';
      tokenInput.placeholder = 'github_pat_…';
      scopeCheck.checked = false;
      onStatus('Authorization removed from this tab. Your drafts are unchanged.');
    });
    controls.push(publishButton, forgetButton, tokenInput, scopeCheck);
    tokenActions.append(publishButton, forgetButton);
    tokenSection.append(tokenLabel, scopeLabel, tokenActions);
    inner.append(tokenSection, status);
    const footer = element('div', null, 'pd-actions');
    const handoffButton = button('Return to drafting', () => done({ status: 'handoff', slug: post.slug, fileUrl: editorURL(prepared?.exists), url: type.url(post) }));
    handoffButton.hidden = true;
    const cancelButton = button('Cancel', () => done(committedResult || { status: 'cancelled', slug: post.slug }), 'pd-close');
    controls.push(cancelButton, handoffButton);
    footer.append(handoffButton, cancelButton);
    inner.append(footer);
    dialog.addEventListener('cancel', event => { event.preventDefault(); done({ status: 'cancelled', slug: post.slug }); });
    document.body.append(dialog);
    dialog.showModal();
    prepareButton.focus();
  });
}
