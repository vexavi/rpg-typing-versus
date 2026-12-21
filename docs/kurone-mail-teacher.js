/* Teacher dashboard · dispatches are written only on confirmed send. */
(function(g){
 'use strict';
 const k=g.KuroMail;
 if(!k)return;
 const {esc,fmt,roster:all,inSeason,groups,stickers,types,image,letter,date,jst,compose,audience,error,assert}=k;
 const roster=()=>all.filter(inSeason); // v191 Season 2 operators once released
 function mount(root,{store,students,refresh,now,verifyTime,preview=false}){
  let savedTicket=null,busy=false,active=false,history=[],templates=[],edit=null,pending=null,recipients=[],checked=false;
  const $=id=>root.querySelector('#km-'+id);
  const opChoices=(list,group)=>list.map(c=>`<label><input type="checkbox" name="${group}" value="${c.id}"><span>${esc(c.name)} ${group==='ops'?c.rarity+'★':''}${c.mailOnly?' · Mail only':c.limited?' · limited':''}</span></label>`).join('');
  const numbered=[['coins','Guild Coins'],['shards','4★ shards'],['shards5','5★ shards'],['shards6','6★ shards']];
  const action=(what,title,clazz='',id='')=>`<button type="button" data-action="${what}" data-id="${id}" class="td-btn ${clazz}">${title}</button>`;
  root.classList.add('kt');
  root.innerHTML=`<div class="kt-bar"><div class="kt-brand"><span>${k.envelope}</span><div><h2>Kurone Mail</h2><p class="td-sub">Send announcements and gifts to student inboxes. Delivery times are in Japan.</p></div></div>
   <div>${action('history','Sent & scheduled')+action('compose','Compose mail','primary')}</div></div>
   <div id="km-status" role="status" hidden></div>
   <div id="km-pane" hidden><div class="kt-tools"><b id="km-caption">New message</b>
   <select id="km-templates" aria-label="Saved templates"><option value="">Saved templates</option></select>
   ${action('load','Load')+action('save','Save template')+action('delete','Delete template')+action('reset','New')+action('close','Close')}</div>
   <div class="kt-editor">
    <div class="kt-form">
    <fieldset><legend>Recipients</legend><div class="kt-line"><select id="km-kind" aria-label="Audience">
     <option value="all">All students</option><option value="grades">By grade</option><option value="classes">By class</option><option value="students">Individual students</option></select>
     <b id="km-count"></b></div><div id="km-audience" class="kt-choices"></div>
     <p class="td-sub">Uses registered, enabled students at the time you save. Excludes 先生. A whole grade includes its B class.</p></fieldset>
    <label>Subject<input id="km-title" maxlength="80" placeholder="A gift from Kurone"></label>
    <label>Message<textarea id="km-body" rows="5" maxlength="1600" placeholder="Write in English or Japanese…"></textarea></label>
    <fieldset><legend>Kurone sticker</legend><div class="kt-faces">${Object.entries(stickers).map(([v,path],i)=>`<label><input name="face" type="radio" value="${v}" ${i?'':'checked'}><img loading="lazy" src="${image(path)}" alt="${v}"><span>${v}</span></label>`).join('')}</div></fieldset>
    <fieldset><legend>Attachments <small>Optional</small></legend>
     <div class="kt-amounts">${numbered.map(([key,label])=>`<label>${label}<input id="km-${key}" min="0" max="${key==='coins'?1000000:1000}" type="number" step="1" inputmode="numeric" placeholder="0"></label>`).join('')}</div>
     <details><summary>Specific operators <b id="km-opcount"></b></summary>
     <div class="kt-choices" id="km-operators">${opChoices(roster(),'ops')}</div><p class="td-sub">Select up to three. Duplicate 4–6★ gifts give one shard. Ember keeps her progress and gives no shards.</p></details>
     <label>6★ selection ticket<select id="km-type">
      <option value="">No ticket</option><option value="premium">Premium · all released 6★ operators</option>
      <option value="standard">Standard · excludes limited operators</option><option value="custom">Custom · choose the eligible operators</option></select></label>
      <div class="kt-choices" id="km-pool" hidden>${opChoices(roster().filter(c=>!c.mailOnly&&c.rarity===6),'custom')}</div>
     <p class="td-sub">Each student chooses one operator as soon as they claim.</p></fieldset>
     <fieldset><legend>Delivery</legend><div class="kt-line">
     <label>When<select id="km-when"><option value="now">Send now</option><option value="later">Schedule</option></select></label>
     <label id="km-dateRow" hidden>Send at · JST<input id="km-date" type="datetime-local"></label>
     <label>Expires after<select id="km-days">${[7,1,14,30,0].map(n=>`<option value="${n}">${n?n+' day'+(n===1?'':'s'):'Never'}</option>`).join('')}</select></label></div>
     <p class="td-sub">The timer starts at delivery. Students who are offline can claim when they reconnect.</p></fieldset>
    </div>
    <aside class="kt-review"><div class="kt-sticky"><h3>Student preview</h3><div id="km-preview" class="km-preview"></div>
    <div id="km-detail"></div><div class="kt-send"><button type="button" class="td-btn primary" id="km-send" data-action="send">Review and send</button></div></div></aside>
   </div></div><div id="km-history" hidden></div>`;
  const checkedVals=name=>Array.from(root.querySelectorAll('input[name="'+name+'"]:checked'),el=>el.value);
  const setChecks=(name,values)=>{for(const node of root.querySelectorAll('input[name="'+name+'"]'))node.checked=values.includes(node.value);};
  const tell=(txt,bad=false)=>{const el=$('status');el.hidden=!txt;el.textContent=txt;el.classList.toggle('kt-bad',bad);};
  // Mount can precede the dashboard's live season read.
  let rosterKey=roster().map(c=>c.id).join(',');
  g.addEventListener?.('rpg:season',()=>{
   const list=roster(),key=list.map(c=>c.id).join(',');
   if(key===rosterKey||!root.isConnected)return;
   rosterKey=key;
   const ops=checkedVals('ops'),custom=checkedVals('custom');
   $('operators').innerHTML=opChoices(list,'ops');
   $('pool').innerHTML=opChoices(list.filter(c=>!c.mailOnly&&c.rarity===6),'custom');
   setChecks('ops',ops);setChecks('custom',custom);
   // Preserve the dispatch key while a send has an uncertain result.
   if(ops.some(id=>!checkedVals('ops').includes(id))||($('type').value==='custom'&&custom.some(id=>!checkedVals('custom').includes(id)))){
    tell('Season availability changed. Check the attached operators and ticket choices before sending.',true);
   }
   paint();
  });
  function options(values=[]){
   const kind=$('kind').value;
   const choices=kind==='all'?[]:kind==='grades'?['1','2','3'].map(id=>[id,groups[id]]):kind==='classes'?Object.entries(groups):
    students().filter(k.eligible).map(s=>[s.id,s.name+' · '+(groups[s.grade]||'—')+' · '+s.id]);
   $('audience').innerHTML=choices.map(([v,label])=>`<label><input type="checkbox" name="targets" value="${v}" ${values.includes(v)?'checked':''}><span>${esc(label)}</span></label>`).join('');
  }
  function draft(){
   return {title:$('title').value,body:$('body').value,face:checkedVals('face')[0],type:$('type').value,days:$('days').value,
    ...Object.fromEntries(numbered.map(([key])=>[key,$(key).value])),ops:checkedVals('ops'),custom:checkedVals('custom'),schedule:$('when').value==='later'?$('date').value:''};
  }
  function validateDraft(d){
   const available=new Set(roster().map(c=>c.id));
   const chosen=[...(d.ops||[]),...(d.type==='custom'?d.custom||[]:[])];
   assert(chosen.every(id=>available.has(id)),'This draft contains unavailable operators. Check the season before editing.');
   assert(!d.face||Object.hasOwn(stickers,d.face),'Update the game before editing a message with this sticker.');
  }
  function fill(d={},a={kind:'all',values:[]},ticket=null){
   savedTicket=ticket;
   $('kind').value=a.kind;options(a.values);
   for(const key of ['title','body','type',...numbered.map(([key])=>key)])$(key).value=d[key]||'';
   $('days').value=String(d.days??7);$('when').value=d.schedule?'later':'now';$('date').value=d.schedule||'';
   setChecks('ops',d.ops||[]);setChecks('custom',d.custom||[]);setChecks('face',[d.face||'excited']);
   pending=null;paint();
  }
  function currentAudience(){
   const kind=$('kind').value,values=checkedVals('targets');
   return {kind,values,ids:audience(students(),kind,values)};
  }
  function targetLabel(a){
   return a.kind==='all'?'All students':a.kind==='students'?a.ids.map(id=>students().find(s=>s.id===id)?.name+' ('+id+')').join(', '):a.values.map(v=>groups[v]).join(', ');
  }
  function paint(){
   if(!active)return;
   const d=draft(),later=$('when').value==='later',a=currentAudience();
   recipients=a.ids;
   $('caption').textContent=edit?'Edit scheduled mail':'New message';
   $('count').textContent=recipients.length+' recipients';
   $('opcount').textContent='('+d.ops.length+' / 3)';
   $('dateRow').hidden=!later;$('pool').hidden=d.type!=='custom';
   $('send').textContent=edit?'Review changes':later?'Review schedule':'Review and send';
   $('send').disabled=busy||!checked||!recipients.length;
   try{
    const m=compose({...d,schedule:d.schedule||'',title:d.title||'Subject',body:d.body||'Message'},now(),savedTicket);
    if(later&&!d.schedule)$('send').disabled=true;
    $('preview').innerHTML=letter(m,{},now(),true);
    $('detail').textContent=recipients.length+' students · '+(later?(d.schedule?date(m.at)+' JST':'Select a time'):'Send now')+' · '+(m.gift?'Gifts attached':'Announcement only');
   }catch(e){$('preview').textContent=error(e);$('detail').textContent='';$('send').disabled=true;}
  }
  async function ready(){
   await Promise.all([verifyTime(),store.verify()]);checked=true;
  }
  function templateOptions(){
   $('templates').innerHTML='<option value="">Saved templates</option>'+templates.map(t=>`<option value="${esc(t.key)}">${esc(t.title)}</option>`).join('');
  }
  async function editor(row){
   await ready();if(!students().length)await refresh();templates=await store.templates();templateOptions();
   if(row){
    const m=row.m,a=m.grant;
    const draft={...m,...a,ops:a.ops.map(o=>o.id),custom:a.type==='custom'?a.pool:[],days:m.until?(m.until-m.at)/k.DAY:0,schedule:jst(m.at)};
    validateDraft(draft);edit=row;fill(draft,row.audience,a);
   }else if(edit||!$('caption').dataset.built){edit=null;fill();}else{options(checkedVals('targets'));}
   $('pane').hidden=false;$('history').hidden=true;active=true;paint();
   $('caption').dataset.built='1';
  }

  async function historyView(){
   await ready();history=await store.list();active=false;$('pane').hidden=true;$('history').hidden=false;
   $('history').innerHTML=`<div class="kt-tools"><b>Scheduled and latest 100 messages · JST</b>${action('history','Refresh')+action('close','Close')}</div>`+
    history.map(({m,key,audience:a})=>{
     const future=m.at>now()&&!m.cancelled;
     return `<article class="kt-sent"><div><small>${m.cancelled?'CANCELED':future?'SCHEDULED':m.until&&m.until<=now()?'EXPIRED':'SENT'}　${date(m.at)} JST</small>
      <b>${esc(m.title)}</b><p>${a.ids.length} recipients · ${m.gift?'Gifts attached':'Announcement'}</p></div>
      <div>${action('view','View','',key)}${future?action('edit','Edit','',key)+action('cancel','Cancel delivery','',key):m.cancelled?'':action('stats','Statistics','',key)}</div>
      <section id="km-report-${key}" hidden></section></article>`;
    }).join('')+(history.length?'':'<p>No messages sent yet.</p>');
  }
  async function handle(what,key){
   const row=history.find(r=>r.key===key),saved=templates.find(t=>t.key===$('templates').value);
   if(what==='close'){active=false;$('pane').hidden=$('history').hidden=true;return;}
   if(what==='compose'||what==='edit'){await editor(row);return;}
   if(what==='reset'){edit=null;fill();return;}
   if(what==='history'){await historyView();return;}
   if(what==='cancel'){
    if(!g.confirm('Cancel delivery of “'+row.m.title+'” for all '+row.audience.ids.length+' recipients?'))return;
    await verifyTime();await store.save(key,row.rev,null,null,true);
    if(edit?.key===key){edit=null;fill();}
    await historyView();tell('Delivery canceled.');return;
   }
   if(what==='view'||what==='stats'){
    const el=$('report-'+key);el.hidden=false;
    if(what==='view'){el.innerHTML='<div class="km-preview">'+letter(row.m,{},now(),true)+'</div>';return;}
    const list=await store.stats(key);
    const n=key=>list.filter(x=>x[key]).length;
    el.textContent='Read '+n('read')+' / '+row.audience.ids.length+(row.m.gift?'　·　Claimed '+n('claimed'):'')+(row.m.grant.type?'　·　Tickets used '+n('used'):'');
    return;
   }
   if(what==='load'||what==='delete'){
    assert(saved,'Select a template first.');
    if(what==='load'){validateDraft(saved);const a=currentAudience();edit=null;fill(saved,a);tell('Template loaded. Check recipients and delivery time.');return;}
    if(!g.confirm('Delete template “'+saved.title+'”?'))return;
    await store.template(saved.key,null);templates=await store.templates();templateOptions();tell('Template deleted.');return;
   }
   if(what==='save'){
    const d={...draft(),schedule:''};compose(d,now());const id=k.id();
    await store.template(id,d);templates=await store.templates();templateOptions();$('templates').value=id;tell('Template saved without recipients or delivery date.');return;
   }
   if(what!=='send')return;
   const d=draft(),old=edit,reviewed=currentAudience(),shown=recipients.join('|');
   assert($('when').value!=='later'||d.schedule,'Choose a delivery date and time.');
   await ready();await refresh();
   const a=currentAudience();assert(a.ids.length,'Choose one or more eligible students.');
   if(a.ids.join('|')!==shown||a.ids.join('|')!==reviewed.ids.join('|')){options(a.values);throw Error('The student list changed. Review the new recipients and try again.');}
   assert(JSON.stringify(d)===JSON.stringify(draft()),'The available gifts changed. Review the message again.');
   const m=compose(d,now(),savedTicket);
   const rewards=k.items(m).map(it=>it.kind==='operator'?it.name:it.name||fmt(it.amount)+' '+({coins:'Guild Coins',shard4:'4★ shards',shard5:'5★ shards',shard6:'6★ shards'})[it.kind]);
   if(!g.confirm([old?'Update scheduled mail?':d.schedule?'Schedule this message?':'Send this message now?',m.title,
    a.ids.length+' recipients · '+targetLabel(a),d.schedule?date(m.at)+' JST':'Immediate delivery',
    rewards.length?'Each student receives '+rewards.join(', '):'No rewards attached.',
    m.grant.type?'Ticket choices · '+m.grant.pool.map(v=>k.find(v).name).join(', '):'',
    preview?'Offline preview only. No real students will receive this.':'Delivered mail cannot be recalled.'].filter(Boolean).join('\n\n')))return;
   await verifyTime();const final=compose(d,now(),savedTicket);
   assert(JSON.stringify(final.grant)===JSON.stringify(m.grant)&&JSON.stringify(d)===JSON.stringify(draft()),'The available gifts changed. Review the message again.');
   // Reuse the dispatch ID across uncertain retries. A successful prior commit
   // will be detected by the revision check rather than duplicating gifts.
   pending=pending||old?.key||k.id();
   await store.save(pending,old?.rev||0,final,a,false,!!d.schedule);
   const note=(preview?'Preview · ':'')+(d.schedule?'Scheduled for '+date(final.at)+' JST':'Sent')+' · '+a.ids.length+' students.';
   edit=null;fill();tell(note);$('status').scrollIntoView?.({block:'nearest'});
  }
  root.addEventListener('input',e=>{
   if(busy)return;
   if(e.target===$('kind'))options();
   if(e.target===$('type'))savedTicket=null;
   paint();
  });
  root.addEventListener('change',e=>{if(!busy&&e.target===$('kind')){options();paint();}});
  root.addEventListener('click',async e=>{
   const btn=e.target.closest('[data-action]');if(!btn||busy)return;
   e.preventDefault();const what=btn.dataset.action;
   busy=true;tell('');root.setAttribute('aria-busy','true');root.inert=true;
   try{await handle(what,btn.dataset.id);}
   catch(err){tell(error(err),true);$('status').scrollIntoView?.({block:'nearest'});}
   finally{root.inert=false;root.removeAttribute('aria-busy');busy=false;paint();}
  });
  return {editor,historyView,paint};
 }
 g.KuroTeacher={mount};
})(globalThis);
