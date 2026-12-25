/* Live school access for student pages. The teacher's clock and network
 * callbacks run independently of the pausable game timers. */
(function(w){
 'use strict';
 const P=w.RPG_SCHOOL_POLICY,C=w.RPG_SCHOOL_CLOCK;
 if(!P||!C)throw Error('School access files missing.');
 const STORE='typing.school.schedule.v1',OFF='typing.school.offline.v1',GRACE=60000,COUNTDOWN=5*P.MIN;
 const game=C.gameClock(w,()=>{if(active&&performance.now()>=nextCheck)refresh();});
 const perf=()=>performance.now(),handout=location.pathname.endsWith('/tutorial.html');
 let active=false,grade='',cardId='',staff=false,policy=null,plan=null,anchor=null,server=false,onlineSession=false,latestSerial=0;
 let sampled=false,seenServer=false,lostAt=null,network=null,unsub=null,busy=null,lastProbe=-Infinity,unverified=true;
 let host,notice,screen,lockTimer,lockTime,paused=false,reason='',retryAt=0,resuming=0,awaitResume=false,hook=null,priorFocus=null;
 let previous=0,nextCheck=Infinity,refreshing=false,deadline=0,alarm=null,needLesson=false,staleClock=false,hiddenAt=0;
 let snapshot=null,offlineStart=0,pausedAnimations=[],protectedRanked=false;
 let planDirty=true,planPolicy=null;
 const contexts=new Set(),heldContexts=new Set();
 const audio=new Set(),played=new Set(),waiters=new Set();
 const trustedNow=()=>anchor?Math.round(anchor.ms+perf()-anchor.at):Date.now();
 const checkStorage=(key)=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
 const persist=(key,obj)=>{try{localStorage.setItem(key,JSON.stringify(obj));}catch{}};
 const pad=n=>String(n).padStart(2,'0');
 function remaining(ms){const s=Math.max(0,Math.ceil(ms/1000));return (s>=3600?pad(Math.floor(s/3600))+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60);}
 function until(ms){return Number.isFinite(ms)&&ms>0?(P.date(ms)!==P.date(trustedNow())?P.date(ms).slice(5)+' ':'')+P.time(ms)+' JST':'';}
 function mount(){
  if(host)return;
  host=document.createElement('div');host.id='schoolAccess';
  host.innerHTML='<div id="schoolLockTimer" lang="ja" role="timer" aria-live="off" hidden>'+
   '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 8V6a4 4 0 0 1 8 0v2"/><rect x="3.5" y="8" width="13" height="10" rx="2"/><path d="M10 12v2"/></svg>'+
   '<span>ロックまであと</span> <b id="schoolLockTime"></b></div>'+
   '<aside id="schoolNotice" hidden></aside><dialog id="schoolScreen" role="dialog" aria-modal="true" aria-labelledby="schoolTitle" hidden>'+
   '<div class="sc-window"><div class="sc-head"><span>KURO CH. &nbsp; / &nbsp; SCHOOL ACCESS</span><span>JST</span></div><div class="sc-body">'+
   '<img class="sc-kurone" src="assets/ranked/tutorial-chibi.webp" width="421" height="400" alt="" draggable="false"><div class="sc-copy"><div id="schoolLabel"></div><h1 id="schoolTitle" lang="ja" aria-live="polite" aria-atomic="true"></h1>'+
   '<p id="schoolMessage"></p><strong id="schoolCounter"></strong><div class="sc-controls"><button id="schoolResume" hidden>RESUME · 再開</button>'+
   '<button id="schoolRetry" hidden>RETRY · 再接続</button><button id="schoolLeave" hidden>MODE SELECT · 戻る</button></div></div></div></div></dialog>';
  document.documentElement.appendChild(host);screen=host.querySelector('#schoolScreen');notice=host.querySelector('#schoolNotice');
  lockTimer=host.querySelector('#schoolLockTimer');lockTime=host.querySelector('#schoolLockTime');
  // The 6★ selector and Mint use native dialogs, above ordinary fixed elements.
  document.addEventListener('toggle',e=>{
   if(e.target?.localName==='dialog'&&e.target.open&&!lockTimer.hidden)raiseTimer();
  },true);
  screen.addEventListener?.('cancel',e=>e.preventDefault());
  host.querySelector('img').onerror=e=>{e.target.hidden=true;};
  host.querySelector('#schoolResume').onclick=()=>{if(!reason&&awaitResume&&!resuming){resuming=perf()+3000;refresh();}};
  host.querySelector('#schoolRetry').onclick=()=>{if(!onlineSession||!network){location.reload();return;}revalidate(true);};
  host.querySelector('#schoolLeave').onclick=()=>{
   if(paused&&(protectedRanked&&hook?.ranked?.()&&(!reason||reason==='ranked')&&!resuming)){
    try{sessionStorage.setItem('rpgReturnToAdventureModeSelect','1');}catch{}
    location.replace('adventure.html');
   }
  };
  // Do not run the game underneath the lock, even when a guide owns focus.
  for(const name of ['keydown','keyup','keypress','pointerdown','pointerup','mousedown','mouseup','click','touchstart','touchend','beforeinput','input','submit','wheel','contextmenu']){
   w.addEventListener(name,e=>{
    if(!active)return;
    if(perf()>=nextCheck)refresh();
    if(!paused)return;
    const own=e.target?.nodeType&&screen.contains(e.target);
    if(own&&/^(click|pointer|mouse|touch)/.test(name)){
     // A tutorial guide can swallow every click outside its own target.
     // Handle the lock controls during capture, before any guide or dialog.
     e.stopImmediatePropagation();
     if(name==='click'){e.preventDefault();const b=e.target.closest?.('button');if(b&&!b.hidden)b.onclick?.();}
     return;
    }
    if(own&&name==='keydown'&&['Enter',' ','Tab'].includes(e.key)){
     e.stopImmediatePropagation();
     if(e.key!=='Tab'){e.preventDefault();if(!e.repeat&&!e.target?.hidden)e.target?.onclick?.();return;}
     if(e.key==='Tab'){e.preventDefault();const b=[...screen.querySelectorAll('button')].filter(x=>!x.hidden);
      if(b.length)b[(b.indexOf(document.activeElement)+(e.shiftKey?-1:1)+b.length)%b.length].focus();}
     return;
    }
    if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();
   },{capture:true,passive:false});
  }
 }
 function mediaHold(el){
  if(el&&!el.paused&&!el.ended){played.add(el);el.pause();}
 }
 function track(el){
  if(!el.paused)audio.add(el);
  el.addEventListener('play',()=>{audio.add(el);if(paused)mediaHold(el);});
  el.addEventListener('pause',()=>{if(el.paused)audio.delete(el);});
  if(!el.loop)el.addEventListener('ended',()=>{audio.delete(el);played.delete(el);},{once:true});
  if(paused)mediaHold(el);
  return el;
 }
 function freeze(lateMs=0){
  if(paused)return;
  paused=true;game.pause(lateMs);priorFocus=document.activeElement;
  awaitResume=Boolean(hook?.running?.()||handout&&document.getElementById('tutorialApp')?.hidden===false);
  hook?.hold?.();priorFocus?.blur?.();
  document.documentElement.classList.add('sc-suspended');
  for(const el of [...audio,...document.querySelectorAll('audio,video')])mediaHold(el);
  for(const ctx of contexts)if(ctx.state==='running'){heldContexts.add(ctx);ctx.suspend().catch(()=>{});}
  pausedAnimations=(document.getAnimations?.()||[]).filter(a=>a.playState==='running'&&!host.contains(a.effect?.target));
  for(const a of pausedAnimations)try{a.pause();}catch{}
 }
 function thaw(){
  if(!paused)return;
  if(screen.open)screen.close();
  paused=false;protectedRanked=false;awaitResume=false;resuming=0;screen.hidden=true;
  document.documentElement.classList.remove('sc-suspended');
  for(const a of pausedAnimations)if(a.playState==='paused')try{a.play();}catch{}
  pausedAnimations=[];
  game.resume();hook?.restore?.();
  for(const a of played)if(a.paused&&!a.ended)a.play()?.catch(()=>{});
  played.clear();
  for(const ctx of heldContexts)if(ctx.state!=='closed')ctx.resume().catch(()=>{});
  heldContexts.clear();
  if(priorFocus?.isConnected)priorFocus.focus?.({preventScroll:true});
  priorFocus=null;
 }
 function write(el,value){if(el.textContent!==value)el.textContent=value;}
 function raiseTimer(){
  if(!lockTimer.showPopover)return;
  try{
   if(lockTimer.popover)lockTimer.hidePopover();
   lockTimer.popover='manual';lockTimer.showPopover();
  }catch{lockTimer.removeAttribute('popover');} // Retain the fixed fallback.
 }
 // Display only. Use the effective class deadline, never the pausable battle clock.
 function showCountdown(left){
  const visible=left>0&&left<COUNTDOWN;
  if(!visible){
   if(!lockTimer.hidden){
    if(lockTimer.popover)lockTimer.removeAttribute('popover');
    lockTimer.hidden=true;write(lockTime,'');
    document.documentElement.classList.remove('sc-countdown');
   }
   return;
  }
  write(lockTime,remaining(left));
  if(lockTimer.hidden){
   lockTimer.hidden=false;
   document.documentElement.classList.add('sc-countdown');
   if(document.querySelector?.('body dialog[open]'))raiseTimer();
  }
 }
 function render(now,s){
  showCountdown(paused||!s?0:s.all.at-now);
  const rank=s?.ranked;
  if(paused){
   notice.hidden=true;
   const locked=reason==='school'||reason==='emergency',ready=!reason;
   if(locked)screen.classList.add('is-locked');else screen.classList.remove('is-locked');
   const info=locked?['','現在、ゲームはロックされています','']:
    reason==='checking'?['VERIFYING ACCESS','確認中です','Checking the school schedule…']:
    reason==='connection'?['CONNECTION REQUIRED','接続を確認してください','Reconnect to check access. Your game is on hold.']:
    reason==='ranked'?['RANKED PAUSED','ランク戦は休止中です','Your tutorial or speed check is paused. You can return to Mode Select.']:
    ['ACCESS RESTORED','プレイを再開できます',resuming?'Get ready…':'Ready to continue?'];
   const field=id=>host.querySelector('#school'+id);
   write(field('Label'),info[0]);write(field('Title'),info[1]);write(field('Message'),info[2]);
   write(field('Counter'),resuming?String(Math.ceil((resuming-perf())/1000)):'');
   const btn=field('Resume');btn.hidden=!ready||!!resuming;
   const canRetry=reason==='connection'||lostAt!==null&&perf()-lostAt>=GRACE||(unverified||staleClock)&&perf()-offlineStart>=8000;
   field('Retry').hidden=locked||ready||!canRetry;
   field('Leave').hidden=!(reason==='ranked'||ready&&!resuming&&protectedRanked&&hook?.ranked?.());
   screen.hidden=false;
   // Show the restriction above an already-open selector or difficulty dialog.
   if(!screen.open&&screen.isConnected)screen.showModal?.();
   if(!screen.contains(document.activeElement)||document.activeElement?.hidden||document.activeElement===screen&&(!btn.hidden||!field('Retry').hidden||!field('Leave').hidden)){
    const focus=[btn,field('Retry'),field('Leave')].find(b=>!b.hidden);
    if(focus)focus.focus({preventScroll:true});else{screen.tabIndex=-1;screen.focus({preventScroll:true});}
   }
   return;
  }
  let msg='';
  if(lostAt!==null)msg='Reconnecting · '+remaining(lostAt+GRACE-perf());
  else if(rank?.closed&&!hook?.running?.())msg='Ranked duels reopen '+(until(rank.until)||'after the lock')+'  ·  ランク戦は閲覧のみ';
  write(notice,msg);notice.hidden=!msg;
 }
 function disconnect(){
  if(!active||staff)return;
  liveDoc=false;
  if(lostAt===null){lostAt=perf();persist(OFF,{wall:Date.now()});}
  server=false;refresh();
 }
 // Keep the previous confirmed timetable until the next tick checks it.
 // A new server sample may be the first event after the device wakes up.
 function recalc(){planDirty=true;nextCheck=0;}
 function elapsedLock(now,ranked){
  if(!previous||!plan||now<=previous)return;
  const crossed=p=>(ranked?p.rank:p.general).find(([a])=>a>previous&&a<=now);
  const first=crossed(plan);
  if(first||now<plan.base+2*P.DAY||!hook?.running?.())return first;
  // A long sleep can span more than the two dates in the current plan.
  for(const date of Object.keys(planPolicy.days||{}).sort()){
   const midnight=Date.parse(date+'T00:00:00+09:00');
   if(midnight>now)break;
   if(midnight<plan.base+2*P.DAY)continue;
   const missed=crossed(P.plan(planPolicy,grade,midnight));
   if(missed)return missed;
  }
 }
 // A reset may synchronously refresh the lobby. Process a boundary only once.
 function refresh(){
  if(refreshing)return;
  refreshing=true;
  try{refreshAccess();}finally{refreshing=false;}
 }
 function refreshAccess(){
  if(!active||!host)return;
  if(staff){
   if(snapshot?.ranked?.blocked){snapshot=null;hook?.changed?.();}
   nextCheck=Infinity;reason='';if(paused)thaw();showCountdown(0);notice.hidden=true;snapshot=null;
   needLesson=false;for(const done of waiters)done();waiters.clear();return;
  }
  const t=perf(),now=trustedNow();
  if(anchor&&Math.abs((Date.now()-anchor.wall)-(t-anchor.at))>5000&&!staleClock){
   staleClock=true;unverified=true;void revalidate(true);
  }
  const ranked=!!hook?.ranked?.();
  // A throttled tab may have slept through an entire restriction.
  const passed=elapsedLock(now,ranked);
  const crossed=passed&&passed[1]<=now;
  if(policy&&(planDirty||!plan||P.start(now)!==plan.base)){
   plan=P.plan(policy,grade,now,staff);planPolicy=policy;planDirty=false;
  }
  const s=plan?P.state(plan,now):null;
  const changed=!!s?.ranked.blocked!==!!snapshot?.ranked?.blocked;
  snapshot=s;
  if(changed)hook?.changed?.();
  const expired=lostAt!==null&&t-lostAt>=GRACE;
  // A schedule snapshot can beat the card snapshot on a slow connection.
  // Hold input while a grade lock might apply. Only a verified grade can
  // establish who is locked or exempt, so never end a duel just for this wait.
  const pendingGrade=!grade&&[policy?.remote,policy?.holds].some(map=>
   map&&Object.values(map).some(v=>v.closed&&v.until>now));
  if(!staff&&s?.all.closed)reason=s.emergency?'emergency':'school';
  else if(pendingGrade)reason=!onlineSession?'school':t-offlineStart<8000?'checking':'connection';
  else if(!staff&&(!s||unverified||expired||staleClock))reason=(!s||unverified)&&t-offlineStart<8000&&lostAt===null?'checking':'connection';
  else if(ranked&&s?.ranked.closed)reason='ranked';
  else reason='';
  if(reason||crossed&&hook?.running?.()){
   // Only an actual restriction can excuse a Ranked result. A reconnect
   // or a clock check may already have paused this same game.
   const restrictRanked=ranked&&!protectedRanked&&(s?.ranked.closed||crossed);
   if(restrictRanked){protectedRanked=true;hook?.protectRanked?.();}
   const elapsed=previous?Math.max(0,now-previous):0;
   const late=Math.max(passed?now-passed[0]:0,expired?t-lostAt-GRACE:0);
   resuming=0;freeze(hook?.running?.()?Math.min(late,elapsed):0);
   const canceled=restrictRanked&&hook?.cancelRanked?.();
   const hardStop=!!(s?.all.closed||crossed);
   if(canceled||(hardStop&&hook?.running?.()&&hook?.cancelBattle?.())){
    // A school cutoff discards the run. Connectivity checks still pause it.
    awaitResume=false;priorFocus=null;played.clear();
    if(reason==='ranked')reason='';
   }
  }
  previous=now;
  if(resuming&&document.hidden)resuming=0;
  if(!reason&&paused&&(!awaitResume||resuming&&t>=resuming&&!document.hidden))thaw();
  if(!reason&&!paused&&needLesson){needLesson=false;for(const done of waiters)done();waiters.clear();}
  const boundary=Math.min(...[s?.all,s?.ranked].map(r=>r?.closed?r.until:(r?.at??Infinity)));
  // Do not wait for the next 250 ms status poll on an idle page.
  const due=Number.isFinite(boundary)&&boundary-now<=1000?boundary:0;
  if(deadline!==due){
   if(alarm!==null)w.clearTimeout(alarm);
   deadline=due;
   alarm=due?w.setTimeout(()=>{deadline=0;alarm=null;refresh();},Math.max(1,due-now)):null;
  }
  nextCheck=Math.min(t+500,t+Math.max(0,boundary-now),lostAt===null?Infinity:lostAt+GRACE);
  if(nextCheck<=t)nextCheck=t+100;
  render(now,s);
 }
 function allow(mode){
  if(!active)return true;
  refresh();
  return !paused&&!(mode==='shared'||mode==='ranked'?snapshot?.ranked:snapshot?.all)?.blocked;
 }
 function requireBattle(mode){return allow(mode);}
 function waitLesson(){
  if(allow('lesson'))return Promise.resolve();
  return new Promise(resolve=>{waiters.add(resolve);needLesson=true;refresh();});
 }
 function accept(){
  if(!active||!seenServer||!sampled||!anchor||staleClock||!navigator.onLine||!policy||!liveDoc)return;
  if((policy.rev||0)<(anchor.rev||0)){unverified=true;disconnect();return;}
  unverified=false;lostAt=null;server=true;
  try{localStorage.removeItem(OFF);}catch{}
  persist(STORE,{at:Date.now(),ms:trustedNow(),policy});
  recalc();refresh();
 }
 let liveDoc=false;
 function listen(){
  if(!network||unsub)return;
  const gen=latestSerial;
  unsub=network.watch((data,cache,pending)=>{
   if(gen!==latestSerial||pending)return;
   if(cache){liveDoc=false;if(seenServer)disconnect();return;}
   // A listener and a server read can complete out of order. Cached
   // revisions never outrank the first confirmed server response.
   if(seenServer&&(data?.rev||0)<(policy.rev||0))return;
   if(sampled&&(data?.rev||0)<(anchor.rev||0)){unverified=true;disconnect();return;}
   try{policy=P.validate(data||{});}catch{unverified=true;disconnect();return;}
   liveDoc=seenServer=true;recalc();accept();refresh();
  },()=>{
   if(gen!==latestSerial)return;
   unsub=null;liveDoc=false;disconnect();
  });
 }
 async function withTimeout(request){
  let timer;
  try{return await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Schedule check timed out.')),11000);})]);}
  finally{clearTimeout(timer);}
 }
 async function revalidate(force=false){
  if(!active||staff||!onlineSession||!network||busy||!navigator.onLine)return;
  if(!force&&perf()-lastProbe<12000)return;
  lastProbe=perf();const gen=latestSerial;
  const task=(async()=>{
   try{
    listen();
    const sample=await withTimeout(network.sample());
    if(gen!==latestSerial||!navigator.onLine)return;
    anchor=sample;sampled=true;staleClock=false;
    if(!seenServer||(policy.rev||0)<sample.rev){unverified=true;refresh();}
    if(!liveDoc||!policy||sample.rev>(policy.rev||0)){
     const fresh=await withTimeout(network.read());
     if(gen!==latestSerial||!navigator.onLine)return;
     if((fresh?.rev||0)<sample.rev&&(!seenServer||(policy.rev||0)<sample.rev)){unverified=true;disconnect();return;}
     if(!seenServer||(fresh?.rev||0)>=(policy.rev||0))policy=P.validate(fresh||{});
     seenServer=true;liveDoc=true;recalc();
    }
    accept();
   }catch{if(gen===latestSerial)disconnect();}
  })();
  busy=task;
  try{await task;}finally{if(gen===latestSerial)busy=null;}
 }
 function start(person,source){
  if(person?.simulator)return;
  const next=source?String(person.grade||''):'',id=String(person.id||''),teacher=!!source&&next==='t';
  if(active&&!!source===onlineSession&&cardId===id&&staff===teacher){
   if(grade!==next){grade=next;recalc();refresh();}
   return;
  }
  latestSerial++;unsub?.();unsub=busy=null;
  active=true;cardId=id;grade=next;staff=teacher;network=source;onlineSession=!!source;
  sampled=seenServer=liveDoc=server=false;staleClock=false;lostAt=null;offlineStart=perf();previous=0;
  policy=anchor=plan=planPolicy=null;unverified=true;recalc();mount();
  const cached=checkStorage(STORE),age=Date.now()-Number(cached?.at);
  if(!staff&&cached&&age>=0&&age<=7*P.DAY&&Number.isFinite(cached.ms)){
   try{policy=P.validate(cached.policy);anchor={ms:cached.ms+age,wall:Date.now(),at:perf()};}catch{}
  }
  if(staff){unverified=false;refresh();return;}
  if(!source||!navigator.onLine){
   // A reload cannot buy a fresh offline grace period. A cached grade
   // never supplies teacher bypass or a new temporary classroom exception.
   const offline=Number(checkStorage(OFF)?.wall)||cached?.at||0;
   const elapsed=Date.now()-offline;
   lostAt=perf()-(elapsed<0?GRACE:elapsed);
   unverified=!anchor||!policy||age>7*P.DAY;
   if(policy)policy={...policy,grants:{}};
  }
  refresh();
  if(source)void revalidate(true);
 }
 w.addEventListener('pagehide',()=>{if(active&&!staff)refresh();});
 w.addEventListener('offline',disconnect);
 w.addEventListener('rpg-v66-offline',disconnect);
 const reconnect=()=>{
  if(!active||staff)return;
  if(!onlineSession){if(navigator.onLine){unverified=true;refresh();if(!hook?.running?.())location.reload();}return;}
  void revalidate(true);
 };
 w.addEventListener('online',reconnect);
 w.addEventListener('rpg-v66-online',reconnect);
 w.addEventListener('pageshow',e=>{if(e.persisted&&active){unverified=true;refresh();reconnect();}});
 document.addEventListener('visibilitychange',()=>{
  if(!active||staff)return;
  if(document.hidden){hiddenAt=perf();return;}
  refresh();
  if(perf()-hiddenAt>=60000&&navigator.onLine)reconnect();
 });
 setInterval(()=>{
  if(!active||staff)return;
  refresh();
  if(onlineSession&&navigator.onLine&&!document.hidden&&(lostAt!==null||unverified||perf()-lastProbe>30*P.MIN))void revalidate();
  if(onlineSession&&navigator.onLine&&!unsub&&!busy&&perf()>=retryAt){retryAt=perf()+20000;void revalidate();}
 },250);
 w.RPG_SCHOOL={start,game,track,refresh,allow,requireBattle,waitLesson,
  verifiedTime:()=>active&&server&&sampled&&!staff&&!staleClock&&!unverified?trustedNow():NaN,
  bind(callbacks){hook=callbacks;refresh();},
  registerContext(c){for(const old of contexts)if(old.state==='closed')contexts.delete(old);contexts.add(c);},
  get paused(){return paused;},get active(){return active;},get state(){return snapshot;},
  get offline(){return active&&!server&&!staff;},get suspendedRanked(){return paused&&protectedRanked&&!!hook?.ranked?.();}};
})(window);

