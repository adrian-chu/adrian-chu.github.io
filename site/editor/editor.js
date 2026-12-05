const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'mathBlogDrafts:v1';
const MAX_BYTES = 300000;
const MAX_DRAFTS = 80;
const RESERVED = new Set(['editor', 'preview', 'assets', 'post-data', 'posts', 'home-page', 'the-p-widths-database', 'enumerative-differential-geometry', 'blog-index']);
const baseURL = new URL('../', location.href);
let publishedPosts = [];
let drafts = [];
let current = null;
let loading = true;
let publishing = false;
let saveTimer;
let previewTimer;
let previewTimeout;
let previewReady = false;
let previewRevision = 0;
let acknowledgedRevision = -1;
let previewError = null;
let mode = 'write';
let previewWidth = 1024;
let previewPreset = 'fit';
let previewHeight = 700;
let undoStack = [];
let redoStack = [];
let lastTypingTime = 0;
let lastSelection = { start: 0, end: 0 };
let insertKind = 'link';
let insertSelection = { start: 0, end: 0 };
let navigationRevision = 0;
let publishModule = null;
const publishModulePromise = import('./publish.js').then((module) => { publishModule = module; return module; }).catch(() => null);

function notice(text, kind = 'info', link) {
  const element = $('global-notice');
  element.replaceChildren(document.createTextNode(text));
  element.dataset.kind = kind;
  if (link) {
    const anchor = document.createElement('a');
    anchor.href = link.url;
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    anchor.textContent = link.label;
    element.append(document.createTextNode(' '), anchor);
  }
  element.hidden = !text;
}

function saveState(text, state = 'saved') {
  $('save-state').textContent = text;
  $('save-dot').className = `save-dot ${state === 'saved' ? '' : state}`;
}

function readStoredDrafts() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return [];
  const data = JSON.parse(stored);
  if (!data || data.version !== 1 || !Array.isArray(data.drafts) || data.drafts.some((draft) => !draft || typeof draft.id !== 'string' || typeof draft.body !== 'string' || typeof draft.title !== 'string')) {
    throw new Error('Saved drafts are not in a recognized format. They have been left unchanged.');
  }
  return data.drafts;
}

const isHome = (draft = current) => draft?.kind === 'home';
const HOME_DRAFT_ID = 'site-home';
const validHome = (page) => page && ['title', 'summary', 'body'].every(key => typeof page[key] === 'string');
function homeFields(page) { return { title: page.title, summary: page.summary || '', body: page.body }; }

function postObject(draft = current) {
  if (isHome(draft)) return homeFields(draft);
  return { slug: draft.slug, title: draft.title, summary: draft.summary || '', body: draft.body };
}

function samePost(first, second) {
  return !!first && !!second && ['slug', 'title', 'summary', 'body'].every((key) => String(first[key] || '') === String(second[key] || ''));
}

function makeDraft(post = {}, extra = {}) {
  return { id: crypto.randomUUID(), slug: post.slug || '', title: post.title || '', summary: post.summary || '', body: post.body || '', isNew: true, baseSha: null, basePost: null, slugManual: !!post.slug, touched: false, updatedAt: Date.now(), ...extra };
}

function slugify(value) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-+$/g, '');
}

function collectFields() {
  if (!current) return;
  current.title = $('post-title').value;
  current.summary = $('post-summary').value;
  current.body = $('body').value;
  if (current.isNew) current.slug = $('post-slug').value;
}

function persistDraft() {
  clearTimeout(saveTimer);
  if (!current) return false;
  collectFields();
  if (!current.touched && !drafts.some((draft) => draft.id === current.id)) {
    // Opening or switching past a pristine document should not create a draft.
    return true;
  }
  const snapshot = structuredClone(current);
  snapshot.updatedAt = Date.now();
  current.updatedAt = snapshot.updatedAt;
  // Merge the freshest list so saving one document does not discard other drafts.
  try {
    const existing = readStoredDrafts();
    const index = existing.findIndex((draft) => draft.id === snapshot.id);
    if (index < 0) {
      if (existing.length >= MAX_DRAFTS) throw new Error('The local draft limit has been reached. Export this draft to keep a copy.');
      existing.unshift(snapshot);
    } else existing[index] = snapshot;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, drafts: existing }));
    drafts = existing;
    saveState('Saved on this device');
    $('draft-updated').textContent = 'Saved just now';
    renderPostList();
    updateDraftBadge();
    return true;
  } catch (error) {
    const index = drafts.findIndex((draft) => draft.id === snapshot.id);
    if (index < 0) drafts.unshift(snapshot); else drafts[index] = snapshot;
    saveState('Could not save locally', 'error');
    notice(`${error.message} Use Export draft to save your current writing.`, 'error');
    return false;
  }
}

function changed({ updateSlug = false } = {}) {
  if (!current) return;
  if (updateSlug && current.isNew && !current.slugManual) $('post-slug').value = slugify($('post-title').value);
  collectFields();
  current.touched = true;
  saveState('Saving…', 'unsaved');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persistDraft, 450);
  updateDraftBadge();
  updateMetadata();
  queuePreview();
}

