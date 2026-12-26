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
 const api=Object.freeze({create,size});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.RPG_WORD_DECK=api;
})(typeof window!=='undefined'?window:globalThis);
