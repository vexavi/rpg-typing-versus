/* v214 Territory 6 · Lunacorte: the hunt is a show, and she is enjoying it.
 * An opera stage under a blood moon. Words wear masks; two blades, one crimson and one silver; and a pack of charcoal wolf heads
 * with a burning streak for an eye and black smoke for a body.
 *  - At rest they hover beside their owner, all facing the enemy.
 *  - To strike they are gone at once (a white star stays where they were), stand around the prey, dash through each other,
 *    and the light in the middle breaks into black and red spikes. They fade on the far side and are back, a star in each eye.
 *  - To chase they run close together and drag a river of smoke behind them.
 *  - For the finale a gate of black ink opens behind her and four of them push out of the smoke.
 * Pictures only: lunacorte.js owns every rule and calls these; if one fails, the battle goes on.
 * The heads are cut from the territory's own howling wolf; smoke, spikes, stars and gate are made for it. Only transform and opacity move.
 */
(function(root){
 'use strict';
 const doc=root.document;if(!doc?.createElement||!root.RPG_REGION_KIT)return;
 const K=root.RPG_REGION_KIT('lc-layer',60),{still,lite,rnd,el,ready,room,at,move,fly,place}=K;
 let trim=null,rain=null,bar=null,ui=null,flocks=[],packEl=null,packKey='',voiceEl=null,voiceTimer=0,voiceAt=-1e9,greeted=false,moodEl=null,tagEl=null,gateEl=null,footEl=null,barTimer=0,reach=0;
 const boss=()=>doc.querySelector('.bossInner');

 // ---- what a word wears ----
 const MARK={prey:'<u class="lc-weave"></u><u class="lc-end l"></u><u class="lc-end r"></u>',silver:'<u class="lc-point l"></u><u class="lc-point r"></u><u class="lc-gleam"></u>'};
 const CHIP={silver:'SILVER SWORD · END THE HUNT'};
 function dress(w,kind,locked){
  if(!w?.appendChild)return;undress(w);const m=el('lc-mark is-'+kind+(still()?'':' is-in'),w,MARK[kind]||'');w.insertBefore?.(m,w.firstChild);
  if(kind==='prey')el('lc-mask'+(still()?'':' is-in'),w,'<b></b>');
  else{const c=el('lc-centre',w,'<u></u>');place(w,c);}
  if(kind==='silver')el('lc-chip is-'+kind,w,locked>0?`SILENZIO · ${Math.ceil(locked)}`:CHIP[kind]||'');
 }
 function undress(w){w?.querySelectorAll?.(':scope>:is(.lc-mark,.lc-mask,.lc-centre,.lc-chip)').forEach(e=>e.remove());}
 function held(w,n){const c=w?.querySelector?.(':scope>.lc-chip');const t='SILENZIO · '+n;if(c&&c.textContent!==t)c.textContent=t;}
 function freed(w){const c=w?.querySelector?.(':scope>.lc-chip');if(c)c.textContent=CHIP.silver;if(!w||still()||!ready())return;const p=at(w);cut(p.x+p.w/2,p.y+p.h/2,p.w*1.1,0,'is-silver');}
 function denied(w){if(!w)return;const c=w.classList;c.remove('lc-denied');void w.offsetWidth;c.add('lc-denied');setTimeout(()=>c.remove('lc-denied'),420);}
 // The mask comes off and falls.
 function unmasked(w){const m=w?.querySelector?.(':scope>.lc-mask');if(!m)return;const p=ready()?at(m):null;m.remove();if(!p||still()||!room(1))return;fly('lc-maskoff',p.x+p.w/2,p.y+p.h/2,[{transform:move(0,0,0,1),opacity:1},{transform:move(-14,-26,-28,1.1),opacity:1,offset:.3},{transform:move(-34,120,-160,.9),opacity:0}],900,{ease:'cubic-bezier(.4,0,.8,.6)'});}

 // ---- pieces that fly ----
 // A sword stroke: thin, long, gone at once.
 function cut(x,y,len,deg,cls,delay=0){if(room(1))fly('lc-cut '+cls,x,y,[{transform:`translate(-50%,-50%) rotate(${deg}deg) scale(0,1)`,opacity:1},{transform:`translate(-50%,-50%) rotate(${deg}deg) scale(1,1)`,opacity:1,offset:.32},{transform:`translate(-50%,-50%) rotate(${deg}deg) scale(1.05,.05)`,opacity:0}],360,{delay,ease:'cubic-bezier(.1,.9,.3,1)',style:{width:len+'px'}});}
 // Slivers of ink and blood.
 function shards(x,y,n,spread=170,up=80){
  if(lite())n=Math.ceil(n/2);if(!room(n))return;
  for(let i=0;i<n;i++){const dx=rnd(-spread,spread),r=rnd(-300,300),s=rnd(.6,1.25);fly('lc-conf c'+(i%4),x+rnd(-30,30),y,[{transform:move(0,0,0,.3),opacity:1},{transform:move(dx*.8,-rnd(up*.3,up),r*.5,s),opacity:1,offset:.3},{transform:move(dx,rnd(20,80),r,s*.6),opacity:0}],rnd(600,1000),{ease:'cubic-bezier(.1,.7,.5,1)'});}
 }
 // Black smoke that opens and thins out.
 function puff(x,y,{delay=0,ms=900,size=130,mine=false,drift=20,peak=.9}={}){
  if(!room(1))return;const k=Math.floor(rnd(0,4)),dx=rnd(-drift,drift),dy=rnd(-drift,drift*.3);
  fly('lc-puff p'+k+(mine?' is-ally':''),x,y,[{transform:move(0,0,0,.55),opacity:0},{transform:move(dx*.3,dy*.3,0,.95),opacity:peak,offset:.16},{transform:move(dx,dy,rnd(-14,14),1.35),opacity:0}],ms,{delay,ease:'cubic-bezier(.2,.6,.5,1)',html:'<u></u>',style:{width:size+'px'}});
 }
 const smoke=(x,y,n,spread=70)=>{for(let i=0;i<(lite()?1:Math.max(1,Math.round(n*.75)));i++)puff(x+rnd(-spread,spread),y,{ms:rnd(600,900),size:rnd(80,120),peak:.8});};

 function shout(x,y,html,cls=''){if(!ready())return;fly('lc-shout '+cls,x,Math.max(96,y),[{transform:'translate(-50%,-50%) rotate(-3deg) scale(1.7)',opacity:0},{transform:'translate(-50%,-50%) rotate(-3deg) scale(1)',opacity:1,offset:.15},{transform:'translate(-50%,-50%) rotate(-3deg) scale(1.02)',opacity:1,offset:.72},{transform:'translate(-50%,-80%) rotate(-3deg)',opacity:0}],still()?900:1150,{html});}
 // ---- wolves ----
 const WOLF='<u></u>',ONCE=[{opacity:0},{opacity:1,offset:.004},{opacity:1}],D=180/Math.PI;
 const wolf=mine=>'lc-wolf'+(mine?' is-ally':'');
 const look=(x,y,a,sx=1,sy=sx)=>`translate(-50%,-50%) translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${a.toFixed(3)}rad) scale(${sx.toFixed(3)},${(Math.cos(a)>=0?sy:-sy).toFixed(3)})`;
 // The same as fly, for a place outside the lane: over the boss or over the operator.
 function put(host,cls,frames,ms,o={}){
  const e=el(cls,host,o.html||'');if(o.style)Object.assign(e.style,o.style);const done=()=>e.remove();if(!e.animate){setTimeout(done,ms);return e;}
  const a=e.animate(frames,{duration:ms,delay:o.delay||0,easing:o.ease||'linear',fill:'both'});a.onfinish=a.oncancel=done;return e;
 }
 const inLane=(cls,frames,ms,o)=>fly(cls,0,0,frames,ms,{ease:'linear',...o});
 // A strip of pictures played once.
 function play(to,cls,x,y,width,ms,delay,mine,turn=0){to('lc-sheet '+cls+(mine?' is-ally':''),ONCE,ms,{delay,html:`<u style="animation-duration:${ms}ms;animation-delay:${delay}ms"></u>`,style:{left:x+'px',top:y+'px',width:width+'px',rotate:turn+'deg'}});}
 // The strike. They stand around the prey, dash through it and through each other, and stop on the far side. Returns the moment of the bite.
 const DIRS={2:[-155,-22],3:[-150,-32,92],4:[-148,-34,38,146]};
 function strike(to,x,y,{n=3,mine=false,delay=0,width=150,rx=150,ry=92,light=1}={}){
  if(lite())n=2;const hit=delay+235;
  for(const [i,deg] of DIRS[n].entries()){
   const t=(deg+rnd(-10,10))/D,cx=Math.cos(t)*rx,cy=Math.sin(t)*ry,a=Math.atan2(-cy,-cx),at2=(k,sx,o,sy=1)=>({transform:look(x+cx*k,y+cy*k,a,sx,sy),opacity:o});
   to(wolf(mine),[{...at2(1.22,.7,0,.7),offset:0},{...at2(1.02,1,1),offset:.07},{...at2(.9,1.02,1),offset:.19,easing:'cubic-bezier(.6,0,.9,.6)'},{...at2(0,1.42,1,.86),offset:.275},{...at2(-.8,1.32,1,.92),offset:.36,easing:'cubic-bezier(.1,.7,.3,1)'},{...at2(-1.08,1.06,1),offset:.5},{...at2(-1.14,1.02,.95),offset:.74},{...at2(-1.24,.96,0),offset:1}],900,{delay,html:WOLF,style:{width:width+'px'}});
   if(!lite())play(to,'lc-star',x+cx*1.2,y+cy*1.2,96,430,delay+30,mine);
  }
  play(to,'lc-burst',x,y,310*light,440,hit-20,mine,rnd(-20,20));
  return hit;
 }
 // Run close together along one road and leave the smoke lying. road: t 0..1 -> [x,y].
 function rush(road,{mine=false,delay=0,ms=760,n=3,width=138}={}){
  const steps=14,pts=[];for(let i=0;i<=steps;i++){const t=i/steps,[x,y]=road(t),[x2,y2]=road(Math.min(1,t+.02)),[x1,y1]=road(Math.max(0,t-.02));pts.push({t,x,y,a:Math.atan2(y2-y1,x2-x1)});}
  const line=[[0,0,1],[64,-25,.9],[72,24,.86]].slice(0,lite()?2:n);if(!room(line.length+8))return;
  for(let i=1;i<(lite()?4:8);i++){const p=pts[Math.round(i/8*steps)];puff(p.x,p.y+rnd(-8,8),{delay:delay+p.t*ms+20,ms:rnd(850,1250),size:rnd(130,175),mine,drift:14,peak:1});}
  for(const [back,side,s] of line.reverse())inLane(wolf(mine),pts.map((p,i)=>({offset:p.t,transform:look(p.x-Math.cos(p.a)*back,p.y-Math.sin(p.a)*back+side,p.a,1.12*s,s),opacity:i===0||i===steps?0:1})),ms,{delay,html:WOLF,style:{width:width+'px'}});
 }
 // A closed road: heads that circle for as long as the mood lasts, each with its own trail of smoke. The browser reads the key frames once and copies them.
 function roam(host,pts,{ms,phase=0,gap=.03,width=120}){
  const n=pts.length,tails=lite()?1:3,from=k=>(((phase-k*gap)%1)+1)%1,frames=[...pts,{...pts[0],a:pts[0].a+pts.turn}].map((p,i)=>({offset:i/n,transform:look(p.x,p.y,p.a)}));let base=null;const out=[];
  for(let k=tails;k>=0;k--){const e=el(k?'lc-puff is-tail p'+k:wolf(false),host,WOLF);e.style.width=Math.round(k?width*(.98-.1*k):width)+'px';e.style.transform=frames[Math.floor(from(k)*n)%n].transform;if(!e.animate)continue;let a=null;const t={duration:ms,iterations:Infinity,easing:'linear',iterationStart:from(k)};
   if(base)try{const f=new root.KeyframeEffect(base);f.target=e;f.updateTiming(t);a=new root.Animation(f,doc.timeline);a.play();}catch(_){a=null;}if(!a){a=e.animate(frames,t);base=a.effect;}out.push({e,a});}
  return out;
 }
 const nest=()=>({x:ui?.run?Math.max(50,(1-(ui.left??1))*reach+50):90,y:bar?bar.offsetTop+40:40});
 // The word is cut in two along the stroke and the halves slide apart.
 function halves(w,p,cls='',delay=0){
  if(!room(2))return;const text=w.querySelector('.answer')?.textContent||'';
  for(const s of [-1,1])fly('lc-half '+(s<0?'t':'b')+cls,p.x+p.w/2,p.y+p.h/2,[{transform:'translate(-50%,-50%)',opacity:1},{transform:`translate(-50%,-50%) translate(${s*10}px,${s*3}px)`,opacity:1,offset:.25},{transform:`translate(-50%,-50%) translate(${s*46}px,${s*34}px) rotate(${s*3}deg)`,opacity:0}],720,{delay,ease:'cubic-bezier(.3,.2,.6,1)',style:{width:p.w+'px',height:p.h+'px'}}).appendChild(Object.assign(doc.createElement('span'),{textContent:text}));
 }

 // The word they have found turns blood red, two eyes open on it, and the bite tears it in two.
 function preyed(w,p,ms){
  if(!room(3))return;const e=fly('lc-half is-prey',p.x+p.w/2,p.y+p.h/2,[{transform:'translate(-50%,-50%)',opacity:1},{transform:'translate(-50%,-50%)',opacity:1}],ms,{html:'<i class="lc-lock"></i>',style:{width:p.w+'px',height:p.h+'px'}});e.appendChild(Object.assign(doc.createElement('span'),{textContent:w.querySelector('.answer')?.textContent||''}));
  halves(w,p,' is-late',ms);
 }

 // ---- the prompt above the field ----
 const WORDS={silver:['TI CONOSCO','銀の剣が、しばらく使えない'],fourth:['TI CONOSCO','えものが 4つに ふえた'],near:['TI CONOSCO','つづりが そっくり！ よく見て']};
 function openBar(){
  clearTimeout(barTimer);if(!bar?.isConnected){bar=doc.createElement('div');bar.className='lc-bar'+(still()?' is-still':'');bar.setAttribute('role','status');
   bar.innerHTML='<i class="lc-val"></i><i class="lc-moonlet"></i><div class="lc-run"><i class="lc-river"></i><i class="lc-wolf lc-runner"><u></u></i></div><div class="lc-plaque"><i class="lc-eye"></i><small></small><strong></strong></div><div class="lc-side"><b></b><span></span></div>';K.lane().appendChild(bar);}
  bar.classList.remove('is-out','is-bite','is-lunge');ui={jp:bar.querySelector('strong'),cap:bar.querySelector('small'),run:bar.querySelector('.lc-run'),x2:bar.querySelector('.lc-side b'),pips:bar.querySelector('.lc-side span'),plaque:bar.querySelector('.lc-plaque')};
 }
 function pips(score,round){if(!ui)return;ui.pips.innerHTML=score?[0,1,2].map(i=>`<i class="${score[i]==='player'?'is-won':score[i]==='boss'?'is-lost':i===round-1?'is-now':''}"></i>`).join(''):'';}
 // The call: the words in the way are driven down and the drapes come in. Returns the height the prompt needs.
 let emerged=false;
 function howl({round,score}={}){
  if(!K.lane()?.isConnected)return 0;const W=K.lane().clientWidth,H=K.lane().clientHeight;openBar();bar.classList.add('is-call');ui.jp.textContent='';ui.cap.textContent=round?`CATASTROFE · ${round} / 3`:'FIUTO DEL LUPO';ui.x2.textContent='';pips(score,round);ui.run.style.transform='translate3d(0,0,0)';const top=bar.offsetTop,foot=top+bar.offsetHeight+4;
  if(ready()&&!still()){
   // Her pack comes in from her side, close together, and gathers behind the curtain. In the finale it pushes out of the gate first.
   if(round)gate();sparkle('is-hers');const y0=H*.32,y1=top+40;rush(t=>{const u=1-t;return [u*u*(W+110)+2*u*t*W*.5+t*t*58,u*u*y0+2*u*t*(y0+26)+t*t*y1];},{delay:round&&!emerged?430:60,ms:780});if(round&&!emerged){emerged=true;emerge();}
   play(inLane,'lc-star',74,y1-4,110,460,820,false);
  }
  return foot;
 }
 function open({prompt,change,round,score},els=[]){
  if(!K.lane()?.isConnected)return;openBar();bar.classList.remove('is-call');ui.jp.textContent=prompt;ui.jp.className=prompt.length>13?'is-xl':prompt.length>8?'is-long':'';ui.cap.textContent=round?`CATASTROFE · ${round} / 3`:'FIUTO DEL LUPO';
  ui.x2.textContent='×2';ui.x2.className='';pips(score,round);reach=Math.max(60,ui.plaque.offsetLeft-ui.run.offsetWidth*.62);bar.classList.add('is-open');
  if(change&&WORDS[change])say(WORDS[change][1],WORDS[change][0],true);else if(!round&&!greeted){greeted=true;say('どれが正しい？ はやくしないと、食べられちゃうよ。','Which one is it? Hurry, or you get eaten.');}
  if(!still())for(const e of els)if(e?.isConnected&&ready()){const p=at(e);smoke(p.x+p.w*.12,p.y+p.h/2,2,24);}
 }
 function run(left){if(!ui?.run)return;const k=1-left;ui.left=left;ui.run.style.transform=`translate3d(${(k*reach).toFixed(1)}px,0,0)`;const low=left<.3;if(low!==!!ui.low){ui.low=low;bar.classList.toggle('is-low',low);}}
 function score(s){pips(s,0);}
 function closeBar(cls,ms){if(!bar)return;const b=bar;bar=null;ui=null;b.classList.remove('is-open','is-low');b.classList.add(cls);barTimer=setTimeout(()=>b.remove(),still()?500:ms);}
 function hush(){closeBar('is-out',420);}

 const rects=words=>words.filter(o=>o?.isConnected).map(o=>[o,at(o)]);
 // Always on the left half: the English of the words that stay is never covered.
 function hunt(list,mine,delay=70){
  for(const [i,[o,q]] of list.entries()){const x=q.x+q.w*(list.length>1?.26+.27*i/(list.length-1):.4),y=q.y+q.h/2;preyed(o,q,strike(inLane,x,y,{n:list.length>2?2:3,mine,delay:delay+i*110,width:146,rx:132}));puff(x,y,{delay:delay+i*110+330,ms:800,size:150,mine,peak:.7});}
 }

 // ---- how a hunt ends ----
 // Crimson: two strokes, silver and red, and the wolves strike for the player.
 function caught(w,others,first){
  const den=nest();if(!w||!ready()){closeBar('is-won',900);return;}const prey=rects(others),p=at(w),x=p.x+p.w/2,y=p.y+p.h/2,cry=()=>shout(x,y-6,first?'BRAVA! <b>×2</b>':'BRAVA!');closeBar('is-won',900);if(still()){cry();return;}
  halves(w,p);cut(x,y,p.w*1.12,-9,'is-silver');cut(x,y,p.w*1.12,8,'is-red',70);shards(x,y,first?8:5,220,70);play(inLane,'lc-star',den.x,den.y,120,430,0,false);away('is-mine');
  if(prey.length)hunt(prey,true);else strike(inLane,p.x+p.w*.4,y,{n:3,mine:true,delay:60,rx:132});cry();
 }
 function wrong(w,left){
  if(ui){ui.x2.textContent='×1';ui.x2.className='is-off';bar.classList.remove('is-lunge');void bar.offsetWidth;bar.classList.add('is-lunge');run(left);}
  if(!w||!ready())return;const p=at(w);unmasked(w);say('ざんねん、それじゃない！','Wrong one! Closer, closer...');if(still())return;
  // A flick of ink from her side, and the word is hit.
  const W=K.lane().clientWidth,x=p.x+p.w/2,y=p.y+p.h/2,x0=W+90,y0=y-90,a=Math.atan2(y-y0,x-x0);if(room(2)){inLane('lc-bolt',[{transform:look(x0,y0,a,.7),opacity:1},{transform:look(x,y,a,1.15),opacity:1,offset:.9},{transform:look(x,y,a,.6),opacity:0}],190,{ease:'cubic-bezier(.4,0,.8,.7)'});play(inLane,'lc-orb',x,y,150,430,150,false);}shards(x,y,4,120,40);
 }
 function silver(w,others=[]){
  const den=nest(),live=w&&ready(),W=live&&K.lane().clientWidth,p=live&&at(w),y=live&&p.y+p.h/2,gone=live?rects(others):[];
  closeBar('is-out',700);say('にげるの？ じゃあ、この子はもらうね。','Running away? Then this one is mine.');if(!live||still())return;
  halves(w,p,' is-silver');cut(W/2,y,W*1.25,0,'is-silver is-long');cut(W/2,y,W*1.25,-2,'is-silver is-long',90);for(const [,q] of gone)puff(q.x+q.w/2,q.y+q.h/2,{size:160});play(inLane,'lc-star',den.x,den.y,130,460,0,false);puff(den.x,den.y,{size:120,delay:40});
 }
 // The wolf arrives.
 function bitten(goal,others=[]){
  const live=ready(),W=live&&K.lane().clientWidth,H=live&&K.lane().clientHeight,prey=live?rects(others):[];
  if(bar)bar.classList.add('is-bite');closeBar('is-bitten',900);say('つかまえた！ この子はもらうよ。','Caught you! This one is mine.');if(!live||still())return;
  if(room(1))fly('lc-flash',W/2,H/2,[{transform:'translate(-50%,-50%)',opacity:0},{transform:'translate(-50%,-50%)',opacity:.8,offset:.12},{transform:'translate(-50%,-50%)',opacity:0}],620,{delay:230,style:{width:W+'px',height:H+'px'}});
  hunt(prey,false,60);away('is-hers');maul(60,3);
 }
 // They strike the operator who is standing in front.
 function maul(delay,n){const h=hero(),[w,hh]=size(h);if(!w)return;strike((c,f,ms,o)=>put(h,c+' is-over',f,ms,o),w*.5,hh*.44,{n,delay,width:Math.min(150,w*.5),rx:w*.44,ry:hh*.26,light:.95});
 }

 // ---- the pack, over the boss ----
 function pack(list,places,side,pct=0){
  const b=boss();if(!b||!places){packEl?.remove();packEl=null;packKey='';flock(0,0);return;}
  if(!packEl?.isConnected){packEl=el('lc-pack',b);packEl.removeAttribute('aria-hidden');packEl.setAttribute('role','status');packKey='';}
  const key=list.join()+places+(doc.body?.dataset?.lcMood||'');if(key===packKey)return;packKey=key;const asleep=doc.body?.dataset?.lcMood==='delirio';
  const mine=list.filter(s=>s==='player').length,hers=list.length-mine;
  packEl.innerHTML=Array.from({length:places},(_,i)=>{const s=list[i];return `<i class="lc-seat ${s==='player'?'is-mine':s==='boss'?'is-hers':''}${side&&i===list.length-1?' is-new':''}${asleep?' is-asleep':''}"><u></u></i>`;}).join('')+`<b>${asleep?'ASLEEP':pct?`WORDS ${Math.round(Math.abs(pct)*100)}% ${pct<0?'SLOWER':'FASTER'}`:mine||hers?`YOURS ${mine} · HERS ${hers}`:'THE PACK'}</b>`;
  packEl.classList.toggle('is-good',mine>hers);packEl.classList.toggle('is-bad',hers>mine);flock(mine,hers,asleep,side);
 }
 // The passive: they hover beside their owner, all facing the enemy, and breathe smoke.
 const hero=()=>doc.querySelector('#storySquadVisual:not([hidden]) .storySquadHero');
 const sizes=new WeakMap(),size=h=>{let v=h&&sizes.get(h);if(h&&!v?.[0])sizes.set(h,v=[h.offsetWidth,h.offsetHeight]);return v||[0,0];};
 const rest=list=>{for(const x of list)x.a?.cancel();list.length=0;}; // an endless movement ends with its wolf
 let circling=[],shown={mine:0,hers:0,asleep:false};
 function spark(w,delay=0){if(!w?.isConnected||lite())return;const e=el('lc-sheet lc-star is-eye'+(w.parentNode?.classList.contains('is-mine')?' is-ally':''),w,`<u style="animation-duration:430ms;animation-delay:${delay}ms"></u>`);e.animate?.(ONCE,{duration:430,delay,fill:'both'});setTimeout(()=>e.remove(),delay+440);}
 const wolvesOf=cls=>[...(flocks.find(f=>f.cls===cls)?.e.children||[])];
 const sparkle=cls=>{if(!still())for(const w of wolvesOf(cls))spark(w);};
 // Gone to strike, back a moment later.
 function away(cls){if(still())return;for(const w of wolvesOf(cls)){spark(w);w.firstChild.animate?.([{opacity:1},{opacity:0,offset:.05},{opacity:0,offset:.86},{opacity:1,offset:.93},{opacity:1}],{duration:1080});spark(w,900);}}
 function flock(mine,hers,asleep,side){
  shown={mine,hers,asleep};
  const seat=(cls,host,n,fresh)=>{
   let f=flocks.find(x=>x.cls===cls);const [w]=size(host);if(f&&(!n||!host||!f.e.isConnected||f.w!==w)){f.e.remove();flocks=flocks.filter(x=>x!==f);f=null;}
   if(!n||!w)return;if(!f){f={cls,e:el('lc-flock '+cls,host),w};flocks.push(f);}
   const have=f.e.children.length;while(f.e.children.length>n)f.e.lastChild.remove();
   for(let i=have;i<n;i++){const h=el('lc-hover h'+i,f.e,`<i class="${wolf(cls==='is-mine')}">${WOLF}</i>`);h.style.width=Math.round(Math.min(150,w*(cls==='is-mine'?.46:.42)))+'px';}
   if(fresh&&!still()){const h=f.e.lastChild,late=have>=n?1:0;if(!late){h.firstChild.animate?.([{opacity:0},{opacity:0,offset:.84},{opacity:1}],{duration:1000});spark(h,860);}}
   f.e.classList.toggle('is-asleep',!!asleep);f.e.classList.toggle('is-still',still());
  };
  seat('is-hers',boss(),hers,side==='boss');seat('is-mine',hero(),mine,side==='player');
 }
 root.addEventListener?.('resize',()=>{for(const f of flocks)if(f.e.parentNode)sizes.delete(f.e.parentNode);if(flocks.length)flock(shown.mine,shown.hers,shown.asleep,'');});
 // The gate: a black disc of turning ink behind her, open from the first hunt of the finale until the pack is tired.
 function gate(){const b=boss();if(!b||gateEl?.isConnected)return;gateEl=el('lc-gate'+(still()?' is-still':''),b,'<u></u><s></s><b></b>');}
 function shut(){const g=gateEl;gateEl=null;emerged=false;if(!g)return;g.classList.add('is-shut');setTimeout(()=>g.remove(),still()?0:520);}
 // Four heads push out of a ball of smoke, one to each side.
 function emerge(){
  const b=boss(),[w,h]=size(b);if(!w)return;const to=(c,f,ms,o)=>put(b,c+' is-over',f,ms,o),x=w*.5,y=h*.56;play(to,'lc-star',x,h*.36,230,520,60,false);
  for(let i=0;i<(lite()?2:4);i++)to('lc-puff p'+i,[{transform:look(x,y,0,.3),opacity:0},{transform:look(x+rnd(-16,16),y+rnd(-14,14),0,1.25),opacity:1,offset:.22},{transform:look(x+rnd(-30,30),y+rnd(-30,20),0,1.7),opacity:0}],rnd(1300,1700),{delay:i*50,html:WOLF,style:{width:'190px'}});
  for(const [i,a] of [Math.PI,0,-1.57,1.72].entries()){if(lite()&&i>1)break;const c=Math.cos(a),s=Math.sin(a),p=(k,o,sc)=>({transform:look(x+c*k*w*.5,y+s*k*h*.36,a,sc),opacity:o});to(wolf(false),[{...p(.05,0,.5),offset:0},{...p(.3,1,1.05),offset:.16,easing:'cubic-bezier(.2,.5,.6,1)'},{...p(.72,1,1.16),offset:.66,easing:'cubic-bezier(.7,0,1,.6)'},{...p(1.5,0,1.2),offset:1}],1250,{delay:120+i*40,html:WOLF,style:{width:Math.min(176,w*.5)+'px'}});}
 }
 // She talks all the time, but never over herself.
 function say(jp,en='',force=false){
  const b=boss(),now=Date.now();if(!b||(!force&&now-voiceAt<2600))return;voiceAt=now;clearTimeout(voiceTimer);voiceEl?.remove();voiceEl=el('lc-voice'+(still()?' is-still':''),b,'<b></b>'+(en?'<small></small>':''));voiceEl.removeAttribute('aria-hidden');
  voiceEl.querySelector('b').textContent=jp;if(en)voiceEl.querySelector('small').textContent=en;const mine=voiceEl;voiceTimer=setTimeout(()=>{mine.remove();if(voiceEl===mine)voiceEl=null;},3400);
 }

 // ---- Catastrofe ----
 function finale(won){
  closeBar(won?'is-won':'is-bitten',600);if(!ready())return;const W=K.lane().clientWidth,H=K.lane().clientHeight;
  if(won){say('まけた？ あははっ、さいこうだ！','I lost? Ha ha! Wonderful!',true);shout(W/2,H*.42,'THE PACK IS YOURS','is-grand');if(!still()){away('is-mine');shards(W/2,H*.45,10,300,120);const b=boss(),[w,h]=size(b);if(w)for(const [d,k] of [[260,1.35],[620,1.6]])strike((c,f,ms,o)=>put(b,c+' is-over',f,ms,o),w*.5,h*(d>300?.46:.36),{n:4,mine:true,delay:d,width:Math.min(170,w*.48),rx:w*.46,ry:h*.24,light:k});}}
  else{say('わたしの勝ち！ もっと、もっと速く！','I win! Faster, faster!',true);shout(W/2,H*.42,'THE PACK IS HERS','is-grand is-dark');if(!still()){away('is-hers');rush(t=>[W+120-t*(W+280),H*(.62-.12*Math.sin(t*3.1))],{ms:820});rush(t=>[W+120-t*(W+280),H*(.3+.1*Math.sin(t*3.1))],{ms:820,delay:170,n:2});maul(780,4);if(room(1))fly('lc-flash',W/2,H/2,[{transform:'translate(-50%,-50%)',opacity:0},{transform:'translate(-50%,-50%)',opacity:.8,offset:.15},{transform:'translate(-50%,-50%)',opacity:0}],700,{delay:980,style:{width:W+'px',height:H+'px'}});}}
 }
 // Frenzy: the wolves circle the lane and eyes open in the dark. Delirio: everything grows heavy and quiet.
 function mood(name){
  const room=K.lane()?.isConnected?[K.lane().clientWidth,K.lane().clientHeight]:null;rest(circling);moodEl?.remove();moodEl=null;tagEl?.remove();tagEl=null;if(doc.body){if(name)doc.body.dataset.lcMood=name;else delete doc.body.dataset.lcMood;}packKey='';if(name!=='frenzy')shut();if(!name||!room)return;
  moodEl=el('lc-mood is-'+name+(still()?' is-still':''),K.lane(),name==='frenzy'?Array.from({length:7},(_,i)=>`<s style="--i:${i}"></s>`).join(''):'<u class="lc-bell l"></u><u class="lc-bell r"></u><b></b>');
  if(name==='frenzy'&&!still()){const [w,h]=room,e=v=>Math.sign(v)*Math.abs(v)**.55,raw=[],pts=[];let far=0,last=null;
   for(let k=0;k<=360;k++){const t=k/180*Math.PI-1.9,x=w/2+(w/2-46)*e(Math.cos(t)),y=h/2-(h/2-38)*e(Math.sin(t)),q=raw[k-1];if(q)far+=Math.hypot(x-q.x,y-q.y);raw.push({x,y,at:far});} // the same distance at every step
   for(let k=0,i=0;k<48;k++){while(raw[i+1].at<far*k/48)i++;const p=raw[i],n=raw[i+1],u=(far*k/48-p.at)/((n.at-p.at)||1);let a=Math.atan2(n.y-p.y,n.x-p.x);if(last!=null){while(a-last>Math.PI)a-=2*Math.PI;while(last-a>Math.PI)a+=2*Math.PI;}last=a;pts.push({x:p.x+(n.x-p.x)*u,y:p.y+(n.y-p.y)*u,a});}pts.turn=-2*Math.PI;for(let i=0;i<3;i++)circling.push(...roam(moodEl,pts,{ms:6200,phase:i/3,gap:.032,width:140}));}
  const b=boss();if(b)tagEl=el('lc-tag is-'+name,b,name==='frenzy'?'FRENZY<small>単語が速い！</small>':'DELIRIO<small>チャンス！ ダメージ ×1.5</small>');
  if(name==='delirio')setTimeout(()=>say('…ふぁ。ちょっと、ねむい…','...Mm. So sleepy...'),1700);
 }

 // ---- the room ----
 function stage(field,list=[],places=0,pct=0){
  if(!field)return;
  if(K.lane()!==field||!trim?.isConnected){
   K.use(field);doc.body?.classList?.add('lc-stage');for(const e of [trim,rain,footEl])e?.remove();footEl=boss()&&!still()&&!lite()?el('lc-foot',boss(),'<u><s></s></u><u><s></s></u>'):null;trim=el('lc-trim',field,'<u class="l"></u><u class="r"></u><s></s><s></s><s></s><s></s>');
   const bf=field.closest?.('.battlefield');rain=null;if(bf&&!still()&&!lite()){rain=el('lc-rain',bf);for(let i=0;i<7;i++){const c=el('lc-conf c'+(i%4),rain);c.style.left=(i*14+rnd(0,8)).toFixed(1)+'%';c.style.animationDuration=rnd(8,15).toFixed(1)+'s';c.style.animationDelay=(-rnd(0,14)).toFixed(1)+'s';}}
   for(const n of ['mask','wolf','wolf-ally','smoke','smoke-ally','river','burst','burst-ally','star','star-ally','orb','bolt','mark','inkring','valance','drape','moon','sabres','bell','portal','swirl','flare']){const i=new Image();i.decoding='async';i.src='assets/lunacorte/'+n+'.webp';}
   pack(list,places,'',pct);
  }else if(places&&!packEl?.isConnected)pack(list,places,'',pct);
 }
 function off(){
  clearTimeout(voiceTimer);clearTimeout(barTimer);rest(circling);for(const e of [trim,rain,bar,packEl,voiceEl,moodEl,tagEl,gateEl,footEl,...flocks.map(f=>f.e)])e?.remove();flocks=[];emerged=false;trim=rain=bar=ui=packEl=voiceEl=moodEl=tagEl=gateEl=footEl=null;packKey='';voiceAt=-1e9;greeted=false;K.drop();
  doc.querySelectorAll?.('.lc-bar,.lc-flock,.lc-gate,.lc-foot,.is-over').forEach(e=>e.remove());doc.body?.classList?.remove('lc-stage');if(doc.body)delete doc.body.dataset.lcMood;
 }
 root.RPG_LUNACORTE_FX=Object.freeze({dress,undress,held,freed,denied,unmasked,howl,open,run,score,hush,caught,wrong,silver,bitten,pack,finale,mood,stage,off});
})(typeof window!=='undefined'?window:globalThis);
