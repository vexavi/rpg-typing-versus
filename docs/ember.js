/* Ember • one permanent, mail-only operator. No future portrait is used in a player-facing view. */
(function(g){
 'use strict';
 const steps=[0,0,0,150,300,600,1800], max=steps[6];
 const owned=p=>Number(p?.recruitment?.owned?.ember)>0;
 const data=p=>p?.recruitment?.ember;
 const star=s=>!s?.runs?1:s.words>=1800?6:s.words>=600?5:s.words>=300?4:s.words>=150?3:2;
 const level=(p=g.ADVENTURE_PLAYER)=>star(data(p));
 const leads=(slots,p=g.ADVENTURE_PLAYER)=>!g.RPG_SIM_MODE&&(slots===1||slots===3)&&owned(p)&&level(p)===1;
 function pout(screen){
   screen.querySelector('.em-pout')?.remove();
   const note=document.createElement('div');
   note.className='em-pout';note.setAttribute('role','status');
   note.innerHTML='<img alt="" src="assets/stickers/emberpout.webp"><div>...</div>';
   screen.append(note);setTimeout(()=>note.remove(),2600);
 }
 const count=a=>(String(a||'').match(/[a-z]/ig)||[]).length;
 const longAnswer=answer=>count(answer)>=7;
 const eligible=w=>!!w&&!w.duelAttack&&!w.ex2Hacked&&!w.foxfireHidden&&!w.ex3ExpiredGhost&&!(w.valcrestArmor>0)&&!w.bnKind&&!g.RPG_VESPER?.locked?.(w)&&
   (w.state==='falling'||w.state==='landed')&&longAnswer(w.answer);
 const asset=(kind,n=level())=>'assets/'+kind+'/ember'+n+'.webp';
 const path=(s,n=level())=>s.replace(/^(assets\/(?:profile-icons|deployment|recruitment)\/ember)\.webp$/,'$1'+n+'.webp');
 const info=(n=level())=>({
   id:'ember',name:'Ember',rarity:n,maxHpBonus:n-6,hp:4+n,limited:true,
   title:n===6?'Double Check · Checkmate':n===5?'En Passant':'No passive',
   description:n<5?'No combat passive. Type correct answers while Ember is active to help her grow.':
    (n===5?'Gain 1 charge every 6 words. A 7+ letter answer sends one word back shorter.':'Gain a charge every 5 words (max 2). A 7+ letter answer sends two words back shorter at half speed. CLEAR once per run: remove the field and deal up to 5 nonlethal damage.')+
    ' A gold sword marks answers that trigger a charged slash. CUT marks a shortened word.'+
    (n===5?' If the target is already shortest or missing, deal +2 damage instead. Ranked grants a charge every 8 words and caps the bonus at +1.':' Deal +1 damage per missing or already shortest target. Ranked grants a charge every 8 words, caps the bonus at +1 and makes CLEAR defensive only.')
 });
 function progress(p){
   const n=level(p);
   if(n===1)return 'Finish a battle with at least one correct answer as Ember. In Practice, return to Mode Select.';
   if(n===6)return '1,800 / 1,800 correct words · MAX';
   return Math.min(max,data(p)?.words||0).toLocaleString('en-US')+' / '+steps[n+1].toLocaleString('en-US')+' correct words';
 }
 // Kept outside pass, ranked and the recruitment wallet. A run may finish in more than one handler.
 // The request carries its original sequence number, so even a very late retry cannot pay again.
 function advance(prev,run){
   if(!Number.isInteger(run.correct)||run.correct<1||run.correct>100000||!/^[a-f0-9-]{36}$/.test(run.id)||!Number.isInteger(run.base)||run.base<0)throw Error('Invalid Ember result.');
   const runs=prev?.runs||0,words=prev?.words||0;
   if(prev?.last===run.id||words===max)return prev;
   if(run.base!==runs)throw Error('Ember progress changed on another screen. Reopen Adventure.');
   return {words:runs?Math.min(max,words+run.correct):0,runs:runs+1,last:run.id};
 }
 function battle(n,ranked=false,shared={}){
   let charge=0,meter=0;
   const every=ranked?8:n===6?5:6,limit=n===6?2:1;
   const state=()=>({n,ranked,charge,meter,every,limit,used:!!shared.used});
   function correct(answer,targets,vocab,blocked=false,rng=Math.random){
     if(n<5)return null;
     if(charge<limit&&++meter>=every){charge++;meter=0;}
     if(!charge||blocked||!longAnswer(answer))return null;
     charge--;
     const slots=n===6?2:1;
     const selected=targets.filter(w=>w&&!w.duelAttack&&(w.state==='landed'||w.state==='falling'))
       .sort((a,b)=>b.y-a.y).slice(0,slots);
     const replacements=[];
     for(const word of selected){
       const len=count(word.answer);
       const shorter=vocab.filter(v=>v?.prompt&&count(v.answer)>0&&count(v.answer)<len);
       if(!shorter.length)continue;
       const unique=shorter.filter(v=>!replacements.some(x=>x.entry.answer===v.answer)&&!targets.some(w=>w.answer===v.answer));
       const pool=unique.length?unique:shorter;
       replacements.push({word,entry:pool[Math.floor(rng()*pool.length)],speed:n===6?.5:1});
     }
     const missing=slots-replacements.length;
     return {type:'ember-slash',replacements,bonusDamage:Math.min(ranked?1:2,n===5?2*missing:missing)};
   }
   function clear(hp,num,immune=false,minimum=1){
     if(n!==6||shared.used||num<1)return null;
     shared.used=true;
     return {type:'ember-clear',damage:ranked||immune?0:Math.max(0,Math.min(5,hp-minimum))};
   }
   return {state,correct,clear,reset(){charge=0;meter=0;}};
 }

 // Save on completion, never per key. Retry interrupted submissions for this card on the same tab.
 const queueKey=p=>'ember.v197.'+p.public_id;
 let sending=null,mem=[],card='';
 function queue(p){
   if(card!==p.public_id){
     card=p.public_id;mem=[];
     try{const arr=JSON.parse(sessionStorage.getItem(queueKey(p))||'[]');if(Array.isArray(arr))mem=arr;}catch{}
   }
   return mem;
 }
 function persist(p){
   try{if(mem.length)sessionStorage.setItem(queueKey(p),JSON.stringify(mem));else sessionStorage.removeItem(queueKey(p));}catch{}
 }
 // Evolution sequences use exactly the same reveal scene as a new recruit.
 // Wait for Mode Select and any result windows. Keep multiple unlocked forms in order.
 let revealing=Promise.resolve();
 function reveal(n,first=n,homeOnly=false){
   const player=g.ADVENTURE_PLAYER;
   const wait=ms=>new Promise(done=>g.setTimeout(done,ms));
   const play=async()=>{
     if(!g.document)return;
     if(!g.RPG_RECRUITMENT_REVEAL?.openEmber){
       if(!await g.RPG_PASS?.loadReveal?.())throw Error('Recruitment unavailable');
     }
     const engine=g.RPG_RECRUITMENT_REVEAL;
     if(!engine?.openEmber)throw Error('Reload for updated recruitment effects');
     const ready=()=>!document.hidden&&!g.RPG_SCHOOL?.paused&&g.RPG_MAIL_HOME?.()&&
       !document.querySelector('#revealRoot,.km-screen,.rk,.rk-result,.acq,.operator-selection-backdrop,.bp-back,.opp-overlay,.ri,dialog[open]');
     const pic=new Image();pic.src=asset('recruitment',first);
     if(pic.decode)await Promise.race([pic.decode().catch(()=>{}),wait(2000)]);
     if(homeOnly)while(!ready()){
       if(g.ADVENTURE_PLAYER!==player)return;
       await wait(300);
     }
     if(g.ADVENTURE_PLAYER!==player)return;
     await new Promise(done=>engine.openEmber(first,n,done));
   };
   revealing=revealing.then(play).catch(e=>console.warn('Ember reveal:',e?.message));
   return revealing;
 }
 function issue(stale=false){
   if(!g.document)return;
   const el=document.createElement('div');el.className='em-retry';el.setAttribute('role','status');
   el.textContent=stale?'Ember · Another session saved first. This run was skipped.':'Ember · Save pending. Reopen Adventure on this tab to retry.';
   document.body.append(el);setTimeout(()=>el.remove(),6000);
 }
 function flush(p=g.ADVENTURE_PLAYER){
   if(!owned(p)||!p?.public_id||!p.card_code||!g.RPG_V66?.call||!queue(p).length)return;
   if(sending)return sending;
   const jobs=mem;
   sending=(async()=>{
    while(jobs.length&&g.ADVENTURE_PLAYER===p){
      const job=jobs[0];
      const result=await g.RPG_V66.call('/api/ember/finish',{card_code:p.card_code,pid:p.public_id,...job});
      if(g.ADVENTURE_PLAYER!==p||jobs!==mem||!result?.ok)return;
      const old=level(p);
      p.recruitment.ember=result.ember;
      jobs.shift();persist(p);if(result.stale)issue(true);
      try{
        const ctx=JSON.parse(sessionStorage.getItem('rpgAdventureContext'));
        if(ctx?.public_id===p.public_id&&ctx.recruitment){ctx.recruitment.ember=result.ember;sessionStorage.setItem('rpgAdventureContext',JSON.stringify(ctx));}
      }catch{}
      if(level(p)>old){g.dispatchEvent?.(new CustomEvent('ember-evolved'));void reveal(level(p),old+1,true);}
    }
   })().catch(e=>{console.warn('Ember save pending:',e?.message);issue();}).finally(()=>{sending=null;});
   return sending;
 }
 function finish(ticket,correct){
   const p=g.ADVENTURE_PLAYER;
   if(!ticket||ticket.sent||!owned(p)||ticket.pid!==p.public_id||level(p)>=6)return;
   ticket.sent=true;
   const q=queue(p);
   if(!correct)return;
   const base=q.length?q[q.length-1].base+1:(data(p)?.runs||0);
   q.push({id:ticket.id,correct,base});persist(p);
   return flush(p);
 }
 g.RPG_EMBER=Object.freeze({level,star,asset,path,info,leads,pout,eligible,progress,owned,count,advance,battle,finish,flush,reveal});
})(window);
