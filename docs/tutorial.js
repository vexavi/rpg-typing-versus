/* Guided first-time tutorial (v148.9; v148.86: the damage lesson removed, short texts, big arrows).
   The battle lessons use the SAME stylesheets and layout as Normal Mode:
     LESSON 1 Type a word · LESSON 2 Falling words · LESSON 3 Defeat the boss
   LESSON 4 is the REAL Mode Select + Recruitment with guard rails (tutorial-guide.js).
   Internally the old numbers stay (stages 1, 3, 4; Mode Select = 5) so saved checkpoints keep
   working: tutorial.step 2 after Lesson 1, 3 after Falling words, 4 after the boss.
   Training never awards HP, XP, Guild Coins or rankings.
*/
// Keep gameplay time independent from school and connectivity checks.
const {performance,setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame,cancelAnimationFrame}=window.RPG_SCHOOL?.game||globalThis;
var __uiBox=e=>e?(window.RPG_UI&&window.RPG_UI.box?window.RPG_UI.box(e):e.getBoundingClientRect()):undefined,__uiW=()=>window.RPG_UI?window.RPG_UI.vw():innerWidth,__uiH=()=>window.RPG_UI?window.RPG_UI.vh():innerHeight; // v148.15 un-zoomed geometry (ui-scale.js)
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
// A preview must never change the live student's sessionStorage card credentials.
const replay=query.has('replay');
const context=(()=>{try{return JSON.parse(sessionStorage.getItem('rpgAdventureContext')||'{}')}catch{return {}}})();
const cloud=window.RPG_V66;
const code=context.card_code;
const TOTAL=4;
const shownNo={1:1,2:1,3:2,4:3,5:4}; // v148.86 internal stage → lesson number on screen
const samples={
  1:[{prompt:'りんご',answer:'apple'}],
   3:[{prompt:'ねこ',answer:'cat'},{prompt:'たいよう',answer:'sun'},{prompt:'ほん',answer:'book'}],
  4:[{prompt:'みどり',answer:'green'},{prompt:'みず',answer:'water'},{prompt:'うれしい',answer:'happy'}]
};
const titles={1:'Type a word',3:'Falling words',4:'Defeat the boss'};
// Firestore checkpoint saved when a lesson is finished (Lesson 1 continues straight into 2).
const saveStepAfter={1:2,3:3,4:4};
const lessonForStep=s=>s>=3?4:s>=2?3:1;

let stage=1,stepCount=0,playerHP=10,bossHP=3,misses=0,score=0,frameId=null,startMs=0,busy=false;
let phase='';            // sub-step inside a lesson
let focusSel=[];         // spotlight cut-outs for the current sub-step
let onNext=null;
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function log(message){$('messageLog').textContent=message||'';}
function status(message){$('status').textContent=message||'';}
const input=()=>$('answerInput');

