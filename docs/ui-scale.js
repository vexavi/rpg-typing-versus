/* v148.15 Same layout on every screen (student pages only; teacher pages do not load this).
 * The game is designed on a Chromebook browser window: 1366 x 657 CSS px.
 * Larger screens (PC / Mac / external monitors) show exactly that layout, scaled up evenly,
 * instead of tiny text with empty gaps. Slightly smaller windows are scaled down (to 90%).
 * Very small windows / phones keep their own responsive layout (no scaling).
 *
 * How: CSS `zoom` on <html>. Under zoom, vw/vh units would be zoomed twice, so student CSS
 * uses calc(N * var(--vw, 1vw)) etc. (scripts/ui-units.cjs); this script keeps --vw/--vh equal
 * to 1% of the real window in un-zoomed px. JavaScript that turns screen positions into CSS
 * positions uses RPG_UI.box(el) / RPG_UI.vw() / RPG_UI.vh() (un-zoomed values).
 */
(function(){
 'use strict';
 const BASE_W=1366,BASE_H=657,MIN=0.9,MAX=3;
 const root=document.documentElement;
 let z=1;
 function factor(w,h){
  if(w<900||h<480)return 1;                       // phones / tiny windows: responsive CSS instead
  const s=Math.min(w/BASE_W,h/BASE_H);
  if(s<MIN)return 1;                               // too small to scale: keep normal size
  return Math.round(Math.min(MAX,s)*1000)/1000;
 }
 function apply(){
  const w=innerWidth,h=innerHeight;if(!w||!h)return;
  z=factor(w,h);
  const st=root.style;
  st.zoom=z===1?'':String(z);
  st.setProperty('--ui-z',String(z));
  st.setProperty('--vw',`${w/100/z}px`);st.setProperty('--vh',`${h/100/z}px`);
  st.setProperty('--vmin',`${Math.min(w,h)/100/z}px`);st.setProperty('--vmax',`${Math.max(w,h)/100/z}px`);
  // Chromebook-height layouts (was @media (max-height:720px) and (min-width:900px)), judged on the
  // scaled window so every screen gets the same layout.
  root.classList.toggle('ui-short',h/z<=720&&w/z>=900);
 }
 apply();
 let queued=false;
 addEventListener('resize',()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;apply();});});
 // Un-zoomed box of an element (same units as style.left/top/width).
 function box(el){
  const r=el.getBoundingClientRect();if(z===1)return r;
  return {left:r.left/z,top:r.top/z,right:r.right/z,bottom:r.bottom/z,width:r.width/z,height:r.height/z,x:r.x/z,y:r.y/z,toJSON(){return this;}};
 }
 window.RPG_UI=Object.freeze({zoom:()=>z,box,vw:()=>innerWidth/z,vh:()=>innerHeight/z,apply,BASE_W,BASE_H});
})();
