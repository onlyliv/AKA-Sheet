const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const root={ImageReadability:{inverted:false}};
for(const name of ['note-drawing','page-ink'])vm.runInNewContext(fs.readFileSync('public/'+name+'.js','utf8'),root);
const colors=[];
const ctx=new Proxy({fill(){colors.push(this.fillStyle)}},{get:(x,k)=>x[k]||(()=>{})});
const canvas={width:100,height:100,getContext:()=>ctx},box={left:0,top:0,right:100,bottom:100};
const strokes=['black','red','green','blue'].map(color=>Object.freeze({color,size:.1,points:[[.5,.5]]}));
for(const inverted of [false,true,false]){
 root.ImageReadability.inverted=inverted;
 const expected=[inverted?'#ffffff':'#202020','#c93631','#257342','#245ebc'];
 root.NoteDrawing.paint(canvas,strokes);
 assert.deepEqual(colors.splice(0),expected);
 root.PageInk.paint(canvas,strokes,box,box);
 assert.deepEqual(colors.splice(0),expected);
}
