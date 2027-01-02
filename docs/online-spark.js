/* v86.11 Spark: Firestore data is authoritative; RTDB availability is NOT a login gate.
 * No Functions, Cloud Run, or offline queue.
 * Scores/XP are client-reported (not secure against a modified browser).
 * Never trust this bridge for paid or scarce rewards. */
import {ensureStudent,googleTeacher,currentTeacher} from './cloud-api.js?v=170';
import {combineProgress,validateDelta,planTerritorySave,progressResponse,validStageId,territoryOf,hasClear,packClears} from './conquest-progress.mjs?v=223';
import {modeRevision,balanceScopes} from './dashboard-revisions.mjs?v=147.0';
import {makePull,getJstDate} from './recruitment-core.mjs?v=148.6';
import {RANKED,applyDuel,quoteDuel,duelForm,trainingScale,rankedTotals,defenceEvents,activityAfter,trainingToday,softRP,standings as rankedStandings,outcome as rankedOutcome,dayCount,defend as ghostDefend,periodOf} from './ranked-core.mjs?v=178';
import {PASS,applyRun,current as passCurrent,missionProgress,beginnerReady,BEGINNER_XP,BEGINNER_LEVELS} from './battle-pass-core.mjs?v=1';
import {getApp} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';
import {getFirestore,onSnapshot,doc,collection,getDocFromServer,getDocsFromServer,query,where,orderBy,limit,startAfter,endAt,setDoc,updateDoc as fsUpdateDoc,serverTimestamp as fsServerTimestamp,runTransaction as fsRunTransaction,deleteDoc,writeBatch,Timestamp} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';
const db=getFirestore(getApp()),auth=getAuth(getApp());
const TEACHER_UID='1BsaIx7kcfUSRO3rhNbHsJPRHkw1'; // Change together with firestore.rules if necessary.
const $=id=>document.getElementById(id),ref=(c,id)=>doc(db,c,id),uid=()=>auth.currentUser?.uid;
// v158.5 't' = 先生 (teacher account): set only on the Teacher Dashboard; words = 1年生 + 2年生 + 3年生 combined.
const cardPattern=/^[A-HJ-NP-Z2-9]{16}$/;const grades=['1','2','3','1b','2b','3b','t'];const pools=['1','2','3','b','all'];
const cleanCode=c=>String(c||'').toUpperCase().replace(/[^A-Z2-9]/g,'');
const name=x=>String(x||'').trim().replace(/\s+/g,' ').slice(0,20);
const err=x=>{throw Error(x)};

 // v173. Retry only individual server reads, never a purchase, claim or rating transaction.
 // A small random delay keeps a classroom of reconnecting devices from retrying in lockstep.
 const studentReads=new Set(['cloudConfig','cardSessions','cloudCards','players','systemConfig','vocabPools','gameBalance','rankedConfig','passConfig','rankLadder','ladderSnapshots','duelGhosts','recruitmentBanners','rulesInfo']);
 function transportFailure(e){
  const code=String(e?.code||'').replace(/^(?:firestore|auth)\//,'');
  if(code)return /^(?:unavailable|deadline-exceeded|network-request-failed|network-error)$/.test(code);
  return /failed to fetch|network (?:request failed|error)|networkerror|connection (?:lost|timed out|interrupted)|client is offline|could not reach cloud firestore|internet unavailable/i.test(String(e?.message||e));
 }
 function netError(text='Connection timed out. Check Wi-Fi and try again.'){
  return Object.assign(Error(text),{code:'deadline-exceeded'});
 }
 function readWithDeadline(job,ms,signal){
  return new Promise((resolve,reject)=>{
   let done=false,timer;
   const finish=(fn,val)=>{
    if(done)return;
    done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);fn(val);
   };
   const abort=()=>finish(reject,new DOMException('Request cancelled.','AbortError'));
   Promise.resolve(job).then(v=>finish(resolve,v),e=>finish(reject,e));
   if(signal?.aborted){abort();return;}
   signal?.addEventListener('abort',abort,{once:true});
   timer=setTimeout(()=>finish(reject,netError()),ms);
  });
 }
 async function serverRead(c,id){
  const owner=uid(),epoch=connectionEpoch;
  const request=()=>getDocFromServer(ref(c,id));
  if(!studentReads.has(c))return request();
  let active=true;
  const retry=async()=>{
   try{return await request();}
   catch(e){
    if(!active||!transportFailure(e)||!navigator.onLine||document.hidden||epoch!==connectionEpoch||owner!==uid())throw e;
    await new Promise(resolve=>setTimeout(resolve,300+Math.floor(Math.random()*600)));
    if(!active||!navigator.onLine||epoch!==connectionEpoch||owner!==uid()||document.hidden)throw e;
    return request();
   }
  };
  try{
   const result=await readWithDeadline(retry(),9000);
   if(epoch!==connectionEpoch||owner!==uid())throw netError('Connection interrupted. Please try again.');
   return result;
  }finally{active=false;}
 }
 const read=async(c,id)=>{const snap=await serverRead(c,id);return snap.exists()?snap.data():null};
 // Prevent repeated clicks or a simultaneous pending/regular submit from committing a token twice.
 const submitting=new Map();
 function submitOnce(body){
  const token=body?.run_token;
  if(!token)return rankSubmit(body);
  const key=JSON.stringify([uid(),token]);
  if(submitting.has(key)){
   const previous=submitting.get(key);
   if(previous.card!==body.card_code||previous.mode!==body.mode)throw Error('Run does not match this card.');
   return previous.promise;
  }
  const active=rankSubmit(body).finally(()=>{if(submitting.get(key)?.promise===active)submitting.delete(key);});
  submitting.set(key,{promise:active,card:body.card_code,mode:body.mode});return active;
 }
const teacher=async()=>{const t=await currentTeacher();if(!t)err('Authorized teacher Google sign-in required.');if(t.uid!==TEACHER_UID)err('Teacher UID does not match configured Firestore rules.');return t;};
const poolOf=g=>g==='t'?'t':g?.endsWith('b')?'b':g;
const codeInfo=async(code)=>{code=cleanCode(code);if(!cardPattern.test(code))err('Enter a valid Adventure Card code.');const c=await read('cloudCards',code);if(!c||c.disabled||c.deleted)err('Card not registered or disabled.');if(!/^P\d{6,}$/.test(c.publicId||''))err('Card needs a valid player ID.');return {code,card:c};};
// One verified account snapshot (cardSessions -> cloudCards + players) is shared by
// read-only requests on the same page for a few seconds. Every request that writes
// (or depends on a just-written value) clears it first and afterwards, so writes and
// transactions always verify against fresh server data.
// v158.3 Firebase saver: 5 minutes (was 20 s). This Chromebook makes every change to its own player document and
// keeps the copy up to date after each save; every save still re-reads the player inside its own transaction.
const PLAYER_SNAPSHOT_MS=5*60*1000;
// v148.91 Firebase saver: Ranked start / result / ghost / pass claim and the Ranked lobby only need who you are
// (id, name, grade, icon), so they reuse a player copy up to 10 minutes old. Every save is still checked by its own
// transaction and by the rules; Adventure, coins and recruitment keep the 20-second copy.
const RANKED_COPY={maxAge:10*60*1000};
// v148.9 quota saver: "which card is this browser signed in as" (cardSessions + cloudCards)
// rarely changes, so it is verified once per 5 minutes per tab (kept across page changes
// in sessionStorage). The player document is still re-read after every write.
// Firestore rules re-check identity on every write, so this only saves reads.
// v158.3: kept 8 hours in localStorage (was 5 minutes per tab), so a new tab or the next class period does not
// re-check the card (cardSessions + cloudCards). Signing in with another card replaces it straight away.
const IDENTITY_MS=8*60*60*1000,IDENTITY_KEY='rpgSparkIdentity';
let playerSnapshot=null,identity=null;
// v158.5 the player copy also survives a page change in this tab (Mode Select -> Recruitment -> back) for the same
// 5 minutes, so the next page does not read the player again. Firestore Timestamps are revived as Timestamps.
const PLAYER_TAB_KEY='rpgSparkPlayer';
const reviveTs=v=>Array.isArray(v)?v.map(reviveTs):v&&typeof v==='object'?(Object.keys(v).length===2&&typeof v.seconds==='number'&&typeof v.nanoseconds==='number'?Timestamp.fromMillis(v.seconds*1000+Math.round(v.nanoseconds/1e6)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,reviveTs(x)]))):v;
function keepPlayerTab(entry){entry.promise.then(p=>{if(playerSnapshot!==entry||!p||p.player?.disabled)return;try{sessionStorage.setItem(PLAYER_TAB_KEY,JSON.stringify({uid:entry.uid,at:entry.at,session:p.session,card:p.card,id:p.id,player:p.player}));}catch(_){}}).catch(()=>{});}
function tabPlayer(owner,maxAge=PLAYER_SNAPSHOT_MS){try{const v=JSON.parse(sessionStorage.getItem(PLAYER_TAB_KEY)||'null');if(!v||v.uid!==owner||!(Date.now()-v.at>=0&&Date.now()-v.at<maxAge)||!v.id||!v.session)return null;
 return {uid:owner,at:v.at,promise:Promise.resolve({session:v.session,card:v.card,player:reviveTs(v.player),id:v.id,playerRef:ref('players',v.id)})};}catch(_){return null;}}
