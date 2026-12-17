/* v148.9 tutorial guard rails for real game screens (Mode Select, Recruitment).
 * RPG_TUTORIAL_GUIDE.show({target, kicker, title, text, button}) dims the screen except
 * the target, places a coach card beside it and BLOCKS every click / key that is not on
 * the target or the coach card. RPG_TUTORIAL_GUIDE.clear() removes everything.
 * Presentation + input filtering only: it never moves or restyles game elements.
 */
var __uiBox=e=>e?(window.RPG_UI&&window.RPG_UI.box?window.RPG_UI.box(e):e.getBoundingClientRect()):undefined,__uiW=()=>window.RPG_UI?window.RPG_UI.vw():innerWidth,__uiH=()=>window.RPG_UI?window.RPG_UI.vh():innerHeight; // v148.15 un-zoomed geometry (ui-scale.js)
((pageClock)=>{
 'use strict';
 const {setTimeout,requestAnimationFrame,cancelAnimationFrame}=pageClock;
 let cur=null;
 const BLOCKED=['pointerdown','pointerup','mousedown','mouseup','click','dblclick','auxclick','contextmenu','touchstart','touchend','submit'];
 // A target may be an element, a selector, or a function returning one element or a list.
 const targetEls=()=>{try{const t=cur?.target;let v=typeof t==='function'?t():typeof t==='string'?[...document.querySelectorAll(t)]:t;
  v=Array.isArray(v)?v:v?[v]:[];return v.filter(el=>el&&el.isConnected&&el.getClientRects().length);}catch(_){return [];}};
 const targetEl=()=>targetEls()[0]||null;
 function allowed(node){
  if(!cur||!node||!(node instanceof Node))return !cur;
  if(cur.coach.contains(node))return true;
  return cur.allowTarget&&targetEls().some(t=>t===node||t.contains(node));
 }
 function onPointer(e){
  if(!cur)return;
  if(allowed(e.target)){
   // Pressing the guided button ends this guide step (the game takes over from here).
   if(e.type==='click'&&!cur.coach.contains(e.target)&&cur.clearOnTarget){const mine=cur;setTimeout(()=>{if(cur===mine)clear();},0);}
   return;
  }
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  if(e.type==='click')pulse();
 }
 function onKey(e){
  if(!cur)return;
  if(allowed(document.activeElement)&&(e.key==='Enter'||e.key===' '))return;
  if(cur.allowKeys.includes(e.key))return; // e.g. ESC during the pause guide
  if(e.key==='Tab'){ // keep keyboard focus on the guided controls
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   const order=[cur.allowTarget?targetEl():null,...cur.coach.querySelectorAll('button')].filter(Boolean);
   if(order.length){const i=order.indexOf(document.activeElement);order[(i+1)%order.length].focus({preventScroll:true});}
   return;
  }
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
 }
 function pulse(){if(!cur)return;cur.coach.animate?.([{transform:'translateX(0)'},{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'translateX(0)'}],{duration:260});}
 // v148.44 optional chibi (opts.chibi = image URL) beside the coach card, pointing at it.
 // Its pointer tip sits at (TIP_X, TIP_Y) of the picture; it stands on the side away from the target.
 const TIP_X=.94,TIP_Y=.35;
 function placeChibi(avoid){
  const img=cur&&cur.chibi;if(!img)return;
  const vw=__uiW(),vh=__uiH(),c=cur.coach,cl=parseFloat(c.style.left)||0,ct=parseFloat(c.style.top)||0,cw=c.offsetWidth,ch=c.offsetHeight;
  const h=Math.round(Math.max(110,Math.min(190,vh*.3))),w=Math.round(h*1.05);
  const ty=ct+Math.min(ch*.55,60)-h*TIP_Y; // tip a little below the top of the card
  const fitsL=cl-w*TIP_X+6>=4,fitsR=cl+cw+w*TIP_X-6<=vw-4;
  let side=avoid==='left'?(fitsR?'right':null):avoid==='right'?(fitsL?'left':null):(fitsL?'left':fitsR?'right':null);
  if(!side){img.hidden=true;return;}
  img.hidden=false;img.style.width=w+'px';img.style.height=h+'px';
  img.style.top=Math.max(4,Math.min(vh-h-4,ty))+'px';
  img.style.left=(side==='left'?cl-w*TIP_X+6:cl+cw-w*(1-TIP_X)-6)+'px';
  img.classList.toggle('is-flip',side==='right');
 }
 function place(){
  if(!cur)return;
  const {veil,coach,arrow}=cur,ctx=veil.getContext('2d'),vw=Math.ceil(__uiW()),vh=Math.ceil(__uiH());
  // Read geometry once. Resting guides use the same bitmap until a target moves.
  const els=targetEls(),boxes=els.map(__uiBox),cw=coach.offsetWidth,ch=coach.offsetHeight;
  const layout=[vw,vh,cw,ch,...boxes.flatMap(q=>[q.left,q.top,q.right,q.bottom].map(Math.round))].join(',');
  if(cur.layout===layout)return;
  cur.layout=layout;
  if(veil.width!==vw||veil.height!==vh){veil.width=vw;veil.height=vh;}
  ctx.clearRect(0,0,vw,vh);
  if(cur.dim){ctx.fillStyle='rgba(4,6,12,.72)';ctx.fillRect(0,0,vw,vh);}
  if(!els.length){
   coach.style.left=Math.max(12,(vw-coach.offsetWidth)/2)+'px';coach.style.top=Math.max(12,(vh-coach.offsetHeight)/2)+'px';arrow.hidden=true;placeChibi(null);return;
  }
  const pad=6;let r={left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
  ctx.strokeStyle='#fff200';ctx.lineWidth=4;
  for(const q of boxes){
   const x=Math.max(0,q.left-pad),y=Math.max(0,q.top-pad),w=Math.min(vw,q.right+pad)-x,h=Math.min(vh,q.bottom+pad)-y;
   ctx.clearRect(x,y,w,h);ctx.strokeRect(x+2,y+2,w-4,h-4);
   r={left:Math.min(r.left,q.left),top:Math.min(r.top,q.top),right:Math.max(r.right,q.right),bottom:Math.max(r.bottom,q.bottom)};
  }
  r.width=r.right-r.left;r.height=r.bottom-r.top;
  const S=ARROW,gap=S+14;
  let left,top,dir;
  if(opts_park(r,vw,vh)){left=12;top=vh-ch-12;coach.style.left=left+'px';coach.style.top=top+'px';
   // v148.86 parked card: the arrow still points at the first target (from above, or below if no room)
   const f=boxes[0],down=f.top-S-6>=0;
   pointArrow(arrow,down?'down':'up',f.left+f.width/2-S/2,down?f.top-S-6:f.bottom+6);placeChibi('left');return;}
  if(r.right+gap+cw+12<=vw){left=r.right+gap;top=r.top+r.height/2-ch/2;dir='left';}
  else if(r.left-gap-cw>=12){left=r.left-gap-cw;top=r.top+r.height/2-ch/2;dir='right';}
  else if(r.bottom+gap+ch+12<=vh){left=r.left+r.width/2-cw/2;top=r.bottom+gap;dir='up';}
  else{left=r.left+r.width/2-cw/2;top=r.top-gap-ch;dir='down';}
  left=Math.max(12,Math.min(vw-cw-12,left));top=Math.max(12,Math.min(vh-ch-12,top));
  coach.style.left=left+'px';coach.style.top=top+'px';
  // v148.86 big animated arrow, tip on the target (dir = where it points)
  const ax=dir==='left'?r.right+6:dir==='right'?r.left-S-6:r.left+r.width/2-S/2;
  const ay=dir==='up'?r.bottom+6:dir==='down'?r.top-S-6:r.top+r.height/2-S/2;
  pointArrow(arrow,dir,ax,ay);
  placeChibi(dir==='left'?'left':dir==='right'?'right':null);
 }
 const opts_park=(r,vw,vh)=>cur.park===true;
 // v148.86 one big yellow arrow (SVG) that bobs toward what it points at
 const ARROW=88;
 const ARROW_SVG='<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 60 34H43v26H21V34H4z"/></svg>';
 function pointArrow(el,dir,x,y){
  if(!el.firstChild)el.innerHTML=ARROW_SVG;
  el.hidden=false;el.dataset.dir=dir;el.style.width=el.style.height=ARROW+'px';
  el.style.left=Math.round(x)+'px';el.style.top=Math.round(y)+'px';
 }
 /** A standalone arrow for other guides: pointer(target, {dir}) → {remove}. dir 'auto' picks above / below / beside. */
 function pointer(target,o={}){
  const el=document.createElement('div');el.className='rpg-guide-arrow is-free';el.setAttribute('aria-hidden','true');document.body.append(el);
  let raf=0,last=0,gone=false;
  const tick=ts=>{raf=0;if(gone)return;if(ts-last>=100){last=ts;
    const t=typeof target==='function'?target():typeof target==='string'?document.querySelector(target):target;
    if(!t||!t.isConnected||!t.getClientRects().length){el.hidden=true;}
    else{const r=__uiBox(t),S=ARROW,vw=__uiW(),vh=__uiH();let d=o.dir||'auto';
     if(d==='auto')d=r.top-S-6>=0?'down':r.bottom+S+6<=vh?'up':r.left-S-6>=0?'right':'left';
     const x=d==='left'?r.right+6:d==='right'?r.left-S-6:r.left+r.width/2-S/2,y=d==='up'?r.bottom+6:d==='down'?r.top-S-6:r.top+r.height/2-S/2;
     pointArrow(el,d,Math.max(0,Math.min(vw-S,x)),Math.max(0,Math.min(vh-S,y)));}}
   raf=requestAnimationFrame(tick);};
  raf=requestAnimationFrame(tick);
  return {remove(){gone=true;if(raf)cancelAnimationFrame(raf);el.remove();}};
 }
 let raf=0,last=0;
 function loop(ts){raf=0;if(!cur)return;if(ts-last>=110){last=ts;place();}raf=requestAnimationFrame(loop);}
 function clear(){
  if(!cur)return;
  for(const type of BLOCKED)window.removeEventListener(type,onPointer,true);
  window.removeEventListener('keydown',onKey,true);
  cur.veil.remove();cur.coach.remove();cur.arrow.remove();cur.chibi?.remove();
  if(raf)cancelAnimationFrame(raf);raf=0;cur=null;
  document.documentElement.classList.remove('rpg-guide-on');
 }
 function show(opts={}){
  clear();
  const veil=document.createElement('canvas');veil.className='rpg-guide-veil';veil.setAttribute('aria-hidden','true');
  const coach=document.createElement('section');coach.className='rpg-guide-coach';coach.setAttribute('role','note');coach.setAttribute('aria-live','polite');
  const kicker=document.createElement('span');kicker.className='rpg-guide-kicker';kicker.textContent=opts.kicker||'TUTORIAL';
  const h=document.createElement('h3');h.textContent=opts.title||'';
  const p=document.createElement('p');p.textContent=opts.text||'';
  coach.append(kicker);if(opts.title)coach.append(h);coach.append(p);
  if(opts.button){const b=document.createElement('button');b.type='button';b.textContent=opts.button.label;b.addEventListener('click',e=>{e.stopPropagation();opts.button.onClick?.();});coach.append(b);}
  const arrow=document.createElement('div');arrow.className='rpg-guide-arrow';arrow.setAttribute('aria-hidden','true');arrow.hidden=true;
  let chibi=null;
  if(opts.chibi){chibi=document.createElement('img');chibi.className='rpg-guide-chibi';chibi.alt='';chibi.setAttribute('aria-hidden','true');chibi.decoding='async';chibi.draggable=false;chibi.hidden=true;chibi.src=opts.chibi;}
  document.body.append(veil,coach,arrow);if(chibi)document.body.append(chibi);
  cur={chibi,park:opts.park===true,veil,coach,arrow,target:opts.target||null,allowKeys:opts.allowKeys||[],clearOnTarget:opts.clearOnTarget!==false,allowTarget:opts.allowTarget!==false&&!!opts.target,dim:opts.dim!==false};
  for(const type of BLOCKED)window.addEventListener(type,onPointer,true);
  window.addEventListener('keydown',onKey,true);
  document.documentElement.classList.add('rpg-guide-on');
  place();raf=requestAnimationFrame(loop);
  const focusTarget=()=>{if(cur?.coach!==coach)return;const t=cur.allowTarget?targetEl():null;(t||coach.querySelector('button'))?.focus?.({preventScroll:true});};
  focusTarget();setTimeout(focusTarget,120);
  return {clear,update:(o)=>{if(o.text!=null)p.textContent=o.text;place();}};
 }
 addEventListener('resize',()=>{if(cur)place();},{passive:true});
 // After the first-time tutorial, a short follow-up guide (Normal Mode) runs once.
 const PKEY=id=>'rpgGuidesPending:'+String(id||'');
 function pending(id){try{const v=JSON.parse(localStorage.getItem(PKEY(id))||'[]');return Array.isArray(v)?v:[];}catch(_){return [];}}
 function setPending(id,list){try{if(list.length)localStorage.setItem(PKEY(id),JSON.stringify(list));else localStorage.removeItem(PKEY(id));}catch(_){}}
 function done(id,kind,cardCode){
  setPending(id,pending(id).filter(k=>k!==kind));
  // Also remember it on the account (one small save; ignored if the rules are older).
  try{if(cardCode&&window.RPG_V66?.call)window.RPG_V66.call('/api/tutorial/squad',{card_code:cardCode,guide:kind+'Guide'}).catch(()=>{});}catch(_){}
 }
 window.RPG_TUTORIAL_GUIDE={show,clear,active:()=>!!cur,pending,setPending,done,pointer};
})(globalThis.RPG_SCHOOL?.game||{setTimeout:(...a)=>setTimeout(...a),requestAnimationFrame:(...a)=>requestAnimationFrame(...a),cancelAnimationFrame:(...a)=>cancelAnimationFrame(...a)});
