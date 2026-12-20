/* Shared reader layout. Move existing controls; never clone IDs, book state or input. */
(function(root){
 'use strict';
 const E=id=>document.getElementById(id),t=(key,values)=>root.I18n?.t(key,values)??key;
 const groups={sheet:['studySheet','highlightMenu'],notes:['noteMenu','vocabularyMenu','quickTranslation'],book:[]};
 const homes=new Map(),media=matchMedia('(max-width:600px)');let mode='pc',tab='sheet',initialized=false,switching=false,lastMobile=false;
 const mobile=()=>mode==='mobile';
 function move(node,parent,before=null){if(!node||!parent)return;if(!homes.has(node)){const marker=document.createComment('layout-home:'+node.id);node.parentNode.insertBefore(marker,node);homes.set(node,marker)}parent.insertBefore(node,before)}
 function restore(node){const marker=homes.get(node);if(marker?.parentNode)marker.parentNode.insertBefore(node,marker.nextSibling)}
 function buttons(){for(const value of ['pc','mobile'])for(const prefix of ['layout-','welcomeLayout-'])E(prefix+value)?.setAttribute('aria-pressed',String(mode===value))}
 function visibility(settings){for(const key of Object.keys(groups)){const available=key==='book'||groups[key].some(id=>!E(id).hidden);E('mobileTab-'+key).hidden=!available;E('mobilePanel-'+key).hidden=!mobile()||tab!==key||!available}if(E('mobileTab-'+tab).hidden){tab=Object.keys(groups).find(key=>!E('mobileTab-'+key).hidden)||'book';visibility(settings)}for(const key of Object.keys(groups)){const b=E('mobileTab-'+key);b.setAttribute('aria-selected',String(tab===key));b.tabIndex=tab===key?0:-1}E('mobileCounters').hidden=!mobile();E('mobileCounterHighlight').hidden=!settings.menuVisibility.highlight;E('mobileCounterNote').hidden=!settings.menuVisibility.note}
 function arrange(settings=AppSettings.read()){
  if(!initialized)return;
  const toolbar=document.querySelector('aside .toolbar')||E('mobilePanel-book').querySelector('.toolbar');
  if(mobile()){
   for(const [key,ids]of Object.entries(groups))for(const id of ids){move(E(id),E('mobilePanel-'+key));E(id).open=true}
   // Keep each section's visibility preference and the original event handlers.
   const merge=!E('studySheet').hidden&&!E('highlightMenu').hidden;
   for(const id of ['highlightRegion','quickHighlight']){
    if(merge)move(E(id),E('toggle').parentNode,E('toggle'));
    else restore(E(id));
   }
   for(const id of ['quickNote','quickDrawing','openVocabulary','quickVocabulary','quickTranslate','openTranslation'])move(E(id),E('mobilePanel-notes'));
   move(toolbar,E('mobilePanel-book'));
   const layoutRow=toolbar.querySelector('.layout-row');move(toolbar.querySelector('.zoom'),layoutRow);
   move(E('highlightCount'),E('mobileCounterHighlight'));move(E('noteCount'),E('mobileCounterNote'));
   move(E('openSettings'),document.querySelector('.brand-row'));
   move(document.querySelector('.book-open'),document.querySelector('.brand-row'));
  }else{
   // Restore nested controls before returning their containers to the sidebar.
   for(const node of homes.keys())if(node!==toolbar)restore(node);restore(toolbar);
   for(const [key,ids]of Object.entries(groups))for(const id of ids)E(id).open=settings.menus[{studySheet:'sheet',highlightMenu:'highlight',noteMenu:'note',vocabularyMenu:'vocabulary',quickTranslation:'translation'}[id]];
   const aside=E('appMenu');for(const key of settings.menuOrder){const id={sheet:'studySheet',highlight:'highlightMenu',selection:'textSelectionMenu',note:'noteMenu',vocabulary:'vocabularyMenu',translation:'quickTranslation'}[key];aside.insertBefore(E(id),toolbar)}
   document.querySelector('.app-menu').append(E('openSettings'));
  }
  for(const [section,ids] of Object.entries({note:['quickNote','quickDrawing'],vocabulary:['openVocabulary','quickVocabulary'],translation:['quickTranslate','openTranslation']})){
   for(const id of ids)E(id).hidden=mobile()&&!settings.menuVisibility[section];
  }
  if(!mobile()&&E('nbMenu'))E('vocabularyMenu').before(E('nbMenu'));
  visibility(settings);buttons();sheetState();
 }
 function select(key,persist=true){if(!groups[key])return;const v=E('viewport'),ratio=v.scrollTop/Math.max(1,v.scrollHeight-v.clientHeight);tab=key;visibility(AppSettings.read());if(persist){try{const s=AppSettings.read();s.mobileTab=key;AppSettings.write(s)}catch{SettingsUI.toast(t('화면 설정을 저장하지 못했습니다. 현재 화면에는 적용했습니다.'))}}size();requestAnimationFrame(()=>{v.scrollTop=ratio*Math.max(0,v.scrollHeight-v.clientHeight);root.Notes?.draw();root.DrawingMode?.render()})}
 function sheetState(){const brand=document.querySelector('.brand');if(!brand)return;const on=typeof hidden!=='undefined'&&hidden,theme=typeof sheetColors!=='undefined'?SheetColors.theme(sheetColors):null;document.body.dataset.sheetActive=String(on);if(theme)document.body.style.setProperty('--brand-indicator',theme.accent);brand.setAttribute('aria-label','AKA Sheet · '+t(on?'학습 시트 켜짐':'학습 시트 꺼짐'));}
 async function setMode(value,persist=true){
  if(!['pc','mobile'].includes(value)||switching)return false;
  if(value===mode){if(persist){const s=AppSettings.read();s.uiLayout=value;AppSettings.write(s)}buttons();return true}
  if(busy||root.BetaTranslation?.isRunning()||root.ReaderSelection?.isPreparing()||root.Notes?.isChoosing()||root.DrawingMode?.penDown()){SettingsUI.toast(t('현재 작업을 완료한 뒤 화면 모드를 전환하세요.'));return false}
  switching=true;try{
   if(root.DrawingMode&&await DrawingMode.flush()===false)return false;
   const s=AppSettings.read();if(persist)s.uiLayout=value;
   mode=value;document.body.dataset.uiLayout=mode;arrange(s);
   SettingsUI.refreshLayout(true);root.Notes?.draw();root.DrawingMode?.render();
   if(persist)try{AppSettings.write(s)}catch{SettingsUI.toast(t('화면 설정을 저장하지 못했습니다. 현재 화면에는 적용했습니다.'))}
   buttons();return true;
  }finally{switching=false}
 }
 function init(){
  const s=AppSettings.read();tab=s.mobileTab||'sheet';mode=s.uiLayout==='auto'?(media.matches?'mobile':'pc'):s.uiLayout;document.body.dataset.uiLayout=mode;initialized=true;lastMobile=media.matches;
  const tabKeys=Object.keys(groups);for(const key of tabKeys){const b=E('mobileTab-'+key);b.onclick=()=>select(key);b.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const visible=tabKeys.filter(k=>!E('mobileTab-'+k).hidden),i=visible.indexOf(key),next=e.key==='Home'?visible[0]:e.key==='End'?visible.at(-1):visible[(i+(e.key==='ArrowRight'?1:visible.length-1))%visible.length];select(next);E('mobileTab-'+next).focus()}}
  for(const key of ['pc','mobile'])for(const prefix of ['layout-','welcomeLayout-'])E(prefix+key).onclick=()=>setMode(key);
  E('mobileDevLog').onclick=()=>E('openDevLog').click();
  media.addEventListener?.('change',()=>{const next=media.matches;if(next===lastMobile)return;lastMobile=next;if(AppSettings.read().uiLayout==='auto')setMode(next?'mobile':'pc',false)});
  document.addEventListener('pointerdown',e=>{if(mobile()&&!E('appMenu').hidden&&e.target.closest?.('#appMenu'))tapSuppressedUntil=Date.now()+400},{passive:true});
  arrange(s);SettingsUI.refreshLayout(true);
 }
 root.AppLayout={mobile,arrange,select,setMode,sheetState,init};init();
})(globalThis);

