const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const listeners={},c={document:{addEventListener:(k,f)=>listeners[k]=f}};vm.createContext(c);vm.runInContext(fs.readFileSync('public/note-drawing.js','utf8'),c);
const selector={value:''};c.DrawingInput.bind(selector);
const events=[],target={scrollTop:100,scrollLeft:20};
const input=c.DrawingInput.create({begin:e=>{events.push(['begin',e.pointerId]);return true},move:e=>events.push(['move',e.pointerId]),end:(e,cancel)=>events.push(['end',cancel]),panTarget:()=>target});
const p=(id,x,y,type='touch')=>({pointerId:id,clientX:x,clientY:y,pointerType:type,button:0,preventDefault(){},stopPropagation(){},currentTarget:{setPointerCapture(){}}});
input.down(p(1,100,100));input.move(p(1,110,130));input.up(p(1,120,140));assert.deepEqual(events,[['begin',1],['move',1],['end',false]]);assert.equal(target.scrollTop,100,'finger ink does not pan');events.length=0;
input.down(p(1,100,100));input.move(p(1,120,120));input.down(p(2,200,100));assert.deepEqual(events.at(-1),['end',true],'second finger rolls back draft ink');input.move(p(1,120,80));input.move(p(2,200,60));assert.equal(target.scrollTop,140,'two fingers pan by centroid');const length=events.length;input.up(p(2,200,60));const top=target.scrollTop;input.move(p(1,140,50));assert.equal(target.scrollTop,top,'remaining finger cannot continue panning');input.up(p(1,140,50));assert.equal(events.length,length,'remaining finger cannot create ink');
input.down(p(3,100,100));input.up(p(3,100,100));assert.deepEqual(events.at(-1),['end',false],'next fresh contact can draw');
listeners.pointerover(p(4,100,100,'pen'));events.length=0;input.down(p(5,100,100));input.move(p(5,100,80));input.up(p(5,100,80));assert.equal(events.length,0,'pen detection switches fingers to pan');assert.equal(target.scrollTop,top+20);
input.down(p(6,100,100,'pen'));input.down(p(7,110,110));const during=target.scrollTop;input.move(p(7,120,80));assert.equal(target.scrollTop,during,'palm cannot pan while pen writes');input.up(p(6,100,110,'pen'));input.move(p(7,120,50));assert.equal(target.scrollTop,during,'resting palm remains blocked after pen lift');input.up(p(7,120,50));
selector.value='finger';selector.onchange();events.length=0;input.down(p(8,100,100));input.up(p(8,100,100));assert.deepEqual(events,[['begin',8],['end',false]],'finger override works after disconnecting pen');
input.down(p(9,100,100));input.up(p(9,100,100),true);assert.deepEqual(events.at(-1),['end',true]);input.down(p(10,100,100));input.reset();assert.deepEqual(events.at(-1),['end',true]);input.down(p(11,100,100));input.up(p(11,100,100));assert.deepEqual(events.at(-1),['end',false],'reset clears contacts');
console.log('finger ink, two-finger rollback/pan, remaining-contact suppression, pen/palm, manual finger override and cancellation passed');

// Navigation runs after the tentative ink has been rolled back.
const turns=[];
const nav=c.DrawingInput.create({
 begin(){events.push('ink')},move(){},end(e,cancel){events.push(cancel?'rollback':'save')},
 panTarget:()=>target,navigate:action=>()=>{turns.push(action);events.push('turn')}
});
nav.down(p(1,160,110));nav.up(p(1,161,111));
assert.deepEqual(events.slice(-3),['ink','rollback','turn']);
nav.down(p(1,160,110));nav.move(p(1,200,110));nav.up(p(1,160,110));
assert.equal(events.at(-1),'save','returning to the start of a stroke is not a tap');
function pair(a,b,y=0){
 nav.down(p(1,160,110));nav.down(p(2,240,110));
 nav.move(p(1,160+a,110+y));nav.move(p(2,240+b,110+y));
 nav.up(p(1,160+a,110+y));nav.up(p(2,240+b,110+y));
}
pair(0,0);assert.equal(turns.at(-1).x,200);
pair(-90,-80);assert.equal(turns.at(-1).dx,-85);
pair(-90,90);pair(0,0,90);pair(100,0);
nav.down(p(1,160,110));nav.up(p(1,160,110),true);
nav.down(p(4,150,100,'pen'));nav.down(p(5,120,100));nav.up(p(4,150,100,'pen'));nav.up(p(5,120,100));
assert.equal(turns.length,3,'pinch, vertical pan, stationary contact, cancel and palm do not turn pages');
