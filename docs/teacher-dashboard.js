/* Teacher Dashboard (v148.8): one page for the everyday class jobs.
 * Students table (grade, card, coins, shards, progress) with a side panel to manage one
 * student, a setup check, and links to the content editors.
 * Writes follow the same paths and Firestore rules as the older single-purpose pages:
 * grades via /api/cards/set-class, coins with a guildCoinGrants receipt, shards on the
 * per-rarity fields, card actions via cloud-api.js.
 */
await import('./online-spark.js?v=224');
import {currentTeacher,teacherSignOut,createCards,disableCard,enableCard,clearCard,rotateCard,renameCard,cleanName,formatCode,errorMessage} from './cloud-api.js?v=170';
import {getApp} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';
import {getFirestore,onSnapshot,doc,collection,getDocsFromServer,getDocFromServer,runTransaction,serverTimestamp,writeBatch,query,where,deleteField,orderBy,limit} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';

import {combineProgress,readClears} from './conquest-progress.mjs?v=223';

const $=id=>document.getElementById(id),db=getFirestore(getApp());
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n||0).toLocaleString('en-US');
const GRADES={'1':'1年生','2':'2年生','3':'3年生','1b':'1B','2b':'2B','3b':'3B','t':'先生'}; // v158.5 't' = teacher account
const SHARD_FIELDS={4:'shards',5:'shards5',6:'shards6'};
let teacher=null,students=[],openId=null,busy=false;
const picked=new Set(); // v148.45 students ticked for printing

function toast(text,bad=false){const t=$('toast');t.textContent=text;t.className='td-toast'+(bad?' bad':'');t.hidden=false;clearTimeout(t._t);t._t=setTimeout(()=>{t.hidden=true;},bad?6000:3200);}
function dmsg(text,bad=false){$('dMsg').textContent=text;$('dMsg').className='td-msg'+(bad?' bad':text?' good':'');}
const count=v=>Math.max(0,Math.trunc(Number(v)||0));

// ---------- data ----------
function studentRow(code,cardData,p){
 const c={code,...cardData},r=p?.recruitment||{};
 const grade=String(c.grade??p?.grade??'')||'';
 return {id:c.publicId,code:c.code,name:c.username||'',grade,registered:!!c.username,disabled:!!c.disabled||!!p?.disabled,hasPlayer:!!p,
   waiting:!c.username&&!!p,was:String(p?.nameReset?.was||''), // v161 name reset: the game asks the student for a new name
   coins:count(r.coins),s4:count(r.shards),s5:count(r.shards5),s6:count(r.shards6),operators:Object.keys(r.owned||{}).length,
   xp:count(p?.adventure?.xp),best:count(p?.adventure?.best_normal),normalClear:!!p?.adventure?.normal_clear,
   conquest:[...combineProgress(p?.story,[]).completed,...readClears(p?.adventure?.clears)],clearsSaved:!!p?.adventure?.clears, // v223
   passSeason:count(p?.pass?.season),passTier:count(p?.pass?.tier),passPP:count(p?.pass?.pp),tutorialDone:!p||p.tutorial?.version>=1||p.tutorial?.step===5,tutorialStep:p?.tutorial?.step||1,bypass:p?.staffBypass===true,
   // v222 real play: the last correct word (any mode but Ranked), and the finished games of the Battle Pass record
   playedAt:count(p?.adventure?.played),passDay:String(p?.pass?.day||''),dayRuns:count(p?.pass?.dayRuns),dayWords:count(p?.pass?.dayWords),week:String(p?.pass?.week||''),weekRuns:count(p?.pass?.weekRuns),weekWords:count(p?.pass?.weekWords),weekDays:count(p?.pass?.weekDays),battles:String(p?.adventure?.battles||''),draw:String(r.lastDrawId||(Object.keys(r.owned||{}).length?'before':''))}; // v226 draw: the newest pull, so nothing is read when there is no new one
}
// ---------- v222 who is really playing (no extra Firebase reads: all of it is in the class list) ----------
const jstDay=(ms=Date.now())=>new Date(ms+9*36e5).toISOString().slice(0,10),isDay=d=>/^\d{4}-\d\d-\d\d$/.test(d);
const daysAgo=day=>Math.round((Date.parse(jstDay())-Date.parse(day))/864e5);
const monday=()=>{const d=new Date(jstDay()+'T00:00:00Z');return new Date(d-((d.getUTCDay()+6)%7)*864e5).toISOString().slice(0,10);};
function lastPlay(s){const a=s.playedAt?jstDay(s.playedAt):'',b=isDay(s.passDay)?s.passDay:'',day=a>b?a:b;return {day,at:day&&day===a?s.playedAt:0};}
function dayText(day,at=0){if(!isDay(day))return '';const n=daysAgo(day),clock=at?' '+new Date(at).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}):'';
 return n<=0?'Today'+clock:n===1?'Yesterday'+clock:n<7?`${n} days ago`:new Date(day+'T00:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',...(day.slice(0,4)===jstDay().slice(0,4)?{}:{year:'numeric'})});}
const plural=(n,w)=>`${fmt(n)} ${w}${n===1?'':'s'}`;
const weekText=s=>s.week===monday()&&s.weekRuns?`This week: ${plural(s.weekRuns,'game')} · ${plural(s.weekWords,'word')} · ${plural(s.weekDays,'day')}`:lastPlay(s).day>=monday()?'This week: no finished game':'';
const playedWithin=(s,days)=>{const d=lastPlay(s).day;return !!d&&daysAgo(d)<days;};
const ACTIVITY={today:s=>playedWithin(s,1),week:s=>playedWithin(s,7),quiet:s=>s.registered&&!s.disabled&&!playedWithin(s,7),never:s=>s.registered&&!s.disabled&&!lastPlay(s).day};
let playedSort=0; // 0 by ID, 1 newest first, 2 oldest first
// v158.5 Firebase saver: the class list (about 2 reads per student), the setup check and the Ranked table are kept for a
// few minutes in this tab, so reopening the dashboard does not download them again. Refresh always reloads them.
const TD_KEY=k=>'rpgTd:'+(k==='ranked'?'ranked222':k==='students'?'students226':k==='health'?'health200':k);
function tdGet(k,ms){try{const v=JSON.parse(sessionStorage.getItem(TD_KEY(k))||'null');return v&&Date.now()-v.at>=0&&Date.now()-v.at<ms?v.v:null;}catch(_){return null;}}
function tdSet(k,v){try{sessionStorage.setItem(TD_KEY(k),JSON.stringify({at:Date.now(),v}));}catch(_){}}
const tdKeepStudents=()=>tdSet('students',students);
async function loadStudents(force=true){
 if(!force){const c=tdGet('students',5*60000);if(Array.isArray(c)){students=c;return;}}
 const [cards,players]=await Promise.all([getDocsFromServer(collection(db,'cloudCards')),getDocsFromServer(collection(db,'players'))]);
 const byId=new Map(players.docs.map(s=>[s.id,s.data()]));
 students=cards.docs.map(s=>({code:s.id,data:s.data()})).filter(({data:c})=>!c.deleted&&/^P\d{6,}$/.test(c.publicId||'')).map(({code,data})=>studentRow(code,data,byId.get(data.publicId)||null))
  .sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1)));
 tdKeepStudents();
}
// v158.3 Firebase saver: after a change to one student, re-read only that student's card and player (2 reads)
// instead of every card and every player in the class (about 2 reads per student).
async function reloadStudent(id){
 if(id==='__none__')return; // v158.5 already removed from the list (deleted)
 const s=students.find(x=>x.id===id);if(!s)return loadStudents();
 const [card,player]=await Promise.all([getDocFromServer(doc(db,'cloudCards',s.code)),getDocFromServer(doc(db,'players',id))]);
 if(!card.exists()||card.data().deleted||card.data().publicId!==id)return loadStudents();
 const i=students.indexOf(s);students[i]=studentRow(s.code,card.data(),player.exists()?player.data():null);tdKeepStudents();
}
function statusOf(s){return s.disabled?'disabled':s.registered?'active':s.waiting?'rename':'blank';}
const shownName=s=>s.name||(s.waiting?'(new name pending)':'(no name yet)');

