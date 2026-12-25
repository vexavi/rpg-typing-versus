/* Teacher Adventure Editor — local drafts; one transactional Firestore publish.
 * No Cloud Storage, no polling, no function or Blaze dependencies.
 */
// Firebase is loaded separately AFTER local chapters are displayed.
// Static Firebase imports blocked the entire editor if the CDN was unavailable.
import './conquest-map.js?v=209';
import './conquest-core.js?v=192';
import {cleanStory,safeStoryImage,safeStoryAudio} from './story-format.mjs?v=213';
import {referencedImages,referencedMusic} from './story-asset-names.mjs?v=131.0';
const TEACHER_UID='1BsaIx7kcfUSRO3rhNbHsJPRHkw1';
const DRAFT_KEY='rpg_story_teacher_draft_v87';
const CHAPTER_1_BATTLE_THEME='story/audio/ch1-battle.webm';
// v148.21 Built-in battle themes for each territory (a stage's own track always wins).
// v148.22 Stage 5 of each territory has its own boss theme.
const STAGE5_BATTLE_THEME={'1':{file:'story/audio/ch1-stage5.webm',label:'ch1-stage5.webm'},'2':{file:'story/audio/valcrest-stage5.webm',label:'valcrest-stage5.webm'},'3':{file:'story/audio/vesper-stage5.webm',label:'vesper-stage5.webm'}};
const TERRITORY_BATTLE_THEME={'1':{file:CHAPTER_1_BATTLE_THEME,name:'The Rift',label:'ch1-battle.webm'},'2':{file:'story/audio/valcrest-battle.webm',name:'Valcrest',label:'valcrest-battle.webm'},'3':{file:'story/audio/vesper-battle.webm',name:'Vesper',label:'vesper-battle.webm'}};
const STAGE_BASE=[{fallSpeedPxPerSec:41,spawnEveryMs:2950,hitDamage:1},{fallSpeedPxPerSec:44,spawnEveryMs:2850,hitDamage:1},{fallSpeedPxPerSec:49,spawnEveryMs:2750,hitDamage:1},{fallSpeedPxPerSec:51,spawnEveryMs:2850,hitDamage:1},{fallSpeedPxPerSec:58,spawnEveryMs:2550,hitDamage:1}];
const STAGE_FIELDS={fallSpeedPxPerSec:['Falling speed (px/s)',5,250,1],spawnEveryMs:['Word spawn interval (ms)',180,15000,1],hitDamage:['Base attack multiplier',1,100,1],missDamage:['Incorrect answer damage',1,10,1],overflowDamage:['Overflow damage per second',1,10,1],cometDamage:['Comet impact damage',1,10,1],shootingStarDamage:['Shooting Star damage',1,10,1]};
const CQ=window.RPG_CONQUEST;
const damageScale=key=>['bossHp','missDamage','overflowDamage','cometDamage','shootingStarDamage'].includes(key)?10:1;
const showDamage=(key,value)=>value*damageScale(key);
const DAMAGE_DEFAULTS={hitDamage:1,missDamage:1,overflowDamage:1,cometDamage:2,shootingStarDamage:2};
let liveBalance={},liveRequestId=0;const balanceCache=new Map();let draftTimer=null,activeTab="encounters";
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=obj=>JSON.parse(JSON.stringify(obj));
let db=null,cloud=null,cloudTask=null;
function errorMessage(e){
 const code=String(e?.code||''),s=String(e?.message||e||'Connection failed');
 if(code.includes('permission-denied')||s.includes('Missing or insufficient permissions'))return 'Firestore Story rules missing or the teacher account is not authorized.';
 if(code.includes('popup-blocked'))return 'Allow Google sign-in popups and try again.';
 if(code.includes('unauthorized-domain'))return 'This site is not authorized for Firebase sign-in.';
 return s.slice(0,240);
}
function missingStoryRule(e){return String(e?.code||'').includes('permission-denied')||String(e?.message||'').includes('Missing or insufficient permissions');}
async function connectFirebase(){
 if(cloud)return cloud;
 if(!cloudTask)cloudTask=(async()=>{
  const [api,firestore,story,app]=await Promise.all([
   import('./cloud-api.js?v=170'),
   import('https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js'),
   import('./story-content-cloud.js'),
   import('https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js')
  ]);
  db=firestore.getFirestore(app.getApp());
  cloud={api,firestore,story};return cloud;
 })().catch(error=>{cloudTask=null;throw error;});
 return cloudTask;
}
const currentTeacher=async()=> (await connectFirebase()).api.currentTeacher();
const googleTeacher=async()=> (await connectFirebase()).api.googleTeacher();
const teacherSignOut=async()=> (await connectFirebase()).api.teacherSignOut();
const loadPublishedStory=async()=> (await connectFirebase()).story.loadPublishedStory({fresh:true});
function cloudMethod(name,...args){if(!cloud)throw Error('Firebase is not connected. Use Reload Published to reconnect.');return cloud.firestore[name](...args);}
const doc=(...args)=>cloudMethod('doc',...args);
const getDocFromServer=(...args)=>cloudMethod('getDocFromServer',...args);
const runTransaction=(...args)=>cloudMethod('runTransaction',...args);
const serverTimestamp=(...args)=>cloudMethod('serverTimestamp',...args);

let teacher=null,chapters=[],chapterIndex=0,stageIndex=0,loadedRevision=0,publishedOrder=[],retiredStages=new Set(),retiredChapters=new Set(),dirty=false,busy=false,cloudAvailable=false,authReadId=0;
function status(message,bad=false,success=false){$('status').textContent=message;$('status').className=bad?'error':success?'success':'';}
function checkAuth(){return Boolean(teacher&&teacher.uid===TEACHER_UID);}
function updateAuth(){
 $('google').hidden=!!teacher;$('signout').hidden=!teacher;
 $('publish').disabled=busy||!checkAuth()||!chapters.length||!cloudAvailable;
 $('saveDraft').disabled=busy||!chapters.length;
 $('reload').disabled=busy;$('import').disabled=busy;document.querySelector('.layout').inert=busy;$('operatorFields').inert=busy;
}
function markDirty(){dirty=true;status('Unpublished changes.');clearTimeout(draftTimer);draftTimer=setTimeout(()=>{if(!dirty)return;try{writeDraft(true);}catch(e){status('Draft not saved: '+e.message,true);}},650);}
window.addEventListener('beforeunload',event=>{if(dirty){try{writeDraft(true);}catch{}}if(dirty||busy){event.preventDefault();event.returnValue='';}});

function currentChapter(){return chapters[chapterIndex]||null;}
function currentStage(){return currentChapter()?.stages[stageIndex]||null;}
function generateNumber(numbers){const set=new Set(numbers.map(String));for(let i=1;i<=9999;i++)if(!set.has(String(i)))return String(i);throw Error('No available IDs.');}

function nextStageId(ch){const prefix=ch.id+'-';const used=[...ch.stages.map(s=>s.id),...retiredStages].filter(s=>s.startsWith(prefix)).map(s=>s.slice(prefix.length));return prefix+generateNumber(used);}
function newStage(ch){const id=nextStageId(ch);return {id,title:`Stage ${id}`,description:'',type:'battle-only',battle:{template:1,bossName:'Enemy',bossHp:20},stars:{damageMax:[0,1,2,3]},unlock:{stageId:'',minStars:0},intro:[],outro:[]};}
function currentOrder(){return chapters.flatMap(ch=>ch.stages.map(st=>st.id));}
function writeDraft(automatic=false){
 clearTimeout(draftTimer);
 const payload={...cleanStory({chapters}),revision:loadedRevision,retiredStageIds:[...retiredStages],retiredChapterIds:[...retiredChapters]};
 localStorage.setItem(DRAFT_KEY,JSON.stringify(payload));dirty=false;
 // An autosave must not wipe an error the teacher still needs to read (e.g. a failed Publish).
 if(!(automatic&&$('status').className==='error'))status(automatic?'Draft autosaved · unpublished':'Draft saved · unpublished',false,true);
}
function swap(arr,i,j){if(j<0||j>=arr.length)return false;[arr[i],arr[j]]=[arr[j],arr[i]];return true;}
// v148.12 Media library. Pictures and music come ONLY from the files that ship with the game
// (listed in asset-manifest.js, rebuilt by scripts/update-build-id.cjs). The editor never uploads:
// new files are added to the game folder (docs/story/images, docs/story/audio) and then appear here.
const MEDIA_HINT='Only files that ship with the game can be chosen. To add a new picture or song, send it to Claude to add to the game files; after that update is uploaded it appears in this list.';
const MEDIA_IMAGE=/^story\/images\/[\w.-]+\.(?:png|webp|jpg|jpeg|svg)$/i,MEDIA_AUDIO=/^story\/audio\/[a-zA-Z0-9][\w.-]*\.(?:mp3|m4a|webm|opus|ogg|wav)$/i;
function shippedImages(){return Object.keys(window.RPG_ASSET_MANIFEST||{}).filter(p=>MEDIA_IMAGE.test(p)).sort();}
// The world map and the built-in 'no art' placeholders are not offered as stage pictures.
function libraryImages(){return shippedImages().filter(p=>!/conquest-world|map-placeholder|boss-placeholder|stage-bg-placeholder/.test(p));}
function libraryAudio(){return Object.keys(window.RPG_ASSET_MANIFEST||{}).filter(p=>MEDIA_AUDIO.test(p)&&!/\/recruit-/.test(p)).sort();}
const inImageLibrary=p=>shippedImages().includes(p),inAudioLibrary=p=>libraryAudio().includes(p);
const mediaName=p=>String(p||'').split('/').at(-1);
const missingLabel=p=>`⚠ ${mediaName(p)} (not in the game files)`;

function assetOptions(current=''){const options=libraryImages();if(current&&!options.includes(current))options.unshift(current);return options;}
function imageOptionLabel(path){return inImageLibrary(path)?mediaName(path):missingLabel(path);}
function optionMarkup(selected='',none='None'){return `<option value="">${esc(none)}</option>`+assetOptions(selected).map(path=>`<option value="${esc(path)}" ${path===selected?'selected':''}>${esc(imageOptionLabel(path))}</option>`).join('');}

