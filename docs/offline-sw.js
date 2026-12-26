/* v86.9 Offline shell. Public static content only. No Firestore/API responses or card codes.
 * v148.9 loading speed (Chromebooks):
 *  - Images, audio and fonts live in their own cache (MEDIA) that survives game updates,
 *    so a new version never re-downloads 11 MB of art.
 *  - Media is served from cache instantly. Content-hashed URLs (?v=<hash>) are trusted;
 *    other media is refreshed quietly in the background for next time.
 *  - Pages (HTML) stay network-first but fall back to the saved copy after 3 seconds.
 *  - Code (js/css/json): build.json holds a fingerprint of all code. If it matches the
 *    build the saved code came from, code is served from cache at once (and refreshed in
 *    the background, in case a single file was edited by hand). If it changed, all saved
 *    code is dropped and loaded fresh, so old and new code never mix.
 *  - After Mode Select is idle, the page may ask for a slow background warm-up of the rest
 *    of the art and music ('warm' message), two files at a time.
 */
'use strict';
const VERSION='rpg-shell-v1480';
const MEDIA='rpg-media-v1';
const BASE=new URL('./',self.registration.scope);
const CORE=["face-frame.js", "word-deck.js", "battle-log.js", "belladonna.js", "belladonna-fx.js", "belladonna.css", "hard-regions.js", "aeternum.js", "aeternum-fx.js", "aeternum.css", "lunacorte.js", "lunacorte-fx.js", "lunacorte.css", "mint.js", "mint.css", "assets/profile-icons/mint.webp", "ember.js", "ember-fx.js", "ember.css", "season-core.js", "kurone-mail.js", "kurone-mail-student.js", "kurone-mail.css", "gacha-catalog.js", "school-access.css", "school-policy.js", "school-clock.js", "school-access.js", "assets/ranked/tutorial-chibi.webp", "operator-pass.js", "operator-pass.css", "sfx.js", "acquire-fx.js", "acquire-fx.css", "combat-149.css", "motion.js", "battle-motion.js", "motion.css", "adventure.html", "ui-scale.js", "ui-readable.css", "battle-pass.js", "battle-pass.css", "assets/pass/coins.webp", "assets/pass/exclusive-placeholder.svg", "assets/acquire/permit.webp", "battle-pass-core.mjs", "loading-screen.js", "loading-screen.css", "bgm-slots.js", "page-bgm.js", "ranked-lobby.js", "duel-ghost.js", "duel-fx.js", "endless-ramp.js", "ranked-lobby.css", "ranked-core.mjs", "title-screen.css", "recruit-intro.js", "recruit-intro.css", "recruitment-bgm.js", "recruitment-reveal-op.css", "online-boot-v66.js", "offline-session.js", "game-balance-runtime.js", "territory-ramp.js", "game-balance-cloud.js", "adventure_engine.js", "squad-tutorial.js", "conquest-core.js", "conquest-map.js", "operator-passives.js", "story-mode.js", "story-content-cloud.js", "adventure_rewards.js", "guild-coins.js", "game-mechanics.js", "custom-mechanics.js", "asset-manifest.js", "media-loader.js", "performance-meter.js", "rpg-theme.css", "adventure-ui.css", "chapter-special.css", "story-mode.css", "student-ui.css", "story-map-v54.css", "conquest-stage-select.css", "adventure-160.css", "adventure-fx.js", "assets/emblems/rift.webp", "assets/emblems/valcrest.webp", "assets/emblems/vesper.webp", "story/images/boss-placeholder.svg", "story/images/stage-bg-placeholder.svg", "guild-coins.css", "ak-theme.css", "ak-theme.js", "tutorial-guide.css", "tutorial-guide.js", "tutorial-intro.js", "battle-fx.css", "battle-marks.css", "word-effects.css", "word-effects.js", "kurone.css", "kurone-notify.js", "assets/stickers/kurone-angry.webp", "assets/stickers/kurone-shocked.webp", "assets/stickers/kurone-panic.webp", "six-star-fx.js", "battle-fx.js", "aura-fx.css", "aura-fx.js", "assets/fonts/ak-roboto-var.woff2", "story/chapters.json", "story/audio/ch1-battle.webm", "icon01.webp", "icon02.webp", "assets/boss_hit.m4a", "assets/player_hit.m4a", "assets/card_themes/navy.webp", "assets/card_themes/crimson.webp", "assets/card_themes/forest.webp", "assets/card_themes/violet.webp", "assets/previews/qr-v82-returning.webp", "assets/previews/qr-v82-first-time.webp", "assets/characters/mc.webp", "assets/profile-icons/alden.webp", "assets/profile-icons/aveline.webp", "assets/profile-icons/cassian.webp", "assets/profile-icons/elise.webp", "assets/profile-icons/hound.webp", "assets/profile-icons/kurone.webp", "assets/profile-icons/heart.webp", "assets/profile-icons/isolde.webp", "assets/profile-icons/kade.webp", "assets/profile-icons/livia.webp", "assets/profile-icons/mc.webp", "assets/profile-icons/mira.webp", "assets/profile-icons/nora.webp", "assets/profile-icons/seraphine.webp", "assets/profile-icons/tavi.webp", "assets/profile-icons/lupa.webp", "assets/profile-icons/anodyne.webp", "assets/profile-icons/shield.webp", "assets/profile-icons/crossbow.webp", "assets/profile-icons/hexaxe.webp", "assets/profile-icons/nitrate.webp", "assets/profile-icons/vern.webp", "assets/profile-icons/vex.webp", "assets/recruitment/cassian.webp", "assets/recruitment/livia.webp", "assets/recruitment/vex.webp", "assets/recruitment/aveline.webp", "assets/recruitment/nora.webp", "assets/recruitment/elise.webp", "assets/recruitment/hound.webp", "assets/recruitment/kurone.webp", "assets/recruitment/heart.webp", "assets/recruitment/alden.webp", "assets/recruitment/vern.webp", "assets/recruitment/mira.webp", "assets/recruitment/tavi.webp", "assets/recruitment/lupa.webp", "assets/recruitment/anodyne.webp", "assets/recruitment/shield.webp", "assets/recruitment/crossbow.webp", "assets/recruitment/hexaxe.webp", "assets/recruitment/nitrate.webp", "assets/recruitment/seraphine.webp", "assets/recruitment/isolde.webp", "assets/recruitment/kade.webp", "story/images/map-placeholder.svg", "story/images/placeholder-04.svg", "story/images/placeholder-03.svg", "story/images/placeholder-02.svg", "story/images/placeholder-01.svg"];
const allowedExt=/\.(?:html|js|mjs|css|json|webp|png|jpg|jpeg|svg|m4a|mp3|opus|webm|ogg|wav|woff2)$/i;
const mediaExt=/\.(?:webp|png|jpg|jpeg|svg|m4a|mp3|opus|webm|ogg|wav|woff2)$/i;
const NETWORK_WAIT_MS=3000,BUILD_CHECK_MS=2500,BUILD_TTL_MS=30000;
const BUILD_KEY=new Request(new URL('__build-id__',BASE).href);
let buildCheck=null,buildCheckAt=0;
// Resolves true when every code file in the cache belongs to the live build.
function trustedBuild(){
 if(buildCheck&&Date.now()-buildCheckAt<BUILD_TTL_MS)return buildCheck;
 buildCheckAt=Date.now();
 buildCheck=(async()=>{
  try{
   const timeout=new Promise((_,reject)=>setTimeout(()=>reject(Error('slow')),BUILD_CHECK_MS));
   const live=await Promise.race([fetch(new Request(new URL('build.json',BASE).href),{cache:'no-cache'}).then(r=>r.ok?r.json():null),timeout]);
   const id=live&&typeof live.build==='string'&&/^[0-9a-f]{8,64}$/.test(live.build)?live.build:null;
   if(!id)return false;
   const cache=await caches.open(VERSION),known=await cache.match(BUILD_KEY);
   const saved=known?await known.text():'';
   if(saved===id)return true;
   // New upload: forget every saved code file, then remember the new build.
   checkedCode.clear();
   for(const key of await cache.keys())await cache.delete(key);
   await cache.put(BUILD_KEY,new Response(id));
   return true;
  }catch(_){buildCheckAt=0;return false;}
 })();
 return buildCheck;
}
function staticKey(request){
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||!url.pathname.startsWith(BASE.pathname)||
    url.pathname.includes('/api/'))return null;
 const rel=url.pathname.slice(BASE.pathname.length);
 if(!allowedExt.test(rel)||rel.includes('..'))return null;
 // Normalize query strings; scanned Adventure Card tokens must never enter Cache API.
 return new Request(new URL(rel,BASE).href,{method:'GET',credentials:'same-origin'});
}
const cacheFor=rel=>caches.open(mediaExt.test(rel)?MEDIA:VERSION);
// v148.13 (school Chromebooks often wipe browsing data at sign-out, so EVERY class is a first visit):
// install no longer downloads the game a second time. The page loaded the code moments earlier
// under versioned URLs (?v=…), which the worker's own fetches could not reuse, so every student
// downloaded each code file twice. Now install only records the build, and the page sends the
// list of files it already has ('adopt'); those are copied from the browser's HTTP cache.
// New operators are fetched on demand after their release, never as part of the Season 1 shell.
const futureArt=p=>/\/(?:falcone|freya|proxy|strix|lappi|spite|atlas|atone|cadence)\.webp$/i.test(p);
const CORE_QUEUE=()=>CORE.filter(rel=>!futureArt(rel)&&!/^assets\/(?:recruitment|previews|card_themes)\//.test(rel)&&!/^story\/audio\//.test(rel));
const isCodeRel=rel=>/\.(?:html|js|mjs|css|json)$/i.test(rel);
self.addEventListener('install',evt=>evt.waitUntil((async()=>{
 try{const r=await fetch(new Request(new URL('build.json',BASE).href),{cache:'no-cache'});const live=r.ok?await r.json():null;
  if(live&&/^[0-9a-f]{8,64}$/.test(live.build||'')){const code=await caches.open(VERSION);for(const k of await code.keys())await code.delete(k);await code.put(BUILD_KEY,new Response(live.build));}}catch(_){}
 await self.skipWaiting();
})()));
let adopting=null;
async function adopt(urls){
 // 1) Files the page already downloaded: re-read them from the HTTP cache (no network).
 const seen=new Set();
 const list=urls.slice(0,400).map(u=>{try{return new URL(u,BASE);}catch(_){return null;}})
  .filter(u=>u&&u.origin===self.location.origin&&u.pathname.startsWith(BASE.pathname)&&!u.searchParams.has('card'));
 async function save(url,mode){
  const rel=url.pathname.slice(BASE.pathname.length);if(!allowedExt.test(rel)||rel.includes('..')||seen.has(rel))return;seen.add(rel);
  const key=new Request(new URL(rel,BASE).href),cache=await cacheFor(rel);
  if(await cache.match(key))return;
  try{const r=await fetch(new Request(url.href),{cache:mode});if(r.ok&&r.type==='basic')await cache.put(key,r);}catch(_){}
 }
 for(const url of list)await save(url,'force-cache');
 // 2) The rest of the small offline shell (battle code the first screen has not loaded yet).
 const rest=CORE_QUEUE().map(rel=>new URL(rel,BASE));
 async function worker(){while(rest.length){const url=rest.shift();const rel=url.pathname.slice(BASE.pathname.length);await save(url,isCodeRel(rel)?'no-cache':'default');}}
 await Promise.allSettled([worker(),worker()]);
}
self.addEventListener('activate',evt=>evt.waitUntil((async()=>{
 // Old code caches are removed; the MEDIA cache is kept across versions on purpose.
 await Promise.all((await caches.keys()).filter(name=>name.startsWith('rpg-shell-')&&name!==VERSION).map(name=>caches.delete(name)));
 await self.clients.claim();
})()));
function store(evt,cache,key,response,requestUrl){
 // A QR URL may contain a bearer credential in Response.url: do not store it.
 if(response.ok&&response.type==='basic'&&!requestUrl.searchParams.has('card')){
  evt.waitUntil(cache.put(key,response.clone()).catch(()=>{}));
 }
}
const inflight=new Map();
// A normal Adventure → Tutorial → Recruitment trip should not re-download
// the same scripts on every page. Keep JSON and explicit reloads fresh.
const checkedCode=new Map();
const CODE_CHECK_MS=5*60*1000;
function recentCode(key,request,response,url){
 if(!/\.(?:css|m?js)$/i.test(url.pathname)||request.cache==='reload'||request.cache==='no-cache'||url.searchParams.has('card'))return false;
 if(!response?.url||new URL(response.url).search!==url.search)return false;
 const previous=checkedCode.get(key.url);
 return !!previous&&previous.query===url.search&&Date.now()-previous.time<CODE_CHECK_MS;
}
function checked(key,url){checkedCode.set(key.url,{query:url.search,time:Date.now()});}
self.addEventListener('fetch',evt=>{
 if(evt.request.method!=='GET')return;
 const key=staticKey(evt.request);if(!key)return;
 evt.respondWith((async()=>{
  const path=new URL(key.url).pathname,requestUrl=new URL(evt.request.url);
  if(evt.request.mode==='navigate')buildCheck=null;
  const isMedia=mediaExt.test(path),cache=await caches.open(isMedia?MEDIA:VERSION);
  let saved=await cache.match(key)||(isMedia?await (await caches.open(VERSION)).match(key):undefined);
  if(!navigator.onLine && saved)return saved;
  // Only content-addressed media may bypass HTTP revalidation. Never serve an
  // old banner after its version changes or an unversioned custom asset is replaced.
  const version=requestUrl.searchParams.get('v');
  const immutable=/\.(?:webp|png|jpg|jpeg|svg|m4a|mp3|opus|webm|ogg|wav)$/i.test(path)&&/^[0-9a-f]{12}$/.test(version||'');
  if(immutable&&saved?.url&&new URL(saved.url).searchParams.get('v')===version)return saved;
  if(isMedia&&saved&&!immutable){
   // Stale-while-revalidate: show the saved picture/sound now, refresh it for next time.
   evt.waitUntil(fetch(evt.request).then(r=>{if(r.ok&&r.type==='basic'&&!requestUrl.searchParams.has('card'))return cache.put(key,r);}).catch(()=>{}));
   return saved;
  }
  const isCode=/\.(?:js|mjs|css|json)$/i.test(path);
  const trusted=isCode&&await trustedBuild();
  if(trusted){
   const fresh=await cache.match(key);
   saved=fresh?.url&&new URL(fresh.url).search===requestUrl.search?fresh:undefined; // Never revive another version on a failed fetch.
   if(fresh){
    // Recheck once per version in a short visit. An older refresh must not
    // write a stale script after the worker has switched to a newer build.
    if(recentCode(key,evt.request,fresh,requestUrl))return fresh;
    const owner=buildCheck;
    if(fresh.url&&new URL(fresh.url).search===requestUrl.search&&evt.request.cache!=='reload'&&evt.request.cache!=='no-cache'){
     evt.waitUntil(fetch(evt.request,{cache:'no-cache'}).then(async r=>{
      if(owner!==buildCheck||!r.ok||r.type!=='basic'||requestUrl.searchParams.has('card'))return;
      await cache.put(key,r);checked(key,requestUrl);
     }).catch(()=>{}));
     return fresh;
    }
   }
  }
  // v148.13: several <img>/<audio> asking for the same picture at once share one download.
  const buildOwner=buildCheck;
  let network;
  if(isMedia&&!evt.request.headers?.has?.('range')&&!requestUrl.searchParams.has('card')){
   const id=immutable?requestUrl.href:key.url;let shared=inflight.get(id);
   if(!shared){shared=fetch(evt.request).then(r=>{if(r.ok&&r.type==='basic')return cache.put(key,r.clone()).then(()=>r,()=>r);return r;});inflight.set(id,shared);shared.finally(()=>inflight.delete(id)).catch(()=>{});}
   network=shared.then(r=>r.clone());
  }else network=fetch(evt.request,/\.(?:html|js|mjs|css|json)$/i.test(path)?{cache:'no-cache'}:undefined)
   .then(response=>{
    if(!isCode||buildOwner===buildCheck){
     store(evt,cache,key,response,requestUrl);
     if(trusted&&response.ok&&response.type==='basic'&&!requestUrl.searchParams.has('card'))checked(key,requestUrl);
    }
    return response;
   });
  if(!saved||isMedia){try{return await network;}catch(e){if(saved)return saved;throw e;}}
  // v148.49: code whose build could not be confirmed is never swapped in just because the network
  // is slow (a busy classroom could otherwise mix old and new game code on some Chromebooks).
  // It is used only when the network actually fails.
  if(isCode){try{return await network;}catch(e){return saved;}}
  // Code/pages: fresh from the network, unless the network is very slow or down.
  let timer;
  const slow=new Promise(resolve=>{timer=setTimeout(()=>resolve(saved),NETWORK_WAIT_MS);});
  try{const winner=await Promise.race([network,slow]);evt.waitUntil(network.catch(()=>{}));return winner;}
  catch(e){return saved;}
  finally{clearTimeout(timer);}
 })());
});
// Idle warm-up requested by the page: fetch missing media slowly (2 at a time).
let warming=null;
self.addEventListener('message',evt=>{
 const data=evt.data||{};
 if(data.type==='adopt'&&Array.isArray(data.urls)){if(!adopting)adopting=adopt(data.urls).finally(()=>{adopting=null;});if(evt.waitUntil)evt.waitUntil(adopting);return;}
 if(data.type!=='warm'||!Array.isArray(data.urls)||warming)return;
 const queue=data.urls.slice(0,200).map(u=>{try{return new URL(u,BASE);}catch(_){return null;}})
  .filter(u=>u&&u.origin===self.location.origin&&u.pathname.startsWith(BASE.pathname)&&mediaExt.test(u.pathname)&&!futureArt(u.pathname)&&!u.searchParams.has('card'));
 warming=(async()=>{
  const cache=await caches.open(MEDIA);
  async function worker(){while(queue.length){const url=queue.shift();try{
   const key=new Request(new URL(url.pathname.slice(BASE.pathname.length),BASE).href);
   if(await cache.match(key))continue;
   const r=await fetch(url.href);if(r.ok&&r.type==='basic')await cache.put(key,r);
  }catch(_){}}}
  await Promise.allSettled([worker(),worker()]);
 })().finally(()=>{warming=null;});
 if(evt.waitUntil)evt.waitUntil(warming);
});