// ---------- students table ----------
function render(){
 const term=$('search').value.trim().toLowerCase(),gf=$('gradeFilter').value,sf=$('statusFilter').value,af=ACTIVITY[$('activityFilter').value];
 const codeTerm=term.toUpperCase().replace(/[^A-Z0-9]/g,'');
 const list=students.filter(s=>(!term||`${s.id} ${s.name} ${s.was}`.toLowerCase().includes(term)||(codeTerm.length>=4&&s.code.includes(codeTerm)))&&
  (!gf||(gf==='none'?!s.grade&&s.registered:gf==='b'?s.grade.endsWith('b'):s.grade===gf))&&(!sf||statusOf(s)===sf)&&(!af||af(s)));
 if(playedSort){const key=s=>{const p=lastPlay(s);return p.day?p.at||Date.parse(p.day)-9*36e5:0;};list.sort((a,b)=>(playedSort===1?key(b)-key(a):key(a)-key(b))||Number(a.id.slice(1))-Number(b.id.slice(1)));}
 $('playedSort').textContent='Last played '+['↕','↓','↑'][playedSort];$('playedSort').closest('th').setAttribute('aria-sort',['none','descending','ascending'][playedSort]);
 const playing=students.filter(s=>statusOf(s)==='active').length,blank=students.filter(s=>statusOf(s)==='blank').length,noGrade=students.filter(s=>!s.grade&&!s.disabled&&s.registered).length,renaming=students.filter(s=>statusOf(s)==='rename').length;
 $('summary').innerHTML=`${students.length} cards · <b>${playing}</b> registered · <a href="#" data-activity="today"><b>${students.filter(ACTIVITY.today).length}</b> played today</a> · <a href="#" data-activity="week"><b>${students.filter(ACTIVITY.week).length}</b> in the last 7 days</a>`+(renaming?` · <a href="#" data-filter="rename">${renaming} new name pending</a>`:'')+(blank?` · <a href="#" data-filter="blank">${blank} not registered yet</a>`:'')+(noGrade?` · <a href="#" data-filter="none" class="warn">${noGrade} need a grade</a>`:'');
 $('rows').innerHTML=list.map(s=>{
  const st=statusOf(s);
  const card=st==='disabled'?'<span class="td-pill off">Disabled</span>':st==='blank'?'<span class="td-pill wait">Not registered</span>':st==='rename'?'<span class="td-pill wait" title="The game asks the student for a new name on Mode Select">New name pending</span>':'<span class="td-pill ok" title="The student has registered this card and can play">Active</span>',
   play=lastPlay(s),when=!s.registered&&!s.hasPlayer?'<span class="td-sub">—</span>':play.day?`<b class="td-played${daysAgo(play.day)<=0?' now':daysAgo(play.day)>=7?' old':''}">${esc(dayText(play.day,play.at))}</b><small class="td-played-week">${esc(weekText(s))}</small>`:'<span class="td-sub">Not yet</span>';
  const progress=!s.hasPlayer?'<span class="td-sub">—</span>':!s.tutorialDone?`<span class="td-sub">Tutorial step ${s.tutorialStep}/5</span>`:
   `${s.normalClear?'<span class="td-tag">Normal ✓</span>':'<span class="td-sub">Normal not cleared</span>'}${adventureTag(s)}`;
  return `<tr data-id="${esc(s.id)}" class="${st}${picked.has(s.id)?' is-picked':''}">
   <td class="td-pick"><input type="checkbox" data-pick="${esc(s.id)}" ${picked.has(s.id)?'checked':''} ${s.disabled?'disabled':''} aria-label="Select ${esc(s.name||s.id)}"></td>
   <td><button type="button" class="td-name" data-open="${esc(s.id)}"><b>${esc(shownName(s))}</b>${s.bypass?' <span class="td-tag-bypass" title="Teacher access: can play modes marked COMING SOON">TEACHER</span>':''}<small>${esc(s.id)}</small></button></td>
   <td><select class="td-grade${s.grade||!s.registered?'':' missing'}" data-grade="${esc(s.id)}" aria-label="Grade for ${esc(s.name||s.id)}" ${s.disabled?'disabled':''}><option value="">— choose —</option>${Object.entries(GRADES).map(([v,l])=>`<option value="${v}" ${s.grade===v?'selected':''}>${l}</option>`).join('')}</select></td>
   <td>${card}${$('showCodes').checked?`<code class="td-code-cell">${esc(formatCode(s.code))}</code>`:''}</td><td class="num">${s.hasPlayer?fmt(s.coins):'—'}</td>
   <td class="num">${s.hasPlayer?`${s.s4} · ${s.s5} · ${s.s6}`:'—'}</td><td>${progress}</td><td>${when}</td>
   <td><button type="button" class="td-btn small" data-open="${esc(s.id)}">Manage</button></td></tr>`;
 }).join('')||'<tr><td colspan="9" class="td-empty">No students match. Clear the search or filters.</td></tr>';
 shown=list;syncBulk();
}
// ---------- v148.45 print cards straight from the dashboard ----------
let shown=[];
function syncBulk(){
 for(const id of [...picked])if(!students.some(s=>s.id===id&&!s.disabled))picked.delete(id);
 $('bulk').hidden=!picked.size;$('bulkCount').textContent=`${picked.size} selected`;
 $('bulkPrint').textContent=`🖨 Print ${picked.size} card${picked.size===1?'':'s'}`;$('bulkDelete').textContent=`Delete ${picked.size}`;
 const pickable=shown.filter(s=>!s.disabled);
 $('pickAll').checked=!!pickable.length&&pickable.every(s=>picked.has(s.id));
 $('pickAll').indeterminate=!$('pickAll').checked&&pickable.some(s=>picked.has(s.id));
}
try{const a=localStorage.getItem('rpgCardAccent');if(a&&$('cardAccent').querySelector(`option[value="${a}"]`))$('cardAccent').value=a;$('cardInk').checked=localStorage.getItem('rpgCardInk')==='light';}catch(_){}
$('cardAccent').addEventListener('change',()=>{try{localStorage.setItem('rpgCardAccent',$('cardAccent').value);}catch(_){}});
$('cardInk').addEventListener('change',()=>{try{localStorage.setItem('rpgCardInk',$('cardInk').checked?'light':'dark');}catch(_){}});
async function printStudents(list){
 if(!window.RPG_CARD_PRINT)throw Error('Card printing did not load. Reload the page.');
 await window.RPG_CARD_PRINT.print(list.map(s=>({publicId:s.id,code:s.code,grade:s.grade})),{accent:$('cardAccent').value,ink:$('cardInk').checked?'light':'dark'});
}
const printSafely=list=>printStudents(list).catch(e=>toast(e.message||String(e),true));

// ---------- side panel ----------
// ---------- v223 Adventure stages really cleared ----------
// The old count came from a field the game stopped writing when Adventure moved to territories. The clears are in
// players/{id}/conquestProgress; the game now notes them on the player record too (adventure.clears). Students who have
// not played since then are read once (1 to 3 reads each) and remembered on this computer for a week.
const CLEARS_KEY='rpgTdClears223',CLEARS_MS=7*864e5;let clearsRead={},storyMap=null,clearsBusy=false;
try{clearsRead=JSON.parse(localStorage.getItem(CLEARS_KEY)||'{}')||{};}catch(_){}
function adventureOf(s){
 const ids=new Set([...s.conquest,...(clearsRead[s.id]?.ids||[])]);
 if(!storyMap)return {done:ids.size,total:0,parts:[]};
 const parts=storyMap.map(t=>({title:t.title,done:t.stages.filter(id=>ids.has(id)).length,total:t.stages.length}));
 return {done:parts.reduce((n,t)=>n+t.done,0),total:parts.reduce((n,t)=>n+t.total,0),parts};
}
const partsText=a=>a.parts.map(t=>`${t.title} ${t.done}/${t.total}${t.done===t.total?' ✓':''}`).join(' · ');
function adventureTag(s){const a=adventureOf(s);if(!a.total)return a.done?` <span class="td-tag">Adventure ${a.done} cleared</span>`:'';
 return a.done?` <span class="td-tag" title="${esc(partsText(a))}">Adventure ${a.done}/${a.total}</span>`:` <span class="td-sub">Adventure 0/${a.total}</span>`;}
function paintAdventure(s){const a=adventureOf(s),el=$('dAdventure');el.hidden=!s.hasPlayer||!a.total;
 el.textContent=el.hidden?'':`Adventure: ${partsText(a)}. Stages count once the squad clears the whole territory in one run.`;}
async function loadAdventure(){
 if(clearsBusy)return;clearsBusy=true;
 try{
  const {loadEffectiveStory}=await import('./story-content-cloud.js?v=170'),{manifest}=await loadEffectiveStory(),visible=window.RPG_CONQUEST?.visibility||(()=>'enabled');
  storyMap=(manifest.chapters||[]).filter(c=>visible(c)==='enabled').map(c=>({id:Number(c.id)||0,title:String(c.title||`Territory ${c.id}`),stages:(c.stages||[]).filter(x=>x.type!=='story-only').map(x=>String(x.id))})).filter(t=>t.stages.length).sort((a,b)=>a.id-b.id);
  render();
  const need=students.filter(s=>s.hasPlayer&&s.registered&&!s.clearsSaved&&!(Date.now()-clearsRead[s.id]?.at<CLEARS_MS));
  for(let i=0;i<need.length;i+=10){
   await Promise.all(need.slice(i,i+10).map(async s=>{const snap=await getDocsFromServer(collection(db,'players',s.id,'conquestProgress'));
    clearsRead[s.id]={at:Date.now(),ids:combineProgress({},snap.docs.map(d=>({id:d.id,stages:d.data().stages}))).completed};}));
   try{localStorage.setItem(CLEARS_KEY,JSON.stringify(clearsRead));}catch(_){}
  }
  if(need.length)render();
 }catch(e){console.warn('Adventure stages:',e);}
 finally{clearsBusy=false;const s=students.find(x=>x.id===openId);if(s&&!$('drawer').hidden)paintStats(s);}
}
// ---------- v223 Battle history: the last 30 battles, newest first (battle-log.js; already in the class list, no extra read) ----------
const HIST_FIRST=8;let histAll=false,histShow=''; // v226 '' all, 'battles' or 'pulls'
// v225 games from before the battle history: a territory clear (and a Normal game with Mint) left a coin receipt with its
// time, words and misses. Read once for each student who is opened, and remembered on this computer.
const EARLIER_KEY='rpgTdEarlier225',EARLIER_MS=7*864e5,EARLIER_MAX=300;let earlier={};const earlierBusy=new Set();
try{earlier=JSON.parse(localStorage.getItem(EARLIER_KEY)||'{}')||{};}catch(_){}
const receiptRow=r=>{const at=r?.createdAt?.toMillis?.()||0,mode={territory:'territory',story:'stage',normal:'normal'}[r?.mode];
 return at&&mode?{at,mode,detail:String(r.stageId||'').slice(0,8),result:'W',words:count(r.correct),misses:count(r.incorrect),sec:0}:null;};