function updateDraftBadge() {
  if (!current) return;
  const hasChanges = current.isNew || !samePost(postObject(), current.basePost);
  $('local-changes').textContent = current.deploymentPending && !hasChanges ? 'Publication processing' : hasChanges ? 'Local draft' : 'Published';
  $('post-kind').textContent = isHome() ? 'HOME PAGE' : current.isNew ? 'NEW POST' : 'EDIT POST';
}

function updateMetadata() {
  if (!current) return;
  $('slug-preview').textContent = current.slug || 'your-post';
  const words = current.body.trim() ? current.body.trim().split(/\s+/u).length : 0;
  $('word-count').textContent = `${words.toLocaleString()} ${words === 1 ? 'word' : 'words'}`;
  $('post-slug').disabled = !current.isNew || publishing;
  $('slug-help').textContent = current.isNew ? 'This becomes the link to your post. Use lowercase letters, numbers, and hyphens.' : 'This post already has a public address, so its address stays the same.';
  $('version-history').hidden = current.isNew;
  if (!current.isNew) $('version-history').href = `https://github.com/adrian-chu/adrian-chu.github.io/commits/main/posts/${encodeURIComponent(current.slug)}.json`;
}

function changeAddress() {
  const url = new URL(location.href);
  url.search = '';
  if (isHome()) url.searchParams.set('page', 'home');
  else if (current.isNew) url.searchParams.set('draft', current.id);
  else url.searchParams.set('post', current.slug);
  history.replaceState({}, '', url);
}

function showDraft(draft) {
  current = structuredClone(draft);
  const home = isHome();
  $('editor-layout').classList.toggle('home-edit', home);
  $('home-help').hidden = !home;
  $('post-settings').hidden = home;
  $('title-label').textContent = home ? 'Home page title' : 'Post title';
  $('summary-label').textContent = home ? 'Home page subtitle' : 'Short description';
  $('body-label').textContent = home ? 'Introduction (optional)' : 'Post text and LaTeX';
  $('post-title').placeholder = home ? 'Give your home page a title' : 'Give your post a title';
  $('post-summary').placeholder = home ? 'Add a subtitle (optional)' : 'Add a short description (optional)';
  $('body').placeholder = home ? 'Add introductory text or LaTeX above your posts…' : 'Start writing…\n\nType $x^2$ for inline mathematics, or use the equation buttons above.';
  updatePreviewHint();
  $('post-title').value = current.title;
  $('post-summary').value = current.summary || '';
  $('post-slug').value = current.slug;
  $('body').value = current.body;
  refreshFontSize();
  undoStack = [];
  redoStack = [];
  lastTypingTime = 0;
  updateHistoryControls();
  updateMetadata();
  updateDraftBadge();
  changeAddress();
  saveState(drafts.some((item) => item.id === current.id) ? 'Saved on this device' : 'Ready to write');
  $('draft-updated').textContent = '';
  renderPostList();
  queuePreview();
  closeSidebar();
  if (!current.isNew && !isHome()) {
    const baseline = { slug: current.slug, sha: current.baseSha, post: structuredClone(current.basePost) };
    void publishModulePromise.then((module) => module?.recordPostBase(baseline.slug, { sha: baseline.sha, post: baseline.post })).catch((error) => notice(`This draft's original version could not be read: ${error.message} Export it before discarding or reopening it.`, 'error'));
  }
}

function postButton(item, localDraft) {
  const button = document.createElement('button');
  button.className = 'post-item';
  const active = localDraft ? current?.id === localDraft.id : !current?.isNew && current?.slug === item.slug;
  if (active) button.setAttribute('aria-current', 'page');
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 18 22');
  icon.setAttribute('aria-hidden', 'true');
  const iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  iconPath.setAttribute('d', 'M3 1h8l4 4v16H3zM11 1v5h4M6 10h6M6 14h6');
  icon.append(iconPath);
  const text = document.createElement('span');
  const title = document.createElement('span');
  title.className = 'post-item-title';
  title.textContent = localDraft?.title || item.title || 'Untitled post';
  const detail = document.createElement('small');
  detail.textContent = localDraft?.isNew ? 'Only on this device' : localDraft && !samePost(postObject(localDraft), localDraft.basePost) ? 'Local changes' : 'Published';
  text.append(title, detail);
  button.append(icon, text);
  button.addEventListener('click', () => localDraft ? chooseDraft(localDraft.id) : openPublished(item.slug));
  return button;
}

