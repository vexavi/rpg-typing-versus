/* v148.41 UI sound effects, synthesized with Web Audio (no files to download).
 *   RPG_SFX.click() / back() / locked()          button presses (not used in battle)
 *   RPG_SFX.item(index, kind)                    ITEMS ACQUIRED, one per badge (pitch climbs)
 *   RPG_SFX.confirm()                            ✓ on ITEMS ACQUIRED
 *   RPG_SFX.star(index, rarity, isLast)          gacha star landing (pitch climbs; 6★ last = impact)
 *   RPG_SFX.whoosh()                             white flash before the operator card
 * Classroom-safe: soft attacks, a limiter and no harsh highs; follows the game's MUTE.
 * Button presses are picked up automatically on every page that loads this file, except the battle
 * screen (word lane, input, battle HUD). */
(function(){
 'use strict';
 const MASTER=0.5; // v148.41: louder (was 0.28 in the preview)
 let ctx=null,out=null,muted=false,noiseBuf=null;
 function ac(){
  if(muted||window.RPG_SCHOOL?.paused)return null;
  if(!ctx){
   const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
   try{ctx=new AC();window.RPG_SCHOOL?.registerContext(ctx);}catch(_){return null;}
   out=ctx.createGain();out.gain.value=MASTER;
   // gentle safety: a soft compressor + lowpass keeps peaks and fizz down on Chromebook speakers
   const comp=ctx.createDynamicsCompressor();comp.threshold.value=-20;comp.ratio.value=4;comp.attack.value=.003;comp.release.value=.15;
   const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=9000;
   out.connect(comp);comp.connect(lp);lp.connect(ctx.destination);
  }
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  return ctx;
 }
 function noise(){
  if(noiseBuf)return noiseBuf;
  const n=ctx.sampleRate*1.5|0;noiseBuf=ctx.createBuffer(1,n,ctx.sampleRate);const d=noiseBuf.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=Math.random()*2-1;return noiseBuf;
 }
 // one enveloped oscillator
 function tone(t,{freq,to=null,type='sine',gain=.2,attack=.004,decay=.25,dest=out,detune=0}){
  const o=ctx.createOscillator(),g=ctx.createGain();
  o.type=type;o.frequency.setValueAtTime(freq,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+Math.max(.02,decay*.8));o.detune.value=detune;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+attack+decay);
  o.connect(g);g.connect(dest);o.start(t);o.stop(t+attack+decay+.05);
 }
 // one enveloped noise burst through a filter
 function hiss(t,{type='bandpass',freq=3000,to=null,q=1,gain=.15,attack=.002,decay=.06}){
  const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  s.buffer=noise();f.type=type;f.frequency.setValueAtTime(freq,t);if(to)f.frequency.exponentialRampToValueAtTime(to,t+attack+decay);f.Q.value=q;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+attack+decay);
  s.connect(f);f.connect(g);g.connect(out);s.start(t,Math.random()*1.2);s.stop(t+attack+decay+.05);
 }
 const now=()=>ctx.currentTime+.005;
 const semi=(base,n)=>base*Math.pow(2,n/12);
 // major pentatonic steps: always sounds pleasant however many items/stars there are
 const PENTA=[0,2,4,7,9,12,14,16,19,21,24,26,28,31];

 // ---- buttons --------------------------------------------------------------------------------
 function click(){if(!ac())return;const t=now();
  tone(t,{freq:1500,to:950,gain:.22,attack:.002,decay:.035});
  hiss(t,{freq:3200,q:1.4,gain:.09,decay:.018});
 }
 function back(){if(!ac())return;const t=now();
  tone(t,{freq:520,to:300,gain:.26,attack:.003,decay:.06});
  hiss(t,{type:'lowpass',freq:1400,gain:.08,decay:.03});
 }
 function locked(){if(!ac())return;const t=now();
  tone(t,{freq:200,to:160,type:'triangle',gain:.14,attack:.003,decay:.05});
  hiss(t,{type:'lowpass',freq:600,gain:.05,decay:.03});
 }

 // ---- ITEMS ACQUIRED -------------------------------------------------------------------------
 // kind: 'coins' | 'pp' | 'shard4' | 'shard5' | 'shard6' | 'operator'
 function item(i=0,kind='coins'){if(!ac())return;const t=now();
  const f=semi(880,PENTA[Math.min(i,PENTA.length-1)]); // A5 and up
  if(kind==='operator'){ // fuller chord, longer ring
   [0,4,7,12].forEach((n,k)=>tone(t+k*.012,{freq:semi(f/2,n),type:k?'sine':'triangle',gain:k?.09:.12,attack:.006,decay:.9}));
   hiss(t,{freq:6000,q:.7,gain:.05,decay:.35});
   return;
  }
  tone(t,{freq:f,gain:.16,attack:.003,decay:.32});
  tone(t,{freq:f*2,gain:.05,attack:.003,decay:.18});
  hiss(t,{freq:5000,q:.8,gain:.035,decay:.05});
  if(/^shard/.test(kind)){ // sparkle: a few tiny high pings scattered after the ting
   const n=kind==='shard6'?4:kind==='shard5'?3:2;
   for(let k=0;k<n;k++)tone(t+.04+k*.035+Math.random()*.02,{freq:f*(2.5+Math.random()*1.5),gain:.035,attack:.002,decay:.12});
  }
 }
 function confirm(){if(!ac())return;const t=now();
  tone(t,{freq:784,gain:.12,attack:.003,decay:.09});
  tone(t+.06,{freq:1047,gain:.12,attack:.003,decay:.16});
 }

 // ---- gacha stars ----------------------------------------------------------------------------
 const STAR_TONE={4:{base:659,bright:.5,cut:3200},5:{base:740,bright:.85,cut:5200},6:{base:784,bright:1,cut:7000}};
 function star(i=0,rarity=4,isLast=false){if(!ac())return;const t=now();
  const c=STAR_TONE[rarity]||STAR_TONE[4],f=semi(c.base,PENTA[Math.min(i,PENTA.length-1)]);
  // "shing": metallic pair of partials + a short bright noise scrape
  tone(t,{freq:f,gain:.15,attack:.002,decay:.28});
  tone(t,{freq:f*2.76,gain:.06*c.bright,attack:.002,decay:.16});
  hiss(t,{type:'highpass',freq:c.cut,gain:.07*c.bright,decay:.07});
  if(rarity===6&&isLast){ // heavier landing + shimmer tail: you can hear the 6★ coming
   tone(t,{freq:140,to:55,gain:.32,attack:.004,decay:.45});
   hiss(t,{type:'lowpass',freq:900,to:200,gain:.14,attack:.004,decay:.4});
   for(let k=0;k<6;k++)tone(t+.08+k*.07,{freq:semi(f,12+PENTA[k%5]),gain:.04,attack:.004,decay:.5});
  }
 }
 function whoosh(){if(!ac())return;const t=now();
  hiss(t,{freq:500,to:5000,q:.9,gain:.12,attack:.12,decay:.28});
 }

 // ---- v148.43 screen transitions --------------------------------------------------------------
 // GAME START → Mode Select: rising power-up swell
 function powerUp(){if(!ac())return;const t=now();
  tone(t,{freq:220,to:880,type:'triangle',gain:.16,attack:.02,decay:.42});
  tone(t+.05,{freq:440,to:1320,gain:.07,attack:.02,decay:.38});
  hiss(t,{freq:800,to:6000,q:.7,gain:.06,attack:.15,decay:.25});
  [0,4,7].forEach((n,k)=>tone(t+.32+k*.03,{freq:semi(1047,n),gain:.05,attack:.004,decay:.35}));
 }
 // a screen sliding in / back out
 function slideIn(){if(!ac())return;const t=now();hiss(t,{freq:350,to:2600,q:1.1,gain:.13,attack:.05,decay:.17});tone(t+.16,{freq:900,gain:.05,attack:.003,decay:.06});}
 function slideOut(){if(!ac())return;const t=now();hiss(t,{freq:2400,to:330,q:1.1,gain:.11,attack:.04,decay:.17});}
 // Battle Pass panel; the one-time Protocol Pass intro boots up
 function panelOpen(){if(!ac())return;const t=now();hiss(t,{freq:1200,to:4200,q:.9,gain:.09,attack:.03,decay:.12});tone(t+.1,{freq:1320,gain:.07,attack:.002,decay:.07});}
 function boot(){if(!ac())return;const t=now();[0,5,9,12].forEach((n,k)=>tone(t+k*.075,{freq:semi(660,n),type:'square',gain:.035,attack:.002,decay:.06}));tone(t+.33,{freq:1320,gain:.08,attack:.004,decay:.4});}
 // leaving for another page (Collection, Recruitment …)
 function pageLeave(){if(!ac())return;const t=now();hiss(t,{freq:3000,to:400,q:.8,gain:.1,attack:.03,decay:.3});}
 // battle countdown: tick per number, then GO
 function tick(){if(!ac())return;const t=now();tone(t,{freq:1180,gain:.14,attack:.002,decay:.07});hiss(t,{freq:4000,q:2,gain:.03,decay:.02});}
 function go(){if(!ac())return;const t=now();[0,7,12].forEach(n=>tone(t,{freq:semi(784,n),type:n?'sine':'triangle',gain:.1,attack:.004,decay:.3}));hiss(t,{freq:5000,q:.7,gain:.05,decay:.12});}
 // next squad operator dropping in after a knockout
 function deploy(){if(!ac())return;const t=now();hiss(t,{freq:500,to:3500,q:1,gain:.12,attack:.06,decay:.16});tone(t+.2,{freq:160,to:70,gain:.26,attack:.003,decay:.16});hiss(t+.2,{type:'lowpass',freq:1200,gain:.08,decay:.05});}
 // stage clear / victory: short bright fanfare; defeat: low descending tones
 function fanfare(){if(!ac())return;const t=now();
  [0,4,7,12].forEach((n,k)=>tone(t+k*.09,{freq:semi(523,n),type:'triangle',gain:.13,attack:.004,decay:.22}));
  [0,4,7,12].forEach(n=>tone(t+.4,{freq:semi(523,n),gain:.07,attack:.01,decay:.75}));
  for(let k=0;k<4;k++)tone(t+.42+k*.06,{freq:semi(2093,PENTA[k]),gain:.025,attack:.003,decay:.3});
 }
 function defeat(){if(!ac())return;const t=now();[0,-3,-7].forEach((n,k)=>tone(t+k*.2,{freq:semi(392,n),type:'triangle',gain:.13,attack:.01,decay:k===2?.7:.3}));tone(t+.4,{freq:98,gain:.12,attack:.02,decay:.7});}
 // ranked TV: power-on thunk, static hiss (returns stop()), channel-change blip
 function crtOn(){if(!ac())return;const t=now();tone(t,{freq:90,to:45,gain:.32,attack:.003,decay:.18});hiss(t,{type:'lowpass',freq:800,gain:.12,decay:.08});tone(t+.03,{freq:15000,gain:.012,attack:.01,decay:.35});hiss(t+.12,{freq:2500,to:6000,q:.6,gain:.1,attack:.05,decay:.16});}
 function staticHiss(){
  if(!ac())return {stop(){}};
  const t=now(),src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  src.buffer=noise();src.loop=true;f.type='bandpass';f.frequency.value=3200;f.Q.value=.5;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.075,t+.08);
  src.connect(f);f.connect(g);g.connect(out);src.start(t);
  return {stop(){try{const e=ctx.currentTime;g.gain.cancelScheduledValues(e);g.gain.setValueAtTime(g.gain.value,e);g.gain.linearRampToValueAtTime(0,e+.08);src.stop(e+.1);}catch(_){}}};
 }
 function channel(){if(!ac())return;const t=now();tone(t,{freq:1600,to:900,type:'square',gain:.04,attack:.002,decay:.06});tone(t+.07,{freq:1250,gain:.08,attack:.002,decay:.09});}
 // ranked stream intro burst (rays + "LET'S GO!!!")
 function burst(){if(!ac())return;const t=now();hiss(t,{freq:400,to:5000,q:.8,gain:.14,attack:.1,decay:.3});for(let k=0;k<5;k++)tone(t+.15+k*.05,{freq:semi(1319,PENTA[k+2]),gain:.04,attack:.003,decay:.3});}
 // ranked result window opening
 function windowOpen(){if(!ac())return;const t=now();tone(t,{freq:988,gain:.09,attack:.002,decay:.06});tone(t+.07,{freq:1480,gain:.09,attack:.002,decay:.12});}

 // ---- automatic button sounds ------------------------------------------------------------------
 const BUTTONS='button,[role="button"],a.td-btn,.student-mode-card,.storySquadRosterCard';
 // the menus (#overlay) live inside #battlefield, so only the battle parts themselves are excluded
 const BATTLE='.uiRow,#answerForm,.inputBar,#wordLane,.storySquadVisual,.bossWrap';
 const inBattle=b=>!!b.closest(BATTLE)||(!!b.closest('#battlefield')&&!b.closest('#overlay'));
 const QUIET='.acq,.acq-ok,[data-sfx="off"]'; // screens that play their own sounds
 function isBack(b){const t=((b.getAttribute('aria-label')||'')+' '+b.className+' '+(b.textContent||'')).toLowerCase();
  return /(^|\W)(back|close|cancel|exit|keep playing)(\W|$)|✕|×|rk-close|bp-close|-back\b/.test(t);}
 function pressed(b){
  if(!b||inBattle(b)||b.closest(QUIET))return;
  if(b.disabled||b.getAttribute('aria-disabled')==='true'){locked();return;}
  (isBack(b)?back:click)();
 }
 document.addEventListener('pointerdown',e=>{if(e.button!==0&&e.pointerType==='mouse')return;pressed(e.target.closest?.(BUTTONS));},true);
 document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&!e.repeat){const a=document.activeElement;if(a&&a.matches?.(BUTTONS))pressed(a);}},true);

 // v149. Same compressor, mixer and mute flag as the menu. Hero accents are short.
 // A short timbre per operator. Reuse the game's volume, mute, limiter and pause clock.
 let lastS2=-1,lastEvent=-1;
 function season2(id,event,strong=false){
  if(!ac())return;
  const t=now(),impact=event==='impact';
  if(impact?(t-lastS2<.095||t-lastEvent<.145):(event!=='encore'&&t-lastEvent<.072))return;
  if(impact)lastS2=t;else lastEvent=t;
  const k=impact&&!strong?.46:.83;
  const ping=(freq,to,delay=0,decay=.15,gain=.11,type='sine')=>tone(t+delay,{freq,to,decay,gain:gain*k,type});
  const air=(freq,to,decay=.12,gain=.08)=>hiss(t,{freq,to,gain:gain*k,decay,q:1.5});
  if(['expired','ko','debt','breach'].includes(event)){ping(252,94,0,.25,.14,'triangle');air(2400,320);return}
  if(event==='heal'||event==='rescue'){ping(659,659);ping(988,988,.086,.24);return}
  switch(id){
   case 'atone':ping(172,63,0,.19,.2);ping(1180,1174,.01,.29,.062);ping(1764,1754,.03,.24,.041);break;
   case 'spite':air(1630,180,.21,.12);ping(185,46,0,.19,.18,'triangle');break;
   case 'lappi':air(540,3400,.16);ping(465,752,.02,.16,.072);ping(698,1020,.074,.19,.045);break;
   case 'atlas':ping(1380,660,0,.05);ping(975,540,.091,.055);if(event==='cancel')ping(280,1120,.07,.28,.075);break;
   case 'falcone':air(3500,1200,.09);ping(295,90,.025,.1,.14,'triangle');if(event==='fulfilled')ping(740,740,.084,.25);break;
   case 'freya':air(420,4450,.11);ping(1860,1270,.052,.13,.055);ping(620,310,.07,.1,.08);break;
   case 'strix':ping(580,880,0,.11,.076);ping(880,1174,.056,.17,.073);break;
   case 'cadence':{
    const notes=event==='encore'?[523,659,784,1047]:event==='march'?[392,523,659]:event==='lullaby'?[784,659,523]:[523,784];
    notes.forEach((f,i)=>ping(f,f,i*.066,.23,.092,'triangle'));break
   }
   case 'proxy':ping(370,494,0,.078,.109,'triangle');ping(740,988,.057,.14,.09,'triangle');break;
  }
 }
 function launch149(id){
  if(!ac())return;
  const t=now();
  hiss(t,{freq:id==='kurone'?3400:650,to:1750,gain:.073,decay:.074});
 }
 function contact149(id,lethal){
  if(!ac())return;
  const f={lupa:620,kurone:1040,nitrate:130,tavi:760,cassian:246,hound:355,heart:450}[id]||390;
  const t=now();
  tone(t,{freq:f,to:f*.48,type:'triangle',gain:.128,decay:.105});
  if(lethal)tone(t+.028,{freq:135,to:48,gain:.24,decay:.34});
 }
 // v150. Pass cues use the existing limiter, context and mute switch.
 function operatorPass(id,cue,day){
  if(!ac())return;
  const t=now(),pitch=({hound:330,lupa:440,tavi:660,nitrate:196,cassian:294,kurone:554})[id]||440;
  const ring=(dt,hz,vol=.11,len=.22)=>tone(t+dt,{freq:hz,gain:vol,decay:len});
  const tap=(hz,vol,d)=>tone(t,{freq:hz,to:hz*.45,type:'triangle',gain:vol,decay:d});
  if(cue==='coin'){ring(0,1318,.074,.18);ring(.045,1760,.065,.2);return}
  if(cue==='finish'){
   [0,7,12,16].forEach((n,k)=>ring(k*.09,semi(pitch,n),.084,.44));
   return;
  }
  if(cue==='start'){
   if(id==='tavi'){ring(0,880,.043,.48);ring(.12,1320,.035,.42)}
   else if(id==='nitrate'){
    tone(t,{freq:96,to:225+day*62,attack:.22,decay:.58+day*.22,type:'triangle',gain:.085});
    hiss(t,{freq:380,to:1420,q:2,attack:.11,gain:.06,decay:.63});
   }else if(id==='cassian'||id==='lupa')hiss(t,{freq:980,to:460,gain:.11,decay:.21});
   return;
  }
  if(cue==='step'){tap(155,.09,.069);hiss(t,{freq:1240,to:530,gain:.062,decay:.088});return}
  if(cue==='buzz'){tone(t,{freq:143,to:123,type:'triangle',gain:.13,decay:.105});ring(.006,276,.04,.09);return}
  if(cue==='wake'){ring(0,740,.08,.13);ring(.071,1109,.078,.18);return}
  if(cue!=='hit')return;
  if(id==='hound'){hiss(t,{freq:1920,to:570,gain:.13,decay:.09});ring(.042,659,.092)}
  if(id==='lupa'){tap(207,.26,.15);hiss(t,{freq:840,to:240,gain:.19,decay:.095});ring(.072,880,.06,.14)}
  if(id==='nitrate'){
   tap(134,.2,.26);hiss(t,{freq:3200,to:570,gain:.135,decay:.44});
   if(day===2)[1690,2142,2770,3120].forEach((n,k)=>ring(k*.023,n,.042,.22));
  }
  if(id==='tavi'){[0,7,12].slice(0,day+1).forEach((n,k)=>ring(k*.09,semi(784,n),.106,.48));ring(.12,1568,.037,.36)}
  if(id==='cassian'){tap(146,.24,.19);ring(.045,587,.094,.47);ring(.052,1177,.047,.36)}
  if(id==='kurone'){ring(0,988,.085,.14);ring(.072,1480,.074,.19)}
 }

 // Short Adventure transients, sharing the UI mixer and mute state.
 function adventure(kind,i=0){
  if(!ac())return;
  const t=now();
  const ping=(offset,freq,gain,decay,to)=>tone(t+offset,{freq,gain,decay,to,attack:.003});
  const air=(offset,freq,to,gain,attack,decay,q=.9)=>hiss(t+offset,{freq,to,gain,attack,decay,q});
  if(kind==='arm'){
   air(0,450,2800,.117,.08,.19);ping(.115,188,.18,.32,66);
  }else if(kind==='scan'){
   air(0,6700,2550,.16,.003,.075);air(.04,430,2650,.145,.20,.47,1.6);
   ping(.012,1770,.077,.128,722);ping(.06,139,.18,.48,47);
   for(let n=0;n<6;n++)ping(.11+n*.031,820+n*151,.027,.055);
  }else if(kind==='link'){
   ping(0,86,.23,.52,40);ping(.03,523,.075,.34);ping(.07,1046,.052,.5);
   air(0,3200,380,.16,.012,.51);
  }else if(kind==='pulse'){
   air(0,3450,2480,.065,.001,.052,1.4);
   ping(.004,semi(880,3-i),.074,.124);
  }else if(kind==='lock'){
   air(0,260,3760,.14,.16,.16);air(.2,2700,440,.17,.008,.24);
   ping(.185,183,.28,.36,46);ping(.208,660,.075,.25);ping(.24,1320,.046,.31);
  }else if(kind==='report'){
   ping(0,146,.27,.48,45);air(0,590,1890,.15,.04,.36);
   ping(.085,392,.08,.51);ping(.108,587,.075,.59);
   air(.22,770,5300,.078,.15,.45,2.2);ping(.35,1175,.045,.66);
  }else if(kind==='tile'){
   const f=semi(784,[0,4,7][i%3]);
   air(0,4800,2200,.082,.003,.077);
   ping(.004,f,.073,.205);ping(.01,f*2.003,.027,.32);
   if(i===2)ping(.081,1568,.047,.59);
  }
 }

 // Fire from the animation events. A suspended context must never queue the
 // intro to be played over Pip when the student presses the first key.
 function tutorial(beat,lesson=false){
  if(!ac()||ctx.state!=='running')return;
  const t=now(),base=lesson?147:123;
  switch(beat){
   case 'open':
    tone(t,{freq:1000,to:620,gain:.064,decay:.067});
    hiss(t,{freq:470,to:2650,gain:.1,attack:.084,decay:.17});
    break;
   case 'read':
    tone(t,{freq:base*1.6,to:62,gain:.29,decay:.32});
    tone(t+.023,{freq:base,to:base*.86,type:'triangle',gain:.105,decay:.43});
    hiss(t,{type:'lowpass',freq:1250,to:370,gain:.23,decay:.26});
    // A short, uneven rattle tails off under the stationary name.
    [0,.035,.083,.142,.211,.295].forEach((dt,i)=>{
     const gain=.088-i*.011;
     hiss(t+dt,{freq:3750-i*320,q:1.9,gain,decay:.046});
     tone(t+dt,{freq:base*(7-i*.6),type:'triangle',gain:gain*.65,decay:.038});
    });
    break;
   case 'seal':
    hiss(t,{freq:1250,to:4100,gain:.12,attack:.079,decay:.13});
    tone(t+.071,{freq:base*5,gain:.09,decay:.25});
    tone(t+.092,{freq:base*10,gain:.056,decay:.22});
    break;
   case 'close':
    hiss(t,{freq:3850,to:350,gain:.105,attack:.15,decay:.19});
    tone(t+.103,{freq:base*2,to:91,gain:.12,decay:.275});
    hiss(t+.319,{freq:1300,to:530,gain:.096,decay:.08});
    tone(t+.327,{freq:base*3,to:base*2,type:'triangle',gain:.065,decay:.07});
    break;
  }
 }
 window.RPG_SFX=Object.freeze({season2,tutorial,adventure,operatorPass,launch149,contact149,click,back,locked,item,confirm,star,whoosh,
  powerUp,slideIn,slideOut,panelOpen,boot,pageLeave,tick,go,deploy,fanfare,defeat,crtOn,staticHiss,channel,burst,windowOpen,
  setMuted:v=>{muted=!!v;},isMuted:()=>muted,unlock:()=>{ac();}});
})();
