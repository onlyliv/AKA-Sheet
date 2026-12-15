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
 const meta={content:'#fffdf8',setAttribute(k,v){this[k]=v}},events={};
 const listen=(key,fn)=>events[key]=fn;
 const document={addEventListener:listen,documentElement:{dataset:{}},body:{style:{getPropertyValue:()=> '#a83932'}},getElementById:id=>nodes[id],querySelector:()=>meta};
 const env={document,localStorage,addEventListener:listen};
 vm.createContext(env);
 vm.runInContext(html.match(/<script>\s*(try\{if\(localStorage[^<]+)<\/script>/)[1],env);
 const startupColor=meta.content;
 vm.runInContext(source.slice(source.indexOf('function initAppearance')),env);
 return {nodes,events,document,meta,startupColor,theme:()=>document.documentElement.dataset.appearance};
}
let ui=launch();
assert.equal(ui.theme(),'light');
ui.nodes.pcAppearance.onclick();
assert.equal(ui.theme(),'dark');
assert.equal(ui.nodes.mobileAppearance['aria-pressed'],'true');
assert.equal(ui.nodes.appearanceDark['aria-pressed'],'true');
ui=launch();assert.equal(ui.theme(),'dark');
assert.equal(ui.startupColor,'#1d211f');
assert.equal(JSON.parse(fs.readFileSync('public/manifest.json','utf8')).theme_color,ui.startupColor);
ui.meta.content='white';ui.events.pageshow();assert.equal(ui.meta.content,ui.startupColor);
ui.meta.content='white';ui.document.visibilityState='visible';ui.events.visibilitychange();
assert.equal(ui.meta.content,ui.startupColor);
ui.nodes.mobileAppearance.onclick();assert.equal(ui.meta.content,'#a83932');assert.equal(ui.theme(),'light');
ui.nodes.appearanceDark.onclick();assert.equal(ui.nodes.pcAppearance['aria-pressed'],'true');
ui.nodes.appearanceLight.onclick();assert.equal(launch().theme(),'light');
assert.match(css,/#mobilePanel-book .zoom\{grid-column:3;/);
assert.match(css,/@media\(max-width:379px\)/);
console.log('Appearance controls, startup preference and compact menu passed');
// Verify dark button overrides against the real mixed sheet palette.
require('../public/sheet-colors.js');
function luminance(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)/255)
  .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b;
}
for(const colors of [['red','green','blue'],['red','green'],['green','blue']]){
 const theme=SheetColors.theme(colors);
 const rule=css.split('html[data-appearance=dark] body[data-theme="'+theme.name+'"] button{')[1].split('}')[0];
 const bg=luminance(rule.match(/--sheet:(#\w+)/)[1]),fg=luminance(rule.match(/--sheet-ink:(#\w+)/)[1]);
 assert(bg<.15 && (fg+.05)/(bg+.05)>=4.5);
}
for(const color of ['red','green','blue']){
 const rule=css.split('html[data-appearance=dark] .sheet-colors button[data-sheet="'+color+'"]{')[1];
 assert(luminance(rule.match(/--picker-soft:(#\w+)/)[1])<.15);
}
