const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});try{
const p=await b.newPage({locale:"ko-KR",viewport:{width:393,height:850},serviceWorkers:'block'});p.setDefaultTimeout(4500);p.on('pageerror',e=>console.log(e.message.slice(0,130)));
await p.route('**/*',r=>{const u=new URL(r.request().url()),f='public'+(u.pathname==='/'?'/index.html':u.pathname);return u.host==='localhost'&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()})
const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://localhost/');
await p.evaluate(async()=>{const s=VocabularyStore,b=await s.ensureDefault();await s.saveEntry({id:'legacy',notebook:b.id,word:'出発',reading:'しゅっぱつ',meaning:'출발',sourceLang:'ja',targetLang:'ko'})});
for(const width of [393,1280]){
 await p.setViewportSize({width,height:850});
 for(const close of ['#vocabReaderBack','.selectedTab button:last-child']){
  await p.evaluate(()=>VocabularyUI.open());
  assert.equal(await p.textContent('.vLibraryOpen'),'열기');
  await p.click('.vLibraryOpen');
  await p.waitForFunction(()=>epub?.vocabulary&&!ReaderTabs.locked()&&epub.frame.contentDocument.querySelector('.vRow'));
  await p.click(close);await p.waitForSelector('#welcome:not([hidden])');
  await p.waitForFunction(()=>!ReaderTabs.locked());
  assert.equal(await p.locator('.bookTabList>div').count(),0);
  assert.equal(await p.evaluate(async()=>(await VocabularyStore.entries('default'))[0].word),'出発')
 }
}
assert.deepStrictEqual(errors,[]);console.log('Sole notebook: open and both close controls passed on mobile and desktop')
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
