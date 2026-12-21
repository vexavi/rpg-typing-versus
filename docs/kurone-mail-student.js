/* Student mailbox. One small live index per signed-in card. Text is read on
   demand, so students never download other people's mail or a future message. */
(function(g){
 'use strict';
 const k=g.KuroMail;
 if(!k)return;
 const {esc,fmt,find,image,active,due,validId,letter,error}=k;
 const clock=g.RPG_SCHOOL?.game||g;
 const qs=(p,s)=>p?.querySelector(s), isOpen=el=>el?.checkVisibility?el.checkVisibility():!!el?.offsetParent;
 function mount({pid,db,now,allowed,player,home,preview=false}){
  let index={},loaded=false,closed=false,dialog=null,chip=null,toast=null,stop=null,retry=0,noticeTimer=0;
  let page='inbox',selected='',busy=false,status='',revision=0,notified='',next=Infinity,watchError='';
  const cache=new Map(),inflight=new Map(),sentKey='kurone.mail.notice.'+pid;
  const receipt=id=>index.receipts?.[id]||{};
  const messages=()=>due(index,now()).filter(([id])=>validId(id));
  const usable=([id,q])=>q.ticket&&receipt(id).claimed&&!receipt(id).used;
  const unclaimed=([id,q])=>q.gift&&!receipt(id).claimed&&active(q,now());
  const count=(rows=messages())=>rows.filter(([id])=>!receipt(id).read).length;
  if(!preview)try{notified=sessionStorage.getItem(sentKey)||'';}catch{}
  function hideToast(){clock.clearTimeout(noticeTimer);toast?.remove();toast=null;}
  function notice(text='',failure=false){
   hideToast();
   toast=document.createElement('button');toast.type='button';toast.className='km-toast';
   const receiptOnly=text&&!chip;
   if(receiptOnly)toast.dataset.receipt='true';
   toast.innerHTML=`<img alt="" src="${image(failure?k.stickers.confused:k.stickers.excited)}"><span><small>KURO CH.　/　${failure?'CHECK MAIL':'MAIL'}</small><b>${esc(text||'新着メールが届きました！')}</b><em>${receiptOnly?'Tap to dismiss':text?'Open inbox':count()+' unread · Tap to open'}</em></span>${k.envelope}`;
   toast.onclick=()=>{hideToast();if(!receiptOnly)open();};document.body.appendChild(toast);
   if(!text)g.RPG_SFX?.windowOpen?.();
   noticeTimer=clock.setTimeout(hideToast,5200);
  }
  function update(){
   if(closed)return;
   const hud=home(),live=allowed();
   if(!hud||!live||g.RPG_SCHOOL?.paused){
    removeModal();
    hideToast();
    if(dialog)close(false);
    if(chip)chip.hidden=true;
    return;
   }
   const t=now(),rows=messages();
   next=Infinity;
   for(const q of Object.values(index.queue||{})){
    if(q.at>t)next=Math.min(next,q.at);
    if(q.until>t)next=Math.min(next,q.until);
   }
   const unread=count(rows),gifts=rows.some(unclaimed);
   // Keep the current letter open and scheduled deliveries running. Claimed
   // selectors and reward reveals must still finish without a Mail button.
   if(!unread&&!gifts){
    chip?.remove();chip=null;
    if(toast&&!toast.dataset.receipt)hideToast();
    syncTicket();
    return;
   }
   if(!chip||!hud.contains(chip)){
    chip=document.createElement('button');chip.type='button';chip.className='km-chip';chip.setAttribute('aria-haspopup','dialog');
    chip.innerHTML=k.envelope+'<span>Mail</span><b hidden></b>';chip.onclick=()=>open();
    hud.insertBefore(chip,qs(hud,'.ak-hud-link'));
   }
   chip.hidden=false;
   const b=qs(chip,'b'),badge=unread>99?'99+':unread?String(unread):'!';
   if(b.textContent!==badge)b.textContent=badge;
   b.hidden=false;chip.setAttribute('aria-label','Kurone Mail · '+unread+' unread'+(gifts?' · rewards available':''));
   if(syncTicket()||dialog){hideToast();return;}
   const latest=rows.find(([id])=>!receipt(id).read);
   if(!latest||document.hidden||(!preview&&!quiet())){hideToast();return;}
   // Reading the newest letter should not generate a series of old popups.
   const token=rows[0][0]+':'+rows[0][1].rev;
   if(token!==notified){
    notified=token;
    if(!preview)try{sessionStorage.setItem(sentKey,token);}catch{}
    notice();
   }
  }
  function listen(){
   if(closed)return;
   stop?.();stop=null;clock.clearTimeout(retry);
   stop=db.watch(data=>{
    if(closed)return;
    const previous=index;
    index=data;loaded=true;watchError='';
    for(const [key,v] of cache)if(v.rev!==index.queue?.[key]?.rev)cache.delete(key);
    if(!using&&modal&&(modal.phase==='retry'||previous.receipts?.[modal.key]?.used!==receipt(modal.key).used)){
     walletKnown=false;removeModal();
    }
    update();
    if(dialog&&!busy)render();
   },e=>{
    if(closed)return;
    watchError=error(e);loaded=false;if(modal)problem(modal,watchError);
    if(dialog&&!busy)render();
    if(!/permission/i.test(e?.code||''))retry=clock.setTimeout(listen,30000);
   });
  }
  async function fetchMail(key){
   const q=index.queue?.[key];
   if(!allowed()||!q||q.at>now())throw Error('Mail unavailable.');
   if(cache.get(key)?.rev===q.rev)return cache.get(key);
   if(inflight.has(key))return inflight.get(key);
   const promise=db.get(key).then(m=>{
    if(closed||!allowed()||!k.released(m,now())||m.rev!==index.queue?.[key]?.rev)throw Error('Mail changed. Refresh to see the latest copy.');
    cache.set(key,m);return m;
   }).finally(()=>inflight.delete(key));
   inflight.set(key,promise);return promise;
  }
  function remember(res,key){
   if(res.receipt){
    index.receipts=index.receipts||{};
    const old=receipt(key);
    index.receipts[key]={read:true,claimed:!!(old.claimed||res.receipt.claimed),used:old.used||res.receipt.used||''};
   }
   if(res.wallet&&player()){
    walletKnown=true;
    const who=player(),w=who.recruitment||{};
    for(const field of ['coins','shards','shards5','shards6','owned'])if(res.wallet[field]!=null)w[field]=res.wallet[field];
    who.recruitment=w;
    if(!preview)try{
     const saved=JSON.parse(sessionStorage.getItem('rpgAdventureContext')||'null');
     if(saved?.public_id===pid&&saved?.card_code===who.card_code){
      saved.recruitment=w;sessionStorage.setItem('rpgAdventureContext',JSON.stringify(saved));
     }
    }catch{}
   }
  }
  function close(focus=true){
   revision++;dialog?.remove();dialog=null;selected='';status='';hideToast();
   if(focus&&chip?.isConnected)chip.focus({preventScroll:true});
  }
  function open(){
   if(!home()||!allowed()||busy||dialog||using||syncTicket()||!chip?.isConnected||chip.hidden||(!preview&&!quiet()))return;
   hideToast();page='inbox';selected='';status='';
   dialog=document.createElement('section');dialog.className='km-screen';dialog.setAttribute('aria-label','Kurone Mail');
   dialog.setAttribute('aria-modal','true');dialog.setAttribute('role','dialog');
   dialog.innerHTML=`<div class="km-window"><header class="km-top"><span class="km-mark">${k.envelope}</span><div><small>KURO CH.　/　メール</small><h1>Kurone Mail</h1></div>
    <button class="km-x" aria-label="Close mail" data-km="close">×</button></header>
    <nav class="km-nav" aria-label="Mail sections"></nav>
    <div class="km-status" role="status" hidden></div><div class="km-main"><div class="km-list"></div><div class="km-detail"></div></div></div>`;
   dialog.addEventListener('click',e=>{const btn=e.target.closest('[data-km]');if(!btn||busy)return;
    e.preventDefault();e.stopPropagation();void action(btn.dataset.km,btn.dataset.id);});
   document.body.appendChild(dialog);g.RPG_SFX?.panelOpen?.();
   render();qs(dialog,'.km-x').focus();
  }
  function rowMarkup([id,q]){
   const m=cache.get(id),r=receipt(id),tag=usable([id,q])?'6★ TICKET':r.claimed?'CLAIMED':q.until&&q.until<=now()?'EXPIRED':q.gift?'GIFT':'NOTICE';
   return `<button class="km-row" data-id="${id}" data-km="select" aria-current="${id===selected}" data-unread="${!r.read}">
    <img alt="" src="${image(k.stickers[m?.face]||k.stickers.lesson)}"><span><small>${k.date(q.at).slice(5)}　<em>${tag}</em></small>
    <b dir="auto" data-subject>${esc(m?.title||'Kurone Mail')}</b></span></button>`;
  }
  let range=16;
  function render(){
   if(!dialog||busy)return;
   const turn=++revision,rows=messages(),history=rows.filter(([id,q])=>receipt(id).claimed||receipt(id).read&&!q.gift||q.until&&q.until<=now());
   const filtered=page==='history'?history:rows;
   const claimable=rows.filter(unclaimed);
   const nav=qs(dialog,'.km-nav'),list=qs(dialog,'.km-list'),detail=qs(dialog,'.km-detail');
   const focused=document.activeElement,activeKey=focused?.dataset?.km,activeId=focused?.dataset?.id;
   const scroll=list.scrollTop;
   nav.innerHTML=[['inbox','Inbox',count()],['history','History',history.length]].map(([v,n,c])=>`<button data-km="${v}" aria-pressed="${page===v}">${n} <b>${c}</b></button>`).join('')+
    `<button class="km-all" data-km="all" ${claimable.length&&loaded?'':'disabled'}>Claim all (${claimable.length})</button>`;
   if(!filtered.some(([id])=>id===selected)){selected='';}
   const chunk=filtered.slice(0,range);
   list.innerHTML=chunk.map(rowMarkup).join('')+(filtered.length>range?'<button class="km-more" data-km="more">Show more</button>':'');
   list.scrollTop=scroll;
   dialog.classList.toggle('km-reading',!!selected);
   const feedback=qs(dialog,'.km-status');feedback.textContent=status||watchError;feedback.hidden=!feedback.textContent;
   const empty=(title,note)=>`<div class="km-empty"><img src="${image(k.stickers[watchError?'confused':'excited'])}" alt=""><strong>${esc(title)}</strong><span>${esc(note)}</span>${watchError?'<button data-km="retry">Retry</button>':''}</div>`;
   if(!loaded)detail.innerHTML=empty(watchError?'Check your connection':'Checking your inbox…','Your rewards stay with your Adventure Card.');
   else if(!selected){
    const has=filtered.length>0;
    detail.innerHTML=empty(has?'Open a message':page==='history'?'No history yet':'Inbox empty','');
   }else{
    detail.innerHTML='<button class="km-return" data-km="back">‹ Back to list</button><div class="km-document"></div>';
    const content=qs(detail,'.km-document'),m=cache.get(selected);
    if(m)content.innerHTML=letter(m,receipt(selected),now());
    else content.innerHTML='<div class="km-empty"><span>Opening…</span></div>';
   }
   if(activeKey)Array.from(dialog.querySelectorAll('[data-km]')).find(e=>e.dataset.km===activeKey&&e.dataset.id===activeId)?.focus({preventScroll:true});
   // Load just the visible page. Never download upcoming announcements.
   const todo=chunk.filter(([id])=>!cache.has(id)).map(([id])=>id);
   async function worker(){
    while(todo.length&&turn===revision&&dialog&&loaded){
     const key=todo.shift();
     try{
      const m=await fetchMail(key);
      if(turn!==revision||!dialog)return;
      const row=qs(list,'[data-id="'+key+'"]');
      if(row){qs(row,'[data-subject]').textContent=m.title;qs(row,'img').src=image(k.stickers[m.face]||k.stickers.lesson);}
     }catch{if(turn===revision&&dialog){const row=qs(list,'[data-id="'+key+'"]');if(row)qs(row,'[data-subject]').textContent='Tap to retry';}}
    }
   }
   if(todo.length)for(let i=0;i<3;i++)void worker();
  }
  // The card's server receipt is the only entitlement. Rebuild this modal from it on
  // reconnect, page restore and every new visit, even after the mail expiry date.
  let modal=null,using=false,staged=[],walletKnown=false;
  const waiting=()=>messages().filter(usable).reverse();
  function removeModal(){
   if(!modal)return;
   const old=modal;modal=null;
   old.el.close();old.el.remove();
  }
  function finishBatch(){
   if(!staged.length||closed||busy||using||!allowed()||!home())return;
   const rewards=staged.splice(0);
   void showRewards(rewards);
  }
  function syncTicket(){
   if(closed)return false;
   if(!home()||!allowed()||g.RPG_SCHOOL?.paused){
    removeModal();return false;
   }
   if(busy||using)return !!modal;
   const list=waiting(),key=list[0]?.[0];
   if(!key){removeModal();finishBatch();return false;}
   if(dialog)close(false);
   hideToast();
   if(modal?.key===key&&modal.el.open){
    if(!loaded)problem(modal,'Reconnect to continue.');
    return true;
   }
   removeModal();
   if(!preview&&!quiet())return true;
   const el=document.createElement('dialog');
   const state=modal={el,key,chosen:'',options:[],phase:'loading'};
   el.className='km-vault';el.setAttribute('aria-labelledby','km-question');
   el.setAttribute('closedby','none');
   el.innerHTML=`<div class="kv-scene">
    <div class="kv-stars" aria-hidden="true"></div>
    <header class="kv-head"><div class="kv-insignia" aria-hidden="true">
    <svg viewBox="0 0 130 54" fill="none" stroke="currentColor" stroke-width="1.2">
     <path d="M1 26h31l17 10m-33-5h17l14 8m-20-3h8l10 6M129 26H98L81 36m33-5H97l-14 8m20-3h-8l-10 6"/>
     <path d="m65 2 28 25-28 25-28-25Z" stroke-opacity=".55"/><path d="M65 6l21 21-21 21-21-21Z"/>
     <path d="M65 11q2 14 15 16-13 2-15 16-2-14-15-16 13-2 15-16Z" fill="currentColor"/>
    </svg></div><h1 id="km-question">Which do you want?</h1></header>
    <div class="kv-scroll"><div class="kv-cards" role="group" aria-labelledby="km-question"></div></div>
    <footer><div class="kv-status" role="status">Loading…</div>
     <button type="button" class="kv-confirm" data-km="redeem" disabled>Confirm</button>
     <button type="button" class="kv-confirm" data-km="resume" hidden>Retry</button>
    </footer></div>`;
   el.addEventListener('cancel',e=>e.preventDefault());
   el.addEventListener('close',()=>{if(modal===state&&!closed)update();});
   el.addEventListener('click',e=>{
    const b=e.target.closest('button[data-km]');
    if(!b||modal!==state||using||!allowed()||!home())return;
    const id=b.dataset.id;
    if(b.dataset.km==='resume'){
     removeModal();if(!loaded)listen();update();return;
    }
    if(!loaded||state.phase!=='ready')return;
    if(b.dataset.km==='pick'&&state.options.includes(id)){
     state.chosen=id;
     for(const c of el.querySelectorAll('.kv-card'))c.setAttribute('aria-pressed',String(c===b));
     const confirm=qs(el,'.kv-confirm');
     confirm.disabled=false;confirm.textContent='Confirm '+find(id).name;
     const line=qs(el,'.kv-status');
     line.innerHTML=Number(state.owned[id])>0?`<img src="${image('acquire/shard-6')}" alt=""> +1 6★ shard`:'';
     g.RPG_SFX?.click?.();
    }else if(b.dataset.km==='redeem')void redeem(state);
   });
   document.body.append(el);el.showModal();
   if(!loaded)problem(state,'Reconnect to continue.');
   else void populate(state);
   return true;
  }
  function problem(state,text){
   if(modal!==state)return;
   state.phase='retry';
   qs(state.el,'.kv-status').textContent=text;
   qs(state.el,'[data-km="redeem"]').hidden=true;
   const retry=qs(state.el,'[data-km="resume"]');retry.hidden=false;retry.focus({preventScroll:true});
  }
  async function populate(state){
   try{
    const [m,owned]=await Promise.all([fetchMail(state.key),!walletKnown&&db.owned?db.owned():player()?.recruitment?.owned]);
    if(modal!==state||state.phase!=='loading'||closed||!loaded||!allowed())return;
    if(!usable([state.key,index.queue?.[state.key]||{}])){update();return;}
    const ids=[...new Set(m.grant.pool.filter(k.ticketOption))];
    if(!m.grant.type||!ids.length)throw Error('Reopen the latest game to load your choices.');
    const el=state.el,grid=qs(el,'.kv-cards');
    state.options=ids;state.owned=owned||{};state.phase='ready';
    el.classList.toggle('kv-many',ids.length>7);
    grid.style.setProperty('--kv-cols',ids.length>7?Math.ceil(ids.length/2):ids.length);
    grid.innerHTML=ids.map((id,i)=>{
     const c=find(id),n=Math.max(0,Number(state.owned[id])||0);
     return `<button type="button" class="kv-card" data-km="pick" data-id="${esc(id)}" aria-pressed="false" style="--kv-i:${i}">
      <span class="kv-portrait"><img src="${image('deployment/'+id)}" alt="" draggable="false"></span>
      <span class="kv-corners" aria-hidden="true"></span><span class="kv-check" aria-hidden="true">✓</span>
      <span class="kv-caption"><span class="kv-rarity" aria-label="6 stars">★★★★★★</span>
      <strong>${esc(c.name)}</strong><small>Owned <b>×${fmt(n)}</b></small></span></button>`;
    }).join('');
    for(const pic of grid.querySelectorAll('img')){
     const id=pic.closest('button').dataset.id;
     const fallback=()=>{pic.onerror=null;pic.src=image('profile-icons/'+id);pic.classList.add('kv-fallback');};
     pic.onerror=fallback;if(pic.complete&&!pic.naturalWidth)fallback();
    }
    qs(el,'.kv-status').textContent='';
    qs(grid,'button')?.focus({preventScroll:true});
    g.RPG_SFX?.windowOpen?.();
   }catch(e){problem(state,error(e));}
  }
  async function redeem(state){
   const id=state.chosen,key=state.key;
   if(using||busy||!loaded||!allowed()||!home()||!state.options.includes(id)||!k.ticketOption(id))return;
   using=true;
   const btn=qs(state.el,'[data-km="redeem"]');
   state.el.setAttribute('aria-busy','true');btn.disabled=true;btn.textContent='Saving…';
   try{
    const r=await db.act(key,'use',id);
    if(closed)return;
    remember(r,key);
    if(!r.already)staged.push(...r.earned);
    removeModal();
   }catch(e){
    if(modal===state){
     state.el.removeAttribute('aria-busy');
     if(!loaded||!allowed())problem(state,'Reconnect to continue.');
     else{btn.disabled=false;btn.textContent='Confirm '+find(id).name;qs(state.el,'.kv-status').textContent=error(e);}
    }
   }finally{using=false;if(!closed)update();}
  }

  function feedback(msg){
   if(!dialog)return;
   const f=qs(dialog,'.km-status');f.hidden=false;f.textContent=msg;
  }
  async function showRewards(earned){
   if(!earned.length||!allowed()||!home())return;
   if(!preview&&g.RPG_EMBER&&earned.some(it=>it.kind==='operator'&&it.id==='ember'&&!it.duplicate)){
    await g.RPG_EMBER.reveal(1,1,true);
    if(!allowed()||!home())return;
   }
   const ops=earned.filter(it=>it.kind==='operator'&&find(it.id)?.rarity===6).map(it=>find(it.id));
   if(!preview&&ops.length&&g.RPG_PASS?.revealMail)void g.RPG_PASS.revealMail(ops,earned);
   else if(!preview&&g.RPG_ACQUIRE)g.RPG_ACQUIRE.add(earned,{now:true});
   else notice('Received · '+earned.map(x=>x.name||(fmt(x.amount)+' '+x.kind)).join(' / '));
  }
  async function action(what,key){
   if(!allowed()||!home()||!dialog||busy)return;
   status='';
   if(what==='close'){close();g.RPG_SFX?.back?.();return;}
   if(what==='retry'){listen();return;}
   if(['inbox','history'].includes(what)){page=what;selected='';range=16;render();return;}
   if(what==='more'){range+=16;render();return;}
   if(what==='back'){selected='';render();return;}
   const root=dialog;
   if(!loaded){feedback('Reconnect to open mail.');return;}
   if(what==='select'){
    selected=key;render();
    try{
     await fetchMail(key);
     if(dialog!==root||selected!==key||!allowed())return;
     render();qs(dialog,'.km-detail').scrollTop=0;
     if(!receipt(key).read){
      const r=await db.act(key,'read');
      if(closed)return;
      remember(r,key);update();render();
     }
    }catch(e){if(dialog===root&&selected===key)feedback(error(e));}
    return;
   }
   if(!['claim','all'].includes(what))return;
   const keys=what==='all'?messages().filter(unclaimed).map(([id])=>id):[selected];
   if(!keys.length||!keys[0])return;
   busy=true;root.setAttribute('aria-busy','true');const earned=[];let failure='';
   try{
    for(const [i,id] of keys.entries()){
     if(dialog!==root||!allowed())break;
     feedback('Claiming '+(i+1)+' / '+keys.length+'…');
     let r;
     try{r=await db.act(id,'claim');}
     catch(e){
      // A just-expired gift must not block the rest. Stop on network or access errors.
      if(what!=='all'||e?.code!=='mail/unavailable')throw e;
      failure=error(e);continue;
     }
     if(closed)return;
     remember(r,id);
     if(!r.already)earned.push(...r.earned.map(it=>it.kind==='coins'?{...it,coinBalance:r.wallet?.coins}:it));
    }
   }catch(e){failure=error(e);}
   finally{root.removeAttribute('aria-busy');busy=false;}
   if(closed)return;
   // Finish the server claim before showing choices. Do not announce a consumed
   // selector in the final item summary. Resume any pending tickets first.
   staged.push(...earned.filter(it=>it.kind!=='ticket'));
   if(dialog===root){
    if(earned.length||waiting().length){
     close(false);
     if(failure)watchError=failure;
    }else{status=failure||'Already collected.';render();}
   }
   update();
  }
  function keydown(e){
   if(modal&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();return;}
   if(!dialog||!allowed())return;
   if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!busy)close();return;}
   if(e.key==='Tab'){
    const controls=Array.from(dialog.querySelectorAll('button:not(:disabled)')).filter(isOpen);
    if(!controls.length)return;
    const i=controls.indexOf(document.activeElement);
    if(i<0||i===0&&e.shiftKey||i===controls.length-1&&!e.shiftKey){
     e.preventDefault();(e.shiftKey?controls.at(-1):controls[0]).focus();
    }
   }
  }
  document.addEventListener('keydown',keydown,true);
  function tick(){
   if(closed)return;
   const expired=now()>=next;
   if(!dialog||expired||!allowed()||!home())update();
   if(expired&&dialog)render();
  }
  // Keep dismissal and live delivery independent from the pausable game clock.
  const timer=g.setInterval(tick,850);
  function wake(){if(!closed){if(!loaded&&navigator.onLine)listen();tick();}}
  // A returning student cannot start a run between the HUD becoming ready and
  // the first confirmed inbox snapshot. Teacher and offline sessions never mount.
  function guardMenu(e){
   if(preview||closed||!e.target?.closest?.('#overlay.mode-select-active')||!home()||!allowed())return;
   if((!loaded&&!watchError)||waiting().length||using){
    e.preventDefault();e.stopImmediatePropagation();update();
   }
  }
  g.addEventListener('click',guardMenu,true);
  g.addEventListener('keydown',guardMenu,true);
  g.addEventListener('rpg-v66-online',wake);g.addEventListener('pageshow',wake);g.addEventListener('offline',tick);
  document.addEventListener('visibilitychange',tick);g.addEventListener('online',wake);
  listen();update();
  return {open,update,stop(){closed=true;removeModal();staged=[];close(false);chip?.remove();
   g.removeEventListener('click',guardMenu,true);g.removeEventListener('keydown',guardMenu,true);
   g.removeEventListener('rpg-v66-online',wake);g.removeEventListener('pageshow',wake);g.removeEventListener('offline',tick);stop?.();g.clearInterval(timer);clock.clearTimeout(retry);
   document.removeEventListener('keydown',keydown,true);document.removeEventListener('visibilitychange',tick);g.removeEventListener('online',wake);cache.clear();}};
 }
 function quiet(){
  if(g.RPG_TUTORIAL_GUIDE?.active?.()||g.RPG_ACQUIRE?.isOpen?.()||g.RPG_NAME_RESET_PENDING)return false;
  if(document.querySelector('.rpg-guide-coach,.rl,.rk,.rktv,.rk-gi,.rk-result,.ri,.opp-overlay,.acq,.bp-back,#revealRoot,.operator-selection-backdrop'))return false;
  return !Array.from(document.querySelectorAll('[aria-modal="true"],[role="dialog"]')).some(el=>!el.closest('#overlay,.km-screen')&&isOpen(el));
 }
 function attach(){
  if(g.__KMAIL_DEMO)return;
  const me=g.ADVENTURE_PLAYER;
  if(!me?.public_id||!g.RPG_V66?.mailSource||!g.RPG_SCHOOL?.verifiedTime)return;
  if(!me.online||me.simulator||me.grade==='t'||g.RPG_OFFLINE_SESSION)return;
  const now=()=>g.RPG_SCHOOL.verifiedTime();
  const home=()=>{
   if(document.hidden||!g.RPG_MAIL_HOME?.()||document.querySelector('#overlayChoices')?.inert||document.querySelector('.rk,.rktv,.rk-gi,.rk-result,.opp-overlay,.operator-selection-backdrop'))return null;
   return document.querySelector('#overlay.mode-select-active .ak-home-hud');
  };
  const valid=()=>g.ADVENTURE_PLAYER===me&&g.RPG_SCHOOL.active&&!g.RPG_SCHOOL.paused&&!g.RPG_SCHOOL.offline&&Number.isFinite(now())&&navigator.onLine&&!g.RPG_V66_DISCONNECTED;
  const source=g.RPG_V66.mailSource(me,now,valid);
  if(!source)return;
  const app=mount({pid:me.public_id,db:source.db,now,allowed:source.allowed,player:()=>me,home});
  g.addEventListener('storage',e=>{if(e.key===null||e.key===source.identityKey){if(!source.same())app.stop();}});
  g.addEventListener('pagehide',e=>{if(!e.persisted)app.stop();});
 }
 g.KuroInbox={mount,attach};
})(globalThis);
