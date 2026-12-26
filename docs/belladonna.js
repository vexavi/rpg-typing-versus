/* v209 Territory 4 · Belladonna: spelling and recall.
 *  4-1 Acqua in Bocca  some words hide their English spelling
 *  4-2 Inchiostro Nero some words are covered by black ink as they fall
 *  4-3 L'Informatore   an Informant and a Confidential Document, joined by a golden thread
 *  4-4 Il Libro Nero   words the player failed come back
 *  4-5 La Commissione  the boss calls three meetings (75 / 50 / 25 % HP), then Vendetta
 * Rules only: the engine passes its battlefield in. Ledger and Commission events stop the whole stage
 * clock, so no operator timer runs while the player cannot type normal words.
 * Hidden words keep their real answer in memory (word.answer); only the drawing is masked.
 */
(function(root){
 'use strict';
 const num=(key,label,min,max,step,def)=>({key,label,type:'number',min,max,step,default:def});
 const enable={key:'enabled',label:'Enabled',type:'boolean',default:false};
 const definitions=[
  {id:'acqua_in_bocca',label:'Acqua in Bocca',description:'Some words hide their English spelling. Players recall it from the Japanese. Clearing one before it lands deals bonus damage; landing costs HP and shows the spelling.',fields:[enable,num('chancePct','Chance (%)',0,100,1,25),num('maxActive','Maximum hidden words',1,5,1,2),num('bonusPct','Damage when cleared (%)',100,400,25,200),num('damage','Landing damage (displayed HP)',0,50,1,10),
   {key:'gentle',label:'Show about half the letters until the student has cleared the word once',type:'boolean',default:true}]},
  {id:'inchiostro_nero',label:'Inchiostro Nero',description:'The spelling starts visible, then black ink covers more letters in three steps. Landing costs HP and removes the ink.',fields:[enable,num('chancePct','Chance (%)',0,100,1,25),num('maxActive','Maximum inked words',1,5,1,2),num('stepSec','Time between ink steps (sec)',0.5,6,0.5,2),num('damage','Landing damage (displayed HP)',0,50,1,10)]},
  {id:'informatore',label:'L’Informatore',description:'A linked pair. Clear the Informant first to reveal and slow the Confidential Document, or clear the Document first to remove both for bonus damage.',fields:[enable,num('intervalSec','Time between pairs (sec)',8,120,1,20),num('slowPct','Document slowed after the Informant (%)',0,80,5,30),num('bonusPct','Damage when the Document is cleared first (%)',100,400,25,200),num('damage','Document landing damage (displayed HP)',0,50,1,15)]},
  {id:'libro_nero',label:'Il Libro Nero',description:'Everything stops and up to three words the player failed earlier in the run come back. The spelling is shown after a miss.',fields:[enable,num('intervalSec','Interval (sec)',15,180,1,40),num('count','Words',1,5,1,3),num('durationSec','Time limit (sec)',5,40,1,12),num('damage','Damage per word left (displayed HP)',0,50,1,5)]},
  {id:'commissione',label:'La Commissione',description:'At 75, 50 and 25 % HP the boss cannot be hurt until a meeting ends: Japanese only, then Black Ink, then everything together. After the last meeting words fall faster and appear more often (Vendetta).',fields:[enable,num('firstSec','First meeting (sec)',8,60,1,24),num('secondSec','Second meeting (sec)',8,60,1,18),num('finalSec','Final meeting (sec)',10,90,1,30),num('damage','Damage per word left (displayed HP)',0,50,1,10),num('maxDamage','Maximum damage per meeting (displayed HP)',0,100,5,30),num('vendettaFallPct','Vendetta: words fall faster (%)',0,100,5,25),num('vendettaSpawnPct','Vendetta: words appear more often (%)',0,100,5,20)]}
 ];
 for(const d of definitions)root.RPG_MECHANICS?.register({...d,modes:['story'],defaultEnabled:false});

 const HIDDEN=new Set(['omerta','ink','document']);
 const GATES=[.75,.5,.25],SPEED_CAP=1.6,FREE_TRIES=3,WAIT_INPUT=4,LEAD=1.2,BREATH=12,REVEAL=3,REVEAL_OK=.9;
 const isLetter=c=>/[a-z0-9]/i.test(c);
 const letters=s=>[...String(s||'')].filter(isLetter).length;
 const normalize=s=>String(s??'').replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC\u0060\u00B4]/g,"'").normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/[\u200B-\u200D\uFEFF]/g,'').trim().toLowerCase().replace(/\s+/g,' ').replace(/[.,!?;:\s]+$/g,''); // the same as normalizeAnswer of the engine
 const promptKey=s=>String(s??'').normalize('NFKC').replace(/[\s\u200B-\u200D\uFEFF]/g,'').toLowerCase();
 const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
 // Edits between two spellings; swapping two neighbouring letters counts as one.
 function distance(a,b){
  const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=0;j<=b.length;j++)d[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
   const same=a[i-1]===b[j-1]?0:1;d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+same);
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
  }
  return d[a.length][b.length];
 }
 const close=(typed,answer)=>{const n=letters(answer);if(typed.length<2||typed===answer)return Infinity;const k=distance(typed,answer);return k<=(n<8?1:n<12?2:3)?k:Infinity;};

 // Pictures live in belladonna-fx.js; the battle never depends on them.
 const fx=(name,...a)=>{try{return root.RPG_BELLADONNA_FX?.[name]?.(...a);}catch(_){}};

 // ---- which letters are shown: one boolean per character (spaces and marks always show) ----
 const chars=a=>[...String(a||'')];
 const firstOnly=a=>{let start=true;return chars(a).map(c=>{if(!isLetter(c)){start=/\s/.test(c)||start;return true;}const s=start;start=false;return s;});};
 const half=a=>{let i=0;return chars(a).map(c=>{if(isLetter(c))return (i++)%2===0;if(/\s/.test(c))i=0;return true;});};
 const none=a=>chars(a).map(c=>!isLetter(c));
 const prefix=(a,n)=>{let i=0;return chars(a).map(c=>isLetter(c)?(i++)<n:true);};
 const inkShown=(n,step,floor=1)=>Math.max(floor,Math.round(n-(n-1)*Math.min(3,step)/3));
 const anyHidden=s=>!!s&&s.includes(false);
 const either=(a,b)=>a.map((v,i)=>v||!!b?.[i]);
 function draw(el,answer,shown,ink,before=''){
  if(!el)return;const doc=el.ownerDocument||root.document,frag=doc.createDocumentFragment();let hidden=0;
  chars(answer).forEach((c,i)=>{const s=doc.createElement(shown[i]?'span':'i');if(shown[i])s.textContent=c===' '?'\u00a0':c;else{hidden++;s.className=ink?`bn-blot b${i%4}${before&&before[i]==='1'?' is-new':''}`:'bn-gap';}frag.appendChild(s);});
  el.replaceChildren(frag);el.classList?.toggle?.('bn-mask',true);
  el.setAttribute?.('aria-label',`${chars(answer).filter((c,i)=>shown[i]).join('')}, ${hidden} letters hidden`);
 }
 function plain(el,answer){if(!el)return;el.textContent=answer;el.classList?.remove?.('bn-mask');el.removeAttribute?.('aria-label');}

 // ---- state ----
 let active=false,settings={},last=0,due={},pair=null,lane=null,thread=null,gate=0,vendetta=false,pending=null,ev=null,panel=null,tipEl=null,tipUntil=0,words=[],book=null;
 let vocabRef=null,vocab=[],answersOf=new Map();
 const on=id=>settings[id]?.enabled===true;
 const klass=(w,c,v)=>w?.el?.classList?.toggle?.(c,!!v);
 // The run remembers failed and cleared words between stages; a new run starts a new book.
 function openBook(){const run=root.RPG_CONQUEST?.run;if(run){run.belladonna||={ledger:{},met:{},tips:{}};return run.belladonna;}return {ledger:{},met:{},tips:{}};}
 const store=()=>'rpgBelladonna:'+(root.ADVENTURE_PLAYER?.public_id||'guest');
 let known=null,knownKey='';
 function knownWords(){const k=store();if(!known||knownKey!==k){knownKey=k;known=new Set();try{const a=JSON.parse(root.localStorage.getItem(k)||'[]');if(Array.isArray(a))known=new Set(a.filter(x=>typeof x==='string').slice(-800));}catch(_){}}return known;}
 function learn(prompt,answer){
  const n=normalize(answer);if(!n||!book)return;book.met[n]={prompt,answer};
  const k=knownWords();if(!k.has(n)){k.add(n);try{root.localStorage.setItem(store(),JSON.stringify([...k].slice(-800)));}catch(_){}}
 }
 const gentle=()=>settings.acqua_in_bocca?.gentle!==false;
 const isNew=a=>gentle()&&!knownWords().has(normalize(a));
 function record(prompt,answer){if(!book)return;const n=normalize(answer),row=book.ledger[n]||={prompt,answer,n:0};row.n++;}
 const forgive=answer=>{if(book)delete book.ledger[normalize(answer)];};
 function useVocabulary(list){
  if(!Array.isArray(list)||list===vocabRef)return;vocabRef=list;vocab=[];answersOf=new Map();
  for(const w of list){const prompt=String(w?.prompt??'').trim(),answer=String(w?.answer??'').trim(),n=normalize(answer);if(!prompt||!n)continue;vocab.push({prompt,answer});const k=promptKey(prompt);(answersOf.get(k)||answersOf.set(k,new Set()).get(k)).add(n);}
 }
 // Two English words with the same Japanese (店: store / shop): a hidden word accepts either.
 const accepts=(prompt,answer,typed)=>typed===normalize(answer)||!!answersOf.get(promptKey(prompt))?.has(typed);

 function reset(){
  if(active)fx('off');closePanel();ev=null;pending=null;active=false;settings={};last=0;due={};pair=null;gate=0;vendetta=false;words=[];book=null;
  thread?.remove?.();thread=null;tipEl?.remove?.();tipEl=null;tipUntil=0;lane?.removeAttribute?.('data-belladonna');lane=null;
 }
 // keep: the same battle goes on (a revive), so meetings already held are not called again.
 function start(mode,id,t=0,{keep=false}={}){
  const was=keep&&active?{gate,vendetta}:null;reset();if(mode!=='story'||!/^4-[1-9]\d*$/.test(String(id)))return;
  for(const d of definitions){settings[d.id]={};for(const f of d.fields){const v=root.RPG_BALANCE?.mechanic(d.id,f.key,f.default)??f.default;
   settings[d.id][f.key]=f.type==='boolean'?v===true:typeof v==='number'&&Number.isFinite(v)?Math.min(f.max,Math.max(f.min,f.step===1?Math.round(v):v)):f.default;}}
  // The ledger already writes from 4-1 on, even where its own event is off.
  active=true;book=openBook();last=t;if(was)({gate,vendetta}=was);due={informatore:t+8,libro_nero:t+settings.libro_nero.intervalSec};
 }

 // ---- words on the field ----
 const eligible=w=>w&&w.state==='falling'&&w.answerEl&&!w.bnKind&&!w.operatorHexSummoned&&!w.chainHexed&&!w.foxfireHidden&&!w.ex2Hacked&&!w.ex3ExpiredGhost&&!w.s5Permafrost&&!w.challengeComet&&!w.ex1Highlighted&&!w.heartReturned&&letters(w.answer)>=3;
 const covered=w=>!!w&&HIDDEN.has(w.bnKind)&&anyHidden(w.bnShown);
 // Words off the field for a moment (Tavi's rewind) cannot be typed, so no hint or near miss is about them.
 const typable=w=>!w.foxfireHidden&&!w.ex2Hacked&&!w.ex3ExpiredGhost&&!w.s5Permafrost;
 function paint(w){
  const key=w.bnShown.map(v=>v?1:0).join(''),before=w.bnKey||'';if(key===before)return;w.bnKey=key;
  if(anyHidden(w.bnShown))draw(w.answerEl,w.answer,w.bnShown,w.bnKind==='ink',before);else plain(w.answerEl,w.answer);
 }
 function mark(w,kind,shown){w.bnKind=kind;w.bnShown=shown;w.bnExtra=shown.map(()=>false);w.bnTries=0;klass(w,'bn-'+kind,true);paint(w);fx('dress',w.el,kind);}
 // Back to an ordinary, fully visible word.
 function unmark(w){if(!w?.bnKind)return;klass(w,'bn-'+w.bnKind,false);plain(w.answerEl,w.answer);fx('undress',w.el);delete w.bnKind;delete w.bnShown;delete w.bnExtra;delete w.bnKey;delete w.bnInkAt;}
 function markSpawn(w,list,t=last){
  if(!active||ev||!eligible(w))return;words=list;
  const twin=list.some(x=>x!==w&&normalize(x.answer)===normalize(w.answer));if(twin)return; // its spelling is already on screen
  let roll=Math.random()*100;
  for(const [id,kind] of [['acqua_in_bocca','omerta'],['inchiostro_nero','ink']]){
   const s=settings[id];if(!on(id)||list.filter(x=>x.bnKind===kind).length>=s.maxActive)continue;
   if(roll>=s.chancePct){roll-=s.chancePct;continue;}
   if(kind==='omerta')mark(w,kind,isNew(w.answer)?half(w.answer):firstOnly(w.answer));
   else{mark(w,kind,chars(w.answer).map(()=>true));w.bnInkAt=t;w.bnFloor=isNew(w.answer)?Math.ceil(letters(w.answer)/2):1;}
   tip(kind,t);return;
  }
 }
 function reveal(w){if(!covered(w))return false;if(pair?.doc===w.id){const i=words.find(x=>x.id===pair.inf);if(i)unmark(i);pair=null;}unmark(w);return true;}
 function openLetter(w){const i=w.bnShown.indexOf(false);if(i<0)return;w.bnExtra[i]=true;w.bnShown[i]=true;paint(w);klass(w,'bn-hint',true);setTimeout(()=>klass(w,'bn-hint',false),700);}
 // The player typed this word. Returns its damage multiplier and any word that leaves with it.
 function clear(w){
  if(!active||!w)return null;learn(w.prompt,w.answer);forgive(w.answer);
  const out={mult:1,remove:[],note:''},who=id=>words.find(x=>x.id===id)?.el;
  if(w.bnKind==='omerta'||w.bnKind==='ink')fx('opened',w.el,w.bnKind);
  if(w.bnKind==='omerta'){out.mult=settings.acqua_in_bocca.bonusPct/100;out.note='SECRET KEPT · BONUS DAMAGE';}
  if(pair&&w.id===pair.inf){
   const d=words.find(x=>x.id===pair.doc);pair=null;
   if(d){unmark(d);klass(d,'bn-exposed',true);fx('informed',w.el,d.el);d.fallMult=(d.fallMult||1)*(1-settings.informatore.slowPct/100);out.note='INFORMANT TALKED · DOCUMENT REVEALED';}
  }else if(pair&&w.id===pair.doc){fx('seized',w.el,who(pair.inf));out.mult=settings.informatore.bonusPct/100;out.remove.push(pair.inf);out.note='DOCUMENT SEIZED · BONUS DAMAGE';pair=null;}
  return out;
 }
 // Any other way a word leaves the field (operator clears, Heart's escorts).
 function removed(w){if(!active||!w||!pair)return;
  if(w.id===pair.inf){const d=words.find(x=>x.id===pair.doc);pair=null;if(d)unmark(d);}
  else if(w.id===pair.doc){const i=words.find(x=>x.id===pair.inf);pair=null;if(i)unmark(i);}
 }
 // Returns the damage of a hidden word that reached the stack (displayed HP).
 function land(w){
  if(!active||!w?.bnKind)return 0;const kind=w.bnKind;
  if(kind==='informant'){return 0;} // it can still be typed on the stack
  const hit=kind==='omerta'?settings.acqua_in_bocca.damage:kind==='ink'?settings.inchiostro_nero.damage:settings.informatore.damage;
  record(w.prompt,w.answer);
  if(pair?.doc===w.id){const i=words.find(x=>x.id===pair.inf);pair=null;if(i)unmark(i);}
  unmark(w);klass(w,'bn-fell',true);fx('fell',w.el,kind);setTimeout(()=>klass(w,'bn-fell',false),1600);
  return hit;
 }
 const altMatch=(typed,list)=>active?list.filter(w=>covered(w)&&typable(w)&&accepts(w.prompt,w.answer,typed)).sort((a,b)=>b.y-a.y)[0]||null:null;
 // A wrong answer that is almost right for a hidden word costs nothing and shows one more letter.
 function nearMiss(raw,list){
  if(!active)return null;list=list.filter(typable);const typed=normalize(raw),secret=list.filter(covered);if(!secret.length)return null;
  const best=secret.map(w=>({w,k:close(typed,normalize(w.answer))})).filter(x=>x.k<Infinity&&x.w.bnTries<FREE_TRIES).sort((a,b)=>a.k-b.k||b.w.y-a.w.y)[0];
  const seen=Math.min(Infinity,...list.filter(w=>!covered(w)).map(w=>close(typed,normalize(w.answer))));
  if(best&&best.k<seen){best.w.bnTries++;record(best.w.prompt,best.w.answer);openLetter(best.w);return 'SO CLOSE! One more letter.';}
  if(secret.length===1&&seen===Infinity)record(secret[0].prompt,secret[0].answer);
  return null;
 }

 // ---- short explanation the first time each mechanic appears in a run ----
 const TIPS={omerta:['ACQUA IN BOCCA','日本語を見て、かくれたつづりを思い出そう'],ink:['INCHIOSTRO NERO','インクでかくれる前に、つづりをおぼえよう'],pair:['L’INFORMATORE','INFORMANT を先に打つとヒント。DOCUMENT を先に打つと大ダメージ'],vendetta:['VENDETTA','単語が速くなる！']};
 function tip(id,t){
  if(!lane||!book||book.tips[id])return;book.tips[id]=true;const [a,b]=TIPS[id],doc=lane.ownerDocument;
  tipEl?.remove();tipEl=doc.createElement('div');tipEl.className='bn-tip';tipEl.setAttribute('role','status');
  const s=doc.createElement('b'),p=doc.createElement('span');s.textContent=a;p.textContent=b;tipEl.append(s,p);(lane.closest?.('.battlefield')?.querySelector?.('.bossInner')||lane).appendChild(tipEl);tipUntil=t+6;
 }

 // ---- one frame of ordinary battle ----
 function frame(t,ctx={}){
  if(!active)return;words=ctx.words||[];lane=ctx.field||lane;fx('stage',lane);useVocabulary(ctx.vocabulary);last=t;
  if(tipEl&&t>=tipUntil){tipEl.remove();tipEl=null;}
  for(const w of words)if(w.bnKind==='ink'&&w.state==='falling'){
   const n=letters(w.answer),step=Math.floor((t-w.bnInkAt)/settings.inchiostro_nero.stepSec+1e-6);
   w.bnShown=either(prefix(w.answer,inkShown(n,step,w.bnFloor)),w.bnExtra);paint(w);
  }
  if(pair&&(!words.some(w=>w.id===pair.inf)||!words.some(w=>w.id===pair.doc)))pair=null;
  if(on('informatore')&&!pair&&!pending&&t>=due.informatore&&!ctx.paused&&ctx.recall!==true)sendPair(t,ctx);
  drawThread(ctx.scale||1);
  if(on('libro_nero')&&!pending&&t>=due.libro_nero){if(Object.keys(book.met).length+Object.keys(book.ledger).length>=2)pending={id:'libro_nero',wait:0};else due.libro_nero=t+5;}
 }
 function sendPair(t,ctx){
  const h=ctx.height||420,stack=words.reduce((n,w)=>n+(w.state==='landed'?30:0),0);
  if(h-stack<150||words.some(w=>w.state==='falling'&&w.y<44))return; // wait for room at the top
  const used=new Set(words.map(w=>normalize(w.answer))),pool=shuffle(vocab.filter(v=>!used.has(normalize(v.answer))));
  const doc=pool.find(v=>letters(v.answer)>=5)||pool.find(v=>letters(v.answer)>=3),inf=doc&&pool.find(v=>normalize(v.answer)!==normalize(doc.answer)&&promptKey(v.prompt)!==promptKey(doc.prompt));
  if(!doc||!inf){due.informatore=t+5;return;}
  const a=ctx.spawn?.({state:'falling',y:-30,countSpawn:false,skipMechanicHooks:true,prompt:inf.prompt,answer:inf.answer});if(!a)return;
  const b=ctx.spawn?.({state:'falling',y:-66,countSpawn:false,skipMechanicHooks:true,prompt:doc.prompt,answer:doc.answer});
  due.informatore=t+settings.informatore.intervalSec;if(!b||!b.answerEl)return;
  mark(a,'informant',chars(a.answer).map(()=>true));mark(b,'document',isNew(b.answer)?half(b.answer):firstOnly(b.answer));
  pair={inf:a.id,doc:b.id};tip('pair',t);
 }
 function drawThread(k){
  const a=pair&&words.find(w=>w.id===pair.inf),b=pair&&words.find(w=>w.id===pair.doc);
  if(!a||!b||!lane||!typable(a)||!typable(b)){if(thread){thread.remove();thread=null;}return;}
  if(!thread||!thread.isConnected){thread=lane.ownerDocument.createElement('div');thread.className='bn-thread';thread.setAttribute('aria-hidden','true');lane.appendChild(thread);}
  const top=Math.min(a.y,b.y)+15,bottom=Math.max(a.y,b.y)+15;
  thread.style.transform=`translate3d(0,${(top*k).toFixed(1)}px,0)`;thread.style.height=`${Math.max(0,(bottom-top)*k).toFixed(1)}px`;
 }

 // ---- Ledger and Commission: a panel over the stopped field ----
 const card=(e,kind,shown,extra={})=>({prompt:e.prompt,answer:e.answer,kind,shown,done:false,tries:0,...extra});
 const partial=a=>isNew(a)?half(a):firstOnly(a);
 function pick(n,exclude,{failed=false,seen=true}={}){
  const out=[],used=new Set(exclude),add=list=>{for(const e of list){if(out.length>=n)return;const k=normalize(e.answer),p='jp:'+promptKey(e.prompt);if(used.has(k)||used.has(p)||letters(e.answer)<2)continue;used.add(k);used.add(p);out.push(e);}};
  if(failed)add(shuffle(Object.values(book.ledger)).sort((a,b)=>b.n-a.n));
  if(seen)add(shuffle(Object.values(book.met)));add(shuffle(vocab));return out;
 }
 const taken=list=>list.flatMap(e=>[normalize(e.answer),'jp:'+promptKey(e.prompt)]);
 function build(p){
  if(p.id==='libro_nero'){const s=settings.libro_nero;return {title:'IL LIBRO NERO',sub:'まちがえた単語を思い出そう',sec:s.durationSec,each:s.damage,max:1000,immune:false,cards:pick(s.count,[],{failed:true}).map(e=>card(e,'ledger',partial(e.answer)))};}
  const s=settings.commissione,base={each:s.damage,max:s.maxDamage,immune:true,meeting:p.meeting};
  if(p.meeting===0)return {...base,title:'FIRST MEETING',sub:'日本語だけを見て、英語を打とう',sec:s.firstSec,cards:pick(3,[]).map(e=>card(e,'blind',none(e.answer)))};
  if(p.meeting===1)return {...base,title:'SECOND MEETING',sub:'インクでかくれる前に、おぼえて打とう',sec:s.secondSec,cards:pick(4,[],{seen:false}).map(e=>card(e,'ink',chars(e.answer).map(()=>true)))};
  const old=pick(1,[],{failed:true}),rest=pick(4,taken(old)),[o,k,i,d]=rest,cards=[];
  if(o)cards.push(card(o,'omerta',partial(o.answer)));if(k)cards.push(card(k,'ink',chars(k.answer).map(()=>true)));
  if(i&&d)cards.push(card(i,'informant',chars(i.answer).map(()=>true)),card(d,'document',partial(d.answer)));
  if(old[0])cards.push(card(old[0],'ledger',partial(old[0].answer)));
  return {...base,title:'FINAL MEETING',sub:'これまでのすべてを使おう',sec:s.finalSec,cards};
 }
 const CHIP={ledger:'LEDGER',blind:'RECALL',ink:'INK',omerta:'HIDDEN',informant:'INFORMANT',document:'DOCUMENT'};
 function openPanel(){
  if(!lane)return;const doc=lane.ownerDocument,make=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};closePanel();
  const meeting=ev.id==='commissione';panel=make('div','bn-panel '+(meeting?'bn-council':'bn-book')+(ev.cards.length>4?' is-full':''));panel.dataset.event=ev.id;panel.setAttribute('role','group');panel.setAttribute('aria-label',ev.title);
  const head=make('header'),h=make('b','',ev.title),time=make('span','bn-time'),sub=make('small','',ev.sub),track=make('div','bn-track'),bar=make('i','bn-bar'),rose=make('i','bn-rose'),list=make('ol'),msg=make('p','bn-msg');
  msg.setAttribute('role','status');track.append(bar,rose);
  if(meeting){const seats=make('span','bn-seats');for(let k=0;k<3;k++)seats.appendChild(make('i',k<ev.meeting?'is-past':k===ev.meeting?'is-now':''));head.append(make('em','','LA COMMISSIONE'),seats);}
  head.append(h,time,sub);
  ev.cards.forEach((c,k)=>{const li=make('li','bn-card is-'+c.kind),jp=make('span','bn-jp',c.prompt),en=make('span','bn-en'),chip=make('em','',CHIP[c.kind]);li.style.animationDelay=(.22+k*.07).toFixed(2)+'s';li.append(jp,en,chip);list.appendChild(li);c.li=li;c.en=en;c.key='';c.seen='';});
  panel.append(make('i','bn-crest'),make('i','bn-ribbon'),head,track,list,msg);ev.ui={time,bar,rose,msg,width:0,track};lane.appendChild(panel);lane.setAttribute('data-belladonna','event');paintCards();if(meeting)fx('barrier',true);
 }
 function closePanel(){panel?.remove?.();panel=null;if(lane){if(vendetta)lane.setAttribute('data-belladonna','vendetta');else lane.removeAttribute?.('data-belladonna');}}
 function paintCards(){for(const c of ev.cards){
  const shown=ev.phase==='reveal'||c.done?null:c.shown,key=(c.done?'d':ev.phase==='reveal'?'r':'')+(shown?shown.map(v=>v?1:0).join(''):'')+c.tries;if(!c.en||key===c.key)continue;c.key=key;
  if(!shown){plain(c.en,c.answer);c.li.classList.toggle('is-done',c.done);c.li.classList.toggle('is-missed',!c.done);}
  else if(c.kind==='blind'&&!c.tries){c.en.textContent='?';c.en.setAttribute('aria-label','no hint');}
  else{const now=shown.map(v=>v?1:0).join('');draw(c.en,c.answer,shown,c.kind==='ink',c.seen);c.seen=now;}
 }}
 const say=text=>{if(ev?.ui)ev.ui.msg.textContent=text;};
 function begin(){
  const p=pending;pending=null;const e=build(p);
  if(!e.cards.length){if(p.id==='commissione')nextGate();else due.libro_nero=last+settings.libro_nero.intervalSec;return false;}
  ev={id:p.id,phase:'lead',t:0,left:e.sec,...e};tipEl?.remove();tipEl=null;openPanel();return true;
 }
 function nextGate(){gate++;fx('barrier',false);if(gate>=GATES.length&&!vendetta){vendetta=true;lane?.setAttribute?.('data-belladonna','vendetta');if(!fx('vendetta',true))tip('vendetta',last);}}
 function settle(){ev.phase='reveal';ev.t=0;ev.failed=ev.cards.filter(c=>!c.done);for(const c of ev.failed)record(c.prompt,c.answer);say(ev.failed.length?'つづりを見ておぼえよう':'PERFECT!');paintCards();panel?.classList?.add(ev.failed.length?'is-failed':'is-won');}
 // Runs before the simulation. true = the battlefield is stopped this frame.
 function event(dt,ctx={}){
  if(!active)return false;lane=ctx.field||lane;useVocabulary(ctx.vocabulary);
  if(!ev){
   if(!pending)return false;
   if(pending.id==='libro_nero'&&ctx.quiet)return false;
   if(ctx.blocked)return false;
   pending.wait+=dt;if(ctx.typing&&pending.wait<WAIT_INPUT)return false; // let them finish the word
   if(!begin())return false;ctx.clearInput?.();ctx.notify?.(ev.title);
  }
  ctx.stop?.();ev.t+=dt;
  if(ev.phase==='lead'){if(ev.t>=LEAD){ev.phase='run';ev.t=0;}}
  else if(ev.phase==='run'){
   ev.left=Math.max(0,ev.left-dt);
   for(const c of ev.cards)if(c.kind==='ink'&&!c.done){const n=letters(c.answer),step=Math.floor(ev.t/settings.inchiostro_nero.stepSec+1e-6);c.shown=either(prefix(c.answer,step>=4?0:inkShown(n,step)),c.extra);}
   if(ev.cards.every(c=>c.done)||ev.left<=0)settle();
  }else if(ev.t>=(ev.failed.length?REVEAL:REVEAL_OK)){
   const done=ev,hit=Math.min(done.max,done.failed.length*done.each);ev=null;closePanel();
   if(done.id==='commissione'){nextGate();due.libro_nero=Math.max(due.libro_nero,last+BREATH);} // never two panels in a row
   else due.libro_nero=last+settings.libro_nero.intervalSec;
   ctx.go?.();if(hit>0)ctx.damage?.(hit/10,done.id==='commissione'?'La Commissione':'Il Libro Nero');
   return true;
  }
  if(panel){const left=ev.phase==='reveal'?0:ev.left,text=left.toFixed(1)+'s';if(ev.ui.time.textContent!==text)ev.ui.time.textContent=text;const part=left/ev.sec;ev.ui.bar.style.transform=`scaleX(${part.toFixed(3)})`;ev.ui.width||=ev.ui.track.clientWidth||0;ev.ui.rose.style.transform=`translate3d(${(part*ev.ui.width).toFixed(1)}px,0,0)`;paintCards();}
  return true;
 }
 // An answer typed while a panel is open. Wrong answers cost nothing here: a word left over does.
 function submit(raw,ctx={}){
  if(!ev)return false;if(ev.phase==='reveal')return true;const typed=normalize(raw);if(!typed)return true;
  const c=ev.cards.find(x=>!x.done&&normalize(x.answer)===typed)||ev.cards.find(x=>!x.done&&x.kind!=='informant'&&accepts(x.prompt,x.answer,typed));
  if(c){
   c.done=true;learn(c.prompt,c.answer);forgive(c.answer);let mult=1;
   const other=ev.cards.find(x=>!x.done&&x.kind===(c.kind==='document'?'informant':c.kind==='informant'?'document':''));
   if(c.kind==='document'&&other){other.done=true;mult=settings.informatore.bonusPct/100;say('DOCUMENT SEIZED!');}
   else if(c.kind==='informant'&&other){other.shown=chars(other.answer).map(()=>true);say('The Informant talked.');}
   else{if(c.kind==='omerta')mult=settings.acqua_in_bocca.bonusPct/100;say('○ '+c.answer);}
   paintCards();ctx.hit?.(c,ev.immune?0:mult);return true;
  }
  const near=ev.cards.filter(x=>!x.done&&anyHidden(x.shown)).map(x=>({x,k:close(typed,normalize(x.answer))})).filter(x=>x.k<Infinity).sort((a,b)=>a.k-b.k)[0]?.x;
  if(near){near.tries++;const i=near.shown.indexOf(false);near.shown=near.shown.slice();near.shown[i]=true;(near.extra||=near.shown.map(()=>false))[i]=true;say('おしい！ もう1文字ヒント');paintCards();}
  else say('× '+String(raw).slice(0,24));
  return true;
 }

 // ---- boss gates, Vendetta ----
 // The boss cannot drop below the next meeting's HP; the meeting starts when it gets there.
 const floorHp=max=>active&&on('commissione')&&gate<GATES.length?Math.round(max*GATES[gate]*10)/10:0;
 function reached(){if(active&&!ev&&pending?.id!=='commissione'&&gate<GATES.length)pending={id:'commissione',meeting:gate,wait:0};}
 // Heat already speeds words up; together they never pass 1.6×.
 const capped=(pct,heat)=>vendetta?Math.max(1,Math.min(1+pct/100,SPEED_CAP/Math.max(1,heat||1))):1;
 const fallMult=()=>capped(settings.commissione?.vendettaFallPct||0,root.RPG_BALANCE?.storyScale?.()?.fall);
 const spawnMult=()=>capped(settings.commissione?.vendettaSpawnPct||0,root.RPG_BALANCE?.storyScale?.()?.spawn);

 // Heart's Omertà and Lappi's Silence: hidden words show their spelling and the timers wait.
 function neutralize(t,list=[]){if(!active)return;pair=null;for(const w of list)unmark(w);if(pending?.id==='libro_nero')pending=null;drawThread(1);}
 function hold(t,dt){if(!active)return;const d=Math.max(0,Number(dt)||0);for(const k of Object.keys(due))due[k]+=d;for(const w of words)if(w.bnInkAt!==undefined)w.bnInkAt+=d;last=t;}
 // The Belladonna stages as designed: each one adds a mechanic and keeps the earlier ones.
 const ORDER=definitions.map(d=>d.id);
 const PRESET=Object.freeze([['4-1','Acqua in Bocca',1,30],['4-2','Inchiostro Nero',2,34],['4-3','L’Informatore',3,38],['4-4','Il Libro Nero',4,44],['4-5','La Commissione',5,60]].map(([id,title,template,bossHp],i)=>Object.freeze({id,title,template,bossHp,mechanics:Object.freeze(ORDER.slice(0,i+1))})));
 // Reading and drawing helpers the other hard regions share.
 const tools=Object.freeze({isLetter,letters,normalize,promptKey,shuffle,distance,close,chars,firstOnly,half,none,anyHidden,draw,plain,
  knows:a=>knownWords().has(normalize(a)),
  remember(answer){const n=normalize(answer),k=knownWords();if(!n||k.has(n))return;k.add(n);try{root.localStorage.setItem(store(),JSON.stringify([...k].slice(-800)));}catch(_){}}});
 root.RPG_BELLADONNA=Object.freeze({tools,start,reset,markSpawn,land,removed,clear,reveal,covered,altMatch,nearMiss,frame,event,submit,floorHp,reached,fallMult,spawnMult,neutralize,hold,PRESET,
  active:()=>active,busy:()=>!!ev,distance,close,inspect:()=>({active,gate,vendetta,due:{...due},pair:pair&&{...pair},pending:pending&&{...pending},event:ev?{id:ev.id,phase:ev.phase,left:ev.left,meeting:ev.meeting,cards:ev.cards.map(c=>({prompt:c.prompt,answer:c.answer,kind:c.kind,done:c.done,shown:c.shown.map(v=>v?1:0).join('')}))}:null,ledger:book?JSON.parse(JSON.stringify(book.ledger)):{},met:book?Object.keys(book.met).length:0})});
})(typeof window!=='undefined'?window:globalThis);
