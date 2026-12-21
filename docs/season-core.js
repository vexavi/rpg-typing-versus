/* v191 Season 2 gate (shared by every page).
 *
 * Operators marked "season":2 in gacha_catalog.json stay out of the game until the teacher starts Season 2
 * (Teacher Dashboard → Season 2). The class setting lives in systemConfig/current.season2 and reaches the
 * students with the bootstrap they already load (no extra read); other pages verify the same setting before revealing new content.
 *
 *  usable(id)    may be picked for a battle, shown as a showcase, or met as a Ranked ghost
 *                (a Season 2 operator only once Season 2 has started)
 *  pullable(c)   in the Recruitment pool (a Season 2 operator only once the teacher released it:
 *                all Season 2 5★ are released when Season 2 starts; a 6★ when it is featured or switched on)
 *  visible(c,owned)  listed in Collection / Auras (pullable, or owned in Season 2)
 */
(()=>{
 'use strict';
 // Start closed on every page, including direct links and shared Chromebooks.
 // Only a current class configuration may open Season 2. A stored hint never grants access.
 const ID=/^[a-z][a-z0-9_]{0,39}$/;
 function clean(s){
  const season=1;
  const released=season===2&&Array.isArray(s?.released)?[...new Set(s.released.filter(id=>typeof id==='string'&&ID.test(id)))].sort():[];
  return Object.freeze({season,released:Object.freeze(released)});
 }
 let cur=clean(null);
 const state=()=>cur;
 function set(s){
  cur=clean(s);
  try{window.dispatchEvent(new CustomEvent('rpg:season',{detail:cur}));}catch(_){}
  return cur;
 }
 const list=()=>{const c=window.RPG_GACHA_CATALOG?.characters;return Array.isArray(c)?c:[];};
 // A catalog entry (or an id looked up in the loaded catalog). Unknown ids are Season 1.
 const entry=x=>x&&typeof x==='object'?x:list().find(c=>c?.id===x)||null;
 // Fallback for pages that have not loaded the catalog: these ids are Season 2 whatever happens.
 const S2=new Set(['falcone','freya','proxy','strix','lappi','spite','atlas','atone','cadence','yvonne']);
 const seasonOf=x=>{const e=entry(x),id=typeof x==='string'?x:x?.id;return Number(e?.season)>=2||S2.has(id)?2:1;};
 const usable=(x,st=state())=>{const id=typeof x==='string'?x:x?.id;return id==='mc'||seasonOf(x)<=st.season;};
 // A limited Season 2 operator (Cadence, the Battle Pass exclusive) is never pulled; it counts as available once Season 2 has started.
 const pullable=(x,st=state())=>{const id=typeof x==='string'?x:x?.id;if(seasonOf(x)<2)return true;if(st.season<2)return false;if(id==='cadence')return true;return !!entry(x)?.limited||st.released.includes(id);};
 const visible=(x,owned=false,st=state())=>seasonOf(x)<2||(st.season>=2&&(owned||pullable(x,st)));
 // A pull and a banner must also reject pass exclusives, even from a stale configuration.
 const recruitable=x=>!['mint','ember'].includes(x?.id||x)&&!entry(x)?.limited&&(x?.id||x)!=='cadence'&&pullable(x);
 window.RPG_SEASON=Object.freeze({state,set,seasonOf,usable,pullable,visible,recruitable,S2:Object.freeze([...S2])});
})();