const forgetPlayer=()=>{playerSnapshot=null;try{sessionStorage.removeItem(PLAYER_TAB_KEY);}catch(_){}};
// v148.9 quota saver: after a successful save, apply the same changes to the cached
// player instead of downloading it again. Anything that cannot be reproduced exactly
// on the Chromebook (unknown special values, field-path argument forms) falls back to
// forgetting the copy, so the next request re-reads it as before.
const SERVER_TIMES=new WeakSet();
function serverTimestamp(){const v=fsServerTimestamp();try{SERVER_TIMES.add(v);}catch(_){}return v;}
const PLAYER_DOC=/^players\/[^/]+$/;
function localTime(){const ms=Date.now();return {seconds:Math.floor(ms/1000),nanoseconds:(ms%1000)*1e6,toMillis:()=>ms,toDate:()=>new Date(ms)};}
function plainValue(v){
 if(v===null||typeof v!=='object')return {ok:true,v};
 if(SERVER_TIMES.has(v))return {ok:true,v:localTime()};
 if(Array.isArray(v)){const out=[];for(const x of v){const r=plainValue(x);if(!r.ok)return r;out.push(r.v);}return {ok:true,v:out};}
 const proto=Object.getPrototypeOf(v);
 if(proto===Object.prototype||proto===null){const out={};for(const [k,x] of Object.entries(v)){const r=plainValue(x);if(!r.ok)return r;out[k]=r.v;}return {ok:true,v:out};}
 if(typeof v.toMillis==='function')return {ok:true,v}; // an existing Timestamp copied into the patch
 return {ok:false};
}
const clone=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(clone):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,typeof x?.toMillis==='function'?x:clone(x)]))):v;
function applyPlayerWrite(base,w){
 if(w.type==='delete')return null;
 const r=plainValue(w.data);if(!r.ok||!r.v||typeof r.v!=='object'||Array.isArray(r.v))return undefined;
 if(w.type==='set'&&!w.merge)return r.v;
 const next=clone(base||{});
 if(w.type==='set'){ // merge: deep-merge plain objects
  const merge=(t,s)=>{for(const [k,x] of Object.entries(s)){if(x&&typeof x==='object'&&!Array.isArray(x)&&typeof x.toMillis!=='function'&&t[k]&&typeof t[k]==='object'&&!Array.isArray(t[k]))merge(t[k],x);else t[k]=x;}};
  merge(next,r.v);return next;
 }
 for(const [path,x] of Object.entries(r.v)){ // update: dotted field paths replace that field
  const keys=path.split('.');let t=next;
  for(const k of keys.slice(0,-1)){if(!t[k]||typeof t[k]!=='object'||Array.isArray(t[k]))t[k]={};t=t[k];}
  t[keys[keys.length-1]]=x;
 }
 return next;
}
async function cachedPlayerFor(path){
 try{const s=playerSnapshot&&await playerSnapshot.promise;return s&&s.playerRef?.path===path?s:null;}catch(_){return null;}
}
async function rememberSavedPlayer(path,base,writes){
 const snap=await cachedPlayerFor(path);
 let data=base!==undefined?base:snap?snap.player:undefined;
 if(data===undefined){forgetPlayer();return;}
 for(const w of writes){data=applyPlayerWrite(data,w);if(data===undefined||data===null){forgetPlayer();return;}}
 if(data.disabled){forgetPlayer();return;}
 const owner=uid(),known=snap||(identity&&identity.uid===owner&&identity.session?.publicId===path.split('/')[1]?{session:identity.session,card:identity.card,id:identity.session.publicId,playerRef:ref('players',identity.session.publicId)}:null);
 if(!known){forgetPlayer();return;}
 playerSnapshot={uid:owner,at:Date.now(),promise:Promise.resolve({...known,player:data})};keepPlayerTab(playerSnapshot);
}
async function updateDoc(r,...args){
 const out=await fsUpdateDoc(r,...args);
 if(PLAYER_DOC.test(r?.path||''))await (args.length===1?rememberSavedPlayer(r.path,undefined,[{type:'update',data:args[0]}]):Promise.resolve(forgetPlayer()));
 return out;
}
async function runTransaction(database,fn,options){
 const reads=new Map(),writes=new Map();let untracked=false;
 const result=await fsRunTransaction(database,async tx=>{
  reads.clear();writes.clear();untracked=false; // a retried transaction starts over
  const track=(r,w)=>{if(PLAYER_DOC.test(r?.path||'')){if(!writes.has(r.path))writes.set(r.path,[]);writes.get(r.path).push(w);}};
  const wrapped={
   get:async r=>{const s=await tx.get(r);if(PLAYER_DOC.test(r?.path||''))reads.set(r.path,s.exists()?s.data():null);return s;},
   update:(r,...a)=>{if(a.length!==1&&PLAYER_DOC.test(r?.path||''))untracked=true;track(r,{type:'update',data:a[0]});tx.update(r,...a);return wrapped;},
   set:(r,d,o)=>{track(r,{type:'set',data:d,merge:!!o?.merge});tx.set(r,d,o);return wrapped;},
   delete:r=>{track(r,{type:'delete'});tx.delete(r);return wrapped;}
  };
  return fn(wrapped);
 },options);
 if(untracked)forgetPlayer();
 else for(const [path,list] of writes){const base=reads.has(path)?reads.get(path):undefined;await rememberSavedPlayer(path,base===null?undefined:base,list);}
 return result;
}
// v169 is this tab's player copy still for the card this Chromebook is signed in with? (another tab may have scanned a
// different card: the sign-in is shared by every tab through localStorage)
async function sameCardEverywhere(){
 const owner=uid();if(!owner)return false;
 if(!playerSnapshot){const t=tabPlayer(owner,RANKED_COPY.maxAge);if(t)playerSnapshot=t;}
 if(!playerSnapshot||playerSnapshot.uid!==owner)return false;
 let shared=null;try{shared=JSON.parse(localStorage.getItem(IDENTITY_KEY)||'null');}catch(_){}
 const mine=await playerSnapshot.promise.catch(()=>null);
 const same=!!(shared&&mine&&shared.uid===owner&&shared.session?.publicId===mine.id&&shared.session?.code===mine.session?.code);
 if(!same)identity=null; // the next check reads the shared sign-in again
 return same;
}
const forgetIdentity=()=>{identity=null;try{sessionStorage.removeItem(IDENTITY_KEY);localStorage.removeItem(IDENTITY_KEY);}catch(_){}};
const keepIdentity=v=>{identity=v;try{localStorage.setItem(IDENTITY_KEY,JSON.stringify(v));}catch(_){}};
function cachedIdentity(owner){
 if(!identity){try{const v=JSON.parse(localStorage.getItem(IDENTITY_KEY)||sessionStorage.getItem(IDENTITY_KEY)||'null');if(v)identity=v;}catch(_){}}
 return identity&&identity.uid===owner&&Date.now()-identity.at>=0&&Date.now()-identity.at<IDENTITY_MS?identity:null;
}
async function verifyPlayer(){
 const owner=uid();let known=cachedIdentity(owner),s,c;
 if(known){s=known.session;c=known.card;}
 else{
  s=await read('cardSessions',owner);
  if(!s||!s.code||!s.publicId)err('Scan your Adventure Card first.');
  c=await read('cloudCards',s.code);
 }
 if(!c||c.disabled||c.deleted||c.publicId!==s.publicId){forgetIdentity();err('Card session expired, disabled, or missing.');}
 const p=await read('players',s.publicId);
 if(!p||p.disabled){forgetIdentity();err('Card session expired, disabled, or missing.');}
 // v161 the teacher made a new card for this player (lost card) after this Chromebook last checked the card:
 // check the card again, so the old card stops working here too (it used to keep working for up to 8 hours).
 if(known&&p.cardChangedAt?.toMillis&&p.cardChangedAt.toMillis()>known.at){forgetIdentity();return verifyPlayer();}
 // v148.9: list this Chromebook on the player document so security rules can check
 // ownership without an extra billed lookup. Only written the first time (max 5 devices).
 const owners=Array.isArray(p.ownerUids)?p.ownerUids:[];
 if(!owners.includes(owner)&&(()=>{try{return sessionStorage.getItem('rpgOwnerLinkOff')!==owner;}catch(_){return true;}})()){const next=owners.filter(x=>x!==owner).concat(owner).slice(-5);
  try{await fsUpdateDoc(ref('players',s.publicId),{ownerUids:next});p.ownerUids=next;}catch(_){/* old rules: lookup still works */try{sessionStorage.setItem('rpgOwnerLinkOff',owner);}catch(__){}}}
 if(!known)keepIdentity({uid:owner,at:Date.now(),session:{code:s.code,publicId:s.publicId},card:c});
 return {session:s,card:c,player:p,id:s.publicId,playerRef:ref('players',s.publicId)};
}
let watchedCard='',stopWatchingCard=null;
function checkSchoolAccess(p){
 if(typeof window==='undefined'||!window.RPG_SCHOOL){
  if(typeof document!=='undefined'&&document.documentElement?.dataset?.school==='student')throw Error('School controls did not load. Reload to retry.');
  return;
 }
 const school=ref('cloudConfig','schoolAccess');
 const code=p.session?.code,owner=uid(),key=owner+'|'+p.id+'|'+code;
 if(watchedCard===key)return;
 stopWatchingCard?.();stopWatchingCard=null;watchedCard=key;
 const source={
  watch:(next,error)=>onSnapshot(school,{includeMetadataChanges:true},s=>next(s.data()||{},s.metadata.fromCache,s.metadata.hasPendingWrites),error),
  read:async()=>(await getDocFromServer(school)).data()||{},
  sample:()=>window.RPG_SCHOOL_CLOCK.sample(auth.currentUser,getApp().options.projectId)
 };
 // A class may have been changed since the last cached profile. Only the
 // live card can grant a class exception or the 先生 bypass.
 const setGrade=grade=>window.RPG_SCHOOL.start({id:p.id,grade},source);
 setGrade('');
 if(!code)return;
 // Another tab may have scanned a different Adventure Card. Local identity
 // changes can withdraw access, but only a fresh card snapshot can grant it.
 function switched(requireIdentity=false){
  if(owner!==uid())return true;
  try{
   const shared=JSON.parse(localStorage.getItem(IDENTITY_KEY)||'null');
   if(!shared)return requireIdentity;
   return shared.uid!==owner||shared.session?.code!==code||shared.session?.publicId!==p.id;
  }catch(_){return requireIdentity;}
 }
 function withdraw(){
  if(key!==watchedCard)return;
  watchedCard='';stopWatchingCard?.();stopWatchingCard=null;setGrade('');
 }
 function onIdentity(e){
  if((e.key===null||e.key===IDENTITY_KEY)&&switched(true))withdraw();
 }
 if(switched()){withdraw();return;}
 window.addEventListener?.('storage',onIdentity);
 const stop=onSnapshot(ref('cloudCards',code),{includeMetadataChanges:true},snap=>{
  if(key!==watchedCard)return;
  if(switched()){withdraw();return;}
  if(snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;
  const card=snap.data();
  setGrade(card&&card.publicId===p.id&&!card.disabled&&!card.deleted?String(card.grade||''):'');
 },withdraw);
 stopWatchingCard=()=>{window.removeEventListener?.('storage',onIdentity);stop();};
}
async function currentPlayer(body={},o={}){
 if(!uid())err('Firebase sign-in required.');
 const owner=uid();
 // v169 a request that accepts an older copy (Ranked, rewards, paid pulls: 10 minutes) can also take it from the
 // previous page of this tab (was: only up to 5 minutes)
 if(!playerSnapshot&&!(o.maxAge<PLAYER_SNAPSHOT_MS)){const t=tabPlayer(owner,Math.max(PLAYER_SNAPSHOT_MS,o.maxAge||0));if(t)playerSnapshot=t;} // v158.5
 if(!playerSnapshot||playerSnapshot.uid!==owner||Date.now()-playerSnapshot.at>(o.maxAge||PLAYER_SNAPSHOT_MS)){
  const entry={uid:owner,at:Date.now(),promise:verifyPlayer()};playerSnapshot=entry;keepPlayerTab(entry);
  entry.promise.catch(()=>{if(playerSnapshot===entry)playerSnapshot=null;});
 }
 let p=await playerSnapshot.promise;
 if(body.card_code&&cleanCode(body.card_code)!==p.session.code){
  // v148.49: this browser's sign-in was last linked to a different card (another tab, another
  // student on the same Chromebook, or a teacher testing several cards). Saves would then be
  // checked against the wrong player and blocked by the rules, so relink it to this page's card.
  const {code,card:c}=await codeInfo(body.card_code);
  if(!c.username)err('Adventure Card registration must be completed again.');
  await setDoc(ref('cardSessions',owner),{code,publicId:c.publicId,linkedAt:serverTimestamp()});forgetIdentity();
  const entry={uid:owner,at:Date.now(),promise:verifyPlayer()};playerSnapshot=entry;keepPlayerTab(entry);
  entry.promise.catch(()=>{if(playerSnapshot===entry)playerSnapshot=null;});
  p=await entry.promise;
  if(cleanCode(body.card_code)!==p.session.code)err('Adventure Card does not match your session.');
 }
 checkSchoolAccess(p);
 signalName(p);
 return p;
}
// v161 name reset: the teacher emptied the card's name (Reset name). The player keeps a stand-in name (its Player ID)
// until the student types a new one; the game then asks on Mode Select, without a card scan.
const needsName=p=>!!p?.player&&((!!p.card&&!p.card.username)||(typeof p.player.nameReset?.hold==='string'&&p.player.nameReset.hold===p.player.username));
function signalName(p){
 if(typeof window==='undefined')return;
 const need=needsName(p);if(need===!!window.RPG_NAME_RESET_PENDING)return;
 window.RPG_NAME_RESET_PENDING=need?{hold:String(p.player.username||''),was:String(p.player.nameReset?.was||'')}:null;
 try{window.dispatchEvent(new CustomEvent('rpg-name-reset',{detail:{need}}));}catch(_){}
}
const shownName=p=>needsName(p)?String(p.player.username||p.card?.username||''):String(p.card?.username||'');
const defaultPlayer=(card)=>({publicId:card.publicId,username:card.username,character:'mc',grade:card.grade||null,rankIconId:'icon01',rankIconUpdatedAt:0,disabled:false,
 adventure:{xp:0,best_normal:0,normal_clear:false,achievements:[]},
 cosmetics:{nickname:card.username,motto:'',theme:'signal',background:'default',featured:'mc',showcase:['mc','']},
 story:{completed:[],best_stars:{}},tutorial:{version:0,step:1,updatedAt:null},recruitment:{coins:0,permits:0,pity_six:0,owned:{},recent:[],shards:0,auras:{}},tournament:{count:0,history:[],trophies:{gold:0,silver:0,bronze:0}}});
// Remembered browser sign-in: Firebase Auth already persists its anonymous UID.
// Only a server-verified cardSessions document can restore the linked card.
// Do not save the bearer code to localStorage or trust local identity as login proof.
async function resumeCard(){
 await ensureStudent();
 const p=await currentPlayer(),n=shownName(p);
 if(!n)err('Adventure Card registration must be completed again.');
 return {ok:true,public_id:p.id,name:n,grade:p.card.grade||null,
  card_code:p.session.code,online:true,cloud:true,remembered:true,...(needsName(p)?{name_reset:true}:{})};
}
async function openCard(b){
 await ensureStudent();
 // v158.3 Firebase saver: this Chromebook already checked this card (within 8 hours): no card read, no session
 // read and no session write. The player document is read once and shared with the next requests.
 const wanted=cleanCode(b.card_code),known=cachedIdentity(uid());
 if(known&&known.session?.code===wanted&&known.card?.username&&!known.card.disabled&&known.card.publicId===known.session.publicId&&!name(b.name)){
  try{const p=await currentPlayer();if(!p.player.disabled){const c=known.card;
   if(needsName(p))return {ok:true,public_id:c.publicId,name:shownName(p),name_reset:true,grade:c.grade||null,card_code:wanted,online:true,cloud:true}; // v161
   if(p.player.username!==c.username){try{await fsUpdateDoc(p.playerRef,{username:c.username,'cosmetics.nickname':c.username});forgetPlayer();}catch(_){}}
   return {ok:true,public_id:c.publicId,name:c.username,grade:c.grade||null,card_code:wanted,online:true,cloud:true};}}
  catch(_){/* fall through to the full check */}
  forgetIdentity();forgetPlayer();
 }
 const {code,card:c}=await codeInfo(b.card_code),n=name(b.name);
 if(!c.username){
  if(!n){if(b.probe===true)return {ok:true,registration_required:true,assigned_grade:c.grade||null};err('Enter your name to register this card.');}
  const selectedGrade=String(b.grade||'');
  if(!c.grade&&!['1','2','3'].includes(selectedGrade))err('Choose Grade 1, 2, or 3 when creating your name.');
  // Claim a blank card once. A teacher-preassigned class (including B groups) takes priority.
  const grade=c.grade||selectedGrade;
  if(!grades.includes(grade))err('Invalid grade on Adventure Card; ask your teacher to correct it.');
  const update={username:n};
  if(!c.grade)update.grade=selectedGrade;
  await updateDoc(ref('cloudCards',code),update);
  c.username=n;c.grade=grade;
 }
 // The QR code is a bearer credential. Auth UID sessions can be re-established on another Chromebook.
 let prevId=cachedIdentity(uid())?.session?.publicId,prevSession=null;
 if(!prevId&&(()=>{try{return !!localStorage.getItem('rpgRememberedCard');}catch(_){return false;}})()){try{prevSession=await read('cardSessions',uid());prevId=prevSession?.publicId;}catch(_){}}
 if(prevId&&prevId!==c.publicId){try{const prev=await read('players',prevId);const list=Array.isArray(prev?.ownerUids)?prev.ownerUids:[];
  if(list.includes(uid()))await fsUpdateDoc(ref('players',prevId),{ownerUids:list.filter(x=>x!==uid())});}catch(_){}}
 // v158.3: the session already points at this card (read just above): no write needed.
 if(!(prevSession&&prevSession.code===code&&prevSession.publicId===c.publicId))await setDoc(ref('cardSessions',uid()),{code,publicId:c.publicId,linkedAt:serverTimestamp()});
 forgetIdentity();forgetPlayer();
 // v148.88 we just read the card and wrote the session: remember them (saves 2 reads in the next check)
 keepIdentity({uid:uid(),at:Date.now(),session:{code,publicId:c.publicId},card:c});
 // v158.3 the player read is shared with the next requests (it was read twice: here and in the first check)
 let existing,shared=false;
 try{const p=await currentPlayer();existing=p.player;shared=true;}catch(_){existing=undefined;}
 if(existing===undefined)existing=await read('players',c.publicId);
 if(!existing){
  try{await setDoc(ref('players',c.publicId),defaultPlayer(c));forgetPlayer();}
  catch(e){if(!await read('players',c.publicId))throw e;}
 }else if(existing.username!==c.username){
  // v148.45: the card has a new name (the teacher cleared or changed it): the profile follows,
  // so the game and the leaderboards show the new name.
  try{await fsUpdateDoc(ref('players',c.publicId),{username:c.username,'cosmetics.nickname':c.username});forgetPlayer();
   if(existing.nameReset?.hold===existing.username)await namesOnBoards(c.publicId,c.username);}catch(_){/* older rules: kept until published */} // v161
 }else if(!shared)forgetPlayer();
 return {ok:true,public_id:c.publicId,name:c.username,grade:c.grade||null,card_code:code,online:true,cloud:true};
}
// v148.9 quota saver: word lists and the settings record are shared by a whole run
// (load words → start → rankings), so one read serves 60 seconds on this page.
// Ranked writes are still checked against the live revisions by the Firestore rules;
// if a teacher edit lands inside the window, the write is refused and retried fresh.
const META_MS=10*60000,metaCache=new Map(); // v148.36: 10 min (was 60 s); a teacher edit is still caught by the rules and retried fresh
// v148.88 kept in sessionStorage too, so going Mode Select → Recruitment → back does not read them again.
// Same 10-minute rule as inside one page; ranked runs still re-read them fresh (forgetMeta) before saving.
const META_KEY=k=>'rpgSparkMeta:'+k;
// v158.3: kept in localStorage (a new tab reuses it too). Word lists 60 minutes: a Ranked start with an older list is
// refused by the rules and retried with a fresh read, so Ranked always uses the newest words.
const metaMs=c=>c==='vocabPools'?60*60000:META_MS;
function sharedRead(c,id,fresh=false){const key=c+'/'+id,hit=metaCache.get(key),ttl=metaMs(c);
 if(!fresh&&hit&&Date.now()-hit.at<ttl)return hit.promise;
 if(!fresh&&!hit){try{const v=JSON.parse(localStorage.getItem(META_KEY(key))||sessionStorage.getItem(META_KEY(key))||'null');if(v&&Date.now()-v.at>=0&&Date.now()-v.at<ttl&&
   !(key==='systemConfig/current'&&v.data?.season2?.on===true)){const e={at:v.at,promise:Promise.resolve(v.data)};metaCache.set(key,e);return e.promise;}}catch(_){}}
 const entry={at:Date.now(),pending:true,promise:read(c,id)};metaCache.set(key,entry);entry.promise.catch(()=>{if(metaCache.get(key)===entry)metaCache.delete(key);});
 entry.promise.then(data=>{entry.pending=false;if(metaCache.get(key)===entry&&data!=null)try{localStorage.setItem(META_KEY(key),JSON.stringify({at:entry.at,data}));}catch(_){try{sessionStorage.setItem(META_KEY(key),JSON.stringify({at:entry.at,data}));}catch(__){/* full: memory only */}}}).catch(()=>{});
 return entry.promise;}
// v158.5 teacher accounts: pool 't' = the three grade lists combined (one entry per English answer).
// Each list is cached like any other, so this costs at most 3 reads an hour, for teacher accounts only.
async function vocabPool(pool,fresh=false){
 if(pool!=='t')return sharedRead('vocabPools',pool,fresh);
 const parts=await Promise.all(['1','2','3'].map(x=>sharedRead('vocabPools',x,fresh)));
 const seen=new Set(),words=[],pairs=[];let id=0;
 for(const d of parts)for(const w of (Array.isArray(d?.words)?d.words:[])){if(w&&w.active!==false)pairs.push(w);const k=String(w?.answer||'').toLowerCase();if(!k||seen.has(k))continue;seen.add(k);words.push({...w,id:++id});}
 if(!parts.some(Boolean))return null;
 return {revision:parts.reduce((a,d)=>a+(Number(d?.revision)||1),0),words,pairs};
}
const forgetMeta=()=>{metaCache.clear();try{for(const st of [sessionStorage,localStorage])for(const k of Object.keys(st))if(k.startsWith('rpgSparkMeta:'))st.removeItem(k);}catch(_){}};
async function currentConfig(mode,fresh=false){const data=await sharedRead('systemConfig','current',fresh);if(!data)err('Firebase setup incomplete. Teacher: open Firebase setup on the Teacher Dashboard.');return modeRevision(data,mode);}
async function vocab(b,verifiedPlayer=null){const p=verifiedPlayer||await currentPlayer(b);const shared=b.mode==='shared';const g=shared?'all':p.player.grade;if(!g)err('Teacher must assign your class before playing.');
 const mine=shared&&p.player.grade; // v227 Ranked and Request Live: the shared list plus the student's own grade list (kept for an hour like every list, so usually no extra read)
 const pool=shared?'all':poolOf(g),[data,own]=await Promise.all([vocabPool(pool,b.fresh===true),mine?vocabPool(poolOf(mine)).catch(()=>null):null]);if(!data||!Array.isArray(data.words))err('Vocabulary pool not installed. Teacher: run Spark setup.');
 return {ok:true,pool,grade:shared?'all':g==='t'?'3':g[0],rank_grade:g,revision:Number(data.revision)||1,group:pool==='b'?'b':'standard',words:data.words.filter(x=>x.active!==false),...(pool==='t'?{pairs:data.pairs}:{}),...(shared?{own:(Array.isArray(own?.words)?own.words:[]).filter(x=>x.active!==false)}:{}),ruleset:shared?`v65-shared-r${data.revision}-fixed-120s`:null};
}
const wordCheck=w=>{const prompt=String(w?.prompt||'').trim().slice(0,160),answer=String(w?.answer||'').trim().replace(/\s+/g,' ').slice(0,80);
 if(!prompt||!/[A-Za-z]/.test(answer))err('Enter a Japanese prompt and an English answer.');return {prompt,answer,active:w.active!==false};};
async function vocabAdmin(b){await teacher();const pool=b.pool;if(!pools.includes(pool))err('Unknown vocabulary pool.');const r=ref('vocabPools',pool),s=await getDocFromServer(r);
 if(!s.exists())err('Pool not seeded. Teacher: open Spark Setup.');const old=s.data(),words=[...(old.words||[])],action=b.action||'list';
 if(action==='add'||action==='edit'){const w=wordCheck(b),i=action==='edit'?words.findIndex(x=>x.id===b.id):-1;
  if(action==='edit'&&i<0)err('Word not found.');if(words.some((x,j)=>j!==i&&x.answer.toLowerCase()===w.answer.toLowerCase()))err('Duplicate English answer.');
  if(action==='add')words.push({id:Math.max(0,...words.map(x=>Number(x.id)||0))+1,...w});else words[i]={...words[i],prompt:w.prompt,answer:w.answer};
 }else if(action==='delete'||action==='toggle'){const i=words.findIndex(x=>x.id===b.id);if(i<0)err('Word not found.');if(action==='delete')words.splice(i,1);else words[i]={...words[i],active:!!b.active};
 }else if(action==='import'){if(!Array.isArray(b.words)||!b.words.length||b.words.length>1000||!['append','replace'].includes(b.method))err('Import 1–1000 words.');
  const next=b.method==='replace'?[]:words;const known=new Set(next.map(w=>w.answer.toLowerCase()));let i=Math.max(0,...next.map(w=>w.id||0));
  for(const input of b.words){const w=wordCheck(input);if(known.has(w.answer.toLowerCase()))continue;next.push({id:++i,...w});known.add(w.answer.toLowerCase());}words.splice(0,words.length,...next);
 }else if(action!=='list')err('Unknown vocabulary operation.');
 const changed=JSON.stringify(old.words)!==JSON.stringify(words);if(changed){if(words.length>1000)err('Maximum 1,000 words per group.');
  await runTransaction(db,async tx=>{const latest=await tx.get(r);if(!latest.exists()||latest.data().revision!==old.revision)err('Vocabulary changed in another tab; refresh.');
   tx.update(r,{words,revision:old.revision+1,updatedAt:serverTimestamp()});});}
 return {ok:true,pool,revision:old.revision+(changed?1:0),words,active_count:words.filter(w=>w.active).length};
}
// One read when Recruitment opens; no listener and no periodic polling.
// v148.9: the banner changes rarely; keep it 10 minutes on this Chromebook.
const BANNER_KEY='rpgSparkBanner',BANNER_MS=10*60*1000;
async function recruitmentBanners(){
 let data;try{const c=JSON.parse(localStorage.getItem(BANNER_KEY)||'null');if(c&&Date.now()-c.at>=0&&Date.now()-c.at<BANNER_MS)data=c.data;}catch(_){}
 if(data===undefined){data=await read('recruitmentConfig','banners');try{localStorage.setItem(BANNER_KEY,JSON.stringify({at:Date.now(),data}));}catch(_){}}
 return {ok:true,revision:Number(data?.revision)||0,banners:Array.isArray(data?.banners)?data.banners.filter(b=>b?.id==='featured').slice(0,1):[]};
}
async function studentBanners(){
 const season=await seasonState(),cfg=await recruitmentBanners();
 return {...cfg,banners:cfg.banners.filter(b=>{
  const id=b.featured_character_id;
  if(id==='cadence'||id==='heart'||id==='mint'||id==='ember')return false;
  return !LOCKED_IDS.has(id)||season.season===2&&season.released.includes(id);
 })};
}
async function recruitmentBannersAdmin(body={}){
 await teacher();
 const action=body.action||'load';
 try{localStorage.removeItem(BANNER_KEY);}catch(_){} // the editor always sees and saves live data
 if(action==='load')return recruitmentBanners();
 if(action!=='save')err('Unknown banner editor action.');
 const expected=Number(body.expected_revision);
 if(!Number.isInteger(expected)||expected<0)err('Invalid banner revision; reload the editor.');
 const ids=['featured'],limits={tab:22,title:70,kicker:50,subtitle:110,description:260,featured_character_id:40};
 const fields=Object.keys(limits);
 if(!Array.isArray(body.banners)||body.banners.length!==1)err('Exactly one Featured banner is required.');
 const safe=body.banners.map((b,i)=>{
  if(!b||b.id!==ids[i])err('Banner IDs cannot be changed.');
  const obj={id:ids[i]};
  for(const field of fields){
   if(typeof b[field]!=='string'||b[field].length>limits[field])err('Invalid '+field+' length.');
   obj[field]=b[field].trim();
  }
  if(!obj.tab||!obj.title||!obj.kicker)err('Tab label, title, and kicker are required.');
  if(!/^[a-z][a-z0-9_]{0,39}$/.test(obj.featured_character_id))err('Invalid featured character ID.');
  // v148.11: optional recruit-intro colours "#main,#light,#dark". Left out when default, so a
  // teacher who has not republished the v148.11 rules can still save banner text.
  const theme=String(b.intro_theme??'').trim().toLowerCase();
  if(theme){if(!/^#[0-9a-f]{6},#[0-9a-f]{6},#[0-9a-f]{6}$/.test(theme))err('Invalid animation colors.');obj.intro_theme=theme;}
  return obj;
 });
 // v191 a Season 2 operator can only be featured in Season 2, and featuring one releases it for good
 // (it stays in the Recruitment pool when the banner moves on).
 {const fid=safe[0].featured_character_id,c=((await rosterCatalog()).characters||[]).find(x=>x.id===fid);
  if(c&&opSeason(c)>=2){
   const st=await seasonState(true);
   if(st.season<2)err(`${c.name||fid} is a Season 2 operator. Start Season 2 on the Teacher Dashboard first.`);
   if(!st.released.includes(fid))await seasonPatch(cur=>{cur.released[fid]=true;return cur;});
  }}
 const target=ref('recruitmentConfig','banners');
 // v148.11: featured_since = the revision at which the current featured operator was put on
 // the banner. A re-run (Kurone → Tavi → Kurone) gets a new value, so the Recruitment intro
 // becomes unskippable again until each student has watched it once.
 const write=extras=>runTransaction(db,async tx=>{
  const snapshot=await tx.get(target),oldRevision=snapshot.exists()?Number(snapshot.data().revision)||0:0;
  if(oldRevision!==expected)err('Another teacher tab changed the banners. Reload to avoid overwriting their changes.');
  const prev=snapshot.exists()?snapshot.data().banners?.[0]:null;
  const rows=safe.map(row=>{const out={...row};
   if(!extras){delete out.intro_theme;delete out.featured_since;return out;}
   out.featured_since=prev&&prev.featured_character_id===row.featured_character_id&&Number.isInteger(prev.featured_since)?prev.featured_since:oldRevision+1;
   return out;});
  const signature=items=>Array.isArray(items)?JSON.stringify(items.map(x=>[x?.id,...fields.map(f=>x?.[f]),x?.intro_theme||'',extras?(x?.featured_since||0):0])):'';
  if(snapshot.exists()&&signature(snapshot.data().banners)===signature(rows))return {revision:oldRevision,rows};
  tx.set(target,{revision:oldRevision+1,banners:rows,updatedAt:serverTimestamp()});
  return {revision:oldRevision+1,rows};
 });
 let result,warning='';
 try{result=await write(true);}
 catch(e){
  if(!/permission|insufficient/i.test(String(e?.code||e?.message||e)))throw e;
  // Older rules (v148.9) do not know the new optional fields: save the banner text anyway.
  result=await write(false);
  warning=safe[0].intro_theme
   ?'Banner text saved, but animation colors were not: publish FIRESTORE_RULES_V213_COMPLETE.txt (Firebase setup page), then save again.'
   :'Banner text saved. Publish FIRESTORE_RULES_V213_COMPLETE.txt (Firebase setup page) so a re-run operator\'s intro must be watched again.';
 }
 return {ok:true,revision:result.revision,banners:result.rows,warning};
}
async function cardsList(){await teacher();const snaps=await getDocsFromServer(collection(db,'cloudCards'));
 // Keep reads down: card documents carry grade for the teacher table and sync it during assignments.
 const cardDocs=snaps.docs.map(s=>({code:s.id,...s.data()})).filter(x=>!x.deleted);
 const cards=await Promise.all(cardDocs.map(async c=>{const player=c.grade===undefined?await read('players',c.publicId):null;const grade=c.grade===undefined?(player?.grade||null):c.grade;
 return {id:Number(c.publicId?.slice(1))||0,public_id:c.publicId,code:c.code,username:c.username,registered:!!c.username,disabled:!!c.disabled,class_year:grade?.[0]||null,class_section:grade?.endsWith('b')?'b':'a'};}));
 return {ok:true,cards:cards.sort((a,b)=>a.id-b.id)};
}
async function setClass(b){
 await teacher();
 const grade=b.class;
 if(grade!==null&&!grades.includes(grade))err('Invalid grade.');
 const id=Number(b.id);
 if(!Number.isSafeInteger(id)||id<1)err('Invalid Player ID.');
 const publicId='P'+String(id).padStart(6,'0');
 // Find the card directly; do not read every player's profile for one grade correction.
 const cards=await getDocsFromServer(query(collection(db,'cloudCards'),where('publicId','==',publicId),limit(2)));
 if(cards.docs.length!==1||cards.docs[0].data().deleted)err('Card not found.');
 const cardDoc=cards.docs[0].ref,pRef=ref('players',publicId);
 const player=await getDocFromServer(pRef);
 if(cards.docs[0].data().grade===grade&&(!player.exists()||player.data().grade===grade))return {ok:true,grade,unchanged:true};
 const oldScores=await getDocsFromServer(query(collection(db,'rankEntries'),where('public_id','==',publicId),limit(100)));
 // Atomically update both grade locations and remove outdated grade-specific rankings.
 const batch=writeBatch(db);
 batch.update(cardDoc,{grade});
 if(player.exists())batch.update(pRef,{grade});
 for(const row of oldScores.docs)batch.delete(row.ref);
 const lad=await getDocFromServer(ref('rankLadder',publicId)).catch(()=>null);
 if(lad?.exists())batch.update(lad.ref,{grade:grade||null}); // v148.54 Ranked shows the grade
 await batch.commit();
 // v161 the shared boards that list this student are rebuilt by their next viewer: the old grade's scores leave the
 // Normal boards and the grade chip changes on the Ranked board straight away (they were kept for up to 4 / 2 hours).
 const jobs=[];if(lad?.exists()&&lad.data().season)jobs.push(deleteDoc(ref('ladderSnapshots',`s${lad.data().season}`)));
 await Promise.allSettled(jobs);
 return {ok:true,grade};
}
async function rankIcon(b){const p=await currentPlayer(b);if(b.action==='set'){const icon=String(b.icon_id||'');if(!/^icon\d{2}$/.test(icon))err('Invalid profile icon.');await updateDoc(p.playerRef,{rankIconId:icon,rankIconUpdatedAt:Date.now()});
 for(const mode of ['normal','challenge','shared']){const r=ref('rankEntries',p.id+'_'+mode),snap=await getDocFromServer(r);
  if(snap.exists())try{await updateDoc(r,{icon_id:icon,updatedAt:serverTimestamp()})}catch(e){console.warn('Ranking icon update deferred',e);}}
 return {ok:true,icon_id:icon,updated_at:Date.now()};}
 return {ok:true,icon_id:p.player.rankIconId||'icon01',updated_at:p.player.rankIconUpdatedAt||0};}
let currentRun=null;
// v158.4 lean rules ('v158-4' marker): the classroom trust model. Once those rules are published, a run is kept on
// this Chromebook (localStorage) instead of in sparkRuns, so a run costs no start write, no finish write and no
// run reads (and the rules no longer look up the card, player, word list and settings for every save).
const LEAN_MARK='v158-4',RUNS_KEY='rpgSparkRuns';
const lean=async()=>(await rulesStatus(LEAN_MARK))==='current';
// v158.5 ('v158-5' rules): Battle Pass points and Normal Mode Guild Coins are saved without a separate receipt
// record. The player keeps its last 30 reward keys (recruitment.rewardKeys), so a run still pays only once.
const LEAN5_MARK='v158-5',REWARD_KEYS=30;
const lean5=async()=>(await rulesStatus(LEAN5_MARK))==='current';
const rewardKeys=d=>Array.isArray(d?.recruitment?.rewardKeys)?d.recruitment.rewardKeys.filter(k=>typeof k==='string'):[];
const withKey=(d,k)=>[...rewardKeys(d).filter(x=>x!==k),k].slice(-REWARD_KEYS);
function localRuns(){try{const v=JSON.parse(localStorage.getItem(RUNS_KEY)||'{}');return v&&typeof v==='object'?v:{};}catch(_){return {};}}
function keepRun(r){try{const all=localRuns();all[r.token]=r;const keys=Object.keys(all).sort((a,b)=>(all[a].startedMs||0)-(all[b].startedMs||0));while(keys.length>8)delete all[keys.shift()];localStorage.setItem(RUNS_KEY,JSON.stringify(all));}catch(_){}}
const localRun=token=>{const r=localRuns()[String(token||'')];return r&&r.uid===uid()?r:null;};
function cancelSchoolDuel(token){
 if(!token)return;
 if(currentRun?.token===token)currentRun=null;
 const run=localRun(token);
 if(run?.status==='active')keepRun({...run,status:'cancelled',finishedMs:Date.now()});
}
const runStartMs=run=>Number(run?.startedMs)||run?.startedAt?.toMillis?.()||0;
async function rankStart(b){const p=await currentPlayer(b,RANKED_COPY),mode=b.mode;if(!['normal','shared'].includes(mode))err(mode==='challenge'?'Challenge Mode has been retired.':'Invalid ranking mode.');
 if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.allow(mode))err('現在、ゲームはロックされています');
 const grade=mode==='shared'?'all':p.player.grade;if(!grade)err('Assign class before playing.');
 const pool=mode==='shared'?'all':poolOf(grade);
 let match=null;
 if(mode==='shared'){
  const info=await rankedSeasonInfo(true);
  if(info.closed||info.season!==b.match?.season||resetStamp()!==b.match?.reset)err('Season changed. Find a new duel.');
  if(!b.match.bot&&(!/^P\d{6,}$/.test(b.match.id)||b.match.id===p.id))err('Find a new opponent.');
  match={id:b.match.bot?'bot':b.match.id,bot:!!b.match.bot,season:info.season,reset:b.match.reset};
 }
 let record=null;
 if(await lean()){ // v158.4 kept on this Chromebook: no Firestore write
  const [v,configVersion]=await Promise.all([vocabPool(pool),currentConfig(mode)]);if(!v)err('Vocabulary is missing.');
  record={uid:uid(),publicId:p.id,mode,grade,pool,vocabRevision:Number(v.revision)||1,configRevision:configVersion,token:crypto.randomUUID(),status:'active',startedMs:Date.now()};
  if(match)record.match=match;
  keepRun(record);
 }
 for(let attempt=0;attempt<2&&!record;attempt++){
  const fresh=attempt>0;
  const [v,configVersion]=await Promise.all([vocabPool(pool,fresh),currentConfig(mode,fresh)]);if(!v)err('Vocabulary is missing.');
  const next={uid:uid(),publicId:p.id,mode,grade,pool,vocabRevision:Number(v.revision)||1,configRevision:configVersion,token:crypto.randomUUID(),status:'active',startedAt:serverTimestamp()};
  try{await setDoc(ref('sparkRuns',uid()),next);record=next;}
  catch(e){if(fresh||!/permission|insufficient/i.test(String(e?.code||'')+String(e?.message||'')))throw e;forgetMeta();}
 }
 // A teacher changed words or difficulty seconds ago: the settings already applied are
 // older than the record. Ask for a restart instead of ranking mismatched settings.
 if(window.RPG_V66_PREPARED_REVISION!=null&&mode!=='shared'&&record.configRevision!==window.RPG_V66_PREPARED_REVISION)err('Difficulty settings just changed. Start the run again.');
 const revision=record.vocabRevision,token=record.token,configVersion=record.configRevision;currentRun={...record,match,startedMs:Date.now()};
 return {ok:true,token,revision,configVersion,grade,pool:record.pool,ruleset:`spark-${mode}-${grade}-v${revision}-c${configVersion}`};
}
function rankQuery(mode,grade,revision,configRevision,n=20){return query(collection(db,'rankEntries'),where('mode','==',mode),where('grade','==',grade),where('vocabRevision','==',revision),where('configRevision','==',configRevision),orderBy('score','desc'),limit(n));}
// v148.9: a leaderboard is kept for 60 s in this tab (switching tabs or reopening the
// screen costs nothing); it is dropped as soon as this player submits a score.
const RANK_CACHE_MS=60000,RANK_CACHE_KEY='rpgSparkRankings';
function forgetRankings(){try{sessionStorage.removeItem(RANK_CACHE_KEY);}catch(_){}}
function rankCache(){try{return JSON.parse(sessionStorage.getItem(RANK_CACHE_KEY)||'{}')||{};}catch(_){return {};}}
async function ranking(b){const p=await currentPlayer(b),mode=b.mode||'normal',grade=mode==='shared'?'all':b.grade||p.player.grade;
 const cacheKey=`${p.id}|${mode}|${grade}|${Math.min(20,Number(b.limit)||20)}`,cached=rankCache()[cacheKey];
 if(cached&&Date.now()-cached.at>=0&&Date.now()-cached.at<RANK_CACHE_MS)return cached.data;
 const out=await rankingFresh(b,p,mode,grade);
 try{const all=rankCache();for(const k of Object.keys(all))if(Date.now()-all[k].at>RANK_CACHE_MS)delete all[k];all[cacheKey]={at:Date.now(),data:out};sessionStorage.setItem(RANK_CACHE_KEY,JSON.stringify(all));}catch(_){}
 return out;
}
// v148.9 quota saver: each leaderboard is one shared snapshot document, rebuilt by the
// first player who opens it after 4 hours (or after the word list / difficulty changed;
// the Teacher Dashboard also refreshes stale boards). Opening Rankings costs 1 read.
// Before the new Firestore rules are published, reading/writing snapshots is refused
// and Rankings simply uses the live query as before.
const SNAPSHOT_MS=4*60*60*1000;
const snapshotId=(mode,grade)=>`${mode}_${grade}`;
const LOCAL_BEST_KEY='rpgSparkMyBest';
function rememberMyBest(entry){try{localStorage.setItem(LOCAL_BEST_KEY,JSON.stringify(entry));}catch(_){}}
function myBest(){try{return JSON.parse(localStorage.getItem(LOCAL_BEST_KEY)||'null');}catch(_){return null;}}
async function readSnapshot(mode,grade){try{return await read('rankSnapshots',snapshotId(mode,grade));}catch(_){return null;}}
function snapshotJitter(){try{let j=Number(localStorage.getItem('rpgSnapJitter'));if(!(j>=0&&j<=3600000)){j=Math.floor(Math.random()*3600000);localStorage.setItem('rpgSnapJitter',String(j));}return j;}catch(_){return 0;}}
const snapshotFresh=s=>s&&Array.isArray(s.entries)&&s.builtAt&&typeof s.builtAt.toMillis==='function'&&Date.now()-s.builtAt.toMillis()<SNAPSHOT_MS+snapshotJitter();
async function liveBoard(mode,grade,limitCount=20){
 const pool=grade==='all'?'all':poolOf(grade),[v,c]=await Promise.all([vocabPool(pool),currentConfig(mode)]);if(!v)err('Vocabulary pool missing.');
 const revision=Number(v.revision)||1;
 const d=await getDocsFromServer(rankQuery(mode,grade,revision,c,limitCount));
 const rows=d.docs.map(s=>{const x=s.data();return {public_id:x.public_id,name:x.name,icon_id:x.icon_id,score:x.score};});
 return {rows,revision,config:c};
}
async function saveSnapshot(mode,grade,board){
 try{await setDoc(ref('rankSnapshots',snapshotId(mode,grade)),{mode,grade,vocabRevision:board.revision,configRevision:board.config,entries:board.rows.slice(0,20),builtAt:serverTimestamp()});}
 catch(_){/* rules not published yet, or someone else just rebuilt it */}
}
// Teacher Dashboard backstop: refresh any board whose snapshot is missing or older than 4 h.
const SNAPSHOT_BOARDS=[['normal','1'],['normal','2'],['normal','3'],['normal','all'],['shared','all']];
async function rebuildRankings(b={}){
 // v169 no longer called by the Teacher Dashboard (the Normal Mode boards are not shown or kept)
 await teacher();let rebuilt=0;
 for(const [mode,grade] of SNAPSHOT_BOARDS){
  const s=await readSnapshot(mode,grade);if(!b.force&&snapshotFresh(s))continue;
  try{const board=await liveBoard(mode,grade,20);await setDoc(ref('rankSnapshots',snapshotId(mode,grade)),{mode,grade,vocabRevision:board.revision,configRevision:board.config,entries:board.rows,builtAt:serverTimestamp()});rebuilt++;}catch(_){}
 }
 return {ok:true,rebuilt};
}
async function rankingFresh(b,p,mode,grade){
 if(!['normal','challenge','shared'].includes(mode)||!['all',...grades].includes(grade))err('Invalid ranking selection.');
 let rows,revision,c;
 const snap=Math.min(20,Number(b.limit)||20)===20&&!b.live?await readSnapshot(mode,grade):null;
 let same=false;
 if(snapshotFresh(snap)){try{const [v,cc]=await Promise.all([vocabPool(grade==='all'?'all':poolOf(grade)),currentConfig(mode)]);same=(Number(v?.revision)||1)===Number(snap.vocabRevision)&&cc===snap.configRevision;}catch(_){}}
 if(same){rows=snap.entries.slice(0,20);revision=Number(snap.vocabRevision)||1;c=snap.configRevision;}
 else{
  const board=await liveBoard(mode,grade,Math.min(20,Number(b.limit)||20));
  rows=board.rows;revision=board.revision;c=board.config;
  // Rebuild the shared snapshot when it is missing, old, or for different words/settings.
  if(!b.limit||Number(b.limit)>=20)void saveSnapshot(mode,grade,board);
 }
 // This player's newest best is shown at once, even if the snapshot is a few hours old.
 const mine0=myBest();
 if(mine0&&mine0.public_id===p.id&&mine0.mode===mode&&mine0.grade===grade&&mine0.vocabRevision===revision&&mine0.configRevision===c){
  const at=rows.findIndex(r=>r.public_id===p.id);
  if(at<0||rows[at].score<mine0.score){
   rows=rows.filter(r=>r.public_id!==p.id).concat({public_id:p.id,name:mine0.name,icon_id:mine0.icon_id,score:mine0.score})
    .sort((x,y)=>y.score-x.score).slice(0,20);
  }
 }
 const rule=`spark-${mode}-${grade}-v${revision}-c${c}`;const entries=rows.map((row,i)=>({...row,rank:i&&row.score===rows[i-1].score?rows.findIndex(x=>x.score===row.score)+1:i+1}));const mine=entries.find(x=>x.public_id===p.id)||{public_id:p.id,name:p.player.username,icon_id:p.player.rankIconId||'icon01',rank:null,score:0};
 return {ok:true,mode,grade,assigned_grade:p.player.grade,entries,current:mine,total:entries.length,ruleset:rule,expected_ruleset:rule,source:'firebase-spark-unverified',completed_only:true,vocab_revision:revision,config_revision:c};
}
// v148.33 Ranked leaderboard picture: the first operator of the squad used in the latest run
// (only an operator the player really has, or a starter); otherwise the previous picture is kept.
function rankedLeadIcon(p,b,ladSnap){
 const lead=String(b.lead||''),owned=p.player.recruitment?.owned||{};
 if(/^[a-z][a-z0-9_]{0,39}$/.test(lead)&&(lead==='mc'||['alden','livia','kade'].includes(lead)||Number(owned[lead])>0))return lead;
 const prev=ladSnap&&ladSnap.exists&&ladSnap.exists()?ladSnap.data()?.icon_id:'';
 return typeof prev==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(prev)&&prev!=='icon01'?prev:'mc';
}
async function rankSubmit(b){const p=await currentPlayer(b,RANKED_COPY);
 // v148.54: the grade goes on the Ranked board only once the rules that allow it are published.
 const ladderGrade=b.mode==='shared'&&(await rulesStatus())==='current';
 const ladderDay=b.mode==='shared'&&(await rulesStatus(DAY_MARK))==='current'; // v148.91 daily duel count (needs the v148-91 rules)
 if(!b.completed||!Number.isInteger(b.score)||b.score<=0||b.score>2000000)err('Invalid score.');
 // v148.9: the run record is read once, inside the transaction. Unchanged words and
 // difficulty are enforced by the Firestore rules (vocabRevision/configRevision), so the
 // two extra pre-checks are only made if the save is refused, to explain why.
 if(!['normal','challenge','shared'].includes(b.mode))err('Run missing or already completed.');
 const id=p.id+'_'+b.mode,scoreRef=ref('rankEntries',id),runRef=ref('sparkRuns',uid());let run=null;
 // v148.25 Ranked ladder: the other players' form comes from the Ranked screen's board.
 let ladderPrep=null,ladderResult=null;
 // v148.71 Ghost duels: the ladder only moves with a duel result (won / lost, the ghost's rating).
 const duel=b.mode==='shared'&&b.duel&&typeof b.duel==='object'?{won:b.duel.won===true,bot:b.duel.bot===true,opp:Number.isFinite(Number(b.duel.opp))?Math.max(0,Math.min(5000,Math.trunc(Number(b.duel.opp)))):null,
  ghost:b.duel.bot!==true&&/^P\d{6,}$/.test(String(b.duel.ghost||''))&&b.duel.ghost!==p.id?String(b.duel.ghost):null}:null;
 const leanRun=await lean(),local=leanRun?localRun(b.run_token):null;
 const match=leanRun?local?.match:currentRun?.token===b.run_token?currentRun.match:null;
 if(b.mode==='shared'){
  if(!duel||typeof b.duel.won!=='boolean'||!Number.isFinite(duel.opp)||(!duel.bot&&!duel.ghost))err('Missing duel result.');
  if(match&&(match.bot!==duel.bot||(!match.bot&&duel.ghost!==match.id)))err('Duel opponent changed.');
  if(leanRun&&(!local||local.publicId!==p.id||local.status!=='active'||local.token!==b.run_token))err('Run missing or already completed.');
 }
 // v169 Normal Mode scores are not kept in Firebase any more (no one could see the Normal leaderboards): the run is
 // checked on this Chromebook only, with no read and no write (was 1 read every run + 1 write for a new best).
 if(leanRun&&b.mode==='normal'){
  const r=local;
  if(!r||r.mode!=='normal'||r.publicId!==p.id||r.status!=='active'||r.token!==b.run_token)err('Run missing or already completed.');
  if(b.grade!==r.grade||b.vocab_pool!==r.pool||b.vocab_revision!==r.vocabRevision)err('Run config mismatch.');
  if(!runStartMs(r)||Date.now()-runStartMs(r)<15000)err('Run completed too quickly.');
  currentRun=null;keepRun({...r,status:'submitted',score:b.score,finishedMs:Date.now()}); // the coins / Battle Pass claims check this copy
  return {ok:true,score:b.score,mode:'normal',local:true};
 }
 // Each side uses the base RP change before its own caps and teacher setting.
 const defendRef=leanRun&&duel?.ghost?ref('rankLadder',duel.ghost):null;let defence=null;
 if(b.mode==='shared'&&duel){
  // v148.36: read only the season fresh (a teacher may have reset); reuse the Ranked menu's board.
  // v158.5 FIND DUEL checked the season moments ago (fresh): reuse that check for up to 5 minutes
  const season=rankedConfigCache&&Date.now()-rankedConfigCache.at<5*60000?rankedConfigCache.season:await rankedSeason(true),c=ladderCache();
  const lad=c&&c.season===season&&c.me_id===p.id&&Date.now()-c.at<RANKED.snapshotMs?c:await rankedLadder(b);
  ladderPrep={season:lad.season,entries:lad.entries,builtAt:lad.builtAt};}
 try{await runTransaction(db,async tx=>{const none={exists:()=>false,data:()=>null};
  const [r,prior,ladSnap,ownerSnap]=await Promise.all([leanRun?Promise.resolve(local?{exists:()=>true,data:()=>local}:none):tx.get(runRef),Promise.resolve(none)/* v169 no Normal score */,b.mode==='shared'&&ladderPrep?tx.get(ref('rankLadder',p.id)):Promise.resolve(null),duel?.ghost&&ladderPrep?tx.get(defendRef||ref('rankLadder',duel.ghost)):Promise.resolve(null)]); // reads before writes
  run=r.data();defence=null;ladderResult=null;
  if(!r.exists()||!run||run.publicId!==p.id||!['normal','challenge','shared'].includes(run.mode)||run.mode!==b.mode||run.status!=='active'||run.token!==b.run_token)err('Run missing or already completed.');
  if(b.grade!==run.grade||b.vocab_pool!==run.pool||b.vocab_revision!==run.vocabRevision)err('Run config mismatch.');
  if(!runStartMs(run)||Date.now()-runStartMs(run)<(run.mode==='challenge'?115000:run.mode==='shared'?10000:15000))err('Run completed too quickly.');
  // v148.26 Endless All Grades: the score must fit the time actually played.
  if(run.mode==='shared'&&b.score>((Date.now()-runStartMs(run))/1000+5)*1500)err('Score does not fit the run time.');
  const old=prior.exists()?prior.data():null;
  const fields={uid:uid(),public_id:p.id,name:p.player.username,icon_id:p.player.rankIconId||'icon01',mode:run.mode,grade:run.grade,score:b.score,
   vocabRevision:run.vocabRevision,configRevision:run.configRevision,updatedAt:serverTimestamp()};
  if(run.mode==='shared'&&ladderPrep){
   const prev=ladSnap?.exists?.()?ladSnap.data():null;
   const seasonDoc=await tx.get(ref('rankedConfig','current'));
   const config=seasonDoc.exists()?seasonDoc.data():null;
   const reset=config?.resetAt?.toMillis?.()||0;
   if((config&&config.season!==ladderPrep.season)||(match&&(match.season!==ladderPrep.season||match.reset!==reset))||
      (!match&&reset>runStartMs(run))||Number(prev?.season)>ladderPrep.season)err('Season changed. Result not counted.');
   const day=getJstDate(),trainingWins=trainingToday(prev,day);
   const teacherDuel=p.player.grade==='t'||ownerSnap?.data()?.grade==='t';
   const half=teacherDuel&&teacherGainOf((await tx.get(teacherGainRef())).data())==='half';
   if(duel?.ghost&&(!ownerSnap?.exists()||ownerSnap.data().season!==ladderPrep.season))err('Opponent no longer available.');
   // v158.4 against a classmate's ghost, the rating at stake is its owner's rating right now (read in this transaction)
   const ownerNow=ownerSnap?.exists?.()&&Number(ownerSnap.data().season)===Number(ladderPrep.season)?Math.trunc(Number(ownerSnap.data().rp)):null;
   const next=applyDuel(prev,b.score,ladderPrep.season,Number.isFinite(ownerNow)?{...duel,opp:ownerNow}:duel,{carry:config?.carry===true,teacher:p.player.grade==='t',trainingWins,halfGain:p.player.grade==='t'&&half}); // v148.35 Next Season carry-over
   if(ladderDay&&prev?.day===day&&Number(prev.dayGames)>=RANKED.dailyDuels)err('Daily duel limit reached.');
   ladderResult={reset,bonus:next.bonus,softCap:next.softCap,baseDelta:next.baseDelta,trainingWins:trainingWins+Number(duel.bot&&duel.won),
    defence: defenceTotals(prev,ladderPrep.season),prevAway:prev?.season===ladderPrep.season?defenceEvents(prev.away):[],opp:ownerNow??duel.opp,halfGain:p.player.grade==='t'&&half,prev:prev&&prev.season===ladderPrep.season?ladderEntry(p.id,prev):null,next:ladderEntry(p.id,{...next,name:p.player.username,grade:p.player.grade||'',icon_id:rankedLeadIcon(p,b,ladSnap),...(ladderDay?{day,dayGames:dayCount(prev,day)}:{})}),delta:next.delta,won:next.won,bot:next.bot};
   const keepAway=leanRun?{away:activityAfter(prev,next,day,periodOf(Date.now()))}:{};
   tx.set(ref('rankLadder',p.id),{public_id:p.id,uid:uid(),name:p.player.username,...(ladderGrade?{grade:p.player.grade||null}:{}),icon_id:rankedLeadIcon(p,b,ladSnap),season:next.season,rp:next.rp,games:next.games,avg:next.avg,best:next.best,lastScore:next.lastScore,...(ladderDay?{day,dayGames:dayCount(prev,day)}:{}),...keepAway,updatedAt:serverTimestamp()});
   if(defendRef&&ownerSnap?.exists?.()&&!next.bot){
    const o=ownerSnap.data(),cap=awayCapOf(config);
    ladderResult.owner=ladderEntry(duel.ghost,o);
    const d=ghostDefend(o,-next.baseDelta,ladderPrep.season,periodOf(Date.now()),cap,'Player',Date.now(),{halfGain:o.grade==='t'&&half});
    if(d){tx.update(defendRef,{rp:d.rp,away:d.away,updatedAt:serverTimestamp()});defence={id:duel.ghost,change:d.applied,entry:ladderEntry(duel.ghost,{...o,rp:d.rp})};}
   }
  }
  if(!leanRun)tx.update(runRef,{status:'submitted',score:b.score,finishedAt:serverTimestamp()});
  void old;void fields;void scoreRef; // v169 Normal Mode scores are no longer saved (rankEntries)
 });}catch(e){
  if(run&&/permission|insufficient/i.test(String(e?.code||'')+String(e?.message||''))){forgetMeta();
   const [c,v]=await Promise.all([currentConfig(run.mode),vocabPool(run.pool)]); // fresh: forgetMeta() above
   if(c!==run.configRevision||v?.revision!==run.vocabRevision)err('Difficulty or vocabulary changed. Run not ranked.');}
  throw e;}
 {const prev=myBest(),same=prev&&prev.public_id===p.id&&prev.mode===run.mode&&prev.grade===run.grade&&prev.vocabRevision===run.vocabRevision&&prev.configRevision===run.configRevision;
  if(!same||b.score>prev.score)rememberMyBest({public_id:p.id,name:p.player.username,icon_id:p.player.rankIconId||'icon01',mode:run.mode,grade:run.grade,vocabRevision:run.vocabRevision,configRevision:run.configRevision,score:b.score});}
 currentRun=null;forgetRankings();
 if(leanRun&&local)keepRun({...local,status:'submitted',score:b.score,finishedMs:Date.now()}); // v158.4 claims check this copy
 let ranked=null;
 if(ladderResult&&ladderPrep){
  // Only committed results affect rotation. A transaction retry, Back or a bot cannot add a loss.
  if(!duel.bot)noteDuel(p.id,ladderPrep.season,ladderResult.reset,duel.ghost,ladderResult.won);
  const others=ladderPrep.entries.filter(e=>e.id!==p.id);
  if(ladderResult.owner){
   const i=others.findIndex(e=>e.id===duel.ghost);
   if(i>=0)others[i]=ladderResult.owner;else others.push(ladderResult.owner);
  }
  const beforeEntries=others.slice();
  if(defence){const i=others.findIndex(e=>e.id===defence.id);if(i>=0)others[i]={...others[i],rp:defence.entry.rp};} // v158.4 the ghost owner's new rating, straight away
  const o=rankedOutcome(beforeEntries,ladderPrep.season,ladderResult.prev,ladderResult.next,others);
  ranked={baseDelta:ladderResult.baseDelta,bonus:ladderResult.bonus,softCap:ladderResult.softCap,trainingWins:ladderResult.trainingWins,halfGain:ladderResult.halfGain,ghostChange:defence?.change??0,season:ladderPrep.season,score:b.score,delta:ladderResult.delta,rp:ladderResult.next.rp,games:ladderResult.next.games,wins:o.after?.wins??0,losses:o.after?.losses??0,won:ladderResult.won,bot:!!ladderResult.bot,opp:ladderResult.opp,today:ladderResult.next.dayGames??null,dailyDuels:RANKED.dailyDuels,before:o.before,after:o.after,change:o.change};
  // Show this result straight away on the Ranked screen (others refresh every 10 minutes).
  const list=rankedStandings([...others,ladderResult.next],ladderPrep.season);
  boardSaved=++boardVersion;
  keepLadder({ok:true,endsAt:rankedConfigCache?.endsAt??null,away:ladderResult.prevAway||[],defence:ladderResult.defence,awayCap:rankedConfigCache?.awayCap??RANKED.awayCap,season:ladderPrep.season,me_id:p.id,me:list.find(e=>e.id===p.id),entries:list,builtAt:ladderPrep.builtAt||Date.now(),rules:RANKED}); // v148.96 keep the shared board's time: the update countdown stays true
 }
 return {ok:true,mode:run.mode,grade:run.grade,ranked,ruleset:`spark-${run.mode}-${run.grade}-v${run.vocabRevision}-c${run.configRevision}`};
}
/* v73 Guild Coins: client-reported completion claims stored transactionally.
 * Important: Firestore cannot confirm real gameplay. PULLS STAY DISABLED.
 * Claims are idempotent per ranking token / Story attempt; no daily cap. */
const GUILD_MAX_BALANCE=1000000000;
const guildUUID=x=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(String(x||''));
// ---- v148.85 Adventure territory rewards + Heat (territory-ramp.js) ----
// First full clear of a territory: 1000 coins. Repeats: 100 (5 a day per territory), then 50.
// The Heat state lives on the player (adventure.hard.<territory>); only this player writes it.
const TR=()=>globalThis.RPG_TERRITORY_RAMP||err('Adventure rewards did not load. Reload the page.');
const validTerritory=id=>/^[1-9][0-9]{0,3}$/.test(String(id||''));
// v213 a hard-mode territory pays three times the coins. Firestore must allow it: until the v213 rules are published it pays the normal amounts.
async function territoryTimes(tid){const n=TR().times(tid);if(n===1)return 1;try{return await rulesStatus('v213')==='old'?1:n;}catch(_){return n;}}
async function territoryHard(b={}){
 const p=await currentPlayer(b),tid=String(b.territory||'');if(!validTerritory(tid))err('Invalid territory.');
 // v148.88 the player record we already have is current: this device writes Heat (v169: and keeps the copy up to date)
 const st=TR().state(p.player?.adventure?.hard?.[tid]);
 if(b.action==='fail'){
  const next=TR().afterFail(st);
  // v169 the player copy is kept up to date (was forgotten: the next request read the player again)
  try{await updateDoc(p.playerRef,{[`adventure.hard.${tid}`]:next});}catch(e){console.warn('Heat not saved:',e);forgetPlayer();}
  return {ok:true,territory:tid,...next,scale:TR().scaleFor(next.level)};
 }
 let firstDone=st.clears>0;if(!firstDone)try{firstDone=!!(await read('guildClaims',`${p.id}__territory-first-${tid}`));}catch(_){firstDone=false;} // v148.88 cleared before = first reward taken
 const n=await territoryTimes(tid);
 return {ok:true,territory:tid,...st,firstDone,coins:TR().coinsFor(st,firstDone,undefined,n),paidToday:TR().paidToday(st),scale:TR().scaleFor(st.level)};
}
// Only a completed, verified, non-duplicate run may write Mint progress.
// Save it with its receipt and wallet delta, including on a territory's first clear.
function mintCredit(player,b,base,firstTerritory=false){
 const level=b.mint;
 if(!level)return {amount:base,receipt:{},update:{},result:{}};
 const before=player.mintWins||0;
 if(!(player.recruitment.owned?.mint>0)||!['hard','super'].includes(level)||
    (level==='super'&&before<3))err('Mint or this difficulty is not unlocked on your Adventure Card.');
 const mintWins=Math.min(3,before+(b.mode==='normal'||b.mode==='territory'?1:0));
 const amount=firstTerritory?base:base*(level==='super'?5:2);
 return {amount,receipt:{mint:level},update:mintWins===before?{}:{mintWins},result:{mintBase:firstTerritory?null:base,mintWins,mintUnlocked:before<3&&mintWins===3}};
}
async function territoryClaim(p,b){
 const tid=String(b.stage_id||''),attemptId=String(b.attempt_id||'');
 if(!validTerritory(tid)||!guildUUID(attemptId))err('Invalid territory or attempt.');
 const correct=Math.max(1,Math.min(1000000,Math.trunc(Number(b.correct)||1))),incorrect=Math.max(0,Math.min(1000000,Math.trunc(Number(b.incorrect)||0)));
 const n=await territoryTimes(tid); // v213
 let nextHeat=null;
 const result=await runTransaction(db,async tx=>{
  const playerSnap=await tx.get(p.playerRef);
  if(!playerSnap.exists()||playerSnap.data().disabled)err('Player no longer active.');
  const d=playerSnap.data(),oldCoins=Number(d.recruitment?.coins);
  if(!Number.isSafeInteger(oldCoins)||oldCoins<0)err('Guild Coin wallet is invalid.');
  if(!(await tx.get(territoryRef(p.id,tid))).exists())err('Adventure clear not saved.');
  const firstRef=ref('guildClaims',`${p.id}__territory-first-${tid}`),first=await tx.get(firstRef);
  const st=TR().state(d.adventure?.hard?.[tid]);
  let refKey,amount,firstClear;
  if(!first.exists()){refKey=`territory-first-${tid}`;amount=TR().RAMP.firstCoins*n;firstClear=true;}
  else if(first.data().attemptId===attemptId)return {ok:true,awarded:0,coins:oldCoins,duplicate:true,firstClear:true};
  else{refKey=`territory-replay-${tid}-${attemptId}`;amount=TR().coinsFor(st,true,undefined,n);firstClear=false;}
  const receiptRef=ref('guildClaims',`${p.id}__${refKey}`);
  if((await tx.get(receiptRef)).exists())return {ok:true,awarded:0,coins:oldCoins,duplicate:true,firstClear};
  const credit=mintCredit(d,b,amount,firstClear);
  amount=credit.amount;
  if(oldCoins+amount>GUILD_MAX_BALANCE)err('Guild Coin storage limit reached.');
  tx.set(receiptRef,{...credit.receipt,publicId:p.id,claimKey:refKey,mode:'territory',coins:amount,correct,incorrect,runToken:null,stageId:tid,attemptId,firstClear,createdAt:serverTimestamp()});
  tx.update(p.playerRef,{...credit.update,'recruitment.coins':oldCoins+amount,'recruitment.lastClaimId':`${p.id}__${refKey}`});
  nextHeat=TR().afterClear(st,!firstClear);
  return {ok:true,awarded:amount,coins:oldCoins+amount,duplicate:false,firstClear,...credit.result};
 });
 // Heat goes up after the coins are safe (a separate write: the wallet rules allow only wallet fields there)
 // v169 the player copy is kept up to date (was forgotten: the next request read the player again)
 if(nextHeat){try{await updateDoc(p.playerRef,{[`adventure.hard.${tid}`]:nextHeat});}catch(e){console.warn('Heat not saved:',e);forgetPlayer();}}
 return {...result,heat:nextHeat?nextHeat.level:null,paidToday:nextHeat?nextHeat.paid:null,provisional:true,spendingEnabled:false};
}
// v169 Firebase saver: rewards for the same play used to be saved one player transaction each (Normal Mode: Guild
// Coins, then Battle Pass points; an Adventure territory: Battle Pass points for every stage). Rewards asked for within
// 200 ms of each other now share ONE transaction: one player read and one write in total. Each reward is still checked
// on its own (its key in recruitment.rewardKeys, so nothing pays twice) and the rules see the same kind of update.
const REWARD_BATCH_MS=200,REWARD_BATCH_COINS=4000; // the rules allow at most +4,000 coins in one save
let rewardBatch=null;
function rewardTx(p,step){ // step(player data so far) → {update,out} (a save) or {out} (nothing to save); may throw
 return new Promise((resolve,reject)=>{
  if(rewardBatch&&rewardBatch.p.id!==p.id){const old=rewardBatch;rewardBatch=null;clearTimeout(old.timer);void flushRewards(old);}
  if(!rewardBatch){const b={p,steps:[]};b.timer=setTimeout(()=>{if(rewardBatch===b)rewardBatch=null;void flushRewards(b);},REWARD_BATCH_MS);rewardBatch=b;}
  rewardBatch.steps.push({step,resolve,reject});
 });
}
async function flushRewards(b){
 let todo=b.steps;
 while(todo.length){
  let done=[],later=[],finalCoins=null,finalPass=null;
  try{
   await runTransaction(db,async tx=>{
    done=[];later=[];finalCoins=null;finalPass=null;
    const snap=await tx.get(b.p.playerRef);
    if(!snap.exists()||snap.data().disabled)err('Player no longer active.');
    const start=snap.data(),coins0=Number(start.recruitment?.coins)||0,update={};
    let d=start,sealed=false,saves=0;
    for(const s of todo){
     if(sealed){later.push(s);continue;}
     let r;try{r=s.step(d);}catch(e){done.push({s,error:e});continue;}
     if(!r?.update){done.push({s,out:r?.out});continue;}
     const next=applyPlayerWrite(d,{type:'update',data:r.update});
     if(next===undefined||next===null){ // not a plain update: save it alone
      if(saves){later.push(s);sealed=true;continue;}
      Object.assign(update,r.update);done.push({s,out:r.out,saved:true});saves++;sealed=true;continue;
     }
     if(saves&&Number(next.recruitment?.coins)-coins0>REWARD_BATCH_COINS){later.push(s);sealed=true;continue;}
     d=next;Object.assign(update,r.update);done.push({s,out:r.out,saved:true});saves++;
    }
    if(saves){tx.update(b.p.playerRef,update);const c=Number(d.recruitment?.coins);if(Number.isSafeInteger(c))finalCoins=c;if(update.pass)finalPass=d.pass;}
   });
  }catch(e){for(const s of todo)s.reject(e);return;}
  for(const x of done){
   if(x.error){x.s.reject(x.error);continue;}
   // every reward of this save reports the wallet and the Battle Pass as they are now (the last one's totals),
   // so the screens end up right whichever answer they handle last
   let out=x.out;
   // The end of this step lets the reward screen join adjacent wallet changes in either delivery order.
   if(out&&finalCoins!=null&&'coins' in out)out={...out,stepCoins:out.coins,coins:finalCoins};
   if(out&&finalPass&&out.missions)out={...out,pass:finalPass,missions:missionProgress(finalPass)};
   x.s.resolve(out);
  }
  todo=later;
 }
}
async function guildClaim(b){
 // v169 Firebase saver: Normal / Adventure coins only need who you are here (every one of these claims re-reads the
 // player inside its own transaction), so a player copy up to 10 minutes old is used, as Ranked and the Battle Pass
 // claim already do.
 const p=await currentPlayer(b,RANKED_COPY),mode=String(b.mode||'');
 if(!['normal','story','territory'].includes(mode))err('This mode does not earn Guild Coins.');
 if(mode==='territory')return territoryClaim(p,b); // v148.85
 if(!p.player.recruitment||!Number.isInteger(p.player.recruitment.coins))err('Guild Coin wallet is missing. Ask teacher to migrate this card.');
 const correct=Number(b.correct),incorrect=Number(b.incorrect);
 if(!Number.isSafeInteger(correct)||!Number.isSafeInteger(incorrect)||correct<0||incorrect<0||correct>1000000||incorrect>1000000||!correct)err('Invalid run answer counts.');
 let claimKey='',stageId='',runToken=null,attemptId=null;
 if(mode==='normal'){
  runToken=String(b.run_token||'');if(!guildUUID(runToken))err('Invalid ranked token.');
  // v148.9: the submitted run is verified once, inside the transaction below.
  claimKey=mode+'-'+runToken;
 }else{
  stageId=String(b.stage_id||'');attemptId=String(b.attempt_id||'');
  if(!validStageId(stageId)||!guildUUID(attemptId))err('Invalid Story stage or attempt.');
 }
 const firstKey=mode==='story'?`story-first-${stageId}`:null;
 if(mode==='normal'&&!b.mint&&await lean5()){ // v158.5 Normal Mode coins without a receipt record (one player read, one write)
  const rk='coin:'+claimKey,lr=localRun(runToken);
  if(!(lr&&lr.status==='submitted'&&lr.mode===mode&&lr.publicId===p.id))err('Complete and submit the full ranked run before claiming Guild Coins.');
  const amount=10+(correct*10>=9*(correct+incorrect)?5:0);
  const out=await rewardTx(p,d=>{ // v169 shares a save with this run's Battle Pass points
   const oldCoins=Number(d.recruitment?.coins);
   if(!Number.isSafeInteger(oldCoins)||oldCoins<0)err('Guild Coin wallet is invalid.');
   if(rewardKeys(d).includes(rk))return {out:{ok:true,awarded:0,coins:oldCoins,duplicate:true,firstClear:false}};
   if(oldCoins+amount>GUILD_MAX_BALANCE)err('Guild Coin storage limit reached.');
   return {update:{'recruitment.coins':oldCoins+amount,'recruitment.rewardKeys':withKey(d,rk)},
    out:{ok:true,awarded:amount,coins:oldCoins+amount,duplicate:false,firstClear:false}};
  });
  return {...out,provisional:true,spendingEnabled:false};
 }
 let result=await runTransaction(db,async tx=>{
  const playerSnap=await tx.get(p.playerRef);
  if(!playerSnap.exists()||playerSnap.data().disabled)err('Player no longer active.');
  const d=playerSnap.data(),oldCoins=Number(d.recruitment?.coins);
  if(!Number.isSafeInteger(oldCoins)||oldCoins<0)err('Guild Coin wallet is invalid.');
  let refKey=claimKey,amount=0,firstClear=false,receipt=null;
  if(mode==='story'){
   if(!hasClear(d.story,stageId)){
    const progress=await tx.get(territoryRef(p.id,territoryOf(stageId)));
    if(!hasClear(d.story,stageId,progress.data()?.stages))err('Adventure clear not saved.');
   }
   const firstRef=ref('guildClaims',`${p.id}__${firstKey}`),first=await tx.get(firstRef);
   if(!first.exists()){refKey=firstKey;firstClear=b.first_clear===true;amount=firstClear?20:5;}
   else if(first.data().attemptId===attemptId){return {ok:true,awarded:0,coins:oldCoins,duplicate:true,firstClear:true};}
   else{refKey=`story-replay-${stageId}-${attemptId}`;amount=5;}
  }else{
   // Recheck the actual submitted run inside the transaction (not only before it).
   const lr=await lean()?localRun(runToken):null;
   const run=lr?{exists:()=>true,data:()=>lr}:await tx.get(ref('sparkRuns',uid())); // v158.4 lean: this Chromebook's copy
   if(!run.exists()||run.data().status!=='submitted'||run.data().token!==runToken||run.data().mode!==mode||run.data().publicId!==p.id)err('Complete and submit the full ranked run before claiming Guild Coins.');
   const accurate=correct*10>=9*(correct+incorrect);
   amount=10+(accurate?5:0);
  }
  const receiptRef=ref('guildClaims',`${p.id}__${refKey}`);
  const prior=await tx.get(receiptRef);
  if(prior.exists())return {ok:true,awarded:0,coins:oldCoins,duplicate:true,firstClear:!!prior.data().firstClear};
  if(mode==='normal'&&rewardKeys(d).includes('coin:'+claimKey))return {ok:true,awarded:0,coins:oldCoins,duplicate:true,firstClear:false};
  const credit=mintCredit(d,b,amount);
  if(mode==='normal'&&b.mint)credit.update['recruitment.rewardKeys']=withKey(d,'coin:'+claimKey);
  amount=credit.amount;
  if(oldCoins+amount>GUILD_MAX_BALANCE)err('Guild Coin storage limit reached.');
  receipt={...credit.receipt,publicId:p.id,claimKey:refKey,mode,coins:amount,correct,incorrect,runToken,stageId,attemptId,firstClear,createdAt:serverTimestamp()};
  tx.set(receiptRef,receipt);
  tx.update(p.playerRef,{...credit.update,'recruitment.coins':oldCoins+amount,'recruitment.lastClaimId':`${p.id}__${refKey}`});
  return {ok:true,awarded:amount,coins:oldCoins+amount,duplicate:false,firstClear,...credit.result};
 });
 return {...result,provisional:true,spendingEnabled:false};
}
// Aura currency is separate from Guild Coins, so existing unverified earnings never turn into shards.
// v148.6: shards are kept per rarity (4★ = recruitment.shards, 5★ = shards5, 6★ = shards6) and only
// buy auras for operators of that rarity. Tier costs scale with how hard each rarity is to duplicate.
const AURA_COSTS={4:[0,3,6,12,24],5:[0,1,2,2,3],6:[0,1,1,1,2]};
const SHARD_FIELDS={4:'shards',5:'shards5',6:'shards6'};
const shardCount=v=>Math.max(0,Math.trunc(Number(v)||0));
const shardWallet=r=>({shards:shardCount(r?.shards),shards5:shardCount(r?.shards5),shards6:shardCount(r?.shards6)});
let rosterCache=null;
async function rosterCatalog(){
 if(!rosterCache)rosterCache=fetch('gacha_catalog.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Operator catalog unavailable.');return r.json();}).catch(e=>{rosterCache=null;throw e;});
 return rosterCache;
}
async function operatorRarity(id){if(id==="mint")return 6;const c=(await rosterCatalog()).characters||[];const r=Number(c.find(x=>x.id===id)?.rarity);return [4,5,6].includes(r)?r:4;}
const RETIRED_OPERATORS=new Set(['crimson_knight','silver_knight']); // Legacy IDs are excluded from the active roster.
function allowedOperatorIDs(d){return new Set(['mc',...Object.keys(d.recruitment?.owned||{}).filter(id=>auraId(id)&&!RETIRED_OPERATORS.has(id))]);}
function safeShowcase(list,allowed){
 const values=Array.isArray(list)?list:[];
 const first=allowed.has(values[0])?values[0]:'mc';
 const second=allowed.has(values[1])&&values[1]!==first?values[1]:'';
 return [first,second];
}
function sanitizedCosmetics(d){
 const raw=d.cosmetics||{},allowed=allowedOperatorIDs(d);
 const featured=allowed.has(raw.featured)?raw.featured:(allowed.has(d.character)?d.character:'mc');
 return {...raw,featured,showcase:safeShowcase(raw.showcase,allowed),background:'default'};
}
const auraId=id=>typeof id==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(id);
const auraOwned=(d,id)=>id!=='mc'&&allowedOperatorIDs(d).has(id);
async function auraChange(b){
 const p=await currentPlayer(b),id=String(b.character_id||''),action=String(b.action||'');
 const rarity=auraId(id)?await operatorRarity(id):4,field=SHARD_FIELDS[rarity];
 if(!auraId(id)||!['upgrade','equip'].includes(action))err('Unknown operator or action.');
 if(!auraOwned(p.player,id))err('You do not own that operator.');
 const target=Number(b.target);
 if(action==='equip'&&(!Number.isInteger(target)||target<0||target>4))err('Invalid aura tier.');
 const result=await runTransaction(db,async tx=>{
  const snap=await tx.get(p.playerRef);
  if(!snap.exists()||snap.data().disabled)err('Player card not active.');
  const d=snap.data();if(!auraOwned(d,id))err('You do not own that operator.');
  const shards=Number(d.recruitment?.[field]??0),auras=d.recruitment?.auras||{};
  if(!Number.isSafeInteger(shards)||shards<0||shards>100000000)err('Invalid shard balance.');
  const before=auras[id]||{level:0,equipped:0};
  if(!Number.isInteger(before.level)||!Number.isInteger(before.equipped)||before.level<0||before.level>4||before.equipped<0||before.equipped>before.level)err('Aura record is invalid.');
  let after,cost=0;
  // v148.9: the Collection guide gives every player ONE free first aura on a 4★ operator.
  const free=action==='upgrade'&&b.free===true;
  if(free&&(rarity!==4||before.level!==0||d.recruitment?.tutorialAuraFree===true))err('The free aura gift has already been used.');
  if(action==='upgrade'){
   if(before.level>=4)err('Gold Aura already unlocked.');
   const level=before.level+1;cost=free?0:AURA_COSTS[rarity][level];
   if(shards<cost)err(`Need ${cost-shards} more ${rarity}★ shard${cost-shards===1?'':'s'}.`);
   after={level,equipped:level};
  }else{
   if(target>before.level)err('That aura has not been unlocked.');
   if(target===before.equipped)err('That aura is already equipped.');
   after={level:before.level,equipped:target};
  }
  // One transaction: spend shards and upgrade the *one* owned character.
  const change={[`recruitment.auras.${id}`]:after,'recruitment.lastAuraCharacter':id,'recruitment.lastAuraAt':serverTimestamp()};
  if(free)change['recruitment.tutorialAuraFree']=true;
  if(cost>0)change[`recruitment.${field}`]=shards-cost;
  tx.update(p.playerRef,change);
  const wallet={...shardWallet(d.recruitment),[field]:shards-cost};
  return {ok:true,...wallet,rarity,auras:{...auras,[id]:after},level:after.level,equipped:after.equipped,spent:cost};
 }).catch(e=>{
  if(/permission|insufficient/i.test(String(e?.code||'')+' '+String(e?.message||'')))
   err('This aura change was blocked by the class Firebase rules. Ask your teacher to publish the latest Firestore rules — no shards were spent.');
  throw e;
 });return result;
}
// v161 name reset: the student types a new name in the game (Mode Select). The card gets the name first (the rules let
// a student name a card that has no name), then the player, then their own leaderboard entries ('v161' rules).
async function renameSelf(b){
 const n=name(b.name);if(!n)err('Type a name (1–20 characters).');
 forgetPlayer();const p=await currentPlayer(b);
 if(!needsName(p))return {ok:true,name:p.card?.username||p.player.username,unchanged:true};
 const was=String(p.player.nameReset?.was||'');
 if(n===p.player.username||(was&&n.toLowerCase()===was.toLowerCase()))err('Choose a different name from before.');
 const c=await read('cloudCards',p.session.code);
 if(!c||c.disabled||c.deleted||c.publicId!==p.id)err('Card session expired, disabled, or missing.');
 let final=n;
 if(c.username)final=c.username; // the teacher typed a name in the meantime: that name is used
 else{
  const update={username:n,registeredAt:serverTimestamp()};
  if(!c.grade){const g=String(p.player.grade||'');if(!['1','2','3'].includes(g))err('Ask your teacher to set your grade first.');update.grade=g;}
  await fsUpdateDoc(ref('cloudCards',p.session.code),update);
 }
 await updateDoc(p.playerRef,{username:final,'cosmetics.nickname':final});
 const known=cachedIdentity(uid());if(known)keepIdentity({...known,card:{...known.card,username:final}});
 forgetPlayer();window.RPG_NAME_RESET_PENDING=null;
 await namesOnBoards(p.id,final);
 return {ok:true,name:final,teacher_named:final!==n};
}
// Leaderboards: the stand-in name is replaced now when the 'v161' rules are published (otherwise with the next result).
async function namesOnBoards(id,final){
 // v169 only the Ranked (All Grades Challenge) board: the old Normal Mode score boards are no longer shown or kept
 // (was 3 score-record reads and 5 old board reads on every rename)
 try{const l=await read('rankLadder',id);
  const jobs=[];if(l&&l.name!==final)jobs.push(fsUpdateDoc(ref('rankLadder',id),{name:final,updatedAt:serverTimestamp()}));
  // the shared board that lists this player gets the new name too (entries only; the board's time stays)
  const season=l?.season,boards=season?[ref('ladderSnapshots',`s${season}`)]:[];
  const snaps=await Promise.all(boards.map(r=>getDocFromServer(r).catch(()=>null)));
  for(const sn of snaps){const e=sn?.exists()?sn.data().entries:null;if(!Array.isArray(e))continue;
   const key=sn.ref.path.startsWith('ladderSnapshots/')?'id':'public_id';
   if(e.some(x=>x?.[key]===id&&x.name!==final))jobs.push(fsUpdateDoc(sn.ref,{entries:e.map(x=>x?.[key]===id?{...x,name:final}:x)}));}
  await Promise.allSettled(jobs);}catch(_){}
 clearRankedMemo();forgetRankings();
}
// Mode Select asks every 5 minutes: a player copy older than 4 minutes is read again (at most 1 read per check).
async function nameCheck(b){const p=await currentPlayer(b,{maxAge:4*60000});return {ok:true,name_reset:needsName(p),name:shownName(p),was:String(p.player.nameReset?.was||'')};}
async function finishEmber(b){
 const p=await currentPlayer(b);
 if(!b.card_code||b.pid!==p.id||!window.RPG_EMBER)err('Reopen Adventure with the correct card.');
 return runTransaction(db,async tx=>{
  const snap=await tx.get(p.playerRef),player=snap.data();
  if(!player||player.disabled||!window.RPG_EMBER.owned(player))err('Claim Ember in Kurone Mail first.');
  if((player.ember?.runs||0)>b.base)return {ok:true,ember:player.ember,stale:player.ember.last!==b.id};
  const ember=window.RPG_EMBER.advance(player.ember,b);
  if(ember!==player.ember)tx.update(p.playerRef,{ember});
  return {ok:true,ember};
 });
}
async function profile(b,verifiedPlayer=null){
 const p=verifiedPlayer||await currentPlayer(b);
 // Shared with bootstrap and the subpages. A failed settings read cannot open the next season.
 const gate=await seasonState().catch(()=>({season:1,released:[]}));
 const original=p.player,rec=original.recruitment||{};
 const available=values=>Object.fromEntries(Object.entries(values||{}).filter(([id])=>window.RPG_SEASON?.usable(id,gate)??!LOCKED_IDS.has(id)));
 const d={...original,recruitment:{...rec,owned:available(rec.owned),auras:available(rec.auras)}};
 const owned=Object.keys(d.recruitment?.owned||{}).filter(id=>auraId(id)&&!RETIRED_OPERATORS.has(id));const safe=sanitizedCosmetics(d);
 return {ok:true,public_id:p.id,name:d.username,selected_character:safe.featured,cosmetics:safe,adventure:activeAdventure(d.adventure),tournament:d.tournament||{},collection:{owned:['mc',...owned],available:['mc',...owned]},recruitment:{coins:Math.max(0,Math.trunc(Number(d.recruitment?.coins)||0)),permits:0,pity_six:Math.max(0,Number(d.recruitment?.pity_six)||0),pity_five:Math.max(0,Number(d.recruitment?.pity_five)||0),featured_guarantee:!!d.recruitment?.featured_guarantee,ember:d.ember||null,mintWins:d.mintWins||0,status:'classroom-browser-reported',daily_claimed:d.recruitment?.lastDailyDate===getJstDate(),...shardWallet(d.recruitment),auras:d.recruitment?.auras||{},owned:Object.fromEntries(Object.entries(d.recruitment?.owned||{}).filter(([id])=>!RETIRED_OPERATORS.has(id)))},tutorial:d.tutorial||{version:1,step:5}};}

