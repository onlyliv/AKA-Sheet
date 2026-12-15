const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),crypto=require('node:crypto');
(async()=>{const {createEngine}=await import('../server/sync-engine.mjs'),{createSyncService}=await import('../server/sync-service.mjs'),S=createEngine(),db=new DatabaseSync(':memory:');for(const f of ['0000_drive_credentials','0001_sync_v2'])db.exec(fs.readFileSync('drizzle/'+f+'.sql','utf8'));const DB={prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args)||null},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}}},async all(){return {results:db.prepare(sql).all(...args)}}}}}}};
let clock=Date.now(),serial=0,calls=0,failDelete=false,failWrite=false;const originalNow=Date.now;Date.now=()=>clock;const files=new Map(),digest=async s=>crypto.createHash('sha256').update(s).digest('hex');class Failure extends Error{constructor(status,message){super(message);this.status=status}}const body=async r=>r.text(),object=async r=>r.json(),json=(v,status=200)=>Response.json(v,{status});const google=async(env,row,url,opt={})=>{calls++;const u=new URL(url),id=u.pathname.split('/').at(-1);if(opt.method==='DELETE'){if(failDelete){failDelete=false;throw Error('delete interrupted')}files.delete(id);return new Response(null,{status:204})}if(u.pathname.includes('/upload/')){if(failWrite)throw Error('network fail');const boundary=opt.headers['Content-Type'].split('boundary=')[1],parts=opt.body.split('--'+boundary),metadata=JSON.parse(parts[1].split('\r\n\r\n')[1].trim()),text=parts[2].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/,'');let file;if(opt.method==='PATCH'){file=files.get(id);assert(file,'update must not create missing file')}else{file={id:'f'+(++serial)};files.set(file.id,file)}Object.assign(file,{text,appProperties:metadata.appProperties,size:Buffer.byteLength(text),modifiedTime:new Date(clock).toISOString()});return Response.json({id:file.id})}if(u.searchParams.get('alt')==='media'){assert(files.has(id),'read existing file');return new Response(files.get(id).text)}return Response.json({files:[...files.values()].map(({text,...file})=>file)})};
const service=createSyncService({S,google,digest,json,Failure,body,object}),env={DB,GOOGLE_CLIENT_ID:'test'},row={subject:'same-account'},run=(path,data={})=>service(new Request('https://beta.example/'+path,{method:'POST',body:JSON.stringify(data)}),env,row,path),data=async(path,input)=> (await run(path,input)).json();
const mark=color=>({id:'mark',book:'file-v1:book',color,anchors:[{page:'1',kind:'page',rect:{x:.1,y:.1,w:.1,h:.1}}]}),first={id:'op1',group:'marks',entity:'mark',time:1,parents:[],value:mark('red')};files.set('legacy',{id:'legacy',text:await S.encode([first]),size:10,appProperties:{akaSync:'v1'},modifiedTime:new Date(clock).toISOString()});
let prior='op1',journal=[],lastBatch;try{let m=await data('manifest',{force:true});assert(m.manifest.snapshot&&m.manifest.backups.length===1);assert(files.has('legacy'),'legacy retained until verified checkpoint and later maintenance');const initialCalls=calls;for(let i=0;i<50;i++)await data('head');assert.equal(calls,initialCalls,'idle head checks make zero Drive calls');await data('manifest',{force:false});assert.equal(calls,initialCalls,'metadata pull does not list Drive');
for(let seq=1;seq<=8;seq++){clock+=300000;const op={id:'op'+(seq+1),group:'marks',entity:'mark',time:clock,parents:[prior],value:mark(seq%2?'green':'blue')};prior=op.id;journal.push(op);const text=await S.encode(S.compact(journal,true));lastBatch={device:'device-a',batch:'batch-'+seq,seq,text,hash:await digest(text)};const result=await data('push',lastBatch);assert(result.accepted);const n=calls;assert((await data('push',lastBatch)).accepted);assert.equal(calls,n,'lost acknowledgement retries are idempotent');assert.equal([...files.values()].filter(f=>f.appProperties?.kind==='journal').length,Math.min(seq,2),'two bounded device slots');}
await assert.rejects(data('push',{...lastBatch,batch:'stale-batch',seq:1}),e=>e.status===409);
}catch(e){if(e.status!==409)throw e}
try{const before=await data('manifest',{force:false});clock+=86400000;await data('maintain');const after=await data('manifest',{force:false});assert(after.manifest.generation>before.manifest.generation);assert(!files.has('legacy'));assert(after.manifest.backups.length<=2);const snapshot=await S.decode(files.get(after.manifest.snapshot.id).text);assert(snapshot.some(o=>o.pruned),'superseded bodies compacted, ancestry retained');const view=await S.project(snapshot);assert.equal(view.data.marks.length,1);
// A long-offline edit based on the pre-compaction version survives as a conflict.
const offline={id:'offline-edit',group:'marks',entity:'mark',time:2,parents:['op1'],value:mark('red')},text=await S.encode([offline]);await data('push',{device:'device-b',batch:'offline-batch',seq:1,text,hash:await digest(text)});const next=await data('manifest',{force:false}),ops=await S.decode(files.get(next.manifest.snapshot.id).text);for(const d of Object.values(next.manifest.devices))ops.push(...await S.decode(files.get(d.file.id).text));assert.equal((await S.project(S.join([],ops))).data.marks.length,2,'old device cannot replace newer edit');
const cloud=JSON.stringify([...files]);failWrite=true;clock+=300000;await assert.rejects(data('push',{...lastBatch,batch:'failure',seq:9}),/network fail/);assert.equal(JSON.stringify([...files]),cloud);failWrite=false;
// A fresh server sees the daily index after both journal slots rotated.
for(const seq of [9,10]){
  clock+=300000;
  const op={...first,id:'op'+(seq+1),time:clock,parents:[prior],value:mark('green')};
  journal.push(op);prior=op.id;
  const text=await S.encode(S.compact(journal,true));
  await data('push',{device:'device-a',batch:'rotate-'+seq,seq,text,hash:await digest(text)});
}
const resetCache=()=>db.exec('UPDATE drive_sync_accounts SET manifest=NULL,scanned_at=0');
resetCache();
const originalFiles=JSON.stringify([...files]);
const restored=(await data('manifest')).manifest;
const latest=restored.devices['device-a'];
assert.equal(latest.seq,10);
assert.equal(latest.file.id,after.manifest.devices['device-a'].file.id);
assert.equal(latest.file.hash,await digest(files.get(latest.file.id).text));
assert.equal(restored.devices['device-b'].seq,1);
assert.equal(JSON.stringify([...files]),originalFiles);
resetCache();
files.get(restored.snapshot.id).text+=' ';
await assert.rejects(data('manifest'),e=>e.status===409);
assert.equal(db.prepare('SELECT manifest FROM drive_sync_accounts').get().manifest,null);
// Cloud removal only touches the current subject and verified app files.
row.id='one';
for(const [id,subject] of [['one',row.subject],['two',row.subject],['other','unrelated']])
 db.prepare("INSERT INTO drive_credentials VALUES (?,'owner',?,'mock',?)").run(id,subject,clock+500000);
DB.batch=async statements=>{for(const statement of statements)await statement.run()};
files.set('keep',{id:'keep',size:1024,appProperties:{akaSync:'other'}});
for(let i=0;i<16;i++)files.set('old'+i,{id:'old'+i,size:3,appProperties:{akaSync:'v1'}});
let usage=await data('storage');
assert.equal(usage.count,files.size-1);
const erase=signature=>data('erase',{signature,confirm:'DELETE_AKA_SYNC'});
await assert.rejects(data('erase',{signature:usage.signature}),e=>e.status===409);
files.get('old1').size=4;
await assert.rejects(erase(usage.signature),e=>e.status===409);
assert.equal(files.size,usage.count+1);
usage=await data('storage');
failDelete=true;
await assert.rejects(erase(usage.signature),/delete interrupted/);
await assert.rejects(data('manifest'),e=>e.status===409);
await assert.rejects(data('head'),e=>e.status===409);
assert(!db.prepare("SELECT id FROM drive_credentials WHERE id='two'").get());
let progress=await erase((await data('storage')).signature);
assert.equal(progress.done,false);
while(!progress.done)progress=await erase(progress.signature);
assert.deepEqual([...files.keys()],['keep']);
assert.deepEqual(db.prepare('SELECT id FROM drive_credentials').all().map(r=>r.id),['other']);
assert.equal(db.prepare('SELECT count(*) AS n FROM drive_sync_batches').get().n,0);
assert.equal(db.prepare('SELECT manifest FROM drive_sync_accounts').get().manifest,null);
await assert.rejects(data('manifest'),e=>e.status===401);
row.id='new';
db.prepare("INSERT INTO drive_credentials VALUES ('new','owner',?,'mock',?)").run(row.subject,clock+500000);
assert.equal((await data('head')).resetAt,clock);
assert.equal((await data('manifest')).manifest.resetAt,clock);
console.log('drive-v2-server: idle zero Drive calls, legacy migration, bounded device slots, idempotency, safe compaction, old device conflicts and failed-write preservation passed');}finally{Date.now=originalNow;db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
