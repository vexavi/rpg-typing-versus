/* Typing Adventure v154. A presentation-only layer for the word lane. */
(function () {
  'use strict';
  // Each emblem uses a 24-unit grid. Only the accent path moves.
  const symbols = {
    comet:['M17 2 5 13a5 5 0 1 0 7 7L22 6 11 15a3 3 0 1 1-4 0Z','M21 1 10 12M11 2 3 10M22 11l-5 7'],
    sun:['M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M9 12l3-3 3 3-3 3Z','M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2'],
    star:['M12 1 15 8 23 9 17 14 19 22 12 18 5 22 7 14 1 9 9 8Z','M12 8v7M9 11h6'],
    panic:['M12 2 23 21H1Z','M12 8v5m0 4v1'],
    mist:['M1 11Q12-3 23 11M2 14q10 11 20 0','M9 11a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 21 21 3'],
    drift:['M2 9h13a3 3 0 1 0-3-3M4 15h8a3 3 0 1 1-3 3','M9 12h13l-3-3m3 3-3 3'],
    armor:['M3 4 12 1 21 4v8q-1 6-9 11-8-5-9-11ZM12 6v12','M7 8l5-2 5 2m-10 4 5-2 5 2'],
    tower:['M3 2h4v4h3V2h4v4h3V2h4v8H3ZM6 10 4 21H20L18 10','M10 21v-5a2 2 0 0 1 4 0v5'],
    flag:['M5 22V2M5 4Q10 1 14 4t7 0v10q-4 2-8 0t-8 0','M10 9h6M13 6v6'],
    flank:['M2 5l6 7-6 7M22 5l-6 7 6 7','M12 8v8'],
    duel:['M2 2l5 2 13 17M22 2l-5 2L4 21M2 15l7 6m13-6-7 6','M12 2v4M12 17v4'],
    venom:['M6 5h12M9 5v5l-6 9q-1 3 2 3h14q3 0 2-3l-6-9V5M7 15h10','M11 18h1.6M12 12h1M13 2h1'],
    pact:['M12 22 3 12Q-1 4 6 3q4-1 6 4 2-5 6-4 7 1 3 9Z','M1 12h7l2-3 3 7 3-5 1 1h6'],
    dive:['M2 4l10 7L22 4M2 11l10 7 10-7','M12 2v4M12 21v1'],
    death:['M4 2h16M4 22h16M6 2v4q0 2 6 6 6 4 6 6v4M18 2v4q0 2-6 6-6 4-6 6v4','M9 6h6m-3 10v1m-3 2h6'],
    lock:['M4 10h16v12H4ZM7 10V7a5 5 0 0 1 10 0v3','M12 14v4'],
    aim:['M5 10a7.3 7.3 0 0 1 14 0M5 14a7.3 7.3 0 0 0 14 0M10 12h4','M1 12h6m10 0h6M12 1v6m0 10v6'],
    moon:['M18 3A10 10 0 1 0 21 17 9.3 9.3 0 0 1 18 3Z','M17 7v6m-3-3h6'],
    shade:['M3 21V10a9 9 0 1 1 18 0v11l-5-3-4 4-4-4Z','M7 10l3 2m7-2-3 2'],
    chain:['M10 7l3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3','M7 17 17 7'],
    cut:['M1 7 8 3h10M23 17l-7 4H6','M21 1 9 14l6-3L3 23'],
    bolt:['M14 1 3 14h8l-1 9 11-13h-8Z','M2 8l5-6m10 20 5-6'],
    wolf:['M2 2l7 5h6l7-5-2 12-8 9-8-9ZM9 16l3 2 3-2','M5 9l5 3-4-1ZM19 9l-5 3 4-1Z'],
    flame:['M12 1q10 8 8 15-2 6-8 6T4 16Q3 12 7 7l1 5q6-5 4-11Z','M9 18l4-7 2 7-3 3Z'],
    rewind:['M3 8A10 10 0 1 1 4 18M2 2v7h7','M17 9l-4 4 4 4M12 9l-4 4 4 4'],
    crown:['M2 6l5 5 5-9 5 9 5-5-3 12H5ZM6 21h12','M12 10v4'],
    ice:['M12 1v22M2.5 6.5l19 11M2.5 17.5l19-11','M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4m15 9-4 1 1 4M3 14l4 1-1 4M21 10l-4-1 1-4'],
    live:['M2 12v1m20-1v1M6 8v9m12-9v9','M10 3v18m4-15v12']
  };

  // Highest priority first. Secondary statuses retain their glyphs.
  const stages = {
    'vesper-death_mark':['DEATH MARK','death','#ff8093','drain'],
    ex1ShootingStar:['STAR','star','#ffe286','orbit'],
    'vesper-execution-target':['TARGET','moon','#ff65a3','sight'],
    'vesper-locked':['LOCKED','lock','#ccd6e3','clamp'],
    'duel-mark':['MARK','aim','#ff8978','sight'],
    'chapter-panic-word':['PANIC','panic','#ff7784','alert'],
    'valcrest-fortification':['ARMOR','armor','#9edaff','clamp'],
    'valcrest-siege':['SIEGE','tower','#bbdbef','clamp'],
    'valcrest-reinforcements':['BACKUP','flag','#ffe6aa','sweep'],
    'valcrest-encirclement':['FLANK','flank','#95c5ff','clamp'],
    'valcrest-duel':['DUEL','duel','#ffdf80','sight'],
    'vesper-poison':['POISON','venom','#baf278','rise'],
    'vesper-blood_pact':['BLOOD PACT','pact','#ff93b1','beat'],
    'vesper-infiltration':['INFILTRATE','dive','#e6aeff','dive'],
    'rift-repressed':['VEIL','mist','#c1a4ff','haze'],
    'story-drifting-word':['DRIFT','drift','#bcb4ff','sweep'],
    challengeComet:['COMET','comet','#95e4ff','trail'],
    ex5StarStruck:['SUN','sun','#ffda73','orbit'],
    'duel-attack':['GHOST','shade','#bfadff','haze']
  };
  const skills = {
    'operator-hound-prey':['PREY','wolf','#f7b4b4','hunt'],
    'operator-lupa-weakpoint':['WEAK POINT','moon','#ffe1b0','orbit'],
    'operator-chain-hex':['HEX','chain','#d5abff','haze'],
    'operator-nitrate-wrath':['WRATH','bolt','#ffe55b','spark'],
    'operator-crossbow-bullseye':['BULLSEYE +1','aim','#ffb267','sight'],
    'operator-phantom-mark':['EXECUTE','cut','#ff8dae','slice'],
    'operator-shadow-hold':['BIND','chain','#ce9ffa','clamp'],
    'operator-shield-hold':['HOLD','armor','#ffda87','clamp'],
    'operator-foxfire-rewinding':['REWIND','rewind','#ffbe79','reverse'],
    'operator-foxfire-released':['FOXFIRE','flame','#ffbf68','rise'],
    'operator-heart-escorting':['ESCORT','crown','#f7d6ba','sweep'],
    'operator-heart-returned':['RETURN','crown','#eacaa1','sweep'],
    'operator-heart-held':['GUARD','crown','#f1d79f','clamp'],
    'operator-crossbow-adrenaline':['RUSH','bolt','#ff834b','spark']
  };
  const fields=['operator-nitrate-ready','operator-frozen-domain','rift-freeze','rift-rush','kurone-trending'];
  const stageKeys=Object.keys(stages), skillKeys=Object.keys(skills);
  const memo=new WeakMap();
  const NS='http://www.w3.org/2000/svg';
  function icon(key){
    const svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    for (const d of symbols[key]) {
      const p=document.createElementNS(NS,'path');
      p.setAttribute('d',d);
      svg.appendChild(p);
    }
    return svg;
  }
  function span(parent,cls,label){
    const e=document.createElement('span');
    e.className=cls;
    if(label)e.textContent=label;
    parent.appendChild(e);
    return e;
  }
  function clockValue(raw){
    return /^\d+(?:\.\d+)?$/.test(raw || '') ? raw+'s' : '';
  }
  function collect(word, field, tag) {
    const has=k=>word.classList.contains(k);
    const s=[],p=[];
    for(const k of stageKeys)if(has(k)){
      let mark=stages[k],time='';
      if(k==='vesper-death_mark') time=clockValue(word.getAttribute('data-vesper-time') || tag?.getAttribute('data-vesper-time'));
      if(k==='ex1ShootingStar' && has('ex1StarArmed')){
        mark=['TYPE','star','#ffae65','alert'];
        time=clockValue(tag?.textContent.match(/★\s*(\d+(\.\d+)?)/)?.[1]);
      }
      if(k==='valcrest-fortification'){
        const hits=Number(word.getAttribute('data-armor'));
        if(hits>0)mark=['ARMOR ×'+(hits+1),...mark.slice(1)];
      }
      if(k==='vesper-poison' && has('vesper-poison-active'))mark=['TOXIC','venom','#a5ff64','toxic'];
      s.push([...mark,time]);
    }
    for(const k of skillKeys)if(has(k)){
      let mark=skills[k],time='';
      if(k==='operator-hound-prey'){
        if(has('operator-hound-chain'))mark=['HUNT','wolf','#ff8186','hunt'];
        time=clockValue(word.getAttribute('data-hunt-time'));
      }
      if(k==='operator-nitrate-wrath' && field[0])mark=['WRATH +7','bolt','#ff9959','surge'];
      p.push([...mark,time]);
    }
    if(!has('landed') && !has('operator-foxfire-hidden')){
      if(field[1])p.push(['FROST','ice','#a3ebff','ice','']);
      if(field[2])s.push(['STASIS','ice','#c8b1ff','ice','']);
      else if(field[3])s.push(['RUSH','dive','#ffa46a','dive','']);
      if(field[4])p.push(['LIVE','live','#ff88c6','beat','']);
    }
    return [s,p];
  }
  function plate(parent,list,side){
    if(!list.length)return;
    const [label,shape,color,action]=list[0];
    const chip=span(parent,'wf-chip wf-'+side);
    chip.style.setProperty('--ink',color);
    chip.dataset.action=action;
    chip.setAttribute('aria-label',list.map(v=>v[0]).join(' + '));
    chip.appendChild(icon(shape));
    span(chip,'wf-name',label);
    const timer=span(chip,'wf-time');
    for(const [,symbol,hue] of list.slice(1)){
      const extra=icon(symbol);
      extra.style.color=hue;
      extra.setAttribute('class','wf-extra');
      chip.appendChild(extra);
    }
    return {chip,timer};
  }
  function setTime(badge,value){
    if(!badge || badge.timer.textContent===value)return;
    badge.timer.textContent=value;
    badge.chip.classList.toggle('wf-urgent',!!value && parseFloat(value)<=2);
  }
  function flag(word,attr,on){
    if(word.hasAttribute(attr)===on)return;
    if(on)word.setAttribute(attr,'');else word.removeAttribute(attr);
  }
  function refresh(word,field){
    if(!word.classList.contains('word'))return;
    let state=memo.get(word);
    const tag=word.querySelector('.tag');
    const [s,p]=collect(word,field,tag);
    // Heart's escort copies the word, including any already-rendered badges.
    if(!state && word.hasAttribute('data-wf'))word.querySelector('.wf-rack')?.remove();
    if(!s.length && !p.length){
      if(state || word.hasAttribute('data-wf')){
        state?.rack.remove();
        for(const a of ['data-wf','data-wf-tight','data-wf-tag'])word.removeAttribute(a);
        word.style.removeProperty('--wf-left');
        word.style.removeProperty('--wf-right');
        memo.delete(word);
      }
      return;
    }
    // Time is deliberately outside the identity so every tenth of a second only changes text.
    const layout=[s,p].map(list=>list.map(m=>m[0]+m[1]).join('+')).join('|');
    if(!state || state.layout!==layout || state.rack.parentNode!==word){
      const rack=document.createElement('span');
      rack.className='wf-rack';
      const stage=plate(rack,s,'stage'), passive=plate(rack,p,'passive');
      const mix=s.length && p.length;
      if(mix)rack.classList.add('wf-pair');
      const a=s[0]||p[0], b=p[0]||s[1]||s[0];
      for(const [edge,mark] of [['left',a],['right',b]]){
        const line=span(rack,'wf-line wf-'+edge);
        line.dataset.action=mark[3];
        line.setAttribute('aria-hidden','true');
        span(line,'wf-inlay');
      }
      word.style.setProperty('--wf-left',a[2]);
      word.style.setProperty('--wf-right',b[2]);
      state?.rack.remove();
      word.appendChild(rack);
      word.setAttribute('data-wf',mix?'pair':s.length?'stage':'passive');
      state={layout,rack,stage,passive};
      memo.set(word,state);
    }
    const legacy=(tag?.textContent||'').trim();
    flag(word,'data-wf-tag',!legacy || /^(?:★(?:\s*\d+(?:\.\d+)?)?|[☾☄☀️🎯👻]+)$/u.test(legacy));
    flag(word,'data-wf-tight',(word.querySelector('.answer')?.textContent.length||0)>10 ||
      (word.querySelector('.prompt')?.textContent.length||0)>9);
    setTime(state.stage,s[0]?.[4]);
    setTime(state.passive,p[0]?.[4]);
  }
  function start(){
    const lane=document.getElementById('wordLane');
    if(!lane || !document.createElementNS || typeof MutationObserver==='undefined' || lane.hasAttribute('data-wf-ready'))return;
    let field=fields.map(k=>lane.classList.contains(k));
    const all=()=>lane.querySelectorAll('.word').forEach(w=>refresh(w,field));
    const observer=new MutationObserver(records=>{
      const pending=new Set();
      let changed=false;
      for(const r of records){
        const t=r.target;
        if(r.type==='attributes' && t===lane){
          const next=fields.map(k=>lane.classList.contains(k));
          if(next.some((v,i)=>v!==field[i])){changed=true;field=next;}
        }else if(r.type==='childList' && t===lane){
          for(const e of r.addedNodes)if(e.classList?.contains('word'))pending.add(e);
        }else if(r.type==='attributes' && t.classList.contains('word')){
          if(r.attributeName!=='class' || r.oldValue!==t.className)pending.add(t);
        }else if(t.classList?.contains('tag') || (r.type==='childList' &&
          (t.classList?.contains('prompt') || t.classList?.contains('answer')))){
          const w=t.closest('.word');
          if(w)pending.add(w);
        }
      }
      if(changed)all();
      else for(const w of pending)if(w.parentNode===lane)refresh(w,field);
    });
    // Never observe style. The game moves every falling word by changing --y each frame.
    observer.observe(lane,{subtree:true,childList:true,attributes:true,attributeOldValue:true,
      attributeFilter:['class','data-hunt-time','data-vesper-time','data-armor']});
    lane.setAttribute('data-wf-ready','');
    all();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
