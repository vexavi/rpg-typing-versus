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
  const l=document.createElement('link');l.rel='stylesheet';l.href='acquire-fx.css?v=161';l.dataset.acquireCss='1';document.head.appendChild(l);
 }
 function merge(list,items){
  for(const it of items||[]){
   if(!it||!KINDS[it.kind])continue;
   const amount=Math.max(0,Math.trunc(Number(it.amount??1)));if(!amount)continue;
   const key=it.kind==='operator'?'op:'+it.id:it.kind;
   const hit=list.find(x=>x.key===key);
   if(hit&&it.kind!=='operator')hit.amount+=amount;else if(!hit)list.push({...it,key,amount});
  }
  return list;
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
  return `<div class="acq-item${it.kind==='operator'?' is-operator':''}" style="--ring:${k.ring}">
   <span class="acq-flare" aria-hidden="true"></span>
   <span class="acq-badge"><img src="${esc(src)}" alt="" decoding="async" onerror="this.style.visibility='hidden'"><b>${it.kind==='operator'?'NEW':fmt(it.amount)}</b></span>
   <span class="acq-name">${esc(name)}</span></div>`;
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
  el.innerHTML=`<div class="acq-bg" aria-hidden="true">${pillars}${sparks}</div>
   <header class="acq-head"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 20l22-10 22 10-22 10z" fill="#d9dde3"/><path d="M8 20v24l22 10V30z" fill="#9aa1ab"/><path d="M52 20v24L30 54V30z" fill="#bfc5cd"/><path d="M19 15l22 10v9" stroke="#7b828c" stroke-width="3" fill="none"/><path d="M54 4v12M48 10h12" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg><h2>ITEMS ACQUIRED</h2></header>
   <div class="acq-grid">${items.map(badge).join('')}</div>
   <button type="button" class="acq-ok" aria-label="Close">✓</button>`;
  document.body.appendChild(el);
  const nodes=[...el.querySelectorAll('.acq-item')];
  let shown=0,done=false;const timers=[];
  const reveal=(i,quiet)=>{const n=nodes[i];if(!n||n.classList.contains('is-in'))return;n.classList.add('is-in');shown=Math.max(shown,i+1);if(!quiet)window.RPG_SFX?.item(i,items[i].kind);};
  if(reduced()){nodes.forEach((_,i)=>reveal(i,true));window.RPG_SFX?.item(0,items[0]?.kind);}
  else nodes.forEach((_,i)=>timers.push(setTimeout(()=>reveal(i),260+i*STAGGER_MS)));
  const close=()=>{
   if(done)return;
   if(shown<nodes.length){timers.forEach(clearTimeout);const from=shown;nodes.forEach((_,i)=>reveal(i,true));window.RPG_SFX?.item(from,items[from]?.kind);return;} // first tap: show everything (one ting)
   done=true;window.RPG_SFX?.confirm();removeEventListener('keydown',key,true);el.classList.add('is-out');
   setTimeout(()=>{el.remove();open=false;if(pass?.isConnected)pass.querySelector('.opp-close')?.focus({preventScroll:true});if(holds)return;const next=queue.shift();if(next)show(next);},260);
  };
  const key=e=>{if(['Enter',' ','Escape'].includes(e.key)){e.preventDefault();e.stopPropagation();close();}};
  el.addEventListener('click',close);addEventListener('keydown',key,true);
  setTimeout(()=>el.querySelector('.acq-ok')?.focus(),30);
 }
 window.RPG_ACQUIRE=Object.freeze({add,hold,KINDS,isOpen:()=>open});
})(globalThis.RPG_SCHOOL?.game||{setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a)});
