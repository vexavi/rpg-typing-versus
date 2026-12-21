/* Operator pass (student side), v150.
 * While an operator is featured on the recruitment banner, students get a 3-day pass themed for that operator:
 * 1,000 / 1,000 / 2,000 Guild Coins, one day per JST day. Progress belongs to the operator (no repeat after it is
 * finished; an unfinished pass carries on the next time that operator is featured).
 * - A log-in reward: unlocked once Normal Mode Stage 1 is cleared. It opens by itself on Mode Select (after GAME START,
 *   when nothing else is on screen), plays the operator's moment, then ITEMS ACQUIRED shows the coins. No button.
 * - Saves through online-spark.js (/api/oppass/state, /api/oppass/claim) - needs the v148-100 rules.
 * - RPG_OPPASS.preview(id, day) plays a pass on operator-pass-animations.html: display only, nothing is saved.
 */
var __uiBox=e=>e?(window.RPG_UI&&window.RPG_UI.box?window.RPG_UI.box(e):e.getBoundingClientRect()):undefined,__uiW=()=>window.RPG_UI?window.RPG_UI.vw():innerWidth,__uiH=()=>window.RPG_UI?window.RPG_UI.vh():innerHeight; // v148.15 un-zoomed geometry (ui-scale.js)
(function(){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Math.max(0,Math.trunc(Number(n)||0)).toLocaleString('en-US');
 const media=p=>window.RPG_MEDIA?.url?.(p)||p;
 const online=()=>!!(window.RPG_V68_CONNECTION?.connected&&!window.RPG_V66_DISCONNECTED&&window.ADVENTURE_PLAYER?.card_code&&window.RPG_V66?.call);
 const call=(path,body={})=>window.RPG_V66.call(path,{card_code:window.ADVENTURE_PLAYER.card_code,...body});
 const quality=()=>window.RPG_MOTION?.quality?.()||(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?'reduced':'full');
 const reduced=()=>quality()==='reduced'||document.hidden;
 const full=()=>quality()==='full';
 const sfx=n=>{try{globalThis.RPG_SFX?.[n]?.();}catch(_){}};
 const COIN='assets/pass/coins.webp',W=1280,H=720;
 const THEMES={
  hound:{name:'HOUND',title:"HOUND'S TRAIL",done:'FOUND'},
  lupa:{name:'LUPA',title:"LUPA'S BAKERY",done:'STAMPED'},
  nitrate:{name:'NITRATE',title:'PRESSURE RISING',done:'VENTED'},
  tavi:{name:'TAVI',title:'THE GLOW JAR',done:'CAUGHT'},
  cassian:{name:'CASSIAN',title:'BY ROYAL DECREE',done:'SEALED'},
  kurone:{name:'KURONE',title:'BUZZ BUZZ',done:'OPENED'}
 };
 let state=null,stateAt=0,loading=null,root=null,busy=false,lastFocus=null;

 function ensureCss(){if(document.getElementById('opp-css'))return;const l=document.createElement('link');l.id='opp-css';l.rel='stylesheet';l.href='operator-pass.css?v=150';document.head.appendChild(l);}
 // v158.1 a request that never answers no longer blocks the pass for good (12 s timeout), and a failure waits
 // 3 s, 6 s, 12 s … (max 1 min) before the next try instead of retrying every second.
 let failN=0,failAt=0;
 const retryWait=()=>failN?Math.min(60000,3000*2**(failN-1)):0;
 const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('timed out')),ms))]);
 async function load(force=false){
  if(!online())return state;
  if(!force&&!stale())return state;
  if(failN&&Date.now()-failAt<retryWait())return state;
  if(loading)return loading;
  loading=withTimeout(call('/api/oppass/state',force?{fresh:true}:{}),12000).then(s=>{state=s?.ok?s:state;stateAt=Date.now();failN=0;return state;})
   .catch(e=>{failN++;failAt=Date.now();console.info('Operator pass:',e?.message||e);return state;}).finally(()=>{loading=null;});
  return loading;
 }
 // v158.3 Firebase saver: checked again every 30 minutes and when the Japan date changes (a new day's reward),
 // not every minute. Clearing Normal Stage 1 and a teacher's new featured operator are picked up as before.
 function stale(){if(!state)return true;if(Date.now()-stateAt>30*60000)return true;const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);return !!state.today&&state.today!==today;}
 const theme=()=>THEMES[state?.operator]||null;

 // v148.102 a log-in reward with no button: when the game is opened on a new day (or the day turns while it is open),
 // the pass opens on Mode Select as soon as nothing else is on screen, plays the day's moment, shows ITEMS ACQUIRED,
 // then stays open. If the game was closed before the player saw it, it replays (display only) the next time.
 const SEEN='rpgOpPassSeen';
 const seenKey=()=>state?.operator&&state.days>0&&state.last===state.today?`${state.operator}:${state.days}:${state.today}`:'';
 function seen(){try{return localStorage.getItem(SEEN)||'';}catch(_){return '';}}
 function markSeen(k){try{if(k)localStorage.setItem(SEEN,k);}catch(_){}}
 let onMode=false,autoKey='',failKey='',failKeyAt=0;
 const needsCheck=()=>!state||(state.operator&&state.days<3&&state.last!==state.today);
 // v148.103 locked until Normal Mode Stage 1 is cleared once: nothing shows. The moment the clear is saved, check again.
 addEventListener('rpg:progress',e=>{if(state?.locked&&(e.detail?.normal_stage1||e.detail?.normal_clear))void load(true);});
 function quiet(){
  if(document.visibilityState==='hidden'||root||opening||busy)return false;
  // v148.105 never before the player has pressed GAME START: the title screen (and the loading screen) come first
  if(document.querySelector('#introOverlay.show,.rl'))return false;
  if(window.RPG_TUTORIAL_GUIDE?.active?.()||document.querySelector('.rpg-guide-coach'))return false;
  if(window.RPG_ACQUIRE?.isOpen?.())return false;
  // Mode Select is itself an aria-modal box; any other visible dialog (battle pass, ranked, squad screens...) means wait
  return ![...document.querySelectorAll('[aria-modal="true"],[role="dialog"]')].some(e=>!e.classList.contains('modeSelectMenu')&&!e.closest('.ak-home-hud')&&(e.checkVisibility?e.checkVisibility():e.offsetParent!==null));
 }
 setInterval(()=>{
  const hud=document.querySelector('#overlay.mode-select-active .ak-home-hud');
  const was=onMode;onMode=!!hud;
  if(!hud)return;
  if(!root&&!busy&&!opening&&online()&&(stale()||(!was&&needsCheck())))void load(!was&&!!state&&needsCheck());
  const key=state?.canClaim?`${state.operator}:${state.today}:${state.days}`:'';
  // v158.1 a claim that failed (e.g. a network blip) is tried again after a minute instead of only after a reload
  if(key&&key===failKey&&Date.now()-failKeyAt>60000){failKey='';if(autoKey===key)autoKey='';}
  if(key&&key!==autoKey&&key!==failKey&&quiet()){autoKey=key;void open({auto:true});return;}
  const sk=state&&!state.canClaim&&!state.locked?seenKey():'';
  if(sk&&sk!==seen()&&sk!==autoKey&&quiet()){autoKey=sk;void open({replay:true});}
 },1000);

 // ---- Day states: done | ready | tomorrow | rules | locked
 function dayState(i){
  const s=state;
  if(i<s.days)return 'done';
  if(i>s.days)return 'locked';
  if(s.last===s.today)return 'tomorrow';
  if(s.rules==='old')return 'rules';
  return 'ready';
 }
 const amount=i=>fmt(state.rewards?.[i]??[1000,1000,2000][i]);
 function note(i){
  const st=dayState(i),t=theme();
  if(st==='done')return `<span class="opp-note is-done">${esc(t.done)}</span>`;
  if(st==='ready')return '<span class="opp-note is-today">TODAY</span>'; // v148.101 no button: the pass claims by itself
  if(st==='tomorrow')return '<span class="opp-note">TOMORROW</span>';
  if(st==='rules')return '<span class="opp-note">NOT AVAILABLE YET</span>';
  return '';
 }
 const coinImg=(cls='')=>`<img class="opp-coin ${cls}" src="${esc(media(COIN))}" alt="" decoding="async">`;
 const sticker=(cls='')=>`<img class="opp-sticker ${cls}" src="${esc(media(`assets/oppass/${state.operator}.webp`))}" alt="" decoding="async">`;
 const cardCls=i=>`opp-day is-${dayState(i)}`;
 const boot='<svg viewBox="0 0 40 64" aria-hidden="true"><path d="M20 2c9 0 15 7 15 17 0 9-4 15-6 21H11C9 34 5 28 5 19 5 9 11 2 20 2z"/><path d="M12 45h16c0 10-3 17-8 17s-8-7-8-17z"/></svg>';
 // Hound's trail sections (cubic curves, stage pixels): start -> Day 1, Day 1 -> Day 2, Day 2 -> Day 3