// ---- coach + spotlight -----------------------------------------------------------
function coach({title,text,next=null,enter=false,focus=[],arrows=[],formula=''}){
 setArrows(arrows);
 // Picture formula: the lesson makes sense even without reading the sentence.
 const f=$('coachFormula');if(f){f.textContent=formula;f.hidden=!formula;if(formula){f.classList.remove('pop');void f.offsetWidth;f.classList.add('pop');}}
 if(title)$('lessonTitle').textContent=title;
 $('lessonObjective').textContent=text||'';
 $('enterKey').hidden=!enter;$('enterKey').querySelector('.tutorial-keycap').classList.remove('is-pressed');
 onNext=next;$('coachNext').hidden=!next;
 focusSel=focus;startSpotlight();
 if(next)setTimeout(()=>$('coachNext').focus({preventScroll:true}),30);
}
$('coachNext').addEventListener('click',()=>{const f=onNext;onNext=null;$('coachNext').hidden=true;f?.();});
const spotlightCanvas=$('tutorialSpotlight');
const spotlightContext=spotlightCanvas?.getContext('2d');
let spotlightFrame=null,lastSpotlightPaint=0,spotlightLayout='',resizeVersion=0;
const OUTLINED=new Set(['#trainingWord','.inputBar','#trainingWord .answer','#tutorialPlayerRow','#overflowBadge','#storyBossHpRow']);
// Big animated arrows (and a "?" badge) pointing at the lesson targets.
// Each entry: {sel, dir:'up'|'down'|'left'|'right'} (dir = where the arrow POINTS) or {sel, mark:'?'}.
let arrowSpecs=[],arrowEls=[];
function setArrows(list){
 arrowEls.forEach(el=>el.remove());arrowEls=[];arrowSpecs=list||[];
 for(const a of arrowSpecs){
  const el=document.createElement('div');
  if(a.mark){el.className='tut-q';el.innerHTML='<span>?</span>';}
  else{el.className='tut-arrow';el.dataset.dir=a.dir;
   el.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 60 34H43v26H21V34H4z"/></svg>';}
  el.setAttribute('aria-hidden','true');el.style.visibility='hidden';
  document.body.append(el);arrowEls.push(el);
 }
 placeArrows();
}
function placeArrows(){
 arrowSpecs.forEach((a,i)=>{
  const el=arrowEls[i],t=document.querySelector(a.sel);
  if(!el)return;
  if(!t||!t.getClientRects().length){el.style.visibility='hidden';return;}
  const r=__uiBox(t),S=a.mark?56:92,g=a.gap??8;
  let x,y;
  if(a.mark){x=r.right-S-(a.inset??14);y=r.top+r.height/2-S/2;}
  else if(a.dir==='up'){x=r.left+r.width/2-S/2;y=r.bottom+g;}
  else if(a.dir==='down'){x=r.left+r.width/2-S/2;y=r.top-S-g;}
  else if(a.dir==='left'){x=r.right+g;y=r.top+r.height/2-S/2;}
  else{x=r.left-S-g;y=r.top+r.height/2-S/2;}
  el.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;el.style.visibility='visible';
 });
}
addEventListener('resize',()=>{resizeVersion++;spotlightLayout='';},{passive:true});
document.fonts?.ready.then(()=>{resizeVersion++;spotlightLayout='';});
function stopSpotlight(){
 if(spotlightFrame!==null)cancelAnimationFrame(spotlightFrame);
 spotlightFrame=null;
 if(spotlightCanvas)spotlightCanvas.hidden=true;
}
function drawSpotlight(timestamp=0){
 if(!spotlightContext||stage>4||$('tutorialApp').hidden){stopSpotlight();return;}
 // Limit full-screen repaint work on school Chromebooks while tracking falling words.
 const interval=140;
 if(timestamp-lastSpotlightPaint<interval){spotlightFrame=requestAnimationFrame(drawSpotlight);return;}
 lastSpotlightPaint=timestamp;
 const vw=Math.ceil(__uiW()),vh=Math.ceil(__uiH());
 const targets=[];
 for(const selector of ['#trainingCoach',...focusSel]){
  // During the falling lessons the entire lane is already clear. The moving
  // outline belongs to the word itself, so it follows every animation frame.
  if(selector==='#trainingWord'&&focusSel.includes('.wordLane'))continue;
  for(const element of document.querySelectorAll(selector)){
   if(!element.getClientRects().length||element.hidden)continue;
   const r=__uiBox(element),pad=selector==='#trainingWord .answer'?6:4;
   const left=Math.max(0,r.left-pad),top=Math.max(0,r.top-pad),right=Math.min(vw,r.right+pad),bottom=Math.min(vh,r.bottom+pad);
   if(right<=left||bottom<=top)continue;
   targets.push({x:left,y:top,w:right-left,h:bottom-top,outline:OUTLINED.has(selector)});
  }
 }
 const layout=JSON.stringify([vw,vh,targets]);
 if(layout===spotlightLayout){spotlightFrame=requestAnimationFrame(drawSpotlight);return;}
 spotlightLayout=layout;
 if(spotlightCanvas.width!==vw||spotlightCanvas.height!==vh){spotlightCanvas.width=vw;spotlightCanvas.height=vh;}
 spotlightContext.clearRect(0,0,vw,vh);
 spotlightContext.fillStyle='rgba(5, 8, 12, 0.64)';
 spotlightContext.fillRect(0,0,vw,vh);
 for(const r of targets)spotlightContext.clearRect(r.x,r.y,r.w,r.h);
 spotlightContext.strokeStyle='#fff200';spotlightContext.lineWidth=3;
 for(const r of targets)if(r.outline)spotlightContext.strokeRect(r.x+1.5,r.y+1.5,r.w-3,r.h-3);
 placeArrows();
 spotlightFrame=requestAnimationFrame(drawSpotlight);
}
function startSpotlight(){
 if(!spotlightContext||stage>4)return stopSpotlight();
 spotlightCanvas.hidden=false;
 spotlightLayout='';lastSpotlightPaint=-Infinity;
 if(spotlightFrame===null)spotlightFrame=requestAnimationFrame(drawSpotlight);
}

// ---- battle helpers ---------------------------------------------------------------
function stop(){if(frameId!==null){cancelAnimationFrame(frameId);frameId=null;}}
function routeMenu(){
 // Resume through the same tab's verified session without putting a card code in a URL.
 sessionStorage.setItem('rpgReturnToAdventureModeSelect','1');
 location.replace('adventure.html');
}
function updateBars(){
 $('playerFill').style.width=`${playerHP*10}%`;$('playerHpText').textContent=`${playerHP}/10`;
 $('bossFill').style.width=`${bossHP/3*100}%`;$('bossHpText').textContent=`${bossHP}/3`;
 $('mistakesText').textContent=String(misses);$('scoreText').textContent=String(score);
}
function updateProgress(){$('progressText').textContent=`${stepCount} / ${(samples[stage]||[]).length} words cleared`;}
function flashDamage(){const f=$('damageFlash');f.classList.remove('show');void f.offsetWidth;f.classList.add('show');setTimeout(()=>f.classList.remove('show'),320);}
function setInput({enabled=true,value='',readOnly=false}={}){
 const el=input();el.disabled=!enabled;el.readOnly=readOnly;el.value=value;
 if(enabled)setTimeout(()=>el.focus({preventScroll:true}),30);
}
// Same markup as a real Normal Mode word.
function spawnWord(record,{falling=false}={}){
 stop();const lane=$('wordLane');lane.replaceChildren();
 const word=document.createElement('div');word.className='word';word.id='trainingWord';
 word.innerHTML=`<div class="prompt">${escapeHtml(record.prompt)}</div><div class="right"><span class="tag"></span><span class="answer muted">${escapeHtml(record.answer)}</span></div>`;
 word.style.setProperty('--y','18px');
 lane.appendChild(word);
 if(!falling)return word;
 startMs=performance.now();
 const travel=stage===3?16000:13000;
 word.classList.add('training-fall');
 let landed=false,distance=0,measuredAt=-1;
 function tick(ts){
  if(busy||!word.isConnected){frameId=null;return;}
  if(measuredAt!==resizeVersion){
   measuredAt=resizeVersion;
   distance=Math.max(10,lane.clientHeight-__uiBox(word).height-20);
  }
  const y=18+Math.min(1,(ts-startMs)/travel)*Math.max(0,distance-18);
  word.style.setProperty('--y',`${y}px`);
  if(!landed&&ts-startMs>=travel){
   landed=true;word.classList.add('landed');
   // Real rule: a landed word piles up at the bottom (no damage until OVERFLOW).
   log('It is at the bottom. You can still type it!');
  }
  frameId=landed?null:requestAnimationFrame(tick);
 }
 frameId=requestAnimationFrame(tick);
 return word;
}
function clearWord(){stop();$('wordLane').replaceChildren();}

// ---- lessons ----------------------------------------------------------------------
function lesson(i){
 if(i<5&&window.RPG_SCHOOL&&!window.RPG_SCHOOL.allow('lesson')){
  stop();window.RPG_SCHOOL.waitLesson().then(()=>lesson(i));return;
 }
 stop();stage=i;stepCount=0;busy=false;phase='';setArrows([]);
 bossHP=3;
 $('retryTutorialSave').hidden=true;$('overflowBadge').classList.remove('show');
 $('stepCounter').textContent=`LESSON ${String(shownNo[i]||i).padStart(2,'0')} / ${String(TOTAL).padStart(2,'0')}`;
 $('stageName').textContent=`Lesson ${shownNo[i]||i}`;
 $('lessonTitle').textContent=titles[i]||'';
 log('');status('');clearWord();updateBars();updateProgress();
 if(i>=5){
  // The tutorial continues on the real Mode Select.
  routeMenu();return;
 }
 ({1:lesson1,3:fallingLesson,4:fallingLesson})[i]();
}
// Pip (the tutorial bot) introduces itself before Lesson 1, using the real boss speech bubble.
function pipSays(text){const b=$('bossBubble');b.textContent=text;b.classList.remove('show');void b.offsetWidth;b.classList.add('show');}
function pipQuiet(){const b=$('bossBubble');b.classList.remove('show');b.textContent='';}
function lesson1(){
 setInput({enabled:false});phase='pip';
 $('progressText').hidden=true;
 pipSays('Hello! My name is Pip.');
 coach({title:'Pip',focus:['#bossWrap'],formula:'👋',text:'Hello! My name is Pip.',
  next:()=>{
   pipSays('Let me help you!');
   coach({title:'Pip',focus:['#bossWrap'],formula:'🤝',text:'Let me help you!',next:()=>{pipQuiet();$('progressText').hidden=false;lesson1Word();}});
  }});
}
function lesson1Word(){
 spawnWord(samples[1][0]);setInput({enabled:false});
 phase='l1-answer';
 coach({title:'Type a word',focus:['#trainingWord .answer'],arrows:[{sel:'#trainingWord .answer',dir:'up'}],
  formula:'りんご → apple ⌨️',text:'Type the ENGLISH word.',
  next:()=>{
   phase='l1-type';setInput({enabled:true});
   coach({focus:['.inputBar','#trainingWord'],arrows:[{sel:'.inputBar',dir:'left'}],formula:'⌨️ apple',text:'Type: apple'});
  }});
}
function fallingLesson(){
 phase='falling';
 const isBoss=stage===4;
 coach({title:titles[stage],arrows:isBoss?[{sel:'#storyBossHpRow',dir:'down'},{sel:'.inputBar',dir:'left'}]:[{sel:'.inputBar',dir:'left'}],focus:isBoss?['#trainingWord','.inputBar','.wordLane','#bossWrap','#storyStatusPanel']:['#trainingWord','.inputBar','.wordLane'],
  formula:isBoss?'✓ → 💥 BOSS':'⬇️ ⌨️ ⏎',text:isBoss?'Each word hits the boss!':'Type the falling words.'});
 nextFallingWord();
}
function nextFallingWord(){
 const record=samples[stage]?.[stepCount];if(!record){void advance();return;}
 spawnWord(record,{falling:true});setInput({enabled:true});updateProgress();
}
// Only the lesson checkpoint is repeatable. Each save writes a fixed step
// and the server already accepts a previously confirmed step as a no-op.
async function waitForLesson(job,ms){
 let timer;
 try{return await Promise.race([job,new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('Check Wi-Fi and try again.')),ms);
 })]);}finally{clearTimeout(timer);}
}
async function advance(){
 if(busy)return;
 busy=true;stop();input().disabled=true;
 const finished=stage,save=saveStepAfter[finished];
 $('retryTutorialSave').hidden=true;
 if(!save){status('');log('Lesson complete!');await new Promise(r=>setTimeout(r,700));busy=false;lesson(finished===1?3:finished+1);return;}
 status('Saving lesson progress…');
 try{
  if(!replay){
   const result=await waitForLesson(cloud.call('/api/tutorial/progress',{card_code:code,step:save}),13000);
   if(!result?.ok)throw Error('Save unavailable.');
  }
  status('');log('Lesson complete!');
  await new Promise(r=>setTimeout(r,700));
  busy=false;lesson(finished===1?3:finished+1); // v148.86 no Lesson 2 any more
 }catch(e){
  busy=false;
  log('Lesson cleared!');
  status('Check Wi-Fi, then tap RETRY SAVING.');
  $('retryTutorialSave').hidden=false;
  $('retryTutorialSave').focus({preventScroll:true});
 }
}
$('retryTutorialSave').addEventListener('click',()=>{if(!busy&&!$('retryTutorialSave').hidden)void advance();});

