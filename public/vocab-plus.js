'use strict';
(()=>{
 const E=id=>document.getElementById(id),S=VocabularyStore,T=(ko,en,ja)=>({en,ja}[I18n.locale]||ko);
 const names={ja:I18n.t('일본어'),ko:I18n.t('한국어'),en:I18n.t('영어')},keys=Object.keys(names);
 const el=(tag,parent,text,cls)=>{const n=(parent.ownerDocument||document).createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;parent.append(n);return n};
 const button=(p,s,f)=>{const n=el('button',p,s);n.type='button';n.onclick=f;return n};
 const labels={save:I18n.t('저장'),cancel:I18n.t('취소'),add:T('행 추가','Add row','行追加'),mix:T('무작위','Shuffle','シャッフル'),csv:T('CSV 불러오기','Import CSV','CSV 読み込み'),display:T('표시 언어 및 순서','Languages and order','表示言語と順序'),reading:T('읽기 (선택)','Reading (optional)','読み方（任意）'),example:I18n.t('예문'),num:T('번호','No.','番号')};
 const defaults=(book,seed={})=>structuredClone(book?.display||{order:[...new Set([seed.sourceLang,seed.targetLang,...keys].filter(k=>keys.includes(k)))],show:[...new Set([seed.sourceLang||'ja',seed.targetLang||'ko'])],ruby:true,examples:true});
 const visible=d=>d.order.filter(k=>d.show.includes(k));
 const api=window.VocabPlus={labels,visible,defaults,names,editing:false};
 let display;
 api.settings=(book,seed)=>{
  display=defaults(book,seed);
  const host=E('vDisplay');
  function draw(){
   host.replaceChildren();el('b',host,labels.display);
   display.order.forEach((k,i)=>{
    const line=el('div',host,null,'vLine'),l=el('label',line),c=el('input',l);
    c.type='checkbox';c.checked=display.show.includes(k);l.append(' '+names[k]);
    c.onchange=()=>{if(!c.checked&&display.show.length===1){c.checked=true;return}display.show=c.checked?[...display.show,k]:display.show.filter(v=>v!==k);draw()};
    for(const step of [-1,1])button(line,step===1?'↓':'↑',()=>{[display.order[i],display.order[i+step]]=[display.order[i+step],k];draw()}).disabled=!display.order[i+step]
   });
   for(const [k,s] of [['ruby',T('일본어 읽기 표시','Japanese reading','ふりがな')],['examples',T('예문 표시','Show examples','例文を表示')]]){
    const l=el('label',host),c=el('input',l);c.type='checkbox';c.checked=display[k];l.append(' '+s);c.onchange=()=>{display[k]=c.checked;draw()}
   }
   el('p',host,visible(display).map(k=>({ja:display.ruby?'出発 (しゅっぱつ)':'出発',ko:'출발',en:'departure'})[k]).join('　·　')+(display.examples?'　…':''),'vSample')
  }draw()
 };
 api.display=()=>display;
 function project(values,seed,book){
  const used=Object.keys(values).filter(k=>values[k].text.trim());
  const a=used.includes(seed.sourceLang)?seed.sourceLang:used.find(k=>values[k].text.length<=500)||used[0],b=used.find(k=>k!==a&&k===seed.targetLang)||used.find(k=>k!==a);
  return {notebook:book,expressions:values,sourceLang:a,targetLang:b,word:values[a]?.text||'',reading:values.ja?.reading??seed.reading??'',meaning:values[b]?.text||'',example:values[a]?.example||'',exampleMeaning:values[b]?.example||''}
 }
 function fields(host,seed,book,all=false){
  if(seed.meaning&&seed.sourceLang===seed.targetLang){
   host.classList.add('vFields');const values={};
   for(const k of ['reading','word','meaning','example','exampleMeaning']){
    const input=el('textarea',host);input.rows=1;input.value=seed[k]||'';input.placeholder=names[seed.sourceLang]+' · '+k;values[k]=input
   }
   return ()=>Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.value]))
  }
  const data=S.expressions(seed),prefs=defaults(book,seed),inputs={};
  host.replaceChildren();host.classList.add('vFields');
  const shown=new Set([...visible(prefs),...Object.keys(data)]);
  if(seed.word&&!seed.meaning&&seed.sourceLang==='ko'&&!book?.display)shown.add('ja');
  if(shown.size<2)shown.add(prefs.order.find(k=>!shown.has(k)));
  const grid=el('div',host,null,'vGrid'),examples=el('div',host,null,'vExamples'),extra=el('div',host,null,'vLine');
  function add(k){
   const r=data[k]||{},cell=el('label',grid,names[k]),obj=inputs[k]={};
   function input(p,field,max,placeholder){
    const n=el('textarea',p);n.rows=1;n.maxLength=max;n.value=r[field]||'';n.placeholder=placeholder;n.setAttribute('aria-label',placeholder);n.dataset.lang=k;obj[field]=n
   }
   if(k==='ja')input(cell,'reading',300,labels.reading);
   input(cell,'text',12000,names[k]);input(examples,'example',4000,names[k]+' · '+labels.example)
  }
  for(const k of prefs.order)if(shown.has(k)||all)add(k);else button(extra,'＋ '+names[k],e=>{e.currentTarget.remove();add(k);inputs[k].text.focus()});
  return ()=>{const result={};
   for(const [k,o] of Object.entries(inputs)){
    const value=Object.fromEntries(Object.entries(o).map(([f,n])=>[f,n.value.trim()]));
    if(value.text||value.example||value.reading)result[k]=value
   }
   return project(result,seed,book?.id)
  }
 }
 api.editor=(seed,book)=>{
  const host=E('vFields'),legacy=seed.sourceLang&&seed.sourceLang===seed.targetLang&&seed.meaning;
  E('vocabEditor').classList.toggle('hasLanguages',!legacy);host.hidden=!!legacy;
  api.read=legacy?null:fields(host,seed,book);
  if(seed.crop){const img=el('img',host);img.src=seed.crop;img.alt=I18n.t('선택 영역');host.prepend(img)}
 };
 const old=E('vocabBookOrder');
 const options=['번호 오름차순|Number ↑|番号順','번호 내림차순|Number ↓|番号逆順','이름 오름차순|Name ↑|名前順','이름 내림차순|Name ↓|名前逆順'];
 old.replaceChildren();['saved','reverse','word','desc'].forEach((v,i)=>old.add(new Option(T(...options[i].split('|')),v)));
 for(const n of [8,10,12,14,16])E('vocabBookPageSize').add(new Option(n,n));
 E('vMix').textContent='⤨ '+labels.mix;E('vAdd').textContent='＋ '+labels.add;E('vImport').textContent=labels.csv;
 api.settingsTitle=T('단어장 설정','Notebook settings','単語帳設定');
 const listTitle=T('단어장 목록','Notebooks','単語帳一覧');
 for(const id of ['vocabTitle','openVocabulary']){const n=E(id);n.removeAttribute('data-i18n-text');n.textContent=listTitle}
 E('vocabReaderManage').textContent=T('목록','List','一覧');
 E('vocabReaderSettings').title=api.settingsTitle;
 E('vocabReaderSettings').setAttribute('aria-label',api.settingsTitle);
 E('vocabSearch').placeholder=T('단어장 및 단어 검색','Search notebooks and words','単語帳・単語を検索');
 E('vocabNotebook').before(T('파일 작업 대상','File target','ファイル操作対象'));
 for(const [id,icon] of [['vMix','⇄'],['vAdd','＋']]){
  const n=E(id);n.title=id==='vMix'?labels.mix:labels.add;n.setAttribute('aria-label',n.title);
  n.textContent=icon;el('span',n,' '+n.title)
 }
 E('vAdd').classList.add('quick-primary');
 for(const [i,k] of ['saved','reverse','word','desc'].entries()){
  old.options[i].textContent=T((i<2?'번호순':'이름순')+(i%2?' ↓':' ↑'),options[i].split('|')[1],options[i].split('|')[2])
 }
 let currentEdit;
 function inline(b,r,anchor){
  if(api.editing||busy||DrawingMode.active()||ReaderSelection.isSelect()||BetaTranslation.isActive())return;
  const doc=b.frame.contentDocument,host=doc.createElement('div');
  if(anchor?.tagName==='TR'){
   const tr=doc.createElement('tr'),td=el('td',tr);td.colSpan=10;td.append(host);anchor.after(tr);currentEdit=tr
  }else{if(anchor)anchor.after(host);else doc.querySelector('main').prepend(host);currentEdit=host}
  api.editing=true;document.body.classList.add('vEditing');if(anchor)anchor.hidden=true;
  const read=fields(host,r||{},b.model.notebook),line=el('div',host,null,'vLine'),msg=el('small',line);
  function finish(){document.body.classList.remove('vEditing');api.editing=false;currentEdit.remove();if(anchor)anchor.hidden=false}
  const cancel=button(line,labels.cancel,finish),save=button(line,labels.save,async()=>{
   save.disabled=cancel.disabled=true;
   try{
    const row=await S.saveEntry({...r,...read(),id:r?.id||crypto.randomUUID(),expectedUpdatedAt:r?.updatedAt},!!r);
    finish();await VocabularyReader.refresh(null,false,row.id);announce()
   }catch(e){msg.textContent=e.message;save.disabled=cancel.disabled=false}
  });
  host.scrollIntoView({block:'nearest'});host.querySelector('textarea:not([maxlength="300"])').focus()
 }
 function announce(){try{localStorage.setItem('aka.vocabulary.changed',crypto.randomUUID())}catch{}}
 function del(r,anchor){
  if(anchor.querySelector('.vConfirm'))return;const box=el('div',anchor.querySelector('[data-tools]'),null,'vConfirm');
  button(box,labels.cancel,()=>box.remove());
  button(box,I18n.t('삭제'),async()=>{try{await S.removeEntry(r.id,r.updatedAt);announce();await VocabularyReader.refresh()}catch(e){SettingsUI.toast(e.message)}})
 }
 api.attach=b=>{
  const doc=b.frame.contentDocument;
  if(doc)for(const key of ['--sheet','--sheet-ink','--sheet-soft','--sheet-accent'])doc.documentElement.style.setProperty(key,getComputedStyle(document.body).getPropertyValue(key));
  if(!doc||b.background)return;
  for(const node of doc.querySelectorAll('[data-vocab-entry]')){
   const r=b.model.entryMap.get(node.dataset.vocabEntry),tools=node.querySelector('[data-tools]');
   if(!tools||!r)continue;
   button(tools,'✎',()=>inline(b,r,node)).title=I18n.t('수정');
   button(tools,'−',()=>del(r,node)).title=I18n.t('삭제')
  }
 };
 E('vAdd').onclick=()=>{if(epub?.vocabulary)inline(epub)};
 E('vMix').onclick=async()=>{if(!epub?.vocabulary||api.editing)return;const c=epub.model.config;await VocabularyReader.refresh({...c,shuffle:c.shuffle?0:Math.floor(Math.random()*2147483646)+1})};
 // Forward only generated vocabulary controls through the reader's input layer.
 const hit=e=>{
  if(!epub?.vocabulary||DrawingMode.active()||ReaderSelection.isSelect()||BetaTranslation.isActive())return;
  for(const b of [epub,epubSecond]){
   if(!b)continue;const rect=b.frame.getBoundingClientRect();
   const target=b.frame.contentDocument.elementFromPoint(e.clientX-rect.left,e.clientY-rect.top);
   if(target?.closest('[data-tools]'))return target.closest('button')||target
  }
 };
 for(const name of ['pointerdown','pointerup','touchstart','touchend','click']){
  window.addEventListener(name,e=>{
   if(e.target!==E('epubInput')&&e.target!==E('viewport'))return;
   const target=hit(e.changedTouches?.[0]||e);if(!target)return;
   e.stopImmediatePropagation();if(name==='click'){e.preventDefault();target.click()}
  },true)
 }
 const identity=E('welcomeIdentity'),brand=document.querySelector('.brand-row .brand');
 function logo(){const copy=brand.cloneNode(true);copy.removeAttribute('href');copy.removeAttribute('id');identity.replaceChildren(copy);el('small',identity,'v'+APP_RELEASE.version)}
 logo();new MutationObserver(logo).observe(brand,{childList:true,subtree:true});
 api.content=(m,n,esc)=>{
  const d=defaults(m.notebook,m.rows[0]),single=m.config.format==='single';
  return m.groups[n-1].map(r=>{
   const ex=S.expressions(r),legacy=r.sourceLang===r.targetLang;
   const cols=legacy?[r.sourceLang,'other']:visible(m.notebook.display||defaults(null,r));
   if(legacy)ex.other={text:r.meaning,example:r.exampleMeaning};
   const line=(k,i,example)=>{
    const v=ex[k],field=k===r.sourceLang?'word':k===r.targetLang||k==='other'?'meaning':k;
    const f=example?({word:'example',meaning:'exampleMeaning'}[field]||field+'Example'):field;
    const s='<span class="'+(i?'red':'')+'" data-vocab-field="'+f+'">'+esc(example?v?.example:v?.text||'—')+'</span>';
    return !example&&k==='ja'&&v?.reading&&d.ruby?'<ruby>'+s+'<rt class="green">'+esc(v.reading)+'</rt></ruby>':s
   };
   return '<section class="vRow '+(single?'vSingle':'')+'" data-vocab-entry="'+esc(r.id)+'">'+(single?'':'<small>'+r.number+'</small>')+cols.map((k,i)=>'<b>'+line(k,i,false)+'</b>').join('')+(d.examples?'<div class="vEx">'+cols.map((k,i)=>ex[k]?.example?'<div>'+line(k,i,true)+'</div>':'').join('')+'</div>':'')+'<div data-tools></div></section>'
  }).join('')
 };
 api.css='[hidden]{display:none!important}.vRow{display:flex;align-items:center;gap:12px;border-bottom:1px solid #ddd;padding:6px 0;line-height:1.45;overflow-wrap:anywhere}.vRow>b{flex:1}.vRow small{color:#768576}.vEx{flex:2;font-size:14px}.vSingle{flex-direction:column;font-size:28px;padding:8vh 0}.vSingle .vEx{font-size:19px}[data-tools]{display:flex;position:relative}.vConfirm{position:absolute;right:0;display:flex;background:#fff;white-space:nowrap}.vRow button,.vLine button{border:0;background:var(--sheet-soft,#f4eee6);color:var(--sheet-accent,#aa3c35);min-height:32px;min-width:32px;cursor:pointer}.vFields{width:100%;padding:8px;background:#f6f1e9;font-size:14px}.vGrid,.vLine{display:flex;gap:6px;align-items:end}.vGrid label{flex:1;min-width:0}.vFields textarea{display:block;font:16px system-ui;width:100%;padding:6px;border-radius:6px;border:1px solid #ccc;margin:3px 0}.vLine{justify-content:flex-end}@media(max-width:600px){.vRow{flex-wrap:wrap;gap:7px}.vEx{order:5;flex-basis:100%;padding-left:24px}.vRow button{min-height:38px}}';
 function parse(s){
  const rows=[];let row=[],v='',quoted=false;
  for(let i=0;i<=s.length;i++){
   const c=s[i]??'\n';
   if(c==='"'){if(quoted&&s[i+1]==='"'){v+='"';i++}else quoted=!quoted}
   else if(!quoted&&[',','\r','\n'].includes(c)){
    row.push(v);v='';if(row.length>100)throw Error('CSV > 100 columns');
    if(c!==','){if(row.some(Boolean))rows.push(row);row=[]}
   }else v+=c
  }
  if(quoted||!rows.length||rows.length>10001)throw Error('Invalid CSV (1–10000)');
  return rows
 }
 const columns=['ja','ja.reading','ko','en','ja.example','ko.example','en.example'];
 api.exportRows=(headers,items,values)=>[headers.concat(columns),...items.map(r=>{
  const x=S.expressions(r);return values(r).concat(columns.map(c=>{const [k,f='text']=c.split('.');return x[k]?.[f]||''}))
 })];
 function preview(rows,id){
  const dlg=el('dialog',document.body,null,'vCsv'),h=rows[0],native=h.length>=14&&/^(한국어|일본어|영어|日本語|韓国語|英語|Japanese|Korean|English|ja|ko|en)$/i.test(rows[1]?.[3]);
  dlg.onclose=()=>dlg.remove();el('h3',dlg,labels.csv);
  const skip=el('input',el('label',dlg,T('첫 행은 제목','Header row','見出し行')));skip.type='checkbox';skip.checked=native||h.some(c=>columns.includes(c)||Object.values(names).includes(c));
  const selects=columns.map((c,i)=>{
   const [k,f]=c.split('.'),l=el('label',dlg,names[k]+(f==='reading'?labels.reading:f?labels.example:'')),s=el('select',l);
   s.add(new Option('—',''));h.forEach((v,j)=>s.add(new Option((j+1)+' · '+v.slice(0,30),j)));
   const index=h.findIndex(v=>v===c||(!f&&v===names[k]));
   s.value=index>=0?index:!native&&i===0?0:!native&&i===2?1:'';return s
  });
  const out=el('pre',dlg),line=el('div',dlg,null,'vLine');let batch=[];
  button(line,labels.cancel,()=>dlg.close());
  const save=button(line,labels.save,async()=>{save.disabled=true;try{const count=await S.importEntries(id,batch);announce();VocabularyReader.changed();dlg.close();await VocabularyUI.refresh();SettingsUI.toast(count+' / '+batch.length+' '+labels.save)}catch(e){out.textContent=e.message;save.disabled=false}});
  function update(){
   batch=[];const lang=v=>({한국어:'ko',韓国語:'ko',Korean:'ko',일본어:'ja',日本語:'ja',Japanese:'ja',영어:'en',英語:'en',English:'en'})[v]||v;
   for(const row of rows.slice(+skip.checked)){
    const seed=native?{word:row[0],reading:row[1],meaning:row[2],sourceLang:lang(row[3]),targetLang:lang(row[4]),example:row[12],exampleMeaning:row[13]}:{};
    const x=native&&!h.includes('ja')?S.expressions(seed):{};
    selects.forEach((s,i)=>{const v=row[s.value];if(!v)return;const [k,f='text']=columns[i].split('.');(x[k]??={text:''})[f]=v});
    const r={...((native&&seed.sourceLang===seed.targetLang)?{...seed,notebook:id}:project(x,seed,id)),id:crypto.randomUUID(),createdAt:Date.now()+batch.length,updatedAt:Date.now()};
    if(native&&row[5])r.provenance={label:row[5],url:row[6],license:row[7],version:row[8],originalWord:row[9],originalMeaning:row[10]};
    if(S.valid(r))batch.push(r)
   }
   out.textContent=batch.length+' / '+(rows.length-Number(skip.checked))+T('개 · 중복 제외',' · Skip duplicates',' · 重複を除外')+'\n'+batch.slice(0,3).map(r=>Object.values(S.expressions(r)).map(v=>v.text).join(' · ')).join('\n');save.disabled=!batch.length
  }
  dlg.onchange=update;update();dlg.showModal()
 }
 E('vImport').onclick=()=>{const input=document.createElement('input');input.type='file';input.accept='.csv,text/csv';input.onchange=async()=>{try{const f=input.files[0];if(!f||f.size>5242880)throw Error('CSV ≤ 5 MB');preview(parse(await f.text()),E('vocabNotebook').value|| (await S.ensureDefault()).id)}catch(e){SettingsUI.toast(e.message)}};input.click()};
})();
