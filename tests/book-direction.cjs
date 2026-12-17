const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('public/app.js','utf8'),nodes={},values={readingDirection:'rtl'};
const c={prefs:k=>values[k],$:k=>nodes[k]??={dataset:{},classList:{add(){}}},L_app_js:{t:s=>s},pdf:null,epub:null,fileKey:'a',readingDirection:'',page:128,total:307,viewCount:1};
vm.runInNewContext(app.slice(app.indexOf('function showPageCount'),app.indexOf('function prefs')),c);
function check(expected,mode='auto'){
 c.resolveDirection();
 assert.equal(c.readingDirection,expected);
 assert.equal(nodes.readingDirection.value,mode);
 assert.equal(c.arrowStep('ArrowLeft',expected),expected==='rtl'?1:-1);
 assert.equal(c.arrowStep('ArrowRight',expected),expected==='rtl'?-1:1);
}
check('ltr');
c.epub={pageDirection:'rtl'};check('rtl');
values['direction:a']='ltr';check('ltr','ltr');
c.fileKey='b';check('rtl');
c.epub=null;c.pdf={};check('ltr');
c.pdf.pageDirection='rtl';check('rtl');
c.fileKey='a';check('ltr','ltr');
values['direction:a']='auto';check('rtl');
c.showPageCount();assert.equal(nodes.foldCurrent.textContent,'128');
c.viewCount=2;c.showPageCount();assert.equal(nodes.foldCurrent.textContent,'128–129');
c.page=307;c.showPageCount();assert.equal(nodes.foldCurrent.textContent,'307');assert.equal(nodes.foldTotal.textContent,307);
c.$('filename').textContent='Part 1. 日本語.pdf';
c.showPageCount();
assert.equal(nodes.readerBookTitle.textContent,'Part 1. 日本語');
assert.equal(nodes.readerBookTitle.title,'Part 1. 日本語');
c.$('filename').textContent='새 단어장';
c.showPageCount();
assert.equal(nodes.readerBookTitle.textContent,'새 단어장');
