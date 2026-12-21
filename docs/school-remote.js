// A separate Firebase app keeps the remote out of the student and owner sessions.
// Only the private invitation and the shared school schedule are accessed here.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut,browserSessionPersistence,setPersistence} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';
import {getFirestore,doc,onSnapshot,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';
const cfg={apiKey:'AIzaSyD13H9-Be2lscbzF5TtQqNYsecOPrdezT4',authDomain:'rpg-typing-versus.firebaseapp.com',projectId:'rpg-typing-versus',storageBucket:'rpg-typing-versus.firebasestorage.app',messagingSenderId:'443758260403',appId:'1:443758260403:web:13185b826a257092adc0c6'};
const app=initializeApp(cfg,'grade-switches'),auth=getAuth(app),db=getFirestore(app);
const P=window.RPG_SCHOOL_POLICY,C=window.RPG_SCHOOL_CLOCK,$=id=>document.getElementById(id);
const invite=doc(db,'schoolDelegates','current'),school=doc(db,'cloudConfig','schoolAccess');
let session=0,stops=[],anchor,user=null,waiting=false,ready=false,renew=0;
// v207 Connection handling:
//  · A short network blip no longer tears the page down. Firestore reconnects its own listeners, so the
//    page only pauses the buttons (再接続中…) and waits; a full reconnect happens after 45 s offline.
//  · A failed school-time check keeps the current (still valid) time and tries again later, instead of
//    dropping the connection. Only a clock jump (sleep) without a fresh check forces a reconnect.
//  · Retries back off (5 s → 10 s → 20 s → 30 s) and the reason is shown under the message.
//  · A repeated invitation snapshot with the same data no longer forces a reconnect.
let tries=0,offlineSince=0,checkAfter=0,sampleFails=0;
const email=u=>(u?.email||'').trim().toLowerCase();
const now=()=>anchor?Math.round(anchor.ms+performance.now()-anchor.at):NaN;
// The device clock agrees with the anchor (no sleep or clock change since the last school-time check).
const steady=()=>!!anchor&&Math.abs(Date.now()-anchor.wall-(performance.now()-anchor.at))<=5000;
function stop(){
 session++;for(const off of stops)off();stops=[];anchor=null;ready=false;offlineSince=0;
}
let wake;
function detail(text=''){const el=$('detail');if(el&&el.textContent!==text)el.textContent=text;}
function screen(message,retry=false,why=''){
 clearTimeout(wake);
 stop();ui.hide(message);$('signin').hidden=!!user;$('exit').hidden=!user;
 $('retry').hidden=!retry;waiting=retry;
 if(retry){tries++;renew=Date.now()+[5000,10000,20000,30000][Math.min(3,tries-1)];}
 detail(why);
}
function why(e){
 const code=String(e?.code||'').replace(/^(firestore|auth)\//,'');
 const text=code||String(e?.message||e||'');
 return text?'（'+text.slice(0,90)+'）':'';
}
function fail(e){
 const code=String(e?.code||'');
 if(code.includes('permission-denied')){screen('利用権限がありません',false,why(e));return;}
 // Spark plan: the daily free reads are used up until the quota resets (midnight US Pacific time).
 if(code.includes('resource-exhausted')||/\((?:429)\)/.test(String(e?.message||''))){
  screen('本日の Firebase 無料枠を使い切りました',true,'午後4時〜5時（日本時間）に回復します。'+why(e));return;
 }
 screen('接続を確認してください',true,why(e));
}
async function sample(id){
 const next=await C.sample(user,cfg.projectId,'schoolDelegates/current');
 if(session!==id)throw Error('stale');
 anchor=next;sampleFails=0;
}
// Connecting: a slow or failed time check is tried 3 times (2 s, then 4 s apart) before giving up.
async function sampleRetry(id){
 for(let i=0;;i++){
  try{return await sample(id);}
  catch(e){if(e?.message==='stale'||i>=2)throw e;await new Promise(r=>setTimeout(r,2000*(i+1)));if(session!==id)throw Error('stale');}
 }
}
const ui=window.schoolSwitches({now,expired(){screen('利用時間外です');},async write(op){
 const id=session;
 if(!ready||offlineSince||!navigator.onLine||!user||user.uid!==auth.currentUser?.uid)throw Error('stale');
 // A fresh school time is best, but a recent one still works if this check fails (the rules check
 // the save against the server clock anyway).
 try{await sample(id);}catch(e){if(e?.message==='stale'||!steady())throw e;}
 return runTransaction(db,async tx=>{
  const d=(await tx.get(invite)).data(),p=(await tx.get(school)).data();
  if(session!==id||!ready||user?.uid!==auth.currentUser?.uid||!p)throw Error('stale');
  const patch=P.remoteEdit(p,op,now(),d,email(user));
  tx.update(school,{...patch,updatedAt:serverTimestamp()});
  return {...p,...patch};
 });
}});
function connect(){
 if(!user){screen('');return;}
 if(!user.emailVerified||!email(user)){screen('利用権限がありません');return;}
 if(!navigator.onLine){screen('接続を確認してください',true,'（オフライン）');return;}
 const keepTries=tries;
 screen('接続中…');tries=keepTries;
 const id=session;
 const error=e=>{if(id===session)fail(e);};
 let permit=null;
 function watch(ref,fn){
  stops.push(onSnapshot(ref,{includeMetadataChanges:true},s=>{
   if(session!==id||s.metadata.hasPendingWrites)return;
   if(s.metadata.fromCache){
    // Lost the live connection. Firestore keeps retrying; pause the buttons meanwhile.
    if(ready&&!offlineSince){offlineSince=Date.now();ui.pause('再接続中…');}
    return;
   }
   if(offlineSince){offlineSince=0;ui.resume();}
   try{fn(s.data());}catch(e){error(e);}
  },error));
 }
 const timeout=setTimeout(()=>{if(session===id&&!ready)screen('接続を確認してください',true,'（応答がありません）');},25000);
 stops.push(()=>clearTimeout(timeout));
 watch(invite,d=>{
  if(!d||P.delegation(d).email!==email(user)){screen('利用権限がありません');return;}
  const key=[d.email,d.from,d.until].join('|');
  if(permit){
   // Same invitation (a metadata-only snapshot): nothing to do. Changed dates: start again.
   if(key!==permit)connect();
   return;
  }
  permit=key;
  sampleRetry(id).then(()=>{
   if(id!==session)return;
   if(now()<d.from||now()>=d.until){
    const delay=d.from-now();
    screen('利用時間外です');
    if(delay>0)wake=setTimeout(connect,Math.min(delay+100,2147483647));
    return;
   }
   watch(school,p=>{
    if(!p||!Number.isSafeInteger(p.rev))throw Error('missing');
    ready=true;tries=0;detail('');ui.receive(p,d);
   });
  }).catch(error);
 });
}
// Re-check the school time without touching the screen (tab shown again, every 15 minutes, after a sleep).
let checking=false;
async function recheck(){
 if(checking||!user||Date.now()<checkAfter)return;
 if(!ready||waiting||!anchor){connect();return;}
 const id=session;checking=true;
 try{await sample(id);if(id===session)ui.render();}
 catch(e){
  if(id!==session||e?.message==='stale')return;
  sampleFails++;
  // The current time is still trustworthy unless the device slept or its clock changed:
  // keep working and try again in a minute.
  if(!steady())fail(e);else checkAfter=Date.now()+60000;
 }finally{checking=false;}
}
$('signin').onclick=async()=>{
 $('signin').disabled=true;
 try{
  const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
  await signInWithPopup(auth,provider);
 }catch(e){if(!user)screen(e.code==='auth/popup-closed-by-user'?'':'ログインできませんでした',false,e.code==='auth/popup-closed-by-user'?'':why(e));}
 finally{$('signin').disabled=false;}
};
$('exit').onclick=async()=>{screen('');try{await signOut(auth);}catch{screen('ログアウトできませんでした',true);}};
$('retry').onclick=()=>{tries=0;user?connect():location.reload();};
window.addEventListener('offline',()=>{if(user&&ready&&!offlineSince){offlineSince=Date.now();ui.pause('再接続中…');}});
window.addEventListener('online',()=>{if(user&&(!ready||waiting))connect();});
window.addEventListener('pageshow',e=>{if(e.persisted&&user)connect();});
// v206 Coming back to this tab only re-checks the school time (the editor and the chosen time stay).
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user)void recheck();});
setInterval(()=>{
 if(document.hidden||!user)return;
 if(waiting&&navigator.onLine&&Date.now()>=renew){connect();return;}
 // Offline for 45 s: Firestore did not recover by itself, so start over.
 if(offlineSince&&Date.now()-offlineSince>45000){screen('接続を確認してください',true,'（再接続できませんでした）');return;}
 if(ready&&anchor&&!offlineSince){
  const elapsed=performance.now()-anchor.at;
  // The computer slept or the clock jumped, or 15 minutes passed: take a fresh school time quietly.
  if(!steady()||elapsed>15*P.MIN)void recheck();
 }
},1000);
window.remoteLoaded=true;
try{
 await setPersistence(auth,browserSessionPersistence);
 onAuthStateChanged(auth,u=>{user=u;tries=0;connect();},fail);
}catch(e){screen('ログインできませんでした',true,why(e));}
