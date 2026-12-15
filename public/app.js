'use strict';
var L_app_js=globalThis.I18n||{t:(s,v)=>v?s.replace(/\{(\w+)\}/g,(m,k)=>v[k]??m):s,error:s=>s,locale:undefined};
pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js';
const $=id=>document.getElementById(id), canvas=$('page'),ctx=canvas.getContext('2d',{willReadFrequently:true});
let epub=null,epubSecond=null,imageBook=null,lastRenderedPage=1;
let tapSuppressedUntil=0;
let readingDirection='ltr';
let viewCount=1,scrollLock=0,scrollSum=0,scrollTime=0,arrivalBottom=false;
let pdf=null,img=null,raw=null,page=1,total=1,hidden=false,zoom=1,busy=false,fileKey='',sequence=0;
const status=(s,keepCount=false)=>{$('status').textContent=s;if(!keepCount)$('readerTopbar').classList.remove('page-ready')};
function showPageCount(){
 $('foldCurrent').textContent=viewCount===2&&page<total?page+'–'+(page+1):String(page);
 $('foldTotal').textContent=total;
 $('readerTopbar').classList.add('page-ready');
}
function resolveDirection(){
 const automatic=(epub||pdf)?.pageDirection==='rtl'?'rtl':'ltr';
 const saved=fileKey&&prefs('direction:'+fileKey);
 const mode=saved==='ltr'||saved==='rtl'?saved:'auto';
 readingDirection=mode==='auto'?automatic:mode;
 const label=automatic==='rtl'?'자동 (우 → 좌)':'자동 (좌 → 우)';
 const option=$('autoDirection');
 option.dataset.i18nText=label;
 option.textContent=L_app_js.t(label);
 $('readingDirection').value=mode;
}
function arrowStep(key,direction){
 const step=key==='ArrowRight'?1:key==='ArrowLeft'?-1:0;
 return direction==='rtl'?-step:step;
}
function prefs(k,v){try{if(v!==undefined){const changed=localStorage.getItem(k)!==String(v);localStorage.setItem(k,v);if(changed)globalThis.UserData?.changed(true,k.startsWith('page:')||k.startsWith('vocabulary-position:')?'position':'settings')}else return localStorage.getItem(k)}catch{} }
const startupSettings=AppSettings.read();
let sheetColors=[...startupSettings.sheet.colors],sheetMode=startupSettings.sheet.mode,sheetColor=startupSettings.sheet.color,sessionSensitivities={...startupSettings.sheet.sensitivity};hidden=!startupSettings.sheet.reveal;

