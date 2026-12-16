/* Whole-page pen/mouse input; durable per-stroke saves share the note store/outbox. */
(function(root){
 'use strict';
 const E=id=>document.getElementById(id),T=(s,v)=>root.I18n?.t(s,v)??s,copy=v=>structuredClone(v);
 let active=false,closing=false,stroke=null,input=null,drag=null,queue=Promise.resolve(),color='black',eraser=false,position=null,frame=0,preferredId='',lastError='';
 const entries=new Map(),poseKey='akai.drawing.tools';
 const toast=s=>root.SettingsUI?.toast(s),legacy=()=>!!root.AppSettings?.read().regionDrawing;
 const views=()=>root.Highlights.available().map(PageInk.surface).filter(s=>s.width>0&&s.height>0);
 const dirty=e=>e.version!==e.savedVersion,hasDirty=()=>[...entries.values()].some(dirty);
 const modes=['pen','area','marker'],labels=['그리기','형광펜 · 영역 선택','형광펜 · 자유 그리기'];
 const tips=['펜으로 글씨를 쓰거나 그림을 그리세요.','드래그한 사각형에 선택한 색을 칠합니다.','펜이나 손가락이 지나간 자리에 색을 칠합니다.'];
 const presets={pen:['black','6'],area:['red','6'],marker:['green','6']};
 const markerColors={red:'#df5146',green:'#42965b',blue:'#3977d5'};
 let mode='pen',markerBusy=false;
 const pendingMarks=[],histories=new Map();
 function remember(){
  presets[mode]=[color,E('drawingSize').value];
  try{localStorage.setItem('aka.tools.presets',JSON.stringify(presets))}catch{}
 }
 function selectMode(next){
  if(stroke||closing)return;
  mode=next;eraser=false;
  [color,E('drawingSize').value]=presets[next];
  E('drawingSize').disabled=mode==='area';
  E('drawingTools').dataset.tool=mode;
  E('drawingToolName').textContent=T(labels[modes.indexOf(mode)]);
  E('drawingHint').textContent=T(tips[modes.indexOf(mode)]);
  for(const key of modes)E('tool-'+key).setAttribute('aria-pressed',String(key===mode));
  for(const b of document.querySelectorAll('[data-drawing-color]'))b.hidden=mode!=='pen'&&b.dataset.drawingColor==='black';
  status();if(active)placeTools();
 }
 function historyFor(page){
  if(!histories.has(page))histories.set(page,{undo:[],redo:[]});
  return histories.get(page);
 }
 function markerHistory(){
  const visible=views().map(s=>s.page);
  return historyFor(visible.includes(lastPage)?lastPage:visible[0]);
 }
 let lastPage;
 async function saveMarkers(){
  if(markerBusy)return;
  markerBusy=true;
  try{
   while(pendingMarks.length){
    const {record,add}=pendingMarks[0];
    await Highlights.changeMarker(record,add);
    pendingMarks.shift();
   }
   lastError='';
  }catch(err){failed(err)}
  finally{markerBusy=false;status();requestRender()}
 }
 function commitMarker(change,history=true){
  lastPage=change.record.anchors[0].page;
  if(history){
   const h=historyFor(lastPage);h.undo.push(change);if(h.undo.length>30)h.undo.shift();h.redo=[];
  }
  pendingMarks.push(change);if(!markerBusy)markerTask=saveMarkers();
 }
 function markerUndo(redo){
  const h=markerHistory(),from=redo?h.redo:h.undo,to=redo?h.undo:h.redo;
  if(!from.length)return;
  const change=from.pop();to.push(change);commitMarker({record:change.record,add:redo?change.add:!change.add},false);
 }
 function markerPoint(e){
  const s=stroke.surface,b=s.view.box;
  const x=Math.max(b.left,Math.min(b.right,e.clientX)),y=Math.max(b.top,Math.min(b.bottom,e.clientY));
  if(eraser){
   const hit=Highlights.markerHit(x,y);
   if(hit)stroke.removed.set(hit.id,hit);
   return;
  }
  const path=stroke.path,prev=path.points.at(-1);
  if(path.points.length>=10000||prev&&Math.hypot(x-prev[0],y-prev[1])<.3)return;
  NoteDrawing.append(path,[x,y],e,stroke.gain);
 }
 function previewMarker(){
  const c=E('drawingCanvas'),v=c.getBoundingClientRect(),x=c.getContext('2d'),path=stroke.path;
  x.clearRect(0,0,c.width,c.height);
  for(const s of views())PageInk.paint(c,entryFor(s).note.strokes,s.box,v,Notes.hiddenColor,false);
  if(eraser||!path.points.length)return;
  x.save();x.scale(c.width/v.width,c.height/v.height);x.translate(-v.left,-v.top);
  const b=stroke.surface.view.box;
  x.beginPath();x.rect(b.left,b.top,b.right-b.left,b.bottom-b.top);x.clip();
  x.fillStyle=markerColors[path.color];x.globalAlpha=.36;
  if(mode==='area'){const [a,d]=path.points[0],[f,g]=path.points.at(-1);x.fillRect(a,d,f-a,g-d)}
  else NoteDrawing.variable(x,path,1,1);
  x.restore();
 }
 function finishMarker(){
  if(eraser){for(const record of stroke.removed.values())commitMarker({record,add:false});return}
  const p=stroke.path,free=mode==='marker',points=free?p.points:[p.points[0],p.points.at(-1)];
  const pad=free?p.size*.76:0,b=stroke.surface.view.box;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const [x,y] of points){left=Math.min(left,x-pad);right=Math.max(right,x+pad);top=Math.min(top,y-pad);bottom=Math.max(bottom,y+pad)}
  const area=HighlightStore.clip({left,right,top,bottom},b);
  if(!area)return;
  const w=area.right-area.left,h=area.bottom-area.top;
  if(!free&&(w<5||h<5))return;
  const ink=free?{size:p.size/w,points:points.map(([x,y])=>[(x-area.left)/w,(y-area.top)/h]),...(p.widths?{widths:p.widths}:{})}:null;
  const record=Highlights.markerRecord(area,p.color,ink);
  if(record)commitMarker({record,add:true});else toast(T('책 본문 위에서 영역을 선택하세요.'));
 }
 let markerTask;
 function updateButton(){
  const pen=active&&mode==='pen',marker=active&&!pen;
  E('quickHighlight').dataset.drawingMode=String(marker);
  E('quickHighlight').setAttribute('aria-pressed',String(marker));
 const choosing=root.Notes?.isDrawingRegion?.();E('quickDrawing').textContent=T(active?'그리기 모드':legacy()?(choosing?'선택 취소':'그리기 메모'):'그리기 모드');E('quickDrawing').setAttribute('aria-pressed',String(pen||choosing));E('quickDrawing').dataset.drawingMode=String(pen);E('quickDrawing').disabled=closing||!root.Notes?.isReady?.();E('inlineDrawingNote').textContent=T(legacy()?'그리기 메모':'그리기 모드');root.AppLayout?.sheetState()}
 function status(){E('drawingModeStatus').textContent=lastError||T(hasDirty()||pendingMarks.length?'필기 저장 중…':'기기에 저장됨');E('drawingModeStatus').dataset.error=String(!!lastError);E('drawingDone').disabled=closing||!!stroke;const e=mode==='pen'?(stroke?.entry||currentEntry()):markerHistory();E('drawingUndo').disabled=!!stroke||!e?.undo.length;E('drawingRedo').disabled=!!stroke||!e?.redo.length;E('drawingEraser').setAttribute('aria-pressed',String(eraser));for(const b of document.querySelectorAll('[data-drawing-color]'))b.setAttribute('aria-pressed',String(b.dataset.drawingColor===color));updateButton()}
 function currentEntry(){const visible=e=>views().some(s=>PageInk.compatible(e.note,s)&&HighlightStore.clip(s.view.box,E('viewport').getBoundingClientRect()));const preferred=entries.get(preferredId);return preferred&&visible(preferred)?preferred:[...entries.values()].find(visible)}
 function entryFor(s){let e=[...entries.values()].find(e=>e.note.anchors[0].page===s.page&&PageInk.compatible(e.note,s));if(e)return e;
  const notes=root.Notes.records().filter(n=>n.layout==='page'&&PageInk.compatible(n,s)).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)),record=notes.find(n=>n.id===preferredId)||notes[0],note=record?copy(record):PageInk.create(root.Highlights.context().book,s);
  e={note,saved:record?copy(record):null,version:0,savedVersion:0,undo:[],redo:[]};entries.set(note.id,e);return e;
 }
 function owns(id){return active&&[...entries.values()].some(e=>e.note.id===id)}
 async function persist(e){
  const task=queue.catch(()=>{}).then(async()=>{while(dirty(e)){const version=e.version,note={...copy(e.note),updatedAt:Date.now(),inkRevision:crypto.randomUUID()};const result=await NoteStore.putPage(note,e.saved);const previousId=e.note.id;if(result.record){e.saved=copy(result.record);e.note.id=result.record.id;e.note.createdAt=result.record.createdAt;e.note.inkRevision=result.record.inkRevision;}else e.saved=null;e.savedVersion=version;
   if(previousId!==e.note.id){entries.delete(previousId);entries.set(e.note.id,e);preferredId=e.note.id}root.Notes.acceptPageResult(result);if(result.conflict)toast(T('다른 창의 필기를 보존하고 이번 필기를 별도로 저장했습니다.'));lastError='';status();}});
  queue=task;return task;
 }
 function failed(error){lastError=T('필기를 저장하지 못했습니다. 완료를 눌러 다시 시도하세요.')+' '+(root.I18n?.error(error.message)||error.message);status();toast(lastError)}
 async function flush(){if(stroke)return false;try{if(markerBusy)await markerTask;if(pendingMarks.length)await saveMarkers();if(pendingMarks.length)return false;for(const e of entries.values())if(dirty(e))await persist(e);await queue;lastError='';status();return true}catch(e){failed(e);return false}}
 function placeTools(){if(!active)return;const v=E('viewport').getBoundingClientRect(),bar=E('drawingTools'),b=bar.getBoundingClientRect(),availableX=Math.max(0,v.right-v.left-b.width-16),availableY=Math.max(0,Math.min(v.bottom,root.visualViewport?.height||innerHeight)-v.top-b.height-16);const x=v.left+8+(position?.x||0)*availableX,y=v.top+8+(position?.y||0)*availableY;Object.assign(bar.style,{left:x+'px',top:y+'px',maxWidth:Math.max(140,v.width-16)+'px'})}
 function moveTools(dx,dy){const v=E('viewport').getBoundingClientRect(),bar=E('drawingTools'),b=bar.getBoundingClientRect(),w=Math.max(1,v.width-b.width-16),h=Math.max(1,Math.min(v.bottom,root.visualViewport?.height||innerHeight)-v.top-b.height-16);position={x:Math.max(0,Math.min(1,(b.left-v.left-8+dx)/w)),y:Math.max(0,Math.min(1,(b.top-v.top-8+dy)/h))};placeTools()}
 function rememberTools(){try{localStorage.setItem(poseKey,JSON.stringify(position))}catch{}}
 function render(){frame=0;if(!active||stroke)return;const c=E('drawingCanvas'),v=E('viewport').getBoundingClientRect(),ratio=Math.min(root.devicePixelRatio||1,2,2000/Math.max(1,v.width),2000/Math.max(1,v.height));Object.assign(c.style,{left:v.left+'px',top:v.top+'px',width:v.width+'px',height:v.height+'px'});c.width=Math.max(1,Math.round(v.width*ratio));c.height=Math.max(1,Math.round(v.height*ratio));let mismatch=false;
  for(const s of views()){if(!HighlightStore.clip(s.view.box,v))continue;const existing=root.Notes.records().filter(n=>n.layout==='page'&&n.anchors[0].page===s.page);if(existing.some(n=>!PageInk.compatible(n,s)))mismatch=true;const e=entryFor(s);PageInk.paint(c,e.note.strokes,s.box,{left:v.left,top:v.top,right:v.right,bottom:v.bottom},Notes.hiddenColor,false)}
  E('drawingLayoutNotice').hidden=!mismatch;placeTools();status();
 }
 function requestRender(){if(!frame)frame=requestAnimationFrame(render)}
 async function enter(id='',tool='pen'){
  if(active){if(id&&!owns(id)){if(!await close())return false;return enter(id)}selectMode(tool);return true}
  if(busy||!Notes.isReady()||Notes.isEditing()||ReaderSelection.isPreparing()||BetaTranslation.isActive()){toast(T('현재 작업을 완료한 뒤 그리기 모드를 켜세요.'));return false}
  Highlights.cancel();root.HighlightNavigator?.pause();ReaderSelection.invalidate('');entries.clear();preferredId=id;lastError='';histories.clear();active=true;selectMode(tool);eraser=false;E('drawingCanvas').hidden=E('drawingTools').hidden=false;document.body.classList.add('drawing-mode');render();Notes.draw();return true;
 }
 async function close(){if(!active)return true;if(closing||stroke)return false;closing=true;status();try{if(!await flush())return false;active=false;input?.reset();drag=null;entries.clear();E('drawingCanvas').hidden=E('drawingTools').hidden=true;document.body.classList.remove('drawing-mode');tapSuppressedUntil=Date.now()+700;Notes.draw();return true}finally{closing=false;updateButton()}}
 async function toggle(){if(active)return mode==='pen'?close():selectMode('pen');if(legacy()){Notes.startDrawingRegion();return}return enter()}
 function checkpoint(e){e.undo.push(copy(e.note.strokes));while(e.undo.length>20||e.undo.reduce((n,a)=>n+a.reduce((s,r)=>s+r.points.length,0),0)>200000)e.undo.shift();e.redo=[]}
 function inputPoint(event){if(!stroke)return;const e=stroke.entry,p=PageInk.point(event.clientX,event.clientY,stroke.surface);if(eraser)e.note.strokes=e.note.strokes.filter(s=>Notes.hiddenColor(s.color)||!NoteDrawing.hit(s,p,stroke.surface.width,stroke.surface.height));else{const s=e.note.strokes.at(-1);if(s.points.length<10000&&e.note.strokes.reduce((n,s)=>n+s.points.length,0)<95000){const last=s.points.at(-1);if(!last||Math.hypot((p[0]-last[0])*stroke.surface.width,(p[1]-last[1])*stroke.surface.height)>.3)NoteDrawing.append(s,p,event,stroke.gain)}}
  const c=E('drawingCanvas'),v=c.getBoundingClientRect(),x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);for(const s of views()){const entry=entryFor(s);PageInk.paint(c,entry.note.strokes,s.box,{left:v.left,top:v.top,right:v.right,bottom:v.bottom},Notes.hiddenColor,false)}
 }
 function down(e){if(!active||closing||stroke||e.button!==0)return false;const s=views().find(s=>e.clientX>=s.view.box.left&&e.clientX<=s.view.box.right&&e.clientY>=s.view.box.top&&e.clientY<=s.view.box.bottom);if(!s)return false;
 if(mode!=='pen'){
  e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);
  stroke={marker:true,id:e.pointerId,surface:s,removed:new Map(),gain:NoteDrawing.pressureGain(e),path:{color,size:3*Number(E('drawingSize').value),points:[]}};
  markerPoint(e);previewMarker();status();return true;
 }
 const entry=entryFor(s);if(entry.note.strokes.length>=1900||entry.note.strokes.reduce((n,s)=>n+s.points.length,0)>=90000){toast(T('이 페이지의 필기 한도에 도달했습니다.'));return false}e.preventDefault();e.stopPropagation();preferredId=entry.note.id;checkpoint(entry);stroke={id:e.pointerId,gain:NoteDrawing.pressureGain(e),entry,surface:s};e.currentTarget.setPointerCapture(e.pointerId);if(!eraser)entry.note.strokes.push({color,size:Math.max(.0001,Math.min(.2,Number(E('drawingSize').value)/s.width)),points:[]});inputPoint(e);status();return true}
 function move(e){if(stroke?.id===e.pointerId){e.preventDefault();e.stopPropagation();const samples=e.getCoalescedEvents?.();for(const sample of samples?.length?samples:[e])stroke.marker?markerPoint(sample):inputPoint(sample);if(stroke.marker)previewMarker()}}
 function up(e,cancelled=false){if(!stroke)return;e.preventDefault();e.stopPropagation();if(stroke.marker){
  try{if(!cancelled){markerPoint(e);finishMarker()}}finally{stroke=null;requestRender();status()}
  return;
 }
 const entry=stroke.entry;if(cancelled){entry.note.strokes=entry.undo.pop()||[];entry.redo=[]}else{inputPoint(e);entry.version++}stroke=null;requestRender();if(!cancelled)persist(entry).catch(failed)}
 function undo(redo=false){if(stroke||closing)return;if(mode!=='pen')return markerUndo(redo);const e=currentEntry(),from=redo?e?.redo:e?.undo,to=redo?e?.undo:e?.redo;if(!from?.length)return;to.push(copy(e.note.strokes));e.note.strokes=from.pop();e.version++;render();persist(e).catch(failed)}
 function init(){try{const v=JSON.parse(localStorage.getItem(poseKey));if(v&&['x','y'].every(k=>Number.isFinite(v[k])&&v[k]>=0&&v[k]<=1))position=v}catch{}
  try{
   const saved=JSON.parse(localStorage.getItem('aka.tools.presets'));
   for(const k of modes)if(Array.isArray(saved?.[k])&&([...Object.keys(markerColors),...(k==='pen'?['black']:[])]).includes(saved[k][0])&&['3','6','12'].includes(saved[k][1]))presets[k]=saved[k];
  }catch{}
  for(const key of modes)E('tool-'+key).onclick=()=>selectMode(key);
  E('drawingSize').onchange=remember;
  E('quickDrawing').onclick=toggle;E('inlineDrawingNote').onclick=()=>legacy()?Notes.startInlineDrawing():enter();E('drawingDone').onclick=close;E('drawingUndo').onclick=()=>undo();E('drawingRedo').onclick=()=>undo(true);E('drawingEraser').onclick=()=>{if(!stroke){eraser=!eraser;status()}};for(const b of document.querySelectorAll('[data-drawing-color]'))b.onclick=()=>{if(stroke)return;color=b.dataset.drawingColor;eraser=false;remember();status()};
  const c=E('drawingCanvas');input=DrawingInput.create({begin:down,move,end:up,panTarget(x,y){return views().find(s=>x>=s.view.box.left&&x<=s.view.box.right&&y>=s.view.box.top&&y<=s.view.box.bottom)?.scroll||E('viewport')},changed:requestRender});DrawingInput.bind(E('drawingInputMode'));c.onpointerdown=e=>{if(active&&!closing)input.down(e)};c.onpointermove=input.move;c.onpointerup=e=>input.up(e);c.onpointercancel=e=>input.up(e,true);c.onlostpointercapture=e=>input.up(e,true);
  c.addEventListener('wheel',e=>{if(!active||e.ctrlKey||stroke)return;e.preventDefault();e.stopPropagation();const s=views().find(s=>e.clientX>=s.view.box.left&&e.clientX<=s.view.box.right),target=s?.scroll||E('viewport'),k=e.deltaMode===1?16:e.deltaMode===2?500:1;target.scrollTop+=e.deltaY*k;target.scrollLeft+=e.deltaX*k;requestRender()},{passive:false});
  const handle=E('drawingToolsMove');handle.onpointerdown=e=>{if(e.button!==0||stroke)return;e.preventDefault();e.stopPropagation();drag={id:e.pointerId,x:e.clientX,y:e.clientY};handle.setPointerCapture(e.pointerId)};handle.onpointermove=e=>{if(drag?.id!==e.pointerId)return;e.preventDefault();moveTools(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY};handle.onpointerup=handle.onpointercancel=()=>{drag=null;rememberTools()};handle.onkeydown=e=>{const step={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[e.key];if(step){e.preventDefault();e.stopPropagation();moveTools(...step);rememberTools()}};
  E('drawingTools').addEventListener('pointerdown',e=>e.stopPropagation());document.addEventListener('keydown',e=>{if(!active||e.defaultPrevented||e.target.closest?.('input,textarea,select,dialog'))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}else if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();e.stopPropagation();undo(e.shiftKey)}},true);
  document.addEventListener('scroll',requestRender,true);window.addEventListener('resize',requestRender);window.visualViewport?.addEventListener('resize',requestRender);if(root.ResizeObserver)new ResizeObserver(placeTools).observe(E('drawingTools'));window.addEventListener('beforeunload',e=>{if(hasDirty()||stroke||pendingMarks.length){e.preventDefault();e.returnValue=''}});document.addEventListener('visibilitychange',()=>{if(document.hidden&&!stroke)flush()});updateButton();
 }
 root.DrawingMode={marker:()=>active&&mode!=='pen'?close():enter('','marker'),active:()=>active,penDown:()=>!!stroke,owns,render:requestRender,updateButton,toggle,enter,close,flush,async preferencesChanged(){if(active&&legacy())await close();updateButton()}};init();
})(globalThis);
