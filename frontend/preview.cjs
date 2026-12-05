const { renderHome } = require('./home.cjs');
const { renderPost } = require('./renderer.cjs');
const title = document.getElementById('preview-title');
const summary = document.getElementById('preview-summary');
const content = document.getElementById('preview-content');
const notice = document.getElementById('preview-notice');
const reader = document.querySelector('.notebook-reader');
const intro = title.closest('header');
const posts = document.getElementById('preview-posts');
const postList = posts.querySelector('ul');
posts.addEventListener('click', event => {
  if (event.target.closest('a')) event.preventDefault();
});
let revision = null;
let editable = true;
let heightFrame = 0;
let lastHeight = null;
let lastHeightRevision = null;
const send = payload => window.parent.postMessage(payload, '*');
function reportHeight() {
  cancelAnimationFrame(heightFrame);
  heightFrame = requestAnimationFrame(() => {
    // Root/document heights include the iframe viewport and create resize loops.
    const height = Math.max(24, Math.ceil(reader.getBoundingClientRect().bottom + window.scrollY + (parseFloat(getComputedStyle(document.body).paddingBottom) || 0)));
    if (height === lastHeight && revision === lastHeightRevision) return;
    lastHeight = height;
    lastHeightRevision = revision;
    send({ type: 'blog-preview-height', revision, height });
  });
}
function focusSource(element) {
  if (!editable) return;
  const block = element.closest('[data-source-line]');
  if (block && content.contains(block)) send({ type: 'blog-preview-focus', revision, line: Number(block.dataset.sourceLine) });
}
content.addEventListener('click', event => {
  if (event.target.closest('a')) event.preventDefault();
  focusSource(event.target);
});
content.addEventListener('keydown', event => {
  if (editable && (event.key === 'Enter' || event.key === ' ') && event.target.matches('[data-source-line]')) {
    event.preventDefault(); focusSource(event.target);
  }
});
window.addEventListener('message', event => {
  if (event.source !== window.parent || event.data?.type !== 'blog-preview') return;
  const incoming = event.data;
  const post = incoming.post;
  if (!post || typeof post.body !== 'string') return;
  revision = incoming.revision ?? null;
  editable = incoming.editable !== false;
  try {
    const isHome = incoming.kind === 'home';
    const result = isHome ? renderHome(post, incoming.posts || []) : renderPost(post);
    reader.className = isHome ? 'notebook-index' : 'notebook-reader';
    intro.className = isHome ? 'notebook-intro' : 'notebook-post-intro';
    content.classList.toggle('notebook-home-body', isHome);
    content.classList.toggle('post-content', !isHome);
    content.hidden = isHome && !result.html;
    postList.innerHTML = isHome ? result.entriesHtml : '';
    posts.hidden = !isHome;
    title.innerHTML = result.titleHtml;
    summary.innerHTML = result.summaryHtml;
    summary.hidden = !summary.textContent;
    content.innerHTML = result.html;
    for (const block of content.querySelectorAll('p[data-source-line],h1[data-source-line],h2[data-source-line],h3[data-source-line],pre[data-source-line],.math-display[data-source-line]')) {
      if (editable) { block.tabIndex = 0; block.title = 'Click to edit this paragraph'; }
    }
    notice.hidden = true;
    send({ type: 'blog-preview-rendered', revision, ok: true, equationCount: result.equationCount });
    reportHeight();
    document.fonts.ready.then(reportHeight);
  } catch (error) {
    editable = false; // The visible article is the last valid render, not this source revision.
    notice.textContent = error.message || String(error);
    notice.hidden = false;
    send({ type: 'blog-preview-error', revision, message: notice.textContent });
    reportHeight();
  }
});
new ResizeObserver(reportHeight).observe(reader);
window.addEventListener('resize', reportHeight);
send({ type: 'blog-preview-ready' });
reportHeight();
