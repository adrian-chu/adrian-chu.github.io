// Only these narrowly defined Markdown markers emit sizes. Arbitrary HTML and
// CSS remain disabled. The preview and static builder register the same plugin.
const sizeValue = raw => /^\d{1,2}$/.test(raw) && +raw >= 8 && +raw <= 72 ? +raw : 0;
function addFontSizes(md) {
  md.inline.ruler.before('link', 'font_size_marker', (state, silent) => {
    const start = state.pos;
    if (state.src.charCodeAt(start) !== 91) return false;
    let value = null, length = 0;
    if (state.src.startsWith('[/size]', start)) { length = 7; }
    else if (state.src.startsWith('[size=', start)) {
      const match = /^\[size=(\d{1,2})\]/.exec(state.src.slice(start, start + 9));
      if (!match || !(value = sizeValue(match[1]))) return false;
      length = match[0].length;
    } else return false;
    if (start + length > state.posMax) return false;
    if (!silent) {
      const tok = state.push('font_size_marker', '', 0);
      tok.content = state.src.slice(start, start + length); tok.meta = {value};
    }
    state.pos += length; return true;
  });
  md.block.ruler.before('fence', 'font_size_boundary', (state, line, _endLine, silent) => {
    if (state.sCount[line] - state.blkIndent >= 4) return false;
    const start = state.bMarks[line] + state.tShift[line];
    if (!state.src.startsWith(':::', start)) return false;
    const val = state.src.slice(start, state.eMarks[line]).trimEnd();
    const match = /^:::size (\d{1,2})$/.exec(val), value = match ? sizeValue(match[1]) : 0;
    if (!value && val !== ':::end-size') return false;
    if (silent) return true;
    const tok = state.push('font_size_boundary', '', 0);
    tok.content = val; tok.meta = {value}; tok.map = [line, line + 1]; tok.block = true;
    state.line = line + 1; return true;
  }, {alt:['paragraph','reference','blockquote','list']});
  function pairs(tokens, type) {
    const paired = new Set(), pending = new Map(), parents = [];
    for (const tok of tokens) {
      if (tok.nesting < 0) parents.pop();
      if (tok.type === type) {
        // A block container may only begin and end inside the same Markdown
        // parent. Inline sizing is distributed over leaves and may cross emphasis.
        const parent = type === 'font_size_boundary' ? parents.at(-1) : null;
        if (!pending.has(parent)) pending.set(parent, []);
        const stack = pending.get(parent);
        if (tok.meta.value) stack.push(tok);
        else if (stack.length) { paired.add(stack.pop()); paired.add(tok); }
      }
      if (tok.nesting > 0) parents.push(tok);
    }
    return paired;
  }
  function attrs(tok, n, block) {
    if (block) tok.attrSet('class','font-size-block');
    tok.attrSet('data-font-size',String(n)); tok.attrSet('style',`font-size:${n}pt`);
  }
  md.core.ruler.after('inline','font_sizes',state => {
    const blockPairs = pairs(state.tokens,'font_size_boundary');
    for (const tok of state.tokens) {
      if (blockPairs.has(tok)) {
        const n = tok.meta.value;
        tok.type = n ? 'font_size_open':'font_size_close'; tok.tag = 'div'; tok.nesting = n ? 1 : -1;
        if (n) attrs(tok,n,true);
      }
      if (tok.type !== 'inline' || !tok.children.some(t => t.type === 'font_size_marker')) continue;
      const matched = pairs(tok.children,'font_size_marker'), active = [], children = [];
      for (const leaf of tok.children) {
        if (matched.has(leaf)) {
          if (leaf.meta.value) active.push(leaf.meta.value); else active.pop();
          continue;
        }
        if (active.length && leaf.nesting === 0 && !['softbreak','hardbreak','safe_anchor'].includes(leaf.type)) {
          const open = new state.Token('font_size_open','span',1); attrs(open,active.at(-1),false);
          children.push(open,leaf,new state.Token('font_size_close','span',-1));
        } else children.push(leaf);
      }
      tok.children = children;
    }
  });
  md.renderer.rules.font_size_marker = (tokens, i) => md.utils.escapeHtml(tokens[i].content);
  md.renderer.rules.font_size_boundary = (tokens, i) => '<p>'+md.utils.escapeHtml(tokens[i].content)+'</p>\n';
}
module.exports = {addFontSizes};
