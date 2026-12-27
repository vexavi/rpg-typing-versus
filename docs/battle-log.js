// v223 Battle history for the Teacher Dashboard: a student's last 30 battles as one short text (1 to 2 KB).
// It travels inside the progress save, so it needs no read, write or rule of its own.
// One battle = start (seconds, base 36)|mode|detail|result|words|misses|seconds played|operators (v226, joined with a dot). Battles are joined with ~.
(function(root){
 'use strict';
 const KEEP=30;
 // N Normal (detail: stage reached) · P Practice · A Adventure (stage id) · R Ranked duel (Player ID or "bot")
 // C Ranked speed check · T Ranked tutorial · L Request Live (Hype)
 const MODES='NPARCTL';
 // W won · L lost · Q left early · S stopped by the school lock · - no result (Practice, speed check, tutorial)
 const RESULTS='WLQS-';
 const clean=s=>String(s??'').replace(/[|~\s\u0000-\u001f]+/g,' ').trim().slice(0,16);
 const int=(n,max)=>Math.max(0,Math.min(max,Math.round(Number(n)||0)));
 const ROW=/^([0-9a-z]{5,7})\|([A-Z])\|([^|]*)\|([A-Z-])\|(\d{1,4})\|(\d{1,4})\|(\d{1,5})(?:\|([a-z0-9_.]{1,80}))?$/;
 const team=a=>(Array.isArray(a)?a:[]).filter(id=>/^[a-z][a-z0-9_]{0,24}$/.test(id)).slice(0,3).join('.');
 function line(b){const ops=team(b.ops);return [Math.max(0,Math.floor(Number(b.at)/1000)||0).toString(36),b.mode,clean(b.detail),b.result,int(b.words,9999),int(b.misses,9999),int(b.sec,99999),...(ops?[ops]:[])].join('|');}
 function parse(text){
  const out=[];
  for(const row of String(text||'').split('~')){
   const m=ROW.exec(row);if(!m||!MODES.includes(m[2])||!RESULTS.includes(m[4]))continue;
   out.push({at:parseInt(m[1],36)*1000,mode:m[2],detail:m[3],result:m[4],words:+m[5],misses:+m[6],sec:+m[7],...(m[8]?{ops:m[8].split('.')}:{})});
  }
  return out.sort((a,b)=>a.at-b.at);
 }
 // The same battle (same start and mode) is kept once; the later text wins. Oldest battles drop out first.
 function merge(...texts){
  const all=new Map();for(const t of texts)for(const b of parse(t))all.set(b.at+b.mode,b);
  return [...all.values()].sort((a,b)=>a.at-b.at).slice(-KEEP).map(line).join('~');
 }
 // Opened and closed again at once without a single word: not a battle.
 const counts=b=>b.words>0||b.sec>=10||b.result==='W'||b.result==='L';
 root.RPG_BATTLE_LOG=Object.freeze({KEEP,line,parse,merge,counts});
})(typeof window!=='undefined'?window:globalThis);