// Share one freshly verified account snapshot only within this login request.
// v148.63: teacher game-mode switches. Missing = open, so older setups keep every mode.
const FEATURE_KEYS=['normal','practice','adventure','ranked'];
function featureFlags(data){const f=data?.features&&typeof data.features==='object'?data.features:{};return Object.fromEntries(FEATURE_KEYS.map(k=>[k,f[k]!==false]));}
// v191 Season 2: systemConfig/current.season2 = {on:true, released:{<id>:true}, startedAt}. Missing = Season 1.
// Operators marked "season":2 in gacha_catalog.json join the Recruitment pool only once released, and cannot be
// used (battles, showcase, Ranked ghosts) before Season 2 starts. Students get it with the bootstrap they already load.
const LOCKED_IDS=new Set(['falcone','freya','proxy','strix','lappi','spite','atlas','atone','cadence','yvonne']);
function seasonInfo(){return {season:1,released:[]};}
function syncClassSeason(st){
 const before=window.RPG_SEASON?.state?.()?.season||1;
 try{
  const last=localStorage.getItem('rpgClassSeasonSeen');
  if((last==='2')!==(st.season===2)||before===2&&st.season===1){
   localStorage.removeItem(BANNER_KEY);localStorage.removeItem('rpgSparkPassCfg');
   passConfigCache=null;rankedConfigCache=null;clearRankedMemo();
  }
  localStorage.removeItem('rpgSeason');
  localStorage.setItem('rpgClassSeasonSeen',String(st.season));
 }catch(_){}
 window.RPG_SEASON?.set?.(st);
}
async function seasonState(fresh=false){
 let data=null;try{data=await sharedRead('systemConfig','current',fresh);}catch(e){syncClassSeason(seasonInfo(null));if(transportFailure(e)||isQuota(e))throw e;}
 const st=seasonInfo(data);syncClassSeason(st);
 return st;
}
const opSeason=c=>Number(c?.season)>=2?2:1;
const seasonPullable=(c,st)=>opSeason(c)<2||(st.season>=2&&st.released.includes(c.id));
// Teacher: change systemConfig/current.season2 (one transaction; like the mode switches it bumps the settings
// revision, and a class without per-mode revisions gets them pinned at today's value so no duel in progress is voided).
async function seasonPatch(fn){
 const target=ref('systemConfig','current');
 await runTransaction(db,async tx=>{
  const snap=await tx.get(target);if(!snap.exists())err('Firebase setup incomplete. Open Firebase setup on the Teacher Dashboard first.');
  const old=snap.data(),cur=old.season2&&typeof old.season2==='object'?old.season2:{};
  const next=fn({on:cur.on===true,released:{...(cur.released&&typeof cur.released==='object'?cur.released:{})},...(cur.startedAt?{startedAt:cur.startedAt}:{})});
  if(!next)return;
  const rev=Number(old.revision)||1,patch={season2:next,revision:rev+1,updatedAt:serverTimestamp()};
  if(!old.modeRevisions)patch.modeRevisions={normal:rev,challenge:rev,shared:rev};
  tx.update(target,patch);
 });
 forgetMeta();
}
// (limited Season 2 operators such as Cadence are Battle Pass rewards, so they have no Recruitment switch)
async function seasonRoster(){return ((await rosterCatalog()).characters||[]).filter(c=>opSeason(c)>=2&&!c.limited&&/^[a-z][a-z0-9_]{0,39}$/.test(c.id)&&[4,5,6].includes(c.rarity));}
async function seasonAdmin(b={}){
 await teacher();
 if(b.action&&b.action!=='load')err('This version cannot start Season 2. Upload the full game first.');
 return {ok:true,season:1,released:[],operators:[]};
}
async function bootstrapPlayer(b){
 const player=await currentPlayer(b),details=await profile(b,player);
 // Card identity lets a same-tab return to Mode Select skip a separate card check.
 const c=player.card,card=c?{ok:true,public_id:player.id,name:shownName(player),...(needsName(player)?{name_reset:true}:{}),grade:c.grade||null,card_code:player.session?.code||'',online:true,cloud:true}:null;
 let timer;
 try{
  // v148.63: the teacher's game-mode switches (Coming soon) ride along with the bootstrap.
  const [words,cfg]=await Promise.all([Promise.race([vocab({mode:'normal'},player),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),7500);})]).catch(()=>null),sharedRead('systemConfig','current').catch(()=>null)]);
  // v148.64: a card the teacher marked "Teacher access" sees every mode; closed ones are listed so
  // the game can mark them as hidden from students.
  const flags=featureFlags(cfg);
  const features=player?.player?.staffBypass===true?{...Object.fromEntries(FEATURE_KEYS.map(k=>[k,true])),bypass:true,closed:FEATURE_KEYS.filter(k=>!flags[k])}:flags;
  const season=seasonInfo(cfg);try{window.RPG_SEASON?.set?.(season);}catch(_){}
  return {ok:true,card,profile:details,progress:{ok:true,...details.adventure},vocab:words,features,season}; // v191
 }finally{clearTimeout(timer);}
}
// Each new profile has tutorial.version=0. Profiles created in older builds do not,
// and are treated as previously onboarded, avoiding forced replay for existing students.
async function tutorialState(b={}){
 const p=await currentPlayer(b),t=p.player.tutorial||{version:1,step:5};
 return {ok:true,version:Number(t.version)||0,step:Math.max(1,Math.min(5,Number(t.step)||1)),complete:Number(t.version)>=1,
  tutorialClaimed:!!p.player.recruitment?.tutorialClaimed,
  lastDraw:p.player.recruitment?.lastDrawResults||[],lastDrawMode:p.player.recruitment?.lastDrawMode||null};
}
async function tutorialProgress(b={}){
 const p=await currentPlayer(b),step=Math.trunc(Number(b.step)),now=p.player.tutorial||{version:1,step:5};
 if(Number(now.version)>=1)return {ok:true,complete:true,step:5};
 if(!Number.isInteger(step)||step<1||step>5)err('Invalid tutorial stage.');
 if(step>Number(now.step)+1)err('Complete the previous lesson first.');
 if(step===5&&!p.player.recruitment?.tutorialClaimed)err('Complete the free first 10-pull before finishing the tutorial.');
 if(step<=Number(now.step))return {ok:true,step:now.step,complete:false,alreadySaved:true};
 const next=step===5?{version:1,step:5,updatedAt:serverTimestamp()}:{version:0,step,updatedAt:serverTimestamp()};
 await updateDoc(p.playerRef,{tutorial:next});return {ok:true,step,complete:step===5};
}
// v127: optional, independent Story help flags. Preserve the existing onboarding map.
async function squadTutorialProgress(b={}){
 const kind=b.guide;
 if(!['squadAssembly','squadKnockout','pauseGuide','collectionGuide','rankedTutorial'].includes(kind))err('Invalid guide.');
 const p=await currentPlayer(b);
 if(p.player.tutorial?.[kind]===true)return {ok:true,alreadySaved:true};
 if(p.player.tutorial){await updateDoc(p.playerRef,{[`tutorial.${kind}`]:true});}
 else{await updateDoc(p.playerRef,{[`tutorial.${kind}`]:true,'tutorial.version':1,'tutorial.step':5});}
 return {ok:true};
}
async function recruitmentState(b={}){
 const p=await currentPlayer(b),r=p.player.recruitment||{};
 // v158.3 Firebase saver: the old daily-claim check (one guildClaims read per Recruitment / Collection visit) is gone;
 // its answer was no longer used since the daily free 10-pull was retired (v148.16).
 return {ok:true,coins:Math.max(0,Math.trunc(Number(r.coins)||0)),...shardWallet(r),pity_six:Number(r.pity_six)||0,pity_five:Number(r.pity_five)||0,featured_guarantee:!!r.featured_guarantee,
   // v148.16: the daily free 10-pull was replaced by the Battle Pass (coins per tier) and the beginner bonus.
   dailyClaimed:false,dailyEligible:false,beginner:Number(p.player.tutorial?.version??1)>=1?beginnerReady(p.player.adventure?.xp,r.beginnerClaims):{...beginnerReady(0,r.beginnerClaims),ready:0},tutorialClaimed:!!r.tutorialClaimed,
   lastDrawId:r.lastDrawId||null,lastDrawMode:r.lastDrawMode||null,lastDrawResults:r.lastDrawResults||[],season:await seasonState()}; // v191
}
async function recruitmentPull(b={}){
 // v148.49: a card scanned in another tab must not make the pull's receipt fail the rules. v158.3: the remembered
 // card is shared by every tab (localStorage) and replaced the moment another card is scanned, so only the
 // player is re-read here (2 reads fewer per pull).
 // v169 Firebase saver: a paid pull only needs who you are before its transaction (which re-reads the player), so it
 // keeps this Chromebook's player copy (up to 10 minutes, like Ranked) unless another tab has signed in with a
 // different card since. Free pulls still read the player first (was: every pull did, one extra read per pull).
 const mode=String(b.mode||'paid');if(!['paid','tutorial','beginner'].includes(mode))err('Unknown recruitment mode.');
 const paid=mode==='paid';
 if(!paid||!await sameCardEverywhere())forgetPlayer();
 const p=await currentPlayer(b,paid?RANKED_COPY:{});
 const count=Number(b.count);if(![1,10].includes(count))err('Use single or ten pulls.');
 if(mode!=='paid'&&count!==10)err('Only ten-pulls are free.');
 const roster=await rosterCatalog();
 // Limited (Battle Pass) operators are never in the recruitment pool.
 // v191 Season 2 operators only once the teacher has released them (the featured one counts as released).
 const config=await studentBanners(),season=await seasonState();
 const featured=String(config.banners?.[0]?.featured_character_id||roster.featured_character_id||'tavi');
 const pool=(roster.characters||[]).filter(c=>[4,5,6].includes(c.rarity)&&!c.limited&&/^[a-z][a-z0-9_]{0,39}$/.test(c.id)&&
  (seasonPullable(c,season)||(c.id===featured&&season.season>=2)));
 if(!pool.some(c=>c.id===featured&&c.rarity===6))err('The featured 6-star operator is missing from the roster.');
 const date=getJstDate(),now=Date.now();
 const clientId=String(b.request_id||'');
 const beginnerNo=Math.max(0,Math.trunc(Number(p.player.recruitment?.beginnerClaims)||0))+1;
 const drawId=(mode==='paid'&&/^p[a-z0-9-]{10,55}$/.test(clientId)?clientId:mode==='paid'?`p${now.toString(36)}${Math.random().toString(36).slice(2,11)}`:mode==='beginner'?`beginner-${beginnerNo}`:`daily-${date}`);
 const receiptId=`${p.id}__${drawId}`;
 const receiptRef=ref('recruitmentDraws',receiptId);
 // The transaction handles race conditions and duplicate free claims across devices.
 const pullMeta={dupHigh:false};
 const out=await runTransaction(db,async tx=>{
  const [snapshot,prior]=await Promise.all([tx.get(p.playerRef),tx.get(receiptRef)]);
  pullMeta.dupHigh=false;
  if(!snapshot.exists())err('Player not found.');
  const d=snapshot.data(),r=d.recruitment||{},t=d.tutorial||{version:1,step:5};
  if(prior.exists()){
   const saved=prior.data();
   // A reused request ID must never silently return a different pull or another player's receipt.
   if(saved.publicId!==p.id||saved.mode!==mode||saved.count!==count)err('This request belongs to another recruitment. Please retry the original pull.');
   return {ok:true,replayed:true,results:saved.results||[],coins:r.coins,pity_six:r.pity_six,...shardWallet(r),drawId:receiptId};
  }
  if(mode==='tutorial'&&(Number(t.version)>=1||Number(t.step)!==4||r.tutorialClaimed))err('Complete the tutorial boss before the free 10-pull.');
  if(mode!=='tutorial'&&Number(t.version)<1)err('Complete your first-time tutorial before normal Recruitment.');
  if(mode==='tutorial'&&r.lastDailyDate===date)err('Your free 10-pull was already claimed today.');
  const claimedBeginner=Math.max(0,Math.trunc(Number(r.beginnerClaims)||0));
  if(mode==='beginner'){
   if(claimedBeginner>=BEGINNER_XP.length)err('All beginner bonus pulls have been claimed.');
   if(Number(t.version)<1)err('Finish the tutorial first.');
   if(claimedBeginner+1!==beginnerNo)err('Your beginner bonus changed on another device. Please reopen Recruitment.');
   if(!(Number(d.adventure?.xp)>=BEGINNER_XP[claimedBeginner]))err(`Reach Lv.${BEGINNER_LEVELS[claimedBeginner]} for your next free 10-pull.`);
  }
  const spent=mode==='paid'?count*100:0,coins=Math.max(0,Math.trunc(Number(r.coins)||0));
  if(coins<spent)err(`Need ${spent-coins} more Guild Coins.`);
  const roll=makePull({count,owned:r.owned||{},pitySix:r.pity_six,pityFive:r.pity_five,featuredGuarantee:r.featured_guarantee,featuredId:featured,catalog:pool});
  const results=roll.results.map(x=>({id:x.id,rarity:x.rarity,duplicate:x.duplicate,shards:x.shards,featured:x.featured}));
  const next={...r,coins:coins-spent,owned:roll.owned,pity_six:roll.pitySix,pity_five:roll.pityFive,featured_guarantee:roll.featuredGuarantee,
   shards:shardCount(r.shards)+roll.shardsByRarity[4],lastDrawId:receiptId,lastDrawMode:mode,lastDrawResults:results,lastDrawAt:serverTimestamp(),
   recent:[...results,...(r.recent||[])].slice(0,10)};
  // v148.9: only touch the 5★/6★ pools when they exist or change, so pulls still pass
  // older (pre-v148.6) rules unless a 5★/6★ duplicate actually needs the new pools.
  const extra={};
  for(const [k,n] of [['shards5',5],['shards6',6]]){
   if(roll.shardsByRarity[n]>0||k in r)next[k]=shardCount(r[k])+roll.shardsByRarity[n];
   if(roll.shardsByRarity[n]>0){extra['shardsEarned'+n]=roll.shardsByRarity[n];pullMeta.dupHigh=true;}
  }
  if(mode==='tutorial'){next.lastDailyDate=date;next.tutorialClaimed=true;}
  if(mode==='beginner')next.beginnerClaims=claimedBeginner+1;
  tx.update(p.playerRef,{recruitment:next});
  tx.set(receiptRef,{publicId:p.id,mode,count,spent,coinsBefore:coins,coinsAfter:next.coins,results,shardsEarned:roll.shardsByRarity[4],...extra,featuredId:featured,dateJst:date,createdAt:serverTimestamp()});
  return {ok:true,replayed:false,results,coins:next.coins,pity_six:next.pity_six,...shardWallet(next),drawId:receiptId};
 }).catch(async e=>{
  // v148.49: say exactly what went wrong, so the teacher can tell rules / quota / network apart.
  const code=String(e?.code||''),text=code+' '+String(e?.message||'');
  const tag=`[${mode} ×${count}${pullMeta.dupHigh?' · 5★/6★ dupe':''} · ${p.id}]`;
  if(/permission|insufficient/i.test(text)){
   const rules=await rulesStatus();
   try{const s=await read('cardSessions',uid());if(s?.publicId!==p.id)err(`This Chromebook switched to another Adventure Card (${s?.publicId||'none'}) while Recruitment was open. Reload the page and try again. No coins were spent. ${tag}`);}catch(x){if(/switched to another/.test(x?.message||''))throw x;}
   if(rules==='old')err(`The class Firebase rules are out of date, so Recruitment is blocked. Ask your teacher to publish the newest rules file. No coins were spent. ${tag}`);
   err(`Recruitment was blocked by the Firebase rules (rules are up to date). No coins were spent. Please show your teacher this message: permission-denied ${tag}`);
  }
  if(/resource-exhausted|quota/i.test(text))err(`The class Firebase has used up today's free quota. It resets every day at about 4–5 pm Japan time. No coins were spent. ${tag}`);
  if(/aborted|unavailable|deadline|network|failed to fetch|offline/i.test(text))err(`The connection was too busy to finish the pull. Wait a few seconds and try again. No coins were spent. ${tag}`);
  throw e;
 });
 // Merge display metadata from versioned roster, never from user content.
 return {...out,results:(out.results||[]).map(x=>({...x,...(pool.find(c=>c.id===x.id)||{})}))};
}
/* v148.16 Battle Pass. Points come from finished runs (Normal / All Grades clears, Adventure
 * stage clears); every tier pays Guild Coins. One receipt per run, so a run can only count once.
 * Season settings (season number, limited 6★ and its tier) are teacher-edited in passConfig/current. */