// Lesson 1: the Enter key appears once "apple" is typed.
input().addEventListener('input',()=>{
 if(stage!==1)return;
 const ok=input().value.trim().toLowerCase()==='apple';
 if(phase==='l1-type'&&ok){phase='l1-enter';coach({focus:['.inputBar','#trainingWord'],arrows:[{sel:'#enterKey .tutorial-keycap',dir:'left'}],enter:true,formula:'⏎ ENTER',text:'Press ENTER!'});}
 else if(phase==='l1-enter'&&!ok){phase='l1-type';coach({focus:['.inputBar','#trainingWord'],arrows:[{sel:'.inputBar',dir:'left'}],formula:'⌨️ apple',text:'Type: apple'});}
});

$('answerForm').addEventListener('submit',e=>{
 e.preventDefault();if(busy)return;
 const value=input().value.trim().toLowerCase();
 const keycap=$('enterKey').querySelector('.tutorial-keycap');keycap.classList.add('is-pressed');
 if(stage===1){
  if(phase!=='l1-enter'||value!=='apple'){log('Type: apple');keycap.classList.remove('is-pressed');return;}
  stepCount=1;score+=100;updateBars();updateProgress();clearWord();input().value='';
  log('Correct!');coach({focus:[],formula:'✓ → ✨ +100',text:'Great!'});
  void advance();return;
 }
 // Lessons 3–4: falling words. Mistakes here are free (practice).
 const current=samples[stage]?.[stepCount];if(!current)return;
 if(value!==current.answer){misses++;updateBars();log('Try again!');input().select();return;}
 stop();stepCount++;score+=100;
 if(stage===4){
  bossHP=Math.max(0,3-stepCount);
  const boss=$('bossImg');boss.classList.remove('bossFlash');void boss.offsetWidth;boss.classList.add('bossFlash');
 }
 updateBars();updateProgress();log('Correct!');clearWord();input().value='';
 if(stepCount>=samples[stage].length)void advance();else nextFallingWord();
});
// Keep typing focused on the answer box, like the real battle.
document.addEventListener('pointerdown',e=>{if(stage<=4&&!busy&&!e.target.closest('button')&&!input().disabled)setTimeout(()=>input().focus({preventScroll:true}),0);});

