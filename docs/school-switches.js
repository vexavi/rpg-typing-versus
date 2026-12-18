// Student access, owner controls and these switches all use the same JST policy.
(function(w){
 'use strict';
 const P=w.RPG_SCHOOL_POLICY,$=id=>document.getElementById(id);
 const names={'1':'１年生','2':'２年生','3':'３年生'};
 const icon=on=>`<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="4.5" y="10" width="15" height="11" rx="2.6"/><path d="M8 10V7a4 4 0 0 1 8 0${on?'v3':''}M12 14v3"/></svg>`;
 const label=c=>c?'BLOCK':'UNBLOCK';
 const write=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 w.schoolSwitches=function(io){
  let data,permit,edit,busy=false,valid=false;
  const clock=io.now,box=$('editor'),hour=$('hour'),minute=$('minute');
  function fill(control,first,last,value){
   control.replaceChildren();
   for(let n=first;n<=last;n++)control.add(new Option(String(n).padStart(2,'0'),String(n)));
   control.value=String(Math.max(first,Math.min(value,last)));
  }
  function minutes(value){
   const start=Number(hour.value)*60;
   fill(minute,Math.max(0,edit.min-start),Math.min(59,edit.max-start),value);
  }
  const rows=Object.keys(names).map(key=>{
   const row=document.createElement('section');
   row.className='grade';row.setAttribute('aria-label',names[key]);
   row.innerHTML=`<div class="info"><div class="name"><strong>${names[key]}</strong>${key==='2'?'':'<small>'+key+'B含む</small>'}</div><div class="state" aria-live="polite"></div></div><div class="switch" role="group" aria-label="${names[key]} 利用制限"></div>`;
   $('grades').appendChild(row);
   const buttons=[true,false].map(closed=>{
    const b=document.createElement('button');b.type='button';
    b.innerHTML=icon(closed)+label(closed);
    b.setAttribute('aria-label',names[key]+' '+label(closed)+(closed?' 利用停止':' 利用可'));
    b.onclick=()=>choose(key,closed);
    row.lastElementChild.appendChild(b);return b;
   });
   return {key,row,buttons,info:row.querySelector('.state')};
  });
  function hide(msg=''){
   data=null;permit=null;valid=false;edit=null;
   if(box.open)box.close();
   $('grades').hidden=true;write($('notice'),msg);write($('clock'),'');
  }
  function render(){
   if(!data||!permit)return;
   const t=clock();
   if(!(t>=permit.from&&t<permit.until)){hide('利用時間外です');io.expired();return;}
   write($('clock'),P.time(t)+' JST');
   if(edit&&(edit.rev!==data.rev||edit.day!==P.start(t)||edit.snapshot!==snapshot(edit.key,t))){
    box.close();edit=null;write($('notice'),'設定が変わりました。もう一度選んでください。');
   }
   for(const {key,row,info,buttons} of rows){
    const s=P.bandState(data,key,t);
    const what=s.closed===null?'一部停止':s.closed?'利用停止':'利用可';
    const when=Number.isFinite(s.change)?(P.date(s.change)!==P.date(t)?P.date(s.change).slice(5).replace('-','/')+' ':'')+P.time(s.change)+'まで':'';
    row.dataset.closed=String(s.closed);
    write(info,s.disabled?what+'・管理者設定':when||what);
    buttons.forEach((b,i)=>{
     b.setAttribute('aria-pressed',String(s.closed===(i===0)));
     b.disabled=busy||s.disabled||!valid||(i===1&&s.closed===false);
    });
   }
  }
  function snapshot(key,t){
   const s=P.bandState(data,key,t);
   return [s.closed,s.disabled,s.timer?.until,!!P.period(data,t)].join('/');
  }
  function choose(key,closed){
   if(!valid||busy||!data)return;
   render();if(!data)return;
   const t=clock(),s=P.bandState(data,key,t);
   if(s.disabled)return;
   const day=P.start(t),cap=Math.min(day+P.DAY,permit.until);
   // UNBLOCK never asks for a time. Remove a manual block during a break.
   // During a scheduled lock, open this period only, bounded by the invitation.
   if(!closed){
    if(!s.closed)return;
    const period=P.period(data,t);
    return save({key,closed:false,rev:data.rev,reset:!period,until:period?Math.min(period.until,cap):0});
   }
   const hint=(s.timer?.closed?s.timer.until:0)||P.period(data,t)?.until||Math.min(s.change,Math.ceil(t/P.MIN+30)*P.MIN);
   const limit=Math.floor((Math.min(cap,hint)-day)/P.MIN);
   const min=Math.floor((t-day)/P.MIN)+1,max=Math.floor((cap-day)/P.MIN);
   edit={key,closed,rev:data.rev,day,cap,min,max,snapshot:snapshot(key,t)};
   fill(hour,Math.floor(min/60),Math.floor(max/60),Math.floor(limit/60));
   minutes(limit%60);
   $('which').textContent=names[key]+'　'+label(closed)+'（'+(closed?'利用停止':'利用可')+'）';
   $('issue').textContent='';$('notice').textContent='';
   $('restore').hidden=!s.timer;box.showModal();hour.focus();
  }
  async function commit(reset){
   if(!valid||busy||!edit)return;
   render();if(!edit)return;
   const {key,closed,rev,day,cap}=edit;
   let until=0;
   if(!reset){
    if(!hour.value||!minute.value)return;
    until=day+(Number(hour.value)*60+Number(minute.value))*P.MIN;
    if(until<=clock()||until>cap){
     $('issue').textContent=until<=clock()?'今より後の時刻を選んでください。':P.time(cap)+'までの時刻を選んでください。';return;
    }
   }
   edit=null;box.close();
   return save({key,closed,rev,until,reset});
  }
  async function save(op){
   busy=true;write($('notice'),'保存中…');render();
   try{
    const result=await io.write(op);
    if(data&&result.rev>=data.rev)data=P.validate(result);
    if(data)write($('notice'),'');
   }catch(e){
    if(data)write($('notice'),e.message==='stale'?'設定が変わりました。もう一度選んでください。':'保存できませんでした。設定を確認してください。');
   }finally{busy=false;render();}
  }
  $('timer').onsubmit=e=>{e.preventDefault();void commit(false);};
  $('restore').onclick=()=>void commit(true);
  $('cancel').onclick=()=>box.close();
  box.onclose=()=>{if(!box.open)edit=null;};
  hour.onchange=()=>{if(edit)minutes(Number(minute.value));write($('issue'),'');};
  minute.onchange=()=>write($('issue'),'');
  const timer=setInterval(render,500);
  return {hide,render,receive(p,d){
   P.validate(p);P.delegation(d);
   if(data&&p.rev<data.rev)return;
   if(!data)write($('notice'),'');
   data=p;permit=d;valid=true;$('grades').hidden=false;render();
  },destroy(){clearInterval(timer);hide();}};
 };
})(window);