let passConfigCache=null;
const PASS_DEFAULT_LIMITED='heart';
// ---- v148.25 Ranked ladder (All Grades Challenge) --------------------------------------
// rankLadder/{publicId}: one small document per player and season (RP, games, rolling average).
// ladderSnapshots/s{season}: every player of the season in one document, rebuilt by the first
// viewer after 10 minutes, so opening the Ranked screen normally costs 2 reads.
const LADDER_CACHE_KEY='rpgSparkLadder';
const ladderEntry=(id,d)=>d?{id,name:d.name,grade:d.grade||'',icon_id:d.icon_id,season:d.season,rp:d.rp,games:d.games,avg:d.avg,best:d.best||0,...(d.day?{day:d.day,dayGames:d.dayGames|0}:{})}:null;
// v184 · Keep the ranking calculation in this module. Never persist classmates
// in session storage or return their standings to a student page.
let rankedMemo=null;
function clearRankedMemo(){
 rankedMemo=null;
 try{sessionStorage.removeItem(LADDER_CACHE_KEY);sessionStorage.removeItem(RANK_CACHE_KEY);}catch(_){}
}
clearRankedMemo();
function ladderCache(){return rankedMemo;}
function keepLadder(v){rankedMemo={...v,at:Date.now()};}
function defenceTotals(row,season){
 const {earned,lost}=rankedTotals(row,season);
 return {earned,lost,reset:resetStamp()};
}
function personalRank(data){
 const {me,me_id,season,endsAt,rules,builtAt,defence}=data;
 if(!me||me.id!==me_id)throw Error('Rank unavailable.');
 return {ok:true,me:{...me},me_id,season,endsAt,rules,builtAt,defence,
  away:(data.away||[]).map(({d,t})=>({d,t}))};
}
// v148.90 one rebuilder at a time: a rebuild reads every ladder entry of the season, so when the board
// expires while a whole class opens Ranked, only the student who claims the 60 s lease rebuilds it; everyone
// else keeps the previous board (at most a few minutes older). Old rules (no lease fields) → rebuild as before.
const LEASE_MS=60000;
const leaseActive=s=>!!(s?.leaseUntil?.toMillis&&s.leaseUntil.toMillis()>Date.now());
const DAY_MARK='v148-91';
async function claimBoardLease(season){
 const r=ref('ladderSnapshots',`s${season}`);
 try{
  return await runTransaction(db,async tx=>{
   const cur=await tx.get(r),d=cur.exists()?cur.data():null;
   if(!d||!Array.isArray(d.entries))return 'mine'; // no board yet: build it
   if(d.builtAt?.toMillis&&Date.now()-d.builtAt.toMillis()<RANKED.snapshotMs)return {fresh:d}; // someone just rebuilt it
   if(leaseActive(d))return 'busy';
   tx.update(r,{leaseUntil:Timestamp.fromMillis(Date.now()+LEASE_MS),leaseBy:uid()});
   return 'mine';
  });
 }catch(e){
  if(/permission|insufficient/i.test(String(e?.code||'')+' '+String(e?.message||'')))return 'mine'; // rules not published yet
  return 'busy'; // contention: another student got the lease first
 }
}
let boardVersion=0,boardSaved=0;
async function ladderBoard(season,force=false,version=boardVersion){
 const epoch=connectionEpoch;
 let snap=null;try{snap=await read('ladderSnapshots',`s${season}`);}catch(e){if(transportFailure(e)||isQuota(e))throw e;snap=null;}
 const fresh=snap&&Array.isArray(snap.entries)&&snap.builtAt?.toMillis&&Date.now()-snap.builtAt.toMillis()<RANKED.snapshotMs;
 if(fresh&&!force)return {entries:snap.entries,builtAt:snap.builtAt.toMillis()};
 const stale=snap&&Array.isArray(snap.entries)&&snap.builtAt?.toMillis?{entries:snap.entries,builtAt:snap.builtAt.toMillis()}:null;
 if(stale&&!force){
  if(leaseActive(snap))return stale;
  const c=await claimBoardLease(season);
  if(c?.fresh)return {entries:c.fresh.entries,builtAt:c.fresh.builtAt.toMillis()};
  if(c!=='mine')return stale;
 }
 // v158.3 Firebase saver: a rebuild reads only the entries saved since the last board (2-minute overlap) and merges
 // them in, instead of every entry of the season. A full rebuild still runs when there is no board, when it is
 // forced, or when the board is over 2 hours old (catches teacher renames, which do not change updatedAt).
 let entries=null;
 const base=snap&&Array.isArray(snap.entries)&&snap.season===season&&snap.builtAt?.toMillis?snap:null;
 if(base&&!force&&Date.now()-base.builtAt.toMillis()<2*60*60000){
  try{const since=Timestamp.fromMillis(base.builtAt.toMillis()-2*60000);
   const d=await getDocsFromServer(query(collection(db,'rankLadder'),where('updatedAt','>',since)));
   const merged=new Map(base.entries.map(e=>[e.id,e]));
   for(const x of d.docs){const v=x.data();if(v?.season===season)merged.set(x.id,ladderEntry(x.id,v));else merged.delete(x.id);}
   entries=[...merged.values()].filter(Boolean).sort((a,b)=>b.rp-a.rp).slice(0,RANKED.maxEntries);
  }catch(e){if(transportFailure(e)||isQuota(e))throw e;entries=null;console.info('Ranked board: full rebuild',e?.message||e);}
 }
 if(!entries){
  // Rebuild: every ladder entry of this season (single-field query, no index needed).
  const d=await getDocsFromServer(query(collection(db,'rankLadder'),where('season','==',season)));
  entries=d.docs.map(x=>ladderEntry(x.id,x.data())).sort((a,b)=>b.rp-a.rp).slice(0,RANKED.maxEntries);
 }
 if(version<boardSaved)return {entries,builtAt:Date.now()};
 if(epoch!==connectionEpoch)throw netError('Connection interrupted. Please try again.');
 try{await setDoc(ref('ladderSnapshots',`s${season}`),{season,entries,builtAt:serverTimestamp()});}catch(_){/* rules not published yet, or just rebuilt */}
 return {entries,builtAt:Date.now()};
}
async function rankedLadder(b={}){
 const version=++boardVersion,epoch=connectionEpoch;
 const p=await currentPlayer(b,RANKED_COPY),season=await rankedSeason(!!b.fresh);
 const cached=ladderCache();
 if(!b.fresh&&cached&&cached.season===season&&cached.me_id===p.id&&Date.now()-cached.at<180000)return cached; // v148.36: 3 min (own results update it right away)
 const [board,mine]=await Promise.all([ladderBoard(season,!!b.rebuild,version),read('rankLadder',p.id).catch(e=>{if(transportFailure(e)||isQuota(e))throw e;return null;})]);
 const entries=board.entries.filter(e=>e.id!==p.id);
 const me=mine&&mine.season===season?ladderEntry(p.id,mine):null;
 // v148.35 after Next Season, show the carried-over RP before the first run of the season
 const carryRp=!me&&mine&&rankedConfigCache?.carry&&mine.season===season-1?softRP(mine.rp):null;
 if(me)entries.push(me);
 const list=rankedStandings(entries,season);
 // v158.4 ghost defence log (what your ghost won or lost while you were away), this season only
 const away=mine&&mine.season===season&&mine.away&&Array.isArray(mine.away.log)?mine.away.log.filter(x=>x&&Number.isFinite(Number(x.d))).map(x=>({d:Math.trunc(Number(x.d)),t:Math.trunc(Number(x.t))||0})):[];
 const out={ok:true,away,defence:defenceTotals(mine,season),awayCap:rankedConfigCache?.awayCap??RANKED.awayCap,season,endsAt:rankedConfigCache?.endsAt??null,me_id:p.id,me:list.find(e=>e.id===p.id)||{id:p.id,name:p.player.username,icon_id:mine?.icon_id||'mc',season,rp:carryRp??RANKED.startRP,games:0,avg:0},
  entries:list,builtAt:board.builtAt,rules:RANKED};
 if(epoch!==connectionEpoch)throw netError('Connection interrupted. Please try again.');
 if(version>boardSaved){boardSaved=version;keepLadder(out);}
 return out;
}
// ---- v148.71 Ghost duels ----------------------------------------------------------------------
// duelGhosts/{publicId}: each player's newest good duel (2 operators + when each word was typed).
// Read current ladder ratings in pages and load replays only for eligible opponents.
const DUEL_MARK='v148-71';
// Keep the chosen opponent's position fixed from match confirmation to results.
// The lobby already has the other entries. Reuse them and refresh the two
// participants from matchmaking, including the game count used for ties.
async function duelPosition(me,peer,season,reset){
 const cached=ladderCache();
 const current=cached?.me_id===me.id&&cached.season===season&&cached.defence?.reset===reset&&
  Array.isArray(cached.entries)&&Date.now()-cached.builtAt<RANKED.snapshotMs;
 // A search can also start before the lobby has filled its in-memory cache.
 // Reuse the existing season snapshot in that case. Only the lobby rebuilds it.
 let rows=current?cached.entries:null;
 if(!rows){
  const snapshot=await read('ladderSnapshots','s'+season);
  if(snapshot?.season===season&&Array.isArray(snapshot.entries)&&snapshot.builtAt?.toMillis?.()>=reset){
   rows=snapshot.entries;
  }else{
   const list=await getDocsFromServer(query(collection(db,'rankLadder'),where('season','==',season)));
   rows=list.docs.map(doc=>ladderEntry(doc.id,doc.data()));
  }
 }
 const others=rows.filter(e=>e&&e.id!==peer.id&&e.id!==me.id);
 const ranked=rankedStandings([...others,me,peer],season);
 return ranked.find(e=>e.id===peer.id)?.position??null;
}
const ghostOut=(id,d)=>({id,season:d.season,ops:d.ops,w:d.w,swap:d.swap,dur:d.dur});
// Rank by live ladder RP. Recording.rating is a snapshot and can lag ghost defence.
// Keep only public opponent IDs and counters on this device, scoped by player and season.
const duelHistoryMemory=new Map();
const duelHistoryKey=(id,season,reset)=>'rpgDuelRotation:'+id+':'+season+':'+reset;
function rotationFor(key){
 let h=duelHistoryMemory.get(key);
 try{
  const disk=JSON.parse(localStorage.getItem(key)||'null');
  if(disk&&Array.isArray(disk.rows)&&(!h||disk.seq>=h.seq))h=disk;
 }catch(_){}
 const rows=new Map();
 for(const r of (h?.rows||[]).slice(-RANKED.maxEntries)){
  if(/^P\d{6,}$/.test(r?.id)&&Number.isSafeInteger(r.at)&&r.at>0)rows.set(r.id,{id:r.id,at:r.at,losses:Math.max(0,Math.min(2,r.losses|0))});
 }
 return {seq:Number.isSafeInteger(h?.seq)?h.seq:0,rows};
}
function noteDuel(id,season,reset,opponent,won){
 if(!opponent||opponent===id||!/^P\d{6,}$/.test(opponent))return;
 const key=duelHistoryKey(id,season,reset),h=rotationFor(key),old=h.rows.get(opponent);
 h.rows.delete(opponent);
 h.rows.set(opponent,{id:opponent,at:++h.seq,losses:won?0:Math.min(2,(old?.losses||0)+1)});
 const record={seq:h.seq,rows:[...h.rows.values()].slice(-RANKED.maxEntries)};
 duelHistoryMemory.set(key,record);
 try{localStorage.setItem(key,JSON.stringify(record));}catch(_){}
}
function duelPace(g,season){
 if(!g||g.season!==season||!Array.isArray(g.ops)||g.ops.length!==2||
    !g.ops.every(op=>typeof op==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(op)&&(!window.RPG_DUEL?.OP_IDS||window.RPG_DUEL.OP_IDS.includes(op))&&
     (window.RPG_SEASON?.usable(op)??!LOCKED_IDS.has(op)))|| // v199 reject locked ghost operators before Season 2
    !Number.isInteger(g.dur)||g.dur<=0||g.dur>600||!Array.isArray(g.w)||g.w.length<20||g.w.length>1000)return 0;
 let correct=0,last=-1;
 for(const event of g.w){
  if(!Number.isInteger(event)||event<0||event>24003)return 0;
  const tick=Math.floor(event/4);
  if(tick<last||tick>g.dur*10+5)return 0;
  last=tick;correct+=event&1;
 }
 const rate=correct/Math.max(20,g.dur);
 return correct>=8&&rate<5?rate:0;
}
const resetStamp=()=>rankedConfigCache?.resetAt?.toMillis?.()||0;
const teacherGainOf=cfg=>cfg?.gain==='normal'?'normal':'half';
const teacherGainRef=()=>ref('cloudConfig','rankedTeacherRP');
async function readTeacherGain(){return teacherGainOf(await read('cloudConfig','rankedTeacherRP'));}
async function duelFind(b={}){
 if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('shared'))err('現在、ゲームはロックされています');
 const epoch=connectionEpoch,owner=uid(),started=Date.now();
 const info=await rankedSeasonInfo(true);if(info.closed)return {ok:true,ghost:null,closed:true,endsAt:info.endsAt,season:info.season,why:'closed'};
 const season=info.season,reset=resetStamp(),carry=rankedConfigCache?.carry;
 const account=await currentPlayer(b,RANKED_COPY),id=account.id;
 const [mine,gain]=await Promise.all([read('rankLadder',id),account.player.grade==='t'?readTeacherGain():'normal']);
 const me=mine?.season===season?ladderEntry(id,mine):{id,games:0,rp:carry&&mine?.season===season-1?softRP(mine.rp):RANKED.startRP};
 const myRp=me.rp,halfGain=account.player.grade==='t'&&gain==='half';
 const result={ok:true,ghost:null,me,season,reset,halfGain};
 const today=getJstDate(),trainingWins=trainingToday(mine,today);
 const teacher=account.player.grade==='t',{recovering,streak}=duelForm(mine,season,teacher);
 // Use the same calculation in the VS window and the save transaction.
 function preview(rating,bot){
  const opts={teacher,halfGain,trainingWins,recovering};
  const win=quoteDuel(myRp,rating,true,bot,opts),loss=quoteDuel(myRp,rating,false,bot,opts);
  return {win:win.delta,loss:loss.delta,bonus:win.bonus,softCap:win.softCap,shield:loss.bonus,trainingWins,
   ...(bot?{trainingScale:trainingScale(streak,recovering)}:{})};
 }
 function training(why){return {...result,why,stakes:preview(myRp,true)};}
 const n=mine?.day===today?Number(mine.dayGames)||0:0;
 if(n>=RANKED.dailyDuels)return {ok:true,ghost:null,me,rest:true,why:'rest',today:n,cap:RANKED.dailyDuels};
 const duelRules=await rulesStatus(DUEL_MARK);
 if(duelRules==='unknown')throw netError('Could not verify duel settings. Try again.');
 if(duelRules!=='current')return {...training('rules'),rules:'old'};
 const history=rotationFor(duelHistoryKey(id,season,reset));
 const pace=Number(b.pace)>0&&Number(b.pace)<5?Number(b.pace):0;
 const lowerRange=pace?RANKED.belowMax:RANKED.belowStandard;
 // A placement run has no waiting for falling words. It can set a ceiling
 // for a first duel, but shouldn't exclude slower replays on that basis.
 const ceiling=pace||(Number(b.placement)>0&&Number(b.placement)<5?Number(b.placement):0);
 const seen=new Set([id]),deferred=[],repeat=[],protectedPool=[];
 let why='top';
 function checkSearch(){
  if(typeof b.cancelled==='function'&&b.cancelled())throw Error('Match search cancelled.');
  if(epoch!==connectionEpoch||owner!==uid()||Date.now()-started>11000)throw netError('Search interrupted. Try again.');
 }
 // Read only the recordings we need. Look past missing, old and incompatible ghosts.
 async function choose(list){
  for(let i=0;i<list.length;i+=2){
   checkSearch();
   const pair=list.slice(i,i+2);
   const ghosts=await Promise.all(pair.map(e=>read('duelGhosts',e.id)));
   checkSearch();
   for(let k=0;k<pair.length;k++){
    const e=pair[k],g=ghosts[k];
    if(g?.public_id&&g.public_id!==e.id)continue;
    const gp=duelPace(g,season);
    if(!gp)continue;
    if((ceiling&&gp>ceiling*2)||(pace&&gp<pace*0.75)){why='pace';continue;}
    // Widen only when both sides have comparable in-duel typing data.
    if(myRp-e.rp>RANKED.belowStandard&&(!pace||Math.abs(gp-pace)>pace*RANKED.closePace+1e-9)){why='pace';continue;}
    const position=await duelPosition(me,e,season,reset);
    checkSearch();
    if(info.endsAt&&Date.now()>=info.endsAt)return {...result,closed:true,endsAt:info.endsAt,why:'closed'};
    return {...result,why:e.rp>myRp?'above':e.rp<myRp?'below':'equal',stakes:preview(e.rp,false),ghost:{...ghostOut(e.id,g),rating:e.rp,position}};
   }
  }
  return null;
 }
 const oldest=(x,y)=>x.at-y.at||Math.abs(x.rp-myRp)-Math.abs(y.rp-myRp)||x.id.localeCompare(y.id);
 // Strictly higher ratings first. Query ties separately so a wall of tied players
 // cannot hide anyone above. A snapshot cursor also handles a page of identical RP.
 // One descending range query covers the lower bands. Finish each
 // band, including its rotated candidates, before widening the search.
 for(const comparison of ['>','==','<']){
  const lower=comparison==='<';
  if(lower&&myRp<=0)continue;
  let band=1;
  let cursor=null;
  do{
   checkSearch();
   const size=cursor?16:6;
   const q=query(collection(db,'rankLadder'),where('rp',comparison,myRp),
     orderBy('rp',lower?'desc':'asc'),...(cursor?[startAfter(cursor)]:[]),
     ...(lower?[endAt(Math.max(0,myRp-lowerRange))]:[]),limit(size));
   const {docs}=await readWithDeadline(getDocsFromServer(q),9000);
   checkSearch();
   const fresh=[];
   for(const snap of docs){
    const e=snap.data();
    if(seen.has(snap.id)||!/^P\d{6,}$/.test(snap.id)||e.season!==season||!(e.games>0)||!Number.isInteger(e.rp)||e.rp<0||e.rp<myRp-lowerRange)continue;
    if(lower){
     const nextBand=Math.ceil((myRp-e.rp)/RANKED.belowStep);
     if(nextBand>band){
      const closer=await choose(fresh.splice(0))||await choose(deferred.splice(0).sort(oldest));
      if(closer)return closer;
      band=nextBand;
     }
    }
    seen.add(snap.id);
    if(why==='top')why='no-ghost';
    const past=history.rows.get(snap.id),row={id:snap.id,rp:e.rp,name:e.name,games:e.games,season,at:past?.at||0};
    if(past?.losses>=2)protectedPool.push(row);
    else if(past&&past.at===history.seq)repeat.push(row);
    else if(past)deferred.push(row);
    else fresh.push(row);
   }
   const found=await choose(fresh);
   if(found)return found;
   cursor=docs.length===size?docs.at(-1):null;
  }while(cursor);
  const rotated=await choose(deferred.splice(0).sort(oldest));
  if(rotated)return rotated;
 }
 // Prefer even a rematch over a two-loss pairing. If everybody is protected,
 // rotate the least recently played first instead of stranding the student.
 return await choose(repeat)||await choose(protectedPool.sort(oldest))||training(why);
}
async function duelGhostSave(b={}){
 if((await rulesStatus(DUEL_MARK))!=='current')return {ok:false,skipped:'rules'};
 const p=await currentPlayer(b,RANKED_COPY),season=await rankedSeason();
 const ops=(Array.isArray(b.ops)?b.ops:[]).map(String).filter(x=>/^[a-z][a-z0-9_]{0,39}$/.test(x)).slice(0,2);
 const w=(Array.isArray(b.w)?b.w:[]).filter(v=>Number.isInteger(v)&&v>=0&&v<=24004).slice(0,1000);
 if(ops.length!==2||w.length<20)return {ok:false,skipped:'short'};
 const doc={public_id:p.id,uid:uid(),name:p.player.username,grade:p.player.grade||null,season,
  rating:Math.max(0,Math.min(5000,Math.trunc(Number(b.rating??RANKED.startRP)))),ops,w,
  swap:Number.isInteger(b.swap)&&b.swap>=0&&b.swap<=6000?b.swap:-1,dur:Math.max(0,Math.min(600,Math.trunc(Number(b.dur)||0))),updatedAt:serverTimestamp()};
 if((b.season!=null&&b.season!==season)||!duelPace(doc,season))return {ok:false,skipped:'invalid'};
 await setDoc(ref('duelGhosts',p.id),doc);
 return {ok:true};
}
// v148.35 Ranked has its own season (rankedConfig/current), so a teacher can reset the ladder
// without touching the Battle Pass. Before the first reset it follows the pass season, so
// existing ladder entries stay valid.
let rankedConfigCache=null;
// v148.84 season timer: rankedConfig/current.endsAt (milliseconds, or null = no timer). At endsAt Ranked
// closes (no new duels) until the teacher changes the timer or starts the next season.
const seasonEnds=c=>Number.isFinite(Number(c?.endsAt))&&Number(c.endsAt)>0?Math.round(Number(c.endsAt)):null;
// v158.4 ghost defence cap per 20-minute board period (Teacher Dashboard setting; default 20, 0 = no limit, -1 = off)
const awayCapOf=c=>Number.isInteger(c?.awayCap)?Math.max(-1,Math.min(RANKED.awayCapMax,c.awayCap)):RANKED.awayCap;
async function rankedSeasonInfo(fresh=false){
 const season=await rankedSeason(fresh),endsAt=rankedConfigCache?.endsAt??null;
 return {ok:true,season,endsAt,closed:!!endsAt&&Date.now()>=endsAt,now:Date.now(),awayCap:rankedConfigCache?.awayCap??RANKED.awayCap};
}
async function rankedSeason(fresh=false){
 if(!fresh&&rankedConfigCache&&Date.now()-rankedConfigCache.at<10*60000)return rankedConfigCache.season; // v158.3 10 min (was 60 s)
 if(fresh&&rankedConfigCache&&Date.now()-rankedConfigCache.at<15000)return rankedConfigCache.season; // v148.88 read <15 s ago (e.g. FIND DUEL right after the season check)
 let c=null;try{c=await read('rankedConfig','current');}catch(e){if(transportFailure(e)||isQuota(e))throw e;c=null;}
 const season=Number.isInteger(c?.season)&&c.season>=1?c.season:(await passConfig()).season;
 rankedConfigCache={at:Date.now(),season,carry:c?.carry===true,resetAt:c?.resetAt||null,endsAt:seasonEnds(c),exists:!!c,awayCap:awayCapOf(c)};return season;
}
async function rankedAdmin(body={}){
 await teacher();
 // Existing cloudConfig permissions restrict writes to the teacher. Keep the
 // policy independent of the season and the ghost points cap.
 if(body.action==='teacherGain'){
  if(!['half','normal'].includes(body.gain))err('Choose Half or Normal.');
  await setDoc(teacherGainRef(),{gain:body.gain,updatedAt:serverTimestamp()},{merge:true});
  return {ok:true,teacherGain:body.gain};
 }
 if(body.action==='getTeacherGain')return {ok:true,teacherGain:await readTeacherGain()};
 if(body.action==='reset'){
  // Next Season (soft reset): RP moves halfway back to 1000 on each player's first run.
  const cur=await rankedSeason(true),season=cur+1,endsAt=seasonEnds(body);
  const keepCap=Number.isInteger(rankedConfigCache?.awayCap)&&rankedConfigCache.awayCap!==RANKED.awayCap?{awayCap:rankedConfigCache.awayCap}:{}; // v158.4 the teacher's ghost-defence cap stays
  await setDoc(ref('rankedConfig','current'),{season,carry:true,resetAt:serverTimestamp(),...(endsAt?{endsAt}:{}),...keepCap}); // v148.84 optional new end date (no key without one: older rules still accept it)
  rankedConfigCache=null;clearRankedMemo();
  return {ok:true,season,previous:cur,kind:'soft'};
 }
 if(body.action==='hardReset'){
  // Testing: delete every ladder entry and saved board, and start again at Season 1.
  const cur=await rankedSeason(true);
  const all=await getDocsFromServer(collection(db,'rankLadder'));
  for(let i=0;i<all.docs.length;i+=400){const wb=writeBatch(db);all.docs.slice(i,i+400).forEach(x=>wb.delete(x.ref));await wb.commit();}
  for(let s=1;s<=Math.max(cur,1);s++){try{await deleteDoc(ref('ladderSnapshots',`s${s}`));}catch(_){}}
  try{const gh=await getDocsFromServer(collection(db,'duelGhosts'));for(let i=0;i<gh.docs.length;i+=400){const wb=writeBatch(db);gh.docs.slice(i,i+400).forEach(x=>wb.delete(x.ref));await wb.commit();}}catch(_){/* v148.71 ghosts (rules not published yet) */}
  await setDoc(ref('rankedConfig','current'),{season:1,carry:false,resetAt:serverTimestamp(),...(Number.isInteger(rankedConfigCache?.awayCap)&&rankedConfigCache.awayCap!==RANKED.awayCap?{awayCap:rankedConfigCache.awayCap}:{})}); // v148.84 a full set: the timer goes too (v158.4 the ghost-defence cap stays)
  rankedConfigCache=null;clearRankedMemo();
  return {ok:true,season:1,previous:cur,kind:'hard',deleted:all.docs.length};
 }
 if(body.action==='cap'){
  // v158.4 ghost defence: how many points a student's ghost can win or lose for them per 20-minute board period (0 = no limit, -1 = off)
  const n=Math.trunc(Number(body.awayCap));if(!Number.isInteger(n)||n<-1||n>RANKED.awayCapMax)err('Choose a ghost-points setting.');
  const cur=await rankedSeason(true);
  if(rankedConfigCache?.exists)await fsUpdateDoc(ref('rankedConfig','current'),{awayCap:n});
  else await setDoc(ref('rankedConfig','current'),{season:cur,carry:false,resetAt:serverTimestamp(),awayCap:n});
  rankedConfigCache=null;return {...await rankedSeasonInfo(true)};
 }
 if(body.action==='timer'){
  // v148.84 set, move or remove the season's end at any time (also after it ended: a later time reopens Ranked)
  const cur=await rankedSeason(true),endsAt=seasonEnds(body);
  if(rankedConfigCache?.exists)await fsUpdateDoc(ref('rankedConfig','current'),{endsAt});
  else await setDoc(ref('rankedConfig','current'),{season:cur,carry:false,resetAt:serverTimestamp(),...(endsAt?{endsAt}:{})});
  rankedConfigCache=null;clearRankedMemo();
  return {...await rankedSeasonInfo(true)};
 }
 // Results for the teacher: every player on this season's ladder, ranked, with games and scores.
 const season=await rankedSeason(true);
 const d=await getDocsFromServer(query(collection(db,'rankLadder'),where('season','==',season)));
 // v148.54: the dashboard sends each student's grade; ladder entries made before grades were
 // saved (or after a grade change) are corrected here, and the shared board is rebuilt.
 const grades=body.grades&&typeof body.grades==='object'?body.grades:null;
 if(grades&&(await rulesStatus())==='current')try{
  const fix=d.docs.filter(x=>x.id in grades&&(x.data().grade||null)!==(grades[x.id]||null));
  if(fix.length){const batch=writeBatch(db);for(const x of fix.slice(0,450))batch.update(x.ref,{grade:grades[x.id]||null});
   batch.delete(ref('ladderSnapshots','s'+season));await batch.commit();
   clearRankedMemo();}
 }catch(e){console.warn('Ranked grade backfill skipped:',e);}
 const gradeOf=x=>grades&&x.id in grades?(grades[x.id]||''):(x.data().grade||'');
 const raw=d.docs.map(x=>{
  const row=x.data(),{players,playerWins,training,trainingWins,earned,lost,date}=rankedTotals(row,season);
  return {...ladderEntry(x.id,row),activity:{players,playerWins,training,trainingWins,earned,lost},
   grade:gradeOf(x),lastScore:row.lastScore||0,updatedAt:row.updatedAt?.toMillis?.()||0,
   // v222 the day of the student's own last duel. updatedAt also moves when a classmate duels the ghost, and on a rename.
   lastDuel:[date,String(row.day||'')].filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort().pop()||''};
 });
 const extra=new Map(raw.map(e=>[e.id,e]));
 const list=rankedStandings(raw,season).map(e=>({...e,lastScore:extra.get(e.id)?.lastScore||0,updatedAt:extra.get(e.id)?.updatedAt||0,lastDuel:extra.get(e.id)?.lastDuel||''}));
 return {ok:true,season,resetAt:rankedConfigCache?.resetAt?.toMillis?.()||null,endsAt:rankedConfigCache?.endsAt??null,awayCap:rankedConfigCache?.awayCap??RANKED.awayCap,teacherGain:await readTeacherGain(),lean:await lean(),entries:list};
}
function passSettings(c){
 // v148.19: Season 1's exclusive is Heart at pass level 15 until a teacher saves other settings.
 return {season:Number.isInteger(c?.season)&&c.season>=1?c.season:1,limitedId:!c?PASS_DEFAULT_LIMITED:typeof c?.limitedId==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(c.limitedId)?c.limitedId:'',
  limitedTier:Number.isInteger(c?.limitedTier)&&c.limitedTier>=1?c.limitedTier:PASS.limitedTier,
  // v148.18: the season countdown on the pass is hidden unless a teacher turns it on.
  showTimeLeft:c?.showTimeLeft===true,endsAt:typeof c?.endsAt==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(c.endsAt)?c.endsAt:''};
}
async function passConfig(fresh=false){
 const PASS_CFG_MS=30*60000; // v158.3 30 min in localStorage (was 5 min per tab): the season settings rarely change
 if(!fresh&&passConfigCache&&Date.now()-passConfigCache.at<PASS_CFG_MS)return passConfigCache.data;
 if(!fresh&&!passConfigCache){try{const v=JSON.parse(localStorage.getItem('rpgSparkPassCfg')||'null');if(v&&Date.now()-v.at>=0&&Date.now()-v.at<PASS_CFG_MS){passConfigCache=v;return v.data;}}catch(_){}} // v148.88
 let c=null;try{c=await read('passConfig','current');}catch(e){if(transportFailure(e)||isQuota(e))throw e;c=null;}
 const data=passSettings(c);
 passConfigCache={at:Date.now(),data};try{localStorage.setItem('rpgSparkPassCfg',JSON.stringify(passConfigCache));}catch(_){}return data;
}
async function passLimitedInfo(cfg){
 if(!cfg.limitedId)return null;
 const c=((await rosterCatalog()).characters||[]).find(x=>x.id===cfg.limitedId);
 if(c&&opSeason(c)>=2&&!window.RPG_SEASON?.pullable(c,await seasonState()))return null;
 return c?{id:c.id,name:c.name||c.id,rarity:c.rarity,art:c.art||`assets/recruitment/${c.id}.webp`}:null;
}
async function passState(b={}){
 const p=await currentPlayer(b),cfg=await passConfig(),date=getJstDate();
 const pass=passCurrent(p.player.pass,cfg.season,date);
 const limited=await passLimitedInfo(cfg);
 return {ok:true,pass,missions:missionProgress(pass),rules:PASS,config:limited?cfg:{...cfg,limitedId:''},limited,
  limitedOwned:!!limited&&!!p.player.recruitment?.owned?.[cfg.limitedId],beginner:beginnerReady(p.player.adventure?.xp,p.player.recruitment?.beginnerClaims),
  coins:Math.max(0,Math.trunc(Number(p.player.recruitment?.coins)||0))};
}
async function passClaim(b={}){
 const p=await currentPlayer(b,RANKED_COPY),mode=String(b.mode||''); // the claim re-reads the player inside its transaction
 if(!['normal','shared','story'].includes(mode))err('This mode does not earn Battle Pass points.');
 const correct=Math.trunc(Number(b.correct)),incorrect=Math.trunc(Number(b.incorrect));
 if(!Number.isSafeInteger(correct)||!Number.isSafeInteger(incorrect)||correct<0||incorrect<0||correct>5000||incorrect>5000)err('Invalid run answer counts.');
 let key='',stageId='',runToken='';
 if(mode==='story'){stageId=String(b.stage_id||'');const attempt=String(b.attempt_id||'');if(!validStageId(stageId)||!guildUUID(attempt))err('Invalid Adventure stage or attempt.');key=`story-${stageId}-${attempt}`;}
 else{runToken=String(b.run_token||'');if(!guildUUID(runToken))err('Invalid run token.');key=`run-${runToken}`;}
 const cfg=await passConfig(),date=getJstDate(),receiptId=`${p.id}__${key}`,receiptRef=ref('passClaims',receiptId);
 if(await lean5()){ // v158.5 no receipt record and no re-read of the territory: one player read, one player write
  const rk='pass:'+key,lr=mode==='story'?null:localRun(runToken);
  if(mode!=='story'&&!(lr&&lr.status==='submitted'&&lr.mode===mode&&lr.publicId===p.id))err('Finish and submit the run before claiming Battle Pass points.');
  return rewardTx(p,d=>{ // v169 shares a save with the run's Guild Coins / the territory's other stages
   const oldCoins=Number(d.recruitment?.coins);
   if(!Number.isSafeInteger(oldCoins)||oldCoins<0)err('Guild Coin wallet is invalid.');
   if(rewardKeys(d).includes(rk))return {out:{ok:true,duplicate:true,gained:0,tiers:0,coins:oldCoins,pass:passCurrent(d.pass,cfg.season,date)}};
   const r=applyRun(d.pass,{season:cfg.season,date,correct,incorrect});
   return {update:{pass:r.pass,'recruitment.coins':oldCoins+r.coins,'recruitment.rewardKeys':withKey(d,rk)},
    out:{ok:true,duplicate:false,gained:r.gained,tiers:r.tiers,coinsAwarded:r.coins,coins:oldCoins+r.coins,parts:r.parts,pass:r.pass,missions:missionProgress(r.pass)}};
  });
 }
 return runTransaction(db,async tx=>{
  const [snap,prior]=await Promise.all([tx.get(p.playerRef),tx.get(receiptRef)]);
  if(!snap.exists()||snap.data().disabled)err('Player no longer active.');
  const d=snap.data(),oldCoins=Number(d.recruitment?.coins);
  if(!Number.isSafeInteger(oldCoins)||oldCoins<0)err('Guild Coin wallet is invalid.');
  if(prior.exists())return {ok:true,duplicate:true,gained:0,tiers:0,coins:oldCoins,pass:passCurrent(d.pass,cfg.season,date)};
  if(mode==='story'){
   if(!hasClear(d.story,stageId)){const progress=await tx.get(territoryRef(p.id,territoryOf(stageId)));if(!hasClear(d.story,stageId,progress.data()?.stages))err('Adventure clear not saved.');}
  }else{
   const lr=await lean()?localRun(runToken):null;
   const run=lr?{exists:()=>true,data:()=>lr}:await tx.get(ref('sparkRuns',uid())); // v158.4 lean: this Chromebook's copy
   if(!run.exists()||run.data().status!=='submitted'||run.data().token!==runToken||run.data().mode!==mode||run.data().publicId!==p.id)err('Finish and submit the run before claiming Battle Pass points.');
  }
  const r=applyRun(d.pass,{season:cfg.season,date,correct,incorrect});
  const before=passCurrent(d.pass,cfg.season,date);
  tx.set(receiptRef,{publicId:p.id,key,mode,season:cfg.season,gained:r.gained,ppBefore:before.pp,ppAfter:r.pass.pp,tierBefore:before.tier,tierAfter:r.pass.tier,coins:r.coins,correct,incorrect,dateJst:date,createdAt:serverTimestamp()});
  tx.update(p.playerRef,{pass:r.pass,'recruitment.coins':oldCoins+r.coins,'recruitment.lastPassClaim':receiptId});
  return {ok:true,duplicate:false,gained:r.gained,tiers:r.tiers,coinsAwarded:r.coins,coins:oldCoins+r.coins,parts:r.parts,pass:r.pass,missions:missionProgress(r.pass)};
 });
}
async function passLimited(b={}){
 const p=await currentPlayer(b),cfg=await passConfig(true),date=getJstDate();
 const info=await passLimitedInfo(cfg);if(!info)err('The limited operator for this season has not been announced yet.');
 return runTransaction(db,async tx=>{
  const snap=await tx.get(p.playerRef);if(!snap.exists()||snap.data().disabled)err('Player no longer active.');
  const d=snap.data(),pass=passCurrent(d.pass,cfg.season,date),owned=d.recruitment?.owned||{};
  if(pass.limited||owned[cfg.limitedId])return {ok:true,already:true,operator:info};
  if(pass.tier<cfg.limitedTier)err(`Reach Battle Pass tier ${cfg.limitedTier} to unlock ${info.name}.`);
  if(d.pass?.season!==cfg.season)err('Finish a run this season first.');
  tx.update(p.playerRef,{'pass.limited':true,'recruitment.owned':{...owned,[cfg.limitedId]:1}});
  return {ok:true,already:false,operator:info};
 });
}
async function passConfigAdmin(body={}){
 await teacher();
 if(body.action!=='save'&&body.action!=='display')return {ok:true,config:await passConfig(true),catalog:((await rosterCatalog()).characters||[]).filter(c=>c.rarity===6).map(c=>({id:c.id,name:c.name,limited:!!c.limited}))};
 const cur=await passConfig(true);
 let season=cur.season,limitedTier=cur.limitedTier,limitedId=cur.limitedId,showTimeLeft=cur.showTimeLeft,endsAt=cur.endsAt;
 if(body.action==='save'){
  season=Math.trunc(Number(body.season));limitedTier=Math.trunc(Number(body.limitedTier));limitedId=String(body.limitedId||'');
  if(!(season>=1&&season<=999))err('Season must be 1–999.');
  if(!(limitedTier>=1&&limitedTier<=500))err('Limited tier must be 1–500.');
  if(limitedId&&!/^[a-z][a-z0-9_]{0,39}$/.test(limitedId))err('Invalid operator.');
  // v192 a Season 2 operator (Cadence) can be the pass exclusive only once Season 2 has started
  {const c=((await rosterCatalog()).characters||[]).find(x=>x.id===limitedId);if(c&&opSeason(c)>=2&&(await seasonState(true)).season<2)err(`${c.name||limitedId} is a Season 2 operator. Start Season 2 on the Teacher Dashboard first.`);}
 }else{
  // Teacher Dashboard: only the countdown display changes.
  showTimeLeft=body.showTimeLeft===true;endsAt=String(body.endsAt||'');
  if(endsAt&&!/^\d{4}-\d{2}-\d{2}$/.test(endsAt))err('Season end must be a date (YYYY-MM-DD).');
  if(showTimeLeft&&!endsAt)err('Choose the day the season ends to show the time left.');
 }
 await setDoc(ref('passConfig','current'),{season,limitedId,limitedTier,showTimeLeft,endsAt,updatedAt:serverTimestamp()});
 passConfigCache=null;return {ok:true,config:await passConfig(true)};
}
// v148.100 Operator pass: while an operator is featured, 3 daily claims (1,000 / 1,000 / 2,000 Guild Coins).
// A day can be claimed once the student has finished a battle that JST day (a Battle Pass run or a Ranked
// duel). Progress is kept per operator (players/{id}.opPass.<operator> = {days,last}), so an unfinished pass
// carries on when the operator is featured again, and a finished pass never repeats.
// Needs the v148-100 rules (validOpPassUpdate).
const OPPASS_MARK='v148-100',OPPASS_REWARDS=[1000,1000,2000];
const OPPASS_OPERATORS=new Set(['hound','lupa','nitrate','tavi','cassian','kurone']); // v148.104 Kurone: BUZZ BUZZ
async function opPassFeatured(){
 const b=(await recruitmentBanners()).banners?.[0];
 const id=String(b?.featured_character_id||'');
 return OPPASS_OPERATORS.has(id)?id:'';
}
function opPassEntry(player,id){
 const e=player?.opPass?.[id];
 return {days:Number.isInteger(e?.days)?Math.max(0,Math.min(3,e.days)):0,last:typeof e?.last==='string'?e.last:''};
}
const opPassUnlocked=player=>!!(player?.adventure?.normal_stage1||player?.adventure?.normal_clear);
async function opPassState(b={}){
 // v169 Firebase saver: "fresh" (opening the pass) accepts a player copy up to 1 minute old (was: always read again,
 // one extra read every day right after GAME START). The claim itself re-reads the player in its transaction.
 const p=await currentPlayer(b,b.fresh?{maxAge:60*1000}:{}),id=await opPassFeatured(),date=getJstDate();
 if(!id)return {ok:true,operator:null};
 const e=opPassEntry(p.player,id),rules=await rulesStatus(OPPASS_MARK);
 // v148.102 a log-in reward: no battle needed, one day per JST day. v148.103 only after Normal Mode Stage 1 is cleared once.
 const locked=!opPassUnlocked(p.player);
 return {ok:true,operator:id,days:e.days,last:e.last,today:date,rewards:OPPASS_REWARDS,rules,locked,
  canClaim:!locked&&rules!=='old'&&e.days<3&&e.last!==date,coins:Math.max(0,Math.trunc(Number(p.player.recruitment?.coins)||0))};
}
async function opPassClaim(b={}){
 const p=await currentPlayer(b),id=await opPassFeatured(),date=getJstDate();
 if(!id||String(b.operator||'')!==id)err('This operator pass has ended.');
 if((await rulesStatus(OPPASS_MARK))==='old')err('Ask your teacher to publish the new Firebase rules (v148.100) to claim pass rewards.');
 return runTransaction(db,async tx=>{
  const snap=await tx.get(p.playerRef);if(!snap.exists()||snap.data().disabled)err('Player no longer active.');
  const d=snap.data(),e=opPassEntry(d,id),oldCoins=Number(d.recruitment?.coins);
  if(!Number.isSafeInteger(oldCoins)||oldCoins<0)err('Guild Coin wallet is invalid.');
  if(!opPassUnlocked(d))err('Clear Normal Mode Stage 1 to unlock the operator pass.');
  if(e.days>=3)return {ok:true,already:true,operator:id,days:e.days,last:e.last,coins:oldCoins,gained:0};
  if(e.last===date)return {ok:true,already:true,operator:id,days:e.days,last:e.last,coins:oldCoins,gained:0};
  const days=e.days+1,gained=OPPASS_REWARDS[days-1];
  tx.update(p.playerRef,{[`opPass.${id}`]:{days,last:date},'recruitment.coins':oldCoins+gained,'recruitment.lastOpPass':`${id}:${days}:${date}`});
  return {ok:true,already:false,operator:id,days,last:date,coins:oldCoins+gained,gained};
 }); // v158.3 the saved player copy is kept up to date by runTransaction (no extra read afterwards)
}
// v148.18 The pass's opening animation plays once per season per player (saved in Firestore,
// so it does not replay on Chromebooks that clear browsing data at sign-out).
async function passIntro(b={}){
 const p=await currentPlayer(b),cfg=await passConfig(),r=doc(db,'players',p.id,'seen','passIntro');
 if(b.action==='seen'){await setDoc(r,{season:cfg.season,at:serverTimestamp()});try{localStorage.setItem(`rpgPassIntroSeen:${p.id}`,String(cfg.season));}catch(_){}return {ok:true,seen:true,season:cfg.season};}
 const k=`rpgPassIntroSeen:${p.id}`;try{if(Number(localStorage.getItem(k))===cfg.season)return {ok:true,seen:true,season:cfg.season};}catch(_){}
 let d=null;try{const snap=await getDocFromServer(r);d=snap.exists()?snap.data():null;}catch(_){d=null;}
 if(d?.season===cfg.season){try{localStorage.setItem(k,String(cfg.season));}catch(_){}}
 return {ok:true,seen:d?.season===cfg.season,season:cfg.season};
}
// Read only this player's most recent saved tutorial receipt if a legacy or interrupted
// profile no longer has the ten display results cached. No new write permissions needed.
async function recruitmentTutorialDraw(b={}){
 const p=await currentPlayer(b),r=p.player.recruitment||{};
 if(!r.tutorialClaimed)err('The tutorial recruitment has not been claimed yet.');
 const id=String(r.lastDrawId||'');
 if(!/^P\d{6,}__daily-\d{4}-\d{2}-\d{2}$/.test(id)||!id.startsWith(p.id+'__'))err('No recoverable tutorial receipt found.');
 const receipt=await read('recruitmentDraws',id);
 if(!receipt||receipt.publicId!==p.id||receipt.mode!=='tutorial'||receipt.count!==10||!Array.isArray(receipt.results)||receipt.results.length!==10)err('Tutorial receipt is not available.');
 return {ok:true,results:receipt.results,drawId:id};
}
async function profileCustom(b){
 const p=await currentPlayer(b),allowed=allowedOperatorIDs(p.player);
 const c={...sanitizedCosmetics(p.player)};
 if(typeof b.nickname==='string')c.nickname=name(b.nickname);
 if(typeof b.motto==='string')c.motto=String(b.motto).trim().slice(0,80);
 if(['signal','steel','amber','frost'].includes(b.theme))c.theme=b.theme;
 if(typeof b.character==='string'){
  if(!allowed.has(b.character))err('You do not own that operator.');
  c.featured=b.character;
 }
 if(b.showcase!==undefined){
  if(!Array.isArray(b.showcase)||b.showcase.length!==2||b.showcase.some(id=>typeof id!=='string'||(id!==''&&!allowed.has(id)))||(b.showcase[0]&&b.showcase[0]===b.showcase[1]))err('Choose owned operators or leave a showcase slot blank.');
  c.showcase=[...b.showcase];
 }
 c.background='default';
 await updateDoc(p.playerRef,{cosmetics:c,character:c.featured});
 return {ok:true,cosmetics:c,selected_character:c.featured};
}

