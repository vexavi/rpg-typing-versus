/* v211 Territory 4 · Belladonna: how the family's tricks look.
 * Pictures only. belladonna.js owns every rule and calls these; if one fails, the battle goes on.
 * The seal, rose, dagger, thorn wreath and crest are cut from the territory's own banner art.
 * Only transform and opacity are animated, and the number of moving pieces is capped (Chromebooks).
 */
(function(root){
 'use strict';
 const doc=root.document;if(!doc?.createElement)return;
 const quality=()=>root.RPG_MOTION?.quality?.()||'full';
 const still=()=>quality()==='reduced'||!!root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 const lite=()=>quality()==='lite';
 const MAX=44;
 const el=(cls,parent,html='')=>{const e=doc.createElement('i');e.className=cls;e.setAttribute('aria-hidden','true');if(html)e.innerHTML=html;parent?.appendChild(e);return e;};
 const rnd=(a,b)=>a+Math.random()*(b-a);
 let lane=null,layer=null,trim=null,petals=null,ward=null,wardTimer=0,vines=null;

 // ---- small drawings ----
 const G='<linearGradient id="bnG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe9b4"/><stop offset=".45" stop-color="#d9a950"/><stop offset="1" stop-color="#85591f"/></linearGradient>';
 const HAT=`<svg viewBox="0 0 64 34" width="58" height="31"><defs>${G}</defs><path d="M15 21Q14 8 20 4Q27 0 32 4Q38 0 44 4Q50 8 49 21Z" fill="#101612" stroke="url(#bnG)" stroke-width="1.6"/><path d="M15 16Q32 21 49 16L49.3 21Q32 26 14.7 21Z" fill="#a5142f"/><path d="M1 21Q10 19 15 21Q32 27 49 21Q54 19 63 21Q54 32 32 32Q10 32 1 21Z" fill="#101612" stroke="url(#bnG)" stroke-width="1.6"/><path d="M42 15.500l3-2.5 3 2.5-1 3.500h-4z" fill="#ff5a70"/></svg>`;
 const NIB=`<svg viewBox="0 0 74 34" width="67" height="31"><defs>${G}</defs><path d="M2 12L30 10.500Q34 17 30 23.500L2 22Z" fill="#15110f" stroke="#0a0808"/><path d="M29 10L36 10V24L29 24Z" fill="url(#bnG)" stroke="#6d4716"/><path d="M36 10.500Q52 9 66 17Q52 25 36 23.500Z" fill="url(#bnG)" stroke="#6d4716"/><path d="M47 17H66" stroke="#3b250a" stroke-width="1.3"/><circle cx="46" cy="17" r="1.9" fill="#3b250a"/><path d="M67 17q5 5 1.5 8.500q-4.5 1-4.2-3.200z" fill="#0b0910"/></svg>`;
 const STAMP=(t,cls='')=>`<b class="bn-stamp ${cls}">${t}</b>`;
 const MARK={omerta:'<u class="bn-tail"></u><u class="bn-wax"></u>',ink:NIB,document:STAMP('CONFIDENTIAL'),informant:HAT,exposed:STAMP('DECLASSIFIED','is-gold')};

 // The object a word is wrapped in: the plate is CSS, this adds its centrepiece and end caps.
 function dress(w,kind){if(!w?.appendChild)return;undress(w);const m=el('bn-mark is-'+kind,w,MARK[kind]||'');place(w,m);if(!still())m.classList.add('is-in');}
 // In the free space between the Japanese and the English; left out when a long phrase needs the room.
 function place(w,m){
  const text=w.querySelector('.prompt')?.firstChild,a=w.querySelector('.answer');if(!text||!a||!doc.createRange)return;
  const range=doc.createRange();range.selectNodeContents(text);const p=range.getBoundingClientRect(),q=a.getBoundingClientRect(),b=w.getBoundingClientRect(),c=m.getBoundingClientRect();
  if(!(b.width>0))return;const free=q.left-p.right;m.style.left=((p.right+q.left)/2-b.left)/b.width*100+'%';
  if(free<c.width+12)m.classList.add(free>54?'is-small':'is-none');
 }
 function undress(w){w?.querySelector?.(':scope>.bn-mark')?.remove();}

 // ---- pieces that fly ----
 function ready(){if(!lane?.isConnected)return false;if(!layer?.isConnected)layer=el('bn-layer',lane);return !doc.hidden;}
 const room=n=>ready()&&layer.childElementCount+n<=(lite()?MAX/2:MAX);
 // Word position inside the lane, whatever the page zoom is.
 function at(w){const a=w.getBoundingClientRect(),b=lane.getBoundingClientRect(),k=b.width?lane.offsetWidth/b.width:1;return {x:(a.left-b.left)*k,y:(a.top-b.top)*k,w:a.width*k,h:a.height*k};}
 function fly(cls,x,y,frames,ms,o={}){
  const e=el(cls,layer,o.html||'');e.style.left=x+'px';e.style.top=y+'px';if(o.style)Object.assign(e.style,o.style);
  const done=()=>e.remove();if(!e.animate){setTimeout(done,ms);return e;}
  const a=e.animate(frames,{duration:ms,delay:o.delay||0,easing:o.ease||'cubic-bezier(.15,.7,.3,1)',fill:'both'});a.onfinish=a.oncancel=done;return e;
 }
 const T=(x,y,r=0,s=1)=>`translate(-50%,-50%) translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${r.toFixed(0)}deg) scale(${s})`;
 function roses(x,y,n,spread=120,drop=70){
  if(lite())n=Math.ceil(n/2);if(!room(n))return;
  for(let i=0;i<n;i++){const dx=rnd(-spread,spread),r=rnd(-160,160);fly('bn-petal p'+(i%3),x,y,[{transform:T(0,0,0,.3),opacity:0},{transform:T(dx*.55,-rnd(14,46),r*.5,1),opacity:1,offset:.28},{transform:T(dx,rnd(drop*.5,drop),r,.85),opacity:0}],rnd(850,1350),{ease:'cubic-bezier(.2,.6,.45,1)'});}
 }
 function sweep(p,cls){if(!room(1))return;fly('bn-sweep '+cls,p.x+p.w/2,p.y+p.h/2,[{transform:'translate(-50%,-50%) scale(.2,.5)',opacity:1},{transform:'translate(-50%,-50%) scale(1.04,1)',opacity:1,offset:.45},{transform:'translate(-50%,-50%) scale(1.08,.05)',opacity:0}],520,{style:{width:p.w+'px',height:(p.h+10)+'px'}});}
 function title(p,text,cls=''){if(!ready())return;const y=Math.max(20,p.y-4);fly('bn-shout '+cls,p.x+p.w/2,y,[{transform:'translate(-50%,-50%) scale(1.5)',opacity:0},{transform:'translate(-50%,-50%) scale(1)',opacity:1,offset:.16},{transform:'translate(-50%,-50%) scale(1)',opacity:1,offset:.7},{transform:'translate(-50%,-90%) scale(1)',opacity:0}],still()?900:1050,{html:text});}
 // The dagger comes down point first, sticks, then fades.
 function stab(x,y,size=110){
  if(!room(1))return;const tip='translate(-50%,-100%)';
  fly('bn-dagger',x,y,[{transform:`${tip} translate3d(26px,-190px,0) rotate(9deg)`,opacity:0},{transform:`${tip} translate3d(3px,-14px,0) rotate(3deg)`,opacity:1,offset:.2,easing:'cubic-bezier(.6,0,1,1)'},{transform:`${tip} translate3d(0,6px,0) rotate(-2deg)`,opacity:1,offset:.26},{transform:`${tip} translate3d(0,3px,0) rotate(1.500deg)`,opacity:1,offset:.34},{transform:`${tip} translate3d(0,4px,0)`,opacity:1,offset:.72},{transform:`${tip} translate3d(0,-10px,0)`,opacity:0}],880,{ease:'linear',style:{height:size+'px'}});
 }
 function crack(x,y){ // two halves of the wax seal
  if(!room(2))return;
  for(const s of [-1,1])fly('bn-half '+(s<0?'is-l':'is-r'),x,y,[{transform:T(0,0,0,1.1),opacity:1},{transform:T(s*8,-3,s*10,1.25),opacity:1,offset:.22},{transform:T(s*62,46,s*95,.9),opacity:0}],760,{ease:'cubic-bezier(.3,.3,.7,1)'});
 }
 function drops(x,y,n,spread){
  if(lite())n=Math.ceil(n/2);if(!room(n))return;
  for(let i=0;i<n;i++){const a=rnd(0,Math.PI*2),d=rnd(spread*.35,spread),s=rnd(.5,1.5);fly('bn-drop',x+rnd(-70,70),y,[{transform:T(0,0,0,.3),opacity:1},{transform:T(Math.cos(a)*d,Math.sin(a)*d*.5-10,0,s),opacity:1,offset:.45},{transform:T(Math.cos(a)*d*1.1,Math.sin(a)*d*.5+34,0,s*.6),opacity:0}],rnd(520,780));}
 }
 // ---- what happened to a word ----
 function opened(w,kind){
  if(!w||!ready())return;const p=at(w),x=p.x+p.w/2,y=p.y+p.h/2;
  if(still()){if(kind==='omerta')title(p,'SECRET KEPT <b>×2</b>');return;}
  if(kind==='omerta'){sweep(p,'is-gold');crack(x,y);roses(x,y,7);title(p,'SECRET KEPT <b>×2</b>');}
  else if(kind==='ink'){sweep(p,'is-paper');drops(p.x+p.w*.78,y,9,78);}
 }
 function seized(w,partner){
  if(!w||!ready())return;const p=at(w);title(p,'DOCUMENT SEIZED <b>×2</b>');if(still())return;
  sweep(p,'is-gold');stab(p.x+p.w/2,p.y+p.h*.7,116);roses(p.x+p.w/2,p.y+p.h/2,4,150);
  if(room(4))for(let i=0;i<4;i++){const s=i%2?1:-1;fly('bn-sheet',p.x+p.w/2,p.y+p.h/2,[{transform:T(0,0,0,.5),opacity:0},{transform:T(s*rnd(30,70),-rnd(20,50),s*rnd(10,40),1),opacity:1,offset:.3},{transform:T(s*rnd(90,170),rnd(20,60),s*rnd(60,150),.9),opacity:0}],rnd(900,1200),{delay:90});}
  if(partner?.isConnected){const q=at(partner);if(room(1))fly('bn-sweep is-red',q.x+q.w/2,q.y+q.h/2,[{transform:'translate(-50%,-50%) scale(1)',opacity:.9},{transform:'translate(-50%,-50%) scale(1.02,.05)',opacity:0}],420,{style:{width:q.w+'px',height:q.h+'px'}});}
 }
 function informed(from,to){
  if(!to)return;dress(to,'exposed');if(still()||!from||!ready())return;const a=at(from),b=at(to);if(!room(2))return;
  fly('bn-spark',a.x+10,a.y+a.h/2,[{transform:T(0,0,0,.6),opacity:1},{transform:T(0,b.y-a.y,0,1.2),opacity:1,offset:.7},{transform:T(b.w*.45,b.y-a.y,0,.4),opacity:0}],520);sweep(b,'is-gold');
 }
 function fell(w,kind){
  if(!w||!ready())return;const p=at(w),x=p.x+p.w/2;if(still())return;
  sweep(p,'is-red');stab(x+rnd(-60,60),p.y+p.h*.72,kind==='document'?128:108);
  if(kind==='omerta')crack(x,p.y+p.h/2);else if(kind==='ink')drops(x,p.y,8,96);roses(x,p.y,5,140,46);
 }

 // ---- the room: trim, petals, vines ----
 function stage(field){
  if(!field||(lane===field&&trim?.isConnected))return;lane=field;doc.body?.classList?.add('bn-stage');
  trim?.remove();trim=el('bn-trim',lane,'<u></u><u></u><u></u><u></u>');
  const bf=lane.closest?.('.battlefield');petals?.remove();petals=null;
  if(bf&&!still()&&!lite()){petals=el('bn-petals',bf);const n=4;for(let i=0;i<n;i++){const p=el('bn-petal p'+(i%3),petals);p.style.left=(i*25+rnd(0,12)).toFixed(1)+'%';p.style.animationDuration=rnd(13,22).toFixed(1)+'s';p.style.animationDelay=(-rnd(0,20)).toFixed(1)+'s';}}
  for(const n of ['seal','rose','dagger','wreath','crest','damask']){const i=new Image();i.decoding='async';i.src='assets/belladonna/'+n+'.webp';}
 }
 // The boss cannot be hurt during a meeting: a wreath of golden thorns closes around it.
 function barrier(on){
  clearTimeout(wardTimer);const boss=doc.querySelector('.bossInner');doc.body?.classList?.toggle('bn-immune',!!on);
  if(on){ward?.remove();if(!boss)return;ward=el('bn-ward'+(still()?' is-still':''),boss,'<u class="l"></u><u class="r"></u><b><em>INVULNERABLE</em><small>会議中はダメージ無効</small></b>');return;}
  if(!ward)return;const w=ward;ward=null;w.classList.add('is-out');wardTimer=setTimeout(()=>w.remove(),700);
 }
 function vendetta(on){
  doc.body?.classList?.toggle('bn-vendetta',!!on);vines?.remove();vines=null;if(!on||!lane)return false;
  vines=el('bn-vines'+(still()?' is-still':''),lane,'<u class="l"></u><u class="r"></u><b></b>');if(still())return false;
  const boss=doc.querySelector('.bossInner');if(!boss)return false;const v=el('bn-vow',boss,'<u></u><b>VENDETTA<small>単語が速くなる！</small></b>');setTimeout(()=>v.remove(),2600);return true;
 }
 function off(){
  barrier(false);vendetta(false);for(const e of [layer,trim,petals])e?.remove();layer=trim=petals=lane=null;doc.querySelectorAll?.('.bn-ward,.bn-vow').forEach(e=>e.remove());doc.body?.classList?.remove('bn-stage','bn-immune','bn-vendetta');
 }
 root.RPG_BELLADONNA_FX=Object.freeze({dress,undress,opened,seized,informed,fell,stage,barrier,vendetta,off});
})(typeof window!=='undefined'?window:globalThis);
