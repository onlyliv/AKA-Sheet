/* Metadata only in D1. Learning data remains in Drive; all publishers are fenced. */
export function createSyncService({S,google,digest,json,Failure,object,body}){
 const BASE='https://www.googleapis.com/drive/v3/files',UPLOAD='https://www.googleapis.com/upload/drive/v3/files',DAY=86400000;
 const key=(env,row)=>digest(env.GOOGLE_CLIENT_ID+'\n'+row.subject);
 const size=s=>new TextEncoder().encode(s).length;
 async function account(env,row){const id=await key(env,row);await env.DB.prepare('INSERT INTO drive_sync_accounts (account) VALUES (?) ON CONFLICT DO NOTHING').bind(id).run();return env.DB.prepare('SELECT * FROM drive_sync_accounts WHERE account = ?').bind(id).first()}
 async function exclusive(env,row,fn,management=false){const a=await account(env,row),token=crypto.randomUUID();const acquired=await env.DB.prepare('INSERT INTO drive_sync_leases (account, token, until_at) VALUES (?, ?, ?) ON CONFLICT(account) DO UPDATE SET token = excluded.token, until_at = excluded.until_at WHERE drive_sync_leases.until_at < ? RETURNING token').bind(a.account,token,Date.now()+120000,Date.now()).first();if(!acquired)throw new Failure(409,'다른 기기에서 동기화 중입니다. 다음 주기에 다시 확인합니다.');const guard=async()=>{const r=await env.DB.prepare('UPDATE drive_sync_leases SET until_at = ? WHERE account = ? AND token = ? AND until_at > ?').bind(Date.now()+120000,a.account,token,Date.now()).run();if(!r.meta?.changes)throw new Failure(409,'동기화 작업이 변경되었습니다. 다음 주기에 다시 확인합니다.')};try{
  const current=await account(env,row);
  if(row.id&&!await env.DB.prepare('SELECT id FROM drive_credentials WHERE id=? AND subject=?').bind(row.id,row.subject).first())throw new Failure(401,'Google 연결이 해제됐습니다. 다시 연결해 주세요.');
  if(!management&&current.manifest&&JSON.parse(current.manifest).deleting)throw new Failure(409,'클라우드 삭제가 중단되었습니다. 설정에서 삭제를 완료하세요.');
  return await fn(current,guard,token)
 }finally{await env.DB.prepare('DELETE FROM drive_sync_leases WHERE account = ? AND token = ?').bind(a.account,token).run()}}
 async function save(env,a,m,token,revision=a.revision){const r=await env.DB.prepare('UPDATE drive_sync_accounts SET manifest = ?, revision = ?, scanned_at = ? WHERE account = ? AND EXISTS (SELECT 1 FROM drive_sync_leases WHERE account = ? AND token = ? AND until_at > ?)').bind(JSON.stringify(m),revision,a.scanned_at,a.account,a.account,token,Date.now()).run();if(!r.meta?.changes)throw new Failure(409,'동기화 기록이 변경되어 중단했습니다.');a.manifest=JSON.stringify(m);a.revision=revision}
 async function list(env,row,guard){let files=[],pageToken;do{await guard();const q=new URLSearchParams({spaces:'appDataFolder',q:"trashed = false and (appProperties has { key='akaSync' and value='v1' } or appProperties has { key='akaSync' and value='v2' })",fields:'nextPageToken,files(id,size,appProperties,modifiedTime)',pageSize:'100'});if(pageToken)q.set('pageToken',pageToken);const result=await (await google(env,row,BASE+'?'+q)).json();files.push(...result.files);if(files.length>2000)throw new Failure(413,'기존 동기화 파일이 많아 안전한 이전을 중단했습니다.');pageToken=result.nextPageToken}while(pageToken);return files}
 async function read(env,row,file,guard){if(Number(file.size)>25*1024*1024)throw new Failure(413,'동기화 파일 용량을 초과했습니다.');const text=await unpack(env,row,file.id,guard);if(size(text)>25*1024*1024||file.hash&&await digest(text)!==file.hash)throw new Failure(409,'파일이 갱신 중이거나 검증에 실패했습니다. 다음 주기에 다시 확인합니다.');return text}
 async function writeRaw(env,row,text,metadata,id,guard){await guard();const boundary='aka-'+crypto.randomUUID(),data='--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+text+'\r\n--'+boundary+'--';if(size(text)>25*1024*1024)throw new Failure(413,'동기화 파일 용량을 초과했습니다.');const result=await (await google(env,row,UPLOAD+(id?'/'+id:'')+'?uploadType=multipart&fields=id',{method:id?'PATCH':'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body:data})).json();return {id:result.id,hash:await digest(text),size:size(text)}}
 // Keep client-visible hashes, sizes and the sync protocol tied to the original JSON.
 const limit=25*1024*1024,partLength=4*1024*1024;
 const invalid=()=>new Failure(409,'동기화 파일 검증 실패');
 async function media(env,row,id,guard){
  if(!/^[A-Za-z0-9_-]{1,256}$/.test(id))throw invalid();
  await guard();
  const response=await google(env,row,BASE+'/'+id+'?alt=media');
  const text=await response.text();
  if(size(text)>limit)throw invalid();
  return text
 }
 async function unpack(env,row,id,guard){
  const text=await media(env,row,id,guard);
  if(!text.startsWith('{"format":"aka-drive-gzip",'))return text;
  const doc=JSON.parse(text);
  if(!Number.isInteger(doc.bytes)||doc.bytes<1||doc.bytes>limit||typeof doc.payload!=='string'||!Array.isArray(doc.parts)||doc.parts.length>6)throw invalid();
  const chunks=[doc.payload];let length=doc.payload.length;
  for(const part of doc.parts){
   const payload=await media(env,row,part.id,guard);
   if((length+=payload.length)>limit||await digest(payload)!==part.hash)throw invalid();
   chunks.push(payload)
  }
  const reader=new Blob(chunks.map(c=>Uint8Array.from(atob(c),v=>v.charCodeAt(0)))).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true}),out=[];let n=0;
  try{
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    if((n+=value.length)>doc.bytes)throw invalid();
    out.push(decoder.decode(value,{stream:true}))
   }
   const original=out.join('')+decoder.decode();
   if(n!==doc.bytes||await digest(original)!==doc.hash)throw invalid();
   return original
  }finally{await reader.cancel().catch(()=>{})}
 }
 async function write(env,row,text,metadata,id,guard){
  const bytes=size(text),kind=metadata.appProperties.kind;
  if(bytes>limit)throw new Failure(413,'동기화 파일 용량을 초과했습니다.');
  if(bytes<65536||!['snapshot','journal'].includes(kind)||typeof CompressionStream!=='function')return writeRaw(env,row,text,metadata,id,guard);
  const stream=new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const buf=new Uint8Array(await new Response(stream).arrayBuffer());
  if(buf.length*4/3+2048>=bytes)return writeRaw(env,row,text,metadata,id,guard);
  const blocks=[];
  for(let i=0;i<buf.length;i+=24576)blocks.push(btoa(String.fromCharCode(...buf.subarray(i,i+24576))));
  const data=blocks.join(''),hash=await digest(text),parts=[];
  // Only immutable checkpoints get child files. Journal slots are replaced atomically.
  const step=kind==='snapshot'?partLength:data.length;
  for(let i=step;i<data.length;i+=step){
   const value=data.slice(i,i+step);
   const part=await writeRaw(env,row,value,meta('AKA-Sheet-part-'+crypto.randomUUID(),'part'),null,guard);
   if(await digest(await media(env,row,part.id,guard))!==part.hash)throw invalid();
   parts.push(part)
  }
  const packed=JSON.stringify({format:'aka-drive-gzip',bytes,hash,payload:data.slice(0,step),parts});
  const file=await writeRaw(env,row,packed,metadata,id,guard);
  return {id:file.id,hash,size:bytes,parts:parts.map(p=>p.id)}
 }
 const meta=(name,kind,extra={},create=true)=>({name,...(create?{parents:['appDataFolder']}:{}),mimeType:'application/json',appProperties:{akaSync:'v2',kind,...extra}});
 async function graph(env,row,m,guard){const files=[m.snapshot,...Object.values(m.devices||{}).map(d=>d.file)].filter(Boolean);const ops=[];for(const file of files)ops.push(...await S.decode(await read(env,row,file,guard)));return S.join([],ops)}
 async function publishIndex(env,row,m,guard){const index=await write(env,row,JSON.stringify({format:'aka-sheet-index',schema:2,...m}),meta('AKA-Sheet-index.json','index',{},!m.index),m.index?.id,guard);m.index=index}
 async function checkpoint(env,row,a,m,ops,guard,token){await S.project(ops);const text=await S.encode(S.compact(ops)),file=await write(env,row,text,meta('AKA-Sheet-state-'+crypto.randomUUID()+'.json','snapshot'),null,guard);await S.decode(await read(env,row,file,guard));const backups=[m.snapshot,...m.backups||[]].filter(Boolean),expired=backups.slice(2);const next={...m,generation:(m.generation||0)+1,snapshot:file,backups:backups.slice(0,2),compactedAt:Date.now(),garbage:[...m.garbage||[],...expired.flatMap(f=>[f.id,...(f.parts||[])])],checkpointBytes:size(text)};await publishIndex(env,row,next,guard);await save(env,a,next,token,a.revision+1);return next}
 async function initialize(env,row,a,guard,token,force){let m=a.manifest?JSON.parse(a.manifest):null;if(m&&!force)return m;const files=await list(env,row,guard);a.scanned_at=Date.now();if(!m){const indexes=files.filter(f=>f.appProperties?.kind==='index').sort((a,b)=>b.modifiedTime.localeCompare(a.modifiedTime));if(indexes.length){const candidate=JSON.parse(await read(env,row,indexes[0],guard));if(candidate.format!=='aka-sheet-index'||candidate.schema!==2)throw new Failure(409,'관리 파일 검증에 실패했습니다.');m={...candidate,index:{id:indexes[0].id}};}}
 if(m?.snapshot&&!files.some(f=>f.id===m.snapshot.id))throw new Failure(409,'Drive의 최신 복구 파일을 찾지 못했습니다. 기기 데이터는 유지됩니다.');
 if(!m)m={generation:0,devices:{},backups:[],legacyIds:[],garbage:[],compactedAt:0};
 if(!a.manifest&&a.revision>=1e12)m.resetAt=a.revision;
 // Daily indexes may reference a slot already reused by a newer journal.
 // Reconcile sequence numbers first, then validate the complete graph before caching.
 let recovered=false;
 // Recover successful journal writes whose acknowledgement/index update was interrupted.
 for(const f of files.filter(f=>f.appProperties?.kind==='journal').sort((a,b)=>Number(a.appProperties.seq)-Number(b.appProperties.seq))){const p=f.appProperties,seq=Number(p.seq);if(!/^[a-zA-Z0-9-]{1,100}$/.test(p.device||'')||!Number.isInteger(seq)||seq<1)continue;if(seq>(m.devices[p.device]?.seq||0)){recovered=true;const text=await read(env,row,f,guard);await S.decode(text);const prior=m.devices[p.device]||{};m.devices[p.device]={...prior,seq,batch:p.batch,file:{id:f.id,size:size(text),hash:await digest(text)},slots:Object.assign([...(prior.slots||[])],{[seq%2]:f.id})}}}
 const legacy=files.filter(f=>f.appProperties?.akaSync==='v1'&&!(m.legacyIds||[]).includes(f.id));if(legacy.length||!m.snapshot){let ops=await graph(env,row,m,guard);for(let i=0;i<legacy.length;i+=4){const chunk=await Promise.all(legacy.slice(i,i+4).map(async f=>S.decode(await read(env,row,f,guard))));ops=S.join(ops,chunk.flat())}m.legacyIds=[...m.legacyIds||[],...legacy.map(f=>f.id)];m.garbage=[...m.garbage||[],...legacy.map(f=>f.id)];if(!m.snapshot&&legacy.length){m.snapshot=await write(env,row,await S.encode(ops),meta('AKA-Sheet-migration-backup.json','snapshot'),null,guard)}m=await checkpoint(env,row,a,m,ops,guard,token)}else{
   if(!a.manifest||recovered)await graph(env,row,m,guard);
   await save(env,a,m,token,a.revision+1);
 }
 return m}
 async function cleanup(env,row,a,m,guard,token){const active=new Set([m.index?.id,m.snapshot?.id,...(m.snapshot?.parts||[]),...(m.backups||[]).flatMap(f=>[f.id,...(f.parts||[])]),...Object.values(m.devices).flatMap(d=>d.slots||[])]);let changed=false;for(const id of (m.garbage||[]).slice(0,8)){if(active.has(id))continue;await guard();await google(env,row,BASE+'/'+id,{method:'DELETE'});m.garbage=m.garbage.filter(x=>x!==id);changed=true}if(changed)await save(env,a,m,token);return m}
 // Only list this app's tagged sync and backup files. Never accept file IDs from a client.
 async function inventory(env,row,guard){
  const files=(await list(env,row,guard)).filter(f=>['v1','v2'].includes(f.appProperties?.akaSync));
  files.sort((x,y)=>x.id.localeCompare(y.id));
  const signature=await digest(JSON.stringify([row.id,files.map(f=>[f.id,f.modifiedTime,f.size])]));
  return {files,signature,bytes:files.reduce((n,f)=>n+Number(f.size||0),0),count:files.length};
 }
 async function manage(request,env,row,path){
  const input=await object(request);
  return exclusive(env,row,async(a,guard,token)=>{
   const current=await inventory(env,row,guard);
   const {signature,count,bytes}=current;
   if(path==='storage')return json({signature,count,bytes});
   if(input.confirm!=='DELETE_AKA_SYNC'||input.signature!==signature)
    throw new Failure(409,'목록이 변경되었습니다. 저장 용량을 다시 확인해 주세요.');
   // A durable fence prevents partially deleted snapshots from being used for a merge.
   await save(env,a,{deleting:true},token);
   await env.DB.prepare('DELETE FROM drive_credentials WHERE subject = ? AND id <> ?').bind(row.subject,row.id).run();
   const chunk=current.files.slice(0,12);
   for(const file of chunk){
    await guard();
    await google(env,row,BASE+'/'+encodeURIComponent(file.id),{method:'DELETE'});
   }
   const remaining=await inventory(env,row,guard);
   if(remaining.count){
    const expected=current.files.slice(chunk.length);
    if(remaining.count!==expected.length||remaining.files.some((f,i)=>f.id!==expected[i].id||f.modifiedTime!==expected[i].modifiedTime||f.size!==expected[i].size))
     throw new Failure(409,'목록이 변경되었습니다. 저장 용량을 다시 확인해 주세요.');
    return json({done:false,signature:remaining.signature,count:remaining.count,bytes:remaining.bytes});
   }
   await guard();
   // Keep only a reset timestamp so reconnecting devices discard stale upload queues.
   const resetAt=Date.now();
   await env.DB.batch([
    env.DB.prepare('DELETE FROM drive_sync_batches WHERE account = ?').bind(a.account),
    env.DB.prepare('DELETE FROM drive_sync_stats WHERE account = ?').bind(a.account),
    env.DB.prepare('DELETE FROM drive_credentials WHERE subject = ?').bind(row.subject),
    env.DB.prepare('UPDATE drive_sync_accounts SET manifest=NULL,revision=?,scanned_at=0 WHERE account=?').bind(resetAt,a.account)
   ]);
   return json({done:true,count:0,bytes:0,resetAt});
  },true);
 }
 async function service(request,env,row,path){const a=await account(env,row);if(path==='storage'||path==='erase')return manage(request,env,row,path);
 if(path==='head'){
 const record=a.manifest&&JSON.parse(a.manifest);
 if(record?.deleting)throw new Failure(409,'클라우드 삭제가 중단되었습니다. 설정에서 삭제를 완료하세요.');
 const stats=await env.DB.prepare('SELECT kind, sum(count) AS count FROM drive_sync_stats WHERE account = ? GROUP BY kind').bind(a.account).all();return json({resetAt:record?.resetAt||(!record&&a.revision>=1e12?a.revision:0),revision:a.revision,initialized:!!a.manifest,maintenanceDue:a.manifest&&((JSON.parse(a.manifest).garbage||[]).length>0||Object.values(JSON.parse(a.manifest).devices||{}).some(d=>(d.uploadedAt||0)>(JSON.parse(a.manifest).compactedAt||0))&&(Date.now()-JSON.parse(a.manifest).compactedAt>=DAY||Object.values(JSON.parse(a.manifest).devices).reduce((n,d)=>n+Number(d.file?.size||0),0)>=5*1024*1024)),stats:stats.results||[]})}
 if(path==='manifest'){const value=await object(request);return exclusive(env,row,async(a,guard,token)=>{const force=!a.manifest||value.force&&Date.now()-a.scanned_at>=1800000,m=await initialize(env,row,a,guard,token,force);return json({revision:a.revision,manifest:m})})}
 if(path==='push'){const input=JSON.parse(await body(request,27*1024*1024));if(!/^[a-zA-Z0-9-]{1,100}$/.test(input.device||'')||!/^[a-zA-Z0-9-]{1,100}$/.test(input.batch||'')||!Number.isInteger(input.seq)||input.seq<1||typeof input.text!=='string'||input.hash!==await digest(input.text))throw new Failure(400,'전송 묶음 검증에 실패했습니다.');const incoming=await S.decode(input.text);S.check(incoming,true);return exclusive(env,row,async(a,guard,token)=>{if(!a.manifest)throw new Failure(409,'이전 기록을 먼저 불러와야 합니다.');let m=JSON.parse(a.manifest),device=m.devices[input.device]||{seq:0,slots:[]};const prior=await env.DB.prepare('SELECT * FROM drive_sync_batches WHERE account = ? AND device = ? AND batch = ?').bind(a.account,input.device,input.batch).first();if(prior&&prior.hash!==input.hash)throw new Failure(409,'같은 전송 묶음의 내용이 다릅니다.');if(prior?.status==='done')return json({accepted:true,revision:a.revision,seq:prior.seq,file:{id:prior.file_id,hash:input.hash,size:size(input.text)}});if(input.seq<=device.seq){if(input.batch===device.batch)return json({accepted:true,revision:a.revision,seq:device.seq,file:device.file});throw new Failure(409,'기기 전송 순서가 변경되었습니다. 다시 확인합니다.')}
 if(Date.now()-(device.uploadedAt||0)<300000&&!prior)return json({accepted:false,deferred:true,revision:a.revision});
 const slot=input.seq%2,target=device.slots[slot]||prior?.file_id;await env.DB.prepare("INSERT INTO drive_sync_batches (account,device,batch,seq,hash,file_id,status) VALUES (?,?,?,?,?,?,'pending') ON CONFLICT DO NOTHING").bind(a.account,input.device,input.batch,input.seq,input.hash,target||null).run();let recovered=target;if(prior&&!target){const files=await list(env,row,guard);recovered=files.find(f=>f.appProperties?.batch===input.batch)?.id}
 const file=await write(env,row,input.text,meta('AKA-Sheet-device-'+input.device+'-'+slot+'.json','journal',{device:input.device,seq:String(input.seq),batch:input.batch},!recovered),recovered,guard);const slots=[...device.slots];slots[slot]=file.id;m.devices[input.device]={seq:input.seq,batch:input.batch,file,slots,uploadedAt:Date.now()};await save(env,a,m,token,a.revision+1);await env.DB.prepare("UPDATE drive_sync_batches SET status='done', file_id=? WHERE account=? AND device=? AND batch=?").bind(file.id,a.account,input.device,input.batch).run();return json({accepted:true,revision:a.revision,seq:input.seq,file})})}
 if(path==='maintain'){return exclusive(env,row,async(a,guard,token)=>{if(!a.manifest)return json({ok:true});let m=JSON.parse(a.manifest);const journalBytes=Object.values(m.devices).reduce((n,d)=>n+Number(d.file?.size||0),0),changed=Object.values(m.devices).some(d=>(d.uploadedAt||0)>(m.compactedAt||0));if(changed&&(Date.now()-m.compactedAt>=DAY||journalBytes>=5*1024*1024))m=await checkpoint(env,row,a,m,await graph(env,row,m,guard),guard,token);m=await cleanup(env,row,a,m,guard,token);return json({ok:true,revision:a.revision})})}
 throw new Failure(404,'지원하지 않는 동기화 요청입니다.');
 };
 service.readText=(env,row,id)=>unpack(env,row,id,async()=>{});
 return service;
}
