var L_vocabulary_store_js=globalThis.I18n||{t:(s,v)=>v?s.replace(/\{(\w+)\}/g,(m,k)=>v[k]??m):s,error:s=>s,locale:undefined};
/* User vocabulary is separate from replaceable dictionaries and model caches. */
(function(root){
 const icons=['📘','📗','📕','📙','📓','🗂️'],languages=['ko','ja','en'];let pending;
 const normalize=s=>String(s).normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const dedupe=r=>JSON.stringify([r.notebook,normalize(r.word),r.sourceLang,r.targetLang,normalize(r.meaning),String(r.example||'').trim(),String(r.exampleMeaning||'').trim(),...Object.entries(r.expressions||{}).filter(([k])=>k!==r.sourceLang&&k!==r.targetLang).sort().map(([k,v])=>[k,normalize(v.text),v.reading||'',v.example||''])]);
 const text=(v,max,empty=false)=>typeof v==='string'&&v.length<=max&&(empty||!!v.trim());
 function validBook(b){return b&&(!b.display||Array.isArray(b.display.order)&&b.display.order.length===3&&new Set(b.display.order).size===3&&b.display.order.every(k=>languages.includes(k))&&Array.isArray(b.display.show)&&b.display.show.length>0&&b.display.show.every(k=>languages.includes(k)))&&text(b.id,100)&&text(b.name,80)&&icons.includes(b.icon)}
 function valid(r){return r&&(!r.expressions||Object.entries(r.expressions).every(([k,v])=>languages.includes(k)&&v&&text(v.text,12000,true)&&text(v.reading||'',300,true)&&text(v.example||'',4000,true)))&&text(r.id,100)&&text(r.notebook,100)&&text(r.word,500)&&text(r.meaning,12000)&&text(r.reading,300,true)&&['example','exampleMeaning'].every(k=>r[k]===undefined||text(r[k],4000,true))&&languages.includes(r.sourceLang)&&languages.includes(r.targetLang)&&(!r.provenance||(text(r.provenance.label,500)&&text(r.provenance.url,2048)&&/^https:\/\//.test(r.provenance.url)&&text(r.provenance.license,100)&&text(r.provenance.version,64)&&text(r.provenance.originalWord,500)&&text(r.provenance.originalMeaning,200000)))}
 function db(){if(!pending)pending=new Promise((resolve,reject)=>{const q=indexedDB.open('aka-vocabulary',1);q.onupgradeneeded=()=>{const d=q.result;d.createObjectStore('books',{keyPath:'id'});const s=d.createObjectStore('entries',{keyPath:'id'});s.createIndex('notebook','notebook');s.createIndex('dedupe','dedupe',{unique:true})};q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();pending=null};resolve(q.result)};q.onerror=()=>{pending=null;reject(q.error)};q.onblocked=()=>{pending=null;reject(Error(L_vocabulary_store_js.t("다른 앱 창을 닫고 다시 시도하세요.")))}});return pending}
 async function transaction(stores,mode,fn){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction(stores,mode);let value,error;fn(t,v=>value=v,message=>{error=Error(message);t.abort()});t.oncomplete=()=>resolve(value);t.onerror=e=>{error=error||e.target.error};t.onabort=()=>reject((error?.name==='ConstraintError'||t.error?.name==='ConstraintError')?Error(L_vocabulary_store_js.t("같은 단어와 뜻이 이미 저장돼 있습니다.")):error||t.error||Error(L_vocabulary_store_js.t("단어장을 저장하지 못했습니다. 저장 공간을 확인하세요.")))})}
 const books=()=>transaction(['books'],'readonly',(t,set)=>{const r=t.objectStore('books').getAll();r.onsuccess=()=>set(r.result.sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id)))});
 const entries=notebook=>transaction(['entries'],'readonly',(t,set)=>{const r=t.objectStore('entries').index('notebook').getAll(notebook);r.onsuccess=()=>set(r.result.sort((a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id)))});
 async function saveBook(b,editing=false){if(!validBook(b))throw Error(L_vocabulary_store_js.t("단어장 이름(1–80자)과 아이콘을 확인하세요."));return transaction(['books'],'readwrite',(t,set,fail)=>{const s=t.objectStore('books'),q=s.get(b.id);q.onsuccess=()=>{if(editing&&!q.result){fail(L_vocabulary_store_js.t("다른 창에서 삭제된 단어장입니다. 목록을 다시 열어 주세요."));return}if(editing&&b.expectedUpdatedAt!==undefined&&q.result.updatedAt!==b.expectedUpdatedAt){fail('다른 창에서 수정된 단어장입니다.');return}
const row={...q.result,...(b.display?{display:b.display}:{}),id:b.id,name:b.name.trim(),icon:b.icon,createdAt:q.result?.createdAt||Date.now(),updatedAt:Date.now()};s.put(row);set(row)}})}
 async function ensureDefault(){return transaction(['books'],'readwrite',(t,set)=>{const s=t.objectStore('books'),q=s.getAll();q.onsuccess=()=>{if(q.result.length){set(q.result[0]);return}const b={id:'default',name:L_vocabulary_store_js.t("내 단어장"),icon:'📘',createdAt:Date.now(),updatedAt:Date.now()};s.put(b);set(b)}})}
 async function saveEntry(r,editing=false){if(!valid(r))throw Error(L_vocabulary_store_js.t("단어·뜻·언어와 예문 길이(각 4,000자 이내)를 확인하세요."));return transaction(['books','entries'],'readwrite',(t,set,fail)=>{const q=t.objectStore('books').get(r.notebook);q.onsuccess=()=>{if(!q.result){fail(L_vocabulary_store_js.t("선택한 단어장이 없습니다. 다른 단어장을 선택하세요."));return}const s=t.objectStore('entries'),get=s.get(r.id);get.onsuccess=()=>{const old=get.result;if(editing&&!old){fail(L_vocabulary_store_js.t("이 항목이 다른 창에서 삭제되었습니다. 목록을 다시 열어 주세요."));return}if(editing&&r.expectedUpdatedAt!==undefined&&old.updatedAt!==r.expectedUpdatedAt){fail(L_vocabulary_store_js.t("다른 창에서 수정된 항목입니다. 다시 열고 편집하세요."));return}const row={...old,...r,word:r.word.trim(),reading:r.reading.trim(),meaning:r.meaning.trim(),example:(r.example===undefined?old?.example||'':r.example).trim(),exampleMeaning:(r.exampleMeaning===undefined?old?.exampleMeaning||'':r.exampleMeaning).trim(),createdAt:old?.createdAt||Date.now(),updatedAt:Math.max(Date.now(),(old?.updatedAt||0)+1)};delete row.expectedUpdatedAt;row.dedupe=dedupe(row);
 // Old rows retain their legacy index keys. Compare logical keys in the same
 // transaction so adding empty optional fields never creates a duplicate.
 const all=s.index('notebook').getAll(row.notebook);all.onsuccess=()=>{if(all.result.some(x=>x.id!==row.id&&dedupe(x)===row.dedupe)){fail(L_vocabulary_store_js.t("같은 단어·뜻·예문이 이미 저장돼 있습니다."));return}s.put(row);set(row)};}}})}
 const removeEntry=(id,expected)=>transaction(['entries'],'readwrite',(t,set,fail)=>{
  const store=t.objectStore('entries'),q=store.get(id);
  q.onsuccess=()=>{if(expected!==undefined&&q.result?.updatedAt!==expected)return fail(L_vocabulary_store_js.t('다른 창에서 수정된 항목입니다. 다시 열고 편집하세요.'));store.delete(id)}
 });
 async function importEntries(notebook,rows){
  if(!rows.every(r=>valid(r)&&r.notebook===notebook))throw Error('Invalid CSV');
  return transaction(['entries','books'],'readwrite',(t,set,fail)=>{
   const book=t.objectStore('books').get(notebook);
   book.onsuccess=()=>{
    if(!book.result)return fail(L_vocabulary_store_js.t('선택한 단어장이 없습니다. 다른 단어장을 선택하세요.'));
    const store=t.objectStore('entries'),q=store.index('notebook').getAll(notebook);
    q.onsuccess=()=>{const keys=new Set(q.result.map(dedupe));let count=0;
     for(const r of rows){const key=dedupe(r);if(keys.has(key))continue;keys.add(key);store.add({...r,dedupe:key});count++}set(count)}
   }
  })
 }
 function expressions(r){
  if(r.expressions)return structuredClone(r.expressions);
  const out={};
  if(r.sourceLang)out[r.sourceLang]={text:r.word||'',reading:r.reading||'',example:r.example||''};
  if(r.targetLang&&r.sourceLang!==r.targetLang)out[r.targetLang]={text:r.meaning||'',example:r.exampleMeaning||''};
  return out
 }
 const removeBook=id=>transaction(['books','entries'],'readwrite',t=>{t.objectStore('books').delete(id);const r=t.objectStore('entries').index('notebook').openCursor(IDBKeyRange.only(id));r.onsuccess=()=>{const c=r.result;if(c){c.delete();c.continue()}}});
 root.VocabularyStore={expressions,importEntries,icons,languages,normalize,dedupe,valid,validBook,books,entries,saveBook,ensureDefault,saveEntry,removeEntry,removeBook};
})(globalThis);
