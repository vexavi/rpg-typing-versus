var __uiBox=e=>e?(window.RPG_UI&&window.RPG_UI.box?window.RPG_UI.box(e):e.getBoundingClientRect()):undefined,__uiW=()=>window.RPG_UI?window.RPG_UI.vw():innerWidth,__uiH=()=>window.RPG_UI?window.RPG_UI.vh():innerHeight; // v148.15 un-zoomed geometry (ui-scale.js)
((pageClock) => {
 'use strict';
 const {setTimeout,clearTimeout,requestAnimationFrame}=pageClock;
 const $=id=>document.getElementById(id);
 const validArt=p=>typeof p==='string' && /^assets\/recruitment\/[\w-]+\.(?:webp|png|jpe?g|avif)$/.test(p);
 const fallback=[{id:'featured',tab:'FEATURED',title:'CRIMSON SIGNAL',kicker:'SPECIAL RECRUITMENT',subtitle:'FEATURED 6★ OPERATOR',description:'',featured_character_id:'tavi',art:null}];
 let banners=fallback,catalog=[],playerState=null,playerCode='',pullBusy=false;
 const tutorialParam=new URLSearchParams(location.search).get('tutorial');
 const guided=tutorialParam==='1';
 // Lock secondary links before asynchronous Firebase initialization, avoiding a brief bypass.
 if(guided)document.body.classList.add('tutorial-recruitment');
 // In v86.6 the coach could end up below the page if external tutorial CSS
 // was missing or cached. Position it independently in script as a failsafe.
 if(guided){
  document.documentElement.style.overflow='hidden';
  document.body.style.overflow='hidden';
  document.body.style.height='calc(100 * var(--vh, 1dvh))';
  const main=document.getElementById('recruitmentApp');
  if(main){main.style.height='calc(100 * var(--vh, 1dvh))';main.style.minHeight='0';main.style.overflowY='auto';main.style.overflowX='hidden';}
 }
 let tutorialState=null;
 let finishBusy=false,watchLineup=null;
 const playerId=()=>{try{return JSON.parse(sessionStorage.getItem('rpgAdventureContext')||'{}').public_id||'';}catch(_){return '';}};
 function showPendingNormal(){
  const id=playerId(),g=G();
  if(!id||!g)return;
  g.setPending(id,['pause']);
  try{sessionStorage.removeItem('rpgFinishingRecruitment:'+id);}catch(_){}
 }
 function backToModes(){
  try{sessionStorage.setItem('rpgReturnToAdventureModeSelect','1');}catch(_){}
  location.replace('adventure.html');
 }
 function releaseOnDisconnect(){
  stopTutorialWait();watchLineup?.disconnect();
  G()?.clear();
 }
 if(guided){
  window.addEventListener('rpg-v66-offline',releaseOnDisconnect);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
 }


 // The main Recruitment artwork stays visible but subdued; the free 10-pull
 // and coach are cut out of a dark canvas veil. This does NOT change page
 // geometry or intercept any clicks, including clicks on the free pull.
 const spotlight=$('recruitmentTutorialSpotlight');
 const spotlightCtx=spotlight?.getContext('2d');
 let spotFrame=null,spotLast=0;
 function drawRecruitmentSpotlight(timestamp=0){
  if(!guided || !spotlightCtx){return;}
  if(timestamp-spotLast<130){spotFrame=requestAnimationFrame(drawRecruitmentSpotlight);return;}
  spotLast=timestamp;
  const vw=__uiW(),vh=__uiH();
  if(spotlight.width!==vw || spotlight.height!==vh){spotlight.width=vw;spotlight.height=vh;}
  spotlightCtx.clearRect(0,0,vw,vh);
  // Results and dialogs have their own modal treatment. Do not darken them.
  const resultOpen=!!document.querySelector('.reveal-overlay:not([hidden])');
  const dialogOpen=!!document.querySelector('#modalRoot .dialog-back');
  if(!resultOpen && !dialogOpen){
   spotlightCtx.fillStyle='rgba(4, 6, 12, .76)';
   spotlightCtx.fillRect(0,0,vw,vh);
   const cutouts=[];
   for(const [selector,pad] of [['[data-pull="10"]',7],['#recruitmentTutorialGuide',7]]){
    const el=document.querySelector(selector);
    if(!el||!el.getClientRects().length)continue;
    const r=__uiBox(el);
    const x=Math.max(0,r.left-pad),y=Math.max(0,r.top-pad);
    const right=Math.min(vw,r.right+pad),bottom=Math.min(vh,r.bottom+pad);
    if(right>x && bottom>y)cutouts.push({x,y,w:right-x,h:bottom-y,action:selector.includes('data-pull')});
   }
   for(const r of cutouts)spotlightCtx.clearRect(r.x,r.y,r.w,r.h);
   spotlightCtx.strokeStyle='#fff200';spotlightCtx.lineWidth=4;
   for(const r of cutouts)if(r.action)spotlightCtx.strokeRect(r.x+2,r.y+2,r.w-4,r.h-4);
  }
  spotFrame=requestAnimationFrame(drawRecruitmentSpotlight);
 }
 function startRecruitmentSpotlight(){
  if(!guided||!spotlightCtx||window.RPG_TUTORIAL_GUIDE)return; // v148.9: tutorial-guide.js replaces this veil
  // The HTML canvas is outside main: explicit fixed styles prevent an extra page.
  Object.assign(spotlight.style,{position:'fixed',top:'0',left:'0',right:'0',bottom:'0',width:'calc(100 * var(--vw, 1vw))',height:'calc(100 * var(--vh, 1dvh))',display:'block',zIndex:'7000',pointerEvents:'none'});
  spotlight.hidden=false;
  if(spotFrame===null)spotFrame=requestAnimationFrame(drawRecruitmentSpotlight);
 }
 const safeRosterArt=p=>typeof p==='string' && /^assets\/recruitment\/[a-z0-9_-]+\.webp$/.test(p);
 function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function paint(){
  const b=banners[0];if(!b)return;
  $('bannerTitle').textContent=b.title;$('bannerKicker').textContent=b.kicker;$('bannerSubline').textContent=b.subtitle;$('bannerDesc').textContent=b.description;
  const art=$('bannerArt');art.style.backgroundImage=validArt(b.art)?`url("${b.art}")`:'';
  const featured=catalog.find(x=>x.id===b.featured_character_id&&x.rarity===6&&
   (window.RPG_SEASON?.recruitable(x)??(x.season!==2&&!x.limited)));
  const portrait=$('featuredOperatorArt');portrait.hidden=!featured;portrait.src=featured&&safeRosterArt(featured.art)?featured.art:'';
  $('featuredOperatorName').textContent=featured?`6★ FEATURED · ${featured.name.toUpperCase()}`:'6★ FEATURED OPERATOR';
  art.querySelector('.art-guide').hidden=!!validArt(b.art)||!!featured;
  // Single Featured banner: display its label without a selectable tab.
  $('bannerNav').innerHTML=`<div class="banner-tab selected single-banner" aria-label="Featured recruitment"><strong>${esc(b.tab)}</strong><small>FEATURED / RECRUITMENT</small><span class="corner">◆</span></div>`;
 }
 function modal({eyebrow,title,body}){
  $('modalRoot').innerHTML=`<div class="dialog-back" id="dialogBack"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialogTitle"><button class="dialog-close" type="button" id="dialogX" aria-label="Close dialog">×</button><p class="eyebrow">${esc(eyebrow)}</p><h2 id="dialogTitle">${esc(title)}</h2>${body}<div class="dialog-foot"><button id="dialogClose" type="button">CLOSE</button></div></section></div>`;
  $('dialogClose').focus();
 }
 function dismiss(){$('modalRoot').innerHTML='';}
 // v148.92f short and plain: the three rates and the pity, nothing else
 function showRates(){modal({eyebrow:'PROBABILITY INFORMATION',title:'RECRUITMENT RATES',body:`<p class="rates-list">4★ <strong>91.2%</strong><br>5★ <strong>8%</strong><br>6★ <strong>0.8%</strong></p><p class="rates-pity">Pity = <strong>80 pulls</strong></p>`});}
 // v148.57: beginner free 10-pulls are RECRUITMENT PERMITS. The wallet counts them and the
 // ×10 button shows the icon of the currency it will actually spend (permits before coins).
 const ICON={permit:'assets/acquire/permit.webp',coins:'assets/pass/coins.webp'};
 function setCost(btn,kind,label){
  if(!btn)return;let c=btn.querySelector('.pull-cost');
  if(!c){c=document.createElement('span');c.className='pull-cost';btn.appendChild(c);}
  if(c.dataset.cost!==kind||!c.querySelector('img')){c.innerHTML=`<img class="cost-ico" src="${ICON[kind]}" alt="" aria-hidden="true"><b></b>`;c.dataset.cost=kind;}
  c.querySelector('b').textContent=label;
  btn.classList.toggle('uses-permit',kind==='permit');
  btn.setAttribute('aria-label',`${btn.dataset.pull==='10'?'Recruit 10':'Recruit 1'} · costs ${label}`);
 }
 function permitCount(){const b=playerState?.beginner||{};return Math.max(0,Number(b.ready)||0)+(guided&&!tutorialState?.tutorialClaimed?1:0);}
 // v186: the receipt can already contain the next pity count while the
 // banner is still fading out. Only render it at initial load or after dismissal.
 function updatePity(){
  if(playerState)$('walletPity').textContent=Number(playerState.pity_six||0);
 }
 function updateWallet(){
  if(!playerState)return;
  $('walletPermits').textContent=String(permitCount());$('walletCoins').textContent=Number(playerState.coins||0).toLocaleString();
  // v148.16: the daily free 10-pull is replaced by the beginner bonus (free 10-pulls at account
  // levels 2–20) and by Battle Pass tiers, which pay Guild Coins. v148.57: shown as permits.
  const b=playerState.beginner||{},free=!guided&&b.ready>0;
  const ten=document.querySelector('[data-pull="10"]'),one=document.querySelector('[data-pull="1"]');
  setCost(one,'coins','100 COINS');
  setCost(ten,(free||guided)?'permit':'coins',(free||guided)?'1 PERMIT':'1,000 COINS');
  // v158.1 while a permit is ready, only RECRUIT ×10 (which uses it) is offered; ×1 comes back once all are used
  if(one){one.hidden=!!(free||guided);document.querySelector('.pull-buttons')?.classList.toggle('only-ten',!!(free||guided));}
  const spent=guided&&tutorialState?.tutorialClaimed;
  if(spent&&ten){
   ten.disabled=true;
   ten.querySelector('.pull-cost b').textContent='CLAIMED';
   ten.setAttribute('aria-label','Starter pull claimed');
  }
  const note=document.querySelector('.pity-note');if(note)note.textContent=spent?'STARTER PERMIT USED':guided?'STARTER PERMIT':free?`${b.ready} PERMIT${b.ready>1?'S':''} READY`:b.nextLevel?`NEXT PERMIT AT LV.${b.nextLevel}`:'';
 }
 async function showPull(n){
  if(pullBusy||finishBusy||document.querySelector('#revealRoot'))return;
  if(n===1&&permitCount()>0)return; // v158.1 permits first
  if(guided){
   if(n!==10)return;
   if(!tutorialState||Number(tutorialState.step)!==4)return;
   if(tutorialState.tutorialClaimed){await showSavedTutorialDraw();return;}
   pullBusy=true;
   try{
    tutorialGuide('Recruiting ten characters…');
    const result=await window.RPG_V66.call('/api/recruitment/pull',{card_code:playerCode,mode:'tutorial',count:10});
    tutorialState={...tutorialState,tutorialClaimed:true,lastDraw:result.results};
    // The confirmed receipt is enough to open the lineup, even on slow Wi-Fi.
    if(playerState&&result.pity_six!=null)playerState.pity_six=result.pity_six;
    await showSavedTutorialDraw(result.results);
   }catch(e){
    // A timeout could happen AFTER the receipt was committed. Re-check state first.
    try{
     const fresh=await window.RPG_V66.call('/api/tutorial/state',{card_code:playerCode});
     tutorialState=fresh;
     if(fresh.tutorialClaimed){
      // When only the acknowledgement was lost, the saved rows have no pity field.
      // Show them immediately and reconcile the count when the player returns.
      await showSavedTutorialDraw(null,true);return;
     }
    }catch(_){/* keep retry option */}
    tutorialGuide(String(e?.message||e),'TRY AGAIN',()=>showPull(10));
   }
   finally{pullBusy=false;}
   return;
  }
  dismiss();
  if(!playerCode){modal({eyebrow:'ADVENTURE CARD',title:'SIGN IN FIRST',body:'<p>Scan your Adventure Card QR code before using Recruitment.</p>'});return;}
  const free=n===10&&(playerState?.beginner?.ready||0)>0;
  const mode=free?'beginner':'paid';const cost=free?0:n*100;
  if(!window.confirm(free?`Use 1 Recruitment Permit for a free ×10 pull? (You have ${playerState.beginner.ready}. Your coins are not spent.)`:`Spend ${cost} Guild Coins for ${n} pull${n>1?'s':''}?`))return;
  pullBusy=true;
  try{
   let requestId='';
   // Keep pending IDs isolated by student AND pull count. A network timeout must
   // replay the same paid draw, never charge a new one or show the wrong count.
   const pendingKey=`rpgPaidPullPending:${playerCode}:${n}`;
   if(mode==='paid'){
    const existing=sessionStorage.getItem(pendingKey);
    requestId=existing&&/^p[a-z0-9-]{10,55}$/.test(existing)?existing:('p'+(globalThis.crypto?.randomUUID?.()||`${Date.now()}${Math.random().toString(36).slice(2)}`).replaceAll('-',''));
    sessionStorage.setItem(pendingKey,requestId);
   }
   const result=await window.RPG_V66.call('/api/recruitment/pull',{card_code:playerCode,mode,count:n,request_id:requestId});
   // A wallet refresh failure should not hide a successfully committed draw.
   try{playerState=await window.RPG_V66.call('/api/recruitment/state',{card_code:playerCode});}catch(e){
    console.warn('Wallet refresh after saved draw:',e);
    playerState??={};
    if(Number.isFinite(Number(result.coins)))playerState.coins=Number(result.coins);
   }
   // A reset to zero is a valid result, including on a retried receipt.
   if(playerState&&Number.isSafeInteger(result.pity_six))playerState.pity_six=result.pity_six;
   updateWallet();
   // v148.37: duplicates' shards appear on the ITEMS ACQUIRED screen once the results are closed.
   const shardItems=[4,5,6].map(r=>({kind:'shard'+r,amount:(result.results||[]).filter(x=>x.duplicate&&x.rarity===r).reduce((a,x)=>a+(Number(x.shards)||0),0)})).filter(x=>x.amount>0);
   window.RPG_RECRUITMENT_REVEAL.openResults(result.results,banners[0]?.title||'RECRUITMENT',{
    onDismiss:updatePity,
    onComplete:shardItems.length?()=>window.RPG_ACQUIRE?.add(shardItems,{now:true}):null
   });
   if(mode==='paid')sessionStorage.removeItem(pendingKey);
  }catch(e){modal({eyebrow:'RECRUITMENT',title:'PULL UNAVAILABLE',body:`<p>${esc(e.message||'Recruitment failed. Please retry.')}</p>`});}
  finally{pullBusy=false;}
 }

 // v148.9 guided steps on the real Recruitment page (guard rails from tutorial-guide.js).
 const G=()=>window.RPG_TUTORIAL_GUIDE;
 const KICK='TUTORIAL · LESSON 04 / 04';
 function guideCoins(){
  const g=G();if(!g){tutorialGuide('Tap RECRUIT ×10 (free!)');return;}
  g.show({target:()=>$('walletCoins')?.closest('.wallet-item')||$('walletCoins'),kicker:KICK,title:'Guild Coins',allowTarget:false,
   text:'Your coins. Play to earn more!',
   button:{label:'NEXT ▸',onClick:guidePermits}});
 }
 function guidePermits(){
  const g=G();if(!g)return guidePull();
  g.show({target:()=>$('walletPermits')?.closest('.wallet-item')||$('walletPermits'),kicker:KICK,title:'Recruitment Permits',allowTarget:false,
   text:'A PERMIT = 1 free ×10.',
   button:{label:'NEXT ▸',onClick:guidePull}});
 }
 function guidePull(){
  const g=G();if(!g)return;
  g.show({target:'[data-pull="10"]',kicker:KICK,title:'Recruit ×10',
   text:'Tap RECRUIT ×10 (free!)',clearOnTarget:false});
 }
 function guideResults(){
  const g=G();if(!g||$('v66OnlineGate')||window.RPG_V68_CONNECTION?.blocked)return;g.clear();
  // The exit wipe keeps old markup in the DOM for 520 ms. Only follow
  // this specific, live reveal. Disconnect before saving or changing screens.
  const reveal=$('revealRoot');
  if(!reveal)return;
  watchLineup?.disconnect();
  function showLineupGuide(){
   if(!reveal.isConnected||reveal.inert||reveal.classList.contains('is-leaving'))return;
   if(reveal.dataset.stage!=='lineup'){g.clear();return;}
   const back=reveal.querySelector('.rv-lu-foot [data-reveal="close"]');
   if(back)g.show({target:back,kicker:KICK,title:'Your new characters!',dim:false,
    text:'They are yours! Tap here.'});
  }
  watchLineup=new MutationObserver(showLineupGuide);
  watchLineup.observe(reveal,{attributes:true,attributeFilter:['data-stage']});
  showLineupGuide();
 }
 function guideExit(){
  stopTutorialWait();
  const g=G();if(!g){backToModes();return;}
  showPendingNormal();
  if($('v66OnlineGate')||window.RPG_V68_CONNECTION?.blocked)return;
  document.body.classList.add('tutorial-exit'); // reveal the × that the tutorial hid
  g.show({target:'a.close[data-return-modes]',kicker:KICK,title:'Back to Mode Select',
   text:'Great! Tap ×'});
 }
 // A slow starter draw may already have committed. Offer a fresh status
 // check through a page reload, never a second pull from a timer.
 let tutorialWait=0;
 function stopTutorialWait(){clearTimeout(tutorialWait);tutorialWait=0;}
 function tutorialGuide(message='Tap RECRUIT ×10 (free!)',action='',callback=null){
  stopTutorialWait();
  if($('v66OnlineGate')||window.RPG_V68_CONNECTION?.blocked){releaseOnDisconnect();return;}
  if(!action&&message.endsWith('…')){
   tutorialWait=setTimeout(()=>tutorialGuide('Still waiting. Reload to check your progress.','RELOAD',()=>location.reload()),16000);
  }
  if(G()){
   if(document.querySelector('#revealRoot:not(.is-leaving)'))return;
   G().show({kicker:KICK,title:'Recruitment',text:message,button:action&&callback?{label:action,onClick:()=>{G().clear();callback();}}:null,dim:true});
   return;
  }
  let coach=$('recruitmentTutorialGuide');
  if(!coach){coach=document.createElement('section');coach.id='recruitmentTutorialGuide';coach.className='recruitment-tutorial-guide';coach.setAttribute('aria-live','polite');
   document.body.append(coach);}
  // Inline critical styles survive a failed/stale recruitment-tutorial.css request.
  Object.assign(coach.style,{
   position:'fixed',top:__uiW()<=650?'clamp(75px,calc(14 * var(--vh, 1vh)),125px)':'clamp(86px,calc(19 * var(--vh, 1vh)),190px)',
   bottom:'auto',left:__uiW()<=650?'12px':'clamp(12px,calc(2.5 * var(--vw, 1vw)),38px)',
   right:__uiW()<=650?'12px':'auto',width:__uiW()<=650?'auto':'min(375px, calc(calc(100 * var(--vw, 1vw)) - 24px))',
   maxHeight:__uiW()<=650?'calc(26 * var(--vh, 1vh))':'min(calc(45 * var(--vh, 1vh)),350px)',overflow:'auto',
   zIndex:'8000',background:'#f5f5ef',color:'#202123',borderLeft:'7px solid #fff200',
   padding:__uiW()<=650?'10px 12px':'14px 17px',boxShadow:'0 14px 36px #000b',
   boxSizing:'border-box',fontFamily:'Arial, Helvetica, sans-serif'
  });
  coach.replaceChildren();
  const tag=document.createElement('strong');tag.textContent='LESSON 4 / 4 · RECRUITMENT';coach.append(tag);
  const desc=document.createElement('p');desc.textContent=message;coach.append(desc);
  if(action&&callback){const button=document.createElement('button');button.textContent=action;button.type='button';button.addEventListener('click',callback);coach.append(button);}
  if(guided)startRecruitmentSpotlight();
 }
 async function tutorialFinish(){
  if(finishBusy)return;
  watchLineup?.disconnect();watchLineup=null;
  finishBusy=true;
  // A page reload can land between the server commit and its acknowledgement.
  // Only act on this marker after seeing a completed profile.
  try{const id=playerId();if(id)sessionStorage.setItem('rpgFinishingRecruitment:'+id,'1');}catch(_){}
  try{
   tutorialGuide('Saving tutorial completion…');
   await window.RPG_V66.call('/api/tutorial/progress',{card_code:playerCode,step:5});
   G()?.clear();guideExit();
  }catch(e){tutorialGuide(String(e?.message||e),'RETRY COMPLETION',()=>tutorialFinish());}
  finally{finishBusy=false;}
 }
 async function showSavedTutorialDraw(rows=null,refreshPity=false){
  updateWallet();
  let saved=rows||tutorialState?.lastDraw||playerState?.lastDrawResults;
  if(!Array.isArray(saved)||saved.length!==10){
   try{
     tutorialGuide('Loading saved results…');
    const recovered=await window.RPG_V66.call('/api/recruitment/tutorial-draw',{card_code:playerCode});
    saved=recovered.results;
    tutorialState={...tutorialState,lastDraw:saved,tutorialClaimed:true};
   }catch(e){tutorialGuide('Draw saved, but results could not be retrieved: '+String(e?.message||e),'RETRY VIEWING',()=>void showSavedTutorialDraw());return;}
  }
  stopTutorialWait();
  if(G())G().clear();else tutorialGuide('Your ten characters are saved. View all results to finish.');
  async function restorePity(){
   if(refreshPity){
    try{playerState=await window.RPG_V66.call('/api/recruitment/state',{card_code:playerCode});}
    catch(e){console.warn('Could not refresh the starter pull counter:',e);return;}
   }
   updatePity();
  }
  try{window.RPG_RECRUITMENT_REVEAL.openResults(saved,banners[0]?.title||'FEATURED',{lockUntilResults:true,onDismiss:restorePity,onComplete:()=>void tutorialFinish()});guideResults();}
  catch(e){tutorialGuide('Results unavailable: '+String(e?.message||e),'RETRY VIEWING',()=>void showSavedTutorialDraw());}
 }
 async function initGuided(){
  document.body.classList.add('tutorial-recruitment');
  startRecruitmentSpotlight();
  document.querySelectorAll('.banner-actions button').forEach(el=>{el.disabled=true;el.setAttribute('aria-disabled','true')});
  document.querySelectorAll('[data-pull="1"]').forEach(el=>{el.disabled=true;el.setAttribute('aria-disabled','true')});
  if(!playerCode){tutorialGuide('Scan your Adventure Card to sign in.','SIGN IN',()=>location.replace('adventure.html'));return;}
  try{
   tutorialState=await window.RPG_V66.call('/api/tutorial/state',{card_code:playerCode});
   if(tutorialState.complete){
    try{if(sessionStorage.getItem('rpgFinishingRecruitment:'+playerId())==='1')showPendingNormal();}catch(_){}
    backToModes();return;
   }
   if(Number(tutorialState.step)!==4){location.replace('tutorial.html');return;}
   if($('v66OnlineGate')||window.RPG_V68_CONNECTION?.blocked)return;
   $('recruitmentApp').inert=false;
   updateWallet();
   if(tutorialState.tutorialClaimed){
    tutorialGuide('Your first pull was already saved. View the results to continue.','VIEW SAVED RESULTS',()=>void showSavedTutorialDraw());
   }else{updatePity();guideCoins();}
  }catch(e){tutorialGuide('Could not load tutorial status.','RETRY',()=>void initGuided());}
 }
 async function loadBannerConfig(signal){
  try{
   const r=await fetch('recruitment-banners.json',{cache:'default',signal});if(!r.ok)throw Error('No config');
   const data=await r.json();
   // Ignore any old Standard banner still present in a cached file.
   const b=Array.isArray(data.banners)?data.banners.find(x=>x?.id==='featured'):null;
   if(!b||!b.title||!b.tab||!window.RPG_SEASON?.recruitable(b.featured_character_id))return;
   banners=[{id:'featured',tab:String(b.tab).slice(0,22),title:String(b.title).slice(0,70),kicker:String(b.kicker||'RECRUITMENT').slice(0,50),subtitle:String(b.subtitle||'').slice(0,110),description:String(b.description||'').slice(0,260),featured_character_id:/^[a-z][a-z0-9_]{0,39}$/.test(b.featured_character_id)?b.featured_character_id:'tavi',art:validArt(b.art)?b.art:null}];
   paint();
  }catch(e){console.warn('Featured banner configuration unavailable, showing built-in preview.',e);}
 }
 async function loadRoster(signal){
  try{
   if(window.RPG_GACHA_CATALOG){const data=window.RPG_GACHA_CATALOG;catalog=(data.characters||[]).filter(c=>c&&[4,5,6].includes(c.rarity)&&/^[a-z][a-z0-9_]{0,39}$/.test(c.id)&&safeRosterArt(c.art));window.RPG_RECRUITMENT_REVEAL?.configure?.(data);return;}
   const response=await fetch('gacha_catalog.json',{cache:'no-cache',signal});if(!response.ok)throw Error('Catalog unavailable');
   const data=await response.json();catalog=(data.characters||[]).filter(c=>c&&[4,5,6].includes(c.rarity)&&/^[a-z][a-z0-9_]{0,39}$/.test(c.id)&&safeRosterArt(c.art));
   window.RPG_RECRUITMENT_REVEAL?.configure?.(data);
  }catch(e){console.warn('Character roster unavailable:',e);}
 }
 async function init(){
  paint();
  // Do not let an optional artwork request block the starter receipt.
  const art=new AbortController(),timeout=setTimeout(()=>art.abort(),7500);
  try{await Promise.all([loadBannerConfig(art.signal),loadRoster(art.signal)]);}
  finally{clearTimeout(timeout);}
  paint();
  window.RPG_RECRUITMENT_REVEAL?.setFeatured?.(banners[0]?.featured_character_id);
  if(guided)startRecruitmentSpotlight();
  const music=()=>window.RPG_RECRUIT_BGM?.play?.(banners[0]?.featured_character_id);
  const cloud=window.RPG_V66;if(!cloud){music();console.error('Could not connect. Reload this page.');if(guided)tutorialGuide('Could not connect.','RELOAD',()=>location.reload());return;}
  const ready=await cloud.ready;if(!ready||!window.RPG_V68_CONNECTION?.connected){music();if(guided)tutorialGuide('Reconnect, then reload.','RELOAD',()=>location.reload());return;}
  // Text-only cloud overrides. A missing config doc means use the versioned JSON defaults.
  try{
   const result=await cloud.call('/api/recruitment/banners');
   if(Array.isArray(result.banners)&&result.banners.length&&window.RPG_SEASON?.recruitable(result.banners[0].featured_character_id)){
    banners=window.RPG_RECRUITMENT_BANNERS.merge(banners,result.banners);
    paint();
    window.RPG_RECRUITMENT_REVEAL?.setFeatured?.(banners[0]?.featured_character_id);
   }
  }catch(e){console.warn('Recruitment banner text unavailable; showing packaged titles.',e);}
  // Featured theme (also started earlier by the intro; same track is not restarted).
  music();

  try{
   const context=JSON.parse(sessionStorage.getItem('rpgAdventureContext')||'{}');
   if(context.card_code){
    playerCode=context.card_code;
    const data=await cloud.call('/api/profile',{card_code:playerCode});
    window.RPG_AURA?.setPlayer(data); // show equipped auras on operators you pull again
    playerState=await cloud.call('/api/recruitment/state',{card_code:playerCode});
    updateWallet();
    if(!guided)updatePity();
   }
  }catch(e){console.warn('Recruitment balance unavailable:',e);}
  if(guided){
   if(playerCode&&!playerState){tutorialGuide('Could not load recruitment.','RELOAD',()=>location.reload());return;}
   await initGuided();
  }
 }
 // v148.43: tell the arrival cover the page is complete (data + the banner's pictures decoded).
 function pictures(){
  const imgs=[...document.querySelectorAll('#recruitmentApp img')].filter(i=>i.getAttribute('src'));
  // the banner art is a CSS background, so load it the same way to know when it is on screen
  const bg=[...document.querySelectorAll('#bannerArt')].map(el=>(/url\("?([^")]+)"?\)/.exec(el.style.backgroundImage||'')||[])[1]).filter(Boolean)
   .map(src=>{const i=new Image();i.src=src;return i;});
  return Promise.all([...imgs,...bg].map(i=>i.complete?(i.decode?i.decode().catch(()=>{}):null):new Promise(r=>{i.addEventListener('load',r,{once:true});i.addEventListener('error',r,{once:true});})));
 }
 function markReady(){if(window.RPG_RECRUITMENT_IS_READY)return;window.RPG_RECRUITMENT_IS_READY=true;window.dispatchEvent(new Event('rpg-recruitment-ready'));}
 document.getElementById('recruitmentApp').addEventListener('click',e=>{
  const dlg=e.target.closest('[data-dialog]');if(dlg){if(dlg.dataset.dialog==='rates')showRates();return;} // v148.92f SCOUT DETAILS removed
  const pull=e.target.closest('[data-pull]');if(pull)showPull(Number(pull.dataset.pull));
 });
 document.getElementById('modalRoot').addEventListener('click',e=>{if(e.target.id==='dialogBack'||e.target.id==='dialogClose'||e.target.id==='dialogX')dismiss();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('dialogBack'))dismiss();});
 void init().catch(()=>{if(guided)tutorialGuide('Could not load recruitment.','RELOAD',()=>location.reload());}).then(()=>Promise.race([pictures(),new Promise(r=>setTimeout(r,8000))])).then(markReady,markReady);
})(globalThis.RPG_SCHOOL?.game||{setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a),requestAnimationFrame:(...a)=>requestAnimationFrame(...a)});
