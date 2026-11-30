/* v148.20 Music for a separate page (Collection, …): <script src="page-bgm.js" data-slot="collection">.
 * Plays RPG_BGM_SLOTS[slot] on a loop. Nothing happens while the slot is empty. Starts on the
 * first click / key press if the browser blocks sound, and pauses while the tab is hidden. */
(function(){
 'use strict';
 const me=document.currentScript,slot=me?.dataset?.slot||'';
 const src=(window.RPG_BGM_SLOTS||{})[slot];
 if(typeof src!=='string'||!/^story\/audio\/[\w.-]+\.(?:webm|mp3|m4a|ogg|opus)$/i.test(src))return;
 const url=window.RPG_MEDIA?.url?.(src)||src;
 const a=new Audio(url);a.loop=true;a.preload='auto';a.volume=0.35;
 const kinds=['pointerdown','keydown','touchstart'];
 const later=()=>{const go=()=>{for(const k of kinds)document.removeEventListener(k,go,true);a.play().catch(()=>{});};for(const k of kinds)document.addEventListener(k,go,true);};
 // v148.22: fade in instead of starting at full volume.
 const fadeIn=()=>{a.volume=0;const t0=performance.now();const iv=setInterval(()=>{const k=Math.min(1,(performance.now()-t0)/900);a.volume=0.35*k;if(k>=1)clearInterval(iv);},40);};
 a.addEventListener('playing',fadeIn,{once:true});
 const start=()=>a.play().catch(e=>{if(e?.name==='NotAllowedError')later();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)a.pause();else start();});
 start();
 window.RPG_PAGE_BGM=a;
})();
