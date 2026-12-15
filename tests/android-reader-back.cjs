const vm=require('node:vm'),assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('public/app.js','utf8');
const home={hidden:true},hint={setAttribute(){}},label={dataset:{}},nodes={bookOpenMenu:{hidden:true},dictionaryResult:{hidden:true},closeRecognition:{getClientRects:()=>[]},viewport:{},welcomeDemo:{querySelector:()=>label}};
let time=100,dialog=null,selecting=true,drawing=true;
const env={navigator:{userAgent:'Android'},matchMedia:()=>({matches:false}),
 history:{state:null,pushState(s){this.state=s},forward(){env.popstate({state:this.state})}},
 document:{querySelector:()=>dialog,createElement:()=>hint,body:{append(){}},documentElement:{classList:{add(){}}},addEventListener(){}},
 window:{addEventListener:(k,f)=>env[k]=f},performance:{now:()=>time},clearTimeout(){},setTimeout(){},$:k=>nodes[k],
 DrawingMode:{active:()=>drawing,close(){drawing=false}},Highlights:{isActive:()=>selecting,cancel(){selecting=false}}};
vm.runInNewContext(src.slice(src.indexOf('function androidReaderBack'),src.indexOf('function initWelcome')),env);
const setup=()=>env.androidReaderBack(home,x=>x,[]);
assert.equal(setup(),undefined);
env.matchMedia=()=>({matches:true});setup()();
const back=()=>env.popstate({state:null});
dialog={requestClose(){dialog=null}};back();assert.equal(dialog,null);assert(drawing);
back();assert(!drawing);assert(selecting);
back();assert(!selecting);assert(hint.hidden);
back();assert(!hint.hidden&&home.hidden);
time+=2100;back();assert(home.hidden);
time+=1500;back();assert(!home.hidden&&hint.hidden&&nodes.viewport.inert);
assert.equal(label.textContent,'이어서 읽기');
