/* v148.37 "ITEMS ACQUIRED" reward screen (Arknights-style).
 * Plays whenever a student gains Guild Coins, Battle Pass points, shards or the exclusive operator.
 *   RPG_ACQUIRE.add([{kind:'coins',amount:120}, {kind:'pp',amount:340}])
 *   kinds: coins · pp · shard4 · shard5 · shard6 · operator ({id,name})
 * Rewards that arrive close together (e.g. coins + pass points after a run) are merged into one
 * screen. If a screen is already open, new rewards wait for the next one.
 * Icons: assets/pass/coins.webp and assets/acquire/{pass-points,shard-4,shard-5,shard-6}.webp (owner's art). */
(function(pageClock){
 'use strict';
 const {setTimeout,clearTimeout}=pageClock;
 const KINDS={
  coins:{name:'Guild Coins',icon:'assets/pass/coins.webp',ring:'#ffcf3a',order:0},
  ticket:{name:'6★ Selection Ticket',icon:'assets/acquire/permit.webp',ring:'#ff709e',order:-0.5},
  permit:{name:'Permit (free ×10)',icon:'assets/acquire/permit.webp',ring:'#ffd34a',order:0.5},
  pp:{name:'Battle Pass Points',icon:'assets/acquire/pass-points.webp',ring:'#ff4fa3',order:1},
  shard6:{name:'6★ Shards',icon:'assets/acquire/shard-6.webp',ring:'#ff3b3b',order:2},
  shard5:{name:'5★ Shards',icon:'assets/acquire/shard-5.webp',ring:'#ffc21a',order:3},
  shard4:{name:'4★ Shards',icon:'assets/acquire/shard-4.webp',ring:'#a970ff',order:4},
  operator:{name:'Operator',icon:'',ring:'#ffcf3a',order:-1}
 };
 const QUIET_MS=900,MAX_WAIT_MS=2600,STAGGER_MS=170;
 let pending=[],timer=0,firstAt=0,open=false,queue=[];
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Number(n||0).toLocaleString('en-US');
 const media=p=>window.RPG_MEDIA_URL?window.RPG_MEDIA_URL(p):p;
 const reduced=()=>window.RPG_MOTION?.quality?.()==='reduced'||!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 function ensureCss(){
  if(document.querySelector('link[data-acquire-css]'))return;
  const l=document.createElement('link');l.rel='stylesheet';l.href='acquire-fx.css?v=203';l.dataset.acquireCss='1';document.head.appendChild(l);
 }
 // A Mint reward and a pass payout can arrive together, in either order.
 // Merge only like multipliers. Keep each credited balance for a single wallet animation.
 function merge(list,items){
  for(const it of items||[]){
   if(!it||!KINDS[it.kind])continue;
   const amount=Math.trunc(Number(it.amount??1));
   if(!Number.isSafeInteger(amount)||amount<=0)continue;
   const coins=it.kind==='coins';
   const ratio=coins&&Number.isSafeInteger(it.mintBase)&&it.mintBase>0?amount/it.mintBase:1;
   const factor=ratio===2||ratio===5?ratio:1;
   const key=it.kind==='operator'?'op:'+it.id:factor>1?'mint:'+factor:it.kind;
   const hit=list.find(x=>x.key===key);
   if(coins){
    const steps=it.steps||[{from:it.coinBalance-amount,to:it.coinBalance}];
    if(hit){hit.amount+=amount;hit.mintBase+=amount/factor;hit.steps.push(...steps);}
    else list.push({kind:'coins',key,amount,factor,mintBase:amount/factor,steps:steps.slice()});
   }else if(hit&&it.kind!=='operator')hit.amount+=amount;
   else if(!hit)list.push({...it,key,amount});
  }
  return list;
 }
 function balanceChange(items){
  const steps=items.filter(it=>it.kind==='coins').flatMap(it=>it.steps).sort((a,b)=>a.from-b.from);
  // Never invent a balance for previews, replays, or unrelated changes between claims.
  if(!steps.length||steps.some(({from,to},i)=>!Number.isSafeInteger(to)||!Number.isSafeInteger(from)||
    from<0||to<=from||(i>0&&steps[i-1].to!==from)))return null;
  return {from:steps[0].from,to:steps[steps.length-1].to};
 }
 function add(items,opts={}){
  merge(pending,Array.isArray(items)?items:[items]);
  if(!pending.length)return;
  const now=Date.now();if(!firstAt)firstAt=now;
  clearTimeout(timer);
  const wait=opts.now?0:Math.max(0,Math.min(QUIET_MS,MAX_WAIT_MS-(now-firstAt)));
  timer=setTimeout(flush,wait);
 }
 // v148.52 hold(): a result screen (e.g. Adventure "Completed") keeps rewards waiting until it closes,
 // so ITEMS ACQUIRED never appears underneath or on top of it. Returns release(); a hold also lets
 // go by itself after 3 minutes so rewards can never get stuck.
 let holds=0;
 function hold(){
  holds++;let done=false;
  const release=()=>{if(done)return;done=true;clearTimeout(safety);holds=Math.max(0,holds-1);
   if(holds||open)return;const next=queue.shift();if(next)show(next);else if(pending.length&&!timer)flush();};
  const safety=setTimeout(release,180000);
  return release;
 }
 function flush(){
  const batch=pending;pending=[];firstAt=0;timer=0;
  if(!batch.length)return;
  // v161 rewards that arrive while a screen is open or held join the next screen (one screen, not one per reward)
  if(open||holds){const last=queue[queue.length-1];if(last)merge(last,batch);else queue.push(batch);return;}
  show(batch);
 }
 function badge(it){
  const k=KINDS[it.kind];
  const src=it.kind==='operator'?media(`assets/profile-icons/${it.id}.webp`):media(k.icon);
  const name=it.kind==='operator'?(it.name||k.name):k.name;
  const boosted=it.factor>1;
  const value=it.kind==='operator'?'NEW':it.kind==='coins'?'+'+fmt(it.mintBase):fmt(it.amount);
  const extra=boosted?`<span class="acq-mint-label" aria-hidden="true"><img src="${esc(media('assets/profile-icons/mint.webp'))}" alt="">MINT <strong>×${it.factor}</strong></span>`:'';
  const label=boosted?` role="img" aria-label="Mint, ${fmt(it.mintBase)} times ${it.factor}, ${fmt(it.amount)} Guild Coins"`:'';
  return `<div class="acq-item${it.kind==='operator'?' is-operator':''}${boosted?' acq-mint':''}" style="--ring:${k.ring}"${label}>
   <span class="acq-flare" aria-hidden="true"></span>
   <span class="acq-badge"><img src="${esc(src)}" alt="" decoding="async" onerror="this.style.visibility='hidden'"><b>${value}</b></span>
   ${extra}<span class="acq-name">${esc(name)}</span></div>`;
 }
 function walletRow(wallet){
  if(!wallet)return '';
  const before=fmt(wallet.from),after=fmt(wallet.to);
  return `<div class="acq-wallet" role="img" aria-label="Guild Coin balance ${before} to ${after}">
    <span class="acq-wallet-label"><img src="${esc(media(KINDS.coins.icon))}" alt="">BALANCE</span>
    <span class="acq-values"><span>${before}</span>
      <svg viewBox="0 0 34 14" aria-hidden="true"><path d="M1 7H31M25 1l7 6-7 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>
      <b style="min-width:${after.length}ch">${before}</b>
    </span></div>`;
 }
 // Purely presentational. All amounts come from the completed claim.
 function coinReveal(el,items,nodes,wallet,instant){
  const row=el.querySelector('.acq-wallet');
  const bonus=items.flatMap((it,i)=>it.factor>1?[{it,node:nodes[i]}]:[]);
  if(!row&&!bonus.length)return null;
  const jobs=[];
  let finished=false;
  const later=(fn,ms)=>jobs.push(setTimeout(fn,ms));
  const end=()=>{
   if(finished)return;
   finished=true;jobs.forEach(clearTimeout);
   for(const {it,node} of bonus){
    node.classList.add('is-stamped','is-paid');
    node.querySelector('b').textContent='+'+fmt(it.amount);
   }
   if(row){
    row.classList.add('is-counting','is-paid');
    row.querySelector('b').textContent=fmt(wallet.to);
   }
  };
  const count=(target,from,to,prefix,ms,complete)=>{
   const start=performance.now();
   let last=from;
   const tick=()=>{
    if(finished)return;
    const u=Math.min(1,(performance.now()-start)/ms);
    const value=u===1?to:from+Math.floor((to-from)*(1-(1-u)**2));
    if(value!==last){target.textContent=prefix+fmt(value);last=value;}
    if(u<1)later(tick,32);else complete();
   };
   tick();
  };
  const credit=()=>{
   if(!row){end();return;}
   row.classList.add('is-counting');
   count(row.querySelector('b'),wallet.from,wallet.to,'',540,end);
  };
  const start=260+STAGGER_MS*(items.length-1)+410;
  if(instant)end();
  else if(!bonus.length)later(credit,start);
  else later(()=>{
   let remaining=bonus.length;
   for(const {it,node} of bonus){
    node.classList.add('is-stamped');
    later(()=>count(node.querySelector('b'),it.mintBase,it.amount,'+',580,()=>{
     node.classList.add('is-paid');
     if(!--remaining)later(credit,110);
    }),225);
   }
  },start);
  return ()=>{if(finished)return false;el.classList.add('is-fast');end();return true;};
 }
 function show(items){
  ensureCss();open=true;
  items.sort((a,b)=>KINDS[a.kind].order-KINDS[b.kind].order);
  const el=document.createElement('div');el.className='acq'+(reduced()?' is-reduced':'');
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Items acquired');
  const pass=document.querySelector('.opp-overlay'),lite=window.RPG_MOTION?.quality?.()==='lite';
  const sparks=Array.from({length:pass||reduced()?0:lite?6:26},()=>{const up=Math.random()<.5,x=(Math.random()*100).toFixed(1),y=(Math.random()*100).toFixed(1),d=(2.4+Math.random()*3).toFixed(2),dl=(-Math.random()*4).toFixed(2),s=(5+Math.random()*7).toFixed(1),w=Math.random()<.3;
   return `<i class="acq-tri${up?' up':''}${w?' w':''}" style="left:${x}%;top:${y}%;--s:${s}px;animation-duration:${d}s;animation-delay:${dl}s"></i>`;}).join('');
  const pillars=Array.from({length:pass||lite||reduced()?0:6},(_,i)=>`<i class="acq-pillar" style="left:${8+i*16+Math.random()*6}%;animation-delay:${(-Math.random()*3).toFixed(2)}s;--w:${(30+Math.random()*60).toFixed(0)}px"></i>`).join('');
  const wallet=balanceChange(items);
  if(wallet)el.classList.add('has-coins');
  if(items.some(it=>it.factor>1))el.classList.add('has-mint');
  el.innerHTML=`<div class="acq-bg" aria-hidden="true">${pillars}${sparks}</div>
   <header class="acq-head"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 20l22-10 22 10-22 10z" fill="#d9dde3"/><path d="M8 20v24l22 10V30z" fill="#9aa1ab"/><path d="M52 20v24L30 54V30z" fill="#bfc5cd"/><path d="M19 15l22 10v9" stroke="#7b828c" stroke-width="3" fill="none"/><path d="M54 4v12M48 10h12" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg><h2>ITEMS ACQUIRED</h2></header>
   <div class="acq-grid">${items.map(badge).join('')}</div>
   ${walletRow(wallet)}
   <button type="button" class="acq-ok" aria-label="Close">✓</button>`;
  document.body.appendChild(el);
  const nodes=[...el.querySelectorAll('.acq-item')];
  let shown=0,done=false;const timers=[];
  const reveal=(i,quiet)=>{const n=nodes[i];if(!n||n.classList.contains('is-in'))return;n.classList.add('is-in');shown=Math.max(shown,i+1);if(!quiet)window.RPG_SFX?.item(i,items[i].kind);};
  if(reduced()){nodes.forEach((_,i)=>reveal(i,true));window.RPG_SFX?.item(0,items[0]?.kind);}
  else nodes.forEach((_,i)=>timers.push(setTimeout(()=>reveal(i),260+i*STAGGER_MS)));
  const finishCoins=coinReveal(el,items,nodes,wallet,reduced());
  const close=()=>{
   if(done)return;
   const skipped=finishCoins?.();
   if(shown<nodes.length){timers.forEach(clearTimeout);const from=shown;nodes.forEach((_,i)=>reveal(i,true));window.RPG_SFX?.item(from,items[from]?.kind);return;} // first tap: show everything (one ting)
   if(skipped)return;
   done=true;window.RPG_SFX?.confirm();removeEventListener('keydown',key,true);el.classList.add('is-out');
   setTimeout(()=>{el.remove();open=false;if(pass?.isConnected)pass.querySelector('.opp-close')?.focus({preventScroll:true});if(holds)return;const next=queue.shift();if(next)show(next);},260);
  };
  const key=e=>{if(['Enter',' ','Escape'].includes(e.key)){e.preventDefault();e.stopPropagation();if(!e.repeat)close();}};
  el.addEventListener('click',close);addEventListener('keydown',key,true);
  setTimeout(()=>el.querySelector('.acq-ok')?.focus(),30);
 }
 window.RPG_ACQUIRE=Object.freeze({add,hold,KINDS,isOpen:()=>open});
})(globalThis.RPG_SCHOOL?.game||{setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a)});
