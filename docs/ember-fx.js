/* Ember • passing cuts. All visual nodes expire independently of damage and scoring. */
(function(g){
 'use strict';
 const quiet=()=>document.hidden||g.RPG_MOTION?.quality?.()==='reduced'||g.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function paint(root,cls,x,y,frames,duration,delay=0){
   const a=document.createElement('i');
   a.className='em-fx '+cls;
   a.setAttribute('aria-hidden','true');
   a.style.left=x+'px';a.style.top=y+'px';
   root.appendChild(a);
   const animation=a.animate(frames,{duration,delay,fill:'both',easing:'cubic-bezier(.19,.72,.24,1)'});
   animation.onfinish=animation.oncancel=()=>a.remove();
   return a;
 }
 const pose=(x,y,r=0,s=1,opacity=1)=>({transform:'translate(-50%,-50%) translate('+x+'px,'+y+'px) rotate('+r+'deg) scale('+s+')',opacity});
 function blade(root,x,y,angle,length,delay,cls=''){
   const a=paint(root,'em-blade '+cls,x,y,
    [pose(0,0,angle,.06,0),{...pose(0,0,angle,1),offset:.28},pose(0,0,angle,1.12,0)],275,delay);
   a.style.width=length+'px';
 }
 function sparks(root,x,y,delay,total){
   for(let i=0;i<total;i++){
     const angle=(i*137+17)*Math.PI/180,l=20+(i*31)%76;
     paint(root,'em-spark',x,y,[pose(0,0,angle*57,1.2),pose(Math.cos(angle)*l,Math.sin(angle)*l+12,angle*57,.23,0)],285+i*12,delay);
   }
 }
 function split(root,x,y,icon,delay){
   for(const d of [-1,1]){
     const a=paint(root,'em-chess',x,y,[pose(0,0,0,.65,0),{...pose(0,0),offset:.19},{...pose(0,0),offset:.4},pose(32*d,46*d+16,d*38,.9,0)],530,delay);
     a.textContent=icon;
     a.style.clipPath=d<0?'polygon(0 0,100% 0,100% 34%,0 69%)':'polygon(0 69%,100% 34%,100% 100%,0 100%)';
   }
   blade(root,x,y,-19,136,delay+82);
 }
 const lunge='assets/stickers/ember-lunge.webp';
 let sprite;
 function prepare(){
   if(sprite||quiet())return;
   sprite=new Image();sprite.alt='';sprite.src=lunge;
   sprite.decode?.().catch(()=>{});
 }
 // The blade reaches the target first. Two quieter echoes follow the same line.
 function echo(root,x,y,d,delay,lite=false){
   prepare();
   if(!sprite)return;
   for(let i=lite?0:2;i>=0;i--){
     const strength=[1,.42,.23][i],trail=i*32;
     const a=paint(root,'em-echo'+(i?' em-after':''),x,y,[
       pose((-218-trail)*d,21,-5*d,1,0),
       {...pose((-116-trail)*d,11,-5*d,1,strength),offset:.27},
       {...pose((-69-trail)*d,7,-5*d,1,strength),offset:.66},
       pose((77-trail)*d,-6,-5*d,1,0)
     ],405,delay+i*21);
     const img=sprite.cloneNode(false);
     if(d<0)img.style.transform='scaleX(-1)';
     a.append(img);
   }
 }
 function launch(root,{from,to,n,type,lite=false}){
   if(!root||!to||quiet()||!root.animate)return null;
   const {x,y}=to,start=from||{x:x-170,y:y+65},dx=x-start.x,dy=y-start.y;
   const check=n===6&&type==='ember-clear',skill=check||type==='ember-slash',ms=n>=5?110:154;
   const angle=Math.atan2(dy,dx)*180/Math.PI;
   if(n===1){
     paint(root,'em-pawn',x,y,[pose(-dx,-dy,-18,.55),pose(-dx*.45,-dy*.45-35,8,1.2),pose(0,0,0,.6,0)],ms+30).textContent='♟';
   }else{
     blade(root,x-dx/2,y-dy/2,angle,Math.hypot(dx,dy)+30,0,'em-trail');
     if(n<5)paint(root,'em-small-sword',x,y,[pose(-dx,-dy,angle+45,.72),pose(0,0,angle+45,1),pose(10,-8,angle-19,.6,0)],ms+80).textContent='⚔';
     if(n===6){echo(root,x,y,1,0,lite);if(skill&&!lite)echo(root,x,y+30,-1,158,true);}
   }
   return {ms,land(){
     if(!root.isConnected||quiet())return;
     if(n>1)blade(root,x,y,-32,n<5?104:skill?285:172,0);
     if(n>=5)blade(root,x,y,41,skill?220:120,46);
     sparks(root,x,y,0,lite?3:skill?12:6);
     if(skill){
       split(root,x,y,check?'♚':n===5?'♟':'♞',0);
       if(check&&!lite){split(root,x-109,y+47,'♜',68);split(root,x+88,y-58,'♝',100);echo(root,x+16,y-55,1,190,true);}
     }
   }};
 }
 function cut(el,delay=0){
   if(!el?.isConnected||quiet()||!el.animate)return;
   const r=g.RPG_UI?.box?.(el)||el.getBoundingClientRect();
   if(!r.width||r.bottom<0||r.top>(g.RPG_UI?.vh?.()||innerHeight))return;
   blade(document.body,r.left+r.width*.5,r.top+r.height*.5,-8,r.width*1.08,delay,'em-word-cut');
 }
 g.RPG_EMBER_FX=Object.freeze({launch,cut,prepare});
})(window);