function assetPreview(path){return inImageLibrary(path)?path:'';}
function audioOptions(selected=''){const paths=libraryAudio();if(selected&&!paths.includes(selected))paths.unshift(selected);return paths;}
function audioPreview(path){return inAudioLibrary(path)?path:'';}
function audioOptionsMarkup(selected=''){return `<option value="">${String(currentChapter()?.id)==='1'?'The Rift theme (default)':TERRITORY_BATTLE_THEME[String(currentChapter()?.id)]?`${TERRITORY_BATTLE_THEME[String(currentChapter()?.id)].name} theme (default)`:'None (silent)'}</option>`+audioOptions(selected).map(path=>`<option value="${esc(path)}" ${path===selected?'selected':''}>${esc(inAudioLibrary(path)?mediaName(path):missingLabel(path))}</option>`).join('');}
// Every picture / track a draft points at that is not in the game files.
function missingMedia(list=chapters){const imgs=new Set(),music=new Set();for(const ch of list){const art=ch.conquest?.banner?.art;if(art&&!inImageLibrary(art))imgs.add(art);for(const st of ch.stages||[]){for(const key of ['bossSprite','battleBackground'])if(st.battle?.[key]&&!inImageLibrary(st.battle[key]))imgs.add(st.battle[key]);if(st.battle?.bgmFile&&!inAudioLibrary(st.battle.bgmFile))music.add(st.battle.bgmFile);for(const phase of ['intro','outro'])for(const sc of st[phase]||[])if(sc.image&&!inImageLibrary(sc.image))imgs.add(sc.image);}}return {images:[...imgs],music:[...music]};}
function catalog(){return (window.RPG_MECHANICS?.list()||[]).filter(m=>!m.modes?.length||m.modes.includes('story'));}
function inherited(key,st=currentStage()){
 const base=STAGE_BASE[Math.min(4,Math.max(0,(Number(st?.battle?.template)||1)-1))]||STAGE_BASE[0];
 if(key in DAMAGE_DEFAULTS&&key!=='hitDamage')return {value:DAMAGE_DEFAULTS[key],source:'built-in'};
 let value=base[key],source='built-in';
 for(const scope of [`mode:story`,`chapter:${currentChapter()?.id}`,`stage:story:${st?.id}`]){
  if(liveBalance[scope]?.values?.[key]!==undefined){value=liveBalance[scope].values[key];source=scope}
 }
 return {value,source};
}
function fillLiveValues(){
 const st=currentStage();if(!st)return;
 for(const key of Object.keys(STAGE_FIELDS)){
  const input=$('stageFields').querySelector(`[data-battle-field="${key}"]`);
  const label=$('stageFields').querySelector(`[data-current-field="${key}"]`);
  if(!input||!label)continue;
  const data=inherited(key,st),own=st.battle[key];
  if(own===undefined||own===null){if(document.activeElement!==input)input.value=String(showDamage(key,data.value))}
  label.textContent=`Current: ${showDamage(key,own??data.value)} · ${own!==undefined&&own!==null?'Stage override':data.source}`;
 }
 const panicInput=$('stageFields').querySelector('[data-damage-panic]');
 if(panicInput&&document.activeElement!==panicInput)panicInput.value=String(panicDamageValue(st)*10);
 const info=$('current-status');if(info)info.textContent=checkAuth()?'Stage values override the default settings.':'Sign in to read legacy inherited settings.';
}
async function loadLiveValues(){
 const st=currentStage();if(!st)return;
 const stage=st.id,chapter=currentChapter().id,token=++liveRequestId;
 liveBalance={};fillLiveValues();
 if(!checkAuth())return;
 try{
  const scopes=[`mode:story`,`chapter:${chapter}`,`stage:story:${stage}`];
  const snaps=await Promise.all(scopes.map(id=>{if(!balanceCache.has(id)){const pending=getDocFromServer(doc(db,'gameBalance',id)).catch(e=>{balanceCache.delete(id);throw e;});balanceCache.set(id,pending);}return balanceCache.get(id);}));
  if(token!==liveRequestId||currentStage()?.id!==stage)return;
  liveBalance=Object.fromEntries(scopes.map((id,i)=>[id,snaps[i].exists()?snaps[i].data():{}]));
  fillLiveValues();
  for(const input of $('stageFields').querySelectorAll('[data-mechanic-id]')){const m=input.dataset.mechanicId,k=input.dataset.mechanicKey;if(st.battle?.mechanics?.[m]?.[k]!==undefined||document.activeElement===input)continue;let value;for(const scope of scopes)if(liveBalance[scope]?.mechanics?.[m]?.[k]!==undefined)value=liveBalance[scope].mechanics[m][k];if(value===undefined){const field=catalog().find(x=>x.id===m)?.fields.find(x=>x.key===k);value=field?.default??(field?.type==='boolean'?false:field?.min);}if(value!==undefined)input.value=String(value);}
 }catch(error){if(token===liveRequestId)status('Could not read existing Game Settings: '+errorMessage(error),true)}
}
function panicDamageValue(st){
 let value=1;
 for(const scope of ['mode:story',`chapter:${currentChapter()?.id}`,`stage:story:${st.id}`]){
  const v=liveBalance[scope]?.mechanics?.panic?.damage;if(typeof v==='number'&&v>=1&&v<=10)value=v;
 }
 return st.battle?.mechanics?.panic?.damage??value;
}
function damageSettings(st){
 const fields=Object.keys(DAMAGE_DEFAULTS).map(key=>{
  const [label,min,max,step]=STAGE_FIELDS[key],actual=st.battle?.[key]??inherited(key,st).value;
  return `<div class="field"><label for="battle-${key}">${esc(label)}</label><input id="battle-${key}" data-battle-field="${key}" type="number" min="${showDamage(key,min)}" max="${showDamage(key,max)}" step="${showDamage(key,step)}" value="${esc(showDamage(key,actual))}"><span class="muted" data-current-field="${key}">Current: ${esc(showDamage(key,actual))}</span></div>`;
 }).join('');
 const panic=String(currentChapter()?.id)==='1'?`<div class="field"><label for="battle-panicDamage">Panic word damage</label><input id="battle-panicDamage" data-damage-panic="true" type="number" min="10" max="100" step="10" value="${esc(panicDamageValue(st)*10)}"><span class="muted">When Panic is enabled in The Rift.</span></div>`:'';
 return `<section class="section damage-settings"><div class="editheading"><h3>Damage Settings</h3></div><div class="grid">${fields}${panic}</div><div class="grid"><label><input type="checkbox" data-battle-field="cometEnabled" ${st.battle?.cometEnabled===true?'checked':''}> Enable Comet (every 4th spawn, starting with the first)</label><label><input type="checkbox" data-battle-field="shootingStarEnabled" ${st.battle?.shootingStarEnabled===true?'checked':''}> Enable Shooting Star (every 3rd spawn, 4-second countdown after landing)</label></div><div class="boss-sprite-actions"><button type="button" data-action="copy-damage">Copy damage to territory</button><button type="button" data-action="reset-damage">Reset damage defaults</button></div><p class="muted">HP and mechanics are unchanged.</p></section>`;
}

// ---- v148.10 Stage effects: a simple "active list + add picker" instead of every setting at once.
const EFFECT_ICON={sleepy:'😴',delirium:'🌀',panic:'🚨',disorientation:'💫',repression:'🌫️',fortification:'🛡️',reinforcements:'👥',siege:'🏰',encirclement:'↔️',duel:'⚔️',poison:'☠️',blood_pact:'🩸',infiltration:'🗡️',death_mark:'⏳',moonlit_execution:'🌙',acqua_in_bocca:'🤫',inchiostro_nero:'🖋️',informatore:'🕵️',libro_nero:'📒',commissione:'🎩',crystallization:'💎',resonance:'🌘',assimilation:'🕸️',echoes:'👥',eternal_preservation:'⌛',fiuto_del_lupo:'🐺',due_lame:'⚔️',il_branco:'🌕',ti_conosco:'🎭',catastrofe:'🎪',drift_words:'🍃'};
const EFFECT_NEEDS={delirium:'sleepy',assimilation:'crystallization',due_lame:'fiuto_del_lupo',il_branco:'due_lame',ti_conosco:'fiuto_del_lupo',catastrofe:'fiuto_del_lupo'};
// One plain-English line per effect for the picker (the full rules show in Settings).
const EFFECT_BLURB={fiuto_del_lupo:'A hunt: find the right English word before the wolf arrives.',due_lame:'A Silver Sword word ends the hunt safely, but the wolf joins the boss.',il_branco:'Three wolves take sides and slow down or speed up the words.',ti_conosco:'The boss learns the player’s habits and changes the next hunt.',catastrofe:'At 50 % HP: best of three hunts for the whole pack.',crystallization:'Some words are sealed in crystal until other words are cleared.',resonance:'Time stops: recall one word typed earlier, from its Japanese only.',assimilation:'A crystal that lands keeps spreading to other words.',echoes:'Words the player cleared come back with only their first and last letters.',eternal_preservation:'The boss rebuilds cleared words at 75, 50 and 25 % HP.',drift_words:'Some words fall slower than others.',sleepy:'The screen blinks dark like heavy eyelids.',delirium:'When the eyes close, words change to new words.',panic:'Red words that hurt more when they land.',disorientation:'Words freeze, then suddenly speed up.',repression:'Some words are hidden by dark mist.',
 fortification:'Armored words must be typed twice.',reinforcements:'A big wave of words arrives at once.',siege:'Giant words take up extra space.',encirclement:'Words come in from the sides.',duel:'A golden word to clear for bonus damage.',
 poison:'Landed words hurt a little over time.',blood_pact:'A marked word heals the boss if it lands.',infiltration:'A fast word sneaks to the bottom and locks others.',death_mark:'A countdown word — clear it before time runs out.',moonlit_execution:'Everything freezes; clear the marked words fast.',
 acqua_in_bocca:'Some words hide their spelling; recall it from the Japanese.',inchiostro_nero:'Black ink slowly covers the spelling.',informatore:'A linked pair: play safe for a hint, or guess for double damage.',libro_nero:'Words the player failed come back.',commissione:'The boss calls three recall meetings, then speeds up.'};
const TERRITORY_EFFECTS={'1':['sleepy','delirium','panic','disorientation','repression'],'2':['fortification','reinforcements','siege','encirclement','duel'],'3':['poison','blood_pact','infiltration','death_mark','moonlit_execution'],'4':['acqua_in_bocca','inchiostro_nero','informatore','libro_nero','commissione'],'5':['crystallization','resonance','assimilation','echoes','eternal_preservation'],'6':['fiuto_del_lupo','due_lame','il_branco','ti_conosco','catastrofe']};
const TERRITORY_EFFECT_TITLE={'1':'The Rift · Special Mechanics','2':'Valcrest · Special Mechanics','3':'Vesper · Special Mechanics','4':'Belladonna · Special Mechanics','5':'Aeternum · Special Mechanics','6':'Lunacorte · Special Mechanics'};
let openEffect='',effectPickerOpen=false;
function effectScopes(st){return ['mode:story',`chapter:${currentChapter()?.id}`,`stage:story:${st.id}`];}
function effectOn(m,st){
 const own=st.battle?.mechanics?.[m.id]?.enabled;if(own!==undefined)return own===true;
 let v=m.fields.find(f=>f.key==='enabled')?.default;for(const scope of effectScopes(st))if(liveBalance[scope]?.mechanics?.[m.id]?.enabled!==undefined)v=liveBalance[scope].mechanics[m.id].enabled;
 return v===true;
}
function effectValue(m,field,st){
 const own=st.battle?.mechanics?.[m.id]?.[field.key];if(own!==undefined)return own;
 let v=field.default??(field.type==='boolean'?false:field.min);for(const scope of effectScopes(st))if(liveBalance[scope]?.mechanics?.[m.id]?.[field.key]!==undefined)v=liveBalance[scope].mechanics[m.id][field.key];
 return v;
}
function effectsFor(ch){const mine=TERRITORY_EFFECTS[String(ch.id)]||[],all=Object.values(TERRITORY_EFFECTS).flat();return catalog().filter(m=>mine.includes(m.id)||!all.includes(m.id));}
const effectFields=m=>m.fields.filter(f=>f.key!=='enabled'&&!(m.id==='panic'&&f.key==='damage'));
const effectLabel=m=>String(m.label||m.id).split(' · ')[0];
const effectShort=m=>{if(EFFECT_BLURB[m.id])return EFFECT_BLURB[m.id];const d=String(m.description||'');const i=d.indexOf('. ');return i>0&&i<120?d.slice(0,i+1):d.slice(0,120)};
function effectsMarkup(st,ch){
 const list=effectsFor(ch),active=list.filter(m=>effectOn(m,st)),idle=list.filter(m=>!effectOn(m,st));
 const territory=TERRITORY_EFFECT_TITLE[String(ch.id)];
 const card=m=>{
  const open=openEffect===m.id,fields=effectFields(m);
  const summary=fields.slice(0,3).map(f=>`${esc(f.label)}: <b>${esc(f.type==='boolean'?(effectValue(m,f,st)?'On':'Off'):effectValue(m,f,st))}</b>`).join(' · ');
  const controls=fields.map(f=>{const attr=`data-mechanic-id="${esc(m.id)}" data-mechanic-key="${esc(f.key)}"`,v=effectValue(m,f,st);
   const input=f.type==='boolean'?`<select ${attr}><option value="true" ${v===true?'selected':''}>On</option><option value="false" ${v!==true?'selected':''}>Off</option></select>`
    :`<input type="number" ${attr} min="${f.min}" max="${f.max}" step="${f.step||1}" value="${esc(v)}">`;
   return `<div class="field"><label>${esc(f.label)}</label>${input}<span class="muted">${f.type==='boolean'?'':`${f.min}–${f.max} · default ${esc(f.default??f.min)}`}</span></div>`;}).join('');
  return `<div class="se-effect${open?' open':''}"><div class="se-effect-head"><span class="se-effect-icon" aria-hidden="true">${EFFECT_ICON[m.id]||'✨'}</span><div class="se-effect-name"><b>${esc(effectLabel(m))}</b><small>${summary||esc(effectShort(m))}</small></div>
   <button type="button" data-action="effect-edit" data-effect="${esc(m.id)}">${open?'Done':'Settings'}</button><button type="button" class="danger" data-action="effect-remove" data-effect="${esc(m.id)}">Remove</button></div>
   ${open?`<div class="se-effect-body"><p class="muted">${esc(m.description||'')}</p><div class="grid">${controls}</div><button type="button" data-action="effect-reset" data-effect="${esc(m.id)}">Reset to defaults</button></div>`:''}</div>`;
 };
 const pick=m=>`<button type="button" class="se-effect-pick" data-action="effect-add" data-effect="${esc(m.id)}"><span class="se-effect-icon" aria-hidden="true">${EFFECT_ICON[m.id]||'✨'}</span><span><b>${esc(effectLabel(m))}</b><small>${esc(effectShort(m))}</small>${EFFECT_NEEDS[m.id]?`<em>Also turns on ${esc(effectLabel(list.find(x=>x.id===EFFECT_NEEDS[m.id])||{id:EFFECT_NEEDS[m.id]}))}</em>`:''}</span></button>`;
 const copy=String(ch.id)==='1'?`<button type="button" data-action="copy-ch1-mechanics">Copy to all Rift stages</button>`:`<button type="button" data-action="copy-effects">Copy to all stages in ${esc(territoryName(ch.id))}</button>`;
 const plan=regionPreset(ch.id).length?`<button type="button" data-action="region-plan" title="Creates missing stages ${esc(ch.id)}-1 to ${esc(ch.id)}-5 and turns on the planned effects">Set up stages ${esc(ch.id)}-1 to ${esc(ch.id)}-5</button>`:'';
 return `<div class="se-effects">
  <div class="se-effects-top"><span class="muted">${territory?`${esc(territory)} + general effects.`:'General effects.'} Effects only change this stage.${String(ch.id)==='1'?' Delirium needs Sleepy. Darkness pauses new spawns.':''}</span>${plan}${active.length?copy:''}</div>
  ${active.length?active.map(card).join(''):'<p class="se-effects-empty">No effects yet — this stage is a plain battle.</p>'}
  ${idle.length?`<details class="se-effect-add" data-sec-local="add" ${effectPickerOpen?'open':''}><summary>+ Add effect</summary><div class="se-effect-grid">${idle.map(pick).join('')}</div></details>`:''}
 </div>`;
}
// v148.12: one click sets every picture / track that is not in the game files back to None.
function clearMissingMedia(){const {images,music}=missingMedia();const gone=new Set([...images,...music]);let n=0;
 for(const ch of chapters){if(gone.has(ch.conquest?.banner?.art)){ch.conquest.banner.art='';n++;}
  for(const st of ch.stages||[]){for(const key of ['bossSprite','battleBackground','bgmFile'])if(gone.has(st.battle?.[key])){st.battle[key]='';n++;}
   for(const phase of ['intro','outro'])for(const sc of st[phase]||[])if(gone.has(sc.image)){sc.image='';n++;}}}
 $('fixMissing')?.remove();markDirty();render();renderMediaLibrary();status(`${n} missing file${n===1?'':'s'} set to None. Press Publish again.`,false,true);}
