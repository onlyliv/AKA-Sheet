var L_drive_sync_js=globalThis.I18n||{t:(s,v)=>v?s.replace(/\{(\w+)\}/g,(m,k)=>v[k]??m):s,error:s=>s,locale:undefined};
(function(root){
 'use strict';
 const C=UserDataCore,S=SyncCore,D=DriveClient,E=id=>document.getElementById(id),CONFIG='drivePreferences';
 let config={},account='',working=false,sdkReady=false,pending=false,recovery=false,initializing=true,lastError='',applyTimer,applying=false,lastActivity=0;
 let progressText=L_drive_sync_js.t("변경 여부 확인 중…");
 let firstReview=null,firstBackup=false,firstApplied=false;
 let queuedChanges=0,capturedAtStartup=false,leader=false,releaseLeader=null,leaderAttempt=false;
 const downloads=new Map(),clientId=()=>root.AKA_DRIVE_CONFIG?.clientId||config.clientId||'',stateKey=()=> 'driveState:'+(account||config.account||config.lastAccount||'unlinked');
 const lock=fn=>navigator.locks?navigator.locks.request('aka-drive-sync-v1',fn):Promise.reject(Error(L_drive_sync_js.t("이 브라우저는 안전한 동기화 잠금을 지원하지 않습니다.")));
 const policy=AutoSyncPolicy.create({run:reason=>sync(reason==='manual',reason),enabled:()=>!!config.auto&&!!account&&D.ready()&&navigator.onLine&&!recovery,changed:()=>statusUI()});
 function statusUI(){const node=E('driveSidebarStatus');if(!node)return;const text=initializing?L_drive_sync_js.t("Google 연결 확인 중…"):recovery?L_drive_sync_js.t("기기 데이터 복구 필요 · 설정 확인"):!navigator.onLine?L_drive_sync_js.t("오프라인 · 기기에 저장 중"):!account?(config.account?L_drive_sync_js.t("Google 재연결 필요"):L_drive_sync_js.t("Google 로그인 필요")):!D.ready()?L_drive_sync_js.t("Google 재연결 필요"):firstReview?L_drive_sync_js.t("첫 동기화 병합 확인 필요 · 설정 열기"):applying?L_drive_sync_js.t("받은 변경을 기기에 적용 중…"):working?progressText:lastError?L_drive_sync_js.t("클라우드 동기화 실패 · 설정 확인"):!config.auto?L_drive_sync_js.t("자동 동기화 꺼짐 · 기기 저장 유지"):pending?L_drive_sync_js.t("받은 변경 적용 대기 · 사용 중인 작업 후 반영"):queuedChanges>0||policy.dirty()?L_drive_sync_js.t("기기에 저장됨 · 자동 동기화 대기 중"):config.lastSync?L_drive_sync_js.t("클라우드 동기화 완료 · ")+new Date(config.lastSync).toLocaleTimeString(L_drive_sync_js.locale,{hour:'2-digit',minute:'2-digit'}):L_drive_sync_js.t("첫 클라우드 동기화 대기");if(node.textContent!=='☁ '+text)node.textContent='☁ '+text;node.title=lastError||text;node.dataset.error=String(!!lastError)}
 function message(text,error=false,phase){if(phase)progressText=phase;E('driveStatus').textContent=text;E('driveStatus').dataset.error=String(error);lastError=error?text:'';statusUI()}
 let inventory=null;
 function management(disabled){
  const panel=E('driveStorage');
  if(!panel)return;
  panel.hidden=!account||!D.serverMode?.()||!D.ready();
  if(!inventory||inventory.owner!==account){
   inventory=null;
   E('driveUsage').textContent=L_drive_sync_js.t('동기화 파일과 복구본의 크기를 확인할 수 있습니다.');
  }
  E('driveMeasure').disabled=disabled||!navigator.onLine;
  E('driveErase').disabled=disabled||!inventory||!navigator.onLine||recovery;
 }
 async function measure(){
  if(working||applying||!account||!D.ready())return;
  working=true;inventory=null;ui();
  try{
   const value=await D.storage();
   inventory={...value,owner:account};
   E('driveUsage').textContent=L_drive_sync_js.t('파일 {count}개 · {size} KB',{count:value.count,size:(value.bytes/1024).toLocaleString(L_drive_sync_js.locale,{maximumFractionDigits:2})});
  }catch(e){message(L_drive_sync_js.error(e.message),true)}
  finally{working=false;ui()}
 }
 async function resetJournal(){
  await C.exclusive(async()=>{
   for(const key of [stateKey(),reviewKey(),cacheKey()])await C.metaPut(key,null);
  });
  downloads.clear();firstReview=null;firstBackup=false;pending=false;capturedAtStartup=false;queuedChanges=0;
  delete config.lastSync;
  if(E('driveChanges'))E('driveChanges').textContent='';
  if(E('driveMetrics'))E('driveMetrics').textContent='';
 }
 async function erase(){
  if(working||applying||recovery||!account||!D.ready()||inventory?.owner!==account)return;
  const t=L_drive_sync_js.t;
  if(!root.confirm([E('driveAccount').textContent,E('driveUsage').textContent,t('Drive의 학습 데이터와 복구본을 영구 삭제할까요? 모든 정식판 기기의 연결이 해제됩니다. 기기 데이터와 로컬 백업은 유지됩니다. 이 작업은 되돌릴 수 없습니다.')].join('\n\n')))return;
  working=true;relinquish();clearTimeout(applyTimer);
  let batch=inventory;
  inventory=null;config.auto=config.autoV2=false;ui();
  try{
   await C.metaPut(CONFIG,config);broadcastControl();
   await lock(async()=>{
    do{
     message(t('클라우드 데이터 삭제 중…'),false,t('클라우드 데이터 삭제 중…'));
     batch=await D.erase(batch.signature);
    }while(!batch.done&&batch.signature);
    if(!batch.done)throw Error(t('삭제 결과를 확인하지 못했습니다.'));
    await resetJournal();
    config.lastAccount=account;delete config.account;account='';
    await C.metaPut(CONFIG,config);broadcastControl();
   });
   message(t('클라우드 데이터를 삭제하고 연결을 해제했습니다. 기기 데이터는 유지됩니다.'));
  }catch(e){message(t('삭제 결과를 확인하지 못했습니다. 자동 동기화를 끄고 중단했습니다. 저장 용량을 다시 확인하세요.')+' '+L_drive_sync_js.error(e.message),true)}
  finally{working=false;ui()}
 }
 function ui(){const disabled=working||applying||initializing;management(disabled);E('driveConnect').disabled=disabled||!sdkReady||!navigator.onLine;E('driveConnect').textContent=!sdkReady?L_drive_sync_js.t("Google 로그인 준비 중…"):account&&D.ready()?L_drive_sync_js.t("Google 계정 다시 연결"):config.account?L_drive_sync_js.t("Google 재연결"):L_drive_sync_js.t("Google 로그인");E('driveDisconnect').disabled=disabled||!config.account;E('driveAuto').checked=config.auto!==false;E('driveAuto').disabled=disabled;E('driveRecovery').hidden=!recovery;E('driveAccount').textContent=account?L_drive_sync_js.t("연결 계정")+(D.email?.()?" · "+D.email():""):config.account?L_drive_sync_js.t("Google 재연결 필요"):L_drive_sync_js.t("연결되지 않음");E('driveLastSync').textContent=config.lastSync?new Date(config.lastSync).toLocaleString(L_drive_sync_js.locale):L_drive_sync_js.t("아직 동기화하지 않음");if(E('driveFirstReview')){E('driveFirstReview').hidden=!firstReview;E('driveFirstApprove').disabled=disabled;E('driveFirstRefresh').hidden=!firstReview;E('driveFirstRefresh').disabled=disabled;E('driveFirstBackups').hidden=!firstBackup;E('driveFirstLocalBackup').disabled=E('driveFirstCloudBackup').disabled=disabled;if(firstReview){const v=firstReview.stats;E('driveFirstSummary').textContent=L_drive_sync_js.t("추가 {added}개 · 충돌 보존 {conflicts}개 · 삭제 유지 {deleted}개 · 클라우드 위치 유지 {positions}개",v)}}statusUI()}
 function editing(ignoreActivity=false){return (typeof busy!=='undefined'&&busy)||root.Notes?.isActive()||root.ReaderSelection?.isSelect?.()||root.ReaderSelection?.isPreparing?.()||root.BetaTranslation?.isRunning()||root.Highlights?.isActive()||!ignoreActivity&&Date.now()-lastActivity<1500||[...document.querySelectorAll('dialog[open]')].some(d=>d.id!=='settingsDialog')}
 async function prepare(){try{await D.prepare();sdkReady=true}catch(e){message(L_drive_sync_js.error(e.message),true)}ui()}
 function connect(){if(working||!sdkReady)return;inventory=null;working=true;policy.stop();ui();message(L_drive_sync_js.t("Google 계정 연결 중…"),false,L_drive_sync_js.t("Google 계정 연결 중…"));D.connect(clientId()).then(async sub=>{if(account!==sub){downloads.clear();firstReview=null;firstBackup=false;}capturedAtStartup=false;account=sub;config.account=sub;config.lastAccount=sub;config.clientId=clientId();await C.metaPut(CONFIG,config);message(config.auto?L_drive_sync_js.t("Google 연결 완료 · 자동 동기화를 시작합니다."):L_drive_sync_js.t("Google 연결 완료 · 자동 동기화 OFF"))}).catch(e=>{account='';message(L_drive_sync_js.error(e.message),true)}).finally(()=>{working=false;ui();if(account&&config.auto)schedule()})}
 async function disconnect(){if(working||applying)return;relinquish();clearTimeout(applyTimer);await D.clear();config.lastAccount=account||config.account;account='';pending=false;firstReview=null;firstBackup=false;downloads.clear();delete config.account;await C.metaPut(CONFIG,config);message(L_drive_sync_js.t("이 기기의 연결을 해제했습니다. 학습 기록과 Drive 데이터는 유지됩니다."));ui()}
 const cacheKey=()=> 'driveDownloads:'+clientId()+':'+account;
 async function readRemote(files){
  let cached;try{cached=await C.metaGet(cacheKey())}catch{}const saved=new Map(Array.isArray(cached)?cached.filter(r=>r&&typeof r.id==='string').map(r=>[r.id,r]):[]),rows=new Array(files.length),parsed=new Array(files.length);let index=0,completed=0,bytes=0,failure;
  const signature=f=>f.hash||String(f.size||'')+':'+String(f.md5Checksum||'');
  async function worker(){while(!failure){const i=index++;if(i>=files.length)return;const file=files[i],sig=signature(file);try{let row=downloads.get(file.id)||saved.get(file.id),ops;if(row?.signature===sig&&typeof row.text==='string'){try{ops=await S.decode(row.text);S.check(ops,true)}catch{row=null}}else row=null;if(!row){const text=await D.read(file);if(file.hash&&await C.hash(text)!==file.hash)throw Error(L_drive_sync_js.t("파일이 갱신 중입니다. 다음 주기에 다시 확인합니다."));ops=await S.decode(text);S.check(ops,true);row={id:file.id,signature:sig,text}}bytes+=new TextEncoder().encode(row.text).length;if(bytes>50*1024*1024)throw Error(L_drive_sync_js.t("동기화 용량 한도 초과"));rows[i]=row;parsed[i]=ops;downloads.set(file.id,row);completed++;message(L_drive_sync_js.t("Drive 기록을 내려받아 확인하고 있습니다… ")+completed+' / '+files.length,false,L_drive_sync_js.t("Drive 기록 확인 중 · ")+completed+' / '+files.length)}catch(e){failure=e}}}
  await Promise.all(Array.from({length:Math.min(4,files.length)},worker));if(failure)throw failure;
  const remote=S.join([], parsed.flat());
  // Cache is disposable. Failed cache persistence must never prevent cloud recovery.
  try{await C.metaPut(cacheKey(),rows)}catch{}return remote;
 }
 async function captureState(explicit=false){let state=await C.metaGet(stateKey())||S.state();if(!FirstSync.trusted(state))return state;const snapshot=await C.snapshot();if(!capturedAtStartup&&!explicit){const current=S.portable(snapshot);state={...state,baseline:{...state.baseline}};for(const group of Object.keys(current))if(current[group].length===0&&state.baseline[group].length>0)state.baseline[group]=[];capturedAtStartup=true}const before=new Set(state.ops.map(o=>o.id));state=S.capture(state,snapshot);state.owned=[...new Set([...(state.owned||[]),...state.ops.filter(o=>!before.has(o.id)).map(o=>o.id)])];await C.metaPut(stateKey(),state);return state}
 const reviewKey=()=> 'driveFirstReview:'+account,backupKey=()=> 'driveFirstBackup:'+account;
 function reviewItems(){const host=E('driveFirstItems');if(!host?.replaceChildren)return;host.replaceChildren();for(const item of firstReview?.items||[]){const li=document.createElement('li');li.textContent=({added:L_drive_sync_js.t("추가"),conflict:L_drive_sync_js.t("별도 보존"),deleted:L_drive_sync_js.t("삭제 유지")}[item.kind]||'')+' · '+({marks:L_drive_sync_js.t("형광펜"),notes:L_drive_sync_js.t("메모"),notebooks:L_drive_sync_js.t("단어장"),entries:L_drive_sync_js.t("단어")}[item.group]||'')+(item.label?' · '+item.label:'')+(item.page?' · '+L_drive_sync_js.t("{page}페이지",{page:item.page}):'');host.append(li)}}
 async function bootstrap(remote,metadata={}){
  const prior=await C.metaGet(stateKey());if(FirstSync.trusted(prior))return null;
  const local=await C.snapshot(),plan=await FirstSync.plan(remote,local),saved=await C.metaGet(reviewKey()),matches=saved?.localHash===plan.localHash&&saved?.remoteHash===plan.remoteHash;
  if(plan.needsReview&&!(matches&&saved.approved)){
   firstReview={localHash:plan.localHash,remoteHash:plan.remoteHash,stats:plan.stats,items:plan.items,approved:false};await C.metaPut(reviewKey(),firstReview);reviewItems();ui();message(L_drive_sync_js.t("첫 동기화는 병합 확인 후 시작합니다. 설정에서 내용을 확인하세요."));return null;
  }
  if(editing(!!(matches&&saved.approved))){message(L_drive_sync_js.t("현재 작업을 마치면 첫 동기화를 다시 확인합니다."));return null}
  // Durable, account-scoped originals are written before any local replacement or cloud upload.
  const previousBackup=await C.metaGet(backupKey());if(!previousBackup)await C.metaPut(backupKey(),{schema:1,createdAt:Date.now(),local,cloud:plan.cloud,remoteOps:remote,priorJournal:prior||null});firstBackup=true;
  let state=S.state(prior?.device);state.ops=remote;state.baseline=plan.view.data;state.refs=plan.view.refs;state=S.capture(state,plan.payload);
  const remoteIds=new Set(remote.map(o=>o.id)),imported=state.ops.filter(o=>!remoteIds.has(o.id));for(const op of imported)if(['positions','imageBooks'].includes(op.group))op.time=0;
  Object.assign(state,metadata,{firstSyncAccepted:true,owned:imported.map(o=>o.id)});
  await SyncApply.apply(plan.payload,async()=>{await C.metaPut(stateKey(),state);await C.metaPut(reviewKey(),null)},stateKey());firstReview=null;capturedAtStartup=true;pending=false;
  firstApplied=true;return state;
 }
 async function refreshFirst(){if(!firstApplied)return;firstApplied=false;await root.ReaderSync?.refresh();await root.UserData?.refresh();root.UserData?.changed()}
 async function approveFirst(){if(working||applying||!account||!firstReview)return;const owner=account,saved=await C.metaGet(reviewKey());if(!saved||owner!==account)return;await C.metaPut(reviewKey(),{...saved,approved:true});await sync(true,'first-review')}
 async function exportFirst(which){try{const record=await C.metaGet(backupKey());if(!record)throw Error(L_drive_sync_js.t("복구본을 찾을 수 없습니다."));const text=await C.encode(record[which]),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='AKA-Sheet-before-first-sync-'+which+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){message(L_drive_sync_js.error(e.message),true)}}
 function sameView(view,baseline){return C.canonical(view.data)===C.canonical(baseline)}
 async function legacySync(manual=true){if(working||applying||!account||recovery)return false;if(!D.ready()){message(L_drive_sync_js.t("Google 인증이 만료됐습니다. 재연결하면 자동 동기화가 이어집니다."),true);ui();return false}if(!manual&&!config.auto)return false;if(!navigator.onLine){message(L_drive_sync_js.t("오프라인입니다. 기기에 저장한 변경은 연결 복구 후 전송합니다."));return false}working=true;ui();try{await lock(async()=>{message(L_drive_sync_js.t("Drive 변경 기록을 확인하고 있습니다…"));const files=await D.list();const remote=await readRemote(files);
   let state=await C.exclusive(async()=>{const prior=await C.metaGet(stateKey());return FirstSync.trusted(prior)?captureState():bootstrap(remote,{legacyInitialized:true})});if(!state)return false;state.ops=S.join(state.ops,remote);const view=await S.project(state.ops);S.payload(view,await C.exclusive(C.snapshot));await C.metaPut(stateKey(),state);const ids=new Set(remote.map(o=>o.id)),outgoing=state.ops.filter(o=>!ids.has(o.id));if(outgoing.length){message(L_drive_sync_js.t("변경 기록을 Drive에 저장하고 있습니다…"));await D.upload(await S.encode(outgoing))}config.lastSync=Date.now();await C.metaPut(CONFIG,config);pending=!sameView(view,state.baseline);E('driveChanges').textContent=L_drive_sync_js.t("동시 수정 보존: ")+view.conflicts.length+L_drive_sync_js.t("개 · 기록 ")+state.ops.length+L_drive_sync_js.t("개");message(pending?L_drive_sync_js.t("Drive에서 받은 변경이 있습니다. 사용 중인 작업이 끝나면 기기에 적용합니다."):L_drive_sync_js.t("클라우드 동기화를 완료했습니다. 기기의 변경과 Drive 기록을 모두 확인했습니다."));});return true
  }catch(e){message(L_drive_sync_js.t("동기화 중지: ")+L_drive_sync_js.error(e.message)+L_drive_sync_js.t(" 기기의 학습 기록은 유지됩니다."),true);return false}finally{working=false;await refreshFirst();ui();if(pending&&config.auto)queueApply()}}
 async function recordLocalChange(){if(account||config.account||config.lastAccount){capturedAtStartup=true;await captureState(true)}}
 async function sync(manual=true,reason='manual'){
  if(!D.serverMode?.())return legacySync(manual);
  if(working||applying||!account||recovery||!navigator.onLine||!manual&&(!config.auto||!leader))return false;
  working=true;progressText=L_drive_sync_js.t("클라우드 변경 여부 확인 중…");ui();let success=false,waitingFirst=false;
  try{await lock(async()=>{
   let state=await C.exclusive(()=>captureState()),previouslyInitialized=!!state.v2Initialized;
   if(!manual&&reason==='startup'&&state.v2Initialized&&Date.now()-(state.lastAttempt||state.lastCycle||0)<300000)return;
   state.lastAttempt=Date.now();await C.metaPut(stateKey(),state);const head=await D.head();
   if(head.resetAt&&FirstSync.trusted(state)&&(state.remoteRevision||0)<head.resetAt){
    config.auto=config.autoV2=false;relinquish();clearTimeout(applyTimer);
    await resetJournal();await C.metaPut(CONFIG,config);broadcastControl();
    message(L_drive_sync_js.t('다른 기기에서 클라우드 데이터를 삭제했습니다. 다시 올리려면 수동으로 동기화하세요.'));
    waitingFirst=true;return;
   }
   if(E('driveMetrics'))E('driveMetrics').textContent=L_drive_sync_js.t("Google Drive 누적 요청 · ")+head.stats.map(r=>({list:L_drive_sync_js.t("목록"),download:L_drive_sync_js.t("다운로드"),upload:L_drive_sync_js.t("업로드"),delete:L_drive_sync_js.t("정리")}[r.kind]||r.kind)+' '+r.count+L_drive_sync_js.t("회")).join(' · ');
   const force=Date.now()-(state.lastScan||0)>=1800000;
   if(!FirstSync.trusted(state)||!state.v2Initialized||head.revision!==state.remoteRevision||force){
    message(L_drive_sync_js.t("다른 기기의 변경 기록을 확인하고 있습니다…"),false,L_drive_sync_js.t("다른 기기의 변경 확인 중…"));const result=await D.manifest(force||!FirstSync.trusted(state)),m=result.manifest,files=[m.snapshot,...Object.values(m.devices).map(d=>d.file)].filter(Boolean),remote=await readRemote(files),checkpoint=m.snapshot?await S.decode(downloads.get(m.snapshot.id).text):[];
    await C.exclusive(async()=>{const prior=await C.metaGet(stateKey());if(!FirstSync.trusted(prior)){state=await bootstrap(remote,{v2Initialized:true,known:remote.map(o=>o.id),checkpointIds:checkpoint.map(o=>o.id),journalIds:[],nextSeq:1,remoteRevision:result.revision,lastScan:Date.now()});if(!state){waitingFirst=true;return}}else state=await captureState();state.ops=S.join(state.ops,remote);state.known=[...new Set([...(state.known||[]),...remote.map(o=>o.id)])];state.checkpointIds=checkpoint.map(o=>o.id);const own=m.devices[state.device];state.journalIds=own? (await S.decode(downloads.get(own.file.id).text)).map(o=>o.id):[];state.nextSeq=(own?.seq||0)+1;state.remoteRevision=result.revision;state.v2Initialized=true;if(force)state.lastScan=Date.now();await C.metaPut(stateKey(),state)});
   }
   if(waitingFirst)return;
   let batch;await C.exclusive(async()=>{state=await captureState();const known=new Set(state.known||[]),ids=state.ops.filter(o=>!known.has(o.id)).map(o=>o.id);if(state.pendingBatch){batch=state.pendingBatch;return}if(!ids.length)return;const checkpoint=new Set(state.checkpointIds||[]),selected=new Set([...state.journalIds||[],...ids].filter(id=>!checkpoint.has(id))),ops=S.compact(state.ops.filter(o=>selected.has(o.id)),true),text=await S.encode(ops);batch={device:state.device,batch:crypto.randomUUID(),seq:state.nextSeq||1,text,hash:await C.hash(text),ids,journalIds:ops.map(o=>o.id)};state.pendingBatch=batch;await C.metaPut(stateKey(),state)});
   if(batch){message(L_drive_sync_js.t("기기에 모아 둔 변경을 Drive로 전송하고 있습니다…"),false,L_drive_sync_js.t("기기의 변경을 Drive로 전송 중…"));let response;try{response=await D.push(batch)}catch(e){if(e.status===409)await C.exclusive(async()=>{const current=await C.metaGet(stateKey());if(current?.pendingBatch?.batch===batch.batch){delete current.pendingBatch;current.remoteRevision=-1;await C.metaPut(stateKey(),current)}});throw e}if(response.accepted){await C.exclusive(async()=>{const current=await captureState();current.known=[...new Set([...(current.known||[]),...batch.ids])];current.journalIds=batch.journalIds;current.nextSeq=response.seq+1;if(current.pendingBatch?.batch===batch.batch)delete current.pendingBatch;await C.metaPut(stateKey(),current);state=current});if(response.file){const row={id:response.file.id,signature:response.file.hash,text:batch.text};downloads.set(row.id,row);try{const cached=await C.metaGet(cacheKey())||[];await C.metaPut(cacheKey(),[...cached.filter(r=>r.id!==row.id),row])}catch{}}}}
   state=await C.exclusive(()=>captureState());const view=await S.project(state.ops);S.payload(view,await C.exclusive(C.snapshot));pending=!sameView(view,state.baseline);state.lastCycle=Date.now();await C.metaPut(stateKey(),state);config={...(await C.metaGet(CONFIG)||config),lastSync:Date.now()};await C.metaPut(CONFIG,config);const unconfirmed=state.ops.filter(o=>!(state.known||[]).includes(o.id)).length;queuedChanges=unconfirmed;E('driveChanges').textContent=L_drive_sync_js.t("미전송 변경 ")+unconfirmed+L_drive_sync_js.t("개 · 동시 수정 보존 ")+view.conflicts.length+L_drive_sync_js.t("개");message(unconfirmed?L_drive_sync_js.t("기기에 저장됐습니다. 아직 전송하지 않은 변경은 다음 5분 주기에 동기화합니다."):pending?L_drive_sync_js.t("Drive에서 받은 변경이 있습니다. 사용 중인 작업이 끝나면 기기에 적용합니다."):L_drive_sync_js.t("클라우드 동기화를 완료했습니다. 기기의 변경과 Drive 기록을 모두 확인했습니다."));
   if(previouslyInitialized&&head.maintenanceDue)try{message(L_drive_sync_js.t("학습 데이터 동기화를 마치고 이전 기록을 정리하고 있습니다…"),false,L_drive_sync_js.t("동기화 완료 · 이전 기록 정리 중…"));await D.maintain()}catch(e){message(L_drive_sync_js.t("학습 데이터는 저장됐지만 기록 정리를 미뤘습니다. ")+L_drive_sync_js.error(e.message))}
  });if(waitingFirst)return false;success=true;return true}catch(e){message(L_drive_sync_js.t("클라우드 동기화에 실패했습니다: ")+L_drive_sync_js.error(e.message)+L_drive_sync_js.t(" 기기 데이터는 유지되며 자동 동기화가 켜져 있으면 다음 5분 주기에 다시 시도합니다."),true);return false}finally{working=false;await refreshFirst();ui();if(pending&&config.auto)queueApply()}
 }
 function relinquish(){releaseLeader?.();releaseLeader=null;leader=false;policy.stop()}
 async function elect(){if(leaderAttempt||leader||!config.auto||!account||document.visibilityState!=='visible')return;leaderAttempt=true;try{if(!navigator.locks){message(L_drive_sync_js.t("안전한 동기화 잠금을 지원하지 않습니다."),true);return}await navigator.locks.request('aka-drive-leader-v2',{ifAvailable:true},async lease=>{if(!lease)return;leader=true;policy.start();await new Promise(resolve=>releaseLeader=resolve);leader=false})}finally{leaderAttempt=false}}
 function queueApply(){clearTimeout(applyTimer);applyTimer=setTimeout(()=>apply(),1800)}
 async function apply(){if(working||applying||!account||recovery||!pending||!config.auto)return;if(editing()){queueApply();statusUI();return}applying=true;const main=document.querySelector('main');if(main)main.inert=true;ui();try{await lock(()=>C.exclusive(async()=>{const state=await captureState(),view=await S.project(state.ops),payload=S.payload(view,await C.snapshot());await SyncApply.apply(payload,async()=>{state.baseline=view.data;state.refs=view.refs;await C.metaPut(stateKey(),state)},stateKey());pending=false;}));await root.ReaderSync?.refresh();await root.UserData?.refresh();root.UserData?.changed();message(L_drive_sync_js.t("Drive 동기화와 기기 데이터 적용을 완료했습니다."))}catch(e){recovery=!!await C.metaGet('driveRecovery');message(L_drive_sync_js.t("자동 반영 실패: ")+L_drive_sync_js.error(e.message),true)}finally{if(main)main.inert=false;applying=false;ui()}}
 async function recover(){if(working||applying)return;working=true;ui();try{await lock(()=>C.exclusive(SyncApply.recover));recovery=false;await root.ReaderSync?.refresh();message(L_drive_sync_js.t("적용 전 데이터를 복구했습니다."))}catch(e){message(L_drive_sync_js.t("복구 실패: ")+L_drive_sync_js.error(e.message),true)}finally{working=false;ui()}}
 function schedule(){if(!initializing&&config.auto&&account&&D.ready())elect();else{relinquish();clearTimeout(applyTimer);ui()}}
 async function restore(){if(account||!navigator.onLine)return;try{const sub=await D.restore?.(clientId());if(sub&&(!config.account||sub===config.account)){account=sub;config.account=sub;await C.metaPut(CONFIG,config);message(L_drive_sync_js.t("Google 연결을 복원했습니다."))}else message(L_drive_sync_js.t("기억한 Google 계정의 인증이 만료됐습니다. 재연결해 주세요."))}catch(e){message(L_drive_sync_js.t("연결 복원 대기: ")+L_drive_sync_js.error(e.message),true)}}
 function pageMoved({from,to,direct=false}){policy.notify('position',{distance:Math.abs(to-from),direct})}
 async function controls(){const saved=await C.metaGet(CONFIG);if(!saved)return;if(saved.account!==config.account){relinquish();account='';pending=false;firstReview=null;firstBackup=false;config=saved;message(L_drive_sync_js.t("연결 정보가 다른 창에서 변경됐습니다. 앱을 새로고침해 주세요."));ui();return}const changed=(saved.autoV2!==false)!==config.auto;config={...config,...saved};if(changed){config.auto=saved.autoV2!==false;schedule()}ui()}
 function broadcastControl(){try{localStorage.setItem('aka.drive.control',crypto.randomUUID())}catch{}}
 async function init(){
 if(E('driveStorage')){E('driveMeasure').onclick=measure;E('driveErase').onclick=erase}

 if(E('driveFirstApprove')){E('driveFirstApprove').onclick=approveFirst;E('driveFirstRefresh').onclick=()=>sync(true,'first-review');E('driveFirstLocalBackup').onclick=()=>exportFirst('local');E('driveFirstCloudBackup').onclick=()=>exportFirst('cloud')}E('driveConnect').onclick=connect;E('driveDisconnect').onclick=disconnect;E('driveRecovery').onclick=recover;E('driveAuto').onchange=async()=>{config.auto=config.autoV2=E('driveAuto').checked;try{await C.metaPut(CONFIG,config);broadcastControl();schedule()}catch(e){message(L_drive_sync_js.error(e.message),true)}ui()};window.addEventListener('aka-user-data-changed',e=>{if(applying)return;if(e.detail?.kind==='records')policy.notify('records');else if(e.detail?.kind==='position'){policy.notify('position');C.exclusive(()=>recordLocalChange()).catch(e=>message(L_drive_sync_js.t("전송 대기 기록 저장 실패: ")+L_drive_sync_js.error(e.message),true))}});for(const event of ['pointerdown','keydown','input','scroll'])document.addEventListener?.(event,()=>{lastActivity=Date.now();policy.activity()},{capture:true,passive:true});document.addEventListener?.('visibilitychange',()=>{if(document.visibilityState==='visible'){controls().then(()=>elect()).catch(()=>{});if(pending)queueApply()}else relinquish()});window.addEventListener('online',async()=>{await restore();schedule();ui()});window.addEventListener('offline',()=>{message(L_drive_sync_js.t("오프라인 · 변경 사항은 기기에 보관합니다."));ui()});setInterval(()=>elect(),30000);window.addEventListener('storage',e=>{if(e.key==='aka.drive.control')controls().catch(()=>{})});setInterval(async()=>{await controls();if(account){const state=await C.metaGet(stateKey());if(state){const known=new Set(state.known||[]);queuedChanges=state.ops.filter(o=>!known.has(o.id)).length;if(!leader&&state.v2Initialized&&queuedChanges===0)policy.ackLocal()}const saved=await C.metaGet(CONFIG);if(saved?.lastSync)config.lastSync=saved.lastSync}ui()},15000);
  try{config=await C.metaGet(CONFIG)||{};config.auto=config.autoV2!==false;await C.metaPut(CONFIG,config);recovery=!!await C.metaGet('driveRecovery');await restore();if(account){firstReview=await C.metaGet(reviewKey())||null;firstBackup=!!await C.metaGet(backupKey());reviewItems()}if(!account)message(recovery?L_drive_sync_js.t("적용 전 데이터 복구를 먼저 실행하세요."):config.account?L_drive_sync_js.t("인증이 만료됐거나 확인이 필요합니다. Google 재연결을 눌러 주세요."):L_drive_sync_js.t("Google 로그인 후 자동으로 동기화합니다."))}catch(e){message(L_drive_sync_js.error(e.message),true)}initializing=false;ui();prepare();if(account&&config.auto)schedule()
 }
 root.DriveSync={pause:relinquish,sync,apply,disconnect,pageMoved,recordLocalChange,approveFirst};init();
})(globalThis);
