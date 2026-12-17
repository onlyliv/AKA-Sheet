const {JSDOM}=require('jsdom');
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('public/index.html','utf8');
const code=fs.readFileSync('public/wordmark.js','utf8');
const sw=fs.readFileSync('public/sw.js','utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function launch(last='',fixed=''){
 const {window:w}=new JSDOM(html,{runScripts:'outside-only',url:'https://example.org/'});
 w.localStorage.setItem('aka.wordmark.last',last);
 w.localStorage.setItem('aka.wordmark.fixed',fixed);
 w.Math.random=()=>0;
 w.fetch=async url=>({ok:true,text:async()=>fs.readFileSync('public/'+url,'utf8')});
 w.eval(code);
 await tick();
 return w;
}
(async()=>{
 const w=await launch();
 const last=w.localStorage.getItem('aka.wordmark.last');
 assert(last);
 const next=await launch(last);
 assert.notEqual(next.localStorage.getItem('aka.wordmark.last'),last);
 const select=w.document.querySelector('#wordmarkChoice');
 assert.equal(select.options.length,25);
 for(const option of Array.from(select.options).slice(1)){
  const file=option.value;
  assert(sw.includes('./wordmarks/'+file));
  select.value=file;
  select.dispatchEvent(new w.Event('change'));
  await tick();
  assert.equal(w.localStorage.getItem('aka.wordmark.fixed'),file);
  assert.equal(w.localStorage.getItem('aka.wordmark.last'),file);
  const path=w.document.querySelector('.brand > span > svg > path');
  assert.equal(path.getAttribute('fill'),'currentColor');
  assert(path.getAttribute('d').length>100);
 }
 const pinned=await launch(last,select.value);
 assert.equal(pinned.document.querySelector('#wordmarkChoice').value,select.value);
 assert.equal(pinned.localStorage.getItem('aka.wordmark.last'),select.value);
 console.log('24 SVGs, offline list, non-repeat and fixed preference passed');
})();
