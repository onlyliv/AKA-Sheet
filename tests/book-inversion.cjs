const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync('public/'+name,'utf8');
const storage=new Map();
function element(){
 const classes=new Set();
 return {style:{},dataset:{},append(){},setAttribute(){},classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k)},contains:k=>classes.has(k)}};
}
function create(){
 const nodes={},getElementById=id=>nodes[id]??=element();
 const html=element(),document={documentElement:html,body:element(),head:element(),createElement:element,createElementNS:element,
 getElementById:id=>id==='aka-readability-defs'?null:getElementById(id)};
 const scope={document,structuredClone,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
 vm.createContext(scope);
 for(const name of ['settings-store.js','image-readability.js'])vm.runInContext(read(name),scope);
 const change=mode=>{html.dataset.appearance=mode;scope.ImageReadability.refreshInversion()};
 return {nodes,change,active:()=>html.classList.contains('invert-book')};
}
let app=create();
assert(app.nodes.invertBook.disabled);
app.change('dark');assert(!app.active());assert(!app.nodes.invertBook.disabled);
app.nodes.invertBook.onchange({target:{checked:true}});
assert(app.active());
app.nodes.imageSharpenMenu.onclick();assert(app.active());
assert(app.nodes.page.classList.contains('aka-reading-sharpen'));
app.change('light');assert(!app.active());assert(app.nodes.invertBook.checked);
app=create();app.change('dark');assert(app.active());
app.nodes.invertBook.onchange({target:{checked:false}});assert(!app.active());
assert(app.nodes.page.classList.contains('aka-reading-sharpen'));
assert(read('style.css').includes('url("#aka-reading-sharp") url("#aka-book-neutral")'));
assert(read('index.html').includes('id="invertBook"'));
console.log('Reader inversion preference, theme changes and sharpening passed');
