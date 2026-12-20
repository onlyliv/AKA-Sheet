'use strict';
globalThis.NoteFiles=(()=>{
 const uid=()=>crypto.randomUUID(),patterns=['ruled','grid','dots','blank'];
 const page=(pattern='ruled')=>({id:uid(),pattern,blocks:[{id:uid(),text:''}],boxes:[],ink:[]});
 const create=(title,pattern,size,landscape)=>({id:uid(),title,size,landscape,index:0,rev:uid(),saved:'',updated:Date.now(),pages:[page(pattern)]});
 const db=new Promise((ok,no)=>{
  const r=indexedDB.open('aka-independent-notebooks',1);
  r.onupgradeneeded=()=>{for(const k of ['books','pages'])r.result.createObjectStore(k)};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)
 });
 const folder=(async()=>{try{return await (await navigator.storage.getDirectory()).getDirectoryHandle('aka-notes',{create:true})}catch{return null}})();
 async function tx(fn,mode='readonly'){
  const t=(await db).transaction(['books','pages'],mode);
  return new Promise((ok,no)=>{
   const r=fn(t.objectStore('books'),t.objectStore('pages'),t);
   t.oncomplete=()=>ok(r?.result);t.onabort=()=>no(t.error||Error('Conflict'))
  })
 }
 const list=()=>tx(b=>b.getAll()),get=id=>tx(b=>b.get(id));
 async function load(id){
  const m=await get(id),dir=await folder;
  const pages=await Promise.all(m.refs.map(async ref=>JSON.parse(ref.file?await (await (await dir.getFileHandle(ref.key)).getFile()).text():await tx((b,p)=>p.get(ref.key)))));
  const {refs,...data}=m;return {...data,pages}
 }
 const removeFile=async ref=>{if(ref.file)try{await (await folder).removeEntry(ref.key)}catch{}};
 async function write(doc,previous,changed){
  const {pages,...meta}=doc,dir=await folder,refs=[],buffer=[];
  for(const p of pages){
   const prior=previous?.refs.find(r=>r.id===p.id);
   if(prior&&!changed.has(p.id)){refs.push(prior);continue}
   const key=uid(),data=JSON.stringify(p),ref={id:p.id,key,bytes:new Blob([data]).size,file:false};
   if(dir)try{const h=await dir.getFileHandle(key,{create:true}),w=await h.createWritable();await w.write(data);await w.close();ref.file=true}catch{}
   if(!ref.file)buffer.push([key,data]);refs.push(ref)
  }
  const stale=(previous?.refs||[]).filter(r=>!refs.some(x=>x.key===r.key));
  const next={...meta,refs,stamp:uid()};
  try{await tx((b,p,t)=>{const req=b.get(doc.id);req.onsuccess=()=>{
   if(req.result?.stamp!==previous?.stamp){t.abort();return}
   for(const [k,v]of buffer)p.put(v,k);
   b.put(next,doc.id);for(const r of stale)p.delete(r.key)
  }},'readwrite')}catch(e){await Promise.all(refs.filter(r=>!previous?.refs.includes(r)).map(removeFile));throw e}
  await Promise.all(stale.map(removeFile));return next
 }
 async function remove(m){
  await tx((b,p,t)=>{const r=b.get(m.id);r.onsuccess=()=>{if(r.result?.stamp!==m.stamp)return t.abort();b.delete(m.id);for(const ref of m.refs)p.delete(ref.key)}},'readwrite');
  await Promise.all(m.refs.map(removeFile))
 }
 function pack(doc){
  const z=new JSZip(),{pages,...meta}=doc;
  z.file('manifest.json',JSON.stringify({...meta,format:1,saved:doc.rev,order:pages.map(p=>p.id)}));
  pages.forEach(({ink,...p})=>{
   const a=[];for(const s of ink)for(const pt of s.points)a.push(...pt);
   z.file('pages/'+p.id+'.json',JSON.stringify({...p,ink:ink.map(({points,...s})=>({...s,n:points.length}))}));
   z.file('strokes/'+p.id+'.bin',new Uint8Array(new Uint16Array(a).buffer))
  });
  return z.generateAsync({type:'blob',compression:'DEFLATE'})
 }
 async function unpack(file){
  const check=x=>{if(!x)throw Error('Invalid .akanote')},id=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x),str=x=>typeof x==='string'&&x.length<=1000000;
  check(file.size<67108864);
  const z=await JSZip.loadAsync(await file.arrayBuffer());
  let budget=128*1024*1024;
  async function read(name,bin=false){
   const entry=z.file(name);check(entry&&(entry._data.uncompressedSize??0)<=budget);
   const stream=entry.internalStream('uint8array'),parts=[];
   await new Promise((ok,no)=>stream.on('data',bytes=>{budget-=bytes.length;if(budget<0){stream.pause();no(Error('Size'));return}parts.push(bytes)}).on('error',no).on('end',ok).resume());
   const data=new Blob(parts);return bin?new Uint16Array(await data.arrayBuffer()):JSON.parse(await data.text())
  }
  const m=await read('manifest.json');
  check(m.format===1&&id(m.id)&&id(m.rev)&&str(m.title)&&m.title.length<=120&&['A4','A5','B5','Letter'].includes(m.size)&&Array.isArray(m.order)&&m.order.length>0&&m.order.length<=2000&&new Set(m.order).size===m.order.length);
  const pages=[];
  for(const key of m.order){
   check(id(key));const p=await read('pages/'+key+'.json'),a=await read('strokes/'+key+'.bin',true);
   check(p.id===key&&patterns.includes(p.pattern)&&p.blocks.length&&p.blocks.every(b=>id(b.id)&&str(b.text))&&p.boxes.every(b=>str(b.text)&&[b.x,b.y].every(Number.isFinite)));
   for(const b of p.boxes){
    if(b.background!==undefined)check(typeof b.background==='string'&&/^#[a-f0-9]{6}$/i.test(b.background));
    if(b.width!==undefined)check(Number.isFinite(b.width)&&b.width>0&&b.width<=1200);
    if(b.height!==undefined)check(Number.isFinite(b.height)&&b.height>0&&b.height<=1200);
    if(b.overlayControls!==undefined)check(typeof b.overlayControls==='boolean')
   }
   for(const b of p.boxes)if(b.image!==undefined)check(typeof b.image==='string'&&b.image.length<=32*1024*1024&&/^data:image\/(?:png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(b.image)&&Number.isFinite(b.width)&&b.width>=1&&b.width<=1200);
   for(const b of [...p.blocks,...p.boxes])if(b.colors!==undefined)check(typeof b.colors==='string'&&b.colors.length===b.text.length&&/^[0123]*$/.test(b.colors));
   let i=0;
   for(const s of p.ink){
    check(Number.isInteger(s.n)&&s.n>0&&i+s.n*3<=a.length&&s.w>0&&s.w<=(s.bookPen===true?112:40)&&/^#[a-f0-9]{6}$/i.test(s.color)&&Number.isFinite(s.y));
    if(s.bookPen!==undefined)check(typeof s.bookPen==='boolean');
    if(s.subpixels!==undefined)check(typeof s.subpixels==='string'&&s.subpixels.length===s.n&&/^[A-Za-z0-9+/]+$/.test(s.subpixels));
    s.points=[];for(let j=0;j<s.n;j++)s.points.push([a[i++],a[i++],a[i++]])
   }
   check(i===a.length);pages.push(p)
  }
  return {id:m.id,title:m.title,size:m.size,landscape:!!m.landscape,rev:m.rev,saved:m.rev,index:Number.isInteger(m.index)&&m.index>=0&&m.index<pages.length?m.index:0,updated:Date.now(),pages}
 }
 return {list,get,load,write,remove,create,page,patterns,uid,pack,unpack}
})();