function sheetSensitivity(color=sheetColor){return sessionSensitivities[color]}
function sheetColorSelected(color){return sheetColors.includes(color)}
function sheetOriginalActive(){return hidden&&sheetMode==='all'&&sheetColors.length>0}
function syncSheet(){const theme=SheetColors.theme(sheetColors);document.body.dataset.sheet=sheetColors[0]||'red';document.body.dataset.theme=theme.name;for(const [key,value] of Object.entries({sheet:theme.color,'sheet-ink':theme.ink,'sheet-soft':theme.soft,'sheet-accent':theme.accent,'sheet-border':theme.border}))document.body.style.setProperty('--'+key,value);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',document.documentElement?.dataset?.appearance==='dark'?'#1d211f':theme.color);document.querySelectorAll('.sheet-colors [data-sheet]').forEach(b=>b.setAttribute('aria-pressed',String(sheetColorSelected(b.dataset.sheet))));}
function applySheetDefaults(repaint=true){const defaults=AppSettings.read().sheet;sheetColors=[...defaults.colors];sheetColor=sheetColors[0]||defaults.color;sheetMode=defaults.mode;sessionSensitivities={...defaults.sensitivity};hidden=!defaults.reveal;syncSheet();if(repaint)paint()}
syncSheet();document.querySelectorAll('.sheet-colors [data-sheet]').forEach(b=>b.onclick=()=>{sheetColors=sheetColorSelected(b.dataset.sheet)?sheetColors.filter(c=>c!==b.dataset.sheet):['red','green','blue'].filter(c=>c===b.dataset.sheet||sheetColors.includes(c));sheetColor=sheetColors[0]||'red';prefs('sheetColors',JSON.stringify(sheetColors));syncSheet();paint()});
viewCount=Number(prefs('viewCount'))===2?2:1;$('viewMode').value=String(viewCount);
resolveDirection();
function mask(data,level){return sheetOriginalActive()?SheetColors.mask(data,sessionSensitivities,sheetColors):data}
function paint(){globalThis.Highlights?.prepareSheet();globalThis.Highlights?.draw();globalThis.ReaderSelection?.protect();if(epubSecond)epubSecond.paint(sheetOriginalActive(),sessionSensitivities);if(epub)epub.paint(sheetOriginalActive(),sessionSensitivities);if(!raw&&!epub)return;if(!epub){const copy=new ImageData(new Uint8ClampedArray(raw.data),raw.width,raw.height);ctx.putImageData(hidden?mask(copy,sheetSensitivity()):copy,0,0);}$('toggle').textContent=hidden&&sheetMode==='highlight'?L_app_js.t("숨김 해제"):L_app_js.t("형광펜 숨기기");$('toggle').setAttribute('aria-pressed',String(hidden&&sheetMode==='highlight'));$('hideAll').textContent=hidden&&sheetMode==='all'?L_app_js.t("숨김 해제"):L_app_js.t("색상 숨기기");$('hideAll').setAttribute('aria-pressed',String(hidden&&sheetMode==='all'));$('badge').textContent=hidden?'Sheet ON':'Sheet OFF';globalThis.AppLayout?.sheetState();globalThis.HighlightNavigator?.changed();globalThis.NoteNavigator?.changed();}
function applyDirection(){if(epub)epub.frame.style.order=readingDirection==='rtl'&&epubSecond?'2':'0';if(epubSecond)epubSecond.frame.style.order=readingDirection==='rtl'?'1':'2';$('readingDirection').disabled=total<2;}
function size(){$('epubInput').hidden=!epub;$('epubInput').style.top=($('readerTopbar').offsetHeight+($('vocabReaderBar')?.offsetHeight||0))+'px';applyDirection();if(epub)epub.size(zoom);if(epubSecond)epubSecond.size(zoom);const w=Math.max(150,$('viewport').clientWidth);canvas.style.width=Math.round(w*zoom)+'px';canvas.style.height='auto';$('zoomLabel').textContent=Math.round(zoom*100)+'%';globalThis.ReaderSelection?.resize();globalThis.Highlights?.draw()}
function demo(){ctx.fillStyle='#fffdf6';ctx.fillRect(0,0,1100,1450);ctx.fillStyle='#a83c35';ctx.font='22px sans-serif';ctx.fillText('漢字検定 ２級　／　書き取り',90,100);ctx.fillStyle='#333b30';ctx.font='46px serif';ctx.fillText('今日の一歩が、明日の力に。',90,210);ctx.font='23px sans-serif';ctx.fillText('次のカタカナを漢字に直しましょう。',90,290);const rows=[['01','自然のオンケイを受ける。','恩恵'],['02','物事のホンシツを見極める。','本質'],['03','困難をコクフクする。','克服'],['04','自分の意見をシュチョウする。','主張'],['05','学習をケイゾクする。','継続']];rows.forEach((r,i)=>{let y=415+i*180;ctx.fillStyle='#888d7b';ctx.font='20px sans-serif';ctx.fillText(r[0],90,y);ctx.fillStyle='#333b30';ctx.font='32px serif';ctx.fillText(r[1],155,y);ctx.strokeStyle='#dddccf';ctx.beginPath();ctx.moveTo(155,y+100);ctx.lineTo(980,y+100);ctx.stroke();ctx.fillStyle='#df5043';ctx.font='42px serif';ctx.fillText(r[2],175,y+75)});ctx.fillStyle='#90947f';ctx.font='18px sans-serif';ctx.fillText(L_app_js.t("AKA Sheet　·　체험용으로 제작한 예제입니다."),90,1380)}
function composeSheets(sheets){globalThis.Highlights?.canvasSurfaces(sheets.map((s,i)=>({number:page+i,width:s.width,height:s.height})));canvas.width=sheets.reduce((w,c)=>w+c.width,0);canvas.height=Math.max(...sheets.map(c=>c.height));ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);const arranged=readingDirection==='rtl'?[...sheets].reverse():sheets;let x=0;for(const c of arranged){ctx.drawImage(c,x,0);x+=c.width}}
async function openImageBook(next,{signal,onProgress=()=>{},onCommit=()=>{}}={}){await next.identify({signal,onProgress});let saved=null;try{saved=await ImageBookRegistry.get(next.id)}catch{}const found=saved?.position?.pageId?next.pageIds.indexOf(saved.position.pageId):-1,nextPage=found>=0?found+1:1;onProgress(L_app_js.t("첫 페이지를 준비하고 있습니다…"),true);await next.sheets(nextPage-1,viewCount,signal);if(signal?.aborted)throw new DOMException(L_app_js.t("취소됨"),'AbortError');
 if(globalThis.DrawingMode&&await DrawingMode.close()===false)throw Error(L_app_js.t("필기 저장을 완료한 뒤 책을 변경하세요."));await globalThis.VocabularyReader?.discardHeld();onCommit();globalThis.ReaderSelection?.documentChanged();if(pdf)await pdf.destroy().catch(()=>{});if(epubSecond){epubSecond.destroy();epubSecond=null}if(epub)epub.destroy();if(imageBook)imageBook.dispose();pdf=img=epub=null;imageBook=next;canvas.hidden=false;fileKey=next.id;page=lastRenderedPage=nextPage;total=next.entries.length;zoom=1;await globalThis.Highlights?.load(next.id);applySheetDefaults(false);$('filename').textContent=next.title+' · '+total+L_app_js.t("장");try{await ImageBookRegistry.register(next.manifest())}catch{SettingsUI.toast(L_app_js.t("책은 열었지만 읽기 기록을 저장하지 못했습니다."))}
}
async function render(){if(busy)return;resolveDirection();if(pdf||img||imageBook||epub)globalThis.enterReader?.();busy=true;globalThis.ReaderSelection?.reset();const pdfPages=[];const token=++sequence;$('prev').disabled=$('next').disabled=true;try{if(epub){status(L_app_js.t("EPUB 본문을 준비하고 있습니다…"),true);await epub.show(page);if(viewCount===2&&page<total){if(!epubSecond)epubSecond=epub.vocabulary?epub.copy():new LocalEpub(epub.zip,epub.chapters,epub.types,epub.scanIndex);await epubSecond.show(page+1)}else if(epubSecond){epubSecond.destroy();epubSecond=null;canvas.hidden=true;}}else if(imageBook){status(L_app_js.t("이미지 페이지를 준비하고 있습니다…"),true);composeSheets(await imageBook.sheets(page-1,viewCount));}else if(pdf){status(L_app_js.t("페이지를 준비하고 있습니다…"),true);const sheets=[];for(let n=page;n<=Math.min(total,page+viewCount-1);n++){const p=await pdf.getPage(n);const base=p.getViewport({scale:1});const v=p.getViewport({scale:Math.min(2,1600/Math.max(base.width,base.height))});const c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);await p.render({canvasContext:c.getContext('2d'),viewport:v}).promise;sheets.push(c);pdfPages.push({proxy:p,viewport:v,number:n})}composeSheets(sheets)}else if(img){const s=Math.min(1,1800/Math.max(img.width,img.height));canvas.width=Math.round(img.width*s);canvas.height=Math.round(img.height*s);ctx.drawImage(img,0,0,canvas.width,canvas.height);}else{canvas.width=1100;canvas.height=1450;demo()}if(token!==sequence)return;if(!epub)raw=ctx.getImageData(0,0,canvas.width,canvas.height);paint();size();if(globalThis.ReaderSelection)await ReaderSelection.prepare(pdfPages);$('number').value=page;$('number').max=total;$('total').textContent=total;$('viewMode').disabled=total<2;if(fileKey)prefs('page:'+fileKey,page);if(imageBook)ImageBookRegistry.position(imageBook.id,imageBook.pageIds[page-1]).catch(()=>{});globalThis.VocabularyReader?.persist();lastRenderedPage=page;$('number').setAttribute('aria-label',epub?L_app_js.t("본문 번호"):L_app_js.t("페이지 번호"));status(epub||pdf||imageBook?L_app_js.t("좌우 절반 클릭·탭으로 넘기기 · 아래 스크롤: 다음 · 위 스크롤: 이전.")+(viewCount===2?L_app_js.t(" 현재 ")+page+'–'+Math.min(total,page+1)+' / '+total:''):img?L_app_js.t("이미지 학습 페이지"):L_app_js.t("체험용 학습지"));showPageCount();return true;}catch(e){if(imageBook)page=lastRenderedPage;status(L_app_js.t("페이지를 표시하지 못했습니다: ")+L_app_js.error(e.message))}finally{busy=false;positionPages(arrivalBottom);arrivalBottom=false;scrollLock=Date.now()+150;$('prev').disabled=page<=1;$('next').disabled=page+viewCount>total;}}
// Cloud providers can temporarily reject a read while the selected file is prepared.
// Retry only NotReadableError; genuine permission, format and parser failures propagate.
async function readBookBytes(file){
 const delays=[500,1500,3000];
 for(let attempt=0;;attempt++){
  try{return await file.arrayBuffer()}
  catch(error){
   if(error.name!=='NotReadableError')throw error;
   if(attempt===delays.length)throw Error(L_app_js.t("파일을 아직 읽을 수 없습니다. 클라우드 앱에서 다운로드를 완료한 뒤 다시 선택해 주세요."));
   status(L_app_js.t("선택한 파일을 준비하고 있습니다…"));
   await new Promise(resolve=>setTimeout(resolve,delays[attempt]));
  }
 }
}
async function openBookFile(file){
 if(!file||busy)return;
 if(globalThis.DrawingMode&&await DrawingMode.close()===false)return;
 busy=true;status(L_app_js.t("파일을 여는 중입니다…"));
 let url,newPdf=null,newImg=null,newEpub=null,committed=false;
 try{
  const bytes=await readBookBytes(file);
  // Hash before PDF.js transfers its buffer and before replacing the current book.
  const nextKey=await Highlights.identify({arrayBuffer:async()=>bytes});
  if(/\.epub$/i.test(file.name)||file.type==='application/epub+zip'){
   newEpub=await LocalEpub.load({arrayBuffer:async()=>bytes});
  }else if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   newPdf=await pdfjsLib.getDocument({data:new Uint8Array(bytes),isEvalSupported:false}).promise;
   // Optional metadata must never prevent opening an otherwise readable PDF.
   try{
    const viewer=await newPdf.getViewerPreferences?.();
    newPdf.pageDirection=viewer?.Direction==='R2L'?'rtl':'ltr';
   }catch{}
  }else if(/^image\//.test(file.type)){
   url=URL.createObjectURL(new Blob([bytes],{type:file.type}));
   newImg=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error(L_app_js.t("이미지를 읽을 수 없습니다. PNG 또는 JPEG로 변환해 주세요.")));i.src=url});
  }else throw Error(L_app_js.t("EPUB, PDF, PNG, JPEG, WebP 파일을 선택해 주세요."));
  const legacyKey=file.name+':'+file.size+':'+file.lastModified;
  const nextTotal=newEpub?newEpub.chapters.length:newPdf?newPdf.numPages:1;
  // Legacy chapter anchors must not be attached to a different scan.
  const index=newEpub?.scanIndex;
  const readerKey=index?nextKey+':scans-v1':nextKey;
  const previous=Number(prefs('page:'+nextKey)||prefs('page:'+legacyKey))||1;
  const saved=index?Number(prefs('page:'+readerKey))||index.starts[previous-1]||1:previous;
  const nextPage=Math.min(nextTotal,Math.max(1,saved));
  await globalThis.VocabularyReader?.discardHeld();
  globalThis.ReaderSelection?.documentChanged();
  if(pdf)await pdf.destroy();
  if(epubSecond){epubSecond.destroy();epubSecond=null;}
  if(epub)epub.destroy();
  if(imageBook){imageBook.dispose();imageBook=null}
  epub=newEpub;pdf=newPdf;img=newImg;committed=true;
  canvas.hidden=!!epub;total=nextTotal;fileKey=readerKey;page=nextPage;
  $('filename').textContent=file.name;zoom=1;
  if(globalThis.Highlights)await Highlights.load(fileKey);
  applySheetDefaults(false);
 }catch(e){
  status(e.name==='PasswordException'?L_app_js.t("암호가 걸린 PDF입니다. 암호를 해제한 사본을 열어 주세요."):L_app_js.t("파일을 열지 못했습니다: ")+L_app_js.error(e.message));return;
 }finally{
  if(!committed){if(newPdf)await newPdf.destroy().catch(()=>{});if(newEpub){newEpub.destroy();canvas.hidden=!!epub;}}
  if(url)URL.revokeObjectURL(url);busy=false;
 }
 await render();
}
function positionPages(bottom){const outer=$('viewport');outer.scrollTop=bottom?outer.scrollHeight:0;for(const book of [epub,epubSecond]){const d=book?.frame.contentDocument;if(d){const e=d.scrollingElement;const w=book.frame.contentWindow;w.scrollTo(w.scrollX,bottom?e.scrollHeight:0)}}}
const wheelGesture=new WheelPageGesture();
function turnPages(step,bottom=false,directTap=false){if(globalThis.Notes?.isActive()||globalThis.Highlights?.isActive()||globalThis.ReaderSelection?.isSelect())return false;if(busy||pageNavigation||(!directTap&&Date.now()<scrollLock)||total<2)return false;const target=Math.max(1,page+step*viewCount);if((step<0&&page<=1)||target>total)return false;go(target,bottom);return true}
function atVerticalEdge(scroller,step){const top=Math.max(0,scroller.scrollTop),max=Math.max(0,scroller.scrollHeight-scroller.clientHeight);return step>0?top>=max-3:top<=3}
function epubScroller(e){const x=e.clientX??e.touches?.[0]?.clientX??0;const book=[epub,epubSecond].find(b=>{if(!b)return false;const r=b.frame.getBoundingClientRect();return x>=r.left&&x<=r.right})||epub;return book?.frame.contentDocument.scrollingElement||$('viewport')}
function pageTapBlocked(e){
 return globalThis.Notes?.isActive()||globalThis.Highlights?.isActive()||
  globalThis.ReaderSelection?.isSelect()||globalThis.DrawingMode?.active?.()||
  globalThis.BetaTranslation?.isSelecting?.()||
  e.target.closest?.('button,input,select,textarea,a[href],summary,[contenteditable="true"],[role="button"]');
}
function bindPageScroll(target,getScroller){
 let touch=null;
 target.addEventListener('wheel',e=>{
  if(e.ctrlKey||globalThis.Notes?.isActive()||globalThis.Highlights?.isActive()||globalThis.ReaderSelection?.isSelect())return;
  const s=getScroller(e),overlay=target===$('epubInput');
  if(Math.abs(e.deltaY)<=Math.abs(e.deltaX)){if(overlay){$('viewport').scrollLeft+=e.deltaX;if(e.cancelable)e.preventDefault()}return;}
  tapSuppressedUntil=Date.now()+250;
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?500:1);
  const step=Math.sign(delta),edge=atVerticalEdge(s,step);
  const blocked=busy||Date.now()<scrollLock||total<2;
  const turn=wheelGesture.sample(delta,edge,blocked);
  if(overlay){if(!edge)s.scrollTop+=delta;if(e.cancelable)e.preventDefault()}
  else if(edge&&total>1&&e.cancelable)e.preventDefault();
  if(turn)turnPages(turn,turn<0);
 },{passive:false});
 target.addEventListener('touchstart',e=>{
  if(pageTapBlocked(e)||e.touches.length!==1){touch=null;return}
  const t=e.touches[0],s=getScroller(e);
  touch={sequence,moved:false,scrollTop:s.scrollTop,scrollLeft:s.scrollLeft,outerLeft:$('viewport').scrollLeft,id:t.identifier,x:t.clientX,y:t.clientY,time:Date.now(),scroller:s,lastX:t.clientX,lastY:t.clientY,top:atVerticalEdge(s,-1),bottom:atVerticalEdge(s,1)};
 },{passive:true});
 target.addEventListener('touchmove',e=>{
  if(!touch)return;if(e.touches.length!==1){touch=null;return}
  const t=e.touches[0],dx=t.clientX-touch.x,dy=t.clientY-touch.y;
  if(Math.hypot(dx,dy)>12){touch.moved=true;tapSuppressedUntil=Date.now()+500}
  // Do not turn small fingertip jitter into manual EPUB scrolling.
  if(!touch.moved&&target===$('epubInput'))return;
  if(target===$('epubInput')){if(Math.abs(dy)>=Math.abs(dx))touch.scroller.scrollTop+=touch.lastY-t.clientY;else if(zoom>1.05)$('viewport').scrollLeft+=touch.lastX-t.clientX;touch.lastX=t.clientX;touch.lastY=t.clientY;if(e.cancelable)e.preventDefault();}
  if(zoom<=1.05&&Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.4&&e.cancelable)e.preventDefault();
 },{passive:false});
 target.addEventListener('touchcancel',()=>{touch=null},{passive:true});
 target.addEventListener('touchend',e=>{
  const start=touch;touch=null;if(!start)return;
  const t=[...e.changedTouches].find(t=>t.identifier===start.id);if(!t)return;
  const dx=t.clientX-start.x,dy=t.clientY-start.y;
  // A real new contact is independent of the preceding click/scroll cooldown.
  // Suppress only the synthetic mouse path; a subsequent touch still works.
  tapSuppressedUntil=Date.now()+500;
  if(start.sequence!==sequence||pageTapBlocked(e)||e.touches.length)return;
  if(!start.moved&&Math.hypot(dx,dy)<=12){
   if(Date.now()-start.time>700||window.getSelection()?.isCollapsed===false)return;
   if(Math.abs(start.scroller.scrollTop-start.scrollTop)>3||Math.abs(start.scroller.scrollLeft-start.scrollLeft)>3||
      Math.abs($('viewport').scrollLeft-start.outerLeft)>3)return;
   const view=$('viewport').getBoundingClientRect();
   const direction=tapPageStep(t.clientX,view.left,view.width,readingDirection);
   if(direction){
    if(e.cancelable)e.preventDefault();
    turnPages(direction,false,true);
   }
   return;
  }
  const step=zoom<=1.05?swipePageStep(dx,dy,Date.now()-start.time,readingDirection):0;
  if(step){turnPages(step);return}
  // Vertical movement follows page numbers, regardless of the book layout.
  if(Math.abs(dy)>70&&Math.abs(dy)>Math.abs(dx)*1.4){const vertical=dy<0?1:-1;if((vertical>0&&start.bottom)||(vertical<0&&start.top))turnPages(vertical,vertical<0)}
 },{passive:false});
}
function bindPageTap(target,frame=null){
 let press=null;
 const scroller=()=>frame?frame.contentDocument.scrollingElement:$('viewport');
 target.addEventListener('mousedown',e=>{
  if(globalThis.Notes?.isActive()||globalThis.Highlights?.isActive()||globalThis.ReaderSelection?.isSelect()||e.button!==0){press=null;return}
  if(e.target.closest?.('button,input,select,textarea,a[href],summary,[contenteditable="true"]'))return;
  const s=scroller();press={id:e.pointerId,x:e.clientX,y:e.clientY,time:Date.now(),top:s.scrollTop,left:s.scrollLeft,moved:false};
 },{passive:true});
 target.addEventListener('mousemove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>12)press.moved=true},{passive:true});
 target.addEventListener('pointercancel',()=>{press=null},{passive:true});
 target.addEventListener('click',e=>{
  const start=press;press=null;if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)return;if(globalThis.Notes?.isActive()||globalThis.Highlights?.isActive()||globalThis.ReaderSelection?.isSelect())return;if(!start||start.moved||Date.now()-start.time>700||Date.now()<tapSuppressedUntil)return;
  const s=scroller();if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>12||Math.abs(s.scrollTop-start.top)>3||Math.abs(s.scrollLeft-start.left)>3)return;
  const selection=frame?frame.contentWindow.getSelection():window.getSelection();if(selection&&!selection.isCollapsed)return;
  const view=$('viewport').getBoundingClientRect();
  const x=e.clientX+(frame?frame.getBoundingClientRect().left:0);
  const step=tapPageStep(x,view.left,view.width,readingDirection);
  if(step&&turnPages(step))tapSuppressedUntil=Date.now()+250;
 },{passive:true});
}
bindPageTap($('viewport'));bindPageTap($('epubInput'));bindPageScroll($('epubInput'),epubScroller);
bindPageScroll($('viewport'),()=>$('viewport'));
function toggleSheet(target){hidden=!(hidden&&sheetMode===target);sheetMode=target;prefs('sheetMode',target);paint()}
$('toggle').onclick=()=>toggleSheet('highlight');$('hideAll').onclick=()=>toggleSheet('all');
let pageNavigation=false;
async function go(n,bottom=false,reason='turn'){if(busy||pageNavigation)return;const target=Math.min(total,Math.max(1,n||1));if(target===page)return;pageNavigation=true;try{if(globalThis.DrawingMode&&await DrawingMode.flush()===false){$('number').value=page;return}globalThis.ReaderSelection?.invalidate(L_app_js.t("페이지가 변경되어 선택을 해제했습니다."));const from=page;arrivalBottom=bottom;page=target;scrollLock=Date.now()+1200;scrollSum=0;const ok=await render();if(ok)globalThis.DriveSync?.pageMoved({from,to:target,direct:reason==='jump'})}finally{pageNavigation=false;globalThis.DrawingMode?.render()}} $('prev').onclick=()=>go(page-viewCount);$('next').onclick=()=>go(page+viewCount);$('number').onchange=e=>go(Number(e.target.value),false,'jump');
function bindPageNumberInput(field){
 let width=0,deferred=false;
 field.addEventListener('focus',()=>{width=window.innerWidth});
 globalThis.keepPageInputOnResize=()=>{
  if(document.activeElement!==field||Math.abs(window.innerWidth-width)>2)return false;
  deferred=true;
  return true;
 };
 field.addEventListener('blur',()=>{
  if(!deferred)return;
  deferred=false;
  requestAnimationFrame(()=>{if(document.activeElement!==field)size()});
 });
 field.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing){
   e.preventDefault();
   field.blur(); // Native change commits once, just as when tapping outside.
  }
 });
}
bindPageNumberInput($('number'));
$('plus').onclick=()=>{if(globalThis.DrawingMode?.penDown())return;globalThis.ReaderSelection?.invalidate(L_app_js.t("배율이 변경되어 선택을 해제했습니다."));zoom=Math.min(3,zoom+.25);size()};$('minus').onclick=()=>{if(globalThis.DrawingMode?.penDown())return;globalThis.ReaderSelection?.invalidate(L_app_js.t("배율이 변경되어 선택을 해제했습니다."));zoom=Math.max(.5,zoom-.25);size()};$('fit').onclick=()=>{if(globalThis.DrawingMode?.penDown())return;globalThis.ReaderSelection?.invalidate(L_app_js.t("배율이 변경되어 선택을 해제했습니다."));zoom=1;size()};window.onresize=()=>{if(globalThis.Notes?.keepEditorOnResize?.()){Notes.draw();return}if(globalThis.keepPageInputOnResize?.())return;globalThis.ReaderSelection?.invalidate(L_app_js.t("화면 크기가 변경되어 선택을 해제했습니다."));size()};$('viewMode').onchange=async()=>{if(busy||globalThis.DrawingMode&&await DrawingMode.flush()===false){$('viewMode').value=String(viewCount);return}viewCount=Number($('viewMode').value);prefs('viewCount',viewCount);render()};$('readingDirection').onchange=async()=>{
 const key=fileKey,choice=$('readingDirection').value;
 if(busy||!key||globalThis.DrawingMode&&await DrawingMode.flush()===false||key!==fileKey){resolveDirection();return}
 prefs('direction:'+key,choice);
 resolveDirection();
 if(pdf||imageBook)render();else{globalThis.ReaderSelection?.invalidate(L_app_js.t("책 방향이 변경되어 선택을 해제했습니다."));applyDirection()}};window.addEventListener('keydown',e=>{if(e.defaultPrevented||e.isComposing)return;if(e.target.closest?.('#quickTranslation,#storageDialog,#cacheConfirm,#settingsDialog'))return;if(document.querySelector('dialog[open]')||(typeof BetaTranslation!=='undefined'&&BetaTranslation.isActive()))return;if((e.target.id!=='showMenu'&&/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.target.tagName))||e.target.isContentEditable)return;const step=arrowStep(e.key,readingDirection);if(step){e.preventDefault();go(page+step*viewCount)}});render();
