/* v148.26 All Grades Challenge = ENDLESS ranked run.
 * No timer: words keep falling until the player is knocked out (or the 10-minute class cap).
 * Every 30 s is a new Level: words appear faster, fall faster and get longer, each Level-up
 * restores 1 HP, and words are worth more. The ramp is the same for every player. */
(function(){
 'use strict';
 const E=Object.freeze({
  levelSec:30,capSec:600,healPerLevel:1,maxFalling:14,
  baseSpawnMs:1600,minSpawnFactor:0.42,spawnStep:0.06,
  baseFall:53,maxFallFactor:2.2,fallStep:0.07,
  scoreStep:0.1,maxScoreMult:3,
  maxPointsPerSec:1500 // plausibility limit, also enforced by the Firestore rules
 });
 const level=sec=>1+Math.floor(Math.max(0,Number(sec)||0)/E.levelSec);
 const spawnMs=lv=>Math.round(E.baseSpawnMs*Math.max(E.minSpawnFactor,1-E.spawnStep*(lv-1)));
 const fallSpeed=lv=>+(E.baseFall*Math.min(E.maxFallFactor,1+E.fallStep*(lv-1))).toFixed(2);
 const scoreMult=lv=>Math.min(E.maxScoreMult,1+E.scoreStep*(lv-1));
 // Share of short (≤5 letters) / medium (6–8) / long (9+) words at each Level.
 function lengthWeights(lv){
  if(lv<=1)return [0.7,0.3,0];
  if(lv<=2)return [0.6,0.35,0.05];
  if(lv<=4)return [0.45,0.4,0.15];
  if(lv<=6)return [0.34,0.33,0.33];
  if(lv<=9)return [0.25,0.4,0.35];
  return [0.2,0.35,0.45];
 }
 window.RPG_ENDLESS=Object.freeze({...E,level,spawnMs,fallSpeed,scoreMult,lengthWeights});
})();
