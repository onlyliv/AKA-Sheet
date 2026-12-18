const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('public/book-open.js','utf8');
const html=fs.readFileSync('public/index.html','utf8');
const originalAccept=html.match(/<input id="file"[^>]*accept="([^"]+)"/)[1];
function boot(navigator){
 const nodes=new Map(),opened=[],errors=[];
 const E=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,style:{},attrs:{},value:'',setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},addEventListener(){},click(){this.clicked=true},focus(){}});return nodes.get(id)};
 E('file').attrs.accept=originalAccept;
 const ctx={navigator,document:{getElementById:E,body:{append(){}},addEventListener(){},querySelector(){return E('aside')}},window:{addEventListener(){}},busy:false,BetaTranslation:{isActive:()=>false,cancelSelection(){}},SettingsUI:{toast:s=>errors.push(s)},status(){},openBookFile:async f=>opened.push(f)};
 vm.runInNewContext(source,ctx);return {E,opened,errors,ctx};
}
(async()=>{
 for(const navigator of [{userAgent:'Mozilla/5.0 (Linux; Android 14; Lenovo TB320FC) Chrome/131'},{userAgent:'Mozilla/5.0 (X11; Linux x86_64)',userAgentData:{platform:'Android'}}]){
  const {E,opened,errors}=boot(navigator);
  assert.equal(E('file').attrs.accept,'application/octet-stream');
  assert.equal(E('file').attrs.capture,undefined);
  assert.equal(E('folder').attrs.accept,undefined);
  E('openBookFile').onclick();
  assert.equal(E('file').clicked,true);
  E('file').clicked=false;
  const picker=boot(navigator);
  picker.ctx.showOpenFilePicker=async()=>[{getFile:async()=>({name:'drive.pdf',type:'application/pdf'})}];
  await picker.E('openBookFile').onclick();
  assert.equal(picker.opened.length,1);assert(!picker.E('file').clicked);
  picker.ctx.showOpenFilePicker=async()=>{throw {name:'AbortError'}};
  await picker.E('openBookFile').onclick();assert(!picker.E('file').clicked);

  for(const file of [{name:'교재.PDF',type:'application/octet-stream'},{name:'book.epub',type:''},{name:'cloud-document',type:'application/pdf'}]){
   const input={files:[file],value:'selected'};await E('file').onchange({target:input});assert.equal(input.value,'');assert.equal(opened.at(-1),file);
  }
  await E('file').onchange({target:{files:[],value:''}});assert.equal(opened.length,3);
  await E('file').onchange({target:{files:[{name:'other.txt',type:'text/plain'}],value:'selected'}});assert.equal(opened.length,3);assert.equal(errors.length,1);
 }
 for(const maxTouchPoints of [0,5]){
  const masked=boot({userAgent:'Mozilla/5.0 (X11; Linux x86_64) Chrome/144',maxTouchPoints});
  let native=false;
  masked.ctx.showOpenFilePicker=async opts=>{native=true;assert.equal(opts.multiple,false);return [{getFile:async()=>({name:'test.pdf',type:'application/pdf'})}]};
  await masked.E('openBookFile').onclick();
  assert(native&&!masked.E('file').clicked);assert.equal(masked.opened.length,1);
  if(maxTouchPoints)assert.equal(masked.E('file').attrs.accept,'application/octet-stream')
 }
 const pending=boot({userAgent:'Android'});let finish;
 pending.ctx.openBookFile=()=>new Promise(resolve=>{finish=resolve});
 const input={files:[{name:'pending.pdf',type:'application/pdf'}],value:'selected'};
 const opening=pending.E('file').onchange({target:input});
 assert.equal(input.value,'selected');finish();await opening;assert.equal(input.value,'');
 pending.ctx.openBookFile=async()=>{throw Error('failure')};input.value='selected';
 await assert.rejects(pending.E('file').onchange({target:input}),/failure/);assert.equal(input.value,'');
 for(const ua of ['iPhone','Windows NT','Macintosh'])assert.equal(boot({userAgent:ua}).E('file').attrs.accept,originalAccept);
 console.log('Android document picker, UA-CH, cloud generic MIME, cancellation, unsupported files, desktop/iOS preservation passed');
})().catch(e=>{console.error(e);process.exitCode=1});
