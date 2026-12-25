/* v212 Hard mode (Territories 4-6): one switch between the battle engine and the regions.
 * The engine talks to RPG_HARD only; it passes each call to the region whose stage is being played.
 * A region may leave out any function it does not need.
 * RPG_REGION_KIT holds the small animation helpers the regions' picture files share.
 */
(function(root){
 'use strict';
 const regions=()=>[root.RPG_BELLADONNA,root.RPG_AETERNUM,root.RPG_LUNACORTE].filter(Boolean);
 let now=null;
 const find=()=>{now=regions().find(r=>r.active())||null;return now;};
 const pass=(name,fallback)=>(...a)=>{const r=now;if(!r||!r.active())return fallback;const v=typeof r[name]==='function'?r[name](...a):undefined;return v===undefined?fallback:v;};
 root.RPG_HARD=Object.freeze({
  start(...a){for(const r of regions())r.start(...a);find();},
  reset(){for(const r of regions())r.reset();now=null;},
  active:()=>!!(now&&now.active()),region:()=>now,
  markSpawn:pass('markSpawn'),land:pass('land',0),removed:pass('removed'),clear:pass('clear',null),reveal:pass('reveal',false),covered:pass('covered',false),
  sealed:pass('sealed',false),sealedHit:pass('sealedHit',''),altMatch:pass('altMatch',null),nearMiss:pass('nearMiss',null),
  frame:pass('frame'),event:pass('event',false),submit:pass('submit',false),busy:pass('busy',false),
  floorHp:pass('floorHp',0),reached:pass('reached'),fallMult:pass('fallMult',1),spawnMult:pass('spawnMult',1),neutralize:pass('neutralize'),hold:pass('hold')
 });

 // ---- pictures: helpers bound to one lane ----
 const doc=root.document;
 root.RPG_REGION_KIT=function(layerClass,max=44){
  let lane=null,layer=null;
  const quality=()=>root.RPG_MOTION?.quality?.()||'full';
  const still=()=>quality()==='reduced'||!!root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const lite=()=>quality()==='lite';
  const rnd=(a,b)=>a+Math.random()*(b-a);
  const el=(cls,parent,html='')=>{const e=doc.createElement('i');e.className=cls;e.setAttribute('aria-hidden','true');if(html)e.innerHTML=html;parent?.appendChild(e);return e;};
  const ready=()=>{if(!lane?.isConnected)return false;if(!layer?.isConnected)layer=el(layerClass,lane);return !doc.hidden;};
  const room=n=>ready()&&layer.childElementCount+n<=(lite()?max/2:max);
  // Position inside the lane, whatever the page zoom is.
  const at=w=>{const a=w.getBoundingClientRect(),b=lane.getBoundingClientRect(),k=b.width?lane.offsetWidth/b.width:1;return {x:(a.left-b.left)*k,y:(a.top-b.top)*k,w:a.width*k,h:a.height*k};};
  const move=(x,y,r=0,s=1)=>`translate(-50%,-50%) translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${r.toFixed(0)}deg) scale(${s})`;
  function fly(cls,x,y,frames,ms,o={}){
   const e=el(cls,layer,o.html||'');e.style.left=x+'px';e.style.top=y+'px';if(o.style)Object.assign(e.style,o.style);
   const done=()=>e.remove();if(!e.animate){setTimeout(done,ms);return e;}
   const a=e.animate(frames,{duration:ms,delay:o.delay||0,easing:o.ease||'cubic-bezier(.15,.7,.3,1)',fill:'both'});a.onfinish=a.oncancel=done;return e;
  }
  // Puts a centrepiece in the free space between the Japanese and the English; hides it when a long phrase needs the room.
  function place(w,m){
   const text=w.querySelector('.prompt')?.firstChild,a=w.querySelector('.answer');if(!text||!a||!doc.createRange)return;
   const range=doc.createRange();range.selectNodeContents(text);const p=range.getBoundingClientRect(),q=a.getBoundingClientRect(),b=w.getBoundingClientRect(),c=m.getBoundingClientRect();
   if(!(b.width>0))return;const free=q.left-p.right;m.style.left=((p.right+q.left)/2-b.left)/b.width*100+'%';if(free<c.width+12)m.classList.add('is-none');
  }
  return {still,lite,rnd,el,ready,room,at,move,fly,place,lane:()=>lane,use:l=>{lane=l;},layer:()=>layer,drop(){layer?.remove();layer=null;lane=null;}};
 };
})(typeof window!=='undefined'?window:globalThis);
