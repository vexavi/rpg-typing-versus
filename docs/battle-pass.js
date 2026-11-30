/* v148.16 Battle Pass (student side).
 * - A "BATTLE PASS · TIER n" button in the Mode Select top bar opens the pass panel
 *   (tier progress, daily / weekly missions, the season's limited 6★).
 * - After a finished run the game calls RPG_PASS.afterRun(...); points are saved in one Firestore
 *   transaction (online-spark.js) and a short "+PP" notice shows tier-ups and coins.
 */
(function(){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Math.max(0,Math.trunc(Number(n)||0)).toLocaleString('en-US');
 let state=null,stateAt=0,loading=null,panel=null;
 const online=()=>!!(window.RPG_V68_CONNECTION?.connected&&!window.RPG_V66_DISCONNECTED&&window.ADVENTURE_PLAYER?.card_code&&window.RPG_V66?.call);
 const call=(path,body={})=>window.RPG_V66.call(path,{card_code:window.ADVENTURE_PLAYER.card_code,...body});
 function ensureCss(){if(document.getElementById('bp-css'))return;const l=document.createElement('link');l.id='bp-css';l.rel='stylesheet';l.href='battle-pass.css?v=1';document.head.appendChild(l);}
 async function load(force=false){
  if(!online())return state;
  if(!force&&state&&Date.now()-stateAt<60000)return state;
  if(loading)return loading;
  loading=call('/api/pass/state').then(s=>{state=s;stateAt=Date.now();renderChip();if(panel)renderPanel();return s;}).catch(e=>{console.info('Battle Pass:',e?.message||e);return state;}).finally(()=>{loading=null;});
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
  if(online()&&(!state||Date.now()-stateAt>60000))void load();
 },1000);

 // ---- panel
 function row(m){
  const pct=Math.min(100,100*m.have/m.need);
  return `<li class="${m.done?'is-done':''}"><span class="bp-m-text">${esc(m.text)}</span><span class="bp-m-bar"><i style="width:${pct.toFixed(0)}%"></i></span>
   <span class="bp-m-count">${fmt(m.have)} / ${fmt(m.need)}</span><span class="bp-m-pp">${m.done?'✓ DONE':'+'+fmt(m.pp)+' PP'}</span></li>`;
 }
 function renderPanel(){
  if(!panel)return;
  const box=panel.querySelector('.bp-body');
  if(!state){box.innerHTML=`<p class="bp-empty">${online()?'Loading your Battle Pass…':'Connect to the internet to see your Battle Pass.'}</p>`;return;}
  const p=state.pass,r=state.rules,pr=progress(),cfg=state.config,lim=state.limited,b=state.beginner||{};
  const limReady=lim&&!state.limitedOwned&&!p.limited&&p.tier>=cfg.limitedTier;
  const limState=!lim?'<p class="bp-lim-soon">ANNOUNCED SOON</p>':state.limitedOwned||p.limited?'<p class="bp-lim-own">✓ UNLOCKED</p>':
   limReady?'<button type="button" class="bp-claim" data-bp="limited">CLAIM OPERATOR</button>':`<p class="bp-lim-need">${fmt(Math.max(0,cfg.limitedTier-p.tier))} TIERS TO GO</p>`;
  panel.querySelector('.bp-season').textContent=`SEASON ${cfg.season}`;
  box.innerHTML=`
   <div class="bp-tier"><div class="bp-tier-no"><small>TIER</small><b>${fmt(pr.tier)}</b></div>
    <div class="bp-tier-bar"><div class="bp-bar"><i style="width:${pr.pct.toFixed(1)}%"></i></div>
     <p><b>${fmt(pr.into)}</b> / ${fmt(r.tierPP)} PP to tier ${fmt(pr.tier+1)}</p>
     <p class="bp-every">Every tier: <b>${fmt(r.tierCoins)} Guild Coins</b> (a 10-pull). Tiers never run out.</p></div></div>
   <div class="bp-cols">
    <div class="bp-missions">
     <h3>DAILY MISSIONS <small>reset every day</small></h3><ul>${state.missions.daily.map(row).join('')}</ul>
     <h3>WEEKLY MISSIONS <small>reset on Monday</small></h3><ul>${state.missions.weekly.map(row).join('')}</ul>
    </div>
    <aside class="bp-side">
     <div class="bp-limited ${limReady?'is-ready':''}">
      <small>LIMITED 6★ · TIER ${fmt(cfg.limitedTier)}</small>
      ${lim?`<div class="bp-lim-art" style="background-image:url('${esc(lim.art)}')"></div><b>${esc(lim.name)}</b>`:'<div class="bp-lim-art is-empty">?</div>'}
      <span>Only from this season's Battle Pass.</span>${limState}
     </div>
     <div class="bp-stats"><p><span>TODAY</span><b>${fmt(p.dayPP)} PP</b></p><p><span>THIS WEEK</span><b>${fmt(p.weekPP)} / ${fmt(r.weekCap)} PP</b></p></div>
     <div class="bp-how"><h4>HOW TO EARN</h4><ul>
      <li>First finished run today <b>+${fmt(r.firstRunPP)}</b></li>
      <li>Each correct word <b>+${fmt(r.wordPP)}</b> <small>(up to ${fmt(r.wordCapPP)} a day)</small></li>
      <li>Finished run <b>+${fmt(r.runPP)}</b> <small>(${r.runsPerDay} a day)</small></li>
      <li>90%+ accuracy <b>+${fmt(r.accPP)}</b></li>
      <li class="bp-note">Normal Mode, All Grades Challenge and Adventure stages count. Practice does not.</li></ul></div>
     ${b.ready>0?`<a class="bp-beginner" href="recruitment.html">BEGINNER BONUS · ${b.ready} FREE 10-PULL${b.ready>1?'S':''} READY ›</a>`:b.nextLevel?`<p class="bp-beginner-next">Beginner bonus: next free 10-pull at Lv.${b.nextLevel}</p>`:''}
    </aside>
   </div>`;
  box.querySelector('[data-bp="limited"]')?.addEventListener('click',claimLimited);
 }
 async function claimLimited(e){
  const btn=e.currentTarget;btn.disabled=true;btn.textContent='CLAIMING…';
  try{const r=await call('/api/pass/limited');toast({title:`${r.operator?.name||'Operator'} JOINED YOUR SQUAD`,sub:'Limited 6★ · Battle Pass'});await load(true);}
  catch(err){btn.disabled=false;btn.textContent='CLAIM OPERATOR';toast({title:'NOT CLAIMED',sub:String(err?.message||err).slice(0,90)});}
 }
 function open(){
  ensureCss();
  if(panel){panel.remove();panel=null;}
  panel=document.createElement('div');panel.className='bp-back';
  panel.innerHTML=`<section class="bp" role="dialog" aria-modal="true" aria-labelledby="bpTitle">
   <header class="bp-head"><div><small class="bp-season">SEASON</small><h2 id="bpTitle">BATTLE PASS</h2></div><button type="button" class="bp-close" aria-label="Close Battle Pass">×</button></header>
   <div class="bp-body"></div></section>`;
  const close=()=>{panel?.remove();panel=null;document.removeEventListener('keydown',onKey,true);};
  const onKey=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();close();}};
  panel.addEventListener('click',ev=>{if(ev.target===panel)close();});
  panel.querySelector('.bp-close').addEventListener('click',close);
  document.addEventListener('keydown',onKey,true);
  document.body.appendChild(panel);panel.querySelector('.bp-close').focus();
  renderPanel();void load(true);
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
  if(!online())return null;
  try{
   const r=await call('/api/pass/claim',{mode,run_token:runToken,stage_id:stageId,attempt_id:attemptId,correct,incorrect});
   if(r?.pass){state={...(state||{}),pass:r.pass,missions:r.missions||state?.missions,coins:r.coins};stateAt=Date.now();if(!state.rules)void load(true);}
   if(r&&!r.duplicate&&r.gained>0)toast({pp:r.gained,tiers:r.tiers,coins:r.coinsAwarded});
   renderChip();if(panel)renderPanel();
   return r;
  }catch(e){console.warn('Battle Pass claim:',e?.message||e);return null;}
 }
 window.RPG_PASS=Object.freeze({afterRun,open,load,state:()=>state});
})();
