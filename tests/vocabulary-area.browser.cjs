const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});try{
const p=await b.newPage({locale:"ko-KR",viewport:{width:393,height:850},serviceWorkers:'block'});p.setDefaultTimeout(4500);p.on('pageerror',e=>console.log(e.message.slice(0,130)));
await p.route('**/*',r=>{const u=new URL(r.request().url()),f='public'+(u.pathname==='/'?'/index.html':u.pathname);return u.host==='localhost'&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()})
await p.goto('http://localhost/');await p.click('#welcomeDemo');await p.waitForTimeout(350)
await p.click('#mobileTab-notes');
await p.evaluate(()=>{ModelManager.ensure=async()=>true;ReaderSelection.extract=r=>({text:'출발',source:'PDF'});const capture=ReaderSelection.capture;ReaderSelection.capture=async r=>{window.pos=canvas.getBoundingClientRect().top;return capture(r)}});
await p.click('#quickVocabulary');await p.waitForSelector('#betaSelection');await p.waitForTimeout(200);
const top=await p.evaluate(()=>canvas.getBoundingClientRect().top);
await p.mouse.move(55,400);await p.mouse.down();await p.mouse.move(150,450);await p.mouse.up();await p.waitForTimeout(300);
await p.waitForSelector('#vocabEditor');
assert.equal(await p.evaluate(()=>window.pos),top);
console.log('Vocabulary crop captured before layout change');
}finally{await b.close()}})()
