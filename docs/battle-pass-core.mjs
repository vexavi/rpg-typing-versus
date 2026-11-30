/* v148.16 Battle Pass rules (shared by the game, the Firestore transaction and the tests).
 *
 * Pass Points (PP) are earned by finishing runs: Normal Mode clears, All Grades Challenge
 * clears and Adventure stage clears. Practice does not count. Every 2,000 PP is one tier and
 * every tier pays 1,000 Guild Coins (one 10-pull). Tiers never end; a season resets them.
 *
 *   first finished run of the day   +500
 *   correct words                   +2 each, up to 400 PP a day
 *   finished run                    +100 (first 4 runs a day)
 *   run with 90%+ accuracy          +100 (first 4 such runs a day)
 *   daily missions                  3 x 200
 *   weekly missions                 4 x 600
 *   weekly limit                    12,000 PP
 *
 * Light play (2 days, ~300 words and 2 runs a day) earns ~6,000 PP a week = 3 tiers = 30 pulls.
 */
export const PASS=Object.freeze({
 tierPP:2000,tierCoins:1000,firstRunPP:500,wordPP:2,wordCapPP:400,runPP:100,accPP:100,runsPerDay:4,weekCap:12000,
 accuracy:90,minWordsForAccuracy:10,maxClaimPP:4100,limitedTier:30
});
export const DAILY=Object.freeze([
 Object.freeze({id:'d1',text:'Finish 2 runs',key:'runs',need:2,pp:200}),
 Object.freeze({id:'d2',text:'Finish a run with 90%+ accuracy',key:'acc',need:1,pp:200}),
 Object.freeze({id:'d3',text:'Type 150 correct words',key:'words',need:150,pp:200})
]);
export const WEEKLY=Object.freeze([
 Object.freeze({id:'w1',text:'Finish 4 runs',key:'runs',need:4,pp:600}),
 Object.freeze({id:'w2',text:'Type 600 correct words',key:'words',need:600,pp:600}),
 Object.freeze({id:'w3',text:'Play on 2 different days',key:'days',need:2,pp:600}),
 Object.freeze({id:'w4',text:'Finish 2 runs with 90%+ accuracy',key:'acc',need:2,pp:600})
]);

// Beginner bonus: a free 10-pull at these account levels (9 x 10 = 90 pulls, one time).
export const BEGINNER_LEVELS=Object.freeze([2,4,6,8,10,12,14,17,20]);
// Total account EXP to reach a level (same formula as the game: 20 EXP for Lv2, +1 per level).
export const xpForLevel=L=>{const n=Math.max(0,Math.trunc(L)-1);return Math.trunc(n*(40+(n-1))/2);};
export const BEGINNER_XP=Object.freeze(BEGINNER_LEVELS.map(xpForLevel));
export function beginnerReady(xp,claimed){
 claimed=Math.max(0,Math.trunc(Number(claimed)||0));xp=Math.max(0,Number(xp)||0);
 let n=0;for(let i=claimed;i<BEGINNER_XP.length;i++)if(xp>=BEGINNER_XP[i])n++;
 return {ready:n,claimed,left:BEGINNER_XP.length-claimed,nextLevel:claimed<BEGINNER_LEVELS.length?BEGINNER_LEVELS[claimed]:null};
}

// JST week key: the Monday (YYYY-MM-DD) of the week containing a JST date string.
export function weekKey(date){
 const [y,m,d]=String(date).split('-').map(Number);const t=Date.UTC(y,(m||1)-1,d||1);const dow=(new Date(t).getUTCDay()+6)%7;
 return new Date(t-dow*86400000).toISOString().slice(0,10);
}
const int=v=>Math.max(0,Math.trunc(Number(v)||0));
export function emptyPass(season){
 return {season,pp:0,tier:0,limited:false,day:'',dayPP:0,dayWordPP:0,dayWords:0,dayRuns:0,dayAcc:0,dDone:0,
  week:'',weekPP:0,weekWords:0,weekRuns:0,weekDays:0,weekAcc:0,wDone:0};
}
// Bring a saved pass up to today (new season / new day / new week reset the right counters).
export function current(saved,season,date){
 const p=saved&&saved.season===season?{...emptyPass(season),...saved}:emptyPass(season);
 for(const k of Object.keys(p))if(typeof p[k]==='number')p[k]=int(p[k]);
 const wk=weekKey(date);
 if(p.week!==wk){Object.assign(p,{week:wk,weekPP:0,weekWords:0,weekRuns:0,weekDays:0,weekAcc:0,wDone:0});}
 if(p.day!==date){Object.assign(p,{day:date,dayPP:0,dayWordPP:0,dayWords:0,dayRuns:0,dayAcc:0,dDone:0});}
 p.tier=Math.floor(p.pp/PASS.tierPP);
 return p;
}
export function missionProgress(p){
 const day={runs:p.dayRuns,acc:p.dayAcc,words:p.dayWords},week={runs:p.weekRuns,acc:p.weekAcc,words:p.weekWords,days:p.weekDays};
 return {daily:DAILY.map((m,i)=>({...m,have:Math.min(m.need,day[m.key]||0),done:!!(p.dDone&(1<<i))})),
  weekly:WEEKLY.map((m,i)=>({...m,have:Math.min(m.need,week[m.key]||0),done:!!(p.wDone&(1<<i))}))};
}
/** Apply one finished run. Returns the new pass, PP gained, tiers gained and a breakdown. */
export function applyRun(saved,{season,date,correct=0,incorrect=0}){
 const p=current(saved,season,date),before=p.pp,beforeTier=p.tier,parts=[];
 correct=int(correct);incorrect=int(incorrect);
 const add=(label,n)=>{if(n>0)parts.push({label,pp:n});return n;};
 let gain=0;
 const firstToday=p.dayRuns===0;
 if(firstToday){gain+=add('First run today',PASS.firstRunPP);if(p.weekDays<7)p.weekDays++;}
 const words=Math.min(correct*PASS.wordPP,Math.max(0,PASS.wordCapPP-p.dayWordPP));p.dayWordPP+=words;gain+=add('Correct words',words);
 p.dayRuns++;p.weekRuns++;p.dayWords+=correct;p.weekWords+=correct;
 if(p.dayRuns<=PASS.runsPerDay)gain+=add('Run finished',PASS.runPP);
 const accurate=correct>=PASS.minWordsForAccuracy&&correct*100>=PASS.accuracy*(correct+incorrect);
 if(accurate){p.dayAcc++;p.weekAcc++;if(p.dayAcc<=PASS.runsPerDay)gain+=add('90%+ accuracy',PASS.accPP);}
 const prog=missionProgress(p);
 prog.daily.forEach((m,i)=>{if(!m.done&&m.have>=m.need){p.dDone|=1<<i;gain+=add('Daily: '+m.text,m.pp);}});
 prog.weekly.forEach((m,i)=>{if(!m.done&&m.have>=m.need){p.wDone|=1<<i;gain+=add('Weekly: '+m.text,m.pp);}});
 const room=Math.max(0,PASS.weekCap-p.weekPP);
 if(gain>room){parts.push({label:'Weekly limit reached',pp:room-gain});gain=room;}
 gain=Math.min(gain,PASS.maxClaimPP);
 p.pp=before+gain;p.weekPP+=gain;p.dayPP+=gain;p.tier=Math.floor(p.pp/PASS.tierPP);
 return {pass:p,gained:gain,tiers:p.tier-beforeTier,coins:(p.tier-beforeTier)*PASS.tierCoins,parts,accurate};
}
