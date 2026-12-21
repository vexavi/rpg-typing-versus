/* v158.1 Face-aware framing for tall operator art.
 * The deployment crops (assets/deployment/<id>.webp, 480x900) and the default character (assets/characters/mc.webp)
 * are shown with object-fit:cover in boxes of many shapes (the squad slot is wider than tall on a Chromebook).
 * One fixed object-position cut faces off: standing operators have their face near the top, seated or crouching
 * ones much lower. Each image here has its own focal point (the face) and is positioned so the face sits in the
 * upper third of its box, recomputed whenever the box changes size. Unknown ids keep the stylesheet framing.
 * Use: RPG_FACE.frame(img, id) for one image, or RPG_FACE.scan(root) for every img[data-face] inside root.
 */
(()=>{
 'use strict';
 // [x, y] of the face centre as fractions of the image (measured on the 480x900 crops; mc on its 768x1152 art)
 const FACES={
  mint:[.43,.46],ember:[.50,.45],ember1:[.50,.45],ember2:[.50,.45],ember3:[.50,.45],ember4:[.50,.45],ember5:[.48,.15],ember6:[.50,.26],
  alden:[.52,.09],anodyne:[.50,.11],aveline:[.48,.10],cassian:[.45,.29],crossbow:[.52,.09],elise:[.45,.10],
  heart:[.47,.26],hexaxe:[.50,.12],hound:[.50,.23],isolde:[.50,.10],kade:[.50,.09],kurone:[.37,.23],
  livia:[.45,.13],lupa:[.62,.27],mira:[.50,.12],nitrate:[.42,.17],nora:[.47,.12],seraphine:[.45,.12],
  shield:[.48,.11],tavi:[.40,.16],vern:[.48,.12],vex:[.52,.11],mc:[.52,.08],
  falcone:[.5,.07],freya:[.5,.1],proxy:[.58,.44],strix:[.5,.09],lappi:[.5,.16],spite:[.5,.11],atlas:[.5,.1],atone:[.5,.15],cadence:[.5,.15] // v191 Season 2 (v192 Cadence)
 };
 // Full recruitment illustrations (assets/recruitment/<id>.webp; mc = assets/characters/mc.webp), used by the
 // battle squad panel. 4-5 star art is tall with the face near the top; 6-star art is a scene with the face off-centre.
 const FULL={
  mint:[.43,.46],ember:[.35,.45],ember1:[.35,.45],ember2:[.35,.45],ember3:[.35,.45],ember4:[.35,.45],ember5:[.48,.15],ember6:[.50,.26],
  alden:[.45,.07],anodyne:[.50,.07],aveline:[.48,.07],cassian:[.48,.16],crossbow:[.52,.06],elise:[.42,.07],
  heart:[.42,.28],hexaxe:[.50,.08],hound:[.53,.22],isolde:[.50,.07],kade:[.47,.07],kurone:[.57,.22],
  livia:[.43,.07],lupa:[.58,.25],mira:[.52,.08],nitrate:[.40,.28],nora:[.45,.07],seraphine:[.45,.07],
  shield:[.45,.06],tavi:[.43,.29],vern:[.45,.07],vex:[.48,.07],mc:[.52,.08],
  falcone:[.43,.065],freya:[.59,.1],proxy:[.52,.45],strix:[.45,.13],lappi:[.51,.26],spite:[.47,.13],atlas:[.52,.19],atone:[.55,.21],cadence:[.49,.155] // v191 Season 2 (v192 Cadence)
 };
 const TARGET_Y=.34; // where the face centre should land in the box (from the top)
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const ro=typeof ResizeObserver==='function'?new ResizeObserver(list=>{for(const e of list)apply(e.target);}):null;
 function apply(img){
  const f=(img?.dataset?.faceSet==='full'?FULL:FACES)[img?.dataset?.face];
  if(!f||!img.naturalWidth||!img.naturalHeight)return;
  // Only cropped art needs it; 'contain' (the whole picture shows) keeps the stylesheet position.
  if(getComputedStyle(img).objectFit!=='cover'){img.style.removeProperty('object-position');return;}
  const bw=img.clientWidth,bh=img.clientHeight;
  if(!bw||!bh)return; // hidden: the observer runs again when it is shown
  const s=Math.max(bw/img.naturalWidth,bh/img.naturalHeight),sw=img.naturalWidth*s,sh=img.naturalHeight*s,ox=sw-bw,oy=sh-bh;
  const px=ox>.5?clamp((f[0]*sw-.5*bw)/ox,0,1)*100:50;
  const py=oy>.5?clamp((f[1]*sh-TARGET_Y*bh)/oy,0,1)*100:50;
  img.style.objectPosition=`${px.toFixed(1)}% ${py.toFixed(1)}%`;
 }
 function frame(img,id,set){
  if(!img)return;
  const key=id==='ember'?'ember'+(window.RPG_EMBER?.level()||1):String(id||''),map=set==='full'?FULL:FACES;
  if(!map[key]){delete img.dataset.face;img.style.removeProperty('object-position');return;}
  img.dataset.face=key;if(set==='full')img.dataset.faceSet='full';else delete img.dataset.faceSet;
  if(!img.__faceFrame){img.__faceFrame=true;img.addEventListener('load',()=>apply(img));ro?.observe(img);}
  if(img.complete)apply(img);
 }
 function scan(root=document){root?.querySelectorAll?.('img[data-face]').forEach(img=>frame(img,img.dataset.face));}
 window.RPG_FACE=Object.freeze({frame,scan,apply,faces:FACES,full:FULL});
})();