function renderPostList() {
  const container = $('post-list');
  container.replaceChildren();
  const query = $('post-search').value.toLowerCase().trim();
  const items = current && !drafts.some((draft) => draft.id === current.id) ? [current, ...drafts] : drafts;
  const homeDraft = isHome() ? current : drafts.find(draft => isHome(draft));
  $('home-detail').textContent = homeDraft && !samePost(postObject(homeDraft), homeDraft.basePost) ? 'Local changes' : 'Edit your blog homepage';
  if (isHome()) $('open-home').setAttribute('aria-current', 'page');
  else $('open-home').removeAttribute('aria-current');
  const postDrafts = items.filter(draft => !isHome(draft));
  const unpublished = postDrafts.filter((draft) => draft.isNew && (!query || `${draft.title} ${draft.slug}`.toLowerCase().includes(query))).sort((a, b) => b.updatedAt - a.updatedAt);
  const addGroup = (title, nodes) => {
    if (!nodes.length) return;
    const group = document.createElement('div'); group.className = 'post-group';
    const label = document.createElement('h3'); label.className = 'post-group-title'; label.textContent = title;
    group.append(label, ...nodes); container.append(group);
  };
  addGroup('Drafts', unpublished.map((draft) => postButton(draft, draft)));
  const entries = [...publishedPosts];
  for (const draft of postDrafts.filter((draft) => !draft.isNew)) if (!entries.some((item) => item.slug === draft.slug)) entries.unshift({ slug: draft.slug, title: draft.title });
  const filtered = entries.filter((item) => !query || `${item.title} ${item.slug}`.toLowerCase().includes(query));
  addGroup('Published', filtered.map((item) => postButton(item, postDrafts.find((draft) => !draft.isNew && draft.slug === item.slug))));
  if (!container.children.length) {
    const empty = document.createElement('p'); empty.className = 'sidebar-empty'; empty.textContent = query ? 'No matching posts.' : 'Your posts will appear here.'; container.append(empty);
  }
}

function chooseDraft(id) {
  if (publishing || loading) return;
  if (current && !persistDraft()) return;
  const draft = drafts.find((item) => item.id === id);
  if (!draft) return;
  notice('');
  showDraft(draft);
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`The published data could not be loaded (${response.status}).`);
  return response.json();
}

async function publishedHomeDraft() {
  const data = await fetchJson(new URL('home-data.json', baseURL));
  if (!validHome(data?.home) || !/^[a-f0-9]{40}$/i.test(data.sha || '')) throw new Error('Could not load the home page and its published version.');
  return makeDraft(data.home, { id: HOME_DRAFT_ID, kind: 'home', isNew: false, baseSha: data.sha, basePost: homeFields(data.home) });
}

async function openHome({ initial = false } = {}) {
  if ((!initial && loading) || publishing) return;
  if (current && !persistDraft()) return;
  const local = drafts.find(draft => isHome(draft));
  loading = true; updateControls(); saveState('Loading home page…', 'unsaved');
  try {
    const online = await publishedHomeDraft();
    const keepLocal = local && !samePost(postObject(local), local.basePost);
    // Keep the newly committed version while GitHub Pages is catching up.
    const pending = local?.deploymentPending && online.baseSha === local.publishedFromSha && online.baseSha !== local.baseSha;
    if (keepLocal || pending) {
      showDraft(local);
      notice(keepLocal && local.baseSha !== online.baseSha ? 'Your local draft was restored. The published home page has changed. Publishing will check for a conflict.' : pending ? 'Your last publication is still processing. The local version is open.' : 'Your local home page draft was restored.');
    } else {
      showDraft(online);
      notice('');
    }
  } catch (error) {
    if (local) { showDraft(local); notice(`The published home page could not be loaded. Your local draft is open. ${error.message}`, 'error'); }
    else { if (!current) showDraft(makeDraft()); notice(error.message, 'error'); }
  } finally { loading = false; updateControls(); }
}

async function openPublished(slug, { initial = false } = {}) {
  if ((!initial && loading) || publishing) return;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) { notice('That post address is not valid.', 'error'); return; }
  if (current && !persistDraft()) return;
  const ownNavigation = ++navigationRevision;
  loading = true; updateControls();
  saveState('Loading post…', 'unsaved');
  try {
    const post = await fetchJson(new URL(`post-data/${encodeURIComponent(slug)}.json`, baseURL));
    if (ownNavigation !== navigationRevision) return;
    if (!post || post.slug !== slug || typeof post.body !== 'string' || typeof post.title !== 'string') throw new Error('The published post data is incomplete.');
    const entry = publishedPosts.find((item) => item.slug === slug);
    const local = drafts.find((draft) => !draft.isNew && draft.slug === slug);
    const draft = local || makeDraft(post, { isNew: false, baseSha: entry?.sha, basePost: postObject(post), slugManual: true });
    showDraft(draft);
    if (local) notice(entry?.sha && local.baseSha && entry.sha !== local.baseSha ? 'Your local draft was restored. The published post has changed since this draft began; publishing will check for a conflict.' : 'Your local draft was restored. The published post stays unchanged until you publish.');
    else notice('');
  } catch (error) {
    const local = drafts.find((draft) => !draft.isNew && draft.slug === slug);
    if (local) { showDraft(local); notice(`Your local draft is available, but the published version could not be loaded. ${error.message}`, 'error'); }
    else { if (!current) showDraft(makeDraft()); notice(error.message, 'error'); }
  } finally { loading = false; updateControls(); }
}

