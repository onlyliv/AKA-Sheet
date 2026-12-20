const vm=require('node:vm'),assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('public/app.js','utf8');
const home={hidden:true},hint={setAttribute(){}},label={dataset:{}},nodes={readerHome:{},bookOpenMenu:{hidden:true},dictionaryResult:{hidden:true},closeRecognition:{getClientRects:()=>[]},viewport:{},welcomeDemo:{querySelector:()=>label}};
let time=100,dialog=null,selecting=true,drawing=true;
const env={navigator:{userAgent:'Android'},matchMedia:()=>({matches:false}),
 history:{state:null,pushState(s){this.state=s},back(){this.state=null;env.popstate({state:null})},forward(){env.popstate({state:this.state})}},
 document:{querySelector:()=>dialog,createElement:()=>hint,body:{append(){}},documentElement:{classList:{add(){}}},addEventListener(){}},
 window:{addEventListener:(k,f)=>env[k]=f},performance:{now:()=>time},clearTimeout(){},setTimeout(){},$:k=>nodes[k],
 DrawingMode:{active:()=>drawing,close(){drawing=false}},Highlights:{isActive:()=>selecting,cancel(){selecting=false}}};
vm.runInNewContext(src.slice(src.indexOf('function androidReaderBack'),src.indexOf('function initWelcome')),env);
const setup=()=>env.androidReaderBack(home,x=>x,[]);
assert.equal(setup(),undefined);
let watcher;
env.CloseWatcher=class{constructor(){watcher=this}};
env.matchMedia=()=>({matches:true});home.hidden=false;const arm=setup();
drawing=selecting=false;
for(let i=0;i<5;i++){const current=watcher;current.onclose();assert.notEqual(current,watcher)}
env.pointerup();assert(env.history.state.akaReaderBack);
home.hidden=true;drawing=selecting=true;arm();
const back=()=>env.popstate({state:null});
dialog={requestClose(){dialog=null}};back();assert.equal(dialog,null);assert(drawing);
back();assert(!drawing);assert(selecting);
back();assert(!selecting);
for(let i=0;i<10;i++){back();assert(home.hidden);assert(env.history.state.akaReaderBack)}
nodes.readerHome.onclick({preventDefault(){}});
assert(!home.hidden&&nodes.readerHome.hidden&&nodes.viewport.inert);
assert.equal(label.textContent,'이어서 읽기');
assert(env.history.state.akaReaderBack);env.history.back();assert(env.history.state.akaReaderBack);
env.ReaderTabs={notebook:{}};home.hidden=true;env.history.back();assert(env.history.state.akaReaderBack);
arm();home.hidden=true;back();assert(home.hidden&&!nodes.readerHome.hidden);
