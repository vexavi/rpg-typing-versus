// Student access, owner controls and these switches all use the same JST policy.
(function(w){
 'use strict';
 const P=w.RPG_SCHOOL_POLICY,$=id=>document.getElementById(id);
 const names={'1':'１年生','1b':'1B','2':'２年生','3':'３年生','3b':'3B'};
 const icon=on=>`<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="4.5" y="10" width="15" height="11" rx="2.6"/><path d="M8 10V7a4 4 0 0 1 8 0${on?'v3':''}M12 14v3"/></svg>`;
 const label=c=>c?'BLOCK':'UNBLOCK';
 const write=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 w.schoolSwitches=function(io){
  let data,permit,edit,busy=false,valid=false,generation=0,alarm=null,boundary=0;
  // v206 If the editor closes without the teacher's say (reconnect, settings changed), `kept` remembers
  // the chosen time so reopening the same grade shows it again instead of a new default.
  let kept=null,noticeUntil=0,paused=false;
  const clock=io.now,box=$('editor'),list=$('ddList'),pad=n=>String(n).padStart(2,'0');
  // v206 Hour / minute drop-downs drawn by the page. Chromebook's built-in list for 60 minutes could run off
  // the screen, so some minutes could not be picked. This list always fits on screen and scrolls.
  let openDd=null,active=-1,typed='',typedAt=0;
  function dropdown(el){
   const dd={el,first:0,last:-1,v:0,onchange:null,
    get value(){return dd.last>=dd.first?String(dd.v):'';},
    set(first,last,value){dd.first=first;dd.last=last;dd.v=Math.max(first,Math.min(value,last));el.textContent=pad(dd.v);if(openDd===dd)closeList();},
    pick(v){if(v<dd.first||v>dd.last)return;const changed=v!==dd.v;dd.v=v;el.textContent=pad(v);if(changed)dd.onchange?.();},
    focus(){el.focus();}};
   el.onclick=()=>openDd===dd?closeList(true):openList(dd);
   // Like a select: ↑/↓ step the value while the list is closed.
   el.onkeydown=e=>{if(openDd)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(e.altKey)return openList(dd);dd.pick(dd.v+(e.key==='ArrowDown'?1:-1));}};
   return dd;
  }
  function mark(){
   for(const o of list.children){const n=Number(o.dataset.v);o.classList.toggle('active',n===active);o.setAttribute('aria-selected',String(n===openDd?.v));}
   const a=list.querySelector('.active');if(a){list.setAttribute('aria-activedescendant',a.id);a.scrollIntoView({block:'nearest'});}
  }
  function place(dd){
   const r=dd.el.getBoundingClientRect(),gap=6,edge=8,full=list.scrollHeight;
   const below=innerHeight-r.bottom-gap-edge,above=r.top-gap-edge;
   const down=below>=Math.min(full,240)||below>=above;
   const h=Math.max(96,Math.min(full,320,down?below:above));
   list.style.maxHeight=h+'px';list.style.minWidth=r.width+'px';
   list.style.left=Math.max(edge,Math.min(r.left,innerWidth-edge-list.offsetWidth))+'px';
   list.style.top=(down?r.bottom+gap:r.top-gap-Math.min(h,full))+'px';
  }
  function openList(dd){
   closeList();if(dd.last<dd.first)return;
   openDd=dd;dd.el.setAttribute('aria-expanded','true');list.setAttribute('aria-label',dd.el.getAttribute('aria-label'));
   list.replaceChildren();
   for(let n=dd.first;n<=dd.last;n++){
    const o=document.createElement('div');o.setAttribute('role','option');o.id='dd-'+dd.el.id+'-'+n;o.dataset.v=String(n);o.textContent=pad(n);
    o.onpointerdown=e=>e.preventDefault(); // keep focus on the list
    o.onclick=()=>{dd.pick(n);closeList(true);};
    o.onpointermove=()=>{if(active!==n){active=n;mark();}};
    list.appendChild(o);
   }
   list.hidden=false;active=dd.v;place(dd);mark();
   list.querySelector('.active')?.scrollIntoView({block:'center'});
   list.focus({preventScroll:true});
  }
  function closeList(refocus=false){
   if(!openDd)return;const dd=openDd;openDd=null;active=-1;
   list.hidden=true;list.replaceChildren();dd.el.setAttribute('aria-expanded','false');
   if(refocus)dd.el.focus();
  }
  list.onkeydown=e=>{
   const dd=openDd;if(!dd)return;
   const move={ArrowDown:1,ArrowUp:-1,PageDown:10,PageUp:-10}[e.key];
   if(move){e.preventDefault();active=Math.max(dd.first,Math.min(dd.last,active+move));mark();return;}
   if(e.key==='Home'||e.key==='End'){e.preventDefault();active=e.key==='Home'?dd.first:dd.last;mark();return;}
   if(e.key==='Enter'||e.key===' '){e.preventDefault();dd.pick(active);closeList(true);return;}
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeList(true);return;}
   if(e.key==='Tab'){closeList(true);return;}
   if(/^\d$/.test(e.key)){ // type a number to jump to it (e.g. 3 then 7 → 37)
    typed=(performance.now()-typedAt<900?typed:'')+e.key;typedAt=performance.now();
    const n=Number(typed);if(n>=dd.first&&n<=dd.last){active=n;mark();}
    else if(Number(e.key)>=dd.first&&Number(e.key)<=dd.last){typed=e.key;active=Number(e.key);mark();}
   }
  };
  list.onblur=()=>setTimeout(()=>{if(openDd&&document.activeElement!==list)closeList();},0);
  document.addEventListener('pointerdown',e=>{if(openDd&&!list.contains(e.target)&&e.target!==openDd.el)closeList();},true);
  window.addEventListener('resize',()=>closeList());
  box.addEventListener('scroll',()=>{if(openDd)place(openDd);},true);
  box.addEventListener('cancel',e=>{if(openDd){e.preventDefault();closeList(true);}});
  const hour=dropdown($('hour')),minute=dropdown($('minute'));
  function fill(control,first,last,value){control.set(first,last,value);}
  // The editor closed by itself: remember the choice for this grade and day.
  function interrupted(){if(edit&&box.open&&hour.value&&minute.value)kept={key:edit.key,day:edit.day,value:Number(hour.value)*60+Number(minute.value)};}
  function minutes(value){
   const start=Number(hour.value)*60;
   fill(minute,Math.max(0,edit.min-start),Math.min(59,edit.max-start),value);
  }
  const rows=P.bandKeys.map(key=>{
   const row=document.createElement('section');
   row.className='grade';row.dataset.group=key;row.setAttribute('aria-label',names[key]);
   row.innerHTML=`<div class="info"><div class="name"><strong>${names[key]}</strong></div><div class="state" aria-live="polite"></div></div><div class="switch" role="group" aria-label="${names[key]} 利用制限"></div>`;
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
   clearTimeout(alarm);alarm=null;boundary=0;
   generation++;busy=false;data=null;permit=null;valid=false;paused=false;interrupted();edit=null;
   if(box.open)box.close();
   $('grades').hidden=true;write($('notice'),msg);write($('clock'),'');
  }
  function render(){
   if(!data||!permit)return;
   const t=clock();
   if(!(t>=permit.from&&t<permit.until)){hide('利用時間外です');io.expired();return;}
   write($('clock'),P.time(t)+' JST');
   // v207 A change for another class (or a timer ending elsewhere) keeps this editor open: only a change
   // to this class's own state, or a new day, closes it.
   if(edit&&edit.rev!==data.rev&&edit.day===P.start(t)&&edit.snapshot===snapshot(edit.key,t))edit.rev=data.rev;
   if(edit&&(edit.rev!==data.rev||edit.day!==P.start(t)||edit.snapshot!==snapshot(edit.key,t))){
    interrupted();box.close();edit=null;write($('notice'),'設定が変わりました。もう一度選んでください。');noticeUntil=t+10000;
   }
   if(noticeUntil&&t>=noticeUntil){noticeUntil=0;if(!busy)write($('notice'),'');}
   let next=permit.until;
   for(const {key,row,info,buttons} of rows){
    const s=P.bandState(data,key,t);
    next=Math.min(next,s.change);
    const what=s.closed===null?'一部停止':s.closed?'利用停止':'利用可';
    const when=Number.isFinite(s.change)?(P.date(s.change)!==P.date(t)?P.date(s.change).slice(5).replace('-','/')+' ':'')+P.time(s.change)+'まで':'';
    row.dataset.closed=String(s.closed);
    write(info,s.disabled?what+'・管理者設定':when||what);
    buttons.forEach((b,i)=>{
     b.setAttribute('aria-pressed',String(s.closed===(i===0)));
     b.disabled=busy||s.disabled||!valid||(i===0&&s.closed===true)||(i===1&&!s.closed&&!s.timer);
    });
   }
   // Update pressed states at the deadline, even between clock ticks.
   if(boundary!==next){
    clearTimeout(alarm);boundary=next;
    alarm=setTimeout(()=>{boundary=0;alarm=null;render();},Math.max(1,Math.min(2147483647,next-t)));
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
   const period=P.period(data,t);
   if(closed){
    if(s.closed)return;
    return save({key,blockNow:true,day,rev:data.rev});
   }
   if(!s.closed&&!s.timer)return;
   // Only a confirmed end time can open a grade. Do not carry an old
   // block's deadline into the next unlock.
   const hint=(!s.timer?.closed&&s.timer?.until)||Math.min(period?.until||s.change,Math.ceil(t/P.MIN+30)*P.MIN);
   const min=Math.floor((t-day)/P.MIN)+1,max=Math.floor((cap-day)/P.MIN);
   if(min>max){write($('notice'),'設定できる終了時刻がありません。');return;}
   // Reopening after an interruption brings back the time the teacher had chosen (if it is still allowed).
   const back=kept&&kept.key===key&&kept.day===day&&kept.value>=min&&kept.value<=max?kept.value:null;kept=null;
   const limit=back??Math.floor((Math.min(cap,hint)-day)/P.MIN);
   edit={key,rev:data.rev,day,cap,min,max,snapshot:snapshot(key,t)};
   fill(hour,Math.floor(min/60),Math.floor(max/60),Math.floor(limit/60));
   minutes(limit%60);
   $('which').textContent=names[key]+'　UNBLOCK（利用可）';
   $('issue').textContent='';$('notice').textContent='';
   box.showModal();hour.focus();
  }
  async function commit(){
   if(paused&&edit){write($('issue'),'再接続中です。少し待ってから決定してください。');return;}
   if(!valid||busy||!edit)return;
   render();if(!edit||!hour.value||!minute.value)return;
   const {key,rev,day,cap}=edit;
   const until=day+(Number(hour.value)*60+Number(minute.value))*P.MIN;
   if(until<=clock()||until>cap){
    $('issue').textContent=until<=clock()?'今より後の時刻を選んでください。':P.time(cap)+'までの時刻を選んでください。';return;
   }
   edit=null;kept=null;box.close();
   return save({key,closed:false,rev,until});
  }
  async function save(op){
   const request=generation;
   busy=true;write($('notice'),'保存中…');render();
   try{
    const result=await io.write(op);
    if(request!==generation)return;
    if(data&&result.rev>=data.rev)data=P.validate(result);
    if(data)write($('notice'),'');
   }catch(e){
    if(request===generation&&data)write($('notice'),e.message==='stale'?'設定が変わりました。もう一度選んでください。':'保存できませんでした。設定を確認してください。');
   }finally{if(request===generation){busy=false;render();}}
  }
  $('timer').onsubmit=e=>{e.preventDefault();void commit();};
  $('cancel').onclick=()=>{kept=null;box.close();};
  box.onclose=()=>{closeList();if(!box.open)edit=null;};
  hour.onchange=()=>{if(edit)minutes(Number(minute.value));write($('issue'),'');};
  minute.onchange=()=>write($('issue'),'');
  const timer=setInterval(render,500);
  return {hide,render,receive(p,d){
   P.validate(p);P.delegation(d);
   if(data&&p.rev<data.rev)return;
   if(!data||paused)write($('notice'),'');
   paused=false;data=p;permit=d;valid=true;$('grades').hidden=false;render();
  },
  // v207 The live connection dropped for a moment: keep everything on screen, but no saving until it is back.
  pause(msg){if(!data)return;paused=true;valid=false;write($('notice'),msg);render();},
  resume(){if(!paused)return;paused=false;valid=!!data;if(!busy)write($('notice'),'');write($('issue'),'');render();},
  destroy(){clearInterval(timer);hide();}};
 };
})(window);
