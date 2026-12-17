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
 await DrawingMode.close()
 }
 return out
})
console.log(test);assert.deepEqual(test,Array(2).fill(['false','false','true','false']).flat())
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
VocabularyStore.entries=async()=>[{id:'123',notebook:'test',word:'試験',meaning:'test',reading:'',sourceLang:'ja',targetLang:'ko',createdAt:1}]
return await VocabularyReader.open('test')
})
assert(result)
await p.click('.otherPage');await p.waitForTimeout(350)
assert(await p.locator('.otherPage iframe').count())
await p.click('.otherPage');await p.waitForTimeout(350)
assert.equal(await p.locator('#filename').textContent(),'Vocab')
await p.click('#vocabReaderBack')
await p.waitForTimeout(350)
assert.notEqual(await p.locator('#filename').textContent(),'Vocab')
}finally{await b.close()}})()
