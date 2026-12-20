'use strict';
var L_app_js=globalThis.I18n||{t:(s,v)=>v?s.replace(/\{(\w+)\}/g,(m,k)=>v[k]??m):s,error:s=>s,locale:undefined};
pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js';
const $=id=>document.getElementById(id), canvas=$('page'),ctx=canvas.getContext('2d',{willReadFrequently:true});
let epub=null,epubSecond=null,imageBook=null,lastRenderedPage=1;
let tapSuppressedUntil=0;
let readingDirection='ltr';
let viewCount=1,scrollLock=0,scrollSum=0,scrollTime=0,arrivalBottom=false;
let pdf=null,img=null,raw=null,page=1,total=3,hidden=false,zoom=1,busy=false,fileKey='',sequence=0;
const status=(s,keepCount=false)=>{$('status').textContent=s;if(!keepCount)$('readerTopbar').classList.remove('page-ready')};
function showPageCount(){
 $('foldCurrent').textContent=viewCount===2&&page<total?page+'–'+(page+1):String(page);
 $('foldTotal').textContent=total;
 const label=$('readerBookTitle');
 const name=($('filename').textContent||'').replace(/\.(?:pdf|epub|png|jpe?g|webp)$/i,'');
 if(label.textContent!==name)label.textContent=label.title=name;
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
function paint(){globalThis.ReaderTabs?.repaint();globalThis.Highlights?.prepareSheet();globalThis.Highlights?.draw();globalThis.ReaderSelection?.protect();if(epubSecond)epubSecond.paint(sheetOriginalActive(),sessionSensitivities);if(epub)epub.paint(sheetOriginalActive(),sessionSensitivities);if(!raw&&!epub)return;if(!epub){const copy=new ImageData(new Uint8ClampedArray(raw.data),raw.width,raw.height);ctx.putImageData(hidden?mask(copy,sheetSensitivity()):copy,0,0);}$('toggle').textContent=hidden&&sheetMode==='highlight'?L_app_js.t("숨김 해제"):L_app_js.t("형광펜 숨기기");$('toggle').setAttribute('aria-pressed',String(hidden&&sheetMode==='highlight'));$('hideAll').textContent=hidden&&sheetMode==='all'?L_app_js.t("숨김 해제"):L_app_js.t("색상 숨기기");$('hideAll').setAttribute('aria-pressed',String(hidden&&sheetMode==='all'));$('badge').textContent=hidden?'Sheet ON':'Sheet OFF';globalThis.AppLayout?.sheetState();globalThis.HighlightNavigator?.changed();globalThis.NoteNavigator?.changed();}
function applyDirection(){if(epub)epub.frame.style.order=readingDirection==='rtl'&&epubSecond?'2':'0';if(epubSecond)epubSecond.frame.style.order=readingDirection==='rtl'?'1':'2';$('readingDirection').disabled=total<2;}
function positionEpubInput(){
 const input=$('epubInput');
 if(input)input.style.top=(($('drawingTools')?.offsetHeight||0)+$('readerTopbar').offsetHeight+($('vocabReaderBar')?.offsetHeight||0))+'px';
}
if(globalThis.ResizeObserver&&$('drawingTools'))new ResizeObserver(positionEpubInput).observe($('drawingTools'));
function size(){$('epubInput').hidden=!epub;positionEpubInput();applyDirection();if(epub)epub.size(zoom);if(epubSecond)epubSecond.size(zoom);const w=Math.max(150,$('viewport').clientWidth);canvas.style.width=Math.round(w*zoom)+'px';canvas.style.height='auto';$('zoomLabel').textContent=Math.round(zoom*100)+'%';globalThis.ReaderSelection?.resize();globalThis.Highlights?.draw()}
// Draw plain book pages so selection, masking and annotation use the normal reader.
function demo(number){
 const sheet=document.createElement('canvas');
 sheet.width=1100;sheet.height=1450;
 const c=sheet.getContext('2d'),ink='#303a32',accent='#30574d',muted='#576355';
 const tr=(ko,en,ja)=>({ko,en,ja}[L_app_js.locale]||ko);
 const text=(value,y,size=30,x=84,color=ink,weight=400,width=932,family='sans-serif')=>{
  c.fillStyle=color;c.font=weight+' '+size+'px '+family;
  c.fillText(value,x,y,width);
 };
 const rule=y=>{c.fillStyle='#d5d9ce';c.fillRect(84,y,932,2)};
 const heading=(title,y)=>text(title,y,36,84,accent,700);
 const paragraph=(value,y)=>{
  const parts=value.split(' ');
  c.font='30px sans-serif';
  let line='';
  for(const part of parts){
   const next=line?line+' '+part:part;
   if(c.measureText(next).width>932&&line){text(line,y);y+=46;line=part}
   else line=next;
  }
  text(line,y);
 };
 const labels=[tr('학습 시트','Study sheet','学習シート'),tr('문장 읽기','Reading','読解'),tr('형광펜과 필기','Highlights & notes','蛍光ペンとメモ')];
 c.fillStyle='#fffdf7';c.fillRect(0,0,1100,1450);
 text('AKA SHEET   /   '+L_app_js.t('체험용 학습지'),92,24,84,accent,700);
 c.textAlign='right';text('0'+number+'   '+labels[number-1],92,24,1016,accent,700);c.textAlign='left';rule(122);
 if(number===1){
  text(tr('뜻을 가리고 떠올려 보세요','Hide the answers and recall them','意味を隠して思い出そう'),223,56,84,ink,700);
  paragraph(tr('학습 시트에서 빨강만 선택하고 색상 숨기기를 누르세요. 영어 단어를 보고 뜻을 떠올린 뒤 숨김 해제로 정답을 확인하세요.','Select only red, then choose Hide colors. Recall each meaning from the English word. Choose Show to check your answers.','学習シートで赤だけを選び、色を隠します。英単語から意味を思い出し、もう一度押して答えを確認しましょう。'),304);
  rule(440);
  const rows=[[tr('영어 단어','English','英語'),tr('우리말 뜻','Korean','韓国語'),tr('일본어','Japanese','日本語')],['forest','숲','森'],['shade','그늘','木陰'],['breeze','산들바람','そよ風'],['path','오솔길','小道'],['leaf','잎','葉']];
  rows.forEach((row,i)=>{
   const y=i?494+100*i:490;
   row.forEach((v,j)=>text(v,y,i?38:27,100+305*j,i?[ink,'#df5043','#296cce'][j]:muted,600,292));
   rule(y+34);
  });
  heading(tr('두 가지 색으로 복습하기','Review with two colors','2色で復習しよう'),1120);
  paragraph(tr('이번에는 빨강과 파랑을 함께 선택하고 색상 숨기기를 누르세요. 영어 단어만 보고 한국어와 일본어 뜻을 모두 말해 보세요.','Select red and blue together and hide both colors. Say each word in Korean and Japanese.','赤と青を選んで両方の色を隠します。英単語を見て韓国語と日本語で答えましょう。'),1186);
  text(tr('다음 장으로 넘어가기 전에 숨김을 해제하세요.','Show both colors before turning the page.','次のページに進む前に色を再表示しましょう。'),1310,28,84,muted);
 }else if(number===2){
  text(tr('문장 속 단어를 모아 보세요','Collect words as you read','文中の単語を集めよう'),223,56,84,ink,700);
  paragraph(tr('영역 선택을 누르고 아래 첫 문장을 드래그하세요. OCR이 이미지 속 글자를 읽어 텍스트로 바꿔 줍니다.','Choose Select area and drag over the first sentence. OCR turns the image into text.','範囲選択で最初の文を囲みます。OCRで画像の文字がテキストになります。'),300);
  rule(410);
  ['A cool breeze moves the leaves.','We follow a narrow path through the forest.','We rest in the shade of a tall tree.'].forEach((v,i)=>text(v,490+68*i,42,108,ink,400,884,'Georgia, serif'));
  rule(680);
  heading('01   '+tr('번역으로 뜻 확인하기','Check the translation','翻訳で意味を確認'),752);
  paragraph(tr('인식 결과를 원문과 비교하고 번역을 누르세요. 아래 해석과 비교해 보세요.','Check the recognized text, then translate it. Compare the Korean translation below.','認識結果を原文と比べてから翻訳し、下の訳と比べましょう。'),811);
  text(tr('시원한 산들바람이 나뭇잎을 흔듭니다.','시원한 산들바람이 나뭇잎을 흔듭니다.','涼しいそよ風が木の葉を揺らします。'),927,32,110,accent,600);
  heading('02   '+tr('사전에서 찾고 단어장에 담기','Look up and save a word','辞書で調べて単語帳に追加'),1014);
  paragraph(tr('breeze만 선택해 사전에서 뜻을 찾아보세요. 단어장에 추가할 때는 첫 문장을 예문으로 써 보세요.','Select breeze and look it up in the dictionary. Save it to your vocabulary with the first sentence as an example.','breeze を選んで辞書で調べ、最初の文を例文にして単語帳に追加しましょう。'),1075);
  heading('03   '+tr('단어장으로 복습하기','Review your vocabulary','単語帳で復習'),1220);
  paragraph(tr('책 열기에서 단어장 열기를 선택하면 저장한 단어와 예문을 책처럼 읽을 수 있어요.','Open your vocabulary from the book menu to read the words and examples as a book.','本を開くメニューから単語帳を開くと、保存した単語と例文を本のように読めます。'),1280);
 }else{
  text(tr('읽은 문장에 표시해 보세요','Mark up a sentence','読んだ文に印を付けよう'),217,54,84,ink,700);
  heading('01   '+tr('빠른 형광펜으로 칠하기','Use the quick highlighter','クイック蛍光ペンを使う'),302);
  paragraph(tr('빠른 형광펜을 누르고 색을 선택한 뒤 in the shade를 따라 그어 보세요.','Open the quick highlighter, pick a color and draw over in the shade.','クイック蛍光ペンで色を選び、下の in the shade をなぞりましょう。'),365);
  rule(459);text('We rest in the shade of a tall tree.',540,47,108,ink,400,884,'Georgia, serif');rule(590);
  paragraph(tr('점선 사각형 아이콘으로 바꿔 a tall tree를 감싸 보세요. 표시를 마치면 완료를 누르세요.','Switch to the dashed rectangle and drag around a tall tree. Choose Done.','点線の四角に切り替え、a tall tree を囲んで完了を押します。'),650);
  text(tr('형광펜 숨기기와 숨김 해제를 차례로 눌러 표시를 비교해 보세요.','Hide the highlights, then show them again.','蛍光ペンを隠してから再表示してみましょう。'),772,28,84,muted);
  heading('02   '+tr('내 말로 풀어 쓰기','Write in your own words','自分の言葉で書く'),854);
  paragraph(tr('텍스트 메모를 누르고 빈 줄에 영역을 지정한 뒤 해석을 적어 보세요.','Choose a text note, drag over the lines and write your translation.','テキストメモで空欄を囲み、訳を書きましょう。'),913);
  rule(1020);rule(1080);
  heading('03   '+tr('직접 그려 보기','Sketch the scene','絵を描こう'),1152);
  text(tr('그리기 모드를 켜고 아래에 나무와 그늘을 그려 보세요.','Turn on drawing mode and sketch a tree and its shade.','描画モードで下に木と木陰を描きましょう。'),1211);
  c.fillStyle='#bdc5bb';
  for(let x=90;x<1016;x+=30)for(let y=1250;y<1360;y+=30)c.fillRect(x,y,3,3);
 }
 text(number<3?tr('다음','Next','次')+'   /   '+labels[number]:tr('이제 책 열기에서 내 책으로 연습해 보세요.','Open your own book to keep practicing.','自分の本でも試してみましょう。'),1410,23,84,muted);
 text('0'+number+'   /   03',1410,23,915,muted);
 return sheet;
}
function composeSheets(sheets){globalThis.Highlights?.canvasSurfaces(sheets.map((s,i)=>({number:page+i,width:s.width,height:s.height})));canvas.width=sheets.reduce((w,c)=>w+c.width,0);canvas.height=Math.max(...sheets.map(c=>c.height));ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);const arranged=readingDirection==='rtl'?[...sheets].reverse():sheets;let x=0;for(const c of arranged){ctx.drawImage(c,x,0);x+=c.width}}
async function openImageBook(next,{signal,onProgress=()=>{},onCommit=()=>{}}={}){await next.identify({signal,onProgress});let saved=null;try{saved=await ImageBookRegistry.get(next.id)}catch{}const found=saved?.position?.pageId?next.pageIds.indexOf(saved.position.pageId):-1,nextPage=found>=0?found+1:1;onProgress(L_app_js.t("첫 페이지를 준비하고 있습니다…"),true);await next.sheets(nextPage-1,viewCount,signal);if(signal?.aborted)throw new DOMException(L_app_js.t("취소됨"),'AbortError');
 if(globalThis.DrawingMode&&await DrawingMode.close()===false)throw Error(L_app_js.t("필기 저장을 완료한 뒤 책을 변경하세요."));if(!globalThis.ReaderTabs?.park(next.id))await globalThis.VocabularyReader?.discardHeld();onCommit();globalThis.ReaderSelection?.documentChanged();if(pdf)await pdf.destroy().catch(()=>{});if(epubSecond){epubSecond.destroy();epubSecond=null}if(epub)epub.destroy();if(imageBook)imageBook.dispose();pdf=img=epub=null;imageBook=next;canvas.hidden=false;fileKey=next.id;page=lastRenderedPage=nextPage;total=next.entries.length;zoom=1;await globalThis.Highlights?.load(next.id);if(!globalThis.ReaderTabs?.multiple())applySheetDefaults(false);$('filename').textContent=next.title+' · '+total+L_app_js.t("장");try{await ImageBookRegistry.register(next.manifest())}catch{SettingsUI.toast(L_app_js.t("책은 열었지만 읽기 기록을 저장하지 못했습니다."))}
}
// Page pixels and annotations are prepared separately. Reveal them together.
let annotationFrame=0;
function settlePageLayers(){
 globalThis.Highlights?.draw();
 globalThis.Notes?.draw();
 globalThis.DrawingMode?.render();
 annotationFrame=requestAnimationFrame(()=>{
  annotationFrame=0;
  document.body.classList.remove('changing-page');
 });
}
async function render(){if(globalThis.ReaderTabs?.notebook)return true;if(busy)return;resolveDirection();if(pdf||img||imageBook||epub)globalThis.enterReader?.();busy=true;
 if(annotationFrame)cancelAnimationFrame(annotationFrame);
 document.body.classList.add('changing-page');
 globalThis.ReaderSelection?.reset();const pdfPages=[];const token=++sequence;$('prev').disabled=$('next').disabled=true;try{if(epub){status(L_app_js.t("EPUB 본문을 준비하고 있습니다…"),true);await epub.show(page);if(viewCount===2&&page<total){if(!epubSecond)epubSecond=epub.vocabulary?epub.copy():new LocalEpub(epub.zip,epub.chapters,epub.types,epub.scanIndex);await epubSecond.show(page+1)}else if(epubSecond){epubSecond.destroy();epubSecond=null;canvas.hidden=true;}}else if(imageBook){status(L_app_js.t("이미지 페이지를 준비하고 있습니다…"),true);composeSheets(await imageBook.sheets(page-1,viewCount));}else if(pdf){status(L_app_js.t("페이지를 준비하고 있습니다…"),true);const sheets=[];for(let n=page;n<=Math.min(total,page+viewCount-1);n++){const p=await pdf.getPage(n);const base=p.getViewport({scale:1});const v=p.getViewport({scale:Math.min(2,1600/Math.max(base.width,base.height))});const c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);await p.render({canvasContext:c.getContext('2d'),viewport:v}).promise;sheets.push(c);pdfPages.push({proxy:p,viewport:v,number:n})}composeSheets(sheets)}else if(img){const s=Math.min(1,1800/Math.max(img.width,img.height));canvas.width=Math.round(img.width*s);canvas.height=Math.round(img.height*s);ctx.drawImage(img,0,0,canvas.width,canvas.height);}else{composeSheets(Array.from({length:Math.min(viewCount,total-page+1)},(_,i)=>demo(page+i)))}if(token!==sequence)return;if(!epub)raw=ctx.getImageData(0,0,canvas.width,canvas.height);paint();size();if(globalThis.ReaderSelection)await ReaderSelection.prepare(pdfPages);$('number').value=page;$('number').max=total;$('total').textContent=total;$('viewMode').disabled=total<2;if(fileKey)prefs('page:'+fileKey,page);if(imageBook)ImageBookRegistry.position(imageBook.id,imageBook.pageIds[page-1]).catch(()=>{});globalThis.VocabularyReader?.persist();lastRenderedPage=page;$('number').setAttribute('aria-label',epub?L_app_js.t("본문 번호"):L_app_js.t("페이지 번호"));status(epub||pdf||imageBook?L_app_js.t("좌우 절반 클릭·탭으로 넘기기 · 아래 스크롤: 다음 · 위 스크롤: 이전.")+(viewCount===2?L_app_js.t(" 현재 ")+page+'–'+Math.min(total,page+1)+' / '+total:''):img?L_app_js.t("이미지 학습 페이지"):L_app_js.t("체험용 학습지"));showPageCount();globalThis.ReaderTabs?.ready();return true;}catch(e){if(imageBook)page=lastRenderedPage;status(L_app_js.t("페이지를 표시하지 못했습니다: ")+L_app_js.error(e.message))}finally{busy=false;positionPages(arrivalBottom);settlePageLayers();arrivalBottom=false;scrollLock=Date.now()+150;$('prev').disabled=page<=1;$('next').disabled=page+viewCount>total;}}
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
  if(!globalThis.ReaderTabs?.park(readerKey))await globalThis.VocabularyReader?.discardHeld();
  globalThis.ReaderSelection?.documentChanged();
  if(pdf)await pdf.destroy();
  if(epubSecond){epubSecond.destroy();epubSecond=null;}
  if(epub)epub.destroy();
  if(imageBook){imageBook.dispose();imageBook=null}
  epub=newEpub;pdf=newPdf;img=newImg;committed=true;
  canvas.hidden=!!epub;total=nextTotal;fileKey=readerKey;page=nextPage;
  $('filename').textContent=file.name;zoom=1;
  if(globalThis.Highlights)await Highlights.load(fileKey);
  if(!globalThis.ReaderTabs?.multiple())applySheetDefaults(false);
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
async function go(n,bottom=false,reason='turn'){if(globalThis.ReaderTabs?.notebook)return ReaderTabs.notebook.step(n-ReaderTabs.notebook.doc.index-1);if(globalThis.VocabPlus?.editing)return;if(busy||pageNavigation)return;const target=Math.min(total,Math.max(1,n||1));if(target===page)return;pageNavigation=true;try{if(globalThis.DrawingMode&&await DrawingMode.flush()===false){$('number').value=page;return}globalThis.ReaderSelection?.invalidate(L_app_js.t("페이지가 변경되어 선택을 해제했습니다."));const from=page;arrivalBottom=bottom;page=target;scrollLock=Date.now()+1200;scrollSum=0;const ok=await render();if(ok)globalThis.DriveSync?.pageMoved({from,to:target,direct:reason==='jump'})}finally{pageNavigation=false;globalThis.DrawingMode?.render()}} $('prev').onclick=()=>go(page-viewCount);$('next').onclick=()=>go(page+viewCount);$('number').onchange=e=>go(Number(e.target.value),false,'jump');
function bindPageNumberInput(field){
 // A virtual keyboard can resize the window twice. Both resize handlers
 // must skip reader selection cleanup while an editor still owns the caret.
 const editor=()=>{
  const n=document.activeElement;
  return n?.isContentEditable||n?.matches('textarea,input:not([type=button],[type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=submit],[type=reset])')
 };
 const angle=()=>window.screen?.orientation?.angle??window.orientation;
 let width=innerWidth,rotation=angle(),deferred=false;
 document.addEventListener('focusin',()=>{if(editor()){width=innerWidth;rotation=angle()}},true);
 globalThis.keepPageInputOnResize=()=>{
  if(!editor())return false;
  if(Math.abs(innerWidth-width)>2||angle()!==rotation){
   // Rebase after both resize listeners have handled a rotation or split-view resize.
   requestAnimationFrame(()=>{width=innerWidth;rotation=angle()});
   deferred=false;return false
  }
  deferred=true;return true
 };
 document.addEventListener('focusout',()=>{
  if(deferred)requestAnimationFrame(()=>{if(deferred&&!editor()){deferred=false;size()}})
 },true);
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
 if(pdf||imageBook)render();else{globalThis.ReaderSelection?.invalidate(L_app_js.t("책 방향이 변경되어 선택을 해제했습니다."));applyDirection()}};window.addEventListener('keydown',e=>{if(e.defaultPrevented||e.isComposing)return;if(e.target.closest?.('#quickTranslation,#storageDialog,#cacheConfirm,#settingsDialog'))return;if(document.querySelector('dialog[open]')||(typeof BetaTranslation!=='undefined'&&BetaTranslation.isActive()))return;const drawing=globalThis.DrawingMode?.active();
 const toolButton=drawing&&e.target.closest?.('#drawingTools button,#quickDrawing,#quickHighlight,#inlineDrawingNote');
 if((!toolButton&&e.target.id!=='showMenu'&&/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.target.tagName))||e.target.isContentEditable)return;
 if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
 const step=arrowStep(e.key,readingDirection);
 if(step&&fileKey){e.preventDefault();if(!drawing||!DrawingMode.penDown())go(page+step*viewCount)}});
