/* v212 Territory 5 · Aeternum: how her power looks.
 * She never strikes. One line of light falls, and matter becomes crystal; time stops, and the world is an inner
 * sea under an eclipse; what was lost comes back out of golden dust. Everything is quiet, and nothing is let go.
 * Pictures only: aeternum.js owns every rule and calls these; if one fails, the battle goes on.
 * Crystals, spires and the sea are cut from the territory's own art. Only transform and opacity move.
 */
(function(root){
 'use strict';
 const doc=root.document;if(!doc?.createElement||!root.RPG_REGION_KIT)return;
 const K=root.RPG_REGION_KIT('ae-layer',44),{still,lite,rnd,el,ready,room,at,move,fly,place}=K;
 let trim=null,ground=null,drift=null,halo=null,level=-1,voiceEl=null,voiceTimer=0;
 const boss=()=>doc.querySelector('.bossInner');

 // ---- what a word is wrapped in ----
 const CAPS='<u class="ae-cap l"></u><u class="ae-cap r"></u>',HEART=c=>`<u class="ae-heart ${c}"></u>`;
 const MARK={crystal:'<u class="ae-veins"></u>'+CAPS,source:'<u class="ae-veins"></u><u class="ae-pulse"></u>'+CAPS,echo:'<u class="ae-ghost a"></u><u class="ae-ghost b"></u><u class="ae-scan"></u>',recon:'<u class="ae-ribbon l"></u><u class="ae-ribbon r"></u>'};
 const CENTRE={crystal:HEART(''),source:HEART('is-amber'),echo:'<u class="ae-ringlet"></u>',recon:'<u class="ae-seal"></u>'};
 const CHIP={crystal:n=>'SEALED'+'<s></s>'.repeat(n),source:()=>'SPREADING',echo:()=>'ECHO',recon:()=>'PRESERVED'};
 function dress(w,kind,left){
  if(!w?.appendChild)return;undress(w);
  const m=el('ae-mark is-'+kind+(still()?'':' is-in'),w,MARK[kind]||'');w.insertBefore?.(m,w.firstChild);
  const c=el('ae-centre is-'+kind,w,CENTRE[kind]||'');place(w,c);el('ae-chip is-'+kind,w,CHIP[kind]?.(left||0)||'');
  if(still()||!ready())return;
  if(kind==='crystal')decree(w);else if(kind==='recon')gather(w);else if(kind==='echo'&&room(2)){const p=at(w);for(const s of [-1,1])fly('ae-double',p.x+p.w/2,p.y+p.h/2,[{transform:`translate(-50%,-50%) translateX(${s*90}px)`,opacity:0},{transform:`translate(-50%,-50%) translateX(${s*14}px)`,opacity:.6,offset:.7},{transform:'translate(-50%,-50%)',opacity:0}],820,{style:{width:p.w+'px',height:p.h+'px'}});}
 }
 function undress(w){w?.querySelectorAll?.(':scope>:is(.ae-mark,.ae-centre,.ae-chip)').forEach(e=>e.remove());w?.removeAttribute?.('data-crack');}

 // One line of light falls from above and the word is hers.
 function decree(w){
  const p=at(w),x=p.x+p.w/2,y=p.y+p.h/2;
  if(p.y>46&&room(1))fly('ae-ray',x,0,[{transform:'translateX(-50%) scaleY(0)',opacity:1},{transform:'translateX(-50%) scaleY(1)',opacity:1,offset:.3},{transform:'translateX(-50%) scaleX(.1)',opacity:0}],620,{style:{height:y+'px'}});
  if(room(2)){
   fly('ae-static',x,y,[{transform:'translate(-50%,-50%)',opacity:.95},{transform:'translate(-49%,-50%)',opacity:.6,offset:.5},{transform:'translate(-51%,-50%)',opacity:0}],380,{ease:'steps(5)',style:{width:p.w+'px',height:p.h+'px'}});
   fly('ae-line',x,y,[{transform:'translate(-50%,-50%) scaleX(0)',opacity:1},{transform:'translate(-50%,-50%) scaleX(1.06)',opacity:1,offset:.4},{transform:'translate(-50%,-50%) scale(1.12,.2)',opacity:0}],560,{style:{width:p.w+'px'}});
  }
 }
 // Golden dust: information leaving a crystal (rises), or gathering into a word (falls in).
 function dust(x,y,n,spread=130,rise=64){
  if(lite())n=Math.ceil(n/2);if(!room(n))return;
  for(let i=0;i<n;i++){const a=rnd(-spread,spread),s=rnd(.6,1.5);fly('ae-mote m'+(i%3),x+a*.6,y+rnd(-8,8),[{transform:move(0,0,0,.2),opacity:0},{transform:move(a*.12,-rise*.25,20,s),opacity:1,offset:.25},{transform:move(a*.3,-rnd(rise*.6,rise*1.3),90,s*.5),opacity:0}],rnd(800,1400),{delay:rnd(0,140),ease:'cubic-bezier(.3,.3,.4,1)'});}
 }
 function gather(w){
  const p=at(w),x=p.x+p.w/2,y=p.y+p.h/2;let n=lite()?5:11;if(!room(n+1))return;
  for(let i=0;i<n;i++){const a=(i/n)*Math.PI*2,d=rnd(90,170);fly('ae-mote m'+(i%3),x+rnd(-p.w*.4,p.w*.4),y,[{transform:move(Math.cos(a)*d,Math.sin(a)*d*.7,0,1.3),opacity:0},{transform:move(Math.cos(a)*d*.5,Math.sin(a)*d*.35,60,1.2),opacity:1,offset:.45},{transform:move(0,0,120,.3),opacity:0}],rnd(560,820),{ease:'cubic-bezier(.5,0,.8,.6)'});}
  fly('ae-line is-gold',x,y,[{transform:'translate(-50%,-50%) scaleX(0)',opacity:0},{transform:'translate(-50%,-50%) scaleX(1)',opacity:1,offset:.7},{transform:'translate(-50%,-50%) scale(1.05,.2)',opacity:0}],900,{style:{width:p.w+'px'}});
 }
 function splinters(x,y,n,spread=90,delay=0){
  if(lite())n=Math.ceil(n/2);if(!room(n))return;
  for(let i=0;i<n;i++){const s=i%2?1:-1,dx=s*rnd(spread*.3,spread),r=rnd(-200,200),k=rnd(.35,.9);fly('ae-shard s'+(i%3),x+rnd(-60,60),y,[{transform:move(0,0,0,k*.6),opacity:1},{transform:move(dx*.6,-rnd(12,34),r*.5,k),opacity:1,offset:.35},{transform:move(dx,rnd(26,70),r,k*.7),opacity:0}],rnd(620,980),{delay,ease:'cubic-bezier(.25,.4,.55,1)'});}
 }
 // White light with a faint rainbow in it: her crystal drawing back.
 function curtain(p,delay=0){if(room(1))fly('ae-curtain',p.x+p.w/2,p.y+p.h/2,[{transform:'translate(-50%,-50%) scale(.15,1)',opacity:0},{transform:'translate(-50%,-50%) scale(.8,1.15)',opacity:1,offset:.4},{transform:'translate(-50%,-50%) scale(1.08,1.7)',opacity:0}],720,{delay,style:{width:p.w+'px',height:(p.h+26)+'px'}});}

 function cracked(w,left){
  if(!w)return;const chip=w.querySelector(':scope>.ae-chip.is-crystal');if(chip){const s=chip.querySelector('s:not(.is-gone)');if(s){if(still())s.remove();else s.className='is-gone';}}
  const total=chip?chip.querySelectorAll('s').length:3;w.setAttribute('data-crack',left<=1?'2':total-left>1?'2':'1');
  if(still()||!ready())return;const p=at(w);splinters(p.x+p.w/2,p.y+p.h/2,3,120);
  if(room(1))fly('ae-flash',p.x+p.w/2,p.y+p.h/2,[{transform:'translate(-50%,-50%)',opacity:.9},{transform:'translate(-50%,-50%)',opacity:0}],340,{style:{width:p.w+'px',height:p.h+'px'}});
 }
 function denied(w){
  if(!w)return;const c=w.classList;c.remove('ae-denied');void w.offsetWidth;c.add('ae-denied');setTimeout(()=>c.remove('ae-denied'),420);
 }
 function freed(w,how){
  if(!w||!ready())return;const p=at(w),x=p.x+p.w/2,y=p.y+p.h/2;if(still())return;
  curtain(p);if(room(2))for(const s of [-1,1])fly('ae-cap '+(s<0?'l':'r'),s<0?p.x:p.x+p.w,y,[{transform:`translate(-50%,-50%) scale(${-s*-1},1)`,opacity:1},{transform:`translate(-50%,-50%) translateX(${s*46}px) scale(${s*.4},.5)`,opacity:0}],520,{ease:'ease-in'});
  if(how==='broken'||how==='marked')splinters(x,y,6,150);dust(x,y,how==='cleansed'?9:6);
 }
 function opened(w,kind){
  if(!w||!ready()||still())return;const p=at(w),x=p.x+p.w/2,y=p.y+p.h/2;
  if(kind==='source'){curtain(p);splinters(x,y,8,170);dust(x,y,7,170,90);}
  else if(kind==='echo'){ // the copies walk away from each other and are gone
   if(room(4))for(const [dx,d] of [[-46,0],[46,0],[-92,70],[92,70]])fly('ae-double',x,y,[{transform:'translate(-50%,-50%)',opacity:.8},{transform:`translate(-50%,-50%) translateX(${dx}px)`,opacity:0}],620,{delay:d,style:{width:p.w+'px',height:p.h+'px'}});dust(x,y,4);
  }else if(kind==='recon'){curtain(p);dust(x,y,12,190,120);}
 }
 function erupt(x,y,n,size){
  if(!room(n))return;
  for(let i=0;i<n;i++){const o=(i-(n-1)/2),s=1-Math.abs(o)*.22;fly('ae-spire',x+o*size*.42,y,[{transform:`translate(-50%,-100%) rotate(${o*13}deg) scale(${s*.7},0)`,opacity:1},{transform:`translate(-50%,-100%) rotate(${o*13}deg) scale(${s},${s})`,opacity:1,offset:.22,easing:'linear'},{transform:`translate(-50%,-100%) rotate(${o*13}deg) scale(${s},${s})`,opacity:1,offset:.68},{transform:`translate(-50%,-100%) rotate(${o*13}deg) scale(${s},${s*.92})`,opacity:0}],1050,{delay:i*36,ease:'cubic-bezier(.1,.9,.3,1)',style:{height:size+'px'}});}
 }
 function fell(w,kind){
  if(!w||!ready()||still())return;const p=at(w),x=p.x+p.w/2;
  if(kind==='crystal')erupt(x,p.y+p.h+8,5,104);else{erupt(x,p.y+p.h+6,3,78);if(room(1))fly('ae-static',x,p.y+p.h/2,[{transform:'translate(-50%,-50%)',opacity:1},{transform:'translate(-49%,-50%)',opacity:0}],460,{ease:'steps(6)',style:{width:p.w+'px',height:p.h+'px'}});}
 }
 // A root of light runs from the source to the next word.
 function spread(from,to){
  if(!from||!to||!ready()||still()||!room(2))return;const a=at(from),b=at(to),y1=a.y+a.h/2,y2=b.y+b.h/2,h=Math.max(12,Math.abs(y2-y1)),up=y2<y1,x=a.x+a.w*.5,n=Math.max(3,Math.round(h/26));
  let d='M20 '+(up?h:0);for(let i=1;i<=n;i++){const q=i/n;d+=` L${i===n?20:(20+(i%2?-1:1)*rnd(4,15)).toFixed(0)} ${(up?h*(1-q):h*q).toFixed(0)}`;}
  fly('ae-root',x,Math.min(y1,y2),[{transform:'translateX(-50%) scaleY(0)',opacity:1},{transform:'translateX(-50%) scaleY(1)',opacity:1,offset:.42},{transform:'translateX(-50%) scaleY(1)',opacity:1,offset:.7},{transform:'translateX(-50%) scaleY(1)',opacity:0}],820,{ease:'cubic-bezier(.4,0,.4,1)',html:`<svg width="40" height="${h}" viewBox="0 0 40 ${h}"><path d="${d}" stroke="#0b0809" stroke-width="9"/><path d="${d}" stroke="#ff9d2e66" stroke-width="6"/><path d="${d}" stroke="#ffe2a0" stroke-width="1.800"/></svg>`,style:{height:h+'px',transformOrigin:up?'50% 100%':'50% 0'}});
 }

 // ---- Resonance ----
 function close(panel){if(!panel)return;panel.classList.remove('is-close');void panel.offsetWidth;panel.classList.add('is-close');}
 // The answer rings out over the water: everything she took lets go at once, from the middle outwards.
 function wave(list){
  if(!ready())return;const W=K.lane(),H=W.clientHeight;
  if(!still()&&room(2))for(const d of [0,130])fly('ae-ripple',W.clientWidth/2,H*.7,[{transform:'translate(-50%,-50%) scale(.05)',opacity:1},{transform:'translate(-50%,-50%) scale(1)',opacity:0}],1000,{delay:d,ease:'cubic-bezier(.2,.6,.3,1)'});
  for(const w of list)if(w?.isConnected){const p=at(w);if(still())continue;curtain(p,190);splinters(p.x+p.w/2,p.y+p.h/2,list.length>3?3:5,150,170);dust(p.x+p.w/2,p.y+p.h/2,4,150,90);}
 }

 // ---- the room ----
 function stage(field,crystals=0){
  if(!field)return;
  if(K.lane()!==field||!trim?.isConnected){
   K.use(field);doc.body?.classList?.add('ae-stage');for(const e of [trim,ground,drift])e?.remove();
   ground=el('ae-ground',field,'<u class="l"></u><u class="r"></u>');trim=el('ae-trim',field,'<u></u><u></u><u></u><u></u>');level=-1;
   const bf=field.closest?.('.battlefield');drift=null;
   if(bf){drift=el('ae-drift',bf,'<u class="a"></u><u class="b"></u><u class="c"></u>'+(still()||lite()?'':'<s></s><s></s><s></s><s></s><s></s><s></s>'));if(still()||lite())drift.classList.add('is-still');}
   for(const n of ['scene','spires','cap','facets','veins','bank','amber','shard']){const i=new Image();i.decoding='async';i.src='assets/aeternum/'+n+'.webp';}
  }
  // The field itself is taken over: the more words she holds, the higher the crystal grows.
  if(crystals!==level){level=crystals;ground?.setAttribute('data-level',String(Math.min(4,level)));}
 }
 // Her voice comes before her body does.
 function voice(jp,en=''){
  const b=boss();if(!b)return;clearTimeout(voiceTimer);voiceEl?.remove();voiceEl=el('ae-voice'+(still()?' is-still':''),b,`<b></b>${en?'<small></small>':''}`);voiceEl.querySelector('b').textContent=jp;if(en)voiceEl.querySelector('small').textContent=en;voiceEl.removeAttribute('aria-hidden');
  const mine=voiceEl;voiceTimer=setTimeout(()=>{mine.remove();if(voiceEl===mine)voiceEl=null;},4200);
 }
 const LINES=[['忘れた言葉も、わたしがとっておいたわ。','I kept the words you left behind.'],['ここでは、何もなくならない。','Nothing is ever lost here.'],['終わらせない。ずっと、このままで。','No endings. Stay like this, always.']];
 function preserve(g){
  const b=boss();voice(...(LINES[g]||LINES[2]));doc.body?.classList?.add('ae-keep');if(!b)return;
  if(!halo?.isConnected)halo=el('ae-halo'+(still()||lite()?' is-still':''),b,'<svg viewBox="0 0 400 400"><g fill="none" stroke="#f0b45c"><circle cx="200" cy="200" r="188" stroke-width="1.500" stroke-dasharray="150 46 90 110 40 30 200 80"/><circle cx="200" cy="200" r="176" stroke-width="3" stroke-dasharray="4 88.100"/><circle cx="200" cy="200" r="164" stroke-width="1" stroke-dasharray="60 200 120 70"/></g></svg>');
  halo.setAttribute('data-gate',String(g));
 }
 function off(){
  clearTimeout(voiceTimer);for(const e of [trim,ground,drift,halo,voiceEl])e?.remove();trim=ground=drift=halo=voiceEl=null;level=-1;K.drop();
  doc.body?.classList?.remove('ae-stage','ae-keep');
 }
 root.RPG_AETERNUM_FX=Object.freeze({dress,undress,cracked,denied,freed,opened,fell,spread,close,wave,stage,voice,preserve,off});
})(typeof window!=='undefined'?window:globalThis);
