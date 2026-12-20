const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto').webcrypto,{IDBFactory}=require('fake-indexeddb');
const elements=new Map(),swatches=[],values=new Map();let rect={left:200,top:40,right:1000,bottom:900,width:800,height:860},rows=[],legacy=false,regionCalls=0,inlineCalls=0,fail=false,puts=0;
const context=()=>({fillRect(){},clearRect(){},save(){},restore(){},scale(){},beginPath(){},closePath(){},rect(){},clip(){},translate(){},arc(){},fill(){},moveTo(){},lineTo(){},stroke(){}});
function element(id){if(elements.has(id))return elements.get(id);const el={id,value:id==='drawingSize'?'6':'',hidden:true,style:{},dataset:{},disabled:false,scrollTop:0,scrollLeft:0,setAttribute(k,v){this[k]=v},addEventListener(){},setPointerCapture(){},getContext:context,getBoundingClientRect(){if(id==='viewport'||id==='drawingCanvas')return rect;if(id==='drawingTools')return {left:parseFloat(this.style.left)||rect.left+8,top:parseFloat(this.style.top)||rect.top+8,width:300,height:95,right:(parseFloat(this.style.left)||rect.left+8)+300,bottom:(parseFloat(this.style.top)||rect.top+8)+95};return rect}};elements.set(id,el);return el}
for(const color of ['black','red','green','blue'])swatches.push({...element('ink-'+color),dataset:{drawingColor:color}});
let views=[{kind:'page',page:'1',box:{left:200,top:40,right:1000,bottom:1100}}];
let autoPenStart=false,autoDown;
const c={indexedDB:new IDBFactory(),crypto,structuredClone,console,Date,Math,innerHeight:900,devicePixelRatio:1,requestAnimationFrame:fn=>(setImmediate(fn),1),localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},document:{body:{classList:{add(){},remove(){}}},getElementById:element,querySelectorAll:()=>swatches,querySelector:()=>null,addEventListener(k,fn){if(k==='pointerdown')autoDown=fn}},window:{addEventListener(){}},AppSettings:{read:()=>({regionDrawing:legacy,autoPenStart})},busy:false,tapSuppressedUntil:0,Highlights:{available:()=>views,context:()=>({book:'file-v1:test'}),cancel(){}},ReaderSelection:{isPreparing:()=>false,invalidate(){}},BetaTranslation:{isActive:()=>false},SettingsUI:{toast(){}},HighlightNavigator:{pause(){}},fetch(){throw Error('Drawing must not fetch/OCR')}};
c.globalThis=c;vm.createContext(c);for(const f of ['highlight-store','note-drawing','page-ink','note-store'])vm.runInContext(fs.readFileSync('public/'+f+'.js','utf8'),c);
const realPut=c.NoteStore.putPage;c.NoteStore.putPage=async(...args)=>{puts++;if(fail)throw Error('quota');return realPut(...args)};
c.Notes={isReady:()=>true,isEditing:()=>false,isDrawingRegion:()=>false,startDrawingRegion(){regionCalls++},startInlineDrawing(){inlineCalls++},records:()=>structuredClone(rows),hiddenColor:color=>color==='red'&&c.hideRed,draw(){c.DrawingMode?.render()},acceptPageResult(result){if(result.deleted)rows=rows.filter(r=>r.id!==result.deleted);for(const n of [result.other,result.record].filter(Boolean))rows=rows.filter(r=>r.id!==n.id).concat(structuredClone(n))}};
vm.runInContext(fs.readFileSync('public/drawing-mode.js','utf8'),c);
const pointer=(x,y,type='pen')=>({button:0,pointerId:1,pointerType:type,clientX:x,clientY:y,preventDefault(){},stopPropagation(){},currentTarget:element('drawingCanvas')});
async function draw(x,y,type='pen'){element('drawingCanvas').onpointerdown({...pointer(x,y,type),pressure:.1});element('drawingCanvas').onpointermove({...pointer(x+30,y+20,type),pressure:.9});element('drawingCanvas').onpointerup(pointer(x+60,y+40,type));await c.DrawingMode.flush()}
(async()=>{
 assert.equal(element('quickDrawing').textContent,'그리기 모드');await element('quickDrawing').onclick();assert(c.DrawingMode.active());assert(!element('drawingCanvas').hidden);assert.equal(regionCalls,0,'no region selection on default path');
 // No pen observed yet: one finger inks; a second finger rolls the live stroke back and pans.
 const surface=element('drawingCanvas'),finger=(id,x,y)=>({...pointer(x,y,'touch'),pointerId:id});
 const beforeTouch=puts;
 surface.onpointerdown(finger(10,300,200));surface.onpointermove(finger(10,320,220));surface.onpointerdown(finger(11,400,200));surface.onpointermove(finger(11,400,160));surface.onpointerup(finger(11,400,160));surface.onpointerup(finger(10,320,220));await c.DrawingMode.flush();assert.equal(puts,beforeTouch,'two-finger pan must not save its initial touch stroke');assert(element('viewport').scrollTop>0);
 await draw(300,200,'touch');assert.equal(rows[0].strokes.length,1,'finger stroke saves without a pen');element('drawingUndo').onclick();await c.DrawingMode.flush();assert.equal(rows.length,0);element('viewport').scrollTop=0;
 await draw(300,200);assert.equal(rows.length,1);assert(c.NoteStore.valid(rows[0]));assert.equal(rows[0].layout,'page');assert(rows[0].strokes[0].widths[1]>rows[0].strokes[0].widths[0]);assert.equal(rows[0].strokes.length,1);assert.equal(rows[0].strokes[0].points[0][0],.125);assert.equal(rows[0].strokes[0].color,'black');assert.equal((await c.NoteStore.list('file-v1:test')).length,1,'stroke is durable before mode ends');
 await draw(500,300,'mouse');assert.equal(rows[0].strokes.length,2);element('drawingUndo').onclick();await c.DrawingMode.flush();assert.equal(rows[0].strokes.length,1);element('drawingRedo').onclick();await c.DrawingMode.flush();assert.equal(rows[0].strokes.length,2);
 const before=structuredClone(rows[0].strokes);views=[{kind:'page',page:'1',box:{left:200,top:-100,right:600,bottom:430}},{kind:'page',page:'2',box:{left:600,top:40,right:1000,bottom:570}}];c.DrawingMode.render();await new Promise(setImmediate);assert.deepEqual(rows[0].strokes,before,'zoom/scroll do not rewrite normalized strokes');await draw(700,200);assert.equal(rows.length,2);assert.equal(rows.find(r=>r.anchors[0].page==='2').strokes.length,1,'two-page surfaces store separately');
 const stored=rows.find(r=>r.anchors[0].page==='2'),count=puts;element('drawingCanvas').onpointerdown(pointer(800,250));element('drawingCanvas').onpointercancel(pointer(810,260));await c.DrawingMode.flush();assert.equal(puts,count,'cancelled stroke does not save');assert.equal(rows.find(r=>r.id===stored.id).strokes.length,1);
 const touch=pointer(700,220,'touch');element('drawingCanvas').onpointerdown(touch);element('drawingCanvas').onpointermove({...touch,clientY:180});element('drawingCanvas').onpointerup(touch);assert.equal(puts,count,'finger pans without creating ink');
 fail=true;await draw(750,300);assert(c.DrawingMode.active());assert.equal(await c.DrawingMode.close(),false,'failed save cannot discard ink on exit');assert(element('drawingModeStatus').textContent.includes('저장하지 못했습니다'));fail=false;assert(await c.DrawingMode.close());assert(!c.DrawingMode.active());assert(element('drawingCanvas').hidden);assert.equal((await c.NoteStore.list('file-v1:test')).find(r=>r.id===stored.id).strokes.length,2);
 await c.DrawingMode.enter();assert(!element('drawingTools').hidden);rect={left:20,top:30,right:400,bottom:650,width:380,height:620};await c.DrawingMode.close();
 legacy=true;c.DrawingMode.updateButton();assert.equal(element('quickDrawing').textContent,'그리기 메모');await element('quickDrawing').onclick();element('inlineDrawingNote').onclick();assert.equal(regionCalls,1);assert.equal(inlineCalls,1);assert(!c.DrawingMode.active());
 // Exact compare and fork protects a tab's stale edit or erase from replacing a newer tab.
 const a=rows[0],other={...structuredClone(a),inkRevision:'other',strokes:[...a.strokes,{color:'green',size:.01,points:[[.2,.2]]}]};await realPut(other,a);const fork=await realPut({...a,inkRevision:'stale'},a);assert(fork.conflict);assert.notEqual(fork.record.id,a.id);assert((await c.NoteStore.list(a.book)).some(r=>r.inkRevision==='other'));const erase=await realPut({...a,strokes:[]},a);assert(erase.conflict);assert.equal(erase.deleted,null);assert((await c.NoteStore.list(a.book)).some(r=>r.id===a.id));
 const s=c.PageInk.surface({kind:'epub',page:'9',box:{left:20,top:30,right:400,bottom:650},v:{book:{frame:{contentDocument:{scrollingElement:{clientWidth:380,scrollWidth:380,clientHeight:620,scrollHeight:1800,scrollTop:200,scrollLeft:0}}}}}}),note=c.PageInk.create('book',s);assert(c.PageInk.compatible(note,s));const fingerprint='a'.repeat(64);const vocabSurface={...s,fingerprint},vocabInk=c.PageInk.create('book',vocabSurface);assert(c.PageInk.compatible(vocabInk,vocabSurface));assert(!c.PageInk.compatible(vocabInk,{...vocabSurface,fingerprint:'b'.repeat(64)}),'changed vocabulary content cannot misplace page ink');assert.equal(s.box.top,-170);assert(!c.PageInk.compatible(note,{...s,width:500}),'EPUB reflow does not silently stretch ink');assert.deepEqual(Array.from(c.PageInk.point(210,730,s)),[.5,.5]);
 await c.DrawingMode.close();legacy=false;views=[{kind:'page',page:'1',box:rect}];
 const marks=new Map();
 c.Highlights.markerRecord=(box,color,ink)=>({id:crypto.randomUUID(),book:'file-v1:test',color,anchors:[{kind:'page',page:'1',rect:c.HighlightStore.normalize(box,rect),...(ink?{ink}:{})}]});
 c.Highlights.changeMarker=async(r,add)=>{assert(c.HighlightStore.valid(r));if(add)marks.set(r.id,r);else marks.delete(r.id)};
 function checkActiveButton(activeId){
  for(const id of ['quickDrawing','quickHighlight']){
   assert.equal(element(id).dataset.drawingMode,String(id===activeId),id);
  }
 }
 await c.DrawingMode.marker();checkActiveButton('quickHighlight');assert.equal(element('drawingTools').dataset.tool,'marker');
 await draw(rect.left+40,rect.top+80);assert.equal(marks.size,1);
 const mark=structuredClone([...marks.values()][0]);assert.equal(mark.color,'red');assert(mark.anchors[0].ink.widths.length>1);
 mark.anchors[0].ink.widths=[-1];assert(!c.HighlightStore.valid(mark));
 element('tool-area').onclick();checkActiveButton('quickHighlight');assert(element('drawingSize').disabled);
 await draw(rect.left+40,rect.top+180);assert.equal(marks.size,2);assert(![...marks.values()][1].anchors[0].ink);assert.equal([...marks.values()][1].color,'red');
 element('drawingUndo').onclick();await c.DrawingMode.flush();assert.equal(marks.size,1);
 element('drawingRedo').onclick();await c.DrawingMode.flush();assert.equal(marks.size,2);
 element('tool-pen').onclick();checkActiveButton('quickDrawing');assert(!element('drawingSize').disabled);
 c.Highlights.markerHit=(x,y,removed)=>marks.forEach((r,id)=>removed.set(id,r));
 await draw(rect.left+40,rect.top+80);
 const inkCount=rows.reduce((n,r)=>n+r.strokes.length,0);
 for(const tool of ['marker','pen']){
  element('tool-'+tool).onclick();element('drawingEraser').onclick();
  await draw(rect.left+40,rect.top+80);assert.equal(marks.size,0);
  assert(rows.reduce((n,r)=>n+r.strokes.length,0)<inkCount);
  element('drawingUndo').onclick();await c.DrawingMode.flush();assert.equal(marks.size,2);
  assert.equal(rows.reduce((n,r)=>n+r.strokes.length,0),inkCount);
  element('drawingRedo').onclick();await c.DrawingMode.flush();assert.equal(marks.size,0);
  element('drawingUndo').onclick();await c.DrawingMode.flush();
 }
 await c.DrawingMode.close();checkActiveButton(null);
 const swatch=color=>swatches.find(b=>b.dataset.drawingColor===color);
 await c.DrawingMode.marker();
 swatch('green').onclick();
 element('tool-area').onclick();
 swatch('blue').onclick();
 await c.DrawingMode.close();
 vm.runInContext(fs.readFileSync('public/drawing-mode.js','utf8'),c);
 await c.DrawingMode.marker();
 assert.equal(swatch('green')['aria-pressed'],'true');
 element('tool-area').onclick();
 assert.equal(swatch('blue')['aria-pressed'],'true');
 await c.DrawingMode.close();
 const onPage=type=>({...pointer(110,140,type),target:{closest:k=>k==='#viewport,#epubInput'}});
 autoDown(onPage('pen'));assert(!c.DrawingMode.active());
 autoPenStart=true;
 autoDown(onPage('touch'));autoDown(onPage('mouse'));assert(!c.DrawingMode.active());
 autoDown(onPage('pen'));assert(c.DrawingMode.active());assert(!c.DrawingMode.penDown());assert(!element('drawingTools').hidden);
 element('drawingSize').value='9';element('drawingSize').oninput();assert.equal(element('inkValue').textContent,'9');
 surface.onpointerdown(pointer(110,140));assert(c.DrawingMode.penDown());
 surface.onpointermove(pointer(160,170));surface.onpointerup(pointer(185,180));
 assert(!element('drawingTools').hidden);assert(!c.DrawingMode.penDown());
 assert(await c.DrawingMode.close());
 console.log('drawing-mode: default toggle/legacy option, durable pen/mouse strokes, page geometry, separate spreads, undo/redo, cancel, touch pan, save failure, inline tools and pen auto start, concurrent fork/erase protection and EPUB layout guard passed');
})().catch(e=>{console.error(e);process.exitCode=1});
