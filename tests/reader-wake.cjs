const assert=require('node:assert/strict');
require('../public/settings-store.js');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(ua='Android',request){
 const root=new EventTarget(),doc=new EventTarget(),fields={keepAwake:{},wakeHint:{}},locks=[];
 doc.visibilityState='visible';
 doc.getElementById=id=>fields[id];
 root.document=doc;
 root.navigator={userAgent:ua,wakeLock:request===null?null:{request:request||((kind)=>{
  assert.equal(kind,'screen');
  const lock=new EventTarget();
  lock.released=false;
  lock.release=async()=>{lock.released=true;lock.dispatchEvent(new Event('release'))};
  locks.push(lock);
  return lock;
 })}};
 const api=createReaderWake(root,null,s=>s);
 api.fill(null);
 return {root,api,fields,locks,visible(value){
  doc.visibilityState=value?'visible':'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
 }};
}
(async()=>{
 const a=setup();
 assert(a.fields.keepAwake.checked);
 a.visible(true);
 assert.equal(a.locks.length,0);
 await a.api.start();
 a.visible(true);
 assert.equal(a.locks.length,1);
 a.visible(false);
 assert(a.locks[0].released);
 a.visible(true);await tick();
 assert.equal(a.locks.length,2);
 a.root.dispatchEvent(new Event('pagehide'));
 assert(a.locks[1].released);
 a.root.dispatchEvent(new Event('pageshow'));await tick();
 assert.equal(a.locks.length,3);
 await a.api.set(false);
 assert(a.locks[2].released);
 a.visible(true);assert.equal(a.locks.length,3);
 const pc=setup('Windows');
 await pc.api.start();assert.equal(pc.locks.length,0);
 await pc.api.set(true);assert.equal(pc.locks.length,1);
 assert(setup('iPhone').fields.keepAwake.checked);
 assert(setup('Android',null).fields.keepAwake.disabled);
 const denied=setup('Android',async()=>{throw Error()});
 await denied.api.start();assert.match(denied.fields.wakeHint.textContent,/절전/);
 let finish,released=false;
 const slow=setup('Android',()=>new Promise(resolve=>finish=resolve));
 const pending=slow.api.start();await slow.api.set(false);
 finish({release:async()=>{released=true}});await pending;assert(released);
 assert.equal(AppSettings.normalize({keepAwake:false}).keepAwake,false);
 assert.equal(AppSettings.normalize({}).keepAwake,null);
 console.log('Reader wake checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
