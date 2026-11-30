/* v148.25 Ranked ladder for All Grades Challenge (shared by the game, the Firestore
 * transaction and the tests).
 *
 * CURVED: tiers are shares of this season's placed players, not fixed score targets.
 *   bottom 30% Bronze · next 25% Silver · 20% Gold · 15% Platinum · top 10% Diamond,
 *   each split into divisions III (low) → II → I (high).
 * Rank Points (RP): everyone starts a season at 1000. A ranked run is compared with the
 * other players' recent form (their rolling average score): beating everyone gives +35,
 * beating no one gives −25 (−25 … +35, so a typical run is slightly positive).
 * The first 3 runs of a season are placement runs; placed players are curved.
 * Only cleared runs (the full 2 minutes) are ranked.
 */
export const RANKED=Object.freeze({
 startRP:1000,minDelta:-25,maxDelta:35,placementGames:3,avgWeight:0.3,
 tiers:Object.freeze(['Bronze','Silver','Gold','Platinum','Diamond']),
 // share of placed players in each tier, bottom → top (adds up to 1)
 curve:Object.freeze([0.30,0.25,0.20,0.15,0.10]),
 divisions:Object.freeze(['III','II','I']),
 snapshotMs:20*60*1000,maxEntries:500 // v148.36: shared board rebuilt at most every 20 min (own results update locally)
});
const int=v=>Math.trunc(Number(v)||0);

/** RP change for a run of `score` against the other players' rolling averages. */
export function rpDelta(score,me,others){
 score=Math.max(0,int(score));
 const field=(others||[]).map(o=>int(o.avg)).filter(v=>v>0);
 let beaten;
 if(field.length){
  let b=0;for(const v of field)b+=score>v?1:score===v?0.5:0;
  beaten=b/field.length;
 }else if(me&&int(me.games)>0&&int(me.avg)>0){
  beaten=score>int(me.avg)?2/3:score===int(me.avg)?0.5:0.3; // alone: compare with your own form
 }else beaten=7/12; // very first ranked run with nobody else: +10
 return Math.max(RANKED.minDelta,Math.min(RANKED.maxDelta,Math.round(RANKED.minDelta+(RANKED.maxDelta-RANKED.minDelta)*beaten)));
}

/** The ladder entry after a run (season change starts fresh). */
/** v148.35 Next Season (soft reset): RP moves halfway back to the start, placement games again. */
export function softRP(rp){return Math.round((RANKED.startRP+int(rp))/2);}
/** opts.carry: the season was started with Next Season, so last season's entry carries over. */
export function applyRanked(prev,score,season,others,opts={}){
 const fresh=!prev||int(prev.season)!==int(season);
 const carried=fresh&&!!opts.carry&&prev&&int(prev.season)===int(season)-1;
 const base=carried?{rp:softRP(prev.rp),games:0,avg:int(prev.avg),best:0}:fresh?{rp:RANKED.startRP,games:0,avg:0,best:0}:prev;
 const delta=rpDelta(score,base,others);
 const games=int(base.games)+1;
 const avg=int(base.games)>0&&int(base.avg)>0?Math.round(int(base.avg)*(1-RANKED.avgWeight)+score*RANKED.avgWeight):int(score);
 return {season:int(season),rp:Math.max(0,int(base.rp)+delta),games,avg,best:Math.max(int(base.best),int(score)),lastScore:int(score),delta};
}

/** Tier for a percentile p (0 = lowest, 1 = highest). */
export function tierAt(p){
 p=Math.max(0,Math.min(0.999999,Number(p)||0));
 let lo=0;
 for(let i=0;i<RANKED.curve.length;i++){
  const hi=lo+RANKED.curve[i];
  if(p<hi||i===RANKED.curve.length-1){
   const span=hi-lo,d=Math.min(2,Math.floor((p-lo)/span*3));
   return {tier:RANKED.tiers[i],tierIndex:i,division:RANKED.divisions[d],divisionIndex:d,step:i*3+d};
  }
  lo=hi;
 }
}

/** Sort the ladder and give every placed player a curved tier. Placement players have none. */
export function standings(entries,season){
 const list=(entries||[]).filter(e=>e&&e.id&&int(e.season==null?season:e.season)===int(season)).map(e=>({...e,rp:int(e.rp),games:int(e.games)}));
 const placed=list.filter(e=>e.games>=RANKED.placementGames);
 const n=placed.length;
 for(const e of placed){
  let below=0,equal=0;for(const o of placed){if(o.rp<e.rp)below++;else if(o.rp===e.rp)equal++;}
  e.percentile=(below+0.5*equal)/n; // ties share a percentile, one player sits in the middle
  Object.assign(e,tierAt(e.percentile));
 }
 list.sort((a,b)=>(b.games>=RANKED.placementGames)-(a.games>=RANKED.placementGames)||b.rp-a.rp||b.games-a.games||String(a.name).localeCompare(String(b.name)));
 let pos=0;for(const e of list)e.position=e.games>=RANKED.placementGames?++pos:null;
 // v148.28 Challenger: the #1 placed player, once at least 2 players are in Diamond
 // (so a small class still sees Diamond; about 15+ placed players).
 const top=list[0],diamonds=placed.filter(e=>e.tier==='Diamond').length;
 if(top&&top.position===1&&top.tier==='Diamond'&&diamonds>=2){top.challenger=true;top.tierIndex=RANKED.tiers.length;top.step=RANKED.tiers.length*3;}
 return list;
}

/** Before/after view of one player's rank for the result window. */
export function outcome(entries,season,meBefore,meAfter){
 const others=(entries||[]).filter(e=>e.id!==meAfter.id);
 const find=list=>list.find(e=>e.id===meAfter.id)||null;
 const before=meBefore&&int(meBefore.season)===int(season)?find(standings([...others,meBefore],season)):null;
 const after=find(standings([...others,meAfter],season));
 const step=e=>e&&Number.isInteger(e.step)?e.step:null;
 const sb=step(before),sa=step(after);
 const change=sa===null?'placement':sb===null?'placed':sa>sb?(after.tierIndex>before.tierIndex?'promoted':'division-up'):sa<sb?(after.tierIndex<before.tierIndex?'demoted':'division-down'):'held';
 return {before,after,change};
}
