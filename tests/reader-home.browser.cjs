const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});try{
const p=await b.newPage({locale:"ko-KR",viewport:{width:393,height:850},serviceWorkers:'block'});p.setDefaultTimeout(4500);p.on('pageerror',e=>console.log(e.message.slice(0,130)));
await p.route('**/*',r=>{const u=new URL(r.request().url()),f='public'+(u.pathname==='/'?'/index.html':u.pathname);return u.host==='localhost'&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()})
await p.goto('http://localhost/');
assert.equal(await p.textContent('#readerBookTitle'),'');
assert.equal(await p.textContent('#filename'),'');
assert.equal(await p.locator('.bookTabList>div').count(),0);
assert.equal(await p.textContent('#openBook'),'＋ 열기');
for(const mode of ['pc','mobile']){
 await p.click('#welcomeLayout-'+mode);
 await p.waitForSelector('#welcomeLayout-'+mode+'[aria-pressed=true] svg');
 assert(await p.evaluate(()=>getComputedStyle(document.querySelector('.welcomeSwitches .layout-switch [aria-pressed=true]')).backgroundColor===getComputedStyle(document.querySelector('#openBook')).backgroundColor))
}
assert.equal(await p.textContent('.welcomeInner h1'),'Read. Write. Hide. Recall.');
assert.equal(await p.textContent('#mobileTab-notes'),'노트/참조');
assert.equal(await p.locator('.developerLink[href="https://github.com/onlyliv"]').count(),2);
assert.equal(await p.locator('.version-policy,#openDemoBook').count(),0);
await p.click('#welcomeDemo');
await p.waitForFunction(()=>fileKey==='demo:v2'&&raw&&!ReaderTabs.locked());
await p.evaluate(()=>go(2));
await p.evaluate(()=>openDemoBookTab());
assert.equal(await p.locator('.bookTabList>div').count(),1);
await p.click('.selectedTab button:last-child');await p.waitForSelector('#welcome:not([hidden])');
assert.equal(await p.textContent('#readerBookTitle'),'');
await p.click('#welcomeDemo');await p.waitForFunction(()=>page===2&&fileKey==='demo:v2'&&!busy);
console.log('Home, layout switch, demo reuse and page restore passed')
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
