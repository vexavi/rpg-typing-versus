/* Teacher-only UI; permissions enforced in online-spark.js + Firestore rules. */
import './online-spark.js?v=222';
const $=id=>document.getElementById(id);
const utils=window.RPG_RECRUITMENT_BANNERS;
let banners=[],revision=0,busy=false;
const fields=['tab','kicker','title','subtitle','description','featured_character_id'];
let sixStars=[];
function status(msg,kind=''){$('status').textContent=msg;$('status').className='status '+kind;}
function current(){return banners[0];}
async function loadFeaturedOptions(){
 const response=await fetch('gacha_catalog.json',{cache:'no-cache'});
 if(!response.ok)throw Error('Character catalog missing. Upload the new GitHub files.');
 const data=await response.json();
 // v191 Season 2 6★ can be featured once Season 2 has started (featuring one adds it to Recruitment for good)
 let season=1;try{const cloud=window.RPG_V66;if(await cloud?.ready)season=(await cloud.call('/api/season',{fresh:true}))?.season||1;}catch(_){}
 sixStars=(data.characters||[]).filter(c=>c&&c.rarity===6&&!c.limited&&/^[a-z][a-z0-9_]{0,39}$/.test(c.id)&&/^assets\/recruitment\/[a-z0-9_-]+\.webp$/.test(c.art)&&(Number(c.season)>=2?season>=2:true));
 if(!sixStars.length)throw Error('The catalog must contain at least one 6★ operator.');
 $('featured_character_id').innerHTML=sixStars.map(c=>`<option value="${c.id}">${c.name}${Number(c.season)>=2?' · Season 2':''}</option>`).join('');
}
function fieldValues(){const b=current();if(!b)return;for(const f of fields)$(f).value=b[f]||'';themeInputs();}
// ---- Recruit animation colours (banner field intro_theme: "#main,#light,#dark"; '' = default)
const intro=window.RPG_RECRUIT_INTRO;
function themeInputs(){const b=current();if(!b||!intro)return;const t=intro.parseTheme(b.intro_theme);$('introA').value=t.a;$('introL').value=t.l;$('introD').value=t.d;markPreset();}
function markPreset(){const now=[$('introA').value,$('introL').value,$('introD').value].join(',');
 document.querySelectorAll('#introPresets button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.theme===now)));}
function readTheme(){const b=current();if(!b||!intro)return;const s=intro.themeString({a:$('introA').value,l:$('introL').value,d:$('introD').value});
 const d=intro.DEFAULT;b.intro_theme=s===[d.a,d.l,d.d].join(',')?'':s;markPreset();}
if(intro){
 $('introPresets').innerHTML=intro.PRESETS.map(p=>`<button type="button" data-theme="${p.a},${p.l},${p.d}"><span><i style="background:${p.a}"></i><i style="background:${p.l}"></i><i style="background:${p.d}"></i></span>${p.name}</button>`).join('');
 $('introPresets').addEventListener('click',e=>{const btn=e.target.closest('button[data-theme]');if(!btn)return;const [a,l,d]=btn.dataset.theme.split(',');$('introA').value=a;$('introL').value=l;$('introD').value=d;readTheme();});
 for(const id of ['introA','introL','introD'])$(id).addEventListener('input',readTheme);
 $('introPreview').addEventListener('click',()=>{const b=current();if(!b)return;readTheme();const c=sixStars.find(x=>x.id===b.featured_character_id);if(!c){status('Pick a featured 6★ first.','error');return;}
  window.RPG_RECRUIT_BGM?.preview?.(c.id);
  void intro.play({id:c.id,name:c.name,rarity:6,art:c.art,title:b.title||'FEATURED RECRUITMENT',theme:b.intro_theme});});
}else $('introColors').hidden=true;
function preview(){const b=current();if(!b)return;
 const character=sixStars.find(c=>c.id===b.featured_character_id);$('previewOperatorName').textContent=character?`FEATURED 6★ · ${character.name.toUpperCase()}`:'CHOOSE A 6★';if(character){$('previewOperatorArt').src=character.art;}else $('previewOperatorArt').removeAttribute('src');$('previewOperatorArt').hidden=!character;
 for(const [id,key] of [['previewKicker','kicker'],['previewTitle','title'],['previewSubtitle','subtitle'],['previewDescription','description'],['previewTab','tab']])$(id).textContent=b[key]||'';
}
function collect(){const b=current();if(!b)return;for(const f of fields)b[f]=$(f).value;preview();}
function setBusy(value){busy=value;$('save').disabled=value;$('reload').disabled=value;}
async function api(action,data={}){const cloud=window.RPG_V66;const ready=await cloud?.ready;if(!ready)throw Error('Firebase and authorized teacher sign-in required.');return cloud.call('/api/recruitment/banners/admin',{action,...data});}
async function load(){setBusy(true);status('Loading banner text…');try{
 await loadFeaturedOptions();
 const local=await fetch('recruitment-banners.json',{cache:'default'}).then(r=>{if(!r.ok)throw Error('Bundled recruitment configuration missing.');return r.json();});
 const remote=await api('load');revision=Number(remote.revision)||0;
 const merged=utils.merge(local.banners,remote.banners);
 banners=utils.assertEditable(merged);
 if(!sixStars.some(c=>c.id===banners[0].featured_character_id)){banners[0].featured_character_id=sixStars[0].id;status('The saved featured operator is no longer a 6★ — pick one and save.','error');}
 $('revision').textContent='Revision '+revision;
 fieldValues();preview();if(!/error/.test($('status').className))status(revision?'Saved banner loaded. Edit the text and press Save.':'Showing the default banner. Press Save to publish your own version.','good');
 }catch(e){status(e.message||String(e),'error');}finally{setBusy(false)}}
async function save(){if(busy)return;collect();let safe;try{safe=utils.assertEditable(banners);}catch(e){status(e.message,'error');return;}
 if(!sixStars.some(c=>c.id===safe[0].featured_character_id)){status('Select an operator from the available 6★ roster.','error');return;}
 setBusy(true);status('Saving…');try{const r=await api('save',{expected_revision:revision,banners:safe});
 banners=utils.normalize(r.banners).map((x,i)=>({...x,intro_theme:x.intro_theme||safe[i]?.intro_theme||''}));revision=r.revision;$('revision').textContent='Revision '+revision;
 if(r.warning)status(r.warning,'error');else status(`Saved to Firebase. Students see the update on their next Recruitment visit or reload.${Number(sixStars.find(c=>c.id===safe[0].featured_character_id)?.season)>=2?' This Season 2 operator is now in Recruitment and stays there after the banner changes.':''}`,'good');
 }catch(e){status(e.message||String(e),'error');}finally{setBusy(false)}}
for(const f of fields)$(f).addEventListener('input',collect);
$('featured_character_id').addEventListener('change',collect);
$('editor').addEventListener('submit',e=>{e.preventDefault();void save()});
$('reload').addEventListener('click',()=>{if(!busy&&confirm('Discard unsaved changes and reload the saved banner?'))void load()});
void load();
// v148.16 Battle Pass season settings (passConfig/current).
async function passApi(data={}){const cloud=window.RPG_V66;const ready=await cloud?.ready;if(!ready)throw Error('Firebase and authorized teacher sign-in required.');return cloud.call('/api/pass/admin',data);}
function passStatus(m,k=''){$('passStatus').textContent=m;$('passStatus').className='status '+k;}
let passSaved=null;
async function passLoad(){try{const r=await passApi({action:'load'});passSaved=r.config;
 $('passSeason').value=r.config.season;$('passTier').value=r.config.limitedTier;
 $('passLimited').innerHTML='<option value="">Not announced yet</option>'+r.catalog.map(c=>`<option value="${c.id}">${c.name||c.id}${c.limited?' · limited':' · also in Recruitment'}</option>`).join('');
 $('passLimited').value=r.config.limitedId||'';
 // v148.19: suggest Heart (the Season 1 exclusive) at level 15 when nothing is chosen yet.
 if(!r.config.limitedId&&r.catalog.some(c=>c.id==='heart')){$('passLimited').value='heart';$('passTier').value=15;passStatus('Heart is suggested as the Season 1 exclusive (level 15). Press Save Battle Pass to use it.','');return;}
 passStatus('Battle Pass settings loaded.','good');}catch(e){passStatus(e.message||String(e),'error');}}
$('passForm').addEventListener('submit',async e=>{e.preventDefault();
 const season=Number($('passSeason').value),limitedTier=Number($('passTier').value),limitedId=$('passLimited').value;
 if(passSaved&&season!==passSaved.season&&!confirm(`Start season ${season}? Every student's Battle Pass goes back to tier 0 (coins and operators stay).`))return;
 $('passSave').disabled=true;passStatus('Saving…');
 try{const r=await passApi({action:'save',season,limitedTier,limitedId});passSaved=r.config;passStatus('Saved. Students see it within a few minutes.','good');}
 catch(err){passStatus(err.message||String(err),'error');}finally{$('passSave').disabled=false;}});
void passLoad();
