const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const all=fs.readFileSync('public/app.js','utf8');
const source=all.slice(all.indexOf('async function readBookBytes'),all.indexOf('\nfunction positionPages'));
function boot(){
 const events=[],messages=[],waits=[],nodes=new Map();let keyBuffer;
 const old={destroy:async()=>events.push('destroy-old')};
 const ctx={console,Uint8Array,Blob,Image:class{},busy:false,pdf:old,epub:null,epubSecond:null,imageBook:null,img:null,canvas:{hidden:false},fileKey:'old-key',page:7,total:100,zoom:2,
  L_app_js:{t:s=>s,error:s=>s},status:s=>messages.push(s),prefs:()=>null,$:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id)},
  setTimeout:(f,ms)=>{waits.push(ms);f()},
  Highlights:{identify:async file=>{keyBuffer=await file.arrayBuffer();events.push('hash');return 'new-key'},load:async()=>events.push('annotations')},
  pdfjsLib:{getDocument:({data})=>{assert.equal(data.buffer,keyBuffer);events.push('parse-pdf');structuredClone(data.buffer,{transfer:[data.buffer]});return {promise:Promise.resolve({numPages:12,destroy:async()=>events.push('dispose-new')})}}},
  LocalEpub:{load:async file=>{assert.equal(await file.arrayBuffer(),keyBuffer);events.push('parse-epub');return {chapters:[1,2],destroy:()=>events.push('dispose-new-epub')}}},
  applySheetDefaults:()=>events.push('defaults'),render:async()=>events.push('render'),URL:{revokeObjectURL(){}}};
 vm.runInNewContext(source,ctx);return {ctx,old,events,messages,waits};
}
(async()=>{
 for(const extension of ['pdf','epub']){
  const t=boot();let reads=0;
  await t.ctx.openBookFile({name:'cloud.'+extension,type:'application/octet-stream',size:3,lastModified:1,arrayBuffer:async()=>{reads++;return new ArrayBuffer(3)}});
  assert.equal(reads,1);assert.equal(t.ctx.fileKey,'new-key');assert(t.events.indexOf('hash')<t.events.indexOf('destroy-old'));assert(t.events.includes('render'));assert(!t.messages.some(m=>m.startsWith('파일을 열지 못했습니다')));
 }
 const transient=boot();let reads=0;
 await transient.ctx.openBookFile({name:'cloud.pdf',arrayBuffer:async()=>{if(++reads<3)throw {name:'NotReadableError',message:'provider preparing'};return new ArrayBuffer(3)}});
 assert.equal(reads,3);assert.deepEqual(transient.waits,[500,1500]);assert.equal(transient.events.filter(e=>e==='parse-pdf').length,1);assert.equal(transient.events.filter(e=>e==='destroy-old').length,1);assert(!transient.messages.some(m=>m.includes('파일을 열지 못했습니다')));
 for(const name of ['NotReadableError','NotAllowedError']){
  const t=boot();let attempts=0;await t.ctx.openBookFile({name:'cloud.pdf',arrayBuffer:async()=>{attempts++;throw {name,message:'read denied'}}});
  assert.equal(attempts,name==='NotReadableError'?4:1);assert.equal(t.ctx.pdf,t.old);assert.equal(t.ctx.fileKey,'old-key');assert.equal(t.ctx.page,7);assert.equal(t.ctx.busy,false);assert.deepEqual(t.events,[]);assert.equal(t.messages.filter(m=>m.startsWith('파일을 열지 못했습니다')).length,1);
 }
 for(const saved of [null,4]){
  const {ctx}=boot();
  ctx.LocalEpub.load=async()=>({chapters:['a','a','a','a','b'],scanIndex:{starts:[1,5]}});
  ctx.prefs=k=>({'page:new-key':2,'page:new-key:scans-v1':saved})[k];
  await ctx.openBookFile({name:'scan.epub',arrayBuffer:async()=>new ArrayBuffer(3)});
  assert.equal(ctx.fileKey,'new-key:scans-v1');
  assert.equal(ctx.page,saved??5);
  assert.equal(ctx.total,5);
 }
 const bad=boot();bad.ctx.LocalEpub.load=async()=>{throw Error('bad EPUB')};await bad.ctx.openBookFile({name:'bad.epub',arrayBuffer:async()=>new ArrayBuffer(3)});assert.equal(bad.ctx.pdf,bad.old);assert(!bad.events.includes('destroy-old'));
 console.log('Cloud PDF/EPUB single read, hash-before-transfer/commit, transient retry, permanent denial, parse failure and old-book preservation passed');
})().catch(e=>{console.error(e);process.exitCode=1});
