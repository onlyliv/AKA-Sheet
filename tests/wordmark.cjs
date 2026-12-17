const {JSDOM}=require('jsdom');
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('public/index.html','utf8');
assert(!html.includes('<h1>AKA Sheet</h1>'));
assert(!html.includes('<span>AKA Sheet</span>'));
const sw=fs.readFileSync('public/sw.js','utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function launch(last='',fixed=''){
 const {window:w}=new JSDOM(html,{runScripts:'outside-only',url:'https://example.org/'});
 w.localStorage.setItem('aka.wordmark.last',last);
 w.localStorage.setItem('aka.wordmark.fixed',fixed);
 w.Math.random=()=>0;
 w.fetch=()=>assert.fail('Unexpected request');
 w.eval(w.document.getElementById('initialWordmark').textContent);
 const first=w.document.querySelector('#startupScreen h1 svg path').getAttribute('d');
 w.eval(w.document.getElementById('menuWordmark').textContent);
 assert.equal(w.document.querySelector('.brand svg path').getAttribute('d'),first);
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
  assert(!sw.includes('./wordmarks/'+file));
  select.value=file;
  select.dispatchEvent(new w.Event('change'));
  await tick();
  assert.equal(w.localStorage.getItem('aka.wordmark.fixed'),file);
  assert.equal(w.localStorage.getItem('aka.wordmark.last'),file);
  const path=w.document.querySelector('.brand > span > svg > path');
  assert.equal(path.getAttribute('fill'),'currentColor');
  const d=fs.readFileSync('public/wordmarks/'+file,'utf8').match(/ d='([^']+)'/)[1];
  assert.equal(path.getAttribute('d'),d);
  const start=await launch(last,file);
  assert.equal(start.document.querySelector('#startupScreen h1 path').getAttribute('d'),d);
  start.close();
 }
 const pinned=await launch(last,select.value);
 assert.equal(pinned.document.querySelector('#wordmarkChoice').value,select.value);
 assert.equal(pinned.localStorage.getItem('aka.wordmark.last'),select.value);
 console.log('24 SVGs, synchronous first paint, non-repeat and fixed preference passed');
})();
