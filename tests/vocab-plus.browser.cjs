const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});try{
const p=await b.newPage({viewport:{width:393,height:850},serviceWorkers:'block'});p.setDefaultTimeout(4500);p.on('pageerror',e=>console.log(e.message.slice(0,130)));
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
const frame=p.frameLocator('.epub-frame:not([hidden])');
assert.equal(await frame.locator('rt').first().textContent(),'しゅっぱつ');
assert(await p.isVisible('#vocabBookOrder'));assert(await p.isVisible('#vMix'));await p.click('#vAdd');const fields=frame.locator('.vGrid textarea');
await fields.nth(1).fill('水');await fields.nth(2).fill('물');await fields.nth(3).fill('water');
await frame.locator('.vLine button').last().click();
await p.waitForFunction(()=>epub.model.rows.length===2);
assert((await frame.locator('main').textContent()).includes('water'));
const edit=await frame.locator('[data-tools] button').first().boundingBox();await p.mouse.click(edit.x+10,edit.y+10);
await fields.nth(3).fill('departure');await frame.locator('.vLine button').last().click();
await p.waitForFunction(()=>epub.model.entryMap.get('legacy').expressions?.en?.text==='departure');
await p.click('#vMix');await p.waitForFunction(()=>epub.model.config.shuffle>0);
await p.selectOption('#vocabBookFormat','single');await p.waitForFunction(()=>epub.model.config.format==='single');
assert.equal(await frame.locator('.vRow small').count(),0);
await p.click('#vocabReaderManage');
const upload=async buffer=>{
 const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.click('#vImport')]);
 await chooser.setFiles({name:'words.csv',mimeType:'text/csv',buffer});
 await p.click('.vCsv .vLine button:last-child');await p.waitForSelector('.vCsv',{state:'detached'});
};
await upload(Buffer.from('ja,ko,en,en.example\n空,하늘,sky,"blue, sky"\n空,하늘,sky,"blue, sky"'));
const csv=await p.evaluate(async()=>VocabularyExport.csv(await VocabularyStore.entries('default')));
await upload(Buffer.from(csv));
const result=await p.evaluate(async()=>{
 const s=VocabularyStore,b=(await s.books())[0];await s.saveBook({...b,display:{...b.display,show:['ko']}},true);
 const core=UserDataCore,raw=await core.snapshot(),backup=await core.decode(await core.encode(raw));
 return [backup.data.entries.length,backup.data.entries.find(e=>e.word==='空').expressions.en.example,backup.data.notebooks[0].display.show]
});
assert.deepStrictEqual(result,[3,'blue, sky',['ko']]);console.log('vocab ok');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