function updateControls() {
  $('publish').disabled = loading || publishing || !current || !!previewError || acknowledgedRevision !== previewRevision;
  $('publish').textContent = publishing ? 'Publishing…' : 'Review & publish';
  for (const id of ['post-title', 'post-summary', 'body', 'open-home', 'new-post', 'import-draft', 'import-file', 'discard-draft', 'sections']) $(id).disabled = loading || publishing;
  $('post-slug').disabled = loading || publishing || !current?.isNew;
  $('font-size').disabled = loading || publishing;
  for (const button of document.querySelectorAll('[data-format]')) button.disabled = loading || publishing;
  updateHistoryControls();
}

function previewPost() {
  return { ...postObject(), title: current.title || (isHome() ? 'Untitled home page' : 'Untitled post') };
}

function sendPreview() {
  if (!current) return;
  $('preview-frame').contentWindow.postMessage({ type: 'blog-preview', revision: previewRevision, editable: mode === 'write', kind: isHome() ? 'home' : 'post', post: previewPost(), ...(isHome() ? { posts: publishedPosts } : {}) }, '*');
  clearTimeout(previewTimeout);
  const expected = previewRevision;
  previewTimeout = setTimeout(() => {
    if (acknowledgedRevision !== expected && previewRevision === expected) {
      $('preview-status').textContent = 'Preview unavailable';
      $('preview-error').hidden = false;
      $('preview-error').textContent = 'The preview did not finish loading. Your draft is saved locally; reload the page before publishing.';
    }
  }, 15000);
}

function queuePreview() {
  clearTimeout(previewTimer);
  previewRevision += 1;
  previewError = null;
  $('preview-error').hidden = true;
  $('preview-status').textContent = 'Updating…';
  updateControls();
  previewTimer = setTimeout(sendPreview, 220);
}

function sizePreview() {
  const available = Math.max(200, $('preview-stage').clientWidth - (matchMedia('(max-width:600px)').matches ? 24 : mode === 'preview' ? 56 : 44));
  if (previewPreset === 'fit') previewWidth = Math.floor(available);
  const scale = previewPreset === 'fit' ? 1 : Math.min(1, available / previewWidth);
  const height = Math.max(120, Math.min(200000, previewHeight));
  $('preview-frame').style.width = `${previewWidth}px`;
  $('preview-frame').style.height = `${height}px`;
  $('preview-frame').style.transform = `scale(${scale})`;
  $('preview-canvas').style.width = `${Math.ceil(previewWidth * scale)}px`;
  $('preview-canvas').style.height = `${Math.ceil(height * scale)}px`;
  const device = previewPreset === 'fit' ? 'Fit' : previewWidth === 390 ? 'Phone' : previewWidth === 768 ? 'Tablet' : 'Desktop';
  $('preview-dimensions').textContent = `${device} · ${previewWidth} px${scale < .99 ? ` · ${Math.round(scale * 100)}%` : ''}`;
  for (const button of document.querySelectorAll('[data-width]')) button.setAttribute('aria-pressed', String(button.dataset.width === String(previewPreset)));
}

function updatePreviewHint() {
  $('preview-hint').textContent = mode === 'write' ? 'Click a paragraph to edit it.' : `This is how readers will see your ${isHome() ? 'home page' : 'post'}.`;
}

function setMode(next) {
  mode = next;
  $('editor-layout').classList.toggle('reader-mode', mode === 'preview');
  $('mode-write').setAttribute('aria-pressed', String(mode === 'write'));
  $('mode-preview').setAttribute('aria-pressed', String(mode === 'preview'));
  updatePreviewHint();
  requestAnimationFrame(sizePreview);
  sendPreview();
}

window.addEventListener('message', (event) => {
  if (event.source !== $('preview-frame').contentWindow || !event.data || typeof event.data !== 'object') return;
  const data = event.data;
  if (data.type === 'blog-preview-ready') { previewReady = true; sendPreview(); return; }
  if (data.revision !== undefined && data.revision !== previewRevision) return;
  if (data.type === 'blog-preview-rendered') {
    clearTimeout(previewTimeout);
    acknowledgedRevision = previewRevision;
    previewError = null;
    $('preview-error').hidden = true;
    $('preview-status').textContent = 'Up to date';
    updateControls();
  } else if (data.type === 'blog-preview-height' && Number.isFinite(data.height) && data.height > 0) {
    if (previewHeight !== data.height) { previewHeight = data.height; sizePreview(); }
  } else if (data.type === 'blog-preview-error') {
    clearTimeout(previewTimeout);
    previewError = String(data.message || 'Check your mathematics and try again.');
    $('preview-error').textContent = previewError;
    $('preview-error').hidden = false;
    $('preview-status').textContent = 'Check your writing';
    updateControls();
  } else if (data.type === 'blog-preview-focus' && Number.isInteger(data.line) && data.line >= 0) {
    setMode('write');
    const lines = $('body').value.split('\n');
    const line = Math.min(data.line, lines.length - 1);
    const start = lines.slice(0, line).reduce((sum, text) => sum + text.length + 1, 0);
    $('body').focus();
    $('body').setSelectionRange(start, start + lines[line].length);
    const lineHeight = parseFloat(getComputedStyle($('body')).lineHeight) || 27;
    $('body').scrollTop = Math.max(0, line * lineHeight - $('body').clientHeight / 3);
  }
});

