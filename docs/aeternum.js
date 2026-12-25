/* v212 Territory 5 · Aeternum: memory that will not let go.
 *  5-1 Crystallization      some words are sealed in crystal and cannot be typed; every other word cleared cracks all crystals
 *  5-2 Resonance            time stops: one word typed earlier must be recalled from its Japanese
 *  5-3 Assimilation         a crystal that lands spreads to other words until it is typed
 *  5-4 Echoes               every fifth cleared word comes back with only its first and last letters
 *  5-5 Eternal Preservation at 75 / 50 / 25 % HP the boss rebuilds words the player already cleared
 * Rules only. The engine passes its battlefield in through RPG_HARD; pictures live in aeternum-fx.js.
 * Word kinds: crystal (sealed) · source (a landed crystal that spreads, can be typed) · echo · recon.
 */
(function(root){
 'use strict';
 const num=(key,label,min,max,step,def)=>({key,label,type:'number',min,max,step,default:def});
 const enable={key:'enabled',label:'Enabled',type:'boolean',default:false};
 const definitions=[
  {id:'crystallization',label:'Crystallization',description:'Some words are sealed in crystal. They can be read but not typed. Every other word the player clears cracks all crystals once. A sealed word that lands costs HP.',fields:[enable,num('chancePct','Chance (%)',0,100,1,30),num('maxActive','Maximum crystallized words',1,6,1,4),num('clears','Words to clear before a crystal breaks',1,6,1,3),num('slowPct','Crystals fall slower (%)',0,80,5,40),num('damage','Landing damage (displayed HP)',0,50,1,15)]},
  {id:'resonance',label:'Resonance',description:'The field freezes and one word the player typed earlier in the run is asked for in Japanese only. A correct answer breaks every crystal and one Echo or reconstructed word. A wrong answer or no answer costs HP and crystallizes two words.',fields:[enable,num('intervalSec','Interval (sec)',12,180,1,30),num('timePct','Time limit (%) · 100 = 6 / 8 / 10 / 12 sec by length',50,300,10,100),num('damage','Damage when failed (displayed HP)',0,50,1,10),
   {key:'secondChance',label:'Allow a second try when the answer is almost right',type:'boolean',default:true}]},
  {id:'assimilation',label:'Assimilation',description:'A crystal that lands becomes a source. It crystallizes another word at once and again at every interval until the player types it. Resonance removes every source.',fields:[enable,num('intervalSec','Time between spreads (sec)',2,60,1,8)]},
  {id:'echoes',label:'Echoes',description:'Every few words the player clears, one comes back later as an Echo with only its first and last letters. Echoes do not make new Echoes.',fields:[enable,num('every','One Echo for every … cleared words',2,20,1,5),num('after','Returns after … more cleared words',1,20,1,3),num('slowPct','Echoes fall slower (%)',0,80,5,20),num('damage','Landing damage (displayed HP)',0,50,1,15)]},
  {id:'eternal_preservation',label:'Eternal Preservation',description:'At 75, 50 and 25 % HP the boss rebuilds 2, 3 and 4 words the player already cleared: half the letters, then first and last, then only the first letter. With Assimilation on, one that lands becomes a source.',fields:[enable,num('damage','Landing damage (displayed HP)',0,50,1,10),num('slowPct','Rebuilt words fall slower (%)',0,80,5,25)]}
 ];
 for(const d of definitions)root.RPG_MECHANICS?.register({...d,modes:['story'],defaultEnabled:false});

 const T=root.RPG_BELLADONNA?.tools;if(!T)return;
 const {letters,normalize,promptKey,shuffle,close,chars,firstOnly,half,anyHidden,isLetter}=T;
 const GATES=[.75,.5,.25],REBUILT=[2,3,4],FREE_TRIES=3,MAX_DEBT=2,WAIT_INPUT=4,LEAD=.9,WON=1.7,BREAK_AT=.8,LOST=2.8,GAP=3;
 const HIDDEN=new Set(['echo','recon']);
 // Marks an operator puts on a word: the player must be able to type it, so its crystal gives way.
 const MARKS=['operator-lupa-weakpoint','operator-hound-prey','operator-phantom-mark','operator-crossbow-bullseye','operator-nitrate-wrath','s2-marked'];
 const fx=(name,...a)=>{try{return root.RPG_AETERNUM_FX?.[name]?.(...a);}catch(_){}};
 // First and last letter of every word; two-letter words keep only the first.
 const firstLast=a=>{const s=firstOnly(a),c=chars(a);for(let i=0;i<c.length;i++)if(isLetter(c[i])&&(i+1===c.length||/\s/.test(c[i+1]))&&!s[i]&&letters(a)>2)s[i]=true;return s;};

 // ---- state ----
 let active=false,settings={},last=0,due={},words=[],lane=null,book=null,sources=new Map(),debt=0,count=0,echoes=[],rebuild=[],gate=0,pending=null,ev=null,panel=null,tipEl=null,tipUntil=0,stuck=0;
 let vocabRef=null,vocab=[],answersOf=new Map();
 const on=id=>settings[id]?.enabled===true;
 const has=(w,c)=>!!w?.el?.classList?.contains?.(c);
 const klass=(w,c,v)=>w?.el?.classList?.toggle?.(c,!!v);
 // Words typed in this run, kept between its stages.
 function openBook(){const run=root.RPG_CONQUEST?.run;if(run){run.aeternum||={met:{},asked:{},tips:{}};return run.aeternum;}return {met:{},asked:{},tips:{}};}
 function learn(prompt,answer){const n=normalize(answer);if(!n||!book)return;book.met[n]={prompt,answer};T.remember(answer);}
 function useVocabulary(list){
  if(!Array.isArray(list)||list===vocabRef)return;vocabRef=list;vocab=[];answersOf=new Map();
  for(const w of list){const prompt=String(w?.prompt??'').trim(),answer=String(w?.answer??'').trim(),n=normalize(answer);if(!prompt||!n)continue;vocab.push({prompt,answer});const k=promptKey(prompt);(answersOf.get(k)||answersOf.set(k,new Set()).get(k)).add(n);}
 }
 const accepts=(prompt,answer,typed)=>typed===normalize(answer)||!!answersOf.get(promptKey(prompt))?.has(typed);
 function reset(){
  if(active)fx('off');closePanel();active=false;settings={};last=0;due={};words=[];book=null;sources=new Map();debt=0;count=0;echoes=[];rebuild=[];gate=0;pending=null;ev=null;stuck=0;
  tipEl?.remove?.();tipEl=null;tipUntil=0;lane?.removeAttribute?.('data-aeternum');lane=null;
 }
 // keep: the same battle goes on (a revive), so words the boss already rebuilt are not rebuilt again.
 function start(mode,id,t=0,{keep=false}={}){
  const was=keep&&active?gate:0;reset();if(mode!=='story'||!/^5-[1-9]\d*$/.test(String(id)))return;
  for(const d of definitions){settings[d.id]={};for(const f of d.fields){const v=root.RPG_BALANCE?.mechanic(d.id,f.key,f.default)??f.default;
   settings[d.id][f.key]=f.type==='boolean'?v===true:typeof v==='number'&&Number.isFinite(v)?Math.min(f.max,Math.max(f.min,f.step===1?Math.round(v):v)):f.default;}}
  active=true;book=openBook();last=t;gate=was;due={resonance:t+settings.resonance.intervalSec};
 }

 // ---- crystals ----
 const sealed=w=>w?.bnKind==='crystal';
 const covered=w=>!!w&&(sealed(w)||HIDDEN.has(w.bnKind)&&anyHidden(w.bnShown));
 const onField=w=>!w.foxfireHidden&&!w.ex2Hacked&&!w.ex3ExpiredGhost&&!w.s5Permafrost;
 const plainWord=w=>w&&(w.state==='falling'||w.state==='landed')&&!w.bnKind&&onField(w)&&!w.operatorHexSummoned&&!w.chainHexed&&!w.challengeComet&&!w.ex1Highlighted&&!w.heartReturned&&!w.heartHeld&&!MARKS.some(c=>has(w,c));
 const crystals=(list=words)=>list.filter(w=>w.bnKind==='crystal'||w.bnKind==='source').length;
 const typable=(list=words)=>list.filter(w=>!sealed(w)&&onField(w));
 function mark(w,kind){w.bnKind=kind;klass(w,'ae-'+kind,true);fx('dress',w.el,kind,w.aeLeft);}
 function hide(w,shown){w.bnShown=shown;w.bnTries=0;paint(w);}
 function paint(w){const key=w.bnShown.map(v=>v?1:0).join('');if(key===w.bnKey)return;w.bnKey=key;if(anyHidden(w.bnShown))T.draw(w.answerEl,w.answer,w.bnShown,false);else T.plain(w.answerEl,w.answer);}
 // Back to an ordinary word that can be read and typed.
 function unmark(w){
  if(!w?.bnKind)return;klass(w,'ae-'+w.bnKind,false);if(w.bnShown)T.plain(w.answerEl,w.answer);if(w.aeSlow){w.fallMult=(w.fallMult||1)/w.aeSlow;delete w.aeSlow;}
  fx('undress',w.el);sources.delete(w.id);delete w.bnKind;delete w.bnShown;delete w.bnKey;delete w.aeLeft;
 }
 function slow(w,pct){const m=1-pct/100;if(m<1){w.aeSlow=m;w.fallMult=(w.fallMult||1)*m;}}
 function seal(w,t=last,from=null){const s=settings.crystallization;w.aeLeft=s.clears;if(w.state==='falling')slow(w,s.slowPct);mark(w,'crystal');if(from)fx('spread',from.el,w.el);tip('crystal',t);}
 function free(w,how='broken'){if(!sealed(w))return;const e=w.el;unmark(w);fx('freed',e,how);}
 function crack(list=words){for(const w of list.slice())if(sealed(w)){w.aeLeft--;if(w.aeLeft<=0)free(w);else fx('cracked',w.el,w.aeLeft);}}
 // The next word to seal: a falling one with the longest way to go, else a stacked one while enough words stay typable.
 function victim(list=words){
  if(crystals(list)>=settings.crystallization.maxActive)return null;const p=list.filter(plainWord),f=p.filter(w=>w.state==='falling').sort((a,b)=>a.y-b.y)[0];
  if(f)return f;const l=p.filter(w=>w.state==='landed');return l.length>=4?l[Math.floor(Math.random()*l.length)]:null;
 }
 function markSpawn(w,list,t=last){
  if(!active||ev||!plainWord(w)||w.state!=='falling')return;words=list;if(crystals(list)>=settings.crystallization.maxActive)return;
  if(debt>0){debt--;seal(w,t);return;}
  if(on('crystallization')&&Math.random()*100<settings.crystallization.chancePct)seal(w,t);
 }
 // Freya's and Lappi's cleanses: break the crystal, or show the whole spelling.
 function reveal(w){if(!covered(w))return false;if(sealed(w))free(w,'cleansed');else unmark(w);return true;}
 function openLetter(w){const i=w.bnShown.indexOf(false);if(i<0)return;w.bnShown=w.bnShown.slice();w.bnShown[i]=true;paint(w);klass(w,'ae-hint',true);setTimeout(()=>klass(w,'ae-hint',false),700);}
 const sealedHit=(typed,list)=>{const w=active&&list.find(w=>sealed(w)&&onField(w)&&normalize(w.answer)===typed);if(!w)return '';fx('denied',w.el);return `CRYSTALLIZED · CLEAR ${w.aeLeft} MORE WORD${w.aeLeft===1?'':'S'}`;};

 // The player typed this word.
 function clear(w){
  if(!active||!w)return null;const kind=w.bnKind||'',out={mult:1,remove:[],note:''};
  if(!w.chainHexed)learn(w.prompt,w.answer);
  if(kind){fx('opened',w.el,kind);out.note=kind==='source'?'SOURCE DESTROYED':kind==='echo'?'ECHO SILENCED':kind==='recon'?'MEMORY RELEASED':'';}
  sources.delete(w.id);crack(words.filter(x=>x!==w));
  if(on('echoes')){
   for(const e of echoes)e.left--;
   if(kind!=='echo'&&!w.chainHexed&&letters(w.answer)>=3&&++count%settings.echoes.every===0&&echoes.length<4&&!echoes.some(e=>normalize(e.answer)===normalize(w.answer)))echoes.push({prompt:w.prompt,answer:w.answer,left:settings.echoes.after});
  }
  return out;
 }
 function removed(w){if(active&&w)sources.delete(w.id);}
 // Returns the damage of a crystal, Echo or rebuilt word that reached the stack (displayed HP).
 function land(w){
  if(!active||!w?.bnKind||w.bnKind==='source')return 0;const kind=w.bnKind,spreads=on('assimilation')&&kind!=='echo';
  const hit=kind==='crystal'?settings.crystallization.damage:kind==='echo'?settings.echoes.damage:settings.eternal_preservation.damage;
  unmark(w);fx('fell',w.el,kind);
  if(spreads){mark(w,'source');sources.set(w.id,last);tip('source',last);}
  else{klass(w,'ae-fell',true);setTimeout(()=>klass(w,'ae-fell',false),1600);}
  return hit;
 }
 const altMatch=(typed,list)=>active?list.filter(w=>HIDDEN.has(w.bnKind)&&covered(w)&&onField(w)&&accepts(w.prompt,w.answer,typed)).sort((a,b)=>b.y-a.y)[0]||null:null;
 // Almost right for a word with hidden letters: free, and one more letter appears.
 function nearMiss(raw,list){
  if(!active)return null;list=list.filter(onField);const typed=normalize(raw),secret=list.filter(w=>HIDDEN.has(w.bnKind)&&covered(w)&&w.answerEl);if(!secret.length)return null;
  const best=secret.map(w=>({w,k:close(typed,normalize(w.answer))})).filter(x=>x.k<Infinity&&x.w.bnTries<FREE_TRIES).sort((a,b)=>a.k-b.k||b.w.y-a.w.y)[0];
  const seen=Math.min(Infinity,...list.filter(w=>!secret.includes(w)&&!sealed(w)).map(w=>close(typed,normalize(w.answer))));
  if(best&&best.k<seen){best.w.bnTries++;openLetter(best.w);return 'SO CLOSE! One more letter.';}
  return null;
 }

 // ---- short explanation the first time each thing appears in a run ----
 const TIPS={crystal:()=>['CRYSTALLIZATION',`結晶の単語は、まだ打てない。ほかの単語を${settings.crystallization.clears}つ打つと割れる！`],source:()=>['ASSIMILATION','落ちた結晶は、ほかの単語に広がる。早く打ってこわそう！'],echo:()=>['ECHO','前に打った単語がもどってきた。思い出して打とう'],recon:()=>['ETERNAL PRESERVATION','ボスが単語を復元した。思い出して打とう']};
 function tip(id,t){
  if(!lane||!book||book.tips[id])return;book.tips[id]=true;const [a,b]=TIPS[id](),doc=lane.ownerDocument;
  tipEl?.remove();tipEl=doc.createElement('div');tipEl.className='ae-tip';tipEl.setAttribute('role','status');
  const s=doc.createElement('b'),p=doc.createElement('span');s.textContent=a;p.textContent=b;tipEl.append(s,p);(lane.closest?.('.battlefield')?.querySelector?.('.bossInner')||lane).appendChild(tipEl);tipUntil=t+6;
 }

 // ---- one frame of ordinary battle ----
 function frame(t,ctx={}){
  if(!active)return;words=ctx.words||[];lane=ctx.field||lane;fx('stage',lane,crystals());useVocabulary(ctx.vocabulary);const dt=Math.max(0,Math.min(1,t-last));last=t;
  if(tipEl&&t>=tipUntil){tipEl.remove();tipEl=null;}
  for(const w of words)if(sealed(w)&&MARKS.some(c=>has(w,c)))free(w,'marked');
  // Never a dead end: after two seconds with nothing left to type, the most cracked crystal opens.
  if(words.some(sealed)&&!typable().length){stuck+=dt;if(stuck>=2){stuck=0;free(words.filter(w=>sealed(w)&&onField(w)).sort((a,b)=>a.aeLeft-b.aeLeft||b.y-a.y)[0]);}}else stuck=0;
  // Sources spread.
  for(const [id,at] of [...sources]){
   const w=words.find(x=>x.id===id);if(!w){sources.delete(id);continue;}if(t<at)continue;
   sources.set(id,t+settings.assimilation.intervalSec);const v=victim();if(v)seal(v,t,w);
  }
  // The boss rebuilds words.
  if(on('eternal_preservation')&&gate<GATES.length&&Number.isFinite(ctx.boss)&&ctx.boss>0&&ctx.boss<=GATES[gate]+1e-9){
   const g=gate++;for(const e of memories(REBUILT[g],rebuild.map(r=>r.answer),true))rebuild.push({...e,gate:g});fx('preserve',g);
  }
  // Echoes and rebuilt words enter one at a time, a few seconds apart, when the top of the lane is free.
  if(!ctx.paused&&t>=(due.memory||0)&&!words.some(w=>w.state==='falling'&&w.y<50)&&(ctx.height||420)-words.reduce((n,w)=>n+(w.state==='landed'?30:0),0)>=120){
   const r=rebuild.find(e=>!visible(e)),e=!r&&echoes.find(e=>e.left<=0&&!visible(e));
   if(r){rebuild.splice(rebuild.indexOf(r),1);enter(r,'recon',t,ctx);}else if(e){echoes.splice(echoes.indexOf(e),1);enter(e,'echo',t,ctx);}
  }
  if(on('resonance')&&!pending&&t>=due.resonance){if(memories(1).length)pending={wait:0};else due.resonance=t+4;}
 }
 const visible=e=>words.some(w=>normalize(w.answer)===normalize(e.answer)||promptKey(w.prompt)===promptKey(e.prompt));
 // Words cleared earlier in this run that are not on the field; the vocabulary only fills up for the boss.
 function memories(n,skip=[],fill=false){
  const out=[],used=new Set(skip.map(normalize)),add=list=>{for(const e of list){if(out.length>=n)return;const k=normalize(e.answer);if(used.has(k)||visible(e)||letters(e.answer)<(fill?3:2))continue;used.add(k);out.push({prompt:e.prompt,answer:e.answer});}};
  add(shuffle(Object.entries(book?.met||{})).sort((a,b)=>(book.asked[a[0]]||0)-(book.asked[b[0]]||0)).map(x=>x[1]));if(fill)add(shuffle(vocab));return out;
 }
 function enter(e,kind,t,ctx){
  const w=ctx.spawn?.({state:'falling',y:12,countSpawn:false,skipMechanicHooks:true,prompt:e.prompt,answer:e.answer});if(!w)return;
  const typed=!!book.met[normalize(w.answer)]; // a word this run has not taught yet always shows half
  hide(w,kind==='echo'?firstLast(w.answer):e.gate===0||!typed?half(w.answer):e.gate===1?firstLast(w.answer):firstOnly(w.answer));mark(w,kind);
  slow(w,settings[kind==='recon'?'eternal_preservation':'echoes'].slowPct);due.memory=t+GAP;tip(kind,t);
 }

 // ---- Resonance: the field stands still and one memory is asked for ----
 const limit=a=>{const n=letters(a);return (n<=4?6:n<=7?8:n<=10?10:12)*settings.resonance.timePct/100;};
 function openPanel(){
  if(!lane)return;closePanel();const doc=lane.ownerDocument,make=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
  panel=make('div','ae-panel');panel.setAttribute('role','group');panel.setAttribute('aria-label','RESONANCE');
  // The inner sea: the Japanese stands in the eclipse, the typed letters on the horizon with their reflection.
  const world=make('div','ae-world'),ring=make('i','ae-ring'),shards=[];for(let k=0;k<12;k++){const s=make('i','ae-tick');s.style.setProperty('--a',k*30+'deg');s.appendChild(make('u'));ring.appendChild(s);shards.push(s);}
  const core=make('div','ae-core'),title=make('b','','RESONANCE'),jp=make('strong',ev.prompt.length>11?'is-xl':ev.prompt.length>6?'is-long':'',ev.prompt),time=make('em'),en=make('span','ae-typed is-empty','…'),msg=make('p','','前に打った単語を、思い出して。');msg.setAttribute('role','status');
  core.append(title,jp,time);world.append(make('i','ae-sea'),make('i','ae-flare'),ring,core,en,make('i','ae-abyss l'),make('i','ae-abyss r'));panel.append(world,make('i','ae-void'),msg);ev.ui={shards,en,time,msg,lit:12,typed:null};
  lane.appendChild(panel);lane.setAttribute('data-aeternum','resonance');
 }
 function show(text,empty=false){const e=ev?.ui?.en;if(!e)return;e.textContent=text;e.setAttribute('data-t',text);e.classList.toggle('is-empty',empty);e.classList.toggle('is-long',text.length>13);}
 function closePanel(){panel?.remove?.();panel=null;lane?.removeAttribute?.('data-aeternum');}
 const say=text=>{if(ev?.ui)ev.ui.msg.textContent=text;};
 function resolve(won,ctx={}){
  ev.phase=won?'won':'lost';ev.t=0;panel?.classList?.add(won?'is-won':'is-lost');if(ev.ui){show(ev.answer);ev.ui.time.textContent='';}
  if(won){learn(ev.prompt,ev.answer);say('…おぼえていてくれたのね。');ctx.hit?.({prompt:ev.prompt,answer:ev.answer},1);}else say('忘れてしまったのね。つづりを見て、おぼえましょう。');
 }
 // Runs before the simulation. true = the battlefield is stopped this frame.
 function event(dt,ctx={}){
  if(!active)return false;lane=ctx.field||lane;useVocabulary(ctx.vocabulary);
  if(!ev){
   if(!pending||ctx.quiet||ctx.blocked)return false;
   pending.wait+=dt;if(ctx.typing&&pending.wait<WAIT_INPUT)return false; // let them finish the word
   pending=null;const m=memories(1)[0];if(!m){due.resonance=last+4;return false;}
   book.asked[normalize(m.answer)]=(book.asked[normalize(m.answer)]||0)+1;
   const sec=limit(m.answer);ev={...m,phase:'lead',t:0,sec,left:sec,tries:0};tipEl?.remove();tipEl=null;openPanel();ctx.clearInput?.();ctx.notify?.('RESONANCE');
  }
  ctx.stop?.();ev.t+=dt;
  if(ev.phase==='lead'){if(ev.t>=LEAD){ev.phase='run';ev.t=0;}}
  else if(ev.phase==='run'){ev.left=Math.max(0,ev.left-dt);if(ev.left<=0)resolve(false,ctx);}
  else if(ev.phase==='won'){
   if(!ev.broke&&ev.t>=BREAK_AT){ // every crystal, and one rebuilt word (or one Echo)
    ev.broke=true;panel?.classList?.add('is-leaving');const all=words.filter(w=>w.bnKind==='crystal'||w.bnKind==='source'),memory=words.filter(w=>w.bnKind==='recon').sort((a,b)=>b.y-a.y)[0]||words.filter(w=>w.bnKind==='echo').sort((a,b)=>b.y-a.y)[0];
    if(memory)all.push(memory);debt=0;fx('wave',all.map(w=>w.el),panel);for(const w of all){sources.delete(w.id);ctx.shatter?.(w);if(!active)return true;}
    lane?.removeAttribute?.('data-aeternum');fx('stage',lane,crystals());
   }
   if(ev&&ev.t>=WON)finish(ctx);
  }else if(ev.t>=LOST){
   finish(ctx);debt=MAX_DEBT;while(debt>0){const v=victim();if(!v||v.state!=='falling')break;debt--;seal(v);}
   const hit=settings.resonance.damage;if(hit>0)ctx.damage?.(hit/10,'Resonance');return true;
  }
  if(ev?.ui&&panel){
   const lit=ev.phase==='lead'?12:ev.phase==='run'?Math.ceil(ev.left/ev.sec*12):ev.ui.lit;if(lit!==ev.ui.lit){ev.ui.lit=lit;ev.ui.shards.forEach((s,k)=>s.classList.toggle('is-out',k>=lit));panel.classList.toggle('is-low',lit<=3);}
   if(ev.phase==='lead'||ev.phase==='run'){const x=ev.left.toFixed(1);if(ev.ui.time.textContent!==x)ev.ui.time.textContent=x;const typed=String(ctx.typed||'').slice(0,28);if(typed!==ev.ui.typed){ev.ui.typed=typed;show(typed||'…',!typed);}}
  }
  return true;
 }
 function finish(ctx){ev=null;closePanel();due.resonance=last+settings.resonance.intervalSec;ctx.go?.();}
 // One answer. An almost right one may be corrected once.
 function submit(raw,ctx={}){
  if(!ev)return false;if(ev.phase!=='run'&&ev.phase!=='lead')return true;const typed=normalize(raw);if(!typed)return true;
  if(accepts(ev.prompt,ev.answer,typed)){resolve(true,ctx);return true;}
  if(settings.resonance.secondChance&&!ev.tries&&close(typed,normalize(ev.answer))<Infinity){ev.tries++;say('おしい！ もう一度だけ。');fx('close',panel);return true;}
  resolve(false,ctx);return true;
 }

 // Heart's Omertà and Lappi's Silence: crystals break, hidden words show their spelling, timers wait.
 function neutralize(t,list=[]){if(!active)return;for(const w of list.slice()){if(sealed(w))free(w,'cleansed');else unmark(w);}sources.clear();debt=0;pending=null;}
 function hold(t,dt){if(!active)return;const d=Math.max(0,Number(dt)||0);for(const k of Object.keys(due))due[k]+=d;for(const [id,at] of sources)sources.set(id,at+d);last=t;}
 // The Aeternum stages as designed: each one adds a mechanic and keeps the earlier ones.
 const ORDER=definitions.map(d=>d.id);
 const PRESET=Object.freeze([['5-1','Crystallization',1,34],['5-2','Resonance',2,38],['5-3','Assimilation',3,42],['5-4','Echoes',3,46],['5-5','Eternal Preservation',4,54]].map(([id,title,template,bossHp],i)=>Object.freeze({id,title,template,bossHp,mechanics:Object.freeze(ORDER.slice(0,i+1))})));
 root.RPG_AETERNUM=Object.freeze({start,reset,markSpawn,land,removed,clear,reveal,covered,sealed,sealedHit,altMatch,nearMiss,frame,event,submit,neutralize,hold,PRESET,
  active:()=>active,busy:()=>!!ev,firstLast,inspect:()=>({active,gate,debt,count,due:{...due},pending:!!pending,sources:[...sources],echoes:echoes.map(e=>({...e})),rebuild:rebuild.map(e=>({...e})),met:book?Object.keys(book.met).length:0,
   event:ev?{id:'resonance',phase:ev.phase,left:ev.left,sec:ev.sec,prompt:ev.prompt,answer:ev.answer,tries:ev.tries}:null})});
})(typeof window!=='undefined'?window:globalThis);
