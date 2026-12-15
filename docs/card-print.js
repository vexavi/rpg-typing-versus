/* v148.45 Adventure Card printing, shared by the Teacher Dashboard and the Player cards page.
 * The card uses the game's own look (TYPING ADVENTURE wordmark, hazard stripe, dark terminal,
 * the hooded hero) with the Player ID, QR code and backup code. Cards are handed out blank:
 * students choose their own name the first time they scan.
 * RPG_CARD_PRINT.print(cards,{accent,ink,base}) builds #print-area and opens the print dialog.
 * A card is {publicId, code, grade?} (a grade chip shows only if the teacher set one). Needs cloud-qr.js (window.RPGQrSvg).
 */
(()=>{
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmtCode=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/(.{4})(?=.)/g,'$1-');
 const GRADE_LABEL={'1':'1年生','2':'2年生','3':'3年生','1b':'1B','2b':'2B','3b':'3B','t':'先生'};
 // Accent colours from the game: yellow (Mode Select), cyan (Practice), pink (Ranked).
 const ACCENTS={yellow:'#ffd21f',cyan:'#35c8ff',pink:'#ff3d9a',green:'#4be08a'};
 // Ink saver (white card): one deeper shade of the same colour, used for every accent on the card.
 const ACCENTS_LIGHT={yellow:'#dba600',cyan:'#0e9bd8',pink:'#e3207c',green:'#1ea85a'};
 // v164 a card with a grade always uses its grade's colour for every accent (1 yellow · 2 blue · 3 pink · 先生 green);
 // the colour choice only applies to cards without a grade.
 const BY_GRADE={'1':'yellow','2':'cyan','3':'pink','t':'green'};
 const accentKey=(card,accent)=>BY_GRADE[String(card.grade||'')[0]]||(ACCENTS[accent]?accent:'yellow');
 const accentFor=(card,accent,ink)=>(ink==='light'?ACCENTS_LIGHT:ACCENTS)[accentKey(card,accent)];
 const QR_BASE_KEY='rpgCloudCardsQrBase';
 function qrBase(){
  let v='';try{v=localStorage.getItem(QR_BASE_KEY)||'';}catch(_){}
  if(!v&&location.protocol==='https:')v=new URL('adventure.html',location.href).href;
  return v;
 }
 // v164 the card code is printed large on one line, in a bar across the bottom of the card, so it can be typed in.
 function cardHtml(c,o={}){
  const acc=accentFor(c,o.accent||'grade',o.ink),base=o.base||qrBase();
  let qr='';
  try{const u=new URL(base);u.searchParams.set('card',c.code);qr=window.RPGQrSvg?window.RPGQrSvg(u.toString()):'';}catch(_){}
  const grade=GRADE_LABEL[String(c.grade||'')]||'';
  const art=o.art||(o.ink==='light'?'assets/characters/mc-card-light.webp':'assets/characters/mc-card-dark.webp'); // v165 pre-faded art
  return `<div class="ac ac--${o.ink==='light'?'light':'dark'}" style="--acc:${acc}">
   <img class="ac-art" src="${esc(art)}" alt="">
   <span class="ac-corner ac-corner--tl"></span><span class="ac-corner ac-corner--br"></span>
   <div class="ac-brand"><small>TYPING</small><b>ADVENTURE</b><i class="ac-haz"></i></div>
   <span class="ac-kicker">ADVENTURE CARD // 冒険者カード</span>
   <div class="ac-who">
    <small>PLAYER ID</small>
    <b class="ac-id">${esc(c.publicId||'')}</b>
    ${grade?`<span class="ac-meta"><i class="ac-grade">${esc(grade)}</i></span>`:''}
   </div>
   <div class="ac-scan"><small>SCAN TO PLAY</small><div class="ac-qr">${qr}</div></div>
   <div class="ac-codebar"><small>CARD<br>CODE</small><code class="ac-code">${esc(fmtCode(c.code))}</code></div>
  </div>`;
 }
 function ensureCss(){
  if(document.getElementById('acCss'))return;
  const l=document.createElement('link');l.id='acCss';l.rel='stylesheet';l.href='card-print.css?v=165';document.head.appendChild(l);
 }
 function area(){
  let a=document.getElementById('print-area');
  if(!a){a=document.createElement('div');a.id='print-area';a.className='print-area';document.body.appendChild(a);}
  return a;
 }
 // Printed in Player ID order (grade first when cards have one).
 const GORDER={'1':1,'1b':2,'2':3,'2b':4,'3':5,'3b':6};
 const sortCards=list=>[...list].sort((a,b)=>(GORDER[a.grade]||9)-(GORDER[b.grade]||9)||String(a.publicId).localeCompare(String(b.publicId)));
 async function fontsReady(){
  if(!document.fonts?.load)return;
  const sample='TYPING ADVENTURE PLAYER ID P0123456789 1B 2B 3B';
  const load=Promise.all(['800 17pt','900 11pt'].map(f=>document.fonts.load(`${f} "AK Card"`,sample).catch(()=>[])));
  await Promise.race([load.then(()=>document.fonts.ready),new Promise(r=>setTimeout(r,6000))]);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 }
 async function render(cards,o={}){
  ensureCss();
  const list=sortCards(cards),pages=[];
  for(let i=0;i<list.length;i+=10)pages.push(`<div class="ac-page">${list.slice(i,i+10).map(c=>cardHtml(c,o)).join('')}</div>`);
  const a=area();a.innerHTML=pages.join('');
  const waits=[...a.querySelectorAll('img')].map(img=>img.complete?0:new Promise(r=>{img.addEventListener('load',r,{once:true});img.addEventListener('error',r,{once:true});}));
  const css=document.getElementById('acCss');
  if(css&&!css.sheet)waits.push(new Promise(r=>{css.addEventListener('load',r,{once:true});css.addEventListener('error',r,{once:true});}));
  await Promise.all(waits);
  // v163 the card font must be loaded before printing: the print used to start while it was still loading, and the
  // wordmark, Player ID and grade came out blank (only the coloured parts printed).
  await fontsReady();
  return a;
 }
 async function print(cards,o={}){
  if(!cards.length)throw Error('Choose at least one card to print.');
  if(typeof window.RPGQrSvg!=='function')throw Error('The QR code maker did not load. Reload the page and try again.'); // v161 never print cards without a QR
  const base=o.base||qrBase();
  try{const u=new URL(base);if(u.protocol!=='https:'&&!['localhost','127.0.0.1','game.test'].includes(u.hostname))throw 0;}
  catch(_){throw Error('Set the QR link (game address) on the Player cards page before printing.');}
  // v148.82 a localhost / test address only works on this computer: students' scans would fail
  {const host=new URL(base).hostname;if(['localhost','127.0.0.1','game.test'].includes(host)&&!o.allowLocal&&!window.confirm(`These QR codes open ${host}, which only works on this computer. Students' scans will fail.\n\nPrint anyway?`))return false;}
  await render(cards,{...o,base});
  document.documentElement.classList.add('ac-printing');
  const done=()=>{document.documentElement.classList.remove('ac-printing');removeEventListener('afterprint',done);};
  addEventListener('afterprint',done);
  window.print();
  setTimeout(done,1500);
 }
 window.RPG_CARD_PRINT=Object.freeze({print,render,cardHtml,qrBase,QR_BASE_KEY,ACCENTS});
})();
