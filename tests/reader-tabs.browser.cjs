const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});try{
const p=await b.newPage({viewport:{width:393,height:850},serviceWorkers:'block'});p.setDefaultTimeout(4500);p.on('pageerror',e=>console.log(e.message.slice(0,130)));
await p.route('**/*',r=>{const u=new URL(r.request().url()),f='public'+(u.pathname==='/'?'/index.html':u.pathname);return u.host==='localhost'&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()})
await p.goto('http://localhost/');await p.click('#welcomeDemo');await p.waitForTimeout(350)
p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(0,80))})
const test=await p.evaluate(async()=>{
 const out=[],check=()=>out.push(document.getElementById('drawingEraser').getAttribute('aria-pressed'))
 const press=(pointerType,button,buttons)=>{for(const type of ['pointerdown','pointermove','pointerup'])document.body.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType,button:type==='pointermove'?-1:button,buttons:type==='pointerup'?0:buttons}))}
 for(const mode of ['pen','marker']){
 await DrawingMode.enter('',mode)
 for(const kind of ['touch','pen','mouse'])for(let i=0;i<2;i++)press(kind,0,1)
 check();press('pen',2,2);check();press('pen',2,2);check();press('pen',2,2);press('pen',2,2);check()
 const hover=buttons=>document.body.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'pen',button:-1,buttons}))
 hover(2);hover(2);hover(2);hover(0);check()
 hover(2);hover(0);check()
 await DrawingMode.close()
 }
 return out
})
console.log(test);assert.deepEqual(test,Array(2).fill(['false','false','true','false','false','true']).flat())
await p.evaluate(async()=>{
for(const name of ['one.png','two.png']){
const c=document.createElement('canvas');c.width=name.length*12;c.height=120;c.getContext('2d').fillText(name,10,20)
await openBookFile(new File([await new Promise(r=>c.toBlob(r))],name,{type:'image/png'}))}
})
assert.equal(await p.locator('.bookTabList>div').count(),3)
for(const width of [393,1250]){
 await p.setViewportSize({width,height:850});await p.waitForTimeout(200)
 for(const i of [2,3]){
 if(await p.locator('.splitMenu').isVisible())await p.click('.splitMenu')
 await p.click('.splitActions button:nth-child('+i+')')
 const name=await p.locator('.otherHeader strong').textContent()
 await p.click('.otherPage')
 await p.waitForTimeout(220)
 console.log(width,i,name,await p.locator('.workspace').boundingBox())
 assert.equal(await p.locator('#filename').textContent(),name)
 await p.evaluate(()=>DrawingMode.enter());await p.click('.otherPage');assert.equal(await p.locator('#filename').textContent(),name);await p.evaluate(()=>DrawingMode.close())
 }
}
const result=await p.evaluate(async()=>{
VocabularyStore.books=async()=>[{id:'test',name:'Vocab',icon:'📗'}]
VocabularyStore.entries=async()=>Array.from({length:40},(_,i)=>({id:String(i+1),notebook:'test',word:'試験',meaning:'test',reading:'',sourceLang:'ja',targetLang:'ko',createdAt:i+1}))
return await VocabularyReader.open('test')
})
assert(result)
await p.click('.otherPage');await p.waitForTimeout(350)
assert(await p.locator('.otherPage iframe').count())
await p.evaluate(()=>DrawingMode.enter('','marker'))
await p.click('.otherHeader button:nth-of-type(2)')
await p.waitForFunction(()=>document.querySelector('.otherHeader span').textContent.startsWith('2 /'))
assert(await p.evaluate(()=>DrawingMode.active()&&!canvas.hidden))
await p.dispatchEvent('.otherPage','pointerdown',{pointerType:'pen',button:0})
await p.waitForFunction(()=>DrawingMode.active()&&page===2&&DrawingMode.toolState().mode==='marker')
await p.evaluate(()=>DrawingMode.close())
assert.equal(await p.locator('#filename').textContent(),'Vocab')
await p.click('#vocabReaderBack')
await p.waitForTimeout(350)
assert.notEqual(await p.locator('#filename').textContent(),'Vocab')
await p.setViewportSize({width:393,height:850})
await p.reload();await p.click('#welcomeDemo');await p.waitForTimeout(350)
await p.evaluate(async()=>{
 const c=document.createElement('canvas');c.width=400;c.height=700;
 await openBookFile(new File([await new Promise(r=>c.toBlob(r))],'paper.png',{type:'image/png'}))
 document.querySelector('.splitActions button:nth-child(3)').click()
 document.body.classList.add('menu-collapsed')
 sheetColors=['blue'];syncSheet()
})
await p.waitForTimeout(200)
for(const theme of ['light','dark']){
 const colors=await p.evaluate(theme=>{
  document.documentElement.dataset.appearance=theme
  return ['.selectedTab','#readerTopbar','.visibleTab','.otherHeader'].map(sel=>getComputedStyle(document.querySelector(sel)).backgroundColor)
 },theme)
 assert.equal(colors[0],colors[1]);assert.equal(colors[2],colors[3]);assert.notEqual(colors[0],colors[2])
}
await p.click('#foldTools [data-mirror=quickDrawing]')
const session=await p.context().newCDPSession(p)
async function strokeAt(selector,draw){
 const box=await p.locator(selector).boundingBox()
 const pen=(type,d)=>session.send('Input.dispatchMouseEvent',{type,pointerType:'pen',x:box.x+55+d,y:box.y+40+d,button:'left',buttons:type==='mouseReleased'?0:1,force:.6})
 await pen('mousePressed',0);if(draw)await pen('mouseMoved',25);await pen('mouseReleased',draw?40:0);await p.waitForTimeout(330)
}
await strokeAt('#drawingCanvas',true)
await p.click('.otherHeader button:nth-of-type(2)')
await p.waitForFunction(()=>document.querySelector('.otherHeader span').textContent.startsWith('2 /'))
assert(await p.evaluate(()=>DrawingMode.active()&&page===1&&filename.textContent==='paper.png'))
await p.click('.otherPage',{position:{x:285,y:60}})
await p.waitForFunction(()=>document.querySelector('.otherHeader span').textContent.startsWith('3 /'))
const previous=await p.evaluate(()=>DrawingMode.toolState())
await p.evaluate(()=>{
 const load=Highlights.load
 Highlights.load=async(...args)=>{
  const view=document.getElementById('viewport')
  window.noGhost=getComputedStyle(view).visibility==='hidden'&&ctx.getImageData(0,0,1,1).data[3]===0
  await new Promise(r=>setTimeout(r,70))
  Highlights.load=load
  return load(...args)
 }
})
await strokeAt('.otherPage',false)
assert(await p.evaluate(()=>window.noGhost&&getComputedStyle(document.getElementById('viewport')).visibility==='visible'))
assert.deepEqual(await p.evaluate(()=>[page,fileKey,DrawingMode.toolState(),Notes.records().length]),[3,'demo:v2',previous,0])
await strokeAt('.otherPage',false)
assert.deepEqual(await p.evaluate(()=>[page,filename.textContent,DrawingMode.toolState(),Notes.records().length]),[1,'paper.png',previous,1])
await p.evaluate(()=>DrawingMode.close())
await p.reload()
for(const width of [320,393,768]){
 await p.setViewportSize({width,height:850});await p.waitForTimeout(120)
 const ok=await p.evaluate(()=>{
  document.body.dataset.uiLayout='mobile';document.body.classList.add('menu-collapsed')
  const sync=document.getElementById('driveSidebarStatus')
  sync.textContent='클라우드 동기화 완료 · 오후 10:25'.repeat(5)
  const r=sync.getBoundingClientRect()
  return r.width>0 && r.right<=document.getElementById('foldTools').getBoundingClientRect().left && r.bottom<=document.getElementById('welcome').getBoundingClientRect().top
 })
 assert(ok,'welcome controls overlap at '+width)
}
await p.click('#welcomeDemo');await p.waitForTimeout(350)
for(const width of [393,320,430,640,768]){
 await p.setViewportSize({width,height:850});await p.waitForTimeout(120)
 const boxes=await p.evaluate(()=>{
 document.body.dataset.uiLayout='mobile';document.body.classList.add('menu-collapsed')
 document.getElementById('readerBookTitle').textContent='아주 긴 제목의 책'.repeat(10)
 document.getElementById('driveSidebarStatus').textContent='클라우드 동기화에 실패했습니다'.repeat(5)
 return ['readerTopbar','foldPages','readerBookTitle','driveSidebarStatus'].map(id=>{const {left,right,top,height}=document.getElementById(id).getBoundingClientRect();return [left,right,top,height]})})
 const [bar,pages,title,sync]=boxes
 assert(pages[1]<=title[0]&&title[1]<=sync[0]&&sync[1]<=bar[1], 'folded indicator overlap at '+width)
 assert(Math.abs(title[0]+title[1]-bar[0]-bar[1])<1,'off-center title at '+width)
}
}finally{await b.close()}})()