function battlesOf(s){
 const own=window.RPG_BATTLE_LOG?.parse(s.battles)||[],from=own.length?own[0].at:Infinity;
 // The receipt of a recorded battle is written after it began, so nothing appears twice.
 return [...(earlier[s.id]?.rows||[]).filter(b=>b.at<from),...own].sort((a,b)=>b.at-a.at);
}
async function loadEarlier(s){
 if(earlierBusy.has(s.id)||!s.hasPlayer||Date.now()-earlier[s.id]?.at<EARLIER_MS)return;earlierBusy.add(s.id);
 try{
  const snap=await getDocsFromServer(query(collection(db,'guildClaims'),where('publicId','==',s.id),limit(EARLIER_MAX)));
  earlier[s.id]={at:Date.now(),rows:snap.docs.map(d=>receiptRow(d.data())).filter(Boolean).sort((a,b)=>b.at-a.at).slice(0,40)};
  try{localStorage.setItem(EARLIER_KEY,JSON.stringify(earlier));}catch(_){}
 }catch(e){console.warn('Earlier games:',e);}
 finally{earlierBusy.delete(s.id);if(openId===s.id&&!$('drawer').hidden)paintBattles(students.find(x=>x.id===s.id)||s);}
}
// v225 the class list can be five minutes old: opening a student reads that one player again (1 read, at most once a minute).
const freshAt=new Map();
async function freshStudent(id){
 const s=students.find(x=>x.id===id);if(!s?.hasPlayer||Date.now()-(freshAt.get(id)||0)<60000)return;freshAt.set(id,Date.now());
 try{
  const snap=await getDocFromServer(doc(db,'players',id)),i=students.findIndex(x=>x.id===id);if(i<0||!snap.exists())return;
  const old=students[i];students[i]=studentRow(old.code,{publicId:id,username:old.name,grade:old.grade,disabled:old.disabled},snap.data());
  render();if(openId===id&&!$('drawer').hidden){paintStats(students[i]);paintBattles(students[i]);}
 }catch(e){console.warn('Student not refreshed:',e);}
}
// v226 Pulls: every pull has always left a receipt (recruitmentDraws) with its time, cost and results. They are read when a student is
// opened: all of them the first time, then only the days since the last look, and nothing at all while there is no new pull.
const PULLS_KEY='rpgTdPulls226',PULLS_KEEP=150,PULLS_MAX=400;let pulls={};const pullsBusy=new Set(),pullsBad=new Set();
try{pulls=JSON.parse(localStorage.getItem(PULLS_KEY)||'{}')||{};}catch(_){}
// One pull = [time, mode, coins spent, results]; a result = rarity, operator, and + when it was new.
function pullRow(r){
 const at=r?.createdAt?.toMillis?.()||Date.parse(`${r?.dateJst}T00:00:00+09:00`)||0,got=(Array.isArray(r?.results)?r.results:[]).filter(x=>x?.id).map(x=>`${count(x.rarity)||4}${x.id}${x.duplicate?'':'+'}`);
 return at&&got.length?[at,String(r.mode||'paid'),count(r.spent),got.join(',')]:null;
}
function pullsOf(s){
 return (pulls[s.id]?.rows||[]).map(([at,mode,spent,got])=>({at,pull:mode,spent,got:String(got).split(',').map(x=>({r:+x[0],id:x.slice(1).replace(/\+$/,''),fresh:x.endsWith('+')}))}));
}
async function loadPulls(s){
 const old=pulls[s.id];if(pullsBusy.has(s.id)||!s.hasPlayer||!s.draw||old?.last===s.draw)return;pullsBusy.add(s.id);pullsBad.delete(s.id);
 try{
  const own=where('publicId','==',s.id),all=()=>getDocsFromServer(query(collection(db,'recruitmentDraws'),own,limit(PULLS_MAX))),days=[];
  if(old&&isDay(old.day)&&daysAgo(old.day)>=0&&daysAgo(old.day)<28)for(let t=Date.parse(old.day);t<=Date.parse(jstDay());t+=864e5)days.push(new Date(t).toISOString().slice(0,10));
  let snap=null;if(days.length)try{snap=await getDocsFromServer(query(collection(db,'recruitmentDraws'),own,where('dateJst','in',days)));}catch(e){console.warn('New pulls only:',e);}
  const kept=snap?old.rows:[];snap=snap||await all();
  const rows=new Map(kept.map(x=>[x[0]+x[3],x]));for(const d of snap.docs){const x=pullRow(d.data());if(x)rows.set(x[0]+x[3],x);}
  pulls[s.id]={last:s.draw,day:jstDay(),rows:[...rows.values()].sort((a,b)=>b[0]-a[0]).slice(0,PULLS_KEEP)};
  try{localStorage.setItem(PULLS_KEY,JSON.stringify(pulls));}catch(_){}
 }catch(e){pullsBad.add(s.id);console.warn('Pulls:',e);}
 finally{pullsBusy.delete(s.id);if(openId===s.id&&!$('drawer').hidden)paintBattles(students.find(x=>x.id===s.id)||s);}
}
const opName=id=>id==='mc'?'Main Character':window.RPG_GACHA_CATALOG?.characters?.find(c=>c.id===id)?.name||id.charAt(0).toUpperCase()+id.slice(1).replace(/_/g,' ');
function pullTitle(p){const n=p.got.length,name=n>1?`${n}-pull`:'Single pull';return p.spent?`${name} · ${fmt(p.spent)} coins`:`Free ${name.toLowerCase()}${{tutorial:' (tutorial)',beginner:' (beginner bonus)'}[p.pull]||''}`;}
// 6★ and 5★ by name. 4★ by name only when there are one or two.
function pullText(p){
 const one=x=>`${x.r}★ ${opName(x.id)} (${x.fresh?'new':'duplicate'})`,high=p.got.filter(x=>x.r>4).sort((a,b)=>b.r-a.r),low=p.got.filter(x=>x.r<5),fresh=low.filter(x=>x.fresh);
 return [...high.map(one),...(low.length>2?[`${low.length} × 4★${fresh.length?` (new: ${fresh.map(x=>opName(x.id)).join(', ')})`:''}`]:low.map(one))].join(', ');
}
const RESULT={W:['ok','Won'],L:['off','Lost'],Q:['wait','Left early'],S:['wait','School lock']};
function battleName(b){
 if(b.mode==='A'||b.mode==='stage')return `Adventure ${b.detail}`.trim();
 if(b.mode==='territory')return `Adventure · ${storyMap?.find(t=>String(t.id)===b.detail)?.title||`Territory ${b.detail}`} cleared`;
 if(b.mode==='normal')return 'Normal';
 if(b.mode==='N')return b.result==='W'?'Normal':`Normal · reached Stage ${b.detail||1}`;
 if(b.mode==='R'){const s=students.find(x=>x.id===b.detail);return b.detail==='bot'?'Ranked vs Training Ghost':s?`Ranked vs ${shownName(s)}`:b.detail?`Ranked vs ${b.detail}`:'Ranked';}
 return {P:'Practice',C:'Ranked speed check',T:'Ranked tutorial',L:`Request Live · Hype ${b.detail||0}`}[b.mode]||'Battle';
}
// 52 words · 2 misses · 96% correct · 16 words/min · 3:20
function battleText(b){
 const tries=b.words+b.misses,out=[plural(b.words,'word'),`${fmt(b.misses)} miss${b.misses===1?'':'es'}`];
 if(tries)out.push(`${Math.round(b.words/tries*100)}% correct`);
 if(b.mode.length===1){if(b.sec>=20&&b.words)out.push(`${Math.round(b.words/b.sec*60)} words/min`);out.push(mmss(b.sec));}
 return out.join(' · ');
}
const mmss=sec=>`${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;
function paintBattles(s){
 const fights=battlesOf(s),drawn=pullsOf(s),own=!!s.battles,list=[...(histShow==='pulls'?[]:fights),...(histShow==='battles'?[]:drawn)].sort((a,b)=>b.at-a.at),shown=histAll?list:list.slice(0,HIST_FIRST),days=new Map();
 for(const b of shown){const d=jstDay(b.at);days.has(d)||days.set(d,[]);days.get(d).push(b);}
 for(const b of $('dHistTabs').children)b.setAttribute('aria-pressed',b.dataset.hist===histShow);
 const first=own?window.RPG_BATTLE_LOG.parse(s.battles)[0]?.at:0,last=isDay(s.passDay)&&(!first||s.passDay<jstDay(first))&&s.dayRuns?` Last day with finished games before that: ${dayText(s.passDay).replace(/^[TY]/,x=>x.toLowerCase())}, ${plural(s.dayRuns,'game')} (${plural(s.dayWords,'word')}).`:'';
 const battleNote=(own?'The last 30 battles. A new one appears about a minute after it ends.':'No battle recorded yet. Every battle is listed from the first game on the new version.')+
  (fights.some(b=>b.sec===0&&b.mode.length>1)?' Older lines come from coin receipts: only wins that paid coins were kept.':'')+last;
 const pullNote=pullsBusy.has(s.id)?'Loading the pulls…':pullsBad.has(s.id)?'The pulls could not be loaded. Close and open the student to try again.':!s.draw&&!drawn.length?'No pulls yet.':drawn.length>=PULLS_KEEP?`The newest ${PULLS_KEEP} pulls.`:histShow==='pulls'?`All pulls: ${plural(drawn.reduce((n,p)=>n+p.got.length,0),'operator')}, ${fmt(drawn.reduce((n,p)=>n+p.spent,0))} coins.`:'';
 $('dBattlesNote').textContent=histShow==='pulls'?pullNote:histShow==='battles'?battleNote:[battleNote,pullNote].filter(Boolean).join(' ');
 $('dBattleRows').innerHTML=[...days].map(([d,rows])=>{
  const all=list.filter(b=>jstDay(b.at)===d),won=all.filter(b=>!b.got),words=won.reduce((n,b)=>n+b.words,0),got=all.reduce((n,b)=>n+(b.got?.length||0),0),name=daysAgo(d)<=1?dayText(d):new Date(d+'T00:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
  return `<h4 class="td-hist-day">${esc(name)}<span>${[won.length?`${plural(won.length,'battle')} · ${plural(words,'word')}`:'',got?plural(got,'pull'):''].filter(Boolean).join(' · ')}</span></h4><ul class="td-hist">${rows.map(b=>{
   const time=`<time>${new Date(b.at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</time>`;
   if(b.got){const top=Math.max(...b.got.map(x=>x.r));return `<li title="${esc(b.got.map(x=>`${x.r}★ ${opName(x.id)}`).join(', '))}">${time}<div><b>${esc(pullTitle(b))}</b><small>${esc(pullText(b))}</small></div><span class="td-pill r${top}">${top}★</span></li>`;}
   const r=RESULT[b.result];
   return `<li>${time}<div><b>${esc(battleName(b))}</b>${b.ops?`<small class="td-hist-team">${esc(b.ops.map(opName).join(', '))}</small>`:''}<small>${battleText(b)}</small></div>${r?`<span class="td-pill ${r[0]}">${r[1]}</span>`:''}</li>`;}).join('')}</ul>`;}).join('');
 $('dBattleMore').hidden=list.length<=HIST_FIRST;$('dBattleMore').textContent=histAll?'Show fewer':`Show ${list.length-HIST_FIRST} more`;
}
$('dHistTabs').addEventListener('click',e=>{const b=e.target.closest('[data-hist]'),s=students.find(x=>x.id===openId);if(!b||!s)return;histShow=b.dataset.hist;histAll=false;paintBattles(s);});
$('dBattleMore').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(!s)return;histAll=!histAll;paintBattles(s);});
function paintStats(s){
 const dp=lastPlay(s);$('dStats').innerHTML=[['Last played',dp.day?dayText(dp.day,dp.at):'Not yet'],['Finished today',s.passDay===jstDay()&&s.dayRuns?`${plural(s.dayRuns,'game')} · ${plural(s.dayWords,'word')}`:'Nothing'],['Finished this week',s.week===monday()&&s.weekRuns?`${plural(s.weekRuns,'game')} · ${plural(s.weekWords,'word')} · ${plural(s.weekDays,'day')}`:'Nothing'],['Coins',fmt(s.coins)],['Shards 4★/5★/6★',`${s.s4} / ${s.s5} / ${s.s6}`],['Operators',s.operators],['XP',fmt(s.xp)],['Best Normal score',fmt(s.best)],['Adventure stages',(a=>a.total?`${a.done} of ${a.total}`:a.done)(adventureOf(s))],['Battle Pass',s.passSeason?`S${s.passSeason} · tier ${s.passTier} (${fmt(s.passPP)} PP)`:'not started']]
  .map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
 paintAdventure(s);
}
function openDrawer(id){
 const s=students.find(x=>x.id===id);if(!s)return;const same=openId===id&&!$('drawer').hidden;openId=id;
 $('drawer').hidden=false;document.body.classList.add('td-drawer-open');
 $('dName').textContent=shownName(s);
 $('dSub').textContent=`${s.id} · ${s.grade?GRADES[s.grade]:'no grade'} · ${({active:'active',blank:'card not registered yet',rename:'new name pending',disabled:'card disabled'})[statusOf(s)]}`;
 paintStats(s);
 if(!same){histAll=false;histShow='';}$('dBattles').hidden=!s.registered&&!s.battles;paintBattles(s);void loadEarlier(s);void freshStudent(id).then(()=>loadPulls(students.find(x=>x.id===id)||s));
 $('dGrade').value=s.grade||'';$('dNameInput').value=s.name||'';$('dNameBox').hidden=!s.registered&&!s.waiting;$('dPrint').disabled=s.disabled;$('dRotate').disabled=s.disabled;
 $('dToggle').textContent=s.disabled?'Enable card':'Disable card';
 if(!same)codeShown=$('showCodes').checked;paintCode(s); // v162 stays revealed after an action on the same student
 $('dCardText').textContent=s.disabled?'This card is disabled: the student cannot sign in.':s.registered?`Registered as “${s.name}”.`:s.waiting?`Name reset${s.was?` (was “${s.was}”)`:''}: the game asks the student for a new name on Mode Select. Their Player ID shows on the leaderboards until then.`:'Not registered yet: the student types their name the first time they scan it.';
$('dProgress').href=`player-management.html?player=${encodeURIComponent(s.id)}`;
 for(const b of [$('dCoinGive'),$('dShardGive')])b.disabled=!s.hasPlayer;
 $('dClear').hidden=!s.registered;
 $('dBypass').checked=!!s.bypass;$('dBypass').disabled=!s.hasPlayer;
 dmsg(s.hasPlayer?'':'This card has not been used yet, so coins and shards can be given after the student registers.');
}
// v162 card code on screen (no printing): show the full code and its QR, copy the code or the sign-in link.
let codeShown=false;
const codeLink=s=>{const base=window.RPG_CARD_PRINT?.qrBase?.()||new URL('adventure.html',location.href).href;const u=new URL(base);u.searchParams.set('card',s.code);return u.toString();};
function paintCode(s){
 const show=codeShown;
 $('dCodeText').textContent=show?formatCode(s.code):`${formatCode(s.code).slice(0,4)}-••••-••••-••••`;
 $('dCodeShow').textContent=show?'Hide code':'Show code';
 const qr=$('dCodeQr');qr.hidden=!show;qr.innerHTML=show&&window.RPGQrSvg?window.RPGQrSvg(codeLink(s)):'';
}
async function copyText(text,what){
 try{await navigator.clipboard.writeText(text);}catch(_){const t=document.createElement('textarea');t.value=text;document.body.append(t);t.select();document.execCommand('copy');t.remove();}
 dmsg(`${what} copied.`);
}
function closeDrawer(){$('drawer').hidden=true;openId=null;document.body.classList.remove('td-drawer-open');}
async function act(job,ok,one=null){
 if(busy)return false;busy=true;document.body.classList.add('td-busy');dmsg('Saving…');
 try{const text=await job();await (one?reloadStudent(one):loadStudents());render();if(openId)openDrawer(openId);dmsg(text||ok);toast(text||ok);return true;}
 catch(e){const m=errorMessage(e);dmsg(m,true);toast(m,true);return false;}
 finally{busy=false;document.body.classList.remove('td-busy');}
}

// v158.5 teacher accounts (先生): only set here. Words = 1年生 + 2年生 + 3年生 combined; Ranked gains follow the Teacher RP setting.
function confirmTeacher(id){const s=students.find(x=>x.id===id);return confirm(`Make ${s?.name||id} a teacher account (先生)?\n\n• Shows 先生 instead of a grade.\n• Words: 1年生 + 2年生 + 3年生 combined.\n• Ranked gains follow Teacher RP gain (default 50%). Losses stay at full value.`);}
async function setGrade(id,grade){
 const r=await window.RPG_V66.call('/api/cards/set-class',{id:Number(id.slice(1)),class:grade||null});
 return r.unchanged?'Grade unchanged.':`Grade saved${grade?` (${GRADES[grade]})`:''}. Old ranking scores were cleared.`;
}
// ---------- v158.5 delete accounts (test cards) ----------
// Removes the card and everything saved for it: player, Adventure progress, Ranked entry, ghost, leaderboard scores,
// reward / pull / coin-grant records, and its line on the shared Ranked board. The Player ID is never reused.
async function deleteAccounts(list){
 let receiptsKept=0;
 const season=Number(rankedData?.season)||1;
 for(const s of list){
  const id=s.id,refs=[doc(db,'cloudCards',s.code),doc(db,'players',id),doc(db,'players',id,'seen','passIntro'),doc(db,'rankLadder',id),doc(db,'duelGhosts',id)];
  const many=async q=>{try{return (await getDocsFromServer(q)).docs.map(d=>d.ref);}catch(_){return [];}};
  refs.push(...await many(collection(db,'players',id,'conquestProgress')));
  refs.push(...await many(query(collection(db,'rankEntries'),where('public_id','==',id))));
  // reward and pull records (deletable once the v158.5 rules are published)
  const records=[doc(db,'kuroBoxes',id),...await many(query(collection(db,'guildClaims'),where('publicId','==',id))),...await many(query(collection(db,'passClaims'),where('publicId','==',id))),
   ...await many(query(collection(db,'recruitmentDraws'),where('publicId','==',id))),...await many(query(collection(db,'guildCoinGrants'),where('playerId','==',id)))];
  for(let i=0;i<records.length;i+=400){const b=writeBatch(db);records.slice(i,i+400).forEach(r=>b.delete(r));try{await b.commit();}catch(_){receiptsKept+=Math.min(400,records.length-i);}}
  // the card goes last, so a failure part-way leaves a card the teacher can delete again
  const main=refs.filter(r=>r.path!==`cloudCards/${s.code}`);
  for(let i=0;i<main.length;i+=400){const b=writeBatch(db);main.slice(i,i+400).forEach(r=>b.delete(r));await b.commit();}
  const b=writeBatch(db);b.delete(doc(db,'cloudCards',s.code));await b.commit();
 }
 // take them off the shared Ranked board straight away
 try{const ids=new Set(list.map(s=>s.id)),r=doc(db,'ladderSnapshots','s'+season),snap=await getDocFromServer(r);
  if(snap.exists()&&(snap.data().entries||[]).some(e=>ids.has(e.id))){const b=writeBatch(db);b.set(r,{season,entries:(snap.data().entries||[]).filter(e=>!ids.has(e.id)),builtAt:serverTimestamp()});await b.commit();}}catch(_){}
 for(const s of list){picked.delete(s.id);const i=students.findIndex(x=>x.id===s.id);if(i>=0)students.splice(i,1);}
 tdKeepStudents();
 const n=list.length;
 return `Deleted ${n} account${n===1?'':'s'}.`+(receiptsKept?` (${receiptsKept} old reward records stay until the newest Firebase rules are published; they are not shown anywhere.)`:'');
}
function confirmDelete(list){
 if(!list.length)return false;
 const names=list.slice(0,6).map(s=>`• ${s.name||'(no name)'} (${s.id})`).join('\n')+(list.length>6?`\n…and ${list.length-6} more`:'');
 const t=prompt(`Delete ${list.length} account${list.length===1?'':'s'} for good?\n\n${names}\n\nThe card stops working and its progress, coins, operators and Ranked results are removed. This cannot be undone.\n\nType DELETE to confirm.`);
 return String(t||'').trim().toUpperCase()==='DELETE';
}
async function giveCoins(id,amount,reason){
 if(!Number.isInteger(amount)||amount<1||amount>1000000)throw Error('Enter a whole number of coins between 1 and 1,000,000.');
 const receiptRef=doc(collection(db,'guildCoinGrants'));
 const after=await runTransaction(db,async tx=>{
  const playerRef=doc(db,'players',id);
  const existing=await tx.get(receiptRef);if(existing.exists())return existing.data().balanceAfter;
  const snap=await tx.get(playerRef);if(!snap.exists())throw Error('This student has not registered yet.');
  const p=snap.data();if(p.disabled)throw Error('This card is disabled.');
  const before=p.recruitment?.coins;if(!Number.isSafeInteger(before)||before<0)throw Error('This student has no coin wallet yet.');
  const next=before+amount;if(next>1000000000)throw Error('Balance would be too large.');
  tx.update(playerRef,{'recruitment.coins':next,'recruitment.lastTeacherGrantId':receiptRef.id,'recruitment.lastTeacherGrantAt':serverTimestamp()});
  tx.set(receiptRef,{playerId:id,playerName:String(p.username||'').slice(0,30),amount,balanceBefore:before,balanceAfter:next,reason:String(reason||'').trim().slice(0,100),teacherUid:teacher.uid,createdAt:serverTimestamp()});
  return next;
 });
 return `Gave ${fmt(amount)} coins. New balance: ${fmt(after)}.`;
}
async function giveShards(id,rarity,amount){
 const field=SHARD_FIELDS[rarity];if(!field)throw Error('Choose a shard type.');
 if(!Number.isInteger(amount)||amount<1||amount>1000)throw Error('Enter 1–1,000 shards.');
 const after=await runTransaction(db,async tx=>{
  const ref=doc(db,'players',id),snap=await tx.get(ref);if(!snap.exists()||snap.data().disabled)throw Error('Student not found or card disabled.');
  const old=Number(snap.data().recruitment?.[field]??0);if(!Number.isSafeInteger(old)||old<0||old+amount>100000000)throw Error('Shard balance out of range.');
  tx.update(ref,{[`recruitment.${field}`]:old+amount,'recruitment.lastShardGrant':{amount,rarity,teacher:true,at:serverTimestamp()}});
  return old+amount;
 });
 return `Gave ${amount} ${rarity}★ shard${amount===1?'':'s'}. They now have ${after}.`;
}

// ---------- setup check ----------
function paintHealth(h){
 const items=[...h.items];
 $('metaWords').textContent=h.metaWords;$('metaStory').textContent=h.metaStory;$('metaBanner').textContent=h.metaBanner;
 const noGrade=students.filter(s=>!s.grade&&!s.disabled&&s.registered).length;
 if(noGrade)items.push({warn:true,text:`${noGrade} student${noGrade===1?' has':'s have'} no grade (they get the 1年生 list)`,filter:'none',link:'Show them'});
 $('health').innerHTML=HEALTH_HTML(items);
}
async function health(force=true){
 if(!force){const c=tdGet('health',10*60000);if(c){paintHealth(c);return;}}
 const items=[];
 const read=async(c,id)=>{try{const s=await getDocFromServer(doc(db,c,id));return s.exists()?s.data():null;}catch{return undefined;}};
 const pools=await Promise.all(['1','2','3','b','all'].map(p=>read('vocabPools',p)));
 const missing=['1年生','2年生','3年生','B group','All Grades'].filter((_,i)=>!pools[i]);
 const words=pools.map(p=>Array.isArray(p?.words)?p.words.filter(w=>w.active!==false).length:0);
 items.push(missing.length?{bad:true,text:`Word lists missing: ${missing.join(', ')}`,href:'setup-spark.html',link:'Run Firebase setup'}:{text:`Word lists ready (${words.slice(0,3).join(' / ')} words for grades 1–3)`});
 const thin=words.slice(0,4).some((n,i)=>pools[i]&&n<20);
 if(!missing.length&&thin)items.push({warn:true,text:'A word list has fewer than 20 active words',href:'vocabulary-admin.html',link:'Open word lists'});
 const metaWords=missing.length?'Some lists missing':`${words[0]} · ${words[1]} · ${words[2]} · B ${words[3]} · All ${words[4]} active words`;
 // v148.49: are the newest Firestore rules published? (rulesInfo/<mark> is readable only under them)
 let rules='unknown';
 try{await getDocFromServer(doc(db,'rulesInfo','v213'));rules='current';}catch(e){if(/permission|insufficient/i.test(String(e?.code||'')+String(e?.message||'')))rules='old';}
 items.unshift(rules==='current'?{text:'Firebase rules up to date (v213)'}:rules==='old'?{bad:true,text:'Publish FIRESTORE_RULES_V213_COMPLETE.txt in Firestore → Rules (3× Guild Coins in the hard-mode territories).'}:{warn:true,text:'Could not check the Firebase rules (offline?)'});
 const config=await read('systemConfig','current');
 items.push(config?{text:'Game settings ready'}:{bad:true,text:'Game settings not set up',href:'setup-spark.html',link:'Run Firebase setup'});
 const story=await read('storyContent','published');
 items.push(story?{text:'Adventure published'}:{warn:true,text:'Adventure uses the built-in stages (nothing published yet)',href:'story-editor.html',link:'Open Adventure Editor'});
 const metaStory=story?'Published':'Built-in stages (not published)';
 const banner=await read('recruitmentConfig','banners');
 const featured=banner?.banners?.[0]?.featured_character_id;
 const metaBanner=featured?`Featured: ${featured.charAt(0).toUpperCase()+featured.slice(1)}`:'Using default banner';
 const h={items,metaWords,metaStory,metaBanner};tdSet('health',h);paintHealth(h);
}
const HEALTH_HTML=items=>items.map(i=>`<span class="td-chip ${i.bad?'bad':i.warn?'warn':'ok'}">${i.bad?'✕':i.warn?'!':'✓'} ${esc(i.text)}${i.link?` ${i.href?`<a href="${i.href}">${esc(i.link)} ›</a>`:`<a href="#" data-filter="${i.filter}">${esc(i.link)} ›</a>`}`:''}</span>`).join('');

// ---------- events ----------
for(const id of ['search','gradeFilter','statusFilter','activityFilter'])$(id).addEventListener('input',render);
$('playedSort').addEventListener('click',()=>{playedSort=(playedSort+1)%3;render();});
$('summary').addEventListener('click',e=>{const a=e.target.closest('[data-activity]');if(!a)return;e.preventDefault();$('activityFilter').value=$('activityFilter').value===a.dataset.activity?'':a.dataset.activity;render();});
$('refresh').addEventListener('click',()=>void act(async()=>{await health(true);void rankedLoad(true);void loadAdventure();return 'Refreshed.';},'Refreshed.'));
document.addEventListener('click',e=>{
 const f=e.target.closest('[data-filter]');
 if(f){e.preventDefault();const v=f.dataset.filter;if(v==='none'){$('gradeFilter').value='none';$('statusFilter').value='';}else{$('statusFilter').value=v;$('gradeFilter').value='';}render();$('studentsTitle').scrollIntoView({behavior:'smooth'});}
 const o=e.target.closest('[data-open]');if(o)openDrawer(o.dataset.open);
});
$('rows').addEventListener('change',e=>{const p=e.target.closest('[data-pick]');if(p){p.checked?picked.add(p.dataset.pick):picked.delete(p.dataset.pick);p.closest('tr').classList.toggle('is-picked',p.checked);syncBulk();return;}});
$('pickAll').addEventListener('change',e=>{for(const s of shown)if(!s.disabled)e.target.checked?picked.add(s.id):picked.delete(s.id);render();});
$('bulkNone').addEventListener('click',()=>{picked.clear();render();});
$('bulkPrint').addEventListener('click',()=>void printSafely(students.filter(s=>picked.has(s.id))));
$('rows').addEventListener('change',e=>{const s=e.target.closest('[data-grade]');if(!s)return;const id=s.dataset.grade,v=s.value;if(v==='t'&&!confirmTeacher(id)){render();return;}void act(()=>setGrade(id,v),undefined,id);});
$('dClose').addEventListener('click',closeDrawer);
$('dCodeShow').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(!s)return;codeShown=!codeShown;paintCode(s);});
$('dCodeCopy').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(s)void copyText(formatCode(s.code),`Card code for ${s.name||s.id}`);});
$('dCodeLink').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(s)void copyText(codeLink(s),`Sign-in link for ${s.name||s.id}`);});
$('showCodes').addEventListener('change',()=>{render();const s=students.find(x=>x.id===openId);if(s){codeShown=$('showCodes').checked;paintCode(s);}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('drawer').hidden)closeDrawer();});
$('dGradeSave').addEventListener('click',()=>{const v=$('dGrade').value,id=openId;if(v==='t'&&!confirmTeacher(id))return;void act(()=>setGrade(id,v),undefined,id);});
$('dCoinQuick').addEventListener('click',e=>{const b=e.target.closest('[data-coins]');if(b)$('dCoins').value=b.dataset.coins;});
$('dCoinGive').addEventListener('click',()=>{const n=Number($('dCoins').value),s=students.find(x=>x.id===openId);
 if(!confirm(`Give ${fmt(n)} Guild Coins to ${s?.name||openId}?`))return;const id=openId;void act(async()=>{const t=await giveCoins(id,n,$('dCoinNote').value);$('dCoins').value='';$('dCoinNote').value='';return t;},undefined,id);});
$('dShardGive').addEventListener('click',()=>{const n=Number($('dShards').value),r=Number($('dShardType').value),s=students.find(x=>x.id===openId);
 if(!confirm(`Give ${n} ${r}★ shards to ${s?.name||openId}?`))return;const id=openId;void act(async()=>{const t=await giveShards(id,r,n);$('dShards').value='';return t;},undefined,id);});
$('dToggle').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(!s)return;
 if(!s.disabled&&!confirm(`Disable ${s.name||s.id}'s card? They will not be able to sign in until you enable it again.`))return;
 void act(async()=>{if(s.disabled){await enableCard(s.code);return 'Card enabled.';}await disableCard(s.code);return 'Card disabled.';},undefined,s.id);});
