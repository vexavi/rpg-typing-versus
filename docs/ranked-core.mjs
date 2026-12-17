/* v148.71 Ranked = GHOST DUELS (All Grades Challenge). Shared by the game, the Firestore
 * transaction and the tests.
 *
 * New players start at 1000. Each duel is against a classmate's ghost
 * (Elo, K 32) or a training ghost (diminishing stakes per Japan day).
 * Beating a higher-rated ghost gives more, losing to a lower-rated one costs more. A change is
 * clamped to −25 … +35 (the Firestore rules check the same limits).
 * The board is sorted by rating; it shows wins–losses. No tiers, no placement games.
 * Ladder entry fields (rankLadder/{id}, same document shape as before):
 *   rp = duel rating, games = duels played, avg = duels WON, best = best score, lastScore.
 */
export const RANKED=Object.freeze({
 startRP:1000,minDelta:-25,maxDelta:35,eloK:32,placementGames:0,
 belowStep:50,belowStandard:150,belowMax:200,closePace:0.15,
 snapshotMs:20*60*1000,maxEntries:500, // v148.36: shared board rebuilt at most every 20 min (own results update locally)
 awayCap:20,awayCapMax:500,awayLog:8, // v158.4 ghost defence. Teacher setting: N = at most ±N per board refresh (20 min), 0 = no limit, -1 = off
 dailyDuels:20 // v148.91 rated duels per student per Japan day (keeps a busy after-school day inside the free Firebase limits)
});
// v148.91 duels played today (Japan date). Returns the count after this duel.
export function dayCount(prev,today){return prev&&prev.day===today?Math.max(0,int(prev.dayGames))+1:1;}
const int=v=>Math.trunc(Number(v)||0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// v177. The normal win against an equal opponent is worth 16 at 1000.
// Interpolate the target between milestones, keeping fractional precision
// until after applying the opponent's Elo weight.
const winCurve=[[1000,16],[1100,14],[1150,10],[1200,6],[1250,4],[1300,2]];
function equalWinAt(rp){
 if(rp<=winCurve[0][0])return winCurve[0][1];
 for(let i=1;i<winCurve.length;i++){
  const [hi,b]=winCurve[i],[lo,a]=winCurve[i-1];
  if(rp<=hi)return a+(b-a)*(rp-lo)/(hi-lo);
 }
 return winCurve[winCurve.length-1][1];
}
// Use the winner's own pre-duel rating on both sides. Defense always
// starts from inverse base Elo, so neither party inherits the other's cap.
export function softCapGain(rating,points,training=false){
 const rp=int(rating);
 if(points<=0||rp<=RANKED.startRP)return points;
 if(training){
  const cut=rp>=1250?3:rp>=1200?2:rp>1150?1:0;
  return Math.max(1,points-cut);
 }
 const target=equalWinAt(rp),equal=Math.round(target);
 const scaled=Math.round(points*target/16);
 // Preserve the incentive to play up even when rounding small gains.
 if(points<16)return Math.max(1,Math.min(equal-1,scaled));
 return points>16?Math.max(equal+1,scaled):equal;
}

/** Classmate stakes before personal adjustments. Even a 1 RP gap must
 * make playing down riskier than a tie after rounding. */
export function eloDelta(mine,theirs,won){
 const gap=int(theirs)-int(mine),e=1/(1+Math.pow(10,gap/400));
 let d=clamp(Math.round(RANKED.eloK*((won?1:0)-e)),RANKED.minDelta,RANKED.maxDelta);
 if(gap<0)d=Math.min(d,won?15:-17);
 return d;
}
// The next training win sets the stakes for either result. Only wins move
// the daily tier. All twenty duels are rated, even at the top of the board.
export function trainingStake(wins=0){
 const n=int(wins);
 return n<3?4:n<6?3:n<10?2:1;
}
export function duelDelta(mine,theirs,won,bot,trainingWins=0){
 return {delta:bot?(won?1:-1)*trainingStake(trainingWins):eloDelta(mine,theirs,won)};
}
export function trainingScale(streak,recovering=false){
 const n=int(streak),percent=n<3?100:n<5?105:n<7?110:n<9?115:120;
 return percent*(recovering?90:100)/10000;
}
// Keep the season totals in one typed log entry next to the recent defence
// events. They travel in the same transaction and survive event eviction.
// Old seasons and older clients' unclassified games never become invented wins.
const isSummary=e=>e?.kind==='seasonTotals';
export const defenceEvents=away=>(Array.isArray(away?.log)?away.log:[])
 .filter(x=>x&&typeof x==='object'&&Number.isFinite(x.d)).map(({n,d,t})=>({n:String(n||'Player').slice(0,20),d:int(d),t:int(t)}));
export function rankedTotals(row,season){
 const log=row&&row.season===season?row.away?.log:null;
 const s=Array.isArray(log)?log.find(isSummary):null;
 const count=k=>Math.max(0,int(s?.[k]));
 return {kind:'seasonTotals',date:String(s?.date||''),today:count('today'),training:count('training'),players:count('players'),
  trainingWins:count('trainingWins'),playerWins:count('playerWins'),earned:count('earned'),lost:count('lost'),
  recent:String(s?.recent||'').replace(/[^WL]/g,'').slice(-5),recoveryLeft:Math.min(2,count('recoveryLeft')),streak:Math.min(9,count('streak'))};
}
// Use the same season and eligibility checks at matchmaking and at commit.
// Other players challenging a recording never advance the owner's form.
export function duelForm(row,season,teacher=false){
 const s=rankedTotals(row,season);
 return {recovering:!teacher&&s.recoveryLeft>0,streak:s.streak};
}
function activityLog(events,totals){
 // Once the log is full, store the totals alongside the latest event
 // instead of discarding the eighth defence or creating a ninth entry.
 if(events.length<RANKED.awayLog)return [...events,totals];
 const recent=events.slice(-RANKED.awayLog);
 recent[recent.length-1]={...recent[recent.length-1],...totals};
 return recent;
}
export function trainingToday(prev,day){
 const s=rankedTotals(prev,prev?.season);
 return day&&s.date===day?s.today:0;
}
export function activityAfter(prev,next,day,period){
 const old=prev?.season===next.season?prev.away:null,s=rankedTotals(prev,next.season);
 s.today=trainingToday(prev,day);s.date=day;
 if(next.bot){
  s.training++;
  if(next.won){s.trainingWins++;s.today++;s.streak=Math.min(9,s.streak+1);}
  else s.streak=0;
 }else{s.players++;if(next.won)s.playerWins++;}
 // Last five active results, including training. Losses during a recovery
 // cannot restart the two-win countdown. No inferred results for old rows.
 if(next.teacher){s.recent='';s.recoveryLeft=0;}
 else{
  s.recent=(s.recent+(next.won?'W':'L')).slice(-5);
  if(s.recoveryLeft){if(next.won)s.recoveryLeft--;}
  else if(s.recent.length===5&&s.recent.replace(/W/g,'').length>=4)s.recoveryLeft=2;
 }
 return {per:old?.per||period,net:int(old?.net),log:activityLog(defenceEvents(old),s)};
}
// Keep the original change separate so an opponent never pays for personal
// bonuses. Apply low-RP help first, then halve the remaining loss.
export function quoteDuel(mine,theirs,won,bot,opts={}){
 mine=Math.max(0,int(mine));theirs=int(theirs);
 const raw=duelDelta(mine,theirs,won,bot,opts.trainingWins);
 const baseDelta=Math.max(-mine,raw.delta)||0;
 const eligible=!bot&&!opts.teacher&&!opts.halfGain&&mine<RANKED.startRP&&theirs>=mine;
 const aid=eligible?clamp(Math.round((RANKED.startRP-mine)/25),1,8):0;
 const aidUsed=Math.min(aid,won?RANKED.maxDelta-baseDelta:Math.max(0,-baseDelta-1));
 let delta=baseDelta+aidUsed;
 // Odd losses round in the student's favor, with a 1 RP minimum at positive RP.
 if(opts.recovering&&!opts.teacher&&!opts.halfGain&&delta<0)delta=-Math.max(1,Math.floor(-delta/2));
 const bonus=delta-baseDelta;
 const adjusted=softCapGain(mine,delta,bot);
 const softCap=delta-adjusted;
 delta=opts.halfGain&&adjusted>0?Math.max(1,Math.round(adjusted/2)):adjusted;
 return {baseDelta,delta,bonus,softCap};
}
export function defenceReduction(rp){
 const gap=clamp(RANKED.startRP-int(rp),0,200);
 return (Math.min(100,gap)*3+Math.max(0,gap-100)*2)/1000;
}
/** v148.35 Next Season (soft reset): the rating moves halfway back to 1000. */
export function softRP(rp){return Math.round((RANKED.startRP+int(rp))/2);}
/** The ladder entry after a duel. duel = {won, opp (ghost rating)}. opts.carry: Next Season carry-over. */
export function applyDuel(prev,score,season,duel={},opts={}){
 const fresh=!prev||int(prev.season)!==int(season);
 const carried=fresh&&!!opts.carry&&prev&&int(prev.season)===int(season)-1;
 const base=carried?{rp:softRP(prev.rp),games:0,avg:0,best:0}:fresh?{rp:RANKED.startRP,games:0,avg:0,best:0}:prev;
 const wins0=int(base.avg)>int(base.games)?0:int(base.avg); // v148.72: an entry from the old score ladder (avg = average score) starts at 0 wins
 // Stored recordings use a 5000 RP metadata limit. Live owner ratings
 // come from the ladder and must agree with the VS quote beyond it.
 const won=!!duel.won,opp=Number.isFinite(Number(duel.opp))?Math.max(0,int(duel.opp)):int(base.rp);
 const teacher=opts.teacher??(prev?.grade==='t');
 const {recovering}=duelForm(prev,int(season),teacher);
 const stakes=quoteDuel(base.rp,opp,won,!!duel.bot,{...opts,teacher,recovering});
 score=Math.max(0,int(score));
 return {season:int(season),rp:Math.max(0,int(base.rp)+stakes.delta),games:int(base.games)+1,avg:wins0+(won?1:0),
  best:Math.max(int(base.best),score),lastScore:score,...stakes,won,teacher,bot:!!duel.bot};
}
/** v177 Ghost defense uses the opposite of the active player's original
 *  Elo result. Apply the owner's soft cap and teacher setting only to their
 *  gains. Low-rating protection still applies to their losses.
 *  The cap counts per board period (RANKED.snapshotMs = 20 min, the same timer as the shared board): at most ±cap
 *  between two board refreshes, then it starts again. cap: N > 0 (default 20), 0 = no limit, -1 = off.
 *  period = periodOf(now).
 */
export const periodOf=ms=>'p'+Math.floor(int(ms)/RANKED.snapshotMs);
/**
 *  prev = the owner's ladder entry, change = inverse base Elo. Returns the owner's new fields
 *  {rp, away, applied} or null when nothing changes (other season, cap reached, disabled). */
export function defend(prev,change,season,period,cap,by,at,opts={}){
 change=int(change);
 cap=Number.isInteger(cap)?clamp(cap,-1,RANKED.awayCapMax):RANKED.awayCap;
 if(!prev||int(prev.season)!==int(season)||!change||cap<0)return null;
 if(change>0){
  change=softCapGain(prev.rp,change);
  if(opts.halfGain)change=Math.max(1,Math.round(change/2));
 }else if(prev.grade!=='t'&&!opts.halfGain){
  change=-Math.max(1,Math.round(-change*(1-defenceReduction(prev.rp))));
 }
 const old=prev.away&&typeof prev.away==='object'?prev.away:{};
 const net=old.per===period?int(old.net):0;
 let applied=!cap?change:change>0?Math.min(change,cap-net):Math.max(change,-cap-net);
 const rp0=Math.max(0,int(prev.rp));
 if(applied<0)applied=Math.max(applied,-rp0); // never below 0
 if(!applied||Math.sign(applied)!==Math.sign(change))return null;
 const log=defenceEvents(old),totals=rankedTotals(prev,season);
 if(applied>0)totals.earned+=applied;else totals.lost-=applied;
 log.push({n:String(by||'Player').slice(0,20),d:applied,t:int(at)});
 return {rp:rp0+applied,away:{per:period,net:net+applied,log:activityLog(log,totals)},applied};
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
