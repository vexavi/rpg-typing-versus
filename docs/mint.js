/* Only actual battle rewards can advance this Adventure Card's unlock. */
(function(g){
 'use strict';
 const wins=(player=g.ADVENTURE_PLAYER)=>Math.max(0,Math.min(3,Number(player?.recruitment?.mintWins)||0));
 const unlocked=()=>wins()>=3;
 const key=s=>String(s??'').normalize('NFKC').replace(/[\u200B-\u200D\uFEFF\s]/gu,'').toLowerCase();
 // Group the entire active list before picking on length or stage. An ambiguous
 // prompt stays excluded even if an identical pair appears a second time.
 function vocabulary(list,normalize){
  const table=new Map();
  for(const w of list||[]){
   if(!w||w.active===false)continue;
   const prompt=String(w.prompt??w.jp??w.japanese??'').trim(),answer=String(w.answer??w.en??w.english??'').trim();
   const id=key(prompt),a=normalize(answer);
   if(!id||!a||/^(japanese|english|日本語|英語)$/i.test(id)&&/^(english|japanese)$/i.test(a))continue;
   if(!table.has(id))table.set(id,{prompt,answer});
   else if(table.get(id)&&normalize(table.get(id).answer)!==a)table.set(id,null);
  }
  return [...table.values()].filter(Boolean);
 }
 function saved(n){
  const p=g.ADVENTURE_PLAYER;
  if(!p?.recruitment||!Number.isInteger(n))return;
  const before=wins(p);
  p.recruitment.mintWins=Math.max(before,Math.min(3,n));
  try{
   const k='rpgAdventureContext',s=JSON.parse(sessionStorage.getItem(k)||'null');
   if(s?.public_id===p.public_id&&s?.card_code===p.card_code&&s?.recruitment){
    s.recruitment.mintWins=p.recruitment.mintWins;sessionStorage.setItem(k,JSON.stringify(s));
   }
  }catch{}
 }
 function choose(practice){
  if(!unlocked())return Promise.resolve('hard');
  return new Promise(resolve=>{
   const dlg=document.createElement('dialog');
   dlg.className='mt-panel';dlg.setAttribute('aria-labelledby','mt-title');
   dlg.innerHTML=`<header><img src="assets/profile-icons/mint.webp" alt=""><div><small>MINT　 /　 ALL IN</small><h2 id="mt-title">Choose difficulty</h2></div></header>
    <div class="mt-grid">
    <button data-mt="hard"><strong>HARD</strong><b>2×</b><small>GUILD COINS</small><span>日本語 ＋ English</span><span>2× fall speed</span><span>2× spawn rate</span></button>
    <button data-mt="super"><strong>SUPER HARD</strong><b>5×</b><small>GUILD COINS</small><span>日本語のみ</span><span>Normal fall speed</span><span>35% fewer spawns</span></button>
    </div><footer><span>${practice?'Practice · No coins or clear credit':'One life · No continues'}</span><button data-mt="back">Back</button></footer>`;
   if(practice)for(const node of dlg.querySelectorAll('.mt-grid small'))node.textContent='PRACTICE ONLY';
   const exit=v=>{if(dlg.open)dlg.close();dlg.remove();resolve(v==='back'?null:v);};
   dlg.addEventListener('cancel',e=>{e.preventDefault();exit(null);});
   dlg.onclick=e=>{const v=e.target.closest('[data-mt]')?.dataset.mt;if(v)exit(v);};
   document.body.append(dlg);dlg.showModal();
  });
 }
 function review(rows){
  if(!rows?.size)return Promise.resolve();
  const list=[...rows.values()];rows.clear();
  return new Promise(resolve=>{
   const d=document.createElement('dialog');d.className='mt-panel mt-review';
   d.setAttribute('aria-label','Word review');
   d.innerHTML='<header><img src="assets/profile-icons/mint.webp" alt=""><div><small>MINT　 /　 SUPER HARD</small><h2>Word review</h2></div></header><dl></dl><footer><span>もう一度覚えよう！</span><button>Continue</button></footer>';
   for(const w of list){
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=w.prompt;dd.textContent=w.answer;d.querySelector('dl').append(dt,dd);
   }
   d.querySelector('button').onclick=()=>d.close();
   d.onclose=()=>{d.remove();resolve();};document.body.append(d);d.showModal();
  });
 }
 g.RPG_MINT=Object.freeze({wins,unlocked,vocabulary,saved,choose,review,key});
})(globalThis);
