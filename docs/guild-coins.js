/* Guild Coins v73 — zero-cost client-reported rewards.
 * Browser results are NOT proof of gameplay. These coins are visible but recruitment
 * spending stays disabled until an authoritative reward/pull backend exists. */
(() => {
 'use strict';
 const COST_SINGLE=100, COST_TEN=1000;
 function accuracy(correct,incorrect){
  correct=Math.max(0,Math.trunc(Number(correct)||0));incorrect=Math.max(0,Math.trunc(Number(incorrect)||0));
  return correct+incorrect>0 ? (100*correct/(correct+incorrect)) : 0;
 }
 function preview(mode,correct=0,incorrect=0,firstClear=false){
  if(mode==='normal'){
   const base=10;return base+(accuracy(correct,incorrect)>=90?5:0);
  }
  return mode==='story'?(firstClear?20:5):0;
 }
 async function claim({mode,mint,runToken=null,stageId=null,attemptId=null,firstClear=false,correct=0,incorrect=0}={}){
  if(!window.RPG_V68_CONNECTION?.connected||window.RPG_V66_DISCONNECTED)throw Error('Connection required.');
  const cardCode=window.ADVENTURE_PLAYER?.card_code;
  if(!cardCode)throw Error('Sign in with your Player Card.');
  const r=await window.RPG_V66.call('/api/guild/claim',{card_code:cardCode,mode,mint,run_token:runToken,stage_id:stageId,attempt_id:attemptId,first_clear:firstClear,correct,incorrect});
  if(mint&&r?.ok&&window.ADVENTURE_PLAYER?.card_code===cardCode)window.RPG_MINT?.saved(r.mintWins);
  if(r?.ok&&!r.duplicate&&r.awarded>0&&window.ADVENTURE_PLAYER?.card_code===cardCode){
   window.RPG_ACQUIRE?.add([{kind:'coins',amount:r.awarded,coinBalance:r.stepCoins??r.coins,mintBase:r.mintBase}]);
  }
  return r;
 }
 window.RPG_GUILD={COST_SINGLE,COST_TEN,accuracy,preview,claim};
})();
