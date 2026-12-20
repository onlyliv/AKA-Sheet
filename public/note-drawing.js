/* Pure stroke geometry; no network, OCR, SVG strings, or executable user content. */
(function(root){
 const ink={black:'#202020',red:'#c93631',green:'#257342',blue:'#245ebc'};
 function valid(strokes){return Array.isArray(strokes)&&strokes.length<=2000&&strokes.reduce((n,s)=>n+(Array.isArray(s?.points)?s.points.length:100001),0)<=100000&&strokes.every(s=>s&&Object.hasOwn(ink,s.color)&&Number.isFinite(s.size)&&s.size>=.0001&&s.size<=.2&&Array.isArray(s.points)&&s.points.length>0&&validWidths(s)&&s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1)))}
 // Store smoothed pressure as a 12-bit level (Lenovo AP501U), independent of device preferences.
 function validWidths(s){
  return s.widths===undefined||(Array.isArray(s.widths)&&s.widths.length===s.points.length&&
   s.widths.every(w=>Number.isInteger(w)&&w>=0&&w<=4095));
 }
 function pressureGain(e){
  if(e.pointerType!=='pen')return 0;
  const prefs=root.AppSettings?.read();
  return prefs?.penPressure===false?0:(prefs?.pressureSensitivity??50)/50;
 }
 function append(s,p,e,gain,normalized=true){
  const n=s.points.length;
  // Only new normalized samples. Never rewrite earlier strokes or pixel-space markers.
  s.points.push(normalized&&p.every(v=>v>=0&&v<=1)?p.map(v=>Math.round(v*1e6)/1e6):p);
  if(!gain)return;
  const last=s.widths?.[n-1]??2048;
  const level=pressureLevel(e,gain,last,n>0);
  if(!s.widths&&level!==2048)s.widths=Array(n).fill(2048);
  if(s.widths)s.widths.push(level);
 }
 function pressureLevel(e,gain,last=2048,smooth=false){
  const measured=Number.isFinite(e.pressure)&&e.pressure>0&&e.pressure<=1;
  const raw=measured?Math.max(0,Math.min(4095,(.5+(e.pressure-.5)*gain)*4095)):last;
  return Math.round(smooth?last*.45+raw*.55:raw)
 }
 function widthFactor(level){return level===2048?1:.5+level/4095}
 function inkWidth(s,i,width){return Math.max(.5,s.size*width*widthFactor(s.widths?.[i]??2048))}
 function variable(x,s,w,h){
  variablePath(x,s.points.length,i=>[s.points[i][0]*w,s.points[i][1]*h,inkWidth(s,i,w)/2])
 }
 function variablePath(x,count,sample){
  // Taper each segment between its two radii, with round caps and joins.
  x.beginPath();
  let ax,ay,ar;
  for(let i=0;i<count;i++){
   const [bx,by,br]=sample(i);
   if(i){
    const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
    if(len){
     const nx=-dy/len,ny=dx/len;
     x.moveTo(ax+nx*ar,ay+ny*ar);x.lineTo(ax-nx*ar,ay-ny*ar);
     x.lineTo(bx-nx*br,by-ny*br);x.lineTo(bx+nx*br,by+ny*br);x.closePath();
    }
   }
   x.moveTo(bx+br,by);x.arc(bx,by,br,0,2*Math.PI);
   ax=bx;ay=by;ar=br;
  }
  x.fill();
 }
 function paint(c,strokes,hide=()=>false,inverted=root.ImageReadability?.inverted){const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);x.lineCap=x.lineJoin='round';for(const s of strokes){if(hide(s.color))continue;x.strokeStyle=x.fillStyle=inverted&&s.color==='black'?'#ffffff':ink[s.color];if(s.widths){variable(x,s,c.width,c.height);continue}x.lineWidth=Math.max(.5,s.size*c.width);x.beginPath();if(s.points.length===1){x.arc(s.points[0][0]*c.width,s.points[0][1]*c.height,x.lineWidth/2,0,Math.PI*2);x.fill()}else{for(let i=0;i<s.points.length;i++){const p=s.points[i];x[i?'lineTo':'moveTo'](p[0]*c.width,p[1]*c.height)}x.stroke()}}}
 function segment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)}
 function hit(s,p,width,height){const convert=p=>[p[0]*width,p[1]*height],point=convert(p);return s.points.some((v,i)=>segment(point,convert(v),convert(s.points[Math.max(0,i-1)]))<=12+(inkWidth(s,i,width)+inkWidth(s,Math.max(0,i-1),width))/4)}
 root.NoteDrawing={valid,paint,hit,pressureGain,pressureLevel,widthFactor,append,variable,variablePath};
})(globalThis);

/* Shared finger/pen arbitration for both region notes and whole-page ink.
   Web APIs report pen events, not physical pen connection/disconnection. */