function activeAdventure(a={}){const {best_extra,extra_clear,...rest}=a;return {...rest,achievements:(Array.isArray(a.achievements)?a.achievements:[]).filter(x=>!['extra_clear','master_clear'].includes(x))};}
async function adventureProgress(b){const p=await currentPlayer(b);if(b.action==='load')return {ok:true,...activeAdventure(p.player.adventure)};if(b.action!=='save')err('Invalid action.');
 return runTransaction(db,async tx=>{
 const snapshot=await tx.get(p.playerRef);if(!snapshot.exists()||snapshot.data().disabled)err('Player no longer active.');
 const a=snapshot.data().adventure||{};
 const up={xp:Math.max(a.xp||0,Number(b.xp)||0),best_normal:Math.max(a.best_normal||0,Number(b.best_normal)||0),normal_clear:!!(a.normal_clear||b.normal_clear),achievements:[...new Set([...(a.achievements||[]),...(Array.isArray(b.achievements)?b.achievements:[])])].filter(x=>!['extra_clear','master_clear'].includes(x)).slice(0,200)};
 if(a.normal_stage1||b.normal_stage1)up.normal_stage1=true; // v148.103 Normal Stage 1 cleared once (a Normal Mode clear already counts, so it is not written for those players)
 // v222 when the last correct word was typed (not when it was saved), for the Teacher Dashboard. Travels with the XP save.
 const played=Math.max(Number(a.played)||0,Math.min(Date.now(),Math.trunc(Number(b.played))||0));if(played>0)up.played=played;
 // v223 the last 30 battles for the Teacher Dashboard, merged with what another Chromebook saved.
 const battles=globalThis.RPG_BATTLE_LOG?.merge(a.battles,b.battles)||a.battles||'';if(battles)up.battles=battles;
 const clears=packClears(a.clears,territoryStore(p.id)?.list);if(clears)up.clears=clears; // v223 the cleared stages this Chromebook knows
 // v224 Heat and today's paid repeats of each territory (adventure.hard) live in the same map: keep them. Until v223 this save erased them.
 if(a.hard&&typeof a.hard==='object'&&Object.keys(a.hard).length)up.hard=a.hard;
 if(up.xp>100000000||up.best_normal>2000000)err('Progress out of range.');
 if(Object.keys(a).length!==Object.keys(up).length||Object.keys(up).some(k=>JSON.stringify(up[k])!==JSON.stringify(a[k])))tx.update(p.playerRef,{adventure:up});
 return {ok:true,...up};});}
