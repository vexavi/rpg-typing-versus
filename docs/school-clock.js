// Separate clocks. Classroom rules keep running while the battle is suspended.
(function(root){
 'use strict';
 function gameClock(env,check){
  const timers=new Map(),frames=new Map();
  let serial=0,paused=false,hold=0,spent=0;
  const raw=()=>env.performance.now();
  const now=()=> (paused?hold:raw())-spent;
  function arm(job){
   if(paused)return;
   job.id=env.setTimeout(()=>{
    job.id=null;check();
    // A missed lock can pause and resume inside check(), rearming this job.
    if(job.id!=null||paused||!timers.has(job.key))return;
    if(job.interval){job.due=now()+job.interval;arm(job);}else timers.delete(job.key);
    job.fn(...job.args);
   },Math.max(0,job.due-now()));
  }
  function add(fn,ms,interval,args){
   const key=++serial,job={key,fn,interval,args,due:now()+Math.max(0,Number(ms)||0)};
   timers.set(key,job);arm(job);return key;
  }
  function cancel(k){const job=timers.get(k);if(job?.id!=null)env.clearTimeout(job.id);timers.delete(k);}
  function draw(job){
   if(paused)return;
   job.id=env.requestAnimationFrame(ts=>{
    job.id=null;check();
    if(job.id!=null||paused||!frames.delete(job.key))return;
    job.fn(ts-spent);
   });
  }
  function pause(lateMs=0){
   if(paused)return;
   hold=raw()-Math.max(0,lateMs);paused=true;
   for(const job of timers.values()){if(job.id!=null)env.clearTimeout(job.id);job.id=null;}
   for(const job of frames.values()){if(job.id!=null)env.cancelAnimationFrame(job.id);job.id=null;}
  }
  function resume(){
   if(!paused)return;
   spent+=raw()-hold;paused=false;
   for(const job of timers.values())arm(job);
   for(const job of frames.values())draw(job);
  }
  return {pause,resume,get paused(){return paused;},performance:{now},
   setTimeout:(f,ms,...args)=>add(f,ms,0,args),clearTimeout:cancel,
   setInterval:(f,ms,...args)=>add(f,ms,Math.max(1,Number(ms)||1),args),clearInterval:cancel,
   requestAnimationFrame(fn){const key=++serial,job={key,fn};frames.set(key,job);draw(job);return key;},
   cancelAnimationFrame(k){const job=frames.get(k);if(job?.id!=null)env.cancelAnimationFrame(job.id);frames.delete(k);}
  };
 }
 // ReadTime is supplied by Firestore, even for a missing schedule document.
 // No client clock writes, extra database or external time service.
 async function sample(user,project,path='cloudConfig/schoolAccess'){
  if(!user||!project)throw Error('Sign in to verify the school time.');
  const token=await user.getIdToken(),base='projects/'+project+'/databases/(default)/documents';
  const name=base+'/'+path;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8500);
  try{
   const sent=performance.now();
   const response=await fetch('https://firestore.googleapis.com/v1/'+base+':batchGet',{
    method:'POST',cache:'no-store',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({documents:[name],mask:{fieldPaths:[path==='cloudConfig/schoolAccess'?'rev':'until']}})});
   if(!response.ok)throw Error('Could not verify school time ('+response.status+').');
   const rows=await response.json(),received=performance.now();
   const row=rows.find(x=>x?.found?.name===name||x?.missing===name),ms=Date.parse(row?.readTime);
   if(!Number.isFinite(ms))throw Error('School time unavailable.');
   return {ms:Math.round(ms+(received-sent)/2),at:received,wall:Date.now(),rev:Number(row?.found?.fields?.rev?.integerValue||0)};
  }finally{clearTimeout(timeout);}
 }
 const api={gameClock,sample};
 root.RPG_SCHOOL_CLOCK=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);

