/* v148.85 Adventure territory rewards and difficulty ramp ("Heat").
 * - First clear of a territory (a whole run through its stages): 1000 Guild Coins.
 * - Every clear after that: 100 coins for the first 5 repeats of that territory each day (Japan date),
 *   then 50 until the next day, so students try other territories.
 * - v213 the hard-mode territories (every one but The Rift, Valcrest and Vesper) pay three times that: 3000, then 300 / 150.
 * - Each clear raises the territory's Heat by 1 (max 10). A failed run eases it by 1; a second failure
 *   in a row puts it back to the territory's original difficulty (Heat 0). Quitting changes nothing.
 * - Heat n: words fall n×4 % faster, appear n×4 % more often, the boss has n×5 % more HP.
 * Shared by the game (online-spark.js, adventure_engine.js) and the tests.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.RPG_TERRITORY_RAMP=api;})(typeof window!=='undefined'?window:globalThis,()=>{
 'use strict';
 const RAMP=Object.freeze({max:10,fallPer:0.04,spawnPer:0.04,hpPer:0.05,firstCoins:1000,repeatCoins:100,tiredCoins:50,paidPerDay:5,hardTimes:3});
 /** v213 how many times the normal coins a territory pays. */
 const times=tid=>tid==null||['1','2','3'].includes(String(tid))?1:RAMP.hardTimes;
 const int=v=>Math.max(0,Math.trunc(Number(v)||0));
 /** Japan date (YYYY-MM-DD): the daily count of full-price repeats resets at midnight JST. */
 const jstDay=(ms=Date.now())=>new Date(ms+9*3600000).toISOString().slice(0,10);
 /** {level, fails, clears, day, paid} with safe defaults. */
 function state(raw){
  const r=raw&&typeof raw==='object'?raw:{};
  return {level:Math.min(RAMP.max,int(r.level)),fails:Math.min(2,int(r.fails)),clears:int(r.clears),day:typeof r.day==='string'?r.day.slice(0,10):'',paid:int(r.paid)};
 }
 /** Multipliers for a Heat level (fall speed, how often words appear, boss HP). */
 function scaleFor(level){const n=Math.min(RAMP.max,int(level));return {level:n,fall:1+RAMP.fallPer*n,spawn:1+RAMP.spawnPer*n,hp:1+RAMP.hpPer*n};}
 /** Full-price repeats already paid today. */
 const paidToday=(st,day=jstDay())=>st.day===day?st.paid:0;
 /** Coins for the next clear: 1000 the first time, then 100 (5 a day per territory), then 50. */
 function coinsFor(raw,firstDone,day=jstDay(),n=1){
  if(!firstDone)return RAMP.firstCoins*n;
  return (paidToday(state(raw),day)<RAMP.paidPerDay?RAMP.repeatCoins:RAMP.tiredCoins)*n;
 }
 /** After a clear: Heat +1, the failure streak ends; a repeat counts towards today's full-price five. */
 function afterClear(raw,firstDone,day=jstDay()){
  const st=state(raw),paid=paidToday(st,day);
  return {...st,level:Math.min(RAMP.max,st.level+1),fails:0,clears:st.clears+1,day,paid:firstDone?paid+1:paid};
 }
 /** After a failed run: 1st failure eases Heat by 1, 2nd in a row goes back to the original (Heat 0). */
 function afterFail(raw){
  const st=state(raw);
  if(st.fails>=1)return {...st,level:0,fails:2};
  return {...st,level:Math.max(0,st.level-1),fails:1};
 }
 /** What the student sees before / after a run. */
 function describe(level){
  const s=scaleFor(level);
  return s.level?`HEAT ${s.level} · words +${Math.round((s.fall-1)*100)}% faster · boss +${Math.round((s.hp-1)*100)}% HP`:'HEAT 0 · original difficulty';
 }
 return Object.freeze({RAMP,jstDay,state,times,scaleFor,paidToday,coinsFor,afterClear,afterFail,describe});
});
