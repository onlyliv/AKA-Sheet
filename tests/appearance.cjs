const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('public/index.html','utf8'),css=fs.readFileSync('public/style.css','utf8');
const source=fs.readFileSync('public/app-layout.js','utf8');
const values=new Map(),localStorage={setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)};
function launch(){
 const nodes={};
 for(const id of ['pcAppearance','mobileAppearance','appearanceLight','appearanceDark']){
  assert.equal(html.split('id="'+id+'"').length,2);
  nodes[id]={setAttribute(k,v){this[k]=v},querySelector(){return this}};
 }
 const document={documentElement:{dataset:{}},body:{style:{getPropertyValue:()=> '#a83932'}},getElementById:id=>nodes[id],querySelector:()=>null};
 const env={document,localStorage};
 vm.createContext(env);
 vm.runInContext(html.match(/<script>(try\{if\(localStorage[^<]+)<\/script>/)[1],env);
 vm.runInContext(source.slice(source.indexOf('function initAppearance')),env);
 return {nodes,theme:()=>document.documentElement.dataset.appearance};
}
let ui=launch();
assert.equal(ui.theme(),'light');
ui.nodes.pcAppearance.onclick();
assert.equal(ui.theme(),'dark');
assert.equal(ui.nodes.mobileAppearance['aria-pressed'],'true');
assert.equal(ui.nodes.appearanceDark['aria-pressed'],'true');
ui=launch();assert.equal(ui.theme(),'dark');
ui.nodes.mobileAppearance.onclick();assert.equal(ui.theme(),'light');
ui.nodes.appearanceDark.onclick();assert.equal(ui.nodes.pcAppearance['aria-pressed'],'true');
ui.nodes.appearanceLight.onclick();assert.equal(launch().theme(),'light');
assert.match(css,/#mobilePanel-book .zoom\{grid-column:3;/);
assert.match(css,/@media\(max-width:379px\)/);
console.log('Appearance controls, startup preference and compact menu passed');