$('dClear').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(!s||!confirm(`Reset ${s.name||s.id}'s name?\n\nTheir game asks them to type a new name on Mode Select (within about 5 minutes; never during a battle). No card scan is needed and their progress stays. Until then their Player ID (${s.id}) shows on the leaderboards.`))return;
 void act(async()=>{const r=await clearCard(s.code);return r?.waiting?'Name reset. The game asks the student for a new name.':'Name cleared. The student types a name the next time the card is scanned.';},undefined,s.id);});
$('dRename').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(!s)return;const n=cleanName($('dNameInput').value);
 if(!n){dmsg('Type a name (1–20 characters).',true);return;}if(n===s.name){dmsg('That is already their name.');return;}
 const twin=students.find(x=>x.id!==s.id&&!x.disabled&&x.name.toLowerCase()===n.toLowerCase());
 if(twin&&!confirm(`${twin.id} is already called “${twin.name}”. Use this name anyway?`))return;
 void act(async()=>{await renameCard(s.code,n);return `Name saved: ${n}.`;},undefined,s.id);});
$('dNameInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('dRename').click();}});
$('dPrint').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(s)void printSafely([s]);});
$('dDelete').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(!s||!confirmDelete([s]))return;
 void act(async()=>{const t=await deleteAccounts([s]);closeDrawer();return t;},undefined,'__none__');});