function completed(){
 stop();stopSpotlight();$('tutorialFinishOverlay').classList.add('show');$('tutorialFinishOverlay').setAttribute('aria-hidden','false');
 $('stepCounter').textContent='COMPLETE';clearWord();input().disabled=true;
 $('finishBtn').onclick=routeMenu;$('finishBtn').focus({preventScroll:true});
}
function fillPlayer(){
 $('playerLabel').textContent=String(context.name||'Player').slice(0,16);
 const op=String(context.selected_character||'mc');
 if(/^[a-z][a-z0-9_]{0,39}$/.test(op))$('playerIcon').src=`assets/profile-icons/${op}.webp`;
}
async function start(){
 try{
  if(!code)throw Error('Scan your Adventure Card QR before starting the tutorial.');
  if(!cloud||!await waitForLesson(cloud.ready,14000))throw Error('Internet connection required.');
  const data=await waitForLesson(cloud.call('/api/tutorial/state',{card_code:code}),13000);
  if(!data?.ok)throw Error('Please retry loading your lesson.');
  fillPlayer();
  $('loading').hidden=true;$('tutorialApp').hidden=false;
  if(query.has('complete')&&data.complete){completed();return;}
  if(data.complete&&!replay){routeMenu();return;}
  // Lessons 1–4 done: continue on the real Mode Select (it resumes Recruitment too).
  if(!replay&&data.step>=4){routeMenu();return;}
  const first=replay?1:lessonForStep(Number(data.step)||1);
  // First time only: "WELCOME, <name>" → "TUTORIAL" title cards, then the battle.
  const introKey='rpgTutorialIntro:'+String(context.public_id||'');
  let seen=false;try{seen=sessionStorage.getItem(introKey)==='1';}catch(_){}
  if(window.RPG_SCHOOL)await window.RPG_SCHOOL.waitLesson();
  lesson(first);   // set up underneath so the intro fades straight into Lesson 1
  if(first===1&&!seen&&window.RPG_TUTORIAL_INTRO){
   try{sessionStorage.setItem(introKey,'1');}catch(_){}
   // The coach is rendered behind the intro. Don't let Tab/Enter advance it early.
   const app=$('tutorialApp');
   app.inert=true;
   try{await window.RPG_TUTORIAL_INTRO.play(context.name);}
   catch(error){console.warn('Tutorial intro skipped',error);}
   finally{app.inert=false;$('coachNext').focus({preventScroll:true});}
  }
 }catch(e){
  const loading=$('loading');
  $('tutorialApp').hidden=true;stop();stopSpotlight();loading.hidden=false;
  loading.style.alignContent='center';loading.style.gap='16px';
  loading.textContent=String(e?.message||e);
  const retry=document.createElement('button');
  retry.type='button';retry.className='tutorial-coach-btn';retry.textContent=code?'RETRY':'SIGN IN';
  retry.onclick=()=>code?location.reload():location.replace('adventure.html');
  loading.append(retry);retry.focus({preventScroll:true});
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted&&!replay)location.reload();});
void start();
