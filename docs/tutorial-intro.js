/* First-visit tutorial. Each card spans 46 frames of the same 30 fps timeline.
   The two cards share a single unbroken backdrop, then uncover the live lesson. */
((pageClock)=>{
 'use strict';
 const {setTimeout,clearTimeout}=pageClock;
 const beat=46000/30;
 const cues={tiOpen:'open',tiRead:'read',tiSeal:'seal',tiClose:'close'};
 const seats=[[0,-85,'top'],[85,0,'right'],[0,85,'bottom'],[-85,0,'left']];
 function instrument(id){
  // Keep the four scan boundaries separate so the fill advances toward the key
  // from each outside edge. The fine lines stay fixed as the masks move.
  return `<svg class="ti-art" viewBox="-640 -360 1280 720" aria-hidden="true" focusable="false">
   <defs>
    <pattern id="${id}-scan" width="5.3" height="5.3" patternTransform="rotate(-44)" patternUnits="userSpaceOnUse">
     <rect width="5.3" height="5.3" fill="#c5cbd0" opacity=".25"/>
     <path d="M1.2 0v5.3" stroke="#e9edf0" stroke-width="2.4" opacity=".77"/>
    </pattern>
    <g id="${id}-tick" fill="#a4b1b7"><path d="M165 182h7v7zM165 172h7v7zM175 182h7v7z"/></g>
   </defs>
   <g class="ti-field">
    <g class="ti-perimeter" fill="none">
     <path d="M-160-160a160 160 0 1 1 320 0a160 160 0 1 1 0 320a160 160 0 1 1-320 0a160 160 0 1 1 0-320z" stroke="#94a3ad" stroke-width="1.15" opacity=".23"/>
     <g opacity=".32">
      ${[0,90,180,270].map(a=>`<use href="#${id}-tick" transform="rotate(${a}) translate(0 -7)"/>`).join('')}
     </g>
    </g>
    ${seats.map(([x,y,edge])=>`<g transform="translate(${x} ${y})">
     <circle r="42" fill="#adbaba" fill-opacity=".023" stroke="#c0cacf" stroke-opacity=".09"/>
     <circle class="ti-cell ti-${edge}" r="42" fill="url(#${id}-scan)"/>
    </g>`).join('')}
    <g class="ti-crest">
     <path d="M-60-62h30v13h13v-13h34v13h13v-13h30V39L0 64l-60-25z" stroke="#c5d4dd" stroke-opacity=".16" stroke-width="2" fill="#9cacb6" fill-opacity=".105"/>
     <path d="M-55-40l110 76M55-40L-55 36" stroke="#040609" stroke-width="11" opacity=".46"/>
     <path d="m-52 31 52 22 52-22" fill="none" stroke="#b3bdc9" opacity=".16"/>
     <path d="M-30-22h60l12 22-12 22h-60l-12-22z" fill="#10161a" stroke="#95abb7" stroke-opacity=".24"/>
     <path d="M-5-44h10l-5 8zM-5 44h10l-5-8z" stroke="#d7e1e6" fill="none" opacity=".52"/>
     <g fill="#b5c3c8" opacity=".46">${[-1,1].map(y=>`<path d="M-19 ${y*28}h38" stroke="#adbac1" stroke-width="3" stroke-dasharray="1 3"/>`).join('')}</g>
    </g>
    <path class="ti-seal" d="M-16-30h32l18 30-18 30h-32L-34 0z" fill="#cfd6d8"/>
   </g>
  </svg>`;
 }
 function card(id,caption){
  return `<div class="ti-card ti-${id}">${instrument(id)}
   <div class="ti-track">
    <div class="ti-label"><i></i><span class="ti-title"></span><i></i></div>
    <small class="ti-sub">${caption}</small>
    <div class="ti-stroke ti-open"></div><div class="ti-stroke ti-close"></div>
   </div>
  </div>`;
 }
 let active;
 function play(name){
  if(active)return active;
  const who=Array.from(String(name||'').trim()).slice(0,16).join('')||'Operator';
  const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const root=document.createElement('div');
  root.className='ti-root'+(reduce?' ti-still':'');
  root.setAttribute('role','status');
  root.setAttribute('aria-label',`Welcome, ${who}. Tutorial.`);
  root.style.setProperty('--beat',beat+'ms');
  root.innerHTML=`<div class="ti-stage" aria-hidden="true">
   <div class="ti-light"></div>
   ${card('welcome','VERIFIED')}${card('lesson','TRAINING')}
   <div class="ti-foot"><i></i>TYPING ADVENTURE <span>TRN &nbsp; / &nbsp; 01</span></div>
  </div><div class="ti-matte ti-upper"></div><div class="ti-matte ti-lower"></div>`;
  const title=root.querySelector('.ti-welcome .ti-title');
  const player=document.createElement('bdi');
  player.textContent=who.toUpperCase();
  title.append('WELCOME, ',player);
  root.querySelector('.ti-lesson .ti-title').textContent='TUTORIAL';
  function unlock(){try{window.RPG_SFX?.unlock?.();}catch(_){}}
  function cue(e){
   if(document.hidden||!Object.hasOwn(cues,e.animationName))return;
   try{window.RPG_SFX?.tutorial?.(cues[e.animationName],!!e.target.closest('.ti-lesson'));}catch(_){}
  }
  active=new Promise(resolve=>{
   let safety,next;
   function finish(){
    clearTimeout(safety);clearTimeout(next);
    window.removeEventListener('pagehide',finish);
    window.removeEventListener('keydown',unlock,true);
    window.removeEventListener('pointerdown',unlock,true);
    root.remove();
    active=null;
    resolve();
   }
   window.addEventListener('pagehide',finish,{once:true});
   if(reduce){
    next=setTimeout(()=>root.classList.add('ti-second'),1600);
    safety=setTimeout(finish,2900);
   }else{
    unlock();
    window.addEventListener('keydown',unlock,{capture:true,once:true});
    window.addEventListener('pointerdown',unlock,{capture:true,once:true});
    root.addEventListener('animationstart',cue);
    root.addEventListener('animationend',e=>{if(e.target===root&&e.animationName==='tiHandoff')finish();});
    // Also release the lesson when a browser extension suppresses animations.
    safety=setTimeout(finish,Math.ceil(beat*2+850));
   }
   document.body.append(root);
  });
  return active;
 }
 window.RPG_TUTORIAL_INTRO={play};
})(globalThis.RPG_SCHOOL?.game||{setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a)});
