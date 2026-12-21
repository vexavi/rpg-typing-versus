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
const email=u=>(u?.email||'').trim().toLowerCase();
const now=()=>anchor?Math.round(anchor.ms+performance.now()-anchor.at):NaN;
function stop(){
 session++;for(const off of stops)off();stops=[];anchor=null;ready=false;
}
let wake;
function screen(message,retry=false){
 clearTimeout(wake);
 stop();ui.hide(message);$('signin').hidden=!!user;$('exit').hidden=!user;
 $('retry').hidden=!retry;waiting=retry;renew=Date.now()+20000;
}
function fail(e){
 const denied=String(e?.code||'').includes('permission-denied');
 screen(denied?'利用権限がありません':'接続を確認してください',!denied);
}
async function sample(id){
 const next=await C.sample(user,cfg.projectId,'schoolDelegates/current');
 if(session!==id)throw Error('stale');
 anchor=next;
}
const ui=window.schoolSwitches({now,expired(){screen('利用時間外です');},async write(op){
 const id=session;
 if(!ready||!navigator.onLine||!user||user.uid!==auth.currentUser?.uid)throw Error('stale');
 await sample(id);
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
 if(!navigator.onLine){screen('接続を確認してください',true);return;}
 screen('接続中…');
 const id=session;
 const error=e=>{if(id===session)fail(e);};
 let subscribed=false;
 function watch(ref,fn){
  stops.push(onSnapshot(ref,{includeMetadataChanges:true},s=>{
   if(session!==id||s.metadata.hasPendingWrites)return;
   if(s.metadata.fromCache){if(ready)screen('再接続中…',true);return;}
   try{fn(s.data());}catch(e){error(e);}
  },error));
 }
 const timeout=setTimeout(()=>{if(session===id&&!ready)screen('接続を確認してください',true);},15000);
 stops.push(()=>clearTimeout(timeout));
 watch(invite,d=>{
  if(!d||P.delegation(d).email!==email(user)){screen('利用権限がありません');return;}
  if(subscribed){connect();return;}
  subscribed=true;
  sample(id).then(()=>{
   if(id!==session)return;
   if(now()<d.from||now()>=d.until){
    const delay=d.from-now();
    screen('利用時間外です');
    if(delay>0)wake=setTimeout(connect,Math.min(delay+100,2147483647));
    return;
   }
   watch(school,p=>{
    if(!p||!Number.isSafeInteger(p.rev))throw Error('missing');
    ready=true;ui.receive(p,d);
   });
  }).catch(error);
 });
}
$('signin').onclick=async()=>{
 $('signin').disabled=true;
 try{
  const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
  await signInWithPopup(auth,provider);
 }catch(e){if(!user)screen(e.code==='auth/popup-closed-by-user'?'':'ログインできませんでした');}
 finally{$('signin').disabled=false;}
};
$('exit').onclick=async()=>{screen('');try{await signOut(auth);}catch{screen('ログアウトできませんでした',true);}};
$('retry').onclick=()=>user?connect():location.reload();
window.addEventListener('offline',()=>{if(user)screen('接続を確認してください',true);});
window.addEventListener('online',()=>{if(user)connect();});
window.addEventListener('pageshow',e=>{if(e.persisted&&user)connect();});
// v206 Coming back to this tab only re-checks the school time. It used to reconnect from scratch, which
// closed the end-time editor and threw away the time being chosen (and could cancel a save in progress).
// The live listeners stay attached while the tab is hidden; a real disconnect still shows 再接続中….
let checking=false;
async function recheck(){
 if(checking||!user)return;
 if(!ready||waiting||!anchor){connect();return;}
 const id=session;checking=true;
 try{await sample(id);if(id===session)ui.render();}
 catch(e){if(id===session&&e?.message!=='stale')connect();}
 finally{checking=false;}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user)void recheck();});
setInterval(()=>{
 if(document.hidden||!navigator.onLine||!user)return;
 if(waiting&&Date.now()>=renew){connect();return;}
 if(ready&&anchor){
  const elapsed=performance.now()-anchor.at;
  // The computer slept or the clock jumped, or 15 minutes passed: take a fresh school time quietly.
  if(Math.abs(Date.now()-anchor.wall-elapsed)>5000||elapsed>15*P.MIN)void recheck();
 }
},1000);
window.remoteLoaded=true;
try{
 await setPersistence(auth,browserSessionPersistence);
 onAuthStateChanged(auth,u=>{user=u;connect();},fail);
}catch{screen('ログインできませんでした',true);}