// Per-player, per-territory subcollection; independent from the wallet and profile.
const territoryRef=(playerId,id)=>doc(db,'players',playerId,'conquestProgress',id);
// v148.9 quota saver: the territory progress list is kept on the Chromebook for 30 min
// per student and updated locally after each saved battle, so re-opening the Adventure
// map does not download every territory again.
const TERRITORY_KEY='rpgSparkTerritories',TERRITORY_MS=30*60*1000;
function territoryStore(playerId){ // v223 whatever its age: a cleared stage stays cleared
 try{const c=JSON.parse(localStorage.getItem(TERRITORY_KEY)||'null');
  if(c&&c.playerId===playerId&&c.uid===uid()&&c.list&&typeof c.list==='object')return c;}catch(_){}
 return null;
}
function territoryCache(playerId){const c=territoryStore(playerId);return c&&Date.now()-c.at>=0&&Date.now()-c.at<TERRITORY_MS?c:null;}
function saveTerritories(playerId,list,at=Date.now()){try{localStorage.setItem(TERRITORY_KEY,JSON.stringify({playerId,uid:uid(),at,list}));}catch(_){}}
async function storyProgress(b){
 // v169 a save only needs who you are first (its transaction re-reads the player): it accepts the 10-minute copy, so a
 // long territory run no longer reads the player again before saving. Loading still uses the 5-minute copy.
 const p=await currentPlayer(b,b.action==='save'?RANKED_COPY:{});
 if(!b.action||b.action==='load'){
  let cached=territoryCache(p.id);
  if(!cached){
   const snap=await getDocsFromServer(collection(db,'players',p.id,'conquestProgress'));
   const list=Object.fromEntries(snap.docs.map(d=>[d.id,d.data().stages]));
   saveTerritories(p.id,list);cached={list};
  }
  return {ok:true,...combineProgress(p.player.story,Object.entries(cached.list).map(([id,stages])=>({id,stages})))};
 }
 if(b.action!=='save')err('Invalid progress action.');
 const {id,stages:delta}=validateDelta(b),target=territoryRef(p.id,id);
 return runTransaction(db,async tx=>{
  const player=await tx.get(p.playerRef),old=await tx.get(target);
  if(!player.exists()||player.data().disabled)err('Player no longer active.');
  const plan=planTerritorySave(id,player.data().story,old.data()?.stages,delta);
  if(plan.changed)tx.set(target,{version:1,territoryId:id,stages:plan.stages,updatedAt:serverTimestamp()});
  return {ok:true,territory_id:id,...progressResponse(plan.stages),first_clears:plan.firstClears,_stages:plan.stages};
 }).then(out=>{
  // Keep the saved territory in the local list (the list keeps its original age, so
  // another Chromebook's progress is still picked up within 30 minutes).
  const cached=territoryStore(p.id);if(cached){cached.list[id]=out._stages;saveTerritories(p.id,cached.list,cached.at);}
  // v223 a first clear is noted on the player record at once (Teacher Dashboard). Never part of the save above: the clear counts even if this fails.
  if(out.first_clears.length)try{void updateDoc(p.playerRef,{'adventure.clears':packClears(p.player?.adventure?.clears,{...(cached?.list||{}),[id]:out._stages})}).catch(e=>console.warn('Cleared stages not noted:',e));}catch(e){console.warn('Cleared stages not noted:',e);}
  delete out._stages;return out;
 },e=>{try{localStorage.removeItem(TERRITORY_KEY);}catch(_){}throw e;});
}
const READ_ONLY_PATHS=new Set(['ping','/api/player/name-check','/api/rules/status','/api/ranked/ladder','/api/ranked/season','/api/duel/find','/api/pass/state','/api/oppass/state','/api/config/version','/api/adventure/resume','/api/adventure/bootstrap','/api/profile','/api/tutorial/state','/api/recruitment/state','/api/vocab/load','/api/rankings','/api/recruitment/banners','/api/season']);
const readOnly=(path,body)=>READ_ONLY_PATHS.has(path)||(path==='/api/rankings/icon'&&body?.action!=='set')||(path==='/api/adventure/progress'&&body?.action==='load');
// v148.49 Which Firebase rules are published? rulesInfo/<version> may only be read under the
// newest rules (the document itself never exists). 'current' | 'old' | 'unknown'.
const RULES_MARK='v148-54';const rulesKnown={};
// v148.71: one check per marker (v148-54 = Ranked grades, v148-71 = ghost duels).
const rulesAsking={}; // v169 requests at the same moment share one check (a territory's rewards asked 4 times at once)
async function rulesStatus(mark=RULES_MARK){
 if(rulesKnown[mark])return rulesKnown[mark];
 // v158.3 once published, rules are never taken back: remembered on this Chromebook for good (was once per tab)
 try{if(localStorage.getItem('rpgRulesOk:'+mark)==='1'||sessionStorage.getItem('rpgRulesOk:'+mark)==='1')return rulesKnown[mark]='current';}catch(_){} // v148.88 no re-check on every page
 if(rulesAsking[mark])return rulesAsking[mark];
 return rulesAsking[mark]=(async()=>{
  try{await serverRead('rulesInfo',mark);rulesKnown[mark]='current';try{localStorage.setItem('rpgRulesOk:'+mark,'1');}catch(_){}}
  catch(e){if(isQuota(e)||transportFailure(e))throw e;if(/permission|insufficient/i.test(String(e?.code||'')+' '+String(e?.message||'')))rulesKnown[mark]='old';else return 'unknown';}
  return rulesKnown[mark];
 })().finally(()=>{delete rulesAsking[mark];});
}
// v148.90 one clear message whenever the class Firebase hits its free daily limit (any page, any save).
// Free quota resets at midnight Pacific time = 5 pm Japan time in winter, 4 pm in summer.
const QUOTA_RE=/resource-exhausted|quota/i;
const isQuota=e=>QUOTA_RE.test(String(e?.code||'')+' '+String(e?.message||e||''));
function quotaMessage(path=''){
 const what=path==='boot'?'The game can\u2019t load right now.'
  :/rankings|duel/.test(path)?'This ranked result can\u2019t be saved, so it won\u2019t count.'
  :/recruit/.test(path)?'No coins were spent.'
  :'This can\u2019t be saved right now.';
 return `Today\u2019s free Firebase limit for the class is used up. ${what} ${path==='boot'?'It works again':'Saving starts again'} at about 4\u20135 pm Japan time. Please tell your teacher.`;
}
async function quotaSafe(path,fn){
 try{return await fn();}
 catch(e){if(isQuota(e)&&!/free Firebase limit/.test(String(e?.message||''))){const q=Error(quotaMessage(path));q.code='resource-exhausted';q.quota=true;throw q;}throw e;}
}
async function call(path,body={}){
 if(readOnly(path,body))return quotaSafe(path,()=>route(path,body));
 // v148.9: saves reuse the ≤20 s player copy (every transaction re-reads the player
 // itself, and the Firestore rules check each save), and keep it up to date afterwards.
 // A failed save drops the copy so the next request sees the real state.
 return quotaSafe(path,async()=>{try{return await route(path,body);}catch(e){forgetPlayer();throw e;}});
}
async function route(path,body={}){
 if(!navigator.onLine || blocked)err('Online Firestore session required. Reconnect and reload.');
 if(path==='ping'){await currentConfig();return {ok:true,source:'firestore'};}
 if(path==='/api/config/version')return {ok:true,revision:await currentConfig()};
 if(path==='/api/rules/status')return {ok:true,rules:await rulesStatus(DUEL_MARK),mark:DUEL_MARK};
 if(path==='/api/adventure/card')return openCard(body);
 if(path==='/api/adventure/resume')return resumeCard();
 if(path==='/api/adventure/progress')return adventureProgress(body);
 if(path==='/api/adventure/bootstrap')return bootstrapPlayer(body);
 if(path==='/api/ember/finish')return finishEmber(body);
 if(path==='/api/profile')return profile(body);
 if(path==='/api/player/name-check')return nameCheck(body); // v161 name reset
 if(path==='/api/player/rename')return renameSelf(body);
 if(path==='/api/tutorial/state')return tutorialState(body);
 if(path==='/api/tutorial/progress')return tutorialProgress(body);
 if(path==='/api/tutorial/squad')return squadTutorialProgress(body);
 if(path==='/api/recruitment/state')return recruitmentState(body);
 if(path==='/api/recruitment/tutorial-draw')return recruitmentTutorialDraw(body);
 if(path==='/api/recruitment/pull')return recruitmentPull(body);
 if(path==='/api/profile/customize')return profileCustom(body);
 if(path==='/api/story/progress')return storyProgress(body);
 if(path==='/api/guild/claim')return guildClaim(body);
 if(path==='/api/adventure/hard')return territoryHard(body); // v148.85 Heat
 if(path==='/api/pass/state')return passState(body);
 if(path==='/api/pass/claim')return passClaim(body);
 if(path==='/api/pass/limited')return passLimited(body);
 if(path==='/api/pass/admin')return passConfigAdmin(body);
 if(path==='/api/pass/intro')return passIntro(body);
 if(path==='/api/oppass/state')return opPassState(body); // v148.100
 if(path==='/api/oppass/claim')return opPassClaim(body);
 if(path==='/api/aura/change')return auraChange(body);
 if(path==='/api/vocab/load')return vocab(body);
 if(path==='/api/vocab/admin')return vocabAdmin(body);
 if(path==='/api/recruitment/banners')return studentBanners();
 if(path==='/api/recruitment/banners/admin')return recruitmentBannersAdmin(body);
 if(path==='/api/season')return seasonState(body.fresh===true).then(st=>({ok:true,...st})); // v191
 if(path==='/api/season/admin')return seasonAdmin(body); // v191
 if(path==='/api/cards/list')return cardsList();
 if(path==='/api/cards/set-class')return setClass(body);
 if(path==='/api/rankings/start')return rankStart(body);
 if(path==='/api/rankings/submit'){
  const result=await submitOnce(body);
  if(!result?.ranked)return result;
  const {opp,ghostChange,...mine}=result.ranked;
  return {...result,ranked:mine};
 }
 if(path==='/api/rankings'){await teacher();return ranking(body);}
 if(path==='/api/ranked/ladder')return personalRank(await rankedLadder(body));
 if(path==='/api/ranked/admin')return rankedAdmin(body);
 if(path==='/api/ranked/season')return rankedSeasonInfo(true); // v148.84 fresh season / timer check
 if(path==='/api/duel/find'){
  const found=await duelFind(body);
  if(!found?.ghost)return found;
  const {id,position,season,ops,w,swap,dur}=found.ghost;
  return {...found,ghost:{id,position,season,ops,w,swap,dur},why:'matched'};
 }
 if(path==='/api/duel/ghost/save')return duelGhostSave(body);
 if(path==='/api/rankings/rebuild')return rebuildRankings(body);
 if(path==='/api/rankings/icon')return rankIcon(body);
 if(path.startsWith('/api/recruitment/')||path.startsWith('/api/rewards/'))err('Cloud rewards and recruitment are disabled on the zero-cost Spark plan.');
 err('This action is unavailable in the Spark edition.');
}
// v86.11: RTDB .info/connected is not a valid indicator of Firestore availability.
// The authoritative Firestore reads/writes below decide whether actions work.
// Browser offline events invalidate ranked runs, without requiring another database.
let bootReady=false, blocked=true;

 // Only a previously online Adventure page can reconnect in place. Never turn an
 // offline card, stage test or sign-in error into an authenticated session.
 let connectionEpoch=0,bootUid='',probe=null,probeTimer=null,retryStep=0,recoveryStopped=false;
 const probeDelays=[450,1500,3500,7500,15000,30000];
 function activeAdventurePage(){
  const p=window.ADVENTURE_PLAYER;
  return !!(bootReady&&bootUid&&window.RPG_ADVENTURE_READY&&p?.online&&p.public_id&&p.card_code&&
   !window.RPG_OFFLINE_SESSION&&!window.RPG_SIM_MODE&&document.documentElement.dataset.v66Teacher!=='required');
 }
 function stopProbe(){
  clearTimeout(probeTimer);probeTimer=null;
  probe?.cancel();probe=null;
 }
 function notice(state){
  window.dispatchEvent(new CustomEvent('rpg-v66-link',{detail:state}));
 }
 function queueProbe(){
  if(!blocked||!activeAdventurePage()||probe||probeTimer!==null||recoveryStopped)return;
  if(!navigator.onLine){notice('offline');return;}
  if(document.hidden)return;
  if(retryStep>=probeDelays.length){notice('waiting');return;}
  const delay=probeDelays[retryStep++];
  probeTimer=setTimeout(()=>{probeTimer=null;void reconnect();},delay+Math.round(Math.random()*Math.min(2500,delay+500)));
  notice('checking');
 }
 function handleLoss(reason){
  if(!blocked){
   connectionEpoch++;retryStep=0;recoveryStopped=false;
   for(const [k,v] of metaCache)if(v.pending)metaCache.delete(k);
   stopProbe();
  }
  lost(reason);
  if(activeAdventurePage())queueProbe();
 }
 function networkChanged(){
  if(!navigator.onLine){stopProbe();handleLoss('Internet connection lost.');return;}
  if(!blocked)return;
  if(activeAdventurePage()){
   if(!recoveryStopped&&probeTimer===null&&!probe)retryStep=0;
   queueProbe();
  }else if(!window.RPG_ADVENTURE_READY)message('Internet restored. Reload to start a new online session.');
 }
 function reconnect(manual=false){
  if(!blocked)return Promise.resolve(!window.RPG_OFFLINE_SESSION);
  if(!activeAdventurePage()||recoveryStopped)return Promise.resolve(false);
  if(probe)return probe.promise;
  if(!navigator.onLine){notice('offline');return Promise.resolve(false);}
  if(document.hidden&&!manual)return Promise.resolve(false);
  clearTimeout(probeTimer);probeTimer=null;
  if(manual)retryStep=0;
  const epoch=connectionEpoch,player=window.ADVENTURE_PLAYER;
  const code=player.card_code,id=player.public_id;
  const current=()=>probe===job&&epoch===connectionEpoch&&blocked&&activeAdventurePage()&&
   player===window.ADVENTURE_PLAYER&&code===player.card_code&&id===player.public_id;
  const refuse=()=>{
   recoveryStopped=true;forgetPlayer();identity=null;
   // A reload must recheck this card. Never clear a newer student's shared identity.
   try{
    sessionStorage.removeItem(IDENTITY_KEY);
    const old=JSON.parse(localStorage.getItem(IDENTITY_KEY)||'null');
    if(old?.uid===bootUid&&old.session?.code===code)localStorage.removeItem(IDENTITY_KEY);
   }catch(_){}
   notice('signin');return false;
  };
  // Use uncached reads and compare against the page identity before updating any cache.
  // Verification cannot relink a session to a different card or make a player write.
  const controller=new AbortController();
  const job={cancel:()=>controller.abort()};
  probe=job;
  const get=async(c,k)=>{
   const snap=await getDocFromServer(ref(c,k));
   return snap.exists()?snap.data():null;
  };
  job.promise=(async()=>{
   try{
    await Promise.resolve();
    if(!current())return false;
    if(uid()!==bootUid)return refuse();
    const verify=async()=>{
     const session=await get('cardSessions',bootUid);
     if(!current()||uid()!==bootUid||session?.publicId!==id||session.code!==code)return null;
     const [card,record]=await Promise.all([get('cloudCards',code),get('players',id)]);
     if(!card||card.deleted||card.disabled||card.publicId!==id||!record||record.disabled)return null;
     return {session,card,player:record,id,playerRef:ref('players',id)};
    };
    const account=await readWithDeadline(verify(),8500,controller.signal);
    if(!current()||!navigator.onLine)return false;
    if(!account||uid()!==bootUid)return refuse();
    // A second tab can change the shared sign-in after the session read but
    // before the two account reads finish. Do not replace its newer identity.
    try{
     const shared=JSON.parse(localStorage.getItem(IDENTITY_KEY)||'null');
     if(shared?.uid===bootUid&&shared.session?.code&&
        (shared.session.code!==code||shared.session.publicId!==id))return refuse();
    }catch(_){}
    const at=Date.now();
    keepIdentity({uid:bootUid,at,session:{code,publicId:id},card:account.card});
    playerSnapshot={uid:bootUid,at,promise:Promise.resolve(account)};
    keepPlayerTab(playerSnapshot);
    rankedConfigCache=null;
    clearRankedMemo();try{sessionStorage.removeItem('rpgV66Interrupted');}catch(_){}
    if(window.RPG_SCHOOL)checkSchoolAccess(account);
    retryStep=0;connectionEpoch++;blocked=false;window.RPG_V66_DISCONNECTED=false;
    window.dispatchEvent(new Event('rpg-v66-online'));
    notice('connected');return true;
   }catch(e){
    if(!current())return false;
    if(isQuota(e)){recoveryStopped=true;notice('quota');return false;}
    if(!transportFailure(e))return refuse();
    return false;
   }finally{
    if(probe===job){probe=null;if(blocked&&epoch===connectionEpoch)queueProbe();}
   }
  })();
  if(probe===job)notice('checking');
  return job.promise;
 }
 // Only share equivalent, read-only requests while they are outstanding.
 // Do not coalesce checks that can change player state, or any writes.
 const openReads=new Map();
 let latestBoardRequest=0;
 const shareable=new Set(['/api/vocab/load','/api/ranked/ladder','/api/ranked/season','/api/config/version','/api/recruitment/banners']);
 function bridgeCall(path,body={}){
  const epoch=connectionEpoch;
  if(blocked||!navigator.onLine){
   if(!navigator.onLine&&!blocked)handleLoss('Internet connection lost.');
   return Promise.reject(Object.assign(Error('Waiting for an internet connection.'),{code:'unavailable'}));
  }
  if(activeAdventurePage()&&uid()!==bootUid){
   handleLoss('Sign-in changed.');stopProbe();recoveryStopped=true;notice('signin');
   return Promise.reject(Error('Sign-in changed. Please sign in again.'));
  }
  const key=shareable.has(path)&&!body?.rebuild?JSON.stringify([epoch,uid(),path,body]):null;
  if(key&&openReads.has(key))return openReads.get(key);
  const boardRequest=path==='/api/ranked/ladder'?++latestBoardRequest:0;
  const task=call(path,body);
  const timed=key?readWithDeadline(task,path==='/api/ranked/ladder'?24000:12000):task;
  const response=timed.then(value=>{
   if(key&&(epoch!==connectionEpoch||blocked))throw netError('Connection interrupted. Please try again.');
   return value;
  },error=>{
   if((!boardRequest||boardRequest===latestBoardRequest)&&epoch===connectionEpoch&&!blocked&&transportFailure(error)&&activeAdventurePage()&&(!window.RPG_V66_COMPETITIVE_ACTIVE||!navigator.onLine||!readOnly(path,body)))handleLoss('Connection interrupted.');
   throw error;
  }).finally(()=>{if(key&&openReads.get(key)===response)openReads.delete(key);});
  if(key)openReads.set(key,response);
  return response;
 }

