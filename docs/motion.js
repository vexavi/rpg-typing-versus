/* Typing Adventure 152 | student screen choreography. No game-state ownership. */
((pageClock)=>{
 'use strict';
 const {performance,setTimeout,clearTimeout,requestAnimationFrame}=pageClock;
 const html=document.documentElement,media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 const modes=['auto','full','lite','reduced'], key='typingAdventure.motion.v149';
 // Temporary release setting. Changing this single flag restores the FX
 // selector, previous player preferences and adaptive performance tiers.
 const fullLock=true;
 let choice=fullLock?'full':'auto',slow=false,curtain=null,watch=null,returning=false;
 if(!fullLock)try{choice=localStorage.getItem(key)||'auto';}catch{}
 if(!modes.includes(choice))choice='auto';
 const deviceLite=(navigator.deviceMemory||8)<=4||(navigator.hardwareConcurrency||8)<=4;
 const quality=()=>media?.matches?'reduced':fullLock?'full':choice==='auto'?(slow||deviceLite?'lite':'full'):choice;
 function apply(){
  html.dataset.motion=quality();
  document.querySelectorAll('[data-motion-choice]').forEach(b=>{
   if(fullLock){b.remove();return}
   const forced=!!media?.matches;
   b.textContent='FX · '+(forced?'REDUCED':choice.toUpperCase());
   b.title=forced?'Reduced motion from device settings':'Effects quality · '+quality()+' · click to change';
   b.setAttribute('aria-label',b.title);b.disabled=forced;
  });
  if(quality()==='reduced')dismiss();
  window.dispatchEvent(new Event('ta-motion-change'));
 }
 function option(parent){
  if(fullLock||!parent||parent.querySelector('[data-motion-choice]'))return;
  const b=document.createElement('button');b.type='button';b.dataset.motionChoice='';
  b.addEventListener('click',e=>{
   e.stopPropagation();choice=modes[(modes.indexOf(choice)+1)%modes.length];
   try{localStorage.setItem(key,choice);}catch{} apply();
  });
  b.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key))e.stopPropagation()});
  parent.appendChild(b);apply();
 }
 function monitor(){
  if(fullLock||choice!=='auto'||quality()!=='full'||watch!==null)return;
  let last=0,total=0,frames=0;
  function step(now){
   if(document.hidden||choice!=='auto'||quality()!=='full'){watch=null;return}
   const dt=now-last;last=now;
   if(dt>0&&dt<150){total+=dt;frames++}
   if(total>=2600){watch=null;if(frames&&total/frames>26){slow=true;apply()}return}
   watch=requestAnimationFrame(step);
  }
  watch=requestAnimationFrame(step);
 }
 function dismiss(){
  if(!curtain)return;
  clearTimeout(curtain._expire);curtain.remove();curtain=null;
 }
 // Short navigation uses a tinted scan with one leading edge. Only deployment masks
 // the full screen during the existing 250 ms squad handoff. Never hold input.
 let lastStart=-Infinity;
 function wipe(kind='enter',title='',tag=''){
  if(quality()==='reduced'||document.hidden||!document.body)return;
  const now=performance.now();
  if(curtain && kind==='enter' && (curtain.classList.contains('ta-deploy')||now-lastStart<170))return;
  if(curtain && kind==='back' && curtain.classList.contains('ta-back')&&now-lastStart<200)return;
  dismiss();lastStart=now;
  const el=document.createElement('div');curtain=el;
  el.className='ta-wipe ta-'+kind;el.setAttribute('aria-hidden','true');
  el.innerHTML='<i class="ta-field"></i><i class="ta-line"></i>';
  if(kind==='deploy'){
   el.innerHTML+='<div class="ta-lockup"><span aria-hidden="true"><i></i></span><div><small></small><strong></strong></div></div>';
   el.querySelector('strong').textContent=title||'READY';
   el.querySelector('small').textContent=tag||'DEPLOYMENT';
  }
  document.body.appendChild(el);
  el._expire=setTimeout(()=>{el.remove();if(curtain===el)curtain=null},kind==='deploy'?920:kind==='leave'?900:340);
 }
 function route(next,prev){
  if(curtain||document.hidden||next==='result'||prev==='gate'||next==='intro')return;
  if(document.querySelector('.rl,.ri,.opp-overlay,.acq,.rk'))return;
  if(next==='home'||(next==='conquest'&&prev==='squad'))back();
  else if(next!=='battle')wipe('enter');
 }
 function back(){returning=true;wipe('back')}
 function menu(el){
  if(!el)return;
  const reverse=returning;returning=false;
  el.querySelectorAll('.student-mode-card').forEach((e,i)=>{
   e.style.setProperty('--ta-i',String(Math.min(i,7)));e.style.setProperty('--ta-x',reverse?'-13px':'13px');
  });
 }
 // Commit to the first destination before a music fade, banner lookup or
 // page navigation can yield. Keep a page restored with Back interactive.
 let departure=null;
 function releaseDeparture(){
  if(!departure)return;
  clearTimeout(departure.timer);
  if(departure.body)departure.body.inert=departure.wasInert;
  const release=departure.onRelease;
  departure=null;
  release?.();
 }
 function leave(url,{wipePage=true,onRelease=null}={}){
  if(departure)return false;
  const body=document.body;
  const ticket=departure={body,onRelease,wasInert:!!body?.inert};
  if(body)body.inert=true;
  // A cancelled or failed browser navigation may never dispatch pagehide.
  ticket.timer=setTimeout(releaseDeparture,15000);
  try{sessionStorage.setItem('ta149-page',JSON.stringify([new URL(url,location.href).pathname,Date.now()]))}catch{}
  if(wipePage)wipe('leave');
  return ()=>departure===ticket;
 }
 window.addEventListener('pagehide',releaseDeparture);
 window.addEventListener('pageshow',e=>{if(e.persisted)releaseDeparture()});
 window.navigation?.addEventListener?.('navigateerror',releaseDeparture);
 function stage(label,boss){
  const bf=document.getElementById('battlefield');
  if(!bf)return;
  // The deployment title stays stable even when stage art finishes decoding.
  if(!curtain)wipe('enter');
  stagger(document.querySelectorAll('.uiRow > .panel'),12,30);
 }
 function stagger(nodes,distance=16,delay=32){
  if(quality()==='reduced')return;
  Array.from(nodes).slice(0,quality()==='lite'?5:12).forEach((e,i)=>{
   if(!e?.animate)return;
   e.animate([{opacity:0,translate:distance+'px 0'},{opacity:1,translate:'0 0'}],
    {duration:235,easing:'cubic-bezier(.18,.8,.22,1)',delay:i*delay,fill:'backwards'});
  });
 }
 function init(){
  const intro=document.getElementById('introOverlay');if(intro)option(intro);
  try{const [page,t]=JSON.parse(sessionStorage.getItem('ta149-page')||'[]');
   sessionStorage.removeItem('ta149-page');
   if(page===location.pathname&&Date.now()-t<15000)wipe('enter');
  }catch{}
  // Preserve the featured operator's existing recruitment intro.
  if(!intro&&document.querySelector('.cl-grid,.aw-main,.tutorial-battle'))wipe('enter');
 }
 media?.addEventListener?.('change',apply);
 window.addEventListener('pagehide',dismiss);
 window.addEventListener('pageshow',e=>{if(e.persisted){dismiss();back()}});
 window.RPG_MOTION=Object.freeze({fullLock,quality,option,monitor,menu,wipe,leave,back,dismiss,stage,stagger,route});
 apply();
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(globalThis.RPG_SCHOOL?.game||{performance:{now:()=>performance.now()},setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a),requestAnimationFrame:(...a)=>requestAnimationFrame(...a)});
