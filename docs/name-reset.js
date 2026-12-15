/* v161 Name reset. When the teacher presses "Reset name" on the Teacher Dashboard, the student's game asks for a new
 * name on Mode Select (never during a battle). No card scan is needed. The game notices the reset on the next player
 * check it already makes, and checks again every 5 minutes while Mode Select stays open (one read at most). */
(()=>{
 'use strict';
 const CHECK_MS=5*60*1000;
 let box=null,busy=false,timer=0;
 const pending=()=>!!window.RPG_NAME_RESET_PENDING;
 const canShow=()=>!window.RPG_OFFLINE_SESSION&&!window.RPG_SIM_MODE&&typeof window.RPG_MODE_SELECT_IDLE==='function'&&window.RPG_MODE_SELECT_IDLE();
 function css(){
  if(document.getElementById('nr-css'))return;
  const s=document.createElement('style');s.id='nr-css';
  s.textContent=`#nr-modal{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:rgba(5,6,8,.82);font-family:var(--ak-sans,system-ui,sans-serif)}
#nr-modal form{width:min(460px,100%);background:#17181b;color:#eceef0;border-top:4px solid #ffcf1f;padding:26px 26px 22px;box-shadow:0 24px 60px rgba(0,0,0,.6);clip-path:polygon(0 0,100% 0,100% calc(100% - 18px),calc(100% - 18px) 100%,0 100%)}
#nr-modal h2{margin:0 0 6px;font:800 26px/1.1 var(--ak-display,system-ui,sans-serif);letter-spacing:.04em;color:#ffcf1f}
#nr-modal p{margin:0 0 16px;color:#c9ced4;font-size:16px;line-height:1.4}
#nr-modal input{display:block;width:100%;box-sizing:border-box;padding:12px 14px;font:700 20px/1.2 var(--ak-sans,system-ui,sans-serif);color:#fff;background:#0b0c0e;border:2px solid #3a3e45;outline:none}
#nr-modal input:focus{border-color:#ffcf1f}
#nr-modal button{margin-top:14px;width:100%;padding:13px;font:800 18px/1 var(--ak-display,system-ui,sans-serif);letter-spacing:.08em;color:#111215;background:#ffcf1f;border:0;cursor:pointer}
#nr-modal button:disabled{opacity:.55;cursor:wait}
#nr-modal .nr-msg{min-height:1.3em;margin:10px 0 0;font-size:15px;color:#ff8a80}
#nr-modal .nr-msg.ok{color:#8be28b}`;
  document.head.append(s);
 }
 function close(){box?.remove();box=null;busy=false;}
 function open(){
  if(box||!pending()||!canShow())return;
  css();
  box=document.createElement('div');box.id='nr-modal';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby','nr-title');
  box.innerHTML='<form novalidate><h2 id="nr-title">NEW NAME NEEDED</h2><p>Your teacher reset your name. Type a new one.</p>'+
   '<input id="nr-name" maxlength="20" autocomplete="off" spellcheck="false" aria-label="New name" placeholder="1–20 characters">'+
   '<button type="submit">SAVE NAME</button><p class="nr-msg" aria-live="polite"></p></form>';
  // Typing here must not reach the game's own keyboard shortcuts.
  for(const t of ['keydown','keyup','keypress'])box.addEventListener(t,e=>e.stopPropagation());
  box.querySelector('form').addEventListener('submit',e=>{e.preventDefault();void save();});
  document.body.append(box);
  setTimeout(()=>box?.querySelector('input')?.focus({preventScroll:true}),30);
 }
 function say(text,ok=false){const m=box?.querySelector('.nr-msg');if(m){m.textContent=text;m.className='nr-msg'+(ok?' ok':'');}}
 async function save(){
  if(busy||!box)return;
  const input=box.querySelector('input'),button=box.querySelector('button');
  const name=String(input.value||'').trim().replace(/\s+/g,' ').slice(0,20);
  if(!name){say('Type a name (1–20 characters).');input.focus();return;}
  busy=true;button.disabled=true;say('Saving…',true);
  try{
   const r=await window.RPG_V66.call('/api/player/rename',{name});
   if(!r?.ok)throw Error(r?.error||'Could not save the name. Try again.');
   const n=String(r.name||name);
   try{window.RPG_NAME_CHANGED?.(n);}catch(_){}
   if(window.ADVENTURE_PLAYER)window.ADVENTURE_PLAYER.name=n;
   try{const c=JSON.parse(sessionStorage.getItem('rpgAdventureContext')||'null');if(c){c.name=n;sessionStorage.setItem('rpgAdventureContext',JSON.stringify(c));}}catch(_){}
   window.RPG_NAME_RESET_PENDING=null;
   say(r.teacher_named?`Your teacher already chose a name: ${n}`:`Name saved: ${n}`,true);
   setTimeout(close,r.teacher_named?2200:900);
  }catch(e){busy=false;button.disabled=false;say(String(e?.message||e).slice(0,160));input.focus();}
 }
 async function check(){
  if(box||!canShow()||typeof window.RPG_V66?.call!=='function')return;
  try{const r=await window.RPG_V66.call('/api/player/name-check',{});if(r?.name_reset)open();}catch(_){/* offline or signed out: asked next time */}
 }
 window.addEventListener('rpg-name-reset',e=>{if(e.detail?.need)open();else if(!busy)close();});
 window.RPG_NAME_RESET={
  onModeSelect(){
   if(pending())open();else void check();
   clearInterval(timer);
   timer=setInterval(()=>{if(!canShow()){clearInterval(timer);timer=0;return;}if(pending())open();else void check();},CHECK_MS);
  }
 };
})();
