/* v170 Recruitment warm-up during the first-time tutorial.
 *
 * The free ×10 pull comes right after the lessons. On a new Chromebook nothing of Recruitment is downloaded yet, so
 * on slow school Wi-Fi the featured operator intro played without its picture and the reveal had to wait for every
 * operator picture. While the student types the lessons, this quietly downloads (one or two files at a time, low
 * priority) what the intro, the Recruitment page and the reveal will show, so they come from the Chromebook's cache.
 *
 * Firebase: the featured banner is the same cached read the intro and Recruitment make (kept 10 minutes), so this
 * normally adds no read at all (at most 1 if the lessons take longer than 10 minutes). Pictures come from the
 * website, not Firebase. Runs once per tab; does nothing when the browser saves data or has no connection.
 */
(()=>{
 'use strict';
 const ONCE='rpgRecruitWarm';
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const within=(p,ms,v=null)=>Promise.race([Promise.resolve(p).catch(()=>v),wait(ms).then(()=>v)]);
 const ID=/^[a-z][a-z0-9_]{0,39}$/;
 const ART=/^assets\/recruitment\/[\w-]+\.(?:webp|png|jpe?g|avif)$/;
 function skip(){
  try{if(sessionStorage.getItem(ONCE))return true;}catch(_){}
  if(new URLSearchParams(location.search).has('replay'))return true; // a replay: Recruitment was opened before
  const c=navigator.connection;
  if(/(^|-)2g$/.test(c?.effectiveType||''))return true;
  return !navigator.onLine||!!c?.saveData;
 }
 function image(src){
  return new Promise(done=>{
   const i=new Image();
   try{i.fetchPriority='low';}catch(_){}
   i.decoding='async';
   const end=()=>{clearTimeout(t);done();};
   const t=setTimeout(end,20000);
   i.onload=i.onerror=end;
   i.src=src;
  });
 }
 const file=src=>within(fetch(src,{cache:'default',priority:'low'}).then(r=>r.ok?r.arrayBuffer():null),20000);
 const fetchOne=src=>/\.(?:webp|png|jpe?g|avif|gif)(?:\?|$)/.test(src)?image(src):file(src);
 async function featured(){
  try{
   const cloud=window.RPG_V66;if(!cloud?.call)return null;
   if(!await within(cloud.ready,8000,false))return null;
   const r=await within(cloud.call('/api/recruitment/banners',{}),8000,null);
   return r?.banners?.find?.(b=>b?.id==='featured')||null;
  }catch(_){return null;}
 }
 // Every stylesheet and script Recruitment loads (taken from the page itself, so the versions always match).
 async function pageFiles(){
  const html=await within(fetch('recruitment.html',{cache:'default'}).then(r=>r.ok?r.text():''),8000,'');
  const out=[];
  for(const m of String(html||'').matchAll(/(?:href|src)=["']([\w./-]+\.(?:css|js)(?:\?v=[\w.]+)?)["']/g))out.push(m[1]);
  return out;
 }
 async function warm(){
  if(skip())return;
  try{sessionStorage.setItem(ONCE,'1');}catch(_){}
  await wait(5000); // the lesson and its welcome animation go first
  if(document.hidden)await new Promise(r=>document.addEventListener('visibilitychange',r,{once:true}));
  if(!navigator.onLine||navigator.connection?.saveData)return;
  const [banner,catalog,files]=await Promise.all([
   featured(),
   within(fetch('gacha_catalog.json',{cache:'default'}).then(r=>r.ok?r.json():null),8000,null),
   pageFiles()
  ]);
  const pool=(Array.isArray(catalog?.characters)?catalog.characters:[]).filter(c=>c&&[4,5,6].includes(c.rarity)&&!c.limited&&ID.test(c.id||'')&&(window.RPG_SEASON?.recruitable?.(c)??(c.season!==2)));
  const fid=String(banner?.featured_character_id||catalog?.featured_character_id||'');
  const star=pool.find(c=>c.id===fid);
  const list=[];
  const add=u=>{if(typeof u==='string'&&u&&!list.includes(u))list.push(u);};
  // 1. the featured operator intro and the Recruitment page
  if(star&&ART.test(banner?.art||''))add(banner.art);
  if(star&&ART.test(star.art||''))add(star.art);
  add('recruit-intro.css?v=159');
  add('recruitment-banners.json'); // the intro's fallback when the banner answer is slow
  files.forEach(add);
  // 2. the reveal: Kurone's stream, the stickers, then the common lineup portraits
  add('assets/profile-icons/kurone.webp');
  [4,5,6].forEach(r=>add(`assets/stickers/kurone-reveal-${r}.webp?v=2`));
  ['assets/acquire/permit.webp','assets/pass/coins.webp'].forEach(add);
  if(star)add(`assets/deployment/${star.id}.webp`);
  // Reserve the large illustrations for the actual draw. Lineup portraits
  // are small, and the common operators are the most likely to appear.
  for(const c of pool)if(c.rarity===4)add(`assets/deployment/${c.id}.webp`);
  // two at a time, so the lesson's own typing and sounds are never held up
  let next=0;
  const worker=async()=>{while(next<list.length){const u=list[next++];if(document.hidden)await new Promise(r=>document.addEventListener('visibilitychange',r,{once:true}));if(!navigator.onLine||navigator.connection?.saveData)return;await fetchOne(u);}};
  await Promise.all([worker(),worker()]);
 }
 const start=()=>{void warm().catch(()=>{});};
 if(document.readyState==='complete')start();else addEventListener('load',start,{once:true});
})();
