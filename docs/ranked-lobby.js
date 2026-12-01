/* v148.25 Ranked screen for All Grades Challenge (Kurone's "climb" stream theme).
 *   RPG_RANKED.open({onPlay})       – rank screen: my rank, everyone's rank, PLAY RANKED
 *   RPG_RANKED.result(promise,opts)  – window after a ranked run: score, RP, tier / division change
 *   RPG_RANKED.consumeReturn()       – true once after a ranked run, so Mode Select reopens this screen
 * Tier emblems: assets/ranks/bronze.webp … diamond.webp + challenger.webp (v148.28, art by the
 * project owner). Missing files fall back to the built-in placeholder badges. */
(function(){
 'use strict';
 const TIER_COLORS={Bronze:'#d08a55',Silver:'#c9d3de',Gold:'#ffc94a',Platinum:'#45e0c6',Diamond:'#8fb6ff',Challenger:'#ff3d9a'};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Math.max(0,Math.trunc(Number(n)||0)).toLocaleString();
 const media=p=>window.RPG_MEDIA?.url?.(p)||p;
 // v148.33: the picture is an operator (first of the squad last played); anything else shows the default operator.
 const iconSrc=id=>{id=String(id||'');const op=`assets/profile-icons/${/^[a-z][a-z0-9_]{0,39}$/.test(id)?id:'mc'}.webp`;return media(window.RPG_ASSET_MANIFEST?.[op]?op:'assets/profile-icons/mc.webp');};
 const call=(path,body={})=>window.RPG_V66.call(path,{card_code:window.ADVENTURE_PLAYER?.card_code,...body});
 const pick=a=>a[Math.floor(Math.random()*a.length)];
 // v148.29 Kurone stickers: the picture is random and her line matches its mood.
 const STICKERS={
  hype:{file:'assets/ranked/kurone-hype.webp',lines:['Chat, we climb today. No excuses!','Ranked queue? Ranked queue!','Warm up those fingers. Let’s GO!','Top 10% or bust!','Every RP counts. Every. Single. One.']},
  confused:{file:'assets/ranked/kurone-confused.webp',lines:['Wait… who’s above me on the board???','Chat, why are you typing “skill issue”?','Hold on. How did they score THAT?','Lag. It was definitely lag… right?','Hmm? My rank looks different today…']},
  excited:{file:'assets/ranked/kurone-excited.webp',lines:['Did you see that?! Chat is going wild!','Eh?! We’re actually climbing!','Clip it! Clip it NOW!','New personal best incoming, I can feel it!','The ladder is SO close. Let’s go!']}
 };
 const MOODS=Object.keys(STICKERS);
 // result window: mood by outcome, line by outcome
 const KURONE={
  placement:['Placement games! First impressions matter, chat.','Show them what you’ve got!'],
  promoted:['LET’S GOOO! Clip that!','New tier unlocked. Chat is going wild!!'],
  up:['Division up! The climb continues!','Ooh, smooth. Keep the streak going!'],
  held:['Holding the line. Next one’s ours.','Not bad! Run it back?'],
  down:['Wait… what happened there???','Pfft, lag. Definitely lag.'],
  placed:['Placements done! You’re on the ladder!','You’re officially on the board!']
 };
 const RESULT_MOOD={placement:'hype',promoted:'excited',up:'excited',placed:'excited',held:'hype',down:'confused'};
 let opts={},root=null,returnPending=false,lastData=null;
 function ensureCss(){
  if(document.getElementById('rkCss'))return;
  const l=document.createElement('link');l.id='rkCss';l.rel='stylesheet';l.href='ranked-lobby.css?v=9';document.head.appendChild(l);
 }
 const tierKey=e=>e?.challenger?'Challenger':e?.tier;
 function emblem(e,size='l'){
  if(!e||!e.tier)return `<span class="rk-emblem rk-emblem--${size} is-unranked" aria-hidden="true"><b>?</b></span>`;
  const t=tierKey(e),file=`assets/ranks/${t.toLowerCase()}.webp`,div=e.challenger?'#1':e.division;
  if(window.RPG_ASSET_MANIFEST?.[file])return `<span class="rk-emblem rk-emblem--${size} has-art" style="--tier:${TIER_COLORS[t]}" aria-hidden="true"><img src="${esc(media(file))}" alt="" decoding="async"><i>${esc(div)}</i></span>`;
  return `<span class="rk-emblem rk-emblem--${size}" style="--tier:${TIER_COLORS[t]||'#ccc'}" aria-hidden="true"><b>${esc(t[0])}</b><i>${esc(div)}</i></span>`;
 }
 const tierName=e=>e&&e.tier?(e.challenger?'Challenger':`${e.tier} ${e.division}`):'Unranked';
 const placementText=(e,need)=>`PLACEMENT ${Math.min(need,e?.games||0)}/${need}`;

 // v148.54 grade beside each player (B groups show their year too)
 const gradeChip=g=>{const n=String(g||'')[0];return ['1','2','3'].includes(n)?`<span class="rk-grade" data-g="${n}">${n}年生</span>`:'';};
 function rowHtml(e,meId,need){
  const mine=e.id===meId;
  const tag=e.tier?`<span class="rk-pill" style="--tier:${TIER_COLORS[tierKey(e)]}">${emblem(e,'s')}${esc(tierName(e))}</span>`:`<span class="rk-pill is-placing">${esc(placementText(e,need))}</span>`;
  return `<li class="rk-row${mine?' is-me':''}"><span class="rk-pos">${e.position?`#${e.position}`:'—'}</span>
   <img class="rk-ava" src="${esc(iconSrc(mine&&opts.myIcon?opts.myIcon:e.icon_id))}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='assets/profile-icons/mc.webp'">
   <span class="rk-who"><span class="rk-name" title="${esc(e.name||'Player')}">${esc(e.name||'Player')}</span><span class="rk-tags">${gradeChip(e.grade)}${tag}</span></span><span class="rk-rp">${fmt(e.rp)} RP</span></li>`; // v148.31 name on its own line
 }
 function render(data,msg=''){
  if(!root)return;
  const card=root.querySelector('.rk-card'),list=root.querySelector('.rk-list'),bar=root.querySelector('.rk-bar-stats');
  if(!data){card.innerHTML=`<p class="rk-wait">${esc(msg||'Loading…')}</p>`;list.innerHTML='';bar.innerHTML='';return;}
  const need=data.rules?.placementGames||3,me=data.me||{};
  const rows=[...(data.entries||[])];
  if(data.me&&!rows.some(e=>e.id===data.me_id))rows.push({...data.me,id:data.me_id,games:0}); // not played yet this season
  const placed=rows.filter(e=>e.tier).length,left=need-Math.min(need,me.games||0);
  const needTutorial=!tutorialDone();
  if(!needTutorial&&!opts.tutorialDone&&opts.onTutorialDone){opts.tutorialDone=true;opts.onTutorialDone();} // already played ranked (beta)
  card.innerHTML=`<span class="rk-me-name">${esc(opts.myName||me.name||'Player')}</span>${emblem(me,'l')}
   <b class="rk-tier" ${me.tier?`style="--tier:${TIER_COLORS[tierKey(me)]}"`:''}>${esc(me.tier?tierName(me):placementText(me,need))}</b>
   <span class="rk-sub-line">${me.tier?`#${me.position} of ${placed}`:`${left} run${left===1?'':'s'} to rank`}</span>
   ${needTutorial?'<button type="button" class="rk-play rk-tut-main">TUTORIAL <span aria-hidden="true">▶</span></button>'
     :'<button type="button" class="rk-play">PLAY RANKED <span aria-hidden="true">▶</span></button><button type="button" class="rk-tut">TUTORIAL</button>'}`;
  card.querySelector('.rk-play').addEventListener('click',needTutorial?startTutorial:play);
  card.querySelector('.rk-tut')?.addEventListener('click',startTutorial);
  card.querySelector('.rk-tut')?.addEventListener('pointerenter',()=>void preloadTutorial(),{once:true});
  if(needTutorial){firstVisitGuide();void preloadTutorial();}
  list.innerHTML=rows.length?rows.map(e=>rowHtml(e,data.me_id,need)).join(''):'<li class="rk-empty">No ranked runs yet.</li>';
  bar.innerHTML=`<span class="rk-bar-box">Season ${fmt(data.season)}</span>
   <span class="rk-bar-box"><i aria-hidden="true">♥</i><b>${fmt(me.rp??1000)}</b> RP</span>
   <span class="rk-bar-box"><i aria-hidden="true">👤</i><b>${fmt(rows.length)}</b></span>
   <span class="rk-bar-box"><i aria-hidden="true">▶</i><b>${fmt(me.games)}</b> games</span>
   <span class="rk-bar-box"><i aria-hidden="true">★</i>best <b>${fmt(me.best)}</b></span>`;
  root.querySelector('.rk-bar-pos').textContent=me.tier?`#${me.position}`:'--';
  root.querySelector('.rk-list .is-me')?.scrollIntoView?.({block:'nearest'});
 }
 async function load(fresh=false){
  try{lastData=await call('/api/ranked/ladder',fresh?{fresh:true}:{});render(lastData);}
  catch(e){render(null,`Could not load the ladder: ${String(e?.message||e).slice(0,90)}`);}
 }
 // keepMusic: going on into a Ranked run, so the Ranked music carries on until the battle starts.
 function close(keepMusic=false){root?.remove();root=null;document.removeEventListener('keydown',onKey,true);if(keepMusic!==true)window.RPG_MENU_BGM?.('modeSelect');}
 function onKey(e){if(e.key==='Escape'&&root){e.preventDefault();e.stopPropagation();close();}}
 function play(){
  if(!opts.onPlay)return;
  const go=opts.onPlay;close(true);go(); // the game calls markReturn() once the run really starts
 }
 // v148.44 Ranked tutorial: required once (TUTORIAL replaces PLAY RANKED), always available after.
 const tutorialDone=()=>!!opts.tutorialDone||(lastData?.me?.games||0)>0;
 function startTutorial(){
  if(!opts.onTutorial)return;window.RPG_TUTORIAL_GUIDE?.clear?.();
  const go=opts.onTutorial,grade=opts.myGrade;close(true);
  void gradesIntro({grade}).then(()=>go());
 }
 // ---- v148.44 tutorial visual: 1年生 / 2年生 / 3年生 → same words → one fight → the ranks
 const CHIBI=()=>media('assets/ranked/tutorial-chibi.webp');
 const TUT_ART=['assets/ranked/grade-1.webp','assets/ranked/grade-2.webp','assets/ranked/grade-3.webp','assets/ranked/grades-fight.webp','assets/ranked/tutorial-chibi.webp'];
 let tutArtP=null;
 const preloadTutorial=()=>tutArtP||(tutArtP=Promise.all(TUT_ART.map(p=>new Promise(res=>{const i=new Image();i.decoding='async';i.onload=i.onerror=()=>res();i.src=media(p);}))));
 const RANKS=[['bronze','Bronze'],['silver','Silver'],['gold','Gold'],['platinum','Platinum'],['diamond','Diamond'],['challenger','Challenger']];
 async function gradesIntro({grade}={}){
  ensureCss();
  await Promise.race([preloadTutorial(),new Promise(r=>setTimeout(r,3000))]);
  const S=window.RPG_SFX,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,T=reduce?0:1;
  const el=document.createElement('div');el.className='rk-gi';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','How Ranked works');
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
     <p class="rk-gi-head"><b>THE RANKS</b><span>ランク</span></p>
     <ol class="rk-gi-ranks">${RANKS.map(([k,n])=>`<li><img src="${esc(media(`assets/ranks/${k}.webp`))}" alt="" decoding="async"><b>${n}</b>${k==='challenger'?'<small>#1 player</small>':''}</li>`).join('')}</ol>
     <p class="rk-gi-note">Your first <b>3 real runs</b> are placements. Then you get your rank.</p>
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
  const finish=()=>{if(!el.isConnected)return;timers.forEach(clearTimeout);removeEventListener('resize',onResize);el.classList.add('is-out');setTimeout(()=>el.remove(),reduce?0:260);resolveP();};
  const showNext=label=>{next.innerHTML=`${label} <span aria-hidden="true">▶</span>`;next.hidden=false;next.focus({preventScroll:true});};
  // Phase 1: the three grades pop in, yours lights up, arrows grow into one fight.
  [0,1,2].forEach(i=>later(350+i*480,()=>{el.querySelectorAll('.rk-gi-card')[i].classList.add('is-in');S?.item?.();}));
  if(g)later(1950,()=>{el.classList.add('is-you-on');S?.confirm?.();});
  later(g?3000:2100,()=>{el.classList.remove('is-you-on');drawArrows();el.classList.add('is-arrows');S?.whoosh?.();});
  later(g?3500:2600,()=>{el.classList.add('is-ribbon');S?.slideIn?.();});
  later(g?4100:3200,()=>{el.classList.add('is-fight');S?.burst?.();});
  later(g?4700:3800,()=>showNext('NEXT'));
  next.addEventListener('click',()=>{
   if(phase===2){finish();return;}
   phase=2;next.hidden=true;S?.slideOut?.();
   el.querySelector('.rk-gi-p1').hidden=true;el.querySelector('.rk-gi-p2').hidden=false;el.classList.add('is-p2');
   el.querySelectorAll('.rk-gi-ranks li').forEach((li,i)=>later(250+i*300,()=>{li.classList.add('is-in');S?.star?.(i,6,i===5);}));
   later(2250,()=>{el.querySelector('.rk-gi-note').classList.add('is-in');});
   later(2600,()=>showNext('START'));
  });
  el.querySelector('.rk-gi-skip').addEventListener('click',()=>{S?.back?.();finish();});
  if(reduce)requestAnimationFrame(drawArrows);
  return doneP;
 }
 let introDone=true,justTrained=false,guided=false;
 function firstVisitGuide(){
  const g=window.RPG_TUTORIAL_GUIDE;
  if(!g||guided||!root||!introDone||!lastData||tutorialDone()||!root.querySelector('.rk-tut-main'))return;
  guided=true;const K='KURO CH. RANKED';
  const steps=[
   {target:'.rk-comments',title:'The leaderboard',text:'Everyone playing Ranked is here. Beat their usual scores to gain RP. Fall behind and you lose a little.'},
   {target:'.rk-tut-main',title:'Tutorial first',text:'Start with the tutorial: how Ranked works, then a 15-second practice run. It does not count!',last:true}];
  const show=i=>{const st=steps[i];if(!st||!root)return;
   g.show({target:st.target,allowTarget:!!st.last,clearOnTarget:true,chibi:CHIBI(),kicker:K,title:st.title,text:st.text,
    button:st.last?null:{label:'NEXT',onClick:()=>show(i+1)}});}; // v148.54: the first time, TUTORIAL is the way forward
  show(0);
 }
 function open(o){
  const withIntro=!!o&&o.intro!==false;introDone=!withIntro;
  if(o)opts=o;ensureCss();root?.remove();guided=false;window.RPG_TUTORIAL_GUIDE?.clear?.();
  const mood=pick(MOODS),st=STICKERS[mood];
  root=document.createElement('div');root.className='rk';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Ranked');
  root.innerHTML=`<div class="rk-bg" aria-hidden="true"></div>
   <img class="rk-logo" src="${esc(media('assets/ranked/kuro-crest.webp'))}" alt="" aria-hidden="true" decoding="async" draggable="false">
   <button type="button" class="rk-close" aria-label="Back to Mode Select">✕</button>
   <div class="rk-stage">
    <section class="rk-screen" aria-label="My rank"><div class="rk-screen-in">
     <span class="rk-livenow" aria-hidden="true">L<i>●</i>VE NOW</span>
     <div class="rk-kurone rk-mood-${mood}" aria-hidden="true"><img src="${esc(media(st.file))}" alt="" decoding="async"></div>
     <p class="rk-say"><b>Kurone</b><span>${esc(justTrained?'Tutorial done. Now it counts!':pick(st.lines))}</span></p>
     <div class="rk-card"></div>
    </div></section>
    <section class="rk-comments" aria-label="Leaderboard"><header><i aria-hidden="true">💬</i>LEADERBOARD</header><ol class="rk-list"></ol></section>
   </div>
   <footer class="rk-bar"><span class="rk-bar-tag">RANKED</span><span class="rk-bar-stats"></span><span class="rk-bar-pos"></span></footer>`;
  document.body.appendChild(root);
  root.querySelector('.rk-close').addEventListener('click',close);
  document.addEventListener('keydown',onKey,true);
  window.RPG_MENU_BGM?.('ranked');
  render(null);const dataP=load();
  justTrained=false;
  if(withIntro)void tvOn(dataP).then(intro); // v148.43: the static lasts until the art AND the ladder are loaded // v148.40: TV switch-on + static (preloads), then the stream intro
 }

 // ---- v148.29 entry animation (stream "NOW LOADING" → burst), skippable --------------------
 const DANMAKU=['GO GO GO!','わこつ','ranked time!!','前列確保！','LET’S GOOO','クロちゃんの配信だ','88888','first!','がんばれー','climb climb climb','今日こそダイヤ！','typing god incoming','初見です','W streamer','ランク戦きた！','skill issue lol','神回の予感','LESS TALKING MORE TYPING','すごい！','who’s ready?','応援してる！','GG','チャレンジャー目指せ','here we go!!'];
 // ---- v148.40 TV switch-on: black → white line → picture → static. v148.43: the static lasts until
 // the ranked art and the leaderboard have loaded (at least 0.6 s; safety limit 12 s), so the
 // stream intro and the menu behind it are complete when they appear.
 const PRELOAD=()=>[...Object.values(STICKERS).map(s=>s.file),...['bronze','silver','gold','platinum','diamond','challenger'].map(t=>`assets/ranks/${t}.webp`),'assets/bosses/ranked-scarecrow.webp','assets/ranked/kuro-crest.webp'];
 function preload(){
  return Promise.all(PRELOAD().map(p=>new Promise(res=>{const i=new Image();i.decoding='async';i.onload=i.onerror=()=>res();i.src=media(p);})));
 }
 function tvOn(dataP){
  const loading=Promise.all([preload(),dataP]);
  if(matchMedia?.('(prefers-reduced-motion: reduce)').matches)return Promise.race([loading,new Promise(r=>setTimeout(r,400))]);
  return new Promise(resolve=>{
   const el=document.createElement('div');el.className='rktv';el.setAttribute('aria-hidden','true');
   el.innerHTML='<canvas class="rktv-noise" width="160" height="90"></canvas><i class="rktv-roll"></i><i class="rktv-lines"></i><i class="rktv-beam"></i><span class="rktv-ch">CH 03 · RANKED</span>';
   document.body.appendChild(el);
   const S=window.RPG_SFX;S?.crtOn?.();let hissing=null;const hissT=setTimeout(()=>{hissing=S?.staticHiss?.()||null;},260); // v148.43
   const cv=el.querySelector('canvas'),cx=cv.getContext('2d'),img=cx.createImageData(160,90),buf=new Uint32Array(img.data.buffer);
   let raf=0,done=false,ready=false;const t0=performance.now();
   const draw=()=>{for(let i=0;i<buf.length;i++){const v=(Math.random()*255)|0;buf[i]=0xff000000|(v<<16)|(v<<8)|v;}cx.putImageData(img,0,0);raf=requestAnimationFrame(draw);};
   raf=requestAnimationFrame(draw);
   const finish=()=>{if(done)return;done=true;clearTimeout(hissT);hissing?.stop?.();S?.channel?.();el.classList.add('is-off');resolve(); /* the stream intro starts underneath */setTimeout(()=>{cancelAnimationFrame(raf);el.remove();},200);removeEventListener('keydown',skip,true);};
   const skip=e=>{if(e.type==='keydown'&&!['Enter',' ','Escape'].includes(e.key))return;e.preventDefault?.();e.stopPropagation?.();finish();};
   el.addEventListener('pointerdown',skip);addEventListener('keydown',skip,true);
   void loading.then(()=>{ready=true;});
   const check=()=>{const t=performance.now()-t0;if(done)return;if((ready&&t>=900)||t>=12000)finish();else setTimeout(check,60);}; // safety limit 12 s
   setTimeout(check,900); // 0.3 s switch-on + at least 0.6 s of static
  });
 }

 function intro(){
  const reduce=matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const el=document.createElement('div');el.className='rki'+(reduce?' is-reduced':'');el.setAttribute('aria-hidden','true');
  const rows=12,chat=[];
  for(let k=0;k<26;k++){
   const t=DANMAKU[k%DANMAKU.length],row=k%rows,dur=3.2+Math.random()*2.6,del=-Math.random()*dur;
   chat.push(`<span class="rki-c rki-c${k%5}" style="top:${4+row*7.6}%;animation-duration:${dur.toFixed(2)}s;animation-delay:${del.toFixed(2)}s">${esc(t)}</span>`);
  }
  const segs=Array.from({length:24},(_,k)=>`<i style="animation-delay:${(0.15+k*0.055).toFixed(3)}s"></i>`).join('');
  const img=m=>`<img src="${esc(media(STICKERS[m].file))}" alt="">`;
  el.innerHTML=`<div class="rki-bg"></div><div class="rki-chat">${chat.join('')}</div>
   <span class="rki-live">LIVE</span>
   <div class="rki-stage"><div class="rki-k rki-k1">${img('confused')}</div><div class="rki-k rki-k0">${img('hype')}</div><div class="rki-k rki-k2">${img('excited')}</div>
    <span class="rki-ring"></span></div>
   <div class="rki-load"><b>NOW LOADING<em>...</em></b><div class="rki-bar">${segs}</div></div>
   <div class="rki-rays"></div>
   <span class="rki-pop rki-p1">LET’S GO!!!</span><span class="rki-pop rki-p2">いくよ！</span><span class="rki-pop rki-p3">EVERYONE LOOK HERE!</span><span class="rki-pop rki-p4">みんな見てー！</span>
   <div class="rki-flash"></div>`;
  document.body.appendChild(el);
  let done=false;
  const end=()=>{if(done)return;done=true;introDone=true;setTimeout(()=>firstVisitGuide(),350);el.classList.add('is-out');setTimeout(()=>el.remove(),320);removeEventListener('keydown',skip,true);};
  const skip=e=>{if(e.type==='keydown'&&!['Enter',' ','Escape'].includes(e.key))return;e.preventDefault?.();e.stopPropagation?.();end();};
  el.addEventListener('pointerdown',skip);addEventListener('keydown',skip,true);
  setTimeout(end,reduce?900:2750);
  if(!reduce)setTimeout(()=>{if(!done)window.RPG_SFX?.burst?.();},1850); // v148.43 rays + LET'S GO
 }

 // ---- result window ------------------------------------------------------------------------
 const CHANGE={promoted:['PROMOTED!','up'],'division-up':['DIVISION UP','up'],held:['RANK HELD','held'],'division-down':['DIVISION DOWN','down'],demoted:['DEMOTED','down'],placement:['PLACEMENT GAME','held'],placed:['PLACED!','up']};
 function result(promise,o={}){
  ensureCss();window.RPG_SFX?.windowOpen?.(); // v148.43
  const w=document.createElement('div');w.className='rk-result';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Ranked result');
  if(o.tutorial)justTrained=true;
  w.innerHTML=`<div class="rk-res-win"><div class="rk-win-bar"><span>${o.tutorial?'TUTORIAL_RESULT.exe':'RESULT.exe'}</span><i>— □ ×</i></div>
   <div class="rk-res-in"><small>${o.tutorial?'RANKED TUTORIAL · NOT SAVED':'RANKED · ALL GRADES ENDLESS'}</small><p class="rk-res-score"><span>SCORE</span><b>${fmt(o.score)}</b></p>${o.level?`<p class="rk-res-lv">LEVEL ${fmt(o.level)} · ${esc(o.time||'')}${o.reason==='cap'?' · TIME CAP':o.reason==='quit'?' · ENDED EARLY':''}</p>`:''}
    <div class="rk-res-rank"><p class="rk-wait"><span class="rk-spin" aria-hidden="true"></span>Calculating rank…</p></div>
    <button type="button" class="rk-play rk-continue" disabled>CONTINUE <span aria-hidden="true">▶</span></button></div></div>`;
  if(o.tutorial)w.querySelector('.rk-res-win').insertAdjacentHTML('beforeend',`<img class="rk-gi-chibi rk-res-chibi" src="${esc(CHIBI())}" alt="" aria-hidden="true" decoding="async" draggable="false">`);
  document.body.appendChild(w);
  const btn=w.querySelector('.rk-continue'),box=w.querySelector('.rk-res-rank');
  const done=()=>{w.remove();o.onDone?.();};
  btn.addEventListener('click',done);
  Promise.resolve(promise).then(r=>{
   if(o.tutorial){box.innerHTML=tutorialResult();return;}
   if(!r){box.innerHTML='<p class="rk-res-change is-held">RANK NOT SAVED</p><p class="rk-res-line">The run was not ranked (offline or the save failed).</p>';return;}
   const need=r.placementGames||3,[label,kind]=CHANGE[r.change]||CHANGE.held;
   const sign=r.delta>0?'+':r.delta<0?'−':'±';
   const before=r.before,after=r.after;
   const line=pick(KURONE[r.change==='promoted'?'promoted':r.change==='placed'?'placed':r.change==='placement'?'placement':kind==='up'?'up':kind==='down'?'down':'held']);
   box.innerHTML=`<p class="rk-res-rp is-${r.delta>=0?'up':'down'}">${sign}${Math.abs(r.delta)} RP <span>${fmt(r.rp)} RP</span></p>
    <div class="rk-res-tiers">${before?.tier?`<span>${emblem(before,'m')}<b>${esc(tierName(before))}</b></span><i aria-hidden="true">➜</i>`:''}
     <span class="is-now">${emblem(after,'m')}<b>${esc(after?.tier?tierName(after):placementText({games:r.games},need))}</b></span></div>
    <p class="rk-res-change is-${kind}">${esc(label)}</p>
    <p class="rk-res-line"><img class="rk-res-kurone" src="${esc(media(STICKERS[RESULT_MOOD[r.change==='promoted'?'promoted':r.change==='placed'?'placed':r.change==='placement'?'placement':kind]||'hype'].file))}" alt="" aria-hidden="true"><span><b>Kurone:</b> ${esc(line)}</span></p>`;
  }).catch(()=>{box.innerHTML='<p class="rk-res-change is-held">RANK NOT SAVED</p>';}).finally(()=>{btn.disabled=false;btn.focus();});
 }
 // v148.44 tutorial result: what the run would have done (nothing is saved)
 function tutorialResult(){
  return `<div class="rk-res-how"><p class="is-up"><b>+ RP</b><span>Score more than your classmates' usual score (up to +35)</span></p>
    <p class="is-down"><b>− RP</b><span>Score less than their usual score (as low as −25)</span></p></div>
   <p class="rk-res-change is-held">TUTORIAL COMPLETE</p>
   <p class="rk-res-line"><span>Nothing from this run was saved. Good luck in your placements!</span></p>`;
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
 window.RPG_RANKED=Object.freeze({open,result,gradesIntro,confirm:confirmBox,markReturn:()=>{returnPending=true;},consumeReturn:()=>{const r=returnPending;returnPending=false;return r;},TIER_COLORS});
})();
