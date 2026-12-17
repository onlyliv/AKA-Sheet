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
 const plus=button(bar,'책 열기',e=>{e.stopPropagation();if(allowed())showBookTabMenu(plus)},'＋');
 const menu=button(bar,'분할 보기',()=>{actions.classList.toggle('expanded')},'◫');
 menu.className='splitMenu';
 const actions=element('div','splitActions',bar);
 document.addEventListener('click',e=>{if(e.target!==menu)actions.classList.remove('expanded')});
 const panes=element('div','tabPanes',shell);panes.append(work);
 const divider=element('div','paneDivider',panes),other=element('div','otherPane',panes);
 const header=element('div','otherHeader',other),count=element('span','',header),title=element('strong','',header);
 const preview=element('div','otherPage',other);
 const tabs=[];let active=null,peer=null,reverse=false,switching=false,layout='',ratio=50;
 function locked(){return switching||busy||pageNavigation||Notes.isActive()||Highlights.isActive()||ReaderSelection.isSelect()||ReaderSelection.isPreparing()||BetaTranslation.isActive()}
 function allowed(){
  if(!locked())return true;
  SettingsUI.toast(t('편집을 완료하거나 취소해 주세요.'));return false
 }
 function capture(){
  if(!active)return;
  const frames=[epub,epubSecond].filter(Boolean);
  Object.assign(active,{pdf,img,imageBook,epub,epubSecond,fileKey,page,total,viewCount,zoom,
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
  if(!E('welcome').hidden){
   bar.hidden=true;return
  }
  if(!active){active={};tabs.push(active)}
  Object.assign(active,{title:E('filename').textContent,fileKey,page,total});
  VocabularyReader.controls();refresh()
 }
 async function focusTab(tab){
  if(!tab||!tabs.includes(tab)||!allowed())return false;
  if(tab===active)return true;
  switching=true;
  try{
   capture();
   if(tab===peer){peer=active;reverse=!reverse}
   active=tab;tab.marks=null;
   ({pdf,img,imageBook,epub,epubSecond,fileKey,page,total,viewCount,zoom}=tab);
   lastRenderedPage=page;canvas.hidden=!!epub;tab.bitmap=null;
   E('filename').textContent=tab.title;E('viewMode').value=String(viewCount);
   ReaderSelection.documentChanged();VocabularyReader.controls();refresh();
   await Highlights.load(fileKey||'demo:v2');
   if(!await render())return false;
   viewport.scrollTo(tab.x,tab.y);
   [epub,epubSecond].forEach((b,i)=>{if(b&&tab.offsets[i])b.frame.contentWindow.scrollTo(...tab.offsets[i])});
   return true
  }finally{switching=false}
 }
 function dispose(tab){
  if(peer===tab){peer=null;layout='';reverse=false}
  tabs.splice(tabs.indexOf(tab),1);
  tab.pdf?.destroy().catch(()=>{});tab.imageBook?.dispose();tab.epub?.destroy();tab.epubSecond?.destroy()
 }
 async function close(tab){
  if(!allowed()||tabs.length<2)return;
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
  if(!await focusTab(peer))return;
  if(step)await go(page+step*viewCount)
 }
 button(header,'이전',()=>selectPeer(-1),'‹');button(header,'다음',()=>selectPeer(1),'›');
 button(header,'한 화면',async()=>{if(await focusTab(peer))split('')},'⤢');
 preview.onclick=()=>selectPeer();title.onclick=()=>selectPeer();
 function repaint(){
  if(!peer)return;
  const key=JSON.stringify([hidden,sheetMode,sheetColors,sessionSensitivities]);
  if(preview.ownerTab===peer&&preview.sheetKey===key&&preview.childElementCount)return;
  preview.ownerTab=peer;preview.sheetKey=key;
  preview.replaceChildren();
  if(peer.bitmap){
   const image=peer.bitmap,c=element('canvas','',preview);
   c.width=image.width;c.height=image.height;c.style.width=peer.zoom*100+'%';
   c.getContext('2d').putImageData(sheetOriginalActive()?mask(new ImageData(image.data.slice(),image.width,image.height),sheetSensitivity()):image,0,0);
   preview.scrollTo(peer.x,peer.y)
  }else for(const [i,b] of [peer.epub,peer.epubSecond].entries()){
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
   if(tabs.length>1)button(item,'닫기',()=>close(tab),'×')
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
 globalThis.ReaderTabs={park,ready,locked,repaint,multiple:()=>tabs.length>1,back:()=>close(active)};
 refresh()
})();
