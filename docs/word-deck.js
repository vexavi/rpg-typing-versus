/* v220 Which word falls next in Adventure, Request Live and Practice (Normal and Ranked have their own order).
 * - Every word of the list comes once before any word comes again. What was shown is remembered from battle to battle
 *   (and on this device, until the browser is cleaned).
 * - A battle begins with short words. After that the lengths follow what is left of the list, so short and longer words
 *   run out together and no battle gets only long ones.
 * - The field is watched as well: many short words on it → a longer one is next; longer ones already waiting → a short one.
 *   create({random,store}) → begin() a new battle · pick(list,fieldAnswers) → {prompt,answer} · save() */
(function(root){
 'use strict';
 const SHORT=5,MEDIUM=8,OPENING=4,CROWD=4,LONGER=3;
 const key=a=>String(a??'').trim().toLowerCase(),letters=a=>(String(a??'').match(/[a-z]/gi)||[]).length;
 const size=a=>{const n=letters(a);return n<=SHORT?0:n<=MEDIUM?1:2;}; // 0 short, 1 medium, 2 long
 function create({random=Math.random,store=null}={}){
  let seen=new Set(),recent=[],given=[0,0,0],n=0,dirty=0;
  try{const a=JSON.parse(store?.get?.()||'[]');if(Array.isArray(a))seen=new Set(a.filter(x=>typeof x==='string').slice(0,1500));}catch(_){}
  const save=()=>{if(!dirty)return;dirty=0;try{store?.set?.(JSON.stringify([...seen]));}catch(_){}};
  const begin=()=>{given=[0,0,0];n=0;save();};
  function pick(list,field=[]){
   const all=(list||[]).map(w=>({w,k:key(w.answer),c:size(w.answer)})).filter(x=>x.k);if(!all.length)return null;
   let open=all.filter(x=>!seen.has(x.k));
   if(!open.length){for(const x of all)seen.delete(x.k);open=all;dirty++;} // the whole list was shown: from the start
   const there=new Set(field.map(key)),last=recent.slice(-Math.min(8,Math.floor(all.length/3))),fresh=x=>!there.has(x.k)&&!last.includes(x.k);
   let pool=open.filter(fresh);if(!pool.length)pool=all.filter(fresh);if(!pool.length)pool=open;
   const on=[0,0,0];for(const a of field)on[size(a)]++;const longer=on[1]+on[2];
   const has=c=>pool.some(x=>x.c===c),score=[0,1,2].map(c=>{
    if(!has(c))return -Infinity;
    const share=open.filter(x=>x.c===c).length/open.length;
    let s=share*(n+1)-given[c]+random()*.35;
    if(n<OPENING)s+=[2,0,-2][c];                           // short ones first
    if(on[0]>=CROWD&&on[0]>=2*longer)s+=c?1.2:0;             // too many short ones on the field: a longer one
    else if(longer>=LONGER&&longer>=on[0])s+=c?0:1.2;        // enough longer ones: a short one
    return s;});
   const c=score.indexOf(Math.max(...score)),choice=pool.filter(x=>x.c===c),x=choice[Math.min(choice.length-1,Math.floor(random()*choice.length))];
   seen.add(x.k);recent.push(x.k);if(recent.length>8)recent.shift();given[c]++;n++;if(++dirty>=10)save();
   return {prompt:x.w.prompt,answer:x.w.answer};
  }
  return Object.freeze({begin,pick,save,seen:()=>seen.size});
 }
 /* v227 Ranked and Request Live: one shared list for every grade, plus the list of the student's own grade.
  * About two of three words come from the grade list (OWN). Where only one of the lists has a word of the wanted length,
  * that one is used, and the next words even it out. */
 const OWN=2/3,same=s=>String(s??'').normalize('NFKC').trim();
 // One list. A word that is in both counts as a grade word; so does a prompt with two different answers.
 function blend(shared,own){
  const mine=(own||[]).filter(w=>key(w?.answer)),answers=new Set(mine.map(w=>key(w.answer))),prompts=new Set(mine.map(w=>same(w.prompt)));
  return [...mine.map(w=>({...w,own:true})),...(shared||[]).filter(w=>key(w?.answer)&&!answers.has(key(w.answer))&&!prompts.has(same(w.prompt)))];
 }
 function turns(random=Math.random){
  let n=0,given=0;
  return {mine(own,other){return own&&other?random()<Math.min(.95,Math.max(.4,OWN+(OWN*n-given)*.25)):own;},note(own){n++;if(own)given++;}};
 }
 // Ranked: the length comes first (the same for every grade), then the list it comes from.
 function ranked({random=Math.random}={}){
  let groups=[],bags=[],turn=turns(random),recent=[],keep=0,n=0;
  const length=a=>{const l=String(a).length;return l<=5?0:l<=8?1:2;};
  function use(words){groups=[0,1,2].map(c=>[true,false].map(own=>(words||[]).filter(w=>key(w?.answer)&&!!w.own===own&&length(w.answer)===c)));bags=groups.map(()=>[[],[]]);turn=turns(random);recent=[];keep=Math.min(10,Math.floor((words||[]).length/3));n=0;}
  function draw(c,o,blocked){
   const list=groups[c][o];if(!list.length)return null;
   if(!bags[c][o].length){const b=list.map((_,i)=>i);for(let i=b.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[b[i],b[j]]=[b[j],b[i]];}bags[c][o]=b;}
   const bag=bags[c][o];for(let i=bag.length-1;i>=0;i--)if(!blocked.has(key(list[bag[i]].answer)))return list[bag.splice(i,1)[0]];
   return null;
  }
  function pick(weights=null,field=[]){
   const there=groups.map((_,c)=>c).filter(c=>groups[c][0].length+groups[c][1].length);if(!there.length)return null;
   let c=there[n++%there.length],total=0;
   if(weights){for(const i of there)total+=weights[i];if(total>0){let r=random()*total;for(const i of there){r-=weights[i];if(r<=0){c=i;break;}}}}
   const first=turn.mine(groups[c][0].length>0,groups[c][1].length>0)?0:1,blocked=new Set([...field.map(key),...recent]),none=new Set();
   const w=draw(c,first,blocked)||draw(c,1-first,blocked)||draw(c,first,none)||draw(c,1-first,none);
   turn.note(!!w.own);recent.push(key(w.answer));while(recent.length>keep)recent.shift();
   return {prompt:w.prompt,answer:w.answer};
  }
  return Object.freeze({use,pick});
 }
 const api=Object.freeze({create,size,OWN,blend,turns,ranked});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.RPG_WORD_DECK=api;
})(typeof window!=='undefined'?window:globalThis);