function missingWhere(path){const out=[];for(const ch of chapters){if(ch.conquest?.banner?.art===path)out.push(`${territoryName(ch.id)} banner`);for(const st of ch.stages||[]){if(st.battle?.bossSprite===path)out.push(`${st.id} boss`);if(st.battle?.battleBackground===path)out.push(`${st.id} background`);if(st.battle?.bgmFile===path)out.push(`${st.id} music`);for(const phase of ['intro','outro'])(st[phase]||[]).forEach((sc,i)=>{if(sc.image===path)out.push(`${st.id} ${phase} slide ${i+1}`);});}}return out.join(', ')||'unused';}
// Media tab: what the game ships with, plus anything the draft points at that it doesn't.
function renderMediaLibrary(){const box=$('mediaLibrary');if(!box)return;const imgs=libraryImages(),music=libraryAudio(),{images,music:lost}=missingMedia();
 const used=new Set([...referencedImages(chapters),...referencedMusic(chapters)]);
 box.innerHTML=`<p class="muted">${esc(MEDIA_HINT)}</p>
 ${images.length||lost.length?`<div class="media-missing"><strong>${images.length+lost.length} file${images.length+lost.length===1?'':'s'} in this draft are not in the game files</strong><ul>${[...images,...lost].map(p=>`<li>${esc(mediaName(p))} — ${esc(missingWhere(p))}</li>`).join('')}</ul><button type="button" data-action="media-clear-missing">Use None for these</button></div>`:''}
 <h3>Pictures · ${imgs.length}</h3><div class="media-grid">${imgs.map(p=>`<figure class="media-item"><img src="${esc(p)}" alt="" loading="lazy"><figcaption>${esc(mediaName(p))}${used.has(p)?' <span class="media-used">in use</span>':''}</figcaption></figure>`).join('')||'<p class="muted">No pictures yet.</p>'}</div>
 <h3>Music · ${music.length}</h3><ul class="media-music">${music.map(p=>`<li><span>${esc(mediaName(p))}${used.has(p)?' <span class="media-used">in use</span>':''}</span><audio controls preload="none" src="${esc(p)}"></audio></li>`).join('')||'<li class="muted">No music yet.</li>'}</ul>`;}
function battleStages(ch){return (ch?.stages||[]).filter(s=>s.type!=='story-only');}
function territoryName(id){return window.RPG_CONQUEST_MAP.name(id);}
function globalOperators(){return chapters.find(ch=>Object.keys(ch.conquest?.operators||{}).length)?.conquest.operators||{};}
const visibilityLabel={enabled:'Enabled',soon:'Coming Soon',hidden:'Hidden'};
function ensureConfig(ch){return ch.conquest ||= CQ.normalizeConfig(undefined,false,ch.id);}
function renderNav(){
 const atlas=window.RPG_CONQUEST_MAP;
 const row=(c,i)=>{const region=atlas.byId(c.id),count=battleStages(c).length;return `<div class="navrow"><button class="navitem cq-territory-nav" data-action="select-chapter" data-i="${i}" aria-current="${i===chapterIndex}" style="--faction:${region?.color||'#888'}"><span class="cq-swatch"></span><span>${esc(territoryName(c.id))}<small>${count} stage${count===1?'':'s'} · ${visibilityLabel[CQ.visibility(c)]}</small></span></button><div class="navcontrols"><button data-action="chapter-up" data-i="${i}" ${i===0?'disabled':''} aria-label="Move territory up">▲</button><button data-action="chapter-down" data-i="${i}" ${i===chapters.length-1?'disabled':''} aria-label="Move territory down">▼</button></div></div>`;};
 const unmade=atlas.regions.filter(r=>!chapters.some(ch=>ch.id===r.id));
 const extraRow=r=>`<div class="navrow"><button class="navitem cq-territory-nav" data-action="create-territory" data-id="${r.id}" style="--faction:${r.color}" ${retiredChapters.has(r.id)?'disabled':''}><span class="cq-swatch"></span><span>${esc(r.name)}<small>${retiredChapters.has(r.id)?'Retired ID':'+ Create territory'}</small></span></button></div>`;
 const starters=unmade.filter(r=>['1','2','3'].includes(r.id)),others=unmade.filter(r=>!['1','2','3'].includes(r.id));
 $('chapterList').innerHTML=chapters.map(row).join('')+starters.map(extraRow).join('')+(others.length?`<details class="se-fold se-more-territories" data-sec="territories" ${openSections.has('territories')?'open':''}><summary><b>More territories</b><small>${others.length} not created yet</small></summary>${others.map(extraRow).join('')}</details>`:'');
 const ch=currentChapter(),battles=battleStages(ch);
 $('stageList').innerHTML=battles.map((st,i)=>{const idx=ch.stages.indexOf(st);return `<div class="navrow"><button class="navitem" data-action="select-stage" data-i="${idx}" aria-current="${idx===stageIndex}">${String(i+1).padStart(2,'0')} · ${esc(st.title)}${i===battles.length-1?'<small class="cq-final">FINAL BOSS</small>':''}</button><div class="navcontrols"><button data-action="stage-up" data-i="${idx}" ${i===0?'disabled':''} aria-label="Move stage up">▲</button><button data-action="stage-down" data-i="${idx}" ${i===battles.length-1?'disabled':''} aria-label="Move stage down">▼</button></div></div>`;}).join('');
 $('addStage').disabled=!ch||busy;$('addChapter').disabled=busy||!atlas.regions.some(r=>!chapters.some(ch=>ch.id===r.id)&&!retiredChapters.has(r.id));
}
function selectFirstEncounter(){const ch=currentChapter();stageIndex=ch?.stages.findIndex(st=>st.type!=='story-only')??-1;}
// Hard regions (v209 Belladonna, v212 Aeternum, v213 Lunacorte): five stages with the planned effects (each stage keeps the earlier ones).
const regionPreset=id=>({'4':window.RPG_BELLADONNA,'5':window.RPG_AETERNUM,'6':window.RPG_LUNACORTE})[String(id)]?.PRESET||[];
function applyRegion(ch){
 let added=0;
 for(const p of regionPreset(ch.id)){
  let st=ch.stages.find(s=>s.id===p.id);
  if(!st){if(retiredStages.has(p.id))continue;st={...newStage(ch),id:p.id,title:p.title};st.battle={...st.battle,template:p.template,bossHp:p.bossHp};ch.stages.push(st);added++;}
  if(st.type==='story-only'||!st.battle)continue; // a story page has no battle
  st.battle.mechanics ||= {};for(const id of TERRITORY_EFFECTS[String(ch.id)])st.battle.mechanics[id]={...(st.battle.mechanics[id]||{}),enabled:p.mechanics.includes(id)};
 }
 return added;
}
function createTerritory(id){if(busy||chapters.some(c=>c.id===id)||retiredChapters.has(id)||chapters.length>=40)return;const ch={id,title:territoryName(id),subtitle:'',stages:[],conquest:CQ.normalizeConfig({operators:globalOperators()},false,id)};applyRegion(ch);if(!ch.stages.length)ch.stages.push(newStage(ch));chapters.push(ch);chapterIndex=chapters.length-1;stageIndex=0;markDirty();render();}
function renderEnhancements(ch){const cfg=ensureConfig(ch),r=cfg.rewards;return `<details class="cq-settings cq-enhancements" ${activeTab==='enhancements'?'open':''}><summary>Enhancement rewards <span>${r.max} max · ${r.types.length} types</span></summary><div class="cq-config-body"><div class="grid cq-rewards-grid"><div class="field"><label>Maximum rewards per operation</label><input type="number" data-reward-max min="0" max="6" step="1" value="${r.max}"></div>${r.weights.map((n,i)=>`<div class="field"><label>${i+4}★ chance (%)</label><input type="number" min="0" max="100" step="1" data-weight="${i}" value="${n}"></div>`).join('')}</div><p class="muted" id="rarity-total">Total: ${r.weights.reduce((a,b)=>a+b,0)}% (must equal 100%)</p><div class="cq-reward-pool">${CQ.pool.map(e=>`<label><input type="checkbox" data-reward-type="${e.id}" ${r.types.includes(e.id)?'checked':''}> <span>${esc(e.name)}<small>${e.label}</small></span></label>`).join('')}</div><div class="cq-reward-amounts"><div class="cq-reward-amount-row"><strong>Reward amount</strong><b>4★</b><b>5★</b><b>6★</b></div>${CQ.pool.map(e=>`<div class="cq-reward-amount-row"><span>${esc(e.label)}${e.id==='hp'||e.id==='recovery'?'':' (%)'}</span>${(r.values[e.id]||CQ.defaultRewardValues(e.id)).map((n,i)=>`<input aria-label="${esc(e.name)} ${i+4} star amount" type="number" min="1" max="${CQ.rewardMax(e.id)}" step="1" data-amount-id="${e.id}" data-amount-tier="${i}" value="${n??''}">`).join('')}</div>`).join('')}</div><button data-action="reset-rewards" type="button">Reset enhancements</button></div></details>`;}
function renderOperatorSettings(){const overrides=globalOperators();$('operatorFields').innerHTML=`<div class="editheading"><h2>Operator Stats · All Territories</h2><button type="button" data-action="reset-all-operators">Reset all</button></div><p class="muted">Adventure only. Starting HP includes existing HP passives (Mara and Vern). Other passive mechanics stay unchanged.</p><div class="cq-operator-grid">${Object.entries(CQ.names).map(([id,name])=>{const values={...CQ.defaultOperator(id),...overrides[id]};return `<section class="cq-operator"><div class="cq-operator-head"><img src="assets/profile-icons/${id}.webp" alt=""><strong>${esc(name)}</strong><button type="button" class="small" data-action="reset-operator" data-id="${id}">Reset</button></div><div class="cq-stat-grid">${Object.entries({hp:'HP',atk:'ATK %',def:'DEF %',crit:'CRIT %',critDmg:'CRIT DMG %'}).map(([k,label])=>`<label>${label}<input type="number" data-op="${id}" data-stat="${k}" min="${CQ.operatorRanges[k][0]}" max="${CQ.operatorRanges[k][1]}" step="1" value="${values[k]}" aria-label="${esc(name)} ${label}"></label>`).join('')}</div></section>`;}).join('')}</div>`;}
function updateOperators(id,key,value,reset=false){const operators=clone(globalOperators());if(reset){if(id)delete operators[id];else for(const k of Object.keys(operators))delete operators[k];}else{operators[id] ||= {};operators[id][key]=value;}for(const ch of chapters)ensureConfig(ch).operators=clone(operators);markDirty();}

