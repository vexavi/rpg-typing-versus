/* Operator pass (student side), v148.100 to v148.106.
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
 const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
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

 function ensureCss(){if(document.getElementById('opp-css'))return;const l=document.createElement('link');l.id='opp-css';l.rel='stylesheet';l.href='operator-pass.css?v=8';document.head.appendChild(l);}
 async function load(force=false){
  if(!online())return state;
  if(!force&&state&&Date.now()-stateAt<60000)return state;
  if(loading)return loading;
  loading=call('/api/oppass/state',force?{fresh:true}:{}).then(s=>{state=s?.ok?s:state;stateAt=Date.now();if(root)render();return state;})
   .catch(e=>{console.info('Operator pass:',e?.message||e);return state;}).finally(()=>{loading=null;});
  return loading;
 }
 const theme=()=>THEMES[state?.operator]||null;

 // v148.102 a log-in reward with no button: when the game is opened on a new day (or the day turns while it is open),
 // the pass opens on Mode Select as soon as nothing else is on screen, plays the day's moment, shows ITEMS ACQUIRED,
 // then stays open. If the game was closed before the player saw it, it replays (display only) the next time.
 const SEEN='rpgOpPassSeen';
 const seenKey=()=>state?.operator&&state.days>0&&state.last===state.today?`${state.operator}:${state.days}:${state.today}`:'';
 function seen(){try{return localStorage.getItem(SEEN)||'';}catch(_){return '';}}
 function markSeen(k){try{if(k)localStorage.setItem(SEEN,k);}catch(_){}}
 let onMode=false,autoKey='',failKey='';
 const needsCheck=()=>!state||(state.operator&&state.days<3&&state.last!==state.today);
 // v148.103 locked until Normal Mode Stage 1 is cleared once: nothing shows. The moment the clear is saved, check again.
 addEventListener('rpg:progress',e=>{if(state?.locked&&(e.detail?.normal_stage1||e.detail?.normal_clear))void load(true);});
 function quiet(){
  if(document.visibilityState==='hidden'||root||busy)return false;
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
  if(online()&&(!state||Date.now()-stateAt>60000||(!was&&needsCheck())))void load(!was&&!!state);
  const key=state?.canClaim?`${state.operator}:${state.today}:${state.days}`:'';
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
   const pos=[[150,300],[470,330],[750,96]];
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
    ${sticker('is-hound')}`;
  },
  lupa(){
   return `<div class="opp-bg" aria-hidden="true"><i class="opp-shelf s1"></i><i class="opp-shelf s2"></i>${dots(12,'opp-bokeh',[0,0,1280,420])}</div>
    <div class="opp-lupa-card"><span class="opp-card-head">STAMP CARD</span>
     ${[0,1,2].map(i=>`<div class="${cardCls(i)}${i===2?' is-big':''}" style="--i:${i}" data-day="${i}">
      <span class="opp-mark opp-stampspot" data-mark="${i}">${i<state.days?paw:i===2?'<em>BIG<br>TREAT</em>':coinImg()}</span>
      <span class="opp-dlabel">DAY ${i+1}</span><strong>${amount(i)}</strong>${note(i)}</div>`).join('')}
    </div>${sticker('is-lupa')}`;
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
    ${sticker('is-nitrate')}`;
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
    ${sticker('is-tavi')}`;
  },
  kurone(){
   const n=Math.min(3,state.days),asleep=n<3&&dayState(n)==='ready';
   const stack=[0,1,2].filter(i=>i<state.days).reverse().map(i=>notif(i)).join('');
   return `<div class="opp-bg" aria-hidden="true"><i class="opp-kglow"></i>${dots(16,'opp-kspark',[40,120,1200,560])}</div>
    <div class="opp-rows">${[0,1,2].map(i=>`<div class="${cardCls(i)} opp-row" style="--i:${i}" data-day="${i}">
     ${coinImg()}<span class="opp-rtext"><span class="opp-dlabel">DAY ${i+1}</span><strong>${amount(i)}</strong></span>${note(i)}</div>`).join('')}</div>
    <div class="opp-phone${asleep?' is-asleep':''}${n>=3?' is-trend':''}" aria-hidden="true"><i class="opp-buzz l"></i><i class="opp-buzz r"></i>
     <div class="opp-screen"><i class="opp-island"></i><span class="opp-pdate">${esc(phoneDate(state.today))}</span><span class="opp-ptime">${esc(phoneTime())}</span>
      ${n>=3?'<span class="opp-trend">TRENDING #1</span>':''}<div class="opp-notifs">${stack}</div>
      <span class="opp-pbtn l"><svg viewBox="0 0 24 24"><path d="M9 2h6v5l-1.5 3v11a1.5 1.5 0 0 1-3 0V10L9 7z"/></svg></span><span class="opp-pbtn r"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4" fill="#2a0f33"/></svg></span><i class="opp-homebar"></i>
      <i class="opp-sleep"></i></div></div>
    ${sticker('is-kurone')}`;
  },
  cassian(){
   return `<div class="opp-bg" aria-hidden="true"><i class="opp-banner b1"></i><i class="opp-banner b2"></i><i class="opp-candle c1"></i><i class="opp-candle c2"></i></div>
    <div class="opp-scroll"><i class="opp-ribbon"></i><div class="opp-seals">${[0,1,2].map(i=>`<div class="${cardCls(i)}${i===2?' is-big':''}" style="--i:${i}" data-day="${i}">
     <span class="opp-mark opp-seal${i<state.days?' is-on':''}" data-mark="${i}">${crown}</span>
     <span class="opp-dlabel">DAY ${i+1}</span><strong>${amount(i)}</strong>${note(i)}</div>`).join('')}</div></div>
    ${sticker('is-cassian')}`;
  }
 };

 let entered='';
 function render(){
  if(!root)return;
  const t=theme(),stage=root.querySelector('.opp-stage');
  if(!t){close();return;}
  const done=state.days>=3,enter=entered!==state.operator;entered=state.operator;
  stage.className=`opp-stage opp-${state.operator}${done?' is-complete':''}${enter?' is-enter':''}`;
  stage.innerHTML=`${LAYOUT[state.operator]()}
   <div class="opp-head"><span class="opp-badge">OPERATOR PASS · ${esc(t.name)}</span><h2 id="opp-title">${esc(t.title)}</h2></div>
   <div class="opp-progress" aria-label="${Math.min(3,state.days)} of 3 days claimed">${[0,1,2].map(i=>`<i class="${i<state.days?'is-on':''}"></i>`).join('')}<b>${Math.min(3,state.days)} / 3</b></div>
   ${done?'<div class="opp-complete"><span>COMPLETE</span></div>':''}
   <i class="opp-vignette" aria-hidden="true"></i><i class="opp-frame" aria-hidden="true"></i>
   <button type="button" class="opp-close" aria-label="Close the operator pass">✕</button>`;
  stage.querySelector('.opp-close').addEventListener('click',close);
  if(enter)setTimeout(()=>stage.classList.remove('is-enter'),1600);
 }
 function fit(){
  if(!root)return;
  const s=Math.min(__uiW()/W,__uiH()/H);
  root.querySelector('.opp-stage').style.setProperty('--s',String(Math.max(.3,s)));
 }
 const keys=e=>{if(e.key==='Escape'&&root&&!busy&&!window.RPG_ACQUIRE?.isOpen?.()){e.preventDefault();close();}};
 async function open(o={}){
  if(root)return;
  ensureCss();lastFocus=document.activeElement;entered='';
  root=document.createElement('div');root.className='opp-overlay';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','opp-title');
  root.innerHTML='<div class="opp-stage"></div>';
  document.body.appendChild(root);fit();addEventListener('resize',fit);addEventListener('keydown',keys,true);
  sfx('panelOpen');
  if(state)render();
  if(o.preview){render();root.querySelector('.opp-close')?.focus({preventScroll:true});void previewPlay();return;}
  await load(true);
  if(!root)return;
  if(o.replay&&!state?.canClaim&&seenKey()&&seenKey()!==seen()){void replay();return;}
  render();root.querySelector('.opp-close')?.focus({preventScroll:true});
  if(state?.canClaim)void claim(state.days,{delay:1300});
 }
 function close(){
  if(!root)return;removeEventListener('resize',fit);removeEventListener('keydown',keys,true);
  root.remove();root=null;busy=false;sfx('back');try{lastFocus?.focus?.({preventScroll:true});}catch(_){}
 }

 // ---- Claim: themed moment on the day's mark, light ring + sparkles, then ITEMS ACQUIRED (like every other reward)
 const wait=ms=>new Promise(r=>setTimeout(r,reduced()?0:ms));
 function local(stage,el){const sb=__uiBox(stage),s=sb.width/W||1,b=__uiBox(el);return {x:(b.left+b.width/2-sb.left)/s,y:(b.top+b.height/2-sb.top)/s,s};}
 function flash(stage,at){
  if(reduced()||!at)return;
  const {x,y}=local(stage,at),bits=document.createElement('div');bits.className='opp-fx';bits.style.cssText=`left:${x}px;top:${y}px`;
  bits.innerHTML='<i class="opp-ring"></i><i class="opp-ring r2"></i>'+Array.from({length:14},(_,k)=>{const a=k/14*Math.PI*2,d=70+(k%3)*38;
   return `<i class="opp-spark" style="--dx:${(Math.cos(a)*d).toFixed(0)}px;--dy:${(Math.sin(a)*d).toFixed(0)}px;animation-delay:${(k%4)*30}ms"></i>`;}).join('');
  stage.appendChild(bits);setTimeout(()=>bits.remove(),1200);
  stage.classList.remove('is-shake');void stage.offsetWidth;stage.classList.add('is-shake');
 }
 function confetti(stage){
  if(reduced())return;
  const box=document.createElement('div');box.className='opp-confetti';
  const r=R(150);box.innerHTML=Array.from({length:48},(_,k)=>`<i style="left:${(r[k*3]*100).toFixed(1)}%;--d:${(1.6+r[k*3+1]*1.4).toFixed(2)}s;animation-delay:${(r[k*3+2]*.6).toFixed(2)}s;--r:${(r[k]*720-360).toFixed(0)}deg"></i>`).join('');
  stage.appendChild(box);setTimeout(()=>box.remove(),3400);
 }
 function coinPour(stage,at){
  if(reduced()||!at)return;
  const {x,y}=local(stage,at),box=document.createElement('div');box.className='opp-fx opp-pour';box.style.cssText=`left:${x+100}px;top:${y}px`;
  const r=R(40);box.innerHTML=Array.from({length:9},(_,k)=>`<img src="${esc(media(COIN))}" alt="" style="--dx:${(r[k]*260-130).toFixed(0)}px;--dy:${(-120-r[k+9]*150).toFixed(0)}px;animation-delay:${k*45}ms">`).join('');
  stage.appendChild(box);setTimeout(()=>box.remove(),1400);
 }
 function toolAt(stage,el,html,cls){
  const {x,y}=local(stage,el),t=document.createElement('span');t.className='opp-tool '+cls;t.innerHTML=html;t.style.cssText=`left:${x}px;top:${y}px`;stage.appendChild(t);return t;
 }
 async function moment(stage,i){
  let mark=stage.querySelector(`[data-mark="${i}"]`);const card=stage.querySelector(`.opp-day[data-day="${i}"]`);
  stage.classList.add('is-claiming');card?.classList.add('is-claiming');
  stage.querySelector('.opp-sticker')?.classList.add('is-react');
  const op=state.operator;
  if(op==='hound'){
   const steps=[...stage.querySelectorAll(`.opp-step[data-seg="${i}"]`)];
   for(const s of steps){s.classList.add('is-walk');sfx('tick');await wait(110);}
   await wait(150);
   const {x,y}=local(stage,mark),lens=document.createElement('span');lens.className='opp-lens';lens.innerHTML=magnifier;
   lens.style.setProperty('--x',`${x}px`);lens.style.setProperty('--y',`${y}px`);stage.appendChild(lens);
   sfx('whoosh');await wait(850);mark?.classList.add('is-lit');flash(stage,mark);
   card?.insertAdjacentHTML('beforeend','<span class="opp-stamp">FOUND</span>');sfx('burst');await wait(520);lens.classList.add('is-out');setTimeout(()=>lens.remove(),400);
  }else if(op==='lupa'){
   const tool=toolAt(stage,mark,rubber,'is-rubber');sfx('whoosh');await wait(420);
   mark?.insertAdjacentHTML('beforeend',`<span class="opp-pawdrop">${paw}<i class="opp-ink"></i></span>`);flash(stage,mark);sfx('burst');
   await wait(380);tool.classList.add('is-up');setTimeout(()=>tool.remove(),500);await wait(200);
  }else if(op==='nitrate'){
   const n=stage.querySelector('.opp-needle'),g=stage.querySelector('.opp-gauge');
   n?.classList.remove('is-shake');n?.style.setProperty('--a',`${[-55,0,62][i]}deg`);stage.querySelector('.opp-lamp')?.classList.remove('is-on');
   g?.classList.add('is-vent');stage.querySelectorAll('.opp-pipe').forEach(p=>p.classList.add('is-vent'));sfx('powerUp');await wait(650);
   flash(stage,mark||card);
   if(i===2){g?.classList.add('is-pop');g?.insertAdjacentHTML('beforeend',crack);sfx('burst');await wait(420);}
   await wait(200);
  }else if(op==='tavi'){
   const wild=stage.querySelector('.opp-fly.is-wild');
   if(wild&&mark){const a=local(stage,wild),b=local(stage,mark);
    wild.style.setProperty('--tx',`${b.x-a.x}px`);wild.style.setProperty('--ty',`${b.y-a.y}px`);wild.classList.add('is-catch');}
   sfx('whoosh');await wait(900);mark?.classList.add('is-in');wild?.remove();
   stage.querySelector('.opp-lid')?.classList.add('is-twist');
   const g=stage.querySelector('.opp-glow');g?.style.setProperty('--g',String(i+1));flash(stage,mark);
   if(i===2)stage.classList.add('is-lit');sfx('star');await wait(520);
  }else if(op==='kurone'){
   // the phone buzzes, the screen wakes, today's notification drops in, glows, and coins burst out of it
   const phone=stage.querySelector('.opp-phone'),list=stage.querySelector('.opp-notifs');
   phone?.classList.add('is-buzz');sfx('tick');await wait(260);sfx('tick');await wait(420);
   phone?.classList.remove('is-buzz','is-asleep');phone?.classList.add('is-wake');sfx('crtOn');await wait(480);
   if(list){list.insertAdjacentHTML('afterbegin',notif(i,true));mark=list.firstElementChild;}
   sfx('item');await wait(820);
   mark?.classList.add('is-hot');flash(stage,mark);coinPour(stage,mark);sfx('burst');await wait(700);
   if(i===2&&phone){phone.classList.add('is-trend');list?.insertAdjacentHTML('beforebegin','<span class="opp-trend is-pop">TRENDING #1</span>');sfx('star');await wait(450);}
  }else if(op==='cassian'){
   const tool=toolAt(stage,mark,sealTool,'is-seal');sfx('whoosh');await wait(420);
   mark?.classList.add('is-press','is-on');flash(stage,mark);sfx('burst');await wait(380);tool.classList.add('is-up');setTimeout(()=>tool.remove(),500);await wait(200);
  }
  if(i===2){confetti(stage);sfx('fanfare');await wait(600);}
  return mark||card;
 }
 async function claim(i,o={}){
  if(busy||!root||!state)return;
  busy=true;const op=state.operator,key=`${op}:${state.today}:${state.days}`;
  const req=call('/api/oppass/claim',{operator:op}); // saved while the pass slides in
  let r=null;
  try{[r]=await Promise.all([req,wait(o.delay||0)]);}
  catch(e){busy=false;failKey=key;const m=String(e?.message||e);const stage=root?.querySelector('.opp-stage');
   stage?.insertAdjacentHTML('beforeend',`<p class="opp-error" role="alert">${esc(m)}</p>`);setTimeout(()=>stage?.querySelector('.opp-error')?.remove(),5000);
   void load(true);return;}
  if(!root||state.operator!==op){busy=false;return;}
  const stage=root.querySelector('.opp-stage');stage.classList.remove('is-enter');
  if(r&&!r.already){await moment(stage,i);await wait(1100);} // v148.101 let the moment breathe before ITEMS ACQUIRED
  state={...state,days:r.days,last:r.last,coins:r.coins,canClaim:false};stateAt=Date.now();
  busy=false;if(root){render();root.querySelector('.opp-close')?.focus({preventScroll:true});}
  // v148.101 the coins arrive the same way as every other reward: the ITEMS ACQUIRED screen
  if(r&&!r.already&&r.gained>0)window.RPG_ACQUIRE?.add([{kind:'coins',amount:r.gained}],{now:true});
  if(r)markSeen(`${op}:${r.days}:${r.last}`);
  try{window.dispatchEvent(new CustomEvent('rpg:coins',{detail:{coins:r.coins}}));}catch(_){}
 }
 // Replay of today's claim (already saved) for a player who closed the game before seeing it: display only.
 async function replay(){
  if(busy||!root||!state)return;
  busy=true;const real=state,k=seenKey(),i=real.days-1,gained=Number(real.rewards?.[i]??[1000,1000,2000][i]);
  state={...real,days:i,last:'',canClaim:true};render();root.querySelector('.opp-close')?.focus({preventScroll:true});
  await wait(1300);
  if(!root){state=real;busy=false;return;}
  const stage=root.querySelector('.opp-stage');stage.classList.remove('is-enter');
  await moment(stage,i);await wait(1100);
  state=real;busy=false;if(root){render();root.querySelector('.opp-close')?.focus({preventScroll:true});}
  if(gained>0)window.RPG_ACQUIRE?.add([{kind:'coins',amount:gained}],{now:true});
  markSeen(k);
 }
 // v148.106 Preview (operator-pass-animations.html): plays a day's moment and ITEMS ACQUIRED with a made-up state.
 // Display only: no server call, nothing saved, no seen marker.
 async function previewPlay(){
  if(busy||!root||!state?.preview)return;
  busy=true;const i=state.days;
  await wait(1300);
  if(!root){busy=false;return;}
  const stage=root.querySelector('.opp-stage');stage.classList.remove('is-enter');
  await moment(stage,i);await wait(1100);
  if(!root||!state?.preview){busy=false;return;}
  state={...state,days:i+1,last:state.today,canClaim:false};busy=false;render();root.querySelector('.opp-close')?.focus({preventScroll:true});
  window.RPG_ACQUIRE?.add([{kind:'coins',amount:[1000,1000,2000][i]}],{now:true});
 }
 function preview(op,day=0){
  if(!THEMES[op])return false;
  if(root)close();
  const i=Math.max(0,Math.min(2,Math.trunc(Number(day)||0)));
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo'}).format(new Date());
  state={ok:true,preview:true,operator:op,days:i,last:'',today,rewards:[1000,1000,2000],rules:'ok',locked:false,canClaim:true};stateAt=Date.now();
  void open({preview:true});return true;
 }
 window.RPG_OPPASS=Object.freeze({open,close,load,preview,themes:()=>Object.keys(THEMES),state:()=>state});
})();
