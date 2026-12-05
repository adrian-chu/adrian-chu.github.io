// The section picker edits the original Markdown slices, never rendered HTML.
const levelPreference = [2, 1, 3];
const anchorLine = /^ {0,3}(?:<(span|a)\s+(?:id|name)=["'][^"']+["']\s*>\s*<\/\1>\s*)+$/i;
const marker = /^ {0,3}(?:[-*+]|\d{1,9}[.)])([ \t]+)/;
function closes(line, delimiter) {
  for (let at = line.indexOf(delimiter); at >= 0; at = line.indexOf(delimiter, at + 1)) {
    let i = at;
    while (i && line[i - 1] === '\\') i--;
    if ((at - i) % 2 === 0) return true;
  }
  return false;
}

export function sectionOutline(body) {
  const lines = Array.from(body.matchAll(/([^\r\n]*)(\r\n|\r|\n|$)/g), m => ({ line: m[1], at: m.index }));
  const heads = [];
  let fence = '', math = '', listIndent = 0, paragraph = null;
  for (let i = 0; i < lines.length; i++) {
    const {line} = lines[i];
    const block = line.replace(/^ {0,3}/, '');
    if (fence) {
      if (block.startsWith(fence) && block.trimEnd().split('').every(c => c === fence[0])) fence = '';
      continue;
    }
    if (math) { if (closes(line, math)) math = ''; continue; }
    if (!line.trim()) { paragraph = null; continue; }
    if (listIndent && line.search(/[^ \t]/) >= listIndent) { paragraph = null; continue; }
    listIndent = 0;
    const item = line.match(marker);
    if (item) { listIndent = item[0].length; paragraph = null; continue; }
    if (/^( {4}|\t)/.test(line) || block.startsWith('>')) { paragraph = null; continue; }
    const f = block.match(/^(`{3,}|~{3,})(.*)$/);
    if (f && !(f[1][0] === '`' && f[2].includes('`'))) { fence = f[1]; paragraph = null; continue; }
    const opener = block.startsWith('$$') ? '$$' : block.startsWith('\\[') ? '\\[' : '';
    if (opener) {
      const closer = opener === '$$' ? '$$' : '\\]';
      if (!closes(block.slice(opener.length), closer)) math = closer;
      paragraph = null; continue;
    }
    const heading = block.match(/^(#{1,6})(?:[ \t]+(.*?)|)[ \t]*$/);
    if (heading) {
      heads.push({level: heading[1].length, title: (heading[2] || '').replace(/(?:^|[ \t]+)#+$/, ''), i});
      paragraph = null; continue;
    }
    const underline = block.match(/^(=+|-+)[ \t]*$/);
    if (underline && paragraph !== null) {
      heads.push({level: underline[1][0] === '=' ? 1 : 2, title: lines.slice(paragraph, i).map(x => x.line.trim()).join(' '), i: paragraph});
      paragraph = null; continue;
    }
    if (anchorLine.test(line) || /^((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/.test(block) || /^\[[^\]]+\]:/.test(block)) { paragraph = null; continue; }
    if (paragraph === null) paragraph = i;
  }
  const level = levelPreference.find(l => heads.some(h => h.level === l));
  const sections = heads.filter(h => h.level === level).map((h, id) => {
    let start = h.i;
    // An explicit anchor immediately preceding its heading travels with it.
    for (let j = h.i - 1; j >= 0; j--) {
      if (!lines[j].line.trim()) continue;
      if (!anchorLine.test(lines[j].line)) break;
      start = j;
    }
    const title = h.title.replace(/(?:^|\s+)\{#[\w.-]+\}\s*$/, '').trim() || 'Untitled section';
    return {id, title, start: lines[start].at, heading: lines[h.i].at};
  });
  const intro = body.slice(0, sections[0]?.start ?? body.length);
  const gaps = [];
  sections.forEach((section, i) => {
    const chunk = body.slice(section.start, sections[i + 1]?.start ?? body.length);
    // Whitespace separating sections stays at each slot. This also keeps a
    // final section without a newline from merging with a following heading.
    let cut = chunk.length;
    while (cut && /[\r\n \t]/.test(chunk[cut - 1])) cut--;
    const whitespace = chunk.slice(cut);
    const nl = whitespace.search(/[\r\n]/);
    const border = nl < 0 ? chunk.length : cut + nl;
    section.text = chunk.slice(0, border);
    gaps.push(chunk.slice(border));
  });
  return {intro, sections, gaps};
}

export function arrangeSections(outline, order) {
  if (order.length !== outline.sections.length || new Set(order).size !== order.length ||
      order.some(id => !Number.isInteger(id) || !outline.sections[id])) throw new Error('Invalid section order');
  let body = outline.intro;
  const offsets = [];
  for (const [slot, id] of order.entries()) {
    const section = outline.sections[id];
    offsets[id] = body.length + section.heading - section.start;
    body += section.text + outline.gaps[slot];
  }
  return {body, offsets};
}

const css = `.outline-dialog{max-width:590px;max-height:86vh;max-height:86dvh;padding:clamp(16px,4vw,28px)}.outline-dialog .outline-list{list-style:none;padding:0;margin:14px 0}.outline-dialog .outline-row{border-top:1px solid #e1e7df;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 0}.outline-dialog .outline-label{flex:1 1 145px;min-width:0;overflow-wrap:anywhere;font-weight:600;font-size:13px}.outline-dialog .outline-controls{display:flex;gap:4px}.outline-dialog .outline-small{font-size:12px;border:1px solid #d7e1d9;border-radius:5px;padding:5px 8px;min-height:30px;background:white;color:#355e4d}.outline-dialog .outline-jump{color:#305d4a}.outline-dialog .outline-fixed{font-size:11px;color:#65776e;font-weight:400}.outline-dialog .outline-small:disabled{opacity:.36}.outline-dialog .outline-actions{position:sticky;bottom:-1px;background:white;padding:8px 0 2px;margin-top:8px}`;
function elt(tag, name, text) {
  const n = document.createElement(tag);
  if (name) n.className = name;
  if (text !== undefined) n.textContent = text;
  return n;
}
function button(label, cls, click) {
  const b = elt('button', cls, label);
  b.type = 'button'; b.addEventListener('click', click); return b;
}

export function openOutline({body, onChange, onJump}) {
  const model = sectionOutline(body);
  const order = model.sections.map(s => s.id);
  const dialog = elt('dialog', 'studio-dialog outline-dialog');
  dialog.setAttribute('aria-label', 'Sections');
  const note = elt('p', '', 'Move a section with its contents, or jump to its heading in the Markdown editor.');
  const list = elt('ul', 'outline-list');
  const live = elt('div', 'sr-only'); live.setAttribute('role', 'status');
  const actions = elt('div', 'dialog-actions outline-actions');
  const changed = () => order.some((id, i) => id !== i);
  function finish(jump) {
    const next = arrangeSections(model, order);
    dialog.close();
    if (changed()) onChange(next.body);
    if (jump !== null) onJump(jump === -1 ? 0 : next.offsets[jump]);
  }
  const apply = button('Apply order', 'primary-button', () => finish(null));
  const cancel = button('Cancel', 'outline-small', () => dialog.close());
  function draw() {
    list.replaceChildren();
    apply.disabled = !changed();
    const items = [{id: -1, title: 'Introduction'}, ...order.map(id => model.sections[id])];
    for (const [rowIndex, item] of items.entries()) {
      const {id, title} = item;
      const row = elt('li', 'outline-row');
      const label = elt('span', 'outline-label', title);
      if (id === -1) label.append(elt('span', 'outline-fixed', ' · Fixed'));
      const controls = elt('span', 'outline-controls');
      if (id >= 0) {
        const pos = rowIndex - 1;
        for (const [step, name] of [[-1, 'Up'], [1, 'Down']]) {
          const b = button(name, 'outline-small', () => {
            [order[pos], order[pos + step]] = [order[pos + step], order[pos]];
            draw();
            const buttons = list.children[pos + step + 1].querySelectorAll('button');
            (buttons[step === -1 ? 0 : 1].disabled ? buttons[2] : buttons[step === -1 ? 0 : 1]).focus();
            live.textContent = `${title} moved to position ${pos + step + 1} of ${order.length}.`;
          });
          b.disabled = pos + step < 0 || pos + step >= order.length;
          b.setAttribute('aria-label', `Move ${title} ${name.toLowerCase()}`); controls.append(b);
        }
      }
      const jump = button(changed() ? 'Apply & jump' : 'Jump', 'outline-small outline-jump', () => finish(id));
      jump.setAttribute('aria-label', `${changed() ? 'Apply order and jump' : 'Jump'} to ${title}`);
      controls.append(jump); row.append(label, controls); list.append(row);
    }
  }
  actions.append(cancel, apply);
  const style = elt('style', '', css);
  dialog.append(style, elt('h2', '', 'Sections'), note, list);
  if (!order.length) dialog.append(elt('p', '', 'Add a heading such as “## Background” to create a movable section.'));
  dialog.append(live, actions); draw();
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  document.body.append(dialog); dialog.showModal();
}