initializeReleaseLog();
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
// Refresh received records in place: keep Google session and the opened book alive.
globalThis.ReaderSync={async refresh(){if(busy)return;const annotationsChanged=await Highlights.refresh();if(globalThis.VocabularyReader?.current()){const updated=await VocabularyReader.refresh(null,true);if(!updated&&annotationsChanged)paint();return}let next=page;if(fileKey){next=Number(prefs('page:'+fileKey));if(imageBook){const saved=await ImageBookRegistry.get(imageBook.id);const i=imageBook.pageIds.indexOf(saved?.position?.pageId);if(i>=0)next=i+1}}if(Number.isInteger(next)&&next>=1&&next<=total&&next!==page){page=next;await render()}else if(annotationsChanged)paint()}};

function androidReaderBack(home,t,mirrors){
 if(!(/Android/i.test(globalThis.navigator?.userAgent||'')||navigator.userAgentData?.platform==='Android')||
    !(navigator.standalone||globalThis.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches))return;
 const key='akaReaderBack', button=$('readerHome');
 document.documentElement.classList.add('android-reader');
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
 // Install at startup, including direct notebook launches. Chrome can skip
 // unactivated history entries, so wait for the first interaction to push.
 function protect(){
  if(!history.state?.[key])history.pushState({...history.state,[key]:true},'');
 }
 let watcher;
 function watch(){
  if(!globalThis.CloseWatcher||watcher||document.hidden)return;
  watcher=new CloseWatcher();
  watcher.onclose=()=>{watcher=null;try{dismiss()}finally{watch()}};
 }
 function arm(){protect();watch()}
 watch();
 for(const type of ['pointerup','click','keydown'])window.addEventListener(type,arm,true);
 window.addEventListener('pageshow',()=>{watch();if(navigator.userActivation?.hasBeenActive)protect()});
 window.addEventListener('popstate',event=>{
  if(event.state?.[key])return;
  protect();
  dismiss();
 });
 async function goHome(event){
  event.preventDefault();
  if(!home.hidden)return;
  if(globalThis.ReaderTabs?.notebook)return ReaderTabs.back();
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
  protect();
 }
 button.onclick=goHome;
 const brand=document.querySelector('.brand-row .brand');
 if(brand)brand.onclick=goHome;
 return ()=>{
  button.hidden=false;
  arm();
 };
}