$('bulkDelete').addEventListener('click',()=>{const list=students.filter(s=>picked.has(s.id));if(!confirmDelete(list))return;
 void act(async()=>deleteAccounts(list),undefined,'__none__');});
$('dRotate').addEventListener('click',()=>{const s=students.find(x=>x.id===openId);if(!s||!confirm(`Lost card? This makes a new QR code for ${s.name||s.id} and prints it. The old card stops working. Their progress stays.`))return;
 void act(async()=>{await rotateCard(s.code);return 'New card made. The old card no longer works.';}).then(ok=>{const fresh=ok&&students.find(x=>x.id===s.id);if(fresh)void printSafely([fresh]);});});
$('newCards').addEventListener('submit',e=>{e.preventDefault();const n=Number($('newCount').value);if(!confirm(`Create ${n} new blank cards?`))return;
 const before=new Set(students.map(s=>s.id));
 void act(async()=>{await createCards(n);$('statusFilter').value='blank';$('gradeFilter').value='';$('search').value='';return `${n} new cards created and selected. Press “Print ${n} cards”.`;})
  .then(ok=>{if(!ok)return;const fresh=students.filter(s=>!before.has(s.id));if(!fresh.length)return;picked.clear();fresh.forEach(s=>picked.add(s.id));render();$('bulk').scrollIntoView({block:'nearest',behavior:'smooth'});});});
