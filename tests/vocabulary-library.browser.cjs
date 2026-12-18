const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});try{
const p=await b.newPage({locale:"ko-KR",viewport:{width:393,height:850},serviceWorkers:'block'});p.setDefaultTimeout(4500);p.on('pageerror',e=>console.log(e.message.slice(0,130)));
await p.route('**/*',r=>{const u=new URL(r.request().url()),f='public'+(u.pathname==='/'?'/index.html':u.pathname);return u.host==='localhost'&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()})
await p.goto('http://localhost/');await p.click('#welcomeDemo');await p.waitForTimeout(350)
await p.click('.selectedTab button:last-child');await p.waitForSelector('#welcome:not([hidden])');await p.click('#welcomeDemo');await p.waitForFunction(()=>fileKey==='demo:v2'&&raw&&!ReaderTabs.locked());
const opened=await p.evaluate(async()=>{
 const s=VocabularyStore,b=await s.ensureDefault();
 const old=await s.saveEntry({id:'legacy',notebook:b.id,word:'出発',reading:'しゅっぱつ',meaning:'출발',sourceLang:'ja',targetLang:'ko',example:'出発する'});
 await s.saveBook({...b,display:{order:['ja','ko','en'],show:['ja','ko','en'],examples:true,ruby:true}},true);
 if((await s.entries(b.id))[0].expressions)throw Error('legacy rewritten');
 return VocabularyReader.open(b.id)
});
assert(opened);
for(const width of [393,1280]){
 await p.setViewportSize({width,height:850});await p.waitForTimeout(300);
 for(const id of ['vMix','vAdd','vocabBookOrder','vocabBookFormat','vocabBookPageSize'])assert(await p.isVisible('#'+id),id);
 await p.locator('#vocabReaderBar').screenshot({path:'/private/tmp/bar'+width+'.png'});
 await p.click('#vocabReaderSettings');await p.waitForSelector('#vDisplay');await p.click('#vocabBookCancel');
 await p.click('#vocabReaderManage');await p.fill('#vocabSearch','출발');assert.equal(await p.locator('.vLibraryRow').count(),1);
 await p.locator('#vocabManager').screenshot({path:'/private/tmp/list'+width+'.png'});
 await p.click('.vLibraryRow button:last-child');await p.waitForSelector('#vDisplay');await p.click('#vocabBookCancel');
 const n=await p.locator('.selectedTab').count();await p.click('.vLibraryOpen');await p.waitForSelector('#vocabManager',{state:'hidden'});assert.equal(await p.locator('.selectedTab').count(),n)
}
await p.click('#vocabReaderManage');await p.click('#vocabCreate');await p.fill('#vocabBookName','Travel 2');await p.click('#vocabBookSave');
await p.fill('#vocabSearch','Travel 2');
await p.click('.vLibraryRow button:first-child');
assert(await p.isVisible('#vocabManager'));
assert.equal(await p.textContent('#vocabNotebook option:checked'),'📘 Travel 2');
assert.equal(await p.evaluate(()=>epub.model.notebook.id),'default');
await p.click('.vLibraryOpen');await p.waitForFunction(()=>epub.model.notebook.name==='Travel 2'&&!busy);
const tabs=()=>p.locator('.selectedTab').evaluate(n=>n.parentElement.children.length);
const count=await tabs();await p.click('#vocabReaderManage');await p.fill('#vocabSearch','출발');await p.click('.vLibraryOpen');await p.waitForFunction(()=>epub.model.notebook.id==='default'&&!busy);
assert.equal(await tabs(),count);console.log('Library and tab reuse passed')
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