function initWelcome(){
 const home=$('welcome');
 if(!home?.querySelectorAll)return;
 const t=L_app_js.t;
 if(globalThis.createReaderWake)globalThis.readerWake=createReaderWake(globalThis,AppSettings.read().keepAwake,t);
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
  home.hidden=true;globalThis.ReaderTabs?.ready();
  globalThis.readerWake?.start();
  $('viewport').inert=false;
  mirrors.forEach(update=>update());
 };
 globalThis.openDemoBookTab=async()=>{
  if(busy||globalThis.ReaderTabs?.locked())return false;
  const key='demo:v2';
  const existing=globalThis.ReaderTabs?.focusExisting(key);
  if(existing){globalThis.enterReader();return existing}
  if(globalThis.DrawingMode&&await DrawingMode.close()===false)return false;
  globalThis.ReaderTabs?.park(key);
  globalThis.ReaderSelection?.documentChanged();
  fileKey=key;total=3;page=lastRenderedPage=Math.min(total,Math.max(1,parseInt(prefs('page:'+key),10)||1));
  zoom=1;canvas.hidden=false;$('filename').textContent=t('체험용 학습지');
  globalThis.VocabularyReader?.controls();
  globalThis.enterReader();
  busy=true;try{await Highlights.load(key)}finally{busy=false}
  return render()
 };
 $('welcomeDemo').onclick=()=>fileKey?globalThis.enterReader():globalThis.openDemoBookTab();
 document.addEventListener('click',event=>{
  if(!home.hidden&&event.target.closest?.('#highlightRegion,#quickHighlight,#quickNote,#quickDrawing,#quickVocabulary,#quickTranslate,#extractText,#hideAll,#toggle,#plus,#minus,#fit')){
   if(fileKey)globalThis.enterReader();
   else{
    event.preventDefault();event.stopImmediatePropagation();
    const action=event.target.closest('button');
    globalThis.openDemoBookTab().then(ok=>{if(ok)action?.click()})
   }
  }
 },true);
}
initWelcome();