function message(s,teacherRequired=false){
 let gate=$('v66OnlineGate');
 if(!gate){gate=document.createElement('div');gate.id='v66OnlineGate';Object.assign(gate.style,{position:'fixed',inset:'0',zIndex:2147483647,background:'#131426',color:'#ffecc0',display:'grid',placeItems:'center',padding:'22px',fontFamily:'system-ui,sans-serif'});
 gate.innerHTML='<section style="max-width:500px;text-align:center;background:#25233c;padding:26px;border:3px solid #ddc07a"><h1>CONNECTION REQUIRED</h1><p id="v67status"></p><button id="v67retry" style="padding:12px">RELOAD</button> <button id="v67google" style="padding:12px">TEACHER SIGN IN</button></section>';document.body.append(gate);
 $('v67retry').addEventListener('click',()=>location.reload());$('v67google').addEventListener('click',async()=>{try{await googleTeacher();location.reload();}catch(e){message(String(e.message||e),true)}});}
 $('v67status').textContent=s;$('v67google').style.display=teacherRequired?'inline-block':'none';
 const h=gate.querySelector('h1');if(h)h.textContent=teacherRequired?'Teacher sign-in':/free Firebase limit/.test(s)?'DAILY LIMIT REACHED':'CONNECTION REQUIRED';
 if(teacherRequired){ // Teacher tools: a plain light card with one obvious button.
  Object.assign(gate.style,{background:'#eef1f6',color:'#1a2738'});
  const box=gate.querySelector('section');if(box)Object.assign(box.style,{background:'#fff',border:'1px solid #d6dde7',borderRadius:'14px',boxShadow:'0 12px 30px #18263822',padding:'30px 34px'});
  Object.assign($('v67google').style,{background:'#2457c5',color:'#fff',border:'0',borderRadius:'8px',fontWeight:'700',fontSize:'16px',padding:'12px 22px',cursor:'pointer'});
  $('v67google').textContent='Sign in with Google';$('v67retry').style.display='none';
 }
 $('v66Startup')?.remove();
}
function lost(reason){
 if(!blocked || bootReady){window.RPG_V66_DISCONNECTED=true;try{sessionStorage.setItem('rpgV66Interrupted','1');}catch(_){}}
 const shouldNotify=!blocked;
 blocked=true;
 if(shouldNotify)window.dispatchEvent(new Event('rpg-v66-offline'));
 // A verified student already inside Adventure may finish locally, unranked.
 // Never show a blocking login gate over an active battle; cloud calls remain blocked.
 if(!window.RPG_ADVENTURE_READY)message(reason||'Firestore session interrupted. Reload after reconnecting.');
}
const CONFIG_CHECK_KEY='rpgSparkConfigCheckedAt',CONFIG_CHECK_MS=10*60*1000;
function configCheckedRecently(){try{const t=Number(sessionStorage.getItem(CONFIG_CHECK_KEY))||0;return t<=Date.now()&&Date.now()-t<CONFIG_CHECK_MS;}catch(_){return false;}}
function markConfigChecked(){try{sessionStorage.setItem(CONFIG_CHECK_KEY,String(Date.now()));}catch(_){}}
async function check(){
 try{
  if(!navigator.onLine)err('Internet unavailable.');
  await ensureStudent();
  const needTeacher=document.documentElement.dataset.v66Teacher==='required';
  // One server read verifies the Firestore connection and that Spark setup ran. A student
  // moving between pages in the same tab does not need to repeat it every time: the next
  // real request reads the server anyway, and ranked runs always re-read the settings.
  if(needTeacher||!configCheckedRecently()){await currentConfig();markConfigChecked();}
  if(needTeacher)await teacher();
  if(!navigator.onLine||window.RPG_V66_DISCONNECTED)err('Connection interrupted during login.');
  if(window.RPG_OFFLINE_SESSION)return false;
  bootUid=uid();bootReady=true;blocked=false;$('v66OnlineGate')?.remove();$('v66Startup')?.remove();return true;
 }catch(e){
  // Show the actual setup/auth error instead of blaming RTDB. Teacher pages that are
  // simply signed out get a sign-in button instead of a dead-end connection error.
  const text=String(e.message||e);
  if(document.documentElement.dataset.v66Teacher==='required'&&/teacher Google sign-in required|Teacher UID does not match/i.test(text)){
   blocked=true;message(/UID/.test(text)?'This Google account is not the teacher account for this game. Sign in with the teacher account.':'Sign in with your teacher Google account to use this page.',true);return false;
  }
  if(isQuota(e)){lost(quotaMessage('boot'));return false;} // v148.90
  lost('Firestore initialization failed: '+text.slice(0,230));return false;
 }
}
const fetchNative=window.fetch.bind(window);
window.RPG_LOCAL_CARD_FETCH=(path,init)=>{if(!['localhost','127.0.0.1','::1','[::1]'].includes(location.hostname)||!['/api/cards/list','/api/cards/import-cloud'].includes(path))throw Error('Local card endpoint unavailable.');return fetchNative(path,init);};
window.fetch=async(input,init)=>{
 const raw=typeof input==='string'?input:input?.url||'',url=new URL(raw,location.href);
 if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))return fetchNative(input,init);
 try{if(blocked)throw Object.assign(Error('Waiting for an internet connection.'),{code:'unavailable'});let b={};try{b=init?.body?JSON.parse(init.body):{};}catch{err('Invalid JSON');}
 const signal=init?.signal||input?.signal;
 if(signal?.aborted)throw new DOMException('Request cancelled.','AbortError');
 const result=bridgeCall(url.pathname,b);
 const response=signal&&readOnly(url.pathname,b)?await readWithDeadline(result,24000,signal):await result;
 return new Response(JSON.stringify(response),{status:200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 }catch(e){
  if(e?.name==='AbortError')throw e;
  const interrupted=!navigator.onLine||transportFailure(e);
  return new Response(JSON.stringify({ok:false,error:String(e.message||e),...(isQuota(e)?{quota:true}:{}),...(interrupted?{transient:true}:{})}),{status:interrupted?503:400,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 }
};
window.addEventListener('offline',networkChanged);
window.addEventListener('online',networkChanged);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&blocked&&activeAdventurePage()&&retryStep<probeDelays.length)queueProbe();});
window.addEventListener('pageshow',e=>{if(e.persisted&&blocked&&activeAdventurePage())networkChanged();});
const ready=check();
// Practice/Story teacher settings: at most one verified fetch per scope set / 15 minutes.
const BALANCE_KEY='rpgSparkBalance',SOLO_BALANCE_MS=30*60*1000;
function balanceStore(){try{const v=JSON.parse(localStorage.getItem(BALANCE_KEY)||'{}');return v&&typeof v==='object'?v:{};}catch(_){return {};}}
function saveBalanceStore(v){try{localStorage.setItem(BALANCE_KEY,JSON.stringify(v));}catch(_){}}
window.RPG_V68_CONNECTION={reconnect:()=>reconnect(true),get requiresReload(){return recoveryStopped;},get connected(){return bootReady&&!blocked&&navigator.onLine;},get blocked(){return blocked;}};
function mailSource(me,now,access){
 const owner=uid(),pid=me.public_id;
 if(!owner||!/^P\d{6,}$/.test(pid))return null;
 const same=()=>{
  if(uid()!==owner)return false;
  try{
   const v=JSON.parse(localStorage.getItem(IDENTITY_KEY)||'null');
   if(v)return v.uid===owner&&v.session?.publicId===pid&&v.session?.code===me.card_code;
  }catch(_){}
  return watchedCard===owner+'|'+pid+'|'+me.card_code;
 };
 const allowed=()=>same()&&access();
 return {same,allowed,identityKey:IDENTITY_KEY,db:window.KuroMail.studentStore({
   db,doc,getDocFromServer,onSnapshot,runTransaction,guard:allowed,now
 },pid)};
}
window.RPG_V66={ready,call:bridgeCall,quoteDuel,cancelSchoolDuel,mailSource,ping:()=>bridgeCall('ping'),teacherToken:async()=>{await teacher();return auth.currentUser.getIdToken();},
 async fetchSoloBalance(mode,stageIds=[],chapterId=null){
  if(blocked||!['practice','story'].includes(mode))return false;
  const scopes=balanceScopes(mode,stageIds,chapterId);
  // v158.5 each setting (Adventure / chapter / stage) is kept on its own for 30 minutes, so the next stage of the
  // same territory only downloads its own stage setting (was: all three again for every stage).
  const store=balanceStore(),kept=store.soloScopes&&typeof store.soloScopes==='object'?store.soloScopes:{},now=Date.now();
  const fresh=x=>x&&now-x.at>=0&&now-x.at<SOLO_BALANCE_MS;
  const need=scopes.filter(scope=>!fresh(kept[scope]));
  // Failure is not fatal: the runtime uses locally cached/built-in values for unranked play.
  const got=need.length?await Promise.all(need.map(scope=>read('gameBalance',scope))):[];
  need.forEach((scope,i)=>{kept[scope]={at:now,config:got[i]||{}};});
  for(const scope of scopes)window.RPG_BALANCE?.apply(scope,kept[scope]?.config||{},'server');
  for(const k of Object.keys(kept))if(!fresh(kept[k]))delete kept[k];
  store.soloScopes=kept;delete store.solo;saveBalanceStore(store);
  return true;
 },
 // v148.9: ranked difficulty only changes when the teacher publishes, which always bumps
 // the mode's settings revision. Keep the published values per revision on this
 // Chromebook: a run start costs one settings read instead of eight.
 async prepareBalanceRun(mode,stageIds=[],chapterId=null){if(blocked)err('Connection required.');const before=await currentConfig(mode);
 const scopes=balanceScopes(mode,stageIds,chapterId),store=balanceStore(),hit=store.ranked?.[mode];
 if(hit&&hit.revision===before&&scopes.every(scope=>scope in (hit.scopes||{}))){
  for(const scope of scopes)window.RPG_BALANCE?.apply(scope,hit.scopes[scope]||{},'server');
  window.RPG_V66_PREPARED_REVISION=before;return before;
 }
 const settings=await Promise.all(scopes.map(scope=>read('gameBalance',scope)));
 for(let i=0;i<scopes.length;i++)window.RPG_BALANCE?.apply(scopes[i],settings[i]||{},'server');
 const after=await currentConfig(mode,true);if(before!==after)err('Difficulty settings changed during run setup.');
 store.ranked={...(store.ranked||{}),[mode]:{revision:after,scopes:Object.fromEntries(scopes.map((scope,i)=>[scope,settings[i]||{}]))}};saveBalanceStore(store);
 window.RPG_V66_PREPARED_REVISION=after;return after;},
 // v148.9 quota saver: no live listener. Opening the leaderboard already downloads the
 // top 20 once; a listener downloaded them all again and re-sent every change while open.
 // Students see new scores the next time they open Rankings (and their own run at once).
 watchRankings(){return ()=>{};}
};
// No periodic connection polling; ranked operations verify current server state.