$('signOut').addEventListener('click',async()=>{await teacherSignOut();location.reload();});

// ---------- v148.64 Teacher access: this card ignores COMING SOON ----------
$('dBypass').addEventListener('change',()=>{
 const id=openId,on=$('dBypass').checked,s=students.find(x=>x.id===id);
 if(!id||!s?.hasPlayer){$('dBypass').checked=!on;return;}
 void act(async()=>{
  await runTransaction(db,async tx=>{const ref=doc(db,'players',id);const snap=await tx.get(ref);if(!snap.exists())throw Error('This student has not registered yet.');tx.update(ref,{staffBypass:on});});
  s.bypass=on;render();
  return on?`${s.name||id} now has teacher access: every mode is open on this card (next time it opens the game).`:`${s.name||id} is back to normal access.`;
 },undefined,id);
});

// ---------- v148.63 Game modes: closed modes show COMING SOON in the game ----------
// Stored in systemConfig/current.features (missing = open). The student game reads it with the
// bootstrap it already does, so this costs no extra reads per student.
const FEATURES=['normal','practice','adventure','ranked'];
const featureBoxes=()=>[...document.querySelectorAll('#modesGrid input[data-feature]')];
function paintFeatures(f){
 for(const box of featureBoxes()){const on=f[box.dataset.feature]!==false;box.checked=on;box.closest('.td-mode').querySelector('[data-state]').textContent=on?'OPEN':'COMING SOON';}
 const closed=FEATURES.filter(k=>f[k]===false).length;
 $('modesInfo').textContent=closed?`${FEATURES.length-closed} open · ${closed} show “COMING SOON”. Students see changes the next time they open the game.`:'All modes are open. Switch one off to show “COMING SOON” on its button.';
}
async function featuresLoad(){
 try{const s=await getDocFromServer(doc(db,'systemConfig','current'));paintFeatures(s.exists()?s.data().features||{}:{});featureBoxes().forEach(b=>b.disabled=!s.exists());if(!s.exists())$('modesStatus').textContent='Run Firebase setup first.';}
 catch(e){$('modesStatus').textContent=errorMessage(e);}
}
async function featureSave(key,on){
 const st=$('modesStatus');featureBoxes().forEach(b=>b.disabled=true);st.textContent='Saving…';
 if(key==='normal'&&!on)st.textContent='Saving… (note: new students start their tutorial in Normal Mode)';
 try{
  const ref=doc(db,'systemConfig','current');let next={};
  await runTransaction(db,async tx=>{
   const cur=await tx.get(ref);if(!cur.exists())throw Error('Run Firebase setup first.');
   const old=cur.data(),features=Object.fromEntries(FEATURES.map(k=>[k,(old.features||{})[k]!==false]));
   features[key]=!!on;next=features;
   const rev=Number(old.revision)||1,patch={features,revision:rev+1,updatedAt:serverTimestamp()};
   // Older setups keep ranked revisions in "revision": pin them so this switch never voids a ranked run.
   if(!old.modeRevisions)patch.modeRevisions={normal:rev,challenge:rev,shared:rev};
   tx.update(ref,patch);
  });
  paintFeatures(next);
  st.textContent=`${({normal:'Normal Mode',practice:'Practice',adventure:'Adventure',ranked:'All Grades Challenge'})[key]} is now ${on?'OPEN':'COMING SOON'}. Students see it the next time they open the game.${key==='normal'&&!on?' New students start their tutorial in Normal Mode, so keep it open while anyone is new.':''}`;
 }catch(e){st.textContent=errorMessage(e);await featuresLoad();}
 finally{featureBoxes().forEach(b=>b.disabled=false);}
}
$('modesGrid').addEventListener('change',e=>{const box=e.target.closest('input[data-feature]');if(box)void featureSave(box.dataset.feature,box.checked);});

// ---------- v191 Season 2 ----------
// Starting it is one way: Ranked full reset (everyone at 1,000), a new Battle Pass season, Season 2 5★ in
// Recruitment. A Season 2 6★ joins Recruitment when it is featured (Recruitment banner) or switched on here,
// and stays in the pool after the banner moves on. Stored in systemConfig/current.season2 (bootstrap = no extra reads).
let seasonBusy=false;
function paintSeason(r){
 $('seasonInfo').textContent='Season 1 is active. This version cannot start Season 2. When you want to release it, upload the full game first.';
 $('seasonStart').hidden=true;
 $('seasonGrid').replaceChildren();
 $('seasonStatus').textContent='';
}
async function seasonLoad(){
 try{paintSeason(await window.RPG_V66.call('/api/season/admin',{action:'load'}));}
 catch(e){$('seasonInfo').textContent=errorMessage(e);}
}
$('seasonConfirm').addEventListener('input',e=>{$('seasonStartBtn').disabled=seasonBusy||e.target.value.trim().toUpperCase().replace(/\s+/g,' ')!=='SEASON 2';});
$('seasonStartForm').addEventListener('submit',async e=>{
 e.preventDefault();if(seasonBusy||$('seasonConfirm').value.trim().toUpperCase().replace(/\s+/g,' ')!=='SEASON 2')return;
 seasonBusy=true;$('seasonStartBtn').disabled=true;$('seasonStatus').textContent='Starting Season 2…';
 try{const r=await window.RPG_V66.call('/api/season/admin',{action:'start',confirm:'SEASON 2'});seasonBusy=false;paintSeason(r);
  $('seasonStatus').textContent=`Season 2 started: ${(r.done||[]).join(' · ')} · Season 2 5★ added to Recruitment.`;
  void rankedLoad(false);void passDisplayLoad();}
 catch(e){$('seasonStatus').textContent=errorMessage(e);await seasonLoad();}
 finally{seasonBusy=false;$('seasonConfirm').value='';$('seasonStartBtn').disabled=true;}
});
$('seasonGrid').addEventListener('change',async e=>{
 const box=e.target.closest('input[data-season-op]');if(!box||seasonBusy)return;
 seasonBusy=true;$('seasonGrid').querySelectorAll('input').forEach(b=>b.disabled=true);$('seasonStatus').textContent='Saving…';
 try{const r=await window.RPG_V66.call('/api/season/admin',{action:'release',id:box.dataset.seasonOp,on:box.checked});seasonBusy=false;paintSeason(r);
  const o=(r.operators||[]).find(x=>x.id===box.dataset.seasonOp);$('seasonStatus').textContent=`${o?.name||'Operator'} is ${o?.released?'now in Recruitment':'no longer in Recruitment (students who own it keep it)'}.`;}
 catch(e){$('seasonStatus').textContent=errorMessage(e);seasonBusy=false;await seasonLoad();}
 finally{seasonBusy=false;}
});

