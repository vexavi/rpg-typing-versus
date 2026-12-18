/* Teacher controls and standalone preview use the same renderer and policy. */
(function(w){
 'use strict';
 w.RPG_SCHOOL_PANEL=function(root,io){
  const P=w.RPG_SCHOOL_POLICY,$=id=>root.querySelector('#sa'+id);
  const groupNames={'1':'1年生','1b':'1B','2':'2年生','2b':'2B','3':'3年生','3b':'3B'};
  const short={open:'',monday:'Mon',standard:'T–F',full:'Lock',custom:'Edit'};
  const dayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const options=Object.entries(P.labels).map(([v,k])=>'<option value="'+v+'">'+k+'</option>').join('');
  const btn=(id,label,css='')=>'<button type="button" class="'+css+'" id="sa'+id+'">'+label+'</button>';
  let data={},ready=false,busy=false,selected=new Set(),month='',lastToday='',unsubscribe,listener=0;
  const clock=()=>io.now(),today=()=>P.date(clock());
  const labelTime=t=>!Number.isFinite(t)?'teacher release':P.date(t)!==today()?P.date(t).slice(5)+' '+P.time(t):P.time(t);
  const slotsText=day=>day.slots.map(([a,b])=>P.hhmm(a)+'–'+P.hhmm(b)).join('   ·   ');
  root.innerHTML=`
   <div class="sa-top">
    <div><h2 id="saTitle">School access</h2><div class="sa-meta" id="saClock">Checking Japan time…</div></div>
    <div class="sa-live"><span id="saAll">Checking access</span><span id="saRank">Ranked</span></div>
    <div class="sa-buttons">${btn('Lock','Lock now','danger')}${btn('Delay','Lock in 5 min')}${btn('Scheduled','Return to schedule')}</div>
   </div>
   <div class="sa-strip"><div id="saSummary"></div><div id="saGranted"></div></div>
   <div id="saAlert" role="status"></div>
   <details id="saRemote">
    <summary>Co-teacher remote <span id="saRemoteBadge"></span></summary>
    <div class="sa-remote-body">
     <div class="sa-rem-head"><strong>Remote access · JST</strong><span id="saPermStatus" role="status">Checking…</span></div>
     <div class="sa-rem-fields">
      <label>Co-teacher’s Google email<input id="saEmail" type="email" autocomplete="off" spellcheck="false" required maxlength="254"></label>
      <label>From<input id="saFrom" type="datetime-local" step="60" required></label>
      <label>Until<input id="saTo" type="datetime-local" step="60" required></label>
     </div>
     <div class="sa-buttons">${btn('SaveRemote','Save access','primary')}${btn('CopyRemote','Copy remote link')}${btn('RemoveRemote','Revoke access','danger')}</div>
     <input id="saLink" type="text" readonly hidden aria-label="Remote link">
     <p>Only this Google account can use the link during these dates. Saving or revoking access clears the co-teacher’s timers.</p>
     <hr>
     <strong>Grade overrides · ON blocks play, OFF allows play</strong>
     <div id="saBands">${Object.keys(P.bands).map(k=>`<div class="sa-band">
      <b>${k}年生${k==='2'?'':' + '+k+'B'}</b><span id="saStatus${k}"></span>
      <label>Until <input id="saTime${k}" type="time" lang="ja" aria-label="Grade ${k} end time"></label>
      <div class="sa-buttons">${btn('Block'+k,'ON','danger')}${btn('Allow'+k,'OFF','primary')}${btn('Restore'+k,'Restore schedule')}</div>
     </div>`).join('')}</div>
     <p>Your override takes priority until the selected time today. Restore schedule clears all timers and class exceptions for that grade.</p>
    </div>
   </details>
   <details id="saDetails"><summary>Calendar &amp; temporary access</summary>
    <div class="sa-columns">
     <section>
      <div class="sa-month"><div class="sa-buttons">${btn('Previous','‹')}<h3 id="saMonth"></h3>${btn('Next','›')}</div>${btn('Today','Today')}</div>
      <div class="sa-calendar" id="saCalendar"></div>
      <div class="sa-key"><span data-kind="open">Open</span><span data-kind="monday">Monday</span><span data-kind="standard">Tue–Fri</span><span data-kind="custom">Custom</span><span data-kind="full">Full lock</span></div>
      <p>Unassigned dates are unrestricted. Select one or more dates, then apply a timetable. Changing months keeps your selection.</p>
      <div class="sa-buttons">${btn('Weekdays','Select weekdays')}${btn('Mondays','Mondays')}${btn('Other','Tue–Fri')}${btn('Clear','Clear selection')}</div>
      <div class="sa-chosen"><b id="saCount"></b><span id="saList"></span></div>
     </section>
     <section>
      <h3>Timetable</h3>
      <div class="sa-buttons"><select aria-label="Timetable" id="saType">${options}</select>${btn('Adapt','Customize times')}</div>
      <div class="sa-slots" id="saSlots"></div>
      <div id="saCustom" hidden>
       <div id="saTimes"></div>
       ${btn('Add','+ Add period')}
      </div>
      <p id="saRule"></p>
      <div class="sa-buttons">${btn('Apply','Apply to selected dates','primary')}${btn('Open','Make unrestricted')}</div>
      <hr>
      <h3>Temporary access</h3>
      <p>Choose classes or a whole grade. Each grade includes its B class. You can also select classes individually.</p>
      <div class="sa-buttons">${btn('Grades','All classes')}${[1,2,3].map(g=>btn('G'+g,'Grade '+g)).join('')}</div>
      <div class="sa-groups">${P.groups.map(g=>'<label><input type="checkbox" value="'+g+'">'+groupNames[g]+'</label>').join('')}</div>
      <div class="sa-buttons"><select id="saEnd" aria-label="Temporary access duration">
       <option value="period" id="saPeriod">End of current period</option>
       ${[5,10,15,30].map(m=>'<option value="'+m+'">'+m+' minutes</option>').join('')}<option value="custom">Until time…</option>
      </select><input id="saUntil" type="time" aria-label="End time in Japan" hidden></div>
      <label class="sa-check"><input type="checkbox" id="saInclude"> Also allow Ranked duels</label>
      <div class="sa-buttons">${btn('Grant','Unlock selected','primary')}${btn('Revoke','Revoke selected')}</div>
      <p>Teacher cards stay open. Lock now and Lock in 5 min clear all temporary access. Return to schedule clears manual locks and all temporary access.</p>
     </section>
    </div>
    <div class="sa-foot">All times are in Japan. Students can finish a battle during the final three minutes. New starts are blocked. At lockout, unfinished Ranked duels end with no RP change. Other battles pause.</div>
   </details>`;
  const checks=Array.from(root.querySelectorAll('.sa-groups input'));
  const groups=()=>checks.filter(x=>x.checked).map(x=>x.value);
  $('Details').open=!!io.demo;
  $('Previous').setAttribute('aria-label','Previous month');$('Next').setAttribute('aria-label','Next month');
  const write=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
  function message(msg,error=false){$('Alert').textContent=msg;$('Alert').classList.toggle('sa-error',error);}
  function controls(){
   const blocked=busy||!ready;
   for(const id of ['Lock','Delay','Scheduled','Apply','Open','Grant','Revoke'])$(id).disabled=blocked;
   remoteStatus();
   if(!blocked){
    $('Scheduled').disabled=!data.lockAt&&![data.grants,data.remote,data.holds].some(m=>Object.values(m||{}).some(g=>g.until>clock()));
    $('Delay').disabled=!!data.lockAt;
    $('Lock').disabled=!!data.lockAt&&data.lockAt<=clock();
    $('Apply').disabled=$('Open').disabled=selected.size===0;
    $('Grant').disabled=!!data.lockAt||!groups().length||$('End').value==='period'&&!P.period(data,clock());
    $('Revoke').disabled=!groups().some(k=>data.grants?.[k]?.until>clock());
   }
  }
  function dates(){
   if(!month)month=today().slice(0,7);
   const [year,m]=month.split('-').map(Number);
   const offset=new Date(Date.UTC(year,m-1,1)).getUTCDay();
   const count=new Date(Date.UTC(year,m,0)).getUTCDate();
   return Array.from({length:count},(_,i)=>({key:month+'-'+String(i+1).padStart(2,'0'),n:i+1,w:(i+offset)%7,offset}));
  }
  function calendar(){
   const a=dates();
   $('Month').textContent=new Date(month+'-01T00:00:00Z').toLocaleString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
   const grid=$('Calendar');grid.innerHTML=dayNames.map(t=>'<b>'+t+'</b>').join('');
   for(const d of a){
    const kind=P.day(data,d.key).kind,cell=document.createElement('button');
    cell.type='button';cell.dataset.kind=kind;cell.dataset.date=d.key;
    if(d.n===1)cell.style.gridColumnStart=String(d.offset+1);
    if(d.key===today())cell.setAttribute('aria-current','date');
    cell.setAttribute('aria-label',d.key+' · '+P.labels[kind]);cell.title=d.key+' · '+P.labels[kind];
    cell.setAttribute('aria-pressed',String(selected.has(d.key)));
    cell.innerHTML='<strong>'+d.n+'</strong><small>'+short[kind]+'</small>';
    cell.onclick=()=>{
     if(busy)return;
     if(selected.has(d.key))selected.delete(d.key);else selected.add(d.key);
     cell.setAttribute('aria-pressed',String(selected.has(d.key)));
     chosen();
    };
    grid.appendChild(cell);
   }
   chosen(false);
  }
  function chosen(load=true){
   const a=Array.from(selected).sort();
   $('Count').textContent=selected.size+' date'+(selected.size===1?'':'s')+' selected';
   $('List').textContent=a.length<5?a.join(' · '):a.slice(0,3).join(' · ')+'  +'+(a.length-3);
   $('List').title=a.join(', ');
   if(load&&selected.size===1){
    const d=P.day(data,a[0]);
    $('Type').value=d.kind==='open'?(new Date(a[0]+'T00:00:00Z').getUTCDay()===1?'monday':'standard'):d.kind;
    template(d.kind==='custom'?d:null);
   }
   if(load&&selected.size>1&&['monday','standard','weekday'].includes($('Type').value)){
    const dow=a.map(key=>new Date(key+'T00:00:00Z').getUTCDay());
    if(dow.every(w=>w>=1&&w<=5)){
     $('Type').value=dow.every(w=>w===1)?'monday':dow.includes(1)?'weekday':'standard';template();
    }
   }
   controls();
  }
  function move(n){
   const [y,m]=month.split('-').map(Number);
   month=new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);calendar();
  }
  $('Previous').onclick=()=>move(-1);$('Next').onclick=()=>move(1);
  $('Today').onclick=()=>{month=today().slice(0,7);calendar();};
  for(const [id,fn] of [['Weekdays',w=>w>0&&w<6],['Mondays',w=>w===1],['Other',w=>w>=2&&w<=5]]){
   $(id).onclick=()=>{if(busy)return;for(const d of dates())if(fn(d.w))selected.add(d.key);calendar();
    const days=[...selected].map(key=>new Date(key+'T00:00:00Z').getUTCDay());
    $('Type').value=days.every(w=>w===1)?'monday':days.every(w=>w>=2&&w<=5)?'standard':'weekday';
    template();};
  }
  $('Clear').onclick=()=>{if(!busy){selected.clear();calendar();}};
  function addRow(a,b){
   const field=$('Times');
   if(field.children.length>=16){message('A day can have up to 16 periods.',true);return;}
   const row=document.createElement('div');row.className='sa-pair';
   row.innerHTML='<input type="time" aria-label="Lock starts"><span>to</span><input type="time" aria-label="Lock ends"><button type="button" aria-label="Remove period">×</button>';
   const [from,to]=row.querySelectorAll('input');from.value=P.hhmm(a);to.value=P.hhmm(b);
   row.querySelector('button').onclick=()=>row.remove();field.appendChild(row);
  }
  function rule(){
   const type=$('Type').value;
   $('Rule').textContent=type==='open'?'No scheduled limits on this date.':type==='full'?'All modes locked for the entire date.':
    'All new battles, including Ranked duels, stop 3 minutes before each lock. Students can still view their own rank and finish a battle until the lock starts.'+
    (type==='custom'?'':' An 8-minute break allows 5 minutes to start. At lunch, start before 13:45.');
  }
  function template(base){
   const type=$('Type').value,isCustom=type==='custom';
   $('Adapt').hidden=!['monday','standard'].includes(type);
   $('Custom').hidden=!isCustom;$('Slots').hidden=isCustom||type==='open';
   $('Slots').textContent=type==='weekday'?'Mondays use the Monday timetable. All other weekdays use Tue–Fri.':
    isCustom?'':slotsText({slots:P.presets[type]});
   if(isCustom){
    $('Times').innerHTML='';
    for(const [a,b] of base?.slots||[[528,580]])addRow(a,b);
   }
   rule();
  }
  $('Adapt').onclick=()=>{const slots=P.presets[$('Type').value];$('Type').value='custom';template({slots});};
  $('Type').value='standard';$('Type').onchange=()=>template();template();
  $('Add').onclick=()=>addRow(0,0);
  function value(){
   if($('Type').value!=='custom')return $('Type').value;
   return P.custom(Array.from($('Times').children,r=>Array.from(r.querySelectorAll('input'),x=>x.value)));
  }
  let durationChosen=false;
  function live(){
   const ms=clock(),day=P.day(data,today()),period=P.period(data,ms);
   if(lastToday!==today()){lastToday=today();calendar();}
   write($('Clock'),today()+' · '+P.time(ms)+' JST'+(ready?(io.demo?' · Preview':' · Synced'):' · Unverified'));
   const s=P.state(P.plan(data,'',ms),ms);
   for(const [id,mode,title] of [['All',s.all,'Game'],['Rank',s.ranked,'Ranked']]){
    const view=id==='Rank'&&mode.blocked&&!s.all.closed;
    const el=$(id);el.dataset.status=!ready?'unknown':view?'warning':mode.closed?'locked':mode.warning?'warning':'open';
    write(el,title+' · '+(!ready?'Checking':view?'View only':mode.closed?'Locked':mode.warning?'No new battles':'Open'));
   }
   const some=keys.some(k=>Object.hasOwn(data.remote||{},k)&&data.remote[k].until>ms||data.holds?.[k]?.until>ms);
   if(some&&ready){
    for(const [id,mode,title] of [['All','all','Game'],['Rank','ranked','Ranked']]){
     const actual=P.groups.map(g=>P.state(P.plan(data,g,ms),ms)[mode]);
     if(actual.some(a=>a.closed!==s[mode].closed||a.blocked!==s[mode].blocked)){
      $(id).dataset.status='warning';write($(id),title+' · By grade');
     }
    }
   }
   let summary=(some?'Calendar · ':'')+P.labels[day.kind]+' today';
   if(s.emergency)summary='Manual lock · active until you return to schedule';
   else if(data.lockAt)summary+=' · Manual lock at '+labelTime(data.lockAt);
   else if(s.all.closed)summary+=' · Opens '+labelTime(s.all.until);
   else if(Number.isFinite(s.all.at)){
    if(!s.all.warning)summary+=' · Start battles before '+labelTime(s.all.at-P.WARN);
    summary+=' · Next lock '+labelTime(s.all.at);
   }
   else if(s.ranked.closed)summary+=' · Ranked duels reopen '+labelTime(s.ranked.until);
   write($('Summary'),ready?summary:'Checking the current timetable…');
   const list=P.groups.filter(g=>data.grants?.[g]?.until>ms).map(g=>groupNames[g]+' until '+labelTime(data.grants[g].until)+(data.grants[g].ranked?' incl. Ranked duels':''));
   const timers=some?keys.map(k=>{const b=P.bandState(data,k,ms);return b.timer?'Grade '+k+' '+(b.timer.closed?'ON':'OFF')+' to '+labelTime(b.timer.until)+(b.owner?' (dashboard)':' (remote)'):'';}).filter(Boolean):[];
   write($('Granted'),[list.length?'Temporary access · '+list.join('  /  '):'',...timers].filter(Boolean).join('  /  '));
   write($('Period'),period?'Period ends '+labelTime(period.until):'No active period');
   $('Period').disabled=!period;
   if(!durationChosen)$('End').value=period?'period':'10';
   controls();
  }
  function receive(p){
   P.validate(p);
   if(ready&&Number(p.rev||0)<Number(data.rev||0))return;
   const first=!ready;
   ready=true;data=p;
   if(first&&!durationChosen&&P.period(data,clock()))$('End').value='period';
   $('Until').hidden=$('End').value!=='custom';
   if(first)message('');
   calendar();live();
  }
  async function commit(op,ok){
   if(busy||!ready)return;
   try{
    busy=true;controls();message('Saving…');
    P.edit(data,op,clock());
    const result=await io.write(op);
    if(op.type==='dates')selected.clear();
    if(op.type==='delegate')permission=op.permission;
    receive(result);message(ok);return true;
   }catch(e){message('Could not save. '+e.message,true);}
   finally{busy=false;controls();}
  }
  function apply(clear){
   try{
    const v=clear?'open':value(),keys=[...selected];
    void commit({type:'dates',value:v,keys},P.labels[v.kind||v]+' applied to '+keys.length+' date'+(keys.length===1?'':'s')+'.');
   }catch(e){message(e.message,true);}
  }
  $('Open').onclick=()=>apply(true);$('Apply').onclick=()=>apply(false);
  $('Lock').onclick=()=>commit({type:'lock'},'Manual lock active for all students.');
  $('Delay').onclick=()=>commit({type:'delay'},'Lock scheduled for five minutes from now.');
  $('Scheduled').onclick=()=>commit({type:'scheduled'},'Manual controls cleared. Calendar is active.');
  $('End').onchange=()=>{durationChosen=true;$('Until').hidden=$('End').value!=='custom';controls();};
  for(const c of checks)c.onchange=controls;
  for(const g of ['','1','2','3'])$(g?'G'+g:'Grades').onclick=()=>{
   const group=checks.filter(c=>c.value.startsWith(g));
   const state=!group.every(c=>c.checked);
   group.forEach(c=>c.checked=state);controls();
  };
  $('Grant').onclick=()=>{
   const raw=$('End').value,end=raw==='period'?raw:raw==='custom'?$('Until').value:Number(raw);
   return commit({type:'grant',groups:groups(),ranked:$('Include').checked,end},'Temporary access saved.');
  };
  $('Revoke').onclick=()=>commit({type:'revoke',groups:groups()},'Calendar restored for the selected classes.');
  let permission=null,accessReady=false,accessError='',dirty=false;
  const keys=Object.keys(P.bands);
  const toLocal=t=>P.date(t)+'T'+P.time(t);
  function receiveAccess(d){
   permission=d?P.delegation(d):null;accessReady=true;accessError='';
   if(!dirty){
    $('Email').value=d?.email||'';
    $('From').value=d?toLocal(d.from):toLocal(clock());
    $('To').value=d?toLocal(d.until):'';
   }
   remoteStatus();
  }
  function remoteStatus(){
   const t=clock(),blocked=busy||!ready;
   const tag=accessError||(!accessReady?'Checking…':!permission?'Off':t<permission.from?'Scheduled':t>=permission.until?'Expired':'Active');
   const count=keys.filter(k=>data.remote?.[k]?.until>t).length;
   write($('RemoteBadge'),accessReady?(tag+(count?' · '+count+' remote timer'+(count===1?'':'s'):'')):'');
   write($('PermStatus'),tag+(permission&&accessReady?' · '+permission.email:''));
   for(const key of ['Email','From','To'])$(key).disabled=blocked||!accessReady;
   $('SaveRemote').disabled=blocked||!accessReady;
   $('RemoveRemote').disabled=blocked||!accessReady||!permission;
   $('CopyRemote').disabled=!accessReady||!permission||t>=permission.until||io.demo||dirty;
   for(const k of keys){
    const s=P.bandState(data,k,t);
    const label=s.closed===null?'Mixed':s.closed?'ON':'OFF';
    const who=data.lockAt?'Manual lock':s.owner?'Dashboard':s.timer?'Remote':'Schedule';
    const status=$('Status'+k);status.dataset.status=s.closed===null?'warning':s.closed?'locked':'open';
    write(status,ready?label+' · '+who+(!data.lockAt&&s.timer?' to '+labelTime(s.timer.until):''):'Checking…');
    $('Block'+k).disabled=$('Allow'+k).disabled=blocked||!!data.lockAt;
    $('Restore'+k).disabled=blocked||!!data.lockAt||!(s.timer||s.owner);
    if(!$('Time'+k).dataset.edited&&document.activeElement!==$('Time'+k))$('Time'+k).value=P.time(s.timer?.until||P.period(data,t)?.until||Math.min(P.start(t)+P.DAY,t+30*P.MIN));
   }
  }
  function parseLocal(input){
   if(!input.value||!input.validity.valid)throw Error('Choose dates and times in Japan.');
   const t=Date.parse(input.value+':00+09:00');
   if(!Number.isFinite(t)||toLocal(t)!==input.value)throw Error('Check dates and times.');
   return t;
  }
  for(const k of ['Email','From','To'])$(k).oninput=()=>{dirty=true;remoteStatus();};
  async function permitChange(remove){
   if(!accessReady||busy||!ready)return;
   try{
    const d=remove?null:P.delegation({email:$('Email').value.trim().toLowerCase(),from:parseLocal($('From')),until:parseLocal($('To'))});
    if(d&&(d.until<=clock()||!$('Email').validity.valid||d.email===io.owner))throw Error('Use a different Google account and an end time in the future.');
    if(remove&&!confirm('Revoke remote access and clear its timers?'))return;
    const ok=await commit({type:'delegate',permission:d},remove?'Remote access revoked.':'Remote access saved.');
    if(ok){dirty=false;receiveAccess(d);$('Link').hidden=true;}
   }catch(e){message(e.message,true);}
  }
  $('SaveRemote').onclick=()=>permitChange(false);
  $('RemoveRemote').onclick=()=>permitChange(true);
  $('CopyRemote').onclick=async()=>{
   const url=new URL('school-remote.html',location.href).href;
   try{await navigator.clipboard.writeText(url);message('Remote link copied.');}
   catch{$('Link').value=url;$('Link').hidden=false;$('Link').select();}
  };
  for(const k of keys){
   const field=$('Time'+k);
   field.oninput=()=>{field.dataset.edited='1';};
   for(const [id,closed] of [['Block',true],['Allow',false]]){
    $(id+k).onclick=async()=>{
     if(!field.value)return message('Choose an end time for Grade '+k+'.',true);
     const ms=clock(),until=P.start(ms)+(P.parse(field.value)||1440)*P.MIN;
     if(until<=ms)return message('Choose a later time today.',true);
     if(await commit({type:'hold',key:k,closed,until},'Grade '+k+' override saved.'))delete field.dataset.edited;
    };
   }
   $('Restore'+k).onclick=async()=>{
    if(await commit({type:'restoreBand',key:k},'Grade '+k+' returned to schedule.'))delete field.dataset.edited;
   };
  }
  let offAccess;
  if(io.demo){receiveAccess(null);}
  else offAccess=io.watchAccess?.(receiveAccess,e=>{
   accessReady=false;accessError=String(e?.code||'').includes('permission-denied')?'Publish the v187 Firestore rules.':'Connection unavailable';
   remoteStatus();
  });
  function connect(){
   const gen=++listener;
   unsubscribe?.();ready=false;controls();
   const fail=e=>{if(listener!==gen)return;ready=false;live();message('Access status unavailable. '+e.message+' Retrying…',true);};
   unsubscribe=io.watch(p=>{if(gen!==listener)return;try{receive(p);}catch(e){fail(e);}},fail);
  }
  controls();connect();
  const tick=setInterval(live,1000),retry=setInterval(()=>{if(!ready&&!busy)connect();},20000);
  return {refresh(){month=today().slice(0,7);calendar();live();},destroy(){listener++;clearInterval(tick);clearInterval(retry);offAccess?.();unsubscribe?.();}};
 };
})(window);