function musicEditor(st){
 const cid=String(currentChapter()?.id),base=TERRITORY_BATTLE_THEME[cid]||null,five=String(st.id||'')===`${cid}-5`&&STAGE5_BATTLE_THEME[cid];
 const theme=base?(five?{...base,file:five.file,label:five.label,name:`${base.name} Stage 5`}:base):null,chapterOne=!!theme;
 const selected=st.battle?.bgmFile||'',src=audioPreview(selected||(theme?theme.file:''));
 const description=theme?`${theme.name} automatically uses ${theme.label} during battles. Choose a track below only to override this stage. Other modes are unaffected.`:'Choose a track from the game\'s music library.';
 return `<div class="boss-sprite-panel music-panel"><h4>Battle Music (BGM)</h4><p class="muted">${description}</p>
 <div class="field"><label>Music</label><select data-music-select="bgmFile">${audioOptionsMarkup(selected)}</select></div>
 <label class="music-loop"><input type="checkbox" data-battle-field="bgmLoop" ${st.battle?.bgmLoop!==false?'checked':''}> Loop during battle</label>
 <audio id="stage-bgm-preview" controls preload="none" ${src?`src="${esc(src)}"`:''} aria-label="Preview stage BGM"></audio>
 <div class="boss-sprite-actions"><button type="button" data-action="remove-music" class="danger" ${!selected?'disabled':''}>${chapterOne?`Use ${/^The /.test(theme.name)?'':'the '}${theme.name} Theme`:'Remove from Stage'}</button></div>
 <p class="muted">${MEDIA_HINT}</p></div>`;
}
// v148.24 Built-in pictures used when a stage has none of its own (shown as the preview).
function defaultArt(st,key){
 const [t,n]=String(st?.id||'').split('-'),name={'1':'rift','2':'valcrest','3':'vesper','4':'belladonna','5':'aeternum','6':'lunacorte'}[t];if(!name)return '';
 const p=key==='bossSprite'?`story/images/boss-${name}-${Number(n)}.webp`:key==='battleBackground'?`story/images/bg-${name}.webp`:'';
 return p&&window.RPG_ASSET_MANIFEST?.[p]?p:'';
}
function artEditor(st,key,title,kind,help){
 const own=st.battle?.[key]||'',def=own?'':defaultArt(st,key),value=own;
 if(def)help+=` Default: ${def.split('/').pop()}.`;
 return `<div class="boss-sprite-panel"><h4>${esc(title)}</h4><p class="muted">${esc(help)}</p><div class="boss-sprite-row">
 <img id="${kind}-preview" ${assetPreview(value||def)?`src="${esc(assetPreview(value||def))}"`:''} alt="${assetPreview(value||def)?esc(title)+' preview':''}" class="${kind==='bg'?'background-preview':''}">
 <div class="boss-sprite-controls">
 <div class="field"><label>Picture</label><select data-asset-select="${key}">${optionMarkup(value)}</select></div>
 <div class="boss-sprite-actions"><button type="button" data-action="remove-art" data-art-key="${key}" class="danger" ${!value?'disabled':''}>Remove</button></div></div></div></div>`;
}
function bannerPreview(ch){
 const total=Math.max(1,battleStages(ch).length),atlas=window.RPG_CONQUEST_MAP,art=atlas.artPath(ch),artUrl=assetPreview(art);
 return [[0,false,'INTACT'],[Math.max(1,Math.floor(total/2)),false,'DAMAGED'],[total,true,'CAPTURED']].map(([cleared,captured,label])=>`<div class="cq-art-preview">${atlas.banner(ch,{total,cleared,segmented:true,captured,artUrl})}<small>${label}</small></div>`).join('');
}
function renderBannerSettings(ch){
 const cfg=ensureConfig(ch);const b=cfg.banner ||= {color:'',icon:'',art:'',animate:true};const region=window.RPG_CONQUEST_MAP.byId(ch.id);
 return `<details class="cq-settings" id="cq-banner-settings" ${activeTab==='banners'?'open':''}><summary>Banner Settings</summary><div class="cq-banner-editor"><div class="cq-banner-preview" id="cq-banner-preview">${bannerPreview(ch)}</div><div class="cq-config-body"><div class="field"><label>Faction color</label><input type="color" data-banner="color" value="${b.color||region?.color||'#9ba9be'}"></div><div class="field"><label>Banner image</label><select data-banner="art"><option value="">Bundled artwork / none</option>${assetOptions(b.art).map(path=>`<option value="${esc(path)}" ${b.art===path?'selected':''}>${esc(imageOptionLabel(path))}</option>`).join('')}</select></div><label><input type="checkbox" data-banner="animate" ${b.animate!==false?'checked':''}> Destruction animation</label><p class="muted">${MEDIA_HINT}</p></div></div></details>`;
}
// Folded sections remember whether the teacher opened them.
const openSections=new Set((()=>{try{return JSON.parse(localStorage.getItem('rpgEditorOpenSections')||'[]')}catch{return []}})());
document.addEventListener('toggle',e=>{const d=e.target;if(d instanceof HTMLDetailsElement&&d.classList.contains('se-effect-add'))effectPickerOpen=d.open;if(!(d instanceof HTMLDetailsElement)||!d.dataset.sec)return;
 if(d.open)openSections.add(d.dataset.sec);else openSections.delete(d.dataset.sec);
 try{localStorage.setItem('rpgEditorOpenSections',JSON.stringify([...openSections]))}catch{}},true);