function snapshotBody() { return { body: $('body').value, start: $('body').selectionStart, end: $('body').selectionEnd }; }
function pushUndo(snapshot = snapshotBody()) {
  if (!undoStack.length || undoStack.at(-1).body !== snapshot.body) undoStack.push(snapshot);
  if (undoStack.length > 100) undoStack.shift();
  redoStack = [];
  lastTypingTime = 0;
  updateHistoryControls();
}
function updateHistoryControls() { $('undo').disabled = loading || publishing || !undoStack.length; $('redo').disabled = loading || publishing || !redoStack.length; }
function restoreHistory(from, to) {
  if (!from.length || publishing || loading) return;
  to.push(snapshotBody());
  const snapshot = from.pop();
  $('body').value = snapshot.body;
  $('body').focus(); $('body').setSelectionRange(snapshot.start, snapshot.end);
  lastTypingTime = 0; changed(); updateHistoryControls();
}
function replaceSelection(text, selectionStart, selectionEnd, range) {
  const field = $('body');
  const start = range?.start ?? field.selectionStart;
  const end = range?.end ?? field.selectionEnd;
  pushUndo();
  field.setRangeText(text, start, end, 'end');
  field.focus();
  field.setSelectionRange(start + (selectionStart ?? text.length), start + (selectionEnd ?? selectionStart ?? text.length));
  changed(); updateHistoryControls();
}
function surround(before, after = before, placeholder = 'text') {
  const selected = $('body').value.slice($('body').selectionStart, $('body').selectionEnd) || placeholder;
  replaceSelection(before + selected + after, before.length, before.length + selected.length);
}
function prefixLines(prefix) {
  const field = $('body');
  const start = field.value.lastIndexOf('\n', field.selectionStart - 1) + 1;
  const following = field.value.indexOf('\n', field.selectionEnd);
  const end = following < 0 ? field.value.length : following;
  const lines = field.value.slice(start, end).split('\n');
  const placeholder = prefix === '## ' ? 'Section heading' : prefix === '> ' ? 'Quoted text' : 'List item';
  const value = lines.map((line, index) => `${prefix === 'numbered' ? `${index + 1}. ` : prefix}${line || placeholder}`).join('\n');
  replaceSelection(value, 0, value.length, { start, end });
}
function openInsertDialog(kind) {
  insertKind = kind;
  insertSelection = { start: $('body').selectionStart, end: $('body').selectionEnd };
  $('insert-title').textContent = kind === 'image' ? 'Insert an image' : 'Insert a link';
  $('insert-description').textContent = kind === 'image' ? 'Use an image URL. Add a description for readers who cannot see the image.' : 'Add a destination and the text readers will see.';
  $('insert-label').textContent = kind === 'image' ? 'Image description' : 'Link text';
  $('insert-text').value = $('body').value.slice(insertSelection.start, insertSelection.end);
  $('insert-url').value = '';
  $('insert-error').hidden = true;
  $('insert-dialog').showModal();
  $('insert-text').focus();
}
function format(kind) {
  if (loading || publishing) return;
  if (kind === 'bold') surround('**');
  else if (kind === 'italic') surround('*');
  else if (kind === 'inline-math') surround('$', '$', 'x^2');
  else if (kind === 'display-math') surround('\n\n$$\n', '\n$$\n\n', '\\operatorname{Ric}(g) = \\lambda g');
  else if (kind === 'heading') prefixLines('## ');
  else if (kind === 'bullet') prefixLines('- ');
  else if (kind === 'numbered') prefixLines('numbered');
  else if (kind === 'quote') prefixLines('> ');
  else if (kind === 'divider') replaceSelection('\n\n---\n\n');
  else if (kind === 'link' || kind === 'image') openInsertDialog(kind);
}

function validatePost(post) {
  if (!post.title.trim() || post.title.length > 200) return { field: 'post-title', message: 'Add a title of no more than 200 characters.' };
  if (isHome()) {
    if (post.summary.length > 600) return { field: 'post-summary', message: 'Keep the subtitle within 600 characters.' };
    if (new TextEncoder().encode(post.body).length > MAX_BYTES) return { field: 'body', message: 'Keep the introduction within 300 KB.' };
    return null;
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) || post.slug.length > 80 || RESERVED.has(post.slug)) return { field: 'post-slug', message: 'Choose a post address with lowercase letters, numbers, and single hyphens, up to 80 characters. This address must not be reserved.' };
  if (post.summary.length > 600) return { field: 'post-summary', message: 'Keep the short description within 600 characters.' };
  if (!post.body.trim()) return { field: 'body', message: 'Write some text before publishing.' };
  if (new TextEncoder().encode(post.body).length > MAX_BYTES) return { field: 'body', message: 'This post is larger than 300 KB. Split it into shorter posts before publishing.' };
  if (current.isNew && publishedPosts.some((item) => item.slug === post.slug)) return { field: 'post-slug', message: 'That address is already used by a published post. Choose another address, or open that post from the sidebar to edit it.' };
  return null;
}

