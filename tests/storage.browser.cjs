const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});try{
const p=await b.newPage({viewport:{width:393,height:850},serviceWorkers:'block'});p.setDefaultTimeout(4500);p.on('pageerror',e=>console.log(e.message.slice(0,130)));
await p.route('**/*',r=>{const u=new URL(r.request().url()),f='public'+(u.pathname==='/'?'/index.html':u.pathname);return u.host==='localhost'&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()})
await p.goto('http://localhost/');await p.click('#welcomeDemo');await p.waitForTimeout(350)
const result=await p.evaluate(async()=>{
 const C=UserDataCore,db=await new Promise((resolve,reject)=>{
  const q=indexedDB.open('aka-notes',1);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)
 });
 const t=db.transaction('notes','readwrite'),store=t.objectStore('notes');
 for(let i=0;i<128;i++)store.put({book:'file-v1:test',id:'test-'+i,type:'text',color:'black',font:'default',background:'transparent',width:.4,height:.3,anchors:[{kind:'page',page:'12',rect:{x:.1,y:.2,w:.3,h:.2}}],text:'메모'.repeat(500)});
 await new Promise((ok,fail)=>{t.oncomplete=ok;t.onabort=fail});db.close();
 const data=await C.snapshot(),encoded=await C.encode(data),decoded=await C.decode(encoded);
 await UserData.refresh();
 return [data.notes.length,decoded.schema,C.canonical(decoded.data)===C.canonical(data),await C.dataBytes(data)]
})
assert.deepEqual(result.slice(0,3),[128,2,true])
await p.waitForFunction(()=>/ B$/.test(document.querySelector('#dataPayloadBytes').textContent))
assert.equal(Number((await p.locator('#dataPayloadBytes').textContent()).replace(/\D/g,'')),result[3])
console.log('IndexedDB, compressed backup, restore and usage OK',result)
}finally{await b.close()}})()
