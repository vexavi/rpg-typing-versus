/* v204 shared School Access policy. All intervals are [start,end) in Japan. */
(function(root){
 'use strict';
 const DAY=86400000,MIN=60000,JST=9*60*MIN,WARN=0;
 const groups=['1','1b','2','2b','3','3b'];
 const morning=[[528,580],[588,640],[648,700],[708,760]];
 const presets={monday:[...morning,[828,880],[888,960]],standard:[...morning,[828,900],[908,960]],full:[[0,1440]],open:[]};
 const labels={open:'Unrestricted',weekday:'By weekday (Mon–Fri)',monday:'Monday',standard:'Tue–Fri',custom:'Custom',full:'Full-day lock'};
 const date=ms=>new Date(ms+JST).toISOString().slice(0,10);
 const start=ms=>Math.floor((ms+JST)/DAY)*DAY-JST;
 const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 const time=ms=>hhmm(Math.floor((ms-start(ms))/MIN));
 function parse(text){
  if(text==='24:00')return 1440;
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text))throw Error('Enter hours and minutes in 24-hour time.');
  return Number(text.slice(0,2))*60+Number(text.slice(3));
 }
 function custom(ranges){
  if(!Array.isArray(ranges)||!ranges.length||ranges.length>16)throw Error('Choose 1 to 16 periods.');
  const slots=ranges.map(([a,b])=>[parse(a),parse(b)]).sort((a,b)=>a[0]-b[0]);
  for(let i=0;i<slots.length;i++){
   const [a,b]=slots[i];
   if(a>=b)throw Error('Each period must end after it starts.');
   if(i&&a<slots[i-1][1])throw Error('Periods overlap. Adjust the start or end time.');
  }
  // Firestore needs flat strings. Older clients read ranked:false as
  // "follow the calendar" when opening a newly saved custom day.
  return {kind:'custom',ranked:false,slots:slots.map(([a,b])=>hhmm(a)+'-'+hhmm(b))};
 }
 function day(policy,key){
  const value=Object.hasOwn(policy?.days||{},key)?policy.days[key]:'open';
  if(value?.kind==='custom'){
   const slots=custom(value.slots.map(r=>r.split('-'))).slots.map(r=>r.split('-').map(parse));
   return {kind:'custom',slots};
  }
  if(typeof value!=='string'||!Object.hasOwn(presets,value))throw Error('Unknown school timetable.');
  return {kind:value,slots:presets[value]};
 }
 // Keep the student card keys separate. 2B still uses dashboard class controls.
 const bandKeys=Object.freeze(['1','1b','2','3','3b']);
 const bands=Object.freeze(Object.fromEntries(bandKeys.map(k=>[k,Object.freeze([k])])));
 const bandOf=g=>bandKeys.includes(g)?g:undefined;
 function validateTimer(timer){
  if(!timer||typeof timer.closed!=='boolean'||!Number.isSafeInteger(timer.since)||timer.since<0||
   !Number.isSafeInteger(timer.until)||timer.until<=timer.since||timer.until>start(timer.since)+DAY)
   throw Error('Invalid school timer.');
 }
 function validate(p){
  if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Unable to verify school schedule.');
  if(p.rev!==undefined&&(!Number.isSafeInteger(p.rev)||p.rev<0))throw Error('Invalid schedule revision.');
  for(const map of [p.days,p.grants])if(map!==undefined&&(!map||typeof map!=='object'||Array.isArray(map)))throw Error('Invalid school schedule.');
  for(const k of Object.keys(p.days||{})){
   if(!/^\d{4}-\d\d-\d\d$/.test(k)||date(Date.parse(k+'T00:00:00+09:00'))!==k)throw Error('Invalid calendar date.');
   day(p,k);
  }
  if(p.lockAt!=null&&(!Number.isSafeInteger(p.lockAt)||p.lockAt<0))throw Error('Invalid lock time.');
  for(const [g,v] of Object.entries(p.grants||{}))if(!groups.includes(g)||!Number.isSafeInteger(v?.until)||typeof v.ranked!=='boolean')throw Error('Invalid temporary access.');
  for(const m of [p.remote,p.holds])if(m!==undefined){
   if(!m||typeof m!=='object'||Array.isArray(m))throw Error('Invalid timers.');
   for(const [g,v] of Object.entries(m)){
    if(!Object.hasOwn(bands,g))throw Error('Invalid timer grade.');
    validateTimer(v);
   }
  }
  return p;
 }
 function period(p,ms){
  const base=start(ms),d=day(p,date(ms));
  for(const [a,b] of d.slots)if(ms>=base+a*MIN&&ms<base+b*MIN)return {from:base+a*MIN,until:base+b*MIN};
  return null;
 }
 // Build merged ranges, including the next date for midnight transitions.
 function plan(p,grade,ms,teacher=false){
  const base=start(ms),general=[],rank=[],grant=p?.grants?.[grade],until=grant?.until||0;
  const emergency=p?.lockAt||0,key=bandOf(grade);
  const hold=p?.holds?.[key],override=p?.remote?.[key];
  const timer=hold?.until>ms?hold:override?.until>ms?override:null;
  const release=timer&&!timer.closed?timer.until:0;
  // All battles use the same schedule, including saved custom days.
  // Only a temporary class unlock can leave Ranked restricted separately.
  function add(a,b){
   const from=Math.max(a,until,release);
   if(from<b)general.push([from,b]);
   const rankedFrom=grant?.ranked?from:Math.max(a,release);
   if(rankedFrom<b)rank.push([rankedFrom,b]);
  }
  if(!teacher&&grade!=='t'){
   for(let offset=0,horizon=2;offset<horizon;offset++){
    const midnight=base+DAY*offset,d=day(p,date(midnight));
    // Follow a lock through consecutive midnights to find its real end.
    if(offset===horizon-1&&d.slots.some(([,b])=>b===1440))horizon++;
    for(const [a,b] of d.slots){
     const at=midnight+a*MIN,end=midnight+b*MIN;
     add(at,end);
    }
   }
   if(timer?.closed){
    const range=[Math.min(ms,timer.since),timer.until];
    general.push([...range]);rank.push([...range]);
   }
   if(emergency){general.push([emergency,Infinity]);rank.push([emergency,Infinity]);}
  }
  function merge(input){
   const out=[];
   for(const [a,b] of input.sort((x,y)=>x[0]-y[0])){
    const last=out.at(-1);
    if(last&&a<=last[1])last[1]=Math.max(last[1],b);
    else out.push([a,b]);
   }
   return out;
  }
  return {base,general:merge(general),rank:merge(rank),emergency:teacher||grade==='t'?0:emergency};
 }
 function state(plan,ms){
  const one=ranges=>{
   const pair=ranges.find(([,b])=>ms<b);
   const from=pair?.[0]??Infinity,locked=ms>=from;
   return {closed:locked,warning:false,blocked:locked,at:from,until:locked?pair[1]:0};
  };
  const all=one(plan.general),emergency=!!plan.emergency&&plan.emergency<=ms;
  return {all,ranked:one(plan.rank),emergency,preparing:false};
 }
 function bandState(p,key,ms){
  const members=bands[key];
  if(!Object.hasOwn(bands,key))throw Error('Unknown grade.');
  const states=members.map(g=>state(plan(p,g,ms),ms).all);
  const hold=p.holds?.[key],remote=p.remote?.[key];
  const owner=hold?.until>ms||members.some(g=>p.grants?.[g]?.until>ms);
  const timer=hold?.until>ms?hold:remote?.until>ms?remote:null;
  const mixed=states.some(s=>s.closed!==states[0].closed);
  const closed=mixed?null:states[0].closed;
  const changes=states.map(s=>s.closed?s.until:s.at);
  return {closed,owner,disabled:!!p.lockAt||owner,timer,change:timer?.until||Math.min(...changes)};
 }
 function delegation(d){
  if(!d||typeof d.email!=='string'||!/^\S+@[^@\s]+\.[^@\s]+$/.test(d.email)||d.email.split('@').length!==2||
    d.email!==d.email.trim().toLowerCase()||d.email.length>254||!Number.isSafeInteger(d.from)||!Number.isSafeInteger(d.until)||
    d.from<0||d.from>=d.until)throw Error('Enter a Google email and valid dates.');
  return d;
 }
 function timerFor(op,ms){
  if(!Object.hasOwn(bands,op.key))throw Error('Unknown grade.');
  const timer={since:ms,until:op.until,closed:op.closed};
  validateTimer(timer);
  return timer;
 }
 // All remote writes are updates to an existing schedule, with an exact
 // revision check. Retrying after a dashboard action cannot undo that action.
 function remoteEdit(p,op,ms,permit,email){
  validate(p);delegation(permit);
  if(permit.email!==email||ms<permit.from||ms>=permit.until||op.until>permit.until)throw Error('permission');
  if(op.rev!==p.rev||bandState(p,op.key,ms).disabled)throw Error('stale');
  const remote={...p.remote};
  if(op.blockNow){
   // Never let a slow save turn a request to block into an unlock.
   const dayStart=start(ms);
   if(op.day!==dayStart)throw Error('stale');
   if(period(p,ms)){
    // The timetable is already closed. Cancel only an active exception.
    if(!remote[op.key]?.closed&&remote[op.key]?.until>ms){
     delete remote[op.key];
     return {rev:p.rev+1,remote};
    }
    throw Error('stale');
   }
   const next=day(p,date(ms)).slots.find(([a])=>dayStart+a*MIN>ms);
   const until=Math.min(permit.until,dayStart+(next?next[1]*MIN:DAY));
   remote[op.key]=timerFor({key:op.key,closed:true,until},ms);
   return {rev:p.rev+1,remote};
  }
  if(op.reset){
   if(!(remote[op.key]?.until>ms))throw Error('stale');
   delete remote[op.key];
  }else remote[op.key]=timerFor(op,ms);
  return {rev:p.rev+1,remote};
 }
 function edit(old,op,ms){
  const p={version:1,rev:(Number(old?.rev)||0)+1,days:{...old?.days},grants:{...old?.grants},lockAt:old?.lockAt||0};
  p.remote={...old?.remote};p.holds={...old?.holds};
  for(const map of [p.remote,p.holds])for(const [k,v] of Object.entries(map))if(v.until<=ms)delete map[k];
  for(const [g,grant] of Object.entries(p.grants))if(grant.until<=ms)delete p.grants[g];
  if(op.type==='dates'){
   if(!op.keys?.length)throw Error('Select at least one date.');
   if(op.keys.includes(date(ms)))p.remote={};
   for(const k of op.keys){
    if(op.value==='weekday'){
     const dow=new Date(k+'T00:00:00Z').getUTCDay();
     if(!(dow>=1&&dow<=5))throw Error('Select only Monday through Friday for the weekday timetable.');
     p.days[k]=dow===1?'monday':'standard';
    }else if(op.value==='open')delete p.days[k];else p.days[k]=op.value;
   }
  }else if(op.type==='lock'||op.type==='delay'){
   if(op.type==='delay'&&p.lockAt)throw Error('A manual lock is already active or scheduled.');
   p.lockAt=ms+(op.type==='delay'?5*MIN:0);p.grants={};p.holds={};p.remote={};
  }
  else if(op.type==='scheduled'){p.lockAt=0;p.grants={};p.holds={};p.remote={};}
  else if(op.type==='delegate'){p.remote={};}
  else if(op.type==='restoreBand'||op.type==='hold'){
   if(!Object.hasOwn(bands,op.key)||p.lockAt)throw Error('Check grade and manual lock.');
   delete p.remote[op.key];delete p.holds[op.key];
   for(const g of bands[op.key])delete p.grants[g];
   if(op.type==='hold')p.holds[op.key]=timerFor(op,ms);
  }
  else if(op.type==='grant'||op.type==='revoke'){
   if(!op.groups?.length)throw Error('Select a grade or class.');
   if(op.type==='grant'&&p.lockAt)throw Error('Return to Scheduled before granting access.');
   const end=op.end==='period'?period(p,ms)?.until:typeof op.end==='string'?start(ms)+parse(op.end)*MIN:ms+op.end*MIN;
   if(op.type==='grant'&&(!Number.isFinite(end)||end<=ms||end>start(ms)+DAY))throw Error('Select a later time today or choose a current period.');
   for(const g of op.groups){
    if(!groups.includes(g))throw Error('Unknown class.');
    const key=bandOf(g);if(key){delete p.remote[key];delete p.holds[key];}
    if(op.type==='revoke')delete p.grants[g];
    else p.grants[g]={until:end,ranked:op.ranked===true};
   }
  }else throw Error('Unknown school access change.');
  validate(p);
  if(JSON.stringify(p).length>420000)throw Error('Remove older dates before adding more.');
  return p;
 }
 const api=Object.freeze({DAY,MIN,WARN,groups,labels,presets,date,start,time,hhmm,parse,custom,day,validate,period,plan,state,edit,bandKeys,bands,bandState,delegation,remoteEdit});
 root.RPG_SCHOOL_POLICY=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);

