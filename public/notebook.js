'use strict';
globalThis.Notebooks=(()=>{
 const F=NoteFiles,$=id=>document.getElementById(id),sessions=new Map();
 const T=s=>s.split('|')[({ko:0,en:1,ja:2})[document.documentElement.lang.slice(0,2)]||0]||s.split('|')[0];
 const el=(parent,tag,txt='',cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=txt;parent?.append(n);return n};
 const fail=e=>{console.error(e);alert(T('작업 실패 · 저장 공간, 파일 형식 또는 다른 창의 변경을 확인해 주세요.|Check storage, file format or concurrent edits.|容量、ファイル形式、別ウィンドウの変更を確認してください。'))};
 function button(parent,label,fn,cls=''){const b=el(parent,'button',T(label),cls);b.type='button';b.onclick=async e=>{try{await fn(e)}catch(err){fail(err)}};return b}
 function select(parent,items,idx,fn){const s=el(parent,'select');items.forEach(v=>el(s,'option',T(v)));s.selectedIndex=idx;s.onchange=()=>fn?.(s.selectedIndex);return s}
 const modal=el(document.body,'dialog','','nbDialog'),openLabel='메모장 열기|Open notebook|ノートを開く',newLabel='새 메모|New note|新規ノート',patterns=['줄노트|Ruled|横罫','모눈|Grid|方眼','도트|Dots|ドット','무지|Blank|無地'],closeLabel='닫기|Close|閉じる',saveLabel='파일에 저장|Save file|ファイルに保存';
 function dialog(title){
  modal.replaceChildren();const row=el(modal,'div','','nbRow');el(row,'strong',T(title));button(row,'×',()=>modal.close()).ariaLabel=T(closeLabel);
  if(!modal.open)modal.showModal();return modal
 }
 function create(){
  const m=dialog(newLabel),input=el(m,'input');input.placeholder=T('메모장 이름|Notebook name|ノート名');input.maxLength=100;input.focus();
  const row=el(m,'div','','nbRow'),style=select(row,patterns,0),size=select(row,['A4','A5','B5','Letter'],0),dir=select(row,['세로|Portrait|縦','가로|Landscape|横'],0);
  el(m,'small',T('작성 내용은 자동으로 임시 저장됩니다. 브라우저 데이터를 삭제하면 사라질 수 있으니 중요한 메모장은 파일로 저장해 주세요.|Drafts are saved automatically. Save a file before clearing browser data.|自動で一時保存します。ブラウザのデータを削除する前にファイルに保存してください。'));
  const go=button(m,'만들기|Create|作成',async()=>{
   if(!input.value.trim())return input.focus();
   go.disabled=true;
   try{const d=F.create(input.value.trim(),F.patterns[style.selectedIndex],size.value,!!dir.selectedIndex);
    await F.write(d,null,new Set());navigator.storage.persist?.().catch(()=>{});await open(d.id)
   }finally{go.disabled=false}
  },'quick-primary');input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)go.click()}
 }
 async function open(id,external){
  const key='notebook:'+id;modal.close();
  if(sessions.has(id))return ReaderTabs.focusExisting(key);
  const meta=external?null:await F.get(id),doc=external||await F.load(id);
  const session=editor(doc,meta);sessions.set(id,session);
  if(!await ReaderTabs.addNotebook(session)){session.dispose();sessions.delete(id)}
 }
 const filename=d=>d.title.replace(/[\\/:*?"<>|]/g,'_')+'.akanote';
 function download(blob,name){const a=el(null,'a');a.download=name;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
 async function importOne(file){
  let d=await F.unpack(file),m=await F.get(d.id);
  async function commit(copy=false){
   if(copy){d.id=F.uid();d.title=d.title.slice(0,95)+T(' (사본)| (copy)| (コピー)');d.saved='';m=null}
   if(!copy){await F.remove(m);return open(d.id,d)}
   await F.write(d,null,new Set());await open(d.id)
  }
  if(!m&&!sessions.has(d.id))return open(d.id,d);
  m=m||{id:d.id,title:sessions.get(d.id).doc.title,refs:sessions.get(d.id).doc.pages};
  const body=dialog('동일한 메모장|Notebook already exists|同じノートがあります');
  el(body,'p',m.title+' · '+m.refs.length+'p → '+d.title+' · '+d.pages.length+'p');
  button(body,'기존 유지|Keep current|現在のノートを維持',()=>open(m.id));
  button(body,'사본 생성|Import copy|コピーを作成',()=>commit(true));
  if(!sessions.has(m.id))button(body,'기존 문서를 복사하고 교체|Back up and replace|バックアップして置換',async()=>{
   const old=await F.load(m.id);old.id=F.uid();old.title=old.title.slice(0,95)+' (backup)';old.saved='';await F.write(old,null,new Set());await commit()
  })
 }
 async function library(){
  const m=dialog(openLabel),file=el(m,'input');file.type='file';file.accept='.akanote,.zip';file.hidden=true;
  button(m,'저장소에서 파일 선택|Choose a file|ファイルを選択',()=>file.click(),'quick-primary');
  file.onchange=async()=>{try{
   const f=file.files[0];if(!f)return;
   if(!/\.zip$/i.test(f.name))return await importOne(f);
   if(f.size>256*1024*1024)throw Error('Size');
   const zip=await JSZip.loadAsync(await f.arrayBuffer());let bytes=0;
   for(const x of Object.values(zip.files).filter(x=>x.name.endsWith('.akanote'))){
    if((bytes+=x._data.uncompressedSize)>268435456)throw Error('Size');
    const d=await F.unpack(await x.async('blob'));if(await F.get(d.id)||sessions.has(d.id)){d.id=F.uid();d.title=d.title.slice(0,95)+' (copy)'}d.saved=''
    await F.write(d,null,new Set())
   }await library()
  }catch(e){fail(e)}finally{file.value=''}};
  el(m,'small',T('기기 또는 연결한 클라우드 · .akanote / 백업 ZIP|Device or cloud · .akanote / backup ZIP|端末・クラウド · .akanote / バックアップ ZIP'));
  await Promise.all([...sessions.values()].map(n=>n.flush().catch(()=>{})));
  const all=await F.list(),rows=all.filter(x=>x.rev!==x.saved);if(!m.open||!file.isConnected)return;
  const bytes=x=>x.refs.reduce((s,r)=>s+r.bytes,0);
  el(m,'strong',T('임시 저장된 메모장|Local drafts|一時保存したノート')+' · '+rows.length+' · '+rows.reduce((s,x)=>s+x.refs.length,0)+'p · '+Math.ceil(rows.reduce((s,x)=>s+bytes(x),0)/1024)+' KB');
  const tools=el(m,'div','','nbRow'),search=el(tools,'input');search.placeholder=T('검색|Search|検索');
  const order=select(tools,['최신순|Recent|更新順','이름순|Name|名前順'],0,renderList),items=el(m,'div');
  const legacy=all.filter(x=>x.rev===x.saved);
  if(legacy.length)button(m,'이전 버전 보관본|Previous local copies|旧バージョンの控え',()=>{
   const panel=dialog('이전 버전 보관본|Previous local copies|旧バージョンの控え');
   for(const x of legacy){const r=el(panel,'div','','nbRow');button(r,'',()=>open(x.id)).textContent=x.title;button(r,'⋯',()=>manage(x))}
  });
  function renderList(){
   items.replaceChildren();
   if(!rows.length)el(items,'p',T('임시 저장된 메모장이 없습니다.|No local drafts.|一時保存したノートはありません。'));
   for(const x of rows.filter(x=>x.title.toLowerCase().includes(search.value.toLowerCase())).sort((a,b)=>order.selectedIndex?a.title.localeCompare(b.title):b.updated-a.updated)){
    const row=el(items,'div','','nbRow'),b=button(row,'',()=>open(x.id));b.textContent=x.title;b.style.flex='1';
    button(row,'⋯',()=>manage(x));el(items,'small',x.refs.length+'p · '+Math.ceil(bytes(x)/1024)+' KB · '+new Date(x.updated).toLocaleString())
   }
  }
  search.oninput=renderList;renderList();button(m,newLabel,create);
  if(rows.length)button(m,'전체 백업 ZIP|Back up all|一括バックアップ',async()=>{
   const z=new JSZip();for(const x of rows)z.file(x.id+'.akanote',await F.pack(sessions.get(x.id)?.doc||await F.load(x.id)));
   download(await z.generateAsync({type:'blob'}),'AKA-notebooks.zip')
  })
 }
 async function writeVerified(target,blob){
  const w=await target.createWritable();await w.write(blob);await w.close();
  // Confirm the exact archive, including its page data.
  const result=await target.getFile();
  if(result.size!==blob.size)throw Error('Incomplete save');
  for(let i=0;i<blob.size;i+=1048576){
   const end=i+1048576;
   const actual=new Uint8Array(await result.slice(i,end).arrayBuffer());
   const expected=new Uint8Array(await blob.slice(i,end).arrayBuffer());
   if(actual.length!==expected.length||actual.some((v,j)=>v!==expected[j]))throw Error('Unverified save')
  }
 }
 function chooseTarget(doc){
  return showSaveFilePicker({suggestedName:filename(doc),types:[{description:'AKA Sheet',accept:{'application/octet-stream':['.akanote']}}]})
 }
 async function canWrite(target,doc){
  const old=await target.getFile();
  if(!old.size)return true;
  const prev=await F.unpack(old);
  if(prev.id===doc.id&&prev.rev===doc.saved)return true;
  alert(T('다른 버전입니다. 다른 이름으로 저장하세요.|File changed. Save as a different name.|別の名前で保存してください。'));
  return false
 }
 function manage(m){
  const body=dialog('메모장 관리|Manage notebook|ノート管理'),live=sessions.get(m.id);
  button(body,'이름 변경|Rename|名前変更',async()=>{
   const name=prompt(T('이름|Name|名前'),m.title)?.trim().slice(0,100);if(!name)return;
   if(live){live.doc.title=name;live.change();live.refresh();ReaderTabs.updateNotebook(live);await live.flush()}
   else await F.write({...await F.load(m.id),title:name,rev:F.uid(),updated:Date.now()},m,new Set());await library()
  });
  button(body,'복제|Duplicate|複製',async()=>{const d=structuredClone(live?.doc||await F.load(m.id));d.id=F.uid();d.title=d.title.slice(0,95)+' (copy)';d.saved='';await F.write(d,null,new Set());await library()});
  button(body,saveLabel,async()=>{
   try{
    if(live){if(await live.save())await library();else if(!window.showSaveFilePicker)el(body,'small',T('내보내기 요청됨|Export requested|書き出し要求済み'));return}
    const target=window.showSaveFilePicker?await chooseTarget(m):null;
    const doc=await F.load(m.id),blob=await F.pack(doc);
    if(!target){download(blob,filename(doc));el(body,'small',T('내보내기 요청됨|Export requested|書き出し要求済み'));return}
    if(!await canWrite(target,doc))return;
    await writeVerified(target,blob);
    await F.remove(m);await library()
   }catch(e){if(e.name!=='AbortError')throw e}
  });
  if(!live)button(body,'삭제|Delete|削除',async()=>{if(confirm(m.title+' · '+T('삭제할까요?|Delete?|削除しますか？'))){await F.remove(m);await library()}});
  button(body,openLabel,library)
 }
 function editor(doc,meta){
  const root=el(null,'div','','nbEditor'),bar=el(root,'div','','nbBar'),pos=el(bar,'span'),name=el(bar,'strong'),state=el(bar,'small');
  const tools=el(root,'div','','nbTools'),desk=el(root,'div','','nbDesk'),paper=el(desk,'div','','nbPaper'),foot=el(root,'div','','nbTools nbFoot');
  const titleText=el(name,'span'),suffix=el(name,'span','','nbSuffix');
  suffix.setAttribute('role','status');
  let writing=false;
  let observer,timer,sequence=Promise.resolve(),dirty=new Set(),pending=false,error=false,tool=0,scale=1,handle,unconfirmed=false;
  let pg,layer,undo=[],redo=[],pointers=new Map(),gesture=null,line=null;
  const session={doc,root,save,flush,change,refresh,step,canClose,render,dispose(){observer.disconnect();cancelAnimationFrame(repaintFrame);cancelAnimationFrame(inkFrame)},reflow(){
   if(!layer)render();
   fitTools();
   fit();resizeInk();
   cancelAnimationFrame(repaintFrame);
   repaintFrame=requestAnimationFrame(()=>{if(root.isConnected){fit();resizeInk()}});
  }};
  function refresh(){
   titleText.textContent=doc.title;name.title=doc.title;
   pos.textContent=(doc.index+1)+' / '+doc.pages.length;
   const temporary=error||doc.rev!==doc.saved;
   const label=T(error?'임시 저장 실패|Draft save failed|一時保存失敗':pending||writing?'임시 저장 중…|Saving draft…|一時保存中…':'임시 저장됨|Draft saved|一時保存済み');
   suffix.textContent=temporary?'('+label+')':'';
   suffix.classList.toggle('nbError',error);
   state.hidden=temporary&&!unconfirmed;
   state.textContent=unconfirmed?T('내보내기 요청됨|Export requested|書き出し要求済み'):temporary?label:T('파일 저장 완료|File saved|ファイル保存済み')
  }
  function change(content=true){
   if(!content&&doc.rev===doc.saved&&!pending){refresh();return}
   if(content){dirty.add(pg.id);doc.rev=F.uid();doc.updated=Date.now();unconfirmed=false}
   pending=true;refresh();clearTimeout(timer);timer=setTimeout(()=>flush().catch(()=>{}),350)
  }
  function flush(){
   clearTimeout(timer);
   sequence=sequence.catch(()=>{}).then(async()=>{
    if(!pending)return;
    const set=dirty;dirty=new Set();pending=false;writing=true;
    const snapshot={...doc,pages:doc.pages.map(p=>set.has(p.id)?structuredClone(p):p)};
    try{meta=await F.write(snapshot,meta,set);error=false}
    catch(e){pending=error=true;for(const id of set)dirty.add(id);throw e}
    finally{writing=false;refresh()}
   });return sequence
  }
  let saving=false;
  async function save(as=false){
   if(saving)return false;
   saving=true;saveButton.disabled=true;
   let target=as?null:handle;
   try{
    if(!target&&window.showSaveFilePicker)target=await chooseTarget(doc);
    if(target&&!await canWrite(target,doc))return false;
    const snapshot=structuredClone(doc),blob=await F.pack(snapshot);
    if(target){
     await writeVerified(target,blob);
     handle=target;unconfirmed=false;
     sequence=sequence.catch(()=>{}).then(async()=>{
      if(doc.rev!==snapshot.rev){doc.saved=snapshot.rev;change(false);return}
      if(meta)await F.remove(meta);
      meta=null;doc.saved=snapshot.rev;error=false;
      if(doc.rev===snapshot.rev){clearTimeout(timer);dirty.clear();pending=false}
      else change(false);
      refresh()
     });
     await sequence;
     if(doc.rev!==snapshot.rev)await flush();
     return doc.rev===snapshot.rev
    }
    download(blob,filename(doc));unconfirmed=true;refresh();return false
   }catch(e){if(e.name!=='AbortError')fail(e);return false}finally{saving=false;saveButton.disabled=false}
  }
  async function canClose(){
   if(saving)return false;
   try{await flush()}catch(e){fail(e);return false}
   if(doc.rev===doc.saved)return true;
   return new Promise(resolve=>{
    const m=dialog('파일에 저장하지 않은 변경 사항이 있습니다.|Save to a file?|ファイルに保存しますか？');
    el(m,'p',doc.title+' · '+T('임시 저장된 내용은 앱을 다시 열어도 이어서 작성할 수 있습니다. 브라우저 데이터를 삭제하면 사라질 수 있습니다.|You can reopen this draft. Clearing browser data can erase it.|一時保存した内容は次回も編集できます。ブラウザのデータを削除すると失われる場合があります。'));
    const row=el(m,'div','','nbRow');let ok=false;
    m.addEventListener('close',()=>resolve(ok),{once:true});
    button(row,'취소|Cancel|キャンセル',()=>m.close());button(row,'그냥 닫기|Close locally|閉じる',()=>{ok=true;m.close()});
    button(row,saveLabel,async()=>{if(await save()){ok=true;m.close()}else if(unconfirmed)el(m,'small',state.textContent)},'quick-primary')
   })
  }
  const saveButton=button(bar,'저장|Save|保存',()=>save(),'quick-primary nbSave');
  saveButton.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 3h12l5 5v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M7 3v6h9V3M7 21v-8h10v8M13 5v2"/></svg>');
  button(bar,'⋯',()=>{
   const m=dialog('메모장|Notebook|ノート');el(m,'small',state.textContent);
   button(m,'다른 이름으로 저장|Save as|別名で保存',()=>{m.close();return save(true)});
   button(m,'Notion용 복사|Copy for Notion|Notion用にコピー',copy);
   button(m,'인쇄 / PDF|Print / PDF|印刷 / PDF',()=>{m.close();return printPages()});
   button(m,openLabel,library);button(m,closeLabel,()=>{m.close();ReaderTabs.closeKey('notebook:'+doc.id)})
  });
  function iconButton(control,label,icon){
   control.title=control.ariaLabel=T(label);
   control.classList.add('nbToolIcon');
   if(icon.startsWith('#'))control.replaceChildren(document.querySelector(icon+' svg').cloneNode(true));
   else control.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg>';
   return control
  }
  const modes=['본문|Text|本文','펜|Pen|ペン','형광펜|Marker|マーカー','지우개|Eraser|消しゴム'].map((v,i)=>iconButton(button(tools,'',()=>mode(i)),v,[
   '<path d="M8.5 5h7M12 5v14m-3.5 0h7"/>','#tool-pen','#tool-marker','#drawingEraser'
  ][i]));
  session.mode=mode;
  let drawingTool=1;
  session.penEraser=()=>{
   if(!tool||line||gesture)return;
   if(tool===3)mode(drawingTool);
   else{drawingTool=tool;mode(3)}
  };
  function mode(i){tool=i;updatePalette();modes.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));paper.classList.toggle('nbDrawing',!!i);if(i)document.activeElement.blur()}
  const tones=['base','red','green','blue'],labels=['기본색|Default|標準','빨강|Red|赤','초록|Green|緑','파랑|Blue|青'];
  const light=['#242824','#c03430','#157342','#235fb6'],dark=['#f3f4ef','#ff8881','#6cdc9b','#8abaff'];
  const palette=el(tools,'div','','nbPalette'),fields=new Map();
  const current=[0,0,1];
  try{
   const prefs=JSON.parse(localStorage.getItem('aka-note-colors'));
   for(let i=0;i<3;i++)if(Number.isInteger(prefs?.[i])&&tones[prefs[i]]&&(i!==2||prefs[i]))current[i]=prefs[i]
  }catch{}
  const swatches=tones.map((tone,i)=>{
   const b=button(palette,'',()=>{choose(i);if(colorGroup.panel.matches(':popover-open'))colorGroup.panel.hidePopover()});b.dataset.tone=tone;b.title=b.ariaLabel=T(labels[i]);
   b.onpointerdown=e=>e.preventDefault();b.onmousedown=e=>e.preventDefault();return b
  });
  function updatePalette(){
   palette.hidden=tool===3;
   compactColor.hidden=tool===3;
   compactColor.style.color=(document.documentElement.dataset.appearance==='dark'?dark:light)[current[tool]||0];
   swatches.forEach((b,i)=>{b.hidden=tool===2&&!i;b.setAttribute('aria-pressed',String(current[tool]===i));b.textContent=current[tool]===i?'✓':''})
  }
  function codes(b){return typeof b.colors==='string'&&b.colors.length===b.text.length?b.colors:'0'.repeat(b.text.length)}
  function selection(node){
   const sel=getSelection();if(!sel?.rangeCount)return;
   const r=sel.getRangeAt(0);if(!node.contains(r.commonAncestorContainer))return;
   const left=r.cloneRange();left.selectNodeContents(node);left.setEnd(r.startContainer,r.startOffset);
   const a=left.toString().length;return [a,a+r.toString().length]
  }
  function caret(node,n){
   const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);let text;
   while((text=walker.nextNode())){
    if(n<=text.length){getSelection().collapse(text,n);return}
    n-=text.length
   }
   getSelection().collapse(node,node.childNodes.length)
  }
  function decorate(node,b){
   node.replaceChildren();const value=codes(b);
   for(let a=0,end;a<value.length;a=end){
    end=a+1;while(value[end]===value[a])end++;
    const t=b.text.slice(a,end);
    if(value[a]==='0')node.append(document.createTextNode(t));
    else el(node,'span',t,'nbRun').dataset.tone=tones[+value[a]]
   }
  }
  function choose(i){
   current[tool]=i;updatePalette();
   try{localStorage.setItem('aka-note-colors',JSON.stringify(current))}catch{}
   if(tool)return;
   for(const [node,b] of fields){
    const range=selection(node);if(!range||range[0]===range[1])continue;
    const [a,end]=range,v=codes(b);checkpoint();
    b.colors=v.slice(0,a)+String(i).repeat(end-a)+v.slice(end);
    decorate(node,b);node.focus();caret(node,end);change();break
   }
  }
  function editable(node,b){
   node.contentEditable='plaintext-only';fields.set(node,b);decorate(node,b);
   let before,composing=false;
   node.oncompositionstart=()=>{composing=true};
   node.onbeforeinput=()=>{before=selection(node);checkpoint()};
   function sync(){
    const old=b.text,v=codes(b),text=node.innerText.replaceAll('\r','');
    if(old!==text){
     let start=0,end=0,limit=Math.min(old.length,text.length);
     while(start<limit&&old[start]===text[start])start++;
     if(before&&before[0]<=start&&text.length>old.length)start=before[0];
     while(end<limit-start&&old[old.length-end-1]===text[text.length-end-1])end++;
     const count=text.length-start-end;
     b.colors=v.slice(0,start)+String(current[0]).repeat(count)+v.slice(old.length-end);
     b.text=text;change()
    }
    if(!composing){
     const pos=selection(node)?.[1]??text.length;
     decorate(node,b);caret(node,pos);resizeInk()
    }
    before=null
   }
   node.oninput=sync;node.oncompositionend=()=>{composing=false;sync()}
  }
  const width=el(tools,'input');width.type='range';width.min=1;width.max=20;width.value=3;width.ariaLabel=T('굵기|Width|太さ');
  const bind=select(tools,['문단 따라가기|Follow paragraph|段落に追従','종이에 고정|Fix to paper|用紙に固定'],0,i=>{
   checkpoint();for(const s of pg.ink){const y=origin(s);s.anchor=i?null:near(y+inkSample(s,0)[1]-32768);s.y=i?y:y-blockY(s.anchor)}
   pg.fixed=!!i;draw();change()
  });
  const bindingHelp=button(tools,'?',()=>{},'help-button nbBindingHelp');
  bindingHelp.ariaLabel=T('손필기 위치 도움말|Help with ink positioning|手書き位置のヘルプ');
  bindingHelp.dataset.help=T('문단 따라가기: 위쪽 글을 고쳐 문단이 움직이면 손필기도 함께 이동합니다. 종이에 고정: 글을 편집해도 손필기가 페이지의 같은 위치에 남습니다.|Follow paragraph: Handwriting moves with its paragraph when text above it changes. Fix to paper: Handwriting stays in the same spot on the page while you edit text.|段落に追従：上の文章を編集して段落が動くと、手書きも一緒に移動します。用紙に固定：文章を編集しても手書きはページ上の同じ位置に残ります。');
  MenuHelp.attach(bindingHelp);
  const placementBar=el(null,'div','','nbTools nbPlacementBar');
  root.insertBefore(placementBar,desk);
  const placementHint=el(placementBar,'span');
  const confirmImage=button(placementBar,'배치|Place|配置',()=>{
   if(placement?.data)commitBox(placement.data)
  });
  button(placementBar,'맨 위로|To top|ページ上部へ',()=>{
   if(placement?.placeAtTop){placement.placeAtTop();return}
   desk.scrollTo({top:0,behavior:'instant'});placement?.moveToTop?.()
  });
  button(placementBar,'취소|Cancel|キャンセル',()=>cancelPlacement(true));
  let placement;
  placementBar.hidden=true;
  function cancelPlacement(restoreFocus=false){
   if(!placement)return;
   const trigger=placement.trigger;
   placement.overlay.remove();placement=null;placementBar.hidden=true;
   if(restoreFocus)trigger?.focus()
  }
  function commitBox(data){
   if(!placement)return;
   cancelPlacement();
   checkpoint();pg.boxes.push(data);
   const content=box(data);
   if(!data.image)content.focus({preventScroll:true});
   change()
  }
  function placementPoint(e){
   const rect=paper.getBoundingClientRect(),zoom=ratio();
   return {
    x:Math.max(0,Math.min(paper.offsetWidth,Math.floor((e.clientX-rect.left)/zoom))),
    y:e.clientY-rect.top<=2?0:Math.min(paper.offsetHeight,Math.floor((e.clientY-rect.top)/zoom))
   }
  }
  function startPlacement(trigger,image){
   cancelPlacement();mode(0);
   const overlay=el(paper,'div','','nbPlacement');
   placement={overlay,trigger,data:image};
   placementBar.hidden=false;confirmImage.hidden=!image;
   placementHint.textContent=T(image?'이미지를 끌어 위치를 조정하세요.|Drag the image to position it.|画像をドラッグして位置を調整します。':'페이지에서 상자를 놓을 영역을 드래그하세요.|Drag an area on the page for the box.|ページ内でボックスの範囲をドラッグします。');
   return overlay
  }
  session.addBox=button(tools,'＋ 상자|＋ Box|＋ ボックス',()=>{
   const overlay=startPlacement(session.addBox),outline=el(overlay,'div','','nbPlacementOutline');
   placementHint.setAttribute('role','status');
   let anchor;
   function region(point){
    const width=Math.max(60,Math.abs(point.x-anchor.x));
    const height=Math.max(36,Math.abs(point.y-anchor.y));
    return {x:Math.min(anchor.x,point.x,paper.offsetWidth-width),y:Math.min(anchor.y,point.y,paper.offsetHeight-height),width,height,text:'',overlayControls:true}
   }
   overlay.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    e.preventDefault();anchor=placementPoint(e);overlay.setPointerCapture(e.pointerId)
   };
   overlay.onpointermove=e=>{
    if(!anchor||!overlay.hasPointerCapture(e.pointerId))return;
    const r=region(placementPoint(e));
    Object.assign(outline.style,{left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px'})
   };
   overlay.onpointerup=e=>{if(anchor&&overlay.hasPointerCapture(e.pointerId))commitBox(region(placementPoint(e)))};
   overlay.onpointercancel=()=>{anchor=null;outline.removeAttribute('style')};
   placement.placeAtTop=()=>{
    desk.scrollTo({top:0,behavior:'instant'});
    commitBox({x:0,y:0,width:200,height:36,text:'',overlayControls:true})
   }
  });
  function previewImage(data,aspect){
   const overlay=startPlacement(imageButton,data),preview=el(overlay,'div','','nbImagePreview');
   const image=el(preview,'img');
   image.src=data.image;image.alt=T('첨부 이미지 미리보기|Image attachment preview|添付画像のプレビュー');image.draggable=false;
   const resize=button(preview,'↘',()=>{},'nbImageResize');
   resize.ariaLabel=T('이미지 크기 조절|Resize image|画像のサイズ変更');
   function update(x,y,width){
    const fit=Math.min(paper.offsetWidth,paper.offsetHeight*aspect);
    data.width=Math.round(Math.max(Math.min(24,fit),Math.min(fit,width)));
    data.x=Math.round(Math.max(0,Math.min(paper.offsetWidth-data.width,x)));
    data.y=Math.round(Math.max(0,Math.min(paper.offsetHeight-data.width/aspect,y)));
    Object.assign(preview.style,{left:data.x+'px',top:data.y+'px',width:data.width+'px'})
   }
   let drag;
   preview.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    e.preventDefault();preview.setPointerCapture(e.pointerId);
    drag={point:placementPoint(e),x:data.x,y:data.y,width:data.width,resize:e.target.closest('button')===resize}
   };
   preview.onpointermove=e=>{
    if(!drag||!preview.hasPointerCapture(e.pointerId))return;
    const point=placementPoint(e),dx=point.x-drag.point.x,dy=point.y-drag.point.y;
    if(drag.resize)update(drag.x,drag.y,Math.min(paper.offsetWidth-drag.x,(paper.offsetHeight-drag.y)*aspect,drag.width+dx));
    else update(drag.x+dx,drag.y+dy,drag.width)
   };
   resize.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();update(data.x,data.y,data.width+(e.key==='ArrowLeft'?-10:10))}
   };
   placement.moveToTop=()=>update(data.x,0,data.width);
   update(data.x,data.y,data.width);confirmImage.focus({preventScroll:true})
  }
  const imageInput=el(root,'input');
  imageInput.type='file';
  imageInput.accept='image/png,image/jpeg,image/webp,image/gif,image/avif,image/heic,image/heif';
  imageInput.hidden=true;
  let imagePage;
  async function addImage(file,target){
   if(!file)return;
   if(file.size>20*1024*1024)throw Error(T('이미지는 20MB까지 불러올 수 있습니다.|Images must be 20 MB or smaller.|画像は20 MBまで読み込めます。'));
   const url=URL.createObjectURL(file),image=new Image();
   try{
    image.src=url;
    await image.decode();
    if(pg!==target||!root.isConnected)return;
    const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/webp',.9);
    const bytes=doc.pages.reduce((sum,p)=>sum+p.boxes.reduce((n,b)=>n+(b.image?.length||0),0),data.length);
    if(bytes>32*1024*1024)throw Error(T('메모장 이미지 용량 한도에 도달했습니다.|This notebook has reached its image size limit.|ノートの画像容量の上限に達しました。'));
    previewImage({text:'',x:0,y:Math.round(desk.scrollTop/ratio()),image:data,width:Math.min(320,canvas.width),overlayControls:true},canvas.width/canvas.height)
   }finally{URL.revokeObjectURL(url)}
  }
  imageInput.onchange=()=>{const file=imageInput.files[0];imageInput.value='';addImage(file,imagePage).catch(fail)};
  root.addEventListener('paste',e=>{
   const file=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));
   if(file){e.preventDefault();addImage(file,pg).catch(fail)}
  });
  const imageButton=button(tools,'이미지|Image|画像',()=>{
   const m=dialog('이미지 넣기|Insert image|画像を追加');
   button(m,'클립보드에서 붙여넣기|Paste from clipboard|クリップボードから貼り付け',async()=>{
    const target=pg;
    let items;
    try{items=await navigator.clipboard.read()}catch{
     throw Error(T('클립보드에 접근할 수 없습니다. 메모 본문에서 붙여넣기를 사용하세요.|Clipboard access is unavailable. Use Paste in the notebook body.|ノート本文で貼り付けを使ってください。'))
    }
    for(const item of items){
     const type=item.types.find(t=>/^image\/(png|jpeg|webp|gif|avif)$/.test(t));
     if(type){const file=await item.getType(type);m.close();await addImage(file,target);return}
    }
    throw Error(T('클립보드에 이미지가 없습니다.|The clipboard contains no image.|クリップボードに画像がありません。'))
   });
   button(m,'기기에서 이미지 열기|Open image from device|端末から画像を開く',()=>{
    imagePage=pg;m.close();imageInput.click()
   })
  },'nbImageButton');

  imageButton.innerHTML='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.4"/><path d="m4 17 5-4 3 2 4-5 4 5"/></svg>';
  imageButton.classList.add('nbToolIcon');
  imageButton.title=imageButton.ariaLabel=T('이미지 넣기|Insert image|画像を追加');
  iconButton(session.addBox,'텍스트 상자|Text box|テキストボックス','<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 10V8h8v2m-4-2v8m-2 0h4"/>');
  const undoButton=iconButton(button(tools,'',()=>history(undo,redo)),'실행 취소|Undo|元に戻す','#drawingUndo');
  const redoButton=iconButton(button(tools,'',()=>history(redo,undo)),'다시 실행|Redo|やり直す','#drawingRedo');
  const pattern=select(tools,patterns,0,i=>{checkpoint();pg.pattern=F.patterns[i];paper.dataset.paper=pg.pattern;change()});
  function fitTools(){
   if(!tools.clientWidth||tools.querySelector(':popover-open'))return;
   tools.classList.remove('nbTight');
   tools.classList.toggle('nbTight',tools.scrollWidth>tools.clientWidth+1);
  }
  function compactTool(label,caption,nodes){
   const panel=el(tools,'div','','nbCompactPanel');
   panel.append(...nodes);
   const trigger=button(tools,caption,()=>{
    if(panel.matches(':popover-open')){panel.hidePopover();return}
    panel.setAttribute('popover','auto');
    const rect=trigger.getBoundingClientRect();
    panel.style.top=rect.bottom+4+'px';
    panel.style.left=Math.max(6,Math.min(rect.left,innerWidth-240))+'px';
    panel.showPopover()
   },'nbToolCompact');
   trigger.title=trigger.ariaLabel=T(label);
   panel.addEventListener('toggle',e=>{if(e.newState==='closed'){panel.removeAttribute('popover');fitTools()}});
   return {trigger,panel}
  }
  const colorGroup=compactTool('색상|Color|色','●',[palette]);
  const widthGroup=compactTool('굵기|Width|太さ','≡ 3',[width]);
  const optionsGroup=compactTool('그리기 설정|Drawing options|描画設定','⋯',[bind,bindingHelp.parentElement,pattern]);
  const compactColor=colorGroup.trigger;
  width.oninput=()=>{widthGroup.trigger.textContent='≡ '+width.value};
  tools.append(...modes,colorGroup.panel,compactColor,widthGroup.panel,widthGroup.trigger,undoButton,redoButton,session.addBox,imageButton,optionsGroup.panel,optionsGroup.trigger);
  button(foot,'‹',()=>step(-1));const pageNum=el(foot,'input');pageNum.type='number';pageNum.min=1;pageNum.ariaLabel=T('페이지|Page|ページ');pageNum.onchange=()=>step(+pageNum.value-doc.index-1);
  button(foot,'›',()=>step(1));button(foot,'＋ 페이지|＋ Page|＋ ページ',()=>add(false));button(foot,'⋯',()=>{
   const m=dialog('페이지 관리|Manage page|ページ管理');
   button(m,'복제|Duplicate|複製',()=>{m.close();add(true)});
   for(const n of [-1,1])button(m,n<0?'앞으로 이동|Move earlier|前へ':'뒤로 이동|Move later|後ろへ',()=>{
    const i=doc.index;if(doc.pages[i+n]){doc.pages.splice(i,1);doc.pages.splice(i+n,0,pg);step(n);change()}m.close()
   });
   button(m,'페이지 삭제|Delete page|ページ削除',()=>{if(confirm(T('이 페이지를 삭제할까요?|Delete page?|ページを削除しますか？'))){doc.pages.splice(doc.index,1);step(0);change()}m.close()}).disabled=doc.pages.length===1
  });
  button(foot,'−',()=>{scale=Math.max(.5,scale-.25);fit()});button(foot,'맞춤|Fit|幅',()=>{scale=1;fit()});button(foot,'＋',()=>{scale=Math.min(4,scale+.25);fit()});
  function step(n){doc.index=Math.max(0,Math.min(doc.pages.length-1,doc.index+n));undo=[];redo=[];render();change(false);desk.scrollTo(0,0);ReaderTabs.updateNotebook(session)}
  function add(duplicate){const p=duplicate?structuredClone(pg):F.page(pg.pattern);p.id=F.uid();doc.pages.splice(doc.index+1,0,p);step(1);change()}
  function checkpoint(){undo.push(structuredClone(pg));if(undo.length>25)undo.shift();redo=[]}
  function history(from,to){if(!from.length)return;to.push(pg);doc.pages[doc.index]=from.pop();render();change()}
  function ratio(){return paper.getBoundingClientRect().width/paper.offsetWidth||1}
  function fit(){if(desk.clientWidth)paper.style.zoom=Math.max(.18,scale*(desk.clientWidth-20)/paper.offsetWidth)}
  let repaintFrame=0,inkFrame=0;
  observer=new ResizeObserver(()=>{
   if(!root.isConnected||!layer)return;
   fitTools();
   fit();resizeInk()
  });observer.observe(desk);observer.observe(paper);observer.observe(tools);
  const blocks=new Map();
  const anchors=new Map();
  function blockY(id){
   const n=blocks.get(id);
   if(n?.isConnected&&n.offsetHeight)anchors.set(id,n.offsetTop);
   return anchors.get(id)||0
  }
  function near(y){let id=pg.blocks[0].id;for(const b of pg.blocks)if(blockY(b.id)<=y)id=b.id;return id}
  function origin(s){return s.y+blockY(s.anchor)}
  function legacy(s){
   if(tones.includes(s.tone))return s.tone;
   const rgb=s.color.slice(1).match(/../g).map(x=>parseInt(x,16));
   return tones.slice(1).find(c=>SheetColors.matches(...rgb,c,60))||'base'
  }
  // Keep the existing integer stroke format and store one optional fractional sample per point.
  const inkFractions='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function inkSample(s,i){
   const [x,y,pressure]=s.points[i];
   const bits=s.subpixels?Math.max(0,inkFractions.indexOf(s.subpixels[i])):0;
   return [x+(bits>>3)/8,y+(bits&7)/8,pressure]
  }
  let inkScale=1;
  function stroke(ctx,s,color,cover=false){
   if(!s.points.length)return;
   ctx.save();ctx.scale(inkScale,inkScale);ctx.translate(0,origin(s)-32768);
   ctx.fillStyle=color;
   if(s.bookPen){
    NoteDrawing.variablePath(ctx,s.points.length,i=>{
     const [x,y,width]=inkSample(s,i);
     return [x,y,Math.max(.5,s.w*width/1024)/2]
    });
    ctx.restore();return
   }
   if(s.erase)ctx.globalCompositeOperation='destination-out';
   if(s.marker)ctx.globalAlpha=cover?1:.32;
   const radius=p=>s.w*(s.marker||s.erase?1:p[2]/1024)/2;
   const middle=(a,b)=>a.map((v,i)=>(v+b[i])/2);
   let prev=inkSample(s,0);
   ctx.beginPath();
   function cap(p){
    const r=radius(p);ctx.moveTo(p[0]+r,p[1]);ctx.arc(p[0],p[1],r,0,2*Math.PI)
   }
   function join(next){
    const dx=next[0]-prev[0],dy=next[1]-prev[1],length=Math.hypot(dx,dy);
    if(length){
     const u=-dy/length,v=dx/length,a=radius(prev),b=radius(next);
     ctx.moveTo(prev[0]+u*a,prev[1]+v*a);
     ctx.lineTo(prev[0]-u*a,prev[1]-v*a);
     ctx.lineTo(next[0]-u*b,next[1]-v*b);
     ctx.lineTo(next[0]+u*b,next[1]+v*b);ctx.closePath()
    }
    cap(next);prev=next
   }
   cap(prev);
   for(let i=1;i<s.points.length-1;i++){
    const point=inkSample(s,i),start=middle(inkSample(s,i-1),point),end=middle(point,inkSample(s,i+1));
    if(i===1)join(start);
    const steps=Math.max(1,Math.min(8,Math.ceil(Math.hypot(end[0]-start[0],end[1]-start[1])/5)));
    for(let j=1;j<=steps;j++){
     const t=j/steps,q=1-t;
     join(start.map((v,k)=>q*q*v+2*q*t*point[k]+t*t*end[k]))
    }
   }
   if(s.points.length>1)join(inkSample(s,s.points.length-1));
   ctx.fill();ctx.restore()
  }
  function paperFill(ctx,darkMode){
   const tile=document.createElement('canvas');tile.width=tile.height=36;
   const g=tile.getContext('2d');g.fillStyle=darkMode?'#252824':'#fffdf6';g.fillRect(0,0,36,36);
   g.fillStyle=darkMode?'#494e45':'#d9dcd4';
   if(pg.pattern==='ruled')g.fillRect(0,35,36,1);
   for(const v of [0,18]){
    if(pg.pattern==='grid'){g.fillRect(v,0,1,36);g.fillRect(0,v,36,1)}
    if(pg.pattern==='dots')for(const u of [9,27]){g.beginPath();g.arc(u,v+9,1.5,0,Math.PI*2);g.fill()}
   }
   const pattern=ctx.createPattern(tile,'repeat');
   pattern.setTransform(new DOMMatrix().scale(inkScale));return pattern
  }
  let exporting=false,inkCache,inkCanvas,coverCanvas,maskCanvas;
  function clearInkCanvas(c){
   c??=document.createElement('canvas');
   if(c.width!==layer.width)c.width=layer.width;
   if(c.height!==layer.height)c.height=layer.height;
   const context=c.getContext('2d');context.globalCompositeOperation='source-over';
   context.clearRect(0,0,c.width,c.height);return c
  }
  function hiddenInk(s,cache,tone){
   return cache.mask&&(sheetColors.includes(tone)||(s.marker&&tone==='base'))
  }
  function paintStroke(cache,context,s,active=false){
   const tone=legacy(s),selected=hiddenInk(s,cache,tone);
   if(selected&&s.marker){
    if(active)return;
    if(!cache.cover){coverCanvas=clearInkCanvas(coverCanvas);cache.cover=coverCanvas.getContext('2d')}
    stroke(cache.cover,s,'black',true);cache.maskDisplayValid=false;return
   }
   if(s.erase&&cache.cover&&!active){stroke(cache.cover,s,'black');cache.maskDisplayValid=false}
   if(!s.erase&&selected&&cache.all)return;
   const color=s.tone?(cache.night?dark:light)[tones.indexOf(tone)]:cache.night&&tone==='base'&&!s.marker&&/^#([0123][0-9a-f]){3}$/i.test(s.color)?dark[0]:s.color;
   stroke(context,s,color)
  }
  function buildInkCache(){
   const night=!exporting&&document.documentElement.dataset.appearance==='dark';
   const all=!exporting&&hidden&&sheetMode==='all',mask=!exporting&&hidden&&sheetColors.length;
   paper.dataset.hide=all?sheetColors.join(' '):'';
   inkCanvas=clearInkCanvas(inkCanvas);
   const cache={night,all,mask,cover:null,context:inkCanvas.getContext('2d')};
   for(const s of pg.ink)paintStroke(cache,cache.context,s);
   return cache
  }
  function paintInk(){
   if(!layer)return;
   if(inkFrame){cancelAnimationFrame(inkFrame);inkFrame=0}
   const cache=inkCache??=buildInkCache(),ctx=layer.getContext('2d');
   ctx.clearRect(0,0,layer.width,layer.height);ctx.drawImage(inkCanvas,0,0);
   if(line)paintStroke(cache,ctx,line,true);
   const selectedMarker=line?.marker&&hiddenInk(line,cache,legacy(line));
   if(cache.cover||selectedMarker){
    const liveMask=selectedMarker||!!line?.erase;
    if(liveMask||!cache.maskDisplayValid){
     maskCanvas=clearInkCanvas(maskCanvas);
     const cover=maskCanvas.getContext('2d');
     if(cache.cover)cover.drawImage(cache.cover.canvas,0,0);
     if(liveMask)stroke(cover,line,'black',true);
     cover.globalCompositeOperation='source-in';cover.fillStyle=paperFill(cover,cache.night);
     cover.fillRect(0,0,layer.width,layer.height);cache.maskDisplayValid=!liveMask
    }
    ctx.drawImage(maskCanvas,0,0)
   }
  }
  function draw(){inkCache=null;paintInk()}
  session.paintSheet=draw;
  function box(b){
   const node=el(paper,'div','','nbBox');
   const head=b.image?el(node,'div','','nbGrip'):el(node,'div','','nbTextActions');
   const mover=b.image?head:button(head,'⠿',()=>{},'nbTextMove');
   if(b.image)head.textContent='⠿';
   else mover.ariaLabel=T('텍스트 상자 이동|Move text box|テキストボックスを移動');
   if(b.overlayControls)node.classList.add('nbOverlayControls');
   if(b.width)node.style.width=b.width+'px';
   if(b.height)node.style.minHeight=b.height+'px';
   const remove=()=>{checkpoint();pg.boxes.splice(pg.boxes.indexOf(b),1);fields.delete(text);node.remove();change()};
   if(b.image)button(head,'×',remove);
   function move(x,y){b.x=Math.max(0,Math.min(paper.offsetWidth-node.offsetWidth,x));b.y=Math.max(0,Math.min(paper.offsetHeight-node.offsetHeight,y));node.style.left=b.x+'px';node.style.top=b.y+'px';positionControls()}
   // Restoring a box must not write layout-dependent values into the document.
   node.style.left=b.x+'px';node.style.top=b.y+'px';let start;
   mover.onpointerdown=e=>{if(e.target!==mover||e.button!==0)return;e.preventDefault();e.stopPropagation();checkpoint();mover.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,b.x,b.y]};
   mover.onpointermove=e=>{if(start&&mover.hasPointerCapture(e.pointerId)){move(start[2]+(e.clientX-start[0])/ratio(),start[3]+(e.clientY-start[1])/ratio());change()}};
   function positionControls(){
    if(b.image)return;
    const nearRight=b.x+node.offsetWidth+28>paper.offsetWidth;
    const below=nearRight&&b.x<28;
    node.classList.toggle('nbControlsLeft',nearRight&&!below);
    node.classList.toggle('nbControlsBelow',below);
    node.classList.toggle('nbControlsAbove',b.y+node.offsetHeight+28>paper.offsetHeight&&b.y>=28)
   }
   if(!b.image&&!b.overlayControls)el(node,'div','','nbLegacyTextSpacer');
   const text=el(node,'div',b.text);
   if(!b.image){
    node.classList.add('nbTextBox');
    mover.onkeydown=e=>{
     const delta={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5]}[e.key];
     if(!delta)return;
     e.preventDefault();checkpoint();move(b.x+delta[0],b.y+delta[1]);change()
    };
    const removeButton=button(head,'×',remove,'nbTextDelete');
    removeButton.ariaLabel=T('텍스트 상자 삭제|Delete text box|テキストボックスを削除');
    const resizeButton=button(node,'↘',()=>{},'nbTextResize');
    resizeButton.ariaLabel=T('텍스트 상자 크기 조절|Resize text box|テキストボックスのサイズ変更');
    function resizeText(width,height){
     const horizontal=Math.max(1,paper.offsetWidth-b.x),vertical=Math.max(1,paper.offsetHeight-b.y);
     b.width=Math.round(Math.max(Math.min(60,horizontal),Math.min(horizontal,width)));
     b.height=Math.round(Math.max(Math.min(36,vertical),Math.min(vertical,height)));
     node.style.width=b.width+'px';node.style.minHeight=b.height+'px';positionControls();change()
    }
    let resizing;
    resizeButton.onpointerdown=e=>{
     if(e.button!==0)return;
     e.preventDefault();e.stopPropagation();checkpoint();
     resizing=[e.clientX,e.clientY,node.offsetWidth,node.offsetHeight,node.classList.contains('nbControlsAbove')?-1:1];
     resizeButton.setPointerCapture(e.pointerId)
    };
    resizeButton.onpointermove=e=>{
     if(!resizing||!resizeButton.hasPointerCapture(e.pointerId))return;
     resizeText(resizing[2]+(e.clientX-resizing[0])/ratio(),resizing[3]+resizing[4]*(e.clientY-resizing[1])/ratio())
    };
    resizeButton.onkeydown=e=>{
     const delta={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[e.key];
     if(!delta)return;
     e.preventDefault();checkpoint();resizeText(node.offsetWidth+delta[0],node.offsetHeight+delta[1])
    };
    positionControls();
    const picker=el(head,'input');picker.type='color';picker.value=b.background||'#ffeba4';
    picker.title=picker.ariaLabel=T('상자 배경색|Box background color|ボックスの背景色');
    function paintBackground(color){
     node.style.backgroundColor=color;
     const rgb=color.slice(1).match(/../g).map(hex=>parseInt(hex,16)/255);
     const lightness=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
     node.style.color=lightness[0]*.2126+lightness[1]*.7152+lightness[2]*.0722>.179?'#000':'#fff'
    }
    if(b.background)paintBackground(b.background);
    picker.oninput=()=>paintBackground(picker.value);
    picker.onchange=()=>{checkpoint();b.background=picker.value;paintBackground(b.background);change()};
    editable(text,b);return text
   }
   node.classList.add('nbImageBox');node.style.width=b.width+'px';
   const image=el(text,'img');
   image.src=b.image;image.alt=T('첨부 이미지|Attached image|添付画像');image.draggable=false;
   const grip=button(node,'',()=>{},'nbImageResize');
   grip.innerHTML='<svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V3h4m2 10h4V9M3 3l10 10"/></svg>';
   grip.ariaLabel=T('이미지 크기 조절|Resize image|画像のサイズ変更');
   function resize(width){
    const aspect=image.naturalWidth/image.naturalHeight||1;
    const limit=Math.max(1,Math.min(paper.offsetWidth-b.x,(paper.offsetHeight-b.y)*aspect));
    b.width=Math.max(Math.min(40,limit),Math.min(limit,width));
    node.style.width=b.width+'px';change()
   }
   let sizing;
   grip.onpointerdown=e=>{if(e.button!==0)return;e.stopPropagation();checkpoint();sizing=[e.clientX,b.width];grip.setPointerCapture(e.pointerId)};
   grip.onpointermove=e=>{if(sizing&&grip.hasPointerCapture(e.pointerId))resize(sizing[1]+(e.clientX-sizing[0])/ratio())};
   grip.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();checkpoint();resize(b.width+(e.key==='ArrowLeft'?-10:10))}};
   return text
  }
  function render(){
   cancelPlacement();finishInk(false);pg=doc.pages[doc.index];bind.selectedIndex=pg.fixed?1:0;pattern.selectedIndex=F.patterns.indexOf(pg.pattern);
   pageNum.value=doc.index+1;pageNum.max=doc.pages.length;
   const [w,h]={A4:[794,1123],A5:[559,794],B5:[665,945],Letter:[816,1056]}[doc.size];
   paper.style.width=(doc.landscape?h:w)+'px';paper.style.minHeight=(doc.landscape?w:h)+'px';
   paper.replaceChildren();blocks.clear();fields.clear();paper.dataset.paper=pg.pattern;
   for(const b of pg.blocks){
    const node=el(paper,'div',b.text,'nbParagraph');blocks.set(b.id,node);node.contentEditable='plaintext-only';node.spellcheck=false;
    editable(node,b);
    node.onkeydown=e=>{
     if(e.isComposing||e.shiftKey)return;
     const i=pg.blocks.indexOf(b),sel=getSelection();
     if(!sel.rangeCount)return;
     const range=sel.getRangeAt(0),left=range.cloneRange();left.selectNodeContents(node);left.setEnd(range.startContainer,range.startOffset);
     const n=left.toString().length;
     if(e.key==='Enter'){
      e.preventDefault();checkpoint();const next={id:F.uid(),text:b.text.slice(n+range.toString().length)};
      next.colors=codes(b).slice(n+range.toString().length);b.colors=codes(b).slice(0,n);b.text=b.text.slice(0,n);pg.blocks.splice(i+1,0,next);
      if(!n)for(const s of pg.ink)if(s.anchor===b.id)s.anchor=next.id;
      render();blocks.get(next.id).focus();change()
     }else if(e.key==='Backspace'&&i&&!n&&sel.isCollapsed){
      e.preventDefault();checkpoint();const before=pg.blocks[i-1],len=before.text.length;
      for(const s of pg.ink)if(s.anchor===b.id){s.anchor=before.id;if(len)s.y+=blocks.get(before.id).offsetHeight}
      before.colors=codes(before)+codes(b);before.text+=b.text;pg.blocks.splice(i,1);render();const target=blocks.get(before.id);target.focus();caret(target,len);change()
     }
    }
   }
   pg.boxes.forEach(box);layer=el(paper,'canvas','','nbInk');resizeInk();refresh();fit()
  }
  function resizeInk(){
   const w=paper.offsetWidth,h=paper.offsetHeight;
   if(!w||!h)return;
   const desired=exporting?2:Math.max(1,ratio()*PageInk.screenPixelRatio(desk.clientWidth,desk.clientHeight));
   inkScale=Math.min(desired,3,Math.sqrt(8_000_000/(w*h)),4096/Math.max(w,h));
   const width=Math.max(1,Math.round(w*inkScale)),height=Math.max(1,Math.round(h*inkScale));
   if(layer.width!==width)layer.width=width;
   if(layer.height!==height)layer.height=height;
   draw()
  }
  let lineGain=0,linePressure=2048,lineGeometry;
  function point(e){
   const {rect,zoom,origin:top}=lineGeometry;
   const x=Math.max(0,Math.min(paper.offsetWidth*8,Math.round((e.clientX-rect.left)/zoom*8)));
   const y=Math.max(0,Math.min(65535*8,Math.round(((e.clientY-rect.top)/zoom-top+32768)*8)));
   const last=line.points.length?inkSample(line,line.points.length-1):null;
   if(last&&Math.hypot(x/8-last[0],y/8-last[1])*zoom<=.3)return;
   if(line.bookPen&&lineGain)linePressure=NoteDrawing.pressureLevel(e,lineGain,linePressure,!!last);
   line.points.push([x>>3,y>>3,Math.round(1024*NoteDrawing.widthFactor(linePressure))]);
   line.subpixels+=inkFractions[(x&7)*8+(y&7)]
  }
  function finishInk(commit){
   if(!line)return;
   const s=line;line=null;lineGeometry=null;
   if(commit&&s.points.length){
    checkpoint();
    const cache=inkCache;
    pg.ink.push(s);
    if(cache)paintStroke(cache,cache.context,s);
    change()
   }
   paintInk()
  }
  paper.onpointerdown=e=>{
   if(!tool||e.button!==0)return;
   paper.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
   if(pointers.size>1){
    finishInk(false);
    const [a,b]=[...pointers.values()];gesture=[(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2,desk.scrollLeft,desk.scrollTop,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,scale];return
   }
   const rect=paper.getBoundingClientRect(),zoom=rect.width/paper.offsetWidth||1;
   const y=(e.clientY-rect.top)/zoom,anchor=pg.fixed?null:near(y);
   line={anchor,y:0,tone:tones[current[tool]||0],color:light[current[tool]||0],w:tool===2?24:tool===3?22:+width.value/zoom,erase:tool===3,marker:tool===2,points:[],subpixels:''};
   if(tool===1)line.bookPen=true;
   lineGeometry={rect,zoom,origin:origin(line)};
   lineGain=NoteDrawing.pressureGain(e);linePressure=2048;point(e);paintInk()
  };
  paper.onpointermove=e=>{
   if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,e);
   if(gesture&&pointers.size===2){
    const [a,b]=[...pointers.values()];scale=Math.min(4,Math.max(.5,gesture[5]*Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/gesture[4]));fit();
    desk.scrollTo(gesture[2]+gesture[0]-(a.clientX+b.clientX)/2,gesture[3]+gesture[1]-(a.clientY+b.clientY)/2)
   }else if(line){
    const samples=e.getCoalescedEvents?.();
    for(const sample of samples?.length?samples:[e])point(sample);
    if(!inkFrame)inkFrame=requestAnimationFrame(paintInk)
   }
  };
  paper.onpointerup=e=>{if(line&&pointers.has(e.pointerId)){point(e);finishInk(true)}};
  paper.onpointercancel=()=>finishInk(false);
  paper.onlostpointercapture=e=>{pointers.delete(e.pointerId);finishInk(false);if(!pointers.size)gesture=null};
  function allPages(){
   const old=doc.index,result=[];exporting=true;
   try{for(let i=0;i<doc.pages.length;i++){
    doc.index=i;render();const clone=paper.cloneNode(true);clone.style.zoom=1;
    const img=new Image();img.src=layer.toDataURL();img.className='nbInk';clone.querySelector('canvas').replaceWith(img);
    const grips=paper.querySelectorAll('.nbGrip');
    clone.querySelectorAll('.nbGrip').forEach((control,index)=>{
     if(control.parentElement.classList.contains('nbOverlayControls')){control.remove();return}
     // Preserve the content position used while editing, without printing controls.
     const spacer=el(null,'div');
     spacer.className='nbPrintGripSpace';
     spacer.style.height=grips[index].offsetHeight+'px';
     control.parentElement.style.setProperty('--nb-print-grip',spacer.style.height);
     control.replaceWith(spacer)
    });
    clone.querySelectorAll('.nbImageResize,.nbTextActions,.nbTextResize').forEach(control=>control.remove());
    result.push(clone)
   }}finally{exporting=false;doc.index=old;render()}return result
  }
  async function copy(){
   const content=el(null,'div');el(content,'h1',doc.title);
   const pages=allPages();
   doc.pages.forEach((p,i)=>{
    for(const b of p.blocks)decorate(el(content,'p'),b);
    for(const b of p.boxes)decorate(el(content,'blockquote'),b);
    if(p.ink.length)content.append(pages[i].querySelector('img'))
   });
   for(const span of content.querySelectorAll('.nbRun'))span.style.color=light[tones.indexOf(span.dataset.tone)];
   const text=[doc.title,...doc.pages.flatMap(p=>[...p.blocks,...p.boxes].map(b=>b.text))].join('\n');
   try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([content.innerHTML],{type:'text/html'}),'text/plain':new Blob([text],{type:'text/plain'})})]);modal.close();SettingsUI.toast(T('복사 완료|Copied|コピーしました'))}
   catch{const m=dialog('수동 복사|Copy manually|手動コピー');m.append(content);const r=document.createRange();r.selectNodeContents(content);getSelection().removeAllRanges();getSelection().addRange(r)}
  }
  async function printPages(){
   const host=el(document.body,'div','','nbPrint');host.append(...allPages());
   el(host,'style','@page {size:'+doc.size+' '+(doc.landscape?'landscape':'portrait')+';margin:0}');
   await Promise.all([...host.querySelectorAll('img')].map(image=>image.decode().catch(()=>{})));
   window.addEventListener('afterprint',()=>host.remove(),{once:true});window.print()
  }
  root.onkeydown=e=>{
   e.stopPropagation();
   if(e.key==='Enter'&&placement?.placeAtTop&&e.target===session.addBox){e.preventDefault();placement.placeAtTop();return}
   if(e.key==='Escape'&&placement){e.preventDefault();cancelPlacement(true);return}
   if(!(e.ctrlKey||e.metaKey))return;
   const k=e.key.toLowerCase();if(k==='s'){e.preventDefault();save(e.shiftKey)}
   if(k==='z'){e.preventDefault();e.shiftKey?history(redo,undo):history(undo,redo)}
  };
  mode(0);return session
 }
 const pc=el(null,'details','','text-selection-menu');pc.id='nbMenu';pc.open=true;if(document.body.dataset.uiLayout==='mobile')$('appMenu').append(pc);else $('vocabularyMenu').before(pc);el(pc,'summary',T('메모장|Notebook|ノート'));
 const row=el(pc,'div','','note-menu-actions');button(row,newLabel,create,'quick-primary');button(row,openLabel,library,'quick-primary');
 $('openBookNotebook').onclick=()=>{$('bookOpenMenu').hidden=true;$('openBook').setAttribute('aria-expanded','false');library()};
 $('openBookNotebook').querySelector('b').textContent=T(openLabel);
 $('openBookNotebook').querySelector('small').textContent=T('임시 저장본 또는 .akanote 파일|Draft or .akanote file|一時保存または .akanote ファイル');
 const mobile=$('mobilePanel-notes');
 function mobileButton(label,order,fn){const b=button(mobile,label,fn,'quick-primary nbMobile');b.style.order=order}
 mobileButton('메모장|Notebook|ノート',3,library);mobileButton('영역 선택|Select|範囲選択',5,()=>$('highlightRegion').click());
 const v=$('openVocabulary');if(v){v.dataset.nbText=T('단어장|Vocabulary|単語帳')}
 const add=$('quickVocabulary');add.dataset.nbText=T('단어장 추가|Add word|単語追加');
 const summary=el(null,'section','','drive-panel');
 $('settingsPanel-data').append(summary);
 el(summary,'h3',T('메모장 · 임시 저장|Notebook drafts|ノート · 一時保存'));
 const stats=el(summary,'p');
 el(summary,'small',T('Drive 동기화 및 학습 데이터 백업에서 제외됩니다. 사이트 데이터 삭제 전에 내보내세요.|Excluded from Drive sync and study backups. Export before clearing site data.|同期と学習バックアップの対象外です。サイトデータ削除前に書き出してください。'));
 button(summary,'메모장 관리 및 백업|Manage and back up|管理とバックアップ',library);
 new MutationObserver(async()=>{if(!$('settingsPanel-data').hidden){
  const rows=(await F.list()).filter(x=>x.rev!==x.saved),refs=rows.flatMap(m=>m.refs);
  stats.textContent=rows.length+' · '+refs.length+'p · '+Math.ceil(refs.reduce((s,r)=>s+r.bytes,0)/1024)+' KB · '+T('파일 미저장|Not exported|未保存')+' '+rows.filter(m=>m.saved!==m.rev).length
 }}).observe($('settingsPanel-data'),{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('click',e=>{
  const n=ReaderTabs.notebook;if(!n)return;
  const b=e.target.closest('button');if(!b)return;
  const action={quickDrawing:()=>n.mode(1),quickHighlight:()=>n.mode(2),quickNote:()=>n.addBox.click(),prev:()=>n.step(-1),next:()=>n.step(1)}[b.id];
  if(action){e.preventDefault();e.stopImmediatePropagation();action()}
  else if(['highlightRegion','quickVocabulary','quickTranslate','recognizeText','extractText'].includes(b.id)){e.stopImmediatePropagation();SettingsUI.toast(T('책 탭에서 사용할 수 있어요.|Select a book tab first.|本のタブを選択してください。'))}
 },true);
 function flushAll(){for(const s of sessions.values())s.flush().catch(()=>{})}
 window.addEventListener('pagehide',flushAll);document.addEventListener('visibilitychange',()=>{if(document.hidden)flushAll()});
 new MutationObserver(()=>{ReaderTabs.notebook?.paintSheet();ReaderTabs.repaint()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-appearance']});
 return {library,release:s=>{s.dispose();sessions.delete(s.doc.id)}}
})();
