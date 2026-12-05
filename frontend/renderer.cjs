/* One renderer is used at build time and in the sandboxed author preview. */
const MarkdownIt = require('markdown-it');
const katex = require('katex');
const { addFontSizes } = require('./font-size.cjs');

const MAX_BODY = 300000; // UTF-8 bytes, shared with the publishing validator.
const ID = '[A-Za-z][A-Za-z0-9_.:-]{0,127}';
const ANCHOR = new RegExp(`^<span id="(${ID})"></span>`);
const HEADING_ID = new RegExp(`\\s+\\{#(${ID})\\}\\s*$`);
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function isEscaped(source, index) {
  let count = 0;
  while (index > 0 && source[--index] === '\\') count++;
  return count % 2 === 1;
}

function closingAt(source, close, start) {
  for (let i = start; i < source.length; i++) {
    if (!source.startsWith(close, i) || isEscaped(source, i)) continue;
    if (close === '$' && (source[i + 1] === '$' || source[i - 1] === '$' || /\s/.test(source[i - 1] || ''))) continue;
    return i;
  }
  return -1;
}

function mathOptions(env, displayMode) {
  return {
    displayMode, output: 'htmlAndMathml', throwOnError: true, trust: false,
    strict: 'error', maxExpand: 1000, maxSize: 40,
    macros: env.mathMacros || (env.mathMacros = Object.create(null))
  };
}

function renderMath(token, env) {
  env.equationCount = (env.equationCount || 0) + 1;
  if (env.equationCount > 1200) throw new Error('Use at most 1,200 equations in a post.');
  if (!token.content.trim()) throw new Error('An equation is empty.');
  if (token.content.length > 20000) throw new Error('An equation exceeds 20,000 characters.');
  if (/\\(?:href|url|includegraphics|html\w*)\b/.test(token.content)) {
    throw new Error(`Equation ${env.equationCount}: HTML, links and external resources are not allowed inside math. Use a Markdown link outside the equation.`);
  }
  try {
    return katex.renderToString(token.content, mathOptions(env, token.type === 'math_block' || token.meta?.display));
  } catch (error) {
    const where = token.map ? ` on line ${token.map[0] + 1}` : '';
    throw new Error(`Equation ${env.equationCount}${where}: ${error.message || error}`);
  }
}

function addMath(md) {
  md.inline.ruler.before('escape', 'math_inline', (state, silent) => {
    const start = state.pos;
    const source = state.src;
    let open, close, display = false;
    if (source.startsWith('$$', start)) { open = '$$'; close = '$$'; display = true; }
    else if (source[start] === '$' && !/\s/.test(source[start + 1] || ' ')) { open = '$'; close = '$'; }
    else if (source.startsWith('\\(', start)) { open = '\\('; close = '\\)'; }
    else if (source.startsWith('\\[', start)) { open = '\\['; close = '\\]'; display = true; }
    else return false;
    const end = closingAt(source, close, start + open.length);
    if (end < 0) {
      // A bare dollar amount is prose. An unmistakable math opener is an error.
      if (open === '$' && /\d/.test(source[start + 1] || '')) return false;
      if (!silent) throw new Error(`An equation beginning with ${open} is missing its closing ${close}. Use \\$ for a literal dollar sign.`);
      return false;
    }
    if (!silent) {
      const token = state.push('math_inline', 'math', 0);
      token.content = source.slice(start + open.length, end);
      token.meta = { display };
    }
    state.pos = end + close.length;
    return true;
  });
  md.block.ruler.before('fence', 'math_block', (state, startLine, endLine, silent) => {
    if (state.sCount[startLine] - state.blkIndent >= 4) return false;
    const start = state.bMarks[startLine] + state.tShift[startLine];
    const first = state.src.slice(start, state.eMarks[startLine]);
    const open = first.startsWith('$$') ? '$$' : first.startsWith('\\[') ? '\\[' : null;
    if (!open) return false;
    const close = open === '$$' ? '$$' : '\\]';
    let line = startLine;
    const lines = [first.slice(open.length)];
    let end = closingAt(lines[0], close, 0);
    while (end < 0 && line + 1 < endLine) {
      line++;
      lines.push(state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]));
      end = closingAt(lines.at(-1), close, 0);
    }
    if (end < 0) {
      if (!silent) throw new Error(`Display equation on line ${startLine + 1} is missing its closing ${close}.`);
      return false;
    }
    if (lines.at(-1).slice(end + close.length).trim()) return false;
    if (silent) return true;
    const token = state.push('math_block', 'div', 0);
    token.block = true;
    lines[lines.length - 1] = lines.at(-1).slice(0, end);
    token.content = lines.join('\n').trim();
    token.map = [startLine, line + 1];
    state.line = line + 1;
    return true;
  }, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
  md.renderer.rules.math_inline = (tokens, index, _options, env) => {
    const token = tokens[index];
    return `<span class="${token.meta?.display ? 'math-display math-inline-display' : 'math-inline'}">${renderMath(token, env)}</span>`;
  };
  md.renderer.rules.math_block = (tokens, index, _options, env) => {
    const token = tokens[index];
    return `<div class="math-display" data-source-line="${token.map[0]}">${renderMath(token, env)}</div>\n`;
  };
}