initializeReleaseLog();
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
// Refresh received records in place: keep Google session and the opened book alive.
globalThis.ReaderSync={async refresh(){if(busy)return;const annotationsChanged=await Highlights.refresh();if(globalThis.VocabularyReader?.current()){const updated=await VocabularyReader.refresh(null,true);if(!updated&&annotationsChanged)paint();return}let next=page;if(fileKey){next=Number(prefs('page:'+fileKey));if(imageBook){const saved=await ImageBookRegistry.get(imageBook.id);const i=imageBook.pageIds.indexOf(saved?.position?.pageId);if(i>=0)next=i+1}}if(Number.isInteger(next)&&next>=1&&next<=total&&next!==page){page=next;await render()}else if(annotationsChanged)paint()}};

function androidReaderBack(home,t,mirrors){
 if(!/Android/i.test(globalThis.navigator?.userAgent||'')||
    !(navigator.standalone||globalThis.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches))return;
 const key='akaReaderBack', button=$('readerHome');
 document.documentElement.classList.add('android-reader');
 let returning=false;
 function dismiss(){
  const dialog=document.querySelector('dialog[open]:focus-within')||document.querySelector('dialog[open]');
  if(dialog){
   if(dialog.requestClose)dialog.requestClose();
   else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();
   return true;
  }
  if(!$('bookOpenMenu').hidden){$('openBook').click();return true}
  if(!$('dictionaryResult').hidden){$('dictResultClose').click();return true}
  if($('closeRecognition').getClientRects().length){$('closeRecognition').click();return true}
  if(globalThis.DrawingMode?.active()){void DrawingMode.close();return true}
  if(globalThis.Notes?.isEditing()){
   if(Notes.isChoosing()||confirm(t('저장하지 않은 메모 편집을 취소할까요?')))$('noteCancel').click();
   return true;
  }
  if(globalThis.Highlights?.isActive()||globalThis.ReaderSelection?.isSelect()||globalThis.BetaTranslation?.isSelecting()){
   globalThis.Highlights?.cancel();
   globalThis.ReaderSelection?.clear();
   return true;
  }
  return false;
 }
 window.addEventListener('popstate',event=>{
  if(event.state?.[key]){returning=false;return}
  if(home.hidden===false||returning)return;
  // Restore the reader entry without growing history on every gesture.
  returning=true;
  history.forward();
  dismiss();
 });
 async function goHome(event){
  event.preventDefault();
  if(!home.hidden||returning)return;
  if(globalThis.DrawingMode?.active()&&await DrawingMode.close()===false)return;
  if(globalThis.Notes?.isEditing()){
   if(!Notes.isChoosing()&&!confirm(t('저장하지 않은 메모 편집을 취소할까요?')))return;
   $('noteCancel').click();
  }
  globalThis.Highlights?.cancel();
  globalThis.ReaderSelection?.clear();
  if(!$('bookOpenMenu').hidden)$('openBook').click();
  home.hidden=false;
  button.hidden=true;
  mirrors.forEach(update=>update());
  $('viewport').inert=true;
  globalThis.readerWake?.stop?.();
  const label=$('welcomeDemo').querySelector('span');
  label.dataset.i18nText='이어서 읽기';
  label.textContent=t('이어서 읽기');
  if(history.state?.[key])history.back();
 }
 button.onclick=goHome;
 const brand=document.querySelector('.brand-row .brand');
 if(brand)brand.onclick=goHome;
 return ()=>{
  button.hidden=false;
  if(!history.state?.[key])history.pushState({...history.state,[key]:true},'');
 };
}

