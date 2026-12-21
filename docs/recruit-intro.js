/* Featured-operator intro on the way into Recruitment (v159).
 *
 * Flow: the page you leave plays a short main-color tile cover while it looks up the
 * featured operator (one cached banner read, the same one Recruitment would make), then
 * opens recruitment.html. Recruitment plays the rest of the intro on top of itself while
 * it connects underneath, so the animation also hides the loading time.
 *
 * Teachers pick the colors in the Recruitment banner editor (banner field `intro_theme`,
 * "#main,#light,#dark"). Reduced-motion users skip it.
 *
 * v148.99 it plays ONCE per featured run: after a player has watched a run to the end on this
 * Chromebook, Recruitment opens straight away. A run is operator + featured_since (the banner
 * revision when that operator went up), so a new banner, and a re-run (Kurone → Tavi → Kurone),
 * play it once more. The first viewing can't be skipped (leaving mid-way doesn't count as watched). */
var __uiBox=e=>e?(window.RPG_UI&&window.RPG_UI.box?window.RPG_UI.box(e):e.getBoundingClientRect()):undefined,__uiW=()=>window.RPG_UI?window.RPG_UI.vw():innerWidth,__uiH=()=>window.RPG_UI?window.RPG_UI.vh():innerHeight; // v148.15 un-zoomed geometry (ui-scale.js)
(function(pageClock){
 'use strict';
 const {performance,setTimeout,clearTimeout}=pageClock;
 const STASH='rpgRecruitIntro',BANNER_CACHE='rpgSparkBanner',SEEN='rpgRecruitIntroSeen',VERSION='159';
 const PRESETS=[
  {id:'signal',name:'Signal Yellow',a:'#fff200',l:'#ecece8',d:'#111214'},
  {id:'stream',name:'Stream Pink',a:'#ff2e86',l:'#f3edf1',d:'#140b12'},
  {id:'arctic',name:'Arctic Cyan',a:'#22d3ee',l:'#edf4f6',d:'#0b151a'},
  {id:'crimson',name:'Crimson',a:'#ff3b3b',l:'#f3eeee',d:'#160b0b'},
  {id:'toxic',name:'Toxic Green',a:'#a3ff2e',l:'#eef3ea',d:'#0f150a'},
  {id:'violet',name:'Royal Violet',a:'#a970ff',l:'#f0edf7',d:'#110c1a'},
  {id:'ember',name:'Ember Orange',a:'#ff8a1f',l:'#f4efe9',d:'#160f08'}
 ];
 const DEFAULT=PRESETS[0];
 const THEME_RE=/^#[0-9a-f]{6},#[0-9a-f]{6},#[0-9a-f]{6}$/;

 // Optical anchors in the original (uncropped) recruitment plates. Scale is relative to
 // the short side so a wider window shows more scenery, without squeezing the figure.
 // [eye X %, eye Y %, card scale, close-up factor, horizontal framing %]
 const SHOT={
  cassian:[53.1,17.3,2.20,1.74,32], hound:[59.0,31.8,2.06,1.82,33],
  tavi:[51.5,24.6,1.84,1.74,33], lupa:[66.0,21.3,1.86,1.75,35],
  nitrate:[49.4,25.0,1.88,1.71,33], kurone:[54.9,22.7,1.81,1.74,33],
  heart:[51.0,36.1,1.93,1.76,33],
  mint:[43,46,1.75,1.64,33],lappi:[51.0,25.2,1.85,1.74,33], spite:[47.0,12.2,1.85,1.74,33], atlas:[52.0,18.2,1.85,1.74,33], atone:[55.0,20.2,1.85,1.74,33], cadence:[49.0,14.7,1.85,1.74,33] // v191 Season 2
 };
 // Graphic cut-ins. The recruitment paintings include full scenery, so a mask of
 // their alpha channel alone would mostly show a large block. These vector outlines
 // isolate the distinctive headgear, hair and shoulders for the opening stencil.
 const STENCIL={
  tavi:['703 47 201 122',`M704 204L711 177L739 148L735 134Q734 120 757 121L775 113
   Q759 111 750 95Q765 112 776 100Q766 95 767 89Q756 82 756 78L769 79L763 76Q775 74 782 78
   Q786 67 795 68L791 64Q801 64 810 70L813 65L814 68L821 51Q829 58 827 74L825 81Q837 71 856 80Q838 76 830 86
   L839 92L831 94Q831 110 846 118Q834 117 827 110L830 118L848 127L854 115L858 104L851 100L860 91L866 72L870 90L874 95L868 104L866 132Q873 146 850 148L835 143L877 212Z
   M801 72Q815 53 842 58Q817 60 811 72Z M777 80Q755 44 807 65Q761 52 781 80Z
   M778 106Q752 135 730 109Q747 140 782 111Z M688 81L686 67L693 63Q697 55 703 61L712 65L708 68L705 83L703 96L699 97L697 102L695 97L690 96L691 86L684 79Z
   M685 64Q708 26 727 80L754 174L748 176L721 86Q706 45 693 62Z M768 102Q765 118 743 117Q761 116 768 102Z M830 96Q833 116 849 111Q837 111 830 96Z`],
  hound:['417 59 184 112',`M320 232L369 149L358 125L380 109L392 98L418 91Q435 75 448 68L442 76Q451 66 459 66L456 72Q467 60 475 61L471 65Q482 61 491 67L488 70L504 68L499 75Q506 75 508 78L519 69L517 83L529 76L526 88L536 91L529 94Q537 97 539 104L531 102Q541 109 535 119L531 111L533 125L528 121L522 129L520 139L536 148L558 207L570 270Z
   M537 183L536 152L545 139L551 148L574 151L594 136L590 166L607 190L600 189L603 201L594 199L587 228L558 222L550 204L541 211L543 200L534 206Z`],
  cassian:['85 31 169 104',`M30 200L69 133L85 110L102 99L112 93L125 90L121 86L130 88L128 84L140 85L130 81Q138 79 151 89L149 81Q140 84 138 78Q147 82 151 75L142 73Q150 74 156 67Q151 69 146 65Q155 67 161 62L157 61Q164 62 168 57Q178 59 184 53L182 60L190 57L186 63Q195 64 197 73L190 68Q196 73 194 82L189 76L188 89L178 98L184 100L196 88L197 80L201 71L205 85L214 92L208 101L218 107L231 128L222 139L258 205Z
   M107 109Q109 95 93 94L107 91L99 85L112 88L111 82L129 87L115 86L142 94Z M155 63Q169 53 180 59Q171 55 155 63Z`],
  kurone:['391 383 207 126',`M350 565Q360 527 387 515Q359 509 353 520Q370 498 396 506Q385 491 355 490Q390 480 402 499Q421 474 420 456L440 443L444 427L452 425L456 405L466 418Q480 401 503 403Q521 394 541 402L534 406Q553 411 535 430
   L539 436L536 453Q553 451 565 472Q547 455 542 459Q562 466 559 493Q548 465 529 463Q545 475 539 482L547 503L563 495L561 489L567 487L577 466L596 469L590 495L584 503L578 527L559 546L555 584Z
   M438 469Q376 449 339 524Q376 475 423 475Q352 482 361 561Q368 507 436 487Z
   M531 447Q581 482 540 516Q567 474 533 455Z M552 421L561 385L565 396Z M558 425L578 404L582 410Z`],
  lupa:['1079 26 193 120',`M997 214L1023 155L1043 154L1059 129L1095 117L1098 105L1111 102L1117 88L1135 80L1144 69Q1139 62 1139 50L1154 56Q1163 48 1169 40L1176 33L1181 41L1184 25L1194 48L1198 53L1211 62L1201 68L1208 93L1200 89Q1208 116 1224 104Q1259 76 1269 123Q1255 90 1222 117L1238 115L1229 124L1243 130L1224 132L1212 154L1231 227Z
   M1191 55Q1230 21 1174 13Q1240 9 1195 61Z M1192 92Q1227 91 1245 72Q1236 98 1206 101Z M1117 92Q1102 78 1082 106Q1094 79 1117 85Z`],
  nitrate:['61 379 196 122',`M14 586L44 539L78 503L104 489L116 472L136 461L132 450L146 437Q159 425 149 407Q159 416 153 429L161 425Q175 413 169 396Q181 405 173 437L179 442L171 451L169 466L180 474L182 481L202 482L214 491L220 505L231 510L236 609Z M126 509Q89 494 53 524Q84 490 126 509Z M165 481Q199 427 237 463Q205 434 165 481Z M158 468Q121 452 95 477Q70 509 17 474Q57 521 99 486Q125 466 156 475Z
   M164 483Q201 435 256 493Q285 518 306 481Q288 537 250 501Q198 454 168 488Z`],
  heart:['704 413 198 121',`M692 613L707 553L730 519L751 502L769 478L775 475Q766 474 766 469Q774 473 778 467L771 466L778 463Q742 442 783 447L792 424Q809 413 820 421L832 452L840 455L842 453L847 460L854 472L849 477L857 490L867 502L867 517L882 545L877 583L907 644Z`],
  // v191 Season 2: simple bust silhouettes with one distinctive feature each (ears, fur collar, hammer, scales)
  mint:['0 0 200 122',`M50 134L60 111Q23 80 57 48L46 17Q46 2 61 7L84 38L111 35L125 9Q141 -2 146 16L138 44Q176 64 143 110L159 134Z`],
  lappi:['0 0 200 122',`M78 8L84 39L84 45L83 46L83 44L75 61L66 82L60 100L60 101L50 104L22 190L178 190L150 104L141 101L140 100L134 82L125 61L117 44L117 45L116 45L115 39L122 8L104 29L101 28L96 29Z`],
  spite:['0 0 200 122',`M74 2L86 36L84 44L83 53L78 73L74 88L72 86L72 86L64 98L62 100L56 90L44 104L46 115L22 190L178 190L153 115L156 104L144 90L138 100L135 98L128 86L122 94L115 92L110 84L109 85L109 84L108 76L110 73L114 68L115 63L116 56L116 46L114 36L126 2L101 28L99 28Z`],
  atlas:['0 0 200 122',`M76 20L84 42L84 46L83 53L85 63L88 72L92 76L90 87L89 87L34 72L31 80L80 93L50 104L22 190L178 190L153 113L154 113L156 114L160 126L190 116L178 80L148 90L152 103L152 104L143 102L110 90L108 76L112 72L115 63L116 56L116 47L118 44L127 28L115 33L115 15L104 27L95 12L91 30Z`],
  cadence:['0 0 200 122',`M74 6L85 38L83 49L84 59L83 59L82 56L77 58L77 54L76 50L74 49L70 48L66 48L63 49L60 52L62 58L64 62L68 65L70 66L72 66L88 88L90 86L90 90L50 104L22 190L178 190L150 104L162 108L162 107L178 26L176 25L180 10L172 8L166 26L168 26L150 104L111 90L110 89L108 76L110 73L114 68L115 63L116 56L116 46L114 38L120 37L124 38L126 39L127 41L127 45L126 48L136 52L136 38L135 34L133 30L131 29L128 28L123 28L118 29L126 6L103 28L101 28L97 28L97 28Z`],
  atone:['0 0 200 122',`M0 28L0 33L4 33L0 45L0 58L22 58L14 33L31 33L31 38L34 38L30 40L30 40L65 98L50 104L22 190L178 190L150 104L110 90L108 76L110 73L114 68L115 63L116 56L116 44L115 39L112 34L117 13L102 28L97 28L83 13L88 34L85 39L84 44L83 49L84 59L86 68L88 72L92 76L90 90L74 96L51 58L74 58L66 33L66 33L70 33L70 28L38 28L38 18L31 18L31 28Z`]
 };
 const reduce=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const within=(p,ms,fallback)=>Promise.race([p,wait(ms).then(()=>fallback)]).catch(()=>fallback);

 function parseTheme(value){
  const v=String(value||'').trim().toLowerCase();
  if(!THEME_RE.test(v))return {...DEFAULT};
  const [a,l,d]=v.split(',');return {a,l,d};
 }
 // ---------- "watched at least once" per player (shared Chromebooks keep one entry per player)
 function playerKey(){
  try{const v=JSON.parse(sessionStorage.getItem('rpgSparkIdentity')||'null');const id=v?.session?.publicId;if(id)return String(id).slice(0,32);}catch(_){}
  return 'device';
 }
 function seenMap(){try{const m=JSON.parse(localStorage.getItem(SEEN)||'{}');return m&&typeof m==='object'&&!Array.isArray(m)?m:{};}catch(_){return {};}}
 function hasSeen(player,run){return !!run&&seenMap()[player]===run;}
 function markSeen(player,run){
  if(!run)return;try{const m=seenMap();delete m[player];m[player]=run;
   const keys=Object.keys(m);for(const k of keys.slice(0,Math.max(0,keys.length-60)))delete m[k];
   localStorage.setItem(SEEN,JSON.stringify(m));}catch(_){}
 }
 function themeString(t){const s=[t.a,t.l,t.d].map(x=>String(x||'').toLowerCase()).join(',');return THEME_RE.test(s)?s:'';}

 let cssReady=null;
 function ensureCss(){
  if(document.querySelector('#ri-css,link[href^="recruit-intro.css"]'))return cssReady||Promise.resolve();
  const link=document.createElement('link');link.rel='stylesheet';link.href='recruit-intro.css?v='+VERSION;
  cssReady=new Promise(r=>{link.onload=r;link.onerror=r;});document.head.appendChild(link);
  return within(cssReady,700);
 }

 // ---------- featured operator lookup (no extra Firebase reads: uses the shared 10-min cache)
 async function bannerRow(){
  const cloud=window.RPG_V66;
  if(cloud?.call){
   const ok=await within(cloud.ready,600,false);
   if(ok){const r=await within(cloud.call('/api/recruitment/banners'),900,null);const b=r?.banners?.[0];if(b)return b;}
  }
  try{const c=JSON.parse(localStorage.getItem(BANNER_CACHE)||'null');const b=c?.data?.banners?.find?.(x=>x?.id==='featured');if(b)return b;}catch(_){}
  const local=await within(fetch('recruitment-banners.json',{cache:'default'}).then(r=>r.ok?r.json():null),900,null);
  return local?.banners?.find?.(x=>x?.id==='featured')||null;
 }
 async function catalog(){
  if(window.RPG_GACHA_CATALOG?.characters)return window.RPG_GACHA_CATALOG.characters;
  const c=await within(fetch('gacha_catalog.json',{cache:'default'}).then(r=>r.ok?r.json():null),900,null);
  return c?.characters||[];
 }
 async function featured(){
  const [row,chars]=await Promise.all([bannerRow(),catalog()]);
  const meta=chars.find(x=>x?.id===row?.featured_character_id);
  const b=(window.RPG_SEASON?.recruitable?.(meta||row?.featured_character_id)??(meta&&meta.season!==2))?row:null;
  const id=String(b?.featured_character_id||'tavi');
  const c=chars.find(x=>x&&x.id===id)||chars.find(x=>x&&x.id==='tavi')||{id,name:id,rarity:6,art:`assets/recruitment/${id}.webp`};
  return {id:c.id,name:String(c.name||c.id),rarity:Number(c.rarity)||6,art:String(c.art||`assets/recruitment/${c.id}.webp`),
   title:String(b?.title||'FEATURED RECRUITMENT').slice(0,70),theme:themeString(parseTheme(b?.intro_theme)),
   run:`${c.id}@${Number.isInteger(b?.featured_since)?b.featured_since:0}`};
 }
 function loadArt(src){
  return new Promise(resolve=>{const img=new Image();img.decoding='async';img.onload=()=>{(img.decode?img.decode():Promise.resolve()).catch(()=>{}).then(()=>resolve(img));};img.onerror=()=>resolve(null);img.src=src;});
 }

 // All tracks use the same CSS animation start. Times below exclude the cover
 // (which straddles two documents) and the ready-only exit.
 const COVER=245, CUT=4090, RELEASE=320;
 const CREST=`<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" d="M3 45 38 8h11L14 45zm9 11 35-37h12L24 56zm22-1 23-24v12L46 55zM5 31V20L16 9h10z"/></svg>`;
 const GEM=`<svg viewBox="0 0 42 44" aria-hidden="true"><path d="M19 0v24L2 34V20zM23 0l17 20v14L23 24zM21 27l18 10-10 6-8-5-8 5-10-6z"/></svg>`;
 const cells=(n,render)=>Array.from({length:n},(_,i)=>render(i)).join('');
 function terrain(){
  const lines=cells(17,i=>`<path d="M-140 ${90+i*10} C ${210-i*4} ${450+i*11} ${222+i*8} ${-120+i*16} 570 ${93+i*12} S 911 ${-55+i*12} 1190 ${23+i*9} M-40 ${550+i*9} C 270 ${690+i*7} 270 ${200+i*11} 580 ${390+i*5} S 865 ${205+i*14} 1090 ${440+i*12}"/>`);
  return `<svg class="ri-map" viewBox="0 0 1000 600" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".76">${lines}</svg>`;
 }
 function stencil(id){
  const [box,path]=STENCIL[id]||['0 0 220 130','M0 190L45 93L87 73L78 37L89 21L120 14L140 42L133 74L171 97L204 190Z'];
  return `<svg class="ri-stencil" viewBox="${box}" aria-hidden="true">
   <defs><clipPath id="ri-shape"><path d="${path}"/></clipPath>
    <pattern id="ri-hatch" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(81)"><rect width="2.5" height="2.5" fill="#fff"/><rect width=".6" height="2.5" fill="var(--ri-l)"/></pattern></defs>
   <g clip-path="url(#ri-shape)"><g transform="translate(${box.split(' ').slice(0,2).join(' ')}) rotate(-40 100 60)">
    <rect x="-360" y="-440" width="920" height="720" class="ri-ink" fill="var(--ri-d)"/>
    <rect x="-360" y="-440" width="920" height="720" class="ri-paper" fill="url(#ri-hatch)"/>
   </g></g></svg>`;
 }
 function build(data,{arrive,coverOnly=false}){
  const t=parseTheme(data.theme),name=esc(data.name),NAME=esc(data.name.toUpperCase());
  const stars=Math.max(1,Math.min(6,data.rarity||6));
  const row=cells(stars,i=>`<i style="--i:${i}">${GEM}</i>`);
  const el=document.createElement('div');
  el.className='ri'+(arrive?' ri-arrive':'');el.setAttribute('role','presentation');el.setAttribute('aria-hidden','true');
  el.style.cssText=`--ri-a:${t.a};--ri-l:${t.l};--ri-d:${t.d}`;
  const field=`<div class="ri-field">${terrain()}<div class="ri-vertical">OPERATOR</div></div>`;
  if(!arrive){
   // Stagger the colored blocks in a left-to-right wave. The last frame matches
   // the first paint on recruitment.html, even if crossing pages takes a while.
   const tiles=cells(18,i=>`<i style="--d:${(i%6)*15+((i*11)%7)*13}ms"></i>`);
   el.innerHTML=`<div class="ri-cover">${tiles}</div>${field}`;
   if(coverOnly)return el;
  }else el.innerHTML=field;
  const blades=[275,180,222,112,95,28,5,46,0,62,122,90,172,232,161,224,259,185];
  const shutter=blades.map((d,i)=>`<i style="--d:${d}ms;flex:${[8,3,6,4,7,3,5][i%7]}"></i>`).join('');
  const bars=cells(14,i=>`<i style="--d:${[48,3,76,34,50,88,6,93,12,46,79,2,36,67][i]}ms;--w:${64+(i*19)%52}%;--t:${(i*7.2).toFixed(1)}%"></i>`);
  const blocks=cells(12,i=>`<i style="--d:${(i*37)%84}ms"></i>`);
  el.insertAdjacentHTML('beforeend',`
   <div class="ri-tease">${stencil(data.id)}
    <div class="ri-seal"><small>RECRUITMENT &nbsp; / &nbsp; FEATURED OPERATOR</small><div class="ri-row">${row}</div><b></b></div>
    <i class="ri-slit"></i></div>
   <div class="ri-gate">
    <div class="ri-stage"><div class="ri-letters">OPERATOR</div><i class="ri-ribbon"></i>
     <b class="ri-type">${NAME}</b></div>
    <div class="ri-frame"><img class="ri-art" alt=""></div>
    <div class="ri-shades">${shutter}</div>
    <div class="ri-night"><i></i><i></i>${terrain()}</div>
    <div class="ri-sync"><i></i>${CREST}<b></b></div>
    <div class="ri-card">
     <i class="ri-register"></i>
     <div class="ri-plate">
      <div class="ri-tab">FEATURED OPERATOR</div>
      <div class="ri-strip"><b><span>${name}</span></b><em>${CREST}</em><i></i></div>
      <div class="ri-row">${row}</div>
     </div>
     <div class="ri-chip"><b>${stars}★</b><span>${esc(data.title)}</span></div>
    </div>
   </div>
   <div class="ri-bars">${bars}</div>
   <div class="ri-end">
    <div class="ri-print"><div class="ri-frame"><img class="ri-echo" alt=""></div></div>
    <div class="ri-lock"><small>RECRUITMENT &nbsp; / &nbsp; FEATURED OPERATOR</small><b data-label="${NAME}">${NAME}</b><i></i></div>
   </div>
   <div class="ri-pixels">${blocks}</div><div class="ri-scan"></div>
   <div class="ri-skip">CLICK TO SKIP &nbsp; ›</div>`);
  return el;
 }
 function placeArt(el,img,data){
  const [x,y,scale,close,anchor]=SHOT[data.id]||[50,23,1.68,1.65,34];
  if(!img||!img.naturalWidth||!img.naturalHeight){el.classList.add('ri-no-art');return;}
  el.style.setProperty('--fx',x+'%');el.style.setProperty('--fy',y+'%');
  el.style.setProperty('--anchor',anchor+'%');el.style.setProperty('--size',scale);
  el.style.setProperty('--punch',close);
  for(const photo of el.querySelectorAll('.ri-frame img')){
   photo.width=img.naturalWidth;photo.height=img.naturalHeight;
   photo.src=img.src;
  }
 }

 // Short, original effects. Print to one stereo buffer per section, not a chain of
 // JS timers. Each section is locked to its own visual start, including after a slow
 // page transition. No sample downloads, music changes or borrowed voice lines.
 function score(part,rate=24000){
  const n=Math.ceil(({cover:.25,main:4.1,exit:.34})[part]*rate);
  const L=new Float32Array(n),R=new Float32Array(n);
  let seed=4321;
  const tau=2*Math.PI;
  function layer(at,len,vol,f0,f1,attack,decay,pan=0,air=false){
   const start=Math.floor(at*rate),count=Math.min(n-start,Math.floor(len*rate));
   const dt=1/rate,step=Math.pow(f1/f0,1/Math.max(1,count)),rise=Math.max(1,attack*rate);
   let hz=f0,phase=0,lo=0,hi=0;
   for(let i=0;i<count;i++,hz*=step){
    const x=i/count,w=tau*hz*dt;
    let y;
    if(air){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     const sample=seed/2147483648-1;
     // Sweeping bandpass, with less top end on the longer swells.
     const f=Math.min(.86,w*.78),q=len<.1?.64:.52;
     lo+=f*hi;
     hi+=f*(sample-lo-q*hi);
     y=hi*(len<.1?.86:.74);
    }else{
     phase+=w;
     y=Math.sin(phase)+.19*Math.sin(phase*2.002);
    }
    const e=i<rise?i/rise:Math.exp(-decay*(i-rise)/count);
    const v=y*vol*e*Math.min(1,(count-i)/110);
    L[start+i]+=v*(1-.47*pan);R[start+i]+=v*(1+.47*pan);
   }
  }
  const rush=(a,l,v,f,g,r,p=0)=>layer(a,l,v*.8,f,g,r,5,p,true);
  const tap=(t,p,strength=1)=>{
   rush(t,.052,.24*strength,4900,1140,.001,p);
   layer(t,.053,.075*strength,1030,335,.001,6,p);
  };
  function strike(t,gain){
   layer(t,.095,.25*gain,258,67,.002,5);
   layer(t+.012,.42,.3*gain,106,43,.008,5);
   layer(t+.015,.29,.13*gain,198,96,.003,6);
   rush(t,.25,.55*gain,2250,160,.002);
   tap(t+.018,0,gain);
  }
  if(part==='cover'){
   rush(0,.24,.20,480,1490,.11,-.38);
   layer(.002,.119,.106,420,140,.004,5);
   layer(.082,.106,.058,1230,1150,.003,6,.35);
   [0,.046,.081,.145].forEach((t,i)=>tap(t,i*.4-.7,.5));
  }else if(part==='main'){
   // Stencil sweep and six pitched, dry registration clicks.
   rush(0,.54,.24,2520,270,.103,.25);
   for(let i=0;i<6;i++){
    const t=.068+i*.034,p=(i-2.5)*.33;
    tap(t,p,.56);
    const hz=[784,988,1175,1318,1568,1976][i];
    layer(t,.176,.107,hz*1.012,hz,.002,6,p);
   }
   strike(.269,.38);
   layer(.278,.67,.049,1568,1567,.004,6,.36);
   // The gate snaps shut, leaving a short pocket of quiet before the reveal.
   rush(.604,.38,.37,430,2390,.285,-.25);
   layer(.745,.25,.136,342,64,.032,4,-.26);
   tap(.755,-.5);
   strike(.917,.72);
   tap(1.028,.42,.68);
   layer(1.088,.105,.077,1210,1200,.004,5,.32);
   layer(1.153,.154,.056,1810,1800,.004,6,-.22);
   rush(1.177,.72,.45,180,1140,.419,.19);
   layer(1.29,.42,.086,80,242,.267,6);
   // Staggered aperture, then the brighter, wider impact of the plate.
   strike(1.612,.78);
   layer(1.622,.65,.174,78,46,.046,3);
   [0,.029,.057,.119,.155,.189].forEach((d,i)=>tap(1.6+d,i*.33-.83,.57));
   rush(1.77,.52,.367,555,1470,.29,-.45);
   layer(1.8,.35,.052,340,708,.234,5,-.37);
   rush(1.954,.84,.33,2960,295,.12,.48);
   strike(2.083,1.19);
   layer(2.106,.82,.179,136,73,.02,6);
   rush(2.086,1.08,.36,697,124,.006,-.16);
   rush(2.121,1.24,.19,2442,854,.016,.12);
   layer(2.15,1.04,.067,392.5,391,.06,4,-.43);
   layer(2.17,.98,.055,585.6,586,.034,5,.42);
   [784,1175,1568].forEach((f,i)=>layer(2.101+i*.023,1.08,.085-i*.013,f*1.007,f,.007,6,i*.54-.5));
   rush(2.31,.32,.178,2130,650,.137,.42);
   tap(2.47,.5);
   for(let i=0;i<6;i++)tap(2.489+i*.039,.15+i*.12,.36);
   layer(2.779,.254,.151,258,112,.003,6);
   tap(2.777,.12);
   layer(2.79,.53,.074,1320,1318,.006,6,.21);
   layer(2.85,.75,.049,1977,1974,.005,6,-.14);
   // Leave the card readable before a granular sweep into the end title.
   rush(3.245,.51,.155,900,2050,.248,-.34);
   for(let i=0;i<12;i++)rush(3.424+i*.019,.033,.13,1200+(i*943)%3600,780,.002,(i%3-1)*.62);
   for(let i=0;i<5;i++)layer(3.433+i*.045,.053,.047,1710-198*i,1430-170*i,.002,4,(i-2)*.3);
   strike(3.672,.44);
   layer(3.69,.31,.078,988,986,.005,5);
  }else{
   tap(0,0,.74);rush(.01,.29,.285,2300,270,.034);
   layer(.028,.24,.138,173,67,.003,5);
   tap(.077,.46,.45);
  }
  // Short cross-channel reflections and a soft ceiling for small speakers.
  const dl=Math.floor(rate*.047),dr=Math.floor(rate*.071);
  for(let i=0;i<n;i++){
   const fade=Math.min(1,(n-i)/340);
   L[i]=.78*Math.tanh(L[i]+(i>=dl?R[i-dl]*.215:0))*fade;
   R[i]=.78*Math.tanh(R[i]+(i>=dr?L[i-dr]*.184:0))*fade;
  }
  return [L,R];
 }
 // Prime the longest effect while the cover is static, before moving any layers.
 // One buffer per page, even during repeated plays in the banner editor.
 let soundContext=null,effects=null;
 function primeEffects(el){
  if(!effects&&!el._muted&&!window.RPG_SFX?.isMuted?.()&&(window.AudioContext||window.webkitAudioContext)){
   try{effects=score('main');}catch(_){}
  }
 }
 function audioContext(){
  if(window.RPG_SCHOOL?.paused||window.RPG_SFX?.isMuted?.())return null;
  const Type=window.AudioContext||window.webkitAudioContext;
  if(!Type)return null;
  try{
   if(!soundContext||soundContext.state==='closed'){soundContext=new Type({latencyHint:'interactive'});window.RPG_SCHOOL?.registerContext(soundContext);}
   if(soundContext.state==='suspended')soundContext.resume().catch(()=>{});
   return soundContext;
  }catch(_){return null;}
 }
 function cue(el,part){
  el._silence?.();
  if(el._muted||document.visibilityState==='hidden')return;
  const ctx=audioContext();
  if(!ctx)return;
  try{
   const channels=part==='main'&&effects?effects:score(part);
   const clip=ctx.createBuffer(2,channels[0].length,24000);
   channels.forEach((ch,i)=>clip.copyToChannel(ch,i));
   const node=ctx.createBufferSource(),volume=ctx.createGain();
   node.buffer=clip;node.connect(volume);volume.connect(ctx.destination);
   const started=performance.now();
   let live=true,playing=false;
   const stop=()=>{
    live=false;unhook();
    if(playing){volume.gain.setTargetAtTime(0,ctx.currentTime,.006);node.stop(ctx.currentTime+.033);}
   };
   const start=()=>{
    if(!live||playing||ctx.state!=='running')return;
    const offset=(performance.now()-started)/1000;
    if(offset>=clip.duration||document.visibilityState==='hidden'||window.RPG_SFX?.isMuted?.()){stop();return;}
    playing=true;unhook();node.start(0,Math.max(0,offset));node.onended=()=>{playing=false;};
   };
   // If autoplay is restricted, join the current beat on the first gesture.
   // Never queue the whole score to play late.
   const resume=()=>{ctx.resume().then(start).catch(()=>{});};
   function unhook(){
    ctx.removeEventListener('statechange',start);
    window.removeEventListener('pointerdown',resume,true);
    window.removeEventListener('keydown',resume,true);
   }
   el._silence=stop;
   ctx.addEventListener('statechange',start);
   window.addEventListener('pointerdown',resume,true);
   window.addEventListener('keydown',resume,true);
   start();
  }catch(_){/* Audio is optional. */}
 }

 let active=null;
 function finish(el,resolve,skipped=false){
  if(!el||el.__done)return;
  el.__done=true;el._silence?.();
  if(!skipped)cue(el,'exit');
  el.classList.add(skipped?'ri-skip-out':'ri-out');
  setTimeout(()=>{
   el._silence?.();el.remove();if(active===el)active=null;resolve?.();
  },skipped?150:RELEASE);
 }
 function run(el,img,data,{skippable=true,onWatched=null}={}){
  return new Promise(resolve=>{
   if(active!==el){resolve();return;}
   placeArt(el,img,data);
   el.classList.toggle('ri-locked',!skippable);
   let timer=0,away=document.visibilityState==='hidden';
   const vis=()=>{if(document.visibilityState==='hidden'){away=true;el._silence?.();}};
   const block=e=>{e.preventDefault?.();e.stopPropagation?.();};
   const skip=e=>{
    if(e.type==='keydown'&&['Shift','Control','Alt','Meta'].includes(e.key))return;
    if(!skippable){block(e);return;}
    block(e);cleanup();finish(el,resolve,true);
   };
   function cleanup(){
    clearTimeout(timer);
    el.removeEventListener('pointerdown',skip);window.removeEventListener('keydown',skip,true);
    document.removeEventListener('visibilitychange',vis);
    el._cancel=null;
   }
   el._cancel=()=>{cleanup();el._silence?.();resolve();};
   el.addEventListener('pointerdown',skip);window.addEventListener('keydown',skip,true);
   document.addEventListener('visibilitychange',vis);
   const pageReady=()=>!/recruitment\.html$/.test(location.pathname)||!!window.RPG_RECRUITMENT_IS_READY;
   // The solid last title stays up until Recruitment has decoded the banner. The exit
   // is triggered here, never by a CSS timer running ahead of a slow connection.
   function end(){
    if(el.__done)return;
    if(!pageReady()&&performance.now()-t0<CUT+12000){el.classList.add('ri-hold');timer=setTimeout(end,80);return;}
    cleanup();if(!away)onWatched?.();finish(el,resolve);
   }
   primeEffects(el);
   el.classList.add('ri-arrive');
   void el.offsetWidth;
   cue(el,'main');el.classList.add('ri-run');
   const t0=performance.now();
   timer=setTimeout(end,CUT);
  });
 }
 /** Replays in the banner editor, without reading or writing student state. */
 async function play(data){
  if(active)return;
  active=true;audioContext();
  try{
   const art=within(loadArt(data.art),2400,null);
   await ensureCss();
   const el=build(data,{arrive:false});
   active=el;document.body.appendChild(el);
   cue(el,'cover');
   const [img]=await Promise.all([art,wait(COVER)]);
   await run(el,img,data);
  }catch(error){
   active?._silence?.();active?.remove?.();active=null;throw error;
  }
 }
 /** Called by links/buttons that open Recruitment. */
 async function go(url){
  url=url||'recruitment.html';
  if(active)return;
  const current=window.RPG_MOTION?.leave(url,{wipePage:false,onRelease:()=>{
   active?._silence?.();active?.remove?.();active=null;
  }});
  if(current===false)return;
  if(reduce()){location.assign(url);return;}
  window.RPG_MENU_BGM_STOP?.(); // v148.20: the menu music hands over to Recruitment's own
  try{
   active=true;
   const lookup=featured(),player=playerKey();
   // Usually answered from the shared banner cache within a few ms; otherwise start the cover
   // with the last known colours and recolour it when the answer arrives.
   const early=await within(lookup,260,null);
   if(current&&!current())return;
   if(early&&hasSeen(player,early.run)){active=null;location.assign(url);return;} // v148.99 already watched this banner: straight in
   await ensureCss();
   if(current&&!current())return;
   let guess=early?.theme||'';
   if(!early){try{guess=JSON.parse(localStorage.getItem(BANNER_CACHE)||'null')?.data?.banners?.find?.(x=>x?.id==='featured')?.intro_theme||'';}catch(_){}}
   const el=build({id:'',name:'',rarity:6,art:'',title:'',theme:guess},{arrive:false,coverOnly:true});
   active=el;document.body.appendChild(el);
   const coverReady=wait(COVER);
   const muted=!!window.RPG_SFX?.isMuted?.();
   if(early)cue(el,'cover');
   const data=early||await within(lookup,1400,null);
   if(current&&!current())return;
   if(data&&!hasSeen(player,data.run)){
    const t=parseTheme(data.theme);el.style.setProperty('--ri-a',t.a);el.style.setProperty('--ri-d',t.d);
    try{sessionStorage.setItem(STASH,JSON.stringify({at:Date.now(),player:playerKey(),muted,...data}));}catch(_){}
    await within(loadArt(data.art),900);
   }
   await coverReady;
  }catch(_){}
  if(!current||current())location.assign(url);
 }

 // The cover stays up while the next page loads; Back (bfcache) must not show it again.
 window.addEventListener('pagehide',()=>{
  active?._cancel?.();active?._silence?.();
  const c=soundContext;soundContext=null;
  if(c&&c.state!=='closed')c.close().catch(()=>{});
 });
 window.addEventListener('pageshow',e=>{if(e.persisted){document.querySelectorAll('.ri').forEach(x=>x.remove());active=null;}});

 // ---------- arrival on recruitment.html
 function arrive(saved=null){
  let data=saved;
  if(!data)try{data=JSON.parse(sessionStorage.getItem(STASH)||'null');sessionStorage.removeItem(STASH);}catch(_){}
  if(!data||!(Date.now()-data.at<20000)||!data.art||reduce())return;
  if(!(window.RPG_SEASON?.recruitable?.(data.id)??(data.id==='tavi'))){
   if(!saved)window.addEventListener('rpg:season',()=>arrive(data),{once:true});
   return;
  }
  const player=String(data.player||playerKey()),runId=String(data.run||'');
  if(hasSeen(player,runId))return; // v148.99 only once per featured run
  const el=build(data,{arrive:true});active=el;
  el._muted=data.muted===true;el.classList.add('ri-locked');
  (document.body||document.documentElement).appendChild(el);
  window.RPG_RECRUIT_BGM?.play?.(data.id); // featured theme starts with the intro
  const artwork=within(loadArt(data.art),2000,null);
  setTimeout(()=>{if(el===active)primeEffects(el);},0);
  artwork.then(img=>{
   if(el===active)void run(el,img,data,{skippable:false,onWatched:()=>markSeen(player,runId)});
  });
 }
 if(/recruitment\.html$/.test(location.pathname)&&!document.documentElement.dataset.v66Teacher)arrive();

 // Student nav links to Recruitment on other pages (Collection, Aura Workshop).
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href^="recruitment.html"]');
  if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target==='_blank')return;
  if(/recruitment\.html$/.test(location.pathname))return;
  e.preventDefault();void go(a.getAttribute('href'));
 });

 // v148.13: download the featured operator's art (and song) ahead of time, once per page.
 // Called when the student points at Recruitment, and (art only) by the idle warm-up.
 const prefetched=new Set();
 async function prefetch({music=true}={}){
  try{
   const d=await within(featured(),3000,null);if(!d||!/^[a-z][a-z0-9_]{0,39}$/.test(d.id))return;
   const urls=[d.art];if(music)urls.push(`story/audio/recruit-${d.id}.webm`);
   for(const u of urls){if(prefetched.has(u))continue;prefetched.add(u);fetch(u,{cache:'default'}).then(r=>r.ok?r.blob():null).catch(()=>{});}
  }catch(_){}
 }
 window.RPG_RECRUIT_INTRO={go,play,featured,prefetch,parseTheme,themeString,hasSeen,PRESETS,DEFAULT};
})(globalThis.RPG_SCHOOL?.game||{performance:{now:()=>performance.now()},setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a)});
