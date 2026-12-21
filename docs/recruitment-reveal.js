/* v149 — Recruitment reveal.
 * 1) Shutter wipe in, 2) v148.92 Kurone's sealed Super Chat: peel the tape; the color is scrambled until
 *    halfway, then locks to the best rarity in the pull (the old signal pre-roll is gone),
 * 3) Arknights-style one-by-one operator reveals (tap / Enter / Space to continue),
 * 4) light Endfield-style lineup of slanted cards (tap a card to replay its reveal).
 * Public API is unchanged: open, openResults, close, configure, setFeatured.
 */
((pageClock) => {
 'use strict';
 const {setTimeout,clearTimeout}=pageClock;
 const tiers = {
  4:{label:'4★ OPERATOR',signal:'STANDARD SIGNAL',color:'#a57bff',deep:'#2a1858',soft:'#ece4ff'},
  5:{label:'5★ OPERATOR',signal:'ENHANCED SIGNAL',color:'#ffc21a',deep:'#5a3c00',soft:'#fff2c4'},
  6:{label:'6★ OPERATOR',signal:'EXCEPTIONAL SIGNAL',color:'#ff6a2a',deep:'#6a1800',soft:'#ffe2d4'}
 };
 const demoRarities=[4,4,5,4,4,4,6,4,5,4];
 // Lineup cards use the portrait full-body art (assets/deployment, 480×900). Face centres
 // [x%, y%] were measured by matching each profile-icon portrait against that art, so the
 // crop can always keep the face in view. Characters not listed fall back to [50, 14].
 const FACE={mint:[43,46],heart:[51.0,35.0],alden:[45.2,10.7],anodyne:[46.7,9.0],aveline:[59.8,10.2],cassian:[59.4,19.9],crossbow:[51.2,10.7],elise:[48.5,12.2],hexaxe:[51.7,10.0],hound:[65.2,33.7],isolde:[50.6,14.3],kade:[49.4,10.0],livia:[44.2,14.7],lupa:[79.2,20.0],mira:[51.7,10.2],nitrate:[40.8,19.7],nora:[48.1,12.4],seraphine:[57.3,9.9],shield:[38.5,12.2],tavi:[52.5,21.3],vern:[39.8,15.9],vex:[56.2,9.7],kurone:[55.0,22.8],falcone:[50.0,7.0],freya:[50.0,10.0],proxy:[58.0,44.0],strix:[50.0,9.0],lappi:[50.0,16.0],spite:[50.0,11.0],atlas:[50.0,10.0],atone:[50.0,15.0],cadence:[50.0,15.0]}; // v191 Season 2 added
 const faceOf=id=>FACE[id]||[50,14];
 const deployArt=id=>/^[a-z][a-z0-9_]{0,39}$/.test(id)&&id!=='unknown'?`assets/deployment/${id}.webp`:null;
 const safeArt=p=>typeof p==='string'&&/^assets\/recruitment\/[a-z0-9_-]+\.webp$/.test(p);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pad=n=>String(n).padStart(2,'0');
 let catalog=[],featuredId='tavi',session=null,root=null,priorFocus=null,timers=[],generation=0;

 function configure(data){if(!Array.isArray(data?.characters))return;catalog=data.characters.filter(c=>c&&[4,5,6].includes(c.rarity)&&/^[a-z][a-z0-9_]{0,39}$/.test(c.id)&&safeArt(c.art));if(/^[a-z][a-z0-9_]{0,39}$/.test(data.featured_character_id))featuredId=data.featured_character_id;}
 const visible=c=>window.RPG_SEASON?.usable?.(c)??(c?.season!==2);
 function setFeatured(id){if(catalog.some(c=>c.id===id&&c.rarity===6&&visible(c)))featuredId=id;}
 function previewOperators(rarities){const index={4:0,5:0,6:0};return rarities.map(r=>{const list=catalog.filter(c=>c.rarity===r&&visible(c)&&!c.limited&&(window.RPG_SEASON?.pullable?.(c)??true));if(!list.length)return {id:'unknown',name:'OPERATOR',rarity:r,art:null,duplicate:false,shards:0};if(r===6){const featured=list.find(c=>c.id===featuredId);if(featured)return {...featured,duplicate:false,shards:0};}return {...list[index[r]++%list.length],duplicate:false,shards:0};});}
 function vars(r){const t=tiers[r]||tiers[4];return `--rc:${t.color};--rd:${t.deep};--rs:${t.soft}`;}
 function reducedMotion(){return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;}
 function clearTimers(){timers.forEach(clearTimeout);timers=[];generation++;}
 function later(fn,ms,{always=false}={}){const gen=generation;const id=setTimeout(()=>{if(session&&root&&generation===gen)fn();},reducedMotion()&&!always?0:ms);timers.push(id);return id;}
 // v148.92f clocks that are not animation (the Super Chat ticker, the look after opening) keep their time with reduced motion
 function img(op,cls){return op&&safeArt(op.art)?`<img class="${cls}" src="${esc(op.art)}" alt="" decoding="async" draggable="false">`:`<span class="${cls} rv-noart" aria-hidden="true">◇</span>`;}
 // Full-body art positioned around the face; falls back to the banner art if missing.
 function lineupArt(op){
  const src=deployArt(op.id);
  if(!src)return img(op,'rv-lu-img rv-lu-banner-art');
  const [fx,fy]=faceOf(op.id);
  const fallback=safeArt(op.art)?` data-fallback="${esc(op.art)}"`:'';
  return `<img class="rv-lu-img rv-lu-body" style="--fx:${fx};--fy:${fy}" src="${esc(src)}"${fallback} alt="" decoding="async" draggable="false">`;
 }
 
 function rewardTag(op){
  if(!session.real)return '<span class="rv-tag rv-tag-preview">PREVIEW</span>';
  return op.duplicate?`<span class="rv-tag rv-tag-dup">+${Math.max(0,op.shards|0)} ${op.rarity}★ SHARD${(op.shards|0)===1?'':'S'}</span>`:'<span class="rv-tag rv-tag-new">NEW</span>';
 }

 // ---- Frame ---------------------------------------------------------------
 function render(){
  root.innerHTML=`
   <div class="rv-view" id="rvView"></div>
   <header class="rv-top">
    <div class="rv-brand"><strong>TYPING ADVENTURE</strong><span>RECRUITMENT // ${esc(session.banner)}${session.real?'':' // PREVIEW'}</span></div>
    <div class="rv-top-actions">
     <button type="button" class="rv-btn rv-btn-ghost" id="rvSkip" data-reveal="skip">SKIP <span aria-hidden="true">▸▸</span></button>
     <button type="button" class="rv-btn rv-btn-ghost rv-close" id="rvClose" data-reveal="close" ${session.lockUntilResults?'disabled title="View all results to finish the tutorial"':''}>× CLOSE</button>
    </div>
   </header>
   <p class="rv-sr" id="rvLive" role="status" aria-live="polite"></p>
   <div class="rv-wipe" aria-hidden="true"><i class="rv-wipe-a"></i><i class="rv-wipe-b"></i><b>RECRUITMENT<small>SIGNAL LINK ESTABLISHED</small></b></div>`;
 }
 function view(){return root?.querySelector('#rvView');}
 function live(text){const el=root?.querySelector('#rvLive');if(el)el.textContent=text;}
 function setStage(name){session.stage=name;if(root)root.dataset.stage=name;const skip=root?.querySelector('#rvSkip');if(skip)skip.hidden=(name==='lineup');const close=root?.querySelector('#rvClose');if(close&&name==='lineup')close.disabled=false;}
 function wipe(kind,label,sub){
  const w=root?.querySelector('.rv-wipe');if(!w||reducedMotion())return;
  w.className=`rv-wipe rv-wipe-${kind}`;w.querySelector('b').innerHTML=`${esc(label)}<small>${esc(sub||'')}</small>`;
  void w.offsetWidth;w.classList.add('is-on');
 }

 // ---- 1+2: wipe in, then Kurone's sealed Super Chat (v148.92) --------------------------
 // Peel the tape (drag, or hold → / Space / Enter). Until halfway the card only scans: static, a glow
 // that flickers through every rarity color and scrambled digits, with a heartbeat that speeds up.
 // At halfway it locks to the best rarity in the pull; the rest of the peel opens it. Letting go
 // snaps the tape back (once locked, the color stays). The operators preload underneath.
 function preload(){
  const urls=[...new Set([...session.operators.map(o=>o.art).filter(safeArt),...session.operators.map(o=>deployArt(o.id)).filter(Boolean)])];
  const loads=urls.map(u=>new Promise(res=>{const i=new Image();i.onload=i.onerror=()=>res();i.src=u;if(i.decode)i.decode().then(res,res);}));
  return Promise.race([Promise.all(loads),new Promise(res=>setTimeout(res,2500))]);
 }
 const SC={lock:.5,open:.94,step:.08,hold:4500};
 // v148.92c the Super Chat amount is random every time and says nothing about the rarity. Half the time a
 // funny one (Japanese number puns: 3939 thank-you, 4649 yoroshiku, 8888 applause…), else any amount.
 const SC_FUNNY=[1,3,39,42,100,123,404,777,1000,1234,2525,3939,4649,5963,8888,9999,11111,12345,39393,99999];
 function scAmount(){const n=Math.random()<.5?SC_FUNNY[Math.floor(Math.random()*SC_FUNNY.length)]:1+Math.floor(Math.random()*Math.pow(10,1+Math.floor(Math.random()*5)));return '¥'+n.toLocaleString('en-US');}
 // v148.92d live chat: each line picks English or Japanese at random for every pull (kept friendly for school).
 // v148.92f much more variety: random usernames every pull, lots more lines per moment, and chat reacts to the Super Chat.
 // [options, shows from peel p]; nothing before the lock ever hints at the rarity. Locked lines come from SC_LOCKED by rarity.
 const SC_NAMES=['nyaa_404','hex_main','pinkhaze','tofu.exe','ghostrun','bunbun','onigiri_mk2','keyboard_neko','mochi.dev','typo_king','shift_key','enter_enjoyer','panda_ping','natto_lover','ramune.zip','capslock_kun','spacebar_san','umeboshi99','kotatsu_mode','purin_cup','homerow_hero','backspace_bob','melonpan.jpg','f_and_j','qwerty_queen','sushi_404','udon_dash','yuzu.lemon',
  // v158.1 more names
  'kurone_fan_01','taiyaki.tail','gyoza_gamer','senpai_noticed','matcha_latte','dango_x3','neko_paws','pocky_stick','takoyaki.exe','furikake_fan','bento_boss','sakura_lag','ping_999ms','alt_f4_king','ctrl_z_queen','tab_tab_tab','esc_artist','numlock_ninja','hiragana_hero','katakana_kid','kanji_crusher','eraser_dust','pencil_case','lunchbox_5','homework_later','bell_rings','cleaning_duty','indoor_shoes','umbrella_lost','bus_stop_bee'];
 const SC_COLORS=['#7fd1ff','#b6f09c','#ff8cc6','#ffd27a','#c7a6ff','#ff9e7a','#8ef0e0','#f6f28a','#a8c8ff','#ffb3b3'];
 const SC_CHAT=[
  [['kurone pulling today?','わこつ〜','待機してた！','first','1コメ','I brought snacks','宿題終わらせて来た','who else is here before dinner','今北','I was told there would be gacha','my cat walked on my keyboard sorry','おなかすいた','音量ちょうどいい','mic check: VERY loud','stream starting?? already??','配信きたー！','school just ended I RAN here','走って帰ってきた','hi kurone hi chat','こんばんは〜','notification gang','通知から来た','is it gacha day','今日ガチャの日？'],0],
  [['someone sent a super chat','スパチャきた！','誰からだろ','mystery_fan again??','また謎のファンだ','who IS mystery_fan','謎のファン、何者','that tape looks strong','テープ強そう','the box is sealed lol','封印されてる','it’s wrapped like a birthday present','the tape has tape on it','テープの上にテープ','is it addressed to us','宛名なに？','I bet it’s a coupon for one hug','肩たたき券かも','mystery_fan sent one last week too','先週も来てたよね','the box is shaking a little','箱ちょっと揺れてない？'],0],
  [['PEEL IT','はよ剥がして','剥がせ剥がせ','slowly… slowly…','ゆっくりね','rip it off like a bandaid','一気にいけ','my grandma peels faster','テープに負けるな','peel peel peel','I can hear the tape','爪でいけ','use your nails kurone','don’t use your teeth','歯はダメ','peel speedrun any%','剥がしRTA','the tape is winning','テープが勝ってる','ASMR stream when','剥がす音いい','one corner at a time','角からいこう'],0],
  [['what color is that','何色！？','光ってる…','is it glowing or is that my screen','画面拭いた','zooming in with my eyes','目を細めてる','can’t tell yet','まだ分からん…','my brightness is at 100%','明るさ最大にした','I see a color I think','色見えた気がする','was that a sparkle','今キラッとした','my glasses are fogging up','メガネ曇った','I need a closer look','近くで見せて'],.15],
  [['it keeps changing??','色が変わりまくってる','rainbow mode activated','ゲーミングスパチャ','it’s doing the disco thing','チカチカしてる','buffering… my heart','心臓がロード中','the suspense is too much','引っ張りすぎ','this tape has a plot twist','the colors are having a party','色がパーティしてる','my eyes are doing cardio','目が筋トレしてる','it’s like a traffic light','信号機みたい','pick a color please','どれかにして〜'],.3],
  [['chat hold your breath','ドキドキ','心臓に悪い','I forgot to blink','まばたき忘れた','my snack is frozen halfway to my mouth','お菓子持ったまま固まってる','*dramatic music*','ここで広告入ったら泣く','HALFWAY HALFWAY','半分きた！','I’m standing up now','everyone stay calm','みんな落ち着いて','I’m holding my pencil like a sword','鉛筆にぎりしめてる','dad came in and is watching too','お父さんも見に来た','one more inch','あと少し！'],.42]];
 const SC_LOCKED={4:[['IT STOPPED','止まった','and it stops…','決まった'],['purple. gg go next','紫か〜','次いこ次！','purple is a vibe','紫も好きだよ','4★ squad assemble','next pull is the one','まだ慌てる時間じゃない','purple is still cute','紫かわいい','we take those','いただきます','purple gang rise up','4★も大事な仲間']],
  5:[['IT STOPPED','止まった！','WAIT','ちょっと待って'],['GOLD?? GOLD!!','金きた！！','おお〜！','shiny!!','ピカピカ','gold gold gold','金色まぶしい','putting my sunglasses on','that’s a good one','いいの来た','golden hour','ゴールデンタイム','kurone’s face lol','くろねの顔w']],
  6:[['IT STOPPED','止まった！！','WAIT WAIT WAIT','え、え、え'],['ORANGE. 6★. I CAN’T','オレンジ！？','神引き！！','くろね落ち着いて','SCREAMING','叫んでいい？','clip it clip it','切り抜き班たのむ','my mom asked why I yelled','the neighbors heard that','近所に聞こえた','I dropped my rice','ごはん落とした','history was made','歴史が動いた','ORANGE ORANGE ORANGE','手が震えてる']]};
 // After the Super Chat opens, chat reacts to it (about the Super Chat, never the rarity).
 const SC_REACT=['ナイスパ！','mystery_fan W','謎のファンありがとう','that amount lol','その金額は何','草','lol','read it out loud kurone','読み上げて〜','the message 😂','メッセージ草','mystery_fan never misses','謎のファン、毎回いる','respect','who sends that','手紙みたいで好き','framing this super chat','スクショした','I’m telling my friends about this','明日学校で話す',
  'mystery_fan for president','謎のファン、いい人すぎる','that message is so real','わかる','same','それな','LOL the message','メッセージ天才','kurone is reading it with her whole chest','全力で読んでる','mystery_fan stays winning','謎のファン、今日も勝ち','I want that on a t-shirt','Tシャツにしたい','wholesome','ほっこり','chat is so nice today','今日のチャット平和'];
 // The Super Chat's own message: random, funny, nothing to do with the rarity.
 const SC_MSG=['今日のおやつ代です','宿題終わったので投げます','うちの猫からです','給食のプリン代','くろねちゃん、深呼吸して','テスト勉強の息抜きです',
  'ガチャ運おすそわけ','ちゃんと親に許可もらいました','さっきの叫び声で目が覚めました','配信おつかれさまです！','ナイス叫び','次の配信も絶対見ます',
  'これはスパチャではなく、気持ちです','部活帰りに見てます','この金額に深い意味はありません','ピンクのテープ、もったいない','おばあちゃんも見てます',
  'この配信で英語の点数上がりました','剥がすの上手ですね','くろね、手が震えてるよ',
  'お年玉の前借りです','自販機のおつりです','妹が勝手に押しました','弟には内緒で投げます','これで消しゴム買ってください','給食の牛乳一本分です',
  'からあげ一個分の気持ち','晩ごはんがカレーだったので投げます','明日の時間割そろえてから来ました','部活の先輩には内緒です','運動会の練習より緊張してます',
  'お風呂に呼ばれてます。急いで剥がして','隣の部屋の弟が起きました','目覚まし時計より効く叫び','このスパチャは燃えるゴミの日に出してください',
  '宿題は…明日やります','先生には内緒でお願いします','犬がしっぽ振ってます','ハムスターも応援してます','メダカが三回まわりました',
  'ガチャの神様へのお賽銭','剥がす音だけでごはん三杯いける','テープ職人の朝は早い','今の手つき、プロのそれ','指、つってない？',
  '心拍数がスパチャしました','テープの気持ちになって考えてください','くろねの叫び、着信音にしたい','ドキドキしすぎてお茶こぼしました',
  '計算ドリルをやるふりして見てます','雨の日の放課後に最高の配信','今日、体育で転んだけど元気です','未来の自分から送ってます',
  'タイピング練習の成果をここに','1分間に120文字打てるようになりました','ホームポジション守ってます','FとJのポッチに感謝',
  'ブラインドタッチで打ってます（見てない）','くろね、Enterキー強く押しすぎ','誤字ってもスパチャは誤字らない','おにぎりの具を決めかねてます',
  '冷蔵庫のプリン、名前書いておきました','このあと歯みがきします','早寝早起きの練習中です（失敗）','ゆっくり剥がす派です','一気に剥がす派です',
  '家族全員でテレビの前に集合しました','おじいちゃんが「いい剥がしっぷり」と言ってます','このスパチャは手作りです','お釣りはいりません',
  // v158.1 more variety, English too (school-friendly)
  'for your snack fund','my homework is done (mostly)','sent from my cat’s paw','this is my allowance for 0.3 seconds','I typed this with one finger','no typos in this super chat, checked twice','please say my name wrong on purpose','greetings from the bus','I can hear the tape from here','peel it like it owes you money (politely)','my dog says hi','sorry, my little brother pressed send','this is a thank-you for the last stream','my pencil broke, worth it','to the tape: you fought well','kurone, drink some water','I practiced typing so I could send this fast','one onigiri’s worth of support','spent my eraser money on this','saving the rest for the next pull',
  '給食のおかわりじゃんけんに勝ちました','席替えで窓際になりました','漢字テスト100点でした','リコーダーの練習をさぼって見てます','上履き洗いました','ランドセルが軽い日です','明日は遠足です','傘を忘れたので濡れて帰りました','消しゴムがいい匂いです','たこ焼き一個分の応援','今日は早く寝ます（たぶん）','犬の散歩中に見てます','うちのインコがくろねって言いました','三者面談がんばります','夏休みの宿題、まだ…','お母さんにお手伝いしてから投げてます','朝ごはん食べてきました','歯医者帰りです','今日の運勢：大吉','くじ運ぜんぶあげます'];
 // v158.1 now and then the Super Chat comes from one of mystery_fan's "other accounts"
 const SC_SENDERS=['mystery_fan_2','mystery_fan (mom)','not_mystery_fan','mystery_fan_jr','definitely_not_mystery_fan','mystery_fan (on the bus)','mystery_fan’s cat'];
 const pick=a=>a[Math.floor(Math.random()*a.length)];
 const shuffled=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;};
 function intro(){
  clearTimers();setStage('intro');
  const best=Math.max(...session.operators.map(o=>o.rarity)),n=session.count;
  session.peel={p:0,best,locked:false,opened:false,drag:false,tick:0,amount:scAmount(),msg:pick(SC_MSG),sender:Math.random()<.15?pick(SC_SENDERS):'mystery_fan',
   names:shuffled(SC_NAMES),colors:shuffled(SC_COLORS),react:shuffled(SC_REACT).slice(0,3)};
  {const pe=session.peel,who=k=>[pe.names[k],pe.colors[k%pe.colors.length]];
   pe.chat=SC_CHAT.map(([o,at],k)=>[...who(k),pick(o),at]);
   pe.after=SC_LOCKED[best].map((o,k)=>[...who(6+k),pick(o)]);
   pe.react=pe.react.map((t,k)=>[...who(8+k),t]);}
  view().innerHTML=`
   <section class="rv-sc is-scanning" style="--p:0;--rev:0;--beat:.95s">
    <i class="rv-sc-rays" aria-hidden="true"></i><i class="rv-sc-flash" aria-hidden="true"></i>
    <div class="rv-sc-hud" aria-hidden="true"><span class="rv-sc-live">LIVE</span><img src="assets/profile-icons/kurone.webp" alt=""><b>kurone_ch</b><em><svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><span class="rv-sc-viewers">0</span></em></div>
    <aside class="rv-sc-chat" aria-hidden="true"><b>LIVE CHAT</b><ol></ol></aside>
    <div class="rv-sc-stage">
     <div class="rv-sc-card">
      <i class="rv-sc-scan" aria-hidden="true"></i>
      <div class="rv-sc-face">
       <header class="rv-sc-head"><img src="assets/profile-icons/kurone.webp" alt=""><span><strong>${esc(session.peel.sender)}</strong><em class="rv-sc-amt">¥ ?????</em></span><small class="rv-sc-tag">SUPER CHAT</small></header>
       <div class="rv-sc-body">
        <i class="rv-sc-noise" aria-hidden="true"></i>
        <strong class="rv-sc-title">SEALED</strong>
        <span class="rv-sc-sub">${n} operator${n===1?'':'s'} inside</span>
        <div class="rv-sc-tape">
         <i class="rv-sc-strip" aria-hidden="true"></i><i class="rv-sc-mid" aria-hidden="true"></i>
         <button type="button" class="rv-sc-peel" aria-label="Peel the tape: drag right, or hold the right arrow">PEEL <span aria-hidden="true">→</span></button>
         <i class="rv-sc-arrow" aria-hidden="true"><svg viewBox="0 0 96 48"><path d="M6 24h66M54 8l20 16-20 16"/></svg></i>
        </div>
       </div>
      </div>
     </div>
     <p class="rv-sc-msg" aria-hidden="true"><b>${esc(session.peel.sender)}</b> <em></em><span></span></p>
    </div>
    <img class="rv-sc-react" src="assets/stickers/kurone-reveal-${best}.webp?v=2" alt="" draggable="false">
    <i class="rv-sc-boot" aria-hidden="true"></i>
   </section>`;
  live(`A sealed Super Chat with ${n} operator${n===1?'':'s'}. Drag the tape, or hold the right arrow, to peel it.`);
  // v148.92e no title wipe: black screen → stream goes live → the Super Chat pops in (CSS timeline)
  session.ready=preload();
  const tape=view().querySelector('.rv-sc-tape');
  const at=e=>{const r=tape.getBoundingClientRect();return (e.clientX-r.left-30)/Math.max(1,r.width-80);};
  tape.addEventListener('pointerdown',e=>{if(!session?.peel||session.peel.opened)return;e.preventDefault();tape.setPointerCapture?.(e.pointerId);session.peel.drag=true;peelTo(at(e));});
  tape.addEventListener('pointermove',e=>{if(session?.peel?.drag)peelTo(at(e));});
  const letGo=()=>{const pe=session?.peel;if(!pe||pe.opened||!pe.drag)return;pe.drag=false;peelTo(0,true);};
  tape.addEventListener('pointerup',letGo);tape.addEventListener('pointercancel',letGo);
  let viewers=0;
  const tick=()=>{const pe=session?.peel;if(!pe||session.stage!=='intro')return;if(!pe.opened&&!pe.locked&&pe.p>.03){pe.tick++;const a=view()?.querySelector('.rv-sc-amt');if(a)a.textContent=scramble(pe.tick);}
   if(pe.opened)peelPaint(); // the chat reacts to the Super Chat while it is held open
   viewers+=Math.floor(Math.random()*(viewers<200?18:6));const v=view()?.querySelector('.rv-sc-viewers');if(v)v.textContent=viewers.toLocaleString('en-US');later(tick,90,{always:true});};
  later(tick,90,{always:true});
  peelPaint();
  view().querySelector('.rv-sc-peel')?.focus({preventScroll:true});
 }
 function scramble(k){let d='';const len=3+((k*7)%3);for(let i=0;i<len;i++)d+=((k*(i+3)*13+i*7)%10);return '¥'+Number(d).toLocaleString('en-US');}
 function peelTo(p,snap=false){
  const pe=session?.peel;if(!pe||pe.opened)return;
  pe.p=Math.max(0,Math.min(1,Number(p)||0));
  if(!pe.locked&&pe.p>=SC.lock)peelLock();
  if(pe.p>=SC.open){peelOpen();return;}
  view()?.querySelector('.rv-sc')?.classList.toggle('is-snapping',!!snap);
  peelPaint();
 }
 function peelLock(){
  const pe=session.peel,t=tiers[pe.best],el=view()?.querySelector('.rv-sc');pe.locked=true;
  if(!el)return;
  el.classList.remove('is-scanning');el.classList.add('is-locked',`r${pe.best}`);el.setAttribute('style',el.getAttribute('style')+';'+vars(pe.best));
  el.querySelector('.rv-sc-amt').textContent='¥ ?,???';el.querySelector('.rv-sc-tag').textContent='SIGNAL LOCKED';
  el.querySelector('.rv-sc-title').textContent='…!!';el.querySelector('.rv-sc-sub').textContent='';
  const f=el.querySelector('.rv-sc-flash');f.classList.remove('is-on');void f.offsetWidth;f.classList.add('is-on');
  live(`Signal locked: ${t.signal.toLowerCase()}. Keep peeling to open it.`);
 }
 function peelOpen(){
  const pe=session.peel,t=tiers[pe.best],el=view()?.querySelector('.rv-sc');
  if(pe.opened)return;pe.opened=true;pe.openedAt=Date.now();pe.p=1;pe.drag=false;
  if(!pe.locked)peelLock();
  if(el){
   el.classList.add('is-open');el.classList.remove('is-snapping');
   el.querySelector('.rv-sc-amt').textContent=pe.amount;el.querySelector('.rv-sc-tag').textContent='SUPER CHAT';
   el.querySelector('.rv-sc-msg em').textContent=pe.amount;el.querySelector('.rv-sc-msg span').textContent=pe.msg;
   // v148.92b the open card is just light in the rarity color: no words inside
   el.querySelector('.rv-sc-title').textContent='';el.querySelector('.rv-sc-sub').textContent='';
   const f=el.querySelector('.rv-sc-flash');f.classList.remove('is-on');void f.offsetWidth;f.classList.add('is-on');
  }
  peelPaint();
  live(`Opened: ${t.signal.toLowerCase()}.`);
  const ready=session.ready||Promise.resolve();let waited=false,loaded=false;
  const go=()=>{if(waited&&loaded&&session?.stage==='intro')showOperator(0);};
  later(()=>{waited=true;go();},SC.hold,{always:true});ready.then(()=>{loaded=true;go();});
 }
 function peelPaint(){
  const pe=session?.peel,el=view()?.querySelector('.rv-sc');if(!pe||!el)return;
  const rev=pe.locked?Math.max(0,(pe.p-SC.lock)/(1-SC.lock)):0;
  el.style.setProperty('--p',pe.p.toFixed(3));el.style.setProperty('--rev',rev.toFixed(3));
  el.style.setProperty('--beat',Math.max(.32,.95-pe.p*1.3).toFixed(2)+'s');
  el.classList.toggle('is-beating',!pe.locked&&pe.p>.02);
  el.classList.toggle('is-dragging',!!pe.drag);
  if(!pe.locked&&pe.p<=.03)el.querySelector('.rv-sc-amt').textContent='¥ ?????';
  const lines=pe.chat.filter(l=>pe.locked?!l[3]:pe.p>=l[3]).map(l=>[l[0],l[1],l[2]]);
  if(pe.locked)lines.push(...pe.after);
  const ol=el.querySelector('.rv-sc-chat ol');
  // v148.92f once the Super Chat opens, chat reacts to it one line at a time during the look.
  const nr=pe.opened&&pe.openedAt?Math.max(0,Math.min(pe.react.length,Math.floor((Date.now()-pe.openedAt-700)/1100)+1)):0;
  const row=([w,c,txt])=>`<li><b style="color:${c}">${esc(w)}</b> ${esc(txt)}</li>`;
  let html=lines.slice(pe.opened?-(4-Math.min(nr,2)):-6).map(row).join('');
  if(pe.opened)html+=`<li class="is-sc"><b>${esc(pe.sender||'mystery_fan')}</b> <em>${esc(pe.amount)}</em><span>${esc(pe.msg)}</span></li>`;
  if(nr>0)html+=pe.react.slice(0,nr).map(row).join('');
  if(ol&&ol.dataset.html!==html){ol.innerHTML=html;ol.dataset.html=html;}
 }

 // ---- 3: one-by-one reveal (v153: dark stage → stars → white flash → operator card) ----------
 // Seconds. Stars pop one per rarity, then the flash; a tap finishes the entrance instantly.
 const pace={4:{star:.1,white:.15},5:{star:.13,white:.3},6:{star:.16,white:.5}};
 function timing(r){const p=pace[r]||pace[4];const f=.45+r*p.star+.18,wd=.55+p.white,rv=f+.25+wd*.7;return {star:p.star,f,wd,rv,done:rv+.9};}
 const STAR='<svg viewBox="0 0 100 95" aria-hidden="true"><path d="M50 2 62 36 98 36 69 58 80 93 50 72 20 93 31 58 2 36 38 36Z"/></svg>';
 function starRow(r,cls){return `<div class="${cls}" aria-hidden="true">${Array.from({length:r},(_,i)=>`<i class="rk-star rk-a" style="--i:${i}">${STAR}</i>`).join('')}</div>`;}
 function seeded(n,seed){let x=seed;return ()=>{x=(x*9301+49297)%233280;return x/233280;};}
 function bokeh(i,r){
  const rnd=seeded(0,i*97+r*13+7);
  const shafts=Array.from({length:8},(_,k)=>`<i style="--x:${(6+k*12+rnd()*6).toFixed(1)}%;--s:${(1.6+rnd()*1.8).toFixed(2)}s;--d:${(-rnd()*2).toFixed(2)}s"></i>`).join('');
  const cols=['var(--glow)','#ffffffcc','var(--glow)','#ffd2a6'];
  const bits=Array.from({length:22},(_,k)=>{const z=(6+rnd()*14).toFixed(0);return `<i class="${k%3?'':'v'}" style="--x:${(rnd()*100).toFixed(1)}%;--z:${z}px;--c:${cols[k%4]};--o:${(.35+rnd()*.5).toFixed(2)};--r:${(rnd()*30-15).toFixed(0)}deg;--s:${(4+rnd()*5).toFixed(1)}s;--d:${(-rnd()*8).toFixed(1)}s"></i>`;}).join('');
  const hex=Array.from({length:6},(_,k)=>`<i style="--x:${(rnd()*90-5).toFixed(0)}%;--y:${(rnd()*70).toFixed(0)}%;--z:${(14+rnd()*16).toFixed(0)}vh;--d:${(-rnd()*9).toFixed(1)}s"></i>`).join('');
  return {shafts,bits,hex};
 }
 function rewardPanel(op){
  if(op.evolved)return '<div class="rk-item is-new"><span class="rk-gem"><b>'+op.rarity+'★</b></span><div><small>NEW FORM</small><strong>EVOLVED</strong><span>HP '+(op.rarity+4)+'</span></div></div>';
  if(!session.real)return '<div class="rk-item is-preview"><span class="rk-gem"><b>?</b></span><div><small>PREVIEW</small><strong>NO REWARD</strong></div></div>';
  if(!op.duplicate)return '<div class="rk-item is-new"><span class="rk-gem"><b>NEW</b></span><div><small>NEW OPERATOR</small><strong>RECRUITED</strong><span>Added to Collection</span></div></div>';
  const n=Math.max(0,op.shards|0);
  return `<div class="rk-item"><span class="rk-gem"><b>${op.rarity}★</b></span><div><small>DUPLICATE</small><strong>+${n}</strong><span>${op.rarity}★ SHARD${n===1?'':'S'}</span></div></div>`;
 }
 function showOperator(i,{replay=false}={}){
  clearTimers();
  const op=session.operators[i];if(!op){lineup();return;}
  session.index=i;session.replay=replay;session.stepDone=false;setStage(replay?'replay':'reveal');
  const r=op.rarity,t=timing(r),fx=bokeh(i,r);
  const gen=generation;
  const pips=session.count>1&&!replay?`<div class="rv-pips">${session.operators.map((o,k)=>`<i class="${k<i?'done':''} ${k===i?'now':''} r${o.rarity}"></i>`).join('')}</div>`:'';
  const art=safeArt(op.art)?esc(op.art):'';
  view().innerHTML=`
   <section class="rk-op r${r} ${op.duplicate&&session.real?'is-dup':'is-new'}" style="--t-star:${t.star}s;--t-f:${t.f.toFixed(2)}s;--t-wd:${t.wd.toFixed(2)}s;--t-r:${t.rv.toFixed(2)}s">
    <div class="rk-l rk-bg"><div class="rk-l rk-shafts">${fx.shafts}</div><div class="rk-l rk-bits">${fx.bits}</div></div>
    <div class="rk-l rk-dark rk-a">
     <div class="rk-l rk-floor"></div>
     ${art?`<img class="rk-sil rk-a" src="${art}" alt="" decoding="async" draggable="false">`:''}
     ${starRow(r,'rk-stars-a')}
    </div>
    <div class="rk-l rk-show rk-a">
     <div class="rk-l rk-hex">${fx.hex}</div>
     ${art?`<img class="rk-art rk-a" src="${art}" alt="" decoding="async" draggable="false">`:''}
     <div class="rk-l rk-shade"></div>
     <i class="rk-streak rk-a"></i>
     ${starRow(r,'rk-stars-b')}
     <h2 class="rk-name rk-a">${esc(op.name)}</h2>
     <div class="rk-reward rk-a">${rewardPanel(op)}</div>
    </div>
    <div class="rk-l rk-core rk-a"></div>
    <div class="rk-l rk-white rk-a"></div>
    <div class="rv-count">${pad(i+1)}<small>/ ${pad(session.count)}</small></div>
    <div class="rv-hint">${replay?'TAP TO RETURN':'TAP TO CONTINUE'} <span aria-hidden="true">▸</span></div>
    ${pips}
   </section>`;
  // v148.41: one sound per star, fired by that star's own animation (exact sync, also on slow
  // Chromebooks); a whoosh with the white flash. Skipping removes the stars, so no stray sounds.
  {const sec=view().querySelector('.rk-op'),stars=[...(sec?.querySelectorAll('.rk-stars-a .rk-star')||[])];
   sec?.addEventListener('animationstart',e=>{
    if(generation!==gen)return;
    if(e.animationName==='rkStar'){const k=stars.indexOf(e.target);if(k>=0)setTimeout(()=>{if(generation===gen)window.RPG_SFX?.star(k,r,k===stars.length-1);},60);}
    else if(e.animationName==='rkWhite'&&e.target.classList.contains('rk-white'))window.RPG_SFX?.whoosh();
   });}
  if(op.evolved)live(op.name+' evolved to '+r+' stars.');
  else live(`${op.name}, ${r} stars${session.real?(op.duplicate?`, duplicate, +${op.shards} ${r}-star shard${op.shards===1?'':'s'}`:', new recruit'):''}.`);
  const el=view().querySelector('.rk-op');
  if(reducedMotion())el.classList.add('is-instant');
  later(()=>{session.stepDone=true;view()?.querySelector('.rk-op')?.classList.add('is-done');},Math.round(t.done*1000));
 }
 function advance(){
  if(!session)return;
  if(session.stage==='intro'){const pe=session.peel;if(pe?.opened&&Date.now()-pe.openedAt>1500)showOperator(0);return;} // not the release / held key that opened it
  if(session.stage!=='reveal'&&session.stage!=='replay')return;
  const el=view()?.querySelector('.rk-op');
  if(!session.stepDone){session.stepDone=true;el?.classList.add('is-instant','is-done');return;}
  if(session.stage==='replay'){lineup({fromReplay:true});return;}
  if(session.index<session.count-1)showOperator(session.index+1);else lineup();
 }

 // ---- 4: Endfield-style lineup -----------------------------------------------------
 function summary(){
  const c={4:0,5:0,6:0};let fresh=0;for(const o of session.operators){c[o.rarity]++;if(!o.duplicate)fresh++;}
  return [6,5,4].filter(r=>c[r]).map(r=>`<span class="r${r}" style="${vars(r)}">★${r} ×${c[r]}</span>`).join('')+(session.real?`<span class="rv-sum-new">NEW ×${fresh}</span>`:'');
 }
 function lineup({fromReplay=false}={}){
  if(!session||!root)return;
  clearTimers();setStage('lineup');
  if(session.skipLineup&&!fromReplay){close();return;} // v148.38: reveal only (e.g. Battle Pass exclusive)
  const n=session.count;
  view().innerHTML=`
   <section class="rv-lineup ${n===1?'is-single':'is-multi'} ${fromReplay?'from-replay':''}">
    <header class="rv-lu-head">
     <div class="rv-lu-code">RTV-RCT // RESULT REPORT // ${pad(n)}</div>
     <h2>${n===1?'RECRUIT RESULT':'SCOUTING RESULTS'}</h2>
     <div class="rv-lu-meta"><span class="rv-lu-banner">${esc(session.banner)}</span><span class="rv-lu-saved">${session.real?'SAVED TO YOUR COLLECTION':'PREVIEW ONLY · NO REWARDS'}</span></div>
     <div class="rv-lu-sum">${summary()}</div>
    </header>
    <div class="rv-lu-row" style="--n:${n}">
     ${session.operators.map((op,i)=>`
      <button type="button" class="rv-lu-card r${op.rarity} ${op.duplicate&&session.real?'is-dup':'is-new'}" style="${vars(op.rarity)};--i:${i}" data-reveal="view" data-index="${i}" aria-label="${esc(op.name)}, ${op.rarity} stars${session.real?(op.duplicate?`, +${op.shards} shards`:', new'):''}. Replay reveal.">
       <span class="rv-lu-skew">
        <span class="rv-lu-art">${lineupArt(op)}</span>
        <span class="rv-lu-top"></span>
        <span class="rv-lu-info"><span class="rv-lu-no">${pad(i+1)}</span><span class="rv-lu-stars">${'★'.repeat(op.rarity)}</span><b>${esc(op.name)}</b>${rewardTag(op)}</span>
       </span>
      </button>`).join('')}
    </div>
    <footer class="rv-lu-foot">
     <span class="rv-lu-tip">TAP AN OPERATOR TO REPLAY THEIR REVEAL</span>
     <button type="button" class="rv-btn rv-btn-solid" data-reveal="close">BACK TO RECRUITMENT <span aria-hidden="true">▸</span></button>
    </footer>
   </section>`;
  view().querySelectorAll('img.rv-lu-body[data-fallback]').forEach(el=>el.addEventListener('error',()=>{el.src=el.dataset.fallback;el.classList.replace('rv-lu-body','rv-lu-banner-art');},{once:true}));
  live(`Results: ${session.operators.map(o=>`${o.name} ${o.rarity} stars`).join(', ')}.`);
  if(!fromReplay)wipe('light','SCOUTING REPORT','RESULTS COMPILED');
  root.querySelector('.rv-lu-foot [data-reveal="close"]')?.focus({preventScroll:true});
 }

 // ---- Input ------------------------------------------------------------------------
 function keyboard(e){
  if(!root||!session)return;
  if(e.key==='Escape'){e.preventDefault();if(session.stage==='lineup')close();else if(session.stage==='replay')lineup({fromReplay:true});else lineup();return;}
  if(session.stage==='intro'&&session.peel&&!session.peel.opened&&['Enter',' ','ArrowRight','ArrowLeft'].includes(e.key)){
   if(document.activeElement?.closest?.('.rv-top'))return;
   e.preventDefault();peelTo(session.peel.p+(e.key==='ArrowLeft'?-SC.step:SC.step));return;
  }
  if(session.stage==='intro'&&e.repeat)return;
  if((e.key==='Enter'||e.key===' '||e.key==='ArrowRight')&&['intro','reveal','replay'].includes(session.stage)){
   if(document.activeElement?.closest?.('.rv-top'))return; // let the focused header button act
   e.preventDefault();advance();return;
  }
  if(e.key==='Tab'){const nodes=[...root.querySelectorAll('button:not([disabled]):not([hidden])')];if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
 }
 function bind(){
  root.addEventListener('click',e=>{
   const el=e.target.closest('[data-reveal]');
   if(el){if(el.disabled)return;const a=el.dataset.reveal;
    if(a==='skip')lineup();else if(a==='close')close();
    else if(a==='view')showOperator(Number(el.dataset.index)||0,{replay:true});
    return;}
   if(e.target.closest('.rv-intro,.rk-op,.rv-sc.is-open'))advance();
  });
  document.addEventListener('keydown',keyboard);
 }

 // ---- Lifecycle -----------------------------------------------------------------------
 function start(operators,banner,real,options={}){
  close(true);priorFocus=document.activeElement;
  session={count:operators.length,banner:String(banner||'FEATURED').slice(0,60),operators,real,stage:'intro',index:0,stepDone:false,replay:false,lockUntilResults:!!options.lockUntilResults,skipLineup:!!options.skipLineup,onComplete:typeof options.onComplete==='function'?options.onComplete:null,
   onDismiss:typeof options.onDismiss==='function'?options.onDismiss:null};
  root=document.createElement('section');root.id='revealRoot';root.className='reveal-overlay rv';
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',real?'Recruitment results':'Recruitment visual preview');
  document.body.appendChild(root);document.documentElement.classList.add('rv-open');
  render();bind();
  if(options.ember){
   root.classList.add('rv-ember');
   root.setAttribute('aria-label',operators[0].evolved?'Ember evolution':'Ember recruited');
   showOperator(0);
  }else intro();
  // Focus the stage, not SKIP: Enter / Space should advance the reveal, not skip it.
  root.tabIndex=-1;root.focus({preventScroll:true});
 }
 function open(count=1,banner='FEATURED'){const rarities=count===10?demoRarities:[5];start(previewOperators(rarities),banner,false);}
 function openResults(rows,banner='FEATURED',options={}){
  if(!Array.isArray(rows)||![1,10].includes(rows.length))throw Error('Expected one or ten recruitment results.');
  const ops=rows.map(item=>{
   if(![4,5,6].includes(item.rarity)||typeof item.id!=='string'||!/^[a-z][a-z0-9_]{0,39}$/.test(item.id))throw Error('Invalid saved recruitment result.');
   const meta=catalog.find(c=>c.id===item.id&&c.rarity===item.rarity);
   if(!visible(meta||item.id))return {id:'unknown',name:'OPERATOR',rarity:item.rarity,art:null,duplicate:false,shards:0};
   return {id:item.id,rarity:item.rarity,name:meta?.name||item.id.replace(/_/g,' ').toUpperCase(),art:meta?.art||null,duplicate:!!item.duplicate,shards:Number(item.shards)||0};
  });
  start(ops,banner,true,options);
 }
 // Closing plays a short exit wipe over the page; force=true removes immediately.
 function close(force=false){
  if(!session)return;
  if(session.lockUntilResults&&!force&&session.stage!=='lineup'){lineup();return;}
  const callback=session.real&&session.stage==='lineup'&&!force?session.onComplete:null;
  // Unlike lineup rewards, the banner must refresh even after an early close.
  const onDismiss=session.onDismiss;
  clearTimers();document.removeEventListener('keydown',keyboard);
  const old=root;root=null;session=null;document.documentElement.classList.remove('rv-open');
  const removeReveal=()=>{old?.remove();onDismiss?.();};
  if(!old||force||reducedMotion())removeReveal();
  else{old.classList.add('is-leaving');old.inert=true;setTimeout(removeReveal,520);}
  priorFocus?.focus?.({preventScroll:true});priorFocus=null;callback?.();
 }
 // Reuse the operator scene directly. No pull, tape, payout, catalog mutation or results lineup.
 function openEmber(first,last=first,onDismiss){
  if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>6||last<first)throw Error('Invalid Ember form');
  const ops=[];
  for(let rarity=first;rarity<=last;rarity++){
   ops.push({id:'ember',name:'Ember',rarity,art:'assets/recruitment/ember'+rarity+'.webp',evolved:rarity>1,duplicate:false,shards:0});
  }
  start(ops,first===1?'KURONE MAIL':'EVOLUTION',true,{ember:true,skipLineup:true,onDismiss});
 }
 window.RPG_RECRUITMENT_REVEAL={open,openResults,close,configure,setFeatured,openEmber};
})(globalThis.RPG_SCHOOL?.game||{setTimeout:(...a)=>setTimeout(...a),clearTimeout:(...a)=>clearTimeout(...a)});
