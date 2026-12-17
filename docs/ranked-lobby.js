/* v172 Ranked screen for All Grades Challenge (Kurone's "climb" stream theme).
 * v148.71 Ranked = GHOST DUELS: your duel rating, the class board (rating, wins–losses) and
 * FIND DUEL, which picks a classmate's ghost close to your rating (or a training ghost).
 *   RPG_RANKED.open({onPlay(ghost),onTutorial}) – rank screen
 *   RPG_RANKED.result(promise,opts)  – window after a duel: win / loss, rating change, board position
 *   RPG_RANKED.consumeReturn()       – true once after a duel, so Mode Select reopens this screen */
(function(pageClock){
 'use strict';
 const {setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame}=pageClock;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Math.max(0,Math.trunc(Number(n)||0)).toLocaleString();
 const media=p=>window.RPG_MEDIA?.url?.(p)||p;
 // v148.33: the picture is an operator (first of the squad last played); anything else shows the default operator.
 const iconSrc=id=>{id=String(id||'');const op=`assets/profile-icons/${/^[a-z][a-z0-9_]{0,39}$/.test(id)?id:'mc'}.webp`;return media(window.RPG_ASSET_MANIFEST?.[op]?op:'assets/profile-icons/mc.webp');};
 const call=(path,body={})=>window.RPG_V66.call(path,{card_code:window.ADVENTURE_PLAYER?.card_code,...body});
 const pick=a=>a[Math.floor(Math.random()*a.length)];
 const DUEL=()=>window.RPG_DUEL;
 // v148.29 Kurone stickers: the picture is random and her line matches its mood.
 const STICKERS={
  hype:{file:'assets/ranked/kurone-hype.webp',lines:['Chat, we duel today. No excuses!','Ghost hunting time!','Warm up those fingers. Let’s GO!','Whose ghost are we busting first?','Every rating point counts. Every. Single. One.']},
  confused:{file:'assets/ranked/kurone-confused.webp',lines:['Wait… who’s above me on the board???','Chat, why are you typing “skill issue”?','Hold on. How did that ghost type THAT fast?','Lag. It was definitely lag… right?','Hmm? My rating looks different today…']},
  excited:{file:'assets/ranked/kurone-excited.webp',lines:['Did you see that?! Chat is going wild!','Eh?! We’re actually climbing!','Clip it! Clip it NOW!','Ghost KO incoming, I can feel it!','The top of the board is SO close. Let’s go!']}
 };
 const MOODS=Object.keys(STICKERS);
 // result window: Kurone's line by outcome
 const KURONE={
  win:['GHOST BUSTED! Clip that!','Easy! …okay, not easy. But WE WON!','Chat is going wild!!'],
  upset:['A HIGHER-RATED GHOST?! LET’S GOOO!','Giant slayer! Chat, spam the hearts!'],
  loss:['Wait… what happened there???','Pfft, lag. Definitely lag.','Run it back. We got this.'],
  time:['So close! Just a bit more pressure next time.','Time’s up… that ghost was tanky!']
 };
 const RESULT_MOOD={win:'excited',upset:'excited',loss:'confused',time:'hype'};
 let opts={},root=null,returnPending=false,autoFind=false,lastData=null;
 function ensureCss(){
  if(document.getElementById('rkCss'))return;
  const l=document.createElement('link');l.id='rkCss';l.rel='stylesheet';l.href='ranked-lobby.css?v=182';document.head.appendChild(l);
 }
 const milestone=rp=>Number(rp)>=1200?' is-gold':'';
 const wins=e=>e?.wins??Math.min(e?.games||0,e?.avg||0),losses=e=>e?.losses??Math.max(0,(e?.games||0)-wins(e));
 const wl=e=>`${fmt(wins(e))}–${fmt(losses(e))}`;
 // v148.54 grade beside each player (B groups show their year too)
 const gradeChip=g=>{const n=String(g||'')[0];return n==='t'?'<span class="rk-grade" data-g="t">先生</span>':['1','2','3'].includes(n)?`<span class="rk-grade" data-g="${n}">${n}年生</span>`:'';}; // v158.5 teacher accounts: 先生
 function rowHtml(e,meId){
  const mine=e.id===meId;
  const tag=`<span class="rk-pill rk-wl" title="wins–losses">${esc(e.games?wl(e):'NEW')}</span>`;
  return `<li class="rk-row${mine?' is-me':''}"><span class="rk-pos">${e.position?`#${e.position}`:'—'}</span>
   <img class="rk-ava" src="${esc(iconSrc(mine&&opts.myIcon?opts.myIcon:e.icon_id))}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='assets/profile-icons/mc.webp'">
   <span class="rk-who"><span class="rk-name" title="${esc(e.name||'Player')}">${esc(e.name||'Player')}</span><span class="rk-tags">${gradeChip(e.grade)}${tag}</span></span><span class="rk-rp${milestone(e.rp)}">${fmt(e.rp)}</span></li>`; // v148.31 name on its own line
 }
 // ---- v148.84 season timer: "ENDS IN …" in the bar; at 0 the season is over and FIND DUEL is closed ----
 let seasonTick=0;
 const seasonEnd=()=>Number(lastData?.endsAt)>0?Number(lastData.endsAt):null;
 const seasonClosed=()=>{const e=seasonEnd();return !!e&&Date.now()>=e;};
 // v148.91 daily limit: rated duels today (Japan date) from your ladder entry; at the cap Ranked rests until midnight
 const jstDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'});
 let dayNumber=-1,dayKey='';
 function jstToday(){
  const now=Date.now(),day=Math.floor((now+9*3600000)/86400000);
  if(day!==dayNumber){dayNumber=day;dayKey=jstDate.format(now).replaceAll('/','-');}
  return dayKey;
 }
 const dayCap=()=>Number(lastData?.rules?.dailyDuels)||20;
 const duelsToday=me=>me&&me.day===jstToday()?Number(me.dayGames)||0:0;
 const resting=me=>duelsToday(me)>=dayCap();
 function leftText(ms){
  const s=Math.max(0,Math.floor(ms/1000)),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),x=s%60,p=n=>String(n).padStart(2,'0');
  return d?`${d}d ${p(h)}h ${p(m)}m`:`${p(h)}:${p(m)}:${p(x)}`;
 }
 function seasonBox(){
  const e=seasonEnd();if(!e)return '';
  return seasonClosed()?'<span class="rk-bar-box rk-season-end is-over">⏹ SEASON ENDED</span>'
   :`<span class="rk-bar-box rk-season-end${e-Date.now()<86400000?' is-soon':''}" title="Ends ${esc(new Date(e).toLocaleString())}"><i aria-hidden="true">⏳</i>ENDS IN <b class="rk-season-left">${leftText(e-Date.now())}</b></span>`;
 }

 function seasonTimer(){
  clearInterval(seasonTick);seasonTick=0;
  if(!lastData||document.hidden||seasonClosed())return;
  const el=root.querySelector('.rk-season-left');
  const checkDay=!!duelsToday(lastData.me);
  if(!seasonEnd()&&!checkDay)return;
  const paint=()=>{
   if(!root){clearInterval(seasonTick);seasonTick=0;return;}
   if(seasonClosed()||(checkDay&&lastData.me?.day!==jstToday())){
    clearInterval(seasonTick);seasonTick=0;render(lastData);return;
   }
   if(!el||!seasonEnd())return;
   const ms=seasonEnd()-Date.now(),text=leftText(ms);
   if(el.textContent!==text)el.textContent=text;
   if(ms<86400000)el.parentElement?.classList.add('is-soon');
  };
  seasonTick=setInterval(paint,1000);paint();
 }
 function seasonOverWindow(){
  ensureCss();
  const w=document.createElement('div');w.className='rk-result rk-vs rk-mm';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Season ended');
  w.innerHTML=`<div class="rk-res-win"><div class="rk-win-bar"><span>SEASON_END.exe</span><i>— □ ×</i></div>
   <div class="rk-res-in"><small>RANKED · SEASON ${esc(fmt(lastData?.season||1))}</small><b class="rk-mm-title">SEASON ${esc(fmt(lastData?.season||1))} HAS ENDED</b>
    <p class="rk-pl-text">The final standings are locked. No more duels until your teacher starts the next season.</p>
    <button type="button" class="rk-vs-back">OK</button></div></div>`;
  const end=()=>{removeEventListener('keydown',key,true);w.remove();};
  const key=ev=>{if(ev.key==='Escape'||ev.key==='Enter'){ev.preventDefault();ev.stopImmediatePropagation();end();}};
  w.querySelector('.rk-vs-back').addEventListener('click',end);addEventListener('keydown',key,true);document.body.appendChild(w);w.querySelector('.rk-vs-back').focus();
 }
 // v148.95 open the leaderboard at your own row (centred), even in a class of 60+. When the data arrives the
 // list can still be hidden or unstyled (ranked-lobby.css still loading), so wait until it really scrolls.
 let meObs=null;
 // v148.96 the class board is shared and rebuilt at most every 20 min: count down to the next update, then
 // fetch it (after a few random seconds, so a whole class doesn't ask at the same moment; only one rebuilds).

 let lbTick=0,lbRetry=0,lbTries=0,lbFor=0;
 function boardTimer(){
  clearInterval(lbTick);lbTick=0;clearTimeout(lbRetry);lbRetry=0;
  const foot=root?.querySelector('.rk-lb-foot'),left=foot?.querySelector('.rk-lb-left');
  const built=Number(lastData?.builtAt)||0,every=Number(lastData?.rules?.snapshotMs)||20*60*1000;
  if(!foot||!built||seasonClosed()||window.RPG_V66_DISCONNECTED){if(foot)foot.hidden=true;return;}
  if(built!==lbFor){lbFor=built;lbTries=0;}
  foot.hidden=false;
  if(document.hidden)return;
  const paint=()=>{
   if(!root||document.hidden||seasonClosed()){clearInterval(lbTick);lbTick=0;return;}
   const ms=built+every-Date.now();
   if(ms>0){
    const s=Math.ceil(ms/1000);
    left.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
    foot.classList.remove('is-now');
    return;
   }
   // Once overdue there is nothing left to count down. Rearm after the request settles.
   clearInterval(lbTick);lbTick=0;
   left.textContent=lbTries&&!ladderRequest?'SOON':'NOW…';
   foot.classList.add('is-now');
   if(!ladderRequest&&!lbRetry&&lbTries<=3)lbRetry=setTimeout(refreshBoard,lbTries?45000:3000+Math.random()*12000);
  };
  lbTick=setInterval(paint,1000);paint();
 }
 async function refreshBoard(){
  lbRetry=0;
  if(!root||document.hidden||window.RPG_V66_DISCONNECTED||seasonClosed()||ladderRequest)return;
  if(finding||pending||tutorialOwner||!introDone){lbRetry=setTimeout(refreshBoard,10000);return;}
  if(root.inert){lbRetry=setTimeout(refreshBoard,10000);return;}
  lbTries++;
  const left=root.querySelector('.rk-lb-left');if(left)left.textContent='NOW…';
  await load(true);
 }

 let matchCancel=null,missedBoard=false,recoveryReloaded=false;
 function matchNotice(text){
  const card=root?.querySelector('.rk-card');
  if(!card)return;
  card.querySelector('.rk-link-msg')?.remove();
  if(!text)return;
  const msg=document.createElement('span');msg.className='rk-link-msg';
  msg.setAttribute('role','status');msg.textContent=text;
  msg.style.cssText='font:700 12px/1.25 system-ui;text-align:center;color:#ffe78c';
  card.appendChild(msg);
 }
 function refreshMissedBoard(){
  if(!root||!missedBoard||document.hidden||window.RPG_V66_DISCONNECTED||ladderRequest)return;
  missedBoard=false;
  if(recoveryReloaded)return; // a bad ladder service cannot cause a reconnect loop
  recoveryReloaded=true;
  render(null);void load();
 }
 function boardOffline(){
  if(!root)return;
  clearInterval(lbTick);lbTick=0;clearTimeout(lbRetry);lbRetry=0;
  const foot=root.querySelector('.rk-lb-foot');
  if(foot)foot.hidden=true;
  ladderRequest?.cancel();ladderRequest=null;
  if(lastData)matchNotice('Offline · reconnect to play');
  else {missedBoard=true;render(null,'Offline · reconnect to load standings');}
  if(finding)pending?.cancel();
  resumeSearch=null;
  matchCancel?.();
 }
 function boardOnline(){
  if(!root)return;
  matchNotice('');
  if(lastData)boardTimer();
  else refreshMissedBoard();
 }
 function lobbyVisibility(){
  if(!root)return;
  if(document.hidden){
   root.classList.add('is-hidden');
   clearInterval(seasonTick);seasonTick=0;
   clearInterval(lbTick);lbTick=0;clearTimeout(lbRetry);lbRetry=0;
   return;
  }
  root.classList.remove('is-hidden');
  refreshMissedBoard();
  if(!lastData)return;
  if(seasonClosed()||renderedDay!==jstToday())render(lastData);
  else{seasonTimer();boardTimer();}
  resumeAfterSpeedCheck(root);
 }
 function scrollToMe(list){
  meObs?.disconnect();meObs=null;
  const go=()=>{const m=list.querySelector('.is-me');if(!m)return true;if(!list.clientHeight||list.scrollHeight<=list.clientHeight+1)return false; // hidden, or its styles not loaded yet
   const box=window.RPG_UI?.box||(el=>el.getBoundingClientRect());
   const lr=box(list),mr=box(m);
   list.scrollTop=Math.max(0,list.scrollTop+(mr.top-lr.top)-(list.clientHeight-mr.height)/2);return true;};
  if(go()||typeof ResizeObserver!=='function')return;
  meObs=new ResizeObserver(()=>{if(go()){meObs?.disconnect();meObs=null;}});meObs.observe(list);
 }
 // v158.4 ghost defence: what your ghost won or lost for you while you were away (shown once per change)
 const awaySeenKey=id=>'rpgGhostAwaySeen:'+String(id||'');
 function awayNotice(card,data){
  const log=Array.isArray(data?.away)?data.away:[];if(!log.length||!data.me_id)return;
  let seen=0;try{seen=Number(localStorage.getItem(awaySeenKey(data.me_id)))||0;}catch(_){}
  const fresh=log.filter(x=>x.t>seen);if(!fresh.length)return;
  const net=fresh.reduce((a,x)=>a+x.d,0),sgn=v=>v>0?'+'+fmt(v):v<0?'−'+fmt(-v):'±0';
  const el=document.createElement('div');el.className='rk-away '+(net>0?'is-up':net<0?'is-down':'');el.setAttribute('role','status');
  el.innerHTML=`<b>WHILE YOU WERE AWAY</b><ul>${fresh.slice(-5).map(x=>`<li class="${x.d>0?'is-up':'is-down'}"><span class="rk-away-t">${x.d>0?`Your ghost beat <b>${esc(x.n)}</b>`:`<b>${esc(x.n)}</b> beat your ghost`}</span><span class="rk-away-v">${sgn(x.d)}</span></li>`).join('')}</ul>
   <p>Rating ${sgn(net)}</p><button type="button" class="rk-away-ok" aria-label="OK">OK</button>`;
  el.querySelector('.rk-away-ok').addEventListener('click',()=>el.remove());
  card.prepend(el);
  try{localStorage.setItem(awaySeenKey(data.me_id),String(Math.max(...fresh.map(x=>x.t))));}catch(_){}
 }
 // Keep standings, rating and the back button live while duel starts are closed.
 const viewOnly=()=>!!window.RPG_SCHOOL?.state?.ranked?.blocked;
 let cancelPrompt=null;
 function updateActions(card){
  const view=card.querySelector('.rk-view');
  if(!view)return;
  const blocked=viewOnly();
  view.hidden=!blocked;
  for(const button of [card.querySelector('.rk-play'),card.querySelector('.rk-tut')]){
   if(button)button.hidden=button.disabled=blocked;
  }
 }
 function schoolChanged(){
  if(!root)return;
  if(viewOnly()){
   resumeSearch=null;
   pending?.cancel();
   matchCancel?.();
   cancelPrompt?.();
   stopTutorial?.();
   if(guided)window.RPG_TUTORIAL_GUIDE?.clear?.();
  }
  if(lastData)updateActions(root.querySelector('.rk-card'));
 }
 function render(data,msg=''){
  if(!root)return;
  const card=root.querySelector('.rk-card'),list=root.querySelector('.rk-list'),bar=root.querySelector('.rk-bar-stats');

  if(!data){
   card.innerHTML=`<p class="rk-wait" role="status">${esc(msg||'Loading…')}</p>${msg?'<button type="button" class="rk-play rk-retry">TRY AGAIN</button>':''}`;
   if(msg)card.querySelector('.rk-retry').addEventListener('click',()=>{ladderRequest?.cancel();ladderRequest=null;recoveryReloaded=false;
     if(window.RPG_V66_DISCONNECTED&&window.RPG_V68_CONNECTION?.reconnect){
      missedBoard=true;void window.RPG_V68_CONNECTION.reconnect();return;
     }
     render(null);void load(false,true);});
   list.innerHTML='';bar.innerHTML='';return;
  }
  renderedDay=jstToday();
  const me=data.me||{};
  const rows=[...(data.entries||[])];
  if(data.me&&!rows.some(e=>e.id===data.me_id))rows.push({...data.me,id:data.me_id,games:0}); // not played yet this season
  const placed=rows.filter(e=>e.position).length;
  const needTutorial=!tutorialDone();
  if(!needTutorial&&!opts.tutorialDone&&opts.onTutorialDone){opts.tutorialDone=true;opts.onTutorialDone();} // already played ranked (beta)
  card.innerHTML=`<div class="rk-id"><img src="${esc(iconSrc(opts.myIcon||me.icon_id))}" alt="" onerror="this.onerror=null;this.src='assets/profile-icons/mc.webp'"><span class="rk-me-name">${esc(opts.myName||me.name||'Player')}</span></div>
   <span class="rk-rating${milestone(me.rp)}"><small>DUEL RATING</small><b>${fmt(me.rp??1000)}</b></span>
   <span class="rk-sub-line">${me.games?`${wl(me)} W–L · #${me.position||'—'} of ${placed}`:'No duels yet this season'}</span>
   ${duelsToday(me)?`<span class="rk-day-line${resting(me)?' is-full':''}">Ranked duels today: <b>${fmt(Math.min(duelsToday(me),dayCap()))} / ${fmt(dayCap())}</b></span>`:''}
   <div class="rk-view" role="status" hidden><b>VIEW ONLY</b><span lang="ja">ランキング閲覧のみ</span></div>
   ${needTutorial?'<button type="button" class="rk-play rk-tut-main">TUTORIAL <span aria-hidden="true">▶</span></button>'
     :seasonClosed()?`<button type="button" class="rk-play rk-find is-closed">SEASON ENDED</button><span class="rk-closed-note">Season ${fmt(data.season)} is over. Wait for Season ${fmt((data.season||1)+1)}!</span><button type="button" class="rk-tut">TUTORIAL</button>`
     :resting(me)?`<button type="button" class="rk-play rk-find is-closed is-rest">BACK TOMORROW</button><span class="rk-closed-note">You played ${fmt(dayCap())} ranked duels today. Ranked opens again at midnight.</span><button type="button" class="rk-tut">TUTORIAL</button>`
     :'<button type="button" class="rk-play rk-find">FIND DUEL <span aria-hidden="true">▶</span></button><button type="button" class="rk-tut">TUTORIAL</button>'}`;
  card.querySelector('.rk-play').addEventListener('click',needTutorial?startTutorial:resting(me)?()=>{}:()=>void findDuel());
  card.querySelector('.rk-tut')?.addEventListener('click',startTutorial);
  card.querySelector('.rk-tut')?.addEventListener('pointerenter',()=>void preloadTutorial(),{once:true});
  updateActions(card);
  if(needTutorial&&!viewOnly()){firstVisitGuide();void preloadTutorial();}
  awayNotice(card,data);
  list.innerHTML=rows.length?rows.map(e=>rowHtml(e,data.me_id)).join(''):'<li class="rk-empty">No duels yet.</li>';

  bar.innerHTML=`<span class="rk-bar-box rk-season-num">Season ${fmt(data.season)}</span>${seasonBox()}
   <span class="rk-bar-box rk-total${milestone(me.rp)}"><i aria-hidden="true">♥</i><b>${fmt(me.rp??1000)}</b> rating</span>
   <span class="rk-bar-box rk-count"><b>${fmt(rows.length)}</b> players</span>
   <span class="rk-bar-box rk-games"><b>${fmt(me.games)}</b> duels</span>
   <span class="rk-bar-box rk-record"><b>${fmt(wins(me))}</b> W <i aria-hidden="true">/</i> <b>${fmt(losses(me))}</b> L</span>`;
  root.querySelector('.rk-bar-pos').textContent=me.position?`#${me.position}`:'—';
  scrollToMe(list);
  if(!ladderRequest)boardTimer();
  seasonTimer();
 }
 // A reply belongs to the exact lobby that requested it. A reopened lobby
 // can have the same player and still be a different navigation session.
 let menu=null,menuWasInert=false,pending=null,tutorialOwner=null,stopTutorial=null;
 const live=owner=>!!owner&&root===owner&&owner.isConnected;

 let ladderRequest=null,renderedDay='',resumeSearch=null;
 function resumeAfterSpeedCheck(owner){
  if(resumeSearch!==owner||!live(owner)||document.hidden||!introDone||owner.inert||!lastData)return;
  resumeSearch=null;
  if(!viewOnly()&&!seasonClosed()&&!resting(lastData.me)&&tutorialDone())void findDuel();
 }
 async function load(fresh=false,retry=false){
  const owner=root;
  if(!live(owner)||ladderRequest)return;
  let timeout;
  const request={cancel:null};
  ladderRequest=request;
  const ended=new Promise((resolve,reject)=>{
   request.cancel=()=>resolve(null);
   timeout=setTimeout(()=>{
    if(fresh){reject(Error('Connection timed out.'));return;}
    if(live(owner)&&ladderRequest===request){request.slow=true;render(null,'Standings are taking longer than usual.');}
   },fresh?30000:12000);
  });
  try{
   const data=await Promise.race([call('/api/ranked/ladder',fresh?{fresh:true}:retry?{retry:true}:{}),ended]);
   if(!live(owner)||ladderRequest!==request)return;
   if(!data||!Array.isArray(data.entries))throw Error('Standings unavailable.');
   if(fresh&&(owner.inert||seasonClosed()||document.hidden))return;
   lastData=data;missedBoard=false;recoveryReloaded=false;
   render(data);
   if(!fresh)resumeAfterSpeedCheck(owner);
  }catch(e){
   // Background updates must never erase a playable lobby on a spotty connection.
   if(live(owner)&&!fresh&&!request.slow)render(null,'Could not load the ladder: '+String(e?.message||e).slice(0,90));
  }finally{
   clearTimeout(timeout);
   if(ladderRequest===request){
    ladderRequest=null;
    if(live(owner)&&lastData)boardTimer();
    else if(live(owner))refreshMissedBoard();
   }
  }
 }
 // Disable the lobby immediately, but only show the loading panel if the
 // request outlasts a short cache hit. Escape and Cancel abandon this request.
 function prepare(owner,label,task,limit){
  return new Promise(resolve=>{
   let panel=null,settled=false;
   const focus=document.activeElement;
   owner.inert=true;owner.setAttribute('aria-busy','true');
   const finish=(ok,value)=>{
    if(settled)return;
    settled=true;clearTimeout(show);clearTimeout(timeout);panel?.remove();
    if(pending===request)pending=null;
    owner.inert=false;owner.removeAttribute('aria-busy');
    if(!ok&&live(owner)&&focus?.isConnected)focus.focus?.({preventScroll:true});
    resolve({ok:ok&&live(owner),value});
   };
   const request={cancel:()=>finish(false)};
   pending=request;
   const show=setTimeout(()=>{
    if(settled||!live(owner))return;
    panel=document.createElement('div');panel.className='rk-result rk-vs rk-mm rk-pending';
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',label);
    panel.innerHTML='<div class="rk-res-win"><div class="rk-win-bar"><span>RANKED</span><i aria-hidden="true">— □ ×</i></div>'+
     '<div class="rk-res-in"><b role="status" class="rk-mm-title"><span class="rk-spin" aria-hidden="true"></span>'+esc(label)+'</b>'+
     '<button type="button" class="rk-vs-back">Cancel</button></div></div>';
    const back=panel.querySelector('.rk-vs-back');back.addEventListener('click',request.cancel);
    document.body.appendChild(panel);back.focus({preventScroll:true});
   },120);
   // Artwork is optional. The duel endpoint also checks the season itself.
   const timeout=setTimeout(()=>finish(true,null),limit);
   Promise.resolve().then(task).then(value=>finish(true,value),()=>finish(true,null));
  });
 }
 function close(keepMusic=false){
  pending?.cancel();stopTutorial?.();tutorialOwner=null;finding=false;
  clearInterval(seasonTick);seasonTick=0;clearInterval(lbTick);lbTick=0;clearTimeout(lbRetry);lbRetry=0;
  ladderRequest?.cancel();ladderRequest=null;resumeSearch=null;lbFor=lbTries=0;
  document.removeEventListener('visibilitychange',lobbyVisibility);
  removeEventListener('rpg-v66-offline',boardOffline);removeEventListener('rpg-v66-online',boardOnline);
  cancelPrompt?.();matchCancel?.();matchCancel=null;missedBoard=false;recoveryReloaded=false;
  entrance?.stop();meObs?.disconnect();meObs=null;
  root?.remove();root=null;document.removeEventListener('keydown',onKey,true);
  if(menu)menu.inert=menuWasInert;menu=null;
  window.RPG_TUTORIAL_GUIDE?.clear?.();
  if(keepMusic!==true)window.RPG_MENU_BGM?.('modeSelect');
 }
 function onKey(e){
  if(e.key!=='Escape'||!root)return;
  e.preventDefault();e.stopPropagation();
  if(pending){pending.cancel();return;}
  if(!tutorialOwner&&!root.inert)close();
 }
 // ---- v148.79 FIND DUEL = matchmaking: the classmate just above you first; if nobody above you fits,
 // a training ghost built from your own pattern (pace, accuracy, how close your last duels were).
 // The search shows what it is doing; there is no "another ghost" reroll.
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 let finding=false;
 // ---- v148.81 speed check before your first duel: a normal run (words fall, slowly faster) that
 // ends when you fall behind. The game measures your real speed from it; the number stays hidden.
 function calibIntro(){
  return new Promise(resolve=>{
   ensureCss();
   const w=document.createElement('div');w.className='rk-result rk-vs rk-mm rk-place';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Speed check');
   w.innerHTML=`<div class="rk-res-win"><div class="rk-win-bar"><span>SPEED_CHECK.exe</span><i>— □ ×</i></div>
    <div class="rk-res-in"><small>RANKED · BEFORE YOUR FIRST DUEL</small><b class="rk-mm-title">SPEED CHECK</b>
     <p class="rk-pl-text">Play like normal: words fall and slowly get faster. Type as many as you can. It ends when the words pile up (about 1–2 minutes). It doesn't count, and it helps the game find you a fair match.</p>
     <div class="rk-confirm-btns rk-pl-btns"><button type="button" class="rk-play rk-pl-go">START <span aria-hidden="true">▶</span></button></div>
     <button type="button" class="rk-vs-back">Later</button></div></div>`;
   let done=false;const close=v=>{if(done)return;done=true;cancelPrompt=null;removeEventListener('keydown',key,true);w.remove();resolve(v);};
   cancelPrompt=()=>close(false);
   const key=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();close(false);}else if(ev.key==='Enter'){ev.preventDefault();ev.stopImmediatePropagation();close(true);}};
   w.querySelector('.rk-pl-go').addEventListener('click',()=>close(true));w.querySelector('.rk-vs-back').addEventListener('click',()=>close(false));
   addEventListener('keydown',key,true);document.body.appendChild(w);w.querySelector('.rk-pl-go').focus();
  });
 }
 function mmWindow(onCancel){
  ensureCss();
  const w=document.createElement('div');w.className='rk-result rk-vs rk-mm';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Matchmaking');
  w.innerHTML=`<div class="rk-res-win">${sticker(STICKERS.confused.file,'rk-reaction')}<div class="rk-win-bar"><span>MATCHMAKING.exe</span><i>— □ ×</i></div>
   <div class="rk-res-in"><small>RANKED · GHOST DUEL</small><b class="rk-mm-title"><span class="rk-spin" aria-hidden="true"></span>FINDING YOUR MATCH</b>
    <ol class="rk-mm-steps" aria-live="polite"></ol><button type="button" class="rk-vs-back">Cancel</button></div></div>`;
  const ol=w.querySelector('.rk-mm-steps');let cancelled=false;
  const end=()=>{if(cancelled)return;cancelled=true;removeEventListener('keydown',key,true);w.remove();onCancel?.();};
  const key=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();end();}};
  w.querySelector('.rk-vs-back').addEventListener('click',end);addEventListener('keydown',key,true);document.body.appendChild(w);
  return {get cancelled(){return cancelled||!w.isConnected;},
   step(text){const li=document.createElement('li');li.textContent=text;ol.appendChild(li);return t=>{li.classList.add(t?'is-ok':'is-no');if(t&&t!==true){const s=document.createElement('span');s.textContent=t;li.appendChild(s);}};},
   close(){removeEventListener('keydown',key,true);w.remove();}};
 }
 async function findDuel(){
  if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('shared'))return;
  const owner=root;
  if(!live(owner)||owner.inert||pending||tutorialOwner||finding||!opts.onPlay)return;
  if(window.RPG_V66_DISCONNECTED){matchNotice('Offline · reconnect to play');void window.RPG_V68_CONNECTION?.reconnect?.();return;}
  matchNotice('');
  const search={};finding=search;
  const release=()=>{if(finding===search){finding=false;owner.inert=false;}};
  const check=await prepare(owner,'CHECKING SEASON',()=>call('/api/ranked/season',{}),6000);
  if(!check.ok||!live(owner)||finding!==search){release();return;}
  const s=check.value;
  // A slow season check can finish on the first frame of the cutoff.
  if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('shared')){release();return;}
  if(!s?.ok||window.RPG_V66_DISCONNECTED){release();matchNotice('Season check failed · try again');return;}
  if(lastData&&s?.ok){const was=seasonClosed(),endBefore=seasonEnd();lastData={...lastData,endsAt:s.endsAt??null,season:s.season??lastData.season};
   if(s.closed){release();render(lastData);seasonOverWindow();return;}
   if(was||endBefore!==seasonEnd())render(lastData);}
  owner.inert=true;
  let mine=lastData?.me?.rp??1000,halfGain=false,match,stakes;
  const D=DUEL(),card=window.ADVENTURE_PLAYER?.card_code,pace=D?.myPace?.(card)||0,placement=pace?0:D?.mySpeed?.(card)?.aps||0;
  // v148.81 no typing speed yet → the speed check run first (Later = stay in the lobby)
  if(D?.mySpeed&&!D.mySpeed(card)&&opts.onCalibrate){let go=false;try{go=await calibIntro();}finally{release();}
   if(go&&live(owner)&&!viewOnly()){const run=opts.onCalibrate;close(true);run();}return;}
  let deadline=0,finishSearch;
  const expiry=new Promise(resolve=>{finishSearch=resolve;deadline=setTimeout(()=>resolve(null),12000);});
  const cancel=()=>{clearTimeout(deadline);finishSearch(null);if(finding===search)matchCancel=null;release();};
  const mm=mmWindow(cancel),t0=Date.now();matchCancel=()=>{cancel();mm.close();};
  let ghost=null,why='';
  try{
   const done=mm.step('Checking higher ratings first, then nearby players…');
   let r=null;try{r=await Promise.race([call('/api/duel/find',{pace,placement,cancelled:()=>finding!==search||mm.cancelled||!live(owner)||viewOnly()}),expiry]);}catch(err){console.warn('Duel search:',err);}
   if(!r||r.ok===false||window.RPG_V66_DISCONNECTED){
    if(!mm.cancelled&&live(owner))matchNotice('Match search failed · try again');
    return;
   }
   await wait(Math.max(0,900-(Date.now()-t0)));if(mm.cancelled||!live(owner))return;
   ghost=r?.ghost||null;why=r?.why||'';
   mine=r.me?.rp??mine;halfGain=r.halfGain===true;stakes=r.stakes;
   match={season:r.season??s.season,reset:r.reset??0,id:ghost?.id||'bot',bot:!ghost||!!ghost.bot};
   if(r?.closed){mm.close();release();if(lastData){lastData={...lastData,endsAt:r.endsAt??lastData.endsAt};render(lastData);}seasonOverWindow();return;}
   if(r?.rest){mm.close();release();if(lastData){lastData={...lastData,me:{...(lastData.me||{}),day:jstToday(),dayGames:r.today}};render(lastData);}return;} // v148.91 daily limit
   done(ghost?`${ghost.name} · ${fmt(ghost.rating)}`:'');
   if(!ghost){
    mm.step(why==='top'?'No classmate in range yet.':why==='pace'?'No classmate in range matches your speed yet.':why==='rules'?'Classmate ghosts are not switched on yet.':'No suitable recording in range yet.')(false);
    await wait(500);if(mm.cancelled||!live(owner))return;
    const read=mm.step('Reading your last duels…');
    const f=D?.myForm?.(card)||{n:0,last:[],acc:0};
    await wait(700);if(mm.cancelled||!live(owner))return;
    read(f.n||f.acc?`${f.acc?`${Math.round(f.acc*100)}% right`:''}${f.acc&&f.last.length?' · ':''}${f.last.length?`last ${f.last.map(x=>x>0?'W':'L').join(' ')}`:''}`:'First duel: starting at an even pace');
    const build=mm.step('Building a training ghost for a close fight…');
    if(D){
     const seed=Date.now()&0x7fffffff,scale=stakes?.trainingScale??1;
     ghost=D.matchBot?D.matchBot(mine,card,seed,scale):D.botGhost(mine,seed,{pace,trainingScale:scale});
    }
    await wait(600);if(mm.cancelled||!live(owner))return;
    build(true);
   }
   await wait(350);if(mm.cancelled||!live(owner))return;
  }finally{clearTimeout(deadline);if(finding===search)matchCancel=null;release();mm.close();}
  if(!ghost||!live(owner)||viewOnly())return;
  vsWindow({...ghost,match},mine,halfGain,stakes);
 }
 // VS window: who the ghost is and what a win / loss is worth.
 function vsWindow(ghost,mine,halfGain=false,stakes){
  const owner=root;owner.inert=true;
  ensureCss();window.RPG_SFX?.windowOpen?.();
  const D=DUEL(),bot=!!ghost.bot,quote=window.RPG_V66?.quoteDuel;
  // A response with stakes already includes all personal adjustments.
  // Older match responses can still use the same scoring code as settlement.
  if(!stakes&&quote){
   const settings={halfGain,teacher:opts.myGrade==='t'||halfGain};
   const w=quote(mine,ghost.rating,true,bot,settings),l=quote(mine,ghost.rating,false,bot,settings);
   stakes={win:w.delta,loss:l.delta,bonus:w.bonus,softCap:w.softCap};
  }
  const base=stakes?.win??(D?D.elo(mine,ghost.rating,true,bot):16);
  const win=stakes?.win??(halfGain&&base>0?Math.max(1,Math.round(base/2)):base);
  const lose=stakes?.loss??Math.max(-mine,D?D.elo(mine,ghost.rating,false,bot):-16);
  const note=bot&&stakes?.trainingWins!=null?'Training wins today · '+fmt(stakes.trainingWins)+(stakes.softCap?' · Soft cap applied':'')
   :stakes?.bonus?'Includes a +'+fmt(stakes.bonus)+' RP comeback bonus on a win.'
   :stakes?.softCap?'Soft cap applied · Wins still earn RP.'
   :ghost.rating<mine?'Lower rating · smaller reward, more RP at risk.':'';

  // Only the challenger sees the quoted stakes and personal adjustments.
  const w=document.createElement('div');w.className='rk-result rk-vs';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Ghost duel');
  w.innerHTML=`<div class="rk-res-win">${sticker(STICKERS.hype.file,'rk-reaction')}<div class="rk-win-bar"><span>MATCH_FOUND.exe</span><i>— □ ×</i></div>
   <div class="rk-res-in"><small>RANKED · GHOST DUEL</small>
    <div class="rk-vs-row"><span class="rk-vs-side"><img src="${esc(iconSrc(opts.myIcon))}" alt="" onerror="this.onerror=null;this.src='assets/profile-icons/mc.webp'"><b>${esc(opts.myName||'You')}</b><small>${fmt(mine)}</small></span>
     <i class="rk-vs-x" aria-hidden="true">VS</i>
     <span class="rk-vs-side is-ghost"><img src="${esc(iconSrc(ghost.ops?.[0]))}" alt="" onerror="this.onerror=null;this.src='assets/profile-icons/mc.webp'"><b>${esc(ghost.name||'Ghost')}</b><small>${ghost.bot?'TRAINING GHOST':`${fmt(ghost.rating)} · ${ghost.rating>mine?'higher rating':ghost.rating<mine?'lower rating':'same rating'}`}</small>${gradeChip(ghost.grade)}</span></div>
    <p class="rk-vs-stakes"><span class="is-up">WIN +${Math.max(0,win)}</span><span class="is-down">LOSE ${lose<0?'−':''}${Math.abs(Math.min(0,lose))}</span></p>
    ${note?`<p class="rk-vs-note">${esc(note)}</p>`:''}
    <div class="rk-confirm-btns"><button type="button" class="rk-play rk-vs-go">PICK SQUAD <span aria-hidden="true">▶</span></button></div>
    <button type="button" class="rk-vs-back">Back</button></div></div>`;
  // v148.72: Escape closes only this window (window capture runs before the Ranked screen's own Escape)
  const end=()=>{removeEventListener('keydown',key,true);w.remove();owner.inert=false;if(cancelPrompt===end)cancelPrompt=null;};
  cancelPrompt=end;
  const key=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();end();}};
  w.querySelector('.rk-vs-back').addEventListener('click',end);
  w.querySelector('.rk-vs-go').addEventListener('click',()=>{if(!w.isConnected||!live(owner))return;end();if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('shared'))return;if(window.RPG_V66_DISCONNECTED){matchNotice('Offline · reconnect to play');return;}const go=opts.onPlay;close(true);go(ghost);}); // the game calls markReturn() once the duel really starts
  addEventListener('keydown',key,true);document.body.appendChild(w);w.querySelector('.rk-vs-go').focus();
 }
 // v148.44 Ranked tutorial: required once (TUTORIAL replaces PLAY RANKED), always available after.
 const tutorialDone=()=>!!opts.tutorialDone||(lastData?.me?.games||0)>0;
 async function startTutorial(){
  if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('shared'))return;
  const owner=root;
  if(!live(owner)||owner.inert||pending||finding||tutorialOwner||!opts.onTutorial)return;
  const go=opts.onTutorial,grade=opts.myGrade,name=opts.myName;
  tutorialOwner=owner;
  window.RPG_TUTORIAL_GUIDE?.clear?.();
  try{
   const ready=await prepare(owner,'LOADING TUTORIAL',preloadTutorial,3000);
   if(!ready.ok||!live(owner)||viewOnly())return;
   // Keep the Ranked screen underneath the intro until the squad picker
   // takes over. There must never be an interactive frame of Mode Select.
   owner.inert=true;
   await gradesIntro({grade,name},owner);
   if(!live(owner)||viewOnly())return;
   close(true);go();
  }finally{
   if(tutorialOwner===owner){tutorialOwner=null;owner.inert=false;}
  }
 }
 // ---- v148.44 tutorial visual: 1年生 / 2年生 / 3年生 → same words → one fight → the ranks
 const CHIBI=()=>media('assets/ranked/tutorial-chibi.webp');
 const TUT_ART=['assets/ranked/grade-1.webp','assets/ranked/grade-2.webp','assets/ranked/grade-3.webp','assets/ranked/grades-fight.webp','assets/ranked/tutorial-chibi.webp',
  'assets/ranked/duel-player.webp','assets/ranked/duel-ghost.webp','assets/ranked/duel-fight.webp'];
 let tutArtP=null;
 const preloadTutorial=()=>tutArtP||(tutArtP=Promise.all(TUT_ART.map(p=>new Promise(res=>{const i=new Image();i.decoding='async';i.onload=i.onerror=()=>res();try{i.src=media(p);}catch(_){res();}}))));
 // v148.93 how a duel works, almost no words: you (your name) VS a ghost (1年生 / 2年生 / 3年生 / TRAINING),
 // then the two of them typing at each other, then the demo duel.
 const GHOST_ROLL=['1年生','2年生','3年生','TRAINING'];
 async function gradesIntro({grade,name}={},owner=null){
  ensureCss();
  if(!owner)await Promise.race([preloadTutorial(),wait(3000)]);
  const S=window.RPG_SFX,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,T=reduce?0:1;
  const el=document.createElement('div');el.className='rk-gi';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','How Ranked duels work');
  const g=['1','2','3'].includes(String(grade))?String(grade):'';
  el.innerHTML=`<div class="rk-gi-win"><div class="rk-win-bar"><span>ALL_GRADES.exe</span><button type="button" class="rk-gi-skip">SKIP ▸▸</button></div>
   <div class="rk-gi-body">
    <section class="rk-gi-p1">
     <p class="rk-gi-head"><b>ALL GRADES · ONE LADDER</b><span>全学年いっしょ</span></p>
     <div class="rk-gi-row">${['1','2','3'].map(n=>`<figure class="rk-gi-card${g===n?' is-you':''}" data-g="${n}"><img src="${esc(media(`assets/ranked/grade-${n}.webp`))}" alt="" decoding="async"><figcaption><b>${n}年生</b><span>Year ${n}</span></figcaption>${g===n?'<i class="rk-gi-you">YOU</i>':''}</figure>`).join('')}</div>
     <div class="rk-gi-mid"><svg class="rk-gi-arrows" aria-hidden="true"></svg><p class="rk-gi-ribbon"><b>SAME WORDS</b><span>同じ単語</span></p></div>
     <figure class="rk-gi-fight"><img src="${esc(media('assets/ranked/grades-fight.webp'))}" alt="" decoding="async"><figcaption>Everyone races on the same words!</figcaption></figure>
    </section>
    <section class="rk-gi-p2" hidden>
     <p class="rk-gi-head"><b>GHOST DUELS</b><span>ゴーストバトル</span></p>
     <div class="rk-gd" aria-hidden="true">
      <div class="rk-gd-match">
       <figure class="rk-gd-side rk-gd-you"><img src="${esc(media('assets/ranked/duel-player.webp'))}" alt="" decoding="async" draggable="false"><figcaption><b>${esc(String(name||'').trim()||'You')}</b></figcaption></figure>
       <b class="rk-gd-vs">VS</b>
       <figure class="rk-gd-side rk-gd-ghost"><img src="${esc(media('assets/ranked/duel-ghost.webp'))}" alt="" decoding="async" draggable="false"><figcaption><i>👻</i><b class="rk-gd-roll">${GHOST_ROLL[0]}</b></figcaption></figure>
      </div>
      <figure class="rk-gd-fight"><img src="${esc(media('assets/ranked/duel-fight.webp'))}" alt="" decoding="async" draggable="false"></figure>
     </div>
     <p class="rk-gi-sr">You duel a ghost: a recorded run from a 1st, 2nd or 3rd year, or a training ghost.</p>
    </section>
   </div>
   <button type="button" class="rk-play rk-gi-next" hidden>NEXT <span aria-hidden="true">▶</span></button></div>
   <img class="rk-gi-chibi" src="${esc(CHIBI())}" alt="" aria-hidden="true" decoding="async" draggable="false">`;
  document.body.appendChild(el);S?.windowOpen?.();
  const timers=[],later=(ms,fn)=>timers.push(setTimeout(fn,ms*T));
  const next=el.querySelector('.rk-gi-next'),svg=el.querySelector('.rk-gi-arrows');
  // Arrows from each grade card to the fight picture, drawn to the real layout.
  const drawArrows=()=>{
   const mid=el.querySelector('.rk-gi-mid').getBoundingClientRect();if(!mid.width)return;
   const fx=el.querySelector('.rk-gi-fight img').getBoundingClientRect(),W=mid.width,H=mid.height,cx=fx.left+fx.width/2-mid.left;
   svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
   svg.innerHTML=[...el.querySelectorAll('.rk-gi-card')].map((c,i)=>{
    const r=c.getBoundingClientRect(),x=r.left+r.width/2-mid.left,ex=cx+(x-cx)*.22,ey=H-6;
    const d=`M${x.toFixed(1)} 4 Q${x.toFixed(1)} ${(H*.62).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    const ang=Math.atan2(ey-H*.62,ex-x),a1=ang+2.55,a2=ang-2.55,L=15;
    return `<path class="rk-gi-line" style="--d:${i*90}ms" d="${d}" pathLength="100"/><polygon class="rk-gi-head-ar" style="--d:${i*90}ms" points="${ex},${ey} ${(ex+L*Math.cos(a1)).toFixed(1)},${(ey+L*Math.sin(a1)).toFixed(1)} ${(ex+L*Math.cos(a2)).toFixed(1)},${(ey+L*Math.sin(a2)).toFixed(1)}"/>`;
   }).join('');
  };
  const onResize=()=>drawArrows();addEventListener('resize',onResize);
  let phase=1,resolveP;const doneP=new Promise(r=>resolveP=r);
  let finished=false;
  const finish=()=>{
   if(finished)return;finished=true;
   if(stopTutorial===finish)stopTutorial=null;
   timers.forEach(clearTimeout);removeEventListener('resize',onResize);
   el.inert=true;el.classList.add('is-out');setTimeout(()=>el.remove(),reduce?0:260);resolveP();
  };
  if(owner)stopTutorial=finish;
  el.querySelector('.rk-gi-skip').focus({preventScroll:true});
  const showNext=label=>{next.innerHTML=`${label} <span aria-hidden="true">▶</span>`;next.hidden=false;next.focus({preventScroll:true});};
  // Phase 1: the three grades pop in, yours lights up, arrows grow into one fight.
  [0,1,2].forEach(i=>later(350+i*480,()=>{el.querySelectorAll('.rk-gi-card')[i].classList.add('is-in');S?.item?.();}));
  if(g)later(1950,()=>{el.classList.add('is-you-on');S?.confirm?.();});
  later(g?3000:2100,()=>{el.classList.remove('is-you-on');drawArrows();el.classList.add('is-arrows');S?.whoosh?.();});
  later(g?3500:2600,()=>{el.classList.add('is-ribbon');S?.slideIn?.();});
  later(g?4100:3200,()=>{el.classList.add('is-fight');S?.burst?.();});
  later(g?4700:3800,()=>showNext('NEXT'));
  next.addEventListener('click',()=>{
   if(finished||next.hidden)return;
   if(phase===2){finish();return;}
   phase=2;next.hidden=true;S?.slideOut?.();
   el.querySelector('.rk-gi-p1').hidden=true;el.querySelector('.rk-gi-p2').hidden=false;el.classList.add('is-p2');
   // You slide in, the ghost floats in, VS slams; the ghost's label rolls 1年生 → 2年生 → 3年生 → TRAINING
   // (it can be any of them), then both fade into the typing fight and START opens the demo duel.
   later(200,()=>{el.classList.add('gd-you');S?.slideIn?.();});
   later(650,()=>{el.classList.add('gd-ghost');S?.whoosh?.();});
   later(1100,()=>{el.classList.add('gd-vs');S?.burst?.();});
   const roll=el.querySelector('.rk-gd-roll');
   for(let k=1;k<=GHOST_ROLL.length*2-1;k++)later(1100+k*560,()=>{
    roll.textContent=GHOST_ROLL[k%GHOST_ROLL.length];roll.classList.remove('is-flip');void roll.offsetWidth;roll.classList.add('is-flip');S?.item?.();});
   const fightAt=1100+GHOST_ROLL.length*2*560+250;
   later(fightAt,()=>{el.classList.add('gd-fight');S?.whoosh?.();});
   later(fightAt+900,()=>showNext('START'));
  });
  el.querySelector('.rk-gi-skip').addEventListener('click',()=>{S?.back?.();finish();});
  if(reduce)requestAnimationFrame(drawArrows);
  return doneP;
 }
 let introDone=true,justTrained=false,guided=false;
 function firstVisitGuide(){
  const g=window.RPG_TUTORIAL_GUIDE;
  if(viewOnly()||!g||guided||!root||root.inert||tutorialOwner||!introDone||!lastData||tutorialDone()||!root.querySelector('.rk-tut-main'))return;
  guided=true;const K='KURO CH. RANKED';
  const steps=[
   {target:'.rk-comments',title:'The board',text:'Your class ranking.'},
   {target:'.rk-tut-main',title:'Tutorial first',text:'Tap TUTORIAL first!',last:true}];
  const owner=root;
  const show=i=>{const st=steps[i];if(!st||!live(owner)||owner.inert||viewOnly())return;
   g.show({target:st.target,allowTarget:!!st.last,clearOnTarget:true,chibi:CHIBI(),kicker:K,title:st.title,text:st.text,
    button:st.last?null:{label:'NEXT',onClick:()=>show(i+1)}});}; // v148.54: the first time, TUTORIAL is the way forward
  show(0);
 }
 function open(o){
  if(window.RPG_SCHOOL?.paused||window.RPG_SCHOOL?.state?.all?.closed)return;
  const withIntro=!!o&&o.intro!==false;introDone=!withIntro;
  if(root)close(true);
  if(o)opts=o;ensureCss();guided=false;lastData=null;window.RPG_TUTORIAL_GUIDE?.clear?.();
  menu=document.getElementById('overlay');
  if(menu){menuWasInert=!!menu.inert;menu.inert=true;}
  const owner=document.createElement('div');
  // v148.81 back from the speed check: go straight into matchmaking (once the ladder has loaded)
  if(autoFind){
   autoFind=false;
   const card=window.ADVENTURE_PLAYER?.card_code;
   if(DUEL()?.mySpeed?.(card))resumeSearch=owner;
  }
  const mood=pick(MOODS),st=STICKERS[mood];

  root=owner;root.className='rk';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Ranked');
  if(!withIntro)root.classList.add('is-live');
  root.innerHTML=`<div class="rk-bg" aria-hidden="true"></div>
   <img class="rk-logo" src="${esc(media('assets/ranked/kuro-crest.webp'))}" alt="" aria-hidden="true" decoding="async" draggable="false">
   <div class="rk-top" aria-hidden="true">${meter()}<span>KURO CH.</span><i></i><b>RANKED</b></div>
   <button type="button" class="rk-close" aria-label="Back to Mode Select">✕</button>
   <div class="rk-stage">
    <section class="rk-screen" aria-label="My rank"><div class="rk-screen-in">
     <div class="rk-camera" aria-hidden="true"><img class="rk-studio" src="${esc(media(STUDIO))}" alt="" draggable="false" onerror="this.hidden=true"></div>
     <div class="rk-float" aria-hidden="true">${streamMarkup()}</div>
     <span class="rk-livenow" aria-hidden="true"><i></i>LIVE NOW</span>
     <div class="rk-kurone rk-mood-${mood}" aria-hidden="true">${sticker(st.file,'rk-emote')}</div>
     <p class="rk-say"><b>Kurone</b><span>${esc(justTrained?'Tutorial done. Now it counts!':pick(st.lines))}</span></p>
     <div class="rk-card"></div>
    </div></section>
    <section class="rk-comments" aria-label="Leaderboard"><header><i aria-hidden="true"></i>LEADERBOARD <small>RATING</small></header><ol class="rk-list" tabindex="0" aria-label="Class standings"></ol><footer class="rk-lb-foot" hidden><span><i aria-hidden="true">⟳</i>UPDATES IN</span><b class="rk-lb-left" aria-live="off">--:--</b></footer></section>
   </div>
   <footer class="rk-bar"><span class="rk-bar-tag">RANKED</span><span class="rk-bar-stats"></span><span class="rk-bar-pos"></span></footer>`;
  mountStream(owner);
  document.body.appendChild(root);
  owner.inert=withIntro;
  root.querySelector('.rk-close').addEventListener('click',()=>{if(live(owner)&&!owner.inert)close();});
  document.addEventListener('keydown',onKey,true);
  document.addEventListener('visibilitychange',lobbyVisibility);
  addEventListener('rpg-v66-offline',boardOffline);addEventListener('rpg-v66-online',boardOnline);
  if(document.hidden)lobbyVisibility();
  window.RPG_MENU_BGM?.('ranked');
  render(null);const dataP=load();
  justTrained=false;
  if(withIntro)void tvOn(dataP).then(()=>{if(live(owner))intro(owner);}).catch(()=>{
   if(live(owner)){entrance?.stop();owner.inert=false;introDone=true;owner.classList.add('is-live');firstVisitGuide();resumeAfterSpeedCheck(owner);}
  });
 }


 // v172. Fictional stream comments, all local. Each group of 12 has six JP lines, four EN and two reactions.
 const DANMAKU=[
  'わこつううう','きちゃあああ','待機勢、大勝利','開幕から草','待機所で盛り上がりすぎｗ','今北産業','初見です（古参）','コメ欄ただいま〜','通知くん仕事した','まだロビーで草','点呼しまーす ノ','コメント速すぎ定期',
  'ﾊﾟﾁﾊﾟﾁ👏','ん？ 流れ変わったな','勝ったな、風呂入ってくる','コメ欄の団結力よ','今の見た人いる？','ここすき','ここすきニキすき','ここ無限リピ','切り抜き班ここです','神回確定演出','※ここまでロビーです','見どころしかない件',
  '草に草生やすなｗ','大草原不可避','腹筋返してｗｗｗ','お茶吹いたｗ','声出たｗｗｗ','コメント欄も二度見','待って無理ｗｗ','その発想はなかった','解説ニキ助かる','翻訳ニキどこ？','有識者求む','語彙力ログアウト',
  'クロネしか勝たん','クロネ、コメ読んで！','今こっち見たよな？','クロネの「圧」助かる','今日もビジュ良すぎ','推しが今日も尊い','クロネ先生そこテスト？','椅子視点もくださいｗ','猫ニキも見とる','これ無料で見ていいの？','クロネのドヤ顔たすかる','スクショタイムきた',
  '指に何積んでるん？','小指だけ有給で草','右手と左手が初対面','手元配信はよ','指がログインしました','指増えてない？','今の人力ってマ？','打鍵音ＡＳＭＲ助かる','キーボード視点求む','エンターのクセ強っ','ｗだけ打つの速い民','手汗で水属性になった',
  'ゴースト強すぎん？','幽霊なのに手あるんか','中の人、先生説','おばけも英検持ち？','ゴーストくんガチ勢やん','昨日の自分がラスボス','成仏ＲＴＡはじまった','除霊配信と聞いて','ラグ「俺じゃない」','変換「呼んだ？」','全角ニキおって草','誤字は仕様です（震え声）',
  '【速報】先生巡回済み','先生、これも英語です','授業中に神回きた','今のとこ赤線な','教科書仕事してｗ','コメント欄が本編で草','先輩の圧を感じる','１年生つよすぎ案件','２年生の民おる？','３年生の本気きちゃ','隣の席から失礼します','給食ニキ、献立たすかる',
  'スパチャです つ🍮','まばたきしたら終わる','逆転フラグ立った？','１ＨＰあれば誤差','実質ノーダメ理論','優勝でよくない？','８８８８８８８８','ナイスすぎるうう','神プレイの予感しかない','それは聞いてないｗ','対ありでした！','アンコール！ もう１戦！',
 ];
 const CHAT_PAIRS=[
  ['初見です','昨日もいたぞｗ'],
  ['初コメ失礼します','コメント１００回目おめ'],
  ['今北。何があった？','まだ始まってないｗ'],
  ['音入ってる？','打鍵音だけ爆音で草'],
  ['倍速やめてｗ','これ等速です'],
  ['手元カメラは？','速すぎて映らんらしい'],
  ['クロネと目が合った','それ全員と合ってるぞ'],
  ['クロネの隣、空いてる？','そこ猫の席です'],
  ['クロネしか見えん','英単語も見てｗ'],
  ['先生いないよね？','先生「見てます」'],
  ['ここテストに出ますか','先生「出します」'],
  ['先生きた！ 隠れろ！','全員静かになるの草'],
  ['宿題終わった人ー？','急にコメ止まるやん'],
  ['給食の時間きた？','まだ１時間目やぞｗ'],
  ['今日の給食なに？','ここ献立表じゃないぞｗ'],
  ['今何時？','ランクの時間です'],
  ['代打、うちの猫','猫「ａａａａａ」'],
  ['キーボード生きてる？','キー「もう無理です」'],
  ['誰か小指を呼んで','小指「本日休みです」'],
  ['通訳お願いします','訳「めっちゃ速い」'],
  ['１位のコツ教えて','まず指を１０本用意します'],
  ['ゴーストさん一言！','幽霊「英語こわい」'],
  ['ラスト１戦！','そのセリフ今日８回目'],
  ['風呂から戻った','風呂ＲＴＡ世界記録で草'],
 ];
 const CHAT_EN=[
  'LET’S GOOO!','GG, everyone!','First in chat!','Chat, roll call!','Kuro Ch. is LIVE','We’re so back','Wait, I’m early?!','I saved you a seat','Good luck!','Ready when you are','Sound on!','Ranked time!',
  'My hands are buffering','My pinky is on break','Thumbs on SPACE duty','My fingers need Wi-Fi','Left hand, wake up!','Ten fingers. One key.','My brain is loading','My hands said NOPE','I type with one paw','Keyboard ASMR','Tap tap BOOM','My fingers have zoomies',
  'My cat hit READY','Meow means GO','Cat on the keys again','Paws off my rank!','Kurone saw that!','Kurone, blink twice','Clip it, Kurone!','Kurone fan club','CHAT, SHE WAVED!','Is that a cat buff?','My cat can spell CAT','That chair looks comfy',
  'Who taught the ghost?!','Ghost in my class?!','BOO! Nice typing','That ghost has hands','Is my ghost awake?','Ghost vs. homework','Too fast to haunt','Who gave it coffee?','My ghost got an A','The ghost said GG','Can ghosts high-five?','Spooky fast!',
  'Can I eat my points?','Lunch buff +10','One more rice ball','Will type for snacks','I smell curry','Save me some pudding','Is it lunch yet?','Snack break when?','I brought popcorn','Milk power!','My toast is cheering','Fueled by noodles',
  'English class got real','Teacher in chat?!','Homework speedrun','Is this on the test?','I know that word!','Wait, silent E?!','Who spelled Wednesday?','So many letters!','B and D switched seats','Spelling bee boss','Can I phone a friend?','Today I learned FAST',
  'Caps Lock jump scare','Backspace is my MVP','Space bar to the moon','Where is the Q key?','I meant to type that','One HP is plenty','One key at a time','Was that a speedrun?','I blinked. Replay pls','My desk is shaking','That combo though!','WASD on vacation',
  'CLIP THAT!','Nice one!','Clean combo!','Comeback time!','Big brain play','Go team go!','OK, that was FAST','Chat, make some noise','One more round!','Breathe. Type. Win.','You’ve got this!','GG, run it back!',
 ];
 const CHAT_EMOTES=[
  '(ง •̀_•́)ง','ヽ(・∀・)ﾉ','٩(ˊᗜˋ*)و','ᕦ(ò_óˇ)ᕤ','＼(＾▽＾)／','ヾ(≧▽≦*)o','ฅ(•ω•)ฅ','ヾ(｡>﹏<｡)ﾉ','( ﾟдﾟ)ﾊｯ!','Σ(ﾟДﾟ)','（　＾ω＾）','ｷﾀ━━(ﾟ∀ﾟ)━━!!',
  '( ˘ω˘ )ｽﾔｧ','壁｜дﾟ)ﾁﾗｯ','(・_・;)','えっ(ﾟдﾟ)！？','ﾋｪｯ…(°ロ°)','あっ… ( ﾟーﾟ)','(´；ω；｀)','_(:3 」∠)_','お茶どぞ ( ・∀・)つ旦','手汗💦💦','えええええ！？','ﾎﾟｶｰﾝ( ﾟoﾟ)',
  '８８８８８８８','👏👏👏','草ぁぁ🌱','ｗｗｗｗｗｗ','👻💨💨','猫しか勝たん🐾','にゃーん🐈','🍙🍙🍙','神すぎ✨','推せる💖','ざわ…ざわ…','尊い…🙏',
  'GG ✨','GO GO GO 🔥','💗💗💗','NICE!! 👏','YESSS 🙌','👀❗','BRB 🍜','WOW (☆▽☆)','FIGHT!! 💪','🔥🔥🔥','POOF! 👻','LET’S GO 🚀',
 ];

 function shuffled(lines){
  const deck=lines.slice();
  for(let i=deck.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  return deck;
 }
 // Shuffle without replacement, then keep the last 8 draws out of the next 8.
 function makeDeck(lines){
  let deck=[],recent=[];
  return ()=>{
   if(!deck.length){
    const pool=shuffled(lines.filter(line=>!recent.includes(line)));
    deck=shuffled([...pool.slice(8),...recent]).concat(pool.slice(0,8));
    recent=[];
   }
   const line=deck.pop();
   if(deck.length<8)recent.push(line);
   return line;
  };
 }
 const drawChat={ja:makeDeck(DANMAKU),en:makeDeck(CHAT_EN),emote:makeDeck(CHAT_EMOTES),pair:makeDeck(CHAT_PAIRS)};
 // Seed in travel order so the setup passes just ahead of the reply.
 const chatCycle=['ja','en','emote','ask','reply','en','ja','en','ja','emote','en','ja'];
 function streamQueue(){
  let i=0,reply;
  return ()=>{
   const kind=chatCycle[i++%chatCycle.length];
   if(kind==='ask'){
    const [text,answer]=drawChat.pair();
    reply=answer;
    return {kind,text};
   }
   return {kind,text:kind==='reply'?reply:drawChat[kind]()};
  };
 }
 // Nine fixed slots on three tracks. Only change an offscreen slot at the loop boundary.
 // Transform animations handle all motion, with no polling, measurements or per-frame JS.
 function streamMarkup(){
  return [0,1,2].map(row=>`<div class="rk-track">${[0,1,2].map(col=>{
   const order=row+col*3;
   return `<span class="rk-flight" data-order="${order}" style="--order:${order}"></span>`;
  }).join('')}</div>`).join('');
 }
 function fillFlight(slot,nextChat){
  const {kind,text}=nextChat();
  slot.dataset.kind=kind;
  slot.lang=kind==='en'?'en':'ja';
  slot.textContent=text;
  if(kind==='emote'){
   const face=new Image();
   face.alt='';face.draggable=false;face.decoding='async';
   face.onerror=()=>face.remove();
   const mood=/ﾋｪ|えっ|ﾟд|ﾟД|ﾎﾟ|💦|；|あっ|👀|👻/.test(text)?'confused':/🔥|GO|FIGHT|８|👏|ᕦ|ง/.test(text)?'hype':'excited';
   face.src=media(STICKERS[mood].file);
   slot.prepend(face);
  }
 }
 function mountStream(owner){
  const stream=owner.querySelector('.rk-float');
  const nextChat=streamQueue();
  const slots=Array.from(stream.querySelectorAll('.rk-flight')).sort((a,b)=>a.dataset.order-b.dataset.order);
  for(const slot of slots)fillFlight(slot,nextChat);
  stream.addEventListener('animationiteration',e=>{
   if(e.animationName==='rk-fly'&&live(owner)&&!document.hidden&&e.target.classList.contains('rk-flight'))fillFlight(e.target,nextChat);
  });
 }
 function introComments(){
  const jp=shuffled(DANMAKU),en=shuffled(CHAT_EN),reactions=shuffled(CHAT_EMOTES);
  return Array.from({length:10},(_,k)=>{
   const a=jp.pop(),b=k%4===2?reactions.pop():en.pop(),dur=5.6+k%4*1.15;
   return `<div class="rk-lane" style="--dur:${dur}s;--advance:-${(dur*((.82+k*.381)%1)).toFixed(2)}s"><span>${esc(k%2?b:a)}</span><span>${esc(k%2?a:b)}</span></div>`;
  }).join('');
 }
 const STUDIO='assets/ranked/kuro-studio.webp',IDLE='assets/stickers/kurone-reveal-4.webp';
 const PRELOAD=()=>[STUDIO,IDLE,...Object.values(STICKERS).map(s=>s.file),'assets/bosses/ranked-scarecrow.webp','assets/ranked/kuro-crest.webp'];
 function preload(){
  if(window.RPG_MEDIA?.image)return Promise.all(PRELOAD().map(p=>window.RPG_MEDIA.image(p)));
  return Promise.all(PRELOAD().map(p=>new Promise(res=>{
   const i=new Image();i.decoding='async';i.onerror=()=>res();
   i.onload=()=>{if(i.decode)void i.decode().then(res,res);else res();};
   try{i.src=media(p);}catch(_){res();}
  })));
 }
 const meter=()=>`<span class="rk-meter" aria-hidden="true">${Array.from({length:13},(_,i)=>`<i style="--n:${i%5}"></i>`).join('')}</span>`;
 function sticker(file,cls){
  return `<img class="${cls}" src="${esc(media(file))}" alt="" draggable="false" aria-hidden="true" decoding="async">`;
 }
 function introMarkup(){
  const idle=sticker(IDLE,'rki-doll');
  const bar=Array.from({length:28},(_,i)=>`<i style="--seg:${i}"></i>`).join('');
  return `<div class="rki-back"></div>
    <div class="rki-chat" aria-hidden="true">${introComments()}</div>
    <span class="rki-live">LIVE</span>
    <div class="rki-tableau" aria-hidden="true"><div class="rki-trio">${idle}${idle}${idle}</div>
    <div class="rki-load"><b>NOW LOADING<span>...</span></b><div class="rki-bar">${bar}</div></div></div>
    <div class="rki-cold" aria-hidden="true"><i class="rktv-beam"></i>${sticker('assets/ranked/kuro-crest.webp','rki-sign')}</div>
    <div class="rki-impact" aria-hidden="true"><div class="rki-ring"></div><div class="rki-rays"></div><div class="rki-flash"></div>
    <div class="rki-rush">${sticker(STICKERS.confused.file,'rki-side is-left')}${sticker(STICKERS.excited.file,'rki-side is-right')}${sticker(STICKERS.hype.file,'rki-hero')}</div>
    <div class="rki-tags"><span>いくよ！</span><span>LET’S GO!!!</span><span>全力で！</span><span>GG!</span><span>みんな見てー！</span><span>CLIP IT!</span></div></div>
    <button type="button" class="rki-skip" aria-label="Skip Ranked entrance">SKIP ›</button>`;
 }
 let entrance=null;
 function tvOn(dataP){
  const owner=root,S=window.RPG_SFX;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el=document.createElement('div');el.className='rki'+(reduce?' is-reduced':'');
  el.setAttribute('role','dialog');el.setAttribute('aria-label','Loading Ranked');
  el.innerHTML=introMarkup();document.body.appendChild(el);
  const loading=Promise.all([preload(),dataP]);
  return new Promise(resolve=>{
   const timers=new Set();
   const later=(fn,ms)=>{const id=setTimeout(()=>{timers.delete(id);if(entrance===session&&live(owner))fn();},ms);timers.add(id)};
   let started=false,finished=false;
   const finish=(show=true)=>{
    if(finished)return;finished=true;
    for(const id of timers)clearTimeout(id);
    timers.clear();removeEventListener('keydown',skip,true);el.removeEventListener('pointerdown',skip);
    el.remove();if(entrance===session)entrance=null;resolve();
    if(!show||!live(owner))return;
    owner.classList.remove('is-revealing');owner.inert=false;introDone=true;owner.classList.add('is-live');
    resumeAfterSpeedCheck(owner);
    setTimeout(()=>{if(live(owner)&&!owner.inert)firstVisitGuide();},260);
   };
   const skip=e=>{
    if(e.type==='keydown'&&(!['Enter',' ','Escape'].includes(e.key)||e.repeat))return;
    e.preventDefault?.();e.stopImmediatePropagation?.();
    finish();
   };
   const session={owner,stop:()=>finish(false),play(){
    if(started||finished)return;started=true;
    if(reduce||!ready){finish();return;}
    el.classList.add('is-rush');
    S?.powerUp?.();
    later(()=>S?.burst?.(),176);
    later(()=>S?.slideIn?.(),483);
    later(()=>owner.classList.add('is-revealing'),565);
    later(()=>S?.channel?.(),724);
    // Land the iris on a clean camera feed before the lower third arrives.
    later(()=>{el.classList.add('is-feed');},855);
    later(()=>finish(),1500);
   }};
   entrance=session;
   el.addEventListener('pointerdown',skip);addEventListener('keydown',skip,true);
   el.querySelector('.rki-skip')?.addEventListener('click',skip);
   if(!reduce){S?.crtOn?.();later(()=>S?.windowOpen?.(),305);}
   let ready=false,min=false;
   const advance=()=>{if(ready&&min&&entrance===session)resolve();};
   void loading.then(()=>{ready=true;advance();},()=>{ready=true;advance();});
   later(()=>{min=true;advance();},reduce?300:1240);
   // A stalled image must never strand a class. A late ladder stays in its own lobby.
   later(resolve,reduce?760:12000);
  });
 }
 function intro(owner){if(entrance?.owner===owner)entrance.play();}

 // ---- result window (v148.71 duel result) -----------------------------------------------------
 function result(promise,o={}){
  ensureCss();window.RPG_SFX?.windowOpen?.(); // v148.43
  const w=document.createElement('div');w.className='rk-result';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Ranked result');
  if(o.tutorial)justTrained=true;
  const d=o.duel||null,won=!!d?.won;
  const headline=d?(won?'GHOST KO!':o.reason==='duel-time'?'TIME UP':o.reason==='quit'?'YOU LEFT':'DEFEAT'):'RUN OVER';
  const detail=d?`VS ${esc(d.name)} · ${esc(o.time||'')}`:`${esc(o.time||'')}`;
  const stats=d?`<ul class="rk-res-stats"><li><b>${fmt(d.sent)}</b><span>words sent</span></li><li><b>${fmt(d.fill)}%</b><span>its backlog</span></li><li><b>${fmt(d.attacks)}</b><span>attacks taken</span></li><li><b>${fmt(d.marksHit)}/${fmt(d.marksHit+d.marksMissed)}</b><span>marks cleared</span></li></ul>`:'';
  w.innerHTML=`<div class="rk-res-win"><div class="rk-win-bar"><span>${o.tutorial?'TUTORIAL_RESULT.exe':'RESULT.exe'}</span><i>— □ ×</i></div>
   <div class="rk-res-in"><small>${o.tutorial?'RANKED TUTORIAL · NOT SAVED':'RANKED · GHOST DUEL'}</small><p class="rk-res-score rk-res-verdict is-${won?'win':'loss'}"><b>${headline}</b></p><p class="rk-res-lv">${detail}</p>${stats}
    <div class="rk-res-rank"><p class="rk-wait"><span class="rk-spin" aria-hidden="true"></span>Updating your rating…</p></div>
    <button type="button" class="rk-play rk-continue" disabled>CONTINUE <span aria-hidden="true">▶</span></button></div></div>`;
  if(o.tutorial)w.querySelector('.rk-res-win').insertAdjacentHTML('beforeend',`<img class="rk-gi-chibi rk-res-chibi" src="${esc(CHIBI())}" alt="" aria-hidden="true" decoding="async" draggable="false">`);
  document.body.appendChild(w);
  const btn=w.querySelector('.rk-continue'),box=w.querySelector('.rk-res-rank');
  // v161 Battle Pass points / coins from this duel wait until the result is closed (they used to cover it)
  const release=window.RPG_ACQUIRE?.hold?.()||(()=>{});
  const done=()=>{w.remove();o.onDone?.();release();};
  btn.addEventListener('click',done);
  Promise.resolve(promise).then(r=>{
   if(o.tutorial){box.innerHTML=tutorialResult(won);return;}
   if(r&&r.quota){box.innerHTML=`<p class="rk-res-change is-held">RATING NOT SAVED</p><p class="rk-res-line">${esc(r.error)}</p>`;return;} // v148.90 class Firebase daily limit
   if(!r||r.ok===false){box.innerHTML='<p class="rk-res-change is-held">RATING NOT SAVED</p><p class="rk-res-line">The duel was not ranked (offline or the save failed).</p>';return;}
   const up=r.delta>=0,sign=r.delta>0?'+':r.delta<0?'−':'±';
   const kind=r.won?((r.opp||0)>(r.rp-r.delta)+40?'upset':'win'):o.reason==='duel-time'?'time':'loss';
   const pos=r.after?.position,was=r.before?.position;
   const moved=was&&pos&&pos!==was?(pos<was?`#${was} ➜ #${pos}`:`#${was} ➜ #${pos}`):pos?`#${pos} on the board`:'';
   // v148.89 upset banner: you beat a classmate's ghost rated 40+ above you
   if(kind==='upset'&&!r.bot){const gap=Math.round((r.opp||0)-(r.rp-r.delta));w.querySelector('.rk-res-verdict')?.insertAdjacentHTML('afterend',`<p class="rk-res-upset"><b>⚡ UPSET!</b><span>You beat a ghost rated ${fmt(gap)} above you</span></p>`);window.RPG_SFX?.burst?.();}
   const benefit=r.bonus>0?`<div class="rk-comeback" role="status"><span>${r.won?'Duel +':'Duel −'}${fmt(Math.abs(r.baseDelta))}</span><b>${r.won?'COMEBACK BONUS':'LOSS PROTECTION'}</b><strong>${r.won?'+':''}${fmt(r.bonus)} RP${r.won?'':' saved'}</strong></div>`:'';
   box.innerHTML=`${benefit}<p class="rk-res-rp is-${up?'up':'down'}">${sign}${Math.abs(r.delta)} <span class="rk-final-rating${milestone(r.rp)}">RATING ${fmt(r.rp)}${r.softCap>0?' · SOFT CAP APPLIED':''}</span></p>
    <p class="rk-res-change is-${r.change==='up'||r.change==='first'?'up':r.change==='down'?'down':'held'}">${esc(moved)}</p>
    <p class="rk-res-line rk-res-wl">${fmt(r.wins)}–${fmt(r.losses)} this season</p>
    ${r.halfGain&&r.delta>0?'<p class="rk-res-line rk-res-note">先生 · Half RP gain</p>':''}
    ${r.bot?`<p class="rk-res-line rk-res-note">Training wins today · ${fmt(r.trainingWins)}</p>`:''}
    ${r.ghostChange?`<p class="rk-res-line rk-res-ghost">${esc(d?.name||'Their')}'s rating ${r.ghostChange>0?'+':'−'}${fmt(Math.abs(r.ghostChange))} <span>(their ghost ${r.ghostChange>0?'won':'lost'})</span></p>`:''}
    ${r.today?`<p class="rk-res-line rk-res-day">${r.today>=(r.dailyDuels||20)?`That was ranked duel ${fmt(r.dailyDuels||20)} of ${fmt(r.dailyDuels||20)} today. Ranked rests until midnight.`:`Ranked duels today: ${fmt(r.today)} / ${fmt(r.dailyDuels||20)}`}</p>`:''}
    <p class="rk-res-line">${sticker(STICKERS[RESULT_MOOD[kind]].file,'rk-res-kurone rk-reaction')}<span><b>Kurone:</b> ${esc(pick(KURONE[kind]))}</span></p>`;
  }).catch(()=>{box.innerHTML='<p class="rk-res-change is-held">RATING NOT SAVED</p>';}).finally(()=>{btn.disabled=false;btn.focus();});
 }
 // v148.71 tutorial result: what a real duel would have done (nothing is saved)
 function tutorialResult(won){
  return `<div class="rk-res-how"><p class="is-up"><b>WIN</b><span>At 1,000 RP, an equal win earns +16. Higher ratings earn less.</span></p>
    <p class="is-down"><b>LOSE</b><span>An equal loss costs 16 RP before protection. Stronger rivals cost less.</span></p></div>
   <p class="rk-res-change is-held">TUTORIAL COMPLETE</p>
   <p class="rk-res-line"><span>${won?'Training ghost busted!':'The training ghost survived this time.'} Nothing was saved. Your real duels become your ghost for classmates to fight: if they beat it you lose rating, if it wins you gain (even when you're not playing). Good luck!</span></p>`;
 }
 // v148.27: pink in-game confirm for Ranked (replaces the browser's plain confirm box).
 let dismissDuelConfirm=null;
 function schoolExit(){
  returnPending=autoFind=false;
  dismissDuelConfirm?.();
 }
 function confirmBox(text,o={}){
  dismissDuelConfirm?.();
  ensureCss();
  return new Promise(res=>{
   const w=document.createElement('div');w.className='rk-result rk-confirm';w.setAttribute('role','alertdialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label',o.title||'Confirm');
   w.innerHTML=`<div class="rk-res-win"><div class="rk-win-bar"><span>${esc(o.title||'END_RUN.exe')}</span><i>— □ ×</i></div>
    <div class="rk-res-in"><small>RANKED · GHOST DUEL</small><p class="rk-confirm-text">${esc(text)}</p>
    <div class="rk-confirm-btns"><button type="button" class="rk-confirm-no">${esc(o.no||'KEEP PLAYING')}</button><button type="button" class="rk-play rk-confirm-yes">${esc(o.yes||'END RUN')} <span aria-hidden="true">▶</span></button></div></div></div>`;
   const end=v=>{dismissDuelConfirm=null;document.removeEventListener('keydown',key,true);w.remove();res(v);};
   dismissDuelConfirm=()=>end(false);
   const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();end(false);}};
   w.querySelector('.rk-confirm-no').addEventListener('click',()=>end(false));
   w.querySelector('.rk-confirm-yes').addEventListener('click',()=>end(true));
   document.addEventListener('keydown',key,true);document.body.appendChild(w);w.querySelector('.rk-confirm-no').focus();
  });
 }
 window.RPG_RANKED=Object.freeze({open,result,gradesIntro,schoolChanged,schoolExit,confirm:confirmBox,markReturn:o=>{returnPending=true;autoFind=!!o?.find;},consumeReturn:()=>{const r=returnPending;returnPending=false;return r;}});
})(globalThis.RPG_SCHOOL?.game||{setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a),setInterval:(...a)=>setInterval(...a),clearInterval:(...a)=>clearInterval(...a),requestAnimationFrame:(...a)=>requestAnimationFrame(...a)});
