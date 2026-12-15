const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const prefs={},ctx={AppSettings:{read:()=>prefs}};
for(const f of ['note-drawing','page-ink'])vm.runInNewContext(fs.readFileSync('public/'+f+'.js','utf8'),ctx);
const D=ctx.NoteDrawing;
function sample(pointerType,values){
 const s={color:'red',size:.01,points:[]};
 for(const pressure of values)D.append(s,[s.points.length/10,.2],{pressure},D.pressureGain({pointerType}));
 return s;
}
const levels=new Set();
for(let i=0;i<4096;i++){
 const s=sample('pen',[(i||.01)/4095]);
 levels.add(s.widths?.[0]??2048);
}
assert.equal(levels.size,4096);
const s=sample('pen',[.1,.5,1,0]);
assert(D.valid([s]));assert(s.widths[0]<s.widths[1]&&s.widths[1]<s.widths[2]);assert.equal(s.widths[2],s.widths[3]);
for(const widths of [[1],[-1,0,1,2],[0,1,2,4096]])assert(!D.valid([{...s,widths}]));
for(const t of ['touch','mouse'])assert(!sample(t,[.1,1]).widths);
assert(!sample('pen',[undefined,.5,0]).widths);
prefs.penPressure=false;assert(!sample('pen',[.1,1]).widths);
const radii=[],x={beginPath(){},closePath(){},moveTo(){},lineTo(){},clearRect(){},arc(a,b,r){radii.push(r)},fill(){},save(){},restore(){},rect(){},clip(){},scale(){},translate(){}};
const c={width:1000,height:800,getContext:()=>x},box={left:0,right:1000,top:0,bottom:800};
D.paint(c,[s]);ctx.PageInk.paint(c,[s],box,box);
assert(radii[0]<radii[2]);assert.deepEqual(radii.slice(0,4),radii.slice(4));
