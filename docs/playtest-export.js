/* v148.62 Playtest content export.
   Reads the published game content (Adventure, settings, word lists, banners, Battle Pass, ranked
   config) so the Playtest Server can run the game with the same values — without real Firebase.
   Read-only: nothing is written to Firebase. Student data is never included.
   Used by the Teacher Dashboard ("Playtest content" button) and by the Playtest control page. */
import {initializeApp,getApp,getApps} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
import {getAuth,signInAnonymously} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';
import {getFirestore,doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';

const MODES=['normal','practice','story','challenge','shared'];
const POOLS=['1','2','3','b','all'];
const CONFIGS=['storyContent/published','systemConfig/current','recruitmentConfig/banners','passConfig/current','rankedConfig/current'];

// Firestore Timestamps become {__ts: milliseconds}, the format the playtest sandbox uses.
function plain(v){
 if(v&&typeof v.toMillis==='function')return {__ts:v.toMillis()};
 if(Array.isArray(v))return v.map(plain);
 if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,plain(x)]));
 return v;
}
export async function collectPlaytestContent({cfg=null,onProgress=()=>{}}={}){
 let app;
 if(cfg){app=getApps().find(a=>a.name==='playtest-export')||initializeApp(cfg,'playtest-export');}
 else app=getApp();
 const auth=getAuth(app);
 if(typeof auth.authStateReady==='function')await auth.authStateReady();
 if(!auth.currentUser)await signInAnonymously(auth);
 const db=getFirestore(app);
 const docs={},errors=[];let done=0,total=0;
 const read=async path=>{
  try{const snap=await getDocFromServer(doc(db,...path.split('/')));if(snap.exists())docs[path]=plain(snap.data());}
  catch(e){errors.push(`${path}: ${e.code||e.message}`);}
  onProgress(++done,total);
 };
 const first=[...CONFIGS,...POOLS.map(p=>`vocabPools/${p}`)];
 total=first.length;
 await Promise.all(first.map(read));
 const chapters=docs['storyContent/published']?.chapters||[];
 const scopes=new Set(MODES.map(m=>`gameBalance/mode:${m}`));
 ['1','2','3','4','5'].forEach(n=>scopes.add(`gameBalance/stage:normal:${n}`));
 ['challenge','practice','shared'].forEach(m=>scopes.add(`gameBalance/stage:${m}:1`));
 for(const c of chapters){scopes.add(`gameBalance/chapter:${c.id}`);for(const s of c.stages||[])scopes.add(`gameBalance/stage:story:${s.id}`);}
 const list=[...scopes];total+=list.length;
 for(let i=0;i<list.length;i+=12)await Promise.all(list.slice(i,i+12).map(read));
 const counts={chapters:chapters.length,stages:chapters.reduce((n,c)=>n+(c.stages||[]).length,0),wordLists:POOLS.filter(p=>docs[`vocabPools/${p}`]).length,settings:Object.keys(docs).filter(k=>k.startsWith('gameBalance/')).length};
 return {format:'typing-adventure-playtest-content',version:1,savedAt:Date.now(),docs,counts,errors};
}

// Teacher Dashboard button: downloads playtest-content.json for the Playtest control page.
const button=document.getElementById('ptExport');
if(button){
 const label=button.querySelector('.description');
 const original=label?.textContent||'';
 button.addEventListener('click',async()=>{
  if(button.disabled)return;button.disabled=true;
  try{
   const out=await collectPlaytestContent({onProgress:(d,t)=>{if(label)label.textContent=`Reading content… ${d}/${t}`;}});
   const blob=new Blob([JSON.stringify(out)],{type:'application/json'});
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='playtest-content.json';document.body.appendChild(a);a.click();
   setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},2000);
   if(label)label.textContent=`Saved playtest-content.json (${out.counts.chapters} territories, ${out.counts.settings} settings${out.errors.length?`, ${out.errors.length} could not be read`:''}).`;
  }catch(e){if(label)label.textContent='Could not read content: '+(e.message||e);}
  finally{button.disabled=false;setTimeout(()=>{if(label)label.textContent=original;},15000);}
 });
}