// ---------- v148.18 Battle Pass "Time Left" display ----------
async function passDisplayLoad(){
 try{
  const r=await window.RPG_V66.call('/api/pass/admin',{action:'load'}),c=r.config||{};
  $('passShowLeft').checked=!!c.showTimeLeft;$('passEnds').value=c.endsAt||'';
  $('passInfo').textContent=`Season ${c.season} · exclusive 6★ at pass level ${c.limitedTier}${c.limitedId?` (${c.limitedId})`:' (not announced yet)'} · Time Left ${c.showTimeLeft?'shown':'hidden'}`;
 }catch(e){$('passInfo').textContent=errorMessage(e);}
}
$('passDisplay').addEventListener('submit',async e=>{
 e.preventDefault();const btn=$('passDisplaySave'),st=$('passDisplayStatus');
 const showTimeLeft=$('passShowLeft').checked,endsAt=$('passEnds').value||'';
 if(showTimeLeft&&!endsAt){st.textContent='Choose the day the season ends first.';$('passEnds').focus();return;}
 btn.disabled=true;st.textContent='Saving…';
 try{await window.RPG_V66.call('/api/pass/admin',{action:'display',showTimeLeft,endsAt});st.textContent='Saved. Students see it within a few minutes.';await passDisplayLoad();}
 catch(err){st.textContent=errorMessage(err);}finally{btn.disabled=false;}
});

// ---------- v148.35 Ranked results + reset ----------
let rankedData=null,rankedLoadId=0,gainSaving=false;
const gainLabel=value=>value==='normal'?'Normal (100%)':'Half (50%)';
function gainShow(value){
 const select=$('teacherGain'),valid=['normal','half'].includes(value);
 select.disabled=!valid||gainSaving;
 if(valid)select.value=value;
 $('teacherGainSave').disabled=true;
 $('teacherGainState').textContent=valid?'Active · '+gainLabel(value):'Refresh Ranked to load this setting.';
}
$('teacherGain').addEventListener('change',()=>{
 const changed=$('teacherGain').value!==rankedData?.teacherGain;
 $('teacherGainSave').disabled=!changed||gainSaving;
 $('teacherGainState').textContent=(changed?'Unsaved · active setting is ':'Active · ')+gainLabel(rankedData?.teacherGain);
});
$('teacherGainSave').addEventListener('click',async()=>{
 const select=$('teacherGain'),gain=select.value,st=$('teacherGainState');
 if(gainSaving||select.disabled||!rankedData||gain===rankedData.teacherGain)return;
 gainSaving=true;select.disabled=true;$('teacherGainSave').disabled=true;st.textContent='Saving…';
 try{
  const result=await window.RPG_V66.call('/api/ranked/admin',{action:'teacherGain',gain});
  if(!result?.ok||result.teacherGain!==gain)throw Error('Save was not confirmed.');
  rankedData={...rankedData,teacherGain:gain};tdSet('ranked',rankedData);
  gainSaving=false;gainShow(gain);st.textContent='Saved · '+gainLabel(gain);
 }catch(e){
  gainSaving=false;select.disabled=false;$('teacherGainSave').disabled=false;
  st.textContent='Save unconfirmed. Retry or refresh Ranked. '+errorMessage(e);
 }
});
// v148.71 ghost duels: rating board, wins–losses (the ladder's avg field stores wins)
const wlOf=e=>{const g=e.games||0,w=Math.min(g,e.wins??e.avg??0);return {w,l:g-w,pct:g?Math.round(w/g*100):0};};
// Older rows keep their lifetime W–L. Never infer an opponent type for them.
function splitRecord(row){
 const a=row.activity||{},num=n=>Math.max(0,Math.trunc(Number(n)||0));
 const pw=num(a.playerWins),tw=num(a.trainingWins),played=num(a.players),trained=num(a.training);
 return [pw,num(played-pw),tw,num(trained-tw),num(a.earned),num(a.lost),num(row.games-played-trained)];
}
const whenText=ms=>{if(!ms)return '—';const d=new Date(ms);return d.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' '+d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});};
async function rankedLoad(force=true){
 if(gainSaving)return;
 const request=++rankedLoadId;gainShow(null);
 const info=$('rankedInfo'),rows=$('rankedRows');info.textContent='Loading…';
 try{
  const cached=!force&&tdGet('ranked',5*60000);
  // v148.54: send each student's grade so older ladder entries get their grade for the board
  const grades=students.length?Object.fromEntries(students.filter(x=>x.registered).map(x=>[x.id,x.grade||null])):undefined;
  const data=cached?{...cached,...await window.RPG_V66.call('/api/ranked/admin',{action:'getTeacherGain'})}:await window.RPG_V66.call('/api/ranked/admin',{action:'list',grades});
  if(request!==rankedLoadId)return;
  rankedData=data;gainShow(data.teacherGain);if(!cached)tdSet('ranked',rankedData);seasonSet(rankedData.endsAt??null);capShow(rankedData.awayCap,rankedData.lean);
  const list=rankedData.entries||[],duels=list.reduce((a,e)=>a+(e.games||0),0);
  info.textContent=`Season ${rankedData.season} · ${list.length} player${list.length===1?'':'s'} · ${fmt(duels)} duel${duels===1?'':'s'}`+(rankedData.resetAt?` · reset ${whenText(rankedData.resetAt)}`:'');
  rows.innerHTML=list.length?list.map(e=>{const r=wlOf(e),[pw,pl,tw,tl,gain,loss]=splitRecord(e);return `<tr><td>${e.position??'—'}</td><td><strong>${esc(e.name||'Player')}</strong><br><small class="td-sub">${esc(e.id)}</small></td>
   <td>${fmt(e.rp)}</td><td>${fmt(r.w)}–${fmt(r.l)}</td><td>${fmt(e.games)}</td><td>${r.pct}%</td>
   <td class="num">${fmt(pw)}–${fmt(pl)}</td><td class="num">${fmt(tw)}–${fmt(tl)}</td>
   <td class="num">+${fmt(gain)} / −${fmt(loss)}</td><td>${fmt(e.best)}</td><td>${fmt(e.lastScore)}</td><td>${isDay(e.lastDuel)?`<b class="td-played${daysAgo(e.lastDuel)<=0?' now':''}">${esc(dayText(e.lastDuel))}</b>`:'—'}${e.updatedAt&&jstDay(e.updatedAt)>(e.lastDuel||'')?`<small class="td-played-week" title="A classmate dueled this student’s ghost, or the entry was edited. The student did not play.">rating changed ${whenText(e.updatedAt)}</small>`:''}</td></tr>`;}).join('')
   :'<tr><td colspan="12" class="td-empty">No duels this season yet.</td></tr>';
  $('rankedCsv').disabled=!list.length;
 }catch(e){if(request!==rankedLoadId)return;gainShow(null);info.textContent=errorMessage(e);rows.innerHTML=`<tr><td colspan="12" class="td-empty bad">${esc(errorMessage(e))}</td></tr>`;}
}
$('rankedRefresh').addEventListener('click',()=>void rankedLoad(true));
// ---------- v158.4 ghost defence cap ----------
const capText=n=>n<0?'Off: ghosts never change their owner\'s rating.':n>0?`Net change from ghost defense is limited to ±${n} RP per 20 minutes. Students below 1,000 RP lose up to 50% less on defense.`:'No limit on ghost points. Teacher RP gain still applies.';
function capShow(n,lean){const el=$('awayCap');if(!el)return;if(Number.isInteger(n)){if(![...el.options].some(o=>o.value===String(n)))el.add(new Option(`Up to ±${n} per board update`,String(n)));el.value=String(n);}
 $('awayCapState').textContent=lean===false?'Publish the newest Firebase rules first: until then ghosts do not change their owner\'s rating.':capText(Number(el.value));}
