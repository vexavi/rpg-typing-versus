/* v148.71 Ranked = GHOST DUELS (All Grades Challenge).
 * A ghost is a recorded Ranked duel of a classmate: when each word was typed (or missed), which
 * 2 operators they used, and when their 1st operator went down. In a duel the ghost is the boss:
 *   – 5- and 10-word streaks and long words SEND words into the ghost's BACKLOG bar (your squad's
 *     PP sends one every few seconds too); fill it to KO the ghost;
 *   – the ghost's recorded typing DRAINS its backlog (5- and 10-word streaks, long words);
 *   – the ghost attacks with its operators' passives, at the moments its owner triggered them,
 *     paid from a PP budget (≈20 per minute) and scaled to YOUR typing speed;
 *   – from 1:30 the FINAL PHASE ramps up (sends ×2 by 2:00, the ghost drains less);
 *   – your 2 operators going down = you lose; the ghost still standing at 3:00 = you lose.
 * Balance (v148.89 both-sides re-fit with the stronger ramp, same-skill duels at 0.45 / 0.7 / 1.1
 * answers per second): playing any operator you win about 52–71 %, a classmate's ghost wins about
 * 30–45 % whatever operators it has; a training ghost at your pace wins about 20–30 %. A 👻 word you
 * clear only protects you: it sends nothing and doesn't charge your operator's passive. Prices live
 * in GHOST[*].M (higher = its moves cost more PP, so they happen less) and LIVE[*]. Real classroom
 * results will move them: change the numbers here.
 * This file is pure logic + the in-battle panel; adventure_engine.js runs the actions. */
