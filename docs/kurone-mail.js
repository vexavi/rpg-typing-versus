/* Kurone Mail · shared validation, wallet accounting and Firestore transactions.
   The preview uses the same functions with a memory store and sample cards. */
(function(g){
 'use strict';
 const DAY=86400000,groups={'1':'1年生','1b':'1B','2':'2年生','2b':'2B','3':'3年生','3b':'3B'};
 const stickers={excited:'ranked/kurone-excited',hype:'ranked/kurone-hype',lesson:'ranked/tutorial-chibi',surprise:'stickers/kurone-shocked',panic:'stickers/kurone-panic',angry:'stickers/kurone-angry',confused:'ranked/kurone-confused',ember:'stickers/kurone-ember-mail'};
 const types={standard:'Standard',premium:'Premium',custom:'Custom'};
 const roster=(g.RPG_GACHA_CATALOG?.characters||[]).filter(x=>/^[a-z][a-z0-9_]{0,39}$/.test(x.id)&&[4,5,6].includes(x.rarity)&&!x.unreleased&&!x.hidden&&x.enabled!==false);
 roster.push({id:'ember',name:'Ember',season:1,rarity:1,limited:true,mailOnly:true,art:'assets/recruitment/ember1.webp'});
 roster.push({id:'mint',name:'Mint',season:1,rarity:6,limited:true,mailOnly:true,art:'assets/recruitment/mint.webp'});
 const find=id=>roster.find(c=>c.id===id);
 // v191 Season 2 operators can be granted only once they are in the Recruitment pool
 const inSeason=x=>!!x&&(g.RPG_SEASON?.pullable(x)??(x.season!==2));
 // Existing tickets keep their original pool after a banner rotates.
 const available=id=>{const op=find(id);return !!op&&(g.RPG_SEASON?.usable(op)??(op.season!==2));};
 const ticketOption=id=>!find(id)?.mailOnly&&available(id)&&find(id)?.rarity===6;
 const canOpen=m=>m.grant.ops.every(op=>available(op.id))&&(!m.grant.type||m.grant.pool.some(ticketOption));
 const fmt=n=>Number(n||0).toLocaleString('en-US');
 const esc=x=>String(x??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
 const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
 const validId=id=>/^m[a-f0-9]{32}$/.test(id);
 const id=()=> 'm'+Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const eligible=s=>s.registered&&s.hasPlayer&&!s.disabled&&s.grade!=='t'&&/^P\d{6,}$/.test(s.id);
 function audience(list,kind,values=[]){
  const targets=list.filter(eligible).filter(s=>kind==='all'||(kind==='students'&&values.includes(s.id))||
    (kind==='grades'&&values.some(v=>['1','2','3'].includes(v)&&s.grade?.startsWith(v)))||
    (kind==='classes'&&values.includes(s.grade)));
  return [...new Set(targets.map(s=>s.id))].sort();
 }
 const active=(m,t)=>!!m&&!m.cancelled&&m.at<=t&&(!m.until||t<m.until);
 const released=(m,t)=>!!m&&!m.cancelled&&m.at<=t;
 const due=(box,t)=>Object.entries(box?.queue||{}).filter(([,m])=>released(m,t)).sort((a,b)=>b[1].at-a[1].at||a[0].localeCompare(b[0]));
 const jst=t=>new Date(t+9*3600000).toISOString().slice(0,16);
 const date=t=>jst(t).replace('T',' ').replaceAll('-','/');
 function parseJST(s){
  const t=Date.parse(s+':00+09:00');
  assert(Number.isSafeInteger(t)&&jst(t)===s,'Enter a valid date and time in Japan.');return t;
 }
 const keys=['coins','shards','shards5','shards6'];
 const pool=(kind,custom=[])=>roster.filter(x=>!x.mailOnly&&x.rarity===6&&inSeason(x)&&(kind==='premium'||kind==='standard'&&!x.limited||kind==='custom'&&custom.includes(x.id))).map(x=>x.id);
 function compose(d,now,original=null){
  assert(Number.isFinite(now),'Verify the school time and try again.');
  const title=String(d.title||'').trim(),body=String(d.body||'').trim(),face=d.face||'excited';
  assert(title&&title.length<=80,'Enter a subject of up to 80 characters.');
  assert(body&&body.length<=1600,'Enter a message of up to 1,600 characters.');
  assert(Object.hasOwn(stickers,face),'Choose a Kurone sticker.');
  const at=d.schedule?parseJST(d.schedule):Math.floor(now);
  assert(!d.schedule||at>now,'Choose a future delivery time or select Send now.');
  const days=Number(d.days??7);
  assert([0,1,7,14,30].includes(days),'Select a valid expiry.');
  const grant={};
  for(const k of keys){
   const n=Number(d[k]||0),max=k==='coins'?1000000:1000;
   assert(Number.isInteger(n)&&n>=0&&n<=max,'Use whole reward amounts between 0 and '+fmt(max)+'.');grant[k]=n;
  }
  const ops=[...new Set(d.ops||[])];
  assert(ops.length<=3&&ops.every(id=>inSeason(find(id))),'Choose up to three different operators.');
  grant.ops=ops.map(id=>({id,r:find(id).rarity}));
  grant.type=d.type||'';
  assert(!grant.type||Object.hasOwn(types,grant.type),'Choose a valid ticket.');
  // Text, audience and date edits preserve the exact options promised at scheduling.
  const keep=original&&grant.type===original.type&&['standard','premium'].includes(grant.type);
  grant.pool=keep?[...original.pool]:pool(grant.type,d.custom||[]);
  if(keep)assert(grant.pool.every(id=>ticketOption(id)&&(grant.type!=='standard'||!find(id).limited)),'The saved ticket has unavailable choices. Check the season and review the ticket.');
  assert(!grant.type||grant.pool.length,'Choose at least one available 6★ operator.');
  const gift=!!(grant.type||ops.length||keys.some(k=>grant[k]));
  return {title,body,face,at,until:days?at+days*DAY:0,gift,grant,cancelled:false};
 }
 function items(m){
  const a=m.grant,out=[];
  for(const [i,k] of keys.entries())if(a[k])out.push({kind:['coins','shard4','shard5','shard6'][i],amount:a[k]});
  for(const op of a.ops)out.push({kind:'operator',id:op.id,name:find(op.id)?.name||op.id,amount:1});
  if(a.type)out.push({kind:'ticket',amount:1,name:types[a.type]+' 6★ ticket'});
  return out;
 }
 function applyGrant(wallet,m,choice=''){
  const w={...wallet,owned:{...wallet?.owned}},earned=[],dupes=[];
  for(const k of keys)w[k]=Number(w[k]||0)+(choice?0:m.grant[k]);
  if(!choice)earned.push(...items(m).filter(x=>x.kind!=='operator'));
  const ops=choice?[{id:choice,r:6}]:m.grant.ops;
  if(choice)assert(m.grant.type&&ticketOption(choice)&&m.grant.pool.includes(choice),'This ticket cannot select that operator.');
  for(const {id,r} of ops){
   const op=find(id);
   assert(op&&available(id)&&op.rarity===r,'Update the game to use this reward.');
   const prior=w.owned[id]||0;
   assert(Number.isSafeInteger(prior)&&prior>=0,'Check the collection with your teacher.');
   w.owned[id]=prior+1;
   if(id==='ember'&&prior){earned.push({kind:'operator',id,name:'Ember · already owned',amount:1,duplicate:true});continue;}
   if(prior){w[keys[r-3]]++;earned.push({kind:'shard'+r,amount:1});dupes.push(op.name);}
   else earned.push({kind:'operator',id,name:op.name,amount:1});
  }
  for(const k of keys)assert(Number.isSafeInteger(w[k])&&w[k]>=0&&w[k]<=(k==='coins'?1e9:1e8),'Your wallet is full. Ask your teacher.');
  return {wallet:w,earned,dupes};
 }
 // Receipts stay with the Adventure Card. A ticket is an unused entitlement on a
 // claimed message. It is never copied to local storage or consumed by Claim All.
 function perform({m,key,box,player,action,choice='',now}){
  const q=box.queue?.[key],before=box.receipts?.[key]||{};
  assert(validId(key)&&q&&m&&q.rev===m.rev&&released(m,now),'This mail is not available. Refresh and try again.');
  assert(!player.disabled&&player.grade!=='t','This student account is unavailable.');
  if(action==='read'&&before.read||action==='claim'&&before.claimed||action==='use'&&before.used)return {already:true};
  const receipt={read:true,claimed:!!before.claimed,used:before.used||''};
  if(action==='read')return {receipt};
  assert(action==='claim'||action==='use','Unknown action.');
  if(action==='claim'){
   if(!canOpen(m)||!active(m,now)){
    const e=Error(!canOpen(m)?'Update the game before claiming this gift.':'This reward has expired or has no attachments.');
    e.code='mail/unavailable';throw e;
   }
   assert(!choice&&m.gift,'This reward has expired or has no attachments.');
   receipt.claimed=true;
  }else{
   assert(receipt.claimed&&choice&&m.grant.pool.includes(choice),'Select an operator from an unused ticket.');
   receipt.used=choice;
  }
  const result=applyGrant(player.recruitment,m,choice);
  result.wallet.mailKey=key+(choice?'-use':'-claim');
  return {...result,receipt};
 }
 function studentStore({db,doc,getDocFromServer,onSnapshot,runTransaction,guard,now},pid){
  const box=doc(db,'kuroBoxes',pid),player=doc(db,'players',pid),mail=key=>doc(db,'kuroMail',key);
  function check(){assert(guard(),'Check your connection, Adventure Card and school access.');}
  return {
   watch(receive,error){
    return onSnapshot(box,{includeMetadataChanges:true},snap=>{
     if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)receive(snap.data()||{});
    },error);
   },
   async owned(){
    check();const snap=await getDocFromServer(player);check();
    assert(snap.exists(),'Check your Adventure Card.');
    return snap.data().recruitment?.owned||{};
   },
   async get(key){check();assert(validId(key),'Invalid mail.');const snap=await getDocFromServer(mail(key));check();return snap.data();},
   async act(key,action,choice=''){
    check();assert(validId(key),'Invalid mail.');
    return runTransaction(db,async tx=>{
     check();
     const [b,m,p]=await Promise.all([tx.get(box),tx.get(mail(key)),tx.get(player)]);
     check();assert(b.exists()&&m.exists()&&p.exists(),'Mail unavailable.');
     const res=perform({m:m.data(),key,box:b.data(),player:p.data(),action,choice,now:now()});
     if(res.already)return {...res,wallet:p.data().recruitment,receipt:b.data().receipts[key]};
     if(res.wallet){
      const patch={};for(const k of [...keys,'mailKey','owned'])patch['recruitment.'+k]=res.wallet[k];
      tx.update(player,patch);
     }
     tx.update(box,{last:key,['receipts.'+key]:res.receipt});
     return res;
    });
   }
  };
 }
 function teacherStore({db,doc,collection,getDocsFromServer,getDocFromServer,runTransaction,deleteField,query,where,orderBy,limit,now}){
  const ref=(name,key)=>doc(db,name,key);
  const many=async q=>(await getDocsFromServer(q)).docs.map(s=>({...s.data(),key:s.id}));
  async function list(){
   const records=collection(db,'kuroDispatch');
   const [recent,future]=await Promise.all([
    many(query(records,orderBy('updated','desc'),limit(100))),
    many(query(records,where('m.at','>',Math.floor(now()))))
   ]);
   const scheduled=future.filter(row=>!row.m.cancelled).sort((a,b)=>a.m.at-b.m.at);
   return Array.from(new Map([...scheduled,...recent].map(row=>[row.key,row])).values());
  }
  async function save(key,rev,m,recipients,cancel=false,scheduled=false){
   assert(validId(key),'Invalid mail ID.');
   const dispatch=ref('kuroDispatch',key),mail=ref('kuroMail',key);
   return runTransaction(db,async tx=>{
    const old=(await tx.get(dispatch)).data(),t=Math.floor(now());
    assert(Number.isSafeInteger(t),'Verify the school time and try again.');
    if(!cancel&&scheduled)assert(m.at>t,'The scheduled time has passed. Choose a future delivery time.');
    assert((old?.rev||0)===rev,'This message changed. Refresh Sent mail before editing.');
    assert(!old||(!old.m.cancelled&&old.m.at>t),'Already delivered or canceled. Refresh Sent mail.');
    assert(!cancel||old,'This scheduled message is missing.');
    const audience=cancel?old.audience:recipients;
    const message={...(cancel?old.m:m),cancelled:cancel,rev:rev+1};
    const ids=cancel?[]:audience.ids;
    assert(ids.every(x=>/^P\d{6,}$/.test(x)),'Check the selected Adventure Cards.');
    assert(cancel||ids.length,'Choose at least one eligible student.');
    const changed=new Set([...(old?.audience?.ids||[]),...ids]);
    assert(changed.size<=450,'Send to smaller groups of up to 450 students.');
    const entry={at:message.at,until:message.until,gift:message.gift,ticket:!!message.grant.type,rev:message.rev};
    tx.set(dispatch,{m:message,audience,rev:message.rev,updated:t});
    tx.set(mail,message);
    for(const pid of changed){
     const r=ref('kuroBoxes',pid);
     if(ids.includes(pid))tx.set(r,{queue:{[key]:entry}},{merge:true});
     else tx.set(r,{queue:{[key]:deleteField()}},{merge:true});
    }
    return message;
   });
  }
  return {list,save,verify:()=>getDocFromServer(ref('rulesInfo','v183')),
   stats:async key=>{
    assert(validId(key),'Invalid mail.');
    const boxes=await many(query(collection(db,'kuroBoxes'),where('receipts.'+key+'.read','==',true)));
    return boxes.map(x=>({id:x.key,...x.receipts[key]}));
   },
   templates:()=>many(collection(db,'kuroTemplates')),
   template:(key,draft)=>runTransaction(db,async tx=>{
    if(draft)tx.set(ref('kuroTemplates',key),{...draft,updated:Math.floor(now())});
    else tx.delete(ref('kuroTemplates',key));
   })
  };
 }

 const icon={coins:'pass/coins',shard4:'acquire/shard-4',shard5:'acquire/shard-5',shard6:'acquire/shard-6'};
 const label={coins:'Guild Coins',shard4:'4★ shards',shard5:'5★ shards',shard6:'6★ shards'};
 const image=path=>'assets/'+path+'.webp';
 const envelope='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M2 5h20v14H2z"/><path d="m2 6 10 8L22 6"/></svg>';
 const ticket='<svg width="54" height="42" viewBox="0 0 64 44" aria-hidden="true"><g transform="rotate(-10 32 22)" fill="#f9d692" stroke="#552944" stroke-width="1.5"><path d="M4 5h56v11q-9 6 0 12v11H4V28q9-6 0-12Z"/><path d="M46 6v32" stroke-dasharray="3 3"/><path d="m26 10 3.5 8 9 .8-7 6 2.5 9-8-5-8 5 2.5-9-7-6 9-.8Z" fill="#c52760"/></g></svg>';
 function chips(m){
  return items(m).map(it=>`<span class="km-item km-asset-${it.kind}">${it.kind==='ticket'?ticket:'<img alt="" src="'+image(it.kind==='operator'?'profile-icons/'+it.id:icon[it.kind])+'">'}<span><strong>${it.kind==='operator'?esc(it.name):'× '+fmt(it.amount)}</strong><small>${it.kind==='operator'?find(it.id)?.rarity+'★ operator':esc(it.name||label[it.kind])}</small></span></span>`).join('');
 }
 function letter(m,receipt={},now=Date.now(),preview=false){
  if(!canOpen(m))return '<article class="km-letter"><p>This gift is not available yet.</p></article>';
  const expired=m.until&&now>=m.until,claimed=receipt.claimed;
  return `<article class="km-letter">
   <div class="km-letterhead"><div><small>KURO CH. &nbsp; / &nbsp; SCHOOL MAIL</small><h2 dir="auto">${esc(m.title)}</h2><time>${date(m.at)} JST</time></div><img src="${image(stickers[m.face]||stickers.lesson)}" alt=""></div>
   <div class="km-copy" dir="auto">${esc(m.body)}</div>
   ${m.gift?`<div class="km-attach"><h3>ATTACHMENTS <span>${claimed?'✓ CLAIMED':expired?'EXPIRED':m.until?'UNTIL '+date(m.until)+' JST':'NO EXPIRY'}</span></h3><div class="km-rewards">${chips(m)}</div>
   ${receipt.used&&ticketOption(receipt.used)?'<p>✓ '+esc(find(receipt.used).name)+'</p>':''}
   </div>`:''}
   ${preview||!m.gift||claimed||expired?'':'<footer><button class="km-primary" data-km="claim">Claim rewards <b>›</b></button></footer>'}
  </article>`;
 }
 function error(e){
  if(/permission|insufficient/i.test(e?.code||e?.message||''))return 'Access denied. Check the card, delivery time and published v200 Firestore rules.';
  if(/offline|unavailable|network|deadline/i.test(e?.code||e?.message||''))return 'Reconnect to check delivery. You can safely retry.';
  return e?.message||'Mail could not be updated. Please retry.';
 }
 g.KuroMail=Object.freeze({DAY,groups,stickers,types,roster,inSeason,available,ticketOption,canOpen,find,esc,fmt,assert,validId,id,eligible,audience,active,released,due,jst,date,parseJST,pool,compose,items,applyGrant,perform,studentStore,teacherStore,image,envelope,ticket,chips,letter,error});
})(globalThis);