$('awayCapSave')?.addEventListener('click',async()=>{
 const n=Math.trunc(Number($('awayCap').value)),st=$('rankedStatus');
 if(!Number.isInteger(n)||n<-1||n>500){st.textContent='Choose a ghost-points setting.';$('awayCap').focus();return;}
 $('awayCapSave').disabled=true;st.textContent='Saving…';
 try{const r=await window.RPG_V66.call('/api/ranked/admin',{action:'cap',awayCap:n});capShow(r.awayCap,rankedData?.lean);if(rankedData){rankedData={...rankedData,awayCap:r.awayCap};tdSet('ranked',rankedData);}st.textContent='Saved. '+capText(n)+' Students get it within about 10 minutes.';}
 catch(e){st.textContent=/permission|insufficient|rules/i.test(String(e?.message||e))?'Could not save: publish the newest Firestore rules first (see the checklist at the top).':errorMessage(e);}
 finally{$('awayCapSave').disabled=false;}
});
// ---------- v148.84 season timer ----------
let seasonEndsAt=null,seasonClock=0;
const pad2=n=>String(n).padStart(2,'0');
const localInput=ms=>{const d=new Date(ms);return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;};
const longWhen=ms=>new Date(ms).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
function leftText(ms){const s=Math.max(0,Math.floor(ms/1000)),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);return d?`${d}d ${h}h ${m}m`:h?`${h}h ${m}m`:`${m}m ${s%60}s`;}
function seasonShow(){
 const el=$('seasonState'),season=rankedData?.season||1;
 if(!seasonEndsAt){el.textContent=`No timer: Season ${season} runs until you press Next Season.`;el.dataset.state='none';}
 else if(Date.now()>=seasonEndsAt){el.textContent=`Season ${season} ENDED ${longWhen(seasonEndsAt)}. Ranked is closed: set a later time to reopen it, or press Next Season.`;el.dataset.state='over';}
 else{el.textContent=`Season ${season} ends ${longWhen(seasonEndsAt)} · ${leftText(seasonEndsAt-Date.now())} left.`;el.dataset.state='running';}
 $('seasonEndNow').disabled=!!seasonEndsAt&&Date.now()>=seasonEndsAt;$('seasonEndClear').disabled=!seasonEndsAt;
}
function seasonSet(ms){
 seasonEndsAt=ms||null;if(seasonEndsAt)$('seasonEndAt').value=localInput(seasonEndsAt);
 seasonShow();clearInterval(seasonClock);seasonClock=setInterval(seasonShow,1000);
}
async function seasonSave(ms,what){
 const st=$('rankedStatus');st.textContent='Saving the season timer…';
 document.querySelectorAll('#seasonBox button').forEach(b=>b.disabled=true);
 try{const r=await window.RPG_V66.call('/api/ranked/admin',{action:'timer',endsAt:ms});seasonSet(r.endsAt??null);if(rankedData){rankedData={...rankedData,endsAt:r.endsAt??null};tdSet('ranked',rankedData);}
  st.textContent=what+' Students see it within about 3 minutes (FIND DUEL checks right away).';}
 catch(e){st.textContent=/permission|insufficient|rules/i.test(String(e?.message||e))?'Could not save: publish the newest Firestore rules first (see the checklist at the top).':errorMessage(e);}
 finally{document.querySelectorAll('#seasonBox button').forEach(b=>b.disabled=false);seasonShow();}
}
$('seasonEndSave').addEventListener('click',()=>{
 const v=$('seasonEndAt').value,ms=v?new Date(v).getTime():NaN;
 if(!Number.isFinite(ms)){$('rankedStatus').textContent='Pick a date and time first.';$('seasonEndAt').focus();return;}
 if(ms<=Date.now()&&!confirm(`That time has already passed, so Season ${rankedData?.season||1} will end right away and Ranked will close. Continue?`))return;
 void seasonSave(ms,`Season ${rankedData?.season||1} now ends ${longWhen(ms)}.`);
});
document.querySelectorAll('[data-season-add]').forEach(b=>b.addEventListener('click',()=>{
 const days=Number(b.dataset.seasonAdd),from=seasonEndsAt&&seasonEndsAt>Date.now()?seasonEndsAt:Date.now(),ms=from+days*86400000;
 void seasonSave(ms,`Season ${rankedData?.season||1} now ends ${longWhen(ms)}${seasonEndsAt&&seasonEndsAt<=Date.now()?' (Ranked is open again)':''}.`);
}));
$('seasonEndNow').addEventListener('click',()=>{
 if(!confirm(`End Season ${rankedData?.season||1} now?\n\nRanked closes right away: no new duels until you set a later time or press Next Season.`))return;
 void seasonSave(Date.now(),`Season ${rankedData?.season||1} has ended. Ranked is closed.`);
});
$('seasonEndClear').addEventListener('click',()=>{
 if(!confirm('Remove the season timer?\n\nThe season will run until you press Next Season (if it had ended, Ranked opens again).'))return;
 void seasonSave(null,'Timer removed: the season runs until you press Next Season.');
});
$('rankedCsv').addEventListener('click',()=>{
 const list=rankedData?.entries||[];if(!list.length)return;
 const q=v=>{
  let cell=String(v??'');
  if(typeof v==='string'&&/^\s*[=+@-]/.test(cell))cell="'"+cell;
  return '"'+cell.replace(/"/g,'""')+'"';
 };
 const lines=[['Position','Student','Player ID','Rating','Wins','Losses','Duels','Win %','Player wins','Player losses','Training wins','Training losses','Defense RP earned','Defense RP lost','Earlier unclassified duels','Best score','Last score','Last duel','Entry changed'].map(q).join(',')]
  .concat(list.map(e=>{const r=wlOf(e);return [e.position??'',e.name,e.id,e.rp,r.w,r.l,e.games,r.pct,...splitRecord(e),e.best,e.lastScore,e.lastDuel||'',e.updatedAt?new Date(e.updatedAt).toISOString():''].map(q).join(',');}));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv'}));
 a.download=`ranked-season-${rankedData.season}.csv`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);
});
$('rankedReset').addEventListener('click',async()=>{
 const st=$('rankedStatus'),btn=$('rankedReset'),n=rankedData?.entries?.length||0;
 const next=(rankedData?.season||1)+1;
 if(!confirm(`Start Season ${next}?\n\nSoft reset: each player's duel rating moves halfway back to 1000 (e.g. 1200 → 1100, 900 → 950) on their first duel of the new season, and wins–losses start again.\nSeason ${next-1}'s results stay in the CSV you can download now.\n\nBattle Pass, operators and coins are not affected.`))return;
 btn.disabled=true;st.textContent='Starting the next season…';
 try{const r=await window.RPG_V66.call('/api/ranked/admin',{action:'reset'});st.textContent=`Season ${r.season} has started (soft reset), with no timer yet: set one under Season timer. Students see it within a minute.`;await rankedLoad();}
 catch(e){st.textContent=errorMessage(e);}finally{btn.disabled=false;}
});
// Hard reset: for testing. Deletes every ranked result and goes back to Season 1.
$('rankedHard').addEventListener('click',async()=>{
 const st=$('rankedStatus'),btn=$('rankedHard');
 if(!confirm('HARD RESET Ranked (testing)?\n\nThis DELETES every ranked result and every saved ghost, for every season, and starts again at Season 1 with everyone at 1000 rating.\nIt cannot be undone.\n\nBattle Pass, operators and coins are not affected.'))return;
 if(prompt('Type RESET to confirm the hard reset.')?.trim().toUpperCase()!=='RESET'){st.textContent='Hard reset cancelled.';return;}
 btn.disabled=true;st.textContent='Deleting ranked results…';
 try{const r=await window.RPG_V66.call('/api/ranked/admin',{action:'hardReset'});st.textContent=`Hard reset done: ${r.deleted} result${r.deleted===1?'':'s'} deleted. Ranked is back to Season 1.`;await rankedLoad();}
 catch(e){st.textContent=errorMessage(e);}finally{btn.disabled=false;}
});

// Only a verified teacher can write cloudConfig. Read the latest revision
// in the transaction so edits to other dates/classes from another tab survive.
function schoolPanel(){
 const root=$('schoolPanel');
 if(!root)return;
 if(!window.RPG_SCHOOL_PANEL||!window.RPG_SCHOOL_POLICY||!window.RPG_SCHOOL_CLOCK){root.textContent='Reload to load school access.';return;}
 const school=doc(db,'cloudConfig','schoolAccess'),P=window.RPG_SCHOOL_POLICY;
 let anchor;
 const now=()=>anchor?Math.round(anchor.ms+performance.now()-anchor.at):Date.now();
 const sample=async()=>{anchor=await window.RPG_SCHOOL_CLOCK.sample(getAuth(getApp()).currentUser,getApp().options.projectId);};
 const access=doc(db,'schoolDelegates','current');
  window.RPG_SCHOOL_PANEL(root,{now,owner:teacher.email?.trim().toLowerCase(),
  watchAccess(next,error){
   return onSnapshot(access,{includeMetadataChanges:true},snap=>{
    if(snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;
    next(snap.data()||null);
   },error);
  },
  watch(next,error){
   let stop,closed=false,live=false;
   sample().then(()=>{
    if(closed)return;
    stop=onSnapshot(school,{includeMetadataChanges:true},snap=>{
     if(closed||snap.metadata.hasPendingWrites)return;
     if(snap.metadata.fromCache){if(live)error(Error('Reconnecting to the school schedule.'));return;}
     live=true;next(snap.data()||{});
    },error);
   }).catch(e=>{if(!closed)error(e);});
   return ()=>{closed=true;stop?.();};
  },
  async write(op){
   await sample();
   return runTransaction(db,async tx=>{
    const snap=await tx.get(school);
    const p=P.edit(P.validate(snap.data()||{}),op,now());
    if(op.type==='delegate'){
     if(op.permission)tx.set(access,P.delegation(op.permission));
     else tx.delete(access);
    }
    tx.set(school,{...p,updatedAt:serverTimestamp()});
    return p;
   });
  }
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sample().catch(()=>{});});
}
// ---------- start ----------
(async()=>{
 if(!await window.RPG_V66?.ready)return; // online-spark shows the sign-in screen
 teacher=await currentTeacher();
 if(teacher){
  schoolPanel();
  const root=$('kuronePanel');
  if(root&&window.KuroTeacher){
   let anchor;
   const now=()=>anchor?Math.round(anchor.ms+performance.now()-anchor.at):Date.now();
   const verifyTime=async()=>{anchor=await window.RPG_SCHOOL_CLOCK.sample(getAuth(getApp()).currentUser,getApp().options.projectId);};
   const store=window.KuroMail.teacherStore({db,doc,collection,getDocsFromServer,getDocFromServer,runTransaction,deleteField,query,where,orderBy,limit,now});
   window.KuroTeacher.mount(root,{store,students:()=>students,now,verifyTime,
    refresh:async()=>{await loadStudents(true);render();}});
  }
 }
 $('who').textContent=teacher?`Signed in as ${teacher.name||teacher.email}${teacher.name&&teacher.email?` · ${teacher.email}`:''}`:'Not signed in';
 void passDisplayLoad();void rankedLoad(false);void featuresLoad();void seasonLoad();
 try{await loadStudents(false);render();void loadAdventure();await health(false);} // v158.5 kept a few minutes in this tab (Refresh reloads)
 catch(e){$('rows').innerHTML=`<tr><td colspan="9" class="td-empty bad">${esc(errorMessage(e))}</td></tr>`;}
 // v169 the Normal Mode leaderboards are gone, so their snapshots are no longer refreshed here
 // (was 5 reads on every dashboard open and a rebuild of each board every 4 hours).
})();
