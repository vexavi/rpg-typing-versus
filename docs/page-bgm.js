/* v148.20 Music for a separate page (Collection, …): <script src="page-bgm.js" data-slot="collection">.
 * Plays RPG_BGM_SLOTS[slot] on a loop. Nothing happens while the slot is empty. Starts on the
 * first click / key press if the browser blocks sound, and pauses while the tab is hidden. */
(function(pageClock){
 'use strict';
 const {performance,setInterval,clearInterval}=pageClock;
 const me=document.currentScript,slot=me?.dataset?.slot||'';
 const src=(window.RPG_BGM_SLOTS||{})[slot];
 if(typeof src!=='string'||!/^story\/audio\/[\w.-]+\.(?:webm|mp3|m4a|ogg|opus)$/i.test(src))return;
 const url=window.RPG_MEDIA?.url?.(src)||src;
 const a=new Audio(url);window.RPG_SCHOOL?.track(a);a.loop=true;a.preload='auto';a.volume=0.35;
 const kinds=['pointerdown','keydown','touchstart'];
 const later=()=>{const go=()=>{for(const k of kinds)document.removeEventListener(k,go,true);a.play().catch(()=>{});};for(const k of kinds)document.addEventListener(k,go,true);};
 // v148.22: fade in instead of starting at full volume.
 const fadeIn=()=>{a.volume=0;const t0=performance.now();const iv=setInterval(()=>{const k=Math.min(1,(performance.now()-t0)/900);a.volume=0.35*k;if(k>=1)clearInterval(iv);},40);};
 a.addEventListener('playing',fadeIn,{once:true});
 const start=()=>a.play().catch(e=>{if(e?.name==='NotAllowedError')later();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)a.pause();else start();});
 start();
 window.RPG_PAGE_BGM=a;
 // v148.23: leaving the page fades the music out first.
 function leave(url,ms=450){
  const current=window.RPG_MOTION?.leave(url);
  if(current===false)return;
  if(a.paused){location.assign(url);return;}
  const from=a.volume,t0=performance.now();
  const iv=setInterval(()=>{if(current&&!current()){clearInterval(iv);return;}const k=Math.min(1,(performance.now()-t0)/ms);a.volume=Math.max(0,from*(1-k));if(k>=1){clearInterval(iv);a.pause();location.assign(url);}},30);
 }
 window.RPG_MUSIC_LEAVE=url=>{leave(url);return true;};
 // Recruitment's intro cover (recruit-intro.js) hands over to Recruitment's own music.
 window.RPG_MENU_BGM_STOP=()=>{if(a.paused)return;const from=a.volume,t0=performance.now();const iv=setInterval(()=>{const k=Math.min(1,(performance.now()-t0)/600);a.volume=Math.max(0,from*(1-k));if(k>=1){clearInterval(iv);a.pause();}},30);};
 document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const link=e.target.closest?.('a[href]');if(!link||link.target&&link.target!=='_self'||link.hasAttribute('download'))return;
  const href=link.getAttribute('href')||'';
  if(!/^[\w-]+\.html(?:[?#].*)?$/.test(href)||/^recruitment\.html/.test(href)||a.paused)return;
  e.preventDefault();leave(href);
 });
})(globalThis.RPG_SCHOOL?.game||{performance:{now:()=>performance.now()},setInterval:(...a)=>setInterval(...a),clearInterval:(...a)=>clearInterval(...a)});
