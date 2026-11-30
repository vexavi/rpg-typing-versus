/* v148.25 Ranked screen for All Grades Challenge (Kurone's "climb" stream theme).
 *   RPG_RANKED.open({onPlay})       – rank screen: my rank, everyone's rank, PLAY RANKED
 *   RPG_RANKED.result(promise,opts)  – window after a ranked run: score, RP, tier / division change
 *   RPG_RANKED.consumeReturn()       – true once after a ranked run, so Mode Select reopens this screen
 * Tier emblems: put assets/ranks/bronze.webp … diamond.webp in the repo (listed in the asset
 * manifest) and they replace the built-in placeholder badges automatically. */
(function(){
 'use strict';
 const TIER_COLORS={Bronze:'#d08a55',Silver:'#c9d3de',Gold:'#ffc94a',Platinum:'#45e0c6',Diamond:'#8fb6ff'};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Math.max(0,Math.trunc(Number(n)||0)).toLocaleString();
 const media=p=>window.RPG_MEDIA?.url?.(p)||p;
 const iconSrc=id=>{id=String(id||'');if(!/^[a-z0-9_]{1,40}$/i.test(id))return 'icon01.webp';const op=`assets/profile-icons/${id}.webp`;return window.RPG_ASSET_MANIFEST?.[op]?media(op):`${id}.webp`;};
 const call=(path,body={})=>window.RPG_V66.call(path,{card_code:window.ADVENTURE_PLAYER?.card_code,...body});
 const pick=a=>a[Math.floor(Math.random()*a.length)];
 const KURONE={
  lobby:['Chat, we climb today. No excuses.','Ranked queue? Ranked queue. ( •̀ᴗ•́ )و','Top 10% or I uninstall. (jk… unless?)','Warm up your fingers, chat is watching.','Every RP counts. Every. Single. One.'],
  placement:['Placement games! First impressions matter, chat.','Show them what you’ve got (≧▽≦)'],
  promoted:['LET’S GOOO! Clip that! ٩(ˊᗜˋ*)و','New tier unlocked. Chat is going wild!!'],
  up:['Division up! The climb continues ↗','Ooh, smooth. Keep the streak going!'],
  held:['Holding the line. Next one’s ours.','Not bad! Run it back?'],
  down:['Pfft, lag. Definitely lag. (｡•́︿•̀｡)','Unlucky… we bounce back next game.'],
  placed:['Placements done! Welcome to the ladder ✧','You’re officially on the board!']
 };
 let opts={},root=null,returnPending=false,lastData=null;
 function ensureCss(){
  if(document.getElementById('rkCss'))return;
  const l=document.createElement('link');l.id='rkCss';l.rel='stylesheet';l.href='ranked-lobby.css?v=1';document.head.appendChild(l);
 }
 function emblem(e,size='l'){
  if(!e||!e.tier)return `<span class="rk-emblem rk-emblem--${size} is-unranked" aria-hidden="true"><b>?</b></span>`;
  const file=`assets/ranks/${e.tier.toLowerCase()}.webp`;
  if(window.RPG_ASSET_MANIFEST?.[file])return `<span class="rk-emblem rk-emblem--${size} has-art" aria-hidden="true"><img src="${esc(media(file))}" alt=""><i>${esc(e.division)}</i></span>`;
  return `<span class="rk-emblem rk-emblem--${size}" style="--tier:${TIER_COLORS[e.tier]||'#ccc'}" aria-hidden="true"><b>${esc(e.tier[0])}</b><i>${esc(e.division)}</i></span>`;
 }
 const tierName=e=>e&&e.tier?`${e.tier} ${e.division}`:'Unranked';
 const placementText=(e,need)=>`PLACEMENT ${Math.min(need,e?.games||0)}/${need}`;
 function ago(ms){const m=Math.max(0,Math.round((Date.now()-ms)/60000));return m<1?'just now':m===1?'1 min ago':`${m} min ago`;}

 function rowHtml(e,meId,need){
  const mine=e.id===meId;
  const tag=e.tier?`<span class="rk-pill" style="--tier:${TIER_COLORS[e.tier]}">${esc(tierName(e))}</span>`:`<span class="rk-pill is-placing">${esc(placementText(e,need))}</span>`;
  return `<li class="rk-row${mine?' is-me':''}"><span class="rk-pos">${e.position?`#${e.position}`:'—'}</span>
   <img class="rk-ava" src="${esc(iconSrc(e.icon_id))}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='icon01.webp'">
   <span class="rk-name">${esc(e.name||'Player')}${mine?' <em>YOU</em>':''}</span>${tag}<span class="rk-rp">${fmt(e.rp)} RP</span></li>`;
 }
 function render(data,msg=''){
  if(!root)return;
  const body=root.querySelector('.rk-body');
  if(!data){body.querySelector('.rk-me').innerHTML=`<p class="rk-wait">${esc(msg||'Loading the ladder…')}</p>`;body.querySelector('.rk-list').innerHTML='';return;}
  const need=data.rules?.placementGames||3,me=data.me||{},placed=(data.entries||[]).filter(e=>e.tier).length;
  const top=me.tier?Math.max(1,Math.round((1-me.percentile)*100)):null;
  body.querySelector('.rk-me').innerHTML=`<div class="rk-win-bar"><span>MY_RANK.exe</span><i>— □ ×</i></div>
   <div class="rk-me-in">${emblem(me,'l')}
    <div class="rk-me-txt"><small>SEASON ${fmt(data.season)} · ALL GRADES CHALLENGE</small>
     <b class="rk-tier" ${me.tier?`style="--tier:${TIER_COLORS[me.tier]}"`:''}>${esc(me.tier?tierName(me):placementText(me,need))}</b>
     <span>${me.tier?`#${me.position} of ${placed} · top ${top}%`:`Finish ${need-Math.min(need,me.games||0)} more ranked run${need-(me.games||0)===1?'':'s'} to get your rank`}</span>
     <span class="rk-stats"><b>${fmt(me.rp??1000)}</b> RP · <b>${fmt(me.games)}</b> games · best <b>${fmt(me.best)}</b></span></div></div>
   <button type="button" class="rk-play">PLAY RANKED <span aria-hidden="true">▶</span></button>
   <p class="rk-note">Curved ladder: bottom 30% Bronze · 25% Silver · 20% Gold · 15% Platinum · top 10% Diamond. Endless: pick 2 operators and survive as long as you can (Level up every 30 s). Every run counts when it ends.</p>`;
  body.querySelector('.rk-play').addEventListener('click',play);
  const list=[...(data.entries||[])];
  if(data.me&&!list.some(e=>e.id===data.me_id))list.push({...data.me,id:data.me_id,games:0}); // not played yet this season
  body.querySelector('.rk-list').innerHTML=list.length?list.map(e=>rowHtml(e,data.me_id,need)).join(''):'<li class="rk-empty">No ranked runs yet this season. Be the first on the board!</li>';
  root.querySelector('.rk-updated').textContent=`${list.length} player${list.length===1?'':'s'} · updated ${ago(data.builtAt||Date.now())}`;
  root.querySelector('.rk-chat-line').textContent=pick(me.tier||me.games>=need?KURONE.lobby:KURONE.placement);
  root.querySelector('.rk-list .is-me')?.scrollIntoView?.({block:'nearest'});
 }
 async function load(fresh=false){
  try{lastData=await call('/api/ranked/ladder',fresh?{fresh:true}:{});render(lastData);}
  catch(e){render(null,`Could not load the ladder: ${String(e?.message||e).slice(0,90)}`);}
 }
 function close(){root?.remove();root=null;document.removeEventListener('keydown',onKey,true);window.RPG_MENU_BGM?.('modeSelect');}
 function onKey(e){if(e.key==='Escape'&&root){e.preventDefault();e.stopPropagation();close();}}
 function play(){
  if(!opts.onPlay)return;
  const go=opts.onPlay;close();go(); // the game calls markReturn() once the run really starts
 }
 function open(o){
  if(o)opts=o;ensureCss();root?.remove();
  root=document.createElement('div');root.className='rk';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Ranked');
  root.innerHTML=`<div class="rk-bg" aria-hidden="true"></div>
   <header class="rk-top"><span class="rk-live"><i></i>LIVE</span><h2>RANKED <small>ALL GRADES CHALLENGE</small></h2>
    <button type="button" class="rk-close" aria-label="Back to Mode Select">✕</button></header>
   <div class="rk-body">
    <aside class="rk-streamer" aria-hidden="true"><img src="${esc(media('assets/recruitment/kurone.webp'))}" alt="" decoding="async">
     <div class="rk-chat"><div class="rk-win-bar"><span>kurone_live · chat</span><i>×</i></div><p><b>Kurone</b> <span class="rk-chat-line"></span></p></div></aside>
    <section class="rk-me" aria-label="My rank"></section>
    <section class="rk-board" aria-label="Ladder"><div class="rk-win-bar"><span>LEADERBOARD.exe</span><i>— □ ×</i></div>
     <ol class="rk-list"></ol><p class="rk-updated"></p></section>
   </div>`;
  document.body.appendChild(root);
  root.querySelector('.rk-close').addEventListener('click',close);
  document.addEventListener('keydown',onKey,true);
  window.RPG_MENU_BGM?.('ranked');
  render(null);void load();
 }

 // ---- result window ------------------------------------------------------------------------
 const CHANGE={promoted:['PROMOTED!','up'],'division-up':['DIVISION UP','up'],held:['RANK HELD','held'],'division-down':['DIVISION DOWN','down'],demoted:['DEMOTED','down'],placement:['PLACEMENT GAME','held'],placed:['PLACED!','up']};
 function result(promise,o={}){
  ensureCss();
  const w=document.createElement('div');w.className='rk-result';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Ranked result');
  w.innerHTML=`<div class="rk-res-win"><div class="rk-win-bar"><span>RESULT.exe</span><i>— □ ×</i></div>
   <div class="rk-res-in"><small>RANKED · ALL GRADES ENDLESS</small><p class="rk-res-score"><span>SCORE</span><b>${fmt(o.score)}</b></p>${o.level?`<p class="rk-res-lv">LEVEL ${fmt(o.level)} · ${esc(o.time||'')}${o.reason==='cap'?' · TIME CAP':o.reason==='quit'?' · ENDED EARLY':''}</p>`:''}
    <div class="rk-res-rank"><p class="rk-wait"><span class="rk-spin" aria-hidden="true"></span>Calculating rank…</p></div>
    <button type="button" class="rk-play rk-continue" disabled>CONTINUE <span aria-hidden="true">▶</span></button></div></div>`;
  document.body.appendChild(w);
  const btn=w.querySelector('.rk-continue'),box=w.querySelector('.rk-res-rank');
  const done=()=>{w.remove();o.onDone?.();};
  btn.addEventListener('click',done);
  Promise.resolve(promise).then(r=>{
   if(!r){box.innerHTML='<p class="rk-res-change is-held">RANK NOT SAVED</p><p class="rk-res-line">The run was not ranked (offline or the save failed).</p>';return;}
   const need=r.placementGames||3,[label,kind]=CHANGE[r.change]||CHANGE.held;
   const sign=r.delta>0?'+':r.delta<0?'−':'±';
   const before=r.before,after=r.after;
   const line=pick(KURONE[r.change==='promoted'?'promoted':r.change==='placed'?'placed':r.change==='placement'?'placement':kind==='up'?'up':kind==='down'?'down':'held']);
   box.innerHTML=`<p class="rk-res-rp is-${r.delta>=0?'up':'down'}">${sign}${Math.abs(r.delta)} RP <span>${fmt(r.rp)} RP</span></p>
    <div class="rk-res-tiers">${before?.tier?`<span>${emblem(before,'m')}<b>${esc(tierName(before))}</b></span><i aria-hidden="true">➜</i>`:''}
     <span class="is-now">${emblem(after,'m')}<b>${esc(after?.tier?tierName(after):placementText({games:r.games},need))}</b></span></div>
    <p class="rk-res-change is-${kind}">${esc(label)}</p>
    <p class="rk-res-line"><b>Kurone:</b> ${esc(line)}</p>`;
  }).catch(()=>{box.innerHTML='<p class="rk-res-change is-held">RANK NOT SAVED</p>';}).finally(()=>{btn.disabled=false;btn.focus();});
 }
 // v148.27: pink in-game confirm for Ranked (replaces the browser's plain confirm box).
 function confirmBox(text,o={}){
  ensureCss();
  return new Promise(res=>{
   const w=document.createElement('div');w.className='rk-result rk-confirm';w.setAttribute('role','alertdialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label',o.title||'Confirm');
   w.innerHTML=`<div class="rk-res-win"><div class="rk-win-bar"><span>${esc(o.title||'END_RUN.exe')}</span><i>— □ ×</i></div>
    <div class="rk-res-in"><small>RANKED · ALL GRADES ENDLESS</small><p class="rk-confirm-text">${esc(text)}</p>
    <div class="rk-confirm-btns"><button type="button" class="rk-confirm-no">${esc(o.no||'KEEP PLAYING')}</button><button type="button" class="rk-play rk-confirm-yes">${esc(o.yes||'END RUN')} <span aria-hidden="true">▶</span></button></div></div></div>`;
   const end=v=>{document.removeEventListener('keydown',key,true);w.remove();res(v);};
   const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();end(false);}};
   w.querySelector('.rk-confirm-no').addEventListener('click',()=>end(false));
   w.querySelector('.rk-confirm-yes').addEventListener('click',()=>end(true));
   document.addEventListener('keydown',key,true);document.body.appendChild(w);w.querySelector('.rk-confirm-no').focus();
  });
 }
 window.RPG_RANKED=Object.freeze({open,result,confirm:confirmBox,markReturn:()=>{returnPending=true;},consumeReturn:()=>{const r=returnPending;returnPending=false;return r;},TIER_COLORS});
})();
