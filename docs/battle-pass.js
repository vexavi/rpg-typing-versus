/* v148.16 Battle Pass (student side). v148.18: new look (rewards row + exclusive portrait,
 *   Pass Missions tab) and a one-time opening animation.
 * - A "BATTLE PASS · TIER n" button in the Mode Select top bar opens the pass panel
 *   (tier progress, daily / weekly missions, the season's limited 6★).
 * - After a finished run the game calls RPG_PASS.afterRun(...); points are saved in one Firestore
 *   transaction (online-spark.js) and a short "+PP" notice shows tier-ups and coins.
 */
(function(pageClock){
 'use strict';
 const {performance,setTimeout,clearTimeout,setInterval,requestAnimationFrame}=pageClock;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Math.max(0,Math.trunc(Number(n)||0)).toLocaleString('en-US');
 let state=null,stateAt=0,loading=null,panel=null;
 const online=()=>!!(window.RPG_V68_CONNECTION?.connected&&!window.RPG_V66_DISCONNECTED&&window.ADVENTURE_PLAYER?.card_code&&window.RPG_V66?.call);
 const call=(path,body={})=>window.RPG_V66.call(path,{card_code:window.ADVENTURE_PLAYER.card_code,...body});
 function ensureCss(){if(document.getElementById('bp-css'))return;const l=document.createElement('link');l.id='bp-css';l.rel='stylesheet';l.href='battle-pass.css?v=161';document.head.appendChild(l);}
 // v158.1 a request that never answers no longer blocks loading for good (12 s timeout), and a failure waits
 // 3 s, 6 s, 12 s … (max 1 min) before the next try instead of retrying (and reading Firebase) every second.
 let failN=0,failAt=0;
 const retryWait=()=>failN?Math.min(60000,3000*2**(failN-1)):0;
 const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('timed out')),ms))]);
 // v158.3 Firebase saver: the pass only changes through this Chromebook's own runs and claims (which update it at
 // once), so it is re-checked every 30 minutes and when the Japan date changes (daily missions), not every minute.
 const jstDay=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 const stale=()=>!state||Date.now()-stateAt>30*60000||jstDay(stateAt)!==jstDay(Date.now());
 async function load(force=false){
  if(!online())return state;
  if(!force&&!stale())return state;
  if(!force&&failN&&Date.now()-failAt<retryWait())return state;
  if(loading)return loading;
  loading=withTimeout(call('/api/pass/state'),12000).then(s=>{state=s;stateAt=Date.now();failN=0;renderChip();if(panel)renderPanel();return s;})
   .catch(e=>{failN++;failAt=Date.now();console.info('Battle Pass:',e?.message||e);setTimeout(()=>{if(panel&&!state)renderPanel();},0);return state;}).finally(()=>{loading=null;});
  return loading;
 }
 const tierPP=()=>Number(state?.rules?.tierPP)||2000;
 function progress(){const p=state?.pass||{pp:0,tier:0};const into=p.pp-p.tier*tierPP();return {tier:p.tier,into,pct:Math.max(0,Math.min(100,100*into/tierPP()))};}

 // ---- Mode Select button (inside the top bar, before ONLINE)
 function renderChip(){
  const hud=document.querySelector('#overlay.mode-select-active .ak-home-hud');if(!hud)return;
  let chip=hud.querySelector('.ak-hud-pass');
  if(!chip){
   ensureCss();
   chip=document.createElement('button');chip.type='button';chip.className='ak-hud-pass';
   chip.innerHTML='<small>BATTLE PASS</small><b></b><i><s></s></i>';
   chip.addEventListener('click',open);
   hud.insertBefore(chip,hud.querySelector('.ak-hud-link'));
  }
  chip.hidden=!online();
  const pr=progress(),season=state?.config?.season||1;
  chip.querySelector('small').textContent=`S${season} BATTLE PASS`;
  chip.querySelector('b').textContent=state?`TIER ${pr.tier}`:'TIER —';
  chip.querySelector('i s').style.width=pr.pct.toFixed(1)+'%';
  chip.setAttribute('aria-label',`Battle Pass, season ${season}, tier ${pr.tier}. Open details.`);
 }
 setInterval(()=>{
  const hud=document.querySelector('#overlay.mode-select-active .ak-home-hud');
  if(!hud)return;
  if(!hud.querySelector('.ak-hud-pass'))renderChip();
  if(online()&&stale())void load();
 },1000);

 // ---- v148.18 panel: "Pass Rewards" (one reward row + the season's exclusive 6★ portrait)
 //      and "Pass Missions" (daily / weekly / per-run lists), opened by a one-time intro.
 const PASS_NAME='BATTLE PASS';
 const COIN_ART='assets/pass/coins.webp',EXCLUSIVE_PLACEHOLDER='assets/pass/exclusive-placeholder.svg';
 const media=p=>window.RPG_MEDIA?.url?.(p)||p;
 let tab='rewards',missionTab='daily';
 const JST=9*3600000;
 function untilText(ms){
  ms=Math.max(0,ms);const d=Math.floor(ms/86400000),h=Math.floor(ms%86400000/3600000),m=Math.floor(ms%3600000/60000);
  return d>0?`${d}d ${h}h`:h>0?`${h}h ${m}m`:`${Math.max(1,m)}m`;
 }
 function resets(){
  const now=Date.now(),j=new Date(now+JST),day=Date.UTC(j.getUTCFullYear(),j.getUTCMonth(),j.getUTCDate())-JST;
  const dow=(j.getUTCDay()+6)%7;
  return {daily:day+86400000-now,weekly:day+(7-dow)*86400000-now};
 }
 // Season countdown: only when a teacher turned it on (Teacher Dashboard) and set an end date.
 function seasonLeft(cfg){
  if(!cfg?.showTimeLeft||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.endsAt||''))return '';
  const [y,m,d]=cfg.endsAt.split('-').map(Number),end=Date.UTC(y,m-1,d+1)-JST;
  return end>Date.now()?untilText(end-Date.now()):'Season ended';
 }
 const lockSvg='<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M3 6V4a3 3 0 0 1 6 0v2h1v8H2V6zm1.5 0h3V4a1.5 1.5 0 0 0-3 0z" fill="currentColor"/></svg>';
 function exclusive(){
  const raw=state?.limited,lim=raw&&window.RPG_SEASON?.usable(raw.id)?raw:null,cfg=state?.config||{};
  const owned=!!(state?.limitedOwned||state?.pass?.limited);
  return {lim,owned,tier:cfg.limitedTier||30,art:lim?.art?media(lim.art):media(EXCLUSIVE_PLACEHOLDER),name:lim?.name||'???',
   ready:!!lim&&!owned&&(state?.pass?.tier||0)>=(cfg.limitedTier||30)};
 }
 function rewardColumns(){
  const t=state.pass.tier,ex=exclusive(),last=Math.max(ex.tier,Math.ceil((t+12)/10)*10);
  let html='';
  for(let n=1;n<=last;n++){
   const isEx=n===ex.tier,got=isEx?ex.owned:n<=t,next=n===t+1;
   const cls=['bp-col',got?'is-got':'',next?'is-next':'',isEx?'is-ex':'',isEx&&ex.ready?'is-ready':''].join(' ');
   html+=`<li class="${cls}" data-tier="${n}"><span class="bp-lv"><b>${n}</b><small>LV.</small></span>
    <span class="bp-tile">${isEx?`<img class="bp-tile-op" src="${esc(ex.art)}" alt="" loading="lazy" decoding="async"><em>6★</em>`:`<img src="${esc(media(COIN_ART))}" alt="" loading="lazy" decoding="async"><em>${fmt(state.rules.tierCoins)}</em>`}
    ${got?'<i class="bp-got" aria-label="received">✓</i>':isEx&&ex.ready?'':`<i class="bp-lock">${lockSvg}</i>`}</span></li>`;
  }
  return {html,last};
 }
 function renderRewards(){
  const p=state.pass,r=state.rules,ex=exclusive(),b=state.beginner||{};
  const cols=rewardColumns();
  const milestone=ex.owned||p.tier>=ex.tier?`<div class="bp-mile is-inf"><span class="bp-lv"><b>∞</b></span><span class="bp-tile"><img src="${esc(media(COIN_ART))}" alt="" decoding="async"><em>${fmt(r.tierCoins)}</em></span><small>LEVELS NEVER END</small></div>`
   :`<div class="bp-mile"><span class="bp-lv"><b>${fmt(ex.tier)}</b><small>LV.</small></span><span class="bp-tile"><img class="bp-tile-op" src="${esc(ex.art)}" alt="" decoding="async"><em>6★</em>${p.tier>=ex.tier?'':`<i class="bp-lock">${lockSvg}</i>`}</span></div>`;
  const exState=!ex.lim?'<p class="bp-ex-state">ANNOUNCED SOON</p>':ex.owned?'<p class="bp-ex-state is-own">✓ IN YOUR SQUAD</p>':
   ex.ready?'<button type="button" class="bp-claim" data-bp="limited">CLAIM OPERATOR <span aria-hidden="true">›</span></button>':
   `<p class="bp-ex-state">${fmt(Math.max(0,ex.tier-p.tier))} LEVELS TO GO</p>`;
  return `<div class="bp-main">
   <section class="bp-track" aria-label="Pass rewards">
    <div class="bp-track-label"><img src="${esc(media(COIN_ART))}" alt="" decoding="async"><b>Guild Coin<br>Supply</b></div>
    <ol class="bp-cols" tabindex="0" aria-label="Rewards for each pass level">${cols.html}</ol>
    ${milestone}
   </section>
   <aside class="bp-ex" aria-label="Season exclusive operator">
    <div class="bp-ex-art"><img src="${esc(ex.art)}" alt="${esc(ex.lim?ex.name:'Season exclusive operator (coming soon)')}" decoding="async"></div>
    <div class="bp-ex-cap"><small>SEASON ${fmt(state.config.season)} EXCLUSIVE · 6★</small><b>${esc(ex.lim?ex.name:'CLASSIFIED')}</b><span>Pass Level ${fmt(ex.tier)} · only from this pass</span>${exState}</div>
   </aside>
  </div>
  <div class="bp-foot">
   <p>Every level: <b>${fmt(r.tierCoins)} Guild Coins</b></p>
   <p><span>TODAY</span> <b>${fmt(p.dayPP)} PP</b></p><p><span>THIS WEEK</span> <b>${fmt(p.weekPP)} / ${fmt(r.weekCap)} PP</b></p>
   ${b.ready>0?`<a class="bp-beginner" href="recruitment.html"><img src="${media('assets/acquire/permit.webp')}" alt="" aria-hidden="true">${b.ready} RECRUITMENT PERMIT${b.ready>1?'S':''} READY · FREE ×10 ›</a>`:b.nextLevel?`<p class="bp-beginner-next">Next Recruitment Permit (free ×10) at Lv.${b.nextLevel}</p>`:''}
  </div>`;
 }
 function perRun(){
  const p=state.pass,r=state.rules;
  return [
   {text:'Finish your first run today',have:p.dayRuns>0?1:0,need:1,pp:r.firstRunPP},
   {text:`Correct words (+${r.wordPP} PP each)`,have:Math.min(r.wordCapPP,p.dayWordPP),need:r.wordCapPP,pp:r.wordCapPP,unit:'PP'},
   {text:'Finish runs',have:Math.min(r.runsPerDay,p.dayRuns),need:r.runsPerDay,pp:r.runPP,each:true},
   {text:`Finish runs with ${r.accuracy}%+ accuracy`,have:Math.min(r.runsPerDay,p.dayAcc),need:r.runsPerDay,pp:r.accPP,each:true}
  ].map(m=>({...m,done:m.have>=m.need}));
 }
 function missionRow(m){
  const pct=Math.min(100,100*m.have/m.need);
  return `<li class="bp-mrow ${m.done?'is-done':''}">
   <span class="bp-mpp"><i>PP</i><b>×${fmt(m.pp)}${m.each?'<small> each</small>':''}</b></span>
   <span class="bp-mtext"><b>${esc(m.text)}</b><span class="bp-mbar"><i style="width:${pct.toFixed(0)}%"></i></span></span>
   <span class="bp-mcount">${fmt(m.have)}/${fmt(m.need)}</span>
   <span class="bp-mstate">${m.done?'Completed':'In Progress <span aria-hidden="true">»</span>'}</span></li>`;
 }
 function renderMissions(){
  const rs=resets();
  const lists={daily:{name:'Daily Mission',sub:`Resets in ${untilText(rs.daily)}`,rows:state.missions.daily},
   weekly:{name:'Weekly Mission',sub:`Resets in ${untilText(rs.weekly)}`,rows:state.missions.weekly},
   runs:{name:'Run Rewards',sub:'Every day · resets daily',rows:perRun()}};
  const cur=lists[missionTab]||lists.daily;
  const rows=[...cur.rows].sort((a,b)=>(a.done?1:0)-(b.done?1:0));
  return `<div class="bp-mis">
   <nav class="bp-mnav" aria-label="Mission lists">${Object.entries(lists).map(([k,v])=>`<button type="button" class="${k===missionTab?'is-on':''}" data-mtab="${k}" aria-pressed="${k===missionTab}"><b>${v.name}</b><small>${v.sub}</small></button>`).join('')}</nav>
   <section class="bp-mlist"><h3>${missionTab==='weekly'?`Week of ${esc(state.pass.week||'')}`:missionTab==='daily'?'Today':'Every run'}</h3><ul>${rows.map(missionRow).join('')}</ul></section>
  </div>`;
 }
 function renderPanel(){
  if(!panel)return;
  const box=panel.querySelector('.bp-body');
  panel.querySelectorAll('[data-tab]').forEach(t=>{const on=t.dataset.tab===tab;t.classList.toggle('is-on',on);t.setAttribute('aria-selected',String(on));});
  if(!state){
   if(online()&&failN&&!loading){ // v158.1 say so (and offer a retry) instead of "Loading…" forever
    box.innerHTML=`<p class="bp-empty">Couldn't load your Battle Pass. <button type="button" class="bp-retry">TRY AGAIN</button></p>`;
    box.querySelector('.bp-retry')?.addEventListener('click',()=>{box.innerHTML='<p class="bp-empty">Loading your Battle Pass…</p>';void load(true);});
    return;}
   box.innerHTML=`<p class="bp-empty">${online()?'Loading your Battle Pass…':'Connect to the internet to see your Battle Pass.'}</p>`;return;}
  const r=state.rules,pr=progress(),left=seasonLeft(state.config);
  const scroller=box.querySelector('.bp-cols'),keep=scroller?scroller.scrollLeft:null;
  box.innerHTML=`<header class="bp-level">
    <div class="bp-emblem"><span class="bp-emblem-mark" aria-hidden="true">S${fmt(state.config.season)}</span><span><b>Season ${fmt(state.config.season)}</b><small>Battle Pass</small></span></div>
    <div class="bp-levelbar"><b class="bp-levelno">${fmt(pr.tier)}</b><span class="bp-levelinfo"><span class="bp-leveltitle">Pass Level${left?`<small class="bp-left">Time Left: ${esc(left)}</small>`:''}</span>
     <span class="bp-bar"><i style="width:${pr.pct.toFixed(1)}%"></i></span></span><span class="bp-levelpp">${fmt(pr.into)}/${fmt(r.tierPP)}</span></div>
   </header>${tab==='missions'?renderMissions():renderRewards()}`;
  box.querySelector('[data-bp="limited"]')?.addEventListener('click',claimLimited);
  box.querySelectorAll('[data-mtab]').forEach(btn=>btn.addEventListener('click',()=>{missionTab=btn.dataset.mtab;renderPanel();}));
  const cols=box.querySelector('.bp-cols');
  if(cols){
   if(keep!=null)cols.scrollLeft=keep;
   else{const next=cols.querySelector('.is-next')||[...cols.querySelectorAll('.is-got')].pop();if(next)cols.scrollLeft=Math.max(0,next.offsetLeft-cols.clientWidth*0.35);}
   cols.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){cols.scrollLeft+=e.deltaY;e.preventDefault();}},{passive:false});
  }
 }
 // v148.38: the exclusive operator gets the same single-pull reveal as Recruitment (it is not
 // a pull: no coins, no pity). The reveal files are loaded only when needed.
 const REVEAL_FILES={css:['recruitment-reveal.css?v=86.19','recruitment-reveal-op.css?v=1','recruitment-reveal-ef.css?v=2','recruitment-reveal-sc.css?v=5'],js:'recruitment-reveal.js?v=192'};
 let revealLoad=null;
 function loadReveal(){
  if(revealLoad)return revealLoad;
  if(window.RPG_RECRUITMENT_REVEAL)return Promise.resolve(true);
  // Wait for the theme too. Otherwise a cold load can play the stars before the scene is styled.
  const styles=REVEAL_FILES.css.map(href=>new Promise(done=>{
   const existing=document.querySelector('link[href="'+href+'"]');
   if(existing?.sheet){done(true);return;}
   const l=existing||document.createElement('link');
   l.onload=()=>done(true);
   l.onerror=()=>{l.remove();done(false);};
   if(!existing){l.rel='stylesheet';l.href=href;document.head.appendChild(l);}
  }));
  const script=new Promise(done=>{
   const sc=document.createElement('script');sc.src=REVEAL_FILES.js;
   sc.onload=()=>done(!!window.RPG_RECRUITMENT_REVEAL);
   sc.onerror=()=>done(false);
   document.head.appendChild(sc);
  });
  revealLoad=Promise.all([script,...styles]).then(([loaded])=>{if(!loaded)revealLoad=null;return loaded;});
  return revealLoad;
 }
 async function revealOperator(op){
  const acquire=()=>window.RPG_ACQUIRE?window.RPG_ACQUIRE.add([{kind:'operator',id:op.id,name:op.name}],{now:true})
   :toast({title:`${op.name||'Operator'} JOINED YOUR SQUAD`,sub:'Season exclusive 6★ · Battle Pass'});
  try{
   if(!await loadReveal())throw Error('reveal unavailable');
   const R=window.RPG_RECRUITMENT_REVEAL,art=/^assets\/recruitment\/[a-z0-9_-]+\.webp$/.test(op.art||'')?op.art:`assets/recruitment/${op.id}.webp`;
   R.configure({characters:[{id:op.id,name:op.name||op.id,rarity:6,art}]});
   R.openResults([{id:op.id,rarity:6,duplicate:false,shards:0}],'BATTLE PASS · SEASON EXCLUSIVE',{onComplete:acquire,skipLineup:true}); // reveal only, no result card
  }catch(e){console.warn('Operator reveal:',e?.message||e);acquire();}
 }
 async function claimLimited(e){
  const btn=e.currentTarget;btn.disabled=true;btn.textContent='CLAIMING…';
  try{const r=await call('/api/pass/limited');
   if(!r.already&&r.operator)await revealOperator(r.operator); // v148.38 pull reveal, then ITEMS ACQUIRED
   else toast({title:`${r.operator?.name||'Operator'} JOINED YOUR SQUAD`,sub:'Season exclusive 6★ · Battle Pass'});
   await load(true);}
  catch(err){btn.disabled=false;btn.textContent='CLAIM OPERATOR';toast({title:'NOT CLAIMED',sub:String(err?.message||err).slice(0,90)});}
 }

 // ---- one-time opening animation (per player and season; remembered in Firestore + locally)
 const introKey=()=>`rpgPassIntro__${String(window.ADVENTURE_PLAYER?.public_id||'').replace(/[^A-Z0-9_-]/gi,'')}`;
 const localSeen=season=>{try{return localStorage.getItem(introKey())===String(season);}catch(_){return false;}};
 const markLocal=season=>{try{localStorage.setItem(introKey(),String(season));}catch(_){}};
 async function needsIntro(){
  if(!online())return false;
  const season=state?.config?.season;
  if(season&&localSeen(season))return false;
  try{
   const r=await Promise.race([call('/api/pass/intro'),new Promise((_,no)=>setTimeout(()=>no(Error('slow')),1800))]);
   if(r?.seen){markLocal(r.season);return false;}
   return r?.season||season||1;
  }catch(_){return false;}
 }
 function drawStrands(canvas){
  const w=canvas.width,h=canvas.height,g=canvas.getContext('2d');if(!g)return;
  const ox=w*.46,oy=h*.53;let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  g.lineWidth=Math.max(1,w/1400);
  for(let i=0;i<260;i++){
   const yellow=rnd()<.58,spread=(rnd()-.5)*(.25+rnd()*1.6)*h,ex=w*1.02,ey=oy+spread+(yellow?h*.06:-h*.02);
   g.strokeStyle=yellow?`rgba(232,226,40,${.12+rnd()*.38})`:`rgba(235,238,240,${.08+rnd()*.3})`;
   g.beginPath();g.moveTo(ox+(rnd()-.5)*w*.04,oy+(rnd()-.5)*h*.012);
   g.bezierCurveTo(ox+w*.18,oy+(yellow?h*.02:-h*.01),ox+w*.3,oy+spread*.35,ex,ey);g.stroke();
  }
 }
 // v148.43: the intro holds on its title until the pass data has loaded (safety limit 12 s).
 function playIntro(season,ready=Promise.resolve()){
  return new Promise(resolve=>{
   ensureCss();window.RPG_SFX?.boot?.(); // v148.43
   const el=document.createElement('div');el.className='bpi';el.setAttribute('role','presentation');
   el.innerHTML=`<canvas aria-hidden="true"></canvas><div class="bpi-wipe" aria-hidden="true"></div><div class="bpi-ghost" aria-hidden="true">AUTHORIZED</div>
    <div class="bpi-auth"><i class="bpi-dash a"></i><i class="bpi-dash b"></i><i class="bpi-hatch"></i><small>AUTHORIZED BY</small><b>TYPING ADVENTURE</b><span>SEASON ${fmt(season)}</span></div>
    <div class="bpi-title"><b>${PASS_NAME.replace(' ','<br>')}</b></div><div class="bpi-flash"></div>
    <button type="button" class="bpi-skip">SKIP ›</button>`;
   document.body.appendChild(el);
   const c=el.querySelector('canvas'),dpr=Math.min(1.5,window.devicePixelRatio||1);
   c.width=Math.round(innerWidth*dpr);c.height=Math.round(innerHeight*dpr);drawStrands(c);
   markLocal(season);void call('/api/pass/intro',{action:'seen'}).catch(()=>{});
   const reduce=!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
   let done=false;const finish=()=>{if(done)return;done=true;el.classList.add('is-out');setTimeout(()=>{el.remove();},420);resolve();};
   el.querySelector('.bpi-skip').addEventListener('click',finish);
   requestAnimationFrame(()=>el.classList.add('is-on'));
   let loaded=false;void Promise.race([ready,new Promise(r=>setTimeout(r,12000))]).then(()=>{loaded=true;});
   const t0=performance.now(),flashAt=reduce?1200:3000;
   const hold=()=>{if(done)return;if(!loaded&&performance.now()-t0<12000){el.classList.add('is-holding');setTimeout(hold,80);return;}
    el.classList.remove('is-holding');el.classList.add('is-flash');setTimeout(finish,reduce?300:450);};
   setTimeout(hold,flashAt);
  });
 }

 let opening=false;
 async function open(){
  if(opening)return;opening=true;window.RPG_SFX?.panelOpen?.(); // v148.43
  try{
   ensureCss();
   // v148.43: start loading at once. With the intro, the intro covers the wait; without it the
   // panel opens straight away showing "Loading your Battle Pass…" and fills in when ready.
   const loadP=!state&&online()?load(true):Promise.resolve(state);
   const season=await needsIntro();
   if(panel){panel.remove();panel=null;}
   tab='rewards';
   panel=document.createElement('div');panel.className='bp-back';
   panel.innerHTML=`<section class="bp" role="dialog" aria-modal="true" aria-label="Battle Pass">
    <div class="bp-stage" aria-hidden="true"></div>
    <header class="bp-top"><div class="bp-tabs" role="tablist">
     <button type="button" role="tab" data-tab="rewards"><span class="bp-tabmark" aria-hidden="true"></span>Pass Rewards</button>
     <button type="button" role="tab" data-tab="missions"><span class="bp-tabmark" aria-hidden="true"></span>Pass Missions</button></div>
     <button type="button" class="bp-close" aria-label="Close Battle Pass">✕</button></header>
    <div class="bp-body"></div></section>`;
   const close=()=>{panel?.remove();panel=null;document.removeEventListener('keydown',onKey,true);if(window.RPG_BGM_SLOTS?.battlePass)window.RPG_MENU_BGM?.('modeSelect');};
   const onKey=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();close();}
    else if((ev.key==='q'||ev.key==='e')&&!ev.ctrlKey&&!ev.metaKey&&!/^(INPUT|TEXTAREA)$/.test(ev.target?.tagName||'')){tab=ev.key==='q'?'rewards':'missions';renderPanel();}};
   panel.querySelector('.bp-close').addEventListener('click',close);
   panel.querySelectorAll('[data-tab]').forEach(t=>t.addEventListener('click',()=>{tab=t.dataset.tab;renderPanel();}));
   document.addEventListener('keydown',onKey,true);
   document.body.appendChild(panel);
   window.RPG_MENU_BGM?.('battlePass'); // v148.20 (empty slot = menu music continues)
   renderPanel();
   if(season){panel.classList.add('is-behind');await playIntro(season,loadP);panel?.classList.remove('is-behind');panel?.classList.add('is-reveal');}
   panel?.querySelector('.bp-close')?.focus();
   void load(true);
  }finally{opening=false;}
 }

 // ---- "+PP" notice (several Adventure stages in a row are merged into one notice)
 let toastEl=null,toastTimer=0,merged={pp:0,tiers:0,coins:0};
 function toast({title,sub,pp,tiers,coins}={}){
  ensureCss();
  if(!toastEl){toastEl=document.createElement('div');toastEl.className='bp-toast';toastEl.setAttribute('role','status');toastEl.setAttribute('aria-live','polite');document.body.appendChild(toastEl);}
  if(pp!=null){merged.pp+=pp;merged.tiers+=tiers||0;merged.coins+=coins||0;
   title=`BATTLE PASS +${fmt(merged.pp)} PP`;sub=merged.tiers>0?`TIER UP ×${merged.tiers} · +${fmt(merged.coins)} GUILD COINS`:`Tier ${fmt(state?.pass?.tier||0)} · ${fmt(progress().into)} / ${fmt(tierPP())} PP`;}
  toastEl.innerHTML=`<b>${esc(title)}</b>${sub?`<span>${esc(sub)}</span>`:''}`;
  toastEl.classList.toggle('is-tier',merged.tiers>0);toastEl.classList.add('is-on');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toastEl?.classList.remove('is-on');merged={pp:0,tiers:0,coins:0};},4200);
 }
 async function afterRun({mode,runToken=null,stageId=null,attemptId=null,correct=0,incorrect=0}={}){
  // v148.57: permits earned by levelling up during the run join this ITEMS ACQUIRED screen.
  const permits=Math.max(0,Math.trunc(Number(window.__rpgPermitsEarned)||0));window.__rpgPermitsEarned=0;
  const permitItem=permits?[{kind:'permit',amount:permits}]:[];
  if(!online()){if(permits)window.RPG_ACQUIRE?.add(permitItem);return null;}
  try{
   const r=await call('/api/pass/claim',{mode,run_token:runToken,stage_id:stageId,attempt_id:attemptId,correct,incorrect});
   if(r?.pass){state={...(state||{}),pass:r.pass,missions:r.missions||state?.missions,coins:r.coins};stateAt=Date.now();if(!state.rules)void load(true);}
   if(r&&!r.duplicate&&r.gained>0){
    // v148.37: ITEMS ACQUIRED screen (falls back to the small notice if it isn't loaded).
    if(window.RPG_ACQUIRE)window.RPG_ACQUIRE.add([{kind:'pp',amount:r.gained},{kind:'coins',amount:r.coinsAwarded||0,coinBalance:r.stepCoins??r.coins},...permitItem]);
    else toast({pp:r.gained,tiers:r.tiers,coins:r.coinsAwarded});
   }else if(permits)window.RPG_ACQUIRE?.add(permitItem);
   if(permits&&state)void load(true);
   renderChip();if(panel)renderPanel();
   return r;
  }catch(e){if(permits)window.RPG_ACQUIRE?.add(permitItem);console.warn('Battle Pass claim:',e?.message||e);return null;}
 }
 // Use the normal operator reveal for mail, without touching pity or rolling a pull.
 async function revealMail(op,items){
  const queue=Array.isArray(op)?[...op]:[op];
  const done=()=>window.RPG_ACQUIRE?.add(items,{now:true});
  const next=()=>{
   if(!queue.length||window.RPG_SCHOOL?.paused||!window.RPG_MAIL_HOME?.()){done();return;}
   try{
    const R=window.RPG_RECRUITMENT_REVEAL,c=queue.shift();
    R.configure({characters:[{id:c.id,name:c.name,rarity:6,art:c.art}]});
    R.openResults([{id:c.id,rarity:6,duplicate:false,shards:0}],'KURO CH. · MAIL',{onComplete:next,skipLineup:true});
   }catch(_){done();}
  };
  try{if(await loadReveal())next();else done();}catch(_){done();}
 }
 window.RPG_PASS=Object.freeze({afterRun,open,load,revealMail,loadReveal,state:()=>state});
})(globalThis.RPG_SCHOOL?.game||{performance:{now:()=>performance.now()},setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a),setInterval:(...a)=>setInterval(...a),requestAnimationFrame:(...a)=>requestAnimationFrame(...a)});