function initWelcome(){
 const home=$('welcome');
 if(!home?.querySelectorAll)return;
 const t=L_app_js.t;
 if(globalThis.createReaderWake)globalThis.readerWake=createReaderWake(globalThis,AppSettings.read().keepAwake,t);
 const samples=[['オンケイ','恩恵'],['오늘의 학습','글자로 추출'],['りんご','사과 · Apple'],['시험 전','다시 확인하기'],['本質','본질'],['페이지 / 전체','텍스트 추출']];
 const cards=home.querySelectorAll('.welcomeGrid button'), toggle=$('previewToggle');
 function preview(index,masked=false){
  cards.forEach((card,i)=>card.setAttribute('aria-pressed',String(i===index)));
  $('previewName').textContent=t(cards[index].querySelector('strong span').dataset.i18nText);
  $('previewSource').textContent=t(samples[index][0]);
  $('previewResult').textContent=masked?'•••':t(samples[index][1]);
  toggle.hidden=index!==0;
  toggle.textContent=t(masked?'정답 보기':'정답 가리기');
  toggle.onclick=()=>preview(0,!masked);
 }
 cards.forEach((card,i)=>card.onclick=()=>preview(i));
 preview(0);
 $('viewport').inert=true;
 const mirrors=[];
 for(const button of $('foldTools').querySelectorAll('button')){
  const target=$(button.dataset.mirror);
  const update=()=>{
   button.disabled=!home.hidden||target.disabled;
   button.setAttribute('aria-pressed',target.getAttribute('aria-pressed')||'false');
   button.title=button.ariaLabel=target.textContent.trim();
   button.setAttribute('aria-label',button.title);
  };
  button.onclick=()=>target.click();
  new MutationObserver(update).observe(target,{attributes:true,childList:true,characterData:true,subtree:true});
  mirrors.push(update);
  update();
 }
 const armBack=androidReaderBack(home,t,mirrors);
 globalThis.enterReader=()=>{
  if(home.hidden)return;
  armBack?.();
  home.hidden=true;
  globalThis.readerWake?.start();
  $('viewport').inert=false;
  mirrors.forEach(update=>update());
 };
 $('welcomeDemo').onclick=globalThis.enterReader;
 document.addEventListener('click',event=>{
  if(!home.hidden&&event.target.closest?.('#highlightRegion,#quickHighlight,#quickNote,#quickDrawing,#quickVocabulary,#quickTranslate,#extractText,#hideAll,#toggle,#plus,#minus,#fit'))globalThis.enterReader();
 },true);
}
initWelcome();
