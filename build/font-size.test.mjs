import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import renderer from '../frontend/renderer.cjs';
const moduleSource=await readFile(new URL('../site/editor/font-size.js',import.meta.url));
const {fontSizeEdit,bindFontSize}=await import('data:text/javascript;base64,'+moduleSource.toString('base64'));
const format=(body,a,b,value='24')=>{
  const edit=fontSizeEdit(body,a,b,value);
  return edit ? body.slice(0,edit.range.start)+edit.text+body.slice(edit.range.end) : body;
};
const html=body=>renderer.renderPost({body}).html;
test('sizing text also sizes inline math, and leaves neighboring text alone',()=>{
  const s='First try $x^2$, then compare.';
  const doc=format(s,6,16);
  assert.match(doc,/First \[size=24\]try \$x\^2\$,\[\/size\] then compare/);
  assert.equal(renderer.renderPost({body:doc}).equationCount,1);
  assert.match(html(doc),/style="font-size:24pt"[^>]*><span class="math-inline"/);
  const inner=format(s,12,13);
  assert.match(inner,/\[size=24\]\$x\^2\$\[\/size\]/);
  assert.match(html(format('Try `a b` now',6,7)),/<code>a b<\/code>/);
});
test('caret formats its paragraph, leaves Markdown block structure intact and can clear the size',()=>{
  const s='Intro.\n\nThis is a paragraph\nthat wraps.\n\nFinish.';
  const doc=format(s,12,12);
  assert.match(doc,/Intro\.\n\n:::size 24\nThis is a paragraph\nthat wraps\.\n:::end-size\n\nFinish\./);
  assert.match(html(doc),/<div class="font-size-block" data-font-size="24"/);
  assert.equal(format(doc,doc.indexOf('wraps'),doc.indexOf('wraps'),'default'),s);
  const mixed='## Results {#here}\n\n$$\nx^2\n$$\n\n- One\n- Two';
  const result=renderer.renderPost({body:format(mixed,0,mixed.length)});
  assert.equal(result.headings[0].id,'here'); assert.equal(result.equationCount,1);
  assert.match(result.html,/<ul[^>]*>[\s\S]*<li/);
});
test('sizing part of a Markdown link keeps the visible label clickable and destination unchanged',()=>{
  for(const s of ['Hello [a link](https://example.com) here.', 'Hello [[a link]](https://example.com) here.']){
    for(const at of [s.indexOf('link'),s.indexOf('example')]){
      const doc=format(s,at,at+2), result=html(doc);
      assert.match(result,/<a href="https:\/\/example.com"><span data-font-size="24"/);
      assert.doesNotMatch(result,/\[size=|\[\/size\]/);
    }
  }
});
test('a caret in a list item retains the original list and its numbering',()=>{
  for(const marker of ['-','1.']){
    const s=`${marker} one\n${marker} two\n${marker} three`;
    const at=s.indexOf('two')+1, doc=format(s,at,at);
    assert.equal(doc,s.replace('two','[size=24]two[/size]'));
    const result=html(doc);
    assert.equal((result.match(/<(?:ul|ol)\b/g)||[]).length,1);
    assert.equal((result.match(/<li\b/g)||[]).length,3);
  }
  const h='## Spheres {#sphere-id}';
  assert.equal(format(h,0,h.length),'## [size=24]Spheres[/size] {#sphere-id}');
  assert.deepEqual(renderer.renderPost({body:format(h,0,h.length)}).headings,[{id:'sphere-id',level:2,title:'Spheres'}]);
});
test('existing inline sizes can change, clear, or split while retaining neighboring styles',()=>{
  const s='A [size=18]big text[/size].';
  const a=s.indexOf('big');
  assert.equal(format(s,a,a+3,'default'),'A big[size=18] text[/size].');
  assert.equal(format(s,a,a+3),'A [size=24]big[/size][size=18] text[/size].');
  assert.equal(format(s,a+1,a+1,'default'),'A big text.');
  assert.equal(format(s,0,s.length,'default'),'A big text.');
});
test('mixed selections expose a working Default choice',()=>{
  const field=new EventTarget(), picker=new EventTarget(), options=['mixed','default','18','24'].map(value=>({value}));
  Object.assign(field,{value:'a [size=18]word[/size] after',selectionStart:0,selectionEnd:28,disabled:false});
  Object.assign(picker,{options,value:'default'});
  let call;
  const sync=bindFontSize({field,picker,replaceSelection:(...args)=>{call=args;}});
  sync(); assert.equal(picker.value,'mixed');
  picker.value='default'; picker.dispatchEvent(new Event('change'));
  assert.equal(call[0],'a word after');
});
test('malformed and disallowed markup stays inert and literal code is left alone',()=>{
  const s='[size=99]bad[/size]\n\n[size=20;color:red]bad[/size]\n\n[size=24]unfinished\n\n`[size=12]sample[/size]`';
  assert.doesNotMatch(html(s),/data-font-size=|style="font-size/);
  assert.match(html(s),/<code>\[size=12\]sample\[\/size\]<\/code>/);
  const unsafe='[size=24]<script>alert(1)</script>[/size]';
  assert.doesNotMatch(html(unsafe),/<script/);
  assert.match(html(unsafe),/&lt;script&gt;/);
});
