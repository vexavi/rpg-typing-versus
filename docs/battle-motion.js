/* 149 • Presentation timeline. Game HP and input remain synchronous.
 * At most one canvas, one combat frame loop and one set of pending impacts per field.
 */
((pageClock)=>{
 'use strict';
 const {performance,setTimeout,clearTimeout,requestAnimationFrame,cancelAnimationFrame}=pageClock;
 const $=id=>document.getElementById(id), Q=()=>window.RPG_MOTION?.quality?.()||'full';
 const tau=2*Math.PI;
 const styles={
  rift:{color:'#95e8ff',secondary:'#9188ff',kind:'mist'},
  valcrest:{color:'#ffcc65',secondary:'#cbdef0',kind:'metal'},
  vesper:{color:'#ff446c',secondary:'#ffe0eb',kind:'rose'},
  amethyst:{color:'#dea3ff',secondary:'#9b71ff',kind:'crystal'},
  normal:{color:'#ffd259',secondary:'#fff4ce',kind:'spark'}
 };
 const accents={tavi:'#ffad42',lupa:'#ff4868',nitrate:'#ffba23',hound:'#ff153b',cassian:'#ffd97b',kurone:'#ff4aa6',heart:'#e8be75'};
 const flight=new Set(),effects=new Map(),particles=[],pool=[];
 let pending=0,generation=0,canvas,ctx,width=0,height=0,frame=0,view=null,zone='normal',finish=null,down=false;
 const clock=()=>performance.now();
 const safe=fn=>{try{return fn()}catch(e){console.warn('Battle animation skipped',e)}};
 function run(node,key,frames,ms,delay=0,hold=false){
  if(!node?.animate||Q()==='reduced'||document.hidden)return;
  effects.get(key)?.cancel();
  const a=node.animate(frames,{duration:ms,delay,easing:'linear',fill:hold?'forwards':'none'});
  effects.set(key,a);
  a.onfinish=()=>{if(!hold&&effects.get(key)===a)effects.delete(key)};
  return a;
 }
 function bounds(){
  const field=$('battlefield'),wrap=field?.querySelector('.bossWrap');if(!wrap)return null;
  const b=field.getBoundingClientRect(),r=wrap.getBoundingClientRect(),k=b.width/field.clientWidth||1;
  const w=r.width/k,h=r.height/k;
  return {x:(r.left-b.left)/k+w*.5,y:(r.top-b.top)/k+h*.45,size:Math.min(w,h),w,h};
 }
 function resize(){
  const b=$('battlefield');if(!b||!canvas)return;
  const w=b.clientWidth,h=b.clientHeight;if(!w||!h)return;
  const ratio=Math.min(Q()==='lite' ? .67:1,1250/w);
  const n=Math.round(w*ratio),m=Math.round(h*ratio);
  if(n!==canvas.width||m!==canvas.height){canvas.width=n;canvas.height=m}
  width=w;height=h;ctx.setTransform(n/w,0,0,m/h,0,0);
 }
 function surface(){
  if(Q()==='reduced'||document.hidden)return false;
  if(!canvas?.isConnected){
   const field=$('battlefield');if(!field)return false;
   canvas=document.createElement('canvas');canvas.className='ta-particles';canvas.setAttribute('aria-hidden','true');
   ctx=canvas.getContext('2d');if(!ctx)return false;
   field.appendChild(canvas);resize();
  }
  return !!(ctx&&width&&height);
 }
 function piece(x,y,vx,vy,size,ttl,color,kind,angle,gravity,spin,delay=0){
  if(particles.length>=(Q()==='lite'?26:110))return;
  const p=pool.pop()||{};
  Object.assign(p,{x,y,vx,vy,size,ttl,color,kind,angle,gravity,spin,born:clock()+delay});
  particles.push(p);
  if(!frame)frame=requestAnimationFrame(draw);
 }
 function draw(now){
  frame=0;if(!ctx)return;
  ctx.clearRect(0,0,width,height);
  if(document.hidden||Q()==='reduced'){recycle();return}
  ctx.save();
  // Extra lighting, sparks and debris stay out of the typing lane.
  const edge=view?.left||0;ctx.beginPath();ctx.rect(edge,0,width-edge,height);ctx.clip();
  for(let i=particles.length-1;i>=0;i--){
   const p=particles[i],age=now-p.born;if(age<0)continue;
   const t=age/p.ttl;
   if(t>=1){pool.push(p);particles[i]=particles[particles.length-1];particles.pop();continue}
   const s=age/1000,x=p.x+p.vx*s*(1-.31*t),y=p.y+p.vy*s+p.gravity*s*s;
   const r=p.size*(1-t*.55);
   ctx.save();ctx.translate(x,y);ctx.rotate(p.angle+s*p.spin);
   ctx.fillStyle=p.color;ctx.globalAlpha=Math.pow(1-t,1.42);
   switch(p.kind){
    case 'mist': case 'rose':
     ctx.globalAlpha*=p.kind==='mist' ? .23:.9;
     ctx.beginPath();ctx.ellipse(0,0,r,r*(.3+.18*Math.sin(t*7)),0,0,tau);ctx.fill();break;
    case 'pixel':ctx.fillRect(-r,-r,r*1.85,r*1.85);break;
    case 'metal':ctx.fillRect(-r,-r*.48,2*r,.92*r);ctx.fillStyle='#fff';ctx.fillRect(-r,-r*.48,2*r,1.45);break;
    case 'crystal':
     ctx.beginPath();ctx.moveTo(-r*1.3,0);ctx.lineTo(.25*r,-r*.52);ctx.lineTo(r,.1*r);ctx.lineTo(0,r*.55);ctx.closePath();ctx.fill();
     ctx.fillStyle='#fff';ctx.globalAlpha*=.68;ctx.beginPath();ctx.moveTo(-r*1.3,0);ctx.lineTo(.25*r,-r*.52);ctx.lineTo(r,.1*r);ctx.fill();break;
    default:
     ctx.beginPath();ctx.moveTo(-r*1.5,0);ctx.lineTo(0,-r*.15);ctx.lineTo(r*.45,0);ctx.lineTo(0,r*.15);ctx.closePath();ctx.fill();
   }
   ctx.restore();
  }
  ctx.restore();if(particles.length)frame=requestAnimationFrame(draw);
 }
 function recycle(){
  cancelAnimationFrame(frame);frame=0;while(particles.length)pool.push(particles.pop());
  ctx?.clearRect(0,0,width,height);
 }
 function shower(point,count,kind,color,secondary,finishHit=false){
  if(!point||!surface())return;
  const {x,y}=point;
  const max=Q()==='lite'?Math.min(count,finishHit?14:5):count;
  for(let i=0;i<max;i++){
   const a=i*2.39996+Math.random()*.32,cos=Math.cos(a),sin=Math.sin(a),speed=(finishHit?160:100)+Math.random()*(finishHit?340:240);
   const spread=finishHit?Math.random()*(point.size||210)*.33:2;
   const r=kind==='mist'?26+Math.random()*38:kind==='pixel'?2+Math.random()*5:(finishHit?7:3)+Math.random()*(finishHit?16:8);
   const g=kind==='mist'?-85:kind==='metal'?680:kind==='rose'?155:finishHit?400:125;
   piece(x+cos*spread,y+sin*spread,cos*speed,kind==='mist'?-90:sin*speed-(finishHit?60:0),r,
    (finishHit?660:275)+Math.random()*(finishHit?350:170),i%3?color:secondary,kind,a, g,kind==='spark'?0:Math.random()*10-5,finishHit?(i%8)*17:0);
  }
 }
 function pulse(point,color,large=false){
  if(!point||Q()==='reduced'||!$('battlefield'))return;
  const el=document.createElement('i');el.className='ta-light';el.setAttribute('aria-hidden','true');
  const d=Math.min(large?420:190,(point.size||210)*(large?1.15:.66));
  el.style.cssText='left:'+point.x+'px;top:'+point.y+'px;width:'+d+'px;height:'+d+'px;--tone:'+color;
  $('battlefield').appendChild(el);setTimeout(()=>el.remove(),370);
 }
 function recoil(level,point,th,lethal){
  if(Q()==='reduced'||document.hidden)return;
  const big=level>=2,hero=level>=3,hold=lethal?120:hero?70:big?40:0;
  const img=document.querySelector('#battlefield .bossInner');
  const kick=lethal?19:hero?14:big?9:4,ms=hold+(big?280:156);
  const pos=(x,y)=>x+'px '+y+'px';
  // Contact pause belongs only to the boss composite. No gameplay or input timer stops.
  run(img,'recoil',[
   {offset:0,translate:pos(0,0)},{offset:16/ms,translate:pos(kick,-kick*.23)},
   {offset:(16+hold)/ms,translate:pos(kick,-kick*.23),easing:'cubic-bezier(.18,.74,.29,1)'},
   {offset:(hold+(big?135:88))/ms,translate:pos(-kick*.19,0)},{offset:1,translate:pos(0,0)}
  ],ms);
  if(big&&Q()==='full')run($('bgImg'),'camera',[
   {scale:'1'},{scale:hero?'1.055':'1.028',offset:.16,easing:'ease-out'},{scale:'1'}
  ],ms+90);
  if(!point)return;
  if(big||Q()==='full')pulse(point,th?.c1||'#ffcb48',big);
  if(big)shower(point,hero?18:9,th?.id==='kurone'?'pixel':th?.id==='lupa'?'rose':'spark',th?.c1||'#ffcb48',th?.c2||'#ffffff');
 }
 function shake(level){
  if(Q()!=='full')return;
  const k=level>2?5:level>1?3:1;
  run($('bgImg'),'tremor',[{translate:'0 0',scale:'1.022'},{translate:k+'px 1px',scale:'1.022'},{translate:-k+'px -1px',scale:'1.022'},{translate:'0 0',scale:'1'}],195);
 }
 function climate(){
  const field=$('battlefield');if(!field)return;
  field.querySelector('.ta-climate')?.remove();
  if(!view||!['rift','valcrest','vesper'].includes(zone)||Q()==='reduced')return;
  const e=document.createElement('div');e.className='ta-climate ta-'+zone;e.setAttribute('aria-hidden','true');
  const count=Q()==='lite'?3:zone==='rift'?5:11;
  for(let i=0;i<count;i++){
   const p=document.createElement('i');p.style.cssText='--x:'+((i*61+13)%99)+'%;--y:'+((i*31+11)%83)+'%;--s:'+(5+i%5*1.15)+'s;--lag:-'+(i*.87+1)+'s';e.appendChild(p);
  }
  field.appendChild(e);
 }
 function scene(info={}){
  const key=String(info.chapter||'');
  zone=({'1':'rift','2':'valcrest','3':'vesper'})[key]||(/amethyst/i.test(info.boss||'')?'amethyst':'normal');
  const lane=$('wordLane'),field=$('battlefield');
  view={...info,left:lane?lane.offsetLeft+lane.offsetWidth:0};
  if(field)field.dataset.territory=zone;
  climate();resize();
 }
 // A single visual ledger lets overlapping hits land out of order without rewinding HP.
 function hp(real,max){return pending?Math.min(max,Math.round((real+pending)*10000)/10000):real}
 function collapse(target){
  if(Q()==='reduced'||document.hidden)return;
  const s=styles[zone],at=target||bounds(),wrap=document.querySelector('#battlefield .bossWrap');
  if(!at||!wrap)return;
  const size=Math.min(at.size||300,430);
  const fractures=document.createElement('div');fractures.className='ta-fractures';fractures.setAttribute('aria-hidden','true');
  fractures.style.cssText='--tone:'+s.color+';width:'+size+'px;height:'+size+'px;left:'+at.x+'px;top:'+at.y+'px';
  for(let i=0;i<7;i++){
   const r=document.createElement('b');r.style.cssText='--a:'+(i*51+9)+'deg;--d:'+(i%3*27)+'ms';fractures.appendChild(r)
  }
  $('battlefield').appendChild(fractures);setTimeout(()=>fractures.remove(),800);
  const rose=zone==='vesper',fog=zone==='rift';
  const drift=fog?'-14%':rose?'3%':'12%';
  run(wrap,'defeat',[
   {offset:0,opacity:1,translate:'0 0'},{offset:.24,opacity:1,translate:'0 0',easing:'cubic-bezier(.4,0,.6,1)'},
   {offset:.5,opacity:.85,translate:'0 -2%'},{offset:1,opacity:0,translate:'0 '+drift}
  ],Q()==='lite'?405:650,0,true);
  run($('bgImg'),'fadeout',[{opacity:.85},{opacity:.34}],530,0,true);
  shower(at,46,s.kind,s.color,s.secondary,true);
 }
 function settle(ok){
  if(!finish)return;
  const done=finish;finish=null;clearTimeout(done.timeout);done.resolve(ok);
 }
 function contact({strike,loss,lethal,feedback,refresh}){
  const seq=generation;
  const wait=Q()==='reduced'||document.hidden?0:Math.min(480,Math.max(0,Number(strike?.ms)||0));
  const job={loss,seq};
  if(lethal){
   down=true;
   let resolve;const promise=new Promise(r=>{resolve=r});
   finish={promise,resolve,timeout:setTimeout(()=>settle(true),wait+1080)};
  }
  pending+=loss;
  const land=()=>{
   if(seq!==generation||!flight.delete(job))return;
   pending=flight.size?Math.max(0,pending-loss):0;
   if(lethal){
    for(const other of flight)clearTimeout(other.timer);flight.clear();pending=0;
   }
   if(!document.hidden){
    safe(()=>strike?.land?.(lethal));
    safe(feedback);
    if(!strike)safe(()=>recoil(lethal?3:1,bounds(),null,lethal));
   }
   safe(refresh);
   if(lethal){
    if(Q()==='reduced'||document.hidden){settle(true);return}
    safe(()=>collapse(strike?.point));
    const duration=Q()==='lite'?515:830;
    setTimeout(()=>{if(seq===generation)settle(true)},duration);
   }
  };
  flight.add(job);
  if(wait)job.timer=setTimeout(land,wait);else land();
 }
 function reset(){
  generation++;settle(false);pending=0;down=false;
  for(const job of flight)clearTimeout(job.timer);flight.clear();
  for(const a of effects.values())a.cancel();effects.clear();recycle();
  const field=$('battlefield');field?.querySelectorAll('.ta-light,.ta-fractures,.ta-climate').forEach(e=>e.remove());
  if(field)delete field.dataset.territory;
  view=null;
 }
 function onResize(){
  if(view){const l=$('wordLane');view.left=l?l.offsetLeft+l.offsetWidth:0}
  resize();
 }
 window.addEventListener('resize',onResize);
 window.addEventListener('ta-motion-change',()=>{if(view){climate();resize()}if(Q()==='reduced')recycle()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)recycle()});
 window.RPG_IMPACT=Object.freeze({scene,reset,contact,hp,recoil,shake,accent:id=>accents[id],ending:()=>finish?.promise||Promise.resolve(true),get defeated(){return down}});
})(globalThis.RPG_SCHOOL?.game||{performance:{now:()=>performance.now()},setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a),requestAnimationFrame:(...a)=>requestAnimationFrame(...a),cancelAnimationFrame:(...a)=>cancelAnimationFrame(...a)});
