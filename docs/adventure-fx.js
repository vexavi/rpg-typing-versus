
/* Adventure presentation. The engine owns the run, input and battle clock. */
((pageClock)=>{
 'use strict';
 const {setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame,cancelAnimationFrame}=pageClock;
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches||window.RPG_MOTION?.quality?.()==='reduced';
 const cue=(name,i=0)=>{try{if(!document.hidden)window.RPG_SFX?.adventure?.(name,i);}catch(_){}};
 const text=(node,selector,value)=>{node.querySelector(selector).textContent=String(value??'');};
 const number=n=>String(Math.max(1,Math.trunc(Number(n)||1))).padStart(2,'0');
 const aperture=`<svg class="av-iris" viewBox="-110 -110 220 220" aria-hidden="true">
  ${Array.from({length:6},(_,i)=>`<g transform="rotate(${i*60})"><path d="M-66 -39 L-40 -84 H36 L15 -48 H-25 L-42 -19Z"/><path d="M-40 -84 H36 L15 -48Z"/></g>`).join('')}
 </svg>`;
 const wings=[-1,1].map(d=>`<div class="av-wing" style="--dir:${d}">
  <i class="av-orbit"></i><i class="av-inner"></i>
  <div class="av-rail"><i class="av-stroke"></i><i class="av-head"><b>0%</b></i></div>
 </div>`).join('');
 let veil=null,playing=null,waiting=null;
 // Cover the change from squad / stage select to decoded battle art. The
 // existing loader, with real network progress, can still draw over this.
 function prepare(label){
  if(veil)return;
  const el=veil=document.createElement('div');
  el.className='av-prep';
  el.setAttribute('role','status');
  el.innerHTML=aperture+'<div><b></b><i></i></div>';
  text(el,'b',label||'Adventure');
  document.body.append(el);
  cue('arm');
 }
 function uncover(immediate=false){
  const el=veil;
  if(!el)return;
  veil=null;
  if(immediate||reduced()){el.remove();return;}
  el.classList.add('av-away');
  setTimeout(()=>el.remove(),325);
 }
 // Stay responsive during slow final saves without obscuring the last attack.
 function pendingReport(reveal,alive){
  waiting?.();
  let closed=false,timer=null,badge=null;
  function close(){
   closed=true;clearTimeout(timer);badge?.remove();
   if(waiting===close)waiting=null;
  }
  waiting=close;
  Promise.resolve(reveal).then(ok=>{
   if(!ok||closed)return;
   timer=setTimeout(()=>{
    if(closed||!alive())return;
    badge=document.createElement('div');
    badge.className='av-saving';
    badge.setAttribute('role','status');
    badge.textContent='Preparing results';
    document.body.append(badge);
   },470);
  },close);
  return close;
 }
 function cancel(){uncover(true);playing?.(false);waiting?.();}
 function countdown({level=1,territory='',emblem='',seconds=4,alive=()=>true,note=''}={}){
  cancel();
  window.RPG_MOTION?.dismiss?.();
  return new Promise(resolve=>{
   const duration=Math.max(1,Math.min(12,Number(seconds)||4))*1000;
   const still=reduced(),root=document.createElement('div');
   root.className='av-start'+(still?' av-still':'');
   root.setAttribute('role','status');
   root.setAttribute('aria-label',`${territory} · Level ${level}. Battle starts in ${seconds} seconds. ${note}`);
   root.innerHTML=`<div class="av-vault" aria-hidden="true">
    <div class="av-optics">${aperture}${wings}
     <div class="av-title"><i class="av-mark"></i><strong></strong></div>
     <div class="av-clock"><b></b><i></i></div>
     <div class="av-caption"><span></span><small></small></div>
    </div></div><i class="av-join"></i>`;
   if(emblem){
    const img=document.createElement('img');
    img.alt='';img.onerror=()=>img.remove();
    img.src=window.RPG_MEDIA?.url?.(emblem)||emblem;
    root.querySelector('.av-mark').append(img);
   }
   text(root,'strong',`Level ${number(level)}`);
   text(root,'.av-caption span',territory||'');
   text(root,'small',note.replace(/^🔥\s*/u,''));
   const strokes=root.querySelectorAll('.av-stroke'),heads=root.querySelectorAll('.av-head');
   const digits=root.querySelectorAll('.av-head b'),clock=root.querySelector('.av-clock b');
   const vault=root.querySelector('.av-vault'),join=root.querySelector('.av-join');
   let last=null,elapsed=0,previous=-1,second=-1,phase=0,raf=0,done=false;
   function finish(ok){
    if(done)return;
    done=true;
    cancelAnimationFrame(raf);clearInterval(watch);
    document.removeEventListener('visibilitychange',visibility);
    root.remove();
    if(playing===finish)playing=null;
    resolve(ok);
   }
   function valid(){try{return !!alive();}catch(_){return false;}}
   function visibility(){last=null;}
   function frame(now){
    if(!valid())return finish(false);
    if(!document.hidden){
     if(last!==null)elapsed+=Math.max(0,now-last);
     last=now;
     const progress=Math.min(1,Math.max(0,(elapsed/duration-.108)/.799));
     const pct=Math.floor(progress*100),left=Math.max(1,Math.ceil((duration-elapsed)/1000));
     if(phase===0){cue('scan');phase=1;}
     if(phase===1&&progress>0){cue('link');phase=2;}
     if(second!==left){
      clock.textContent=String(left).padStart(2,'0');
      if(second!==-1&&elapsed<duration*.91)cue('pulse',left);
      second=left;
     }
     if(previous!==pct){
      for(const n of digits)n.textContent=pct+'%';
      digits[1].style.opacity=!still&&pct>94?'0':'1';
      previous=pct;
     }
     for(let i=0;i<2;i++){
      strokes[i].style.transform=`scaleX(${progress})`;
      if(!still)heads[i].style.transform=`translateX(${(progress*100).toFixed(3)}%)`;
     }
     if(phase===2&&progress===1){
      root.classList.add('av-locked');phase=3;cue('lock');
     }
     if(elapsed>=duration*.958){
      const t=Math.min(1,Math.max(0,(elapsed/duration-.958)/.062));
      vault.style.opacity=String(1-t*t);
      if(!still){
       join.style.opacity=String(Math.sin(t*Math.PI));
       join.style.transform=`scaleX(${1-t*t})`;
      }
     }
     if(elapsed>=duration*1.02){
      const out=Math.min(1,(elapsed-duration*1.02)/(still?100:260));
      root.style.opacity=String(1-out*out*(3-2*out));
      if(out>=1)return finish(valid());
     }
    }
    raf=requestAnimationFrame(frame);
   }
   const watch=setInterval(()=>{if(!valid())finish(false);},100);
   document.addEventListener('visibilitychange',visibility);
   playing=finish;
   document.body.append(root);
   raf=requestAnimationFrame(frame);
  });
 }
 function closeReport(button,proceed){
  if(button.disabled)return;
  const summary=button.closest?.('.ae-summary');
  if(!summary||reduced()||document.hidden){proceed();return;}
  button.disabled=true;
  summary.classList.add('av-close');
  setTimeout(()=>{if(button.isConnected)proceed();},175);
 }
 function report(node){
  if(!node)return;
  cue('report');
  const tiles=node.querySelectorAll('.ae-op');
  tiles.forEach((tile,i)=>setTimeout(()=>{
   if(!tile.isConnected||!node.isConnected)return;
   cue('tile',i);
  },525+i*92));
 }
 window.RPG_ADVENTURE_FX=Object.freeze({prepare,uncover,cancel,countdown,report,closeReport,pendingReport});
})(globalThis.RPG_SCHOOL?.game||{setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a),setInterval:(...a)=>setInterval(...a),clearInterval:(...a)=>clearInterval(...a),requestAnimationFrame:(...a)=>requestAnimationFrame(...a),cancelAnimationFrame:(...a)=>cancelAnimationFrame(...a)});
