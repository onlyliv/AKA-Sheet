const assert=require('node:assert/strict');
for(const name of ['highlight-store','note-drawing','note-store','user-data-core'])require('../public/'+name+'.js');
const C=UserDataCore;
(async()=>{
 let seed=42;
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
 const p={notes:[],marks:[],imageBooks:[],notebooks:[],entries:[],preferences:{}};
 for(let b=0;b<100;b++){
  const book='file-v1:'+String(b).padStart(64,'0');
  p.preferences['page:'+book]='12';
  const base={book,color:'black',font:'default',background:'transparent',width:.5,height:.3,anchors:[{kind:'page',page:'12',rect:{x:.1,y:.2,w:.3,h:.2}}],createdAt:1700000000000,updatedAt:1700000000000};
  for(let j=0;j<10;j++)p.notes.push({...base,id:crypto.randomUUID(),type:'text',text:'가나다라마바 사아자'.repeat(20)});
  const strokes=Array.from({length:100},()=>({size:.01,color:'blue',points:Array.from({length:20},()=>[random(),random()]),widths:Array.from({length:20},()=>Math.floor(random()*4096))}));
  p.notes.push({...base,id:crypto.randomUUID(),type:'drawing',strokes})
 }
 const checksum=await C.hash(p);
 const old=JSON.stringify({format:'aka-sheet-user-data',schema:1,checksum,data:p},null,2);
 const legacy=await C.decode(old),saved=await C.encode(legacy.data);
 assert.equal(JSON.parse(saved).schema,2);
 assert.deepEqual((await C.decode(saved)).data,p);
 assert.equal(await C.dataBytes(p),Buffer.byteLength(JSON.stringify(p)));
 for(const change of [{bytes:1},{bytes:101*1024*1024},{payload:'broken'},{checksum:'invalid'}])await assert.rejects(C.decode(JSON.stringify({...JSON.parse(saved),...change})));
 const rounded=structuredClone(p);
 for(const note of rounded.notes)for(const stroke of note.strokes||[]){
  const dest={points:[]};for(const point of stroke.points)NoteDrawing.append(dest,point,{},0);
  stroke.points=dest.points
 }
 const next=await C.encode(rounded);
 assert.deepEqual((await C.decode(next)).data,rounded);
 console.log({legacy:Buffer.byteLength(old),compact:await C.dataBytes(p),gzipJSON:Buffer.byteLength(saved),newInk:Buffer.byteLength(next)})
})().catch(e=>{console.error(e.message.slice(0,200),e.stack.slice(-310));process.exitCode=1})