async function reviewAndPublish() {
  if (!current || loading || publishing) return;
  collectFields();
  const post = postObject();
  const error = validatePost(post);
  if (error) {
    notice(error.message, 'error');
    if (error.field === 'post-slug') $('post-settings').open = true;
    setMode('write'); $(error.field).focus(); return;
  }
  if (previewError || acknowledgedRevision !== previewRevision) { notice('Let the preview finish and correct any equation errors before publishing.', 'error'); return; }
  persistDraft();
  publishing = true; updateControls();
  try {
    const module = await publishModulePromise;
    const publish = isHome() ? module?.publishHome : module?.publishPost;
    if (!publish) throw new Error('Publishing could not load. Reload to try again.');
    const result = await publish(post, { baseSha: current.isNew ? null : current.baseSha, basePost: current.basePost, onStatus: (message) => notice(typeof message === 'string' ? message : message?.message || 'Preparing publication…') });
    if (result?.status === 'published') {
      current.isNew = false;
      current.basePost = structuredClone(post);
      if (isHome()) current.publishedFromSha = current.baseSha;
      current.baseSha = result.blobSha || result.sha || current.baseSha;
      current.deploymentPending = true;
      current.slugManual = true;
      if (!isHome()) {
        const entry = { slug: post.slug, title: post.title, summary: post.summary, url: result.url || `/${post.slug}/`, sha: current.baseSha };
        const index = publishedPosts.findIndex((item) => item.slug === post.slug);
        if (index < 0) publishedPosts.unshift(entry); else publishedPosts[index] = entry;
      }
      persistDraft(); changeAddress(); updateMetadata(); updateDraftBadge();
      notice('Your changes were saved for publication. The public site is still updating.', 'success', result.actionsUrl ? { label: 'Check publication status', url: result.actionsUrl } : undefined);
    } else if (result?.status === 'handoff') {
      notice(`Finish reviewing and saving the ${isHome() ? 'home page' : 'post'} in the GitHub tab. This local draft has been kept. Publication is not yet confirmed.`, 'info');
    } else if (result?.status === 'cancelled') notice('Publication cancelled. Your local draft is saved.');
  } catch (error) { notice(`Could not publish: ${error.message} Your local draft is still available.`, 'error'); }
  finally { publishing = false; updateControls(); }
}

function syncSidebarAccess() {
  const hidden = matchMedia('(max-width:850px)').matches && !$('sidebar').classList.contains('open');
  $('sidebar').inert = hidden;
  if (hidden) $('sidebar').setAttribute('aria-hidden', 'true');
  else $('sidebar').removeAttribute('aria-hidden');
}
function closeSidebar() { $('sidebar').classList.remove('open'); $('toggle-sidebar').setAttribute('aria-expanded', 'false'); syncSidebarAccess(); }

async function discardLocalDraft() {
  if (!current || publishing || loading) return;
  const previous = structuredClone(current);
  loading = true; updateControls();
  $('discard-confirm').disabled = true;
  $('discard-cancel').disabled = true;
  $('discard-error').hidden = true;
  clearTimeout(saveTimer);
  try {
    let replacement = makeDraft();
    if (isHome(previous)) {
      replacement = await publishedHomeDraft();
    } else if (!previous.isNew) {
      // Fetch a safe replacement before removing any local writing.
      const [index, post] = await Promise.all([
        fetchJson(new URL('blog-index.json', baseURL)),
        fetchJson(new URL(`post-data/${encodeURIComponent(previous.slug)}.json`, baseURL))
      ]);
      if (!Array.isArray(index) || post?.slug !== previous.slug || typeof post.body !== 'string' || typeof post.title !== 'string') throw new Error('The latest published post could not be loaded. Your local draft has been kept.');
      const entry = index.find((item) => item.slug === previous.slug);
      if (!entry?.sha) throw new Error('The latest published version is unavailable. Your local draft has been kept.');
      replacement = makeDraft(post, { isNew: false, baseSha: entry.sha, basePost: postObject(post), slugManual: true });
      publishedPosts = index;
    }
    const latest = readStoredDrafts();
    const remaining = latest.filter((draft) => draft.id !== previous.id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, drafts: remaining }));
    drafts = remaining;
    $('discard-dialog').close();
    showDraft(replacement);
    notice(previous.isNew ? 'The local draft was discarded. You have a clean new post.' : 'The local draft was discarded and the latest published version was reopened.');
  } catch (error) {
    $('discard-error').textContent = error.message;
    $('discard-error').hidden = false;
  } finally {
    loading = false; updateControls();
    $('discard-confirm').disabled = false;
    $('discard-cancel').disabled = false;
  }
}