(function(root){
 'use strict';
 const D=Object.freeze({
  durSec:180,finalFrom:90,finalFull:120,
  // v148.75 softer ghosts (playtest: "way too strong"): less PP for attacks, fewer ghost words on
  // your field at once, longer marks, and the ghost clears its pile gradually (never a mass clear).
  cap:12,attackCap:4,bucketMax:10,budgetPerMin:14,yourBudgetPerMin:20,startBucket:5,markExtra:1,
  blockShare:0.2,      // a ghost blocks at most 20 % of what you send each minute (at least 3 base)
  // each word the ghost types clears drainPerWord of its pile (+drain10 on a 10-word streak),
  // never more than drainMax in one go, whatever buffs it has
  // v148.89 0.85 → 0.88 with the stronger ramp (more words for you = more sends: keeps ghosts at ≈ today's strength)
  drainPerWord:0.88,drain10:1,drainMax:1.5,
  // v148.75 words you sent HARDEN after hardenSec on its pile: hard blocks can't be cleared (real damage)
  hardenSec:5,capPace:-0.25,
  lifeShare:0.55, // v148.76 the ghost has 2 lives like your squad: each operator gets this share of its HP
  // capPace: a faster ghost has a slightly smaller pile (fair at every speed)
  finalSend:0.1,finalDrain:0.04, // full final phase: your sends ×(1+finalSend), its clearing ×(1−finalDrain)
  markHold:2.5,        // while a ghost mark is on your field your sends wait (max 2.5 s)
  // v148.89 stronger ramp: words appear at the ghost's pace × 0.55 → 1.05 over 3:00 (was 0.5 → 0.85) and fall
  // +10 % every 30 s (was +7 %). Moderate on purpose: the strong ramp (0.6 → 1.25) left slow typists at 47 %.
  spawnFrom:0.55,spawnTo:1.05,minSpawnMs:620,maxSpawnMs:2800,levelSec:30,fallStep:0.10,
  comebackFill:0.7,comebackMult:1.25, // your field 70 %+ full: sends ×1.25
  startRating:1000,eloK:32,minDelta:-25,maxDelta:35,
  botPacePer100:0.05,
  tutorialSec:45,tutorialCap:8,tutorialKoFrom:16, // the tutorial ghost cannot fall before its demo attack
  adjMin:0.7,adjMax:1.8,adjStep:0.15,adjFast:4, // v148.79 matchmaking: each training duel nudges the next ghost (up to ±16 %, ±27 % in your first 4) toward a close fight
  botSpeedMul:1.2,botSpeedSlope:0.35, // v148.81 training ghost answers/s = your typing speed × (1.2 at 0.7 answers/s, more for fast typists, 1.05–1.6)
  botPaceMul:1.3, // a training ghost types at your duel pace ×1.3 minus its thinking pauses (≈ your speed)
  maxEvents:1000,
  // v158.1 slow classmate ghosts were too easy to KO: a classmate's ghost slower than paceFloor (95 %) × your duel pace
  // replays its recording faster (up to paceCatchMax×) so it types at about that pace. Training ghosts are already
  // built from your pace. Matchmaking (online-spark.js) also skips classmates under 0.75× your pace.
  paceFloor:0.95,paceCatchMax:1.35
 });
 // ---- ghost side: one entry per operator (game ids). M = price multiplier for its PP costs.
 const GHOST=Object.freeze({
  ember:{name:'Ember',M:0.58,move:'Pawn strike',text:'Sends a word when its PP is full.'},
  mc:{name:'Recruit',M:0.58,move:'Basic attacks',text:'Sends a word at you whenever its PP is full.'},
  alden:{name:'Alden',M:0.79,move:'Second Wind',text:'Once a duel, at 60 % full: removes 2 unlocked words and clears twice as fast for 5 s.'},
  livia:{name:'Livia',M:1.15,move:'Gentle Pace',text:'Blocks 1 of your words every 20 s and clears a little faster.'},
  elise:{name:'Elise',M:0.72,move:'Quick Recovery',text:'When you send 3 words within 1 s it clears 50 % faster for 3 s (20 s cooldown).'},
  vern:{name:'Vern',M:0.85,move:'Toughness',text:'15 % more HP.'},
  kade:{name:'Kade',M:0.62,move:'Trickster',text:'Blocks the first word you send each minute.'},
  nora:{name:'Nora',M:0.47,move:'Shadow Hold',text:'Every 6 words: your words fall 30 % faster for 2 s.'},
  mira:{name:'Mira',M:0.61,move:'Breathing Room',text:'Every 7 words: holds your sends for 2 s; the last held word is cancelled.'},
  vex:{name:'Vex',M:0.61,move:'Endurance',text:'Once a minute (after 8 words): removes 2 unlocked words from its pile.'},
  aveline:{name:'Aveline',M:0.62,move:'Weak Point',text:'Every 6 words: sends 2 words at you.'},
  isolde:{name:'Isolde',M:0.35,move:'Frozen Domain',text:'6-word streak: freezes your sends for 2.5 s; 1 in 3 frozen words shatters.'},
  shield:{name:'Mara',M:1.8,move:'Shield Advance',text:'10 % more HP. Once a minute: removes 1 unlocked word and sends 2 words at you.'},
  hexaxe:{name:'Nyx',M:0.3,move:'Chain Cleave',text:'Every 6 words: fogs your words for 4 s.'},
  crossbow:{name:'Fletcher',M:0.33,move:'Show-Off',text:'5-word streak: 🎯 marks a word (4 s). Miss it: 2 words at you. At 75 % full: 3 s immune, then a word every 5 s.'},
  anodyne:{name:'Anodyne',M:1.05,move:'Experimental Medicine',text:'Every 6 words: removes 1 unlocked word, or halves your sends for 4 s.'},
  seraphine:{name:'Seraphine',M:0.27,move:'Phantom Execution',text:'Every 5 words: 🎯 marks a word (3.5 s). Miss it: 2 words at you.'},
  tavi:{name:'Tavi',M:0.4,move:'Foxfire Rewind',text:'6-word streak: hides your words for 1.6 s.'},
  lupa:{name:'Lupa',M:0.34,move:'Moonlit Ambush',text:'6-word streak: 🎯 marks 3 words (5.5 s). Each one missed costs you 1 HP.'},
  nitrate:{name:'Nitrate',M:1.15,move:'Wrath',text:'Charges every 4–6 s and blocks about 1 in 8 of your sends while charged. Full charge: 3 words at you.'},
  hound:{name:'Hound',M:0.25,move:'Blood Hunt',text:'4-word streak: a chain of up to 4 🎯 marks (5 s, then 3.5 s). Miss one: 1 HP and the hunt ends.'},
  cassian:{name:'Cassian',M:0.71,move:'Decree',text:'Every 6 words: 3 words at you (6 s cooldown). 4 sends within 2 s: immune for 3 s.'},
  heart:{name:'Heart',M:1.22,move:'Omertà / Made Men',text:'Every 20 s: removes 1 unlocked word. Bodyguards block 1 of your words a minute. Once per life at 60 % full: immune for 4 s.'},
  kurone:{name:'Kurone',M:0.25,move:'Live Chat',text:'Viewers grow with its words; more viewers = more attacks. At 30+ viewers your sends hit DOUBLE (max 2 extra a minute).'},
  // v192 Season 2 operators
 });
 const OP_IDS=Object.keys(GHOST);
 const future=new Set(['falcone','freya','proxy','strix','lappi','spite','atlas','atone','cadence','yvonne']);
 const allowed=id=>root.RPG_SEASON?.usable?.(id)??(!root.document||!future.has(id));
 const released=id=>allowed(id)&&(root.RPG_SEASON?.pullable?.(id)??true);
 // ---- your side: price of passive bonus sends (lm) and a PP tax for always-on passives.
 // ---- your side (v148.89 both-sides re-fit): lm = PP price of each send while that operator is out
 // (default 1.3), tax = PP per minute an always-on passive costs, cap = most words ONE typed word can
 // send from a passive. Sends that land together beat steady ones (the ghost can't clear them before they
 // harden), so burst passives pay more; defence barely decides duels, so Mara and Heart lost their tax.
 const LIVE=Object.freeze({shield:{tax:0.5},heart:{tax:0},aveline:{lm:1.85},lupa:{lm:1.4},hound:{lm:1.9},
  nitrate:{lm:2.1,cap:4},crossbow:{lm:1.45},kurone:{lm:1.5},anodyne:{lm:1.25},isolde:{lm:1.2},
  // v192 Season 2: burst damage passives pay more per send, defensive ones keep the default
  spite:{lm:1.7},lappi:{lm:1.6},falcone:{lm:1.5},atone:{lm:1.5},proxy:{lm:1.4},strix:{tax:0.3},cadence:{tax:0.2}});
 const lmOf=id=>LIVE[id]?.lm||1.3;
 const opName=id=>GHOST[id]?.name||'Operator';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const int=v=>Math.trunc(Number(v)||0);
 function rng(seed){let s=(int(seed)||1)>>>0;return()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=(t+Math.imul(t^t>>>7,61|t))^t;return((t^t>>>14)>>>0)/4294967296;};}
 const hash=str=>{let h=2166136261;for(const c of String(str))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};

 // ---- recording: one int per typed answer = tenths*4 + ok + 2*long
 const enc=(t,ok,long)=>Math.round(clamp(t,0,600)*10)*4+(ok?1:0)+(long?2:0);
 const dec=v=>({t:Math.floor(int(v)/4)/10,ok:!!(int(v)&1),long:!!(int(v)&2)});
 // A recording can contain a legacy username. Only a numeric place may label a real rival.
 const opponentLabel=g=>g?.bot?'Training Ghost':Number.isSafeInteger(g?.position)&&g.position>0?'#'+g.position:'—';
 function cleanGhost(g){
  if(!g||typeof g!=='object')return null;
  const w=Array.isArray(g.w)?g.w.filter(v=>Number.isInteger(v)&&v>=0).slice(0,D.maxEvents).sort((a,b)=>a-b):[];
  const ops=(Array.isArray(g.ops)?g.ops:[]).map(String).filter(id=>GHOST[id]&&allowed(id)).slice(0,2); // v191
  while(ops.length<2)ops.push(ops[0]==='mc'?'alden':'mc');
  return {id:String(g.id||g.public_id||''),name:opponentLabel(g),position:!g.bot&&Number.isSafeInteger(g.position)&&g.position>0?g.position:null,rating:g.rating!=null&&Number.isFinite(+g.rating)?int(g.rating):D.startRating,ops,w,
   swap:Number.isInteger(g.swap)&&g.swap>=0?g.swap/10:null,dur:clamp(int(g.dur)||0,0,600),bot:!!g.bot};
 }
 /** A built-in ghost for a rating (nobody close enough yet, or the tutorial). */
 function botGhost(rating=D.startRating,seed=Date.now(),o={}){
  // v148.75 pace: your own measured duel pace when known (o.pace, words per second), else a
  // gentle curve (1000 rating ≈ 0.45 words/s). Bots also stop to think now and then, like students.
  // v148.77 climbing makes them harder: +5 % pace per 100 rating above 1000 (−5 % below, 0.75×–1.5×)
  const climb=clamp(1+(int(rating)-D.startRating)/100*D.botPacePer100,0.75,1.5);
  const adj=o.adj>0?clamp(o.adj,D.adjMin,D.adjMax):1; // v148.79 matchmaking: how your last training duels went
  const R=rng(seed),adaptive=o.pace>0?clamp(o.pace*(o.paceMul||D.botPaceMul)*climb*adj,0.2,2.4):clamp((0.3+(int(rating)-700)/600*0.3)*adj,0.22,1.2);
  // Adjust answer spacing after the normal calibration. Explicit tutorial
  // rates, thinking pauses and accuracy stay independent of ranked form.
  const r=o.rate||adaptive*clamp(Number(o.trainingScale)||1,0.9,1.2),
   acc=o.acc||clamp(0.84+((o.rate||adaptive)-0.4)*0.08,0.8,0.94);
  const w=[];let t=1.5+R(),next=6+R()*8;
  while(t<D.durSec&&w.length<D.maxEvents){w.push(enc(t,R()<acc,R()<0.14));t+=(0.55+R()*0.9)/r;
   if(--next<=0){t+=0.8+R()*2.2;next=6+R()*8;}} // a pause every 6–14 answers
  const pool=OP_IDS.filter(id=>id!=='ember'&&id!=='mc'&&released(id)); // v191 no Season 2 operator before Season 2
  const a=o.ops?.[0]||pool[Math.floor(R()*pool.length)];let b=o.ops?.[1]||pool[Math.floor(R()*pool.length)];if(b===a)b=pool[(pool.indexOf(a)+7)%pool.length];
  return cleanGhost({id:'bot',name:o.name||`Training Ghost · ${opName(a)}`,rating:int(rating),ops:[a,b],w,swap:-1,dur:D.durSec,bot:true});
 }
 /** v148.75 your duel pace (correct answers per second) from a recording; remembered per card. */
 function paceOf(rec){const ok=(rec?.w||[]).filter(v=>v&1).length,dur=Math.max(20,Number(rec?.dur)||0);return ok>=8?ok/dur:0;}
 const PACE_KEY=card=>`rpgDuelPace:${card||'guest'}`;
 function myPace(card){try{const v=Number(localStorage.getItem(PACE_KEY(card)));return v>0&&v<5?v:0;}catch(_){return 0;}}
 function rememberPace(card,rec){const p=paceOf(rec);if(!p)return 0;const old=myPace(card),v=old?old*0.6+p*0.4:p;try{localStorage.setItem(PACE_KEY(card),v.toFixed(3));}catch(_){}return v;}
 // ---- v148.79 matchmaking: your duel pattern (pace, accuracy, how close your training duels were) ----
 /** Accuracy of a recording (correct / all answers), 0 when too short. */
 function accOf(rec){const w=rec?.w||[];return w.length>=10?w.filter(v=>v&1).length/w.length:0;}
 /** How one-sided a finished duel was, from your side: +1 = you crushed it (too easy), −1 = you were
  *  crushed (too hard), around 0 = a close fight. r: {won, how, t, hp (your HP 0–1), down, fill (ghost)} */
 function closeness(r={}){
  const t=Number(r.t)||0,hp=clamp(Number(r.hp??0.5),0,1);
  if(r.won)return clamp(0.15+0.45*hp+0.4*clamp((150-t)/60,0,1),0,1);   // fast win with HP left → too easy
  if(r.how==='duel-time'){const pressed=(int(r.down)>=1?0.5:0)+0.5*clamp(Number(r.fill)||0,0,1);return -clamp(0.7-0.45*pressed,0.25,0.7);} // time ran out: how far you got
  return -clamp(0.55+0.45*clamp((120-t)/90,0,1),0.55,1);                  // knocked out: earlier = harder
 }
 const FORM_KEY=card=>`rpgDuelForm:${card||'guest'}`;
 /** {adj, acc, n, last:[+1/−1 …]} — adj scales the next training ghost's pace (0.75–1.3). */
 function myForm(card){let f=null;try{f=JSON.parse(localStorage.getItem(FORM_KEY(card))||'null');}catch(_){f=null;}
  f=f&&typeof f==='object'?f:{};return {adj:clamp(Number(f.adj)||1,D.adjMin,D.adjMax),acc:clamp(Number(f.acc)||0,0,1),n:int(f.n),last:Array.isArray(f.last)?f.last.slice(-5).map(x=>x>0?1:-1):[]};}
 /** After every duel: pace and accuracy always; the difficulty only after training ghosts (classmates
  *  are real recordings, nothing to tune). Returns the new form. */
 function rememberDuel(card,rec,r={}){
  if(r.tutorial)return myForm(card);
  rememberPace(card,rec);
  // v148.81 typing speed from this duel's keystrokes, smoothed into the placement / earlier duels
  const d=speedOf(r.meter);if(d){const o=mySpeed(card),k=o?0.35:1,mix=(a,b)=>o?a*(1-k)+b*k:b;
   saveSpeed(card,{aps:mix(o?.aps,d.aps),wpm:mix(o?.wpm,d.wpm),acc:mix(o?.acc,d.acc),src:'duel',n:(o?.n||0)+1});}
  const f=myForm(card),a=accOf(rec);if(a)f.acc=f.acc?f.acc*0.6+a*0.4:a;
  if(r.bot&&r.how!=='quit'){const c=closeness(r);f.adj=clamp(f.adj*Math.exp(D.adjStep*(f.n<D.adjFast?1.6:1)*c),D.adjMin,D.adjMax);f.n++;f.last=[...f.last,r.won?1:-1].slice(-5);}
  try{localStorage.setItem(FORM_KEY(card),JSON.stringify({adj:+f.adj.toFixed(3),acc:+f.acc.toFixed(3),n:f.n,last:f.last}));}catch(_){}
  return f;
 }
 // ---- v148.81 real typing speed (hidden from students) ----
 // Duel pace (words cleared / minute) is capped by how fast words fall, so it can't show how fast you
 // type. Speed = answers per second *while you are typing*: the placement check (words come one after
 // another, no waiting) sets it, then every duel measures it from your keystrokes and smooths it in.
 const SPEED_KEY=card=>`rpgDuelSpeed:${card||'guest'}`;
 /** {aps (answers/s while typing), wpm (5 letters = 1 word), acc, src, n} or null before the placement check. */
 function mySpeed(card){let v=null;try{v=JSON.parse(localStorage.getItem(SPEED_KEY(card))||'null');}catch(_){v=null;}
  return v&&Number(v.aps)>0?{aps:clamp(Number(v.aps),0.1,4),wpm:Math.round(Number(v.wpm)||0),acc:clamp(Number(v.acc)||0,0,1),src:String(v.src||''),n:int(v.n)}:null;}
 /** Turns a sample {n answers right, miss, chars typed (incl. Enter), sec} into a speed, or null if too few. */
 function speedOf(m,minN=8){const n=int(m?.n),t=Number(m?.sec)||0;if(n<minN||t<=0)return null;
  return {aps:n/t,wpm:(Number(m.chars)||0)/5/(t/60),acc:n/Math.max(1,n+int(m.miss))};}
 function saveSpeed(card,v){try{localStorage.setItem(SPEED_KEY(card),JSON.stringify({aps:+v.aps.toFixed(3),wpm:Math.round(v.wpm),acc:+v.acc.toFixed(3),src:v.src,n:v.n}));}catch(_){}return mySpeed(card);}
 /** Placement check result. It replaces any older speed and resets the form, so matchmaking starts even. */
 function rememberPlacement(card,m){const v=speedOf(m,5);if(!v)return null;
  try{localStorage.removeItem(FORM_KEY(card));}catch(_){}
  return saveSpeed(card,{...v,src:'placement',n:1});}
 /** One duel's keystroke meter. key(now) on the first keystroke of a word; submit(ok,chars,now,waiting)
  *  on Enter (waiting = words were still on the field). Each right answer counts from the first keystroke,
  *  plus the time it took you to start typing it (up to 1 s; 0.5 s when you had to wait for a word). */
 function createMeter(){let first=null,prev=null,prevWaiting=false;const m={n:0,miss:0,chars:0,sec:0};
  return {key(now){if(first==null)first=now;},
   submit(ok,chars,now,waiting){
    if(first!=null){const react=prev!=null&&prevWaiting?clamp((first-prev)/1000,0.15,1):0.5,sec=(now-first)/1000+react;
     if(ok&&sec>0.2&&sec<12){m.n++;m.chars+=int(chars)+1;m.sec+=sec;}else if(!ok)m.miss++;}
    first=null;prev=now;prevWaiting=!!waiting;},
   result(){return {...m};}};}
 /** The training ghost matchmaking builds for you: your typing speed (or, before any, your duel pace)
  *  × your form, your accuracy. */
 function matchBot(rating,card,seed=Date.now(),trainingScale=1){
  const sp=mySpeed(card),pace=myPace(card),f=myForm(card),a=sp?.acc||f.acc,acc=a?clamp(a+0.02,0.8,0.95):0;
  const tuning=sp?{pace:sp.aps,paceMul:clamp(D.botSpeedMul+D.botSpeedSlope*(sp.aps-0.7),1.05,1.6)}:{pace};
  const g=botGhost(rating,seed,{...tuning,trainingScale,adj:f.adj,...(acc?{acc}:{})});
  g.tuned={speed:sp?.aps||0,pace,acc:a,adj:f.adj,n:f.n,last:f.last};return g;
 }
 /** Base Elo. The Ranked lobby and saved results use ranked-core.quoteDuel for personal adjustments. */
 function elo(mine,theirs,won,bot=false,trainingWins=0){
  const e=1/(1+Math.pow(10,(int(theirs)-int(mine))/400));
  let d=clamp(Math.round(D.eloK*((won?1:0)-e)),D.minDelta,D.maxDelta);
  if(!bot)return int(theirs)<int(mine)?Math.min(d,won?15:-17):d;
  // Standalone fallback only. Normal VS and saves use ranked-core.
  return (won?1:-1)*(trainingWins<3?4:trainingWins<6?3:trainingWins<10?2:1);
 }

 // ---- the duel runtime ----------------------------------------------------------------------
 /* cfg: {ghost, tutorial, seed, myOps:[id,id]}. The engine calls:
  *   tick(t,ctx) every playing frame → array of actions to carry out
  *   word(t,{long,bonus,fieldFrac}) / miss(t) / swap(t) / markHit(key) / setLive(opId)
  *   view() for the panel, recording() for your ghost. */
 function createDuel(cfg={}){
  const g=cleanGhost(cfg.ghost)||botGhost(D.startRating,cfg.seed||1);
  const tut=!!cfg.tutorial,R=rng(cfg.seed||hash(g.id+g.w.length));
  const ev=g.w.map(dec);
  const rec=[];let recSwap=-1;
  let gRate=(()=>{const ok=ev.filter(e=>e.ok).length,dur=Math.max(20,g.dur||(ev.length?ev[ev.length-1].t:0));return ok?clamp(ok/dur,0.3,3):0.6;})();
  const myPaceNow=Number(cfg.myPace)>0&&Number(cfg.myPace)<5?Number(cfg.myPace):0;
  const catchUp=!g.bot&&!tut&&myPaceNow&&gRate<D.paceFloor*myPaceNow?clamp(D.paceFloor*myPaceNow/gRate,1,D.paceCatchMax):1;
  if(catchUp>1){for(const e of ev)e.t/=catchUp;gRate*=catchUp;}
  const gAccR=ev.length?clamp(ev.filter(e=>e.ok).length/ev.length,0.6,1):0.9;
  const TU=cfg.tune||{};
  const gLong=ev.length?ev.filter(e=>e.long).length/ev.length:0.14;
  const endAt=ev.length?ev[ev.length-1].t:0;
  let synthT=Math.max(endAt,0)+1/gRate;
  const out=[];let T=0,last=0,ei=0,finished=null;
  // ghost
  const capMul=(tut?D.tutorialCap/D.cap:1);
  let back=0,hard=0,softSum=0;const softQ=[];let gStreak=0,gWords=0,bucket=D.startBucket,immune=0,frozen=0,hold=0,held=0,markActive=0;
  const drainMul=[];let anod=0;
  const st={alden:false,elise:0,kadeMin:-1,vexMin:-1,liviaT:-99,mr:0,mrMin:-1,maraT:0,adren:false,adrenT:0,nitr:0,nitrT:4+R()*2,
   omerta:false,mmMin:-1,mm:0,escortT:6,kur:0,kTimer:0,kx:0,kxMin:-1,rage:false,lastSends:[],cassCd:0,hunt:null,trend:0};
  // you
  let streak=0,pBucket=D.startBucket,sfrac=0,dfrac=0,liveOp=cfg.myOps?.[0]||'mc',sentMin=0,blockedMin=0,minute=0,attackOnField=0,sends=0,blocked=0;
  const recent=[];let mySerial=0;
  const marks=new Map();
  // stats for the result window
  const stats={sent:0,sentBasic:0,blocked:0,attacks:0,marksHit:0,marksMissed:0,ghostCleared:0};
  let note='',noteAt=-9;
  let gCount=0,gLastT=0,gLastOk=true; // v148.73 what the ghost's typing box shows
  const say=(text)=>{note=text;noteAt=T;};
  // v148.76 its 1st operator fights until you KO it, then the 2nd takes over with a fresh pile (like your squad)
  let down=0,koAt=-9;
  const opNow=()=>g.ops[Math.min(down,1)];
  const paceScale=tut?1:Math.pow(clamp(gRate/0.6,0.6,1.8),TU.capPace??D.capPace);
  const cap=()=>D.cap*capMul*paceScale*(tut?1:(TU.life??D.lifeShare))*(opNow()==='vern'?1.15:opNow()==='shield'?1.1:opNow()==='proxy'?0.33:1); // v192 Proxy: 3 HP
  // the pile: soft words (the ghost can still clear them, newest first) on top of hardened ones
  const addPile=v=>{if(v<=0)return;softQ.push({t:T,v});softSum+=v;back=hard+softSum;};
  const clearSoft=n=>{let left=n;while(left>1e-9&&softQ.length){const e=softQ[softQ.length-1],k=Math.min(e.v,left);e.v-=k;left-=k;softSum-=k;if(e.v<=1e-9)softQ.pop();}softSum=Math.max(0,softSum);back=hard+softSum;return n-left;};
  const M=()=>(TU.M??GHOST[opNow()]?.M??0.7);
  const fin=()=>T<D.finalFrom?0:Math.min(1,(T-D.finalFrom)/(D.finalFull-D.finalFrom));
  const K=()=>{const win=recent.filter(x=>T-x<30).length,span=Math.min(30,Math.max(8,T));return T<8?1:clamp(win/span/0.95,0.6,1.8);};
  const pay=c=>{c*=M();if(bucket>=c){bucket-=c;return true;}return false;};
  const lm=()=>lmOf(liveOp);
  const pPay=c=>{c*=lm();if(pBucket>=c){pBucket-=c;return true;}return false;};
  const canBlock=()=>blockedMin<D.blockShare*Math.max(3,sentMin);
  // attacks on you (cfg.neutral: Heart's Omertà nullifies enemy effects)
  let neutral=false;
  const dropRaw=(n,why)=>{if(neutral||tut&&T<12)return;dfrac+=n*K()*(1+0.5*fin());n=Math.floor(dfrac);dfrac-=n;
   const room=Math.max(0,D.attackCap-attackOnField);n=Math.min(n,room);if(n<=0)return;attackOnField+=n;stats.attacks+=n;out.push({type:'drop',n,op:opNow(),why});};
  const dropPaid=(n,why)=>{if(pay(n))dropRaw(n,why);};
  const effect=(type,sec,extra={})=>{if(neutral)return;out.push({type,sec,op:opNow(),...extra});};
  const mark=(n,sec,kind,fail,ok)=>{
   if(neutral)return;sec+=D.markExtra;markActive=Math.max(markActive,Math.min(sec,D.markHold));
   for(let i=0;i<n;i++){const key=`m${++mySerial}`;marks.set(key,{key,until:T+sec,kind,fail,ok});out.push({type:'mark',key,sec,op:opNow(),kind});}
  };
  // a word you sent arrives at the ghost
  const send=(n,why='type')=>{
   sfrac+=n*(1+(TU.fs??D.finalSend)*fin());n=Math.floor(sfrac);sfrac-=n;
   for(let i=0;i<n;i++){
    sends++;sentMin++;stats.sent++;if(why==='basic')stats.sentBasic++;st.lastSends.push(T);
    const op=opNow();
    if(markActive>0){held++;continue;}
    if(immune>0&&canBlock()){blocked++;blockedMin++;stats.blocked++;continue;}
    if(op==='kade'&&Math.floor(T/60)!==st.kadeMin&&canBlock()&&pay(1)){st.kadeMin=Math.floor(T/60);blocked++;blockedMin++;stats.blocked++;say('KADE · TRICKSTER blocked a word');continue;}
    if(op==='nitrate'&&st.nitr>0&&R()<0.12&&canBlock()&&pay(1)){blocked++;blockedMin++;stats.blocked++;continue;}
    if(op==='livia'&&T-st.liviaT>=20&&canBlock()&&pay(1)){st.liviaT=T;blocked++;blockedMin++;stats.blocked++;say('LIVIA · blocked a word');continue;}
    if(op==='heart'&&R()<0.15&&canBlock()){if(Math.floor(T/60)!==st.mmMin){st.mmMin=Math.floor(T/60);st.mm=0;}if(st.mm<1&&pay(1)){st.mm++;blockedMin++;stats.blocked++;say('HEART · MADE MEN blocked a word');continue;}}
    if(frozen>0||hold>0){held++;continue;}
    let v=1;
    if(op==='kurone'&&st.kur>=30){if(Math.floor(T/60)!==st.kxMin){st.kxMin=Math.floor(T/60);st.kx=0;}if(st.kx<2){v=2;st.kx++;}st.kur=Math.max(0,st.kur-3);}
    if(op==='anodyne'&&anod>0)v=0.5;
    addPile(v);
   }
  };
  // the ghost typed a word (recorded)
  const ghostWord=e=>{
   gCount++;gLastT=e.t;gLastOk=!!e.ok;
   const op=opNow();
   if(!e.ok){gStreak=0;if(op==='kurone')st.kur=st.kur>30?Math.floor(st.kur/2):Math.max(0,st.kur-5);return;}
   gWords++;gStreak++;if(op==='kurone')st.kur++;
   const gs=(TU.dw??D.drainPerWord)+(gStreak%10===0?D.drain10:0);
   {const dm=drainMul.reduce((m,x)=>m*x.v,1),d=Math.min(D.drainMax,gs*(1-(TU.fd??D.finalDrain)*fin())*dm*(op==='livia'?1.05:1)*(tut?0.3:1));stats.ghostCleared+=clearSoft(d);}
   if(tut)return;
   const every=n=>gWords%n===0,streakAt=n=>gStreak>0&&gStreak%n===0;
   switch(op){
    case 'nora':if(every(6)&&pay(1)){effect('haste',2,{mult:1.3});say('NORA · SHADOW HOLD · words fall faster');}break;
    case 'mira':if(every(7)&&pay(2)){hold=2;say('MIRA · BREATHING ROOM · your sends are held');}break;
    case 'vex':if(gWords>=8&&Math.floor(T/60)!==st.vexMin&&pay(2)){st.vexMin=Math.floor(T/60);clearSoft(2);say('VEX · ENDURANCE · −2 backlog');}break;
    case 'aveline':if(every(6)&&pay(2)){dropRaw(2,'aveline');say('AVELINE · WEAK POINT · 2 words at you');}break;
    case 'isolde':if(streakAt(6)&&pay(3)){frozen=2.5;say('ISOLDE · FROZEN DOMAIN · your sends freeze');}break;
    case 'hexaxe':if(every(6)&&pay(3)){effect('fog',4);say('NYX · CHAIN CLEAVE · fog');}break;
    case 'crossbow':if(streakAt(5)&&pay(2)){mark(1,3,'crossbow',()=>dropRaw(2,'crossbow'));say('FLETCHER · SHOW-OFF · type the marked word!');}break;
    case 'anodyne':if(every(6)&&pay(2)){if(R()<0.5){clearSoft(1);say('ANODYNE · SERUM · −1 backlog');}else{anod=4;say('ANODYNE · SUPPRESSION · your sends are halved');}}break;
    case 'seraphine':if(every(5)&&pay(2)){mark(1,2.5,'seraphine',()=>dropRaw(2,'seraphine'));say('SERAPHINE · PHANTOM EXECUTION · type the marked word!');}break;
    case 'tavi':if(streakAt(6)&&pay(2)){effect('hide',1.6);say('TAVI · FOXFIRE · your words vanish');}break;
    case 'lupa':if(streakAt(6)&&pay(4)){mark(3,4.5,'lupa',()=>hurt(1,'lupa'));say('LUPA · MOONLIT AMBUSH · clear all 3 marks!');}break;
    case 'hound':if(streakAt(4)&&!st.hunt&&pay(3)){st.hunt=1;huntMark(4);say('HOUND · BLOOD HUNT · type the Prey!');}break;
    case 'cassian':if(every(6)&&T>=st.cassCd&&pay(3)){st.cassCd=T+6;dropRaw(3,'cassian');say('CASSIAN · DECREE · 3 words at you');}break;
    // v192 Season 2
   }
  };
  const hurt=(n,op)=>{if(!neutral)out.push({type:'damage',n,op});};
  const huntMark=sec=>mark(1,sec,'hound',()=>{st.hunt=null;hurt(1,'hound');},()=>{st.hunt++;if(st.hunt>4)st.hunt=null;else huntMark(2.5);});
  const step=(dt)=>{
   for(let i=drainMul.length-1;i>=0;i--)if((drainMul[i].until-=dt)<=0)drainMul.splice(i,1);
   immune=Math.max(0,immune-dt);anod=Math.max(0,anod-dt);st.trend=Math.max(0,st.trend-dt);
   if(markActive>0){markActive-=dt;if(markActive<=0&&frozen<=0&&hold<=0&&held){const h=held;held=0;addPile(h);}}
   if(frozen>0){frozen-=dt;if(frozen<=0){addPile(held-Math.floor(held/3));held=0;}}
   if(hold>0){hold-=dt;if(hold<=0&&frozen<=0){addPile(Math.max(0,held-1));held=0;}}
   {const hs=TU.harden??D.hardenSec;while(softQ.length&&T-softQ[0].t>=hs){const e=softQ.shift();hard+=e.v;softSum-=e.v;}softSum=Math.max(0,softSum);back=hard+softSum;}
   bucket=Math.min(D.bucketMax,bucket+(TU.budget??D.budgetPerMin)/60*dt);
   if(Math.floor(T/60)!==minute){minute=Math.floor(T/60);sentMin=0;blockedMin=0;}
  };
  function tick(t,ctx={}){
   out.length=0;if(finished)return out;
   neutral=!!ctx.neutral;attackOnField=Math.max(0,int(ctx.attackOnField??attackOnField));
   let dt=Math.max(0,Math.min(0.5,t-last));last=t;T=t;
   step(dt);
   // Heart's Omertà nullifies enemy effects: ghost marks on your field simply go away
   if(neutral&&marks.size){for(const m of marks.values())out.push({type:'unmark',key:m.key});marks.clear();st.hunt=null;markActive=Math.min(markActive,0.05);}
   // marks run out
   for(const m of [...marks.values()])if(T>=m.until){marks.delete(m.key);stats.marksMissed++;out.push({type:'unmark',key:m.key});m.fail?.();}
   // recorded ghost words up to now (then a steady continuation at the owner's pace)
   while(ei<ev.length&&ev[ei].t<=T)ghostWord(ev[ei++]);
   while(ei>=ev.length&&synthT<=T){ghostWord({t:synthT,ok:R()<gAccR,long:R()<gLong});synthT+=(0.6+R()*0.8)/gRate;}
   const op=opNow(),c=cap();
   if(!tut){
    if(op==='vern'||op==='livia')bucket=Math.max(0,bucket-(op==='vern'?4:2)*M()/60*dt);
    if(op==='heart'){st.escortT-=dt;if(st.escortT<=0){st.escortT=20;if(softSum>=1&&pay(1)){stats.ghostCleared+=clearSoft(1);say('HEART · TIP OF THE HAT · a word escorted away');}}
     if(!st.omerta&&back>=0.6*c&&pay(8)){st.omerta=true;immune=4;say('HEART · OMERTÀ · immune for 4 s');}}
    if(op==='alden'&&!st.alden&&back>=0.6*c&&pay(5)){st.alden=true;drainMul.push({v:2,until:5});clearSoft(2);say('ALDEN · SECOND WIND');}
    if(op==='elise'){st.lastSends=st.lastSends.filter(x=>T-x<1);if(st.lastSends.length>=3&&T>=st.elise&&pay(3)){st.elise=T+20;drainMul.push({v:1.5,until:3});say('ELISE · QUICK RECOVERY');}}
    if(op==='shield'){st.maraT+=dt;if(Math.floor(T/60)!==st.mrMin){st.mrMin=Math.floor(T/60);st.mr=0;}
     if(st.maraT>=20&&softSum>=2&&st.mr<2&&pay(3)){st.maraT=0;st.mr+=2;clearSoft(1);dropRaw(2,'mara');say('MARA · SHIELD ADVANCE · 2 words reflected at you');}}
    if(op==='crossbow'&&!st.adren&&back>=0.75*c&&pay(3)){st.adren=true;immune=3;st.adrenT=T+3;say('FLETCHER · LAST STAND · immune for 3 s');}
    if(op==='crossbow'&&st.adren&&T>st.adrenT&&Math.floor(T/5)!==Math.floor((T-dt)/5))dropPaid(1,'overdrive');
    if(op==='cassian'){st.lastSends=st.lastSends.filter(x=>T-x<2);if(st.lastSends.length>=4&&immune<=0&&pay(3)){immune=3;st.lastSends=[];say('CASSIAN · ROYAL AUTHORITY · immune for 3 s');}}
    if(op==='nitrate'){st.nitrT-=dt;if(st.nitrT<=0){st.nitrT=4+R()*2;st.nitr++;if(st.nitr>=6){st.nitr=1;dropPaid(3,'nitrate');say('NITRATE · WRATH · 3 words at you');}}}
    if(g.ops.includes('proxy')&&op!=='proxy'){st.proxyT=(st.proxyT??18)-dt;if(st.proxyT<=0){st.proxyT=18;if(softSum>=1&&pay(1)){stats.ghostCleared+=clearSoft(1);say('PROXY · TAG IN · −1 backlog');}}} // v192
    if(op==='kurone'&&Math.floor(T)!==Math.floor(T-dt)){const v=st.kur,per=v>=50?4:v>=20?5:v>=10?7:0,n=v>=30?2:1;
     st.kTimer++;if(per&&st.kTimer>=per){st.kTimer=0;dropPaid(n,'kurone');if(v>=50){st.trend=3;effect('rush',3,{mult:1.1});}say(`KURONE · ${v} VIEWERS · ${n} word${n>1?'s':''} at you`);}
     if(!st.rage&&back>=0.8*c){st.rage=true;dropRaw(3,'rage');say('KURONE · RAGE QUIT · 3 words at you');}}
    if(bucket>=D.bucketMax-0.5*M())dropPaid(1,'basic');
   }else if(T>=12&&T<12.5&&!st.tutDemo){st.tutDemo=true;out.push({type:'drop',n:2,op:opNow(),why:'tutorial'});stats.attacks+=2;say('The ghost attacks! Clear its words too.');}
   // your passive budget: when it is full it sends a basic word
   const tax=(LIVE[liveOp]?.tax||0)*lm()/60;
   pBucket=Math.max(0,Math.min(D.bucketMax,pBucket+(D.yourBudgetPerMin/60-tax)*dt));
   if(pBucket>=D.bucketMax-0.5*lm()&&pPay(1))send(1,'basic');
   if(tut&&T<D.tutorialKoFrom&&back>c-0.5)clearSoft(back-(c-0.5));
   if(back>=c&&!tut&&down<1){ // its 1st operator is down: the 2nd deploys with an empty pile
    down++;koAt=T;const next=opNow();
    softQ.length=0;softSum=0;hard=0;back=0;held=0;frozen=0;hold=0;immune=0;anod=0;drainMul.length=0;
    st.omerta=false; /* Alden's Second Wind stays once per duel */st.adren=false;st.rage=false;st.kur=0;st.nitr=0;st.maraT=0;st.escortT=20;
    say(`KO! ${opName(next).toUpperCase()} TAKES OVER`);out.push({type:'ghost-ko',op:next,left:1});
   }
   else if(back>=c){finished={win:true,how:'ko',t:T};out.push({type:'ko',win:true});}
   else if(T>=(tut?D.tutorialSec:D.durSec)){finished=outcome(T);out.push({type:'ko',win:false,time:true});}
   return out;
  }
  function word(t,o={}){
   T=Math.max(T,t);recent.push(t);if(recent.length>120)recent.shift();
   if(rec.length<D.maxEvents)rec.push(enc(t,true,!!o.long));
   if(finished)return;
   if(o.attack){attackOnField=Math.max(0,attackOnField-1);return;} // v148.75 clearing a 👻 word only protects you: it sends nothing
   streak++;
   let n=streak%10===0?3:streak%5===0?1:0;if(o.long)n+=1;
   if((o.fieldFrac||0)>=D.comebackFill)n*=D.comebackMult;
   if(n)send(n,'type');
   const bonus=Math.max(0,Number(o.bonus)||0);
   if(bonus>0){let k=Math.min(LIVE[liveOp]?.cap??99,Math.floor(bonus+1e-9));while(k-->0&&pPay(1))send(1,'passive');} // v148.89 cap: Nitrate's release sends up to 4
  }
  // v148.77 a passive's boss damage outside a typed word (Kurone's parting post): sent, paid from your PP
  function passive(t,n){T=Math.max(T,t);if(finished)return;let k=Math.floor(Math.max(0,Number(n)||0)+1e-9);while(k-->0&&pPay(1))send(1,'passive');}
  function miss(t){T=Math.max(T,t);if(rec.length<D.maxEvents)rec.push(enc(t,false,false));streak=0;}
  function swap(t,opId){if(recSwap<0)recSwap=Math.round(t*10);if(opId)liveOp=opId;}
  function markHit(key){const m=marks.get(key);if(!m)return false;marks.delete(key);stats.marksHit++;if(!marks.size&&markActive>0)markActive=Math.min(markActive,0.05);m.ok?.();return true;}
  function outcome(t){return {win:false,how:'time',t,fill:Math.min(1,back/cap())};} // time up: the ghost survived
  /** Your field spawns at the ghost's own typing pace (so a duel is fair at every skill level). */
  // v148.89 your words fall faster every levelSec (the engine multiplies its Ranked fall speed by this)
  function fallMul(t){return 1+D.fallStep*Math.floor(Math.max(0,t)/D.levelSec);}
  function spawnMs(t){const share=(TU.spawnFrom??D.spawnFrom)+((TU.spawnTo??D.spawnTo)-(TU.spawnFrom??D.spawnFrom))*clamp(t/D.durSec,0,1);return Math.round(clamp(1000/(gRate*share*(tut?0.8:1)),D.minSpawnMs,D.maxSpawnMs));}
  function view(){
   const c=cap();
   return {name:g.name,position:g.position,bot:g.bot,ops:g.ops.slice(),active:Math.min(down,1),down,justKo:T-koAt<1.4,back:Math.min(back,c),hard:Math.min(hard,c),cap:c,fill:Math.min(1,back/c),
    immune:immune>0,frozen:frozen>0||hold>0,held,final:fin(),left:Math.max(0,(tut?D.tutorialSec:D.durSec)-T),viewers:opNow()==='kurone'?st.kur:null,
    note:T-noteAt<3.2?note:'',pp:bucket/D.bucketMax,streak,marks:marks.size,finished,sent:stats.sent,cleared:Math.round(stats.ghostCleared),blocked:stats.blocked,sentBasic:stats.sentBasic,
    gCount,gLastT,gLastOk,gNextT:ei<ev.length?ev[ei].t:synthT};
  }
  function recording(){return {ops:(cfg.myOps||[]).slice(0,2),w:rec.slice(0,D.maxEvents),swap:recSwap,dur:Math.round(T)};}
  return {tick,word,miss,passive,swap,markHit,spawnMs,fallMul,setLive:id=>{liveOp=id||liveOp;},view,outcome,recording,stats,ghost:g,get finished(){return finished;},get t(){return T;}};
 }

 // ---- in-battle ghost panel (replaces the Level panel during a duel) ---------------------------
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const media=p=>root.RPG_MEDIA?.url?.(p)||p;
 const icon=id=>media(`assets/profile-icons/${GHOST[id]?id:'mc'}.webp`);
 const clock=s=>{s=Math.max(0,Math.ceil(s));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
 // v148.74 the opponent's panel mirrors your squad panel: its character, its rank, its 2
 // operators (ACTIVE / NEXT / KO) and the time left. Backlog, sent / cleared, phase and score are
 // not shown here: the ghost's screen itself shows the backlog.
 const artUrl=id=>media(id&&id!=='mc'&&GHOST[id]?`assets/recruitment/${id}.webp`:'assets/characters/mc.webp');
 function renderPanel(el,v,o={}){
  if(!el)return;
  let R=el._dh;
  if(!R||el.dataset.duel!=='2'){
   el.dataset.duel='2';el.className='storySquadVisual ghostSquadVisual';el.hidden=false;el.setAttribute('aria-label','Opponent');
   el.innerHTML=`<div class="storySquadHeading"><span class="gs-who">👻 <b class="gs-user"></b></span><span class="gs-time"></span></div>
    <div class="storySquadHero"><img class="gs-art" alt="" decoding="async"><div class="storySquadHeroName"><span class="gs-name"></span></div></div>
    <div class="storySquadRoster gs-roster">${v.ops.map((id,i)=>`<div class="storySquadCell" data-i="${i}"><img alt="" src="${esc(icon(id))}" onerror="this.onerror=null;this.src='assets/profile-icons/mc.webp'"><span>${esc(opName(id))}</span><small></small></div>`).join('')}</div>`;
   const q=s=>el.querySelector(s);
   R=el._dh={user:q('.gs-user'),time:q('.gs-time'),art:q('.gs-art'),name:q('.gs-name'),cells:[...el.querySelectorAll('.gs-roster .storySquadCell')],last:{}};
   R.art.onerror=()=>{R.art.onerror=null;R.art.src='assets/characters/mc.webp';};
   R.art.onload=()=>{const w=R.art.naturalWidth,h=R.art.naturalHeight;R.art.classList.toggle('storySquadArtWide',h>0&&w/h>=0.78);};
  }
  const L=R.last,set=(k,val,fn)=>{if(L[k]!==val){L[k]=val;fn(val);}};
  set('user',opponentLabel(v),x=>{R.user.textContent=x;R.name.textContent=x;});
  set('time',clock(v.left),x=>{R.time.textContent=x;});
  set('active',v.active,a=>{
   const id=v.ops[a]||v.ops[0];R.art.src=artUrl(id);R.art.alt=opName(id);window.RPG_FACE?.frame(R.art,GHOST[id]?id:'mc','full');
   R.cells.forEach((c,i)=>{c.className='storySquadCell'+(i<a?' ko':i===a?' active':'');c.querySelector('small').textContent=i<a?'KO':i===a?'ACTIVE':'NEXT';});
  });
 }
 // ---- v148.73 the ghost's typing box: a second lane next to yours ------------------------------
 // Shows what your attacks do: every word you send drops into the ghost's lane as a purple block
 // and stacks at the bottom (the stack IS the backlog; a full lane = KO). The ghost types its own
 // falling words at its recorded pace (letters appear in its input bar); 5/10 streaks and long
 // words clear blocks from the bottom. Blocked words shatter at the top, held words wait frozen.
 // Only the English answers are shown (narrow lane). (Its words come from the same word list; the
 // recording keeps timing, not the words.)
 function createLane(host,o={}){
  const after=root.RPG_SCHOOL?.game?.setTimeout||((fn,ms)=>setTimeout(fn,ms));
  if(!host)return null;
  const wrap=document.createElement('div');wrap.className='ghost-lane-wrap';
  wrap.innerHTML=`<div class="ghost-lane" aria-hidden="true"><div class="gl-pile"></div><div class="gl-held" hidden></div><div class="gl-ko" hidden>KO!</div></div>
   <div class="ghost-input" aria-hidden="true"><span class="gi-caret">▶</span><span class="gi-text"></span></div>`; // its name and character are on the opponent panel
  host.appendChild(wrap);
  const lane=wrap.querySelector('.ghost-lane'),pile=wrap.querySelector('.gl-pile'),
   held=wrap.querySelector('.gl-held'),ko=wrap.querySelector('.gl-ko'),text=wrap.querySelector('.gi-text');
  let H=lane.clientHeight||400,W=lane.clientWidth||400,cap=12;
  const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>{H=lane.clientHeight||H;W=lane.clientWidth||W;sizeBlocks();}):null;ro?.observe(lane);
  // v148.73 perf (measured with the CPU slowed 4×): animating blocks cost frames, moving a few words
  // did not. So the ghost's words fall frame by frame (one transform each, only when it changes) and
  // the blocks just appear in the pile with a short outline flash: no animations in this lane.
  const WH=30,words=[],blocks=[];let basicSeen=0,seen=0,blockedSeen=0,nextSpawn=0,lastT=-1,lastText='',shownHeld=-1;
  const bh=()=>Math.max(14,(H-4)/cap);
  const place=(el,y)=>{const v=`translateY(${Math.round(y)}px)`;if(el._y!==v){el._y=v;el.style.transform=v;}};
  function sizeBlocks(){const h=Math.max(12,bh()-2)+'px';for(const b of blocks)if(b.style.height!==h)b.style.height=h;}
  const pick=()=>{try{return o.pickWord?.()||null;}catch(_){return null;}};
  function addWord(){
   const w=pick();if(!w)return;
   const el=document.createElement('div');el.className='gl-word';el.textContent=String(w.answer||''); // English only: the ghost's lane is narrow
   lane.appendChild(el);const g={el,y:-WH,answer:String(w.answer||'')};words.push(g);place(el,g.y);
  }
  function addBlock(label){
   const el=document.createElement('div');el.className='gl-block is-new';el.textContent=label||'SENT';el.style.height=Math.max(12,bh()-2)+'px';
   pile.appendChild(el);blocks.push(el);after(()=>el.classList.remove('is-new'),450); // your word lands: a short flash
  }
  function shatter(){
   const el=document.createElement('div');el.className='gl-block is-blocked';el.textContent='BLOCKED';el.style.height=Math.max(12,bh()-2)+'px';
   lane.appendChild(el);after(()=>el.remove(),450);
  }
  function frame(t,v){
   if(!v)return;
   const dt=lastT<0?0:Math.max(0,Math.min(0.25,t-lastT));lastT=t;
   if(Math.max(1,v.cap||12)!==cap){cap=Math.max(1,v.cap||12);sizeBlocks();}
   // your sent words → blocks (the pile height is the real backlog)
   const n=Math.min(Math.ceil(cap),Math.floor((v.back||0)+1e-6));
   let basic=Math.max(0,(v.sentBasic||0)-basicSeen);basicSeen=v.sentBasic||0;
   while(blocks.length<n){addBlock(basic>0?'⚡ SQUAD':(o.lastTyped?.()||'SENT'));basic--;} // your word, or your squad's PP send
   while(blocks.length>n)blocks.pop().remove(); // the ghost clears the newest (soft) words from the top
   const hn=Math.min(blocks.length,Math.floor((v.hard||0)+1e-6)); // v148.75 hardened words: real damage, can't be cleared
   for(let i=0;i<blocks.length;i++){const h=i<hn;if(blocks[i]._h!==h){blocks[i]._h=h;blocks[i].classList.toggle('is-hard',h);}}
   if((v.blocked||0)>blockedSeen){if(v.blocked-blockedSeen<=3)shatter();blockedSeen=v.blocked;}
   const hv=v.frozen&&v.held?v.held:0;if(hv!==shownHeld){shownHeld=hv;held.hidden=!hv;held.textContent=hv?`❄ HELD ×${hv}`:'';}
   const imm=!!v.immune,dan=(v.fill||0)>=0.75;
   if(lane._imm!==imm){lane._imm=imm;lane.classList.toggle('is-immune',imm);}
   if(lane._dan!==dan){lane._dan=dan;lane.classList.toggle('is-danger',dan);}
   const showKo=!!(v.justKo||(v.finished&&v.finished.win));if(ko.hidden===showKo){ko.hidden=!showKo;ko.textContent=v.finished?'KO!':`KO! ${opName(v.ops[1])} ▶`;} // v148.76 1st operator down: a short flash
   // the ghost's own words fall at its pace and rest on the pile
   if(t>=nextSpawn&&words.length<7){addWord();nextSpawn=t+Math.max(0.5,(o.spawnMs?.(t)||1600)/1000);}
   // its recorded answers: letters appear in its input, then the lowest word goes
   while(seen<(v.gCount||0)){seen++;
    if(v.gLastOk||seen<v.gCount){const g=words.shift();if(g)g.el.remove();}
    else{text.classList.add('is-miss');after(()=>text.classList.remove('is-miss'),260);} // the ghost made a typo
   }
   const top=H-blocks.length*bh(),speed=H/6;let floor=top;
   for(const g of words){g.y=Math.min(g.y+speed*dt,floor-WH);floor=Math.min(floor,g.y);place(g.el,g.y);} // oldest first = lowest
   const target=words[0]?.answer||'';
   const span=Math.max(0.2,(v.gNextT||t)-(v.gLastT||0)),p=Math.max(0,Math.min(1,(t-(v.gLastT||0))/span));
   const typed=target.slice(0,Math.ceil(p*target.length*0.95));
   if(typed!==lastText){lastText=typed;text.textContent=typed;}
  }
  // the ghost attacked you: a short label at the left edge of its lane (no flying animation)
  function attack(label){
   const el=document.createElement('div');el.className='gl-shot';el.textContent=`← ${label}`;lane.appendChild(el);after(()=>el.remove(),900);
  }
  function destroy(){ro?.disconnect();wrap.remove();}
  return {frame,attack,destroy,el:wrap};
 }
 const api={D,GHOST,LIVE,OP_IDS,opName,opponentLabel,createDuel,botGhost,cleanGhost,elo,paceOf,myPace,rememberPace,accOf,mySpeed,speedOf,rememberPlacement,createMeter,closeness,myForm,rememberDuel,matchBot,renderPanel,createLane,enc,dec,rng,hash};
 root.RPG_DUEL=Object.freeze(api);
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