function registerAnchor(env, id) {
  const ids = env.ids || (env.ids = new Set());
  if (ids.has(id)) throw new Error(`The anchor "${id}" is used more than once.`);
  ids.add(id);
}

function addAnchors(md) {
  md.inline.ruler.before('html_inline', 'safe_anchor', (state, silent) => {
    const match = state.src.slice(state.pos).match(ANCHOR);
    if (!match) return false;
    if (!silent) {
      registerAnchor(state.env, match[1]);
      const token = state.push('safe_anchor', 'span', 0);
      token.content = match[1];
    }
    state.pos += match[0].length;
    return true;
  });
  md.renderer.rules.safe_anchor = (tokens, index) => `<span id="${escapeHtml(tokens[index].content)}" class="fragment-anchor"></span>`;
  md.core.ruler.after('inline', 'heading_ids_and_source_lines', state => {
    const ids = state.env.ids || (state.env.ids = new Set());
    state.env.headings = [];
    state.tokens.forEach((token, index) => {
      if (token.map && (token.nesting === 1 || token.type === 'hr')) token.attrSet('data-source-line', String(token.map[0]));
      if (token.type !== 'heading_open') return;
      const inline = state.tokens[index + 1];
      const explicit = inline.content.match(HEADING_ID);
      if (explicit) {
        inline.content = inline.content.slice(0, explicit.index);
        const last = inline.children.at(-1);
        if (last?.type === 'text') last.content = last.content.replace(HEADING_ID, '');
      }
      const title = (inline.children || []).map(child => ['text', 'code_inline', 'math_inline'].includes(child.type) ? child.content : '').join('');
      const base = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/\\[a-z]+/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-') || 'section';
      let id = explicit ? explicit[1] : base;
      if (explicit) registerAnchor(state.env, id);
      else {
        let suffix = 2;
        while (ids.has(id)) id = `${base}-${suffix++}`;
        ids.add(id);
      }
      token.attrSet('id', id);
      state.env.headings.push({ id, title, level: Number(token.tag.slice(1)) });
    });
  });
}

function createMarkdown() {
  const md = new MarkdownIt({ html: false, linkify: false, typographer: false, breaks: false, maxNesting: 50 });
  const originalValidate = md.validateLink;
  md.validateLink = url => originalValidate(url) && !/^(?:data|file|blob):/i.test(url.trim()) && (!/^[a-z][a-z0-9+.-]*:/i.test(url) || /^(https?|mailto):/i.test(url));
  addMath(md);
  addAnchors(md);
  addFontSizes(md);
  const defaultTableOpen = md.renderer.rules.table_open || ((tokens, index, options, _env, self) => self.renderToken(tokens, index, options));
  md.renderer.rules.table_open = (...args) => `<div class="table-scroll" role="region" aria-label="Scrollable table" tabindex="0">${defaultTableOpen(...args)}`;
  md.renderer.rules.table_close = () => '</table></div>\n';
  for (const name of ['fence', 'code_block']) {
    const original = md.renderer.rules[name];
    md.renderer.rules[name] = (tokens, index, ...args) => original(tokens, index, ...args).replace('<pre>', `<pre data-source-line="${tokens[index].map?.[0] || 0}">`);
  }
  return md;
}

function renderInlineLabel(value = '') {
  if (typeof value !== 'string') throw new Error('Titles and summaries must be text.');
  if (value.length > 10000) throw new Error('The title or summary is too long.');
  const env = { mathMacros: Object.create(null), equationCount: 0 };
  let result = '', text = '';
  const flush = () => { result += escapeHtml(text.replace(/\\\$/g, '$')); text = ''; };
  for (let index = 0; index < value.length;) {
    if (isEscaped(value, index)) { text += value[index++]; continue; }
    if (value.startsWith('$$', index) || value.startsWith('\\[', index)) throw new Error('Use inline $...$ mathematics in titles and summaries.');
    const open = value.startsWith('\\(', index) ? '\\(' : value[index] === '$' && !/\s/.test(value[index + 1] || ' ') ? '$' : null;
    if (!open) { text += value[index++]; continue; }
    const close = open === '$' ? '$' : '\\)';
    const end = closingAt(value, close, index + open.length);
    if (end < 0) {
      if (open === '$' && /\d/.test(value[index + 1] || '')) { text += value[index++]; continue; }
      throw new Error(`A title or summary equation is missing its closing ${close}.`);
    }
    flush();
    result += `<span class="math-inline">${renderMath({ type: 'math_inline', content: value.slice(index + open.length, end) }, env)}</span>`;
    index = end + close.length;
  }
  flush();
  return result;
}

function renderPost(post) {
  if (!post || typeof post.body !== 'string') throw new Error('A post must contain a Markdown body.');
  if (new TextEncoder().encode(post.body).length > MAX_BODY) throw new Error('The post exceeds 300,000 UTF-8 bytes. Split it into parts.');
  const env = { mathMacros: Object.create(null), equationCount: 0, ids: new Set() };
  const html = createMarkdown().render(post.body.replace(/\r\n?/g, '\n'), env);
  return { html, titleHtml: renderInlineLabel(post.title || ''), summaryHtml: renderInlineLabel(post.summary || ''), equationCount: env.equationCount, headings: env.headings || [] };
}

module.exports = { renderPost, renderInlineLabel, createMarkdown, escapeHtml, MAX_BODY };
