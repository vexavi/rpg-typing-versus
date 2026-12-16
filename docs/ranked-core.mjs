/* v148.71 Ranked = GHOST DUELS (All Grades Challenge). Shared by the game, the Firestore
 * transaction and the tests.
 *
 * Duel rating: everyone starts a season at 1000. Each duel is against a classmate's ghost
 * (or a training ghost) with its own rating. Win = rating up, loss = rating down (Elo, K 32):
 * beating a higher-rated ghost gives more, losing to a lower-rated one costs more. A change is
 * clamped to −25 … +35 (the Firestore rules check the same limits).
 * The board is sorted by rating; it shows wins–losses. No tiers, no placement games.
 * Ladder entry fields (rankLadder/{id}, same document shape as before):
 *   rp = duel rating, games = duels played, avg = duels WON, best = best score, lastScore.
 */
export const RANKED=Object.freeze({
 startRP:1000,minDelta:-25,maxDelta:35,eloK:32,placementGames:0,
 botScale:0.5,botCap:1150, // v148.77 training ghosts: rating changes count half, and they can't take you above 1150
 snapshotMs:20*60*1000,maxEntries:500, // v148.36: shared board rebuilt at most every 20 min (own results update locally)
 awayCap:60,awayCapMax:500,awayLog:8, // v158.4 ghost defence. Teacher setting: N = at most ±N per board refresh (20 min), 0 = no limit, -1 = off
 dailyDuels:20 // v148.91 rated duels per student per Japan day (keeps a busy after-school day inside the free Firebase limits)
});
// v148.91 duels played today (Japan date). Returns the count after this duel.
export function dayCount(prev,today){return prev&&prev.day===today?Math.max(0,int(prev.dayGames))+1:1;}
const int=v=>Math.trunc(Number(v)||0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/** Rating change for one duel (same formula as duel-ghost.js). */
export function eloDelta(mine,theirs,won){
 const e=1/(1+Math.pow(10,(int(theirs)-int(mine))/400));
 return clamp(Math.round(RANKED.eloK*((won?1:0)-e)),RANKED.minDelta,RANKED.maxDelta);
}
/** v148.77 the change actually applied: half against a training ghost (at least ±1), and a training
 *  ghost can't lift you above botCap (losses still count). Returns {delta, capped}. */
export function duelDelta(mine,theirs,won,bot){
 let d=eloDelta(mine,theirs,won);if(!bot)return {delta:d,capped:false};
 d=Math.round(d*RANKED.botScale);if(d===0)d=won?1:-1;
 if(won){const room=Math.max(0,RANKED.botCap-int(mine));if(d>room)return {delta:room,capped:true};}
 return {delta:d,capped:false};
}
/** v148.35 Next Season (soft reset): the rating moves halfway back to 1000. */
export function softRP(rp){return Math.round((RANKED.startRP+int(rp))/2);}
/** The ladder entry after a duel. duel = {won, opp (ghost rating)}. opts.carry: Next Season carry-over. */
export function applyDuel(prev,score,season,duel={},opts={}){
 const fresh=!prev||int(prev.season)!==int(season);
 const carried=fresh&&!!opts.carry&&prev&&int(prev.season)===int(season)-1;
 const base=carried?{rp:softRP(prev.rp),games:0,avg:0,best:0}:fresh?{rp:RANKED.startRP,games:0,avg:0,best:0}:prev;
 const wins0=int(base.avg)>int(base.games)?0:int(base.avg); // v148.72: an entry from the old score ladder (avg = average score) starts at 0 wins
 const won=!!duel.won,opp=Number.isFinite(Number(duel.opp))?clamp(int(duel.opp),0,5000):int(base.rp);
 let {delta,capped}=duelDelta(base.rp,opp,won,!!duel.bot);
 const baseDelta=Math.max(-int(base.rp),delta);delta=baseDelta;
 if(opts.halfGain&&delta>0)delta=Math.max(1,Math.round(delta/2)); // v158.5 teacher accounts (先生): gains count half, losses in full
 score=Math.max(0,int(score));
 return {season:int(season),rp:Math.max(0,int(base.rp)+delta),games:int(base.games)+1,avg:wins0+(won?1:0),
  best:Math.max(int(base.best),score),lastScore:score,delta,baseDelta,won,capped,bot:!!duel.bot};
}
/** v158.4 Ghost defence (before individual modifiers and caps): when a classmate beats your ghost you lose what they gained; when your ghost wins
 *  you gain what they lost. The challenger's change is worked out from the owner's CURRENT rating, so an overrated ghost
 *  keeps losing smaller amounts until it sits where it wins about half its duels (Elo settles by itself).
 *  The cap counts per board period (RANKED.snapshotMs = 20 min, the same timer as the shared board): at most ±cap
 *  between two board refreshes, then it starts again. cap: N > 0 (default 60), 0 = no limit, -1 = off.
 *  period = periodOf(now).
 */
export const periodOf=ms=>'p'+Math.floor(int(ms)/RANKED.snapshotMs);
/**
 *  prev = the owner's ladder entry; change = minus the challenger's rating change. Returns the owner's new fields
 *  {rp, away, applied} or null when nothing changes (other season, cap reached, cap 0). */
export function defend(prev,change,season,period,cap,by,at,opts={}){
 change=int(change);if(opts.halfGain&&change>0)change=Math.max(1,Math.round(change/2));
 cap=Number.isInteger(cap)?clamp(cap,-1,RANKED.awayCapMax):RANKED.awayCap;
 if(!prev||int(prev.season)!==int(season)||!change||cap<0)return null;
 const old=prev.away&&typeof prev.away==='object'?prev.away:{};
 const net=old.per===period?int(old.net):0;
 let applied=!cap?change:change>0?Math.min(change,cap-net):Math.max(change,-cap-net);
 const rp0=Math.max(0,int(prev.rp));
 if(applied<0)applied=Math.max(applied,-rp0); // never below 0
 if(!applied||Math.sign(applied)!==Math.sign(change))return null;
 const log=(Array.isArray(old.log)?old.log:[]).filter(x=>x&&typeof x==='object').slice(-(RANKED.awayLog-1));
 log.push({n:String(by||'Player').slice(0,20),d:applied,t:int(at)});
 return {rp:rp0+applied,away:{per:period,net:net+applied,log},applied};
}
/** Wins / losses of a ladder entry (avg stores wins). */
export const record=e=>{const g=int(e?.games),a=int(e?.avg);if(a>g)return {wins:0,losses:0,legacy:true}; // v148.72 old score-ladder entry
 const w=Math.max(0,a);return {wins:w,losses:g-w};};

/** Board order: rating, then more duels, then name. Everyone with a duel gets a position. */
export function standings(entries,season){
 const list=(entries||[]).filter(e=>e&&e.id&&int(e.season==null?season:e.season)===int(season))
  .map(e=>({...e,rp:int(e.rp),games:int(e.games),...record(e)}));
 list.sort((a,b)=>(b.games>0)-(a.games>0)||b.rp-a.rp||b.games-a.games||String(a.name).localeCompare(String(b.name)));
 let pos=0;for(const e of list)e.position=e.games>0?++pos:null;
 return list;
}
/** Before/after board position for the result window. */
export function outcome(entries,season,meBefore,meAfter,afterEntries=entries){
 const others=(entries||[]).filter(e=>e.id!==meAfter.id);
 const find=list=>list.find(e=>e.id===meAfter.id)||null;
 const before=meBefore&&int(meBefore.season)===int(season)&&int(meBefore.games)>0?find(standings([...others,meBefore],season)):null;
 const after=find(standings([...afterEntries.filter(e=>e.id!==meAfter.id),meAfter],season));
 const change=!before?'first':after.position<before.position?'up':after.position>before.position?'down':'held';
 return {before,after,change};
}
/** Matchmaking: the closest ratings first (a little shuffle among equals), never yourself. */
export function opponents(entries,me,rand=Math.random,count=4){
 const mine=int(me?.rp)||RANKED.startRP;
 return (entries||[]).filter(e=>e&&e.id&&e.id!==me?.id&&int(e.games)>0)
  .map(e=>({e,d:Math.abs(int(e.rp)-mine)+rand()*40}))
  .sort((a,b)=>a.d-b.d).slice(0,count).map(x=>x.e);
}