const HOUND_TRAIL=[['70 700','120 640','190 600','236 518'],['300 506','350 610','450 620','540 540'],['684 448','770 470','830 390','858 318']];
function trailPoints([a,b,c,e]){
 const P=[a,b,c,e].map(t=>t.split(' ').map(Number)),bz=(t,i)=>(1-t)**3*P[0][i]+3*(1-t)**2*t*P[1][i]+3*(1-t)*t*t*P[2][i]+t**3*P[3][i];
 let len=0,prev=[bz(0,0),bz(0,1)];for(let t=.02;t<=1.0001;t+=.02){const q=[bz(t,0),bz(t,1)];len+=Math.hypot(q[0]-prev[0],q[1]-prev[1]);prev=q;}
 const n=Math.max(3,Math.round(len/40)),out=[];
 for(let k=0;k<=n;k++){const t=k/n,x=bz(t,0),y=bz(t,1),dx=bz(Math.min(1,t+.01),0)-bz(Math.max(0,t-.01),0),dy=bz(Math.min(1,t+.01),1)-bz(Math.max(0,t-.01),1),
  ang=Math.atan2(dy,dx),side=k%2?1:-1;out.push([x+Math.cos(ang+Math.PI/2)*9*side,y+Math.sin(ang+Math.PI/2)*9*side,ang*180/Math.PI+90]);}
 return out;
}
const paw='<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="42" rx="14" ry="12"/><ellipse cx="16" cy="26" rx="6" ry="8"/><ellipse cx="27" cy="16" rx="6" ry="8"/><ellipse cx="39" cy="16" rx="6" ry="8"/><ellipse cx="49" cy="26" rx="6" ry="8"/></svg>';
 const crown='<svg viewBox="0 0 54 40" aria-hidden="true"><path d="M4 34 L 8 8 L 18 20 L 27 4 L 36 20 L 46 8 L 50 34Z"/></svg>';
 const fly='<svg viewBox="0 0 40 32" aria-hidden="true"><path d="M20 16 C 10 0, 0 6, 8 16 C 0 24, 10 30, 20 18 C 30 30, 40 24, 32 16 C 40 6, 30 0, 20 16Z"/></svg>';

 // ---- Scenery (fixed positions so a re-render never jumps)
 const R=n=>{const a=[];let x=n*9301+49297;for(let k=0;k<n;k++){x=(x*9301+49297)%233280;a.push(x/233280);}return a;};
 const dots=(n,cls,box=[0,0,1280,720])=>{const r=R(n*3+7);return Array.from({length:n},(_,k)=>`<i class="${cls}" style="left:${(box[0]+r[k*3]*box[2]).toFixed(0)}px;top:${(box[1]+r[k*3+1]*box[3]).toFixed(0)}px;animation-delay:${(-r[k*3+2]*6).toFixed(2)}s"></i>`).join('');};
 const magnifier='<svg viewBox="0 0 120 120" aria-hidden="true"><defs><radialGradient id="oppGlass" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#cfe7ff" stop-opacity=".18"/><stop offset="1" stop-color="#9fc7ff" stop-opacity=".08"/></radialGradient></defs><path d="M76 78 L108 110" stroke="#4a2e1c" stroke-width="14" stroke-linecap="round"/><path d="M76 78 L108 110" stroke="#7a4c2c" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="50" r="38" fill="url(#oppGlass)" stroke="#c99a3a" stroke-width="9"/><circle cx="50" cy="50" r="38" fill="none" stroke="#f5d48a" stroke-width="2"/><path d="M30 36 Q 38 24 52 22" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".8"/></svg>';
 const rubber='<svg viewBox="0 0 120 150" aria-hidden="true"><rect x="44" y="0" width="32" height="64" rx="14" fill="#7a3b23"/><rect x="48" y="6" width="10" height="52" rx="5" fill="#a65a36" opacity=".6"/><rect x="22" y="60" width="76" height="26" rx="6" fill="#5a2a1a"/><rect x="16" y="84" width="88" height="30" rx="4" fill="#8e1f2b"/></svg>';
 // v148.104 Kurone: her phone's lock screen. Each claimed day is a Kuro Ch. notification.
 const bunny='<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="8.3" cy="6.2" rx="2.3" ry="5.2"/><ellipse cx="15.7" cy="6.2" rx="2.3" ry="5.2"/><circle cx="12" cy="15.2" r="7.2"/><circle cx="9.4" cy="14.6" r="1.1" fill="#ff4f9a"/><circle cx="14.6" cy="14.6" r="1.1" fill="#ff4f9a"/></svg>';
 const KURONE_MSG=['you hit 10 viewers!','20 viewers?! chat is going crazy','30 viewers. you are TRENDING'];
 function phoneDate(ymd){try{const [y,m,d]=String(ymd).split('-').map(Number);return new Date(Date.UTC(y,m-1,d)).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});}catch(_){return '';}}
 function phoneTime(){try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Tokyo'}).format(new Date());}catch(_){return '';}}
 const notif=(i,fresh=false)=>`<div class="opp-notif${fresh?' is-drop':''}" data-mark="${i}"><span class="opp-app">${bunny}</span>
   <span class="opp-ntext"><span class="opp-nhead"><b>KURO CH.</b><em>${fresh?'now':`DAY ${i+1}`}</em></span><span class="opp-nmsg">${esc(KURONE_MSG[i])}</span></span>
   <span class="opp-ncoin">${coinImg()}<strong>${amount(i)}</strong></span></div>`;
 const sealTool='<svg viewBox="0 0 120 160" aria-hidden="true"><ellipse cx="60" cy="22" rx="22" ry="20" fill="#d9b24a"/><rect x="50" y="34" width="20" height="72" rx="8" fill="#8a6a26"/><rect x="53" y="38" width="6" height="64" rx="3" fill="#e8c165" opacity=".6"/><rect x="28" y="104" width="64" height="28" rx="8" fill="#b8902e"/><rect x="24" y="128" width="72" height="12" rx="4" fill="#6b4f16"/></svg>';
 const crack='<svg class="opp-crack" viewBox="0 0 260 260" aria-hidden="true"><path d="M130 130 L60 70 M130 130 L200 52 M130 130 L222 168 M130 130 L84 214 M130 130 L30 150 M95 100 L70 120 M170 92 L190 112 M180 150 L190 190" stroke="#e8f2ff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
 const ticks=()=>Array.from({length:21},(_,k)=>{const a=-90+k*9,r1=k%5?150:142;return `<path d="M${(190+r1*Math.sin(a*Math.PI/180)).toFixed(1)} ${(190-r1*Math.cos(a*Math.PI/180)).toFixed(1)} L${(190+158*Math.sin(a*Math.PI/180)).toFixed(1)} ${(190-158*Math.cos(a*Math.PI/180)).toFixed(1)}"/>`;}).join('');
 const grass='<svg class="opp-grass" viewBox="0 0 1280 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120 L0 70 Q 30 20 44 72 Q 60 10 80 70 Q 110 30 120 74 Q 150 0 170 72 Q 200 36 214 76 Q 250 14 268 72 Q 300 40 320 78 Q 360 10 380 72 Q 420 36 436 80 Q 470 20 492 74 Q 530 44 548 80 Q 590 14 610 76 Q 650 36 668 80 Q 710 18 730 74 Q 770 40 790 80 Q 830 10 852 74 Q 890 38 908 80 Q 950 16 972 76 Q 1010 40 1030 80 Q 1070 14 1092 74 Q 1130 36 1150 80 Q 1190 18 1212 74 Q 1250 40 1280 70 L1280 120Z"/></svg>';
 const leaves='<svg class="opp-leaves" viewBox="0 0 1280 720" aria-hidden="true"><path d="M0 0 Q 120 60 60 180 Q 30 90 0 120Z"/><path d="M0 220 Q 90 200 70 300 Q 30 250 0 270Z"/><path d="M1280 0 Q 1150 40 1210 170 Q 1240 80 1280 110Z"/><path d="M380 0 Q 420 70 360 120 Q 350 60 330 0Z"/></svg>';

 // ---- One layout per operator (1280 x 720 stage)
 const LAYOUT={
  hound(){
   const pos=[[133,277],[453,301],[744,122]];
   // v148.103 a trail of boot prints: start -> Day 1 -> Day 2 -> Day 3. A section turns gold once its day is claimed;
   // the last print of each section is that day's mark (the magnifier and FOUND land there).
   const prints=HOUND_TRAIL.map((seg,d)=>{const pts=trailPoints(seg),st=dayState(d);
    return pts.map(([x,y,a],k)=>{const last=k===pts.length-1;
     return `<span class="opp-step${d<state.days?' is-walked':''}${st==='ready'?' is-next':''}${last?' opp-mark opp-print':''}" ${last?`data-mark="${d}" `:''}data-seg="${d}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;--r:${a.toFixed(0)}deg;--k:${k}">${boot}</span>`;}).join('');}).join('');
   const ground=HOUND_TRAIL.map(([a,b,c,e])=>`M${a} C${b} ${c} ${e}`).join(' ');
   return `<div class="opp-bg" aria-hidden="true">${leaves}<i class="opp-fog"></i>${dots(14,'opp-dust')}</div>
    <svg class="opp-trail" viewBox="0 0 1280 720" aria-hidden="true"><path class="t1" d="${ground}"/></svg>
    <div class="opp-steps" aria-hidden="true">${prints}</div>
    ${pos.map(([x,y],i)=>`<div class="${cardCls(i)}${i===2?' is-big':''}" style="left:${x}px;top:${y}px;--i:${i}" data-day="${i}">
     <span class="opp-dlabel">DAY ${i+1}</span>${coinImg()}<strong>${amount(i)}</strong>${note(i)}</div>`).join('')}
    `;
  },
  lupa(){
   return `<div class="opp-bg" aria-hidden="true"><i class="opp-shelf s1"></i><i class="opp-shelf s2"></i>${dots(12,'opp-bokeh',[0,0,1280,420])}</div>
    <div class="opp-lupa-card"><span class="opp-card-head">STAMP CARD</span>
     ${[0,1,2].map(i=>`<div class="${cardCls(i)}${i===2?' is-big':''}" style="--i:${i}" data-day="${i}">
      <span class="opp-mark opp-stampspot" data-mark="${i}">${i<state.days?paw:i===2?'<em>BIG<br>TREAT</em>':coinImg()}</span>
      <span class="opp-dlabel">DAY ${i+1}</span><strong>${amount(i)}</strong>${note(i)}</div>`).join('')}
    </div>`;
  },
  nitrate(){
   const ang=[-80,-55,0,62][Math.min(3,state.days)],ready=dayState(Math.min(2,state.days))==='ready';
   return `<div class="opp-bg" aria-hidden="true"><i class="opp-pipe p1"></i><i class="opp-pipe p2"></i>${dots(10,'opp-rivet',[20,90,1240,600])}</div>
    <div class="opp-gauge" aria-hidden="true">
     <svg viewBox="0 0 380 380"><path d="M78 262 A 130 130 0 0 1 128 90" class="z1"/><path d="M128 90 A 130 130 0 0 1 252 90" class="z2"/><path d="M252 90 A 130 130 0 0 1 302 262" class="z3"/><g class="tk">${ticks()}</g></svg>
     <span class="opp-needle${ready?' is-shake':''}" style="--a:${ang}deg"></span><span class="opp-hub"></span><i class="opp-glassfx"></i>
     <b class="opp-gauge-n">${Math.min(3,state.days)} / 3</b>${state.days>=3?crack:''}</div>
    <i class="opp-lamp${ready?' is-on':''}" aria-hidden="true"></i>
    <div class="opp-rows">${[0,1,2].map(i=>`<div class="${cardCls(i)} opp-row" style="--i:${i}" data-day="${i}">
     ${coinImg()}<span class="opp-rtext"><span class="opp-dlabel">DAY ${i+1}${i===2?' · MAX':''}</span><strong>${amount(i)}</strong></span>${note(i)}
     <span class="opp-mark" data-mark="${i}"></span></div>`).join('')}</div>
    `;
  },
  tavi(){
   const n=Math.min(3,state.days),spots=[[92,222],[52,92],[140,132]];
   return `<div class="opp-bg" aria-hidden="true"><i class="opp-moon"></i>${dots(26,'opp-star',[0,0,1280,380])}${dots(10,'opp-firefly',[120,300,1100,320])}${grass}</div>
    <div class="opp-jar" aria-hidden="true"><i class="opp-lid"></i><i class="opp-twine"></i><div class="opp-glass">
     <i class="opp-glow" style="--g:${n}"></i><i class="opp-shine"></i>
     ${spots.map(([x,y],i)=>`<span class="opp-fly${i<n?' is-in':''}" data-mark="${i}" style="left:${x}px;top:${y}px">${fly}</span>`).join('')}
     </div></div>
    ${dayState(n)==='ready'?`<span class="opp-fly is-wild">${fly}</span>`:''}
    <div class="opp-rows">${[0,1,2].map(i=>`<div class="${cardCls(i)} opp-row" style="--i:${i}" data-day="${i}">
     ${coinImg()}<span class="opp-rtext"><span class="opp-dlabel">DAY ${i+1}</span><strong>${amount(i)}</strong></span>${note(i)}</div>`).join('')}</div>
    `;
  },
  kurone(){
   const n=Math.min(3,state.days),asleep=n<3&&dayState(n)==='ready';
   const stack=[0,1,2].filter(i=>i<state.days).reverse().map(i=>notif(i)).join('');
   return `<div class="opp-bg" aria-hidden="true"><i class="opp-kglow"></i>${dots(16,'opp-kspark',[40,120,1200,560])}</div>
    <div class="opp-rows">${[0,1,2].map(i=>`<div class="${cardCls(i)} opp-row" style="--i:${i}" data-day="${i}">
     ${coinImg()}<span class="opp-rtext"><span class="opp-dlabel">DAY ${i+1}</span><strong>${amount(i)}</strong></span>${note(i)}</div>`).join('')}</div>
    <div class="opp-phone${asleep?' is-asleep':''}${n>=3?' is-trend':''}" aria-hidden="true"><i class="opp-buzz l"></i><i class="opp-buzz r"></i>
     <div class="opp-screen"><i class="opp-island"></i><span class="opp-pdate">${esc(phoneDate(state.today))}</span><span class="opp-ptime">${esc(phoneTime())}</span>
      ${n>=3?'<span class="opp-trend">#1</span>':''}<div class="opp-notifs">${stack}</div>
      <span class="opp-pbtn l"><svg viewBox="0 0 24 24"><path d="M9 2h6v5l-1.5 3v11a1.5 1.5 0 0 1-3 0V10L9 7z"/></svg></span><span class="opp-pbtn r"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4" fill="#2a0f33"/></svg></span><i class="opp-homebar"></i>
      <i class="opp-sleep"></i></div></div>
    `;
  },
  cassian(){
   return `<div class="opp-bg" aria-hidden="true"><i class="opp-banner b1"></i><i class="opp-banner b2"></i><i class="opp-candle c1"></i><i class="opp-candle c2"></i></div>
    <div class="opp-scroll"><i class="opp-ribbon"></i><div class="opp-seals">${[0,1,2].map(i=>`<div class="${cardCls(i)}${i===2?' is-big':''}" style="--i:${i}" data-day="${i}">
     <span class="opp-mark opp-seal${i<state.days?' is-on':''}" data-mark="${i}">${crown}</span>
     <span class="opp-dlabel">DAY ${i+1}</span><strong>${amount(i)}</strong>${note(i)}</div>`).join('')}</div></div>
    `;
  }
 };

 // All times are measured from first presentation, including the opening tilt.
 // The day rate is independent of the operator and of any server response time.
 const DURATIONS=[2540,3290,4390], CONTACT=[1250,1620,2030];
 const ENDINGS={hound:'TREASURE FOUND',lupa:'BIG TREAT!',nitrate:'MAXIMUM PRESSURE',tavi:'WISH CAPTURED',cassian:'ROYAL APPROVAL',kurone:'TRENDING #1'};
 const NAMES={hound:['TRACK FOUND','TRAIL CONFIRMED'],lupa:['FIRST STAMP','FRESH BATCH'],nitrate:['VALVE OPEN','PRESSURE HIGH'],tavi:['FIRST LIGHT','TWIN LIGHTS'],cassian:['FIRST SEAL','DECREE SIGNED'],kurone:['10 VIEWERS','20 VIEWERS']};
 const caption=(op,i)=>i===2?ENDINGS[op]:NAMES[op][i];
 let closing=false,opening=false,controller=null,started=0;
 const sound=(id,cue,d)=>{try{window.RPG_SFX?.operatorPass?.(id,cue,d)}catch{}};
 const field=()=>root?.querySelector('.opp-stage');
 function fit(){
  if(!root)return;
  const scale=Math.min(__uiW()/W,__uiH()/H);
  field().style.setProperty('--s',String(scale*.95));
 }
 function center(base,el){
  const area=__uiBox(base),box=__uiBox(el),z=area.width/W||1;
  return {x:(box.left+box.width/2-area.left)/z,y:(box.top+box.height/2-area.top)/z};
 }
 function forest(night){
  // Cut paper silhouettes in two depth planes. One path per plane.
  let result='';
  for(let j=0;j<2;j++){
   let path='';
   for(let k=0;k<=20;k++){
    const x=k*68-j*41,h=80+((k*89+j*43)%210)+Math.abs(k-10)*10;
    const y=(night?535:486)+j*107,w=h*.22;
    path+='M'+x+' '+(y-h)+'l'+[-w*.56,h*.42,w*.18,0,-w*.4,h*.32,w*.25,-4,-w*.49,h*.32,2.04*w,0,-w*.49,-h*.32,w*.25,4,-w*.4,-h*.32,w*.18,0].join(' ')+'Z';
   }
   result+='<path d="'+path+'" opacity="'+(j ? .85 : .46)+'" fill="'+(night?'#081526':'#0c1513')+'"/>';
  }
  return '<svg class="opp-forest" viewBox="0 0 1280 720" aria-hidden="true">'+result+'</svg>';
 }
 function detail(op){
  if(op==='hound'||op==='tavi')return forest(op==='tavi')+'<i class="opp-rays"></i>';
  if(op==='nitrate')return '<i class="opp-conduit"></i><i class="opp-siren"></i>';
  if(op==='lupa')return '<i class="opp-bakery-light"></i>'+dots(full()?22:6,'opp-flour',[10,110,1200,430]);
  if(op==='cassian')return '<i class="opp-arch"></i>';
  return '<i class="opp-voice"></i>';
 }
 function render(enter=false,receipt=-1){
  const t=theme(),stage=field();if(!t||!stage)return;
  const op=state.operator,n=state.days,done=n>=3,shown=receipt>=0;
  stage.className='opp-stage opp-'+op+(done?' is-complete':'')+(enter&&!reduced()?' is-enter':'')+(shown?' has-receipt':'');
  stage.dataset.day=String(Math.min(3,shown?receipt+1:n+1));
  stage.dataset.level=String(n);
  const artwork=LAYOUT[op]();
  // Keep the original illustration outside the effect camera.
  stage.innerHTML='<div class="opp-world">'+artwork+'<i class="opp-spot"></i></div>'+sticker('is-'+op)+
   '<div class="opp-head"><span class="opp-badge">OPERATOR PASS <i></i> '+esc(t.name)+'</span><h2 id="opp-title">'+esc(t.title)+'</h2></div>'+
   '<div class="opp-progress" aria-label="'+n+' of 3 days claimed">'+[0,1,2].map(i=>'<i class="'+(i<n?'is-on':'')+'"></i>').join('')+'<b>'+n+' / 3</b></div>'+
   '<i class="opp-vignette" aria-hidden="true"></i><i class="opp-frame" aria-hidden="true"></i>'+
   '<div class="opp-receipt" role="status"><div><small></small><strong></strong></div><span>'+coinImg()+'<b></b> GUILD COINS</span></div>'+
   '<button type="button" class="opp-close" data-sfx="off" aria-label="Close the operator pass">×</button>';
  stage.querySelector('.opp-bg').insertAdjacentHTML('beforeend',detail(op));
  if(op==='cassian')stage.querySelector('.opp-scroll').insertAdjacentHTML('beforeend','<span class="opp-writing"></span>');
  if(op==='kurone')stage.querySelector('.opp-ptime').insertAdjacentHTML('afterend','<div class="opp-view"><i></i> LIVE &nbsp; <b>'+n*10+'</b> VIEWERS</div>');
  stage.querySelector('.opp-close').addEventListener('click',close);
  if(shown)stampReceipt(stage,op,receipt);
 }
 function stampReceipt(stage,op,i){
  const info=stage.querySelector('.opp-receipt');
  info.querySelector('small').textContent='DAY 0'+(i+1)+(i===2?'    /    PASS COMPLETE':'    /    REWARD');
  info.querySelector('strong').textContent=caption(op,i);
  info.querySelector('b').textContent='+'+amount(i);
  stage.classList.add('has-receipt');
  if(op==='cassian')stage.querySelector('.opp-writing').textContent=['Witnessed','By my hand','By royal decree'][i];
 }
 function updateProgress(stage,i){
  const p=stage.querySelector('.opp-progress');
  p.querySelectorAll('i')[i].classList.add('is-on','is-new');
  p.querySelector('b').textContent=(i+1)+' / 3';
  p.setAttribute('aria-label',(i+1)+' of 3 days claimed');
  stage.dataset.level=String(i+1);
  if(i===2)stage.classList.add('is-complete');
  const card=stage.querySelector('[data-day="'+i+'"]');
  card.classList.remove('is-ready','is-claiming');card.classList.add('is-done');
  const note=card.querySelector('.opp-note');note.textContent=theme().done;note.className='opp-note is-done';
  const next=stage.querySelector('[data-day="'+(i+1)+'"]');
  if(next){next.classList.remove('is-locked');next.classList.add('is-tomorrow');next.insertAdjacentHTML('beforeend','<span class="opp-note">TOMORROW</span>')}
 }
 function skipButton(on){
  const b=root?.querySelector('.opp-close');if(!b)return;
  b.textContent=on?'SKIP  ›':'×';b.classList.toggle('is-skip',on);
  b.setAttribute('aria-label',on?'Skip animation':'Close the operator pass');
 }
 const keys=e=>{
  if(!root||window.RPG_ACQUIRE?.isOpen?.())return;
  if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();e.stopPropagation();if(e.key==='Escape')close();else root.querySelector('.opp-close')?.focus()}
 };
 function close(){
  if(!root||closing||window.RPG_ACQUIRE?.isOpen?.())return;
  if(busy){
   if(controller&&!controller.signal.aborted){
    controller.abort();
    const b=root.querySelector('.opp-close');b.textContent='…';b.setAttribute('aria-label','Waiting for the reward');
   }
   return;
  }
  closing=true;
  const el=root;el.classList.add('is-exiting');sfx('back');
  const finish=()=>{
   if(el!==root)return;
   removeEventListener('resize',fit);removeEventListener('keydown',keys,true);
   el.remove();root=null;closing=false;
   if(state?.preview)state=null;
   try{lastFocus?.focus?.({preventScroll:true})}catch{}
  };
  if(reduced())finish();else setTimeout(finish,190);
 }
 function attach(){
  ensureCss();lastFocus=document.activeElement;
  root=document.createElement('div');root.className='opp-overlay';
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','opp-title');
  root.innerHTML='<div class="opp-stage"></div>';
  document.body.appendChild(root);fit();addEventListener('resize',fit);addEventListener('keydown',keys,true);
  started=performance.now();render(true);root.querySelector('.opp-close')?.focus({preventScroll:true});
  sfx('panelOpen');
 }
 async function open(o={}){
  if(root||opening)return;
  if(o.preview){attach();void previewPlay();return;}
  opening=true;
  try{await load(true);}finally{opening=false}
  if(!state||!theme()||state.locked||root)return;
  if((o.auto||o.replay)&&(!document.querySelector('#overlay.mode-select-active .ak-home-hud')||!quiet())){autoKey='';return;}
  if(state.canClaim){attach();void claim(state.days);return}
  if(seenKey()&&seenKey()!==seen()){void replay();return}
  if(!o.auto&&!o.replay)attach();
 }
 // Single cancellable presentation. Skip never cancels, repeats, or invents a server claim.
 function play(stage,op,i,signal){
  if(signal.aborted||reduced())return Promise.resolve(false);
  return new Promise(resolve=>{
   const world=stage.querySelector('.opp-world'),one=q=>stage.querySelector(q);
   const card=one('[data-day="'+i+'"]'),mark=one('[data-mark="'+i+'"]');
   const hit=CONTACT[i],duration=DURATIONS[i],final=i===2,lite=!full();
   const base=Math.max(started,performance.now()-440);
   const tasks=[],timers=[],anim=[];
   let ended=false;
   const cue=(ms,fn)=>tasks.push([ms,fn]);
   const stop=ok=>{
    if(ended)return;ended=true;
    timers.forEach(clearTimeout);signal.removeEventListener('abort',cancel);
    document.removeEventListener('visibilitychange',visibility);window.removeEventListener('ta-motion-change',qualityChange);
    if(!ok)anim.forEach(a=>a.cancel());
    resolve(ok);
   };
   const cancel=()=>stop(false),visibility=()=>{if(document.hidden)cancel()},qualityChange=()=>{if(reduced())cancel()};
   signal.addEventListener('abort',cancel,{once:true});
   document.addEventListener('visibilitychange',visibility);
   window.addEventListener('ta-motion-change',qualityChange);
   function move(el,frames,ms,easing='cubic-bezier(.19,.78,.31,1)',delay=0,hold=false){
    if(!el?.animate)return;
    const a=el.animate(frames,{duration:ms,delay,easing,fill:hold?'both':'backwards'});
    anim.push(a);
   }
   function add(parent,cls,html=''){
    const el=document.createElement('span');el.className=cls;el.setAttribute('aria-hidden','true');
    if(html)el.innerHTML=html;parent.appendChild(el);return el;
   }
   function position(el,p){el.style.left=p.x+'px';el.style.top=p.y+'px';return el}
   // Ballistic fragments, flour, fireflies and chat float using the same bounded emitter.
   function emit(point,kind,count){
    const n=lite?Math.min(count,5):count;
    for(let k=0;k<n;k++){
     const a=(k+.3)*2.39996,r=49+(k*43%114),high=kind==='steam'||kind==='chat';
     const x=Math.cos(a)*r,y=high?-135-(k*13%94):Math.sin(a)*r*.59-36;
     const el=position(add(world,'opp-bit bit-'+kind),point);
     const size=kind==='glass'?12+(k%5)*4:kind==='steam'?50+k%4*17:4+k%5;
     el.style.setProperty('--sz',size+'px');
     if(kind==='chat')el.textContent=['♥','GG','+1','★','!!'][k%5];
     const spin=(k%2?1:-1)*(kind==='chat'?14:kind==='glass'?172:42);
     const drop=kind==='glass'?149:kind==='flour'?58:0;
     move(el,[{opacity:0,transform:'scale(.25)'},{opacity:1,offset:.15},
       {offset:.5,opacity:.86,transform:'translate('+x*.67+'px,'+(y*.72-19)+'px) rotate('+spin*.48+'deg) scale(1)'},
       {opacity:0,transform:'translate('+x+'px,'+(y+drop)+'px) rotate('+spin+'deg) scale('+(kind==='steam'?2.1:.72)+')'}],
       660+(k%6)*75,'linear',(k%7)*(high?55:12),true);
    }
   }
   function coinTrail(el){
    const from=center(stage,el),to=center(stage,one('.opp-receipt .opp-coin'));
    const n=lite?3:5+i*2;
    for(let k=0;k<n;k++){
     const token=position(add(stage,'opp-token',coinImg()),from);
     const dx=to.x-from.x,dy=to.y-from.y,offset=(k-n/2)*22;
     const mid=-Math.min(152,from.y*.58)+Math.abs(offset)*.42;
     move(token,[{opacity:0,transform:'translate(0,0) scale(.3)'},{opacity:1,offset:.15},
      {offset:.38,transform:'translate('+(dx*.24+offset)+'px,'+mid+'px) rotateY(165deg) scale(1.04)'},
      {offset:.88,opacity:1},{opacity:0,transform:'translate('+dx+'px,'+dy+'px) rotateY(360deg) scale(.64)'}],
      520,'cubic-bezier(.35,.06,.66,1)',k*35,true);
    }
   }
   const focus={hound:mark,lupa:mark,nitrate:one('.opp-gauge'),tavi:one('.opp-jar'),cassian:mark,kurone:one('.opp-phone')}[op]||card;
   cue(450,()=>{
    stage.classList.remove('is-enter');card.classList.add('is-claiming');
    const p=center(world,focus);
    world.style.setProperty('--fx',p.x+'px');world.style.setProperty('--fy',p.y+'px');
    stage.classList.add('is-focusing');
    if(!lite)move(world,[{scale:1},{offset:.52,scale:final?1.045:1.022},{offset:.73,scale:final?1.045:1.022},{scale:1}],hit+520,'ease-in-out');
    sound(op,'start',i);
   });
   let rewardOrigin=focus;
   if(op==='hound'){
    const steps=Array.from(stage.querySelectorAll('.opp-step[data-seg="'+i+'"]'));
    steps.forEach((s,k)=>cue(480+k*(hit-930)/steps.length,()=>{
     s.classList.add('is-walk');if(!(k%2))sound(op,'step',i);
    }));
    let lens;
    cue(hit-440,()=>{
     const p=center(world,mark);
     lens=position(add(world,'opp-glass-tool',magnifier),p);
     move(lens,[{opacity:0,transform:'translate(165px,-68px) rotate(-27deg)'},{opacity:1,offset:.35},
      {transform:'translate(-6px,7px) rotate(4deg)',offset:.82},{transform:'none'}],440,'ease-out');
    });
    cue(hit,()=>{
     mark.classList.add('is-lit');
     const zoom=add(lens,'opp-lens-image',boot);
     zoom.style.rotate=mark.style.getPropertyValue('--r');
     move(zoom,[{opacity:0,scale:.54},{opacity:1,scale:1.08},{scale:1}],235);
     emit(center(world,mark),'gold',8+i*4);
     card.classList.add('is-found');
     if(final){const box=add(card,'opp-cache','<i></i><b></b>');move(box,[{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],240)}
    });
    cue(hit+(final?880:430),()=>{move(lens,[{opacity:1},{opacity:0,translate:'-15px -12px'}],215,'ease-in',0,true)});
   }
   if(op==='lupa'||op==='cassian'){
    const royal=op==='cassian';
    let tool;
    if(royal)cue(hit-605,()=>{
     mark.classList.add('is-pouring');
     const drop=add(mark,'opp-wax');
     move(drop,[{scale:'.1 1.6',translate:'0 -102px'},{offset:.42,scale:'.24 .5',translate:'0 -4px'},
      {offset:.57,scale:'1 .62',translate:'0 0'},{scale:'.94 .94'}],585,'ease-in-out',0,true);
    });
    cue(hit-365,()=>{
     const p=center(world,mark);
     tool=position(add(world,'opp-tool '+(royal?'is-seal':'is-rubber'),royal?sealTool:rubber),p);
     move(tool,[{opacity:0,transform:'translateY(-138px) rotate(-11deg)'},{opacity:1,offset:.28},{transform:'translateY(0) scaleY(.97)'}],365,'cubic-bezier(.54,0,.84,.24)',0,true);
    });
    cue(hit,()=>{
     if(royal){mark.querySelector('.opp-wax')?.remove();mark.classList.remove('is-pouring');mark.classList.add('is-on','is-press')}
     else{mark.innerHTML='<span class="opp-pawdrop">'+paw+'<i class="opp-ink"></i></span>';mark.classList.add('is-inked')}
     const paper=one(royal?'.opp-scroll':'.opp-lupa-card');
     move(paper,[{translate:'0 0'},{translate:'0 4px',offset:.13},{translate:'0 -1px',offset:.45},{translate:'0 0'}],215);
     emit(center(world,mark),royal?'gold':'flour',9+5*i);
     if(royal){one('.opp-writing').textContent=['Witnessed','By my hand','By royal decree'][i];one('.opp-writing').classList.add('is-signed')}
     if(final)paper.classList.add('is-gilded');
    });
    cue(hit+145,()=>move(tool,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-125px) rotate(6deg)'}],315,'ease-in',0,true));
   }
   if(op==='nitrate'){
    const g=one('.opp-gauge'),needle=one('.opp-needle');
    cue(520,()=>{
     needle.classList.remove('is-shake');
     const start=[-80,-55,0][i],target=[-55,0,62][i];
     needle.style.setProperty('--a',target+'deg');
     move(needle,[start,start+7,start+2,target+6,target-2,target].map((d,k)=>({rotate:d+'deg',offset:[0,.17,.25,.82,.94,1][k]})),hit-520,'ease-in-out');
     stage.classList.add('is-pressure');
    });
    cue(hit,()=>{
     stage.classList.remove('is-pressure');one('.opp-lamp').classList.remove('is-on');
     g.classList.add('is-vent');one('.opp-gauge-n').textContent=(i+1)+' / 3';
     stage.querySelectorAll('.opp-pipe').forEach(p=>p.classList.add('is-vent'));
     emit({x:522,y:285},'steam',4+i*2);emit({x:807,y:290},'steam',4+i*2);
     if(final){
      g.classList.add('is-pop');g.insertAdjacentHTML('beforeend',crack);
      emit(center(world,g),'glass',24);
     }
    });
   }
   if(op==='tavi'){
    const wild=one('.opp-fly.is-wild'),jar=one('.opp-jar'),lid=one('.opp-lid');
    cue(485,()=>{
     wild.classList.add('is-flying');
     const from=center(world,wild),p=center(world,mark),mouth=center(world,lid);
     const frame=(x,y,deg,offset)=>({transform:'translate('+(x-from.x)+'px,'+(y-from.y)+'px) rotate('+deg+'deg)',offset});
     move(lid,[{transform:'none'},{transform:'translate(58px,-34px) rotate(19deg)',offset:.35},{transform:'translate(58px,-34px) rotate(19deg)',offset:.82},{transform:'none'}],hit-370,'ease-in-out');
     move(wild,[frame(from.x,from.y,0,0),frame(784,161,-14,.21),frame(664,144,-28,.43),frame(mouth.x,mouth.y,7,.62),frame(p.x-24,p.y-47,15,.84),frame(p.x,p.y,0,1)],hit-485,'ease-in-out',0,true);
    });
    cue(hit,()=>{
     mark.classList.add('is-in');wild.remove();one('.opp-glow').style.setProperty('--g',String(i+1));
     jar.classList.add('is-caught');stage.classList.add('is-lit');
     emit(center(world,mark),'wish',8+5*i);
     if(i===1){
      const pair=Array.from(stage.querySelectorAll('.opp-glass .opp-fly.is-in'));
      const p=pair.map(e=>center(world,e));
      pair.forEach((e,k)=>{
       const dx=(p[1-k].x-p[k].x)/2,dy=(p[1-k].y-p[k].y)/2;
       move(e,Array.from({length:17},(_,j)=>{
        const a=j/8*Math.PI;
        return {translate:(dx*(1-Math.cos(a))+dy*Math.sin(a))+'px '+(dy*(1-Math.cos(a))-dx*Math.sin(a))+'px'};
       }),1150,'ease-in-out');
      });
     }
     if(final){
      // Two composited SVG planes give depth without a per-light update loop.
      for(let j=0;j<(lite?1:2);j++){
       const count=lite?25:104,numbers=R(count*3+17*j);
       const stars=Array.from({length:count},(_,k)=>'<circle cx="'+Math.floor(numbers[k*3]*1280)+'" cy="'+Math.floor(126+numbers[k*3+1]*545)+'" r="'+(1+numbers[k*3+2]*(2+j)).toFixed(1)+'"/>').join('');
       one('.opp-bg').insertAdjacentHTML('beforeend','<svg class="opp-swarm swarm-'+j+'" viewBox="0 0 1280 720">'+stars+'</svg>');
      }
     }
    });
   }
   if(op==='kurone'){
    const phone=one('.opp-phone'),list=one('.opp-notifs');
    cue(460,()=>{phone.classList.add('is-buzz');sound(op,'buzz',i)});
    if(i)cue(670,()=>sound(op,'buzz',i));
    cue(hit-535,()=>{
     phone.classList.remove('is-buzz','is-asleep');phone.classList.add('is-wake');
     stage.classList.add('is-online');sound(op,'wake',i);
    });
    cue(hit-245,()=>{
     list.insertAdjacentHTML('afterbegin',notif(i,true));rewardOrigin=list.firstElementChild;
    });
    for(let k=1;k<=10;k++)cue(hit-105+k*50,()=>{one('.opp-view b').textContent=String(i*10+k)});
    cue(hit,()=>{
     rewardOrigin.classList.add('is-hot');emit({x:873,y:444},'chat',5+4*i);
     if(i)emit({x:496,y:400},'chat',4+i*2);
    });
    if(final)cue(hit+470,()=>{
     phone.classList.add('is-trend');list.insertAdjacentHTML('beforebegin','<span class="opp-trend is-pop">TRENDING #1</span>');
    });
   }
   cue(hit,()=>{
    stage.classList.add('is-struck');sound(op,'hit',i);
    if(!lite)move(card,[{scale:1},{scale:1.034,offset:.22},{scale:1}],315);
   });
   const collect=hit+[210,360,610][i];
   cue(collect,()=>{
    stage.classList.remove('is-focusing');
    stampReceipt(stage,op,i);
    coinTrail(rewardOrigin);
    if(final)sound(op,'finish',i);
   });
   cue(collect+530,()=>{
    updateProgress(stage,i);sound(op,'coin',i);
    move(one('.opp-receipt b'),[{scale:1},{scale:1.15},{scale:1}],230);
   });
   cue(duration-205,()=>stage.classList.add('is-transfer'));
   cue(duration,()=>stop(true));
   for(const [ms,fn] of tasks.sort((a,b)=>a[0]-b[0])){
    timers.push(setTimeout(()=>{
     if(ended)return;
     if(!stage.isConnected||reduced()){cancel();return}
     try{fn()}catch(error){console.warn('Pass effect skipped',error);cancel()}
    },Math.max(0,base+ms-performance.now())));
   }
  });
 }

 function begin(){
  busy=true;controller=new AbortController();skipButton(true);
  return controller.signal;
 }
 async function present(i,op,signal){
  try{return await play(field(),op,i,signal)}
  catch(error){console.warn('Pass presentation skipped',error);return false}
 }
 function complete(i,played){
  if(!played)render(false,i);
  const stage=field();
  setTimeout(()=>stage?.classList.remove('is-transfer'),420);
  controller=null;busy=false;skipButton(false);
  root.querySelector('.opp-close')?.focus({preventScroll:true});
 }
 async function claim(i){
  if(busy||!root||!state)return;
  const signal=begin(),op=state.operator,key=op+':'+state.today+':'+i;
  let r;
  try{
   r=await call('/api/oppass/claim',{operator:op});
   if(!r?.ok)throw Error('Please reconnect and try again.');
  }catch(e){
   controller=null;busy=false;failKey=key;failKeyAt=Date.now();skipButton(false);
   const stage=field();
   stage?.insertAdjacentHTML('beforeend','<p class="opp-error" role="alert">'+esc(String(e?.message||e))+'</p>');
   setTimeout(()=>stage?.querySelector('.opp-error')?.remove(),5000);
   void load(true);return;
  }
  if(!root||state.operator!==op){controller=null;busy=false;close();return}
  const played=!r.already&&await present(i,op,signal);
  state={...state,days:r.days,last:r.last,coins:r.coins,canClaim:false};stateAt=Date.now();
  if(r.already){render();complete(i,true)}else complete(i,played);
  if(r&&!r.already&&r.gained>0)window.RPG_ACQUIRE?.add([{kind:'coins',amount:r.gained,coinBalance:r.coins}],{now:true});
  if(r)markSeen(`${op}:${r.days}:${r.last}`);
  try{window.dispatchEvent(new CustomEvent('rpg:coins',{detail:{coins:r.coins}}))}catch{}
 }
 // Previously granted rewards may be replayed once. This path never calls the claim API.
 async function replay(){
  if(busy||root||!state)return;
  const real=state,k=seenKey(),i=real.days-1,gained=Number(real.rewards?.[i]??[1000,1000,2000][i]);
  state={...real,days:i,last:'',canClaim:true};attach();
  const played=await present(i,real.operator,begin());
  state=real;complete(i,played);
  if(gained>0)window.RPG_ACQUIRE?.add([{kind:'coins',amount:gained}],{now:true});
  markSeen(k);
 }
 async function previewPlay(){
  if(busy||!root||!state?.preview)return;
  const i=state.days,played=await present(i,state.operator,begin());
  state={...state,days:i+1,last:state.today,canClaim:false};complete(i,played);
  window.RPG_ACQUIRE?.add([{kind:'coins',amount:[1000,1000,2000][i]}],{now:true});
 }
 function preview(op,day=0){
  if(!Object.prototype.hasOwnProperty.call(THEMES,op)||root||opening||busy||window.RPG_ACQUIRE?.isOpen?.())return false;
  const i=Math.max(0,Math.min(2,Math.trunc(Number(day)||0)));
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo'}).format(new Date());
  state={ok:true,preview:true,operator:op,days:i,last:'',today,rewards:[1000,1000,2000],rules:'ok',locked:false,canClaim:true};stateAt=Date.now();
  void open({preview:true});return true;
 }
 window.RPG_OPPASS=Object.freeze({open,close,load,preview,themes:()=>Object.keys(THEMES),state:()=>state});
})();
