const { renderPost, renderInlineLabel } = require('./renderer.cjs');

// Build and sandboxed Studio preview display the same published-post rows.
// Slugs are validated before being interpolated. Labels use the inline math renderer.
function renderHome(home, posts = []) {
  const result = renderPost(home);
  const entriesHtml = posts.map(post => {
    if (typeof post.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug)) {
      throw new Error('Invalid post address in the published list.');
    }
    const title = renderInlineLabel(post.title);
    const summary = renderInlineLabel(post.summary).trim();
    return `<li class="notebook-entry"><a href="/${post.slug}/"><span>${title}</span>
<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>${summary ? `<p>${summary}</p>` : ''}</li>`;
  }).join('');
  return { ...result, entriesHtml };
}
module.exports = { renderHome };
