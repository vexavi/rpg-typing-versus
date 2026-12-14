/* v148.14 Loading screen (battle start).
 * Before a battle the game checks which pictures and music that battle needs. Anything the
 * Chromebook does not have yet is downloaded while a random illustration is shown. If
 * everything is already saved, no loading screen appears at all.
 *
 *   const h = RPG_LOADING.begin({label:'ADVENTURE · 1-3'});  // shows after a short delay
 *   await h.assets(['assets/bosses/x.webp', 'story/audio/y.webm']);
 *   await h.end();
 *   await RPG_LOADING.assets(list, {label, delay:650});       // one-shot; only if something is missing
 */
(function(){
 'use strict';
 const PICTURES=[1,2,3,4,5,6].map(n=>`assets/loading/load-${n}.webp`);
 const MIN_VISIBLE_MS=900,MAX_WAIT_MS=15000,NEXT_KEY='rpgLoadNext',LAST_KEY='rpgLoadLast';
 const reduce=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const url=p=>window.RPG_MEDIA?.url?.(p)||p;
 const ss={get(k){try{return sessionStorage.getItem(k)||'';}catch(_){return '';}},set(k,v){try{sessionStorage.setItem(k,v);}catch(_){}}};
 const clean=list=>[...new Set((list||[]).filter(p=>typeof p==='string'&&/^[\w./-]+\.(?:webp|png|jpg|jpeg|svg|webm|m4a|mp3|ogg|opus|wav)$/i.test(p)&&!p.includes('..')))];
 const isAudio=p=>/\.(?:webm|m4a|mp3|ogg|opus|wav)$/i.test(p);
 const bytes=p=>Number(window.RPG_ASSET_MANIFEST?.[p]?.bytes)||60000;

 // Saved by the offline worker? (Keys are stored without ?v=, so ignore the query.)
 // v158.1 a saved copy only counts if it is the same version (?v=) the battle will ask for. An older copy (the art
 // was replaced in an update) used to count as saved, so no loading screen showed and the new file then
 // downloaded during the battle.
 async function saved(path){
  try{
   if(!('caches' in window))return false;
   const want=new URL(url(path),document.baseURI),v=want.searchParams.get('v');
   const hit=await caches.match(want.href,{ignoreSearch:true});if(!hit)return false;
   if(!v)return true;
   try{return new URL(hit.url).searchParams.get('v')===v;}catch(_){return true;}
  }catch(_){return false;}
 }
 async function missing(list){const out=[];for(const p of clean(list))if(!await saved(p))out.push(p);return out;}
 // Download one file; resolves true/false, never throws, never waits forever.
 function download(path){
  if(!isAudio(path)&&window.RPG_MEDIA?.image)return window.RPG_MEDIA.image(path).catch(()=>false);
  return Promise.race([fetch(url(path),{cache:'default'}).then(r=>r.ok?r.blob().then(()=>true):false).catch(()=>false),wait(MAX_WAIT_MS).then(()=>false)]);
 }

 // ---- picture choice: the one prefetched last time, else a saved one, else any (never the same twice in a row)
 async function pick(){
  const last=ss.get(LAST_KEY),next=ss.get(NEXT_KEY);
  if(PICTURES.includes(next)&&next!==last)return next;
  const pool=PICTURES.filter(p=>p!==last);
  const ready=[];for(const p of pool)if(await saved(p))ready.push(p);
  const from=ready.length?ready:pool;return from[Math.floor(Math.random()*from.length)];
 }
 // Choose (and remember) the picture for the NEXT loading screen; returns its path for prefetching.
 function warmNext(){
  const last=ss.get(LAST_KEY);let next=ss.get(NEXT_KEY);
  if(!PICTURES.includes(next)||next===last){const pool=PICTURES.filter(p=>p!==last);next=pool[Math.floor(Math.random()*pool.length)];ss.set(NEXT_KEY,next);}
  return next;
 }
 function prefetchNext(){
  const run=()=>{const p=warmNext();if(navigator.connection?.saveData)return;void download(p);};
  if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:4000});else setTimeout(run,1500);
 }

 function ensureCss(){
  if(document.getElementById('rpg-loading-css'))return;
  const link=document.createElement('link');link.id='rpg-loading-css';link.rel='stylesheet';link.href='loading-screen.css?v=1';document.head.appendChild(link);
 }
 function build(label){
  const el=document.createElement('div');
  el.className='rl';el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.setAttribute('aria-busy','true');
  el.innerHTML=`<div class="rl-art"><img alt="" decoding="async"></div><div class="rl-shade"></div>
   <div class="rl-panel"><div class="rl-kicker"><i></i>LOADING</div><div class="rl-label"></div>
   <div class="rl-bar"><b></b></div><div class="rl-detail">Checking battle data…</div></div>
   <div class="rl-hazard" aria-hidden="true"></div>`;
  el.querySelector('.rl-label').textContent=label||'PREPARING BATTLE';
  return el;
 }

 let current=null;
 function begin({label='PREPARING BATTLE',delay=250}={}){
  if(current)current.end(true);
  ensureCss();
  let el=null,shownAt=0,ended=false,timer=null,progress=0,artShown=false;
  // Start fetching the picture at once, so it is usually there by the time the screen shows.
  const chosen=pick().then(p=>{void download(p);return p;});
  const h={
   get visible(){return !!el;},
   show(){
    if(el||ended)return;
    el=build(label);document.body.appendChild(el);shownAt=performance.now();
    const img=el.querySelector('img');img.onload=()=>{artShown=true;el?.classList.add('rl-ready');};
    chosen.then(p=>{if(!el)return;ss.set(LAST_KEY,p);if(ss.get(NEXT_KEY)===p)ss.set(NEXT_KEY,'');img.src=url(p);});
    if(reduce())el.classList.add('rl-still');
    requestAnimationFrame(()=>el?.classList.add('rl-in'));
    h.progress(progress);
   },
   label(text){label=String(text||'');if(el)el.querySelector('.rl-label').textContent=label;},
   detail(text){if(el)el.querySelector('.rl-detail').textContent=String(text||'');},
   progress(f){progress=Math.max(0,Math.min(1,f));if(el)el.querySelector('.rl-bar b').style.transform=`scaleX(${progress})`;},
   // Download whatever in `list` is not saved yet. Shows the screen if anything is missing.
   async assets(list,{label:text}={}){
    if(text)h.label(text);
    const need=await missing(list);
    if(!need.length||ended)return true;
    const total=need.reduce((n,p)=>n+bytes(p),0);let done=0,count=0;
    h.detail(`Downloading battle data · 0 / ${need.length}`);
    const all=Promise.all(need.map(p=>download(p).then(ok=>{done+=bytes(p);count++;h.progress(done/total);h.detail(`Downloading battle data · ${count} / ${need.length}`);return ok;})));
    const result=await Promise.race([all,wait(MAX_WAIT_MS).then(()=>'slow')]);
    if(result==='slow'){h.detail('Slow connection · starting anyway');await wait(600);}
    return result!=='slow';
   },
   async end(immediate=false){
    if(ended)return;ended=true;clearTimeout(timer);if(current===h)current=null;
    const node=el;el=null;if(!node)return;
    if(!immediate){h.progress(1);const left=MIN_VISIBLE_MS-(performance.now()-shownAt);if(left>0)await wait(left);
     // Give a picture that is still arriving a moment to appear (at most 1.8 s on screen in total).
     while(!artShown&&performance.now()-shownAt<1800)await wait(100);}
    node.classList.remove('rl-in');node.classList.add('rl-out');
    setTimeout(()=>node.remove(),immediate?0:320);
    prefetchNext();
   }
  };
  timer=setTimeout(()=>h.show(),Math.max(0,delay));
  current=h;
  return h;
 }
 // One-shot: nothing is shown unless a file is missing and takes longer than `delay`.
 async function assets(list,{label,delay=650}={}){
  const need=await missing(list);if(!need.length)return true;
  const h=begin({label,delay});
  try{return await h.assets(need);}finally{await h.end();}
 }
 // v148.17 Title screen: a random illustration (never the one shown last in this tab).
 // Resolves {path,url,ready}; `ready` settles true/false once the picture has downloaded.
 async function title(){
  const p=await pick();ss.set(LAST_KEY,p);if(ss.get(NEXT_KEY)===p)ss.set(NEXT_KEY,'');
  return {path:p,url:url(p),ready:Promise.race([download(p),wait(MAX_WAIT_MS).then(()=>false)])};
 }
 // v148.17 Idle-time preload (e.g. while a new student thinks of a username): fetch the picture
 // the title screen will show first, then the other illustrations, one at a time so the
 // sign-in request is never starved. Skips files already saved and Data Saver connections.
 let preloading=null;
 function preloadPictures(){
  if(preloading)return preloading;
  if(navigator.connection?.saveData)return Promise.resolve(0);
  const first=warmNext();
  const order=[first,...PICTURES.filter(p=>p!==first)];
  preloading=(async()=>{let n=0;for(const p of order){if(await saved(p))continue;if(await download(p))n++;}return n;})();
  return preloading;
 }
 window.RPG_LOADING=Object.freeze({begin,assets,missing,warmNext,title,preloadPictures,pictures:PICTURES.slice()});
})();
