// Source transformations keep drafts portable. Ordinary Markdown, equations and
// code are never converted to HTML in the editor.
const lineStart = (s, at) => at === 0 ? 0 : s.lastIndexOf('\n', at - 1) + 1;
const lineEnd = (s, at) => { const next = s.indexOf('\n', at); return next < 0 ? s.length : next; };
const between = (p,a,b) => p > a && p < b;
const escaped = (s,i) => { let n=0; while (i && s[--i] === '\\') n++; return n % 2; };
const allowed = n => /^\d{1,2}$/.test(n) && +n >= 8 && +n <= 72;

// Expanding a selection that ends inside an equation/code span avoids inserting
// formatting characters into its LaTeX or literal source.
function atomicRanges(s) {
  const atoms=[], re=/^ {0,3}(`{3,}|~{3,})[^\n]*|`+|\$\$?|\\[(\[]|\]\(/gm;
  let m;
  while ((m=re.exec(s))) {
    if (escaped(s,m.index)) continue;
    let stop, block=false;
    if (m[1]) {
      const fence=m[1], close = new RegExp('^ {0,3}'+fence[0]+'{'+fence.length+',}[ \\t]*$','gm');
      close.lastIndex=re.lastIndex; const hit=close.exec(s); stop=hit ? close.lastIndex : s.length; block=true;
    } else if (m[0]==='](') {
      // Selecting a link destination should format the visible link as one unit.
      let start=m.index-1, brackets=1;
      for(;start>=0 && s[start]!=='\n'; start--){
        if(escaped(s,start)) continue;
        if(s[start]===']') brackets++;
        if(s[start]==='[' && --brackets===0) break;
      }
      if(start<0 || s[start]!=='[') continue;
      if(s[start-1]==='!' && !escaped(s,start-1)) start--;
      let i=re.lastIndex, depth=1;
      for (; i<s.length && s[i]!=='\n' && depth; i++) {
        if (!escaped(s,i)) { if (s[i]==='(') depth++; else if (s[i]===')') depth--; }
      }
      if (!depth) { atoms.push({a:start,b:i}); re.lastIndex=i; }
      continue;
    } else {
      if (m[0]==='$' && /\s/.test(s[re.lastIndex] || ' ')) continue;
      const end=m[0]==='\\(' ? '\\)' : m[0]==='\\[' ? '\\]' : m[0];
      for (let at=s.indexOf(end,re.lastIndex); at>=0; at=s.indexOf(end,at+end.length)) {
        if (escaped(s,at)) continue;
        if (end==='$' && (/\s/.test(s[at-1]) || s[at+1]==='$' || s[at-1]==='$')) continue;
        if (end[0]==='`' && (s[at-1]==='`' || s[at+end.length]==='`')) continue;
        stop=at+end.length; break;
      }
      if (stop == null) continue;
      block=(m[0]==='$$' || m[0]==='\\[') && !s.slice(lineStart(s,m.index),m.index).trim() && !s.slice(stop,lineEnd(s,stop)).trim();
    }
    atoms.push({a:m.index,b:stop,block}); re.lastIndex=stop;
  }
  return atoms.sort((x,y)=>x.a-y.a || y.b-x.b);
}
function scan(s) {
  const atoms=atomicRanges(s), spans=[], stacks={block:[],inline:[]};
  const re=/^:::size (\d{1,2})[ \t]*(?:\n|$)|^:::end-size[ \t]*(?=\n|$)|\[size=(\d{1,2})\]|\[\/size\]/gm;
  let hit, ai=0;
  while ((hit=re.exec(s))) {
    while (ai<atoms.length && atoms[ai].b<=hit.index) ai++;
    if ((atoms[ai] && hit.index>=atoms[ai].a && hit.index<atoms[ai].b) || escaped(s,hit.index)) continue;
    const block=hit[0].startsWith(':::'), stack=stacks[block?'block':'inline'], size=hit[1] || hit[2];
    if (size) { if (allowed(size)) stack.push({a:hit.index,from:re.lastIndex,size,block}); }
    else if (stack.length) {
      const open=stack.pop(), to=block && s[hit.index-1]==='\n' ? Math.max(open.from,hit.index-1) : hit.index;
      spans.push({...open,to,b:re.lastIndex});
    }
  }
  return {atoms,spans};
}
function currentSpan(spans,a,b) { return spans.find(p=>a>=p.from && b<=p.to || a===p.a && b===p.b); }
function paragraph(s,a,b) {
  a=lineStart(s,a); b=lineEnd(s,b);
  const special=v=>/^( {0,3}(?:#{1,6}\s|(?:[-+*]|\d+[.)])\s|>|:::|\$\$|\\\[|`{3,}|~{3,}))/.test(v);
  const first=s.slice(a,lineEnd(s,a)), last=s.slice(lineStart(s,b),b);
  if (first.trim() && !special(first)) while (a>0) { const prev=lineStart(s,a-1), row=s.slice(prev,a-1); if (!row.trim() || special(row)) break; a=prev; }
  if (last.trim() && !special(last)) while (b<s.length) { const next=lineEnd(s,b+1), row=s.slice(b+1,next); if (!row.trim() || special(row)) break; b=next; }
  return [a,b];
}
function wrap(text,size,block) {
  if (!size || !text) return {text,offset:0};
  const open=block ? ':::size '+size+'\n' : '[size='+size+']';
  return {text:open+text+(block?'\n:::end-size':'[/size]'),offset:open.length};
}
function stripped(s,a,b,spans) {
  const removals=[];
  for (const p of spans) if (p.a>=a && p.b<=b) removals.push([p.a,p.from],[p.to,p.b]);
  let result='', start=a;
  for (const [i,j] of removals.sort((x,y)=>x[0]-y[0])) { if(i<start) continue; result+=s.slice(start,i); start=j; }
  return result+s.slice(start,b);
}
export function fontSizeEdit(s,a,b,choice,model=scan(s)) {
  if (choice!=='default' && !allowed(choice)) return null;
  const requested=choice==='default' ? null : choice, {atoms,spans}=model;
  const make=(i,j,v,lo,hi)=>({range:{start:i,end:j},text:v,start:lo,end:hi});
  const collapsed=a===b;
  let containing=currentSpan(spans,a,b);
  if (collapsed && containing) { a=containing.from; b=containing.to; }
  let block=false;
  for (const atom of atoms) {
    if ((between(a,atom.a,atom.b) || between(b,atom.a,atom.b)) || (a<=atom.a && b>=atom.b && atom.block)) {
      if (between(a,atom.a,atom.b)) a=atom.outer ?? atom.a;
      if (between(b,atom.a,atom.b)) b=atom.b;
      if (atom.block) block=true;
    }
  }
  // Keep Markdown's list/quote markers, heading prefixes and explicit IDs in
  // their original structural positions. Wrapping an item in a container
  // would split a numbered list and restart its numbering.
  const rowStart=lineStart(s,a), rowEnd=lineEnd(s,a), row=s.slice(rowStart,rowEnd);
  const prefix=/^([ \t]*(?:>[ \t]*)*(?:#{1,6}[ \t]+|(?:[-+*]|\d+[.)])[ \t]+)|[ \t]*(?:>[ \t]*)+)/.exec(row);
  let useInline=false;
  if(prefix && b<=rowEnd && !block){
    const from=rowStart+prefix[0].length;
    const suffix=prefix[0].includes('#') ? /(?:[ \t]+#+)?(?:[ \t]+\{#[A-Za-z][A-Za-z0-9_.:-]*\})[ \t]*$|[ \t]+#+[ \t]*$/.exec(row) : null;
    const to=suffix ? rowStart+suffix.index : rowEnd;
    if(collapsed && !containing || b<=from || a>=to){a=from;b=to;}
    else {a=Math.max(a,from);b=Math.min(b,to);}
    useInline=true;
  }
  // A collapsed caret acts on its paragraph, except when changing an existing
  // size. An explicit multi-block selection expands to whole Markdown blocks.
  if (!useInline && ((collapsed && !containing) || block || /\n\s*\n|\n *(?:[#>|]|`{3,}|[-*+] |\d+[.)] )/.test(s.slice(a,b)))) {
    [a,b]=paragraph(s,a,b); block=true;
  }
  if (!useInline && a!==b && a===lineStart(s,a) && b===lineEnd(s,b)) block=true;
  containing=currentSpan(spans,a,b);
  const exact=containing && (a===containing.from && b===containing.to || a===containing.a && b===containing.b);
  if (exact) { a=containing.from; b=containing.to; block=containing.block; }
  if (!exact && !containing && !block) {
    // If a selection cuts through a previous marker, reopen the old size at
    // the edge so the unselected text keeps its formatting.
    const left=spans.find(p=>!p.block && a>p.from && a<=p.to && p.b<=b);
    const right=spans.find(p=>!p.block && b>=p.from && b<p.to && p.a>=a);
    if(left || right){
      const before=left ? wrap(s.slice(left.from,a),left.size,false).text : '';
      const after=right ? wrap(s.slice(b,right.to),right.size,false).text : '';
      const i=left?.b ?? a, j=right?.a ?? b;
      const clean=(left?s.slice(a,left.to):'')+stripped(s,i,j,spans)+(right?s.slice(right.from,b):'');
      const out=wrap(clean,requested,false), pos=before.length+out.offset;
      return make(left?.a ?? a,right?.b ?? b,before+out.text+after,pos,pos+clean.length);
    }
  }
  const resetInBlock=!requested && !exact && containing?.block;
  const value=resetInBlock ? '14' : requested;
  if (!exact && containing && !containing.block && !block) {
    const before=wrap(s.slice(containing.from,a),containing.size,false).text;
    const after=wrap(s.slice(b,containing.to),containing.size,false).text;
    const target=s.slice(a,b), out=wrap(target,value,false), pos=before.length+out.offset;
    return make(containing.a,containing.b,before+out.text+after,pos,pos+target.length);
  }
  const body=stripped(s,a,b,spans) || (value && a===b ? 'text' : '');
  const out=wrap(body,value,block);
  const i=exact?containing.a:a, j=exact?containing.b:b;
  return s.slice(i,j)===out.text ? null : make(i,j,out.text,out.offset,out.offset+body.length);
}
export function bindFontSize({field,picker,replaceSelection}) {
  let source, model;
  const refresh=()=>{ if(source!==field.value){ source=field.value; model=scan(source); } return model; };
  function sync(){
    if (!field.value.includes('[size=') && !field.value.includes(':::size ')) { picker.value='default'; return; }
    const {selectionStart:a,selectionEnd:b}=field, m=refresh(), n=currentSpan(m.spans,a,b)?.size;
    const mixed=b>a && m.spans.some(p=>p.to>a && p.from<b && p.size!==n);
    picker.value=mixed ? 'mixed' : n && Array.from(picker.options).some(o=>o.value===n) ? n : 'default';
  }
  for(const event of ['select','keyup','click','focus','input']) field.addEventListener(event,sync);
  picker.addEventListener('focus',sync);
  picker.addEventListener('change',()=>{
    if (field.disabled) return;
    const edit=fontSizeEdit(field.value,field.selectionStart,field.selectionEnd,picker.value,refresh());
    if (edit) replaceSelection(edit.text,edit.start,edit.end,edit.range);
    sync();
  });
  return sync;
}
