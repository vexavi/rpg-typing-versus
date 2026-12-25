/* v213 Territory 6 · Lunacorte: a hunt on an opera stage.
 *  6-1 Fiuto del Lupo  a Japanese prompt and three English candidates: find the prey before the wolf does
 *  6-2 Le Due Lame     Crimson (the right answer) wins the wolf; the Silver Sword ends the hunt but gives it away
 *  6-3 Il Branco       three wolves; each one on the player's side slows the words, each one on hers speeds them up
 *  6-4 Ti Conosco      she learns the player's habits and changes the next hunt
 *  6-5 Catastrofe      at 50 % HP a best-of-three for the whole pack, then Delirio
 * Rules only. The engine passes its battlefield in through RPG_HARD; pictures live in lunacorte-fx.js.
 * Word kinds: prey (its Japanese is hidden) · silver (the Silver Sword).
 */
(function(root){
 'use strict';
 const num=(key,label,min,max,step,def)=>({key,label,type:'number',min,max,step,default:def});
 const enable={key:'enabled',label:'Enabled',type:'boolean',default:false};
 const definitions=[
  {id:'fiuto_del_lupo',label:'Fiuto del Lupo',description:'A hunt: one Japanese prompt and three English words. The right one first clears all three for bonus damage. Another one first brings the wolf closer. When the wolf arrives the player loses HP.',fields:[enable,num('intervalSec','Time between hunts (sec)',5,120,1,14),num('durationSec','Hunt time (sec)',4,30,1,8),num('advanceSec','Wolf moves closer after another word (sec)',0,8,1,2),num('bonusPct','Damage when the right word is first (%)',100,400,25,200),num('damage','Damage when the wolf arrives (displayed HP)',0,50,1,10)]},
  {id:'due_lame',label:'Le Due Lame',description:'Every hunt also has a Silver Sword word. Typing it ends the hunt safely, but the wolf joins the boss. The right answer wins the wolf for the player. A wolf changes how fast words fall.',fields:[enable,num('wolfPct','Fall speed change per wolf (%)',0,20,1,5)]},
  {id:'il_branco',label:'Il Branco',description:'The pack has three wolves instead of one. When all three have chosen a side, each new result replaces the oldest.',fields:[enable]},
  {id:'ti_conosco',label:'Ti Conosco',description:'The boss learns. Using the Silver Sword twice in a row locks it at the start of the next hunt. Winning twice brings a fourth word, and winning again brings look-alike spellings. One change per hunt.',fields:[enable,num('lockSec','Silver Sword locked for (sec)',1,8,1,4)]},
  {id:'catastrofe',label:'Catastrofe',description:'At 50 % HP: up to three hunts in a row, and two wins take the whole pack. Player: the boss loses HP and the stacked words are cleared. Boss: a frenzy of faster and more words. Then Delirio: words slow down and the boss takes more damage.',fields:[enable,num('strikePct','Boss HP lost when the player wins (% of max)',0,50,1,15),num('frenzySec','Frenzy (sec)',4,30,1,10),num('frenzyFallPct','Frenzy: words fall faster (%)',0,60,5,25),num('frenzySpawnPct','Frenzy: more words (%)',0,60,5,20),num('delirioSec','Delirio (sec)',2,20,1,6),num('delirioSlowPct','Delirio: words fall slower (%)',0,80,5,30),num('delirioPct','Delirio: damage to the boss (%)',100,300,10,150)]}
 ];
 for(const d of definitions)root.RPG_MECHANICS?.register({...d,modes:['story'],defaultEnabled:false});

 const T=root.RPG_BELLADONNA?.tools;if(!T)return;
 const {letters,normalize,promptKey,shuffle,distance}=T;
 const SPEED_CAP=1.6,ROW=34,PUSH=300,GAP=1.4,WAIT_INPUT=4,INTRO=2.6,SLOW=.66,HALF=.5;
 const fx=(name,...a)=>{try{return root.RPG_LUNACORTE_FX?.[name]?.(...a);}catch(_){}};
 // Words students mix up. Used for look-alike hunts when the word list has nothing close enough.
 const LOOKALIKE=[
  [['write','書く'],['white','白い'],['right','右の']],[['walk','歩く'],['work','働く'],['talk','話す']],[['buy','買う'],['by','～のそばに'],['boy','男の子']],[['hear','聞こえる'],['here','ここに'],['hair','かみの毛']],[['book','本'],['look','見る'],['cook','料理する']],
  [['sea','海'],['see','会う'],['she','彼女は']],[['meet','出会う'],['meat','肉'],['mean','意味する']],[['son','息子'],['sun','太陽'],['soon','すぐに']],[['four','4'],['for','～のために'],['far','遠くに']],[['there','そこに'],['their','彼らの'],['three','3']],
  [['quiet','静かな'],['quite','かなり'],['quick','すばやい']],[['thing','こと'],['think','考える'],['thank','感謝する']],[['live','住む'],['leave','去る'],['life','生活']],[['know','知っている'],['now','今'],['new','新しい']],[['week','週'],['weak','弱い'],['wake','目が覚める']],
  [['ship','船'],['sheep','羊'],['shop','店']],[['light','光'],['night','夜'],['fight','たたかう']],[['read','読む'],['red','赤い'],['ready','準備ができて']],[['bag','かばん'],['bug','虫'],['big','大きい']],[['house','家'],['horse','馬'],['hours','時間']],
  [['want','ほしい'],['went','行った'],['won','勝った']],[['eat','食べる'],['ate','食べた'],['eight','8']],[['cap','ぼうし'],['cup','カップ'],['cut','切る']],[['hat','帽子'],['hot','暑い'],['hit','打つ']],[['bird','鳥'],['birth','誕生'],['third','3番目の']]];

 // ---- state ----
 let active=false,settings={},last=0,due=Infinity,words=[],lane=null,book=null,vocabRef=null,vocab=[];
 let hunt=null,wait=null,pack=[],log=[],asked=[],cat=null,mood='',moodLeft=0,ev=null,panel=null,tipEl=null,tipUntil=0,serial=0;
 const on=id=>settings[id]?.enabled===true;
 const has=(w,c)=>!!w?.el?.classList?.contains?.(c);
 const klass=(w,c,v)=>w?.el?.classList?.toggle?.(c,!!v);
 const onField=w=>!w.foxfireHidden&&!w.ex2Hacked&&!w.ex3ExpiredGhost&&!w.s5Permafrost;
 function openBook(){const run=root.RPG_CONQUEST?.run;if(run){run.lunacorte||={tips:{}};return run.lunacorte;}return {tips:{}};}
 function useVocabulary(list){
  if(!Array.isArray(list)||list===vocabRef)return;vocabRef=list;vocab=[];
  for(const w of list){const prompt=String(w?.prompt??'').trim(),answer=String(w?.answer??'').trim();if(prompt&&normalize(answer))vocab.push({prompt,answer});}
 }
 // Two prompts share a meaning when any of their parts is the same (話す、しゃべる / 話す): never both in one hunt.
 const senses=p=>String(p).normalize('NFKC').replace(/\([^)]*\)/g,'').split(/[、,\/・;。]/).map(s=>s.replace(/^[\s.…~〜～]+[をにへがとではも]?/,'').replace(/[\s.…~〜～]/g,'')).filter(Boolean);
 const related=(a,b)=>{const A=senses(a),B=senses(b);return promptKey(a)===promptKey(b)||A.some(x=>B.includes(x));};
 function reset(){
  if(active)fx('off');closePanel();active=false;settings={};last=0;due=Infinity;words=[];book=null;hunt=wait=cat=ev=null;pack=[];log=[];asked=[];mood='';moodLeft=0;
  tipEl?.remove?.();tipEl=null;tipUntil=0;lane?.removeAttribute?.('data-lunacorte');lane=null;
 }
 // keep: the same battle goes on (a revive): the pack and a finished Catastrofe stay as they are.
 function start(mode,id,t=0,{keep=false}={}){
  const was=keep&&active?{pack:pack.slice(),log:log.slice(),done:!!cat?.done}:null;reset();if(mode!=='story'||!/^6-[1-9]\d*$/.test(String(id)))return;
  for(const d of definitions){settings[d.id]={};for(const f of d.fields){const v=root.RPG_BALANCE?.mechanic(d.id,f.key,f.default)??f.default;
   settings[d.id][f.key]=f.type==='boolean'?v===true:typeof v==='number'&&Number.isFinite(v)?Math.min(f.max,Math.max(f.min,f.step===1?Math.round(v):v)):f.default;}}
  active=true;book=openBook();last=t;due=t+Math.min(8,settings.fiuto_del_lupo.intervalSec);if(was){pack=was.pack;log=was.log;if(was.done)cat={done:true};}
 }

 // ---- the pack ----
 const wolves=()=>on('due_lame')||on('il_branco')||on('catastrofe');
 const places=()=>on('il_branco')||on('catastrofe')?3:1;
 const count=side=>pack.filter(s=>s===side).length;
 function join(side){if(!wolves())return;if(pack.length>=places())pack.shift();pack.push(side);tip('pack',last);fx('pack',pack.slice(),places(),side,pct());}
 const pct=()=>(count('boss')-count('player'))*(settings.due_lame?.wolfPct||0)/100;

 // ---- one hunt ----
 function decoysFor(target,n,near){
  const bad=e=>normalize(e.answer)===normalize(target.answer)||related(e.prompt,target.prompt)||words.some(w=>normalize(w.answer)===normalize(e.answer)),out=[];
  const add=list=>{for(const e of list){if(out.length>=n)return;if(bad(e)||out.some(o=>normalize(o.answer)===normalize(e.answer)||related(o.prompt,e.prompt)))continue;out.push(e);}};
  if(near)add(lookalikes(target));
  if(near&&out.length<2)return null;
  const len=letters(target.answer);add(shuffle(vocab).filter(e=>letters(e.answer)>=2&&Math.abs(letters(e.answer)-len)<=3));add(shuffle(vocab).filter(e=>letters(e.answer)>=2));return out;
 }
 // Spelled almost the same: the fixed families first, then the closest words of the list.
 function lookalikes(target){
  const k=normalize(target.answer),family=LOOKALIKE.find(f=>f.some(([a])=>a===k));
  const out=family?shuffle(family.filter(([a])=>a!==k).map(([answer,prompt])=>vocab.find(v=>normalize(v.answer)===answer)||{answer,prompt})):[];
  const n=letters(k);out.push(...vocab.map(e=>({e,d:distance(normalize(e.answer),k)})).filter(x=>x.d>0&&x.d<=Math.max(1,Math.floor(n*.45))).sort((a,b)=>a.d-b.d).map(x=>x.e));return out;
 }
 function choose(near){
  const free=vocab.filter(v=>letters(v.answer)>=2&&!words.some(w=>normalize(w.answer)===normalize(v.answer)||related(w.prompt,v.prompt)));
  const fresh=free.filter(v=>!asked.includes(normalize(v.answer))),list=shuffle(fresh.length>=3?fresh:free);
  if(near)for(const t of list.slice(0,60)){const d=decoysFor(t,2,true);if(d)return {target:t,decoys:d,near:true};}
  for(const t of list.filter(v=>letters(v.answer)>=3).concat(list)){const d=decoysFor(t,2,false);if(d.length)return {target:t,decoys:d,near:false};}
  return null;
 }
 // What she has noticed about the player: one change for the next hunt.
 function adaptation(){
  if(!on('ti_conosco'))return '';const a=log[log.length-1],b=log[log.length-2];let wins=0;for(let i=log.length-1;i>=0&&log[i]==='crimson';i--)wins++;
  if(a==='silver'&&b==='silver'&&on('due_lame'))return 'silver';
  return wins>=2?(wins%2===0?'fourth':'near'):'';
 }
 function mark(w,kind){w.bnKind=kind;klass(w,'lc-'+kind,true);if(kind==='prey'&&w.answerEl)klass(w,'lc-hidden',true);fx('dress',w.el,kind,w.lcLocked||0);}
 function unmark(w){
  if(!w?.bnKind)return;klass(w,'lc-'+w.bnKind,false);klass(w,'lc-hidden',false);klass(w,'lc-held',false);if(w.lcSlow){w.fallMult=(w.fallMult||1)/w.lcSlow;delete w.lcSlow;}
  fx('undress',w.el);delete w.bnKind;delete w.lcLocked;delete w.lcShown;
 }
 // The howl has made room at the top: the prey steps onto the stage.
 function openHunt(t,ctx){
  const pick=choose(wait.change==='near');if(!pick){wait=null;due=t+6;fx('hush');return false;}
  let change=wait.change;if(change==='near'&&!pick.near)change='fourth';
  const list=[pick.target,...pick.decoys.slice(0,2)];if(change==='fourth'){const extra=decoysFor(pick.target,4,false).find(e=>!list.some(o=>normalize(o.answer)===normalize(e.answer)||related(o.prompt,e.prompt)));if(extra)list.push(extra);}
  const rows=shuffle(list.map((e,i)=>({...e,prey:i===0})));
  if(on('due_lame')){const s=shuffle(vocab).find(e=>letters(e.answer)>=2&&!list.some(o=>normalize(o.answer)===normalize(e.answer)||related(o.prompt,e.prompt))&&!words.some(w=>normalize(w.answer)===normalize(e.answer)));if(s)rows.splice(Math.floor(Math.random()*(rows.length+1)),0,{...s,silver:true});}
  const top=wait.y,made=[];
  rows.slice().reverse().forEach((e,i)=>{ // lowest first, so no word is ever spawned on another
   const w=ctx.spawn?.({state:'falling',y:top+(rows.length-1-i)*ROW,countSpawn:false,skipMechanicHooks:true,prompt:e.prompt,answer:e.answer});if(!w)return;
   w.fallMult=(w.fallMult||1)*SLOW;w.lcSlow=SLOW;if(e.silver&&change==='silver')w.lcLocked=settings.ti_conosco.lockSec;made.push({w,e});});
  const goal=made.find(m=>m.e.prey);if(!goal){for(const m of made)unmark(m.w);wait=null;due=t+6;fx('hush');return false;}
  const sec=settings.fiuto_del_lupo.durationSec;
  hunt={id:++serial,target:goal.w.id,ids:made.filter(m=>!m.e.silver).map(m=>m.w.id),silver:made.find(m=>m.e.silver)?.w.id??null,prompt:goal.e.prompt,answer:goal.e.answer,left:sec,sec,first:true,change};
  asked.push(normalize(goal.e.answer));if(asked.length>12)asked.shift();
  for(const m of made)mark(m.w,m.e.silver?'silver':'prey');if(change==='silver'){const s=byId(hunt.silver);if(s)klass(s,'lc-held',true);}
  fx('open',{prompt:hunt.prompt,sec,change,recall:ctx.recall===true,round:cat&&!cat.done?cat.round:0,score:cat&&!cat.done?cat.score.slice():null},hunt.ids.map(i=>byId(i)?.el));
  if(ctx.recall===true)for(const i of hunt.ids)klass(byId(i),'lc-hidden',false);
  tip(change?'know':hunt.silver!==null?'blades':'hunt',t);wait=null;return true;
 }
 const byId=id=>words.find(w=>w.id===id);
 // The hunt is over: what is left on the field becomes ordinary and shows its Japanese again.
 function closeHunt(result){
  const h=hunt;hunt=null;const rest=[...h.ids,h.silver].map(byId).filter(Boolean);
  for(const w of rest){const prey=w.id===h.target;unmark(w);if(prey&&result!=='crimson'){klass(w,'lc-shown',true);setTimeout(()=>klass(w,'lc-shown',false),2200);}}
  if(result==='none'){due=last+4;fx('hush');return h;}
  log.push(result);if(log.length>8)log.shift();due=last+settings.fiuto_del_lupo.intervalSec;
  if(cat&&!cat.done){cat.score.push(result==='crimson'?'player':'boss');fx('score',cat.score.slice());cat.next=last+GAP;}
  else if(wolves())join(result==='crimson'?'player':'boss');
  return h;
 }

 // ---- words ----
 const covered=w=>!!w&&w.bnKind==='prey'&&has(w,'lc-hidden');
 const sealed=w=>w?.bnKind==='silver'&&w.lcLocked>0;
 const sealedHit=(typed,list)=>{const w=active&&list.find(w=>sealed(w)&&onField(w)&&normalize(w.answer)===typed);if(!w)return '';fx('denied',w.el);return `SHE HOLDS THE SILVER SWORD · ${Math.ceil(w.lcLocked)}`;};
 function reveal(w){if(!covered(w))return false;klass(w,'lc-hidden',false);fx('unmasked',w.el);return true;}
 function clear(w){
  if(!active||!w)return null;const out={mult:mood==='delirio'?settings.catastrofe.delirioPct/100:1,remove:[],note:''};T.remember(w.answer);
  if(!hunt||!w.bnKind)return out;
  if(w.id===hunt.target){
   const first=hunt.first,others=hunt.ids.filter(i=>i!==w.id).map(byId).filter(Boolean);
   if(first){out.mult*=settings.fiuto_del_lupo.bonusPct/100;out.remove=others.map(o=>o.id);out.note='BRAVA! · DOUBLE DAMAGE';if(settings.fiuto_del_lupo.bonusPct!==200)out.note='BRAVA! · BONUS DAMAGE';}else out.note=wolves()?'THE WOLF IS YOURS':'PREY FOUND';
   fx('caught',w.el,first?others.map(o=>o.el):[],first);if(first)for(const o of others)unmark(o);closeHunt('crimson');return out;
  }
  if(w.id===hunt.silver){const prey=hunt.ids.map(byId).filter(Boolean);out.remove=prey.map(o=>o.id);out.note='SILVER SWORD · THE HUNT IS OVER';fx('silver',w.el,prey.map(o=>o.el));for(const o of prey)unmark(o);closeHunt('silver');return out;}
  hunt.first=false;hunt.left=Math.max(0,hunt.left-settings.fiuto_del_lupo.advanceSec);hunt.ids=hunt.ids.filter(i=>i!==w.id);out.note='NOT THE PREY · THE WOLF IS CLOSER';fx('wrong',w.el,hunt.left/hunt.sec);
  return out;
 }
 // Another way off the field (operator clears): without its prey the hunt ends with no winner.
 function removed(w){if(!active||!w||!hunt)return;if(w.id===hunt.target)closeHunt('none');else if(w.id===hunt.silver)hunt.silver=null;else hunt.ids=hunt.ids.filter(i=>i!==w.id);}
 const land=()=>0; // prey can still be typed on the stack

 // ---- short explanation the first time each thing appears in a run ----
 const TIPS={hunt:['FIUTO DEL LUPO','日本語に合う英語を、オオカミより先に打とう！'],blades:['LE DUE LAME','正しい単語ならオオカミが味方に。SILVER は安全だけど、オオカミを取られる'],pack:['IL BRANCO','味方のオオカミは単語をおそく、敵のオオカミは速くする'],know:['TI CONOSCO','やり方を読まれた！ 次の狩りが変わる']};
 function tip(id,t){
  if(!lane||!book||book.tips[id])return;book.tips[id]=true;const [a,b]=TIPS[id],doc=lane.ownerDocument;
  tipEl?.remove();tipEl=doc.createElement('div');tipEl.className='lc-tip';tipEl.setAttribute('role','status');
  const s=doc.createElement('b'),p=doc.createElement('span');s.textContent=a;p.textContent=b;tipEl.append(s,p);(lane.closest?.('.battlefield')?.querySelector?.('.bossInner')||lane).appendChild(tipEl);tipUntil=t+6;
 }
 function setMood(name,sec){mood=name;moodLeft=sec;if(lane){if(name)lane.setAttribute?.('data-lunacorte',name);else lane.removeAttribute?.('data-lunacorte');}fx('mood',name,sec);if(wolves())fx('pack',pack.slice(),places(),'',name?0:pct());}

 // ---- one frame of ordinary battle ----
 function frame(t,ctx={}){
  if(!active)return;words=ctx.words||[];lane=ctx.field||lane;fx('stage',lane,pack.slice(),wolves()?places():0,pct());useVocabulary(ctx.vocabulary);const dt=Math.max(0,Math.min(1,t-last));last=t;
  if(tipEl&&t>=tipUntil){tipEl.remove();tipEl=null;}
  if(hunt){
   const list=[...hunt.ids,hunt.silver].map(byId).filter(Boolean);
   if(!list.some(w=>!onField(w))){ // Tavi's rewind: the wolf waits as well
    hunt.left=Math.max(0,hunt.left-dt);const s=byId(hunt.silver);if(s&&s.lcLocked>0){s.lcLocked=Math.max(0,s.lcLocked-dt);if(!s.lcLocked){klass(s,'lc-held',false);fx('freed',s.el);}else fx('held',s.el,Math.ceil(s.lcLocked));}
    fx('run',hunt.left/hunt.sec);
    if(hunt.left<=0){const goal=byId(hunt.target),rest=hunt.ids.filter(i=>i!==hunt.target).map(byId).filter(Boolean);fx('bitten',goal?.el,rest.map(o=>o.el));closeHunt('lost');for(const o of rest)ctx.remove?.(o);const hit=settings.fiuto_del_lupo.damage;if(hit>0)ctx.damage?.(hit/10,'Hunt');return;}
   }
   return;
  }
  if(moodLeft>0){moodLeft=Math.max(0,moodLeft-dt);
   if(!moodLeft){if(mood==='frenzy'&&!wait)setMood('delirio',settings.catastrofe.delirioSec);else if(mood==='frenzy')moodLeft=.01;else setMood('',0);if(!mood)due=Math.max(due,t+5);}}
  if(cat&&!cat.done&&!wait&&t>=cat.next&&!ctx.paused){
   const a=cat.score.filter(s=>s==='player').length,b=cat.score.length-a;
   if(a>=2||b>=2||cat.score.length>=3)finale(a>b,t,ctx);else{cat.round=cat.score.length+1;call(t,ctx);}
   return;
  }
  if(on('catastrofe')&&!cat&&!wait&&Number.isFinite(ctx.boss)&&ctx.boss>0&&ctx.boss<=HALF+1e-9){cat={pending:true,wait:0,score:[],round:0,next:Infinity,done:false};return;}
  if(!wait&&(!cat||cat.done)&&t>=due&&!ctx.paused){
   if(mood==='frenzy'&&!cat.hunted){cat.hunted=true;call(t,ctx);}
   else if(!mood&&on('fiuto_del_lupo'))call(t,ctx);
  }
  if(wait){
   // The rows sit just under the prompt; over a high stack they start higher, behind it.
   wait.t+=dt;const rows=rowsNeeded()*ROW,free=(ctx.height||420)-words.reduce((n,w)=>n+(w.state==='landed'?30:0),0);wait.y=Math.min(wait.top,free-rows-10);
   const low=wait.y+rows-4,high=words.filter(w=>w.state==='falling'&&w.y<low);
   if(wait.t>.25)for(const w of high)if(onField(w)&&!w.heartHeld)w.y=Math.min(low,w.y+PUSH*dt); // the howl drives the words in the way down
   if(wait.t>=1&&!ctx.paused&&!high.length&&free-rowsNeeded()*30>=wait.top-14)openHunt(t,ctx);
   else if(wait.t>4){wait=null;due=t+3;if(cat&&!cat.done)cat.next=t+1.5;fx('hush');} // no room: she tries again
  }
 }
 const rowsNeeded=()=>3+(wait?.change==='fourth'||wait?.change==='near'?1:0)+(on('due_lame')?1:0);
 function call(t,ctx){const change=adaptation();wait={t:0,change,top:54};const h=fx('howl',{change,round:cat&&!cat.done?cat.round:0,score:cat&&!cat.done?cat.score.slice():null});if(Number.isFinite(h)&&h>0)wait.top=Math.max(44,Math.min(120,h/(ctx.scale||1)));}

 // ---- Catastrofe ----
 function finale(won,t,ctx){
  cat.done=true;log=[];pack=Array(3).fill(won?'player':'boss');fx('finale',won);tipEl?.remove();tipEl=null;
  if(won){
   setMood('delirio',settings.catastrofe.delirioSec);due=t+moodLeft+6;
   for(const w of words.filter(w=>w.state==='landed'))ctx.remove?.(w);
   const part=settings.catastrofe.strikePct/100;if(part>0)ctx.strike?.(part);
  }else{setMood('frenzy',settings.catastrofe.frenzySec);due=t+1;cat.hunted=false;}
 }
 // The curtain falls and rises again before the three hunts: the field stands still meanwhile.
 function event(dt,ctx={}){
  if(!active)return false;lane=ctx.field||lane;
  if(!ev){
   if(!cat?.pending||ctx.quiet||ctx.blocked)return false;cat.wait+=dt;if(ctx.typing&&cat.wait<WAIT_INPUT)return false;
   cat.pending=false;pack=[];ev={t:0};tipEl?.remove();tipEl=null;openPanel();ctx.clearInput?.();ctx.notify?.('CATASTROFE');fx('pack',[],3,'');
  }
  ctx.stop?.();ev.t+=dt;if(ev.t>=INTRO){ev=null;closePanel();cat.next=last+.2;ctx.go?.();}
  return true;
 }
 function openPanel(){
  if(!lane)return;closePanel();const doc=lane.ownerDocument,make=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
  panel=make('div','lc-curtain');panel.setAttribute('role','status');panel.setAttribute('aria-label','CATASTROFE');const card=make('div','lc-card');
  card.append(make('i','lc-moon'),make('i','lc-sabre a'),make('i','lc-sabre b'),make('b','','CATASTROFE'),make('span','','さあ、最後の幕だ。オオカミは、どっちにつく？'),make('small','','3回の狩り · 2回勝てば、群れは味方に'));
  panel.append(make('i','lc-drape l'),make('i','lc-drape r'),card);lane.appendChild(panel);
 }
 function closePanel(){panel?.remove?.();panel=null;}
 const submit=()=>!!ev;

 // Heat already speeds words up; together they never pass 1.6×.
 const capped=(x,heat)=>x>1?Math.max(1,Math.min(x,SPEED_CAP/Math.max(1,heat||1))):x;
 function fallMult(){if(!active)return 1;const x=mood==='frenzy'?1+settings.catastrofe.frenzyFallPct/100:mood==='delirio'?1-settings.catastrofe.delirioSlowPct/100:1+pct();return capped(x,root.RPG_BALANCE?.storyScale?.()?.fall);}
 // No ordinary word enters while the hunt waits for its place, nor between the three hunts of Catastrofe.
 function spawnMult(){if(!active)return 1;if(wait||cat&&!cat.done&&!cat.pending&&hunt)return .001;return mood==='frenzy'?capped(1+settings.catastrofe.frenzySpawnPct/100,root.RPG_BALANCE?.storyScale?.()?.spawn):1;}

 // Heart's Omertà and Lappi's Silence: the hunt is called off, nobody wins the wolf, and the timers wait.
 function neutralize(t,list=[]){if(!active)return;if(hunt){words=list.length?list:words;closeHunt('none');if(cat&&!cat.done)cat.next=last+1;}if(wait){wait=null;fx('hush');due=last+4;if(cat&&!cat.done)cat.next=last+1;}for(const w of list)unmark(w);}
 function hold(t,dt){if(!active)return;const d=Math.max(0,Number(dt)||0);due+=d;if(cat&&Number.isFinite(cat.next))cat.next+=d;last=t;}
 // The Lunacorte stages as designed: each one adds a mechanic and keeps the earlier ones.
 const ORDER=definitions.map(d=>d.id);
 const PRESET=Object.freeze([['6-1','Fiuto del Lupo',1,40],['6-2','Le Due Lame',2,46],['6-3','Il Branco',3,52],['6-4','Ti Conosco',3,58],['6-5','Catastrofe',4,70]].map(([id,title,template,bossHp],i)=>Object.freeze({id,title,template,bossHp,mechanics:Object.freeze(ORDER.slice(0,i+1))})));
 root.RPG_LUNACORTE=Object.freeze({start,reset,land,removed,clear,reveal,covered,sealed,sealedHit,frame,event,submit,fallMult,spawnMult,neutralize,hold,PRESET,senses,related,
  active:()=>active,busy:()=>!!ev,inspect:()=>({active,due,pack:pack.slice(),places:places(),log:log.slice(),mood,moodLeft,wait:wait&&{...wait},event:!!ev,cat:cat&&{...cat,score:(cat.score||[]).slice()},
   hunt:hunt&&{id:hunt.id,target:hunt.target,ids:hunt.ids.slice(),silver:hunt.silver,prompt:hunt.prompt,answer:hunt.answer,left:hunt.left,sec:hunt.sec,first:hunt.first,change:hunt.change}})});
})(typeof window!=='undefined'?window:globalThis);