function renderFields(){
 const previousScope=liveBalance[`stage:story:${currentStage()?.id}`];if(!previousScope)liveBalance={};
 // A preview must stop when changing stages; detached audio elements can keep playing.
 const previousAudio=$('stage-bgm-preview');if(previousAudio){previousAudio.pause();previousAudio.removeAttribute('src');previousAudio.load();}
 const ch=currentChapter(),st=currentStage();
 if(!ch){$('chapterFields').textContent='Select a territory.';$('stageFields').textContent='';return;}
 const region=window.RPG_CONQUEST_MAP.byId(ch.id),cfg=ensureConfig(ch),battles=battleStages(ch);
 $('chapterFields').innerHTML=`<div class="cq-territory-heading" style="--faction:${region?.color||'#888'}"><div><div class="cq-kicker">TERRITORY ${esc(ch.id)} · ${battles.length} STAGES</div><h2>${esc(territoryName(ch.id))}</h2></div><label class="cq-enable">Visibility <select data-territory-visibility aria-label="Territory visibility">${CQ.visibilityValues.map(v=>`<option value="${v}" ${CQ.visibility(ch)===v?'selected':''}>${visibilityLabel[v]}</option>`).join('')}</select></label></div>${Number(ch.id)>3?'<p class="muted">Hard mode: students see this territory only after clearing The Rift, Valcrest and Vesper. Hard-mode territories then open one after another, in territory-number order.</p>':''}${renderEnhancements(ch)}${renderBannerSettings(ch)}`;
 if(!st||st.type==='story-only'){$('stageFields').innerHTML='<p class="muted">No stages yet. Click + Stage to add one.</p>';$('slidesEditor').textContent='';return;}
 const numericFields=Object.entries(STAGE_FIELDS).filter(([key])=>!(key in DAMAGE_DEFAULTS)).map(([key,[label,min,max,step]])=>{
  const own=st.battle?.[key];const actual=own??inherited(key,st).value;
  return `<div class="field"><label for="battle-${key}">${esc(label)}</label><input id="battle-${key}" data-battle-field="${key}" type="number" min="${showDamage(key,min)}" max="${showDamage(key,max)}" step="${showDamage(key,step)}" value="${esc(showDamage(key,actual))}"><span class="muted" data-current-field="${key}">Current: ${esc(showDamage(key,actual))}</span></div>`;
 }).join('');
 // v148.9 Adventure Editor: the essentials first (name, boss, pictures, speed);
 // everything else lives in folded "More settings" sections that stay open/closed per teacher.
 const sec=(key,title,hint,body)=>`<details class="se-fold" data-sec="${key}" ${openSections.has(key)?'open':''}><summary><b>${title}</b>${hint?`<small>${hint}</small>`:''}</summary><div class="se-fold-body">${body}</div></details>`;
 const stageNo=battles.indexOf(st)+1;
 const effectCount=effectsFor(ch).filter(m=>effectOn(m,st)).length;
 $('stageFields').innerHTML=`<section class="section se-stage"><div class="editheading se-stage-head"><div><span class="cq-kicker">STAGE ${String(stageNo).padStart(2,'0')}${battles.at(-1)===st?' · FINAL BOSS':''}</span><h2>${esc(st.title||'Stage')}</h2></div><div class="se-head-actions"><button type="button" class="primary" data-action="sim-open" title="Play this stage with your current values">▶ Test stage</button><button class="danger" data-action="delete-stage">Delete stage</button></div></div>
 <div class="se-card"><h3>Basics</h3><div class="grid se-grid-3">
  <div class="field"><label for="st-title">Stage name</label><input id="st-title" data-stage-field="title" maxlength="85" value="${esc(st.title)}"><span class="muted">Shown in the stage list</span></div>
  <div class="field"><label for="st-bossname">Boss name</label><input id="st-bossname" data-battle-field="bossName" maxlength="40" value="${esc(st.battle?.bossName||'')}"><span class="muted">Shown above the boss</span></div>
  <div class="field"><label for="st-hp">Boss HP</label><input id="st-hp" type="number" min="10" max="9990" step="10" data-battle-field="bossHp" value="${esc((st.battle?.bossHp??20)*10)}"><span class="muted">Steps of 10</span></div></div></div>
 <div class="se-card"><h3>Pictures</h3><div class="se-art-row">${artEditor(st,'bossSprite','Boss','boss','Full-body picture shown on Stage Select and in battle.')}${artEditor(st,'battleBackground','Background','bg','Battle background.')}</div></div>
 <div class="se-card"><h3>Speed</h3><p class="muted" id="current-status"></p><div class="grid">${numericFields}</div></div>
 <div class="se-more-head"><h3>More settings</h3><span class="muted">Optional. Leave closed to use the defaults.</span></div>
 ${sec('damage','Damage','Mistakes, overflow, comets',damageSettings(st))}
 ${sec('music','Music','Battle music for this stage',musicEditor(st))}
 ${sec('effects','Stage effects',effectCount?`${effectCount} active`:'None — add sleepiness, poison, armored words…',effectsMarkup(st,ch))}
 ${sec('template','Battle template','Base difficulty preset',`<div class="field"><label for="st-template">Template</label><select id="st-template" data-battle-field="template">${[1,2,3,4,5].map(n=>`<option value="${n}" ${Number(st.battle?.template||1)===n?'selected':''}>${n}</option>`).join('')}</select></div>`)}
 <p class="muted se-id">Stage ID ${esc(st.id)} · changes reach students after you press Publish.</p></section>`;
 fillLiveValues()
 const limits=st.stars?.damageMax||[0,1,2,3];
 $('stageFields').querySelector('.se-id').insertAdjacentHTML('beforebegin',`<details class="se-fold" data-sec="stars" ${openSections.has('stars')?'open':''}><summary><b>Star rating</b><small>Damage limits for ★</small></summary><div class="grid se-fold-body">${limits.map((n,i)=>`<div class="field"><label>${4-i}★ maximum damage</label><input type="number" min="0" max="990" step="10" data-star-index="${i}" value="${esc(n*10)}"></div>`).join('')}</div></details>`);
 $('slidesEditor').textContent='';
 for(const [id,title] of [['boss-preview','Boss sprite'],['bg-preview','Battle background']]){const img=$(id);if(img)img.addEventListener('error',()=>{img.removeAttribute('src');img.dataset.missing='1';img.alt=title+' not found on website.';});}
 for(const img of $('slidesEditor').querySelectorAll('img[data-scene-preview]'))img.addEventListener('error',()=>{img.removeAttribute('src');img.dataset.missing='1';img.alt='Image not found. Add it to docs/story/images/ first.';});
}
function render(){if(currentStage()?.type==='story-only')selectFirstEncounter();renderNav();renderFields();if(activeTab==='operators')renderOperatorSettings();updateAuth();if(activeTab==='encounters')void loadLiveValues();}
function moveSelection(kind,index,d){const arr=kind==='chapter'?chapters:currentChapter()?.stages;if(!arr||!swap(arr,index,index+d))return;if(kind==='chapter')chapterIndex=index+d;else stageIndex=index+d;markDirty();render();}
function handleNavClick(event){const btn=event.target.closest('button[data-action]');if(!btn||busy)return;const a=btn.dataset.action,i=Number(btn.dataset.i);
 if(a==='create-territory'){createTerritory(btn.dataset.id);return;}
 if(a==='select-chapter'){chapterIndex=i;selectFirstEncounter();render();return;}
 if(a==='select-stage'){stageIndex=i;renderFields();renderNav();void loadLiveValues();return;}
 if(a==='chapter-up')moveSelection('chapter',i,-1);
 if(a==='chapter-down')moveSelection('chapter',i,1);
 if(a==='stage-up'||a==='stage-down'){const ch=currentChapter(),b=battleStages(ch),pos=b.indexOf(ch.stages[i]),other=b[pos+(a==='stage-up'?-1:1)];if(!other)return;const j=ch.stages.indexOf(other);[ch.stages[i],ch.stages[j]]=[ch.stages[j],ch.stages[i]];stageIndex=j;markDirty();render();}
}
function handleEditorInput(event){const t=event.target,st=currentStage(),ch=currentChapter();if(!ch||busy)return;
 if(t.dataset.banner){const b=ensureConfig(ch).banner;b[t.dataset.banner]=t.type==='checkbox'?t.checked:t.value;markDirty();$('cq-banner-preview').innerHTML=bannerPreview(ch);return;}
 if(t.dataset.territoryVisibility!==undefined){if(!CQ.visibilityValues.includes(t.value))return;const config=ensureConfig(ch);config.visibility=t.value;config.enabled=t.value==='enabled';markDirty();renderNav();return;}
 if(t.dataset.amountId){const r=ensureConfig(ch).rewards;r.values[t.dataset.amountId] ||= CQ.defaultRewardValues(t.dataset.amountId);r.values[t.dataset.amountId][Number(t.dataset.amountTier)]=t.value===''?null:Number(t.value);markDirty();return;}
 if(t.dataset.rewardMax!==undefined||t.dataset.weight!==undefined||t.dataset.rewardType!==undefined){const r=ensureConfig(ch).rewards;if(t.dataset.rewardMax!==undefined)r.max=t.value===''?null:Number(t.value);else if(t.dataset.weight!==undefined){r.weights[Number(t.dataset.weight)]=t.value===''?null:Number(t.value);$('rarity-total').textContent=`Total: ${r.weights.reduce((a,b)=>a+(b||0),0)}% (must equal 100%)`;}else{r.types=t.checked?[...new Set([...r.types,t.dataset.rewardType])]:r.types.filter(id=>id!==t.dataset.rewardType);}markDirty();return;}
 if(t.dataset.op){updateOperators(t.dataset.op,t.dataset.stat,t.value===''?null:Number(t.value));return;}
 if(!st||st.type==='story-only')return;
 if(t.dataset.chapterField)ch[t.dataset.chapterField]=t.value;
 else if(t.dataset.stageField)st[t.dataset.stageField]=t.value;
 else if(t.dataset.musicSelect){st.battle.bgmFile=t.value;markDirty();renderFields();return;}
 else if(t.dataset.assetSelect){st.battle[t.dataset.assetSelect]=t.value;markDirty();renderFields();return;}
 else if(t.dataset.battleField){st.battle[t.dataset.battleField]=t.type==='checkbox'?t.checked:t.type==='number'?(t.value===''?null:Number(t.value)/damageScale(t.dataset.battleField)):t.dataset.battleField==='template'?Number(t.value):t.value;if(t.dataset.battleField==='bgmFile'){const a=$('stage-bgm-preview');if(a){a.pause();if(safeStoryAudio(t.value))a.src=audioPreview(t.value);else if(!t.value&&String(currentChapter()?.id)==='1')a.src=audioPreview(CHAPTER_1_BATTLE_THEME);else a.removeAttribute('src');}}else if(['bossSprite','battleBackground'].includes(t.dataset.battleField)){const img=$(t.dataset.battleField==='bossSprite'?'boss-preview':'bg-preview');if(img){if(safeStoryImage(t.value)){img.src=assetPreview(t.value)}else img.removeAttribute('src');}}else {fillLiveValues();if(t.dataset.battleField==='template')void loadLiveValues();}}
 else if(t.dataset.damagePanic){
  const value=t.value===''?null:Number(t.value)/10;
  st.battle.mechanics ||= {};st.battle.mechanics.panic ||= {};
  if(value===null)delete st.battle.mechanics.panic.damage;else st.battle.mechanics.panic.damage=value;
 }
 else if(t.dataset.mechanicId){
  const m=catalog().find(x=>x.id===t.dataset.mechanicId),field=m?.fields.find(x=>x.key===t.dataset.mechanicKey);if(!field)return;
  const value=field.type==='boolean'?t.value==='true':Number(t.value);
  if(field.type==='number'&&(!Number.isFinite(value)||value<field.min||value>field.max)){status('Mechanic field must be within its allowed range.',true);return}
  st.battle.mechanics ||= {};st.battle.mechanics[m.id] ||= {};st.battle.mechanics[m.id][field.key]=value;
 }
 else if(t.dataset.unlockField){st.unlock ||= {stageId:'',minStars:0};st.unlock[t.dataset.unlockField]=t.dataset.unlockField==='minStars'?Number(t.value):t.value;
 }else if(t.dataset.starIndex!==undefined){st.stars ||= {damageMax:[0,1,2,3]};st.stars.damageMax[Number(t.dataset.starIndex)]=t.value===''?null:Number(t.value)/10;
 }else if(t.dataset.scenePhase){const scene=st[t.dataset.scenePhase]?.[Number(t.dataset.sceneIndex)];if(!scene)return;scene[t.dataset.sceneKey]=t.value;
  if(t.dataset.sceneKey==='image'){const img=$('slidesEditor').querySelector(`img[data-scene-preview="${t.dataset.scenePhase}:${t.dataset.sceneIndex}"]`);if(img){if(safeStoryImage(t.value)){img.src=t.value;}else img.removeAttribute('src');}}
 }else return;
 markDirty();
 if(t.dataset.chapterField==='title'||t.dataset.stageField==='title')renderNav();
}
function editorAction(event){const btn=event.target.closest('button[data-action]');if(!btn||busy)return;const a=btn.dataset.action,ch=currentChapter(),st=currentStage(),phase=btn.dataset.phase,i=Number(btn.dataset.i);
 if(a==='reset-rewards'){if(!ch)return;ensureConfig(ch).rewards=CQ.normalizeConfig(undefined).rewards;markDirty();renderFields();return;}
 if(a==='reset-all-operators'||a==='reset-operator'){if(a==='reset-all-operators'&&!confirm('Reset all Adventure operator stats?'))return;updateOperators(a==='reset-operator'?btn.dataset.id:null,null,null,true);renderOperatorSettings();return;}
 if(a==='copy-damage'||a==='reset-damage'){
  if(!st||!ch)return;
  const values={...DAMAGE_DEFAULTS};let panic=1;
  if(a==='copy-damage'){
   for(const key of Object.keys(values)){
    const input=$('stageFields').querySelector(`[data-battle-field="${key}"]`),v=Number(input?.value)/damageScale(key);
    const [,min,max]=STAGE_FIELDS[key];
    if(!input||!input.value||!Number.isInteger(v)||v<min||v>max){status(`Enter whole damage values within the allowed range before copying.`,true);return;}
    values[key]=v;
   }
   if(ch.id==='1'){
    const input=$('stageFields').querySelector('[data-damage-panic]');panic=Number(input?.value)/10;
    if(!input?.value||!Number.isInteger(panic)||panic<1||panic>10){status('Panic damage must be 10–100 in increments of 10.',true);return;}
   }
   if(!confirm(`Copy damage values from ${st.id} to all stages in ${territoryName(ch.id)}?`))return;
  }
  const targets=a==='copy-damage'?ch.stages.filter(x=>x.type!=='story-only'):[st];
  for(const target of targets){
   Object.assign(target.battle,values);
   if(ch.id==='1'){target.battle.mechanics ||= {};target.battle.mechanics.panic ||= {};target.battle.mechanics.panic.damage=panic;}
  }
  markDirty();renderFields();status(a==='copy-damage'?`Damage copied to ${targets.length} battle stages. Save Draft or Publish.`:'Damage reset to defaults. Save Draft or Publish.',false,true);return;
 }
 if(a&&a.startsWith('effect-')&&st){
  const id=btn.dataset.effect,m=catalog().find(x=>x.id===id);if(!m)return;
  st.battle.mechanics ||= {};let msg='';
  if(a==='effect-add'){
   st.battle.mechanics[id]={...(st.battle.mechanics[id]||{}),enabled:true};
   const more=[];for(let need=EFFECT_NEEDS[id];need;need=EFFECT_NEEDS[need])if(!effectOn(catalog().find(x=>x.id===need)||{id:need,fields:[]},st)){st.battle.mechanics[need]={...(st.battle.mechanics[need]||{}),enabled:true};more.push(effectLabel(catalog().find(x=>x.id===need)||{id:need}));}
   const extra=more.length?` (${more.join(' and ')} turned on too — it needs ${more.length>1?'them':'it'})`:'';
   openEffect=id;effectPickerOpen=false;msg=`${effectLabel(m)} added to ${st.id}${extra}. Save Draft or Publish.`;
  }else if(a==='effect-remove'){
   st.battle.mechanics[id]={enabled:false};
   const drop=[id];while(drop.length){const gone=drop.pop();for(const [dep,need] of Object.entries(EFFECT_NEEDS))if(need===gone&&st.battle.mechanics[dep]?.enabled!==false&&effectOn(catalog().find(x=>x.id===dep)||{id:dep,fields:[]},st)){st.battle.mechanics[dep]={enabled:false};drop.push(dep);}}
   if(openEffect===id)openEffect='';msg=`${effectLabel(m)} removed from ${st.id}. Save Draft or Publish.`;
  }else if(a==='effect-reset'){st.battle.mechanics[id]={enabled:true};msg=`${effectLabel(m)} reset to defaults. Save Draft or Publish.`;}
  else if(a==='effect-edit'){openEffect=openEffect===id?'':id;renderFields();return;}
  markDirty();renderFields();if(msg)status(msg,false,true);return;
 }
 if(a==='copy-effects'){
  if(!st)return;const ids=(TERRITORY_EFFECTS[String(ch.id)]||[]).concat(effectsFor(ch).map(m=>m.id)).filter((v,i,arr)=>arr.indexOf(v)===i);
  if(!confirm(`Copy this stage's effects from ${st.id} to every stage in ${territoryName(ch.id)}? Their effects will be replaced.`))return;
  for(const target of battleStages(ch)){if(target===st)continue;target.battle.mechanics ||= {};
   for(const id of ids){if(st.battle.mechanics?.[id])target.battle.mechanics[id]=JSON.parse(JSON.stringify(st.battle.mechanics[id]));else delete target.battle.mechanics[id];}}
  markDirty();renderFields();status(`Effects copied from ${st.id} to the other stages. Save Draft or Publish.`,false,true);return;
 }
 if(a==='region-plan'){
  const ch=currentChapter(),name=territoryName(ch?.id);if(!ch||!confirm(`Set up ${name}?\n\nStages ${ch.id}-1 to ${ch.id}-5 get the planned effects: one new effect per stage, keeping the earlier ones. Missing stages are added. Names, bosses, pictures and speeds of existing stages stay the same.`))return;
  const added=applyRegion(ch);markDirty();render();status(`${name} is set up${added?` · ${added} stage${added===1?'':'s'} added`:''}. Save Draft or Publish to apply.`,false,true);return;
 }
 if(a==='copy-ch1-mechanics'){
  if(ch.id!=='1'||!st)return;
  if(!confirm(`Copy all five Rift mechanics from ${st.id} to the other Rift stages? Existing Rift mechanic settings will be replaced.`))return;
  const ids=['sleepy','delirium','panic','disorientation','repression'];const defs=catalog();
  for(const target of battleStages(ch)){if(target===st)continue;target.battle.mechanics ||= {};
   for(const id of ids){const def=defs.find(x=>x.id===id);if(!def)continue;target.battle.mechanics[id]={};
    for(const field of def.fields)target.battle.mechanics[id][field.key]=st.battle.mechanics?.[id]?.[field.key]??field.default;
   }
  }markDirty();renderFields();status(`Chapter 1 mechanics copied from ${st.id} to ${ch.stages.length-1} other stages. Save Draft or Publish to apply.`,false,true);return;
 }
 if(a==='delete-chapter'){
  if(chapters.length===1){status('At least one chapter must remain.',true);return;}
  if(!confirm(`Delete Chapter ${ch.id} and all its stages from the next publication?`))return;
  retiredChapters.add(ch.id);ch.stages.forEach(s=>retiredStages.add(s.id));chapters.splice(chapterIndex,1);chapterIndex=Math.min(chapterIndex,chapters.length-1);stageIndex=0;
 }else if(a==='delete-stage'){
  if(battleStages(ch).length===1){status('Keep at least one stage, or hide this territory.',true);return;}
  if(!confirm(`Delete stage ${st.id} from the next publication? Existing progress for this stage will remain in student records.`))return;
  retiredStages.add(st.id);ch.stages.splice(stageIndex,1);selectFirstEncounter();
 }else if(a==='remove-art'&&['bossSprite','battleBackground'].includes(btn.dataset.artKey)){st.battle[btn.dataset.artKey]='';
 }else if(a==='remove-music'){st.battle.bgmFile='';
 }else if(a==='add-slide'){st[phase].push({image:'',caption:''});
 }else if(a==='delete-slide'){st[phase].splice(i,1);
 }else if(a==='slide-up'){if(!swap(st[phase],i,i-1))return;
 }else if(a==='slide-down'){if(!swap(st[phase],i,i+1))return;
 }else return;
 markDirty();render();
}
function setLoaded(manifest,revision=0){const normalized=cleanStory(manifest);chapters=normalized.chapters;loadedRevision=revision;chapterIndex=0;stageIndex=0;dirty=false;}
function restoreRetired(source){retiredStages=new Set((source.retiredStageIds||[]).filter(s=>/^[1-9]\d{0,3}-[1-9]\d{0,3}$/.test(String(s))));retiredChapters=new Set((source.retiredChapterIds||[]).filter(s=>/^[1-9]\d{0,3}$/.test(String(s))));}
// Firebase is a publishing dependency, not a reason to block local Story editing.
// Never allow a disconnected fallback to publish over unknown cloud revisions.
// Opening the local editor must never wait for Firebase or Google authentication.
// Only a deliberate Publish request may write to Firestore.
let initialDraftRecovered=false;
async function loadLocalChapters(){
 let draft=null,manifest=null,source='built-in chapters';
 try{
  const raw=localStorage.getItem(DRAFT_KEY);
  if(raw){try{const candidate=JSON.parse(raw);cleanStory(candidate);draft=candidate;}catch(error){console.warn('Local Story draft invalid:',error);}}
 }catch(error){console.warn('Local Story draft unavailable:',error);}
 try{
  const response=await fetch('story/chapters.json',{cache:'no-store'});
  if(!response.ok)throw Error('Built-in Story chapters could not be downloaded (HTTP '+response.status+').');
  manifest=await response.json();
  cleanStory(manifest);
 }catch(error){
  if(!draft){status('Cannot open Story chapters: '+errorMessage(error)+'. Check that docs/story/chapters.json exists in GitHub.',true);return false;}
  console.warn('Using saved draft without built-in Story chapters:',error);
 }
 const chosen=draft||manifest;
 try{
  setLoaded(chosen,Number(draft?.revision)||0);
  restoreRetired(chosen);
  publishedOrder=currentOrder();
  const requested=new URLSearchParams(location.search).get('stage');const ci=chapters.findIndex(c=>c.stages.some(st=>st.id===requested));if(ci>=0){chapterIndex=ci;stageIndex=chapters[ci].stages.findIndex(st=>st.id===requested);}
  initialDraftRecovered=Boolean(draft);
  render();
  if(window.RPG_STORY_EDITOR_BOOT)window.RPG_STORY_EDITOR_BOOT.loaded=true;
  status(draft?'Saved draft loaded. Checking Firebase connection in the background…':'Territories loaded. Checking Firebase connection in the background…',false,true);
  return true;
 }catch(error){status('Could not display Story chapters: '+errorMessage(error),true);return false;}
}
async function syncInitialCloud(){
 try{
  const remote=await boundedCloudRead(9000);
  cloudAvailable=true;
  if(remote){
   // Do not replace a saved draft or edits made while connecting.
   if(!initialDraftRecovered&&!dirty&&!localStorage.getItem(DRAFT_KEY)){
    const chosenStage=currentStage()?.id;
    const cleaned=cleanStory(remote);
    setLoaded(cleaned,Number(remote.revision)||0);
    restoreRetired(remote);publishedOrder=currentOrder();
    if(chosenStage){
     const nextChapter=chapters.findIndex(ch=>ch.stages.some(st=>st.id===chosenStage));
     if(nextChapter>=0){chapterIndex=nextChapter;stageIndex=chapters[nextChapter].stages.findIndex(st=>st.id===chosenStage);}
    }
    render();
   }else{
    publishedOrder=remote.chapters.flatMap(ch=>ch.stages.map(st=>st.id));
   }
  }
  if(initialDraftRecovered||dirty||localStorage.getItem(DRAFT_KEY)){
   status('Firebase connected. Your local draft was kept. Review changes before publishing.',false,true);
  }else{
   status(remote?'Published Adventure loaded (revision '+loadedRevision+').':'Ready. Nothing has been published yet.',false,true);
  }
 }catch(error){
  cloudAvailable=false;
  status('Territories ready for editing. Firebase could not connect: '+errorMessage(error)+'. Save Draft and Export JSON work; publishing will require Reload Published.',true);
 }finally{updateAuth();}
}
async function boundedCloudRead(timeoutMs=10000){
 let timer;
 try{
  return await Promise.race([
   loadPublishedStory(),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Firebase did not respond within 10 seconds.')),timeoutMs);})
  ]);
 }finally{clearTimeout(timer);}
}
async function loadRemote(useDraft=false,{requireCloud=false}={}){
 busy=true;updateAuth();status('Loading territories…');
 try{
  let remote=null,cloudIssue=null,missingRule=false,cloudOnline=false;
  try{remote=await boundedCloudRead();cloudOnline=true;}
  catch(error){cloudIssue=error;missingRule=missingStoryRule(error);}
  // "Reload Published" must never silently replace edits with built-in defaults
  // when the cloud read failed. Keep current data and any saved draft intact.
  if(requireCloud&&!cloudOnline){
   cloudAvailable=false;
   status('Could not reload the published Adventure: '+errorMessage(cloudIssue)+'. Your current editor content and saved draft were kept.',true);
   return false;
  }
  let source=remote;
  if(!source){
   try{source=await fetch('story/chapters.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Built-in Story chapters not found.');return r.json();});}
   catch(error){
    // Offline users can still recover an existing local draft if the JSON
    // bootstrap is also unavailable. They cannot publish until cloud is back.
    if(!useDraft)throw error;
    try{const saved=JSON.parse(localStorage.getItem(DRAFT_KEY)||'null');if(!saved?.chapters?.length)throw error;source=saved;}
    catch{throw error;}
    cloudIssue ||= error;
   }
  }
  // Validate before changing the active editor state.
  const normalized=cleanStory(source);
  setLoaded(normalized,Number(remote?.revision)||0);
  restoreRetired(remote||{});publishedOrder=currentOrder();cloudAvailable=cloudOnline;
  let draftRecovered=false;
  if(useDraft){
   try{
    const draft=JSON.parse(localStorage.getItem(DRAFT_KEY)||'null');
    if(draft&&Array.isArray(draft.chapters)&&draft.chapters.length){
     const cleaned=cleanStory(draft);
     chapters=cleaned.chapters;restoreRetired(draft);loadedRevision=Number(draft.revision)||0;draftRecovered=true;
    }
   }catch(e){console.warn('Story draft was not valid:',e);}
  }
  render();
  if(!cloudOnline){
   const reason=missingRule?'The Firestore Story rule is missing or access is denied.':errorMessage(cloudIssue||Error('Firebase unavailable'));
   status(`Offline editor: ${draftRecovered?'local draft':'built-in chapters'} loaded. Save Draft and Export JSON work. Publishing is disabled until you reconnect and use Reload Published. ${reason}`,true);
  }else if(draftRecovered)status('Local draft restored. Students still see the published version.',false,true);
  else status(remote?`Published Adventure loaded (revision ${loadedRevision}).`:'Loaded initial Chapter 1 from the game files. No cloud Story published yet.',false,true);
  if(window.RPG_STORY_EDITOR_BOOT)window.RPG_STORY_EDITOR_BOOT.loaded=true;
  return true;
 }catch(e){status('Story failed to load: '+errorMessage(e)+'. Try Import JSON if you have a backup.',true);return false;}
 finally{busy=false;updateAuth();}
}
async function signIn(){
 ++authReadId;
 try{teacher=await googleTeacher();if(!checkAuth())throw Error('This Google account is not the authorized teacher.');
  status(cloudAvailable?'Authorized teacher signed in.':'Authorized teacher signed in. Firebase Story is still disconnected; reload published data before publishing.',false,true);
  updateAuth();void loadLiveValues();
 }catch(e){status(errorMessage(e),true);try{teacher=await currentTeacher();}catch{teacher=null;}updateAuth();}
}
async function publish(){
 if(!cloudAvailable||!cloud||!db){status('Firebase is not connected. Use Reload Published before publishing.',true);return;}
 if(!checkAuth()){status('Sign in using the authorized teacher Google account.',true);return;}
 let payload;try{payload=cleanStory({chapters});}catch(e){status(e.message,true);return;}
 const previous=publishedOrder.join('|'),newOrder=currentOrder().join('|');
 if(previous!==newOrder&&loadedRevision>0&&!confirm('You changed or deleted published stage order. Unlock progression may change for existing students. Publish anyway?'))return;
 if(!confirm(`Publish ${chapters.length} territories / ${chapters.reduce((n,c)=>n+battleStages(c).length,0)} stages to students?`))return;
 busy=true;updateAuth();status('Checking pictures and music…');
 try{
  const lost=missingMedia(payload.chapters),all=[...lost.images,...lost.music];
  if(all.length)throw Error(`${all.length} file${all.length===1?' is':'s are'} not in the game files: ${all.slice(0,6).map(p=>`${mediaName(p)} (${missingWhere(p)})`).join('; ')}${all.length>6?'…':''}. Choose another file, or press "Use None for missing files" and publish again.`);
  status('Publishing to Firebase…');
  const reference=doc(db,'storyContent','published');let next;
  if(currentOrder().some(id=>retiredStages.has(id)))throw Error('The story contains a retired stage ID. Change the imported file to use a new ID, or undo the deletion.');
  if(chapters.some(ch=>retiredChapters.has(ch.id)))throw Error('The story contains a retired chapter ID. Change the imported file to use a new ID.');
  const stageIds=[...retiredStages];
  const chapterIds=[...retiredChapters];
  if(stageIds.length>2000||chapterIds.length>1000)throw Error('Too many retired IDs.');
  await runTransaction(db,async tx=>{
   const snapshot=await tx.get(reference);const rev=snapshot.exists()?Number(snapshot.data().revision)||0:0;
   if(rev!==loadedRevision)throw Error('The published Adventure changed in another tab. Export your draft, reload published content, and review before trying again.');
   next=rev+1;
   tx.set(reference,{...payload,revision:next,retiredStageIds:stageIds,retiredChapterIds:chapterIds,updatedAt:serverTimestamp()});
  });
  loadedRevision=next;publishedOrder=currentOrder();dirty=false;clearTimeout(draftTimer);try{localStorage.removeItem(DRAFT_KEY);}catch{}
  try{localStorage.removeItem('rpgStoryPublished');}catch{}
  status(`Published revision ${next}. Students receive it within 10 minutes (the next time they open Adventure after that).`,false,true);
 }catch(e){status('Publish failed: '+errorMessage(e),true);{const m=missingMedia();if(m.images.length+m.music.length&&!$('fixMissing')){const b=document.createElement('button');b.id='fixMissing';b.type='button';b.textContent='Use None for missing files';b.onclick=clearMissingMedia;$('status').after(b);}}}finally{busy=false;updateAuth();}
}
function exportFile(){try{const payload=cleanStory({chapters});const output={...payload,revision:loadedRevision,retiredStageIds:[...retiredStages],retiredChapterIds:[...retiredChapters]};const blob=new Blob([JSON.stringify(output,null,2)+'\n'],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='conquest-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);status('JSON exported.',false,true);}catch(e){status(e.message,true);}}
async function importFile(event){const file=event.target.files?.[0];event.target.value='';if(!file)return;
 try{if(file.size>750000)throw Error('JSON file exceeds 750 KB.');const incoming=JSON.parse(await file.text());const normalized=cleanStory(incoming);
  if(!confirm(`Replace the editor draft with ${normalized.chapters.length} imported chapters? Nothing is published yet.`))return;
  chapters=normalized.chapters;restoreRetired(incoming);chapterIndex=0;stageIndex=0;markDirty();render();
 }catch(e){status('Import failed: '+e.message,true);}}
async function boot(){
 const tab=name=>{activeTab=name;document.body.dataset.editorTab=name;document.querySelector('.layout').hidden=['operators','assets'].includes(name);$('operatorFields').hidden=name!=='operators';document.querySelector('.photo-manager').hidden=name!=='assets';if(name==='operators')renderOperatorSettings();if(name==='encounters'&&chapters.length)void loadLiveValues();if(['enhancements','banners'].includes(name))for(const details of $('chapterFields').querySelectorAll('details'))details.open=true;if(name==='assets')renderMediaLibrary();for(const btn of document.querySelectorAll('[data-editor-tab]'))btn.setAttribute('aria-pressed',String(btn.dataset.editorTab===name));};
 for(const btn of document.querySelectorAll('[data-editor-tab]'))btn.onclick=()=>tab(btn.dataset.editorTab);
 const initial=new URLSearchParams(location.search).get('tab');tab(['operators','assets','enhancements','banners'].includes(initial)?initial:'encounters');
 $('chapterList').addEventListener('click',handleNavClick);$('stageList').addEventListener('click',handleNavClick);
 $('chapterFields').addEventListener('input',handleEditorInput);$('operatorFields').addEventListener('input',handleEditorInput);$('operatorFields').addEventListener('click',editorAction);$('stageFields').addEventListener('input',handleEditorInput);$('slidesEditor').addEventListener('input',handleEditorInput);
 $('stageFields').addEventListener('change',event=>{if(event.target.matches('select[data-asset-select],select[data-music-select],input[data-battle-field=bgmLoop],input[data-battle-field=cometEnabled],input[data-battle-field=shootingStarEnabled],select[data-battle-field=template]'))handleEditorInput(event);});
 $('chapterFields').addEventListener('click',editorAction);$('stageFields').addEventListener('click',editorAction);$('slidesEditor').addEventListener('click',editorAction);
 $('addChapter').onclick=()=>{const next=window.RPG_CONQUEST_MAP.regions.find(r=>!chapters.some(c=>c.id===r.id)&&!retiredChapters.has(r.id));if(next)createTerritory(next.id);};
 $('addStage').onclick=()=>{const ch=currentChapter();if(!ch||busy)return;if(ch.stages.length>=60){status('Maximum 60 stages per territory.',true);return;}ch.stages.push(newStage(ch));stageIndex=ch.stages.length-1;markDirty();render();};
 $('saveDraft').onclick=()=>{try{writeDraft()}catch(e){status('Could not save local draft: '+e.message,true)}};
 $('mediaLibrary')?.addEventListener('click',e=>{if(e.target.closest('[data-action="media-clear-missing"]'))clearMissingMedia();});
 $('export').onclick=exportFile;$('import').onchange=importFile;$('publish').onclick=publish;
 $('google').onclick=signIn;$('signout').onclick=async()=>{++authReadId;try{await teacherSignOut();teacher=null;++liveRequestId;balanceCache.clear();liveBalance={};updateAuth();fillLiveValues();status('Signed out.')}catch(e){status(errorMessage(e),true)}};
 $('reload').onclick=async()=>{balanceCache.clear();if(dirty||localStorage.getItem(DRAFT_KEY)){if(!confirm('Discard draft and reload published territories?'))return;}if(await loadRemote(false,{requireCloud:true})){clearTimeout(draftTimer);localStorage.removeItem(DRAFT_KEY);}};
 updateAuth();
 if(!await loadLocalChapters())return;
 // Both tasks are independent of local editing; failure of either is non-fatal.
 void syncInitialCloud();
 const authToken=++authReadId;
 void currentTeacher().then(account=>{
  if(authToken!==authReadId)return;
  teacher=account;updateAuth();if(teacher&&activeTab==='encounters')void loadLiveValues();
  if(teacher&&!checkAuth())status('The current Google account is not authorized to publish. Sign out, then use the teacher account.',true);
 }).catch(error=>{if(authToken===authReadId)console.warn('Teacher login status unavailable:',error);});
}
void boot();
// v148.9: fold a mechanic's settings away while it is disabled.
document.addEventListener('change',e=>{const t=e.target;if(t?.matches?.('select[data-mechanic-key="enabled"]'))t.closest('.mechanicgroup')?.classList.toggle('is-off',t.value!=='true');});

// ---- Stage test (side simulator) -------------------------------------------------------------
// Plays the selected stage in the real game (adventure.html?sim=1) with the editor's UNSAVED
// values, fully resolved (stage values, else Game Settings, else built-in defaults) — speed,
// spawn, damage, boss HP and every stage effect. Nothing is published or saved for students.
const SIM_PREF='rpg_editor_sim_v1';
const sim={open:false,ready:false,pending:null,words:new Map(),roster:[],timer:0,lastStage:''};
const simPrefs=(()=>{const d={squad:['mc','',''],pool:'1',auto:false,screen:'1366x657'};try{return {...d,...JSON.parse(localStorage.getItem(SIM_PREF)||'{}')};}catch(_){return d;}})();
// The game runs at a real screen size inside the panel and is shrunk to fit, so the battle
// layout is exactly what students see (not a squeezed narrow-window layout).
function simFit(){
 const wrap=$('simFrameWrap'),f=$('simFrame');if(!wrap||!f)return;
 const [w,h]=String(simPrefs.screen||'1366x657').split('x').map(Number);
 const full=document.body.classList.contains('sim-full');
 f.style.width=w+'px';f.style.height=h+'px';wrap.style.aspectRatio=full?'auto':`${w} / ${h}`;
 const k=Math.min(1,(wrap.clientWidth/w)||1,full?((wrap.clientHeight/h)||1):1);
 const left=full?Math.max(0,(wrap.clientWidth-w*k)/2):0,top=full?Math.max(0,(wrap.clientHeight-h*k)/2):0;
 f.style.transform=`translate(${left}px,${top}px) scale(${k})`;
 wrap.dataset.scale=`${w}×${h} · shown at ${Math.round(k*100)}%`;
}
// Battle view: every word-related value for this stage, editable beside the running battle.
function simTuneRender(){
 const box=$('simTune'),st=currentStage(),ch=currentChapter();if(!box||!st||!ch||!document.body.classList.contains('sim-full'))return;
 const num=(key)=>{const [label,min,max,step]=STAGE_FIELDS[key],v=st.battle?.[key]??inherited(key,st).value,own=st.battle?.[key]!==undefined&&st.battle?.[key]!==null;
  return `<label class="sim-t-row"><span>${esc(label)}${own?' <i>stage</i>':''}</span><input type="number" data-battle-field="${key}" min="${showDamage(key,min)}" max="${showDamage(key,max)}" step="${showDamage(key,step)}" value="${esc(showDamage(key,v))}"></label>`;};
 const words=Object.keys(STAGE_FIELDS).filter(k=>!(k in DAMAGE_DEFAULTS)).map(num).join('')+num('hitDamage');
 const damage=Object.keys(DAMAGE_DEFAULTS).filter(k=>k!=='hitDamage').map(num).join('')
  +`<label class="sim-t-check"><input type="checkbox" data-battle-field="cometEnabled" ${st.battle?.cometEnabled===true?'checked':''}> Comets (every 4th word)</label>`
  +`<label class="sim-t-check"><input type="checkbox" data-battle-field="shootingStarEnabled" ${st.battle?.shootingStarEnabled===true?'checked':''}> Shooting stars</label>`
  +(String(ch.id)==='1'?`<label class="sim-t-row"><span>Panic word damage</span><input type="number" data-damage-panic="true" min="10" max="100" step="10" value="${esc(panicDamageValue(st)*10)}"></label>`:'');
 const effects=effectsFor(ch).map(m=>{const on=effectOn(m,st);
  const fields=on?effectFields(m).map(f=>{const attr=`data-mechanic-id="${esc(m.id)}" data-mechanic-key="${esc(f.key)}"`,v=effectValue(m,f,st);
   return f.type==='boolean'?`<label class="sim-t-row"><span>${esc(f.label)}</span><select ${attr}><option value="true" ${v===true?'selected':''}>On</option><option value="false" ${v!==true?'selected':''}>Off</option></select></label>`
    :`<label class="sim-t-row"><span>${esc(f.label)}</span><input type="number" ${attr} min="${f.min}" max="${f.max}" step="${f.step||1}" value="${esc(v)}"></label>`;}).join(''):'';
  return `<div class="sim-t-effect${on?' is-on':''}"><label class="sim-t-row sim-t-head"><span>${EFFECT_ICON[m.id]||'✨'} ${esc(effectLabel(m))}</span><select data-mechanic-id="${esc(m.id)}" data-mechanic-key="enabled"><option value="true" ${on?'selected':''}>On</option><option value="false" ${on?'':'selected'}>Off</option></select></label>${EFFECT_NEEDS[m.id]&&on?`<small class="muted">Needs ${esc(EFFECT_NEEDS[m.id])} on too.</small>`:''}${fields}</div>`;}).join('');
 box.innerHTML=`<h3>Boss</h3><label class="sim-t-row"><span>Boss HP</span><input type="number" data-tune-boss min="10" max="9990" step="10" value="${esc(Math.round((st.battle?.bossHp??20)*10))}"></label>
  <h3>Words</h3>${words}<h3>Damage</h3>${damage}<h3>Stage effects</h3>${effects||'<p class="muted">No effects for this territory.</p>'}
  <p class="muted sim-t-note">Changes go into your draft right away (same as the editor). Press ↻ Restart test to play with them, or tick “Restart when I change a value”.</p>`;
}
function saveSimPrefs(){try{localStorage.setItem(SIM_PREF,JSON.stringify(simPrefs));}catch(_){}}
function simResolvedStage(st){
 const battle=clone(st.battle||{});
 for(const key of Object.keys(STAGE_FIELDS))if(battle[key]===undefined||battle[key]===null){const v=inherited(key,st).value;if(v!==undefined)battle[key]=v;}
 const mechanics={};
 for(const m of catalog()){const row={};for(const f of m.fields){const v=effectValue(m,f,st);if(v!==undefined)row[f.key]=v;}mechanics[m.id]=row;}
 battle.mechanics=mechanics;
 return {...clone(st),battle,intro:[],outro:[]};
}
async function simWords(pool){
 if(sim.words.has(pool))return sim.words.get(pool);
 let words=null,source='';
 try{
  if(cloud&&db&&checkAuth()){
   const snap=await getDocFromServer(doc(db,'vocabPools',pool));
   const list=snap.exists()?(snap.data().words||[]).filter(w=>w&&w.active!==false):[];
   if(list.length){words=list;source='class list';}
  }
 }catch(e){console.info('Stage test: class words unavailable, using sample words.',e?.message||e);}
 if(!words){try{const seed=await fetch('seed-vocab.json',{cache:'default'}).then(r=>r.json());words=seed[pool]||seed['1']||[];source='sample words';}catch(_){words=[];}}
 const out={words,source};sim.words.set(pool,out);return out;
}
async function simRoster(){
 if(sim.roster.length)return sim.roster;
 try{const c=await fetch('gacha_catalog.json',{cache:'default'}).then(r=>r.json());sim.roster=[{id:'mc',name:'Main Character',rarity:0},...(c.characters||[]).filter(x=>/^[a-z][a-z0-9_]{0,39}$/.test(x.id))];}catch(_){sim.roster=[{id:'mc',name:'Main Character',rarity:0}];}
 return sim.roster;
}
function simPanel(){
 let p=$('simPanel');if(p)return p;
 p=document.createElement('aside');p.id='simPanel';p.className='sim-panel';p.hidden=true;p.setAttribute('aria-label','Stage test');
 p.innerHTML=`<header class="sim-head"><div><span class="cq-kicker">STAGE TEST · NOT SAVED</span><h2 id="simTitle">Stage</h2></div>
  <div class="sim-head-actions"><button type="button" id="simFull" title="Full battle view with all word settings beside it">⛶ Battle view</button><button type="button" id="simWide" title="Make the side panel wider">⤢</button><button type="button" id="simClose" aria-label="Close stage test">×</button></div></header>
  <div class="sim-body"><aside class="sim-tune" id="simTune" aria-label="Stage settings"></aside><div class="sim-main">
  <div class="sim-controls">
   <label class="sim-field">Boss HP<input type="number" id="simBossHp" min="10" max="9990" step="10"></label>
   <label class="sim-field">Screen<select id="simScreen"><option value="1366x657">Chromebook (1366×657)</option><option value="1280x609">Small Chromebook (1280×609)</option><option value="1728x993">16-inch laptop (1728×993)</option><option value="1920x969">Full HD monitor (1920×969)</option></select></label>
   <label class="sim-field">Words<select id="simPool"><option value="1">Grade 1</option><option value="2">Grade 2</option><option value="3">Grade 3</option><option value="b">B group</option><option value="all">All grades</option></select></label>
   <div class="sim-field sim-squad"><span id="simSquadLabel">Squad</span><div><select data-sim-squad="0"></select><select data-sim-squad="1"></select><select data-sim-squad="2"></select></div></div>
  </div>
  <div class="sim-run-row"><button type="button" class="primary" id="simRun">▶ Run test</button><button type="button" id="simStop">■ Stop</button>
   <label class="sim-auto"><input type="checkbox" id="simAuto"> Restart when I change a value</label></div>
  <div class="sim-stats" id="simStats"><div class="sim-boss"><span>BOSS HP</span><b id="simBossText">—</b><i><em id="simBossBar"></em></i></div>
   <div><span>TIME</span><b id="simTime">0:00</b></div><div><span>DAMAGE TAKEN</span><b id="simDamage">0</b></div><div><span>MISTAKES</span><b id="simMistakes">0</b></div><div><span>WORDS ON FIELD</span><b id="simWordsOn">0</b></div></div>
  <p class="sim-result" id="simResult" hidden></p>
  <div class="sim-frame-wrap" id="simFrameWrap"><iframe id="simFrame" title="Stage test" allow="autoplay"></iframe><div class="sim-frame-note" id="simNote">Press ▶ Run test. Click inside the game to type.</div></div>
  <p class="muted sim-foot">Plays exactly like Adventure: Adventure HP, attack and damage for your squad, the stage's background and effects. Starts at this stage with no enhancements from earlier stages. Uses your current edits, including ones you haven't published. Results are not saved. After changing a value, press ▶ Run test again (or tick “Restart when I change a value”).</p>
  </div></div>`;
 document.body.appendChild(p);
 const fill=async()=>{const roster=await simRoster();for(const sel of p.querySelectorAll('[data-sim-squad]')){const i=Number(sel.dataset.simSquad);sel.innerHTML=(i?'<option value="">—</option>':'')+roster.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}${c.rarity?` (${c.rarity}★)`:''}</option>`).join('');sel.value=simPrefs.squad[i]||'';if(!i&&!sel.value)sel.value='mc';}};
 sim.filled=fill();
 $('simPool').value=simPrefs.pool;$('simAuto').checked=!!simPrefs.auto;$('simScreen').value=simPrefs.screen;
 $('simScreen').onchange=()=>{simPrefs.screen=$('simScreen').value;saveSimPrefs();simFit();};
 try{new ResizeObserver(()=>simFit()).observe($('simFrameWrap'));}catch(_){window.addEventListener('resize',simFit);}
 simFit();
 $('simPool').onchange=()=>{simPrefs.pool=$('simPool').value;saveSimPrefs();};
 $('simAuto').onchange=()=>{simPrefs.auto=$('simAuto').checked;saveSimPrefs();};
 p.querySelectorAll('[data-sim-squad]').forEach(sel=>sel.onchange=()=>{simPrefs.squad=[...p.querySelectorAll('[data-sim-squad]')].map(s=>s.value);saveSimPrefs();});
 $('simBossHp').addEventListener('change',()=>{const st=currentStage();if(!st)return;const v=Math.max(10,Math.min(9990,Math.round((Number($('simBossHp').value)||10)/10)*10));$('simBossHp').value=v;st.battle.bossHp=v/10;markDirty();const main=$('st-hp');if(main)main.value=v;simChanged();});
 $('simRun').onclick=()=>void simRun();
 $('simStop').onclick=()=>{simPost({type:'rpg-sim-stop'});$('simNote').hidden=false;$('simNote').textContent='Stopped. Press ▶ Run test to play again.';};
 $('simClose').onclick=()=>simClose();
 $('simWide').onclick=()=>{document.body.classList.toggle('sim-wide');setTimeout(simFit,50);};
 $('simFull').onclick=()=>{const on=document.body.classList.toggle('sim-full');$('simFull').textContent=on?'◧ Side panel':'⛶ Battle view';if(on)simTuneRender();setTimeout(simFit,50);};
 // Settings beside the battle: same data attributes as the editor, so the normal editor logic
 // stores them (with the same limits), then both views refresh.
 $('simTune').addEventListener('change',e=>{
  const t=e.target;if(!t.matches('input,select'))return;
  if(t.dataset.tuneBoss!==undefined){$('simBossHp').value=t.value;$('simBossHp').dispatchEvent(new Event('change'));simTuneRender();return;}
  handleEditorInput(e);renderFields();simTuneRender();simSync();simChanged();
 });
 window.addEventListener('message',simMessage);
 return p;
}
function simPost(msg){const f=$('simFrame');if(sim.ready&&f?.contentWindow)f.contentWindow.postMessage(msg,location.origin);}
function simSync(){
 const st=currentStage(),ch=currentChapter();if(!st)return;
 $('simTitle').textContent=`${st.title||'Stage'} · ${st.id}`;
 if(document.activeElement!==$('simBossHp'))$('simBossHp').value=Math.round((st.battle?.bossHp??20)*10);
 // Adventure always plays with a 3-operator squad; empty slots are filled with starter operators.
 $('simSquadLabel').textContent='Squad (1st plays first)';
}
function simOpen(){
 const p=simPanel();p.hidden=false;sim.open=true;document.body.classList.add('sim-open');simSync();
 const f=$('simFrame');if(!f.src){sim.ready=false;f.src='adventure.html?sim=1';}
 void simRun();
}
function simClose(){simPost({type:'rpg-sim-stop'});$('simPanel').hidden=true;sim.open=false;document.body.classList.remove('sim-open','sim-wide','sim-full');$('simFull').textContent='⛶ Battle view';}
async function simRun(){
 const st=currentStage(),ch=currentChapter();if(!st||!ch||st.type==='story-only')return;
 simSync();
 await sim.filled; // squad lists must be filled before reading them
 const pool=$('simPool').value||'1',{words,source}=await simWords(pool);
 if(!words.length){$('simNote').hidden=false;$('simNote').textContent='No words found for this group.';return;}
 const squad=[...new Set([...$('simPanel').querySelectorAll('[data-sim-squad]')].map(s=>s.value).filter(Boolean))];
 const stage=simResolvedStage(st);
 const chapter={...clone(ch),stages:[stage]};
 chapter.conquest={...clone(ensureConfig(ch)),operators:clone(globalOperators())};
 sim.pending={type:'rpg-sim-run',stage,chapter,squad,words};
 $('simResult').hidden=true;$('simNote').hidden=false;
 {const hp=Math.round((stage.battle?.bossHp??20)*10);simLive({bossHpLeft:hp,bossHpMax:hp,seconds:0,damage:0,mistakes:0,words:0});}
$('simNote').textContent=sim.ready?'Starting…':'Loading the game…';
 $('simRun').textContent='↻ Restart test';
 $('simStats').dataset.source=`${source} · ${words.length} words`;
 if(sim.ready){simPost(sim.pending);sim.pending=null;}
 $('simFrame').focus();
}
function simChanged(){simTuneRender();if(!sim.open||!simPrefs.auto)return;clearTimeout(sim.timer);sim.timer=setTimeout(()=>void simRun(),900);}
const mmss=s=>`${Math.floor((s||0)/60)}:${String((s||0)%60).padStart(2,'0')}`;
function simLive(d){
 if(Number.isFinite(d.bossHpMax)&&d.bossHpMax>0){$('simBossText').textContent=`${d.bossHpLeft} / ${d.bossHpMax}`;$('simBossBar').style.transform=`scaleX(${Math.max(0,Math.min(1,d.bossHpLeft/d.bossHpMax))})`;}
 if(d.seconds!==undefined)$('simTime').textContent=mmss(d.seconds);
 if(d.damage!==undefined)$('simDamage').textContent=String(d.damage);
 if(d.mistakes!==undefined)$('simMistakes').textContent=String(d.mistakes);
 if(d.words!==undefined)$('simWordsOn').textContent=String(d.words);
}
function simMessage(e){
 if(e.origin!==location.origin||e.source!==$('simFrame')?.contentWindow)return;
 const d=e.data||{};if(d.source!=='rpg-sim')return;
 if(d.type==='ready'){sim.ready=true;if(sim.pending){simPost(sim.pending);sim.pending=null;}}
 else if(d.type==='started'){$('simNote').hidden=true;$('simFrame').focus();}
 else if(d.type==='live')simLive(d);
 else if(d.type==='end'){
  simLive(d);const r=$('simResult');r.hidden=false;r.className='sim-result '+(d.outcome==='clear'?'is-clear':'is-fail');
  r.textContent=d.outcome==='clear'?`CLEARED in ${mmss(d.seconds)} · damage taken ${d.damage} · ${d.mistakes} mistake${d.mistakes===1?'':'s'}`:`DEFEATED at ${mmss(d.seconds)} · boss HP left ${d.bossHpLeft} / ${d.bossHpMax} · ${d.mistakes} mistake${d.mistakes===1?'':'s'}`;
 }
 else if(d.type==='idle'){$('simNote').hidden=false;$('simNote').textContent='Test finished. Adjust values, then press ↻ Restart test.';}
}
// Entry button on each stage + auto-restart on edits.
document.addEventListener('click',e=>{if(e.target.closest?.('[data-action="sim-open"]')){e.preventDefault();simOpen();}});
for(const id of ['stageFields']){const el=$(id);if(el){el.addEventListener('change',()=>{if(sim.open){simSync();simChanged();}});}}
document.addEventListener('click',e=>{if(sim.open&&e.target.closest?.('#stageList,#chapterList'))setTimeout(()=>{simSync();simChanged();},50);});
