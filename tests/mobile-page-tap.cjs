const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function surface(){
 const handlers={};
 return {scrollLeft:0,scrollTop:0,scrollHeight:800,clientHeight:800,
  getBoundingClientRect:()=>({left:0,width:400}),closest:()=>null,
  addEventListener(type,handler,options){handlers[type]=handler;if(type==='touchend')assert.equal(options.passive,false)},
  emit(type,x,dy=0,opts={}){
   let prevented=false;
   const point={identifier:4,clientX:x,clientY:100+dy};
   handlers[type]({...point,target:this,cancelable:true,preventDefault(){prevented=true},
    touches:type==='touchend'?[]:[point],changedTouches:[point],button:0,...opts});
   return prevented;
  }};
}
const viewport=surface(),epubInput=surface(),nodes={viewport,epubInput};
let now=1000,selected=false;
const c={Date:{now:()=>now},$:id=>nodes[id],window:{getSelection:()=>({isCollapsed:true})},
 page:4,total:24,viewCount:1,scrollLock:1200,tapSuppressedUntil:1500,sequence:1,busy:false,pageNavigation:false,
 epub:null,epubSecond:null,zoom:1,readingDirection:'ltr',go(n){c.page=n},ReaderSelection:{isSelect:()=>selected}};
const src=fs.readFileSync('public/app.js','utf8');
vm.createContext(c);
vm.runInContext(fs.readFileSync('public/gestures.js','utf8')+'\n'+src.slice(src.indexOf('function turnPages('),src.indexOf('function toggleSheet(')),c);
for(const s of [viewport,epubInput]){
 c.page=4;c.readingDirection='ltr';c.viewCount=1;
 s.emit('touchstart',300);s.emit('touchmove',301,4);
 assert(s.emit('touchend',301,4));assert.equal(c.page,5);
 s.emit('mousedown',301);s.emit('click',301);assert.equal(c.page,5);
 s.emit('touchstart',80);s.emit('touchend',80);assert.equal(c.page,4);
 c.readingDirection='rtl';c.viewCount=2;
 s.emit('touchstart',80);s.emit('touchend',80);assert.equal(c.page,6);
 s.emit('touchstart',80);s.emit('touchmove',100);s.emit('touchend',80);
 s.emit('touchstart',80);s.emit('touchcancel',80);s.emit('touchend',80);
 s.emit('touchstart',80);s.emit('touchstart',80,0,{touches:[{},{}]});s.emit('touchend',80);
 s.emit('touchstart',80,0,{target:{closest:()=>true}});s.emit('touchend',80);
 selected=true;s.emit('touchstart',80);s.emit('touchend',80);selected=false;
 s.emit('touchstart',80);now+=800;s.emit('touchend',80);
 s.emit('touchstart',80);viewport.scrollTop+=15;s.emit('touchend',80);
 assert.equal(c.page,6);
 now+=800;s.emit('touchstart',80);s.emit('touchend',180);assert.equal(c.page,8);
 now+=800;s.emit('mousedown',300);s.emit('click',300);assert.equal(c.page,6);
}
console.log('Single taps, synthetic click suppression, RTL, gesture guards and mouse passed');