(function(root){
 let mode='auto',penSeen=false;
 const controls=new Set();
 const observe=e=>{if(e.pointerType==='pen')penSeen=true};
 for(const name of ['pointerover','pointerdown'])root.document?.addEventListener?.(name,observe,true);
 function bind(control){if(!control)return;controls.add(control);control.value=mode;control.onchange=()=>{if(!['auto','finger','pen'].includes(control.value))return;mode=control.value;for(const c of controls)c.value=mode}}
 function create({begin,move,end,panTarget,changed=()=>{},navigate}){
  const touches=new Map();let drawing=null,pan=null,multi=false;
  // Only the full-page reader opts into navigation. Keep finger positions
  // until both lift, so a pinch or one moving finger cannot turn a page.
  let gesture=null;
  function track(e){
   const f=gesture?.points.get(e.pointerId);
   if(!f)return;
   f.dx=e.clientX-f.x;f.dy=e.clientY-f.y;
   if(Math.hypot(f.dx,f.dy)>7)gesture.moved=true;
  }
  function startContact(e){
   if(!navigate||drawing&&drawing.type!=='touch'||multi||touches.size>=2){gesture=null;return}
   if(!touches.size)gesture={points:new Map(),start:Date.now(),moved:false};
   if(!gesture)return;
   if(touches.size&&gesture.moved){gesture=null;return}
   gesture.points.set(e.pointerId,{x:e.clientX,y:e.clientY,dx:0,dy:0});
  }
  function release(e,cancelled){
   if(!gesture||!touches.has(e.pointerId))return;
   if(cancelled){gesture=null;return}
   track(e);
   if(touches.size!==1)return;
   const {points,start,moved}=gesture;gesture=null;
   const fingers=[...points.values()],duration=Date.now()-start;
   if(!moved&&duration<=280)return {x:fingers.reduce((n,f)=>n+f.x,0)/fingers.length,count:fingers.length};
   if(fingers.length===2&&fingers.every(f=>Math.abs(f.dx)>=40&&Math.abs(f.dx)>Math.abs(f.dy)*1.4)&&fingers[0].dx*fingers[1].dx>0){
    return {dx:(fingers[0].dx+fingers[1].dx)/2,dy:(fingers[0].dy+fingers[1].dy)/2,duration,count:2};
   }
  }
  const consume=e=>{e.preventDefault();e.stopPropagation()};
  const center=()=>{const points=[...touches.values()].slice(0,2);return {x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length}};
  const rebase=()=>{if(!touches.size){pan=null;return}const p=center();pan={...p,target:panTarget(p.x,p.y)}};
  function finish(e,cancelled){if(!drawing)return;drawing=null;end(e,cancelled)}
  function down(e){
   observe(e);
   if(e.pointerType==='touch'){
    startContact(e);consume(e);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});e.currentTarget.setPointerCapture(e.pointerId);
    if(drawing&&drawing.type!=='touch')return; // palm during pen/mouse stroke
    if(touches.size>1){if(drawing)finish(e,true);multi=true;rebase();return}
    if(multi)return;
    if(mode==='pen'||mode==='auto'&&penSeen){rebase();return}
   }else{
    gesture=null;
    if(e.button!==0)return;
    if(drawing?.type==='touch')finish(e,true);
    if(drawing)return;
    pan=null;
   }
   if(begin(e)!==false)drawing={id:e.pointerId,type:e.pointerType};
  }
  function motion(e){
   track(e);
   if(touches.has(e.pointerId)){consume(e);touches.set(e.pointerId,{x:e.clientX,y:e.clientY})}
   if(drawing?.id===e.pointerId){move(e);return}
   if(drawing||!pan||!touches.has(e.pointerId)||multi&&touches.size<2)return;
   const p=center();if(pan.target){pan.target.scrollLeft+=pan.x-p.x;pan.target.scrollTop+=pan.y-p.y}pan.x=p.x;pan.y=p.y;changed();
  }
  function up(e,cancelled=false){
   const action=release(e,cancelled);
   const turn=action&&navigate(action);
   if(drawing?.id===e.pointerId)finish(e,cancelled||!!turn);
   if(turn)turn();
   if(touches.has(e.pointerId)){consume(e);touches.delete(e.pointerId);if(!touches.size){multi=false;pan=null}else if(multi&&touches.size<2)pan=null;else rebase()}
   else if(touches.size){multi=true;pan=null} // don't turn a resting palm into ink/pan
  }
  function reset(){gesture=null;if(drawing)finish({pointerId:drawing.id,preventDefault(){},stopPropagation(){}},true);touches.clear();pan=null;multi=false}
  return {down,move:motion,up,reset};
 }
 root.DrawingInput={bind,create};
})(globalThis);
