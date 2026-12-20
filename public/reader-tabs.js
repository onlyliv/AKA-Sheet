'use strict';
(()=>{
 const E=id=>document.getElementById(id), t=s=>I18n.t(s);
 const work=document.querySelector('.workspace'),viewport=E('viewport');
 function element(tag,cls,parent){
  const el=document.createElement(tag);el.className=cls;if(parent)parent.append(el);return el
 }
 function button(parent,label,action,icon){
  const b=element('button','',parent);b.type='button';b.textContent=icon||t(label);
  b.title=t(label);b.setAttribute('aria-label',b.title);b.onclick=action;return b
 }
 const shell=element('div','tabShell');work.before(shell);
 const bar=element('div','bookTabs',shell),list=element('div','bookTabList',bar);
 const plus=button(bar,'열기',e=>{e.stopPropagation();if(allowed())showBookTabMenu(plus)},'＋');
 const menu=button(bar,'분할 보기',()=>{actions.classList.toggle('expanded')},'◫');
 menu.className='splitMenu';
 const actions=element('div','splitActions',bar);
 document.addEventListener('click',e=>{if(e.target!==menu)actions.classList.remove('expanded')});
 const panes=element('div','tabPanes',shell);panes.append(work);
 const divider=element('div','paneDivider',panes),other=element('div','otherPane',panes);
 const header=element('div','otherHeader',other),count=element('span','',header),title=element('strong','',header);
 const preview=element('div','otherPage',other);
 const tabs=[];let active=null,peer=null,reverse=false,switching=false,layout='',ratio=50;
 function locked(){return !!globalThis.VocabPlus?.editing||transferring||turning||switching||busy||pageNavigation||Notes.isActive()||Highlights.isActive()||ReaderSelection.isSelect()||ReaderSelection.isPreparing()||BetaTranslation.isActive()}
 function allowed(){
  if(!locked())return true;
  SettingsUI.toast(t('편집을 완료하거나 취소해 주세요.'));return false
 }
 function mount(tab){
  work.classList.toggle('nbActive',!!tab?.notebook);
  if(tab?.notebook){work.append(tab.notebook.root);tab.notebook.refresh();tab.notebook.reflow()}
 }
 function capture(){
  if(active?.notebook){active.notebook.root.remove();active.notebook.flush().catch(()=>{});mount(null);return}

  if(!active)return;
  const frames=[epub,epubSecond].filter(Boolean);
  Object.assign(active,{direction:readingDirection,pdf,img,imageBook,epub,epubSecond,fileKey,page,total,viewCount,zoom,
   title:E('filename').textContent,x:viewport.scrollLeft,y:viewport.scrollTop,
   offsets:frames.map(b=>[b.frame.contentWindow.scrollX,b.frame.contentWindow.scrollY])});
  for(const b of frames)b.frame.hidden=true;
  active.bitmap=epub?null:raw;
  const box=viewport.getBoundingClientRect();
  active.marks=[];
  for(const node of document.querySelectorAll('#highlightLayer > *,#noteLayer > *')){
   const rect=node.getBoundingClientRect(),copy=node.cloneNode(true);
   const originals=[node,...node.querySelectorAll('canvas')],copies=[copy,...copy.querySelectorAll('canvas')];
   originals.forEach((n,i)=>{if(n.tagName==='CANVAS'&&n.width&&n.height)copies[i].getContext('2d').drawImage(n,0,0)});
   copy.removeAttribute('id');copy.inert=true;
   Object.assign(copy.style,{position:'absolute',left:(rect.left-box.left+viewport.scrollLeft)/box.width*100+'%',top:(rect.top-box.top+viewport.scrollTop)/box.width*100+'cqw',width:rect.width/box.width*100+'%',height:rect.height/box.width*100+'cqw',pointerEvents:'none'});
   active.marks.push(copy)
  }
  active.capturedPage=page;active.capturedMarks=active.marks;
  pdf=img=imageBook=epub=epubSecond=null;
 }
 function park(key){
  if(active){
   VocabularyReader.persist();capture();
   const duplicate=tabs.find(b=>b.fileKey===key);
   if(duplicate)dispose(duplicate);
  }
  active={fileKey:key};tabs.push(active);return true
 }
 function ready(){
  if(active?.notebook){refresh();return}
  if(!E('welcome').hidden){
   bar.hidden=true;return
  }
  if(!active){active={};tabs.push(active)}
  Object.assign(active,{title:E('filename').textContent,fileKey,page,total});
  VocabularyReader.controls();refresh()
 }
 async function focusTab(tab,fromPen=false){
  if(!tab||!tabs.includes(tab)||(!fromPen&&!allowed())||busy||pageNavigation||switching)return false;
  if(tab===active){if(!E('welcome').hidden)globalThis.enterReader();return true}
  if(tab.notebook&&DrawingMode.active()&&await DrawingMode.close()===false)return false;
  switching=true;
  try{
   capture();
   // Never move the outgoing pixel buffer or annotation layers into the new pane.
   work.classList.add('switching-book');
   raw=null;ctx.clearRect(0,0,canvas.width,canvas.height);
   if(tab===peer){peer=active;reverse=!reverse}
   releasePreview(tab);active=tab;tab.marks=tab.capturedMarks=null;
   ({pdf,img,imageBook,epub,epubSecond,fileKey,page,total,viewCount,zoom}=tab);
   mount(tab);
   if(tab.notebook){E('filename').textContent=tab.title;refresh();return true}
   lastRenderedPage=page;canvas.hidden=!!epub;tab.bitmap=null;
   E('filename').textContent=tab.title;E('viewMode').value=String(viewCount);
   ReaderSelection.documentChanged();VocabularyReader.controls();refresh();
   await Highlights.load(fileKey||'demo:v2');
   if(!await render())return false;
   viewport.scrollTo(tab.x,tab.y);
   [epub,epubSecond].forEach((b,i)=>{if(b&&tab.offsets[i])b.frame.contentWindow.scrollTo(...tab.offsets[i])});
   return true
  }finally{
   work.classList.remove('switching-book');switching=false
  }
 }
 function dispose(tab){
  if(tab.notebook){Notebooks.release(tab.notebook);tab.notebook.root.remove()}
  releasePreview(tab);
  if(peer===tab){peer=null;layout='';reverse=false}
  tabs.splice(tabs.indexOf(tab),1);
  tab.pdf?.destroy().catch(()=>{});tab.imageBook?.dispose();tab.epub?.destroy();tab.epubSecond?.destroy()
 }
 async function close(tab){
  if(!allowed())return;
  if(tab.notebook&&!await tab.notebook.canClose())return;
  if(tabs.length===1){
   switching=true;
   try{
    VocabularyReader.persist();ReaderSelection.documentChanged(false);
    capture();dispose(tab);active=null;VocabularyReader.controls();
    fileKey='';page=lastRenderedPage=1;total=3;zoom=1;canvas.hidden=false;
    E('filename').textContent='';E('readerBookTitle').textContent='';status('');E('welcome').hidden=false;viewport.inert=true;
    E('readerHome').hidden=true;globalThis.readerWake?.stop?.();
    const label=E('welcomeDemo').querySelector('span');
    if(label){label.dataset.i18nText='체험용 학습지';label.textContent=t('체험용 학습지')}
    raw=null;ctx.clearRect(0,0,canvas.width,canvas.height);refresh()
   }finally{switching=false}
   return
  }
  if(tab===active&&!await focusTab(peer||tabs.find(x=>x!==active)))return;
  dispose(tab);refresh();size()
 }
 function split(next){
  if(!allowed())return;
  if(next==='swap'){reverse=!reverse;ratio=100-ratio}
  else{
   if(next&&!peer)peer=tabs.slice().reverse().find(x=>x!==active);
   if(next&&!peer){showBookTabMenu(plus);return}
   if(!next){peer=null;reverse=false}
   layout=next;ratio=50
  }
  refresh();size()
 }
 button(actions,'한 화면',()=>split(''));
 button(actions,'좌우 분할',()=>split('row'));
 button(actions,'상하 분할',()=>split('column'));
 const swap=button(actions,'화면 교환',()=>split('swap'),'⇄');
 async function selectPeer(step=0){
  if(step&&DrawingMode.active())return turnPeer(step);
  if(!await focusTab(peer))return;
  if(step&&active.notebook)return active.notebook.step(step);
  if(step)await go(page+step*viewCount)
 }
 button(header,'이전',()=>selectPeer(-1),'‹');button(header,'다음',()=>selectPeer(1),'›');
 button(header,'한 화면',async()=>{if(await focusTab(peer))split('')},'⤢');
 // Render the other pane without borrowing the active reader or its annotation stores.
 let turning=null,transferring=false;
 function releasePreview(tab){
  tab?.previewBooks?.forEach(b=>b.destroy());
  if(tab)tab.previewBooks=null
 }
 async function renderPeer(tab,n){
  const pages=Array.from({length:Math.min(tab.viewCount,tab.total-n+1)},(_,i)=>n+i);
  const books=[];
  try{
   let bitmap=null;
   if(tab.epub){
    for(const number of pages){
     const base=tab.epub;
     const b=base.vocabulary?base.copy():new LocalEpub(base.zip,base.chapters,base.types,base.scanIndex);
     b.background=true;books.push(b);await b.show(number)
    }
   }else{
    const sheets=[];
    if(tab.pdf){
     for(const number of pages){
      const p=await tab.pdf.getPage(number),v=p.getViewport({scale:1});
      const vp=p.getViewport({scale:Math.min(2,1600/Math.max(v.width,v.height))});
      const c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
      await p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;sheets.push(c)
     }
    }else if(tab.imageBook)sheets.push(...await tab.imageBook.sheets(n-1,tab.viewCount));
    else sheets.push(...pages.map(demo));
    const c=document.createElement('canvas'),ctx=c.getContext('2d');
    c.width=sheets.reduce((w,s)=>w+s.width,0);c.height=Math.max(...sheets.map(s=>s.height));
    ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
    let x=0;
    if(tab.direction==='rtl')sheets.reverse();
    for(const s of sheets){ctx.drawImage(s,x,0);x+=s.width}
    bitmap=ctx.getImageData(0,0,c.width,c.height)
   }
   if(peer!==tab)return;
   releasePreview(tab);
   Object.assign(tab,{page:n,previewBooks:books.splice(0),bitmap,offsets:[],marks:n===tab.capturedPage?tab.capturedMarks:[],x:0,y:0});
   preview.ownerTab=null;preview.scrollTo(0,0);
   count.textContent=n+' / '+tab.total;repaint();
   if(tab.fileKey)prefs('page:'+tab.fileKey,n);
   if(tab.epub?.vocabulary){
    const {groups,notebook,config}=tab.epub.model;
    prefs('vocabulary-position:'+notebook.id,JSON.stringify({entry:groups[n-1][0].id,...config}))
   }
   if(tab.imageBook)ImageBookRegistry.position(tab.imageBook.id,tab.imageBook.pageIds[n-1]).catch(()=>{})
  }catch(e){SettingsUI.toast(t('페이지를 표시하지 못했습니다: ')+e.message)}
  finally{books.forEach(b=>b.destroy())}
 }
 function turnPeer(step){
  if(!peer||turning||transferring||switching)return;
  if(peer.notebook)return focusTab(peer).then(ok=>{if(ok)active.notebook.step(step)});
  const n=Math.max(1,peer.page+step*peer.viewCount);
  if(n===peer.page||n>peer.total)return;
  turning=renderPeer(peer,n).finally(()=>{turning=null})
 }
 async function movePen(){
  if(transferring||switching||!peer||DrawingMode.penDown())return;
  const target=peer,tool=DrawingMode.toolState();
  if(!tool)return;
  transferring=true;
  try{
   if(turning)await turning;
   if(target!==peer||DrawingMode.penDown()||!DrawingMode.active())return;
   if(!await DrawingMode.close())return;
   await focusTab(target,true);
   if(!await DrawingMode.resume(tool))SettingsUI.toast(t('편집을 완료하거나 취소해 주세요.'))
  }finally{transferring=false}
 }
 let start=null,ignoreClick=false;
 preview.onpointerdown=e=>{
  ignoreClick=false;start=null;
  if(!DrawingMode.active())return;
  if(e.pointerType==='pen'){
   ignoreClick=true;
   if(e.button===0){e.preventDefault();movePen()}
   return
  }
  if(e.button===0)start={id:e.pointerId,x:e.clientX,y:e.clientY}
 };
 preview.onpointercancel=()=>{start=null;ignoreClick=true};
 preview.onpointerup=e=>{
  if(!start||start.id!==e.pointerId||!DrawingMode.active())return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  start=null;ignoreClick=true;
  if(Math.abs(dy)>Math.max(12,Math.abs(dx)))return;
  const r=preview.getBoundingClientRect();
  const next=Math.abs(dx)>35?dx<0:e.clientX>r.left+r.width/2;
  turnPeer(next!==(peer.direction==='rtl')?1:-1)
 };
 preview.onclick=()=>{if(!ignoreClick&&!DrawingMode.active())selectPeer();ignoreClick=false};
 title.onclick=()=>selectPeer();

 function repaint(){
  active?.notebook?.paintSheet();
  if(!peer)return;
  preview.classList.toggle('nbPeer',!!peer.notebook);
  if(peer.notebook){
   peer.notebook.paintSheet();
   const paper=peer.notebook.root.querySelector('.nbPaper'),copy=paper.cloneNode(true);
   preview.replaceChildren(copy);preview.ownerTab=null;
   copy.style.zoom=Math.max(.15,preview.clientWidth/parseInt(paper.style.width));
   copy.querySelector('canvas').getContext('2d').drawImage(paper.querySelector('canvas'),0,0);
   return
  }
  const key=JSON.stringify([hidden,sheetMode,sheetColors,sessionSensitivities]);
  if(preview.ownerTab===peer&&preview.sheetKey===key&&preview.childElementCount)return;
  preview.ownerTab=peer;preview.sheetKey=key;
  preview.replaceChildren();
  if(peer.bitmap){
   const image=peer.bitmap,c=element('canvas','',preview);
   c.width=image.width;c.height=image.height;c.style.width=peer.zoom*100+'%';
   c.getContext('2d').putImageData(sheetOriginalActive()?mask(new ImageData(image.data.slice(),image.width,image.height),sheetSensitivity()):image,0,0);
   preview.scrollTo(peer.x,peer.y)
  }else for(const [i,b] of (peer.previewBooks||[peer.epub,peer.epubSecond]).entries()){
   if(!b)continue;
   b.paint(sheetOriginalActive(),sessionSensitivities);
   const f=element('iframe','',preview),offset=peer.offsets[i];
   f.setAttribute('sandbox','allow-same-origin');f.tabIndex=-1;
   const sources=b.frame.contentDocument.querySelectorAll('canvas');
   f.onload=()=>{
    if(!f.isConnected)return;
    f.contentDocument.querySelectorAll('canvas').forEach((c,j)=>{
     const source=sources[j];
     if(source?.width&&source.height)c.getContext('2d').drawImage(source,0,0)
    });
    if(offset)f.contentWindow.scrollTo(...offset)
   };
   f.srcdoc='<!doctype html>'+b.frame.contentDocument.documentElement.outerHTML
  }
  for(const mark of peer.marks||[]){
   if(mark.classList.contains('highlight-mark'))mark.dataset.masked=String(hidden&&sheetColorSelected(mark.dataset.color));
   preview.append(mark)
  }
 }
 function refresh(){
  bar.hidden=!active||!E('welcome').hidden;
  panes.dataset.split=layout;panes.style.flexDirection=layout||'row';
  work.style.order=reverse?'2':'0';divider.style.order='1';other.style.order=reverse?'0':'2';
  panes.style.setProperty('--first',ratio+'%');
  work.classList.toggle('firstPane',!reverse);other.classList.toggle('firstPane',reverse);
  other.hidden=divider.hidden=swap.disabled=!peer;
  list.replaceChildren();
  for(const tab of tabs){
   const item=element('div',tab===active?'selectedTab':tab===peer?'visibleTab':'',list);
   const b=button(item,'책 열기',()=>focusTab(tab));b.textContent=b.title=tab.title||'…';b.setAttribute('aria-label',b.title);
   b.setAttribute('aria-pressed',String(tab===active));
   button(item,'닫기',()=>close(tab),'×')
  }
  list.querySelector('.selectedTab')?.scrollIntoView({inline:'nearest',block:'nearest'});
  if(peer){count.textContent=peer.page+' / '+peer.total;title.textContent=peer.title;repaint()}
  else {preview.replaceChildren();preview.ownerTab=null}
 }
 divider.onpointerdown=e=>{if(allowed())divider.setPointerCapture(e.pointerId)};
 divider.onpointermove=e=>{
  if(!divider.hasPointerCapture(e.pointerId))return;
  const r=panes.getBoundingClientRect();
  ratio=Math.min(72,Math.max(28,100*(layout==='row'?(e.clientX-r.left)/r.width:(e.clientY-r.top)/r.height)));
  panes.style.setProperty('--first',ratio+'%');size()
 };
 new MutationObserver(refresh).observe(E('welcome'),{attributes:true,attributeFilter:['hidden']});
 globalThis.ReaderTabs={
  get notebook(){return active?.notebook},
  updateNotebook(n){const tab=tabs.find(t=>t.notebook===n);if(tab){tab.page=n.doc.index+1;tab.total=n.doc.pages.length;tab.title=n.doc.title;refresh()}},
  async addNotebook(n){
   if(!allowed())return false;
   if(globalThis.DrawingMode&&await DrawingMode.close()===false)return false;
   const key='notebook:'+n.doc.id;
   park(key);active.notebook=n;fileKey=key;page=n.doc.index+1;total=n.doc.pages.length;
   Object.assign(active,{page,total,viewCount:1,zoom:1,title:n.doc.title,offsets:[],pdf:null,img:null,imageBook:null,epub:null,epubSecond:null});
   E('filename').textContent=n.doc.title;mount(active);globalThis.enterReader();refresh();return true
  },
  focusExisting(key){const tab=tabs.find(t=>t.fileKey===key);return tab?focusTab(tab):null},
  async closeKey(key){const tab=tabs.find(t=>t.fileKey===key);if(tab)await close(tab)},
  park,ready,locked,repaint,multiple:()=>tabs.length>1,back:()=>close(active)};
 refresh()
})();
