/* Student mailbox. One small live index per signed-in card. Text is read on
   demand, so students never download other people's mail or a future message. */
(function(g){
 'use strict';
 const k=g.KuroMail;
 if(!k)return;
 const {esc,fmt,find,image,types,ticket,active,due,validId,letter,error}=k;
 const clock=g.RPG_SCHOOL?.game||g;
 const qs=(p,s)=>p?.querySelector(s), isOpen=el=>el?.checkVisibility?el.checkVisibility():!!el?.offsetParent;
 function mount({pid,db,now,allowed,player,home,preview=false}){
  let index={},loaded=false,closed=false,dialog=null,chip=null,toast=null,stop=null,retry=0,noticeTimer=0;
  let page='inbox',selected='',pick='',busy=false,status='',revision=0,notified='',next=Infinity,watchError='';
  const cache=new Map(),inflight=new Map(),sentKey='kurone.mail.notice.'+pid;
  const receipt=id=>index.receipts?.[id]||{};
  const messages=()=>due(index,now()).filter(([id])=>validId(id));
  const usable=([id,q])=>q.ticket&&receipt(id).claimed&&!receipt(id).used;
  const unclaimed=([id,q])=>q.gift&&!receipt(id).claimed&&active(q,now());
  const count=()=>messages().filter(([id])=>!receipt(id).read).length;
  if(!preview)try{notified=sessionStorage.getItem(sentKey)||'';}catch{}
  function hideToast(){clock.clearTimeout(noticeTimer);toast?.remove();toast=null;}
  function notice(text='',failure=false){
   hideToast();
   toast=document.createElement('button');toast.type='button';toast.className='km-toast';
   toast.innerHTML=`<img alt="" src="${image(failure?k.stickers.confused:k.stickers.excited)}"><span><small>KURO CH.　/　${failure?'CHECK MAIL':'MAIL'}</small><b>${esc(text||'新着メールが届きました！')}</b><em>${text?'Open inbox':count()+' unread · Tap to open'}</em></span>${k.envelope}`;
   toast.onclick=()=>{hideToast();open();};document.body.appendChild(toast);
   if(!text)g.RPG_SFX?.windowOpen?.();
   noticeTimer=clock.setTimeout(hideToast,5200);
  }
  function update(){
   if(closed)return;
   const hud=home(),live=allowed();
   if(!hud||!live){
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
   if(!chip||!hud.contains(chip)){
    chip=document.createElement('button');chip.type='button';chip.className='km-chip';chip.setAttribute('aria-haspopup','dialog');
    chip.innerHTML=k.envelope+'<span>Mail</span><b hidden></b>';chip.onclick=()=>open();
    hud.insertBefore(chip,qs(hud,'.ak-hud-link'));
   }
   chip.hidden=false;
   const unread=rows.filter(([id])=>!receipt(id).read).length,b=qs(chip,'b'),gifts=rows.some(unclaimed)||rows.some(usable);
   const badge=unread>99?'99+':unread?String(unread):gifts?'!':'';
   if(b.textContent!==badge)b.textContent=badge;
   b.hidden=!badge;chip.setAttribute('aria-label','Kurone Mail · '+unread+' unread'+(gifts?' · rewards available':''));
   if(dialog){hideToast();return;}
   const latest=rows.find(([id])=>!receipt(id).read);
   if(!latest||document.hidden||(!preview&&(!quiet()||g.RPG_SCHOOL?.state?.all?.warning))){hideToast();return;}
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
    update();
    if(dialog&&!busy){
     if(previous.receipts?.[selected]?.used!==receipt(selected).used)pick='';
     render();
    }
   },e=>{
    if(closed)return;
    watchError=error(e);loaded=false;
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
   revision++;dialog?.remove();dialog=null;pick='';selected='';status='';hideToast();
   if(focus&&chip?.isConnected)chip.focus({preventScroll:true});
  }
  function open(){
   if(!home()||!allowed()||busy||dialog||(!preview&&!quiet()))return;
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
    <img alt="" src="${image(k.stickers[m?.face||'lesson'])}"><span><small>${k.date(q.at).slice(5)}　<em>${tag}</em></small>
    <b dir="auto" data-subject>${esc(m?.title||'Kurone Mail')}</b></span></button>`;
  }
  let range=16;
  function render(){
   if(!dialog||busy)return;
   const turn=++revision,rows=messages(),tickets=rows.filter(usable),history=rows.filter(([id,q])=>receipt(id).claimed||receipt(id).read&&!q.gift||q.until&&q.until<=now());
   const filtered=page==='tickets'?tickets:page==='history'?history:rows;
   const claimable=rows.filter(unclaimed);
   const nav=qs(dialog,'.km-nav'),list=qs(dialog,'.km-list'),detail=qs(dialog,'.km-detail');
   const focused=document.activeElement,activeKey=focused?.dataset?.km,activeId=focused?.dataset?.id;
   const scroll=list.scrollTop;
   nav.innerHTML=[['inbox','Inbox',count()],['tickets','6★ Tickets',tickets.length],['history','History',history.length]].map(([v,n,c])=>`<button data-km="${v}" aria-pressed="${page===v}">${n} <b>${c}</b></button>`).join('')+
    `<button class="km-all" data-km="all" ${claimable.length&&loaded?'':'disabled'}>Claim all (${claimable.length})</button>`;
   if(!filtered.some(([id])=>id===selected)){selected='';pick='';}
   const chunk=filtered.slice(0,range);
   list.innerHTML=chunk.map(rowMarkup).join('')+(filtered.length>range?'<button class="km-more" data-km="more">Show more</button>':'');
   list.scrollTop=scroll;
   dialog.classList.toggle('km-reading',!!selected);
   const feedback=qs(dialog,'.km-status');feedback.textContent=status||watchError;feedback.hidden=!feedback.textContent;
   const empty=(title,note)=>`<div class="km-empty"><img src="${image(k.stickers[watchError?'confused':'excited'])}" alt=""><strong>${esc(title)}</strong><span>${esc(note)}</span>${watchError?'<button data-km="retry">Retry</button>':''}</div>`;
   if(!loaded)detail.innerHTML=empty(watchError?'Check your connection':'Checking your inbox…','Your rewards stay with your Adventure Card.');
   else if(!selected){
    const has=filtered.length>0;
    detail.innerHTML=empty(has?(page==='tickets'?'Pick a ticket':'Open a message'):page==='tickets'?'No saved tickets':page==='history'?'No history yet':'You’re all caught up',
     has?(page==='tickets'?'Take your time. Claimed tickets never expire.':'Select a letter to read it.'):page==='tickets'?'Claim a 6★ ticket from your inbox to use it here.':'New messages will appear here.');
   }else{
    detail.innerHTML='<button class="km-return" data-km="back">‹ Back to list</button><div class="km-document"></div>';
    const content=qs(detail,'.km-document'),m=cache.get(selected);
    if(m)content.innerHTML=page==='tickets'?picker(m):letter(m,receipt(selected),now());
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
      if(row){qs(row,'[data-subject]').textContent=m.title;qs(row,'img').src=image(k.stickers[m.face]);}
     }catch{if(turn===revision&&dialog){const row=qs(list,'[data-id="'+key+'"]');if(row)qs(row,'[data-subject]').textContent='Tap to retry';}}
    }
   }
   if(todo.length)for(let i=0;i<3;i++)void worker();
  }
  function picker(m){
   const owned=player()?.recruitment?.owned||{},c=find(pick),rule=g.RPG_OPERATOR_PASSIVES?.RULES?.[pick];
   return `<div class="km-pick"><small>6★ SELECTION　/　${esc(types[m.grant.type])}</small><h2>Choose an operator</h2>
   <div class="km-roster">${m.grant.pool.map(id=>`<button data-km="pick" data-id="${esc(id)}" aria-pressed="${id===pick}"><img src="${image('profile-icons/'+esc(id))}" alt="">${esc(find(id)?.name||id)}<small>${owned[id]?'Owned':'New'}</small></button>`).join('')}</div>
   ${c?`<section class="km-operator"><img alt="" src="${esc(c.art)}"><div><h2>${esc(c.name)}</h2><strong>${esc(rule?.title||'6★ operator')}</strong>
    <p>${esc(rule?.description||'')}</p><p>${owned[pick]?'Already owned. You’ll receive one 6★ shard for this duplicate.':'Adds this operator to your collection.'}</p>
    <button class="km-primary" data-km="redeem">Use ticket for ${esc(c.name)}</button></div></section>`:'<p>Select a portrait to preview their passive. Your ticket is saved until you confirm.</p>'}</div>`;
  }

  function feedback(msg){
   if(!dialog)return;
   const f=qs(dialog,'.km-status');f.hidden=false;f.textContent=msg;
  }
  function showRewards(earned){
   if(!earned.length||!allowed()||!home())return;
   const op=earned.find(it=>it.kind==='operator'&&find(it.id)?.rarity===6);
   if(!preview&&op&&g.RPG_PASS?.revealMail)void g.RPG_PASS.revealMail(find(op.id),earned);
   else if(!preview&&g.RPG_ACQUIRE)g.RPG_ACQUIRE.add(earned,{now:true});
   else notice('Received · '+earned.map(x=>x.name||(fmt(x.amount)+' '+x.kind)).join(' / '));
  }
  async function action(what,key){
   if(!allowed()||!home()||!dialog||busy)return;
   status='';
   if(what==='close'){close();g.RPG_SFX?.back?.();return;}
   if(what==='retry'){listen();return;}
   if(['inbox','history','tickets'].includes(what)){page=what;selected='';pick='';range=16;render();return;}
   if(what==='more'){range+=16;render();return;}
   if(what==='back'){selected='';pick='';render();return;}
   if(what==='pick'){pick=key;render();return;}
   if(what==='ticket'){page='tickets';pick='';render();qs(dialog,'.km-detail').scrollTop=0;return;}
   const root=dialog;
   if(!loaded){feedback('Reconnect to open mail.');return;}
   if(what==='select'){
    selected=key;pick='';render();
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
   if(!['claim','all','redeem'].includes(what))return;
   const use=what==='redeem',choice=use?pick:'',keys=what==='all'?messages().filter(unclaimed).map(([id])=>id):[selected];
   if(!keys.length||!keys[0])return;
   if(use&&(!find(choice)||!g.confirm('Use one 6★ ticket for '+find(choice).name+'?\n'+
    (player().recruitment?.owned?.[choice]?'Already owned. You will get one 6★ shard.\n':'')+'This choice is permanent.')))return;
   if(!allowed())return;
   busy=true;root.setAttribute('aria-busy','true');const earned=[];let failure='';
   try{
    for(const [i,id] of keys.entries()){
     if(dialog!==root||!allowed())break;
     feedback(use?'Redeeming ticket…':'Claiming '+(i+1)+' / '+keys.length+'…');
     const r=await db.act(id,use?'use':'claim',choice);
     if(closed)return;
     remember(r,id);
     if(!r.already)earned.push(...r.earned);
    }
   }catch(e){failure=error(e);}
   finally{root.removeAttribute('aria-busy');busy=false;}
   if(closed)return;
   if(dialog===root){
    if(earned.length){close(false);showRewards(earned);if(failure)watchError='Some rewards remain. '+failure;}
    else{status=failure||'Already collected. Your rewards are safe.';pick='';render();}
   }
   update();
  }
  function keydown(e){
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
  function wake(){if(!closed){tick();if(!loaded&&navigator.onLine)listen();}}
  document.addEventListener('visibilitychange',tick);g.addEventListener('online',wake);
  listen();update();
  return {open,update,stop(){closed=true;close(false);chip?.remove();stop?.();g.clearInterval(timer);clock.clearTimeout(retry);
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