function focusBodyOffset(offset) {
  setMode('write');
  const field = $('body');
  const safeOffset = Math.max(0, Math.min(field.value.length, Number(offset) || 0));
  field.focus(); field.setSelectionRange(safeOffset, safeOffset);
  const line = field.value.slice(0, safeOffset).split('\n').length - 1;
  field.scrollTop = Math.max(0, line * (parseFloat(getComputedStyle(field).lineHeight) || 27) - field.clientHeight / 3);
}

$('post-title').addEventListener('input', () => changed({ updateSlug: true }));
$('post-summary').addEventListener('input', () => changed());
$('post-slug').addEventListener('input', () => { current.slugManual = true; changed(); });
$('body').addEventListener('input', () => {
  const now = Date.now();
  if (now - lastTypingTime > 700) pushUndo({ body: current.body, start: lastSelection.start, end: lastSelection.end });
  lastTypingTime = now;
  redoStack = []; changed(); updateHistoryControls();
});
$('body').addEventListener('select', () => { lastSelection = { start: $('body').selectionStart, end: $('body').selectionEnd }; });
$('body').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing) {
    if (!current || loading || publishing) return;
    event.preventDefault();
    replaceSelection('  \n');
    return;
  }
  if (event.ctrlKey || event.metaKey) {
    const key = event.key.toLowerCase();
    if (key === 'z') { event.preventDefault(); restoreHistory(event.shiftKey ? redoStack : undoStack, event.shiftKey ? undoStack : redoStack); }
    else if (key === 'y') { event.preventDefault(); restoreHistory(redoStack, undoStack); }
    else if (['b', 'i', 'k'].includes(key)) { event.preventDefault(); format({ b: 'bold', i: 'italic', k: 'link' }[key]); }
  }
});
for (const button of document.querySelectorAll('[data-format]')) {
  button.addEventListener('pointerdown', (event) => event.preventDefault());
  button.addEventListener('click', () => format(button.dataset.format));
}
$('undo').addEventListener('click', () => restoreHistory(undoStack, redoStack));
$('redo').addEventListener('click', () => restoreHistory(redoStack, undoStack));
$('post-search').addEventListener('input', renderPostList);
$('open-home').addEventListener('click', async () => { await openHome(); if (isHome()) { setMode('write'); $('post-title').focus(); } });
$('new-post').addEventListener('click', () => { if (current && !persistDraft()) return; notice(''); showDraft(makeDraft()); setMode('write'); $('post-title').focus(); });
$('publish').addEventListener('click', reviewAndPublish);
$('discard-draft').addEventListener('click', () => {
  if (!current || publishing || loading) return;
  $('discard-description').textContent = current.isNew ? 'This removes this draft saved on this device and opens a clean new post. Export it first if you want to keep a copy.' : 'This removes your local changes and reopens the latest published version. The public site stays unchanged. Export your draft first if you want to keep a copy.';
  $('discard-error').hidden = true;
  $('discard-dialog').showModal();
});
$('discard-cancel').addEventListener('click', () => $('discard-dialog').close());
$('discard-dialog').addEventListener('cancel', (event) => { if (loading) event.preventDefault(); });
$('discard-confirm').addEventListener('click', discardLocalDraft);
$('sections').addEventListener('click', async () => {
  if (!current || publishing || loading) return;
  try {
    const { openOutline } = await import('./outline.js');
    openOutline({ body: $('body').value, onChange: (body) => { pushUndo(); $('body').value = body; changed(); updateHistoryControls(); }, onJump: focusBodyOffset });
  } catch (error) { notice(`The section organizer could not open: ${error.message}`, 'error'); }
});
$('mode-write').addEventListener('click', () => setMode('write'));
$('mode-preview').addEventListener('click', () => setMode('preview'));
for (const button of document.querySelectorAll('[data-width]')) button.addEventListener('click', () => { previewPreset = button.dataset.width; if (previewPreset !== 'fit') previewWidth = Number(previewPreset); sizePreview(); });
$('toggle-sidebar').addEventListener('click', () => { const open = $('sidebar').classList.toggle('open'); $('toggle-sidebar').setAttribute('aria-expanded', String(open)); syncSidebarAccess(); });
matchMedia('(max-width:850px)').addEventListener('change', syncSidebarAccess);
syncSidebarAccess();
$('preview-frame').addEventListener('load', () => { previewReady = true; sendPreview(); });
new ResizeObserver(sizePreview).observe($('preview-stage'));
$('insert-cancel').addEventListener('click', () => $('insert-dialog').close());
$('insert-form').addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const url = new URL($('insert-url').value.trim());
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Use an https:// or http:// address.');
    const label = $('insert-text').value.replace(/[\[\]\\]/g, '\\$&').replace(/\r?\n/g, ' ');
    const destination = url.href.replace(/\(/g, '%28').replace(/\)/g, '%29');
    const value = `${insertKind === 'image' ? '\n\n!' : ''}[${label}](${destination})${insertKind === 'image' ? '\n\n' : ''}`;
    $('insert-dialog').close(); replaceSelection(value, undefined, undefined, insertSelection);
  } catch (error) { $('insert-error').textContent = error.message; $('insert-error').hidden = false; }
});
$('writing-help').addEventListener('click', () => $('help-dialog').showModal());
$('help-close').addEventListener('click', () => $('help-dialog').close());
$('export-draft').addEventListener('click', () => {
  if (!current) return;
  persistDraft();
  const data = { format: 'math-blog-draft', version: 1, ...(isHome() ? { kind: 'home' } : {}), post: postObject(), editing: current.isNew ? null : { baseSha: current.baseSha, basePost: current.basePost } };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = isHome() ? 'home-page-draft.json' : `${slugify(current.slug || current.title) || 'untitled-post'}.json`; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('import-draft').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async () => {
  const file = $('import-file').files[0]; $('import-file').value = ''; if (!file) return;
  try {
    if (file.size > 1000000) throw new Error('Choose a draft file smaller than 1 MB.');
    const data = JSON.parse(await file.text());
    const post = data?.format === 'math-blog-draft' && data.version === 1 ? data.post : data;
    if (data?.format === 'math-blog-draft' && data.version === 1 && data.kind === 'home') {
      if (!validHome(post) || post.title.length > 200 || post.summary.length > 600 || new TextEncoder().encode(post.body).length > MAX_BYTES ||
          !validHome(data.editing?.basePost) || !/^[a-f0-9]{40}$/i.test(data.editing?.baseSha || '')) throw new Error('This file does not contain a supported home page draft and base version.');
      if (current && !persistDraft()) return;
      const existing = drafts.find(draft => isHome(draft));
      if (existing && !samePost(postObject(existing), existing.basePost)) throw new Error('A local home page draft already exists. Export and discard it before importing another.');
      showDraft(makeDraft(post, { id: HOME_DRAFT_ID, kind: 'home', isNew: false, baseSha: data.editing.baseSha, basePost: homeFields(data.editing.basePost), touched: true }));
      persistDraft(); setMode('write'); notice('Imported your home page draft. Review and publish when ready.'); return;
    }
    if (!post || typeof post.title !== 'string' || typeof post.body !== 'string' || typeof post.slug !== 'string' || post.title.length > 200 || String(post.summary || '').length > 600 || new TextEncoder().encode(post.body).length > MAX_BYTES) throw new Error('This file does not contain a supported post draft.');
    const editing = data?.format === 'math-blog-draft' && data.version === 1 && data.editing;
    const canContinueEdit = editing && /^[0-9a-f]{40}$/i.test(editing.baseSha || '') && editing.basePost?.slug === post.slug && typeof editing.basePost?.title === 'string' && typeof editing.basePost?.body === 'string';
    if (canContinueEdit && drafts.some((draft) => !draft.isNew && draft.slug === post.slug)) throw new Error('A local draft for this published post already exists. Export and discard that draft before importing another version.');
    if (current && !persistDraft()) return;
    showDraft(makeDraft({ ...post, summary: typeof post.summary === 'string' ? post.summary : '' }, canContinueEdit ? { isNew: false, baseSha: editing.baseSha, basePost: editing.basePost, slugManual: true, touched: true } : { touched: true }));
    persistDraft(); setMode('write');
    notice(canContinueEdit ? 'Imported your edited draft with its original version. Publishing will check whether the online post has changed before replacing it.' : 'Imported as a new local draft. Choose an unused address before publishing; importing does not replace a published post.');
  } catch (error) { notice(`Import failed: ${error.message}`, 'error'); }
});
window.addEventListener('pagehide', () => { if (current) persistDraft(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && current) persistDraft(); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSidebar();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); persistDraft(); }
});

async function initialize() {
  try { drafts = readStoredDrafts(); } catch (error) { notice(error.message, 'error'); }
  try {
    const data = await fetchJson(new URL('blog-index.json', baseURL));
    publishedPosts = Array.isArray(data) ? data.filter((post) => post && typeof post.slug === 'string' && typeof post.title === 'string') : [];
  } catch (error) { notice(`Published posts could not be loaded. You can still write and save local drafts. ${error.message}`, 'error'); }
  const params = new URLSearchParams(location.search);
  if (params.get('page') === 'home') {
    await openHome({ initial: true });
  } else if (params.has('post')) {
    await openPublished(params.get('post'), { initial: true });
  } else {
    const local = params.has('draft') && drafts.find((draft) => draft.id === params.get('draft'));
    showDraft(local || makeDraft());
  }
  if (!current) showDraft(makeDraft());
  loading = false; updateControls(); sizePreview();
}
import { bindFontSize } from './font-size.js';
const refreshFontSize = bindFontSize({ field: $('body'), picker: $('font-size'), replaceSelection });
void initialize();
