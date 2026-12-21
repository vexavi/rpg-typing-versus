/* Typing Adventure v155 • Six-star attack choreography.
 * All distances are local design units. Time is measured in milliseconds either
 * side of contact. The game supplies the contact signal, the review page samples
 * the same painters at arbitrary times. No damage, audio or portrait state here. */
((pageClock) => {
 'use strict';
 const {performance,requestAnimationFrame,cancelAnimationFrame}=pageClock;
 const {sin,cos,PI,min,max,abs}=Math, TAU=PI*2;
 const sat=x=>max(0,min(1,x)), ramp=(t,a,b)=>sat((t-a)/(b-a));
 const ease=x=>1-(1-x)**3, smooth=x=>x*x*(3-2*x);
 const mix=(x,y,u)=>x+(y-x)*u;
 const seed=i=>{let x=sin(i*275.19+3.01)*23576.87;return x-Math.floor(x)};
 const palette={
   mint:   [168,522,'#31efaf','#ffde71'],
   hound:  [286,470,'#a8b4bf','#f7f8f9'],
   lupa:   [112,534,'#ea2049','#effaff'],
   tavi:   [280,628,'#ff7120','#fff6b6'],
   nitrate:[320,502,'#ffb700','#fff6cb'],
   cassian:[245,596,'#5988ff','#ffde82'],
   heart:  [260,716,'#e81b43','#ffdb92'],
   kurone: [184,526,'#ff288f','#66f6ff']
 };
 const shapes=new Map();
 let c;
 // Retain only immutable path outlines. Curves that change shape are drawn directly.
 function path(d,fill,edge,width=1){
   let p=shapes.get(d);
   if(!p){p=new Path2D(d);shapes.set(d,p)}
   if(fill){c.fillStyle=fill;c.fill(p)}
   if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p)}
 }
 function at(x,y,angle=0,sx=1,sy=sx,alpha=1){
   c.save();c.translate(x,y);
   if(angle)c.rotate(angle);
   if(sx!==1||sy!==1)c.scale(sx,sy);
   if(alpha!==1)c.globalAlpha*=sat(alpha);
 }
 function back(){c.restore()}
 function stops(g,colors){colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
 function grad(x,y,X,Y,...colors){return stops(c.createLinearGradient(x,y,X,Y),colors)}
 function glow(x,y,r,color,a=1){
   if(r<=0||a<=0)return;
   at(x,y,0,1,1,a);
   c.fillStyle=stops(c.createRadialGradient(0,0,0,0,0,r),[color,color+'65',color+'00']);
   c.fillRect(-r,-r,2*r,2*r);back();
 }
 function arc(r,start,end,col,w){
   if(r<=0||end<=start||w<=0)return;
   c.beginPath();c.arc(0,0,r,start,end);c.lineWidth=w;c.strokeStyle=col;c.stroke();
 }
 function glint(x,y,r,col,a=1,tilt=0){
   if(a<=0||r<=0)return;
   at(x,y,tilt,r/10,r/10,a);
   path('M-18 0Q-1 1 0 10Q1 1 18 0Q1-1 0-10Q-1-1-18 0Z',col);back();
 }
 function sparks(f,n=14,angle=0,spread=TAU,gravity=65){
   const {t,hot,col,lite,big,v}=f;
   if(t<0)return;
   for(let i=0;i<(lite?5:big?n+6:n);i++){
     const k=i+v*23,u=sat((t-30*seed(k+9))/(200+230*seed(k+1)));
     if(!u||u>=1)continue;
     const a=angle+(seed(k)-.5)*spread,d=12+ease(u)*(50+seed(k+4)*123);
     at(cos(a)*d,sin(a)*d+gravity*u*u,a+u*u*sin(a*3),1-u*.8,1-u*.6,1-u*u);
     path('M-16 0L1-1.9 5 0 0 1.4Z',i%3?hot:col);back();
   }
 }

 // Blood Hunt • one skull and one mandible. Both rotate about the condyle.
 // Each arch has its own gum line and bite. The forward lower canine fits in
 // the space ahead of the upper fang when the mandible comes up.
 const fang='M-11 1C-12-4-6-9 0-8Q12-9 11 4C10 23-1 39-11 46C-14 48-14 46-13 43C-6 24-8 12-11 1Z';
 const carnassial='M-18 0Q-16-8-8-6Q-5-10 2-7Q14-9 17-1Q16 7 10 13L7 9Q5 15-2 24Q-4 25-4 21Q-6 14-10 11L-14 13Q-13 7-18 0Z';
 const premolar='M-10-1Q-2-10 9-1Q9 5 6 8L4 6Q4 11-3 17Q-4 9-9 7Q-8 4-10-1Z';
 const incisor='M-5 1Q-4-6 3-4Q7-3 5 3L3 10Q0 13-4 10Z';
 // [type, x at root, y, width, length, cant]
 const topTeeth=[
  [carnassial,-83,-9,.68,.62,.07],[carnassial,-58,-10,.92,.9,-.06],
  [premolar,-34,-8,.78,.97,.05],[premolar,-15,-9,.7,.79,.09],
  [fang,11,-13,1.06,1.03,-.03],[incisor,39,-10,.85,1.32,-.19],
  [incisor,49,-11,.86,1.26,-.16],[incisor,57,-13,.66,1.08,-.15]];
 const bottomTeeth=[
  [premolar,-93,8,.64,.68,0],[carnassial,-71,10,.72,.85,.05],
  [premolar,-46,10,.78,.95,.08],[premolar,-24,10,.9,1.00,.05],
  [premolar,-4,10,.67,.7,0],[fang,30,12,.84,.81,-.09],
  [incisor,44,11,.67,1.13,.09],[incisor,51,10,.69,1.04,.14]];
 function teeth(lower,far,lite){
   for(const [shape,x,y,w,h,a] of lower?bottomTeeth:topTeeth){
     at(x,y,a,w,lower?-h:h);
     const long=shape===fang, size=long?11:shape===carnassial?15:shape===incisor?5:9;
     const enamel=far?grad(-size,0,size,24,'#39434c','#89929a','#535a64'):grad(-size,1,size,long?10:3,'#867b79','#d4c3b2','#fffbe2','#fffdeb','#c8b7aa');
     path(shape,enamel,far?'#1b222b':'#25272d',1.5);
     if(!far){
       path(shape,grad(0,-5,0,long?19:9,'#242832c9','#877c7957','#fff3c800'));
       if(long){
         path('M7 0C10 14 0 33-10 43Q3 24 4 1Z','#ffffff');
         path('M-8 1Q-3 19-9 34Q0 14-4 3Z','#6d636355');
         path('M-11 44Q4 30 9 11',null,'#fffceb',1.25);
       }else if(!lite)path('M-2 0L2 0Q1 6-2 8Z','#ffffffa8');
     }
     back();
   }
 }
 function skull(f){
   const {t,lite}=f;
   // Silver fur over charcoal shadows. Keep the red markings narrow, even in Lite.
   path('M-243-96Q-193-96-167-91L-202-120Q-136-95-112-101L-152-131Q-66-119-27-76Q-23-63-3-62L50-59Q75-52 67-24Q62-5 50-5L25-9Q-1-4-22-9L-85-5Q-120-7-147-17L-213-6L-168-29L-245-27L-194-47L-271-71L-184-65Z',
    grad(-232,-42,34,-46,'#95a3af00','#b0bdcd99','#666f7b','#353b45','#5c6570'),'#d4deeb42',1.5);
   path('M-190-110Q-88-104-44-85L-62-101Q-37-88-32-78L-41-78Q-24-59 7-59L51-56Q58-49 62-41Q45-34 34-21Q7-35-20-20Q-76-37-126-31L-87-49Q-160-56-185-85L-143-79Z',
    grad(-34,-106,-18,-9,'#dfe5eb','#929da7','#59626d','#343b43'));
   // The folded ear follows the skull, with an inner rim in reflected light.
   path('M-127-77Q-148-109-161-156Q-114-139-79-101L-91-104L-74-85Q-97-108-110-96L-111-82Z',
     grad(-148,-145,-113,-78,'#b5bec6','#515961','#919aa3'));
   path('M-119-85Q-131-120-153-148Q-127-139-94-104L-106-109L-99-99Q-110-111-119-85Z','#2c323a');
   path('M-161-156Q-116-140-79-101L-92-105L-74-86Q-119-130-137-134L-119-120Z','#e0e6e9');
   path('M-138-120L-119-94L-128-100L-116-86Z','#e3394c');
   path('M-122-95Q-96-99-52-85L-68-99Q-22-83-22-68Q-5-59 14-60L57-57',null,
    grad(-189,0,38,0,'#b5bdc700','#e4e7ea','#f6f9fa','#c2cbd0'),2.5);
   path('M-162-29L-95-25Q-59-19-32-24Q-11-29 6-32Q37-37 55-22L61-12Q59-7 50-9Q37-7 24-10Q11-17 1-10Q-15-5-27-9L-72-8Q-118-4-162-29Z',
    grad(-21,-34,-24,-6,'#3b434c','#302b33','#873940'));
   teeth(false,false,lite);
   path('M-167-47Q-139-35-104-31Q-71-27-30-31Q5-37 22-36Q56-35 62-15L58-11Q52-15 48-12Q43-15 37-10Q28-6 21-14Q9-24-1-12Q-6-8-15-12Q-22-10-33-11Q-38-7-49-12Q-58-16-72-12Q-79-11-90-12Q-126-9-167-47Z',
    grad(-13,-42,-14,-10,'#aab3bd','#464f5b','#23252d'));
   path('M-118-19Q-96-8-65-14Q-50-17-36-12M-3-12Q7-26 20-16M31-10L39-13M-41-53Q-29-60-26-48M-38-46Q-26-52-22-44',null,'#e65561',1.45);
   // Bridge, nose leather, nostril and whisker pits.
   path('M38-57Q48-65 67-61Q75-58 70-46L63-38Q54-35 48-41L44-51Z',
    grad(60,-63,59,-36,'#8d989f','#343b42','#161d25'),'#d2d9df',1.4);
   path('M54-45Q56-55 67-51Q64-44 59-46L54-42Z','#090d13');
   path('M48-58Q54-61 65-59M-11-58L34-55',null,'#f2f5f8',1.6);
   // The far eye stays behind the bridge in this side view. On the visible
   // side, the brow pulls down towards the nose just ahead of jaw contact.
   const focus=smooth(ramp(t,-158,-6))*(1-smooth(ramp(t,43,226)));
   at(-67,-59,.07+.19*(1-focus));
   path('M-77-20L-41-17L-59-32Q-20-24 4-11L23-14L36 5L27 10L36 17Q19 12 5 18L-29 26L-21 17L-55 11L-34 6Z',
     grad(-20,-22,-10,25,'#353c47','#0c1017','#1e242e','#65707d'));
   path('M-108-6Q-74-7-39-10L-17-4L-70-6L-49-3Z','#e32740');
   path('M-96 3L-23 11L-6 15L-45 14Z','#b2beca');
   path('M-65 20L-7 12L10 14L-39 25L-22 18Z','#242d38');
   glow(0,2,42,'#ff0d31',.66+.18*focus);
   path('M-47-16Q-19-21 5-8L30 6Q28 10 13 15Q-10 22-30 3Z','#0b0b12');
   path('M-42-14Q-16-17 0-9L27 6Q9 19-8 14Q-25 10-42-14Z',
      grad(-13,-11,-10,18,'#900c27','#ff1133','#ff4853'),'#fb3047',1.1);
   path('M-31-8Q-10-12 23 6Q1 19-15 8Z',
      grad(0,-9,0,14,'#c71a35','#fff4c9','#ff9974'));
   at(3+1.6*focus,2);
   path('M-13 0A13 12 0 1 1 13 0A13 12 0 1 1-13 0Z',
      grad(-4,-11,2,12,'#670616','#ed042d','#ff2039','#ffa074'),'#380811',1.9);
   path('M-7-7Q0-12 9-5Q12 3 5 8Q0 11-5 7Q-10 2-7-7Z','#1c0710');
   path('M-5-5Q0-10 6-5Q10 3 3 7Q-5 7-5-5Z','#080810');
   path('M-6 0L0-2L-3 2L-7 3Z','#fffcdf');
   path('M7 6L11 3L8 8L4 10Z','#ffdeb0');
   back();
   // Move the two eyelids independently. The pupil stays fixed on the target.
   at(0,-focus*1.95);
   path('M-36 0Q-11 20 5 13L27 7L33 13Q6 18-9 21L-5 17Z','#1b1c25');
   path('M-26 5Q-8 17 7 13L22 9Q-4 24-26 5Z','#ff3543');
   back();
   at(0,1.6+focus*3.45,.04*focus);
   path('M-76-40Q-34-34-15-24L-25-35Q-6-27 6-23L24-12L17-21L39-4L46 5L30 9Q1-7-39-14L-55-26L-30-21Z',
     grad(-12,-35,-21,-3,'#dae1ea','#778694','#353b48','#151820'));
   path('M-62-25L-29-19Q-9-16 9-8L34 8L24 8Q-8-7-36-10Z','#090c12');
   path('M-61-22L-23-15Q4-8 27 7Q-11-10-31-10Z','#f51e38');
   path('M-67-38Q-35-34-16-24L-27-35Q0-24 17-14L29-3L3-16L6-12Z','#f1f6fa');
   path('M-25-30L-1-20L18-11L27-1L7-13Z','#383f4d');
   path('M24-13L43-1L39 5Z','#d9e4e9');
   back();
   back();
   at(-67,-59,0,1,1);
   path('M34 9Q45-3 52 5Q44 1 37 15L31 21Z','#222837');
   path('M42 13Q54 3 58 9Q52 8 48 15Z','#343e4a');
   path('M36 1Q46-8 52 2Q46-3 36 5Z','#cbd4de');
   path('M43 10Q51 0 57 7L53 6L46 11Z','#a2afbb');
   path('M36 10Q43-1 49 3',null,'#ff4857',1.6);
   back();
   if(!lite){
     for(let i=0;i<7;i++){at(10+i*4,-44+seed(i)*8);arc(1.1,0,TAU,'#30363e',1);back()}
     path('M-206-66L-128-53L-172-61L-99-37L-146-41L-117-31L-180-43L-153-44Z','#dfe6ed9e');
     path('M-153-73L-116-63L-154-69M-173-28L-113-22L-153-32M-86-80L-47-75L-101-77','#f4f8fdbc');
   }
 }
 function mandible(f){
   path('M-245 18L-141-19Q-112-19-97 4Q-24 18 25 9Q66 1 57 25Q48 49 8 44Q-42 46-85 63L-64 49L-153 70L-133 52L-200 59L-169 34L-231 43L-185 15Z',
    grad(-216,24,37,10,'#b2bbc900','#818d9bc4','#414b57','#242930','#84909c'));
   teeth(true,false,f.lite);
   path('M-149-9Q-113-6-95 7Q-82 14-73 11Q-64 10-55 13Q-41 11-26 12Q-3 10 8 13Q18 16 23 13Q32 21 40 11L55 10Q63 15 50 30Q41 44 4 41Q-74 39-155 55L-129 37L-169 37L-132 18Z',
    grad(4,10,3,48,'#322f37','#404955','#6f7a85','#c2ccd6'));
   path('M-127 33L-81 35L-110 26Q-66 37-20 36Q27 39 49 27Q39 41 15 44L22 47Q-45 39-129 56L-84 41Z','#d8e2ecb8');
   path('M-78 45Q-15 37 6 42Q50 47 56 22M24 14Q31 21 40 11',null,'#f54150',1.8);
   path('M-175 49Q-122 24-63 39L-123 36L-108 40Z','#eb2841');
   path('M-99 30Q-59 27-11 32L-56 33Z','#dfe6ed');
 }
 function hound(f){
   const {t,v,big,lite}=f;
   const rise=smooth(ramp(t,-286,-119)), snap=ramp(t,-128,0), release=smooth(ramp(t,59,343));
   // A gradual opening, an accelerating close, two frames of compression
   // and a smaller release. No linear translation of the dental arches.
   const open=(.43+.57*rise)*(1-snap**1.89)+.34*release;
   const spring=t>0?sin(t*.068)*Math.exp(-t/47):0;
   const recoil=ease(ramp(t,35,286)), lunge=smooth(ramp(t,-137,18));
   const dx=-41*(1-rise)+37*(lunge-1)-50*recoil+spring*5;
   const upper=-open*.315+.012*spring, lower=open*(big?.69:.58)-.021*spring;
   const pitch=(v%3-1)*.088-.038+.072*lunge-.14*recoil;
   const alpha=smooth(ramp(t,-287,-185))*(1-smooth(ramp(t,98,367)));
   if(alpha>0){
     const zoom=.87+.13*rise+.05*lunge-.11*recoil;
     at(dx+12,12*(1-rise)-14*recoil,pitch,zoom,zoom,alpha);
     glow(-52,0,big?161:130,'#92a0b2',.33);
     if(!lite)for(let i=0;i<10;i++){
       const y=seed(i)*140-74,x=-112-(t+286)*.24-54*seed(i+3);
       at(x,y,sin(i+t*.013)*.17,.84+seed(i+5),.17+seed(i)*.39,.61);
       path('M-85 12Q-34-14 62 2L-12 4L41 9Q-31 0-85 12Z',i===2||i===7?grad(-70,0,60,0,'#ed213d00','#f52740','#ff8891'):grad(-70,0,60,0,'#98a6b600','#9da9b4','#e4ebef'));back();
     }
     at(-116,0,(lower+upper)*.5,1,.22+open*.9,.9);
     path('M-75-32Q25-81 147-80L122-40Q80-4 131 35L145 69Q64 82-39 38Z',
      grad(0,0,143,0,'#1b222a','#10151e','#31343c88','#666e7800'));back();
     if(!lite&&open>.13){
       for(const dir of [-1,1]){
         at(-116,0,dir===1?lower*.81:upper*.75,.86,.84,sat(open*1.6)*.84);
         c.translate(116,dir===1?4:-5);teeth(dir===1,true,true);back();
       }
     }
     at(-116,0,lower);c.translate(116,0);mandible(f);back();
     at(-116,0,upper);c.translate(116,0);skull(f);back();
     back();
   }
   if(t>=0){
     let a=1-ramp(t,0,127);
     glow(28,0,62,'#ff1735',a*.54);
     glint(38,1,7+16*a,'#fff2bf',a*.91,.12);
     sparks({...f,col:'#ff2944'},14,.06,3.95,58);
   }
 }

 // Moonlit Ambush • tapered, staggered cuts trace a moving quadratic arc.
 function slash(u,fade,ink,edge){
   const blade=(offset,w,color)=>{
     c.beginPath();
     const N=15;
     for(const sign of [-1,1]){
       for(let j=0;j<=N;j++){
         const n=sign===-1?j/N:1-j/N;
         const z=mix(max(0,fade-.05),u,n),x=323*(z-.49);
         const y=-40+157*(z-.5)**2+offset+sign*w*sin(n*PI)**.68*(.75+.32*n);
         if(sign===-1&&!j)c.moveTo(x,y);else c.lineTo(x,y);
       }
     }
     c.closePath();c.fillStyle=color;c.fill();
   };
   blade(1,13,'#180d2dda');blade(0,8,ink);blade(-2,3.2,edge);blade(-16,1.2,'#ffe6e9');
 }
 function lupa(f){
   const {t,big,v,lite}=f;
   const light=ramp(t,-112,0)*(1-smooth(ramp(t,107,453)));
   const sweep=ease(ramp(t,-112,267));
   at(0,-7,-1.11+.8*sweep,.63+.41*sweep,.63+.41*sweep,light);
   glow(-11,0,122,'#4881da',.49);
   path('M40-91A99 99 0 1 0 97 17C62 80-31 61-51 4Q-77-73 40-91Z',
    grad(-65,-86,47,97,'#effaff','#7e9fc9','#ffffff','#e92b54'),'#ffffff',1.5);
   arc(108,1.57,4.8,'#ebefff',1.25);
   if(big){arc(114,3.4,6.7,'#ebefff',1);glint(-97,18,20,'#ffffff',1,.4)}
   back();
   at(0,0,(v%2?.75:-.88)+.2*(1-sweep));
   for(let j=-1;j<=1;j++){
     let q=t-j*22,u=smooth(ramp(q,-76,79)),tail=smooth(ramp(q,82,332));
     if(u<=tail)continue;
     const w=big?1.12:j?.76:.94;
     at(j*8,36+j*31,j*.061,w,w,1-tail*.82);
     slash(u,tail,j?'#c90e38':'#ff3159','#fffafa');
     if(u<1)glint(320*(u-.49),-40+157*(u-.5)**2,15,'#fff7d9');
     back();
   }
   back();
   if(!lite&&big&&t>0){
     for(let i=0;i<8;i++){
       const a=i*2.4,u=sat(t/(409+seed(i)*106)),d=ease(u)*154;
       at(cos(a)*d,sin(a)*d+u*u*61,a+5*u,cos(a+u*3),1,1-u**3);
       path('M0 0Q-2-14 19-12Q16 2 0 0Z',i%3?'#e92347':'#ffb9c6');back();
     }
   }
   sparks(f,10,v%2?.75:-.88,2.8);
 }

 // Foxfire Rewind • amber flames orbit clockwise, stall and wind back.
 function flame(q,s){
   at(0,0,0,s);
   glow(0,0,47,'#ff5811',.74);
   path('M-56-11Q-36-12-25-5L-33-16C-13-11-4-30 14-15C34 4 15 28-8 20Q-18 19-26 24Q-25 17-20 14Q-48 14-56-11Z',
     grad(-47,0,18,0,'#ff370900','#ff3d0a','#ffad08','#fff5a4'),'#ffbd5266',1);
   at(-7,0,.12*sin(q),1,.81+.18*cos(q));
   path('M-32-10Q-12-3-8-11Q6-17 12-7Q23 8 8 14Q-1 15-10 8L-7 13Q-25 10-32-10Z','#fff7aa');
   path('M-13 2Q-2-10 13-1Q16 9 5 10Z','#fff');back();back();
 }
 function tavi(f){
   const {t,big,lite}=f;
   const wind=smooth(ramp(t,-266,0)), rewind=ease(ramp(t,16,483));
   const a=wind*2.72-rewind*5.61, fade=1-smooth(ramp(t,269,585));
   at(0,0,-.31,.83+.21*wind,1-.16*wind,ramp(t,-235,-36)*fade);
   glow(0,0,121,'#fa440c',.46);
   arc(91,-2,4.28,'#933517',5);arc(91,-2,4.28,'#ffdc87',2);
   arc(104,a,a+3.1,'#ff7c2d',3);arc(105,a+3.3,a+5.6,'#fff6df',1.5);
   for(let i=0;i<24;i++){
     if(lite&&i%2)continue;
     at(0,0,i*PI/12);c.fillStyle=i%2?'#ff952d':'#fffdc0';c.fillRect(-1.3,-86,2.6,i%2?6:14);back();
   }
   for(let j=0;j<2;j++){
     at(0,0,a*(j?1.8:.51)-j*1.5,1,j?.66:1);
     path('M0-71L4-17L1 15L-4-17Z','#fff4c2','#ffb021',1);back();
   }
   glint(0,0,13,'#fffcc9',1,a);
   back();
   for(let i=0;i<3;i++){
     const r=84-66*wind+rewind*96+8*sin(t*.035+i);
     const az=a+i*TAU/3;
     at(0,0,az,1,1,ramp(t,-214,-100)*fade);
     arc(r,t>18?0:-1.26,t>18?1.26:0,'#ff661388',10);
     arc(r+2,t>18?0:-1.23,t>18?1.23:0,'#ffed7d',1.5);
     at(r,0,PI*(.5-smooth(ramp(t,-5,81))));
     flame(t*.055+i,(big?1.11:.8)*(1-.43*rewind));back();back();
   }
   if(t>=0)glow(0,0,91,'#fff498',1-ramp(t,0,172));
   sparks(f,11,0,TAU,-87);
 }

 // Wrath • a plated shield turns into the strike, then sheds heated fragments.
 // Nitrate's illustrated shield in a 256 x 710 frame. Keep the handle,
 // window, yellow rail, three yellow slashes and offset steel braces readable at range.
 const shield='M5 92L71 59L225 70L252 98L249 339L232 520L183 597L103 708L62 602L16 392Z';
 const shieldRivet='M-5 0A5 5 0 1 0 5 0A5 5 0 1 0-5 0Z';
 function plate(q,small=false){
   at(-45,-122,0,.35);
   const steel=grad(15,78,213,124,'#fff0d2','#ada09d','#695653','#392f34','#9c8983','#e3cfb8');
   const gold=grad(0,56,25,535,'#ffe486','#ffbb08','#e88c00','#ffc11c');
   path('M32 93L42 22L63 1L199 10L219 30L224 110L197 108L191 39L72 32L60 98Z',grad(35,14,208,67,'#514a4c','#c1a995','#3b3034','#17151b','#71605e'),'#100e16',6);
   path('M50 25L65 9L195 17L208 31M72 30L190 39',null,'#fbe3c5',3);
   at(-10,3);path(shield,'#120f17','#504448',6);back();
   path(shield,grad(0,100,249,490,'#514546','#29252d','#42393b','#2d262b','#16171e'),'#100e15',7);
   path('M6 98L74 63L222 73L247 102L242 321L230 525L186 591L101 705L66 597L17 391Z',null,'#c6aa8d',4);
   path('M8 99L66 70L72 300L96 557L64 607L20 373Z',grad(0,120,71,123,'#19161b','#78615a','#292129','#503c32'),'#151218',5);
   path('M25 101L42 95L51 366L80 571L70 592L34 373Z',gold);
   path('M50 106L60 100L67 351L90 558L86 562L59 351Z','#131019');
   path('M62 114L73 104L223 119L234 178L202 184L202 205L127 247L70 233Z',grad(124,104,160,237,'#131219','#483d3c','#29242d'),'#100f14',6);
   path('M86 242L128 247L201 205L201 182L239 183L218 495L147 558L99 566L78 341Z',grad(69,211,225,428,'#413231','#29242a','#3e3336','#211e27'),'#19151c',3);
   // The visor catches the light as the shield turns into the hit.
   path('M70 117L82 105L220 115L235 129L234 183L225 190L85 179L70 168Z',steel,'#0e0c12',6);
   path('M87 125L213 134L219 141L217 168L211 172L88 163Z',grad(116,121,180,173,'#121626','#625963','#ded2c9','#504a50','#2c2730'),'#110e15',7);
   path('M96 159L116 129L132 130L113 161ZM145 163L165 133L198 136L177 165Z','#fff6e693');
   path('M89 162L214 172',null,'#fcedde',3);
   const paint='M130 320L147 267L174 249L157 302ZM168 295L184 243L210 225L195 278ZM204 271L218 219L239 206L232 252Z';
   path(paint,gold,'#faad0a',2);
   path('M65 605L100 569L149 565L106 702Z',grad(65,590,129,605,'#89746a','#362c30','#1e181e'),'#161318',5);
   path('M66 604L101 569L146 565L107 690L115 590L99 588L74 614Z','#b3a196');
   path('M114 590L106 690L96 590Z','#191820');
   const braces=[
     'M0 89L64 55L94 61L94 89L34 122L0 138Z',
     'M199 66L226 68L255 100L255 143L225 111L199 108Z',
     'M0 250L72 199L94 204L94 239L39 285L0 311Z',
     'M18 428L82 378L99 381L104 418L62 452L30 486Z',
     'M213 328L254 293L250 376L236 394L228 501L206 511Z',
     'M149 549L237 480L232 536L182 575L138 641Z'
   ];
   for(const d of braces){
     path(d,small?'#a98f81':grad(24,103,186,81,'#d4b69b','#72605d','#44373a','#877471','#c0a99a'),'#1a151b',6);
   }
   path('M2 131L5 90L63 58L91 62M203 68L225 70L251 100M4 302L5 251L73 201L91 205M29 473L20 429L82 380M214 329L252 295M145 623L151 550L236 482',null,'#ffe8c4',4.5);
   path('M7 92L33 84L33 119L4 134ZM5 253L25 242L25 288L6 301ZM21 431L43 418L48 460L30 477Z','#f7dec780');
   if(!small){
     for(const [x,y] of [[16,100],[45,93],[78,73],[214,89],[81,120],[222,177],[19,263],[46,241],[78,222],[37,438],[83,402],[230,340],[209,524],[162,564]]){
       at(x,y);path(shieldRivet,'#181318','#e6c9a3',1.6);back();
     }
     path('M94 346L146 266M163 393L201 345M86 424L124 372M103 467L169 396M152 498L201 439M126 231L144 199M95 303L103 294',null,'#cbb49480',1.65);
     path('M95 347L111 322M124 232L130 223M153 499L164 486M168 302L188 274',null,'#ffe1a9',2);
   }
   const light=ramp(q,.5,1);
   glow(185,260,76,'#ffb300',.15+.2*light);
   glint(102+91*light,145+6*light,8+11*light,'#fff8d4',.85,.07);
   glint(228,70,16*light,'#fff4c4',.88,-.11);
   back();
 }
 function nitrate(f){
   const {t,big,lite}=f,q=smooth(ramp(t,-256,-18)),returning=ease(ramp(t,26,329));
   const load=ramp(t,-320,-92), ram=ramp(t,-108,0)**2.1,fade=1-smooth(ramp(t,91,346));
   const crush=t<0?0:Math.exp(-t/68)*cos(.049*t);
   if(t>=0)for(let j=0;j<(big?2:1);j++){
     const u=ease(ramp(t,j*60,441));
     if(!u)continue;
     at(8,0,-.19,.52+.44*u,1,1-u);
     arc(14+u*163,0,TAU,'#ff7a0e',13-j*7);arc(22+u*166,0,TAU,'#fff5b8',3);
     back();
   }
   if(fade>0){
     at(-116+load*31+85*ram-47*returning,8-12*load+4*ram,
       -.28+.44*q-.14*crush-.25*returning,(.46+.54*q)*(1-.08*crush),.83+.17*load+.018*crush,load*fade);
     plate(.5+.5*ram,lite);back();
   }
   if(t>=0){
     const hit=1-ramp(t,0,126);
     glow(46,0,77,'#ffb800',hit*.76);glint(48,0,35,'#fffdd7',hit,-.1);
     for(let i=0;i<(lite?4:12);i++){
       const u=sat(t/(341+seed(i)*143)),a=i*2.4,d=(68+seed(i+2)*106)*ease(u);
       at(15+d*cos(a),d*sin(a)+91*u*u,7*u+a,1.4-u,.46+seed(i),1-u*u);
       path('M-8 3L-4-7L11-2L3 5Z','#241d1a','#ffb72a',1.5);back();
     }
   }
   sparks(f,19,.04,3.65,99);
 }

 // Sovereign's Decree • counter-rotating seal and a vertical shaft of light.
 function cassian(f){
   const {t,big,lite}=f;
   const form=smooth(ramp(t,-239,-51)),fall=ramp(t,-129,0)**2;
   const burst=ease(ramp(t,0,432)),fade=1-smooth(ramp(t,173,562));
   const radius=.44+.48*form+.35*burst;
   at(0,13,-.056,radius,radius*(.68-.3*burst),fade*form);
   glow(0,0,136,'#1730a1',.95);
   for(const dir of [-1,1]){
     at(0,0,dir*(1.14*form+burst*.89),dir>0?1:.8);
     arc(108,0,TAU,'#182773',9);arc(108,0,TAU,'#fed464',2.5);arc(116,0,TAU,'#fff1b4',1.1);
     for(let i=0;i<(lite?4:8);i++){
       at(0,0,i*TAU/(lite?4:8));
       path('M0-133L8-110L0-92L-8-110Z','#13265f','#ffe49a',1.6);
       path('M0-122L4-108L0-101L-4-108Z','#ffdd84');
       if(!lite)path('M9-107Q36-91 42-76Q40-93 69-82',null,'#eebc51',1.6);
       back();
     }
     back();
   }
   back();
   at(0,0,0,.47+fall*.55+.19*burst,1,form*fade);
   c.fillStyle=grad(-40,0,40,0,'#4051e200','#6382fc9c','#fffceb','#678bff9e','#5b6dfa00');
   c.fillRect(-40,-250,80,113+fall*173);
   at(0,-157+fall*201+12*burst);
   path('M0 17L-18-28L-11-164L11-164L18-28Z',grad(-15,0,16,0,'#386ed8','#9ff3ff','#ffffff','#32438f','#fee18e'),'#ffe18b',2);
   path('M0 9L-4-58L0-134L4-58Z','#fffeda');
   path('M-62-169L-33-154L-19-183L0-155L19-183L33-154L62-169L30-128L0-115L-30-128Z',
    grad(0,-191,0,-113,'#fffbe3','#e59739','#ffefad'),'#172374',2);
   path('M0-155L15-137L0-109L-15-137Z','#182670','#ffeb98',2);
   glint(0,-134,13,'#fffed0');back();back();
   if(t>=0){
     at(0,6,0,2.5,.8);
     glint(0,0,35,'#fff5c1',1-ramp(t,0,163));back();
     if(big)for(let i=0;i<6;i++){
       const u=ramp(t,24*i,365+24*i);
       at((i%2?1:-1)*(51+21*Math.floor(i/2)),20,0,1,1,sin(PI*u));
       path('M-3 0L0-133L4 0Z','#fff2b0');back();
     }
   }
   sparks(f,12,-PI/2,2.75,136);
 }

 // Omertà • the card turns edge-on, then opens into overlapping rose petals.
 const heartMark='M0 15C-5 8-22 0-15-10Q-8-18 0-9Q9-18 15-10C21 1 6 9 0 15Z';
 function card(){
   path('M-37-52L33-52Q39-52 39-46L39 47Q39 52 34 52L-34 52Q-39 52-39 47L-39-47Q-39-52-37-52Z',
     grad(-33,-35,28,44,'#190e15','#6c0b27','#23131d','#120a14'),'#ffe3aa',2.5);
   path('M-32-45H32V45H-32ZM0-34L27 0L0 34L-27 0Z',null,'#f8c76e',1.1);
   path(heartMark,'#ed2042','#ffcf75',1.5);
   for(let j of [-1,1]){
     at(24*j,36*j,j>0?PI:0,.29);path(heartMark,'#ffebc0');back();
   }
 }
 function heart(f){
   const {t,v,big,lite}=f;
   const spin=smooth(ramp(t,-260,-28)), open=ease(ramp(t,-38,201)),fade=1-smooth(ramp(t,177,528));
   if(t<107){
     const side=.06+.94*abs(cos(spin*PI*2));
     at(-68*(1-spin),-26*(1-spin),-1.13+spin*1.49,.48*side+spin*side,.75+.71*spin,
       ramp(t,-257,-148)*(1-ramp(t,-7,102)));
     card();back();
   }
   if(t<-38)return;
   at(0,0,.24*open,open,open,fade);
   glow(0,0,137,'#ce002a',.67);
   for(let i=0;i<(lite?10:17);i++){
     const s=1.06-i*(lite?.086:.052),q=smooth(ramp(t,-38+i*3,119+i*4));
     const a=i*2.399+q*.94;
     at(0,0,a,s*(.28+.72*q),s);
     const rose=grad(-19,-104,13,-11,'#ff8390',i%3?'#e4163a':'#a00f34','#6b0626','#170e1b');
     path('M-6-10Q-88-29-63-74C-44-109-20-86 0-96C30-111 78-99 72-65Q63-26-6-10Z',rose,'#520c20',1.3);
     path('M-61-74Q-50-99-8-91C16-88 43-117 68-84Q55-99 40-89Q7-72-20-82Q-51-93-61-74Z',
      grad(-60,0,63,0,'#b00a31','#ffd2a0','#e13553'));
     path('M-48-61Q-45-48-11-35Q-46-44-48-61Z','#ff758991');back();
   }
   back();
   if(big){
     at(0,0,-open*.77,1,.94,fade);
     arc(109*open,-.08,1.88,'#ffcf8c',1.8);
     arc(109*open,3.07,5.22,'#ffcf8c',1.8);
     glint(-109*open,0,16,'#fff3ca',open);back();
   }
   for(let i=0;i<(lite?5:12);i++){
     const u=ramp(t,i*6,520+i*11);
     if(!u||u===1)continue;
     const a=i*2.49+v*.3+.6*u,r=44+ease(u)*(61+seed(i)*81);
     at(r*cos(a)+u*u*22,sin(a)*r+86*u*u,a-4*u,cos(u*5+i),1.12-u*.34,1-u**3);
     path('M-12-3C-10-23 5-9 13-16Q21 1-3 10Q-10 8-12-3Z',
       grad(-10,-8,12,6,'#ff8694','#d60a37','#580c25'),'#ffa481',.85);back();
   }
   if(t>0)glint(4,0,32,'#fff6b7',1-ramp(t,0,137),-.24);
 }

 // Parting Post • split colour channels resolve into a pixel heart. The
 // waveform travels through it, then individual pixels break off on the beat.
 const pixel='M-5-2H-4V-3H-1V-2H1V-3H4V-2H5V1H4V2H3V3H2V4H1V5H-1V4H-2V3H-3V2H-4V1H-5Z';
 function kurone(f){
   const {t,big,lite,v}=f;
   const lock=smooth(ramp(t,-172,-12)), fade=1-smooth(ramp(t,100,321));
   const pulse=t<0?0:Math.exp(-t/97)*sin(.048*t);
   const x=12*lock+3*pulse,y=12*lock-2*pulse;
   const split=19*(1-lock)+4+18*(1-fade);
   if(fade&&lock){
     at(0,0,0,1,1,fade*lock);
     glow(0,0,122,'#fc16a1',.62);
     for(const s of [-1,1]){
       at(s*split,-12+s*split*.56,0,x,y,.85);path(pixel,s>0?'#ff0067':'#20efff');back();
     }
     at(0,-12,0,x,y);path(pixel,grad(0,-3,0,5,'#ff92d9','#ff138d','#a60ddd'),'#fff9fd',.29);
     path('M-4-1H-3V-2H-2V-1H-3V0H-4Z','#fff');back();
     for(let j=0;j<9;j++){
       c.fillStyle=j%2?'#25085580':'#f7e3ff66';
       c.fillRect(-48+6*sin(j*3+t*.08),-32+j*8,91,1.6);
     }
     for(let i=0;i<4;i++){
       at(0,0,PI*.5*i,.73+.3*lock);
       path('M-83-53V-73H-56M-80-66H-76',null,i%2?'#fff':'#52faff',3);back();
     }
     back();
   }
   const z=smooth(ramp(t,-94,205));
   if(z>0&&t<300){
     at(0,0,0,.63+z,.86,1-ramp(t,159,300));
     c.beginPath();c.rect(-120,-86,z*240,172);c.clip();
     const beat='M-120 0H-45L-34-16L-22 14L-5-55L10 43L25-12L38 0H120';
     path(beat,null,'#4f0c7d',8);path(beat,null,'#78ffff',4);path(beat,null,'#fff',1.75);back();
   }
   for(let j=0;j<(lite?9:big?30:18);j++){
     const u=ramp(t,13*(j%6),380+j%7*21);
     if(!u||u===1)continue;
     const a=j*2.4+v,d=16+(63+74*seed(j))*ease(u);
     const r=(1-u*.6)*(j%3?7:13),col=['#fff','#fd3585','#65faff','#c57cff'][j%4];
     at(Math.round(d*cos(a)/4)*4,Math.round((d*sin(a)-38*u*u)/4)*4,0,r,r,1-u*u);
     if(j%6===0){c.scale(.17,.17);path(pixel,col,'#fff',.6)}
     else {c.fillStyle=col;c.fillRect(-.5,-.5,j%5?1:2.6,1)}
     back();
   }
 }

 // A tumbling gilded token strikes, then breaks into a fan of smaller coins.
 function mint(f){
   const {t,col,hot,big,lite}=f,u=ramp(t,0,510),p=smooth(ramp(t,-168,0));
   function token(x,y,a,r,fade,turn){
     at(x,y,a,r*(.18+.82*abs(cos(turn))),r,fade);
     path('M0 -34A34 34 0 1 1 0 34A34 34 0 1 1 0 -34Z','#114539',hot,4);
     arc(26,0,TAU,col,2.6);
     path('M0 -21L16 0L0 21L-16 0Z',hot,'#fff8cf',2);
     path('M0 -14L0 13L10 0Z','#d99c28');
     back();
   }
   glow(0,0,121,col,p*(1-u)**3);
   token(0,-85*(1-p),.44*(p-1),big?1.32:1,1-ramp(t,52,216),TAU*p);
   if(t<0)return;
   arc(24+ease(u)*94,0,TAU,col,5*(1-u)**3);
   for(let i=0,n=lite?3:7;i<n;i++){
     const a=TAU*i/n-1.52,d=(82+27*(i%2))*ease(u);
     token(cos(a)*d,sin(a)*d+u*u*51,a+u*2,.33*(1-.5*u),1-u*u,u*10+i);
   }
   glint(0,0,48*(1-u),hot,1-ramp(t,0,193),-.5);sparks(f,9);
 }
 const painters={mint,hound,lupa,tavi,nitrate,cassian,heart,kurone};
 const season=window.RPG_S2_FX;
 for(const [id,s] of Object.entries(season?.styles||{})){
   palette[id]=[112,600,s.c1,s.c2];
   painters[id]=({t,opts})=>season.paint(c,id,t,opts);
 }
 const has=id=>Object.prototype.hasOwnProperty.call(painters,id);
 const duration=id=>has(id)?{before:palette[id][0],after:palette[id][1]}:null;
 function render(ctx,id,t,opts={}){
   if(!has(id))return;
   const [before,after,col,hot]=palette[id];
   if(t< -before||t>=after)return;
   c=ctx;c.save();c.lineJoin='round';c.lineCap='round';
   c.globalAlpha*=1-ramp(t,after-70,after);
   painters[id]({t,col,hot,opts,big:opts.big,lite:opts.lite,v:opts.variant||0});
   c.restore();c=null;
 }

 // Connect a cleared word to the painted attack with a short tapered wake.
 function flight(ctx,shot,elapsed){
   if(!shot.from||elapsed>=shot.ms||elapsed<0)return;
   c=ctx;
   const {from,to,id,ms,compact,lite}=shot,[,,col,hot]=palette[id];
   const p=elapsed/ms;
   // In a duel the projectile and readable multiplier share the same flight.
   const u=compact?smooth(p):1-(1-p)**1.45, dx=to.x-from.x,dy=to.y-from.y;
   const lift=(id==='nitrate'?.04:compact?.22:.132)*abs(dx);
   const strands=id==='tavi'&&!lite?3:1;
   for(let i=0;i<strands;i++){
     const wave=x=>-lift*sin(x*PI)+(i?sin(x*TAU)*(i===1?-30:34):0);
     const a=Math.atan2(dy+((wave(u+.01)-wave(u))/.01),dx);
     const x=from.x+dx*u,y=from.y+dy*u+wave(u);
     at(x,y,a,compact?.78:1,compact?.78:1,ramp(p,0,.12)*(1-ramp(p,compact?.82:.54,1)));
     path('M-131 0Q-30-7 0-5L14 0L0 5Q-30 7-131 0Z',grad(-123,0,10,0,col+'00',col,hot));
     path('M-85 0L2-2L8 0L2 2Z','#fffbe6');
     if(season?.styles[id])season.glyph(c,id,p);
     else if(id==='tavi')flame(elapsed*.054+i,.57);
     else if(id==='heart'){at(0,0,p*5,.32*cos(p*6),.35);card();back()}
     else if(id==='kurone'){at(0,-1,0,2.5);path(pixel,col,'#fff',.6);back()}
     else if(id==='hound'){at(0,0,-1.31,.66,.81);path(fang,'#fffbe4','#eb314a',1.7);back()}
     else if(id==='nitrate'){at(0,0,dx<0?PI:0,dx<0?-.262:.262,.262);plate(.6,true);back()}
     else if(id==='lupa')path('M-14-25Q21 0-14 25Q32 0-14-25Z',hot,col,1.4);
     else glint(0,0,14,hot);
     back();
   }
   c=null;
 }

 // One bounded surface per active battle. An idle battle costs no frame callbacks.
 const scenes=new WeakMap();
 let serial=0;
 function clear(layer){
   const s=scenes.get(layer);if(!s)return;
   cancelAnimationFrame(s.raf);s.canvas.remove();scenes.delete(layer);
   for(const shot of s.shots)shot.label?.remove();
   s.shots.length=0;
 }
 function surface(layer,lite){
   let scene=scenes.get(layer);
   if(scene&&!scene.canvas.isConnected){clear(layer);scene=null}
   if(!scene){
     const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
     if(!ctx)return null;
     canvas.className='six-strike';canvas.setAttribute('aria-hidden','true');
     Object.assign(canvas.style,{position:'absolute',inset:'0px',width:'100%',height:'100%',pointerEvents:'none'});
     layer.insertBefore(canvas,layer.firstChild);
     scene={layer,canvas,ctx,shots:[],raf:0};scenes.set(layer,scene);
   }
   const w=layer.clientWidth||layer.parentNode?.clientWidth||1,h=layer.clientHeight||layer.parentNode?.clientHeight||1;
   const k=min(lite?.85:1,window.devicePixelRatio||1,Math.sqrt(1100000/(w*h)));
   const width=max(1,Math.round(w*k)),height=max(1,Math.round(h*k));
   if(width!==scene.canvas.width||height!==scene.canvas.height){scene.canvas.width=width;scene.canvas.height=height}
   scene.w=w;scene.h=h;scene.k=k;
   return scene;
 }
 function frame(s){
   s.raf=0;
   const {canvas,layer,ctx,shots,w,h,k}=s;
   if(!canvas.isConnected||!layer.isConnected||document.hidden||window.RPG_MOTION?.quality?.()==='reduced'){
     clear(layer);return;
   }
   const now=performance.now();
   ctx.setTransform(k,0,0,k,0,0);ctx.clearRect(0,0,w+2,h+2);
   for(let i=0;i<shots.length;i++){
     const shot=shots[i],{id,ms,to,compact,big,crit}=shot;
     const [before,after]=palette[id];
     const elapsed=now-shot.born;
     const t=shot.hit==null?min(-1,elapsed-ms):now-shot.hit;
     if(t>=after||(shot.hit==null&&elapsed>ms+135)){
       shot.label?.remove();shots.splice(i--,1);continue;
     }
     if(shot.label){
       const u=smooth(sat(elapsed/ms)),{from}=shot;
       const lift=abs(to.x-from.x)*(id==='nitrate'?.04:.22);
       shot.label.style.transform='translate(-50%,-50%) translate('+mix(from.x,to.x,u)+'px,'+(mix(from.y,to.y,u)-lift*sin(u*PI)-28)+'px)';
       if(t>=0){shot.label.remove();shot.label=null}
     }
     flight(ctx,shot,elapsed);
     if(t < -before)continue;
     const base=compact?.48:min(1.32,max(.42,min((to.size||h)*.00293,h/309,(w-shot.edge)/384)));
     const scale=base*(big?1:crit?.91:.79);
      // Keep incoming S2 ghost strikes translucent over the typing lane.
      const veil=compact&&shot.incoming&&season?.styles[id];
     ctx.save();
     if(!compact&&shot.edge>0){ctx.beginPath();ctx.rect(shot.edge,0,w-shot.edge,h);ctx.clip()}
     if(veil)ctx.globalAlpha*=.34;
      ctx.translate(to.x,to.y);ctx.scale(shot.flip?-scale:scale,scale);
     if(shot.hit!==null&&shot.lethal)ctx.scale(1+.09*ease(sat(t/85)),1+.09*ease(sat(t/85)));
     render(ctx,id,t,shot);ctx.restore();
   }
   if(shots.length)s.raf=requestAnimationFrame(()=>frame(s));
 }
 function launch(layer,options){
   const {id,from,compact,lite}=options;
   if(!layer||!has(id)||typeof Path2D!=='function'||document.hidden||window.RPG_MOTION?.quality?.()==='reduced')return null;
   const s=surface(layer,lite);if(!s)return null;
   const ms=compact?(options.duration||720):from?palette[id][0]:0;
   const born=performance.now();
   const shot={edge:0,...options,ms,born,hit:compact?born+ms:null,variant:serial++%6};
   const cap=compact?4:lite?3:6;
   while(s.shots.length>=cap)s.shots.shift().label?.remove();
   s.shots.push(shot);
   if(!s.raf)s.raf=requestAnimationFrame(()=>frame(s));
   return {ms,land(lethal=false){
     if(!s.shots.includes(shot))return;
     shot.hit=performance.now();shot.lethal=lethal;
     if(lethal){
       // The engine discards pending damage when a faster hit ends the fight.
       for(const other of s.shots)if(other!==shot)other.label?.remove();
       s.shots=[shot];
     }
   }};
 }
 window.RPG_SIX=Object.freeze({launch,clear,has,duration,render});
})(globalThis.RPG_SCHOOL?.game||{performance:{now:()=>performance.now()},requestAnimationFrame:(...a)=>requestAnimationFrame(...a),cancelAnimationFrame:(...a)=>cancelAnimationFrame(...a)});

