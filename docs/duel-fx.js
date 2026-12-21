/* v152 Ghost duel THROWS: when a word goes from one side to the other, the sending operator
 * throws it, in its own style.
 *   6★ (Tavi, Lupa, Nitrate — a shield bash, Hound, Cassian, Heart, Kurone): a signature projectile with a trail,
 *      a mini cut-in by the thrower and a signature impact.
 *   5★ (Aveline, Isolde, Mara, Nyx, Fletcher, Anodyne, Seraphine): the operator's own projectile in its
 *      colours with a themed impact ring.
 *   4★ and the Recruit: a neutral word chip on an arc.
 * Six-star throws share a canvas with independent labels and cut-ins.
 * At most two throws per side. Full FX disables automatic demotion.
 * With "reduce motion" there are no throws at all.
 *   RPG_DUEL_FX.throwWord({from:'player'|'ghost', op, n, text, tag})  */
(function(pageClock){
 'use strict';
 const {performance,setTimeout}=pageClock;
 const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 const fullLocked=()=>window.RPG_MOTION?.fullLock!==false;
 const RULES=()=>window.RPG_OPERATOR_PASSIVES?.RULES||{};
 const tierOf=id=>{const r=Number(RULES()[id]?.rarity)||0;return r>=6?6:r>=5?5:4;};
 const nameOf=id=>String(RULES()[id]?.name||(id==='mc'?'Recruit':'')).toUpperCase();
 // glyph, colours, spin (deg over the flight), impact style, cut-in line
 const STYLE={
  tavi:     {g:'🔥',t:'🦊',c1:'#ffae35',c2:'#ff5a1f',spin:0,  imp:'foxfire',line:'FOXFIRE!'},
  lupa:     {g:'🌙',t:'🐾',c1:'#ff2e4d',c2:'#e9edff',spin:-200,imp:'claws',line:'MOONLIT AMBUSH!'},
  nitrate:  {g:'bash',t:'speed',c1:'#ffd21a',c2:'#1a1a1a',spin:0,lift:0.15,imp:'bash',line:'SHIELD BASH!'}, // she charges with her shield, low and flat
  mint:     {g:'◆',t:'✦',c1:'#27e2a1',c2:'#ffe484',spin:1,imp:'star',line:'ALL IN!'},
  hound:    {g:'🩸',t:'🩸',c1:'#e3122f',c2:'#ffb3bd',spin:0,  imp:'fang',line:'BLOOD HUNT!'},
  cassian:  {g:'📜',t:'✦',c1:'#f6c84c',c2:'#1e2d74',spin:360,imp:'seal',line:'BY ROYAL DECREE!'},
  heart:    {g:'card',t:'🌹',c1:'#d0213c',c2:'#f4ede4',spin:720,imp:'rose',line:'A GIFT FROM THE FAMILY.'},
  kurone:   {g:'💬',t:'♥',c1:'#ff3d9a',c2:'#7a2cff',spin:0,  imp:'hearts',line:'CHAT, SEND IT!'},
  aveline:  {g:'✦',c1:'#6ea8ff',c2:'#ffd36a',spin:0,  imp:'ring'},
  isolde:   {g:'❄️',c1:'#8fe3ff',c2:'#3c79d8',spin:180,imp:'ring'},
  shield:   {g:'🛡️',c1:'#f2b632',c2:'#fff1c4',spin:360,imp:'ring'},
  hexaxe:   {g:'⛓️',c1:'#b06cff',c2:'#4b1c78',spin:-270,imp:'ring'},
  crossbow: {g:'🏹',c1:'#ff7a2a',c2:'#ff3b30',spin:0,  imp:'ring'},
  anodyne:  {g:'🧪',c1:'#38e0bd',c2:'#2a6cff',spin:360,imp:'ring'},
  seraphine:{g:'🗡️',c1:'#ff4567',c2:'#7d0f2a',spin:-360,imp:'ring'}
 };
 let layer=null,lite=false,rects=null,rectsAt=0;const inFlight={player:0,ghost:0},lastCut={player:-1e9,ghost:-1e9};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function bf(){return document.getElementById('battlefield');}
 function ensure(){
  const b=bf();if(!b)return null;
  if(!layer||!layer.isConnected){layer=document.createElement('div');layer.className='duel-fx-layer';layer.setAttribute('aria-hidden','true');b.appendChild(layer);rects=null;}
  return layer;
 }
 // positions in the battlefield's own (un-zoomed) pixels; refreshed at most every 2 s
 function box(el,B,s){if(!el)return null;const r=el.getBoundingClientRect();return {x:(r.left-B.left)/s,y:(r.top-B.top)/s,w:r.width/s,h:r.height/s};}
 function geometry(){
  const now=performance.now();if(rects&&now-rectsAt<2000)return rects;
  const b=bf();if(!b)return null;const B=b.getBoundingClientRect(),s=(B.width/(b.offsetWidth||B.width))||1;
  rects={me:box(document.querySelector('#storySquadVisual .storySquadHero')||document.getElementById('storySquadVisual'),B,s),
   foe:box(document.querySelector('.ghostSquadVisual .storySquadHero')||document.querySelector('.ghostSquadVisual'),B,s),
   lane:box(document.getElementById('wordLane'),B,s),glane:box(document.querySelector('.ghost-lane'),B,s)};
  rectsAt=now;return rects;
 }
 function node(cls,html,x,y){const el=document.createElement('div');el.className=cls;if(html!=null)el.innerHTML=html;el.style.left=Math.round(x)+'px';el.style.top=Math.round(y)+'px';layer.appendChild(el);return el;}
 const gone=(el,a)=>{if(a)a.onfinish=()=>el.remove();else setTimeout(()=>el.remove(),900);};
 function arc(el,dx,dy,ms,spin=0,delay=0,scale=[0.6,1,0.9],liftK=1){
  if(!el.animate){el.remove();return null;}
  const lift=-Math.max(40,Math.abs(dx)*0.18)*(liftK??1);
  return el.animate([
   {transform:`translate(-50%,-50%) translate(0px,0px) rotate(0deg) scale(${scale[0]})`,opacity:0},
   {transform:`translate(-50%,-50%) translate(${dx*0.12}px,${dy*0.12+lift*0.4}px) rotate(${spin*0.12}deg) scale(${scale[1]})`,opacity:1,offset:0.12},
   {transform:`translate(-50%,-50%) translate(${dx*0.5}px,${dy*0.5+lift}px) rotate(${spin*0.5}deg) scale(${scale[1]})`,opacity:1,offset:0.5},
   {transform:`translate(-50%,-50%) translate(${dx}px,${dy}px) rotate(${spin}deg) scale(${scale[2]})`,opacity:1}
  ],{duration:ms,delay,easing:'cubic-bezier(.35,.1,.4,1)',fill:'both'});
 }
 function pop(el,ms=420,to=1.6){if(!el.animate){el.remove();return null;}return el.animate([{transform:'translate(-50%,-50%) scale(.4)',opacity:1},{transform:`translate(-50%,-50%) scale(${to})`,opacity:0}],{duration:ms,easing:'ease-out',fill:'both'});}
 function impact(st,x,y,tier,delay){
  const owner=layer;
  setTimeout(()=>{
   if(layer!==owner||!layer?.isConnected)return;
   if(tier===4){const r=node('dfx-ring dfx-ring--neutral',null,x,y);gone(r,pop(r,360,1.4));return;}
   const ring=node('dfx-ring',null,x,y);ring.style.setProperty('--c1',st.c1);gone(ring,pop(ring,tier===6?520:420,tier===6?2.3:1.7));
   if(tier!==6)return;
   const bits=(k,glyph,spread=46)=>{for(let i=0;i<k;i++){const a=-Math.PI/2+(i-(k-1)/2)*0.9,e=node('dfx-bit',glyph,x,y);e.style.setProperty('--c1',st.c1);
     if(e.animate)gone(e,e.animate([{transform:'translate(-50%,-50%) scale(.5)',opacity:1},{transform:`translate(calc(-50% + ${Math.round(Math.cos(a)*spread)}px),calc(-50% + ${Math.round(Math.sin(a)*spread)}px)) scale(1.1)`,opacity:0}],{duration:560,easing:'ease-out',fill:'both'}));else e.remove();}};
   switch(st.imp){
    case 'foxfire':bits(3,'🔥');break;
    case 'claws':{const c=node('dfx-claws',`<i></i><i></i><i></i>`,x,y);c.style.setProperty('--c1',st.c1);gone(c,pop(c,480,1.25));break;}
    case 'bash':{const w=node('dfx-shock',null,x,y);w.style.setProperty('--c1',st.c1);gone(w,pop(w,460,2.4));
      const c=node('dfx-crack','<i></i><i></i><i></i>',x,y);c.style.setProperty('--c1',st.c1);gone(c,pop(c,520,1.3));
      const k=node('dfx-bashword','BASH!',x,y-26);gone(k,pop(k,600,1.35));break;}
    case 'fang':bits(3,'✦');break;
    case 'seal':{const s=node('dfx-seal','♛',x,y);s.style.setProperty('--c1',st.c1);s.style.setProperty('--c2',st.c2);gone(s,pop(s,600,1.5));break;}
    case 'rose':bits(3,'🌹',40);break;
    case 'hearts':bits(4,'♥',50);break;
   }
  },delay);
 }
 function cutin(st,id,from,at){
  const c=node(`dfx-cutin dfx-cutin--${from}`,`<b>${esc(nameOf(id))}</b><span>${esc(st.line||'')}</span>`,at.x,at.y);
  c.style.setProperty('--c1',st.c1);c.style.setProperty('--c2',st.c2);
  if(c.animate)gone(c,c.animate([{transform:'translate(-50%,-50%) scale(.7)',opacity:0},{transform:'translate(-50%,-50%) scale(1)',opacity:1,offset:.15},{transform:'translate(-50%,-50%) scale(1)',opacity:1,offset:.75},{transform:'translate(-50%,-60%) scale(1)',opacity:0}],{duration:1100,easing:'ease-out',fill:'both'}));else c.remove();
 }
 /** o: {from:'player'|'ghost', op, n, text, tag} */
 function throwWord(o={}){
  const from=o.from==='ghost'?'ghost':'player';
  // each side has its own cap (2 in flight) so your sends never hide what is coming at you
  if(reduce||window.RPG_MOTION?.quality()==='reduced'||document.hidden||inFlight[from]>=2)return;
  if(!ensure())return;const g=geometry();if(!g)return;
  const src=from==='ghost'?g.foe:g.me,dst=from==='ghost'?g.lane:g.glane;
  if(!src||!dst)return;
  const sx=src.x+src.w/2,sy=src.y+src.h*0.42;
  const tx=dst.x+dst.w/2+(Math.random()*0.3-0.15)*dst.w,ty=from==='ghost'?dst.y+Math.min(60,dst.h*0.15):dst.y+Math.max(30,dst.h*(1-(o.fill??0)))-24;
  const id=String(o.op||'mc'),s2=window.RPG_S2_FX?.styles[id],st=STYLE[id]||s2,light=!fullLocked()&&window.RPG_MOTION?.quality()==='lite';
  // On a low-memory device use the smaller canvas budget. An actual frame
  // slowdown still switches all throws to neutral chips.
  const tier=(!fullLocked()&&lite)||!st||(light&&!window.RPG_SIX?.has(id))?4:tierOf(id),n=Math.max(1,o.n|0);
  const ms=s2?480:tier===6?720:tier===5?600:480;
  const owner=layer;
  inFlight[from]++;setTimeout(()=>{if(layer===owner)inFlight[from]=Math.max(0,inFlight[from]-1);},ms+80);
  const badge=n>1?`<em>×${n}</em>`:'';
  if(tier===4){
   const label=o.tag||o.text||'word';
   const p=node(`dfx-chip dfx-chip--${from}`,`${esc(String(label).slice(0,14))}${badge}`,sx,sy);
   gone(p,arc(p,tx-sx,ty-sy,ms,0));impact(st||{},tx,ty,4,ms);return;
  }
  if((tier===6||s2)&&window.RPG_SIX?.has(id)){
   const cue=s2&&from==='player'?window.RPG_S2_FX.take(id,true):null;
   const label=o.tag||badge?node('dfx-proj dfx-label', (o.tag?'<i>'+esc(o.tag)+'</i>':'')+badge,sx,sy):null;
   if(label){label.style.left=label.style.top='0px';label.style.setProperty('--c1',st.c1);label.style.setProperty('--c2',st.c2)}
   const shot=window.RPG_SIX.launch(layer,{id,from:{x:sx,y:sy},to:{x:tx,y:ty},compact:true,flip:tx<sx,big:s2?!!cue?.big:n>1,lite:light,label,cue,incoming:from==='ghost',duration:ms});
   if(shot){
    if(s2&&from==='player'&&!cue?.big)window.RPG_SFX?.season2?.(id,'impact');
    const now=performance.now();
    if(tier===6&&now-lastCut[from]>=6000){lastCut[from]=now;cutin(st,id,from,{x:sx,y:src.y+src.h*.12})}
    return;
   }
   label?.remove();
  }
  const glyph=st.g==='card'?'<span class="dfx-g dfx-card">♥</span>':st.g==='bash'?'<span class="dfx-g dfx-bash"><i></i></span>':`<span class="dfx-g">${st.g}</span>`;
  const p=node(`dfx-proj dfx-proj--t${tier}`,`${glyph}${o.tag?`<i>${esc(o.tag)}</i>`:''}${badge}`,sx,sy);
  p.style.setProperty('--c1',st.c1);p.style.setProperty('--c2',st.c2);
  gone(p,arc(p,tx-sx,ty-sy,ms,0,0,tier===6?[0.7,1.25,1]:[0.6,1.1,0.95],st.lift));
  // only the glyph spins, so the ×n badge and the tag stay readable
  const gl=st.spin&&p.querySelector('.dfx-g');if(gl?.animate)gl.animate([{transform:'rotate(0deg)'},{transform:`rotate(${st.spin}deg)`}],{duration:ms,easing:'cubic-bezier(.35,.1,.4,1)',fill:'both'});
  if(tier===6){
   for(let i=1;i<=2;i++){const tr=st.t==='speed'?node('dfx-trail dfx-speed','<i></i><i></i><i></i>',sx,sy):node('dfx-trail',st.t||'✦',sx,sy);tr.style.setProperty('--c1',st.c1);if(st.t==='speed'&&tx<sx)tr.classList.add('is-left');gone(tr,arc(tr,tx-sx,ty-sy,ms,0,i*60,[0.5,0.9-i*0.15,0.5],st.lift));}
   // the cut-in is the special moment: at most once every 6 s per side
   const now=performance.now();if(now-lastCut[from]>=6000){lastCut[from]=now;cutin(st,id,from,{x:src.x+src.w/2,y:src.y+src.h*0.12});}
  }
  impact(st,tx,ty,tier,ms);
 }
 // slow-machine guard: the engine calls frame() every duel frame
 let lastNow=0,ema=16,slowFor=0;
 function frame(){if(fullLocked())return;const now=performance.now();if(lastNow&&!lite){const d=Math.min(200,now-lastNow);ema=ema*0.9+d*0.1;slowFor=ema>24?slowFor+d:0;if(slowFor>3000)lite=true;}lastNow=now;}
 function setLite(v){lite=!fullLocked()&&!!v;}
 function reset(){window.RPG_SIX?.clear(layer);layer?.remove();layer=null;rects=null;inFlight.player=inFlight.ghost=0;lastCut.player=lastCut.ghost=-1e9;lastNow=0;slowFor=0;ema=16;}
 window.RPG_DUEL_FX=Object.freeze({throwWord,frame,setLite,reset,STYLE,tierOf,get lite(){return !fullLocked()&&lite;}});
})(globalThis.RPG_SCHOOL?.game||{performance:{now:()=>performance.now()},setTimeout:(...a)=>setTimeout(...a)});