// Appearance is local to this browser and independent of study-sheet colors.
function initAppearance(root){
 const doc=root.document,html=doc.documentElement;
 if(!html?.dataset)return;
 const get=id=>doc.getElementById(id),t=key=>root.I18n?.t(key)??key;
 const toggles=[get('pcAppearance'),get('mobileAppearance')];
 const light=get('appearanceLight'),dark=get('appearanceDark');
 if(!light||!dark||toggles.some(b=>!b))return;
 function apply(isDark,persist=true){
  const mode=isDark?'dark':'light';
  html.dataset.appearance=mode;
  root.ImageReadability?.refreshInversion?.();
  for(const button of toggles){
   button.setAttribute('aria-pressed',String(isDark));
   button.title=t(isDark?'라이트 모드로 전환':'다크 모드로 전환');
   button.querySelector('span').textContent=isDark?'☀':'☾';
  }
  light.setAttribute('aria-pressed',String(!isDark));
  dark.setAttribute('aria-pressed',String(isDark));
  const accent=doc.body.style.getPropertyValue('--sheet')||'#fffdf8';
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content',isDark?'#1d211f':accent);
  if(persist)try{root.localStorage.setItem('aka.ui.appearance',mode)}
  catch{SettingsUI.toast(t('테마를 이 기기에 저장할 수 없습니다.'))}
 }
 for(const button of toggles)button.onclick=()=>apply(html.dataset.appearance!=='dark');
 light.onclick=()=>apply(false);
 dark.onclick=()=>apply(true);
 function restoreAppearance(){
  let mode=html.dataset.appearance;
  try{mode=root.localStorage.getItem('aka.ui.appearance')||mode}catch{}
  apply(mode==='dark',false);
 }
 root.addEventListener('pageshow',restoreAppearance);
 doc.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='visible')restoreAppearance()});
 apply(html.dataset.appearance==='dark',false);
}
initAppearance(globalThis);
