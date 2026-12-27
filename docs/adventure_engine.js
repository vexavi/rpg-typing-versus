var __uiBox=e=>e?(window.RPG_UI&&window.RPG_UI.box?window.RPG_UI.box(e):e.getBoundingClientRect()):undefined,__uiW=()=>window.RPG_UI?window.RPG_UI.vw():innerWidth,__uiH=()=>window.RPG_UI?window.RPG_UI.vh():innerHeight; // v148.15 un-zoomed geometry (ui-scale.js)

(() => {
  "use strict";
// Keep gameplay time independent from school and connectivity checks.
const {performance,setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame,cancelAnimationFrame}=window.RPG_SCHOOL?.game||globalThis;

  // Browser-scoped renderer cache; Firebase remains authoritative for online play.
  const ADVENTURE_CONTEXT = window.ADVENTURE_PLAYER || {};
  const ADVENTURE_SCOPE = String(ADVENTURE_CONTEXT.public_id || "guest").replace(/[^A-Z0-9_-]/gi, "").slice(0,32);
  const adventureKey = (k) => `${k}__${ADVENTURE_SCOPE}`;

  const clamp = (v,a,b)=> Math.max(a, Math.min(b,v));
  function escapeHtml(s){
    return String(s)
      .replaceAll("&","&amp;")
      .replaceAll("<","&lt;")
      .replaceAll(">","&gt;")
      .replaceAll('"',"&quot;")
      .replaceAll("'","&#039;");
  }
  async function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

function fitAnswerToRight(wordEl){
    const el=wordEl&&(wordEl.el||wordEl),ans=el?.querySelector('.answer');
    try{fitAnswerOnly(el,ans);}finally{window.RPG_FIT_PROMPT?.(el);} // v158.2 then a too-long Japanese prompt shrinks to fit
  }
  function fitAnswerOnly(el,ans){
    if(!ans||!ans.style||!ans.classList)return;
    // CSS sizes normal answers. Longer phrases get a readable adaptive font,
    // avoiding horizontal squashing or per-frame layout measurements.
    ans.style.removeProperty('font-size');ans.style.removeProperty('transform');ans.classList.remove('answer-wrap');
    if(ans.textContent.length<9)return;
    const available=ans.clientWidth,needed=ans.scrollWidth;
    if(available>0&&needed>available){const size=parseFloat(getComputedStyle(ans).fontSize)||18;ans.style.fontSize=`${Math.max(12,Math.floor(size*available/needed))}px`;if(needed*12/size>available)ans.classList.add('answer-wrap');}
  }

  // ✅ VOCAB SETS BY CLASS YEAR
  // Built-in lists are now fallbacks only.
  // Firebase Vocabulary Manager is authoritative for online play.
  // Group B is one shared list for 1B, 2B and 3B.
  // Built-in vocabulary is for rendering initialization only; it may NEVER authorize a new run.
  // Firebase vocabulary is required before each run.
  const DEFAULT_CLASS_YEAR = "1";
  const LS_KEY_VOCAB_CACHE_PREFIX = "bossTyping_vocabCache_v1_";

  const YEAR_1_WORDS = [

    { prompt:"(...を)勉強する", answer:"study" },
    { prompt:"読む", answer:"read" },
    { prompt:"来る", answer:"come" },
    { prompt:"を持っている", answer:"have" },
    { prompt:"...を教える", answer:"teach" },
    { prompt:"泳ぐ", answer:"swim" },
    { prompt:"知っている", answer:"know" },
    { prompt:"...がわかる", answer:"see" },
    { prompt:"を書く", answer:"write" },
    { prompt:"...をする", answer:"do" },
    { prompt:"行く", answer:"go" },
    { prompt:"(ことば)を話す", answer:"speak" },
    { prompt:"...を得る", answer:"get" },
    { prompt:"大きい", answer:"big" },
    { prompt:"広い", answer:"large" },
    { prompt:"小さい", answer:"small" },
    { prompt:"高い", answer:"high" },
    { prompt:"背の高い", answer:"tall" },
    { prompt:"長い", answer:"long" },
    { prompt:"短い", answer:"short" },
    { prompt:"英語", answer:"English" },
    { prompt:"日本語", answer:"Japanese" },
    { prompt:"晴れた", answer:"sunny" },
    { prompt:"くもった", answer:"cloudy" },
    { prompt:"正しい、右", answer:"right" },
    { prompt:"左(に、へ)", answer:"left" },
    { prompt:"忙しい", answer:"busy" },
    { prompt:"ひまな", answer:"free" },
    { prompt:"よい", answer:"good" },
    { prompt:"すてきな", answer:"nice" },
    { prompt:"おもしろい", answer:"interesting" },
    { prompt:"美しい", answer:"beautiful" },
    { prompt:"遅く", answer:"late" },
    { prompt:"だれ", answer:"who" },
    { prompt:"何", answer:"what" },
    { prompt:"いつ", answer:"when" },
    { prompt:"どこ", answer:"where" },
    { prompt:"なぜ", answer:"why" },
    { prompt:"どちら", answer:"which" },
    { prompt:"だれの", answer:"whose" },
    { prompt:"どうやって", answer:"how" },
    { prompt:"すぐに", answer:"soon" },
    { prompt:"すべて", answer:"all" },
    { prompt:"ここで[に]", answer:"here" },
    { prompt:"そこに[で、へ]", answer:"there" },
    { prompt:"家へ", answer:"home" },
    { prompt:"速く", answer:"fast" },
    { prompt:"お願いします", answer:"please" },
    { prompt:"上手に", answer:"well" },
    { prompt:"確信している", answer:"sure" },
  ];

  const YEAR_2_WORDS = [
    // Add 2nd-year vocab here, for example:
    // { prompt:"例文", answer:"example" },
  ];

  const YEAR_3_WORDS = [
    // Add 3rd-year vocab here, for example:
    // { prompt:"卒業", answer:"graduation" },
  ];

  let assignedVocabPool = null;
  let assignedVocabGrade = null;
  let assignedVocabRevision = 0;
  let assignedRankGrade = null;
  let vocabLastServerSuccess = !!window.RPG_VERIFIED_VOCAB_SYNC_AT;
  let vocabLastError = '';
  let vocabServerRejected = false;
  // v86.8: fetched-and-verified vocabulary, scoped to the signed-in Adventure Card.
  // Built-in words and legacy unscoped caches are NOT trusted for a playable run.
  const OFFLINE_VOCAB_KEY = adventureKey('bossTyping_verifiedVocab_v3');
  const VOCAB_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
  let vocabRefreshedAt = Number(window.RPG_VERIFIED_VOCAB_SYNC_AT)||0;
  let vocabRefreshInFlight = null;
  let vocabRefreshMode = null;
  let verifiedSessionVocab = null;
  let mintRaw=null, mintChoice=null, mintRun=null;
  const mintRecall=()=>mintRun?.difficulty==='super';
  function mintMiss(w){
    if(mintRecall()&&w?.prompt&&w.answer)mintRun.misses.set(window.RPG_MINT.key(w.prompt),{prompt:w.prompt,answer:w.answer});
  }
  function mintReview(){
    if(!mintRecall())return;
    return window.RPG_MINT.review(mintRun.misses);
  }
  function mintRate(){return !mintRun?1:mintRecall()?0.65:2;}
  function mintFall(){return mintRun?.difficulty==='hard'?2:1;}

  let vocabRefreshedForMode = window.RPG_VERIFIED_VOCAB_SYNC_AT?'normal':null;
  let runLocalOnly = false; // Never save cloud progress, unlocks, coins or rankings from cached runs.
  let offlineBadge = null;
  function unverifiedRun(){return runLocalOnly||!ADVENTURE_CONTEXT.online||Boolean(window.RPG_V66_DISCONNECTED)||!navigator.onLine;}
  function verifiedCache(){
    try{
      const data=verifiedSessionVocab||JSON.parse(localStorage.getItem(OFFLINE_VOCAB_KEY)||'null');
      if(!data || data.v!==3 || data.publicId!==ADVENTURE_SCOPE ||
        !['1','2','3','b','t'].includes(data.pool) ||
        !/^([123]b?|t)$/.test(String(data.rankGrade||'')) ||
        !['1','2','3'].includes(String(data.grade||'')) ||
        (data.pool==='b')!==String(data.rankGrade).endsWith('b') ||
        (data.pool==='t')!==(String(data.rankGrade)==='t') || // v158.5 teacher account (先生): all grades combined
        (String(data.rankGrade)!=='t'&&String(data.rankGrade)[0]!==String(data.grade)) ||
        !Number.isInteger(data.revision) || data.revision<1 ||
        !Number.isFinite(data.updatedAt) || data.updatedAt>Date.now()+60_000 ||
        !Array.isArray(data.words) || data.words.length>1000)return null;
      const words=uniqueWordsByAnswer(data.words);
      if(words.length!==data.words.length)return null;
      return {...data,words};
    }catch(_){return null;}
  }
  function cacheVerifiedVocab(data,words){
    try{
      if(!ADVENTURE_SCOPE || ADVENTURE_SCOPE==='guest')return;
      verifiedSessionVocab={v:3,publicId:ADVENTURE_SCOPE,pool:data.pool,grade:data.grade,rankGrade:data.rank_grade,
        revision:Number(data.revision),updatedAt:Date.now(),words,pairs:mintRaw};
      localStorage.setItem(OFFLINE_VOCAB_KEY,JSON.stringify(verifiedSessionVocab));
    }catch(_){/* Cache may be unavailable on restricted devices. */}
  }
  function restoreVerifiedVocab(){
    const cached=verifiedCache();
    if(!cached)return false;
    assignedVocabPool=cached.pool;
    assignedVocabGrade=cached.grade;
    assignedRankGrade=cached.rankGrade;
    assignedVocabRevision=cached.revision;
    activeClassYear=cleanClassYear(cached.grade);
    WORDS=cached.words;mintRaw=cached.pairs||cached.words;
    vocabSourceLabel='saved vocabulary';
    applyWordsToStageLists();
    if(currentMode==='story'&&storyBattleStage)storyBattleStage.words=WORDS;
    return true;
  }
  function updateOfflineBadge(){
    if(!offlineBadge){
      offlineBadge=document.createElement('div');
      offlineBadge.id='offlineRunBadge';
      offlineBadge.setAttribute('role','status');
      offlineBadge.textContent='CACHED VOCAB · UNRANKED · NOT SAVED';
      offlineBadge.style.cssText='position:fixed;z-index:6000;top:5px;left:50%;transform:translateX(-50%);max-width:calc(94 * var(--vw, 1vw));padding:6px 12px;background:#fff4b3;color:#171717;border:3px solid #ffe100;font:800 12px/1.3 system-ui;text-align:center;pointer-events:none;box-shadow:0 2px 12px #0007';
      document.body.appendChild(offlineBadge);
    }
    offlineBadge.hidden=!runLocalOnly;
  }
  function setLocalOnlyRun(value){
    runLocalOnly=Boolean(value);
    if(runLocalOnly){
      try{saveClock.clear(soloSyncTimer);clearTimeout(profileCloudSaveTimer);}catch(_){}
    }
    updateOfflineBadge();
    if(!runLocalOnly&&progressPending&&!unverifiedRun())queueAdventureSync();
  }
  let activeClassYear = DEFAULT_CLASS_YEAR;
  let vocabSourceLabel = "fallback";
  let WORDS = getWordsForClassYear(activeClassYear);

  function cleanClassYear(value){
    const raw = String(value ?? "").trim().toLowerCase();
    if(raw === "1" || raw === "1st" || raw === "year1" || raw === "year_1" || raw === "first") return "1";
    if(raw === "2" || raw === "2nd" || raw === "year2" || raw === "year_2" || raw === "second") return "2";
    if(raw === "3" || raw === "3rd" || raw === "year3" || raw === "year_3" || raw === "third") return "3";
    return DEFAULT_CLASS_YEAR;
  }

  function getClassYearLabel(value){
    const y = cleanClassYear(value);
    if(assignedRankGrade === 't')return '先生'; // v158.5 teacher account
    if(assignedRankGrade === y+'b')return y.toUpperCase()+'B';
    if(y === "1") return "1st Year";
    if(y === "2") return "2nd Year";
    if(y === "3") return "3rd Year";
    return "1st Year";
  }

  function cleanVocabWord(w){
    if(!w || typeof w !== "object") return null;
    const prompt = String(w.prompt ?? w.japanese ?? w.jp ?? "").trim();
    const answer = String(w.answer ?? w.english ?? w.en ?? "").trim();
    if(!prompt || !answer) return null;
    return { prompt, answer };
  }

  function uniqueWordsByAnswer(list){
    const seen = new Set();
    const out = [];
    for(const raw of Array.isArray(list) ? list : []){
      const w = cleanVocabWord(raw);
      if(!w) continue;
      const key = String(w.answer || "").trim().toLowerCase();
      if(!key || seen.has(key)) continue;
      seen.add(key);
      out.push(w);
    }
    return out;
  }

  function getFallbackWordsForClassYear(value){
    const y = cleanClassYear(value);
    if(y === "3") return uniqueWordsByAnswer([...YEAR_1_WORDS, ...YEAR_2_WORDS, ...YEAR_3_WORDS]);
    if(y === "2") return uniqueWordsByAnswer([...YEAR_1_WORDS, ...YEAR_2_WORDS]);
    return uniqueWordsByAnswer(YEAR_1_WORDS);
  }

  function getVocabCacheKey(value){
    return LS_KEY_VOCAB_CACHE_PREFIX + (value === 'b' ? 'b' : cleanClassYear(value));
  }

  function loadCachedWordsForClassYear(value){
    try{
      const raw = localStorage.getItem(getVocabCacheKey(value));
      if(!raw) return [];
      const data = JSON.parse(raw);
      const words = uniqueWordsByAnswer(data && data.words);
      return words.length ? words : [];
    }catch(_){
      return [];
    }
  }

  function getWordsForClassYear(value){
    const verified=verifiedCache();
    // Never substitute a previous student's or different class's word list.
    if(verified && (assignedVocabPool===verified.pool ||
       (!assignedVocabPool && verified.pool!=='b' && cleanClassYear(value)===verified.grade))){
      vocabSourceLabel='verified cache';
      return verified.words;
    }
    const cached = loadCachedWordsForClassYear(value);
    if(cached.length){
      vocabSourceLabel = "cache";
      return cached;
    }
    vocabSourceLabel = "fallback";
    return getFallbackWordsForClassYear(value);
  }

  function applyWordsToStageLists(){
    try{
      const groups = [
        (typeof STAGES_NORMAL !== "undefined" ? STAGES_NORMAL : null),
        (typeof STAGES_PRACTICE !== "undefined" ? STAGES_PRACTICE : null),
        (typeof STAGES_CHALLENGE !== "undefined" ? STAGES_CHALLENGE : null),
      ];
      for(const group of groups){
        if(!Array.isArray(group)) continue;
        for(const st of group){ if(st) st.words = WORDS; }
      }
    }catch(_){/* stage arrays may not exist yet during early startup */}
  }

  function applyClassYearToVocab(value, sourceWords=null, sourceLabel=""){
    activeClassYear = cleanClassYear(value);
    const cleanSourceWords = uniqueWordsByAnswer(sourceWords);
    if(cleanSourceWords.length){
      WORDS = cleanSourceWords;
      vocabSourceLabel = sourceLabel || "sheets";
    }else{
      WORDS = getWordsForClassYear(assignedVocabGrade===activeClassYear && assignedVocabPool ? assignedVocabPool : activeClassYear);
    }
    applyWordsToStageLists();
    return activeClassYear;
  }

  async function refreshVocabFromServer(mode='normal', options={}){
    if(!ADVENTURE_CONTEXT.card_code || !ADVENTURE_CONTEXT.online || window.RPG_V66_DISCONNECTED || !navigator.onLine){
      vocabLastServerSuccess=false;return false;
    }
    // Never replace a word pool under a playing battle.
    if(typeof gameState!=='undefined'&&gameState==='playing')return false;
    if(vocabRefreshInFlight){
      if(vocabRefreshMode===mode)return vocabRefreshInFlight;
      await vocabRefreshInFlight; // Different pool; never reuse its response.
    }
    vocabRefreshMode=mode;
    vocabRefreshInFlight=(async()=>{
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),11000);
      try{
        const response=await fetch('/api/vocab/load',{
          method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({card_code:ADVENTURE_CONTEXT.card_code,mode:mode==='shared'?'shared':'normal',fresh:options.fresh===true}),
          signal:controller.signal
        });
        const data=await response.json();
        if(!response.ok||!data.ok)throw Error(data.error||'Vocabulary unavailable.');
        vocabLastError='';vocabServerRejected=false;
        const nextWords=uniqueWordsByAnswer(data.words);
        // An empty active list is authoritative: never resurrect removed teacher words.
        if(mode==='shared'){
          SHARED_WORDS=nextWords;SHARED_STAGE[0].words=SHARED_WORDS;
          SHARED_RULESET=data.ruleset;resetSharedBuckets();
        }else{
          assignedVocabPool=data.pool;
          assignedVocabGrade=data.grade;
          assignedVocabRevision=data.revision;
          assignedRankGrade=data.rank_grade;
          activeClassYear=cleanClassYear(data.grade);
          WORDS=nextWords;mintRaw=data.pairs||data.words;
          vocabSourceLabel='Firebase';
          cacheVerifiedVocab(data,nextWords);
          applyWordsToStageLists();
          if(profile&&profile.classYear!==activeClassYear){profile.classYear=activeClassYear;saveProfile(profile);}
        }
        vocabRefreshedAt=Date.now();vocabRefreshedForMode=mode==='shared'?'shared':'normal';vocabLastServerSuccess=true;
        return true;
      }catch(e){
        console.warn('Classroom vocabulary not loaded:',e);
        const message=String(e?.message||e).slice(0,230);
        vocabLastError=e?.name==='AbortError'?'Vocabulary download timed out. Try again when connected.':message;
        // Missing assignment, revoked cards, and missing pools must not bypass teacher controls.
        vocabServerRejected=/assign your class|not registered|disabled|expired|card.*missing|card.*match|session|vocabulary pool not installed|Firebase setup incomplete|missing or insufficient permissions/i.test(message);
        vocabLastServerSuccess=false;
        return false;
      }finally{clearTimeout(timer);}
    })();
    try{return await vocabRefreshInFlight;}
    finally{vocabRefreshInFlight=null;vocabRefreshMode=null;}
  }

  async function refreshVocabFromCloud(value, options={}){
    // Server is the primary source. Google Sheets does not silently overwrite
    // teacher-managed word lists; CSV import is available in Vocabulary Manager.
    return refreshVocabFromServer('normal',options);
  }

  // ---- Google Sheets StageConfig cache ----
  // StageConfig lets you edit difficulty in Google Sheets without editing this HTML.
  // The game uses cached settings immediately and refreshes from Sheets in the background.
  // Updated values are applied at the next stage/mode start, not mid-battle.
  const LS_KEY_STAGE_CONFIG_CACHE = "bossTyping_stageConfigCache_v1";
  const STAGE_CONFIG_FIELDS = ["bossMaxHp", "hitDamage", "spawnEveryMs", "fallSpeedPxPerSec"];
  let stageConfigSourceLabel = "built-in";

  function cleanStageConfigMode(value){
    const raw = String(value || "").trim().toLowerCase();
    if(raw === "ex" || raw === "extra" || raw === "extra mode") return null;
    if(raw === "practice" || raw === "practice mode") return "practice";
    if(raw === "challenge" || raw === "challenge mode") return "challenge";
    return "normal";
  }

  function cleanStageConfigRow(raw){
    if(!raw || typeof raw !== "object") return null;
    const mode = cleanStageConfigMode(raw.mode || raw.gameMode || raw.stageMode);
    const stage = Math.trunc(Number(raw.stage || raw.stageNumber || raw.stageIndex || 0));
    if(!mode || !stage || stage < 1 || stage > 50) return null;

    const out = { mode, stage };
    for(const key of STAGE_CONFIG_FIELDS){
      const n = Number(raw[key]);
      if(Number.isFinite(n) && n > 0) out[key] = Math.round(n);
    }
    return Object.keys(out).length > 2 ? out : null;
  }

  function uniqueStageConfigs(list){
    const map = new Map();
    for(const raw of Array.isArray(list) ? list : []){
      const cfg = cleanStageConfigRow(raw);
      if(!cfg) continue;
      map.set(`${cfg.mode}:${cfg.stage}`, cfg);
    }
    return [...map.values()];
  }

  function saveCachedStageConfig(configs){
    try{
      const cleanConfigs = uniqueStageConfigs(configs);
      localStorage.setItem(LS_KEY_STAGE_CONFIG_CACHE, JSON.stringify({
        v: 1,
        configs: cleanConfigs,
        updatedAt: Date.now()
      }));
      return true;
    }catch(_){
      return false;
    }
  }

  function loadCachedStageConfig(){
    try{
      const raw = localStorage.getItem(LS_KEY_STAGE_CONFIG_CACHE);
      if(!raw) return [];
      const data = JSON.parse(raw);
      return uniqueStageConfigs(data && data.configs);
    }catch(_){
      return [];
    }
  }

  function stageGroupsForConfig(){
    return {
      normal: (typeof STAGES_NORMAL !== "undefined" ? STAGES_NORMAL : []),
      practice: (typeof STAGES_PRACTICE !== "undefined" ? STAGES_PRACTICE : []),
      challenge: (typeof STAGES_CHALLENGE !== "undefined" ? STAGES_CHALLENGE : [])
    };
  }

  function rememberStageBaseConfigs(){
    const groups = stageGroupsForConfig();
    Object.keys(groups).forEach(mode => {
      const arr = groups[mode];
      if(!Array.isArray(arr)) return;
      arr.forEach(stage => {
        if(!stage || stage.__baseStageConfig) return;
        Object.defineProperty(stage, "__baseStageConfig", {
          value: {
            bossMaxHp: stage.bossMaxHp,
            hitDamage: stage.hitDamage,
            spawnEveryMs: stage.spawnEveryMs,
            fallSpeedPxPerSec: stage.fallSpeedPxPerSec
          },
          enumerable: false,
          configurable: true
        });
      });
    });
  }

  function resetStagesToBaseConfigs(){
    const groups = stageGroupsForConfig();
    Object.keys(groups).forEach(mode => {
      const arr = groups[mode];
      if(!Array.isArray(arr)) return;
      arr.forEach(stage => {
        if(stage && stage.__baseStageConfig) Object.assign(stage, stage.__baseStageConfig);
      });
    });
  }

  function applyStageConfigsToStageLists(configs, sourceLabel="cache"){
    rememberStageBaseConfigs();
    resetStagesToBaseConfigs();

    const cleanConfigs = uniqueStageConfigs(configs);
    if(!cleanConfigs.length){
      stageConfigSourceLabel = "built-in";
      return 0;
    }

    const groups = stageGroupsForConfig();
    let applied = 0;
    for(const cfg of cleanConfigs){
      const arr = groups[cfg.mode];
      if(!Array.isArray(arr)) continue;
      const stage = arr[cfg.stage - 1];
      if(!stage) continue;
      for(const key of STAGE_CONFIG_FIELDS){
        if(Number.isFinite(Number(cfg[key])) && Number(cfg[key]) > 0){
          stage[key] = Math.round(Number(cfg[key]));
        }
      }
      applied++;
    }
    stageConfigSourceLabel = applied ? sourceLabel : "built-in";
    return applied;
  }

  function applyCachedStageConfigToStageLists(){
    return applyStageConfigsToStageLists(loadCachedStageConfig(), "cache");
  }

  async function refreshStageConfigFromCloud(options={}){
    const quiet = !!(options && options.quiet);
    try{
      if(typeof cloudSyncEnabled !== "function" || !cloudSyncEnabled()) return false;
      const url = String(PROFILE_CLOUD_WEB_APP_URL || "").trim();
      const qs = new URLSearchParams();
      qs.set("action", "stageConfig");
      const res = await fetch(`${url}?${qs.toString()}`, { method:"GET", cache:"no-store" });
      const text = await res.text();
      let json = null;
      try{ json = JSON.parse(text); }catch(_){ throw new Error("StageConfig returned a non-JSON response."); }
      if(!json.ok) throw new Error(json.error || "Could not load StageConfig from Google Sheets.");

      const configs = uniqueStageConfigs(json.configs || []);
      saveCachedStageConfig(configs);

      // Safe rule: do not mutate the active battle's current stage in the middle of gameplay.
      // Cached settings will be applied by startStage() before the next stage begins.
      let stageConfigIsPlaying = false;
      try{ stageConfigIsPlaying = (gameState === "playing"); }catch(_){ stageConfigIsPlaying = false; }
      if(!stageConfigIsPlaying) applyStageConfigsToStageLists(configs, "Google Sheets");

      if(!quiet && typeof setCloudStatus === "function"){
        setCloudStatus(configs.length
          ? `Stage settings loaded from Google Sheets (${configs.length} rows). They apply from the next stage start.`
          : "No active StageConfig rows found. Using built-in stage settings.");
      }
      return true;
    }catch(err){
      console.warn("StageConfig refresh failed:", err);
      if(!quiet && typeof setCloudStatus === "function") setCloudStatus("Could not refresh StageConfig. Using cached/built-in settings.", true);
      return false;
    }
  }

  const AUDIO = {
    victoryBgm: "",
    deathBgm: "",
    bossHitSfx: "assets/boss_hit.m4a",
    playerHitSfx: "assets/player_hit.m4a",
    dialogueBgm: "",
  };

  let STAGES = [
    {
      stageName: "Stage 1",
      bossName: "Sporemaw",
      bossDialogue: "Grrraaah! You stepped on my garden!",
      midFightDialogue: "My spores... are everywhere!",
      bossMaxHp: 22,
      hitDamage: 1,
      spawnEveryMs: 2950,
      fallSpeedPxPerSec: 41,
      bgFile: "assets/bosses/sporemaw-bg.webp",
      bossFile: "assets/bosses/sporemaw.webp",
      dialogueBgmFile: "",
      playBgmFile: "",
      playBgmLoop: true,
      words: WORDS
    },
    {
      stageName: "Stage 2",
      bossName: "Carapax",
      bossDialogue: "Click-clack. My shell is too hard for you.",
      midFightDialogue: "Crack...? Impossible!",
      bossMaxHp: 25,
      hitDamage: 1,
      spawnEveryMs: 2850,
      fallSpeedPxPerSec: 44,
      bgFile: "assets/bosses/carapax-bg.webp",
      bossFile: "assets/bosses/carapax.webp",
      dialogueBgmFile: "",
      playBgmFile: "",
      playBgmLoop: true,
      words: WORDS
    },
    {
      stageName: "Stage 3",
      bossName: "Ourox",
      bossDialogue: "Hssss... I will coil around you.",
      midFightDialogue: "You are faster than I thought...",
      bossMaxHp: 30,
      hitDamage: 1,
      spawnEveryMs: 2750,
      fallSpeedPxPerSec: 49,
      bgFile: "assets/bosses/ourox-bg.webp",
      bossFile: "assets/bosses/ourox.webp",
      dialogueBgmFile: "",
      playBgmFile: "",
      playBgmLoop: true,
      words: WORDS
    },
    {
      stageName: "Stage 4",
      bossName: "Sirocco",
      bossDialogue: "The desert wind has found you.",
      midFightDialogue: "The storm only grows stronger!",
      bossMaxHp: 34,
      hitDamage: 1,
      spawnEveryMs: 2850,
      fallSpeedPxPerSec: 51,
      bgFile: "assets/bosses/sirocco-bg.webp",
      bossFile: "assets/bosses/sirocco.webp",
      dialogueBgmFile: "",
      playBgmFile: "",
      playBgmLoop: true,
      words: WORDS
    },
    {
      stageName: "Stage 5",
      bossName: "Amethyst",
      bossDialogue: "My crystals never break.",
      midFightDialogue: "Cracks... in my crystal?!",
      bossMaxHp: 28,
      hitDamage: 1,
      spawnEveryMs: 2550,
      fallSpeedPxPerSec: 58,
      bgFile: "assets/bosses/amethyst-bg.webp",
      bossFile: "assets/bosses/amethyst.webp",
      dialogueBgmFile: "",
      playBgmFile: "",
      playBgmLoop: true,
      words: WORDS
    }
  ];
// ---- Mode select (Normal) ----
const LS_KEY_NORMAL_CLEARED = adventureKey("bossTyping_normalCleared_v1");
function loadNormalCleared(){
  try{ return localStorage.getItem(LS_KEY_NORMAL_CLEARED) === "1"; }catch(_){ return false; }
}
// v148.103 Normal Mode Stage 1 cleared at least once (unlocks the operator pass log-in reward).
const LS_KEY_NORMAL_STAGE1 = adventureKey("bossTyping_normalStage1_v1");
function loadNormalStage1(){
  try{ return localStorage.getItem(LS_KEY_NORMAL_STAGE1) === "1" || loadNormalCleared(); }catch(_){ return false; }
}
function saveNormalStage1(){
  if(unverifiedRun()||loadNormalStage1())return;
  try{ localStorage.setItem(LS_KEY_NORMAL_STAGE1, "1"); queueAdventureSync(); }catch(_){}
}
function saveNormalCleared(){
  if(unverifiedRun())return;
  try{ localStorage.setItem(LS_KEY_NORMAL_CLEARED, "1"); queueAdventureSync(); }catch(_){}
}

  // ---- Memory wipe cheat (persistent data reset) ----
function wipeGameMemory(){
  // Remove only this game's stored keys (do not touch other sites' data).
  try{
    const rm = [];
    for(let i=0;i<localStorage.length;i++){
      const k = localStorage.key(i);
      // Only clear progress for the current Player Card, not other students on this Chromebook.
      if(k && k.startsWith("bossTyping_") && k.endsWith("__" + ADVENTURE_SCOPE)) rm.push(k);
    }
    rm.forEach(k => localStorage.removeItem(k));
  }catch(_){/* ignore */}
  try{
    const rm = [];
    for(let i=0;i<sessionStorage.length;i++){
      const k = sessionStorage.key(i);
      // Only clear progress for the current Player Card, not other students on this Chromebook.
      if(k && k.startsWith("bossTyping_") && k.endsWith("__" + ADVENTURE_SCOPE)) rm.push(k);
    }
    rm.forEach(k => sessionStorage.removeItem(k));
  }catch(_){/* ignore */}

  // Reset in-memory mirrors (safe even if not yet initialized).
  try{ normalCleared = false; }catch(_){/* ignore */}
  try{ introIsUnlocked = false; }catch(_){/* ignore */}
  try{ debugMode = false; }catch(_){/* ignore */}
  try{ scoreNormal = 0; }catch(_){/* ignore */}
  try{ hiScoreNormal = 0; }catch(_){/* ignore */}
  try{ continuesUsedThisRun = 0; }catch(_){/* ignore */}
  try{ profile = null; }catch(_){/* ignore */}
  try{ renderProfileHeader(); }catch(_){/* ignore */}
}

// ---- Debug mode (playtesting) ----
const SS_KEY_DEBUG_MODE = "bossTyping_debugMode_v1";
function loadDebugMode(){
  try{ return sessionStorage.getItem(SS_KEY_DEBUG_MODE) === "1"; }catch(_){ return false; }
}
function saveDebugMode(on){
  try{ sessionStorage.setItem(SS_KEY_DEBUG_MODE, on ? "1" : "0"); }catch(_){}
}

// ---- High score (persistent) ----
// Separate best scores for Normal. (Current run score resets on restart.)
const LS_KEY_HISCORE_NORMAL = adventureKey("bossTyping_hiScore_normal_v1");

function loadHighScore(mode){
  try{
    const k = LS_KEY_HISCORE_NORMAL;
    const v = parseInt(localStorage.getItem(k) || "0", 10);
    return Number.isFinite(v) ? Math.max(0, v) : 0;
  }catch(_){ return 0; }
}
function saveHighScore(mode, val){
  if(unverifiedRun())return;
  try{
    const k = LS_KEY_HISCORE_NORMAL;
    const n = Math.max(0, Math.floor(Number(val) || 0));
    localStorage.setItem(k, String(n)); queueAdventureSync();
  }catch(_){ /* ignore */ }
}

const STAGES_NORMAL = STAGES;
// Clean base: disable all Normal / Challenge special gameplay mechanics.
// Stage balance still comes from HTML/Google Sheets StageConfig.
const SPECIAL_STAGE_MECHANICS_ENABLED = false;

// Practice mode: Stage 1 baseline at 85% speed, boss invulnerable, infinite continues.
// Drop-in assets you can add later (same folder as index.html):
// - practice_bg.webp
// - practice_boss.gif (optional: practice_boss2.gif)
// - practice_bgm.m4a
const STAGES_PRACTICE = [
  (() => {
    const base = STAGES_NORMAL[0] || {};
    const baseSpawn = Number(base.spawnEveryMs) || 1500;
    const baseFall  = Number(base.fallSpeedPxPerSec) || 40;
    return {
      ...base,
      stageName: "Practice",
      bossName: "Bullseye Bun",
      bossDialogue: "Let's practice！",
      midFightDialogue: "",
      // 85% fall speed; spawn rate reduced by an additional 50% (interval x2 vs prior practice):
      spawnEveryMs: Math.round((baseSpawn / 0.85) * 2),
      fallSpeedPxPerSec: baseFall * 0.85,

      // Practice-specific behavior flags:
      bossInvulnerable: true,
      infiniteContinues: true,

      // Customizable drop-in assets:
      bgFile: "assets/bosses/practice-bg.webp",
      bossFile: "assets/bosses/practice.webp",
      bossFile2: "",
      playBgmFile: "",
      playBgmLoop: true,

      words: base.words
    };
  })()
];

// Challenge mode: single-stage survival run.
// Drop-in assets you can add later (same folder as index.html):
// - challenge_bg.webp
// - challenge_boss.webp
// - challenge_bgm.m4a
const STAGES_CHALLENGE = [
  (() => {
    const base = STAGES_NORMAL[0] || {};
    return {
      ...base,
      stageName: "Challenge",
      bossName: "Luna & Stella",
      bossDialogue: "Good Luck!",
      midFightDialogue: "",
      bossMaxHp: 999,
      hitDamage: 1,
      spawnEveryMs: 1600,
      fallSpeedPxPerSec: 65,
      bossInvulnerable: true,
      endStageOnBgmEnd: false,
      bgFile: "",
      bossFile: "",
      playBgmFile: "",
      playBgmLoop: true, // v148.53 loops like every other battle (the track used to stop)
      words: base.words
    };
  })()
];

// v65 All Grades: the classroom server supplies the active shared vocabulary.
// This bundled list cannot be used for online competitive runs; Firebase supplies active words.
let SHARED_RULESET = 'v148-shared-r1-endless'; // v148.26 endless (was fixed 120 s)
let SHARED_WORDS = [
 {prompt:'ねこ',answer:'cat'},{prompt:'いぬ',answer:'dog'},{prompt:'本',answer:'book'},
 {prompt:'魚',answer:'fish'},{prompt:'鳥',answer:'bird'},{prompt:'木',answer:'tree'},
 {prompt:'雨',answer:'rain'},{prompt:'泳ぐ',answer:'swim'},{prompt:'歩く',answer:'walk'},
 {prompt:'歌う',answer:'sing'},{prompt:'見る',answer:'look'},{prompt:'食べる',answer:'eat'},
 {prompt:'りんご',answer:'apple'},{prompt:'いす',answer:'chair'},{prompt:'学校',answer:'school'},
 {prompt:'家族',answer:'family'},{prompt:'友だち',answer:'friend'},{prompt:'動物',answer:'animal'},
 {prompt:'読むこと',answer:'reading'},{prompt:'書くこと',answer:'writing'},{prompt:'はなすこと',answer:'talking'},
 {prompt:'晴れた',answer:'sunny'},{prompt:'食べ物',answer:'food'},{prompt:'料理する',answer:'cooking'},
 {prompt:'美しい',answer:'beautiful'},{prompt:'サッカー',answer:'soccer'},
 {prompt:'バスケットボール',answer:'basketball'},{prompt:'おもしろい',answer:'interesting'},
 {prompt:'土曜日',answer:'Saturday'},{prompt:'日曜日',answer:'Sunday'},
 {prompt:'いちご',answer:'strawberry'},{prompt:'チョコレート',answer:'chocolate'},
 {prompt:'自転車',answer:'bicycle'},{prompt:'ふくしゅう',answer:'review'},
 {prompt:'じしょ',answer:'dictionary'},{prompt:'図書館',answer:'library'},
 {prompt:'すばらしい',answer:'wonderful'},{prompt:'しゅくだい',answer:'homework'},
 {prompt:'運動する',answer:'exercise'},{prompt:'きのう',answer:'yesterday'},
 {prompt:'明日',answer:'tomorrow'},{prompt:'先生',answer:'teacher'},
 {prompt:'しつもん',answer:'question'},{prompt:'まちがい',answer:'mistake'},
 {prompt:'かんたんな',answer:'easy'},{prompt:'むずかしい',answer:'difficult'}
];
const SHARED_STAGE = [{
  ...STAGES_NORMAL[0],stageName:'All Grades',bossName:'Ranked Endless',
  bossDialogue:'Ready?',midFightDialogue:'',bossInvulnerable:true,
  bossMaxHp:999,hitDamage:1,spawnEveryMs:1600,fallSpeedPxPerSec:53,
  bgFile:'',bossFile:'assets/bosses/ranked-scarecrow.webp',bossFile2:'',playBgmFile:'',playBgmLoop:true, // v148.32 Kurone scarecrow; v148.53 the Ranked battle music loops (endless runs outlasted the track)
  words:SHARED_WORDS
}];
// Cycle through short/medium/long *answer* lengths equally regardless of grade.
let sharedSpawnCount=0;
const sharedPools=[[],[],[]];
function resetSharedBuckets(){sharedSpawnCount=0;for(let i=0;i<3;i++)sharedPools[i]=[];}
function sharedWordForSpawn(){
  const buckets=[SHARED_WORDS.filter(w=>w.answer.length<=5),SHARED_WORDS.filter(w=>w.answer.length>=6&&w.answer.length<=8),SHARED_WORDS.filter(w=>w.answer.length>=9)];
  const available=[0,1,2].filter(i=>buckets[i].length);
  if(!available.length)return null;
  // v148.26 Endless: longer words become more common as the Level rises.
  let bucketIndex=available[sharedSpawnCount++%available.length];
  const E=window.RPG_ENDLESS;
  if(E&&typeof endlessLevelNow==='function'){
    const wts=E.lengthWeights(endlessLevelNow());let total=0;for(const i of available)total+=wts[i];
    if(total>0){let r=Math.random()*total;for(const i of available){r-=wts[i];if(r<=0){bucketIndex=i;break;}}}
  }
  let pool=sharedPools[bucketIndex];
  if(!pool.length){pool=buckets[bucketIndex].map((_,i)=>i);for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}sharedPools[bucketIndex]=pool;}
  const item=buckets[bucketIndex][pool.pop()];
  return {prompt:item.prompt,answer:item.answer};
}

// Initial vocab assignment. This is updated again after a cloud profile is loaded.
applyClassYearToVocab(activeClassYear);
rememberStageBaseConfigs();
applyCachedStageConfigToStageLists();

let storySelectedStage = null;
let storyBattleStage = null;
let currentMode = "normal"; // normal / practice / challenge / story / shared
// Dev shortcuts are never active in the student-facing game. A teacher can
// explicitly opt in on the laptop at http://localhost:8765/adventure.html?dev=1.
const DEV_CHEATS_ENABLED = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  && new URLSearchParams(location.search).get('dev') === '1';
let debugMode = DEV_CHEATS_ENABLED && loadDebugMode();
let normalCleared = loadNormalCleared();

function setMode(mode){

  currentMode = ["normal","practice","story","shared"].includes(mode) ? mode : "normal"; // retired: challenge
  document.body.classList.toggle('ranked-run',currentMode==='shared'); // v148.27 pink Ranked theme
  document.body.classList.toggle('av-battle',currentMode==='story');
  STAGES = currentMode === "story" ? (storyBattleStage ? [storyBattleStage] : [STAGES_NORMAL[0]])
    : currentMode === "practice" ? STAGES_PRACTICE
    : currentMode === "challenge" ? STAGES_CHALLENGE
    : currentMode === "shared" ? SHARED_STAGE : STAGES_NORMAL;
  applyClassYearToVocab(profile && profile.classYear ? profile.classYear : activeClassYear);
  if(currentMode === "story" && STAGES[0]) STAGES[0].words = WORDS;
  if(currentMode !== "story" && currentMode !== "shared") applyCachedStageConfigToStageLists();
  if(currentMode !== "shared") try{window.RPG_BALANCE?.setActive(currentMode,currentMode==='story'?String(storySelectedStage?.id||'1-1'):String(stageIndex+1),currentMode==='story'?String(storySelectedStage?.id||'1').split('-')[0]:null);}catch(_){}
  document.body.classList.toggle('story-squad-layout',currentMode==='story'&&/^[12]-/.test(String(storySelectedStage?.id||'')));
  updateUI();
}

  const BASE_PLAYER_MAX_HP = 10;
  const CHEAT_SKIP_STAGE5 = "657810";
  const DEBUG_MODE_CODE = "debugmode1";

  const CHEAT_MEMORY_WIPE = "memorywipe1";

  const CHEAT_MONEY = "moneymoneymoney";
  const CHEAT_MONEY_AMOUNT = 100000;
  const MAX_CONTINUES = 3;
  const CONTINUE_HP = 3;
  const CONTINUE_DECISION_SEC = 10;

  const wordLane = document.getElementById("wordLane");
  const overflowBadge = document.getElementById("overflowBadge");

  const bgImg = document.getElementById("bgImg");
  const bgFallback = document.getElementById("bgFallback");

  const bossImg = document.getElementById("bossImg");
  const bossFallback = document.getElementById("bossFallback");
  const bossBubble = document.getElementById("bossBubble");
  const stage5Timer = document.getElementById("stage5Timer");
  const bossMeter = document.getElementById("bossMeter");

  const damageFlash = document.getElementById("damageFlash");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const overlayChoices = document.getElementById("overlayChoices");
  const overlayBox = overlay.querySelector(".overlayBox");
const overlayHint = document.getElementById("overlayHint");
  const countdownText = document.getElementById("countdownText");

  // ---- Profile / Achievements DOM ----
  const playerLabel = document.getElementById("playerLabel");
  const playerIconEl = document.getElementById("playerIcon");
  const playerLevelText = document.getElementById("playerLevelText");
  const playerExpText = document.getElementById("playerExpText");

  const profileOverlay = document.getElementById("profileOverlay");
  const profileTitle = document.getElementById("profileTitle");
  const profileDesc = document.getElementById("profileDesc");
  const profileNameInput = document.getElementById("profileNameInput");
  const profileIconGrid = document.getElementById("profileIconGrid");
  const profileAccountStep = document.getElementById("profileAccountStep");
  const profileIconStep = document.getElementById("profileIconStep");
  const profileNextBtn = document.getElementById("profileNextBtn");
  const profileBackBtn = document.getElementById("profileBackBtn");
  const profileSaveBtn = document.getElementById("profileSaveBtn");
  const profileCancelBtn = document.getElementById("profileCancelBtn");
  const profileHint = document.getElementById("profileHint");

   // classroom version: Username is the cloud key
  const profileCloudPinInput = document.getElementById("profileCloudPinInput");
  
  const profileCloudLoadBtn = document.getElementById("profileCloudLoadBtn");
  const profileCloudSaveBtn = document.getElementById("profileCloudSaveBtn");
  const profileCloudStatus = document.getElementById("profileCloudStatus");

  const profileCoinsValue = document.getElementById("profileCoinsValue");
const achOverlay = document.getElementById("achOverlay");
  
  
  const achCloseBtn = document.getElementById("achCloseBtn");

// ---- Profile / Level / Achievements (local, persistent; wiped by memorywipe1) ----
  const LS_KEY_PROFILE = adventureKey("bossTyping_profile_v1");

  // Put your preset icon PNGs in the same folder as index.html (or change these paths).
  // Example files: icon01.webp, icon02.webp, ...
    const ICON_PRICE = 0;

  // Put your preset icon PNGs in the same folder as index.html (or change these paths).
  // Example files: icon01.webp, icon02.webp, ...
  //  - icon01–03 are unlocked by default
  //  - all other icons cost ICON_PRICE coins (currency uses the same points you earn as score)
  const ICON_MAX = 2; // icon01.webp ... icon14.webp
  const BASE_PROFILE_ICON_PRESETS = Array.from({ length: ICON_MAX }, (_, idx) => {
    const n = idx + 1;
    const short = String(n).padStart(2, "0");
    const id = `icon${short}`;
    const starter = n <= 2; // auto-unlocked
    return { id, file: `${id}.webp`, short, price: starter ? 0 : ICON_PRICE, starter, limitedEvent:false };
  });

  // Limited-event reward icons.
  // Put these .webp files in the same folder as index.html.
  // They stay hidden in the Profile icon list until the student earns them.
  const EVENT_REWARD_ICON_PRESETS = [
    { id:"event_wave_participant", file:"event_wave_participant.webp", short:"EV", price:0, starter:false, limitedEvent:true, hiddenUntilOwned:true, eventId:"wave_event_2026_04", rewardType:"participation" },
    { id:"event_wave_bronze",      file:"event_wave_bronze.webp",      short:"3rd", price:0, starter:false, limitedEvent:true, hiddenUntilOwned:true, eventId:"wave_event_2026_04", rewardType:"third" },
    { id:"event_wave_silver",      file:"event_wave_silver.webp",      short:"2nd", price:0, starter:false, limitedEvent:true, hiddenUntilOwned:true, eventId:"wave_event_2026_04", rewardType:"second" },
    { id:"event_wave_gold",        file:"event_wave_gold.webp",        short:"1st", price:0, starter:false, limitedEvent:true, hiddenUntilOwned:true, eventId:"wave_event_2026_04", rewardType:"first" },
  ];

  const PROFILE_ICON_PRESETS = [
    ...BASE_PROFILE_ICON_PRESETS,
    ...EVENT_REWARD_ICON_PRESETS,
  ];

  // ---- Image loading helper ----
  function setImageSource(imgEl, src, callbacks={}){
    if(!imgEl) return;
    const source = String(src || "");
    imgEl.dataset.sourceSrc = source;

    const onload = typeof callbacks.onload === "function" ? callbacks.onload : null;
    const onerror = typeof callbacks.onerror === "function" ? callbacks.onerror : null;
    const requestToken = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
    imgEl.dataset.loadToken = requestToken;

    imgEl.onload = () => {
      if(imgEl.dataset.loadToken !== requestToken) return;
      if(onload) onload();
    };
    imgEl.onerror = () => {
      if(imgEl.dataset.loadToken !== requestToken) return;
      if(onerror) onerror();
    };

    if(!source){
      imgEl.removeAttribute("src");
      if(onerror) onerror();
      return;
    }

    const asset=window.RPG_MEDIA?.classify(source);
    if(asset && !asset.present){
      imgEl.removeAttribute("src");
      if(onerror)onerror();
      return;
    }
    const url=asset?.url||source;
    if(imgEl.getAttribute('src')!==url) imgEl.src=url;
    else if(imgEl.complete){
      if(imgEl.naturalWidth>0 && onload)onload();
      else if(onerror)onerror();
    }
  }

  // You said you'll add achievements later — these are safe placeholders and also useful defaults.
  // You can freely edit/replace this list.
  const ACHIEVEMENT_DEFS = [
    { id:"normal_clear", title:"Normal Clear", desc:"Normal Mode をクリアする", icon:"N", unlockIcons:["icon05"] },
    { id:"all_achievements", title:"A perfect day", desc:"すべての実績を達成する。", icon:"✔" },
  ];

  // Level curve:
  // - You gain 1 XP per correct word.
  // - To level up from Lv.L -> Lv.(L+1), you need (20 + (L-1)) XP.
  //   Lv1->2:20, Lv2->3:21, Lv3->4:22, ...
  const XP_BASE = 20; // XP needed for Lv1->2

  // ---- Shared Google Sheets Classroom Account Sync ----
  // 1) Paste the shared Apps Script Web App URL here after deployment.
  // 2) Students use Username + Password for this RPG game and the limited event.
  // 3) Teacher controls classYear in the Google Sheet: 1, 2, or 3. It refreshes after reload/startup.
  // 4) This game saves only bossTyping/main-game fields, preserving all limited-event event-ID fields.
  const PROFILE_CLOUD_WEB_APP_URL = "";
  const CLOUD_SYNC_DEBOUNCE_MS = 900;
  let profileCloudSaveTimer = null;
  let profileCloudBusy = false;

  function cleanCloudProfileId(v){
    // Student-facing cloud key: the Username on the player card.
    // Keep it simple: 2–16 characters, no spaces, letters/numbers/_/- allowed.
    // NFKC helps full-width classroom input like ＴＡＲＯ１２ become TARO12.
    let out = String(v || "").trim();
    try{ out = out.normalize("NFKC"); }catch(_){}
    out = out.replace(/\s+/g, "").replace(/[^\p{L}\p{N}_-]/gu, "").toUpperCase().slice(0, 16);
    return out;
  }
  function getCloudUsernameFromProfileOrInput(){
    const typed = String(profileNameInput ? profileNameInput.value : "").trim();
    const saved = profile ? String(profile.name || "").trim() : "";
    return cleanCloudProfileId(typed || saved);
  }
  function cleanCloudPin(v){
    let out = String(v || "");
    try{ out = out.normalize("NFKC"); }catch(_){}
    return out.trim().slice(0, 32);
  }
  function cloudSyncEnabled(){
    const url = String(PROFILE_CLOUD_WEB_APP_URL || "").trim();
    return !!url && !url.includes("PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE");
  }
  function setCloudStatus(msg, isError=false){
    if(!profileCloudStatus) return;
    profileCloudStatus.textContent = msg || "";
    profileCloudStatus.style.color = isError ? "rgba(255,150,150,.95)" : "var(--muted)";
  }
  function renderCloudProfileControls(){
    if(profileCloudPinInput && profile){
      const pin = cleanCloudPin(profile.cloudPin || "");
      if(profileCloudPinInput.value !== pin) profileCloudPinInput.value = pin;
    }
  }
  function syncCloudFieldsIntoProfile(){
    if(!profile) profile = createDefaultProfile();
    profile.cloudId = getCloudUsernameFromProfileOrInput();
    if(profileCloudPinInput && profileCloudPinInput.value) profile.cloudPin = cleanCloudPin(profileCloudPinInput.value);
  }
  function collectCloudSaveData(){
    const p = normalizeProfile(profile || createDefaultProfile());
    return {
      v: 1,
      classYear: cleanClassYear(p.classYear || activeClassYear || DEFAULT_CLASS_YEAR),
      profile: p,
      normalCleared: loadNormalCleared(),
      hiScoreNormal: loadHighScore("normal"),
      hiScoreChallenge: hiScoreChallenge,
      updatedAt: Date.now()
    };
  }
  function applyCloudSaveData(data, cloudId, cloudPin){
    const incoming = data && data.profile ? data.profile : null;
    if(!incoming) throw new Error("Cloud profile data was empty.");

    profile = normalizeProfile(incoming);
    profile.cloudId = cleanCloudProfileId(cloudId || profile.cloudId || "");
    profile.cloudPin = cleanCloudPin(cloudPin || profile.cloudPin || "");
    profile.classYear = applyClassYearToVocab(data.classYear || profile.classYear || DEFAULT_CLASS_YEAR);

    if(data.normalCleared === true) localStorage.setItem(LS_KEY_NORMAL_CLEARED, "1");
    else if(data.normalCleared === false) localStorage.removeItem(LS_KEY_NORMAL_CLEARED);

    if(Number.isFinite(Number(data.hiScoreNormal))) saveHighScore("normal", Number(data.hiScoreNormal));
    if(Number.isFinite(Number(data.hiScoreChallenge))) hiScoreChallenge = Math.max(hiScoreChallenge || 0, Number(data.hiScoreChallenge));

    saveProfile(profile);
    normalCleared = loadNormalCleared();
    hiScoreNormal = loadHighScore("normal");
    if(Number.isFinite(Number(data.hiScoreChallenge))) hiScoreChallenge = Math.max(hiScoreChallenge || 0, Number(data.hiScoreChallenge));

    renderProfileHeader();
    renderIconGrid();
    renderCloudProfileControls();
    updateUI();
  }
  async function callCloudProfileApi(payload){
    if(!cloudSyncEnabled()){
      throw new Error("Online profiles need an internet connection.");
    }

    const url = String(PROFILE_CLOUD_WEB_APP_URL).trim();

    if(payload && payload.action === "load"){
      const qs = new URLSearchParams();
      qs.set("action", "load");
      qs.set("profileId", payload.profileId || "");
      qs.set("pin", payload.pin || "");
      const res = await fetch(`${url}?${qs.toString()}`, { method:"GET", cache:"no-store" });
      const text = await res.text();
      let json = null;
      try{ json = JSON.parse(text); }catch(_){ throw new Error("Cloud returned a non-JSON response. Check your Apps Script deployment."); }
      if(!json.ok) throw new Error(json.error || "Cloud load failed.");
      return json;
    }

    const res = await fetch(url, {
      method:"POST",
      headers:{ "Content-Type":"text/plain;charset=utf-8" },
      body: JSON.stringify(payload || {}),
      cache:"no-store"
    });
    const text = await res.text();
    let json = null;
    try{ json = JSON.parse(text); }catch(_){ throw new Error("Cloud returned a non-JSON response. Check your Apps Script deployment."); }
    if(!json.ok) throw new Error(json.error || "Cloud save failed.");
    return json;
  }
  function validateCloudIdAndPin(id, pin){
    if(!id) return "Username is missing.";
    if(id.length < 2 || id.length > 16) return "Username must be 2–16 characters.";
    if(!/^[\p{L}\p{N}_-]{2,16}$/u.test(id)) return "Username can use letters, numbers, _ or -.";
    if(pin.length < 4 || pin.length > 32) return "Password must be 4–32 characters.";
    return "";
  }
  function syncProfileFromModalInputsForCloud(){
    if(!profile) profile = createDefaultProfile();

    const name = String(profileNameInput ? profileNameInput.value : profile.name || "").trim();
    if(name.length <= 0){
      setCloudStatus("Username is required before saving to cloud.", true);
      return false;
    }
    if(name.length > 16){
      setCloudStatus("Username must be 16 characters or fewer.", true);
      return false;
    }

    const iconId = String(selectedIconId || profile.iconId || "icon01");
    const owned = new Set(profile.unlockedIcons || []);
    const iconDef = PROFILE_ICON_PRESETS.find(x=>x.id===iconId);
    const isOwned = owned.has(iconId) || (iconDef && iconDef.starter);
    if(!isOwned){
      setCloudStatus("Buy/select that icon before saving to cloud.", true);
      return false;
    }

    profile.name = name;
    profile.iconId = iconId;
    profile.classYear = applyClassYearToVocab(profile.classYear || activeClassYear || DEFAULT_CLASS_YEAR);
    ensureIconUnlocked(iconId);
    syncCloudFieldsIntoProfile();
    profile.updatedAt = Date.now();
    saveProfile(profile);
    renderProfileHeader();
    return true;
  }
  function requestCloudCheckpointSave(reason="checkpoint"){
    if(runLocalOnly||window.RPG_V66_DISCONNECTED||!navigator.onLine)return;
    // Cloud autosave should only happen at important checkpoints.
    // Do NOT call this from normal saveProfile(), correct-word XP, or regular coin gains.
    try{
      if(!profile) return;
      const id = cleanCloudProfileId(profile.cloudId || "");
      const pin = cleanCloudPin(profile.cloudPin || "");
      if(!cloudSyncEnabled() || !id || !pin) return;

      if(profileCloudSaveTimer) clearTimeout(profileCloudSaveTimer);
      profileCloudSaveTimer = setTimeout(() => {
        profileCloudSaveTimer = null;
        if(!unverifiedRun())saveProfileToCloud(false, reason);
      }, CLOUD_SYNC_DEBOUNCE_MS);
    }catch(_){/* ignore */}
  }
  
  async function saveProfileToCloud(manual=false, reason="manual"){
    if(profileCloudBusy) return;
    if(manual && !syncProfileFromModalInputsForCloud()) return;

    syncCloudFieldsIntoProfile();
    const id = getCloudUsernameFromProfileOrInput();
    const pin = cleanCloudPin((profileCloudPinInput && profileCloudPinInput.value) || (profile && profile.cloudPin) || "");
    const validation = validateCloudIdAndPin(id, pin);
    if(validation){
      if(manual) setCloudStatus(validation, true);
      return;
    }

    profile.cloudId = id;
    profile.cloudPin = pin;

    profileCloudBusy = true;
    if(manual) setCloudStatus("Saving cloud profile…");
    try{
      const data = collectCloudSaveData();
      await callCloudProfileApi({
        action: "save",
        game: "bossTyping",
        profileId: id,
        pin,
        data,
        reason
      });
      if(manual) setCloudStatus(`Profile saved for ${profile.name || id}. Class: ${getClassYearLabel(profile.classYear)}.`);
      renderCloudProfileControls();
    }catch(err){
      if(manual) setCloudStatus(err && err.message ? err.message : "Cloud save failed.", true);
      else console.warn("Cloud profile autosave failed:", err);
    }finally{
      profileCloudBusy = false;
    }
  }
  async function loadProfileFromCloud(){
    if(profileCloudBusy) return;
    syncCloudFieldsIntoProfile();
    const id = getCloudUsernameFromProfileOrInput();
    const pin = cleanCloudPin((profileCloudPinInput && profileCloudPinInput.value) || (profile && profile.cloudPin) || "");
    const validation = validateCloudIdAndPin(id, pin);
    if(validation){
      setCloudStatus(validation, true);
      return;
    }

    profileCloudBusy = true;
    setCloudStatus("Loading cloud profile…");
    try{
      const json = await callCloudProfileApi({ action:"load", profileId:id, pin });
      applyCloudSaveData(json.data, id, pin);
      const loadedSheetVocab = await refreshVocabFromCloud(profile.classYear, { quiet:false });
      await refreshStageConfigFromCloud({ quiet:true });
      setCloudStatus(`Profile loaded. ${getClassYearLabel(profile.classYear)} vocab active (${WORDS.length} words${loadedSheetVocab ? " from Google Sheets" : ""}).`);
      try{ closeProfileModal(); }catch(_){}
      try{ showModeSelectScreen(); }catch(_){/* ignore */}
    }catch(err){
      setCloudStatus(err && err.message ? err.message : "Cloud load failed.", true);
    }finally{
      profileCloudBusy = false;
    }
  }

  async function refreshSavedCloudProfileFromSheet(options={}){
    // Used at startup/reload so teacher changes in Google Sheets, especially classYear,
    // can update this browser without the student manually pressing Load Profile.
    const quiet = !!(options && options.quiet);
    try{
      if(!profile || !cloudSyncEnabled()) return false;
      const id = cleanCloudProfileId(profile.cloudId || profile.name || "");
      const pin = cleanCloudPin(profile.cloudPin || "");
      if(!id || !pin || validateCloudIdAndPin(id, pin)) return false;

      const json = await callCloudProfileApi({ action:"load", profileId:id, pin });
      applyCloudSaveData(json.data, id, pin);
      const loadedSheetVocab = await refreshVocabFromCloud(profile.classYear, { quiet:true });
      await refreshStageConfigFromCloud({ quiet:true });
      if(!quiet && typeof setCloudStatus === "function"){
        setCloudStatus(`Cloud profile refreshed. ${getClassYearLabel(profile.classYear)} vocab active (${WORDS.length} words${loadedSheetVocab ? " from Google Sheets" : ""}).`);
      }
      return true;
    }catch(err){
      console.warn("Saved cloud profile refresh failed:", err);
      if(!quiet && typeof setCloudStatus === "function"){
        setCloudStatus(err && err.message ? err.message : "Could not refresh cloud profile.", true);
      }
      return false;
    }
  }

  // Total XP needed to *reach* a given level.
  // xpNeededToReachLevel(1)=0, xpNeededToReachLevel(2)=20, xpNeededToReachLevel(3)=41, ...
  const xpNeededToReachLevel = (level) => {
    const L = Math.max(1, Math.trunc(Number(level) || 1));
    if(L <= 1) return 0;
    const n = L - 1; // number of completed level-ups
    // Sum_{i=0..n-1} (XP_BASE + i)  = n*(2*XP_BASE + (n-1))/2
    return Math.trunc(n * (2*XP_BASE + (n - 1)) / 2);
  };

  // Inverse: find level from total XP.
  const levelFromXp = (xp) => {
    const T = Math.max(0, Math.trunc(Number(xp) || 0));
    // Solve T >= n*(2*XP_BASE + (n-1))/2  for n (where n=L-1).
    const b = 2*XP_BASE - 1;
    const n = Math.floor((-b + Math.sqrt(b*b + 8*T)) / 2);
    return Math.max(1, n + 1);
  };

  // XP needed to go from this level to the next.

  function createDefaultProfile(){
    return {
      v: 1,
      name: "",
      iconId: "icon01",
      xp: 0,
      achievements: [],
      coins: 0,
      unlockedIcons: ["icon01","icon02"],
      classYear: DEFAULT_CLASS_YEAR,
      
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }
  function normalizeProfile(p){
    const d = createDefaultProfile();
    const o = (p && typeof p === "object") ? p : {};
    const out = {
      v: 1,
      name: String(o.name ?? d.name).slice(0,16),
      iconId: String(o.iconId ?? d.iconId),
      xp: Math.max(0, Math.trunc(Number(o.xp ?? d.xp) || 0)),
      coins: Math.max(0, Math.trunc(Number(o.coins ?? d.coins) || 0)),
      achievements: Array.isArray(o.achievements) ? o.achievements.filter(x => typeof x === "string" && !["extra_clear","master_clear"].includes(x)) : [],
      unlockedIcons: Array.isArray(o.unlockedIcons) ? o.unlockedIcons.filter(x => typeof x === "string" && !["icon06","icon07","icon08"].includes(x)) : [...d.unlockedIcons],
      classYear: cleanClassYear(o.classYear ?? d.classYear),
      cloudId: cleanCloudProfileId(String(o.cloudId ?? d.cloudId)),
      cloudPin: cleanCloudPin(String(o.cloudPin ?? d.cloudPin)),
      createdAt: Math.trunc(Number(o.createdAt ?? d.createdAt) || Date.now()),
      updatedAt: Math.trunc(Number(o.updatedAt ?? d.updatedAt) || Date.now()),
      playedAt: Math.max(0, Math.trunc(Number(o.playedAt) || 0)),
      battles: window.RPG_BATTLE_LOG?.merge(o.battles) || '', // v223 the last 30 battles (battle-log.js)
    };
    for(const _id of ["icon01","icon02"]){ if(!out.unlockedIcons.includes(_id)) out.unlockedIcons.push(_id); }
    if(!PROFILE_ICON_PRESETS.some(x=>x.id===out.iconId)) out.iconId = "icon01";
    if(!(out.unlockedIcons || []).includes(out.iconId)) out.iconId = "icon01";
    return out;
  }
  function loadProfile(){
    try{
      const raw = localStorage.getItem(LS_KEY_PROFILE);
      if(!raw) return null;
      return normalizeProfile(JSON.parse(raw));
    }catch(_){
      return null;
    }
  }
  let soloSyncTimer = null,progressPending=false,progressSaving=false,progressVersion=0;
  let lastProgressAttempt=null,progressAttempts=0;
  let startingBattle=null;
  const IN_RUN_STATES=new Set(['playing','paused','dialogue','countdown','stageclear','stageClearing','continuePrompt','continueHearts','squad-deploy','kurone-swap','tutorial-hold']);
  // v225 saving runs on the browser's own clock. The game's clock stops while the school lock is on, so everything that was
  // not saved when a lesson ended stayed on the Chromebook, and was gone when the Chromebook wiped itself.
  const saveClock={set:(f,ms)=>globalThis.setTimeout(f,ms),clear:id=>globalThis.clearTimeout(id)};
  const XP_SAVE_GAP_MS=5*60*1000;
  // v225 a finished battle is saved within seconds (at most once a minute), not after the five minutes of an XP save:
  // a Chromebook that wipes itself at sign-out lost every battle of a short visit.
  const BATTLE_SAVE_GAP_MS=60*1000;let battleUnsaved=false,saveUrgent=false;
  // The school lock started: save what is left now, spread over a few seconds for the whole class. Nothing new = no write.
  function saveBeforeLock(){saveUrgent=true;scheduleAdventureSync(500+Math.random()*2500);}
  function queueAdventureSync(){scheduleAdventureSync(battleUnsaved?3000:12000);}
  function scheduleAdventureSync(delay){
    if(runLocalOnly||window.RPG_V66_DISCONNECTED||!navigator.onLine)return;
    const card = ADVENTURE_CONTEXT.card_code;
    if(!card || !ADVENTURE_CONTEXT.online) return;
    progressPending=true;
    const version=++progressVersion;
    if(progressSaving)return;
    saveClock.clear(soloSyncTimer);
    soloSyncTimer = saveClock.set(async function sync(){
      if(version!==progressVersion||!profile||unverifiedRun()||ADVENTURE_CONTEXT.card_code!==card)return;
      // v158.5 Firebase saver: during a run (stage clears, achievements, XP) the progress is saved once, when the run
      // is over, instead of after every stage. Nothing is lost: it stays on this Chromebook until then.
      // v225 between two stages a finished battle may be saved; while words fall nothing is.
      if(IN_RUN_STATES.has(gameState)&&!(battleUnsaved&&gameState!=='playing')){saveClock.clear(soloSyncTimer);soloSyncTimer=saveClock.set(sync,3000);return;}
      const payload = {
        card_code:card,action:"save",xp:Math.max(0,Math.floor(Number(profile.xp)||0)),
        achievements:profile.achievements||[],
        best_normal:loadHighScore("normal"),
        normal_clear:loadNormalCleared(),
        ...(profile.playedAt?{played:profile.playedAt}:{}), // v222 travels with the XP: no extra save
        ...(profile.battles?{battles:profile.battles}:{}), // v223
        normal_stage1:(()=>{try{return localStorage.getItem(LS_KEY_NORMAL_STAGE1)==="1";}catch(_){return false;}})()
      };
      // v148.36: nothing changed since the last confirmed save → no Firebase write.
      const sig=JSON.stringify(payload),sigKey='rpgProgressSaved:'+card,atKey='rpgProgressSavedAt:'+card;
      progressPending=false;
      try{if(localStorage.getItem(sigKey)===sig){saveUrgent=false;return;}}catch(_){}
      progressPending=true;
      // v148.91 Firebase saver: when only XP changed, save at most every 5 minutes (a clear or an achievement still
      // saves straight away; v169: a new Normal best score waits too, it is only shown on the Teacher Dashboard). The newest XP is saved by the next save on this Chromebook.
      try{const prev=JSON.parse(localStorage.getItem(sigKey)||'null'),at=Number(localStorage.getItem(atKey))||0,wait=saveUrgent?0:((payload.battles||'')!==(prev?.battles||'')?BATTLE_SAVE_GAP_MS:XP_SAVE_GAP_MS)-(Date.now()-at);
        if(prev&&wait>0&&prev.normal_clear===payload.normal_clear&&prev.normal_stage1===payload.normal_stage1&&JSON.stringify(prev.achievements)===JSON.stringify(payload.achievements)){saveClock.clear(soloSyncTimer);soloSyncTimer=saveClock.set(sync,wait+500);return;}
      }catch(_){}
      // The server merges maxima and achievement sets. Reconcile this snapshot only
      // after a verified reconnect. Never repeat a wallet, rating, or reward operation.
      // Bound automatic resends if the verification reads work but writes keep failing.
      // A new snapshot gets its own budget. A later explicit save can try again.
      if(lastProgressAttempt!==sig){lastProgressAttempt=sig;progressAttempts=0;}
      progressAttempts++;
      progressSaving=true;
      try{
        const res=await fetch("/api/adventure/progress",{method:"POST",headers:{"Content-Type":"application/json"},body:sig});
        const confirmed=await res.json();
        if(res.ok&&confirmed?.ok&&ADVENTURE_CONTEXT.card_code===card){
          try{localStorage.setItem(sigKey,sig);localStorage.setItem(atKey,String(Date.now()));}catch(_){}
          progressAttempts=0;lastProgressAttempt=null;saveUrgent=false;if((payload.battles||'')===(profile?.battles||''))battleUnsaved=false;
          if(version===progressVersion)progressPending=false;
          void window.RPG_LOCAL_PRACTICE?.confirmedProgress?.(confirmed);
          try{window.dispatchEvent(new CustomEvent('rpg:progress',{detail:confirmed}));}catch(_){}
        }else if(!confirmed?.transient&&version===progressVersion)progressPending=false;
      }catch(_){/* A transport failure leaves the confirmed-save signature untouched. */}
      finally{
        progressSaving=false;
        if(version===progressVersion&&progressAttempts>=3)progressPending=false;
        if(progressPending&&version!==progressVersion&&!unverifiedRun())scheduleAdventureSync(1000);
      }
    },delay);
  }
  // v66: never use unload beacon to submit cloud progress; authenticated callable only.
  function saveProfile(p){
    try{
      localStorage.setItem(LS_KEY_PROFILE, JSON.stringify(p));
      queueAdventureSync();
      queueRankIconSync();
      return true;
    }catch(_){
      return false;
    }
  }

  // A pre-upgrade browser profile may already have a selected icon.
  // Keep that selection on the first server migration; later the server
  // is the authority when using the Adventure Card on a different device.
  const hadStoredRankIcon = !!loadProfile();
  let rankIconInitialized = false;
  let rankIconServerValue = null;
  let rankIconSyncTimer = null;
  let rankIconFetchInProgress = false;
  function knownRankIcon(id){
    return !["icon06","icon07","icon08"].includes(id)&&PROFILE_ICON_PRESETS.some(icon=>icon.id===id) ? id : 'icon01';
  }
  async function sendSelectedRankIcon(id){
    if(!ADVENTURE_CONTEXT.card_code || !ADVENTURE_CONTEXT.online)return false;
    const iconId=knownRankIcon(id);
    const r=await fetch('/api/rankings/icon',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({card_code:ADVENTURE_CONTEXT.card_code,action:'set',icon_id:iconId})});
    if(!r.ok)throw Error('Profile icon sync failed.');
    const result=await r.json();
    if(!result.ok)throw Error('Profile icon sync failed.');
    rankIconServerValue=result.icon_id;
    return true;
  }
  function queueRankIconSync(){
    if(!rankIconInitialized || !profile || !ADVENTURE_CONTEXT.online || !ADVENTURE_CONTEXT.card_code)return;
    const desired=knownRankIcon(profile.iconId);
    if(desired===rankIconServerValue)return;
    clearTimeout(rankIconSyncTimer);
    rankIconSyncTimer=setTimeout(async()=>{
      rankIconSyncTimer=null;
      if(!rankIconInitialized || !profile)return;
      const latest=knownRankIcon(profile.iconId);
      if(latest===rankIconServerValue)return;
      try{await sendSelectedRankIcon(latest);}catch(_){/* retry on next profile save or ranking open */}
    },250);
  }
  async function initializeRankIcon(){
    if(rankIconFetchInProgress || rankIconInitialized || !ADVENTURE_CONTEXT.card_code || !ADVENTURE_CONTEXT.online)return;
    rankIconFetchInProgress=true;
    try{
      const startedWith=knownRankIcon(profile?.iconId);
      const r=await fetch('/api/rankings/icon',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({card_code:ADVENTURE_CONTEXT.card_code,action:'get'})});
      if(!r.ok)throw Error('Profile icon unavailable.');
      const result=await r.json();
      if(!result.ok)throw Error('Profile icon unavailable.');
      rankIconServerValue=knownRankIcon(result.icon_id);
      // Do not override an icon the student edited while the request was in flight.
      if(profile && knownRankIcon(profile.iconId)!==startedWith){
        rankIconInitialized=true;
        queueRankIconSync();
      }else if(!result.updated_at && hadStoredRankIcon && startedWith!=='icon01'){
        rankIconInitialized=true;
        queueRankIconSync();
      }else{
        rankIconInitialized=true;
        if(profile && profile.iconId!==rankIconServerValue){
          profile.iconId=rankIconServerValue;
          if(!profile.unlockedIcons.includes(rankIconServerValue))profile.unlockedIcons.push(rankIconServerValue);
          saveProfile(profile);renderProfileHeader();renderIntroProfileCard();
        }
      }
    }catch(_){/* server temporarily unavailable: keep the student's local icon */}
    finally{rankIconFetchInProgress=false;}
  }
  let profile = loadProfile();
  // Use the Adventure Card's name. The ID is resolved by the bridge before loading the engine.
  if(ADVENTURE_CONTEXT.name){
    if(!profile) profile = createDefaultProfile();
    profile.name = String(ADVENTURE_CONTEXT.name).slice(0,16);
    profile.cloudId = "";
    profile.cloudPin = "";
    saveProfile(profile);
  }
  applyClassYearToVocab(profile && profile.classYear ? profile.classYear : DEFAULT_CLASS_YEAR);
  // Cached vocab is available instantly; the classroom server supplies the
  // teacher-assigned class and authoritative words before the next ranked run.
  (async () => {
    const cloudProfileUpdated = await refreshSavedCloudProfileFromSheet({ quiet:true });
    // The sign-in bootstrap has just downloaded and verified this card's words; reuse
    // them instead of downloading the same list again on every visit to Mode Select.
    const signInVocabFresh=!cloudProfileUpdated&&vocabLastServerSuccess&&vocabRefreshedForMode==='normal'&&
      Date.now()-vocabRefreshedAt<VOCAB_REFRESH_INTERVAL_MS&&restoreVerifiedVocab();
    if(signInVocabFresh){
      vocabSourceLabel='Firebase';
      if(profile&&profile.classYear!==activeClassYear){profile.classYear=activeClassYear;saveProfile(profile);}
    }
    else if(!cloudProfileUpdated) await refreshVocabFromCloud(activeClassYear, { quiet:true });
    await refreshStageConfigFromCloud({ quiet:true });
  })();

  const profileHas = (id) => !!(profile && Array.isArray(profile.achievements) && profile.achievements.includes(id));
  const getAchDef = (id) => ACHIEVEMENT_DEFS.find(a => a.id === id) || null;

  function fmtCoins(n){
    const v = Math.max(0, Math.trunc(Number(n) || 0));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function getCoins(){
    return Math.max(0, Math.trunc(Number(profile && profile.coins) || 0));
  }
  
  function addCoins(v){
    if(unverifiedRun())return;
    if(!profile) return;
    const add = Math.max(0, Math.trunc(Number(v) || 0));
    if(add <= 0) return;
    profile.coins = getCoins() + add;
    profile.updatedAt = Date.now();
    saveProfile(profile);
  }
  function spendCoins(cost){
    if(!profile) return false;
    const c = Math.max(0, Math.trunc(Number(cost) || 0));
    if(getCoins() < c) return false;
    profile.coins = getCoins() - c;
    profile.updatedAt = Date.now();
    saveProfile(profile);
    return true;
  }

  function ensureIconUnlocked(iconId){
    if(!profile) profile = createDefaultProfile();
    if(!profile.unlockedIcons.includes(iconId)){
      profile.unlockedIcons.push(iconId);
      profile.updatedAt = Date.now();
      saveProfile(profile);
      return true;
    }
    return false;
  }

  function unlockAchievement(id, silent=false){
    if(unverifiedRun())return false;
    if(!id) return false;
    if(!profile) profile = createDefaultProfile();
    if(profileHas(id)) return false;

    profile.achievements.push(id);
    const def = getAchDef(id);
    if(def && Array.isArray(def.unlockIcons)){
      for(const iconId of def.unlockIcons){
}
    }
    profile.updatedAt = Date.now();
    saveProfile(profile);
    try{ requestCloudCheckpointSave("achievement-unlocked"); }catch(_){/* ignore */}

    try{
      if(!silent){
        const label = def ? def.title : id;
        pushMsg(`🏅 Achievement unlocked: ${label}`, true);
      }
    }catch(_){/* ignore */}
    try{ renderProfileHeader(); }catch(_){/* ignore */}
    // Meta-achievement: unlock when all other achievements are complete
    if(id !== "all_achievements"){
      try{ checkAllAchievementsComplete(); }catch(_){/* ignore */}
    }
    return true;
  }

  function checkAllAchievementsComplete(){
    if(!profileReady()) return;
    const TARGET = "all_achievements";
    const have = new Set((profile && profile.achievements) ? profile.achievements : []);
    // Require every achievement except the meta one.
    const required = ACHIEVEMENT_DEFS
      .map(d => d && d.id)
      .filter(id => id && id !== TARGET);

    const complete = required.every(id => have.has(id));
    if(complete){
      // silent=true prevents an extra popup if you prefer; set to false if you want a toast.
      unlockAchievement(TARGET, false);
    }
  }

  // --- Challenge achievement checks ---

  function checkChallengeAchievementsAfterStageClear(){
    return;
  }

  function syncCoreAchievementsFromFlags(){
    // If the player already had clears saved from older builds, auto-grant these.
    try{
      const n = loadNormalCleared();
      if(n) unlockAchievement("normal_clear", true);
    }catch(_){/* ignore */}

    try{ checkAllAchievementsComplete(); }catch(_){/* ignore */}
    }

  const PERMIT_LEVELS = [2,4,6,8,10,12,14,17,20]; // = BEGINNER_LEVELS in battle-pass-core.mjs
  function addXp(amount){
    if(unverifiedRun())return;
    if(!profile) return;
    const a = Math.max(0, Math.trunc(Number(amount) || 0));
    if(a <= 0) return;

    const beforeLevel = levelFromXp(profile.xp);
    profile.xp = Math.max(0, profile.xp + a);
    profile.playedAt = Date.now(); // v222 the last correct word (Teacher Dashboard: Last played)
    const afterLevel = levelFromXp(profile.xp);

    profile.updatedAt = Date.now();
    saveProfile(profile);

    if(afterLevel > beforeLevel){
      try{ pushMsg(`⬆️ LEVEL UP! Lv.${afterLevel}`, true); }catch(_){/* ignore */}
      // v148.57: beginner levels give a RECRUITMENT PERMIT (a free ×10). Shown in ITEMS ACQUIRED
      // when the run ends (battle-pass.js afterRun), never in the middle of a battle.
      const earned = PERMIT_LEVELS.filter(l => l > beforeLevel && l <= afterLevel).length;
      if(earned > 0){
        window.__rpgPermitsEarned = (Number(window.__rpgPermitsEarned) || 0) + earned;
        try{ pushMsg(`🎟️ RECRUITMENT PERMIT +${earned}`, true); }catch(_){/* ignore */}
      }
    }
    try{ renderProfileHeader(); }catch(_){/* ignore */}
  }

  function profileReady(){
    return !!(profile && String(profile.name || "").trim().length > 0 && profile.iconId);
  }

  // ---- v64 competitive runs (isolated from old v63 browser highs) ----
  let rankedRun = null;
  function stableStringify(obj){
    if(Array.isArray(obj))return '['+obj.map(stableStringify).join(',')+']';
    if(obj && typeof obj==='object')return '{'+Object.keys(obj).sort().map(k=>JSON.stringify(k)+':'+stableStringify(obj[k])).join(',')+'}';
    return JSON.stringify(obj);
  }
  function rulesetHash(s){
    // Two rolling hashes for client-side diagnostics; the server decides the official ruleset.
    let a=2166136261>>>0,b=0x9e3779b9;
    for(let i=0;i<s.length;i++){
      const c=s.charCodeAt(i);
      a=Math.imul(a^c,16777619)>>>0;
      b=(Math.imul(b^c,2246822519)+0x9e3779b9)>>>0;
    }
    return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
  }
  function stageRankedSnapshot(){
    if(currentMode==='shared') return 'shared-fixed';
    const st=STAGES[stageIndex]||{};
    const wordSet=(st.words||[]).map(w=>[String(w.prompt||''),String(w.answer||'')]).sort((a,b)=>a[1].localeCompare(b[1]));
    return stableStringify({version:'v64',mode:currentMode,stage:stageIndex,
      words:wordSet,bossHp:window.RPG_BALANCE?.get('bossMaxHp',st.bossMaxHp)??st.bossMaxHp,
      hit:window.RPG_BALANCE?.get('hitDamage',st.hitDamage)??st.hitDamage,
      spawn:window.RPG_BALANCE?.get('spawnEveryMs',st.spawnEveryMs)??st.spawnEveryMs,
      fall:window.RPG_BALANCE?.get('fallSpeedPxPerSec',st.fallSpeedPxPerSec)??st.fallSpeedPxPerSec,
      mechanicValues:window.RPG_BALANCE?.configSnapshot?.().mechanics||{},
      mechanics:[SPECIAL_STAGE_MECHANICS_ENABLED,false],
      fixedStage5Ramp:true});
  }
  function startRankedRun(){
    // Operator passives are allowed in ranked runs. Offline/locally cached runs remain unranked.
    if(runLocalOnly){rankedRun=null;window.RPG_V66_COMPETITIVE_ACTIVE=false;return;}
    if(currentMode==='shared'&&(rankedTutorialActive||rankedCalibActive)){rankedRun=null;window.RPG_V66_COMPETITIVE_ACTIVE=false;return;} // v148.44 tutorial: nothing is saved
    rankedRun=['normal','challenge','shared'].includes(currentMode)
      ? {mode:currentMode,grade:currentMode==='shared'?'all':(assignedRankGrade||cleanClassYear(profile?.classYear)),
         vocabPool:currentMode==='shared'?'all':assignedVocabPool,
         vocabRevision:currentMode==='shared'?Number(SHARED_RULESET.match(/-r(\d+)-/)?.[1]||0):assignedVocabRevision,
         sharedRuleset:SHARED_RULESET,
         stages:[],invalid:!!DEV_CHEATS_ENABLED||!vocabLastServerSuccess,
         submitted:false,lastAuditSec:-1,run_token:null,startPromise:null,
         match:currentMode==='shared'?duelPending?.ghost?.match:undefined,
         lead:currentMode==='shared'?getShowcaseOperator():null} : null; // v148.44 leaderboard picture = Mode Select showcase operator
    window.RPG_V66_COMPETITIVE_ACTIVE=!!rankedRun;
    if(rankedRun){const target=rankedRun;target.startPromise=flushRankedPending().then(()=>target.schoolCancelled?null:fetch('/api/rankings/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({card_code:ADVENTURE_CONTEXT.card_code,mode:target.mode,match:target.match})})).then(async r=>{
      if(!r)return;
      const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Run not registered.');
      target.run_token=d.token;
      if(target.schoolCancelled){window.RPG_V66?.cancelSchoolDuel?.(d.token);return;}
      if(d.revision!==target.vocabRevision||d.grade!==target.grade || (['normal','challenge'].includes(target.mode)&&Number(d.configVersion)!==Number(window.RPG_V66_PREPARED_REVISION))){target.invalid=true;}return d;}).catch(e=>{target.invalid=true;if(!target.schoolCancelled)console.error('Online ranked start failed:',e);});}
  }
  function recordRankedStage(){
    if(!rankedRun||rankedRun.mode!==currentMode)return;
    rankedRun.stages[stageIndex]=stageRankedSnapshot();
    rankedRun.lastAuditSec=-1;
  }
  function auditRankedStage(){
    if(!rankedRun || rankedRun.invalid || !rankedRun.stages[stageIndex])return;
    if(stageRankedSnapshot()!==rankedRun.stages[stageIndex])rankedRun.invalid=true;
    if(currentMode!=='shared' && (assignedRankGrade!==rankedRun.grade || assignedVocabRevision!==rankedRun.vocabRevision))rankedRun.invalid=true;
  }

  let updateConnectionTiles=null,linkBanner=null,linkTimer=0;
  function showLinkState(state){
    if(!ADVENTURE_CONTEXT.online||window.RPG_SIM_MODE||window.RPG_OFFLINE_SESSION)return;
    const text={
      offline:'Wi-Fi disconnected · waiting for a connection',
      checking:'Reconnecting…',
      waiting:'Still offline · select Reconnect in the menu',
      signin:'Card verification failed · sign in again',
      quota:'Class daily limit reached · tell your teacher',
      connected:runLocalOnly?'Back online · this run stays unranked':'Back online'
    }[state];
    if(!text)return;
    if(!linkBanner){
      linkBanner=document.createElement('div');linkBanner.id='adventureConnectionStatus';
      linkBanner.setAttribute('role','status');linkBanner.setAttribute('aria-live','polite');
      linkBanner.style.cssText='position:fixed;z-index:14000;bottom:8px;left:50%;transform:translateX(-50%);max-width:calc(92 * var(--vw, 1vw));padding:6px 14px;background:#151824f5;border-left:4px solid currentColor;box-shadow:0 2px 8px #0007;font:750 13px/1.4 system-ui,sans-serif;letter-spacing:.015em;text-align:center;pointer-events:none';
      document.body.appendChild(linkBanner);
    }
    clearTimeout(linkTimer);
    linkBanner.style.color=state==='connected'?'#86ffd5':'#ffda70';
    if(linkBanner.textContent!==text)linkBanner.textContent=text;
    linkBanner.hidden=false;
    if(state==='connected'||IN_RUN_STATES.has(gameState))linkTimer=setTimeout(()=>{linkBanner.hidden=true;},3000);
  }
  function downgradeOnConnectionLoss(){
    if(startingBattle)startingBattle.interrupted=true;
    if(rankedRun){
      rankedRun.invalid=true;
      if(rankedRun.mode==='shared'&&rankedRun.run_token)rankedPendingClear(rankedRun.run_token);
    }
    if(gameState==='rankings')showModeSelectScreen();
    else if(gameState==='modeselect')updateConnectionTiles?.();
    // An interrupted run never regains eligibility, even during a countdown, a
    // deployment, a continue prompt, a stage transition or a temporary swap.
    if((IN_RUN_STATES.has(gameState)||startingBattle)&&!runLocalOnly){
      setLocalOnlyRun(true);
      if(currentMode==='story'&&window.RPG_CONQUEST?.run)window.RPG_CONQUEST.run.unranked=true;
      try{pushMsg('CONNECTION LOST · RUN UNRANKED · NO REWARDS',true);}catch(_){}
    }
  }
  window.addEventListener('rpg-v66-link',e=>{
    showLinkState(e.detail);
    if((e.detail==='signin'||e.detail==='quota')&&gameState==='modeselect'&&
       document.querySelector('.rpg-guide-coach .rpg-guide-kicker')?.textContent==='TUTORIAL · LESSON 04 / 04'){
      showRecruitmentPrompt(window.RPG_TUTORIAL_GUIDE,modeTile('Recruitment'));
    }
  });
  window.addEventListener('rpg-v66-offline',downgradeOnConnectionLoss);
  window.addEventListener('offline',()=>{if(!window.RPG_V66_DISCONNECTED)downgradeOnConnectionLoss();});
  window.addEventListener('rpg-v66-online',()=>{
    if(!ADVENTURE_CONTEXT.online||window.RPG_V66_DISCONNECTED||window.RPG_OFFLINE_SESSION)return;
    updateConnectionTiles?.();
    if(progressPending&&!unverifiedRun())scheduleAdventureSync(700+Math.random()*1500);
  });
  // v148.30 Ranked: leaving abruptly (closing the tab, reloading, navigating away) ends the run
  // with the score so far. The run is kept in this browser and submitted the next time the game
  // opens (before any new run starts, because each player has one active run record).
  const RANKED_PENDING_KEY=adventureKey('rpgRankedPending');
  function rankedPendingClear(token){
    try{
      const old=JSON.parse(localStorage.getItem(RANKED_PENDING_KEY)||'null');
      if(old?.run_token===token)localStorage.removeItem(RANKED_PENDING_KEY);
    }catch(_){}
  }
  function rankedPendingSave(){
    window.RPG_SCHOOL?.refresh();
    if(window.RPG_SCHOOL?.suspendedRanked){
      if(rankedRun?.run_token&&!rankedRun.submitted)rankedPendingClear(rankedRun.run_token);
      return;
    }
    const run=rankedRun;
    if(!run||run.submitted||run.mode!=='shared'||currentMode!=='shared'||!run.run_token||run.invalid||runLocalOnly)return;
    const sec=endlessEndAt||stageElapsedSec(),score=Math.max(duelRt||duelResult?1:0,getActiveScore()); // v148.71 a duel counts even with 0 points
    if(sec<10||!Number.isInteger(score)||score<=0){rankedPendingClear(run.run_token);return;}
    try{localStorage.setItem(RANKED_PENDING_KEY,JSON.stringify({v:1,card:ADVENTURE_CONTEXT.card_code,grade:run.grade,vocab_pool:run.vocabPool,vocab_revision:run.vocabRevision,
      run_token:run.run_token,ruleset:run.sharedRuleset,lead:run.lead,score,level:endlessLevelReached,sec:Math.floor(sec),at:Date.now(),duel:duelSubmitInfo()}));}catch(_){}
  }
  let rankedFlushing=null;
  function flushRankedPending(){
    if(rankedFlushing)return rankedFlushing;
    let p=null;try{p=JSON.parse(localStorage.getItem(RANKED_PENDING_KEY)||'null');}catch(_){p=null;}
    if(!p||!p.run_token||!ADVENTURE_CONTEXT.online||window.RPG_V66_DISCONNECTED||!navigator.onLine||runLocalOnly)return Promise.resolve(null);
    if(p.card!==ADVENTURE_CONTEXT.card_code){return Promise.resolve(null);}
    rankedFlushing=(async()=>{
      try{
        const r=await fetch('/api/rankings/submit',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({card_code:p.card,mode:'shared',grade:p.grade,vocab_pool:p.vocab_pool,vocab_revision:p.vocab_revision,run_token:p.run_token,ruleset:p.ruleset,lead:p.lead||undefined,score:p.score,completed:true,duel:p.duel||undefined})});
        const d=await r.json().catch(()=>({}));
        rankedPendingClear(p.run_token); // a late reply cannot delete a newer run
        if(r.ok&&d.ok){pushMsg(p.duel?`LAST DUEL COUNTED · ${p.duel.won?'WIN':'LOSS'}`:`LAST RANKED RUN COUNTED · ${p.score}`,true);return d.ranked||null;}
      }catch(_){/* offline: keep it and try again later */}
      return null;
    })().finally(()=>{rankedFlushing=null;});
    return rankedFlushing;
  }
  addEventListener('pagehide',()=>{if(currentMode==='shared'&&['playing','squad-deploy','paused'].includes(gameState))rankedPendingSave();});
  addEventListener('beforeunload',()=>{if(currentMode==='shared'&&['playing','squad-deploy','paused'].includes(gameState))rankedPendingSave();});
  // v148.71 what a duel sends with its result: won / lost and the ghost's rating (bots: about yours).
  function duelSubmitInfo(){
    if(!duelInfo||duelInfo.tutorial)return null;
    const won=!!duelResult?.won,g=duelInfo.ghost;
    return {won,opp:Math.trunc(Number(g?.rating??1000)),bot:!!g?.bot,ghost:g?.bot?undefined:String(g?.id||'').slice(0,40)};
  }
  const GHOST_SAVE_GAP_MS=10*60*1000;
  function duelSaveGhost(rating,season,recording,won){
    try{
      const r=recording;if(!r||!window.RPG_V66?.call||!ADVENTURE_CONTEXT.card_code)return;
      if(!(won||r.dur>=60)||r.w.length<20)return; // short, lost duels are not kept as ghosts
      // v148.91 Firebase saver: a win always updates your ghost; a loss only if your ghost is 10+ minutes old
      const key='rpgGhostSavedAt:'+ADVENTURE_CONTEXT.card_code+':'+season;let last=0;try{last=Number(localStorage.getItem(key))||0;}catch(_){}
      if(!won&&Date.now()-last<GHOST_SAVE_GAP_MS)return;
      void window.RPG_V66.call('/api/duel/ghost/save',{card_code:ADVENTURE_CONTEXT.card_code,...r,rating,season}).then(x=>{if(x?.ok!==false){try{localStorage.setItem(key,String(Date.now()));}catch(_){}}}).catch(e=>console.warn('Ghost not saved:',e));
    }catch(_){}
  }
  async function submitRankedCompletion(){
    const run=rankedRun;
    if(!run||run.submitted||run.mode!==currentMode)return;
    run.submitted=true;
    const duel=run.mode==='shared'?duelSubmitInfo():null;
    const recording=duel?(duelInfo?.recording||duelRt?.recording?.()):null;
    await run.startPromise;
    window.RPG_V66_COMPETITIVE_ACTIVE=false;window.dispatchEvent(new Event('rpg-v66-unlock-settings'));
    if(runLocalOnly||run.invalid || window.RPG_V66_DISCONNECTED || !run.run_token || !ADVENTURE_CONTEXT.card_code || !ADVENTURE_CONTEXT.online)return;
    if(run.stages.filter(Boolean).length!==(['shared','challenge'].includes(run.mode)?1:5))return;
    const score=duel?Math.max(1,getActiveScore()):getActiveScore(); // v148.71 a duel counts even with 0 points
    if(!Number.isInteger(score)||score<=0)return;
    const ruleset=run.mode==='shared'?run.sharedRuleset
      : `v65-r${run.vocabRevision}-${rulesetHash(stableStringify({mode:run.mode,grade:run.grade,stages:run.stages}))}`;
    try{
      const r=await fetch('/api/rankings/submit',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({card_code:ADVENTURE_CONTEXT.card_code,mode:run.mode,
          grade:run.grade,vocab_pool:run.vocabPool,vocab_revision:run.vocabRevision,run_token:run.run_token,ruleset,score,completed:true,lead:run.lead||undefined,duel:duel||undefined})});
      const data=await r.json();if(run.mode==='shared')rankedPendingClear(run.run_token);if(!r.ok||!data.ok)throw Error(data.error||'Ranking save failed.');
      if(gameState==='victory'&&run.mode!=='normal')pushMsg('RANK SAVED'); // v169 Normal scores are not saved
      if(duel&&data.ranked)duelSaveGhost(data.ranked.rp,data.ranked.season,recording,duel.won); // v148.71 your duel becomes your ghost
      return {ok:true,token:run.run_token,mode:run.mode,ranked:data.ranked||null};
    }catch(e){
      // v148.90 the class Firebase hit its free daily limit: say so on the result screen
      if(/free Firebase limit/.test(String(e.message||'')))return {ok:false,quota:true,error:String(e.message)};
      if(gameState==='victory')pushMsg((run.mode==='normal'?'RUN NOT VERIFIED — ':'RANK NOT SAVED — ')+String(e.message||'').slice(0,70),true);}
  }

  // ---- Grade-specific and shared challenge rankings ----
  let rankingRequest=0;let stopLiveRankings=null;
  function closeRankings(){rankingRequest++;if(stopLiveRankings){stopLiveRankings();stopLiveRankings=null;}if(gameState==='modeselect'&&BGM_SLOT('rankings'))playMenuBgm('modeSelect');}
  let rankingMode='normal';
  // Only the three standard grades and shared challenge are shown as student filters.
  // The B-class vocabulary and separate rank records remain intact on the server.
  const PUBLIC_RANKING_GRADES=['1','2','3','all'];
  // v158.5 a teacher account (先生) also sees its own 先生 board
  const rankingGradeList=()=>assignedRankGrade==='t'?['1','2','3','t','all']:PUBLIC_RANKING_GRADES;
  const visibleRankingGrade=grade=>rankingGradeList().includes(grade)?grade:/^[123]b$/.test(grade)?'all':'1';
  let rankingGrade=visibleRankingGrade(assignedRankGrade||cleanClassYear(profile?.classYear));
  let lastStandardRankingGrade=/^[123]/.test(assignedRankGrade||'')?String(assignedRankGrade).charAt(0):'1';
  const rankingScore=n=>Math.max(0,Math.trunc(Number(n)||0)).toLocaleString();
  const rankingRank=n=>Number.isInteger(n)&&n>0?`#${n}`:'—';
  const rankingIconSrc=id=>{
    const icon=PROFILE_ICON_PRESETS.find(item=>item.id===id);
    return icon?icon.file:'icon01.webp';
  };
  function rankingIdentity(row,own=false){
    return `<span class="ranking-identity"><img class="ranking-avatar" data-rank-icon src="${escapeHtml(rankingIconSrc(row.icon_id))}" alt="" loading="lazy"><span class="ranking-name">${escapeHtml(row.name||'Player')}${own?'<span class="ranking-you">YOU</span>':''}</span></span>`;
  }
  function rankingsView(mode,grade,data=null,message=''){
    rankingMode=mode==='shared'?'shared':'normal';
    rankingGrade=visibleRankingGrade(grade);
    if(rankingGrade!=='all')lastStandardRankingGrade=rankingGrade;
    gameState='rankings';setInputsEnabled(false);showOverlay(true);
    overlayBox?.querySelector('.operator-showcase')?.remove();
    overlay.querySelector('.operator-selection-backdrop')?.remove();
    overlay.classList.remove('defeat-active');overlay.classList.add('mode-select-active');
    if(overlayBox){overlayBox.classList.remove('defeat-card','hearts-phase','modeSelectMenu','debugSmall');overlayBox.classList.add('rankings-card');}
    overlay.style.cursor='default';overlayTitle.textContent='RANKINGS';
    overlayDesc.textContent='';overlayHint.textContent='';countdownText.textContent='';overlayChoices.classList.add('show');
    const mine=data?.current||null,entries=Array.isArray(data?.entries)?data.entries:[];
    const top=entries.map(row=>{
      const own=mine&&row.public_id===mine.public_id;
      return `<div class="ranking-row${own?' mine':''}"><strong class="ranking-place">${escapeHtml(rankingRank(row.rank))}</strong>${rankingIdentity(row,own)}<strong class="ranking-points">${escapeHtml(rankingScore(row.score))}</strong></div>`;
    }).join('');
    const ownShown=mine&&entries.some(r=>r.public_id===mine.public_id);
    const own=mine&&!ownShown?`<div class="ranking-own"><strong>${escapeHtml(rankingRank(mine.rank))}</strong>${rankingIdentity(mine,true)}<strong>${escapeHtml(rankingScore(mine.score))}</strong></div>`:'';
    const gradeWarning=data?.assigned_grade===null&&rankingGrade!=='all'?'TEACHER: ASSIGN YOUR GRADE IN RANKING ADMIN':'';
    const notice=message||gradeWarning?`<div class="ranking-notice" role="status">${escapeHtml(message||gradeWarning)}</div>`:'';
    const empty=!entries.length&&!message?'<div class="ranking-empty">NO COMPLETED RUNS YET</div>':'';
    const description=rankingGrade==='all'?'ALL GRADES · IDENTICAL VOCAB & SETTINGS':(rankingGrade.endsWith('b')?'CLASS '+rankingGrade.toUpperCase():'GRADE '+rankingGrade)+' · COMPLETED RUNS ONLY';
    overlayChoices.innerHTML=`<div class="ranking-tabs">
       <button class="ranking-tab${rankingMode==='normal'?' active':''}" aria-pressed="${rankingMode==='normal'}" data-mode="normal" type="button">NORMAL</button>
      </div>
      <div class="ranking-grades">${rankingGradeList().map(y=>`<button type="button" class="ranking-grade${rankingGrade===y?' active':''}" aria-pressed="${rankingGrade===y}" data-grade="${y}">${y==='all'?'ALL GRADES':y==='t'?'先生':y+'年生'}</button>`).join('')}</div>
      <div class="ranking-meta">${description}${data?.ruleset?' · RULESET '+escapeHtml(data.ruleset.slice(-8)):''}</div>
      <div class="ranking-list">${top}${empty}</div>${own}${notice}
      ${rankingGrade==='all'?'<button class="ranking-action primary" type="button" data-play-shared>RANKED LOBBY</button>':''}
      <div class="ranking-actions"><button class="ranking-action" type="button" data-refresh>REFRESH</button><button class="ranking-action primary" type="button" data-back>← MODE SELECT</button></div>`;
    overlayChoices.querySelectorAll('[data-rank-icon]').forEach(img=>{
      img.addEventListener('error',()=>{img.src='icon01.webp';},{once:true});
    });
    overlayChoices.querySelectorAll('[data-mode]').forEach(btn=>btn.addEventListener('click',e=>{e.stopPropagation();void openRankings(btn.dataset.mode,rankingGrade==='all'?lastStandardRankingGrade:rankingGrade);}));
    overlayChoices.querySelectorAll('[data-grade]').forEach(btn=>btn.addEventListener('click',e=>{e.stopPropagation();void openRankings(btn.dataset.grade==='all'?'shared':rankingMode==='shared'?'normal':rankingMode,btn.dataset.grade);}));
    overlayChoices.querySelector('[data-play-shared]')?.addEventListener('click',e=>{e.stopPropagation();if(!featureOpen('ranked')){pushMsg('All Grades Challenge is coming soon.',true);return;}closeRankings();if(window.RPG_RANKED?.open){showOverlay(false);openRankedLobby();}else void startRankedWithSquad();});
    overlayChoices.querySelector('[data-refresh]')?.addEventListener('click',e=>{e.stopPropagation();void openRankings(rankingMode,rankingGrade);});
    overlayChoices.querySelector('[data-back]')?.addEventListener('click',e=>{e.stopPropagation();showModeSelectScreen();});
  }
  async function openRankings(mode='normal',grade=assignedRankGrade||cleanClassYear(profile?.classYear)){
    grade=visibleRankingGrade(grade);
    mode=grade==='all'?'shared':'normal';
    if(stopLiveRankings){stopLiveRankings();stopLiveRankings=null;}
    if(gameState==='modeselect')playMenuBgm('rankings');
    const req=++rankingRequest;rankingsView(mode,grade,null,'LOADING…');
    if(!rankIconInitialized)void initializeRankIcon();
    else queueRankIconSync();
    if(!ADVENTURE_CONTEXT.card_code){rankingsView(mode,grade,null,'ADVENTURE CARD REQUIRED');return;}
    try{
      const r=await fetch('/api/rankings',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({card_code:ADVENTURE_CONTEXT.card_code,mode,grade,limit:20})});
      const data=await r.json();if(!r.ok||!data.ok)throw Error(data.error||'Rankings unavailable.');
      if(req===rankingRequest){
        rankingsView(mode,grade,data,'');
        if(window.RPG_V66?.watchRankings){stopLiveRankings=window.RPG_V66.watchRankings(mode,grade,doc=>{
          if(req!==rankingRequest || gameState!=='rankings' || !doc || doc.ruleset!==data.expected_ruleset)return;
          const entries=(doc.entries||[]).map((item,i,all)=>({...item,rank:all.findIndex(e=>e.score===item.score)+1}));
          const mine=entries.find(e=>e.public_id===data.current?.public_id)||data.current;
          rankingsView(mode,grade,{...data,entries,current:mine,total:entries.length,ruleset:doc.ruleset||null},'');
        },data);}
      }
    }catch(err){
      if(req===rankingRequest){
        const errorText=String(err?.message||err||'').slice(0,170);
        const offline=!ADVENTURE_CONTEXT.online||window.RPG_V66_DISCONNECTED||!navigator.onLine;
        const reason=offline?'OFFLINE PRACTICE · RECONNECT AND SCAN YOUR CARD FOR LIVE RANKINGS':
          /Card not found|disabled|Register|session expired/i.test(errorText)?'CARD SESSION INVALID · RE-SCAN YOUR CARD':
          /index/i.test(errorText)?'RANKINGS INDEX MISSING · ASK TEACHER TO CHECK FIRESTORE INDEXES':
          /permission|denied/i.test(errorText)?'FIRESTORE PERMISSION DENIED · ASK TEACHER TO CHECK RULES':
          'RANKINGS UNAVAILABLE · '+(errorText||'RETRY WHEN CONNECTED');
        rankingsView(mode,grade,null,reason);
      }
    }
  }

  // ---- Profile modal ----
  let profileOverlayRequired = false;
  let profileOverlayOnDone = null;
  let selectedIconId = null;
  let profileCreateStep = "full";

  function setOverlayShow(el, show){
    if(!el) return;
    if(show){
      el.classList.add("show");
      el.setAttribute("aria-hidden", "false");
      el.style.cursor = "default";
    }else{
      el.classList.remove("show");
      el.setAttribute("aria-hidden", "true");
    }
  }
  function isOverlayShown(el){
    return !!(el && el.classList.contains("show"));
  }

  // The default character is the Adventure Card's player, not a separate named operator.
  // Read the current card identity each time so sharing a Chromebook never leaks a prior name.
  function adventurePlayerDisplayName(){
    const cardName = String(ADVENTURE_CONTEXT.name || "").trim();
    const localName = String(profile?.name || "").trim();
    return cardName || localName || "Player";
  }

  function emberMedia(s){return window.RPG_EMBER?.path(s)||s;}
  function getIntroCharacterMeta(){
    const charId = getSelectedOperator(); // Equipped operator is the only visual character selection.
    const map = {
      mc: { name: adventurePlayerDisplayName(), path: "assets/characters/mc.webp" },

    };
    // The player may feature any operator they have actually recruited.
    const owned = window.ADVENTURE_PLAYER?.recruitment?.owned || {};
    if(Object.prototype.hasOwnProperty.call(owned,charId) && /^[a-z][a-z0-9_]{0,39}$/.test(charId) && (window.RPG_SIM_MODE||(window.RPG_SEASON?.usable(charId)??!!(window.RPG_OPERATOR_PASSIVES?.RULES?.[charId]&&!window.RPG_OPERATOR_PASSIVES.RULES[charId].placeholder)))){
      map[charId] = {name:window.RPG_OPERATOR_PASSIVES?.RULES?.[charId]?.name||charId.replace(/_/g,' '),path:emberMedia(`assets/recruitment/${charId}.webp`)};
    }
    const meta = map[charId] || map.mc;
    return { id: map[charId] ? charId : "mc", name: meta.name, src: window.RPG_MEDIA?.url(meta.path) || meta.path };
  }

  function renderIntroCharacterFigure(){
    if(!introCharacterFigure) return;
    const meta = getIntroCharacterMeta();
    if(introCharacterFigure.dataset.sourceSrc !== meta.src) setImageSource(introCharacterFigure, meta.src);
    introCharacterFigure.dataset.characterId = meta.id;
  }

  function renderIntroProfileCard(){
    if(!introProfileCard || !introProfileIcon || !introProfileName || !introProfileLevel) return;

    const p = profile || null;
    const name = adventurePlayerDisplayName();
    const lvl = p ? levelFromXp(p.xp) : 1;

    // Always show the equipped operator, not the old editable Profile icon.
    const src = equippedOperatorIconSrc();

    if(introProfileName.textContent !== name) introProfileName.textContent = name;
    const lvlText = `Lv.${lvl}`;
    if(introProfileLevel.textContent !== lvlText) introProfileLevel.textContent = lvlText;
    if(introProfileExp){
      const xp = Math.max(0, Math.trunc(Number(p && p.xp) || 0));
      const nextBase = xpNeededToReachLevel(lvl + 1);
      const xt = `EXP: ${xp}/${nextBase}`;
      if(introProfileExp.textContent !== xt) introProfileExp.textContent = xt;
    }
    if(introProfileIcon.dataset.sourceSrc !== src) setImageSource(introProfileIcon, src);
    if(introProfileSelected){
      const charMeta = getIntroCharacterMeta();
      const selectedName = charMeta.id === 'mc' ? charMeta.name : String(charMeta.name).toUpperCase();
      const selectedText = `EQUIPPED / ${selectedName}`;
      if(introProfileSelected.textContent !== selectedText) introProfileSelected.textContent = selectedText;
    }
    renderIntroCharacterFigure();

    // Show/hide: show if we have any profile object (or always show as default)
    introProfileCard.setAttribute("aria-hidden", "false");
  }

  function renderProfileHeader(){
    // Only update if needed (avoid extra DOM churn)
    if(!playerLabel) return;

    syncCoreAchievementsFromFlags();

    const p = profile;
    const name = adventurePlayerDisplayName();
    const lvl = p ? levelFromXp(p.xp) : 1;

    // Name + level
    const label = name;
    const labelText = label;
    if(playerLabel.textContent !== labelText) playerLabel.textContent = labelText;

    if(playerLevelText){
      const lt = name ? `Lv.${lvl}` : "";
      if(playerLevelText.textContent !== lt) playerLevelText.textContent = lt;
    }

    // EXP progress (toward next level)
    if(playerExpText){
      if(p){
        const xp = Math.max(0, Math.trunc(Number(p && p.xp) || 0));
        const nextBase = xpNeededToReachLevel(lvl + 1);
        const xt = `EXP: ${xp}/${nextBase}`;
        if(playerExpText.textContent !== xt) playerExpText.textContent = xt;
      }else{
        if(playerExpText.textContent !== "") playerExpText.textContent = "";
      }
    }

    // Player HUD portrait is always the equipped operator's face icon.
    if(playerIconEl){
      const src = equippedOperatorIconSrc();
      if(playerIconEl.dataset.sourceSrc !== src){
        setImageSource(playerIconEl,src,{onerror:()=>{
          const fallback='assets/profile-icons/mc.webp';
          if(src!==fallback)setImageSource(playerIconEl,fallback);
        }});
      }
    }
    try{ renderIntroProfileCard(); }catch(_){/* ignore */}

  }

  function renderIconGrid(){
    if(!profileIconGrid) return;

    const work = profile || createDefaultProfile();
    const owned = new Set(work.unlockedIcons || []);
    const current = selectedIconId || work.iconId || "icon01";
    const coinsNow = Math.max(0, Math.trunc(Number(work.coins) || 0));
    if(profileCoinsValue) profileCoinsValue.textContent = fmtCoins(coinsNow);

    profileIconGrid.innerHTML = "";
    for(const icon of PROFILE_ICON_PRESETS){
      const price = Math.max(0, Math.trunc(Number(icon.price) || 0));
      const isOwned = owned.has(icon.id) || !!icon.starter;

      // Limited-event reward icons are completely hidden until earned.
      if(icon.hiddenUntilOwned && !isOwned) continue;

      // First-time profile creation should only show icons the student can already use.
      // The full icon list/shop is still shown when they open Profile later.
      if(profileOverlayRequired && !isOwned) continue;

      const canAfford = (price <= 0) || (coinsNow >= price);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "iconBtn" + (icon.id === current ? " selected" : "");
      btn.dataset.iconId = icon.id;

      // If not owned, show as locked but still clickable (click buys).
      if(!isOwned){
        btn.title = canAfford ? `Buy for ${fmtCoins(price)} coins` : `Need ${fmtCoins(price)} coins`;
        btn.style.opacity = canAfford ? "1" : ".55";
      }else{
        btn.title = icon.id;
      }

      const img = document.createElement("img");
      img.className = "iconImg pixel";
      img.alt = icon.id;
      setImageSource(img, icon.file);
      img.addEventListener("error", () => {
        try{
          img.remove();
          const fallback = document.createElement("div");
          fallback.textContent = icon.short || "??";
          fallback.style.fontWeight = "1000";
          fallback.style.color = "var(--gold)";
          fallback.style.fontSize = "16px";
          btn.appendChild(fallback);
        }catch(_){/* ignore */}
      });
      btn.appendChild(img);

      // Price / owned label (kept in-flow to avoid clipping into neighbors)
      if(!isOwned && price > 0){
        const tag = document.createElement("div");
        tag.className = "iconPriceTag";
        tag.textContent = `BUY ${fmtCoins(price)}`;
        btn.appendChild(tag);

        if(!canAfford){
          const note = document.createElement("div");
          note.className = "iconLockedNote";
          note.textContent = "Not enough";
          btn.appendChild(note);
        }
      }

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if(!profile) return;

        const ownedNow = new Set(profile.unlockedIcons || []);
        const alreadyOwned = ownedNow.has(icon.id) || !!icon.starter;

        if(alreadyOwned){
          selectedIconId = icon.id;
          renderIconGrid();
          return;
        }

        const cost = Math.max(0, Math.trunc(Number(icon.price) || 0));
        if(cost <= 0){
          // Free icon
          ensureIconUnlocked(icon.id);
          selectedIconId = icon.id;
          try{ requestCloudCheckpointSave("icon-unlocked"); }catch(_){/* ignore */}
          renderIconGrid();
          return;
        }

        if(!spendCoins(cost)){
          if(profileHint) profileHint.textContent = `Coins が足りません（必要: ${fmtCoins(cost)}）`;
          return;
        }

        // Mark owned + auto-select
        ensureIconUnlocked(icon.id);
        selectedIconId = icon.id;
        try{ requestCloudCheckpointSave("icon-purchased"); }catch(_){/* ignore */}
        if(profileHint) profileHint.textContent = `購入しました！ (${fmtCoins(cost)} coins)`;
        renderIconGrid();
      });

      profileIconGrid.appendChild(btn);
    }
  }

  function validateProfileAccountStep(){
    if(!profile) profile = createDefaultProfile();

    const name = String(profileNameInput ? profileNameInput.value : "").trim();
    if(name.length <= 0){
      if(profileHint) profileHint.textContent = "Username を入力してください";
      setCloudStatus("Username is required.", true);
      return false;
    }
    if(name.length > 16){
      if(profileHint) profileHint.textContent = "Username は16文字以内です";
      setCloudStatus("Username must be 16 characters or fewer.", true);
      return false;
    }

    profile.name = name;
    // QR card identity replaces the old Google account/password scheme.
    profile.cloudId = "";
    profile.cloudPin = "";
    if(profileHint) profileHint.textContent = "";
    setCloudStatus(cloudSyncEnabled()
      ? "Account set. Choose an icon next."
      : "Account set. Cloud sync is not set up yet.", !cloudSyncEnabled());
    return true;
  }

  function setProfileCreateStep(step){
    profileCreateStep = step || "full";
    const required = !!profileOverlayRequired;
    const accountOnly = required && profileCreateStep === "account";
    const iconOnly = required && profileCreateStep === "icon";

    if(profileAccountStep) profileAccountStep.classList.toggle("hidden", iconOnly);
    if(profileIconStep) profileIconStep.classList.toggle("hidden", accountOnly);

    if(profileNextBtn) profileNextBtn.style.display = accountOnly ? "" : "none";
    if(profileBackBtn) profileBackBtn.style.display = iconOnly ? "" : "none";
    if(profileSaveBtn){
      profileSaveBtn.style.display = accountOnly ? "none" : "";
      profileSaveBtn.textContent = required ? "Create Profile" : "Save";
    }
    if(profileCloudSaveBtn) profileCloudSaveBtn.style.display = accountOnly ? "none" : "";
    if(profileCloudLoadBtn) profileCloudLoadBtn.style.display = accountOnly ? "" : "";
    if(profileCancelBtn) profileCancelBtn.style.display = required ? "none" : "";

    if(profileTitle) profileTitle.textContent = required
      ? (accountOnly ? "CREATE PROFILE" : "CHOOSE ICON")
      : "PROFILE";
    if(profileDesc) profileDesc.textContent = required
      ? (accountOnly
          ? "First, enter your Username and Password."
          : "Next, choose your starter icon.")
      : "";
    if(profileHint) profileHint.textContent = "";

    if(accountOnly && profileNameInput){
      try{ setTimeout(() => profileNameInput.focus(), 0); }catch(_){/* ignore */}
    }
  }

  function closeProfileModal(){
    setOverlayShow(profileOverlay, false);
    profileOverlayRequired = false;
    profileOverlayOnDone = null;
    profileCreateStep = "full";
  }

  function commitProfileFromModal(){
    if(!profile) profile = createDefaultProfile();

    if(profileOverlayRequired && profileCreateStep === "account"){
      if(validateProfileAccountStep()){
        setProfileCreateStep("icon");
        renderIconGrid();
      }
      return false;
    }

    if(!validateProfileAccountStep()) return false;
    const name = String(profileNameInput ? profileNameInput.value : "").trim();

    // Ensure selected icon is selectable
    const iconId = String(selectedIconId || profile.iconId || "icon01");
        const owned = new Set(profile.unlockedIcons || []);
    const iconDef2 = PROFILE_ICON_PRESETS.find(x=>x.id===iconId);
    const isOwned = owned.has(iconId) || (iconDef2 && iconDef2.starter);
    if(!isOwned){
      if(profileHint) profileHint.textContent = "そのアイコンは購入してください";
      return false;
    }
const iconDef = PROFILE_ICON_PRESETS.find(x=>x.id===iconId) || PROFILE_ICON_PRESETS[0];
    // Save
    profile.name = name;
    profile.iconId = iconId;
    profile.classYear = applyClassYearToVocab(profile.classYear || activeClassYear || DEFAULT_CLASS_YEAR);
    ensureIconUnlocked(iconId);
    syncCloudFieldsIntoProfile();

    profile.updatedAt = Date.now();
    saveProfile(profile);
    // Classroom flow: if a Password is entered, the normal Save button also saves/updates the cloud profile.
    try{
      if(cleanCloudPin(profile.cloudPin || "")) requestCloudCheckpointSave("profile-saved");
    }catch(_){/* ignore */}

    renderProfileHeader();

    const cb = profileOverlayOnDone;
    closeProfileModal();
    if(cb) cb();
    return true;
  }
  
  function closeAchievementsModal(){
    setOverlayShow(achOverlay, false);
  }

  // Click outside to close (if allowed)
  if(profileOverlay){
    profileOverlay.addEventListener("click", (e) => {
      if(e.target !== profileOverlay) return;
      if(profileOverlayRequired) return;
      closeProfileModal();
    });
  }
  if(achOverlay){
    achOverlay.addEventListener("click", (e) => {
      if(e.target !== achOverlay) return;
      closeAchievementsModal();
    });
  }
  if(profileNextBtn) profileNextBtn.addEventListener("click", (e)=>{
    e.stopPropagation();
    if(validateProfileAccountStep()){
      setProfileCreateStep("icon");
      renderIconGrid();
    }
  });
  if(profileBackBtn) profileBackBtn.addEventListener("click", (e)=>{
    e.stopPropagation();
    if(profileOverlayRequired) setProfileCreateStep("account");
  });
  if(profileSaveBtn) profileSaveBtn.addEventListener("click", (e)=>{ e.stopPropagation(); commitProfileFromModal(); });
  if(profileCancelBtn) profileCancelBtn.addEventListener("click", (e)=>{ e.stopPropagation(); closeProfileModal(); });
  if(profileCloudSaveBtn) profileCloudSaveBtn.addEventListener("click", (e)=>{
    e.stopPropagation();
    saveProfileToCloud(true);
  });
  if(profileCloudLoadBtn) profileCloudLoadBtn.addEventListener("click", (e)=>{
    e.stopPropagation();
    loadProfileFromCloud();
  });
  if(achCloseBtn) achCloseBtn.addEventListener("click", (e)=>{ e.stopPropagation(); closeAchievementsModal(); });

  // ESC should close these modals first (without pausing/resuming etc.)
  window.addEventListener("keydown", (e) => {
    if(e.key !== "Escape") return;
    if(isOverlayShown(profileOverlay)){
      if(!profileOverlayRequired){
        e.preventDefault(); e.stopPropagation();
        closeProfileModal();
      }
      return;
    }
    if(isOverlayShown(achOverlay)){
      e.preventDefault(); e.stopPropagation();
      closeAchievementsModal();
      return;
    }
  }, true);

  // Allow quick reset during non-typing overlay states (prevents the need for an on-overlay Reset button).
  window.addEventListener("keydown", (e) => {
    if(!(e.key === "r" || e.key === "R")) return;
    // Only when the main game overlay is shown (not Profile/Achievements) and we're not in Mode Select.
    if(!isOverlayShown(overlay)) return;
    if(isOverlayShown(profileOverlay) || isOverlayShown(achOverlay)) return;
    if(gameState === "modeselect") return;

    // These states are safe to reset from (no active typing input).
    const okStates = ["dialogue", "stageclear", "victory", "paused"];
    if(!okStates.includes(gameState)) return;

    e.preventDefault();
    e.stopPropagation();
    resetGame(false);
  }, true);
  const stageNameEl = document.getElementById("stageName");
  const bossNameEl = document.getElementById("bossName");

  const bossFill = document.getElementById("bossFill");
  const bossHpText = document.getElementById("bossHpText");

  const playerFill = document.getElementById("playerFill");
  const playerBonusFill = document.getElementById("playerBonusFill");
  const playerMeter = document.getElementById("playerMeter");
  const playerHpText = document.getElementById("playerHpText");
  const mistakesText = document.getElementById("mistakesText");

  const continuesText = document.getElementById("continuesText");
  const scoreModeLabel = document.getElementById("scoreModeLabel");
  const scoreText = document.getElementById("scoreText");
  const bestScoreText = document.getElementById("bestScoreText");
  const scorePenaltyText = document.getElementById("scorePenaltyText");

  const msgBox = document.getElementById("msgBox");
  const answerForm = document.getElementById("answerForm");
  const answerInput = document.getElementById("answerInput");
  // v148.81 the first keystroke of each word starts the duel typing-speed clock
  answerInput?.addEventListener('input',()=>{if(duelMeter&&answerInput.value)duelMeter.key(performance.now());},{passive:true});

  const startCmd = document.getElementById("startCmd");
  const pauseCmd = document.getElementById("pauseCmd");
  const pauseCmdText = document.getElementById("pauseCmdText");
  const resetCmd = document.getElementById("resetCmd");
  const runCmd = document.getElementById("runCmd");
  const profileCmd = document.getElementById("profileCmd");
  const achievementsCmd = document.getElementById("achievementsCmd");

  const bgmVol = document.getElementById("bgmVol");
  const bgmVolText = document.getElementById("bgmVolText");
  const bgmMuteBtn = document.getElementById("bgmMuteBtn");

  function showOverlay(show){
    overlay.classList.toggle("show", show);
    syncOverlayState(show);
    // Only Mode Select gets the full-screen background. Dialogue and battle
    // overlays retain their original translucent behavior.
    if(!show) overlay.classList.remove("mode-select-active", "defeat-active");
    if(!show && overlayBox){
      overlayBox.classList.remove("modeSelectMenu", "defeat-card", "hearts-phase", "rankings-card");
      overlayBox.querySelector('.operator-showcase')?.remove();
      overlay.querySelector('.operator-selection-backdrop')?.remove();
    }
    // Ensure the overlay is always the top-most interactive layer.
    // (Some browsers create tricky stacking contexts with transformed elements.)
    const bf = document.getElementById("battlefield");
    if(bf) bf.classList.toggle("overlayOpen", !!show);
  }
  // Exposes the current screen (dialogue, countdown, paused, stageclear, victory,
  // continuePrompt, modeselect...) to CSS so themes can lay each one out differently.
  function syncOverlayState(show=true){
    try{ overlay.dataset.state = show ? String(gameState || "") : ""; }catch(_){/* gameState not ready yet */}
  }
  function setOverlayText(title, desc, hint){
    syncOverlayState(true);
    overlayBox?.querySelector('.operator-showcase')?.remove();
    overlay.querySelector('.operator-selection-backdrop')?.remove();
    overlay.classList.remove("mode-select-active", "defeat-active");
    if(overlayBox) overlayBox.classList.remove("defeat-card", "hearts-phase", "rankings-card");
    overlayTitle.textContent = title;
    overlayDesc.textContent = desc;
    overlayHint.textContent = hint;
    countdownText.textContent = "";
    overlayChoices.classList.remove("show");
    overlayChoices.innerHTML = "";
    if(overlayBox) overlayBox.classList.remove("debugSmall", "modeSelectMenu");
    overlay.style.cursor = "pointer";
  }
  function setOverlayTitleStageClear(stageName){
    overlayTitle.innerHTML = `<span class="stageClearSlide">${escapeHtml(stageName)} Clear</span>`;
  }

  function pushMsg(text, muted=false){
    const div = document.createElement("div");
    div.textContent = text;
    if(muted) div.className = "muted";
    msgBox.appendChild(div);
    while(msgBox.children.length > 8) msgBox.removeChild(msgBox.firstChild);
    // v148.34: scroll once per frame instead of forcing a layout for every message.
    if(!pushMsg.raf)pushMsg.raf=requestAnimationFrame(()=>{pushMsg.raf=0;msgBox.scrollTop=msgBox.scrollHeight;});
  }

  function showStage5Timer(show){
    stage5Timer.classList.toggle("show", !!show);
  }

  function updateStage5Timer(){
    // Stage 5 no longer uses a BGM-remaining timer.
    showStage5Timer(false);
  }

  let bossBubbleTimer = null;
  function showBossBubble(text, ms=4000){
    if(bossBubbleTimer){ clearTimeout(bossBubbleTimer); bossBubbleTimer = null; }
    bossBubble.textContent = text;
    bossBubble.classList.add("show");
    bossBubbleTimer = setTimeout(() => {
      bossBubble.classList.remove("show");
      bossBubble.textContent = "";
      bossBubbleTimer = null;
    }, ms);
  }
  function hideBossBubble(){
    if(bossBubbleTimer){ clearTimeout(bossBubbleTimer); bossBubbleTimer = null; }
    bossBubble.classList.remove("show");
    bossBubble.textContent = "";
  }

// v148.22: `let` so a track change can hand the old element to a fade-out and continue on a fresh one.
let bgm = new Audio();window.RPG_SCHOOL?.track(bgm);
  bgm.preload = "metadata";
  bgm.loop = true;

  let currentBgm = "";
  let isMuted = false;
  let lastVol = 0.35;
  let sleepyBgmGain = 1; // Temporary chapter Sleepy reduction, independent of user volume / mute.
  // v148.22 Smooth transitions: the outgoing track fades out while the next one fades in.
  const BGM_FADE_MS = 900;
  // Listeners that must follow the music to every new element (see retireBgm).
  const bgmKeepListeners=[];
  function onBgm(type,fn){bgmKeepListeners.push([type,fn]);bgm.addEventListener(type,fn);}
  let bgmFadeGain = 1, bgmFadeTimer = 0;
  function syncBgmVolume(){
    try{ bgm.volume = Math.min(1, Math.max(0, lastVol * sleepyBgmGain * bgmFadeGain)); }catch(_){/* ignore */}
  }
  function fadeInBgm(){
    clearInterval(bgmFadeTimer);bgmFadeGain=0;syncBgmVolume();
    const start=performance.now();
    bgmFadeTimer=setInterval(()=>{
      bgmFadeGain=Math.min(1,(performance.now()-start)/BGM_FADE_MS);syncBgmVolume();
      if(bgmFadeGain>=1){clearInterval(bgmFadeTimer);bgmFadeTimer=0;}
    },40);
  }
  // v148.23: fade the current track down, then pause it (game pause). Resuming fades it back in.
  function fadeOutAndPauseBgm(ms=350){
    clearInterval(bgmFadeTimer);
    if(bgm.paused){bgmFadeTimer=0;return;}
    const el=bgm,from=bgmFadeGain,start=performance.now();
    bgmFadeTimer=setInterval(()=>{
      if(bgm!==el){clearInterval(bgmFadeTimer);bgmFadeTimer=0;return;}
      bgmFadeGain=Math.max(0,from*(1-(performance.now()-start)/ms));syncBgmVolume();
      if(bgmFadeGain<=0){clearInterval(bgmFadeTimer);bgmFadeTimer=0;try{el.pause();}catch(_){}}
    },30);
  }
  // Fade the playing element out on its own and continue with a fresh element.
  function retireBgm(){
    const old=bgm;
    const playing=!old.paused&&!!old.getAttribute?.('src');
    if(!playing){try{old.pause();old.removeAttribute('src');old.load();}catch(_){}return false;}
    const fresh=new Audio();window.RPG_SCHOOL?.track(fresh);fresh.preload='metadata';fresh.loop=old.loop;fresh.muted=old.muted;
    for(const [type,fn] of bgmKeepListeners){old.removeEventListener(type,fn);fresh.addEventListener(type,fn);}
    bgm=fresh;
    const from=Number.isFinite(old.volume)?old.volume:0,start=performance.now();
    const t=setInterval(()=>{
      const k=Math.min(1,(performance.now()-start)/BGM_FADE_MS);
      try{old.volume=Math.max(0,from*(1-k));}catch(_){}
      if(k>=1){clearInterval(t);try{old.pause();old.removeAttribute('src');old.load();}catch(_){}}
    },40);
    return true;
  }
  function setSleepyBgmGain(gain){
    const next = Number.isFinite(gain) ? Math.max(0,Math.min(1,gain)) : 1;
    if(Math.abs(next-sleepyBgmGain)<0.001)return;
    sleepyBgmGain=next;syncBgmVolume();
  }

  let savedBgmState = null;
  function saveBgmState(){
    savedBgmState = {
      src: currentBgm || (bgm.currentSrc || ""),
      time: Number.isFinite(bgm.currentTime) ? bgm.currentTime : 0,
      loop: !!bgm.loop
    };
  }
  function restoreBgmState(){
    if(!savedBgmState || !savedBgmState.src) return;
    const {src, time, loop} = savedBgmState;
    setBgm(src, loop);
    try{ bgm.currentTime = Math.max(0, time || 0); }catch(_){}
    savedBgmState = null;
  }

  function pushAudioHintOnce(msg){
    pushMsg(msg || "⚠️ Safari/iOS：自動再生がブロックされる場合があります。音が出ない時はSTARTを押してからUNMUTEを押してください", true);
  }

  function setBgmVolume(v01){
    const v = Math.max(0, Math.min(1, v01));
    lastVol = v;
    // Always keep the real volume in sync; muting is handled via bgm.muted.
    syncBgmVolume();
    try{ bgm.muted = !!isMuted; }catch(_){/* ignore */}
    bgmVol.value = String(Math.round(v * 100));
    bgmVolText.textContent = `${Math.round(v * 100)}%`;
  }
  function toggleMute(){
    isMuted = !isMuted;
    try{ bgm.muted = !!isMuted; }catch(_){/* ignore */}
    globalThis.RPG_SFX?.setMuted?.(isMuted); // v148.41
    syncBgmVolume();
    bgmMuteBtn.textContent = isMuted ? "UNMUTE" : "MUTE";
    // Helpful on iOS/Safari: unmuting is a user gesture, so retry play.
    if(!isMuted) tryPlayBgm();
  }
  async function tryPlayBgm(){
    if((bgm.paused||bgmFadeGain<1)&&bgm.getAttribute?.('src'))fadeInBgm(); // v148.23: (re)starting music always fades in (and cancels a fade-out)
    try{
      // If the track ended (non-loop), rewind so play() can restart.
      try{
        if(Number.isFinite(bgm.duration) && bgm.duration > 0){
          if(bgm.ended || bgm.currentTime >= bgm.duration - 0.05){
            bgm.currentTime = 0;
          }
        }
      }catch(_){/* ignore */}

      // Keep element mute state consistent with the UI state.
      try{ bgm.muted = !!isMuted; }catch(_){/* ignore */}
      if(!isMuted) syncBgmVolume();

      const p = bgm.play();
      if(p && typeof p.catch === "function"){
        p.catch((err) => {
          // Only an autoplay-policy block warrants the muted fallback. An AbortError just
          // means pause()/a new src interrupted this play(); forcing mute (and starting
          // muted playback) there would silence BGM the player never muted.
          if(err && err.name && err.name !== "NotAllowedError") return;
          // Fallback: try muted autoplay (often allowed) so BGM can begin immediately.
          try{
            const prevUserMuted = isMuted;
            const prevMutedProp = bgm.muted;

            // Force muted playback and reflect it in UI so UNMUTE works.
            isMuted = true;
            bgmMuteBtn.textContent = "UNMUTE";
            bgm.muted = true;
            syncBgmVolume();

            const p2 = bgm.play();
            if(p2 && typeof p2.catch === "function"){
              p2.catch(() => {
                // Restore previous state if even muted autoplay was blocked.
                isMuted = prevUserMuted;
                bgmMuteBtn.textContent = prevUserMuted ? "UNMUTE" : "MUTE";
                bgm.muted = prevMutedProp;
                if(!prevUserMuted) syncBgmVolume();
                pushAudioHintOnce();
              });
            }else{
              // muted autoplay likely succeeded
              pushAudioHintOnce("🔇 自動再生がブロックされました（ミュートで再生中）。音を出すにはUNMUTEしてください");
            }
          }catch(_){
            pushAudioHintOnce();
          }
        });
      }
    }catch(_){
      pushAudioHintOnce();
    }
  }
  
  // iOS/iPad Safari sometimes treats later async BGM starts as "autoplay" and forces mute.
  // When we have a REAL user gesture (tap/click), use this helper to start BGM with sound.
  function tryPlayBgmFromGesture(){
    if((bgm.paused||bgmFadeGain<1)&&bgm.getAttribute?.('src'))fadeInBgm(); // v148.23
    // Explicit user intent: default to unmuted.
    isMuted = false;
    bgmMuteBtn.textContent = "MUTE";
    syncBgmVolume();

    // If the track ended (non-loop), rewind so play() can restart.
    try{
      if(Number.isFinite(bgm.duration) && bgm.duration > 0){
        if(bgm.ended || bgm.currentTime >= bgm.duration - 0.05){
          bgm.currentTime = 0;
        }
      }
    }catch(_){/* ignore */}

    // Workaround: start muted, then immediately unmute in the same gesture tick.
    // This improves the success rate of audible playback on iOS Safari.
    try{
      try{ bgm.muted = true; }catch(_){/* ignore */}
      const p = bgm.play();
      try{ bgm.muted = false; }catch(_){/* ignore */}
      if(p && typeof p.catch === "function"){
        p.catch((err) => {
          if(err && err.name === "AbortError") return; // interrupted, not blocked
          pushAudioHintOnce("⚠️ iPad/Safari：音が出ない時は、もう一度画面をタップしてからMUTE/UNMUTEを押してください");
        });
      }
    }catch(_){
      pushAudioHintOnce("⚠️ iPad/Safari：音が出ない時は、もう一度画面をタップしてからMUTE/UNMUTEを押してください");
    }
  }

function setBgm(src, loop=true, autoplay=true){
    const asset = window.RPG_MEDIA?.classify(src);
    if(!src || (asset && !asset.present)){ bgm.loop = !!loop; stopBgm(); return; }
    const url = asset?.url || src;
    if(currentBgm !== src){
      setSleepyBgmGain(1);
      currentBgm = src;
      // v148.22: cross-fade (old track fades out on its own element, the new one fades in).
      retireBgm();
      fadeInBgm();
      bgm.src = url;
      bgm.currentTime = 0;
      try{ bgm.load(); }catch(_){/* ignore */}
    }
    bgm.loop = !!loop;
    if(autoplay) tryPlayBgm();
  }
  // ---- v148.20 Menu music (bgm-slots.js). A menu track keeps playing from the title screen
  // through Mode Select and the menu panels; an empty slot keeps the current menu track.
  const BGM_SLOT=k=>{const v=window.RPG_BGM_SLOTS?.[k];return typeof v==='string'?v:'';};
  const MENU_SLOTS=['title','modeSelect','adventure','battlePass','rankings','ranked'];
  const isMenuTrack=src=>!!src&&MENU_SLOTS.some(k=>BGM_SLOT(k)===src);
  let menuBgmWaiting=false;
  // Browsers only allow sound after a click / key press. If playing is blocked, start on the next one.
  function menuBgmOnGesture(){
    if(menuBgmWaiting)return;menuBgmWaiting=true;
    const kinds=['pointerdown','keydown','touchstart'];
    const go=()=>{menuBgmWaiting=false;for(const k of kinds)document.removeEventListener(k,go,true);if(currentBgm&&bgm.paused&&isMenuTrack(currentBgm))tryPlayBgm();};
    for(const k of kinds)document.addEventListener(k,go,true);
  }
  function quietPlayBgm(){
    if(bgm.paused||bgmFadeGain<1)fadeInBgm(); // v148.23
    try{
      bgm.muted=!!isMuted;syncBgmVolume();
      const p=bgm.play();
      p?.catch?.(e=>{if(e?.name==='NotAllowedError')menuBgmOnGesture();});
    }catch(_){menuBgmOnGesture();}
  }
  function playMenuBgm(slot='modeSelect'){
    if(window.RPG_SIM_MODE)return;
    const own=BGM_SLOT(slot);
    const src=own||(isMenuTrack(currentBgm)?currentBgm:BGM_SLOT('modeSelect'));
    if(!src)return;
    if(currentBgm===src){if(bgm.paused)quietPlayBgm();return;}
    setBgm(src,true,false);quietPlayBgm();
  }
  window.RPG_MENU_BGM=playMenuBgm;
  // Back from Recruitment / Collection (page restored from the browser cache): resume the menu music.
  window.addEventListener('pageshow',e=>{
    if(!e.persisted||gameState!=='modeselect')return;
    if(Number(ADVENTURE_CONTEXT.tutorial?.version)===0){
      // An old menu restored by Back can predate the ten-pull.
      try{sessionStorage.setItem('rpgReturnToAdventureModeSelect','1');}catch(_){}
      location.reload();return;
    }
    playMenuBgm('modeSelect');
  });
  // Recruitment brings its own music: stop the menu track first.
  window.RPG_MENU_BGM_STOP=()=>{if(isMenuTrack(currentBgm))stopBgm();};
  // v148.23: leaving for another page (Collection, Tutorial…) fades the music out first.
  function leaveWithMusicFade(url,ms=450){
    const current=window.RPG_MOTION?.leave(url);
    if(current===false)return;
    globalThis.RPG_SFX?.pageLeave?.(); // v148.43
    if(bgm.paused||!bgm.getAttribute?.('src')){location.assign(url);return;}
    fadeOutAndPauseBgm(ms);setTimeout(()=>{if(!current||current())location.assign(url);},ms+30);
  }
  window.RPG_MUSIC_LEAVE=url=>{leaveWithMusicFade(url);return true;};
  // Same for ordinary links to other pages (Recruitment links are handled by its intro cover).
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest?.('a[href]');if(!a||a.target&&a.target!=='_self'||a.hasAttribute('download'))return;
    const href=a.getAttribute('href')||'';
    if(!/^[\w-]+\.html(?:[?#].*)?$/.test(href)||/^recruitment\.html/.test(href))return;
    if(bgm.paused||!bgm.getAttribute?.('src'))return;
    e.preventDefault();leaveWithMusicFade(href);
  });
  function stopBgm(){
    setSleepyBgmGain(1);
    currentBgm = "";
    // v148.22: a playing track fades out instead of cutting off.
    retireBgm();
  }

  // ---- Intro start screen (pre-menu) ----
  // Replace these drop-in filenames anytime you want by overwriting the files in the same folder.
  
  const INTRO_BGM_LOCKED = "";
  const INTRO_BGM_UNLOCKED = "";

  const introOverlay = document.getElementById("introOverlay");
  const introBg = document.getElementById("introBg");
  const introBadge = document.getElementById("introBadge");
  const introStartBtn = document.getElementById("introStartBtn");
  const introNote = document.getElementById("introNote");

  // Center profile display on startup screen
  const introProfileCard = document.getElementById("introProfileCard");
  const introProfileIcon = document.getElementById("introProfileIcon");
  const introProfileName = document.getElementById("introProfileName");
  const introProfileLevel = document.getElementById("introProfileLevel");
  const introProfileExp = document.getElementById("introProfileExp");
  const introProfileSelected = document.getElementById("introProfileSelected");
  const introCharacterFigure = document.getElementById("introCharacterFigure");

  let introTimer = null;
  let introState = "idle"; // "idle" -> "loading" -> "ready"
  let introShownOnce = false;
  let introBgmErrorHandler = null;

  // ---- Intro unlocked BG glitch reveal ----
  let introIsUnlocked = false;

  let introRevealActive = false;
  let introRevealRAF = null;
  let introPulseTimer = null;
  let introPulseCleanupTimer = null;
   // eased 0..1

  function stopIntroBgGlitch(){
    introRevealActive = false;
    if(introRevealRAF){ cancelAnimationFrame(introRevealRAF); introRevealRAF = null; }
    if(introPulseTimer){ clearTimeout(introPulseTimer); introPulseTimer = null; }
    if(introPulseCleanupTimer){ clearTimeout(introPulseCleanupTimer); introPulseCleanupTimer = null; }
    introBg.classList.remove("introGlitching", "introGlitchPulse");
    introBg.style.removeProperty("--gX");
    introBg.style.removeProperty("--gY");
    introBg.style.removeProperty("--gSkew");
    introBg.style.removeProperty("--gShiftX");
  }
  

  // v148.17 Title screen states: "loading" (picture + player data) -> "ready" (GAME START).
  const introStatusText = document.getElementById("introStatusText");
  function setIntroStatus(text){ if(introStatusText) introStatusText.textContent = String(text||""); }
  function setIntroState(state){
    introState = state;
    try{ introOverlay.dataset.state = state; }catch(_){ }
    introStartBtn.textContent = "GAME START";
    introStartBtn.disabled = state !== "ready";
    if(state === "ready") introNote.textContent = introNote.textContent || "";
  }

  // Random title illustration. The screen waits for it at most INTRO_ART_WAIT_MS so a slow
  // connection never blocks GAME START; the picture fades in whenever it arrives.
  const INTRO_ART_WAIT_MS = 1600;
  let introArtToken = 0;
  async function loadIntroTitleArt(){
    const token = ++introArtToken;
    introBg.classList.remove("introArtReady");
    setIntroStatus("Loading title illustration");
    let art = null;
    try{ art = await window.RPG_LOADING?.title?.(); }catch(_){ art = null; }
    if(token !== introArtToken) return;
    if(!art){ return; }
    introBg.dataset.art = art.path;
    const reveal = ok => {
      if(token !== introArtToken || !ok) return;
      introBg.style.setProperty("--introBg", `url("${art.url}")`);
      introBg.style.backgroundImage = `url("${art.url}")`;
      introBg.classList.add("introArtReady");
    };
    const ready = Promise.resolve(art.ready).then(ok => { reveal(ok); return ok; }, () => false);
    await Promise.race([ready, new Promise(r => setTimeout(r, INTRO_ART_WAIT_MS))]);
  }

  async function runIntroTitleSequence(){
    setIntroState("loading");
    const token = introArtToken + 1;
    await loadIntroTitleArt();
    if(token !== introArtToken || !introOverlay.classList.contains("show")) return;
    setIntroStatus("Starting user info analysis");
    await new Promise(r => setTimeout(r, 350));
    if(token !== introArtToken || !introOverlay.classList.contains("show")) return;
    let name = "";
    try{ name = String(adventurePlayerDisplayName() || "").trim(); }catch(_){ name = ""; }
    const offline = !!window.RPG_OFFLINE_SESSION || window.RPG_V66_DISCONNECTED === true;
    setIntroStatus(offline ? "Offline session ready" : (name ? `Welcome back, ${name}` : "User data ready"));
    setIntroState("ready");
  }

  function showIntroStartScreen(force=false){
    if(introShownOnce && !force) return;
    introShownOnce = true;

    const normalDone = loadNormalCleared();
    introIsUnlocked = !!normalDone;
    stopIntroBgGlitch();
    introBg.classList.remove("introHidden");
    introBg.style.opacity = "";

    const bgmFile = BGM_SLOT('title') || (normalDone ? INTRO_BGM_UNLOCKED : INTRO_BGM_LOCKED);

    // Badge text (optional)
    introBadge.textContent = "ADVENTURE";
    introNote.textContent = "";
    try{ renderIntroProfileCard(); }catch(_){/* ignore */}

    introOverlay.classList.add("show");
    introOverlay.setAttribute("aria-hidden", "false");
    void runIntroTitleSequence();

    // v148.20 Title music: plays now if the browser allows it, otherwise from the first tap / key.
    if(currentBgm!==bgmFile)stopBgm();
    if(bgmFile)playMenuBgm('title');
    if(introBgmErrorHandler){
      bgm.removeEventListener("error", introBgmErrorHandler);
      introBgmErrorHandler = null;
    }

    const onBgmError = () => {
      if(currentBgm === bgmFile){
        introNote.textContent = 'AUDIO UNAVAILABLE'; console.warn('Missing intro audio:', bgmFile);
      }
      bgm.removeEventListener("error", onBgmError);
    };
    introBgmErrorHandler = onBgmError;
    if(bgmFile) bgm.addEventListener("error", onBgmError);
  }
  function hideIntroStartScreen(){
    if(introTimer) clearTimeout(introTimer);
    introTimer = null;

    stopIntroBgGlitch();
    introArtToken++;

    introOverlay.classList.remove("show");
    introOverlay.setAttribute("aria-hidden", "true");

    // v148.20: the title music continues into Mode Select (it is not stopped here).
  }
  introStartBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    globalThis.RPG_SFX?.powerUp?.(); // v148.43

    // Any button press counts as a user gesture: force an audible start on iPad/Safari.
    try{ tryPlayBgmFromGesture(); }catch(_){
      try{ bgm.muted = false; }catch(_){/* ignore */}
      tryPlayBgm();
    }

    if(introState === "ready"){
      hideIntroStartScreen();
      window.RPG_MOTION?.wipe('enter');
      if(Number(window.ADVENTURE_PLAYER?.tutorial?.version)===0&&Number(window.ADVENTURE_PLAYER?.tutorial?.step||1)<4){
        // First-time accounts complete Lessons 1–3 on the tutorial battle screen.
        // Keep the pre-rendered menu out of reach until navigation commits.
        overlay.inert=true;
        leaveWithMusicFade('tutorial.html');
        return;
      }
      try{ showModeSelectScreen(); }catch(_){ /* ignore */ }
    }
  });

  // Like a gacha title screen: tap/click anywhere (except Switch Player / the player card) or
  // press Enter / Space to start once the screen is ready.
  introOverlay.addEventListener("click", (e) => {
    if(introState !== "ready" || !introOverlay.classList.contains("show")) return;
    if(e.target.closest?.(".introSwitchPlayer, .introProfileCard, .introStartBtn, [data-motion-choice]")) return;
    introStartBtn.click();
  });
  document.addEventListener("keydown", (e) => {
    if(!introOverlay.classList.contains("show") || introState !== "ready" || e.repeat) return;
    if(e.key !== "Enter" && e.key !== " ") return;
    if(document.activeElement?.closest?.(".introSwitchPlayer, [data-motion-choice]")) return;
    e.preventDefault(); e.stopPropagation();
    introStartBtn.click();
  }, true);

  const sfxPool = { bossHit: [], bossIdx: 0, playerHit: [], playerIdx: 0 };
  function initSfxPool(){
    const n = 4;

    // Boss hit
    sfxPool.bossHit = Array.from({length:n}, () => {
      const a = new Audio(AUDIO.bossHitSfx);window.RPG_SCHOOL?.track(a);
      a.preload = "auto";
      a.volume = 0.55;
      return a;
    });

    // Player damage
    sfxPool.playerHit = Array.from({length:n}, () => {
      const a = new Audio(AUDIO.playerHitSfx);window.RPG_SCHOOL?.track(a);
      a.preload = "auto";
      a.volume = 0.70;
      return a;
    });
}
  function playBossHitSfx(){
    if(isMuted)return;
    const arr = sfxPool.bossHit;
    if(!arr || arr.length === 0) return;
    const a = arr[sfxPool.bossIdx % arr.length];
    sfxPool.bossIdx++;
    try{ a.currentTime = 0; a.play().catch(()=>{}); }catch(_){}
  }

  function playPlayerHitSfx(){
    if(isMuted)return;
    const arr = sfxPool.playerHit;
    if(!arr || arr.length === 0) return;
    const a = arr[sfxPool.playerIdx % arr.length];
    sfxPool.playerIdx++;
    try{ a.currentTime = 0; a.play().catch(()=>{}); }catch(_){}
  }

async function launchStoryStage(stage){
  if(!stage)return;
  if(stage.type!=='story-only'&&window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('story')){
    if(!window.RPG_CONQUEST?.run){showModeSelectScreen();return;}
    const before=window.RPG_CONQUEST.run;
    await window.RPG_SCHOOL.waitLesson();
    if(window.RPG_CONQUEST?.run!==before)return;
  }
  if(Array.isArray(stage.stages)){
    if(!normalCleared||window.RPG_CONQUEST.visibility(stage)!=='enabled'){showModeSelectScreen();return;}
    // Adventure Editor stage test: the squad comes from the test panel, not Squad Assembly.
    const chosen=window.RPG_SIM_MODE&&Array.isArray(window.RPG_SIM_SQUAD)&&window.RPG_SIM_SQUAD.length===3?window.RPG_SIM_SQUAD.slice():await chooseStorySquad(stage.conquest);
    if(!chosen){showModeSelectScreen();window.RPG_STORY.openStageSelect(String(stage.id));return;}
    const operation=window.RPG_CONQUEST.begin(stage,chosen);
    storySquad.ids=chosen;
    // The squad picker leaves Mode Select underneath. Cover that menu
    // before the territory difficulty lookup can take up to four seconds.
    const serial=pendingRunSerial;
    showOverlay(false);
    const cover=window.RPG_LOADING?.begin({label:'PREPARING ADVENTURE',delay:250});
    try{await heatPrepare(operation);}
    finally{void cover?.end(true);}
    if(serial!==pendingRunSerial||window.RPG_CONQUEST.run!==operation)return;
    return launchStoryStage(operation.encounters[0]);
  }
  storySelectedStage = stage;
  try{window.RPG_BALANCE?.setActive('story',String(stage.id),String(stage.id).split('-')[0]);}catch(_){}
  try{const hr=window.RPG_CONQUEST?.run;window.RPG_BALANCE?.setStoryScale?.(hr?.hard?.scale?.level?hr.hard.scale:null);}catch(_){} // v148.85 Heat for every stage of the run
  const wantsBattle = stage.type !== "story-only";
  if(wantsBattle){
    const templateId=Math.max(0,Math.min(STAGES_NORMAL.length-1,Math.floor(Number(stage.battle?.template||1))-1));
    const base=STAGES_NORMAL[templateId]||STAGES_NORMAL[0];
    storyBattleStage={...base,
      stageName:String(stage.id),bossName:String(stage.battle?.bossName||"Story Boss"),
      bossDialogue:"Ready for battle?",midFightDialogue:"",
      bossMaxHp:Math.max(1,Math.min(999,Math.floor(Number(stage.battle?.bossHp)||20))),
      ...Object.fromEntries(['fallSpeedPxPerSec','spawnEveryMs','hitDamage'].filter(k=>typeof stage.battle?.[k]==='number'&&Number.isFinite(stage.battle[k])).map(k=>[k,stage.battle[k]])),
      bossFile:(/^story\/images\/[\w.-]+\.(?:png|webp|jpg|jpeg|svg)$/i.test(String(stage.battle?.bossSprite||""))?String(stage.battle.bossSprite):""),bossFile2:"",bgFile:(/^story\/images\/[\w.-]+\.(?:png|webp|jpg|jpeg|svg)$/i.test(String(stage.battle?.battleBackground||""))?String(stage.battle.battleBackground):""),
      // Default battle theme for all Chapter 1 stages, including existing Firestore publications.
      // An explicitly selected stage BGM always wins. Slides, other chapters and modes are unaffected.
      playBgmFile:(/^story\/audio\/[a-zA-Z0-9][\w.-]*\.(?:mp3|m4a|webm|opus|ogg|wav)$/i.test(String(stage.battle?.bgmFile||""))?String(stage.battle.bgmFile):(({"1-5":"story/audio/ch1-stage5.webm","2-5":"story/audio/valcrest-stage5.webm","3-5":"story/audio/vesper-stage5.webm"})[String(stage.id||"")]||(String(stage.id||"").startsWith("1-")?"story/audio/ch1-battle.webm":String(stage.id||"").startsWith("2-")?"story/audio/valcrest-battle.webm":String(stage.id||"").startsWith("3-")?"story/audio/vesper-battle.webm":""))),
      playBgmLoop:stage.battle?.bgmLoop!==false,dialogueBgmFile:"",
      words:WORDS};
    // v148.9: stages without their own art yet use placeholder boss / background images.
    if(!storyBattleStage.bossFile)storyBattleStage.bossFile=window.RPG_DEFAULT_BOSS?.(stage.id)||'story/images/boss-placeholder.svg'; // v148.24 territory bosses
    // v158.1 the stage's battle theme (e.g. The Rift) starts at the boss's pre-fight line and carries straight into the fight,
    // instead of silence there and a restart when the battle begins.
    storyBattleStage.dialogueBgmFile=storyBattleStage.playBgmFile;
    // Territory battle backgrounds: Valcrest (2-x) and Vesper (3-x) unless a stage sets its own.
    if(!storyBattleStage.bgFile){const tid=String(stage.id||'').split('-')[0];storyBattleStage.bgFile=tid==='1'?'story/images/bg-rift.webp':tid==='2'?'story/images/bg-valcrest.webp':tid==='3'?'story/images/bg-vesper.webp':tid==='4'?'story/images/bg-belladonna.webp':tid==='5'?'story/images/bg-aeternum.webp':tid==='6'?'story/images/bg-lunacorte.webp':'story/images/stage-bg-placeholder.svg';}
  }else storyBattleStage=null;
  // Per-stage Story Editor values take priority over inherited Game Settings.
  // Behavior remains defined by static game modules; Firestore supplies only numeric/boolean options.
  try{
    const battle=stage.battle||{};
    const overrides={...Object.fromEntries(['fallSpeedPxPerSec','spawnEveryMs','hitDamage'].filter(k=>typeof battle[k]==='number'&&Number.isFinite(battle[k])).map(k=>[k,battle[k]])),bossMaxHp:Math.max(1,Math.min(999,Math.floor(Number(battle.bossHp)||20)))};
    window.RPG_BALANCE?.setStoryOverrides?.(stage.id,overrides,battle.mechanics||{});
  }catch(error){console.warn('Story battle settings:',error)}
  // Show pictures first. The scene overlay is independent of the battle engine.
  const scenesOk = window.RPG_CONQUEST?.run ? true : await window.RPG_STORY.showSlides(stage.intro,stage.id,'intro');
  if(!scenesOk){ showModeSelectScreen();window.RPG_STORY.openMap(launchStoryStage); return }
  if(!wantsBattle){
    showOverlay(false);
    await completeStoryStage(stage,null);
    return;
  }
  if(window.RPG_CONQUEST?.run){storySquad.ids=window.RPG_CONQUEST.run.ids.slice();}
  else if(window.RPG_SIM_MODE&&Array.isArray(window.RPG_SIM_SQUAD)&&/^[12]-/.test(String(stage.id||''))){storySquad.ids=window.RPG_SIM_SQUAD.slice(0,3);} // Adventure Editor stage test
  else if(/^[12]-/.test(String(stage.id||''))){
    const chosen=await chooseStorySquad();
    if(!chosen){showModeSelectScreen();window.RPG_STORY.openMap(launchStoryStage);return;}
    storySquad.ids=chosen;
  }else storySquad.ids=[];
  setMode("story");
  showOverlay(false);
  startGame();
}
async function completeConquestEncounter(reveal){
  const core=window.RPG_CONQUEST,run=core?.run;
  if(!run||gameState!=='playing')return;
  gameState='stageclear';setInputsEnabled(false);stopBgm();pauseStageClock();
  s2StageClear(); // v192 Proxy steps back, Atlas's revive, Season 2 progress saved for the next stage
  const step=core.finishEncounter({noHeal:!s2Healable(),index:storySquad.index,knockedOut:storySquad.knockedOut,hp:playerHp,passiveHp:operatorPassive?.getMaxHpBonus?.()||0,damage:Math.ceil(damageTakenThisStage-1e-8),correct:guildCorrectThisRun,incorrect:mistakes,attemptId:guildStoryAttemptId,unranked:runLocalOnly||!!window.RPG_V66_DISCONNECTED||!navigator.onLine});
  if(!step)return;
  if(run.chapter?.stream&&!step.final)battleBank();else battleClose('W'); // v223
  if(!step.final){
    if(!await reveal||core.run!==run||gameState!=='stageclear')return;
    const choice=await window.RPG_STORY.showConquestReward(run,step);
    if(core.run!==run||gameState!=='stageclear')return;
    // v148.9: retreating from Stage Select ends the run and returns to the Hall of Banners.
    if(choice==='retreat'){core.abort();resetGame(false);window.RPG_STORY.openMap(launchStoryStage);return;}
    return launchStoryStage(step.next);
  }
  emberFinish();
  let saved=false,coins=0,heatNote='';
  // v161 coins and pass points of the territory wait for its result screen (they used to show before it)
  const releaseRewards=window.RPG_ACQUIRE?.hold?.()||(()=>{});
  try{
  if(!run.unranked){
    const closePending=window.RPG_ADVENTURE_FX?.pendingReport?.(reveal,()=>core.run===run&&gameState==='stageclear');
    try{
      const result=await window.RPG_STORY.markConquestCompleted(run);
      saved=!!result?.ok;
      if(saved&&!DEV_CHEATS_ENABLED&&!window.RPG_V66_DISCONNECTED){
        // v148.85 one reward for the whole territory: 1000 the first time, then 100 (5 a day) / 50
        const tid=String(run.chapter.id),sum=k=>run.records.reduce((a,r)=>a+(Number(r[k])||0),0);
        try{const reward=await window.RPG_GUILD.claim({mode:'territory',stageId:tid,mint:run.mint?.difficulty,attemptId:run.heatAttempt||crypto.randomUUID(),firstClear:!run.hard?.firstDone,correct:Math.max(1,sum('correct')),incorrect:sum('incorrect')});
          coins+=Number(reward.awarded)||0;
          if(reward.heat!=null)heatNote=(reward.mintUnlocked?'SUPER HARD UNLOCKED · ':'')+`NEXT: HEAT ${reward.heat}${reward.firstClear?'':` · FULL REWARD ${Math.min(5,reward.paidToday||0)}/5 TODAY`}`;}
        catch(e){console.warn('Territory Guild Coins:',e);}
        // v169 every stage's Battle Pass points are asked for at once: they share one save (was one save per stage)
        if(core.run!==run)return;
        await Promise.all(run.records.map(rec=>Promise.resolve().then(()=>window.RPG_PASS?.afterRun?.({mode:'story',stageId:rec.stageId,attemptId:rec.attemptId,correct:rec.correct,incorrect:rec.incorrect,quiet:true})).catch(e=>console.warn('Conquest pass points:',e))));
      }
    }catch(e){console.warn('Conquest progress:',e);}finally{closePending?.();}
  }
  if(core.run!==run)return;
  window.RPG_BALANCE?.setStoryScale?.(null);
  if(!await reveal||core.run!==run||gameState!=='stageclear')return;
  if(mintRecall())await mintReview();
  await window.RPG_STORY.showConquestResult(run,{saved,coins,heatNote});
  }finally{releaseRewards();}
  if(core.run!==run)return;
  // v148.9: back to the territory's Stage Select with an "all stages cleared" animation.
  resetGame(false);window.RPG_STORY.openStageSelect(String(run.chapter.id),{anim:'complete'});
}
// ---- v148.85 Heat: the territory's difficulty ramp (territory-ramp.js) ----
async function heatPrepare(run){
  run.heatAttempt=crypto.randomUUID();run.hard=null;
  if(runLocalOnly||window.RPG_V66_DISCONNECTED||!navigator.onLine||window.RPG_SIM_MODE)return;
  try{
    const c=window.RPG_HEAT_CACHE?.[String(run.chapter.id)];
    const h=c&&Date.now()-c.at<60000?c.h:await Promise.race([window.RPG_V66.call('/api/adventure/hard',{action:'get',territory:String(run.chapter.id)}),new Promise((_,no)=>setTimeout(()=>no(Error('timeout')),4000))]);
    if(h?.ok)run.hard={level:h.level,fails:h.fails,firstDone:!!h.firstDone,coins:h.coins,paidToday:h.paidToday,scale:h.scale};
  }catch(e){console.warn('Heat unavailable (original difficulty):',e);}
}
async function completeStoryStage(stage,damage=null){
  if(!stage)return;
  if(damage!==null)battleClose('W'); // v223
  try{ await window.RPG_STORY.showSlides(stage.outro,stage.id,'outro'); }catch(e){console.warn(e)}
  let result=null;
  if(mintRecall()&&damage!==null)await mintReview();
  if(runLocalOnly||window.RPG_V66_DISCONNECTED||!navigator.onLine){
    try{window.RPG_LOCAL_PRACTICE?.record({mode:'story',stageId:stage.id});}catch(_){}
    const stars=damage===null?null:window.RPG_STORY.starsForDamage(damage,stage.id);
    result={stars,best:stars,firstClear:false,offline:true};
  }else{
    try{result=await window.RPG_STORY.markCompleted(stage.id,{isBattle:damage!==null,damageTaken:damage??0});}catch(e){console.warn(e)}
  }
  // Only battle clears pay. Dialogue-only Story stages never pay Guild Coins.
  const releaseRewards=window.RPG_ACQUIRE?.hold?.()||(()=>{}); // v161 rewards wait for the result screen
  try{
  if(result && !result.offline && damage!==null && !DEV_CHEATS_ENABLED && !window.RPG_V66_DISCONNECTED && guildStoryAttemptId){
    try{
      const award=await window.RPG_GUILD.claim({mode:'story',mint:mintRun?.difficulty,stageId:stage.id,attemptId:guildStoryAttemptId,firstClear:result.firstClear,correct:guildCorrectThisRun,incorrect:mistakes});
      result.guildCoins=award.awarded;result.guildDuplicate=!!award.duplicate;
    }catch(e){result.guildError='COINS NOT SAVED';console.warn('Story Guild Coins:',e)}
    void window.RPG_PASS?.afterRun?.({mode:'story',stageId:stage.id,attemptId:guildStoryAttemptId,correct:guildCorrectThisRun,incorrect:mistakes});
  }
  try{ await window.RPG_STORY.showResult(stage.id,result,damage??0); }catch(e){console.warn(e)}
  }finally{releaseRewards();}
  const completedId=stage.id;
  storySelectedStage=null;storyBattleStage=null;
  // Resolve the next node before rebuilding the menu. A reset while we
  // wait must never reopen Adventure over another mode.
  const serial=pendingRunSerial;
  let stages=[];
  try{stages=(await window.RPG_STORY.loadManifest()).flatMap(c=>c.stages);}
  catch(e){console.warn('Story stage list unavailable',e);}
  if(serial!==pendingRunSerial)return;
  resetGame(false);
  const i=stages.findIndex(s=>s.id===completedId);
  const next=(i>=0&&stages[i+1])?stages[i+1].id:completedId;
  window.RPG_STORY.openMap(launchStoryStage,next);
}
// v122: mode navigation always ends in a real menu state, never an empty arena.
// Story map's own Back/Escape path calls this same exit route.
window.RPG_STORY_EXIT_TO_MODES = () => resetGame(false);
// v148.9 first-time tutorial, Lesson 4: the REAL Mode Select with guard rails.
function tutorialLesson4Pending(){
  const t=window.ADVENTURE_PLAYER?.tutorial;
  return !!t&&Number(t.version)===0&&Number(t.step||1)>=4;
}
function modeTile(title){
  return [...document.querySelectorAll('#overlayChoices .student-mode-card')].find(b=>b.querySelector('.title')?.textContent.trim()===title)||null;
}
let modeSelectGuideTimer=0;
function modeSelectVisible(){
  const ov=document.getElementById('overlay');
  return !!ov&&!ov.inert&&!document.body.inert&&document.getElementById('storyRoot')?.hidden!==false&&
    ov.classList.contains('show')&&ov.classList.contains('mode-select-active')&&
    !document.body.classList.contains('story-squad-picker-open')&&
    !document.getElementById('introOverlay')?.classList.contains('show')&&!document.getElementById('adventureGate');
}
// Guard the buttons during the handoff, including slow sign-in and level rewards.
// The menu is also built *behind* the title and the picker. Never steal focus there.
function whenModeSelectVisible(run){
  const owner=modeTile('Recruitment');
  overlayChoices.inert=true;
  function check(){
    if(!owner?.isConnected||gameState!=='modeselect'||!overlay.classList.contains('mode-select-active')){
      overlayChoices.inert=false;
      return;
    }
    if(!modeSelectVisible()||document.querySelector('#nr-modal,.acq,.opp-overlay')||window.RPG_ACQUIRE?.isOpen?.()){
      modeSelectGuideTimer=setTimeout(check,80);
      return;
    }
    overlayChoices.inert=false;
    run();
  }
  modeSelectGuideTimer=setTimeout(check,0);
}
// v148.9: Normal Mode starts with Operator Select (the Squad Assembly screen with one slot),
// so students practise the same picker they later use for Adventure squads.
let normalSelectOpen=false;
async function startNormalWithOperatorSelect(){
  if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('normal'))return;
  if(normalSelectOpen)return;normalSelectOpen=true;
  const g=window.RPG_TUTORIAL_GUIDE,guided=!!g&&g.pending(tutorialPlayerId()).includes('pause');
  const K='GUIDE · NORMAL MODE';
  let picked=null;
  try{
    picked=await chooseStorySquad(undefined,{slots:1,preselect:guided?null:getSelectedOperator(),
      // v148.98 tap the box -> the list pops out -> tap a character -> READY
      onOpen:({slot})=>{
        if(!guided)return;
        g.show({target:()=>slot(),park:true,kicker:K,title:'Operator Select',text:'Tap the box!'});
      },
      onCollapse:(n,{slot})=>{if(guided)g.show({target:()=>slot(),park:true,kicker:K,title:'Operator Select',text:'Tap the box!'});},
      onExpand:(n,{roster})=>{
        if(!guided)return;
        g.show({target:()=>{const box=__uiBox(roster);return [...roster.querySelectorAll('.storySquadRosterCard:not([disabled]):not(.kurone-blocked)')].filter(c=>{const r=__uiBox(c);return r.bottom<=box.bottom+1&&r.top>=box.top-1;});},park:true,kicker:K,title:'Operator Select',
          text:'Tap a character!'});
      },
      onPick:(id,ready)=>{
        if(!guided)return;
        g.show({target:()=>ready,kicker:K,title:'Ready',text:'Tap READY',
          clearOnTarget:true});
      }});
  }finally{
    normalSelectOpen=false;
    if(guided&&!picked){
      g.clear();
      if(modeSelectVisible())startModeSelectTutorialGuide();
    }
  }
  if(!picked?.[0])return; // BACK: stay on Mode Select
  selectOperator(picked[0]);
  // Unlock controls now. Only count a start once Stage 1 accepts input.
  if(guided)g.clear();
  setMode('normal');showOverlay(false);startGame();
}
// v148.42 Practice: the same one-operator select screen as Normal Mode.
let practiceSelectOpen=false;
async function startPracticeWithOperatorSelect(){
  if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('practice'))return;
  if(practiceSelectOpen)return;practiceSelectOpen=true;
  let picked=null;
  try{picked=await chooseStorySquad(undefined,{slots:1,eyebrow:'PRACTICE',title:'OPERATOR SELECT',preselect:getSelectedOperator()});}
  finally{practiceSelectOpen=false;}
  if(!picked?.[0])return; // BACK: stay on Mode Select
  selectOperator(picked[0]);
  setMode('practice');showOverlay(false);startGame();
}
// v148.27 Ranked: PLAY RANKED → pick 2 operators (the Squad Assembly screen with two slots).
let rankedSelectOpen=false;
// v148.44 Ranked tutorial: required once (saved on the account), always available afterwards.
// A 15-second practice run on the real ranked screens; nothing is saved.
let rankedTutorialActive=false;
let rankedCalibActive=false; // v148.81 speed check before your first duel: a normal run that slowly speeds up, nothing saved
// v148.71 Ranked = ghost duels: the ghost picked in the Ranked lobby (or the training ghost).
let duelPending=null;
const RANKED_CHIBI=()=>window.RPG_MEDIA?.url?.('assets/ranked/tutorial-chibi.webp')||'assets/ranked/tutorial-chibi.webp'; // v148.44 points at every Ranked tutorial window
const RT_LOCAL=()=>'rpgRankedTutorialDone:'+tutorialPlayerId();
function rankedTutorialDone(){
  if(window.ADVENTURE_PLAYER?.tutorial?.rankedTutorial===true)return true;
  try{if(localStorage.getItem(RT_LOCAL())==='1')return true;}catch(_){}
  return false;
}
function markRankedTutorialDone(){
  try{localStorage.setItem(RT_LOCAL(),'1');}catch(_){}
  const P=window.ADVENTURE_PLAYER;if(P){P.tutorial={...(P.tutorial||{}),rankedTutorial:true};}
  try{if(ADVENTURE_CONTEXT.card_code&&window.RPG_V66?.call)window.RPG_V66.call('/api/tutorial/squad',{card_code:ADVENTURE_CONTEXT.card_code,guide:'rankedTutorial'}).catch(()=>{});}catch(_){}
}
function rankedGrade(){const g=String(window.ADVENTURE_PLAYER?.grade||assignedVocabGrade||'').trim()[0]||'';return ['1','2','3'].includes(g)?g:'';}
// v148.63: teacher game-mode switches (window.RPG_FEATURES from the bootstrap; missing = open).
function featureOpen(key){const f=window.RPG_FEATURES;return !f||f[key]!==false;}
function featureTeacherOnly(key){const f=window.RPG_FEATURES;return !!f?.bypass&&Array.isArray(f.closed)&&f.closed.includes(key);}
function openRankedLobby(intro=true){
  // A school pause covers the whole game. Duel hours only affect play inside the lobby.
  window.RPG_SCHOOL?.refresh?.();
  if(window.RPG_SCHOOL?.paused||window.RPG_SCHOOL?.state?.all?.closed)return;
  window.RPG_RANKED?.open?.({intro,onPlay:ghost=>startRankedWithSquad({ghost}),onTutorial:()=>startRankedWithSquad({tutorial:true}),onCalibrate:startRankedCalibration,
    tutorialDone:rankedTutorialDone(),onTutorialDone:markRankedTutorialDone,myIcon:getShowcaseOperator(),myName:adventurePlayerDisplayName(),myGrade:rankedGrade()});
}
async function startRankedWithSquad(opts={}){
  if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('shared'))return;
  if(rankedSelectOpen)return;rankedSelectOpen=true;
  const tutorial=!!opts.tutorial;
  // v148.71: a duel needs a ghost (the lobby finds one); the tutorial uses a slow training ghost.
  const D=window.RPG_DUEL;
  const ghost=tutorial?D?.botGhost(800,7,{rate:0.42,acc:0.85,ops:['mc','alden'],name:'Training Ghost'}):(opts.ghost||(D?.matchBot?D.matchBot(1000,ADVENTURE_CONTEXT.card_code,Date.now()):D?.botGhost(1000,Date.now(),{pace:D?.myPace?.(ADVENTURE_CONTEXT.card_code)})));
  document.body.classList.add('ranked-run');
  const g=window.RPG_TUTORIAL_GUIDE,K='RANKED TUTORIAL';
  let picked=null;
  try{picked=await chooseStorySquad(undefined,{slots:2,eyebrow:tutorial?'RANKED TUTORIAL':`GHOST DUEL · VS ${(D?.opponentLabel?.(ghost)||'—').toUpperCase()}`,title:'SELECT 2 OPERATORS',
    // v148.98 tap box 01 -> the list pops out -> tap an operator -> READY -> tap box 02 -> ...
    onOpen:tutorial&&g?({slot})=>g.show({target:()=>slot(),park:true,chibi:RANKED_CHIBI(),kicker:K,title:'Pick 2 operators',text:'Pick 2 operators. Tap box 01!'}):undefined,
    onExpand:tutorial&&g?(n,{roster})=>g.show({target:()=>{const box=__uiBox(roster);return [...roster.querySelectorAll('.storySquadRosterCard:not([disabled]):not(.kurone-blocked)')].filter(c=>{const r=__uiBox(c);return r.bottom<=box.bottom+1&&r.top>=box.top-1;});},park:true,chibi:RANKED_CHIBI(),kicker:K,title:n?'Pick your 2nd operator':'Pick 2 operators',
      text:n?'Pick your 2nd!':'Tap one!'}):undefined,
    onCollapse:tutorial&&g?(n,{slot})=>g.show({target:()=>slot(),park:true,chibi:RANKED_CHIBI(),kicker:K,title:'Pick 2 operators',text:`Tap box 0${n+1}!`}):undefined,
    onPick:tutorial&&g?(id,ready)=>g.show({target:()=>ready,chibi:RANKED_CHIBI(),kicker:K,title:'Ready',text:'Tap READY',clearOnTarget:true}):undefined,
    // v148.54: keep guiding until both are locked in (BACK / RESET / search stay blocked).
    onLocked:tutorial&&g?(n,{slot})=>g.show({target:()=>slot(),park:true,chibi:RANKED_CHIBI(),kicker:K,title:'Pick your 2nd operator',
      text:'Now tap box 02!'}):undefined});}
  finally{rankedSelectOpen=false;if(tutorial)g?.clear?.();}
  if(!picked||picked.length!==2){document.body.classList.remove('ranked-run');openRankedLobby(false);return;} // BACK: return to the Ranked screen
  if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('shared')){document.body.classList.remove('ranked-run');showModeSelectScreen();return;}
  window.RPG_RANKED?.markReturn?.();
  rankedTutorialActive=tutorial;tutorialStep=0;tutorialHolding=false;
  duelPending=ghost?{ghost,tutorial}:null;
  setMode('shared');storySquad.ids=picked.slice();showOverlay(false);startGame();
}
// v148.81 speed check: the Recruit (no passive) twice, no ghost, no squad pick; words ramp until you fall behind.
function startRankedCalibration(){
  if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle('shared'))return;
  if(rankedSelectOpen)return;
  document.body.classList.add('ranked-run');
  window.RPG_RANKED?.markReturn?.({find:true}); // back to Ranked afterwards, straight into matchmaking
  rankedTutorialActive=false;rankedCalibActive=true;tutorialStep=0;tutorialHolding=false;duelPending=null;
  setMode('shared');storySquad.ids=['mc','mc'];showOverlay(false);startGame();
}
function tutorialPlayerId(){return String(window.ADVENTURE_PLAYER?.public_id||ADVENTURE_CONTEXT?.public_id||'');}
function finishNormalGuide(){
  const g=window.RPG_TUTORIAL_GUIDE,id=tutorialPlayerId();
  if(!g||!id||!g.pending(id).includes('pause'))return;
  g.done(id,'pause',ADVENTURE_CONTEXT?.card_code);
  g.setPending(id,['complete']);
}
function showRecruitmentPrompt(guide,recruit){
  const kicker='TUTORIAL · LESSON 04 / 04';
  if(!recruit||recruit.disabled){
    const link=window.RPG_V68_CONNECTION;
    const canReconnect=!!link?.reconnect&&!link.requiresReload;
    guide?.show({kicker,title:'Recruitment needs internet',
      text:canReconnect?'Check Wi-Fi, then tap RECONNECT.':'Reconnect, then tap RELOAD.',
      button:{label:canReconnect?'RECONNECT':'RELOAD',onClick:()=>{
        if(!canReconnect||link.requiresReload){location.reload();return;}
        void link.reconnect();
      }}});
    return;
  }
  guide.show({target:recruit,kicker:'TUTORIAL · LESSON 04 / 04',
    title:'Recruitment',text:'Tap here for 10 free recruits!',clearOnTarget:false});
}
function startModeSelectTutorialGuide(){
  const guide=window.RPG_TUTORIAL_GUIDE,id=tutorialPlayerId();
  if(tutorialLesson4Pending()){
    const recruit=modeTile('Recruitment');
    if(!guide){
      document.querySelectorAll('#overlayChoices .student-mode-card').forEach(b=>{
        if(b!==recruit&&b!==modeTile('Reconnect'))b.disabled=true;
      });
      return;
    }
    // Evaluate availability after the screen is visible. Connectivity can
    // change during the title, a reward animation, or the menu transition.
    whenModeSelectVisible(()=>showRecruitmentPrompt(guide,recruit));
    return;
  }
  if(!guide||!id||Number(ADVENTURE_CONTEXT.tutorial?.version)===0)return;
  let pending=guide.pending(id);
  if(pending.includes('collection')){pending=pending.filter(k=>k!=='collection');guide.setPending(id,pending);}
  // If the last save committed but its response was lost, the verified profile
  // authorizes continuing. A marker never advances an incomplete account.
  try{
    const key='rpgFinishingRecruitment:'+id;
    if(sessionStorage.getItem(key)==='1'){
      if(!ADVENTURE_CONTEXT.tutorial?.pauseGuide&&!pending.includes('complete')){
        pending=['pause'];guide.setPending(id,pending);
      }
      sessionStorage.removeItem(key);
    }
    // Retire the old tab-wide flag. Other students on this device must not see it.
    sessionStorage.removeItem('rpgTutorialJustDone');
  }catch(_){}
  if(pending.includes('pause')){
    const normal=modeTile('Normal Mode');
    if(normal&&!normal.disabled){
      whenModeSelectVisible(()=>guide.show({target:normal,kicker:'GUIDE · NORMAL MODE',
        title:'Normal Mode',text:'Tap NORMAL MODE',clearOnTarget:false}));
    }
    return; // Teacher closed Normal Mode. Leave other available modes usable.
  }
  if(pending.includes('complete')){
    whenModeSelectVisible(()=>{
      guide.setPending(id,guide.pending(id).filter(k=>k!=='complete'));
      guide.show({kicker:'TUTORIAL COMPLETE',title:'You are ready!',
        text:normalCleared||!featureOpen('normal')?'Choose your next mode!':'Win NORMAL MODE to open more modes!',
        button:{label:'GOT IT',onClick:()=>guide.clear()}});
    });
  }
}
function showModeSelectScreen(opts){
  if(!rankedSelectOpen)document.body.classList.remove('ranked-run');
  window.RPG_V66_COMPETITIVE_ACTIVE=false;window.dispatchEvent(new Event("rpg-v66-unlock-settings"));
  closeRankings();
  updateConnectionTiles=null;
  clearTimeout(modeSelectGuideTimer);
  overlayChoices.inert=false;
  if(!normalSelectOpen&&!rankedSelectOpen&&!document.body.classList.contains('story-squad-picker-open')&&
     document.querySelector('.rpg-guide-coach .rpg-guide-kicker')?.textContent?.match(/^(?:TUTORIAL · LESSON|GUIDE · NORMAL MODE|TUTORIAL COMPLETE)/)){
    window.RPG_TUTORIAL_GUIDE?.clear();
  }
  void flushRankedPending(); // v148.30: a ranked run left by closing the tab counts now

  // No Profile screen. The Adventure Card supplies the name; local game
  // progress still uses a background save record for XP and currency.
  if(!profileReady()){
    profile=profile||createDefaultProfile();
    profile.name=String(ADVENTURE_CONTEXT.name||profile.name||'Player').slice(0,16);
    profile.iconId=profile.iconId||'icon01';
    saveProfile(profile);
  }
  renderProfileHeader();
  void initializeRankIcon();

  normalCleared = loadNormalCleared();

  gameState = "modeselect";
  setInputsEnabled(false);
  document.body.classList.remove("story-squad-layout");
  queueMicrotask(()=>window.RPG_NAME_RESET?.onModeSelect?.()); // v161 teacher name reset: asked here, never in battle

  showOverlay(true);
  overlay.classList.remove("defeat-active");
  if(overlayBox) overlayBox.classList.remove("defeat-card", "hearts-phase");
  overlay.classList.add("mode-select-active");
  // v148.20 Menu music: continues from the title screen (or starts) on Mode Select.
  // v148.46: the Ranked operator pick sits on top of Mode Select; the Ranked music carries on.
  // v158.1 the squad picker keeps whatever is playing (Adventure music stays on for Adventure squads)
  if(!opts?.keepMusic)playMenuBgm(rankedSelectOpen?'ranked':'modeSelect');
  // v148.25: after a ranked run (cleared, knocked out or quit) the Ranked screen opens again.
  if(window.RPG_RANKED?.consumeReturn?.())queueMicrotask(()=>{
    if(gameState==='modeselect'&&!rankedSelectOpen&&!overlay.inert)openRankedLobby(false);
  });

  if(overlayBox){
    overlayBox.classList.remove("debugSmall");
    overlayBox.classList.add("modeSelectMenu");
  }
  overlay.style.cursor = "default";

  overlayTitle.textContent = "MODE SELECT";
  overlayDesc.textContent = "";
  // Mode Select is intentionally a single column of names only.
  // Keep onboarding in the tutorial flow rather than a replay menu entry.
  overlayHint.textContent = "";

  countdownText.textContent = "";
  overlayChoices.classList.add("show");
  overlayChoices.innerHTML = "";

  const SHOW_TOURNAMENT_TILE = false;
  const addMode = (title, {disabled=false, lockedReason='', onClick, mystery=false, soon=false, feature=''}={}) => {
    const previewOnly = !!feature && featureTeacherOnly(feature);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choiceBtn student-mode-card';
    // v148.63: the teacher has not opened this mode yet (Teacher Dashboard → Game modes).
    if(soon){disabled=true;mystery=false;lockedReason='Coming soon';button.classList.add('coming-soon');}
    // v148.9: modes that unlock after clearing Normal Mode stay a mystery ("???") until then.
    if(disabled && mystery) button.dataset.mystery = '1';
    button.disabled = !!disabled;
    button.setAttribute('aria-label', soon ? 'Coming soon' : disabled && mystery ? `Locked mode — ${lockedReason}` : disabled && lockedReason ? `${title} — ${lockedReason}` : title);
    if(disabled && lockedReason) button.title = lockedReason;
    const label = document.createElement('span');
    label.className = 'title';
    label.textContent = title;
    button.appendChild(label);
    if(soon){const tag=document.createElement('span');tag.className='soon-tag';tag.textContent='COMING SOON';button.appendChild(tag);}
    // v148.64: teacher access — open here, but students still see COMING SOON.
    if(!soon&&previewOnly){const tag=document.createElement('span');tag.className='preview-tag';tag.textContent='TEACHER ACCESS';tag.title='Students see COMING SOON';button.appendChild(tag);}
    if((!disabled||(!soon&&!mystery&&lockedReason==='Needs internet')) && typeof onClick === 'function') button.addEventListener('click', (event) => {
      event.stopPropagation();
      if(!button.isConnected||button.disabled||overlay.inert||document.body.inert||gameState!=='modeselect'||
         !overlay.classList.contains('mode-select-active')||document.getElementById('storyRoot')?.hidden===false)return;
      if(feature==='adventure')window.RPG_MOTION?.wipe('enter');
      onClick();
    });
    overlayChoices.appendChild(button);
    return button;
  };

  // v86.35 — full-body operator is displayed to the LEFT of the mode menu.
  // v148.42: strictly cosmetic. The showcase operator is its own setting (never used in battle;
  // battles pick their operators on the squad/operator select screens) and shows no passives.
  overlayBox?.querySelector('.operator-showcase')?.remove();
  overlay.querySelector('.operator-selection-backdrop')?.remove();
  const operatorMeta=id=>{
    const rule=window.RPG_OPERATOR_PASSIVES?.RULES?.[id];
    return {id,name:id==='mc'?adventurePlayerDisplayName():(rule?.name||id.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())),
      rarity:rule?.rarity||0,passive:rule?.title||'No passive',
      description:rule?.description||'Default character · No operator passive.',
      fullArt:id==='mc'?'assets/characters/mc.webp':emberMedia(`assets/recruitment/${id}.webp`),
      icon:emberMedia(`assets/profile-icons/${id}.webp`)};
  };
  const operatorImgSrc=path=>window.RPG_MEDIA?.url?.(path)||path;
  const addOperatorImg=(element,path)=>{
    element.src=operatorImgSrc(path);
    element.onerror=()=>{
      if(!element.dataset.fallback){element.dataset.fallback='1';element.src=operatorImgSrc(element.dataset.fallbackPath||'assets/characters/mc.webp');}
    };
  };
  const hero=document.createElement('section');
  hero.className='operator-showcase';
  hero.setAttribute('aria-label','Showcase operator');
  hero.innerHTML=`<div class="operator-hero-heading"><div class="operator-hero-kicker">SHOWCASE</div>
      <div class="operator-hero-name"></div><div class="operator-hero-rarity"></div></div>
    <button type="button" class="operator-hero-art" aria-label="Change showcase operator"><img alt="" decoding="async"></button>
    <div class="operator-hero-footer">
      <button type="button" class="operator-hero-change">CHANGE OPERATOR <span aria-hidden="true">›</span></button></div>`;
  overlayBox?.insertBefore(hero,overlayTitle);
  const heroArt=hero.querySelector('.operator-hero-art');
  const heroImg=hero.querySelector('.operator-hero-art img');
  const heroChange=hero.querySelector('.operator-hero-change');
  let shownId=null;
  const refreshHero=()=>{
    const info=operatorMeta(getShowcaseOperator());
    hero.querySelector('.operator-hero-name').textContent=info.name;
    hero.querySelector('.operator-hero-rarity').textContent=info.rarity?'★'.repeat(info.rarity):'DEFAULT';
    const key=info.id==='ember'?info.fullArt:info.id;
    if(shownId!==key){
      shownId=key;
      heroImg.classList.remove('operator-art-visible');
      heroImg.dataset.fallback='';
      addOperatorImg(heroImg,info.fullArt);
      // Reduced-motion preferences are handled in CSS.
      requestAnimationFrame(()=>heroImg.classList.add('operator-art-visible'));
    }
  };
  hero.emRefresh=refreshHero;
  const openOperatorSelector=()=>{
    if(overlay.querySelector('.operator-selection-backdrop'))return;
    const ids=ownedOperatorIds();
    let pending=getShowcaseOperator();
    const backdrop=document.createElement('div');
    backdrop.className='operator-selection-backdrop';
    backdrop.innerHTML=`<div class="operator-selection-dialog" role="dialog" aria-modal="true" aria-labelledby="operatorPickerTitle">
      <div class="operator-selection-header"><h3 id="operatorPickerTitle">SHOWCASE OPERATOR</h3>
        <button type="button" class="operator-selection-close" aria-label="Close operator selection">✕</button></div>
      <div class="operator-selection-body"><div class="operator-selection-list" aria-label="Owned operators"></div>
        <div class="operator-selection-detail"><div class="operator-detail-art"><img alt="" decoding="async"></div>
          <div class="operator-detail-name"></div><div class="operator-detail-rarity"></div>
          <button type="button" class="operator-selection-equip">SHOW ON MODE SELECT</button></div></div></div>`;
    overlay.appendChild(backdrop);
    const list=backdrop.querySelector('.operator-selection-list');
    const detailImg=backdrop.querySelector('.operator-detail-art img');
    const equip=backdrop.querySelector('.operator-selection-equip');
    const close=()=>{
      backdrop.removeEventListener('keydown',onKey);
      backdrop.remove();
      if(overlay.classList.contains('mode-select-active'))heroChange.focus();
    };
    const onKey=event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
      if(event.key==='Tab'){
        const controls=[...backdrop.querySelectorAll('button:not([disabled])')];
        const first=controls[0],last=controls[controls.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    };
    backdrop.addEventListener('keydown',onKey);
    backdrop.addEventListener('click',event=>{if(event.target===backdrop)close();});
    backdrop.querySelector('.operator-selection-close').addEventListener('click',close);
    const buttons=[];
    const updateDetail=()=>{
      const info=operatorMeta(pending);
      for(const button of buttons){
        const selected=button.dataset.operatorId===pending;
        button.classList.toggle('selected',selected);
        button.setAttribute('aria-pressed',String(selected));
      }
      detailImg.dataset.fallback='';
      addOperatorImg(detailImg,info.fullArt);
      backdrop.querySelector('.operator-detail-name').textContent=info.name;
      backdrop.querySelector('.operator-detail-rarity').textContent=info.rarity?'★'.repeat(info.rarity):'DEFAULT';
    };
    for(const id of ids){
      const info=operatorMeta(id);
      const button=document.createElement('button');
      button.className='operator-selection-item';button.type='button';button.dataset.operatorId=id;
      button.setAttribute('aria-label',`${info.name}, ${info.rarity?info.rarity+' stars':'default'}`);
      const portrait=document.createElement('img');portrait.alt='';portrait.loading='lazy';
      portrait.dataset.fallbackPath='assets/profile-icons/mc.webp';
      addOperatorImg(portrait,info.icon);
      const labels=document.createElement('span');labels.className='operator-selection-item-labels';
      const name=document.createElement('strong');name.textContent=info.name;
      const ability=document.createElement('small');ability.textContent=info.rarity?'★'.repeat(info.rarity):'DEFAULT';
      labels.append(name,ability);button.append(portrait,labels);
      button.addEventListener('click',()=>{pending=id;updateDetail();});
      buttons.push(button);list.appendChild(button);
    }
    equip.addEventListener('click',()=>{setShowcaseOperator(pending);refreshHero();close();});
    updateDetail();
    const selected=buttons.find(b=>b.dataset.operatorId===pending);
    backdrop.querySelector('.operator-selection-close').focus();
    selected?.scrollIntoView?.({block:'nearest'});
  };
  heroArt.addEventListener('click',openOperatorSelector);
  heroChange.addEventListener('click',openOperatorSelector);
  refreshHero();

  addMode('Normal Mode', {soon:!featureOpen('normal'),feature:'normal',onClick:()=>{ void startNormalWithOperatorSelect(); }});
  addMode('Practice', {soon:!featureOpen('practice'),feature:'practice',onClick:()=>{ void startPracticeWithOperatorSelect(); }}); // v148.42: same operator select as Normal
  addMode('Adventure', {soon:!featureOpen('adventure'),feature:'adventure',disabled:!normalCleared,mystery:true,lockedReason:'Clear Normal Mode to unlock',onClick:()=>{
    if(!window.RPG_STORY){pushMsg('Story unavailable.',true);return;}
    window.RPG_STORY.openMap(launchStoryStage);
  }});
  // v148.9: Challenge Mode retired (like Extra in v147). All Grades Challenge stays.
  // All Grades Challenge also unlocks after clearing Normal Mode once.
  const rankedTile=addMode('All Grades Challenge', {soon:!featureOpen('ranked'),feature:'ranked',disabled:!normalCleared||!ADVENTURE_CONTEXT.online||!!window.RPG_V66_DISCONNECTED,mystery:!normalCleared,lockedReason:!normalCleared?'Clear Normal Mode to unlock':'Needs internet',onClick:()=>{
    // v148.25: the Ranked screen (rank + ladder) comes first; PLAY RANKED starts the run.
    if(window.RPG_RANKED?.open)openRankedLobby();else void startRankedWithSquad();
  }});
  // v148.43: the Kuro Ch. Ranked banner is the tile (the name stays for screen readers).
  // Still a mystery tile until Normal Mode is cleared.
  if(!rankedTile.dataset.mystery){
    const art=document.createElement('img');art.className='mode-banner-art';art.alt='';art.decoding='async';art.draggable=false;
    art.src=window.RPG_MEDIA?.url?.('assets/ranked/kuro-banner.webp')||'assets/ranked/kuro-banner.webp';
    const frame=document.createElement('span');frame.className='mode-banner-frame';frame.setAttribute('aria-hidden','true');
    rankedTile.classList.add('has-banner');rankedTile.prepend(art);rankedTile.appendChild(frame);
  }
  const recruitTile=addMode('Recruitment', {disabled:!ADVENTURE_CONTEXT.online||!!window.RPG_V66_DISCONNECTED,lockedReason:'Needs internet',onClick:()=>{
    // Lesson 4 of the first-time tutorial continues on the guided Recruitment page.
    const url=tutorialLesson4Pending()?'recruitment.html?tutorial=1':'recruitment.html';
    // Featured-operator intro (recruit-intro.js), then Recruitment.
    if(window.RPG_RECRUIT_INTRO?.go)void window.RPG_RECRUIT_INTRO.go(url);else window.location.assign(url);
  }});
  // v148.13: pointing at (or tabbing to) Recruitment starts downloading the featured operator's
  // art and song, so the intro and its music begin straight away even on slow school Wi-Fi.
  if(recruitTile&&!recruitTile.disabled){const intent=()=>window.RPG_RECRUIT_INTRO?.prefetch?.({music:true});
    for(const type of ['pointerenter','focus','pointerdown'])recruitTile.addEventListener(type,intent,{once:true,passive:true});}
  // v148.9: the Aura Workshop now lives inside Collection (each operator page has an Aura row).
  const collectionTile=addMode('Collection', {disabled:!ADVENTURE_CONTEXT.online||!!window.RPG_V66_DISCONNECTED,
    lockedReason:'Needs internet',onClick:()=>{
      leaveWithMusicFade('collection.html');
    }});
  // v148.31: the Rankings tile is retired; Ranked shows your own placement.
  // Offline only, so it never appears together with Tournament (both use slot 08).

  // Refresh only the network-dependent tiles. Rebuilding the menu here would
  // release focus or interrupt an operator picker, reward, guide or Ranked dialog.
  let reconnectTile=null;
  let lastRecruitmentDisabled=recruitTile.disabled;
  updateConnectionTiles=()=>{
    if(!rankedTile.isConnected||!overlay.classList.contains('mode-select-active'))return;
    const down=!ADVENTURE_CONTEXT.online||!!window.RPG_V66_DISCONNECTED;
    for(const button of [rankedTile,recruitTile,collectionTile]){
      if(button.dataset.mystery||button.classList.contains('coming-soon'))continue;
      const unavailable=down,why=down?'Needs internet':'';
      if(button.disabled===unavailable&&button.title===why)continue;
      const title=button.querySelector('.title')?.textContent||'';
      button.disabled=unavailable;
      button.title=why;
      button.setAttribute('aria-label',unavailable?`${title} — ${why}`:title);
      const oldLock=button.querySelector('.ak-tile-lock');
      if(!unavailable)oldLock?.remove();
      else if(button.dataset.akDecorated||oldLock){
        const label=oldLock||document.createElement('span');label.className='ak-tile-lock';
        label.textContent='OFFLINE';label.setAttribute('aria-hidden','true');if(!oldLock)button.appendChild(label);
      }
    }
    if(down&&!reconnectTile){
      reconnectTile=addMode('Reconnect',{onClick:()=>{
        const link=window.RPG_V68_CONNECTION;
        if(!ADVENTURE_CONTEXT.online||!link?.reconnect||link.requiresReload){location.reload();return;}
        void link.reconnect();
      }});
    }else if(!down&&reconnectTile){reconnectTile.remove();reconnectTile=null;}
    if(tutorialLesson4Pending()){
      const guide=window.RPG_TUTORIAL_GUIDE;
      if(!guide){
        // Preserve the single guided choice even when the guide script failed.
        for(const button of [rankedTile,collectionTile])button.disabled=true;
      }else if(lastRecruitmentDisabled!==recruitTile.disabled&&
               document.querySelector('.rpg-guide-coach .rpg-guide-kicker')?.textContent==='TUTORIAL · LESSON 04 / 04'){
        showRecruitmentPrompt(guide,recruitTile);
      }
    }
    lastRecruitmentDisabled=recruitTile.disabled;
  };
  updateConnectionTiles();

  // v148.9: Tournament is hidden for now. Set SHOW_TOURNAMENT_TILE to true to show it again
  // (the tournament code itself is unchanged).
  if(!opts?.keepMusic&&!normalSelectOpen&&!rankedSelectOpen)startModeSelectTutorialGuide();
  // v148.44: once Ranked unlocks, point at it one time (per device) until the Ranked tutorial is done.
  // Mode Select is also built behind the title screen, so wait until it is really on screen.
  if(!rankedTile.disabled&&!rankedTutorialDone()){const waitShown=setInterval(()=>{
   if(!rankedTile.isConnected){clearInterval(waitShown);return;}
   const r=__uiBox(rankedTile);
   // v158.1 also wait for ITEMS ACQUIRED and the operator pass, so the coach never lands on top of a reward window
   if(rankedTile.disabled||!modeSelectVisible()||gameState!=='modeselect'||!r.width||document.querySelector('.rk,.rk-gi,.rktv,.rk-result,.acq,.opp-overlay')||window.RPG_ACQUIRE?.isOpen?.())return;
   clearInterval(waitShown);
   const g=window.RPG_TUTORIAL_GUIDE,key='rpgRankedUnlockSeen:'+tutorialPlayerId();
   try{if(!g||g.active()||localStorage.getItem(key)==='1')return;localStorage.setItem(key,'1');}catch(_){return;}
   g.show({target:rankedTile,chibi:RANKED_CHIBI(),kicker:'NEW MODE UNLOCKED',title:'All Grades Challenge',text:'Tap here to check your rank.',allowTarget:true,clearOnTarget:true,button:{label:'OK',onClick:()=>g.clear()}});
  },400);}
  if(SHOW_TOURNAMENT_TILE)addMode('Tournament', {disabled:true,
    lockedReason:'Scan your teacher’s tournament QR code to join'});
  if(!ADVENTURE_CONTEXT.online){
    const note=document.createElement('p');note.setAttribute('role','status');note.id='localPracticeNotice';
    note.style.cssText='font:800 12px/1.5 system-ui;background:#fff4a8;color:#1b1b1b;padding:9px 12px;margin:10px 0 0';
    note.textContent='LOCAL PRACTICE · UNRANKED · PROGRESS NOT SYNCED';
    overlayChoices.appendChild(note);
  }
  const box = overlayChoices.closest('.overlayBox');
  if(box) box.scrollTop = 0;
  window.RPG_MOTION?.menu(overlayChoices);
}
// ---- Game state ----

  // ---- Async UI flow cancellation ----
  // Prevents countdown/dialogue/etc. from resuming after Reset/Run.
  let uiFlowToken = 0;
  let uiFlowCleanups = [];
  function addUiFlowCleanup(fn){
    uiFlowCleanups.push(fn);
    return () => {
      const i = uiFlowCleanups.indexOf(fn);
      if(i >= 0) uiFlowCleanups.splice(i, 1);
    };
  }
  function cancelUiFlow(){
    uiFlowToken++;
    const toRun = uiFlowCleanups.slice();
    uiFlowCleanups.length = 0;
    for(const fn of toRun){
      try{ fn(); }catch(_){/* ignore */}
    }
    return uiFlowToken;
  }
  function isUiFlow(t){ return t === uiFlowToken; }

  let gameState = "idle";
  let stageIndex = 0;

  let bossHp = 0;
  let bossMaxHp = 0;

  // For non-Stage5 bosses: swap to phase 2 art when HP drops below half
  let bossVariantPhase = 1;
  let baseHitDamage = 1;

  let playerMaxHp = BASE_PLAYER_MAX_HP;
  let playerHp = BASE_PLAYER_MAX_HP;
  let mistakes = 0;
  let guildCorrectThisRun = 0;
  let guildStoryAttemptId = null;

  let continuesLeft = (currentMode === "practice") ? Infinity : MAX_CONTINUES;
  let continuePromptUntilMs = 0;
  let continueListeners = null;
  let pauseListeners = null;
  let pausedBgmState = null;

  // ---- Scoring ----
  // Modes have separate scores.
  // Score carries across stages within the same run/mode.
  let scoreNormal = 0;
  let scorePractice = 0;
  let scoreChallenge = 0;
  let scoreStory = 0;
  let scoreShared = 0;
  let hiScoreShared = 0;

  let hiScoreNormal = loadHighScore("normal");
  let hiScorePractice = 0; // session-only (not saved)
  let hiScoreChallenge = 0; // session-only (not saved)
  let continuesUsedThisRun = 0; // affects future points: ×(0.8^continuesUsed)
  let damageTakenThisStage = 0;
  let damageTakenThisRun = 0;

  function getActiveScore(){
    if(currentMode === "practice") return scorePractice;
    if(currentMode === "challenge") return scoreChallenge;
    if(currentMode === "story") return scoreStory;
    if(currentMode === "shared") return scoreShared;
    return scoreNormal;
  }
  function setActiveScore(v){
    v = Math.max(0, Math.trunc(Number(v) || 0));
    if(currentMode === "practice") scorePractice = v;
    else if(currentMode === "challenge") scoreChallenge = v;
    else if(currentMode === "story") scoreStory = v;
    else if(currentMode === "shared") scoreShared = v;
    else scoreNormal = v;
  }
  function getActiveHiScore(){
    if(currentMode === "practice") return hiScorePractice;
    if(currentMode === "challenge") return hiScoreChallenge;
    if(currentMode === "story") return 0;
    if(currentMode === "shared") return hiScoreShared;
    return hiScoreNormal;
  }
  function setActiveHiScore(v){
    if(unverifiedRun())return;
    v = Math.max(0, Math.trunc(Number(v) || 0));
    if(currentMode === "practice"){
      // Practice scores are session-only (do not write to localStorage)
      hiScorePractice = v;
    }else if(currentMode === "challenge"){
      hiScoreChallenge = v;
    }else if(currentMode === "shared"){
      hiScoreShared = v;
    }else if(currentMode === "story"){
      // Story scores are separate and do not affect Normal records.
    }else{
      hiScoreNormal = v; saveHighScore("normal", v);
    }
  }
  function scorePenaltyMultiplier(){
    if(currentMode === "practice") return 1;
    // 0 continues => ×1.00, 1 => ×0.80, 2 => ×0.64, 3 => ×0.512 ...
    return Math.pow(0.8, Math.max(0, continuesUsedThisRun|0));
  }

  function scoreModeMultiplier(){
    // Mode score multiplier (v148.26: Endless words are worth more at higher Levels)
    if(currentMode==='shared'&&window.RPG_ENDLESS)return window.RPG_ENDLESS.scoreMult(endlessLevelNow());
    return 1;
  }
  // v148.47 Passive score balance. Operators whose passive changes how fast words fall get a
  // score multiplier, so no passive gives a scoring edge and none becomes unplayable.
  //  · Faster (Kurone trending, Fletcher's overdrive): paid in full. A word that falls 25% faster
  //    is on screen 25% shorter and is typed lower (smaller height bonus), so it is worth 25% more.
  //    Extra spawns mostly pay for themselves (more words to score), so they add a quarter.
  //  · Slower or frozen (Livia, Alden, Elise, Anodyne, Isolde, Nora, Mara, Kurone's hold…): half of
  //    the slowdown comes off, never below ×0.75. Slowed words are typed higher up (bigger height
  //    bonus), so this only takes back the extra points, not the passive itself. A word frozen on
  //    its own (Nora, Mara) counts as frozen when it is typed.
  //  Fewer spawns (Mira, Isolde, Anodyne) need nothing: fewer words already means fewer points.
  const RISK_SPAWN_SHARE=0.25,EASE_SHARE=0.5,EASE_FLOOR=0.75;
  function passiveRiskMultiplier(word){
    if(!operatorPassive||currentMode==='story')return 1;
    const t=stageElapsedSec();
    let fall=Number(operatorPassive.getFallMultiplier?.(t));if(!Number.isFinite(fall))fall=1;
    if(word&&operatorPassive.isWordFrozen?.(word,t))fall=0;
    const interval=Number(operatorPassive.getSpawnIntervalMultiplier?.(t))||1;
    const spawn=Math.max(1,interval>0?1/interval:1);
    const speed=fall>=1?fall:Math.max(EASE_FLOOR,1-EASE_SHARE*(1-Math.max(0,fall)));
    return Math.round(speed*(1+RISK_SPAWN_SHARE*(spawn-1))*100)/100;
  }
  function resetRunScoring(){
// Reset current mode run score + penalty.
    setActiveScore(0);
    continuesUsedThisRun = 0;
    damageTakenThisRun = 0;
    damageTakenThisStage = 0;

  }
  function resetAllRunScoring(){
    scoreNormal = 0;
   
    scoreChallenge = 0;
    scoreStory = 0;
    scoreShared = 0;
    continuesUsedThisRun = 0;
  }
  function addScore(points){
    const p = Math.max(0, Math.trunc(Number(points) || 0));
    if(p <= 0) return;
    const ns = getActiveScore() + p;
    setActiveScore(ns);
    if(ns > getActiveHiScore()) setActiveHiScore(ns);
  
    // Coins use the same points you earn as score (persisted). Practice does not earn coins.
    try{ if(!["practice","story","shared"].includes(currentMode) && profileReady && profileReady()) addCoins(p); }catch(_){/* ignore */}
}

  function countEnglishLetters(s){
    // Count A–Z letters only (spaces/punct ignored). "the tallest" => 10
    const norm = normalizeAnswer(s || "");
    const letters = norm.replace(/[^a-z]/g, "");
    return Math.max(0, letters.length);
  }
  function basePointsForAnswer(answer){
    // Simple length-based scoring: 10 points per letter (min 10).
    const n = countEnglishLetters(answer);
    return Math.max(10, n * 10);
  }
  function fallingHeightMultiplier(y){
    // Higher on screen => more points (range ~1.2x .. 2.0x)
    const h = laneHeight();
    const maxY = Math.max(1, h - 30);
    const progress = clamp(y / maxY, 0, 1);     // 0 top, 1 bottom
    const height01 = 1 - progress;              // 1 top, 0 bottom
    return 1.2 + 0.8 * height01;                // 2.0 top, 1.2 bottom
  }
  function calcWordScore(word){
    const base = basePointsForAnswer(word?.answer || "");
    const posMult = (word?.state === "falling") ? fallingHeightMultiplier(word.y || 0) : 1.0;
    const pen = scorePenaltyMultiplier();
    const modeMult = scoreModeMultiplier();
    return Math.max(1, Math.round(base * posMult * pen * modeMult * passiveRiskMultiplier(word)));
  }
  function calcMaximumHexWordScore(word){
    // Hex typing uses the original word's length tier at the highest normal
    // lane-position multiplier (2.0x), then existing mode/Continue modifiers.
    // Summoned words originate from the stage's shortest vocabulary entry.
    const answer=word?.chainHexOrigin?.answer||word?.answer||'';
    return Math.max(1,Math.round(basePointsForAnswer(answer)*2
      *scorePenaltyMultiplier()*scoreModeMultiplier()*passiveRiskMultiplier(word)));
  }
  function calcMinimumWordScore(word){
    // Seraphine's automatically eliminated words use the LOW end (1.2x) of
    // the existing length-based scoring range, with normal mode/continue modifiers.
    // Example: 8 letters = 8 * 10 * 1.2 = 96 (Normal).
    return Math.max(1, Math.round(basePointsForAnswer(word?.answer || "") * 1.2
      * scorePenaltyMultiplier() * scoreModeMultiplier() * passiveRiskMultiplier(word)));
  }

  let wordsOnField = [];

  let restackDirty = false;
  function showDebugStagePicker(){
  const prevState = gameState;
  const wasPlaying = (prevState === "playing");

  if(wasPlaying){
    pauseStageClock();
    showStage5Timer(false);
  }

  gameState = "debugselect";
  setInputsEnabled(false);

  showOverlay(true);
  overlay.style.cursor = "default";
  if(overlayBox) overlayBox.classList.add("debugSmall");

  overlayTitle.textContent = "DEBUG";
  overlayDesc.textContent = "";
  overlayHint.textContent = "";
  countdownText.textContent = "";

  overlayChoices.classList.add("show");
  overlayChoices.innerHTML = "";

  const grid = document.createElement("div");
  grid.className = "debugGrid";
  overlayChoices.appendChild(grid);

  const cleanup = () => {
    overlayChoices.innerHTML = "";
    overlayChoices.classList.remove("show");
    if(overlayBox) overlayBox.classList.remove("debugSmall");
    overlay.removeEventListener("click", onOverlayClick);
    window.removeEventListener("keydown", onKeyDown);
  };

  const exitBack = () => {
    cleanup();
    if(wasPlaying){
      showOverlay(false);
      gameState = "playing";
      setInputsEnabled(true);
      resumeStageClock();
      updateUI();
    }else{
      showModeSelectScreen();
    }
  };

  const onOverlayClick = (e) => {
    if(e.target === overlay) exitBack();
  };

  const onKeyDown = (e) => {
    if(e.key === "Escape") exitBack();
  };

  overlay.addEventListener("click", onOverlayClick);
  window.addEventListener("keydown", onKeyDown);

  const jumpTo = (mode, idx) => {
    cleanup();
    // startStage handles its own overlay / countdown
    setMode(mode);
    startStage(idx);
  };

  const addBtn = (label, mode, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "debugStageBtn";
    btn.textContent = label;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      jumpTo(mode, idx);
    });
    grid.appendChild(btn);
  };

  // Buttons: Normal (Challenge Mode retired in v148.9)
  for(let i=0;i<STAGES_NORMAL.length;i++){
    addBtn(`N${i+1}`, "normal", i);
  }
}

  // v114 — Chapters 1 and 2 only. The three existing lives are three operators.
  // This is isolated from the normal/practice/tournament battle rules.
  const storySquad={ids:[],index:0,knockedOut:[],enabled:false,bench:{}};
  let storySquadSwitchTimer=null;
  let storySquadGraceUntil=0;
  const storyThreeLifeStage=()=>currentMode==='story'&&/^[12]-/.test(String(storySelectedStage?.id||''))||currentMode==='story'&&!!window.RPG_CONQUEST?.run||currentMode==='shared'&&storySquad.ids.length===2; // v148.27 Ranked: 2 operators
  const storySquadVisual=document.getElementById('storySquadVisual');
  const storySquadArt=document.getElementById('storySquadArt');
  const storySquadRoster=document.getElementById('storySquadRoster');
  const storySquadName=document.getElementById('storySquadHeroName');
  const storySquadCount=document.getElementById('storySquadCount');
  const storySquadDeploy=document.getElementById('storySquadDeploy');
  const storyActiveLabel=document.getElementById('storyActiveLabel');
  const storyBossHpRow=document.getElementById('storyBossHpRow');
  const storyEnemySlot=document.getElementById('storyEnemySlot');
  const storyStatusList=document.querySelector('#storyStatusPanel .statusList');
  const storyBgmRow=document.querySelector('#storyStatusPanel .bgmRow');
  const storyContinuesLine=document.getElementById('storyContinuesLine');
  const storyOperatorName=id=>id==='mc'?adventurePlayerDisplayName():String(window.RPG_OPERATOR_PASSIVES?.RULES?.[id]?.name||id).replace(/_/g,' ');
  const storyArtUrl=id=>window.RPG_MEDIA?.url?.(id==='mc'?'assets/characters/mc.webp':emberMedia(`assets/recruitment/${id}.webp`))|| (id==='mc'?'assets/characters/mc.webp':emberMedia(`assets/recruitment/${id}.webp`));
  const storyIconUrl=id=>window.RPG_MEDIA?.url?.(emberMedia(`assets/profile-icons/${id}.webp`))||emberMedia(`assets/profile-icons/${id}.webp`);
  // v119: smaller pre-framed lineup art, independently cropped from the originals.
  // Original recruitment art and boss sprites remain untouched.
  const storyDeploymentArtUrl=id=>window.RPG_MEDIA?.url?.(emberMedia(`assets/deployment/${id}.webp`))||emberMedia(`assets/deployment/${id}.webp`);
  function clearStorySquadSwitch(){
    window.RPG_SQUAD_TUTORIAL?.cancelKnockout();
    if(storySquadSwitchTimer!==null){clearTimeout(storySquadSwitchTimer);storySquadSwitchTimer=null;}
    storySquadDeploy?.classList.remove('show');
    storySquadGraceUntil=0;
  }
  function renderStorySquad(){
    const on=storySquad.enabled&&storyThreeLifeStage();
    // Keep the arena in the proper three-column Story layout after any
    // overlay, async stage preload, or operator switch.
    document.body.classList.toggle('story-squad-layout',on);
    if(storySquadVisual)storySquadVisual.hidden=!on;
    if(storyContinuesLine)storyContinuesLine.hidden=on;
    if(storyActiveLabel)storyActiveLabel.textContent=on?` · ${storyOperatorName(activeOperatorId)}`:'';
    if(!on){
      if(storyBossHpRow&&storyStatusList&&storyBossHpRow.parentElement!==storyStatusList)storyStatusList.prepend(storyBossHpRow);
      if(storyBgmRow&&storyStatusList&&storyBgmRow.parentElement!==storyStatusList)storyStatusList.append(storyBgmRow);
      return;
    }
    if(storyBossHpRow&&storyEnemySlot&&storyBossHpRow.parentElement!==storyEnemySlot)storyEnemySlot.append(storyBossHpRow);
    if(storyBgmRow&&storyEnemySlot&&storyBgmRow.parentElement!==storyEnemySlot)storyEnemySlot.append(storyBgmRow);
    if(storySquadArt){
      const src=storyArtUrl(activeOperatorId);
      if(storySquadArt.dataset.src!==src){
        // Wide illustrated operators (including the 6-stars) were fitted by width
        // into a tall slot, leaving a huge blank band above their artwork.
        // Frame wide art by height and crop the side scenery; keep portrait art intact.
        storySquadArt.classList.remove('storySquadArtWide');
        storySquadArt.onload=()=>{
          const w=storySquadArt.naturalWidth,h=storySquadArt.naturalHeight;
          storySquadArt.classList.toggle('storySquadArtWide',h>0&&w/h>=0.78);
        };
        storySquadArt.dataset.src=src;
        storySquadArt.src=src;
      }
      window.RPG_FACE?.frame(storySquadArt,activeOperatorId||'mc','full'); // v158.1 Ranked duels crop this art: keep the face
      storySquadArt.onerror=()=>{if(!storySquadArt.src.endsWith('mc.webp'))storySquadArt.src='assets/characters/mc.webp';};
      storySquadArt.alt=storyOperatorName(activeOperatorId);
    }
    if(storySquadName)storySquadName.textContent=storyOperatorName(activeOperatorId);
    if(storySquadCount)storySquadCount.textContent=`${Math.max(0,storySquad.ids.length-storySquad.knockedOut.length)}/${storySquad.ids.length}`;
    if(storySquadRoster){
      storySquadRoster.replaceChildren();
      storySquad.ids.forEach((id,i)=>{
        const cell=document.createElement('div');
        cell.className='storySquadCell'+(storySquad.knockedOut.includes(i)?' ko':i===storySquad.index?' active':'');
        const portrait=document.createElement('img');portrait.alt='';portrait.src=storyIconUrl(id);
        portrait.onerror=()=>{portrait.onerror=null;portrait.src='assets/profile-icons/mc.webp';};
        const name=document.createElement('span');name.textContent=storyOperatorName(id);
        const state=document.createElement('small');state.textContent=storySquad.knockedOut.includes(i)?'KO':id==='proxy'&&s2Proxy?(s2Proxy.in?'ON FIELD':'SUPPORT'):i===storySquad.index?(s2ProxyIn()?'WAITING':'ACTIVE'):storySquad.bench&&Number.isFinite(storySquad.bench[i])?'BENCH':'NEXT';
        cell.append(portrait,name,state);storySquadRoster.appendChild(cell);
      });
    }
  }
  function stopStorySquad(){
    window.RPG_CONQUEST?.abort();
    window.RPG_STORY?.cancelConquestOverlay?.();
    clearStorySquadSwitch();storySquad.enabled=false;storySquad.ids=[];storySquad.index=0;storySquad.knockedOut=[];storySquad.bench={};kuroneHype=0;kuronePickClose();
    document.body.classList.remove('story-squad-layout');renderStorySquad();
  }
  async function chooseStorySquad(conquestConfig){
    const opts=arguments[1]||{};
    // v117: cinematic party setup inspired by character-lineup RPGs.
    // Selection is restricted to genuinely owned operators plus the same three starter trials.
    // v148.9: opts.slots=1 turns the same screen into Normal Mode's single Operator Select.
    const SLOTS=[1,2,3].includes(opts.slots)?opts.slots:3,single=SLOTS===1; // v148.27: 2 = Ranked
    const owned=ownedOperatorIds().filter(id=>!(SLOTS===1&&id==='proxy')&&!(SLOTS===2&&id==='mint')); // v192 Proxy supports a squad: not in single-operator modes
    // Ranked uses two places and always retains free choice.
    const emberLead=owned.includes('ember')&&window.RPG_EMBER?.leads(SLOTS);
    const available=[...new Set(owned)];
    if(!single)for(const id of ['alden','livia','kade']){
      if(available.filter(op=>!emberLead||op!=='kurone').length<3&&window.RPG_OPERATOR_PASSIVES?.RULES?.[id]&&!available.includes(id))available.push(id);
    }
    if(available.length<SLOTS)return null;
    return await new Promise(resolve=>{
      // The squad picker is a dedicated pre-battle screen, not a child of
      // the gameplay overlay. This removes its clipping/height dependency.
      const selectScreen=document.getElementById('storySquadSelectScreen');
      const selectMount=document.getElementById('storySquadSelectMount');
      if(!selectScreen||!selectMount){resolve(null);return;}
      // Keep Mode Select underneath the picker so BACK -> Story Map ->
      // MODE SELECT cannot expose the inert battlefield.
      showModeSelectScreen({keepMusic:true});
      const previousInert=!!overlay.inert;
      overlay.inert=true;
      selectMount.replaceChildren();
      selectScreen.classList.toggle('av-assembly',SLOTS===3);
      selectScreen.hidden=false;
      window.RPG_MOTION?.wipe('enter');
      globalThis.RPG_SFX?.slideIn?.(); // v148.43
      selectScreen.setAttribute('aria-hidden','false');
      document.body.classList.add('story-squad-picker-open');
      const eyebrowEl=selectScreen.querySelector('.storySquadSelectEyebrow'),titleEl=document.getElementById('storySquadSelectTitle');
      const oldHead=[eyebrowEl?.textContent,titleEl?.textContent];
      if(single||opts.title){if(eyebrowEl)eyebrowEl.textContent=opts.eyebrow||'NORMAL MODE';if(titleEl)titleEl.textContent=opts.title||'OPERATOR SELECT';}
      selectScreen.classList.toggle('single-select',single);
      selectScreen.classList.toggle('duo-select',SLOTS===2);
      const make=(tag,cls,text)=>{
        const el=document.createElement(tag);
        if(cls)el.className=cls;
        if(text!==undefined)el.textContent=text;
        return el;
      };
      const roster=available.map(id=>({
        id,name:storyOperatorName(id),
        rarity:id==='mc'?0:Number(window.RPG_OPERATOR_PASSIVES?.RULES?.[id]?.rarity||4),
        trial:!owned.includes(id)
      })).sort((a,b)=>Number(a.trial)-Number(b.trial)||b.rarity-a.rarity||a.name.localeCompare(b.name));
      // Use the normal READY flow. The first slot is prefilled for a newly claimed Ember.
      let selected=[];
      if(emberLead)selected=['ember'];
      else if(single&&opts.preselect&&available.includes(opts.preselect))selected=[opts.preselect];
      let activeSlot=0;
      let lockedCount=0; // number of confirmed operators; only the next slot can be edited
      let rarityFilter='all';
      let search='';
      let done=false,choosingMint=false;
      const wrap=make('div','storySquadPicker');
      const stage=make('section','storySquadPickerStage');
      const heading=make('div','storySquadPickerLegend');
      const countText=make('span','storySquadSubhead',`0 / ${SLOTS} SELECTED`);
      heading.append(make('span','storySquadEyebrow',single?'YOUR OPERATOR':'DEPLOYMENT ORDER'),countText);
      const lineup=make('div','storySquadStages');
      lineup.setAttribute('role','group');
      lineup.setAttribute('aria-label',single?'Operator for this battle':`${SLOTS===2?'Two':'Three'} operator lives in deployment order`);
      const cards=[];
      for(let i=0;i<SLOTS;i++){
        const holder=make('div','storySquadStage');
        const card=make('button','storySquadSlot');
        card.type='button';
        const number=make('span','storySquadSlotNumber',String(i+1).padStart(2,'0'));
        const image=make('img','storySquadSlotArt');
        image.alt='';image.decoding='async';
        const label=make('div','storySquadSlotLabel');
        const stars=make('span','storySquadSlotStars');
        const name=make('strong','storySquadSlotName');
        const state=make('span','storySquadSlotState',single?'OPERATOR':i===0?'FIRST':'RESERVE');
        label.append(stars,name,state);
        card.append(number,image,label);
        // v148.98 tap the current box to open the operator list (it expands out of the box)
        const plus=make('span','storySquadSlotPlus','+');plus.setAttribute('aria-hidden','true');card.appendChild(plus);
        if(i===0&&emberLead)card.addEventListener('click',()=>window.RPG_EMBER.pout(selectScreen));
        else card.addEventListener('click',()=>{if(i!==lockedCount)return;activeSlot=i;message.textContent='';openPop();});
        const slotAction=make('div','storySquadSlotAction');
        holder.append(card,slotAction);
        lineup.appendChild(holder);
        cards.push({holder,card,image,name,stars,state,slotAction});
      }
      const ready=make('button','storySquadAction primary storySquadReadyBtn','READY');ready.type='button';
      stage.append(heading,lineup);

      // v148.98 the operator list is no longer a column on the right: it pops out of the box being filled.
      const side=make('aside','storySquadPickerRoster storySquadPop');side.hidden=true;
      side.setAttribute('role','dialog');side.setAttribute('aria-label','Choose an operator');
      const sideHeading=make('div','storySquadRosterHeading');
      const sideTitle=make('strong','','OPERATORS');
      const popClose=make('button','storySquadPopClose','✕');popClose.type='button';popClose.setAttribute('aria-label','Close the operator list');
      sideHeading.append(sideTitle,popClose);
      const searchBox=make('input','storySquadSearch');
      searchBox.type='search';searchBox.placeholder='Search operators';searchBox.setAttribute('aria-label','Search available operators');
      searchBox.autocomplete='off';searchBox.spellcheck=false;
      const filters=make('div','storySquadFilters');
      const filterButtons=[];
      for(const [value,title] of [['all','ALL'],['6','6★'],['5','5★'],['4','4★']]){
        const btn=make('button','storySquadFilter',title);
        btn.type='button';btn.addEventListener('click',()=>{rarityFilter=value;renderRoster();});
        filters.appendChild(btn);filterButtons.push({btn,value});
      }
      const rosterList=make('div','storySquadPickerList');
      rosterList.setAttribute('role','group');rosterList.setAttribute('aria-label','Available operators');
      const message=make('div','storySquadPickerError');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
      side.append(sideHeading,searchBox,filters,rosterList);
      const footer=make('div','storySquadPickerActions');
      const cancel=make('button','storySquadAction secondary','BACK');cancel.type='button';
      const reset=make('button','storySquadAction secondary','RESET');reset.type='button';
      footer.append(message,reset,cancel);
      wrap.classList.add('is-popout');
      wrap.append(stage,side,footer);selectMount.appendChild(wrap);
      const slotNow=()=>cards[Math.min(lockedCount,SLOTS-1)]?.card;
      const guide=single||SLOTS!==3?null:window.RPG_SQUAD_TUTORIAL?.createPicker({screen:selectScreen,mount:selectMount,roster:side,ready,footer,slot:slotNow});
      // v148.98 open / close the pop-out list. It grows out of the box and shrinks back into it.
      let popOpen=false,popAnim=null;
      const popFrom=()=>{const n=slotNow(),c=n?__uiBox(n):null,sb=__uiBox(side);if(!c||!sb.width)return 'inset(0 round 8px)';
        return `inset(${Math.max(0,c.top-sb.top)}px ${Math.max(0,sb.right-c.right)}px ${Math.max(0,sb.bottom-c.bottom)}px ${Math.max(0,c.left-sb.left)}px round 6px)`;};
      const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      function openPop(){
        if(done||lockedCount>=SLOTS||popOpen)return;
        popOpen=true;popAnim?.cancel();
        sideTitle.textContent=single?'CHOOSE YOUR OPERATOR':`CHOOSE OPERATOR ${String(lockedCount+1).padStart(2,'0')}`;
        popAnim?.cancel();side.hidden=false;wrap.classList.add('pop-open');renderRoster();rosterList.scrollTop=0;
        window.RPG_MOTION?.stagger(rosterList.querySelectorAll('.storySquadRosterCard'),14,19);
        globalThis.RPG_SFX?.slideIn?.();
        if(!reduced()&&side.animate)popAnim=side.animate([{clipPath:popFrom(),opacity:.6},{clipPath:'inset(0 round 8px)',opacity:1}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});
        (rosterList.querySelector('.storySquadRosterCard:not([disabled])')||popClose).focus({preventScroll:true});
        guide?.update(lockedCount,false,true);
        opts.onExpand?.(lockedCount,{roster:rosterList,ready,slot:slotNow});
      }
      function closePop(picked){
        if(!popOpen)return;popOpen=false;popAnim?.cancel();
        const end=()=>{if(popOpen)return;side.hidden=true;wrap.classList.remove('pop-open');};
        if(!reduced()&&side.animate&&!done){popAnim=side.animate([{clipPath:'inset(0 round 8px)',opacity:1},{clipPath:popFrom(),opacity:.4}],{duration:200,easing:'cubic-bezier(.4,0,.8,.4)',fill:'forwards'});popAnim.onfinish=end;setTimeout(end,260);}else end(); // timer: closes even if the animation is interrupted
        if(!picked){globalThis.RPG_SFX?.slideOut?.();guide?.update(lockedCount,!!selected[lockedCount],false);opts.onCollapse?.(lockedCount,{roster:rosterList,ready,slot:slotNow});}
        slotNow()?.focus({preventScroll:true});
      }
      popClose.addEventListener('click',()=>closePop(false));

      function renderRoster(){
        filterButtons.forEach(({btn,value})=>{btn.classList.toggle('active',value===rarityFilter);btn.setAttribute('aria-pressed',String(value===rarityFilter));});
        const filtered=roster.filter(o=>(rarityFilter==='all'||String(o.rarity)===rarityFilter)&&o.name.toLowerCase().includes(search.toLowerCase().trim()));
        rosterList.replaceChildren();
        if(!filtered.length)rosterList.append(make('p','storySquadRosterEmpty','No matching operators.'));
        for(const op of filtered){
          const card=make('button','storySquadRosterCard');card.type='button';
          const pos=selected.indexOf(op.id);
          card.classList.toggle('inSquad',pos!==-1);
          card.classList.toggle('highlighted',selected[activeSlot]===op.id);
          card.setAttribute('aria-label',`${op.name}, ${op.rarity} stars${op.trial?', trial':''}${pos>=0?', deployed as '+(pos+1):''}`);
          if(window.RPG_CONQUEST){const st=window.RPG_CONQUEST.stats(op.id,window.RPG_OPERATOR_PASSIVES?.RULES?.[op.id]?.maxHpBonus||0,{},conquestConfig);card.title=`HP ${window.RPG_CONQUEST.displayed(st.hp)} · ATK ${Math.round(st.atk*100)}% · DEF ${Math.round(st.def*100)}%`;}

          // Existing square headshot assets have consistent focal framing.
          // Do not squeeze the tall full-body deployment crops into square roster cards.
          const pic=make('img','');pic.alt='';pic.loading='lazy';pic.src=storyIconUrl(op.id);
          pic.onerror=()=>{pic.onerror=null;pic.src='assets/profile-icons/mc.webp';};
          const details=make('span','storySquadRosterName',op.name);
          const status=make('span','storySquadRosterBadge',pos>=0?String(pos+1):op.trial?'TRIAL':op.rarity?`${op.rarity}★`:'DEFAULT');
          card.append(pic,details,status);
          // v148.10: Kurone must lead the squad (slot 1), so her Shoutout always has teammates.
          const kuroneBlocked=!single&&op.id==='kurone'&&lockedCount!==0&&pos<0;
          const proxyBlocked=op.id==='proxy'&&lockedCount===0&&pos<0; // v192 Proxy can't lead the squad
          // v148.94 operators already locked into an earlier slot are greyed out and can't be picked again.
          const taken=pos>=0&&pos<lockedCount;
          if(taken){card.classList.add('is-taken');card.disabled=true;card.setAttribute('aria-disabled','true');card.title=`${op.name} is already in your squad.`;}
          if(op.id==='mint'&&lockedCount!==0){card.disabled=true;card.classList.add('is-taken');status.textContent='SOLO ONLY';}
          if(kuroneBlocked){card.classList.add('kurone-blocked');status.textContent='1ST ONLY';card.title='Kurone can only be the 1st operator.';}
          if(proxyBlocked){card.classList.add('kurone-blocked');status.textContent='NOT 1ST';card.title='Proxy supports the squad: pick him 2nd or 3rd.';}
          card.addEventListener('click',()=>{
            if(lockedCount>SLOTS-1)return;
            if(kuroneBlocked){message.textContent='Kurone must be 1st!';window.RPG_KURONE_NOTIFY?.();return;}
            if(proxyBlocked){message.textContent='Proxy supports the squad: pick him 2nd or 3rd!';return;}
            const occupied=selected.indexOf(op.id);
            if(occupied>=0 && occupied!==lockedCount){
              message.textContent='Already selected.';return;
            }
            // A choice only previews the operator in the current slot.
            // READY is the explicit lock-in; the next slot stays empty until then.
            selected[lockedCount]=op.id;
            activeSlot=lockedCount;
            message.textContent='';closePop(true);render();
            opts.onPick?.(op.id,ready);
          });
          rosterList.appendChild(card);
        }
      }
      function render(){
        cards.forEach(({holder,card,image,name,stars,state,slotAction},i)=>{
          const id=selected[i],op=roster.find(o=>o.id===id);
          const confirmed=i<lockedCount;
          const locked=i!==lockedCount;
          holder.classList.toggle('selected',i===lockedCount);
          holder.classList.toggle('confirmed',confirmed);
          holder.classList.toggle('empty',!id);
          holder.classList.toggle('locked',locked && !confirmed);
          card.disabled=locked&&!(i===0&&emberLead);
          card.setAttribute('aria-pressed',String(i===activeSlot));
          card.setAttribute('aria-label',`Life ${i+1}: ${op?.name||'Empty'}${locked?', select previous operator first':i===activeSlot?', selected':''}`);
          if(id){
            // Cropped lineup art centers faces and upper bodies even on wide 6-star illustrations.
            const art=id==='mc'?storyArtUrl(id):(storyDeploymentArtUrl(id)||storyArtUrl(id)); // no lineup crop for the default character
            image.hidden=false;
            if(image.dataset.src!==art){
              image.dataset.src=art;image.src=art;
              image.onerror=()=>{image.onerror=null;image.src=storyArtUrl(id);window.RPG_FACE?.frame(image,'');};
            }
            window.RPG_FACE?.frame(image,id); // v158.1 keep each operator's face in view (wide Chromebook slot)
          }else{
            image.hidden=true;image.removeAttribute('src');delete image.dataset.src;image.onerror=null;
          }
          name.textContent=op?.name||(locked?'LOCKED':single?'SELECT OPERATOR':`SELECT ${['FIRST','SECOND','THIRD'][i]}`);
          stars.textContent=op?'★'.repeat(op.rarity):'';
          state.textContent=confirmed?'LOCKED IN':op?(op.trial?'TRIAL · TAP TO CHANGE':'TAP TO CHANGE'):(locked?'':'TAP TO CHOOSE');
          if(i===0&&emberLead){
            state.textContent='FIRST UNTIL 2★';
            card.setAttribute('aria-label','Ember · First until 2 stars');
            card.classList.add('em-first');
          }
          const solo=selected[0]==='mint';
          holder.classList.toggle('mt-locked',solo&&i>0);
          if(solo){
            if(i===0)state.textContent='ALL IN · ONE LIFE';
            else{card.disabled=true;name.textContent='LOCKED';state.textContent='SOLO ONLY';card.setAttribute('aria-label','Locked · Mint plays alone');}
          }
          // There is only one READY button. It physically moves under the current slot.
          slotAction.replaceChildren();
          if(i===lockedCount)slotAction.appendChild(ready);
        });
        countText.textContent=selected[0]==='mint'?'MINT  /  1 LIFE  ·  SOLO':`${lockedCount} / ${SLOTS} LOCKED IN`;
        ready.disabled=!selected[lockedCount];
        renderRoster();
        if(!popOpen)guide?.update(lockedCount,!!selected[lockedCount],false);
      }
      searchBox.addEventListener('input',()=>{search=searchBox.value;renderRoster();});
      const finish=async result=>{
        if(done)return;
        done=true;
        if(result&&SLOTS===3&&window.RPG_ADVENTURE_FX?.prepare)window.RPG_ADVENTURE_FX.prepare(storyOperatorName(result[0]));
        else if(result)window.RPG_MOTION?.wipe('deploy',storyOperatorName(result[0]),SLOTS===1?'OPERATOR LOCKED':'SQUAD READY');
        else window.RPG_MOTION?.back();
        if(result)guide?.finish();else guide?.close();
        window.removeEventListener('keydown',keys);
        if(result&&window.RPG_MOTION&&window.RPG_MOTION.quality()!=='reduced'&&!document.hidden){
          // Close over the selected squad, then tear down at the opaque frame.
          selectMount.inert=true;
          await new Promise(resolve=>setTimeout(resolve,250));
          selectMount.inert=false;
        }
        selectScreen.querySelector('.em-pout')?.remove();
        selectMount.replaceChildren();
        selectScreen.hidden=true;
        overlay.inert=previousInert;
        selectScreen.setAttribute('aria-hidden','true');
        document.body.classList.remove('story-squad-picker-open');
        selectScreen.classList.remove('single-select');
        selectScreen.classList.remove('duo-select');
        if(single||opts.title){if(eyebrowEl)eyebrowEl.textContent=oldHead[0];if(titleEl)titleEl.textContent=oldHead[1];}
        resolve(result);
      };
      const keys=e=>{if(choosingMint)return;if(e.key==='Escape'){e.preventDefault();if(popOpen){closePop(false);return;}globalThis.RPG_SFX?.slideOut?.();finish(null);}};
      window.addEventListener('keydown',keys);
      cancel.addEventListener('click',()=>{globalThis.RPG_SFX?.slideOut?.();finish(null);}); // v148.43
      reset.addEventListener('click',()=>{
        closePop(false);selected=[];lockedCount=0;activeSlot=0;message.textContent='';
        if(emberLead){selected=['ember'];window.RPG_EMBER.pout(selectScreen);}
        render();
        cards[0].card.focus();
      });
      ready.addEventListener('click',async()=>{
        if(done||choosingMint||!selected[lockedCount])return;
        const chosen=selected[lockedCount];
        mintChoice=null;
        if(chosen==='mint'){
          if(lockedCount!==0||SLOTS===2||emberLead)return;
          choosingMint=true;
          const difficulty=await window.RPG_MINT.choose(opts.eyebrow==='PRACTICE');
          choosingMint=false;
          if(!difficulty||done||selectScreen.hidden){ready.focus();return;}
          mintChoice=difficulty;
          finish(['mint']);return;
        }
        if(!single&&lockedCount!==0&&chosen==='kurone'){message.textContent='Kurone must be 1st!';window.RPG_KURONE_NOTIFY?.();return;}
        if(selected.slice(0,lockedCount).includes(chosen)){
          message.textContent='Already selected.';return;
        }
        lockedCount++;
        if(single&&lockedCount===SLOTS){finish(selected.slice());return;}
        if(lockedCount===SLOTS){
          finish(selected.slice());return;
        }
        activeSlot=lockedCount;
        message.textContent='';render();
        cards[lockedCount].card.focus();
        opts.onLocked?.(lockedCount,{roster:rosterList,ready,slot:slotNow}); // v148.54 guides can follow each slot
      });
      render();cards[0].card.focus();
      if(emberLead)opts.onPick?.('ember',ready);
      else opts.onOpen?.({roster:rosterList,ready,slot:slotNow});
      window.RPG_MOTION?.stagger(lineup.children,26,46);
    });
  }
  function swapToNextStoryOperator(){
    if(!storySquad.enabled||gameState!=='playing')return false;
    const leaving=storySquad.index;
    // Rage Quit: Kurone's parting post + Hype (applied once the next operator is in).
    const exit=activeOperatorId==='kurone'?operatorPassive?.kuroneLeave?.('ko')||null:null;
    storySquad.knockedOut.push(storySquad.index);if(storySquad.bench)delete storySquad.bench[leaving];
    const next=storyNextAvailable();
    if(next<0){resetOperatorForStage();clearOutgoingSquadEffects();renderStorySquad();if(typeof kuroneSave==='function')kuroneSave();updateUI();return false;}
    globalThis.RPG_SFX?.deploy?.(); // v148.43 next operator drops in
    storyDeploy(next,{kind:'ko',exit,from:leaving});
    return true;
  }
  // v148.10: the next operator is the first squad member that is neither active nor
  // knocked out. Without Shoutout swaps this is exactly index+1 (the old order).
  function storyNextAvailable(){
    for(let i=0;i<storySquad.ids.length;i++)if(i!==storySquad.index&&!storySquad.knockedOut.includes(i)&&storySquad.ids[i]!=='proxy')return i; // v192 Proxy is support, not a life
    return -1;
  }
  // Kurone's helpers live outside this squad block; tolerate their absence.
  function kuroneSaveSafe(){if(typeof kuroneSave==='function')kuroneSave();}
  function storyDeploy(next,{kind='ko',exit=null,from=storySquad.index}={}){
    storySquad.index=next;
    // Hype belongs to the operator who received it: unused Hype leaves with them.
    if(typeof kuroneHype!=='undefined')kuroneHype=0;
    gameState='squad-deploy';setInputsEnabled(false);answerInput.value='';
    pauseStageClock();window.RPG_CH1_SPECIAL?.suspend?.();setSleepyBgmGain(1);
    window.RPG_VESPER?.retireLupa();
    resetOperatorForStage(); // Retire the outgoing rules engine and its temporary hexes.
    clearOutgoingSquadEffects();
    renderStorySquad();kuroneSaveSafe();updateUI();
    if(storySquadDeploy){storySquadDeploy.textContent=`${storyOperatorName(storySquad.ids[next])} DEPLOYING`;storySquadDeploy.setAttribute?.('data-down',kind==='swap'?'SHOUTOUT':storyOperatorName(storySquad.ids[from]||''));storySquadDeploy.classList.add('show');}
    storySquadSwitchTimer=setTimeout(()=>{
      storySquadSwitchTimer=null;
      if(!storySquad.enabled||gameState!=='squad-deploy'||!(currentMode==='story'||currentMode==='shared'))return;
      activeOperatorId=storySquad.ids[next];
      if(currentMode==='shared'&&typeof duelRt!=='undefined'&&duelRt)duelRt.swap(stageElapsedSec(),activeOperatorId); // v148.71 the ghost remembers when your 1st operator fell
      operatorPassive=window.RPG_OPERATOR_PASSIVES?.create(activeOperatorId,currentMode,undefined,!!window.RPG_CONQUEST?.run)||null;
      globalThis.RPG_FX?.prepare?.(activeOperatorId);
      s2Make(); // v192
      playerMaxHp=BASE_PLAYER_MAX_HP+(operatorPassive?.getMaxHpBonus?.()||0);
      if(window.RPG_CONQUEST?.run)playerMaxHp=window.RPG_CONQUEST.stats(activeOperatorId,operatorPassive?.getMaxHpBonus?.()||0).hp;
      // A swapped-out (benched) operator returns with the HP they left with.
      const benched=storySquad.bench?.[next];
      playerHp=Number.isFinite(benched)&&benched>0?Math.min(playerMaxHp,benched):playerMaxHp;
      if(storySquad.bench)delete storySquad.bench[next];
      // Show the fresh operator and HP before the optional first-KO lesson.
      renderStorySquad();renderProfileHeader();
      storySquadDeploy?.classList.remove('show');
      uiCache.playerHpStr=null;uiCache.nitrateVisible=null;uiCache.nitrateShield=null;
      kuroneSaveSafe();updateUI();
      const resumeReplacement=()=>{
        if(!storySquad.enabled||gameState!=='squad-deploy'||!(currentMode==='story'||currentMode==='shared'))return;
        // Grant a short grace window after a knockout, without resetting the falling words.
        // A voluntary Shoutout swap gets no grace, so it can't be used to dodge damage.
        resumeStageClock();storySquadGraceUntil=kind==='swap'?0:stageElapsedSec()+2;
        window.RPG_CH1_SPECIAL?.start(currentMode,storySelectedStage?.id||'',stageElapsedSec());
        const stageEffect=operatorPassive?.onStageStart?.(playerHp,stageElapsedSec(),wordsOnField);
        s2StageStart(); // v192
        if(stageEffect?.type==='fletcher-last-stand')renderFletcherStatus(stageElapsedSec());
        if(typeof heartDeployed==='function')heartDeployed(stageElapsedSec());
        gameState='playing';setInputsEnabled(true);renderStorySquad();renderProfileHeader();
        updateUI();answerInput.focus();
        if(exit&&typeof kuroneApplyExit==='function')kuroneApplyExit(exit,kind);
      };
      if(kind==='swap'||currentMode==='shared'||!window.RPG_SQUAD_TUTORIAL?.showKnockout(resumeReplacement))resumeReplacement();
    },kind==='swap'?900:1600);
    return true;
  }

  // v86.31 — choose an owned operator for this run; passive effects reset each stage.
  const operatorModeEligible=()=>['normal','practice','story','challenge','shared'].includes(currentMode);
  const ownedOperatorIds=()=>{
    const data=window.ADVENTURE_PLAYER?.recruitment?.owned||{};
    const safe=Object.keys(data).filter(id=>/^[a-z][a-z0-9_]{0,39}$/.test(id)&&!['mc','crimson_knight','silver_knight'].includes(id)&&
      (window.RPG_SIM_MODE||(window.RPG_SEASON?.usable(id)??!!(window.RPG_OPERATOR_PASSIVES?.RULES?.[id]&&!window.RPG_OPERATOR_PASSIVES.RULES[id].placeholder)))); // v191 Season 2 operators only once Season 2 has started (Stage Test: all)
    return ['mc',...safe.sort()];
  };
  let selectedOperatorId=null;
  let activeOperatorId='mc';
  let operatorPassive=null;
  // ---- v192 Season 2 passives (season2-passives.js) --------------------------------------------------------
  // `s2` is the active Season 2 operator's controller (Atone, Spite, Atlas, Lappi, Falcone, Freya, Strix, Cadence).
  // Squad support lives here: Proxy's tag-ins and Friendship, Strix's Gentle Care from reserve, Atlas's revive.
  let s2=null,s2Shield=0,s2SilenceUntil=0,s2HudEl=null,s2HudText='',s2DepthEl=null,s2DepthKey='',s2HudAt=-1;
  let s2Proxy=null,s2Care=0,s2Atlas={clears:0,used:false};
  const S2=()=>window.RPG_S2;
  // Penalties a benched operator's own passive deals keep ticking against that operator (not Proxy).
  const S2_OWN_PENALTY=new Set(['Moonlit Ambush timeout','Contract debt','Pending damage']);
  const s2Healable=()=>!s2ProxyIn()&&activeOperatorId!=='atone';
  function s2ProxyIn(){return !!s2Proxy?.in;}
  function s2Api(){return {
    words:()=>wordsOnField,depth:w=>s2Depth(w),msg:t=>pushMsg(t,true),fx:s2Signal,
    mark:(w,kind,emoji)=>s2MarkWord(w,kind,emoji),unmark:w=>s2UnmarkWord(w),
    hurt:(n,why)=>damagePlayer(n,why),heal:(n,src)=>s2HealActive(n,src),healLowest:(n,src)=>s2HealLowest(n,src),
    shield:(n,cap,src)=>s2AddShield(n,cap,src),silence:sec=>s2Silence(sec),cleanse:w=>s2Cleanse(w),negative:w=>s2Negative(w)};}
  function s2Signal(id,event,details){s2HudAt=-1;try{window.RPG_S2_FX?.cue(id,event,details);}catch(_){}}
  function s2Make(){
    window.RPG_S2_FX?.reset();
    try{s2?.cleanup?.();}catch(_){}
    s2=null;
    const lib=S2();if(!lib||!lib.isS2(activeOperatorId)||activeOperatorId==='proxy'||!operatorModeEligible())return;
    s2=lib.create(activeOperatorId,{mode:currentMode,api:s2Api()});
    const run=window.RPG_CONQUEST?.run;
    if(s2&&run&&currentMode==='story'){const saved=run.s2?.ops?.[activeOperatorId];if(saved)s2.restore?.(saved);}
  }
  function s2Drop(){window.RPG_S2_FX?.reset();wordLane?.classList?.remove('s2-proxy-in','s2-silence');try{s2?.cleanup?.();}catch(_){}s2=null;s2Shield=0;s2HudText='';s2HudEl?.remove();s2HudEl=null;s2DepthEl?.remove();s2DepthEl=null;s2DepthKey='';}
  // Squad state at the start of a run (Conquest keeps it between stages in run.s2).
  function s2SquadInit(){
    s2Proxy=null;s2Care=0;s2Atlas={clears:0,used:false};s2SilenceUntil=0;
    if(!storySquad.enabled)return;
    const run=currentMode==='story'?window.RPG_CONQUEST?.run:null,saved=run?.s2||{};
    const idx=storySquad.ids.indexOf('proxy');
    if(idx>0){const p=saved.proxy||{};s2Proxy={idx,hp:Number.isFinite(p.hp)?p.hp:S2().RULES.proxy.hp,friend:Math.max(0,Math.min(60,Number(p.friend)||0)),
      ko:!!p.ko||storySquad.knockedOut.includes(idx)||(Number.isFinite(p.hp)&&p.hp<=0),in:false,streak:0,wait:S2().proxyTagDelay(),prog:0,boost:0};
      if(s2Proxy.ko&&!storySquad.knockedOut.includes(idx))storySquad.knockedOut.push(idx);}
    s2Care=Number(saved.care)||0;
    if(saved.atlas)s2Atlas={clears:Number(saved.atlas.clears)||0,used:!!saved.atlas.used};
  }
  function s2SaveRun(){
    const run=currentMode==='story'?window.RPG_CONQUEST?.run:null;if(!run)return;
    const ops={...(run.s2?.ops||{})};
    if(s2&&!s2ProxyIn()){const v=s2.save?.();if(v)ops[s2.id]=v;else delete ops[s2.id];}
    for(const i of storySquad.knockedOut){const id=storySquad.ids[i];if(id)delete ops[id];} // a knocked-out operator loses its passive progress
    run.s2={ops,care:s2Care,atlas:{...s2Atlas},proxy:s2Proxy?{hp:s2Proxy.hp,friend:s2Proxy.friend,ko:s2Proxy.ko}:null};
  }
  function s2StageStart(){
    wordLane?.removeAttribute?.('data-sw-paused');
    window.RPG_S2_FX?.reset();
    const t=stageElapsedSec();
    if(s2ProxyIn())s2TagOut('stage');
    wordLane?.classList?.remove('s2-silence');
    s2Shield=0;
    if(s2Proxy){s2Proxy.streak=0;s2Proxy.wait=S2().proxyTagDelay();}
    try{s2?.stageStart?.(t);}catch(e){console.warn('s2 stageStart',e);}
    s2HudAt=-1;
  }
  // Stage won: Proxy steps back without a shield, Atlas counts the clear and may revive a fallen teammate (Conquest).
  function s2StageClear(){
    if(s2ProxyIn())s2TagOut('stage');
    const run=currentMode==='story'?window.RPG_CONQUEST?.run:null;
    if(run&&storySquad.enabled&&storySquad.ids.includes('atlas')){
      const ai=storySquad.ids.indexOf('atlas');
      if(activeOperatorId==='atlas'&&storySquad.index===ai)s2Atlas.clears++;
      if(!s2Atlas.used&&s2Atlas.clears>=S2().RULES.atlas.reviveAfter&&!storySquad.knockedOut.includes(ai)){
        const i=storySquad.knockedOut.find(k=>k!==ai&&storySquad.ids[k]!=='proxy');
        if(i!==undefined){
          const id=storySquad.ids[i],bonus=window.RPG_OPERATOR_PASSIVES?.RULES?.[id]?.maxHpBonus||0;
          const max=window.RPG_CONQUEST.stats(id,bonus).hp;
          storySquad.knockedOut=storySquad.knockedOut.filter(k=>k!==i);
          storySquad.bench[i]=window.RPG_CONQUEST.q(Math.ceil(max*S2().RULES.atlas.revivePct*10-1e-9)/10);
          s2Atlas.used=true;s2Signal('atlas','rescue');pushMsg(`ATLAS · GUARDIAN OF THE FALLEN · ${storyOperatorName(id).toUpperCase()} RETURNS`,true);
          if(typeof kuroneSave==='function')kuroneSave();renderStorySquad();
        }
      }
    }
    s2SaveRun();
  }
  // A typed word was cleared (after the engine's own passive). Returns extra boss damage.
  function s2Correct(w){
    const t=stageElapsedSec();let bonus=0;
    if(s2ProxyIn()){ // Proxy's own words: no Friendship and no progress for the benched operator
      s2Proxy.streak++;s2HudAt=-1;
      if(s2Proxy.streak>=S2().RULES.proxy.back)s2TagOut('back');
      return 0;
    }
    let fx=null;try{fx=s2?.correct?.(w,t)||null;}catch(e){console.warn('s2 correct',e);}
    if(fx?.bonus)bonus+=fx.bonus;
    if(fx?.pushOthers)s2PushAll(fx.pushOthers,w);
    if(fx?.terror)s2PushOne(fx.terror,w);
    if(fx?.spawnPause)spawnAccMs=0;
    const p=s2Proxy;
    if(p&&!p.ko){
      const R=S2().RULES.proxy,before=S2().friendTier(p.friend);
      p.friend=Math.min(R.friendMax,p.friend+1);
      const tier=S2().friendTier(p.friend);
      if(tier>before){s2Signal('proxy','friend');pushMsg(`PROXY · ${['ACQUAINTANCE','COMPANION','CLOSE FRIEND','BEST FRIEND'][tier]}`,true);}
      if(p.boost>0){bonus+=1;p.boost--;}
      if(tier>=1){p.prog++;if(p.prog>=R.healEvery){p.prog=0;if(s2HealActive(1,'PROXY · COMPANION'))s2Signal('proxy','heal');if(tier>=2){p.boost=R.boostWords;s2Signal('proxy','boost');pushMsg('PROXY · CLOSE FRIEND (+1 × 3)',true);}}}
    }
    const si=storySquad.enabled?storySquad.ids.indexOf('strix'):-1;
    if(si>=0&&si!==storySquad.index&&!storySquad.knockedOut.includes(si)){
      s2Care++;if(s2Care>=S2().RULES.strix.careEvery){s2Care=0;if(s2HealActive(1,'STRIX · GENTLE CARE'))s2Signal('strix','heal');}
    }
    if(bonus>0&&operatorStageWithoutBoss()){addScore(Math.round(bonus*10));bonus=0;}
    return bonus;
  }
  // A wrong answer. true = the typo costs no HP (Cadence's Encore).
  function s2Mistake(){
    if(s2ProxyIn()){s2Proxy.streak=0;s2HudAt=-1;return false;}
    try{return !!s2?.mistake?.(stageElapsedSec())?.guard;}catch(_){return false;}
  }
  // Incoming damage before HP: shields, then the operator's own absorbers. Returns what is left.
  function s2Absorb(amount,reason){
    if(!(amount>0))return amount;
    const t=stageElapsedSec();
    if(s2ProxyIn()){
      if(S2_OWN_PENALTY.has(reason)){
        s2Proxy.regHp=Math.max(0,s2Proxy.regHp-amount);
        pushMsg(`${storyOperatorName(s2Proxy.regId).toUpperCase()} takes ${operatorUnits(amount)} (${reason})`,true);
        if(s2Proxy.regHp<=0){s2TagOut('regular-down');playerHp=0;onPlayerDeath();}
        return 0;
      }
      return amount; // Proxy takes it himself: no shields, no Barrier
    }
    if(s2Shield>0){const a=Math.min(s2Shield,amount);s2Shield-=a;amount-=a;globalThis.RPG_FX?.guard?.('block',operatorUnits(a));if(amount<=1e-9)return 0;}
    // v209 a hidden word that lands is a floor hit: Atlas can delay it like a Duel word.
    let a=0;try{a=s2?.absorb?.(amount,reason==='Hidden word'?'Duel':reason,t)||0;}catch(_){}
    if(a>0){amount-=a;globalThis.RPG_FX?.guard?.('block',operatorUnits(a));}
    return amount>1e-9?amount:0;
  }
  function s2HpDamage(n,reason){if(s2ProxyIn())return;try{s2?.hpDamage?.(n,reason,stageElapsedSec());}catch(_){}}
  function s2HealActive(n,src){
    if(!s2Healable()||!(playerHp>0)||playerHp>=playerMaxHp)return false;
    playerHp=Math.min(playerMaxHp,playerHp+n);if(window.RPG_CONQUEST?.run)playerHp=window.RPG_CONQUEST.q(playerHp);
    pushMsg(`${src} (+${operatorUnits(n)} HP)`,true);uiCache.playerHpStr=null;updateUI();return true;
  }
  // The living squad member with the lowest HP (never Atone, never Proxy).
  function s2HealLowest(n,src){
    const cands=[];
    if(s2Healable()&&playerHp>0&&playerHp<playerMaxHp)cands.push({i:storySquad.enabled?storySquad.index:-1,hp:playerHp,active:true});
    if(storySquad.enabled)storySquad.ids.forEach((id,i)=>{
      if(i===storySquad.index||storySquad.knockedOut.includes(i)||id==='atone'||id==='proxy')return;
      const b=storySquad.bench?.[i];if(!Number.isFinite(b))return;
      const bonus=window.RPG_OPERATOR_PASSIVES?.RULES?.[id]?.maxHpBonus||0;
      const max=window.RPG_CONQUEST?.run?window.RPG_CONQUEST.stats(id,bonus).hp:BASE_PLAYER_MAX_HP+bonus;
      if(b<max)cands.push({i,hp:b,max,id});
    });
    if(!cands.length)return false;
    const c=cands.sort((a,b)=>a.hp-b.hp)[0];
    if(c.active)return s2HealActive(n,src);
    storySquad.bench[c.i]=Math.min(c.max,c.hp+n);if(typeof kuroneSave==='function')kuroneSave();
    pushMsg(`${src} · ${storyOperatorName(c.id).toUpperCase()} (+${operatorUnits(n)} HP)`,true);renderStorySquad();return true;
  }
  function s2AddShield(n,cap,src){
    const before=s2Shield;s2Shield=Math.max(s2Shield,Math.min(cap,s2Shield+n));
    if(s2Shield>before)pushMsg(`${src} (🛡 ${operatorUnits(s2Shield)})`,true);updateUI();return s2Shield>before;
  }
  function s2Silence(sec){s2SilenceUntil=Math.max(s2SilenceUntil,stageElapsedSec()+sec);wordLane?.classList?.add('s2-silence');}
  function s2Silenced(t=stageElapsedSec()){return s2SilenceUntil>0&&t<s2SilenceUntil;}
  // Removable negative word effects: Ranked ghost 🎯 marks, Chapter 1 Repression mist and Belladonna's hidden spelling.
  function s2Negative(w){return !!(w&&(w.duelMark||window.RPG_HARD?.covered(w)||w.el?.classList?.contains('rift-repressed')));}
  function s2Cleanse(w){
    if(!w)return false;let done=false;
    if(w.duelMark){duelMarkCleared(w);w.el?.classList?.remove('duel-mark');duelTag(w,w.duelAttack?'👻':'');done=true;}
    if(w.el?.classList?.contains('rift-repressed')){window.RPG_CH1_SPECIAL?.clearRepression?.(w);w.el?.classList?.remove('rift-repressed');done=true;}
    if(window.RPG_HARD?.reveal(w))done=true; // v209 Freya and Lappi show the spelling
    if(done){w.el?.classList?.add('s2-cleansed');setTimeout(()=>w.el?.classList?.remove('s2-cleansed'),600);}
    return done;
  }
  function s2MarkWord(w,kind,emoji){
    if(!w?.el)return;
    let tag=w.el.querySelector(':scope > .s2-tag');
    if(!tag){tag=document.createElement('span');tag.className='s2-tag';tag.setAttribute('aria-hidden','true');w.el.appendChild(tag);}
    if(!window.RPG_S2_FX?.mark(tag,kind))tag.textContent=emoji||'';
    w.el.dataset.s2=kind;w.el.classList.add('s2-marked');
  }
  function s2UnmarkWord(w){if(!w?.el)return;w.el.querySelector(':scope > .s2-tag')?.remove();delete w.el.dataset.s2;w.el.classList.remove('s2-marked');}
  // How far a falling word has travelled toward the place it will land (0 = top, 1 = landing on the stack).
  function s2Depth(w){
    if(!w||!Number.isFinite(w.y))return 0;
    const h=laneHeight();
    const landed=wordsOnField.reduce((n,x)=>n+(x.state==='landed'?wordRows(x):0),0);
    const base=Number.isFinite(w.spawnBaseCount)?w.spawnBaseCount:landed;
    const target=w.ignoreCollision?h-30*wordRows(w):h-30*(base+(w.groupIndex||0)+wordRows(w));
    return target>0?Math.max(0,w.y)/target:1;
  }
  function s2Push(w,frac){if(!w||w.state!=='falling'||!Number.isFinite(w.y))return;w.y=Math.max(0,w.y-frac*laneHeight());setWordY(w.el,w.y);w.el?.classList?.add('s2-pushed');setTimeout(()=>w.el?.classList?.remove('s2-pushed'),500);}
  function s2PushAll(frac,except){for(const w of wordsOnField)if(w!==except&&w.state==='falling'&&!w.duelAttack)s2Push(w,frac);}
  function s2PushOne(frac,except){const w=wordsOnField.filter(x=>x!==except&&x.state==='falling'&&!x.duelAttack&&x.el?.dataset?.s2!=='wolf'&&Number.isFinite(x.y)).sort((a,b)=>b.y-a.y)[0];if(w)s2Push(w,frac);}
  function s2WordFall(w,t){if(!s2)return 1;try{const m=s2.wordFall(w,t);return Number.isFinite(m)&&m>0?m:1;}catch(_){return 1;}}
  function s2SpawnPaused(t){try{return !!s2?.spawnPaused?.(t);}catch(_){return false;}}
  function s2SpawnMult(t){try{return s2?.spawnMult?.(t)||1;}catch(_){return 1;}}
  function s2HasteMult(m,t){try{return s2?s2.hasteMult(m,t):m;}catch(_){return m;}}
  function s2StatusIn(kind,sec){if(!s2||s2ProxyIn())return sec;try{const v=s2.statusIn(kind,sec,stageElapsedSec());return Number.isFinite(v)?v:sec;}catch(_){return sec;}}
  // ---- Proxy: a support who tags in on a timer (squad slot 2 or 3, never a combat life) ----
  function s2TagIn(){
    const p=s2Proxy,R=S2().RULES.proxy;
    p.in=true;p.streak=0;p.regId=activeOperatorId;p.regHp=playerHp;p.regMax=playerMaxHp;p.stash=s2Shield;s2Shield=0;
    try{s2?.bench?.(true);}catch(_){}
    activeOperatorId='proxy';playerMaxHp=R.hp;playerHp=Math.max(0,Math.min(R.hp,p.hp));
    globalThis.RPG_FX?.prepare?.('proxy');wordLane?.classList?.add('s2-proxy-in');
    s2Signal('proxy','enter');
    pushMsg(`PROXY · TAG IN! ${R.back} CORRECT IN A ROW TO SWAP BACK`,true);
    uiCache.playerHpStr=null;renderStorySquad();renderProfileHeader();updateUI();
  }
  // kind: 'back' (5 in a row) · 'ko' (Proxy is down) · 'stage' (the stage ended) · 'regular-down'
  function s2TagOut(kind){
    const p=s2Proxy;if(!p?.in)return;
    p.in=false;p.streak=0;p.hp=kind==='ko'?0:Math.max(0,playerHp);
    activeOperatorId=p.regId;playerMaxHp=p.regMax;playerHp=p.regHp;s2Shield=p.stash||0;p.stash=0;
    try{s2?.bench?.(false);}catch(_){}
    wordLane?.classList?.remove('s2-proxy-in');
    if(kind==='ko'||kind==='back')s2Signal('proxy',kind);
    if(kind==='back'){const n=S2().proxyShield(p.friend);s2AddShield(n,n,'PROXY · SWAP BACK');}
    if(kind==='ko'){p.ko=true;if(!storySquad.knockedOut.includes(p.idx))storySquad.knockedOut.push(p.idx);pushMsg('PROXY IS DOWN · SQUAD SUPPORT LOST',true);}
    p.wait=S2().proxyTagDelay();
    globalThis.RPG_FX?.prepare?.(activeOperatorId);
    uiCache.playerHpStr=null;renderStorySquad();renderProfileHeader();updateUI();
  }
  function s2ProxyTick(t,dt){
    const p=s2Proxy;if(!p||p.ko||p.in||!storySquad.enabled||gameState!=='playing'||!(playerHp>0))return;
    p.wait-=dt;if(p.wait<=0)s2TagIn();
  }
  let s2SpiteLines=null;
  function s2Tick(t,dt){
    s2SpiteLines=null;
    if(!s2&&!s2Proxy){if(s2HudEl)s2Drop();return;}
    try{s2?.tick?.(t,dt);}catch(e){console.warn('s2 tick',e);}
    if(gameState!=='playing')return;
    s2ProxyTick(t,dt);
    if(s2?.id==='spite'&&!s2ProxyIn())s2SpiteLines=s2.depthLines();
    if(s2SilenceUntil&&t>=s2SilenceUntil){s2SilenceUntil=0;wordLane?.classList?.remove('s2-silence');}
    if(t-s2HudAt>=0.2){s2HudAt=t;s2RenderHud(t);}
  }
  function s2RenderHud(t){
    if(!wordLane)return;
    const parts=[];
    const h=s2ProxyIn()?null:s2?.hud?.(t);
    if(h)parts.push(`<b>${h.label}</b> ${h.text}`);
    if(s2Shield>0)parts.push(`🛡 ${operatorUnits(Math.round(s2Shield*10)/10)}`);
    const p=s2Proxy;
    if(p&&!p.ko){const tier=['ACQUAINTANCE','COMPANION','CLOSE FRIEND','BEST FRIEND'][S2().friendTier(p.friend)];
      parts.push(p.in?`<b>PROXY</b> ON FIELD · ${p.streak}/${S2().RULES.proxy.back} IN A ROW`:`<b>PROXY</b> ♥${operatorUnits(p.hp)} · 🤝 ${p.friend} ${tier} · TAG-IN ${Math.max(0,Math.ceil(p.wait))}s`);}
    if(s2Silenced(t))parts.push('<b>SILENCE</b>');
    const text=parts.join(' <i>·</i> ');
    if(text!==s2HudText){s2HudText=text;
      if(!text){s2HudEl?.remove();s2HudEl=null;}
      else{if(!s2HudEl||!s2HudEl.isConnected){s2HudEl=document.createElement('div');s2HudEl.className='s2-status';s2HudEl.setAttribute('role','status');wordLane.appendChild(s2HudEl);}s2HudEl.innerHTML=text;}}
    // Use the same clock and targets as the passive. Effects do not affect play.
    try{
      const state=s2?.debug?.(),id=p?.in?'proxy':s2?.id||'reserve';
      window.RPG_S2_FX?.sync(wordLane,s2HudEl,id,state,t,p,currentMode==='shared',s2?.visualTime?.(t));
      window.RPG_S2_WORDS?.field(wordsOnField,id,state,t,p,s2Depth,s2?.depthLines?.());
    }catch(_){}
    // Spite's depth lines (60 % / 85 %, or 40 % / 65 % while her wolf is out), measured to where words land now
    const lines=!s2ProxyIn()&&s2?.depthLines?.();
    const landed=wordsOnField.reduce((n,x)=>n+(x.state==='landed'?wordRows(x):0),0);
    const key=lines?lines.join(',')+':'+landed:'';
    if(key!==s2DepthKey){s2DepthKey=key;
      if(!lines){s2DepthEl?.remove();s2DepthEl=null;}
      else{if(!s2DepthEl||!s2DepthEl.isConnected){s2DepthEl=document.createElement('div');s2DepthEl.className='s2-depth';s2DepthEl.setAttribute('aria-hidden','true');wordLane.appendChild(s2DepthEl);}
        const land=Math.max(30,laneHeight()-30*(landed+1));
        s2DepthEl.innerHTML=lines.map((f,i)=>`<span class="s2-depth-line${i?' deep':''}" style="top:${(f*land/laneHeight()*100).toFixed(2)}%"><em>${Math.round(f*100)}%</em></span>`).join('');}}
  }
  let operatorPendingLupa=false,operatorPendingHound=false,operatorPendingCrossbow=null;
  function operatorEventRestricted(){
    return !!(window.RPG_CH1_SPECIAL?.isFullyClosed()||window.RPG_VALCREST?.busy?.()||window.RPG_VESPER?.executing?.()||window.RPG_HARD?.busy());
  }
  function resetOperatorPending(){operatorPendingLupa=false;operatorPendingHound=false;operatorPendingCrossbow=null;}

  let lastFletcherPhase='off';
  // var (not let/const): updateUI() runs at start-up before this block is reached.
  var kuroneReady=false;
  // ---- v148.10 Kurone: Live Chat / Shoutout / Rage Quit -------------------------------
  var kuroneLiveEl=document.getElementById('kuroneLive');
  var kuroneViewersEl=document.getElementById('kuroneViewers');
  var kuroneBonusEl=document.getElementById('kuroneBonus');
  var kuroneHypeEl=document.getElementById('kuroneHype');
  var kuroneHypeLeftEl=document.getElementById('kuroneHypeLeft');
  var kuroneShoutBtn=document.getElementById('kuroneShoutout');
  var kuroneDangerEl=document.getElementById('kuroneDanger');
  var kuroneTakenEl=document.getElementById('kuroneTaken');
  var kuroneSpeedEl=document.getElementById('kuroneSpeed');
  var kuroneDangerShown=-1;     // stage index where the DANGER ZONE notification last showed
  var kuroneHype=0;            // words left with +1 damage for the operator after Kurone
  var kuroneClutchUsed=false,kuroneClutchUntil=-1; // v148.83 Not On Stream!: once per run, 3 s at 1 HP
  var kuroneHudKey='';
  var kuroneConquest=()=>currentMode==='story'?window.RPG_CONQUEST?.run||null:null;
  // Adventure keeps the stream in the run (it carries across stages; a new run starts at 0).
  function kuroneSave(){
    const run=kuroneConquest();if(!run)return;
    run.kurone={viewers:activeOperatorId==='kurone'?(operatorPassive?.getViewers?.()||0):0,hype:kuroneHype,bench:{...storySquad.bench}};
  }
  function kuroneRestore(){
    const run=kuroneConquest(),st=run?.kurone;
    kuroneDangerShown=-1;kuroneClutchUsed=!!window.RPG_CONQUEST?.run?.kuroneClutch;kuroneClutchUntil=-1;kuroneShoutBtn?.classList.remove('is-urgent');
    if(!run){kuroneHype=0;storySquad.bench={};return;}
    kuroneHype=Math.max(0,Number(st?.hype)||0);
    storySquad.bench={...(st?.bench||{})};
    if(activeOperatorId==='kurone')operatorPassive?.setViewers?.(st?.viewers||0);
  }
  function kuroneBonusLabel(tier,v){
    if(!tier)return '';
    const P=window.RPG_OPERATOR_PASSIVES,r=P?.RULES?.kurone;if(!r)return '';
    if(kuroneConquest())return `+${window.RPG_CONQUEST.displayed(P.kuroneBonus(v))} / word`;
    const steps=P.kuroneSteps(v);
    if(steps)return `+1 / word · +${steps+1} every 5th`;
    return r.every[tier]===1?'+1 / word':`+1 every ${r.every[tier]===2?'2nd':'3rd'} word`;
  }
  function kuroneHud(){
    if(!kuroneReady)return; // updateUI() also runs during start-up, before this block
    const on=activeOperatorId==='kurone'&&!!operatorPassive?.rule;
    const v=on?operatorPassive.getViewers():0,tier=window.RPG_OPERATOR_PASSIVES?.kuroneTier?.(v)||0;
    const canShout=on&&storySquad.enabled&&gameState==='playing'&&storyNextAvailable()>=0;
    const key=`${on}|${v}|${kuroneHype}|${canShout}|${!!kuroneConquest()}|${activeOperatorId}|${Math.round(playerHp*10)}`;
    if(key===kuroneHudKey)return;kuroneHudKey=key;
    const P=window.RPG_OPERATOR_PASSIVES;
    const taken=on?P.kuroneTaken(v):1,speed=on?P.kuroneSpeed(v):1,danger=on&&v>30;
    if(kuroneDangerEl){
      kuroneDangerEl.hidden=!danger;
      if(danger){kuroneTakenEl.textContent=taken>1?`×${taken} DMG`:'TYPO = ½';kuroneTakenEl.title=taken>1?`Kurone takes ×${taken} damage`:'A typo makes half the viewers leave';kuroneSpeedEl.textContent=speed>1?`⏩ +${Math.round((speed-1)*100)}%`:'';kuroneSpeedEl.title='Words fall and appear faster';kuroneSpeedEl.hidden=speed<=1;}
    }
    wordLane?.classList.toggle('kurone-trending',on&&speed>1);
    // Pulse her HP when one more ordinary hit would knock her out.
    const nextHit=kuroneConquest()?taken*1:Math.ceil(taken-1e-9);
    document.getElementById('playerMeter')?.classList.toggle('kurone-hp-danger',on&&playerHp>0&&playerHp<=nextHit);
    if(kuroneLiveEl){
      kuroneLiveEl.hidden=!on;
      if(on){
        kuroneViewersEl.textContent=String(v);
        kuroneLiveEl.querySelectorAll('.kurone-live-pips i').forEach(i=>i.classList.toggle('on',v>=Number(i.dataset.at)));
        kuroneLiveEl.className=`kurone-live tier-${tier}${v>30?' danger':''}`;
        kuroneBonusEl.textContent=kuroneBonusLabel(tier,v);
        kuroneLiveEl.setAttribute('aria-label',`Live chat: ${v} viewers`);
      }
    }
    if(kuroneHypeEl){kuroneHypeEl.hidden=!(kuroneHype>0&&activeOperatorId!=='kurone');if(kuroneHypeLeftEl)kuroneHypeLeftEl.textContent=String(kuroneHype);}
    if(kuroneShoutBtn)kuroneShoutBtn.hidden=!canShout;
  }
  // Chat reactions: happy faces float up on a correct word, sad ones drop on a typo.
  var KURONE_HAPPY=['😆','❤️','👍','🔥','✨','😂','💖'],KURONE_SAD=['😢','💔','😭','😞'];
  function kuroneReact(kind,text=''){
    if(!kuroneLiveEl||kuroneLiveEl.hidden)return;
    if(document.querySelectorAll('.kurone-react').length>8)return;
    const r=__uiBox(kuroneLiveEl);if(!r.width)return;
    const el=document.createElement('div');
    const list=kind==='sad'?KURONE_SAD:KURONE_HAPPY;
    el.className=`kurone-react${kind==='sad'?' sad':''}${kind==='tier'?' big':''}`;
    el.innerHTML=`${kind==='tier'?'🎉':list[Math.floor(Math.random()*list.length)]}${text?`<small>${text}</small>`:''}`;
    el.style.left=`${r.left+r.width*(0.15+Math.random()*0.35)}px`;el.style.top=`${r.top-8}px`;
    el.style.setProperty('--dx',`${Math.round((Math.random()-.5)*24)}px`);
    el.setAttribute('aria-hidden','true');document.body.appendChild(el);setTimeout(()=>el.remove(),1300);
    replayClass(kuroneViewersEl,kind==='sad'?'drop':'bump',['bump','drop']);
  }
  function kuroneOnChat(effect){
    if(effect.type==='kurone-chat'){
      kuroneHud();if(!effect.paused)kuroneReact(effect.tierUp?'tier':'happy',effect.tierUp?`${effect.viewers} VIEWERS`:'+1');
      if(effect.tierUp||effect.stepUp)pushMsg(`KURONE · LIVE CHAT ${effect.viewers} VIEWERS (${kuroneBonusLabel(effect.tier,effect.viewers).toUpperCase()})`,true);
      if(effect.enteredDanger&&kuroneDangerShown!==stageIndex){kuroneDangerShown=stageIndex;kuroneHold('DANGER ZONE!','A typo now = HALF my viewers leave!','angry');}
      if(effect.stepUp&&effect.viewers>=50)pushMsg(`KURONE · TRENDING: WORDS +${Math.round((window.RPG_OPERATOR_PASSIVES.kuroneSpeed(effect.viewers)-1)*100)}% FASTER`,true);
    }else if(effect.type==='kurone-leave'){
      kuroneHud();if(effect.lost>0)kuroneReact('sad',effect.half?`-${effect.lost} (HALF)`:`-${effect.lost}`);
      // Any typo in the danger zone (half the viewers leave): the shocked sticker, no timer.
      if(effect.half)window.RPG_KURONE_NOTIFY?.('NOOO!',`Half my viewers left (−${effect.lost})!`,{sticker:'shocked'});
      pushMsg(`KURONE · ${effect.lost} VIEWERS LEFT${effect.half?' (HALF)':''} (${effect.viewers})`,true);
    }
    kuroneSave();
  }
  // DANGER ZONE pause: spawning and falling stop for exactly as long as the notification
  // shows (it carries a countdown). Typing still works: normal damage, scaled typo damage.
  var KURONE_HOLD_SEC=3.2;
  function kuroneHold(text,sub,sticker){
    operatorPassive?.startDangerHold?.(stageElapsedSec(),KURONE_HOLD_SEC);
    window.RPG_KURONE_NOTIFY?.(text,sub,{sticker,seconds:KURONE_HOLD_SEC});
    pushMsg(`KURONE · ${text} (WORDS PAUSED ${KURONE_HOLD_SEC}s)`,true);
  }
  // Parting post (burst) and Hype once the next operator is on the field.
  function kuroneApplyExit(exit,kind){
    if(!exit)return;
    if(exit.hype>0){kuroneHype=Math.max(kuroneHype,exit.hype);}
    if(exit.tier)globalThis.RPG_FX?.passive?.({type:kind==='swap'?'kurone-shoutout':'kurone-ragequit',burst:exit.burst,hype:exit.hype,viewers:exit.viewers,characterId:'kurone'});
    if(exit.burst>0&&duelRt&&currentMode==='shared')duelRt.passive(stageElapsedSec(),exit.burst); // v148.77 parting post hits the ghost
    if(exit.burst>0&&!operatorStageWithoutBoss()&&gameState==='playing'){
      const conquest=kuroneConquest();
      const shown=conquest?window.RPG_CONQUEST.displayed(exit.burst):exit.burst;
      pushMsg(`KURONE · ${kind==='swap'?'SHOUTOUT':'RAGE QUIT'} PARTING POST (+${shown} DMG)`,true);
      let postStrike;
      try{postStrike=globalThis.RPG_FX?.attack?.({defer:true,ranked:currentMode==='shared',operatorId:'kurone',damage:exit.burst,crit:false,effect:{type:'kurone-burst',characterId:'kurone'},display:shown});}catch(_){}
      damageBoss(exit.burst,postStrike);
    }
    if(exit.hype>0)pushMsg(`📣 HYPE: +${operatorUnits(1)} DAMAGE ON THE NEXT ${kuroneHype} WORDS`,true);
    kuroneSave();kuroneHudKey='';kuroneHud();
  }
  // v148.83 Not On Stream!: once per run, a hit that would knock Kurone out leaves her at 1 HP and
  // nothing hurts her for 3 s. Her panic sticker tells you to press SHOUTOUT (or just panics when
  // there is nobody to swap to). Returns true when it caught the hit.
  const KURONE_CLUTCH_SEC=3;
  function kuroneClutchActive(t=stageElapsedSec()){return activeOperatorId==='kurone'&&gameState==='playing'&&t<kuroneClutchUntil;}
  function kuroneClutch(hpDamage,conquest){
    if(activeOperatorId!=='kurone'||!operatorPassive?.rule||kuroneClutchUsed||gameState!=='playing'||playerHp-hpDamage>0)return false;
    kuroneClutchUsed=true;if(window.RPG_CONQUEST?.run)window.RPG_CONQUEST.run.kuroneClutch=true;
    const one=conquest?0.1:1,took=Math.max(0,playerHp-one),t=stageElapsedSec();
    damageTakenThisStage+=took;damageTakenThisRun+=took;playerHp=one;kuroneClutchUntil=t+KURONE_CLUTCH_SEC;
    if(took>0){globalThis.RPG_FX?.player?.({amount:took,reason:'kurone-clutch',display:conquest?window.RPG_CONQUEST.displayed(took):took});playPlayerHitSfx();flashPlayerDamage();}
    globalThis.RPG_FX?.guard?.('immune');
    const canShout=storySquad.enabled&&storyNextAvailable()>=0&&!!kuroneShoutBtn;
    if(canShout)window.RPG_KURONE_NOTIFY?.('SHOUTOUT!','📣 SHOUTOUT NOW!!!!! 😭📣',{sticker:'panic',seconds:KURONE_CLUTCH_SEC,countLabel:'🛡 NO DAMAGE FOR'});
    else window.RPG_KURONE_NOTIFY?.('AHHHHHHHHHHHH!','',{sticker:'panic',seconds:KURONE_CLUTCH_SEC,countLabel:'🛡 NO DAMAGE FOR'});
    kuroneShoutBtn?.classList.toggle('is-urgent',canShout);
    document.getElementById('playerMeter')?.classList.add('kurone-clutch-hp');
    setTimeout(()=>{kuroneShoutBtn?.classList.remove('is-urgent');document.getElementById('playerMeter')?.classList.remove('kurone-clutch-hp');},KURONE_CLUTCH_SEC*1000);
    pushMsg(`KURONE · NOT ON STREAM! 1 HP, NO DAMAGE FOR ${KURONE_CLUTCH_SEC}s`,true);
    kuroneHudKey='';updateUI();
    return true;
  }
  // Shoutout: pause, pick an available squad member, swap Kurone out (no grace period).
  var kuronePickEl=null,kuronePickKeys=null;
  function kuronePickClose(){
    if(kuronePickKeys)window.removeEventListener('keydown',kuronePickKeys,true);kuronePickKeys=null;
    kuronePickEl?.remove();kuronePickEl=null;
  }
  function kuroneShoutout(){
    if(activeOperatorId!=='kurone'||!storySquad.enabled||gameState!=='playing'||storyNextAvailable()<0)return;
    const choices=storySquad.ids.map((id,i)=>({id,i})).filter(o=>o.i!==storySquad.index&&!storySquad.knockedOut.includes(o.i)&&o.id!=='proxy');
    gameState='kurone-swap';setInputsEnabledSoft(false);pauseStageClock();window.RPG_CH1_SPECIAL?.suspend?.();
    const precise=!!kuroneConquest();
    const preview=window.RPG_OPERATOR_PASSIVES.kuroneExit(operatorPassive?.getViewers?.()||0,'swap',precise);
    const show=n=>precise?window.RPG_CONQUEST.displayed(n):n;
    const box=document.createElement('div');box.className='kurone-pick';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Shoutout: choose who takes over');
    const hpOf=o=>{
      const bonus=window.RPG_OPERATOR_PASSIVES?.RULES?.[o.id]?.maxHpBonus||0;
      const max=window.RPG_CONQUEST?.run?window.RPG_CONQUEST.stats(o.id,bonus).hp:BASE_PLAYER_MAX_HP+bonus;
      const benched=storySquad.bench[o.i];const hp=Number.isFinite(benched)?benched:max;
      return `${show(hp)}/${show(max)}`;
    };
    box.innerHTML=`<div class="kurone-pick-box"><h2>📣 SHOUTOUT!</h2>
      <p class="kurone-pick-formula">${preview.tier?`💥 +${show(preview.burst)} · 📣 +1 × ${preview.hype} words`:'👁 0–9 viewers: no bonus yet'}</p>
      <div class="kurone-pick-list">${choices.map((o,k)=>`<button type="button" class="kurone-pick-card" data-i="${o.i}"><img alt="" src="${storyIconUrl(o.id)}"><span>${escapeHtml(storyOperatorName(o.id))}<small>HP ${hpOf(o)}</small></span><kbd>${k+1}</kbd></button>`).join('')}</div>
      <button type="button" class="kurone-pick-cancel">✕ CANCEL (ESC)</button></div>`;
    document.body.appendChild(box);kuronePickEl=box;
    const resume=()=>{kuronePickClose();if(gameState!=='kurone-swap')return;resumeStageClock();gameState='playing';setInputsEnabledSoft(true);kuroneHudKey='';updateUI();answerInput.focus();};
    const choose=i=>{
      kuronePickClose();if(gameState!=='kurone-swap')return;
      const exit=operatorPassive?.kuroneLeave?.('swap')||null;
      storySquad.bench[storySquad.index]=playerHp;
      const from=storySquad.index;
      storyDeploy(i,{kind:'swap',exit,from});
    };
    box.querySelectorAll('.kurone-pick-card').forEach(b=>b.addEventListener('click',()=>choose(Number(b.dataset.i))));
    box.querySelector('.kurone-pick-cancel').addEventListener('click',resume);
    kuronePickKeys=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();resume();return;}
      const n=Number(e.key);if(n>=1&&n<=choices.length){e.preventDefault();e.stopImmediatePropagation();choose(choices[n-1].i);}
    };
    window.addEventListener('keydown',kuronePickKeys,true);
    setTimeout(()=>box.querySelector('.kurone-pick-card')?.focus(),30);
  }
  kuroneShoutBtn?.addEventListener('click',e=>{e.preventDefault();kuroneShoutout();});
  kuroneReady=true; // Kurone's HUD may now read the operator state

  const nitrateShieldEl=document.getElementById('nitrateShield');
  const nitrateShieldSegments=Array.from(nitrateShieldEl?.querySelectorAll('.nitrate-shield-segment')||[]);
  let fletcherStatusEl=null;
  let fletcherStatusLastText='';
  // Chain Cleave owns only the temporary hex visuals/word replacements.
  // Its activation clock is in operator-passives and is pause-aware.
  let chainHexEntry=null,chainHexStatusEl=null,chainHexStatusText='';
  function hexWord(word, summoned=false){
    if(!chainHexEntry||!word||word.bnKind||word.valcrestKind==='duel'||word.vesperExecution||word.chainHexed||word.foxfireHidden||word.ex2Hacked||word.ex3ExpiredGhost||word.s5Permafrost)return false;
    if(word.state!=='falling'&&word.state!=='landed')return false;
    word.chainHexOrigin={prompt:word.prompt,answer:word.answer,answerNorm:word.answerNorm,
      shownPrompt:word.promptEl?.textContent??word.prompt,
      shownAnswer:word.answerEl?.textContent??word.answer,
      shownTag:word.tagEl?.textContent??''};
    window.RPG_CH1_SPECIAL?.clearRepression?.(word);
    word.chainHexed=true;word.chainHexSummoned=!!summoned;
    word.prompt=chainHexEntry.prompt;word.answer=chainHexEntry.answer;
    word.answerNorm=normalizeAnswer(word.answer);
    if(word.promptEl)word.promptEl.textContent=word.prompt;
    if(word.answerEl)word.answerEl.textContent=word.answer;
    if(typeof fitAnswerToRight==='function')fitAnswerToRight(word.el);
    if(word.tagEl)word.tagEl.textContent='☾';
    word.el?.classList?.add('operator-chain-hex');
    return true;
  }
  function clearChainCleaveHex(){
    let removed=false;
    for(const word of [...wordsOnField]){
      if(word.chainHexSummoned){removeWord(word.id);removed=true;continue;}
      const original=word.chainHexOrigin;
      if(!original)continue;
      word.prompt=original.prompt;word.answer=original.answer;word.answerNorm=original.answerNorm;
      if(word.promptEl)word.promptEl.textContent=original.shownPrompt;
      if(word.answerEl)word.answerEl.textContent=original.shownAnswer;
    if(typeof fitAnswerToRight==='function')fitAnswerToRight(word.el);
      if(word.tagEl)word.tagEl.textContent=original.shownTag;
      delete word.chainHexed;delete word.chainHexOrigin;delete word.chainHexSummoned;
      word.el?.classList?.remove('operator-chain-hex');
    }
    if(removed){restackDirty=true;restackLanded();}
    chainHexEntry=null;
    chainHexStatusEl?.remove();chainHexStatusEl=null;chainHexStatusText='';
  }
  function syncChainCleaveHex(time){
    if(!chainHexEntry)return;
    if(!operatorPassive?.isChainCleaveActive(time)){
      clearChainCleaveHex();
      pushMsg('CHAIN CLEAVE · HEX ENDED',true);
      return;
    }
    if(!chainHexStatusEl||!chainHexStatusEl.isConnected){
      chainHexStatusEl=document.createElement('div');
      chainHexStatusEl.className='operator-chain-hex-status';
      chainHexStatusEl.setAttribute('aria-live','off');
      wordLane?.appendChild(chainHexStatusEl);
      chainHexStatusText='';
    }
    const remaining=operatorPassive.getChainCleaveRemaining(time);
    const label=`CHAIN CLEAVE · ${remaining.toFixed(1)}s`;
    if(label!==chainHexStatusText){chainHexStatusText=label;chainHexStatusEl.textContent=label;}
  }
  function startChainCleaveHex(effect){
    // The combo-triggering word was already removed. Only words still on
    // the field at activation are eligible for the 2-or-fewer condition.
    chainHexEntry=operatorShortestStageEntry();
    if(!chainHexEntry)return;
    const currentlyTypeable=wordsOnField.filter(w=>
      (w.state==='falling'||w.state==='landed')&&!w.foxfireHidden&&!w.ex2Hacked&&!w.ex3ExpiredGhost&&!w.s5Permafrost);
    for(const word of currentlyTypeable)hexWord(word);
    if(currentlyTypeable.length<=effect.maxExisting&&!operatorEventRestricted()){
      // Four extra words are deliberately NOT normal timed spawns. They
      // have no stage-mechanic spawn hooks and are removed when the hex ends.
      for(let i=0;i<effect.extraWords;i++){
        const word=spawnOneWord({forceOperatorSpawn:true,operatorHexSummoned:true,
          state:'falling',y:-30-i*32,countSpawn:false,skipMechanicHooks:true,
          preventEx4Infection:true,prompt:chainHexEntry.prompt,answer:chainHexEntry.answer});
        if(word)hexWord(word,true);
      }
    }
    syncChainCleaveHex(stageElapsedSec());
    pushMsg('CHAIN CLEAVE · 4s HEX',true);
  }
  // v102: Foxfire rewinds visually while the model remains safely at the top.
  const FOXFIRE_REWIND_MS=580;
  let foxfireRewindTimer=null,foxfireRewindTicket=0;
  function cancelFoxfireRewind(){
    foxfireRewindTicket++;
    if(foxfireRewindTimer!==null){clearTimeout(foxfireRewindTimer);foxfireRewindTimer=null;}
    for(const word of wordsOnField){
      word.el?.classList?.remove('operator-foxfire-rewinding');
      word.el?.style?.removeProperty?.('--tavi-rewind-distance');
    }
    wordLane?.classList?.remove('operator-foxfire-rewinding');
  }
  function equippedOperatorIconSrc(){
    const id=getSelectedOperator();
    if(storySquad.enabled&&storyThreeLifeStage())return emberMedia(`assets/profile-icons/${activeOperatorId}.webp`);
    if(id==='ember'&&window.RPG_EMBER)return window.RPG_EMBER.asset('profile-icons');
    return `assets/profile-icons/${id}.webp`;
  }
  function getSelectedOperator(){
    const roster=ownedOperatorIds();
    if(!roster.includes(selectedOperatorId)){
      let saved='';
      try{saved=localStorage.getItem(adventureKey('selectedOperator'))||'';}catch(_){}
      const featured=window.ADVENTURE_PLAYER?.selected_character;
      selectedOperatorId=roster.includes(saved)?saved:roster.includes(featured)?featured:'mc';
    }
    return selectedOperatorId;
  }
  // v148.42 Mode Select showcase: cosmetic only, saved separately from the battle operator.
  let showcaseOperatorId=null;
  function getShowcaseOperator(){
    const roster=ownedOperatorIds();
    if(!roster.includes(showcaseOperatorId)){
      let saved='';try{saved=localStorage.getItem(adventureKey('showcaseOperator'))||'';}catch(_){}
      showcaseOperatorId=roster.includes(saved)?saved:getSelectedOperator(); // first time: whoever was shown before
    }
    return showcaseOperatorId;
  }
  function setShowcaseOperator(id){
    showcaseOperatorId=ownedOperatorIds().includes(id)?id:'mc';
    try{localStorage.setItem(adventureKey('showcaseOperator'),showcaseOperatorId);}catch(_){}
  }
  function selectOperator(id){
    selectedOperatorId=ownedOperatorIds().includes(id)?id:'mc';
    try{localStorage.setItem(adventureKey('selectedOperator'),selectedOperatorId);}catch(_){}
    // Immediately refresh both the in-game HUD and the Adventure intro portrait.
    renderProfileHeader();
  }
  // One ticket per completed game (all encounters of a territory share it).
  // A word belongs to whoever was on the field at the moment of the accepted submission.
  var emberRun,emberBar,emberKey;
  function emberBegin(){
    const lib=window.RPG_EMBER,run=currentMode==='story'?window.RPG_CONQUEST?.run:null;
    emberRun=null;
    if(!lib||!(storySquad.enabled?storySquad.ids.includes('ember'):activeOperatorId==='ember'))return;
    if(run?.emberRun){emberRun=run.emberRun;return;}
    const n=lib.level();
    if(n===6)window.RPG_EMBER_FX?.prepare?.();
    const ticket={id:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(18)),x=>x.toString(16).padStart(2,'0')).join(''),pid:ADVENTURE_CONTEXT.public_id};
    emberRun={n,ticket,total:0,battle:lib.battle(n,currentMode==='shared')};
    if(run)run.emberRun=emberRun;
  }
  function emberActive(){return !!emberRun&&activeOperatorId==='ember'&&!s2ProxyIn();}
  function emberFinish(){
    if(!emberRun?.total||unverifiedRun()||window.RPG_SIM_MODE||ADVENTURE_CONTEXT.simulator||
       !['normal','story','shared','practice'].includes(currentMode)||rankedRun?.schoolCancelled||
       (currentMode==='story'&&window.RPG_CONQUEST?.run?.unranked)||
       (currentMode==='shared'&&(rankedTutorialActive||rankedCalibActive||endlessEndReason==='quit')))return;
    void window.RPG_EMBER.finish(emberRun.ticket,emberRun.total);
  }
  function emberCorrect(best){
    if(!emberActive()||emberRun.n<5)return null;
    const pool=currentMode==='shared'?SHARED_WORDS:operatorStageWordEntries();
    const other=wordsOnField.filter(w=>!w.ex2Hacked&&!w.foxfireHidden&&!w.ex3ExpiredGhost&&
        !w.vesperExecution&&w.valcrestKind!=='duel'&&!window.RPG_VESPER?.locked(w));
    const fx=emberRun.battle.correct(best.answer,other,pool.length?pool:WORDS,operatorEventRestricted());
    if(!fx)return null;
    let top=wordsOnField.reduce((y,w)=>w.state==='falling'?Math.min(y,w.y):y,0);
    for(const {word,entry,speed} of fx.replacements){
      top-=36;
      const fresh=spawnOneWord({...entry,countSpawn:false,skipMechanicHooks:true,heartReturn:true,forceOperatorSpawn:true,y:top});
      if(!fresh)continue;
      fresh.emberSpeed=speed;
      fresh.el?.classList.add(speed<1?'operator-ember-slow':'operator-ember-short');
      window.RPG_EMBER_FX?.cut(word.el);
      removeWord(word.id);
    }
    if(operatorStageWithoutBoss())fx.bonusDamage=0;
    return fx;
  }
  function emberClear(){
    if(!emberActive()||gameState!=='playing'||answerInput.disabled||operatorEventRestricted()||(currentMode!=='shared'&&bossHp<=0&&!operatorStageWithoutBoss()))return;
    const conquest=currentMode==='story'&&window.RPG_CONQUEST?.run;
    const fx=emberRun.battle.clear(bossHp,wordsOnField.length,operatorStageWithoutBoss(),conquest?.1:1);
    answerInput.focus({preventScroll:true});
    if(!fx)return;
    const rect=__uiBox(emberBar);
    for(const [i,w] of wordsOnField.slice().entries()){
      if(i<12)window.RPG_EMBER_FX?.cut(w.el,i*9);
      removeWord(w.id);
    }
    let strike;
    try{strike=globalThis.RPG_FX?.attack?.({defer:true,ranked:currentMode==='shared',rect,operatorId:'ember',
      effect:fx,damage:fx.damage,display:operatorUnits(fx.damage)});}catch(_){}
    if(fx.damage>0)damageBoss(fx.damage,strike);else strike?.land?.(false);
    updateUI();
  }
  // Recheck even when the HUD is unchanged. Spawns, armor and stage locks can change independently.
  var emberMarked;
  function emberMarks(ready){
    if(!ready&&!emberMarked)return;
    emberMarked=ready;
    for(const w of wordsOnField){
      w.el?.classList.toggle('operator-ember-ready',!!ready&&window.RPG_EMBER.eligible(w));
    }
  }
  function emberHud(){
    if(!emberActive()||emberRun.n<5||gameState!=='playing'||answerInput.disabled){
      emberMarks(false);
      if(emberBar&&!emberBar.hidden)emberBar.hidden=true;
      return;
    }
    if(!emberBar){
      emberBar=document.createElement('div');
      emberBar.className='em-controls';
      emberBar.innerHTML='<span role="img"></span><button type="button" title="Checkmate · Clear the field once this run">CLEAR</button>';
      emberBar.lastElementChild.addEventListener('click',emberClear);
      document.getElementById('inputBar').append(emberBar);
    }
    emberBar.hidden=false;
    const s=emberRun.battle.state(),blocked=operatorEventRestricted(),disabled=s.used||!wordsOnField.length||blocked;
    emberMarks(s.charge>0&&!blocked);
    const key=[s.n,s.charge,s.used,disabled].join('/');
    if(key===emberKey)return;
    emberKey=key;
    const pips=emberBar.firstElementChild,button=emberBar.lastElementChild;
    pips.textContent='◆'.repeat(s.charge)+'◇'.repeat(s.limit-s.charge);
    pips.setAttribute('aria-label',s.charge+' charges');
    button.hidden=s.n!==6;button.disabled=disabled;button.textContent=s.used?'USED':'CLEAR';
  }

  function prepareOperatorForRun(){
    clearStorySquadSwitch();
    storySquad.enabled=storyThreeLifeStage()&&(storySquad.ids.length===(currentMode==='shared'?2:3)||currentMode==='story'&&storySquad.ids.length===1&&storySquad.ids[0]==='mint');
    storySquad.index=0;storySquad.knockedOut=[];
    activeOperatorId=storySquad.enabled?storySquad.ids[0]:(operatorModeEligible()?getSelectedOperator():'mc');
    if(!storySquad.enabled&&currentMode==='story'&&window.RPG_EMBER?.leads(1))activeOperatorId='ember';
    const operation=window.RPG_CONQUEST?.run;
    if(activeOperatorId==='mint'&&(!['normal','story','practice'].includes(currentMode)||currentMode==='story'&&!storySquad.enabled))activeOperatorId='mc';
    if(operation&&currentMode==='story'){
      storySquad.index=operation.index;storySquad.knockedOut=operation.knockedOut.slice();
      activeOperatorId=storySquad.ids[storySquad.index];
    }
    operatorPassive=window.RPG_OPERATOR_PASSIVES?.create(activeOperatorId,currentMode,undefined,!!operation)||null;
    globalThis.RPG_FX?.prepare?.(activeOperatorId);
    s2SquadInit();s2Make(); // v192
    heartResetRun();
    kuroneRestore();kuroneHudKey='';
    renderStorySquad();
  }
  // Keeps one unobtrusive visible 3-second countdown inside the word lane.
  function renderFletcherStatus(time){
    const phase=operatorPassive?.getAdrenalinePhase?.(time)||'off';
    if(phase==='off'){
      fletcherStatusEl?.remove();fletcherStatusEl=null;fletcherStatusLastText='';
      // toggle(false) is a no-op when absent; remove() would rewrite the class every frame.
      wordLane?.classList?.toggle('operator-fletcher-last-stand',false);wordLane?.classList?.toggle('operator-fletcher-overdrive',false);
      return;
    }
    wordLane?.classList?.toggle('operator-fletcher-last-stand',phase==='last-stand');
    wordLane?.classList?.toggle('operator-fletcher-overdrive',phase==='overdrive');
    if(!fletcherStatusEl||!fletcherStatusEl.isConnected){
      fletcherStatusEl=document.createElement('div');
      fletcherStatusEl.className='operator-fletcher-status';
      fletcherStatusEl.setAttribute('role','timer');
      fletcherStatusEl.setAttribute('aria-live','off');
      wordLane?.appendChild(fletcherStatusEl);
      fletcherStatusLastText='';
    }
    const fletcherState=operatorPassive?.debug?.()||{};
    const until=fletcherState.adrenalineLastStandUntil||0;
    const text=phase==='last-stand'
      ?`LAST STAND · ${Math.max(0,until-time).toFixed(1)}s`
      :fletcherState.adrenalineMomentumUnlocked
        ?`ADRENALINE MOMENTUM · +${operatorUnits(1)} DMG`
        :`OVERDRIVE · ${Math.min(3,fletcherState.adrenalineMomentumStreak||0)}/3 WORDS`;
    if(text!==fletcherStatusLastText){fletcherStatusEl.textContent=text;fletcherStatusLastText=text;}
  }
  // ---- v148.19 Heart (Battle Pass exclusive 6★) ------------------------------------------------
  // Omertà: once per RUN, below 30% HP every stage / enemy effect is nullified for 15 s (the game
  //   becomes neutral: special words turn plain, nothing special spawns, mechanic clocks hold).
  // Made Men: 3 bodyguards per stage push a SPECIAL word back to the top when it nears the bottom.
  // Tip of the Hat: his men escort the lowest plain words off the field; they return later.
  // Heart never adds damage or score: escorted words give nothing, returned words must be typed.
  const HEART_RULE=()=>window.RPG_OPERATOR_PASSIVES?.RULES?.heart||null;
  let heartOmertaSpent=false,heartOmertaUntil=0,heartGuards=0,heartNextEscortAt=0,heartEscorts=[];
  let heartStatusEl=null,heartStatusText='';
  const heartActive=()=>operatorPassive?.rule?.id==='heart';
  function heartNeutral(t=stageElapsedSec()){return heartOmertaUntil>0&&t<heartOmertaUntil;}
  window.RPG_HEART_NEUTRAL=()=>gameState==='playing'&&(heartNeutral()||s2Silenced()); // v192 + Lappi's Silence
  window.RPG_S2_DEBUG=()=>({id:s2?.id||null,state:s2?.debug?.()||null,shield:s2Shield,silence:s2SilenceUntil,proxy:s2Proxy?{...s2Proxy}:null,care:s2Care,atlas:{...s2Atlas},active:activeOperatorId});
  // v161 name reset (name-reset.js): only on Mode Select, and the new name shows straight away.
  window.RPG_MODE_SELECT_IDLE=()=>gameState==='modeselect'&&modeSelectVisible()&&!window.RPG_TUTORIAL_GUIDE?.active();
  window.RPG_NAME_CHANGED=n=>{ADVENTURE_CONTEXT.name=n;if(profile){profile.name=String(n).slice(0,16);saveProfile(profile);}renderProfileHeader();renderIntroProfileCard();
    const hero=document.querySelector('.operator-showcase .operator-hero-name');if(hero&&getShowcaseOperator()==='mc')hero.textContent=n;};
  window.RPG_HEART_DEBUG=()=>({active:heartActive(),spent:heartOmertaSpent,neutral:heartNeutral(),left:Math.max(0,heartOmertaUntil-stageElapsedSec()),guards:heartGuards,away:heartEscorts.length,next:heartNextEscortAt,t:stageElapsedSec()});
  // Words carrying any stage / enemy / Challenge effect.
  function heartSpecial(w){
    if(!w)return false;
    const cl=w.el?.classList;
    return !!(w.duelMark||w.duelAttack||w.chapterPanic||w.bnKind||w.valcrestKind||w.valcrestArmor>0||w.vesperKind||w.vesperExecution||w.ex1Highlighted||w.challengeComet||w.challengeStarStruck||w.ex5StarStruck
      ||cl?.contains?.('rift-repressed')||cl?.contains?.('story-drifting-word'));
  }
  const HEART_OPERATOR_MARKS=['operator-phantom-mark','operator-hound-prey','operator-hound-chain','operator-lupa-weakpoint','operator-nitrate-wrath','operator-crossbow-bullseye'];
  function heartPlain(w,h){
    return !!w&&w.state==='falling'&&!heartSpecial(w)&&!w.heartReturned&&!w.foxfireHidden&&!w.operatorHexSummoned&&!w.chainHexed
      &&!w.ex2Hacked&&!w.ex3ExpiredGhost&&!w.s5Permafrost&&Number.isFinite(w.y)&&w.y>=0&&window.RPG_WORD_READABLE?.(w,h)!==false
      &&!HEART_OPERATOR_MARKS.some(c=>w.el?.classList?.contains?.(c));
  }
  // Strip the effects that live in the engine itself (Shooting Star, Comet, Sunspot, Drifting Words).
  function heartStripWord(w){
    if(w.ex1Highlighted){ex1ClearShootingStarGlow(w);w.ex1Highlighted=false;w.ex1DamageArmed=false;w.ex1DeadlineMs=0;w.el?.classList?.remove('ex1Target','ex1ShootingStar','ex1StarArmed');if(w.tagEl)w.tagEl.textContent='';}
    if(w.challengeComet){w.challengeComet=false;w.ignoreCollision=false;w.el?.classList?.remove('challengeComet');if(w.tagEl)w.tagEl.textContent='';}
    if(w.challengeStarStruck||w.ex5StarStruck){w.challengeStarStruck=false;w.ex5StarStruck=false;w.el?.classList?.remove('ex5StarStruck');if(w.tagEl)w.tagEl.textContent='';}
    w.el?.classList?.remove('story-drifting-word');
    w.fallMult=w.heartReturned?(HEART_RULE()?.returnSpeedPct??80)/100:1;
  }
  function heartStartOmerta(t){
    const rule=HEART_RULE();if(!rule)return;
    heartOmertaSpent=true;if(window.RPG_CONQUEST?.run)window.RPG_CONQUEST.run.heartOmerta=true;
    heartOmertaUntil=t+rule.omertaSec;
    window.RPG_CH1_SPECIAL?.neutralize?.(t,wordsOnField);setSleepyBgmGain(1);
    window.RPG_VALCREST?.neutralize?.(t,wordsOnField);
    window.RPG_VESPER?.neutralize?.(t,wordsOnField);
    window.RPG_HARD?.neutralize(t,wordsOnField);
    ex5ClearSunSpots();
    for(const w of wordsOnField)heartStripWord(w);
    restackDirty=true;spawnAccMs=0;
    wordLane?.classList?.add('operator-heart-omerta');
    globalThis.RPG_FX?.passive?.({type:'heart-omerta',characterId:'heart',seconds:rule.omertaSec});
    pushMsg(`HEART · OMERTÀ — ALL STAGE EFFECTS OFF FOR ${rule.omertaSec}s`,true);
  }
  function heartEndOmerta(){
    heartOmertaUntil=0;wordLane?.classList?.remove('operator-heart-omerta');
    pushMsg('HEART · OMERTÀ ENDED',true);
  }
  // Called every playing frame BEFORE the stage mechanics. Returns true while the game is neutral.
  function heartFrame(t,dt){
    if(heartOmertaUntil>0){
      if(t>=heartOmertaUntil)heartEndOmerta();
      else{
        window.RPG_CH1_SPECIAL?.hold?.(t,dt);window.RPG_VALCREST?.hold?.(t,dt);window.RPG_VESPER?.hold?.(t,dt);window.RPG_HARD?.hold(t,dt);
        return true;
      }
    }
    if(s2Silenced(t)){window.RPG_CH1_SPECIAL?.hold?.(t,dt);window.RPG_VALCREST?.hold?.(t,dt);window.RPG_VESPER?.hold?.(t,dt);window.RPG_HARD?.hold(t,dt);return true;} // v192 Lappi's Silence
    const rule=HEART_RULE();
    if(rule&&heartActive()&&!heartOmertaSpent&&playerHp>0&&playerHp<playerMaxHp*rule.omertaHpPct/100){heartStartOmerta(t);return true;}
    return false;
  }
  // Called every playing frame AFTER spawns: bodyguards, escorts and returns.
  function heartField(t,h){
    const rule=HEART_RULE();if(!rule)return;
    // Returns happen even if Heart was swapped out: the words belong to the field.
    if(heartEscorts.length){
      const topBusy=wordsOnField.some(w=>w.state==='falling'&&!w.foxfireHidden&&Number.isFinite(w.y)&&w.y<12);
      for(const e of heartEscorts){
        if(e.returnAt>t||topBusy)continue;
        const w=spawnOneWord({prompt:e.prompt,answer:e.answer,countSpawn:false,skipMechanicHooks:true,forceOperatorSpawn:true,heartReturn:true,y:-30});
        if(!w)continue; // a restricted event (Duel / Execution) is running: try again next frame
        w.heartReturned=true;w.fallMult=(w.fallMult||1)*rule.returnSpeedPct/100;w.el?.classList?.add('operator-heart-returned');
        e.done=true;break; // one per frame keeps them from overlapping
      }
      heartEscorts=heartEscorts.filter(e=>!e.done);
    }
    if(!heartActive())return;
    const neutral=heartNeutral(t);
    // Made Men: special words only (none exist while Omertà is active).
    if(heartGuards>0&&!neutral){
      for(const w of wordsOnField){
        if(heartGuards<=0)break;
        if(w.state!=='falling'||w.heartHeld||w.foxfireHidden||!heartSpecial(w)||!Number.isFinite(w.y))continue;
        const rows=wordRows(w);
        if(w.y+30*rows<h*rule.guardDepthPct/100)continue;
        heartGuards--;w.heartHeld=true;
        const before=w.y;w.y=Math.max(-30*rows,Math.round(h*0.05));
        w.el?.classList?.remove('operator-shield-pushing');
        w.el?.style?.setProperty('--mara-shield-push-distance',`${Math.max(0,before-w.y)}px`);
        setWordY(w.el,w.y);void w.el?.offsetWidth;w.el?.classList?.add('operator-shield-pushing','operator-heart-held');
        globalThis.RPG_FX?.passive?.({type:'heart-guard',characterId:'heart',wordId:w.id,left:heartGuards},id=>wordsOnField.find(x=>x.id===id)?.el);
        pushMsg(`HEART · MADE MEN HOLD THE LINE (${heartGuards} LEFT)`,true);
      }
    }
    // Tip of the Hat.
    if(t>=heartNextEscortAt&&!operatorEventRestricted()){
      const room=Math.min(rule.escortCount,rule.escortMax-heartEscorts.length);
      if(room>0){
        // Never walk away with the word the player is typing right now.
        const typing=normalizeAnswer(answerInput?.value||'');
        const picks=wordsOnField.filter(w=>heartPlain(w,h)&&!(typing&&String(w.answerNorm||'').startsWith(typing))).sort((a,b)=>b.y-a.y).slice(0,room);
        if(picks.length){
          for(const w of picks){
            heartEscorts.push({prompt:w.prompt,answer:w.answer,returnAt:t+rule.escortAwaySec});
            heartEscortFx(w);removeWord(w.id);
          }
          heartNextEscortAt=t+(neutral?rule.escortOmertaEverySec:rule.escortEverySec);
          globalThis.RPG_FX?.passive?.({type:'heart-escort',characterId:'heart',count:picks.length});
        }
      }
    }
  }
  // A short "walked off" ghost; the real word is removed at once (no score, no damage).
  function heartEscortFx(w){
    try{
      if(!w?.el||!wordLane)return;
      const ghost=w.el.cloneNode(true);ghost.classList.add('operator-heart-escorting');ghost.removeAttribute('id');
      ghost.setAttribute('aria-hidden','true');wordLane.appendChild(ghost);setTimeout(()=>ghost.remove(),520);
    }catch(_){}
  }
  function heartStageStart(t){
    const rule=HEART_RULE();
    heartOmertaUntil=0;wordLane?.classList?.remove('operator-heart-omerta');
    heartGuards=rule?.guards||0;heartEscorts=[];heartNextEscortAt=t+(rule?.escortEverySec||6);
  }
  function heartDeployed(t){if(heartActive())heartNextEscortAt=Math.max(heartNextEscortAt,t+(HEART_RULE()?.escortEverySec||6));}
  function heartResetRun(){heartOmertaSpent=!!window.RPG_CONQUEST?.run?.heartOmerta;heartOmertaUntil=0;heartEscorts=[];heartGuards=HEART_RULE()?.guards||0;}
  function renderHeartStatus(t){
    if(!heartActive()){if(heartStatusEl){heartStatusEl.remove();heartStatusEl=null;heartStatusText='';}return;}
    if(!heartStatusEl||!heartStatusEl.isConnected){
      heartStatusEl=document.createElement('div');heartStatusEl.className='operator-heart-status';
      heartStatusEl.setAttribute('aria-live','off');wordLane?.appendChild(heartStatusEl);heartStatusText='';
    }
    const om=heartNeutral(t)?`OMERTÀ ${Math.max(0,heartOmertaUntil-t).toFixed(1)}s`:heartOmertaSpent?'OMERTÀ USED':'OMERTÀ READY';
    const text=`🎩 ${heartGuards} · ESCORT ${heartEscorts.length}/${HEART_RULE()?.escortMax||3} · ${om}`;
    if(text!==heartStatusText){heartStatusEl.textContent=text;heartStatusText=text;heartStatusEl.classList.toggle('is-omerta',heartNeutral(t));heartStatusEl.classList.toggle('is-used',heartOmertaSpent&&!heartNeutral(t));}
  }

  function resetOperatorForStage(){
    clearChainCleaveHex();
    cancelFoxfireRewind();
    if(window.RPG_EMBER)emberRun?.battle.reset();
    operatorPassive?.reset();
    resetOperatorPending();
    lastFletcherPhase='off';
    fletcherStatusEl?.remove();fletcherStatusEl=null;fletcherStatusLastText='';
    for(const word of wordsOnField){
      word.el?.classList?.remove('operator-crossbow-bullseye','operator-crossbow-adrenaline');
    }
    bossHpText?.classList?.remove('operator-weak-point-ready');
    wordLane?.classList?.remove('operator-frozen-domain','operator-foxfire-active','operator-sovereign-guard','operator-fletcher-last-stand','operator-fletcher-overdrive','operator-nitrate-ready','operator-nitrate-banked','operator-conquest-units');
    uiCache.nitrateShield=null;uiCache.nitrateVisible=null;
    operatorClearLupaVisuals();
  }
  // The squad knockout is not a stage reset: the field survives. Retire
  // every operator-owned word flag and visual that could outlive its rules.
  function clearOutgoingSquadEffects(){
    if(window.RPG_EMBER)emberRun?.battle.reset();
    resetOperatorPending();
    operatorPassive=null;
    if(s2ProxyIn())s2TagOut('stage');s2Drop(); // v192
    // Foxfire's hidden queue would otherwise remain untypeable forever: the
    // old Tavi controller (the only thing that releases it) is gone.
    let queueY=wordsOnField.reduce((y,w)=>w.state==='falling'&&!w.foxfireHidden&&Number.isFinite(w.y)?Math.min(y,w.y):y,0);
    for(const word of wordsOnField){
      if(word.foxfireHidden){
        word.state='falling';queueY-=30*wordRows(word)+2;word.y=queueY;
        word.groupId=0;word.groupIndex=0;word.spawnBaseCount=undefined;
        word.el?.classList?.remove('landed');
        if(word.el)setWordY(word.el,word.y);
      }
      delete word.foxfireHidden;delete word.foxfireOrigin;delete word.emberSpeed;
      // All operator decorations are local to this life, unlike stage tags.
      const classes=word.el?.classList;
      if(classes){for(const name of Array.from(classes))if(name.startsWith('operator-'))classes.remove(name);}
      word.el?.removeAttribute?.('data-hunt-time');
      word.el?.removeAttribute?.('data-lupa-time');
      word.el?.style?.removeProperty?.('--mara-shield-push-distance');
      word.el?.style?.removeProperty?.('--tavi-rewind-distance');
    }
    // Remove transient attack animations even if their timeout has not fired.
    wordLane?.querySelectorAll?.('.operator-nitrate-release,.operator-sovereign-slash,.operator-phantom-slash').forEach(el=>el.remove());
    nitrateShieldEl?.classList?.remove('nitrate-block-impact');
    uiCache.playerHpStr=null;uiCache.maraHpActive=null;
    uiCache.nitrateVisible=null;uiCache.nitrateShield=null;
    // Old passive messages must not be announced as the next operator's.
    msgBox?.replaceChildren();
  }
  // Only convert the final number shown to the player. Combat keeps its internal units.
  function operatorUnits(value){
    return currentMode==='story'&&window.RPG_CONQUEST?.run ? window.RPG_CONQUEST.displayed(value) : value;
  }
  function operatorStageWithoutBoss(){
    // Survival/time trials have a visible boss HP bar but no boss to defeat.
    const stage=STAGES[stageIndex];
    // v148.77 a Ranked duel HAS a boss: the ghost. Boss-damage passives (Nitrate's full-shield release,
    // Kurone's chat / Hype / parting post, Aveline's Weak Point) work and become words sent to it.
    if(currentMode==='shared'&&typeof duelRt!=='undefined'&&duelRt)return false;
    return ['challenge','shared','practice'].includes(currentMode)
      || !!stage?.bossInvulnerable || !!stage?.endStageOnBgmEnd;
  }

  let cachedOperatorWords=null,cachedOperatorEntries=[];
  function operatorStageWordEntries(){
    const stage=STAGES[stageIndex];
    const list=mintRecall()?mintRun.words:(stage&&stage.words)?stage.words:[];
    if(list===cachedOperatorWords)return cachedOperatorEntries;
    const valid=[];
    for(const w of list){
      if(!w)continue;
      const prompt=String(w.prompt??'').trim();
      const answer=String(w.answer??'').trim();
      if(!prompt||!answer)continue;
      valid.push({prompt,answer});
    }
    cachedOperatorWords=list;cachedOperatorEntries=valid;return valid;
  }
  function operatorShortestStageEntry(){
    const valid=operatorStageWordEntries();
    return valid.reduce((best,w)=>!best||countEnglishLetters(w.answer)<countEnglishLetters(best.answer)?w:best,null);
  }
  function operatorLongestStageEntry(exclude=new Set()){
    const valid=operatorStageWordEntries().filter(entry=>!exclude.has(normalizeAnswer(entry.answer)));
    if(!valid.length)return null;
    const maxLen=Math.max(...valid.map(entry=>countEnglishLetters(entry.answer)));
    const longest=valid.filter(entry=>countEnglishLetters(entry.answer)===maxLen);
    return longest[Math.floor(Math.random()*longest.length)]||valid[0]||null;
  }
  function operatorRandomStageEntry(exclude=new Set()){
    const valid=operatorStageWordEntries().filter(entry=>!exclude.has(normalizeAnswer(entry.answer)));
    if(!valid.length)return null;
    return valid[Math.floor(Math.random()*valid.length)]||valid[0]||null;
  }
  // Moonlit Ambush uses ONE stable countdown: all three Weak Points share the
  // same deadline. Avoid changing a CSS pseudo-element on every animation frame.
  let lupaTimerEl=null;
  let lupaTimerValueEl=null;
  let lupaTimerLastText='';
  function operatorLupaTimer(seconds){
    if(!wordLane)return;
    if(!lupaTimerEl||!lupaTimerEl.isConnected){
      lupaTimerEl=document.createElement('div');
      lupaTimerEl.className='operator-lupa-timer';
      lupaTimerEl.setAttribute('role','timer');
      lupaTimerEl.setAttribute('aria-label','Moonlit Ambush seconds remaining');
      lupaTimerEl.setAttribute('aria-live','off');
      const title=document.createElement('span');
      title.className='operator-lupa-timer-title';
      title.textContent='MOONLIT AMBUSH';
      lupaTimerValueEl=document.createElement('span');
      lupaTimerValueEl.className='operator-lupa-timer-value';
      lupaTimerEl.append(title,lupaTimerValueEl);
      wordLane.appendChild(lupaTimerEl);
      lupaTimerLastText='';
    }
    const display=Math.max(0,Math.ceil(Math.max(0,seconds)*10)/10).toFixed(1)+'s';
    if(display!==lupaTimerLastText){
      lupaTimerValueEl.textContent=display;
      lupaTimerLastText=display;
    }
  }
  function operatorClearLupaVisuals(){
    document.body.classList.remove('operator-lupa-focus');
    wordLane?.classList?.remove('operator-lupa-focus','operator-overflow-readable');
    lupaTimerEl?.remove();
    lupaTimerEl=null;lupaTimerValueEl=null;lupaTimerLastText='';
    for(const word of wordsOnField){
      word?.el?.classList?.remove('operator-lupa-weakpoint');
      word?.el?.removeAttribute?.('data-lupa-time');
    }
  }
  function operatorApplyLupaVisuals(wordIds,seconds){
    operatorClearLupaVisuals();
    const ids=new Set(Array.isArray(wordIds)?wordIds:[]);
    if(!ids.size)return;
    document.body.classList.add('operator-lupa-focus');
    wordLane?.classList?.add('operator-lupa-focus');
    for(const word of wordsOnField){
      if(ids.has(word.id))word.el?.classList?.add('operator-lupa-weakpoint');
    }
    operatorLupaTimer(seconds);
  }
  function operatorRefreshLupaVisuals(time=stageElapsedSec()){
    if(operatorPassive?.rule?.id!=='lupa')return;
    const debug=operatorPassive.debug?.();
    if(!debug?.lupaActive){
      if(document.body.classList.contains('operator-lupa-focus'))operatorClearLupaVisuals();
      return;
    }
    const ids=new Set(debug.lupaTargets||[]);
    if(!ids.size){operatorClearLupaVisuals();return;}
    if(!document.body.classList.contains('operator-lupa-focus'))document.body.classList.add('operator-lupa-focus');
    if(!wordLane?.classList?.contains('operator-lupa-focus'))wordLane?.classList?.add('operator-lupa-focus');
    // Update the single, large number only when its visible tenth changes.
    operatorLupaTimer((debug.lupaDeadline||0)-time);
    for(const word of wordsOnField){
      const active=ids.has(word.id);
      if(word.el?.classList?.contains('operator-lupa-weakpoint')!==active){
        word.el?.classList?.toggle('operator-lupa-weakpoint',active);
      }
    }
  }
  function operatorPrepareLupaTargets(){
    const chosen=landedWords().filter(w=>!w.duelAttack&&!w.vesperKind&&!w.vesperExecution&&!w.foxfireHidden&&!w.valcrestArmor&&!w.ex2Hacked&&!w.ex3ExpiredGhost&&!w.s5Permafrost&&!w.el?.classList?.contains('rift-repressed')&&w.y>=0).sort((a,b)=>b.y-a.y).slice(0,3);
    // Reserve a free row and space for all already-falling words.
    const occupied=wordsOnField.reduce((n,w)=>n+(!w.foxfireHidden&&!w.ignoreCollision?wordRows(w):0),0);
    const need=Math.min(Math.max(0,3-chosen.length),Math.max(0,laneCapacity()-occupied-1));
    if(!need)return chosen;
    const exclude=new Set(wordsOnField.map(w=>normalizeAnswer(w.answer)));
    const spawned=[];
    for(let i=0;i<need;i++){
      let pick=null;
      if(i===0)pick=operatorLongestStageEntry(exclude);
      if(!pick)pick=operatorRandomStageEntry(exclude);
      if(!pick)break;
      exclude.add(normalizeAnswer(pick.answer));
      const word=spawnOneWord({state:'landed',countSpawn:false,prompt:pick.prompt,answer:pick.answer,skipMechanicHooks:true});
      if(word)spawned.push(word);
    }
    if(spawned.length){restackDirty=true;restackLanded();}
    return chosen.concat(spawned).slice(0,3);
  }
  function operatorStartLupa(){
    if(window.RPG_VESPER?.deferLupa())return null;
    if(operatorEventRestricted()){operatorPendingLupa=true;return null;}
    operatorPendingLupa=false;
    window.RPG_VESPER?.takeLupa();
    if(operatorPassive?.debug?.().lupaActive)return null;
    const targets=operatorPrepareLupaTargets();
    if(!targets.length){operatorPendingLupa=true;return null;}
    const effect=operatorPassive?.startLupa?.(targets.map(w=>w.id),stageElapsedSec());
    if(effect)applyOperatorFieldEffect(effect);
    return effect;
  }
  function operatorOnCorrect(clearedWord){
    if(!operatorPassive?.rule||s2ProxyIn())return null; // v192 a benched operator gains no progress while Proxy is in
    if(activeOperatorId==='ember')return emberCorrect(clearedWord);
    const effect=operatorPassive.onCorrect(wordsOnField,stageElapsedSec(),{
      hp:playerHp,maxHp:playerMaxHp,clearedWord,nonBoss:operatorStageWithoutBoss()
    });
    if(!effect)return null;
    if(effect.type==='kurone-chat')kuroneOnChat(effect);
    if(effect.momentumUnlocked)pushMsg(`FLETCHER · ADRENALINE MOMENTUM (+${operatorUnits(1)} DAMAGE UNLOCKED)`,true);
    if(effect.type==='word-freeze')pushMsg('NORA · SHADOW HOLD (1.5s)',true);
    else if(effect.type==='spawn-pause'){
      // Discard prior spawn progress: this is a pause, not a delayed burst.
      spawnAccMs=0;
      pushMsg('MIRA · BREATHING ROOM (2s)',true);
    }else if(effect.type==='slowdown'){
      pushMsg('ELISE · QUICK RECOVERY (3s)',true);
    }else if(effect.type==='heal'){
      if(s2Healable())playerHp=Math.min(playerMaxHp,playerHp+effect.hp);
      if(window.RPG_CONQUEST?.run)playerHp=window.RPG_CONQUEST.q(playerHp);
      pushMsg(`VEX · ENDURANCE (+${operatorUnits(effect.hp)} HP)`,true);
      updateUI();
    }else if(effect.type==='anodyne-serum'){
      // Overheal is intentionally allowed. Preserve the base max HP for each stage.
      if(s2Healable())playerHp+=effect.hp;
      if(window.RPG_CONQUEST?.run)playerHp=window.RPG_CONQUEST.q(playerHp);
      pushMsg(`ANODYNE · RECOVERY SERUM (+${operatorUnits(effect.hp)} HP)`,true);
      updateUI();
    }else if(effect.type==='anodyne-cryo'){
      pushMsg('ANODYNE · CRYOGENIC SOLUTION (30% SLOW · 5s)',true);
    }else if(effect.type==='anodyne-suppression'){
      // Don't queue a burst of words after the pause ends.
      spawnAccMs=0;
      pushMsg('ANODYNE · SUPPRESSION FORMULA (4s)',true);
    }else if(effect.type==='nitrate-charge'){
      pushMsg(`NITRATE · WRATH SHIELD (${operatorUnits(effect.shield)}/${operatorUnits(5)})`,true);
      updateUI();
    }else if(effect.type==='nitrate-release'){
      pushMsg(currentMode==='shared'&&duelRt?'NITRATE · WRATH RELEASE (+7 → THE GHOST)':`NITRATE · WRATH RELEASE (+${operatorUnits(effect.damage)} BOSS DAMAGE)`,true);
      nitrateReleaseVisual(operatorUnits(effect.damage));
      updateUI();
    }else if(effect.type==='crossbow-showoff'){
      operatorPendingCrossbow=null;
      if(effect.forceLongest){
        const entry=operatorLongestStageEntry();
        const spawned=entry?spawnOneWord({prompt:entry.prompt,answer:entry.answer,forceOperatorSpawn:true}):null;
        if(spawned)operatorPassive?.markCrossbowWord(spawned);
        else if(entry&&operatorEventRestricted())operatorPendingCrossbow=entry;
      }
      pushMsg('SHOW-OFF · BULLSEYE MARKED',true);
    }else if(effect.type==='charge'){
      bossHpText?.classList?.add('operator-weak-point-ready');
      pushMsg('AVELINE · WEAK POINT READY',true);
    }else if(effect.type==='boss-bonus'){
      bossHpText?.classList?.remove('operator-weak-point-ready');
      pushMsg(`AVELINE · WEAK POINT (+${operatorUnits(effect.damage)} DAMAGE)`,true);
    }else if(effect.type==='domain-freeze'){
      wordLane?.classList?.add('operator-frozen-domain');
      spawnAccMs=0;
      pushMsg('ISOLDE · FROZEN DOMAIN (2.5s)',true);
    }else if(effect.type==='mark-word'){
      pushMsg('SERAPHINE · TARGET MARKED',true);
    }else if(effect.type==='execution-pending'){
      pushMsg('SERAPHINE · NEXT TARGET (3s)',true);
    }else if(effect.type==='lupa-ready'){
      operatorStartLupa();
      return effect;
    }else if(effect.type==='lupa-hit'){
      pushMsg(`LUPA · WEAK POINT (+${operatorUnits(effect.damage)} BOSS DMG)`,true);
    }else if(effect.type==='lupa-complete'){
      pushMsg(`LUPA · MOONLIT AMBUSH COMPLETE (+${operatorUnits(effect.damage)} BOSS DMG)`,true);
      operatorClearLupaVisuals();
    }
    applyOperatorFieldEffect(effect);
    return effect;
  }
  // Visual/field effects are kept outside the rules engine. This is also used
  // after frame spawns, so timed effects can pick up newly arriving words.
  function applyOperatorFieldEffect(effect){
    if(!effect)return;
    globalThis.RPG_FX?.passive?.(effect,id=>wordsOnField.find(w=>w.id===id)?.el,operatorUnits);
    if(effect.type==='nitrate-mark'){
      if(effect.wordIds?.length)pushMsg(`NITRATE · WRATH MARKED (${effect.wordIds.length})`,true);
    }else if(effect.type==='chain-cleave-start'){
      startChainCleaveHex(effect);
    }else if(effect.type==='shield-advance'){
      // Push only the snapshot of falling words present at the HP crossing.
      // Keep words within the top boundary; stacked words/spawn timer are untouched.
      const ids=new Set(effect.wordIds);
      const height=Math.max(1,laneHeight());
      const moved=[];
      for(const word of wordsOnField){
        if(!ids.has(word.id)||word.state!=='falling')continue;
        const before=word.y;
        word.y=Math.max(-30,before-height*effect.percent/100);
        const delta=before-word.y;
        if(delta<=0)continue;
        // The simulation moves to the safe position immediately. A separate
        // CSS `translate` animates from the old screen position to the new
        // one without interfering with per-frame `transform: var(--y)`.
        word.el?.classList?.remove('operator-shield-pushing');
        word.el?.style?.setProperty('--mara-shield-push-distance',`${delta}px`);
        setWordY(word.el,word.y);
        moved.push(word.el);
      }
      // Batch the style flush once so the same word can animate a second
      // threshold crossing even if the first animation is still in progress.
      if(moved.length){
        void wordLane?.offsetWidth;
        for(const el of moved)el?.classList?.add('operator-shield-pushing');
      }
      pushMsg(effect.freezeSeconds
        ?`SHIELD ADVANCE · 35% PUSH + ${effect.freezeSeconds}s HOLD`
        :'SHIELD ADVANCE · 10% PUSH',true);
    }else if(effect.type==='lupa-start'){
      operatorApplyLupaVisuals(effect.wordIds,effect.seconds);
      pushMsg(`LUPA · MOONLIT AMBUSH (${effect.wordIds.length} WEAK POINTS)`,true);
    }else if(effect.type==='lupa-timeout'){
      operatorClearLupaVisuals();
      pushMsg(effect.count>0
        ?`LUPA · WEAK POINT FAILED (-${effect.selfDamage} HP)`
        :'LUPA · MOONLIT AMBUSH ENDED',true);
    }else if(effect.type==='anodyne-suppression-ended'){
      spawnAccMs=0;
      pushMsg('ANODYNE · SUPPRESSION ENDED',true);
    }else if(effect.type==='foxfire-start'){
      cancelFoxfireRewind();
      spawnAccMs=0;
      const ids=new Set(effect.wordIds);
      const rewound=[];
      for(const word of wordsOnField){
        if(!ids.has(word.id)||word.valcrestKind==='duel'||word.vesperExecution)continue;
        // The simulation is safely moved to -30 immediately, but an independent
        // CSS `translate` starts at the original on-screen coordinate. All
        // affected words visibly travel BACK up the lane before entering stasis.
        const fromY=word.y;
        const wasLanded=word.state==='landed';
        word.foxfireOrigin=true;
        word.foxfireHidden=true;
        word.state='falling';
        word.y=-30*wordRows(word);
        word.groupId=0;word.groupIndex=0;word.spawnBaseCount=undefined;
        word.el?.classList?.remove('landed','operator-foxfire-released');
        word.el?.classList?.add('operator-foxfire-hidden','operator-foxfire-rewinding');
        word.el?.style?.setProperty('--tavi-rewind-distance',`${Math.max(0,fromY+30*wordRows(word))*(typeof laneK==='number'?laneK:1)}px`);
        if(wasLanded){
          // Landed-only special timers should not expire while rewound.
          word.ex1DamageArmed=false;word.ex1DeadlineMs=0;
          word.el?.classList?.remove('ex1StarArmed');
        }
        setWordY(word.el,word.y);
        rewound.push(word);
      }
      // Excluded words are unchanged, and their stack reflows immediately.
      restackDirty=true;
      restackLanded();
      wordLane?.classList?.add('operator-foxfire-active','operator-foxfire-rewinding');
      const ticket=foxfireRewindTicket;
      const finish=()=>{
        if(ticket!==foxfireRewindTicket)return; // Stage/reset/continue won.
        foxfireRewindTimer=null;
        for(const word of rewound){
          word.el?.classList?.remove('operator-foxfire-rewinding');
          word.el?.style?.removeProperty?.('--tavi-rewind-distance');
        }
        wordLane?.classList?.remove('operator-foxfire-rewinding');
        // The first word becomes typeable only after its visible rewind ends.
        if(gameState==='playing'||gameState==='paused')releaseFoxfireWord(effect.releaseId);
      };
      const reduced=!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if(reduced||!rewound.length)finish();
      else foxfireRewindTimer=setTimeout(finish,FOXFIRE_REWIND_MS);
      pushMsg(`TAVI · FOXFIRE REWIND (${effect.wordIds.length} WORDS)`,true);
    }else if(effect.type==='foxfire-next'){
      releaseFoxfireWord(effect.wordId);
    }else if(effect.type==='foxfire-ready'){
      pushMsg('TAVI · FOXFIRE READY',true);
    }else if(effect.type==='foxfire-end'){
      cancelFoxfireRewind();
      wordLane?.classList?.remove('operator-foxfire-active');
      spawnAccMs=0;
      pushMsg('TAVI · FOXFIRE COMPLETE',true);
    }else if(effect.type==='hound-mark'){
      pushMsg(effect.chain
        ?`HOUND · BLOOD HUNT (${effect.chainHits+1}/3 · 3s)`
        :'HOUND · PREY MARKED (6s)',true);
    }else if(effect.type==='hound-await-prey'){
      pushMsg('HOUND · WAITING FOR PREY',true);
    }else if(effect.type==='hound-next'){
      pushMsg(effect.damage>0
        ?`HOUND · BLOOD HUNT (+${operatorUnits(effect.damage)} BOSS DMG)`
        :'HOUND · BLOOD HUNT START',true);
    }else if(effect.type==='hound-complete'){
      pushMsg('HOUND · BLOOD HUNT COMPLETE',true);
    }else if(effect.type==='hound-force-spawn'){
      // Forced chain targets bypass ordinary spawn pacing, not stage/word rules.
      if(gameState==='playing'){
        if(operatorEventRestricted()){operatorPendingHound=true;return;}
        operatorPendingHound=false;
        spawnOneWord({forceOperatorSpawn:true});
        const newMark=operatorPassive?.updateField(wordsOnField,stageElapsedSec());
        if(newMark?.type==='hound-mark')applyOperatorFieldEffect(newMark);
      }
    }else if(effect.type==='cassian-decree'){
      pushMsg(effect.invulnerable
        ?'CASSIAN · DECREE + ROYAL AUTHORITY (5s)'
        :'CASSIAN · SOVEREIGN’S DECREE',true);
      if(effect.invulnerable)wordLane?.classList?.add('operator-sovereign-guard');
    }
  }
  function releaseFoxfireWord(wordId){
    const word=wordsOnField.find(w=>w.id===wordId);
    if(!word)return;
    word.foxfireHidden=false;
    word.el?.classList?.remove('operator-foxfire-hidden');
    word.el?.classList?.add('operator-foxfire-released');
    setWordY(word.el,word.y);
  }
  function operatorAutoEliminate(wordId,grantRewards,operatorId='seraphine'){
    // This removes an existing falling word only. It never triggers onCorrect,
    // another operator charge, typing streak, or server-side "correctWord" claim.
    const word=wordsOnField.find(w=>w.id===wordId&&w.state==='falling'&&!w.ex2Hacked&&!w.ex3ExpiredGhost);
    if(!word)return 0;
    // Decree / Phantom Execution words always score the LOW end of the word's range (×1.2), wherever they are.
    const pts=grantRewards?calcMinimumWordScore(word):0;
    globalThis.RPG_FX?.autoClear?.(word.el,grantRewards?operatorId:'aveline');
    const slash=grantRewards?document.createElement('span'):null;
    if(slash){
      slash.className=operatorId==='cassian'?'operator-sovereign-slash':'operator-phantom-slash';
      slash.style.top=`${Math.max(0,word.y)*(typeof laneK==='number'?laneK:1)}px`;
      slash.setAttribute('aria-hidden','true');
      wordLane.appendChild(slash);
      setTimeout(()=>slash.remove(),500);
    }
    removeWord(word.id);
    if(grantRewards){
      addScore(pts); // addScore also awards regular score-linked coins where eligible.
      if(currentMode!=='shared')addXp(1);
      pushMsg(operatorId==='cassian'?`CASSIAN · DECREE (+${pts})`:`SERAPHINE · PHANTOM EXECUTION (+${pts})`,true);
      return baseHitDamage;
    }
    pushMsg('AVELINE · TACTICAL CLEAR',true);
    return 0;
  }
  function operatorCleaveLowest(){
    const next=wordsOnField.filter(w=>w.state==='falling'&&!w.ex2Hacked&&!w.ex3ExpiredGhost&&!w.s5Permafrost)
      .reduce((best,w)=>!best||w.y>best.y?w:best,null);
    if(next)operatorAutoEliminate(next.id,false);
  }
  function operatorOnMistake(){
    const effect=operatorPassive?.onMistake(stageElapsedSec());
    if(effect?.type==='kurone-leave')kuroneOnChat(effect);
    if(effect?.type==='mistake-guard'){globalThis.RPG_FX?.passive?.(effect);pushMsg('KADE · TRICKSTER (NO HP LOSS)',true);}
    return !!effect?.preventHpLoss;
  }
  function operatorSpawnPaused(time=stageElapsedSec()){
    return Boolean(operatorPassive?.isSpawnPaused(time));
  }

  let nextWordId = 1;

  let lastTs = 0;

  // Do not let background time count toward a survival clear while simulation is suspended.
  let backgroundStage=null;
  function finishBackgroundStage(){
    if(backgroundStage&&gameState==='playing'&&stagePlayStartMs===backgroundStage.start&&stagePauseStartMs===null)stagePausedTotalMs+=Math.max(0,performance.now()-backgroundStage.at);
    backgroundStage=null;lastTs=0;
  }
  document.addEventListener("visibilitychange", () => {
    // v148.30 Ranked never pauses: the hidden time is simulated (see tick), not paused.
    if(currentMode==='shared'){
      backgroundStage=null;
      if(document.hidden)rankedPendingSave();
      cancelScheduledTick();
      scheduleTick(false);
      return;
    }
    if(document.hidden){backgroundStage=gameState==='playing'&&stagePlayStartMs&&stagePauseStartMs===null?{start:stagePlayStartMs,at:performance.now()}:null;}
    else finishBackgroundStage();
  });

  let overflow = false;
  let overflowAcc = 0;
  const OVERFLOW_SPAWN_RESUME_GRACE_MS = 1250;
  const OVERFLOW_GRACE_LAST_RANKED_LEVEL = 9; // v148.66: ranked levels 1–9 keep the breather
  const OVERFLOW_SPAWN_LAST_RANKED_LEVEL = 14; // v148.67: ranked levels 1–14 stop spawning during overflow
  let overflowSpawnGraceUntilMs = 0;

  let stagePlayStartMs = 0;
  let stagePausedTotalMs = 0;
  let stagePauseStartMs = null;

  let spawnAccMs = 0;

  let spawnCountThisStage = 0;
  let midFightBubbleShown = false;

// Normal Stage 3 mechanics removed.

  // Stage 5 (Normal) Phase 3 ramp: on each boss hit, slightly increase spawn rate + fall speed.
  let bossNormalSrc = "";

  function setInputsEnabled(enabled){
    answerInput.disabled = !enabled;
    emberHud();
    if(enabled){
      answerInput.focus();
    }else{
      answerInput.blur();
      answerInput.value = "";
    }
  }

  // Like setInputsEnabled(), but does NOT clear the current text.
  // (Useful for Pause: keep what the user was typing.)
  function setInputsEnabledSoft(enabled){
    answerInput.disabled = !enabled;
    emberHud();
    if(enabled){
      answerInput.focus();
    }else{
      answerInput.blur();
    }
  }

  // PERF: Cache last-rendered values to avoid rewriting DOM on every frame.

  const uiCache = {
    stageName: null,
    bossName: null,
    bossHpStr: null,
    bossFillW: null,
    playerHpStr: null,
    playerFillW: null,
    playerBonusFillW: null,
    playerBonusLeft: null,
    maraHpActive: null,
    nitrateShield: null,
    nitrateVisible: null,
    mistakes: null,
    continuesLeft: null,
    overflow: null,
    bossInv: null,
    scoreMode: null,
    scoreStr: null,
    bestScoreStr: null,
    penaltyStr: null,
  };

  const UI_TICK_MS = 50; // ~20fps is plenty for text/UI, reduces jank on mobile.
  let nextUiTickAt = 0;
function updatePauseCmdUI(){
  if(!pauseCmd || !pauseCmdText) return;

  let label = (gameState === "paused") ? "Resume (ESC)" : "Pause (ESC)";
  let disabled = false;

  if(gameState === "playing"){
  }else if(gameState === "paused"){
    disabled = false;
  }else{
    disabled = true;
    label = "Pause";
  }

  // Called on every UI tick: write only real changes so the HUD does not re-layout.
  pauseCmd.classList.toggle("disabled", disabled);
  if(pauseCmd.disabled !== disabled) pauseCmd.disabled = disabled;
  if(pauseCmd.classList.contains("crossedOut")) pauseCmd.classList.remove("crossedOut");
  if(pauseCmdText.textContent !== label) pauseCmdText.textContent = label;
}

  function updateUIThrottled(){
    const now = nowMs();
    if(now < nextUiTickAt) return;
    nextUiTickAt = now + UI_TICK_MS;
    updateUI();
  }

// 5★ Mara: the standard 10 HP remains green, and only her +3 HP is amber.
// Split by total bar capacity; consuming bonus HP removes amber before green.
function computePlayerHpSegments(hp,maxHp,maraEquipped){
  const capacity=Math.max(1,Number(maxHp)||BASE_PLAYER_MAX_HP);
  const remaining=clamp(Number(hp)||0,0,capacity);
  const baseCap=Math.min(BASE_PLAYER_MAX_HP,capacity);
  const base=(maraEquipped?Math.min(remaining,baseCap):remaining);
  const extra=maraEquipped?Math.max(0,remaining-baseCap):0;
  const percent=n=>`${(100*n/capacity).toFixed(1)}%`;
  return {baseWidth:percent(base),bonusWidth:percent(extra),bonusLeft:percent(baseCap)};
}

function updateUI(){
    emberHud();
    const stage = STAGES[stageIndex] || null;
    // Menu destinations are safe only outside an active run.
    const accountBlocked=['playing','paused','countdown','dialogue','stageclear','continuePrompt'].includes(gameState);
    if(profileCmd)profileCmd.disabled=accountBlocked;
    if(achievementsCmd&&achievementsCmd.disabled!==!!accountBlocked)achievementsCmd.disabled=!!accountBlocked;

    // Practice Mode: hide the confusing "Start（モード選択）" command (it doesn't work during play anyway)
    if(startCmd){
      startCmd.style.display = (currentMode === "practice") ? "none" : "";
    }
    const stageName = stage ? stage.stageName : "-";
    if(stageName !== uiCache.stageName){
      uiCache.stageName = stageName;
      stageNameEl.textContent = stageName;
    }

    const bossName = stage ? stage.bossName : "-";
    if(bossName !== uiCache.bossName){
      uiCache.bossName = bossName;
      bossNameEl.textContent = bossName;
    }

    const conquest=currentMode==='story'&&window.RPG_CONQUEST?.run;
    const showHp=operatorUnits;
    const visibleHp = window.RPG_IMPACT?.hp(bossHp,bossMaxHp) ?? bossHp;
    const bossHpStr = `${showHp(visibleHp)}/${showHp(bossMaxHp)}`;
    if(bossHpStr !== uiCache.bossHpStr){
      uiCache.bossHpStr = bossHpStr;
      bossHpText.textContent = bossHpStr;
    }

    const bossW = `${((bossMaxHp ? clamp(visibleHp/bossMaxHp,0,1) : 0) * 100).toFixed(1)}%`;
    if(bossW !== uiCache.bossFillW){
      uiCache.bossFillW = bossW;
      bossFill.style.width = bossW;
    }

    const playerHpStr = `${showHp(playerHp)}/${showHp(playerMaxHp)}`;
    if(playerHpStr !== uiCache.playerHpStr){
      uiCache.playerHpStr = playerHpStr;
      playerHpText.textContent = playerHpStr;
      playerHpText.classList.toggle('operator-anodyne-overheal',playerHp>playerMaxHp);
    }

    const statsEl=document.getElementById('conquestStats');
    const operationEl=document.getElementById('conquestOperationHud');
    const hitEl=document.getElementById('conquestLastHit');if(hitEl&&hitEl.hidden!==!conquest)hitEl.hidden=!conquest;
    if(statsEl){if(statsEl.hidden!==!conquest)statsEl.hidden=!conquest;if(conquest){const st=window.RPG_CONQUEST.stats(activeOperatorId,operatorPassive?.getMaxHpBonus?.()||0);const label=`ATK ${Math.round(st.atk*100)}% · DEF ${Math.round(st.def*100)}% · CRIT ${Math.round(st.crit*100)}%`;if(statsEl.textContent!==label)statsEl.textContent=label;{const tip=`CRIT DMG ${Math.round(st.critDmg*100)}% · Recovery ${window.RPG_CONQUEST.displayed(st.recovery)} HP`;if(statsEl.title!==tip)statsEl.title=tip;}}}
    if(operationEl){if(operationEl.hidden!==!conquest)operationEl.hidden=!conquest;if(conquest){const c=window.RPG_CONQUEST.run;const label=`${c.position+1}/${c.encounters.length} · ENHANCEMENTS ${c.rewards.length}`;if(operationEl.textContent!==label)operationEl.textContent=label;{const tip=c.rewards.map(r=>`${r.label} ${r.display}`).join(' · ');if(operationEl.title!==tip)operationEl.title=tip;}}}
    const maraHpActive=operatorPassive?.rule?.id==='shield' && playerMaxHp>BASE_PLAYER_MAX_HP;
    const hpVisual=computePlayerHpSegments(playerHp,playerMaxHp,maraHpActive);
    if(maraHpActive!==uiCache.maraHpActive){
      uiCache.maraHpActive=maraHpActive;
      playerMeter.classList.toggle('operator-mara-hp',maraHpActive);
      playerMeter.title=maraHpActive?(conquest?`Mara: ${showHp(playerMaxHp)} maximum HP including enhancements`:'Mara: 10 base HP + 3 bonus HP'):'';
    }
    if(hpVisual.baseWidth!==uiCache.playerFillW){
      uiCache.playerFillW=hpVisual.baseWidth;
      playerFill.style.width=hpVisual.baseWidth;
    }
    if(hpVisual.bonusWidth!==uiCache.playerBonusFillW){
      uiCache.playerBonusFillW=hpVisual.bonusWidth;
      playerBonusFill.style.width=hpVisual.bonusWidth;
    }
    if(hpVisual.bonusLeft!==uiCache.playerBonusLeft){
      uiCache.playerBonusLeft=hpVisual.bonusLeft;
      playerBonusFill.style.left=hpVisual.bonusLeft;
      playerMeter.style.setProperty('--mara-base-share',hpVisual.bonusLeft);
    }

    const nitrateVisible=operatorPassive?.rule?.id==='nitrate';
    const nitrateShield=nitrateVisible?(operatorPassive.getNitrateShield?.()||0):0;
    if(nitrateVisible!==uiCache.nitrateVisible){
      uiCache.nitrateVisible=nitrateVisible;
      if(nitrateShieldEl)nitrateShieldEl.hidden=!nitrateVisible;
    }
    // A full shield carries over on survival stages. Re-evaluate when the stage
    // changes even if the number of shield segments has not changed.
    const banked=nitrateVisible&&nitrateShield>=5&&operatorStageWithoutBoss();
    const conquestUnits=!!conquest;
    if(nitrateShield!==uiCache.nitrateShield||banked!==uiCache.nitrateBanked||conquestUnits!==uiCache.conquestUnits){
      uiCache.nitrateBanked=banked;
      uiCache.conquestUnits=conquestUnits;
      wordLane?.classList?.toggle('operator-conquest-units',conquestUnits);
      wordLane?.classList?.toggle('operator-nitrate-banked',banked);
      uiCache.nitrateShield=nitrateShield;
      for(let i=0;i<nitrateShieldSegments.length;i++){
        nitrateShieldSegments[i].classList.toggle('filled',i<nitrateShield);
        const part=Math.max(0,Math.min(1,nitrateShield-i));
        nitrateShieldSegments[i].style.background=conquest&&part>0&&part<1?`linear-gradient(90deg,#e6b747 ${part*100}%,rgba(88,66,37,.3) ${part*100}%)`:'';
      }
      if(nitrateShieldEl){
        const caption=nitrateShieldEl.querySelector('.nitrate-shield-caption');if(caption)caption.textContent=conquest?`${showHp(nitrateShield)}/50`:"5 MAX";
        nitrateShieldEl.classList.toggle('awakened',nitrateShield>=3);
        nitrateShieldEl.classList.toggle('charged',nitrateShield>=5);
        nitrateShieldEl.setAttribute('aria-label',`Wrath Shield ${showHp(nitrateShield)} of ${showHp(5)}`);nitrateShieldEl.title=`Shield ${showHp(nitrateShield)}/${showHp(5)}`;
      }
      wordLane?.classList?.toggle('operator-nitrate-ready',nitrateVisible&&nitrateShield>=5&&!banked);
    }

    if(mistakes !== uiCache.mistakes){
      uiCache.mistakes = mistakes;
      mistakesText.textContent = String(mistakes);
    }
    if(continuesLeft !== uiCache.continuesLeft){
      uiCache.continuesLeft = continuesLeft;
      continuesText.textContent = (currentMode === "practice" || continuesLeft === Infinity) ? "∞" : String(continuesLeft);
    }

    if(overflow !== uiCache.overflow){
      uiCache.overflow = overflow;
      overflowBadge.classList.toggle("show", overflow);
    }

    const bossInv = !!(stage && stage.bossInvulnerable);
    if(bossInv !== uiCache.bossInv){
      uiCache.bossInv = bossInv;
      if(bossMeter) bossMeter.classList.toggle("invuln", bossInv);
    }

    // ---- Score UI ----
    const modeLabel = ((currentMode === "practice")
          ? "Practice"
          : ((currentMode === "challenge") ? "Challenge" : currentMode === "shared" ? "All Grades" : currentMode === "story" ? "Adventure" : "Normal"));
    if(scoreModeLabel && modeLabel !== uiCache.scoreMode){
      uiCache.scoreMode = modeLabel;
      scoreModeLabel.textContent = modeLabel;
    }

    const scoreStr = String(getActiveScore());
    if(scoreText && scoreStr !== uiCache.scoreStr){
      uiCache.scoreStr = scoreStr;
      scoreText.textContent = scoreStr;
    }
    if(currentMode==='shared')setEndlessScore(scoreStr); // v148.47

    const bestStr = String(getActiveHiScore());
    if(bestScoreText && bestStr !== uiCache.bestScoreStr){
      uiCache.bestScoreStr = bestStr;
      bestScoreText.textContent = bestStr;
    }

    const modeMult = scoreModeMultiplier();
    const riskMult = passiveRiskMultiplier();
    const multStr = ((modeMult !== 1) ? ` / Mode ×${modeMult}` : "") + ((riskMult !== 1) ? ` / Passive ×${riskMult.toFixed(2)}` : "");
    const penStr = multStr + ((continuesUsedThisRun > 0) ? ` / Penalty ×${scorePenaltyMultiplier().toFixed(2)}` : "");
    if(scorePenaltyText && penStr !== uiCache.penaltyStr){
      uiCache.penaltyStr = penStr;
      scorePenaltyText.textContent = penStr;
    }

    updatePauseCmdUI();
    kuroneHud();
  }

  // v148.34: restart a CSS animation class without forcing a layout (re-added next frame).
  function replayClass(el,add,remove=[add]){
    if(!el)return;el.classList.remove(...remove);cancelAnimationFrame(el._replayRaf);
    el._replayRaf=requestAnimationFrame(()=>{el._replayRaf=0;el.classList.add(add);});
  }
  function flashPlayerDamage(){ replayClass(damageFlash,"show"); }

  function resetField(opts = {}){
    window.RPG_CH1_SPECIAL?.reset();
    setSleepyBgmGain(1);
    clearChainCleaveHex();
    cancelFoxfireRewind();
    globalThis.RPG_FX?.reset?.();
    window.RPG_IMPACT?.reset();
    resetOperatorPending();
    window.RPG_VALCREST?.reset();
    window.RPG_VESPER?.reset();
    if(opts.sameBattle)window.RPG_HARD?.neutralize(stageElapsedSec(),wordsOnField);else window.RPG_HARD?.reset();
    const preservePermafrost = !!opts.preservePermafrost;

    if(!preservePermafrost){
      for(const w of wordsOnField){
        // Remove each word before clearing the field.
        try{ w && w.el && w.el.remove(); }catch(_){}
      }
      wordsOnField = [];
    }else{
      const keep = [];
      for(const w of wordsOnField){
        // Remove non-persistent words before clearing the field.
        if(w && w.s5Permafrost){
          keep.push(w);
        }else{
          try{ w && w.el && w.el.remove(); }catch(_){}
        }
      }
      wordsOnField = keep;
      restackLanded();
    }

    overflow = false;
    overflowAcc = 0;
    overflowSpawnGraceUntilMs = 0;
    try{ ex5ClearSunSpots(); }catch(_){/* ignore */}
  }

// Reading clientHeight after the frame's DOM writes forces a full layout; on a throttled
// Chromebook that was the single most expensive call in battle. Cache it and let a
// ResizeObserver (plus window resize) mark it stale when the lane actually changes size.
let laneHeightCache=-1;
try{if(typeof ResizeObserver==='function'&&wordLane)new ResizeObserver(()=>{laneHeightCache=-1;laneResized();}).observe(wordLane);else laneHeightCache=-2;}catch(_){laneHeightCache=-2;}
window.addEventListener?.('resize',()=>{if(laneHeightCache!==-2)laneHeightCache=-1;laneResized();});
function lanePx(){
  if(laneHeightCache===-2)return wordLane.clientHeight;
  if(laneHeightCache<0||!laneHeightCache)laneHeightCache=wordLane.clientHeight;
  return laneHeightCache;
}
// v148.11 — same game on every screen. All lane logic (falling, stacking, overflow, specials)
// runs in a fixed logical lane of LANE_ROWS rows × 30. Only the drawing is stretched to the
// real lane, so a Chromebook and a large monitor get the same seconds per word and the same
// stack room. Words are drawn at the same scale as the lane, so the stack looks the same
// everywhere: slightly smaller words on short lanes, larger ones on tall lanes.
const LANE_ROWS=14,LANE_LOGICAL=LANE_ROWS*30;
let laneK=1;
function laneHeight(){return LANE_LOGICAL;}
function laneScale(){const px=lanePx();laneK=px>0?px/LANE_LOGICAL:1;return laneK;}
function laneResized(){
  const k=laneScale();
  // Words are drawn at the lane's scale (smaller on short lanes, larger on tall ones), so stacked
  // words always touch like they do on a Chromebook instead of leaving gaps on big screens.
  try{wordLane?.style?.setProperty('--lane-k',String(Math.max(0.5,Math.min(3,k)).toFixed(4)));}catch(_){}
  try{restackDirty=true;}catch(_){}
}
  let lastBattleLaneHeight=-1;
  function wordRows(w){return Math.max(1,Number(w?.valcrestRows)||1);}
  function laneCapacity(){ return Math.floor(laneHeight() / 30); }
  function landedWords(){
    // Solid landed words count toward capacity.
    return wordsOnField.filter(w => w.state === "landed");
  }

  // PERF: Use a CSS variable + translate3d to move words without triggering layout.
  function setWordY(el, y){
    // Sub-pixel moves are invisible; skipping them saves a style pass per word per frame.
    const yq=Math.round(y*laneK*2)/2; // logical → on-screen pixels
    if(el.__y!==yq){el.__y=yq;el.style.setProperty("--y", `${yq}px`);}
    // Make "ghosting past each other" visually obvious: lower words render above higher words,
    // but still let sun spots fully cover comet words.
    const isChallengeCometEl = !!(el && el.classList && el.classList.contains("challengeComet") && !el.classList.contains("landed"));
    // Paint order only needs to change every few pixels (each change re-layers the word).
    const z=(isChallengeCometEl ? 8000 : 1000) + (Math.round(y/6)*6);
    if(el.__z!==z){el.__z=z;el.style.zIndex = String(z);}
  }

  function restackLanded(){
    const h = laneHeight();
    const landed = landedWords().sort((a,b)=> b.y - a.y);
    let occupied=0;
    for(let i=0;i<landed.length;i++){
      occupied+=wordRows(landed[i]);
      const y = h - 30 * occupied;
      landed[i].y = y;
      setWordY(landed[i].el, y);
    }
    // NOTE: overflow + UI are handled in tick() for consistency/perf
  }

  // v220 Adventure, Request Live, Practice: the whole list before a word comes again, short words first (word-deck.js).
  const WORD_DECK_KEY=adventureKey('rpgWordDeck_v1');let wordDeckNew=true;
  const wordDeck=window.RPG_WORD_DECK?.create({store:{get:()=>localStorage.getItem(WORD_DECK_KEY),set:v=>localStorage.setItem(WORD_DECK_KEY,v)}})||null;
  window.addEventListener?.('pagehide',()=>wordDeck?.save());
  let gradedSpawnIndex=0;
  const gradedPools=[[],[],[]];
  function resetGradedBuckets(){gradedSpawnIndex=0;for(let i=0;i<3;i++)gradedPools[i]=[];}
  function gradedWordForSpawn(valid){
    const categories=[valid.filter(w=>countEnglishLetters(w.answer)<=5),
      valid.filter(w=>countEnglishLetters(w.answer)>=6&&countEnglishLetters(w.answer)<=8),
      valid.filter(w=>countEnglishLetters(w.answer)>=9)];
    const available=categories.map((g,i)=>g.length?i:-1).filter(i=>i>=0);
    if(!available.length)return null;
    const bi=available[gradedSpawnIndex++%available.length];
    let pool=gradedPools[bi];
    if(!pool.length){
      pool=categories[bi].map((_,i)=>i);
      for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
      gradedPools[bi]=pool;
    }
    const word=categories[bi][pool.pop()];
    return {prompt:word.prompt,answer:word.answer};
  }
  function pickStageWord(opts = {}){
    const stage = STAGES[stageIndex];
    const list = mintRecall()?mintRun.words:(stage && stage.words) ? stage.words : [];
    if(!list.length) return null;

    // Guard: skip accidental header rows like "Japanese    English"
    // and also skip empty/invalid entries.
    const isBad = (p, a) => {
      const pp = String(p ?? "").trim();
      const aa = String(a ?? "").trim();
      if(!pp || !aa) return true;
      const pL = pp.toLowerCase();
      const aL = aa.toLowerCase();

      // Common header / meta rows
      if((pL === "japanese" && aL === "english") || (pL === "english" && aL === "japanese")) return true;
      if((pp === "日本語" && aL === "japanese") || (pp === "英語" && aL === "english")) return true;

      return false;
    };

    const valid = [];
    for(const w of list){
      if(!w) continue;
      if(isBad(w.prompt, w.answer)) continue;
      valid.push(w);
    }
    if(valid.length <= 0) return null;

    // Challenge comet words should appear, but should not be long words as often.
    // This weights shorter English answers higher without completely banning long ones.
    if(opts && opts.preferShort){
      let total = 0;
      const weighted = valid.map(w => {
        const len = challengeAnswerLengthForWeight(w.answer);
        const weight = 1 / Math.pow(len, 1.75);
        total += weight;
        return { w, weight };
      });
      let r = Math.random() * total;
      for(const item of weighted){
        r -= item.weight;
        if(r <= 0) return { prompt: item.w.prompt, answer: item.w.answer };
      }
      const last = weighted[weighted.length - 1].w;
      return { prompt: last.prompt, answer: last.answer };
    }

    if(currentMode === "shared") return sharedWordForSpawn();
    if(currentMode==='normal')return gradedWordForSpawn(valid);
    if(spawnCountThisStage!==0)wordDeckNew=true;else if(wordDeckNew){wordDeckNew=false;wordDeck?.begin();} // the first word of a battle
    if(wordDeck)return wordDeck.pick(valid,wordsOnField.map(x=>x.chainHexOrigin?.answer||x.answer)); // v220
    const w = valid[Math.floor(Math.random() * valid.length)];
    return w ? { prompt: w.prompt, answer: w.answer } : null;
  }


// ---- Challenge Mode mechanics: comet + star-struck words ----
function isChallengeCometStage(){
  return currentMode === "challenge";
}
function challengeSpecialsAlwaysBoth(){
  if(!isChallengeCometStage()) return false;
  // After 1 minute, any special Challenge word becomes both Comet + Star-Struck.
  try{ return stageElapsedSec() >= 60; }catch(_){ return false; }
}
function challengeAllWordsAlwaysBoth(){
  if(!isChallengeCometStage()) return false;
  // After 2 minutes, every Challenge word becomes both Comet + Star-Struck.
  try{ return stageElapsedSec() >= 120; }catch(_){ return false; }
}
function challengeRampMultiplier(elapsedSec){
  if(!isChallengeCometStage()) return 1;
  const elapsed = Number(elapsedSec) || 0;
  if(elapsed < 180) return 1;
  // After 3 minutes, ramp spawn rate and fall speed upward gradually.
  // +10% every 20 seconds, capped so the game does not become impossible instantly.
  const steps = Math.max(0, (elapsed - 180) / 20);
  return Math.min(2.75, 1 + (steps * 0.10));
}
function challengeStarBaseForCount(count){
  const n = Number(count) || 0;
  // First word is star-struck, then every 3rd cadence after that: 1, 4, 7, 10...
  return (((n - 1) % 3) === 0);
}
function challengeCometBaseForCount(count){
  const n = Number(count) || 0;
  // First word is comet, then every 4th cadence after that: 1, 5, 9, 13...
  return (((n - 1) % 4) === 0);
}
// New coded mechanics register independently and receive stable lifecycle hooks.
function mechanicEvent(type,word=null,info={}){
  if(!window.RPG_MECHANICS?.hasHook(type))return;
  // v148.19 Heart's Omertà: custom word mechanics do nothing while the game is neutral.
  if((type==='onSpawn'||type==='onTick'||type==='onLand')&&window.RPG_HEART_NEUTRAL?.())return;
  const helpers={
    // Extra word spawns bypass plugin onSpawn to avoid accidental infinite recursion.
    spawn:(options={})=>spawnOneWord({...options,countSpawn:false,skipMechanicHooks:true}),
    remove:id=>removeWord(id),
    damagePlayer:(amount)=>damagePlayer(amount,'custom mechanic'),
    damageBoss:amount=>damageBoss(amount),
    time:()=>stageElapsedSec()
  };
  try{window.RPG_MECHANICS?.dispatch(type,{word,mode:currentMode,stageIndex,...info,...helpers});}catch(e){console.warn(e)}
}
function challengeSpecialWord(id, defaultResult){
  if(window.RPG_BALANCE?.mechanic(id,'enabled',true)===false)return false;
  const pct=Number(window.RPG_BALANCE?.mechanic(id,'chancePct',-1)??-1);
  return pct>=0?Math.random()*100<pct:defaultResult;
}
function challengeIsCometSpawn(){
  if(currentMode==='story')return storyHazardEnabled('cometEnabled')&&challengeCometBaseForCount(spawnCountThisStage);
  if(!isChallengeCometStage()) return false;
  if(challengeAllWordsAlwaysBoth()) return challengeSpecialWord('comet',true);
  const n = spawnCountThisStage;
  const comet = challengeCometBaseForCount(n);
  const star = challengeStarBaseForCount(n);
  const defaultResult=challengeSpecialsAlwaysBoth() ? (comet || star) : comet;
  return challengeSpecialWord('comet', defaultResult);
}
function challengeIsStarStruckSpawn(){
  if(!isChallengeCometStage()) return false;
  if(challengeAllWordsAlwaysBoth()) return challengeSpecialWord('star_struck',true);
  const n = spawnCountThisStage;
  const comet = challengeCometBaseForCount(n);
  const star = challengeStarBaseForCount(n);
  const defaultResult=challengeSpecialsAlwaysBoth() ? (comet || star) : star;
  return challengeSpecialWord('star_struck', defaultResult);
}
function challengeWouldBeCometForCount(nextCount){
  if(currentMode==='story')return storyHazardEnabled('cometEnabled')&&challengeCometBaseForCount(nextCount);
  if(!isChallengeCometStage()) return false;
  if(challengeAllWordsAlwaysBoth()) return true;
  const n = Number(nextCount) || 0;
  const comet = challengeCometBaseForCount(n);
  const star = challengeStarBaseForCount(n);
  return challengeSpecialsAlwaysBoth() ? (comet || star) : comet;
}
function challengeAnswerLengthForWeight(answer){
  const s = String(answer || "");
  const letters = s.replace(/[^A-Za-z0-9]/g, "").length;
  return Math.max(1, letters || s.trim().length || 1);
}
function challengeUpdateCometGlow(w, progress){
  try{
    if(!w || !w.el || !w.challengeComet) return;
    const p = clamp(Number(progress) || 0, 0, 1);
    // Make the final third of the fall much brighter and easier to notice.
    const eased = Math.pow(p, 1.7);
    const glowPx = Math.round(34 + eased * 118);
    const whitePx = Math.round(22 + eased * 92);
    const outerPx = Math.round(54 + eased * 154);
    w.el.style.setProperty("--cometGlowPx", `${glowPx}px`);
    w.el.style.setProperty("--cometWhiteGlowPx", `${whitePx}px`);
    w.el.style.setProperty("--cometOuterGlowPx", `${outerPx}px`);
    w.el.style.setProperty("--cometBlueAlpha", String(Math.min(.98, .42 + eased * .56)));
    w.el.style.setProperty("--cometWhiteAlpha", String(Math.min(.92, .18 + eased * .70)));
    w.el.style.setProperty("--cometOuterAlpha", String(Math.min(.72, .08 + eased * .58)));
    w.el.style.setProperty("--cometBrightness", String((1.22 + eased * 2.20).toFixed(3)));
    w.el.style.setProperty("--cometSaturation", String((1.28 + eased * .95).toFixed(3)));
    w.el.style.opacity = "1";
    w.el.style.visibility = "visible";
  }catch(_){/* ignore */}
}
function challengeHandleCometLanding(w){
  if(!w) return;
  globalThis.RPG_FX?.impact?.(w.el,'comet');
  try{ pushMsg("☄️ COMET landed!", true); }catch(_){}
  // If this word was both Comet + star-struck, the sun spot still happens where it landed.
  try{
    if(w.ex5StarStruck) ex5CreateSunSpotAt(w.y);
  }catch(_){}
  try{ removeWord(w.id); }catch(_){}
  try{ damagePlayer(storyIncomingDamage("cometDamage",2), "comet"); }catch(_){}
}

// ---- Normal Stage 4 mechanics removed for clean base ----


function updateStage4Timer(){ /* Stage 4 mechanic removed. */ }

  // ---- Normal Stage 5 mechanics removed for clean base ----
function isNormalStage5(){ return false; }


function stage5UpdateFrost(){ /* Stage 5 mechanic removed. */ }

function stage5IsFrozenInput(_norm){ return false; }

function ex1IsFrozenInput(_norm){ return false; }

  // ---- Optional Conquest shooting star countdown damage ----
  function shootingStarActive(){return storyHazardEnabled('shootingStarEnabled');}
  function shootingStarClockMs(){return currentMode==='story'?stageElapsedSec()*1000:nowMs();}
  function ex1HighlightFrequency(){
    // Every 3 spawned words becomes a shooting star.
    return shootingStarActive() ? 3 : 0;
  }
  function ex1ShootingStarWindowSec(){
    return 4;
  }
  
  function ex1SetShootingStarGlow(wordObj, progress){
    if(!wordObj || !wordObj.el) return;
    const p = clamp(Number(progress) || 0, 0, 1);
    const brightness = (1 + p * 1.35).toFixed(2);
    const outerGlow = Math.round(24 + p * 62);
    const innerGlow = Math.round(8 + p * 24);
    const alpha1 = (0.25 + p * 0.45).toFixed(2);
    const alpha2 = (0.10 + p * 0.38).toFixed(2);
    wordObj.el.style.filter = `brightness(${brightness})`;
    wordObj.el.style.boxShadow = [
      "0 0 0 1px rgba(255, 230, 120, .50)",
      `0 0 ${innerGlow}px rgba(255, 255, 210, ${alpha2})`,
      `0 0 ${outerGlow}px rgba(255, 230, 120, ${alpha1})`,
      "0 8px 12px rgba(0,0,0,.35)"
    ].join(", ");
  }
  function ex1ClearShootingStarGlow(wordObj){
    try{
      if(!wordObj || !wordObj.el) return;
      wordObj.el.style.filter = "";
      wordObj.el.style.boxShadow = "";
      wordObj.el.classList.remove("flash", "ex1StarArmed");
    }catch(_){/* ignore */}
  }
  function ex1ArmPermafrost(wordObj){
    // Legacy function name kept for compatibility; now arms the shooting-star countdown.
    if(!shootingStarActive() || !wordObj || !wordObj.ex1Highlighted) return;
    if(wordObj.ex1DeadlineMs) return;
    const sec = ex1ShootingStarWindowSec();
    wordObj.ex1CountdownMs = sec * 1000;
    wordObj.ex1DeadlineMs = shootingStarClockMs() + wordObj.ex1CountdownMs;
    wordObj.ex1DamageArmed = true;
    try{ wordObj.el && wordObj.el.classList.add("ex1StarArmed"); }catch(_){}
    ex1SetShootingStarGlow(wordObj, 0);
    if(wordObj.tagEl) wordObj.tagEl.textContent = `★ ${sec}`;
  }
  function ex1UpdatePermafrost(){
    // Legacy function name kept for compatibility; now updates shooting-star countdowns.
    if(!shootingStarActive()) return;
    const t = shootingStarClockMs();
    for(const w of [...wordsOnField]){
      if(!w || w.state !== "landed") continue;
      if(!w.ex1Highlighted || !w.ex1DamageArmed || !w.ex1DeadlineMs) continue;

      const remMs = w.ex1DeadlineMs - t;
      const totalMs = Math.max(1, Number(w.ex1CountdownMs) || (ex1ShootingStarWindowSec() * 1000));
      const progress = 1 - clamp(remMs / totalMs, 0, 1);
      ex1SetShootingStarGlow(w, progress);

      if(remMs <= 0){
        w.ex1DamageArmed = false;
        ex1ClearShootingStarGlow(w);
        globalThis.RPG_FX?.impact?.(w.el,'star');
        damagePlayer(storyIncomingDamage("shootingStarDamage",2), "shooting star");
        removeWord(w.id);
        // A defeat (continue prompt / squad swap) ends this frame's star damage.
        if(gameState!=='playing')return;
      }else{
        const rem = Math.max(1, Math.ceil(remMs / 1000));
        if(w.tagEl && w.tagEl.textContent !== `★ ${rem}`) w.tagEl.textContent = `★ ${rem}`;
      }
    }
  }

  function ex5CreateSunSpotAt(y){
    try{
      const spot = document.createElement("div");
      spot.className = "sunSpot";
      const maxY = Math.max(0, laneHeight() - 30);
      const yy = clamp(Number(y) || 0, 0, maxY);
      spot.style.setProperty("--y", `${yy}px`);
      wordLane.appendChild(spot);
      setTimeout(() => { try{ spot.remove(); }catch(_){} }, 4600);
    }catch(_){/* ignore */}
  }
  function ex5ClearSunSpots(){
    try{ wordLane.querySelectorAll(".sunSpot").forEach(el => el.remove()); }catch(_){/* ignore */}
  }

  function spawnOneWord(opts = {}){
    if(gameState !== "playing") return null;
    if(opts.forceOperatorSpawn&&operatorEventRestricted())return null;
    if(!opts.forceOperatorSpawn && operatorSpawnPaused() && (opts.state||'falling')==='falling')return null;

    const state = opts.state || "falling";
    const operatorHexSummoned=!!opts.operatorHexSummoned;
    const countSpawn = (opts.countSpawn !== false);
    const nextSpawnCount = spawnCountThisStage + ((countSpawn && state === "falling") ? 1 : 0);
    const willBeChallengeComet = challengeWouldBeCometForCount(nextSpawnCount);

    const stagePick = (opts.prompt != null && opts.answer != null && (!mintRecall()||mintRun.pairs.get(window.RPG_MINT.key(opts.prompt))===normalizeAnswer(opts.answer)))
      ? {prompt: opts.prompt, answer: opts.answer}
      : pickStageWord({ preferShort: willBeChallengeComet });

    if(!stagePick) return null;
    const {prompt, answer} = stagePick;

    if(countSpawn && state === "falling") spawnCountThisStage++;
    // Every 3rd eligible Conquest word becomes a shooting star.
    const ex1Freq = ex1HighlightFrequency();
    const heartQuiet=!!opts.heartReturn||!!window.RPG_HEART_NEUTRAL?.(); // v148.19 Omertà / escorted word coming back
    const ex1Highlighted = (!heartQuiet && !operatorHexSummoned && state === "falling" && ex1Freq > 0 && (spawnCountThisStage % ex1Freq === 0) && (currentMode!=='story'||(countSpawn&&!willBeChallengeComet)));

    // Old EX1 variable-speed/ghost phase mechanics are removed.
    
    const ex1FallSpeedOverride = null;
    const ex1Ghost = false;
    const ex1FrostTarget = ex1Highlighted;

    const shouldObscureAnswer = false;
    const s5Highlighted = false;

    // Challenge: star-struck every 3, comet every 4; after 60s special words become both; after 120s all words become both.
    const challengeComet = (!heartQuiet && !operatorHexSummoned && state === "falling" && countSpawn && challengeIsCometSpawn());
    const challengeStarStruck = (!heartQuiet && !operatorHexSummoned && state === "falling" && countSpawn && challengeIsStarStruckSpawn());

    const ex5StarStruck = challengeStarStruck;

    const el = document.createElement("div");
    el.className = "word"
            + (shouldObscureAnswer ? " obscured" : "")

      + (ex5StarStruck ? " ex5StarStruck" : "")
      + (challengeComet ? " challengeComet" : "")
      + (ex1FrostTarget ? " ex1Target ex1ShootingStar" : "");

    const shownPrompt = prompt;
    const shownAnswer = mintRecall()?'':answer;
    if(mintRecall())el.classList.add('mt-recall');
    el.innerHTML = `<div class="prompt">${escapeHtml(shownPrompt)}</div>
      <div class="right">
        <span class="tag"></span>
        <span class="answer muted">${escapeHtml(shownAnswer)}</span>
      </div>`;
    wordLane.appendChild(el);

    const y = (opts.y != null) ? opts.y : -30;

    const obj = {
      id: nextWordId++,
      operatorHexSummoned,
      prompt,
      answer,
      answerNorm: normalizeAnswer(answer),
      y,
      state,
      el,
      promptEl: el.querySelector(".prompt"),
      answerEl: mintRecall()?null:el.querySelector(".answer"),
      tagEl: el.querySelector(".tag"),
      hidePromptWhileFalling: shouldObscureAnswer,
      ex1Highlighted: ex1FrostTarget,
      ex1DeadlineMs: 0,
      ex1CountdownMs: 0,
      ex1Permafrost: false,
      ex1DamageArmed: false,
      ex1Ghost,
      s5Highlighted,
      s5FrostArmed: false,
      s5FrostDeadlineSec: 0,
      s5FrostLastShown: null,
      s5Permafrost: false,
      ignoreCollision: challengeComet,
      challengeComet,
      challengeStarStruck,
      fallMult: 1,
      fallSpeedOverride: ex1FallSpeedOverride,
      ex5StarStruck,
      groupId: opts.groupId || 0,
      groupIndex: opts.groupIndex || 0,
      spawnBaseCount: (Number.isFinite(opts.spawnBaseCount) ? opts.spawnBaseCount : undefined),
    };
if(state === "landed"){
      if(obj.ex5StarStruck){
        obj.el.classList.add("ex5StarStruck");
      }
      if(obj.challengeComet){
        obj.el.classList.add("challengeComet");
      }
      el.classList.add("landed");
      // ensure prompt is readable
      const pEl = obj.promptEl || el.querySelector(".prompt");
      if(pEl) pEl.textContent = obj.prompt;
      const tEl = obj.tagEl || el.querySelector(".tag");
      if(tEl) tEl.textContent = "";
    }
    if(ex1FrostTarget){
      try{ obj.tagEl && (obj.tagEl.textContent = "★"); }catch(_){/* ignore */}
    }
    if(challengeComet && ex5StarStruck){
      try{ obj.tagEl && (obj.tagEl.textContent = "☄️☀️"); }catch(_){/* ignore */}
    }else if(challengeComet){
      try{ obj.tagEl && (obj.tagEl.textContent = "☄️"); }catch(_){/* ignore */}
    }else if(ex5StarStruck){
      try{ obj.tagEl && (obj.tagEl.textContent = "☀️"); }catch(_){/* ignore */}
    }
    if(obj.challengeComet) challengeUpdateCometGlow(obj, 0);
    setWordY(el, obj.y);
    wordsOnField.push(obj);
    const nitrateSpawnMark=operatorPassive?.onWordSpawn?.(obj,playerHp);
    if(nitrateSpawnMark?.type==='nitrate-mark')applyOperatorFieldEffect(nitrateSpawnMark);
    if(state==='falling'&&!opts.skipMechanicHooks && currentMode!=='shared')mechanicEvent('onSpawn',obj,{spawnCount:spawnCountThisStage});
    // Panic consumes a normal spawn; never generate extra words or interfere with operator marks.
    if(!heartQuiet&&state==='falling'&&countSpawn&&!opts.skipMechanicHooks&&currentMode==='story'&&!obj.challengeComet&&!obj.ex1Highlighted)window.RPG_CH1_SPECIAL?.markSpawn(obj,stageElapsedSec(),wordsOnField);
    if(!heartQuiet&&state==='falling'&&countSpawn&&!opts.skipMechanicHooks&&!opts.forceOperatorSpawn)window.RPG_VALCREST?.markSpawn(obj,wordsOnField);
    if(!heartQuiet&&state==='falling'&&countSpawn&&!opts.skipMechanicHooks&&!opts.forceOperatorSpawn)window.RPG_VESPER?.markSpawn(obj,wordsOnField,stageElapsedSec());
    if(!heartQuiet&&state==='falling'&&countSpawn&&!opts.skipMechanicHooks&&!opts.forceOperatorSpawn)window.RPG_HARD?.markSpawn(obj,wordsOnField,stageElapsedSec());
    // Assign faction effects before Nyx rewrites vocabulary.
    if(!operatorHexSummoned&&opts.valcrestEvent!=='duel'&&operatorPassive?.isChainCleaveActive(stageElapsedSec()))hexWord(obj);
    setWordY(el,obj.y);
    fitAnswerToRight(el);
    if(emberMarked&&emberActive()&&window.RPG_EMBER.eligible(obj)&&!operatorEventRestricted())el.classList.add('operator-ember-ready');
    return obj;
  }

  function spawnWord(){
    // v148.26 Endless: keep Chromebooks smooth late in a run (no new words while the field is full).
    if(currentMode==='shared'&&window.RPG_ENDLESS&&wordsOnField.filter(w=>w.state==='falling').length>=window.RPG_ENDLESS.maxFalling)return;
    if(gameState === "playing") spawnOneWord();
  }

  function normalizeAnswer(s){
    // Normalize input/answers to reduce "correct but marked wrong" edge cases
    // (mobile punctuation, full-width characters, zero-width spaces, etc.)
    return String(s)
      .replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC\u0060\u00B4]/g, "'") // v220 curly apostrophes, long dashes and accents: the plain key counts
      .normalize("NFKC")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC")
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/[\u200B\u200C\u200D\uFEFF]/g, "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/[.,!?;:\s]+$/g, "");
  }

  function removeWord(id){
    const idx = wordsOnField.findIndex(w => w.id === id);
    if(idx === -1) return;

    window.RPG_CH1_SPECIAL?.clearRepression?.(wordsOnField[idx]);
    if(wordsOnField[idx].duelMark)duelMarkCleared(wordsOnField[idx]); // v148.71 a ghost mark was cleared in time
    window.RPG_VALCREST?.removed(wordsOnField[idx],stageElapsedSec());
    window.RPG_VESPER?.removed(wordsOnField[idx],stageElapsedSec());
    window.RPG_HARD?.removed(wordsOnField[idx]);
    wordsOnField[idx].el.remove();
    wordsOnField.splice(idx,1);
    restackDirty = true; // defer restack to next frame for performance
  }
  
  async function setBossVariant(stage, phase){
    let normal = stage.bossFile || "";

    if(phase === 2){
      normal = stage.bossFile2 || stage.bossFile || "";
    }else if(phase === 3){
      normal = stage.bossFile3 || stage.bossFile2 || stage.bossFile || "";
    }

    bossNormalSrc = normal;
    // Chapter artwork may be illustrated rather than pixel art.
    bossImg.style.imageRendering = (currentMode === "story" || /^assets\/bosses\//.test(normal)) ? "auto" : ""; // illustrated art, not pixel art

    bossImg.style.display = "none";
    bossFallback.style.display = "grid";
    bossFallback.textContent = stage.bossName || "BOSS";

    const nextBossSrc = bossNormalSrc || "";
    const prevBossAttr = bossImg.dataset.sourceSrc || bossImg.getAttribute("src") || "";
    setImageSource(bossImg, nextBossSrc, {
      onload: () => { bossImg.style.display = "block"; bossFallback.style.display = "none"; },
      onerror: () => { bossImg.style.display = "none"; bossFallback.style.display = "grid"; }
    });

    // If the source didn't change, some browsers won't fire onload again.
    // In that case, immediately sync visibility based on the already-loaded image.
    if(prevBossAttr === nextBossSrc && bossImg.complete){
      if(bossImg.naturalWidth > 0){
        bossImg.style.display = "block";
        bossFallback.style.display = "none";
      }else{
        bossImg.style.display = "none";
        bossFallback.style.display = "grid";
      }
    }
  }

  function showBossDamagedBriefly(){
    if(bossImg.style.display !== "block") return;

    // Flash once brightly (no sprite swapping).
    // v148.34: restart the flash next frame instead of forcing a layout.
    bossImg.classList.remove("bossFlash");
    cancelAnimationFrame(showBossDamagedBriefly.raf);
    showBossDamagedBriefly.raf=requestAnimationFrame(()=>bossImg.classList.add("bossFlash"));
  }

  async function setStageArt(stage,opts={}){
    // v148.10: idle resets (intro / Mode Select) no longer download the Normal Stage 1
    // background + boss (~0.6 MB) that sit hidden behind those screens; startStage() loads
    // the real art when a battle actually begins.
    if(opts.idle){
      bgImg.style.display="none";bgFallback.style.display="block";bgImg.removeAttribute("src");
      bossImg.removeAttribute("src");bossImg.style.display="none";bossNormalSrc="";return;
    }
    bgImg.style.display = "none";
    bgFallback.style.display = "block";
    bgImg.onload = () => { bgImg.style.display = "block"; bgFallback.style.display = "none"; };
    bgImg.onerror = () => { bgImg.style.display = "none"; bgFallback.style.display = "block"; };
    const nextBgSrc = stage.bgFile || "";
    setImageSource(bgImg, nextBgSrc, {
      onload: () => { bgImg.style.display = "block"; bgFallback.style.display = "none"; },
      onerror: () => { bgImg.style.display = "none"; bgFallback.style.display = "block"; }
    });

    await setBossVariant(stage, 1);
  }

  let simNowMs=0; // v148.30: set while Ranked replays a gap, so stage time follows the replay
  function nowMs(){ return simNowMs||performance.now(); }

  function stageElapsedSec(){
    if(!stagePlayStartMs) return 0;
    const base = nowMs() - stagePlayStartMs;
    const pausedSoFar = stagePausedTotalMs + (stagePauseStartMs ? (nowMs() - stagePauseStartMs) : 0);
    return Math.max(0, (base - pausedSoFar) / 1000);
  }

  function stage5ResetPhase3Ramp(){
  }

  function stage5CurrentFallSpeed(_elapsed){
    const s = STAGES[stageIndex] || STAGES[4];
    return window.RPG_BALANCE?.get('fallSpeedPxPerSec',s ? s.fallSpeedPxPerSec : 50) ?? (s ? s.fallSpeedPxPerSec : 50);
  }

  function stage5CurrentSpawnMs(_elapsed){
    const s = STAGES[stageIndex] || STAGES[4];
    return window.RPG_BALANCE?.get('spawnEveryMs',s ? s.spawnEveryMs : 3000) ?? (s ? s.spawnEveryMs : 3000);
  }
  
  function handleStage5PhaseTriggers(){ /* Stage 5 mechanic removed. */ }

  onBgm("ended", () => {
    if(gameState !== "playing") return;

    const stage = STAGES[stageIndex];

    // Stage 5 clears by boss HP, not BGM ending.
    if(stageIndex === 4){
      return;
    }
    if(stage && stage.endStageOnBgmEnd){
      (async () => {
        if(gameState !== "playing") return;
        setInputsEnabled(false);
        hideBossBubble();
        showStage5Timer(false);

        if(!await showStageClearScreen(stage)) return;
        try{ requestCloudCheckpointSave("stage-clear"); }catch(_){/* ignore */}
        onVictory();
      })();
    }
  });

  function findMatchAndClear(input){
    const norm = normalizeAnswer(input);
    if(!norm) return false;

    let best = null;
    let bestRank = -1;

    for(const w of wordsOnField){
      if(!w) continue;
      if(w.ex2Hacked) continue;
      if(w.foxfireHidden) continue;
      if(w.ex3ExpiredGhost) continue;
      // answerNorm is cached on spawn/shuffle for speed + reliability
      if((w.answerNorm || normalizeAnswer(w.answer)) !== norm) continue;

      if(window.RPG_VESPER?.locked(w)||window.RPG_HARD?.sealed(w))continue;
      let rank = w.valcrestKind==='duel'?1:0;
      if(w.vesperExecution||w.valcrestKind==='duel')rank=6;else if(w.vesperKind==='death_mark'||w.chapterPanic)rank=5;else if(w.el?.classList?.contains('operator-lupa-weakpoint')||w.el?.classList?.contains('operator-hound-prey'))rank=4;else if(w.vesperKind)rank=3;
      if(rank > bestRank || (rank === bestRank && (!best || w.y > best.y))){
        best = w;
        bestRank = rank;
      }
    }

    if(!best)best=window.RPG_HARD?.altMatch(norm,wordsOnField)||null; // v209 same Japanese, other English word
    if(!best){
      if(wordsOnField.some(w=>window.RPG_VESPER?.locked(w)&&(w.answerNorm||normalizeAnswer(w.answer))===norm)){pushMsg('LOCKED',true);return true;}
      const crystal=window.RPG_HARD?.sealedHit(norm,wordsOnField); // v212 sealed in crystal: no HP lost
      if(crystal){pushMsg(crystal,true);return true;}
      if(stage5IsFrozenInput(norm) || ex1IsFrozenInput(norm)){
        pushMsg("FROZEN", true);
        return true;
      }
      return false;
    }

    if(window.RPG_VALCREST?.armorHit(best)){globalThis.RPG_FX?.armorBreak?.(best.el);pushMsg('ARMOR BROKEN',true);if(emberMarked)emberHud();return true;}
    // v148.48 Ranked keeps Nyx's passive exactly as it is but not her scoring edge: a hexed word
    // scores as the short word you actually typed (normal height bonus), and the extra summoned
    // hex words score nothing. Tested with typing bots: unchanged she scored +25–39% over a
    // no-score-passive operator with the same survival; with this she lands within ~10% of it.
    const nyxFair=currentMode==='shared'&&window.RPG_NYX_RANKED_FAIR!==false;
    const pts = best.chainHexed ? (nyxFair ? (best.chainHexSummoned ? 0 : calcWordScore(best)) : calcMaximumHexWordScore(best)) : calcWordScore(best);
    guildCorrectThisRun++; // Counts real successful submitted words only.
    if(emberActive())emberRun.total++;
    if(emberActive()&&currentMode==='shared')window.RPG_EMBER_FX?.cut(best.el);
    addScore(pts);
    // XP gain: 1 XP per correct word
    if(currentMode !== "shared") addXp(1);
    // Validate real answer events against the server reward ledger.
    if(!["story","shared"].includes(currentMode)) try{ window.RPG_REWARDS?.correctWord(best.prompt,best.answer); }catch(_){}

    if(best.ex5StarStruck){
      ex5CreateSunSpotAt(best.y);
    }

    if(currentMode !== 'shared') mechanicEvent('onCorrect',best);
    // Battle effects need the word's screen position before it leaves the field.
    const fxRect=__uiBox(best.el),fxClasses=best.el?.className||'';
    if(s2||s2ProxyIn())try{window.RPG_S2_WORDS?.release(best,wordLane,laneK);}catch(_){}
    const secret=window.RPG_HARD?.clear(best)||null; // v209 hidden-word bonus, Informant / Document
    removeWord(best.id);
    for(const id of secret?.remove||[]){const w=wordsOnField.find(x=>x.id===id);if(w){globalThis.RPG_FX?.autoClear?.(w.el,'aveline');removeWord(id);}}
    if(secret?.note)pushMsg(secret.note,true);
    // v148.89 a 👻 word (the ghost's attack) only protects you in a duel: it sends nothing AND your
    // operator's passive ignores it (no charge, no viewers, no Hype used). Passives never mark 👻 words.
    const ghostWord=currentMode==='shared'&&!!duelRt&&!!best.duelAttack;
    const passiveEffect=ghostWord?null:operatorOnCorrect(best);
    if(emberActive()&&emberRun.n>=5)emberHud(); // Update charged words before the delayed impact.
    const strikeOperator=activeOperatorId; // Proxy can tag out on this exact clear.
    const s2Bonus=ghostWord?0:s2Correct(best); // v192 Season 2 passives and squad support
    let bonusDamage=s2Bonus||0,clearDamage=0; // clearDamage: words a passive cleared for you (not sent to a ghost)
    // Show-Off and Adrenaline Rush can both bonus the same manually typed word.
    // Only manual onCorrect awards these, never automatic clears or spawns.
    if(passiveEffect?.bonusDamage)bonusDamage+=passiveEffect.bonusDamage;
    if(passiveEffect?.type==='boss-bonus')bonusDamage+=passiveEffect.damage;
    if(passiveEffect?.type==='nitrate-release')bonusDamage+=passiveEffect.damage||0;
    if(passiveEffect?.type==='lupa-hit'||passiveEffect?.type==='lupa-complete')bonusDamage+=passiveEffect.damage||0;
    if(passiveEffect?.type==='aveline-cleave'){
      bossHpText?.classList?.remove('operator-weak-point-ready');
      operatorCleaveLowest();
    }
    if(passiveEffect?.type==='auto-eliminate'){const x=operatorAutoEliminate(passiveEffect.wordId,true);bonusDamage+=x;clearDamage+=x;}
    if(passiveEffect?.type==='hound-next'||passiveEffect?.type==='hound-complete'){
      bonusDamage+=passiveEffect.damage||0;
    }
    // Kurone's Hype: the operator after her deals +1 on each of the next few words.
    if(kuroneHype>0&&!ghostWord&&!operatorStageWithoutBoss()){bonusDamage+=1;kuroneHype--;kuroneSave();}
    if(passiveEffect?.type==='cassian-decree'){
      bonusDamage+=passiveEffect.missingDamage;clearDamage+=passiveEffect.missingDamage;
      // Each word actually removed contributes one normal boss hit; missing
      // slots always deal exactly 1 direct damage.
      for(const id of passiveEffect.wordIds){
        const x=operatorAutoEliminate(id,true,'cassian');bonusDamage+=x;clearDamage+=x;
      }
    }
    // Combine manual and instant secondary damage into ONE boss hit. Otherwise
    // the first hit could finish the stage before the automatic hit is awarded.
    const duelMultiplier=(best.valcrestDuelDamage||1)*(secret?.mult||1);
    let fxCrit=false;
    let dmg = baseHitDamage*duelMultiplier+bonusDamage;
    if(currentMode==='story'&&window.RPG_CONQUEST?.run){
      const original=best.chainHexOrigin?.answer||best.answer;
      const hit=window.RPG_CONQUEST.manualDamage(original,baseHitDamage*duelMultiplier,bonusDamage,window.RPG_CONQUEST.stats(activeOperatorId,operatorPassive?.getMaxHpBonus?.()||0));
      dmg=hit.amount;fxCrit=!!hit.crit;
      if(hit.crit){pushMsg('CRITICAL HIT',true);}
      const indicator=document.getElementById('conquestLastHit');
      if(indicator){indicator.textContent=`${hit.crit?'CRIT · ':''}${window.RPG_CONQUEST.displayed(dmg)} DMG`;indicator.classList.toggle('critical',hit.crit);}
    }
    let strike;
    try{
      const fxStage=STAGES[stageIndex]||null;
      strike=globalThis.RPG_FX?.attack?.({defer:true,ranked:currentMode==='shared',rect:fxRect,classes:fxClasses,operatorId:strikeOperator,damage:dmg,crit:fxCrit,effect:passiveEffect,score:pts,
        immune:currentMode==='practice'||!!fxStage?.bossInvulnerable,
        display:currentMode==='story'&&window.RPG_CONQUEST?.run?window.RPG_CONQUEST.displayed(dmg):Math.round(dmg*10)/10});
    }catch(_){}
    damageBoss(dmg,strike);
    if(duelRt&&currentMode==='shared'){ // v148.71 every typed word SENDS pressure to the ghost
      if(!ghostWord)duelFx.proxyStrike=strikeOperator==='proxy'&&activeOperatorId!=='proxy';
      duelLastTyped=String(best.answer||'').slice(0,24); // v148.73 shown on the block it sends
      const duelBonus=Math.max(0,bonusDamage-clearDamage); // every boss-damage passive (incl. Nitrate's release, Kurone, Hype) → sends
      duelRt.word(stageElapsedSec(),{long:String(best.answerNorm||best.answer||'').replace(/\s+/g,'').length>=9,bonus:duelBonus,fieldFrac:duelFieldFrac(),attack:!!best.duelAttack});
    }
    if(passiveEffect?.forceSpawn && gameState==='playing' && (bossHp>0||operatorStageWithoutBoss())){
      applyOperatorFieldEffect({type:'hound-force-spawn'});
    }

    if(passiveEffect?.type==='ember-slash'&&passiveEffect.replacements.length){
      pushMsg('✂ CUT · '+passiveEffect.replacements.map(({word,entry})=>word.answer+' → '+entry.answer).join('  ·  '),true);
    }else if(mintRecall())pushMsg(`HIT! +${pts}`);
    else pushMsg(`HIT! 「${best.prompt}」→ ${best.answer} (+${pts})`);

    // Boss can be invulnerable, so ensure score UI updates even if no HP changes.
    if(dmg <= 0) updateUI();
    return true;
  }

  function damageBoss(amount,strike){
    if(amount <= 0) return;
    const stage=STAGES[stageIndex]||null;
    const immune=currentMode==='practice'||!!stage?.bossInvulnerable;
    const oldHp=bossHp;
    // Gameplay advances on Enter. Only the rendering of HP waits for contact.
    if(!immune){
      bossHp=Math.max(0,bossHp-amount);
      if(currentMode==='story'&&window.RPG_CONQUEST?.run)bossHp=window.RPG_CONQUEST.q(bossHp);
      const gate=currentMode==='story'?window.RPG_HARD?.floorHp(bossMaxHp)||0:0; // v209 La Commissione
      if(gate>0&&bossHp<=gate){bossHp=Math.min(oldHp,gate);window.RPG_HARD.reached();}
    }
    const feedback=()=>{
      playBossHitSfx();
      if(currentMode!=='shared'&&window.RPG_MOTION?.quality()!=='reduced')showBossDamagedBriefly();
    };
    if(window.RPG_IMPACT){
      try{window.RPG_IMPACT.contact({strike,loss:immune?0:oldHp-bossHp,lethal:!immune&&bossHp===0,feedback,refresh:updateUI});}
      catch(e){console.warn('Contact animation skipped',e);feedback();}
    }else{strike?.land?.(false);feedback();}
    if(immune){updateUI();return;}

    // Swap boss art when HP drops strictly below half (if stage.bossFile2 exists).
    // Disabled for Normal mode so boss sprites do not change at half HP.
    // Keep this available for non-Normal modes if you reuse it later.
    const shouldAutoSwapBelowHalf =
      (currentMode !== "normal" && stageIndex >= 0 && stageIndex <= 3);

    if(shouldAutoSwapBelowHalf &&
       bossVariantPhase === 1 && bossHp > 0 && bossHp < (bossMaxHp / 2) &&
       (stage?.bossFile2)){
      bossVariantPhase = 2;
      // async swap; no need to await here
      setBossVariant(stage, 2);
    }

    if(!midFightBubbleShown && stageIndex >= 0 && stageIndex <= 3){
      if(stage?.midFightDialogue && bossHp > 0 && bossHp <= (bossMaxHp / 2)){
        midFightBubbleShown = true;
        showBossBubble(stage.midFightDialogue, 5000);
      }
    }

    updateUI();

    if(bossHp === 0){
      onBossDefeated();
    }
  }

  function pauseStageClock(){
    document.getElementById('wordLane')?.setAttribute?.('data-sw-paused','');
    if(stagePauseStartMs == null) stagePauseStartMs = nowMs();
  }
  function resumeStageClock(){
    document.getElementById('wordLane')?.removeAttribute?.('data-sw-paused');
    if(stagePauseStartMs != null){
      stagePausedTotalMs += (nowMs() - stagePauseStartMs);
      stagePauseStartMs = null;
    }
  }

  function cleanupPauseListeners(){
    if(!pauseListeners) return;
    try{ overlayChoices.removeEventListener("click", pauseListeners.onChoiceClick); }catch(_){/* ignore */}
    pauseListeners = null;
  }

  function showPauseOverlay(){
    showOverlay(true);
    overlay.style.cursor = "default";
    overlayTitle.textContent = "Paused";
    overlayDesc.textContent = "";
    overlayHint.textContent = "ESC to resume";
    window.RPG_MOTION?.option(overlayHint);
    countdownText.textContent = "";

    overlayChoices.classList.add("show");
    overlayChoices.innerHTML = `
      <button type="button" class="choiceBtn" data-act="resume"><span class="title">RESUME</span></button>
      <button type="button" class="choiceBtn" data-act="modes"><span class="title">← MODE SELECT</span></button>
    `;

    const onChoiceClick = (e) => {
      const btn = e.target.closest(".choiceBtn");
      if(!btn) return;
      const act = btn.getAttribute("data-act");
      if(act === "resume") resumeGame(true);
      if(act === "modes"){
        // Leave from pause deliberately; cancel must keep the current battle paused.
        if(endlessQuitCounts()){ void rankedConfirmEnd().then(ok=>{if(ok&&endlessQuitCounts()){cleanupPauseListeners();endlessFinish('quit');}}); return; }
        if(currentMode==='practice'){
          if(window.confirm('Leave this run and return to Mode Select?')){emberFinish();resetGame(false);}
          return;
        }
        if(window.confirm('Leave this run and return to Mode Select?')) resetGame(false);
      }
    };

    cleanupPauseListeners();
    pauseListeners = { onChoiceClick };
    overlayChoices.addEventListener("click", onChoiceClick);
  }

  function pauseGame(){
    if(gameState !== "playing") return;
    if(currentMode==='shared'){pushMsg('NO PAUSE IN RANKED',true);return;} // v148.30

    // Safety: if a resume countdown was somehow running, stop it.
    clearResumeCountdown();

    gameState = "paused";
    window.RPG_CH1_SPECIAL?.suspend(); // Paused UI must remain visible even during blackout.
    setSleepyBgmGain(1);
    pauseStageClock();

    pausedBgmState = {
      src: currentBgm || (bgm.currentSrc || ""),
      time: Number.isFinite(bgm.currentTime) ? bgm.currentTime : 0,
      loop: !!bgm.loop,
      wasPlaying: !bgm.paused
    };
    fadeOutAndPauseBgm(); // v148.23 (was an instant pause)

    // Disable input but keep what the user already typed.
    setInputsEnabledSoft(false);

    pushMsg("⏸ PAUSED", true);
    showPauseOverlay();
    updateUI();
  }

  function finishResumeGame(fromGesture=false){
    if(gameState !== "paused") return;

    clearResumeCountdown();

    cleanupPauseListeners();

    gameState = "playing";
    resumeStageClock();

    showOverlay(false);
    try{
      overlayChoices.classList.remove("show");
      overlayChoices.innerHTML = "";
    }catch(_){/* ignore */}
    overlay.style.cursor = "pointer";

    setInputsEnabledSoft(true);

    // Restore BGM (resume same track/time)
    try{
      if(pausedBgmState && pausedBgmState.src){
        const wantSrc = pausedBgmState.src;
        const curSrc = currentBgm || (bgm.currentSrc || "");
        if(curSrc !== wantSrc){
          setBgm(wantSrc, pausedBgmState.loop, false);
        }
        try{ bgm.currentTime = Math.max(0, pausedBgmState.time || 0); }catch(_){/* ignore */}
        if(pausedBgmState.wasPlaying){
          if(fromGesture) tryPlayBgmFromGesture();
          else tryPlayBgm();
        }
      }
    }catch(_){/* ignore */}
    pausedBgmState = null;

    pushMsg("▶ RESUME", true);
    updateUI();
  }
  
  // --- Resume countdown (3s) ---
  let resumeCountdownTimer = null;
  function clearResumeCountdown(){
    if(resumeCountdownTimer){
      clearInterval(resumeCountdownTimer);
      resumeCountdownTimer = null;
    }
    try{ countdownText.textContent = ""; }catch(_){/* ignore */}
  }

  function startResumeCountdown(fromGesture=false){
    if(gameState !== "paused") return;
    if(resumeCountdownTimer) return;

    // The user already "unpaused" — hide the Paused message and show a countdown.
    try{
      overlayTitle.textContent = "";
      overlayDesc.textContent  = "";
      overlayHint.textContent  = "Resuming in...";
      overlayChoices.classList.remove("show");
      overlayChoices.innerHTML = "";
      overlay.style.cursor = "default";
    }catch(_){/* ignore */}

    // Prime audio during the gesture tick so iOS/Safari is less likely to block resume later.
    if(fromGesture){
      try{
        const t = (Number.isFinite(bgm.currentTime) ? bgm.currentTime : 0);
        const wasMuted = !!bgm.muted;
        const wasVol = Number.isFinite(bgm.volume) ? bgm.volume : 1;
        try{ bgm.muted = true; }catch(_){/* ignore */}
        // The immediate pause() always aborts this priming play(); swallow that rejection.
        try{ const primed = bgm.play(); if(primed && typeof primed.catch === "function") primed.catch(()=>{}); }catch(_){/* ignore */}
        try{ bgm.pause(); }catch(_){/* ignore */}
        try{ bgm.currentTime = t; }catch(_){/* ignore */}
        try{ bgm.muted = wasMuted; }catch(_){/* ignore */}
        try{ bgm.volume = wasVol; }catch(_){/* ignore */}
      }catch(_){/* ignore */}
    }

    let n = 3;
    countdownText.textContent = String(n);

    resumeCountdownTimer = setInterval(() => {
      if(gameState !== "paused"){
        clearInterval(resumeCountdownTimer);
        resumeCountdownTimer = null;
        countdownText.textContent = "";
        return;
      }

      n -= 1;
      if(n <= 0){
        clearInterval(resumeCountdownTimer);
        resumeCountdownTimer = null;
        countdownText.textContent = "";
        // Not a gesture anymore: rely on the earlier prime + normal play().
        finishResumeGame(false);
      }else{
        countdownText.textContent = String(n);
      }
    }, 1000);
  }

  function resumeGame(fromGesture=false){
    startResumeCountdown(fromGesture);
  }

function togglePause(fromGesture=false){
    if(gameState === "paused") resumeGame(fromGesture);
    else if(gameState === "playing") pauseGame();
  }

function nitrateReleaseVisual(bonus){
    if(!wordLane)return;
    const hit=document.createElement('div');
    hit.className='operator-nitrate-release';
    hit.setAttribute('aria-hidden','true');
    hit.textContent=`WRATH · +${bonus}`;
    wordLane.appendChild(hit);
    setTimeout(()=>hit.remove(),800);
  }
  function nitrateBlockVisual(blocked){
    if(!nitrateShieldEl)return;
    replayClass(nitrateShieldEl,'nitrate-block-impact');
    pushMsg(`NITRATE · SHIELD BLOCKED ${operatorUnits(blocked)} DAMAGE`,true);
  }
// Story-only incoming damage, independent of operator damage and other modes.
function storyIncomingDamage(key,fallback){
    if(currentMode!=='story')return fallback;
    const value=storySelectedStage?.battle?.[key];
    return Number.isInteger(value)&&value>=1&&value<=10?value:fallback;
  }
  function storyHazardEnabled(key){return currentMode==='story'&&storySelectedStage?.battle?.[key]===true;}
  function damagePlayer(amount, reason){
    if(amount <= 0) return;
    // Kurone's danger zone: past 30 viewers every 10 viewers adds +50% damage taken.
    // (A typo's own hit is scaled by the viewer count before half of them left.)
    const kuroneMult=activeOperatorId==='kurone'?(operatorPassive?.takeDamageMultiplier?.()||1):1;
    if(storySquad.enabled&&(gameState==='squad-deploy'||(gameState==='playing'&&stageElapsedSec()<storySquadGraceUntil)))return;
    // v148.70: in Ranked, Cassian's Royal Authority does not block OVERFLOW damage — crowding the field
    // on purpose (4+ falling words) made overflow harmless. It still blocks every other kind of damage.
    if(kuroneClutchActive()){globalThis.RPG_FX?.guard?.('immune');return;} // v148.83 Not On Stream! (3 s)
    const cassianOverflow=reason==='overflow'&&currentMode==='shared'&&activeOperatorId==='cassian';
    if(!s2ProxyIn()&&operatorPassive?.isInvulnerable(stageElapsedSec())&&gameState==='playing'&&!cassianOverflow){
      // Invulnerability means no lost HP and no recorded damage (including
      // special mechanics, overflow and incorrect submissions).
      globalThis.RPG_FX?.guard?.('immune');
      return;
    }

    const conquest=currentMode==='story'&&window.RPG_CONQUEST?.run;
    let scaled = conquest?window.RPG_CONQUEST.incomingDamage(amount*kuroneMult,window.RPG_CONQUEST.stats(activeOperatorId,operatorPassive?.getMaxHpBonus?.()||0)):(kuroneMult>1?Math.max(1,Math.ceil(amount*kuroneMult-1e-9)):Math.max(1, Math.round(amount)));
    // Wrath's Shield HP absorbs first; only the remainder reaches ordinary HP.
    // No player-damage stage hooks fire on a fully shielded hit.
    scaled=s2Absorb(scaled,reason); // v192 Proxy / Cadence shields, Atone's Barrier, Atlas's Pending Damage
    if(!(scaled>0)){updateUI();return;}
    const shieldAbsorbed=s2ProxyIn()?0:(operatorPassive?.nitrateAbsorbDamage?.(scaled)||0);
    const hpDamage=conquest?window.RPG_CONQUEST.q(scaled-shieldAbsorbed):scaled-shieldAbsorbed;
    if(shieldAbsorbed){nitrateBlockVisual(shieldAbsorbed);globalThis.RPG_FX?.guard?.('block',conquest?window.RPG_CONQUEST.displayed(shieldAbsorbed):shieldAbsorbed);}
    if(hpDamage<=0){updateUI();return;}
    if(kuroneClutch(hpDamage,conquest))return;
    damageTakenThisStage += hpDamage;
    damageTakenThisRun += hpDamage;
    const previousHp=playerHp;
    playerHp = Math.max(0, playerHp - hpDamage);
    if(conquest)playerHp=window.RPG_CONQUEST.q(playerHp);
    const passiveEffect=s2ProxyIn()?null:operatorPassive?.onPlayerDamage(previousHp,playerHp,stageElapsedSec(),wordsOnField);
    s2HpDamage(hpDamage,reason); // v192
    globalThis.RPG_FX?.player?.({amount:hpDamage,reason,display:conquest?window.RPG_CONQUEST.displayed(hpDamage):hpDamage});
    if(passiveEffect?.type==='slowdown'||passiveEffect?.type==='fletcher-last-stand')globalThis.RPG_FX?.passive?.(passiveEffect);
    if(passiveEffect?.type==='slowdown')pushMsg('ALDEN · SECOND WIND (5s)',true);
    else if(passiveEffect?.type==='shield-advance')applyOperatorFieldEffect(passiveEffect);
    else if(passiveEffect?.type==='fletcher-last-stand'){
      // Discard accumulated spawn time: no delayed spawn burst when the phase changes.
      spawnAccMs=0;
      pushMsg('FLETCHER · LAST STAND (3s INVULNERABLE)',true);
      renderFletcherStatus(stageElapsedSec());
    }
    if(currentMode !== 'shared') mechanicEvent('onPlayerDamage',null,{damage:hpDamage,reason});
    playPlayerHitSfx();
    flashPlayerDamage();
    pushMsg(`Player takes ${hpDamage} dmg (${reason})`, true);
    updateUI();

    if(playerHp === 0) onPlayerDeath();
  }

  // v58 - Minimal defeat UI. A continue is a one-use heart, not player HP.
  let defeatFadeTimer = null;
  let defeatFinishTimer = null;
  let gameOverKeyHandler = null;

  function cancelDefeatAnimation(){
    if(defeatFadeTimer !== null) clearTimeout(defeatFadeTimer);
    if(defeatFinishTimer !== null) clearTimeout(defeatFinishTimer);
    defeatFadeTimer = null;
    defeatFinishTimer = null;
  }
  function cleanupContinueListeners(){
    if(!continueListeners) return;
    window.removeEventListener("keydown", continueListeners.onKey);
    overlayChoices.removeEventListener("click", continueListeners.onChoiceClick);
    continueListeners = null;
  }
  function cleanupGameOverKey(){
    if(gameOverKeyHandler){
      window.removeEventListener("keydown", gameOverKeyHandler);
      gameOverKeyHandler = null;
    }
  }
  function stopDefeatUI(){
    cancelDefeatAnimation();
    cleanupContinueListeners();
    cleanupGameOverKey();
    overlay.classList.remove("defeat-active");
    if(overlayBox) overlayBox.classList.remove("defeat-card", "hearts-phase");
  }
  function heartIcon(filled){
    // Screen-reader-only labels are allowed; the visible screen stays text-free.
    return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 1 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z"/></svg>`;
  }
  function heartRow(count, hollow=false){
    const items = Array.from({length:count}, (_,i)=>`<span class="defeat-heart${hollow ? ' hollow' : ''}" aria-hidden="true">${heartIcon(!hollow)}</span>`).join("");
    return `<div class="defeat-hearts" role="img" aria-label="${hollow ? 'No continues remaining' : count + ' continues available'}">${items}</div>`;
  }
  function prepareDefeatScreen(title){
    globalThis.RPG_SFX?.defeat?.(); // v148.43
    showOverlay(true);
    overlay.classList.remove("mode-select-active");
    overlay.classList.add("defeat-active");
    overlay.style.cursor = "default";
    if(overlayBox) overlayBox.classList.remove("modeSelectMenu", "debugSmall", "hearts-phase");
    if(overlayBox) overlayBox.classList.add("defeat-card");
    overlayTitle.textContent = title;
    overlayDesc.textContent = "";
    overlayHint.textContent = "";
    countdownText.textContent = "";
    overlayChoices.classList.add("show");
    overlayChoices.innerHTML = "";
  }
  function returnFromDefeatToModes(){
    battleClose('L'); // v223 no Continue
    emberFinish();
    // v148.9: a knocked-out Adventure squad returns to that territory's Stage Select,
    // where the cleared stages grey out again (the run restarts from Stage 01).
    const failedRun=currentMode==='story'?window.RPG_CONQUEST?.run:null;
    window.RPG_BALANCE?.setStoryScale?.(null);
    // v148.85 a failed territory run eases its Heat (2nd failure in a row: back to the original difficulty)
    if(failedRun&&!failedRun.mint&&failedRun.hard&&!runLocalOnly&&!window.RPG_V66_DISCONNECTED&&!DEV_CHEATS_ENABLED)void window.RPG_V66?.call?.('/api/adventure/hard',{action:'fail',territory:String(failedRun.chapter.id)}).catch(e=>console.warn('Heat:',e));
    if(failedRun&&window.RPG_STORY?.openStageSelect){
      const id=String(failedRun.chapter.id),cleared=failedRun.records.length;
      stopDefeatUI();resetGame(false);
      window.RPG_STORY.openStageSelect(id,{anim:'fail',failFrom:cleared});
      return;
    }
    stopDefeatUI();
    // Do not reopen Story's map or the login screen. Keep the active card signed in.
    resetGame(false);
  }
  function showContinuePrompt(){
    cancelDefeatAnimation();
    cleanupGameOverKey();
    gameState = "continuePrompt";
    setInputsEnabled(false);
    showStage5Timer(false);
    pauseStageClock();
    saveBgmState();
    setBgm(AUDIO.deathBgm, true);
    continuePromptUntilMs = nowMs() + (CONTINUE_DECISION_SEC * 1000);
    prepareDefeatScreen("CONTINUE?");
    overlayChoices.innerHTML = `
      <button type="button" class="choiceBtn defeat-answer" data-act="yes">YES</button>
      <button type="button" class="choiceBtn defeat-answer" data-act="no">NO</button>`;

    const onChoiceClick = (e)=>{
      const btn = e.target.closest(".defeat-answer");
      if(!btn) return;
      e.stopPropagation();
      if(btn.dataset.act === "yes") useContinue();
      else if(btn.dataset.act === "no") returnFromDefeatToModes();
    };
    const onKey = (e)=>{
      if(gameState !== "continuePrompt") return;
      if(e.key === "Enter"){
        e.preventDefault();
        useContinue();
      } else if(e.key === "Escape"){
        e.preventDefault();
        returnFromDefeatToModes();
      }
    };
    continueListeners = {onChoiceClick,onKey};
    overlayChoices.addEventListener("click",onChoiceClick);
    window.addEventListener("keydown",onKey);
    updateContinueCountdownText();
  }
  function updateContinueCountdownText(){
    if(gameState !== "continuePrompt") return;
    const rem = Math.max(0,Math.ceil((continuePromptUntilMs-nowMs())/1000));
    countdownText.textContent = String(rem);
    if(rem === 0) returnFromDefeatToModes();
  }
  function resumeAfterContinue(){
    if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.allow(currentMode)){window.RPG_SCHOOL.waitLesson().then(resumeAfterContinue);return;}
    if(gameState !== "continueHearts") return;
    cancelDefeatAnimation();
    showOverlay(false);
    resetField({ preservePermafrost: isNormalStage5(), sameBattle:true });
    window.RPG_IMPACT?.scene({boss:STAGES[stageIndex]?.bossName,chapter:currentMode==='story'?String(storySelectedStage?.id||'').split('-')[0]:''});
    playerHp = Math.min(playerMaxHp,CONTINUE_HP);
    // Revive restores 3 HP in the same stage. Explicitly clear Fletcher's
    // previous-life effects. Mara also clears pending pushes and frozen marks
    // without restoring the once-per-stage threshold charges.
    const reviveEffect=operatorPassive?.onRevive?.(playerHp,stageElapsedSec(),wordsOnField);
    lastFletcherPhase='off';
    renderFletcherStatus(stageElapsedSec());
    if(reviveEffect?.type==='fletcher-last-stand'){
      pushMsg('FLETCHER · LAST STAND (3s INVULNERABLE)',true);
      renderFletcherStatus(stageElapsedSec());
    }
    spawnAccMs=0;
    overflowAcc = 0;
    overflow = false;
    overflowSpawnGraceUntilMs = 0;
    resumeStageClock();
    // Continue clears the field; start a fresh Chapter 1 blink/Panic cycle
    // using the CURRENT stage clock, not the original stage start time.
    setSleepyBgmGain(1);
    window.RPG_CH1_SPECIAL?.start(currentMode,storySelectedStage?.id||'',stageElapsedSec());
    window.RPG_VALCREST?.start(currentMode,storySelectedStage?.id||'',stageElapsedSec());
    window.RPG_VESPER?.start(currentMode,storySelectedStage?.id||'',stageElapsedSec());
    window.RPG_HARD?.start(currentMode,storySelectedStage?.id||'',stageElapsedSec(),{keep:true}); // v211 same battle
    restoreBgmState();
    gameState = "playing";
    if(window.RPG_V66_DISCONNECTED||!navigator.onLine)setLocalOnlyRun(true);
    setInputsEnabled(true);
    updateUI();
  }
  function useContinue(){
    if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle(currentMode))return;
    if(gameState !== "continuePrompt") return;
    if(continuesLeft <= 0){ hardLoseNoContinues(); return; }
    const beforeCount = Number.isFinite(continuesLeft) ? continuesLeft : MAX_CONTINUES;
    if(currentMode !== "practice"){
      continuesLeft -= 1;
      continuesUsedThisRun += 1;
    }
    cleanupContinueListeners();
    gameState = "continueHearts";
    continuePromptUntilMs = 0;
    prepareDefeatScreen("");
    if(overlayBox) overlayBox.classList.add("hearts-phase");
    overlayChoices.innerHTML = heartRow(Math.max(1,Math.min(MAX_CONTINUES,beforeCount)));
    // Wait exactly 2 seconds with the original heart count, then spend one.
    defeatFadeTimer = setTimeout(()=>{
      if(gameState !== "continueHearts") return;
      const hearts = overlayChoices.querySelectorAll(".defeat-heart");
      const spent = hearts[hearts.length-1];
      if(spent) spent.classList.add("spent");
    },2000);
    defeatFinishTimer = setTimeout(resumeAfterContinue,2800);
  }
  function hardLoseNoContinues(){
    battleClose('L'); // v223
    emberFinish();
    cleanupContinueListeners();
    cancelDefeatAnimation();
    gameState = "gameover";
    setInputsEnabled(false);
    hideBossBubble();
    showStage5Timer(false);
    pauseStageClock();
    setBgm(AUDIO.deathBgm, true);
    prepareDefeatScreen("GAME OVER");
    if(mintRecall()){for(const w of wordsOnField)mintMiss(w);void mintReview();}
    if(currentMode==='story'&&window.RPG_CONQUEST?.run){
      const run=window.RPG_CONQUEST.run;
      overlayTitle.textContent='Operation Failed';
      overlayDesc.textContent='Stage '+String(run.position+1).padStart(2,'0')+'   /   Squad knocked out. Restart from Stage 01.';
    }
    overlayChoices.innerHTML = (currentMode==='shared'||storySquad.enabled||mintRun?'':heartRow(MAX_CONTINUES,true)) +
      `<button type="button" class="choiceBtn defeat-okay">OK</button>`;
    if(storySquad.enabled){
      const fallen=document.createElement('div');fallen.className='storySquadFallen';
      for(const id of storySquad.ids){
        const cell=document.createElement('div');cell.className='storySquadFallenCell';
        const face=document.createElement('img');face.src=storyIconUrl(id);face.alt='';
        const label=document.createElement('span');label.textContent=storyOperatorName(id);
        cell.append(face,label);fallen.appendChild(cell);
      }
      if(currentMode==='story'&&window.RPG_CONQUEST?.run)overlayChoices.querySelector('.defeat-okay').textContent='Stage Select';
      overlayChoices.prepend(fallen);
    }
    overlayChoices.querySelector('.defeat-okay').addEventListener('click',(e)=>{
      e.stopPropagation();returnFromDefeatToModes();
    });
    cleanupGameOverKey();
    gameOverKeyHandler = (e)=>{
      if(gameState !== "gameover") return;
      if(e.key === "Enter" || e.key === "Escape"){
        e.preventDefault();returnFromDefeatToModes();
      }
    };
    window.addEventListener("keydown",gameOverKeyHandler);
  }
  
  function onPlayerDeath(){
    window.RPG_CH1_SPECIAL?.suspend(); // Never obscure Continue / Game Over.
    setSleepyBgmGain(1);
    if(gameState !== "playing") return;
    if(s2ProxyIn()){s2TagOut('ko');return;} // v192 Proxy is down: the operator he replaced comes straight back
    if(storySquad.enabled){
      if(swapToNextStoryOperator())return;
      if(currentMode==='shared'){ if(rankedCalibActive){calibFinish('knockout');return;} endlessFinish('knockout'); return; } // v148.27: both Ranked operators down
      hardLoseNoContinues();return;
    }
    if(activeOperatorId==='kurone')operatorPassive?.setViewers?.(0); // knocked out: the stream crashes
    if(currentMode==='shared'){ if(rankedCalibActive){calibFinish('knockout');return;} endlessFinish('knockout'); return; } // v148.26: a knockout ends the Endless run (it still counts)
    if(!mintRun&&continuesLeft > 0){ showContinuePrompt(); return; }
    hardLoseNoContinues();
  }

  function showBossDialogue(stage, flowToken){
    return new Promise((resolve) => {
      const token = (typeof flowToken === "number") ? flowToken : uiFlowToken;
      if(!isUiFlow(token)) return resolve(false);

      gameState = "dialogue";
      setInputsEnabled(false);

      setBgm(stage.dialogueBgmFile, true);

      showOverlay(true);
      setOverlayText(stage.bossName, stage.bossDialogue || "……", "▶ Enter または クリックで進む");
      if(currentMode==='story'){
        const run=window.RPG_CONQUEST?.run;
        const area=window.RPG_CONQUEST_MAP?.byId?.(run?.chapter?.id)?.name||run?.chapter?.title||'Adventure';
        overlayTitle.dataset.operation=area+'   /   '+stage.stageName;
        overlayHint.textContent='Enter  または  クリックで開始';
      }else delete overlayTitle.dataset.operation;
      countdownText.textContent = "";

      let done = false;
      const finish = (ok) => {
        if(done) return;
        done = true;
        removeCancel();
        cleanup();
        try{ showOverlay(false); }catch(_){/* ignore */}
        resolve(!!ok);
      };

      const proceed = () => finish(true);
      const onKey = (e) => { if(e.key === "Enter"){ e.preventDefault(); proceed(); } };
      const onClick = () => proceed();

      const cleanup = () => {
        window.removeEventListener("keydown", onKey);
        overlay.removeEventListener("click", onClick);
      };

      const removeCancel = addUiFlowCleanup(() => finish(false));

      window.addEventListener("keydown", onKey);
      overlay.addEventListener("click", onClick);
    });
  }

  async function countdown(seconds, flowToken){
    const token = (typeof flowToken === "number") ? flowToken : uiFlowToken;
    if(!isUiFlow(token)) return false;

    gameState = "countdown";
    setInputsEnabled(false);

    // Adventure hands input back only after the synchronized reveal has cleared.
    const conquestRun=currentMode==='story'?window.RPG_CONQUEST?.run:null;
    if(conquestRun&&window.RPG_ADVENTURE_FX){
      showOverlay(false);
      const id=String(conquestRun.chapter?.id||'');
      const ok=await window.RPG_ADVENTURE_FX.countdown({level:conquestRun.position+1,seconds:4,
        territory:window.RPG_CONQUEST_MAP?.byId?.(id)?.name||conquestRun.chapter?.title||'Adventure',
        emblem:{'1':'assets/emblems/rift.webp','2':'assets/emblems/valcrest.webp','3':'assets/emblems/vesper.webp'}[id]||'',
        note:conquestRun.hard?.level?`🔥 ${window.RPG_TERRITORY_RAMP?.describe?.(conquestRun.hard.level)||''}`:'', // v148.85 Heat on every stage start
        alive:()=>isUiFlow(token)&&gameState==='countdown'});
      return ok&&isUiFlow(token)&&gameState==='countdown';
    }

    showOverlay(true);
    setOverlayText("READY?", "カウントダウン後に開始", "");
    for(let s=seconds; s>=1; s--){
      if(!isUiFlow(token) || gameState !== "countdown") return false;
      countdownText.textContent = String(s);
      globalThis.RPG_SFX?.tick?.(); // v148.43
      await sleep(650);
    }
    if(!isUiFlow(token) || gameState !== "countdown") return false;
    countdownText.textContent = "GO!";
    globalThis.RPG_SFX?.go?.(); // v148.43
    await sleep(420);
    if(!isUiFlow(token) || gameState !== "countdown") return false;
    showOverlay(false);
    return true;
  }

  // Resolves true when the player continues, false when Reset/Mode Select cancelled the
  // flow. Callers must stop on false; otherwise a stale clear could launch the next
  // stage or a Victory screen on top of Mode Select.
  function showStageClearScreen(stage){
    const token = uiFlowToken;
    return new Promise((resolve) => {
      if(!isUiFlow(token)) return resolve(false);
      gameState = "stageclear";
      setInputsEnabled(false);
      globalThis.RPG_SFX?.fanfare?.(); // v148.43

      const stageClearBgm = AUDIO.victoryBgm;
      setBgm(stageClearBgm, true);

      showOverlay(true);
      setOverlayTitleStageClear(stage.stageName);
      overlayDesc.textContent = `${stage.stageName} クリア！`;
      overlayHint.textContent = "";
      countdownText.textContent = "";
      overlayChoices.classList.remove("show");
      overlayChoices.innerHTML = "";

      let allowSkip = false;
      const minShowT = setTimeout(() => { allowSkip = true; }, 450);

      let done = false;
      let removeCancel = () => {};
      const finish = (ok = true) => {
        if(done) return;
        done = true;
        removeCancel();
        clearTimeout(autoT);
        cleanup();
        // A cancelled flow has already shown Mode Select; leave that overlay alone.
        if(ok) showOverlay(false);
        resolve(ok && isUiFlow(token));
      };

      const autoT = setTimeout(() => { allowSkip = true; finish(); }, 2200);
      removeCancel = addUiFlowCleanup(() => finish(false));

      const onKey = (e) => {
        if(e.key === "Enter"){
          e.preventDefault();
          if(!allowSkip) return;
          clearTimeout(autoT);
          finish();
        }
      };
      const onClick = () => {
        if(!allowSkip) return;
        clearTimeout(autoT);
        finish();
      };

      const cleanup = () => {
        clearTimeout(minShowT);
        window.removeEventListener("keydown", onKey);
        overlay.removeEventListener("click", onClick);
      };

      window.addEventListener("keydown", onKey);
      overlay.addEventListener("click", onClick);
    });
  }

  async function startStage(idx){
    const ticket=pendingRunSerial;
    if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle(currentMode)){
      if(ticket!==pendingRunSerial)return;
      if(currentMode==='shared'||idx===0){resetGame(false);return;}
      await window.RPG_SCHOOL.waitLesson();
      if(ticket!==pendingRunSerial)return;
    }
    const stageLoadStart=performance.now();
    if(currentMode !== "shared") applyCachedStageConfigToStageLists();
    const flow = cancelUiFlow();
    // Failsafe: clamp stage index to available stages (prevents undefined stage crashes)
    const maxIdx = Math.max(0, ((STAGES && STAGES.length) ? STAGES.length : 1) - 1);
    idx = Math.max(0, Math.min(maxIdx, Math.trunc(Number(idx) || 0)));
    stageIndex = clamp(idx, 0, Math.max(0, STAGES.length - 1));
    resetGradedBuckets();
    resetField();
    resetOperatorForStage();
    damageTakenThisStage = 0;
    hideBossBubble();

    spawnAccMs = 0;
    spawnCountThisStage = 0;
    midFightBubbleShown = false;
    showStage5Timer(false);

    const stage = STAGES[idx];
    if(currentMode !== "shared") try{window.RPG_BALANCE?.setActive(currentMode,currentMode==='story'?String(storySelectedStage?.id||'1-1'):String(idx+1),currentMode==='story'?String(storySelectedStage?.id||'1').split('-')[0]:null);}catch(_){}

    stagePlayStartMs = 0;
    stagePausedTotalMs = 0;
    stagePauseStartMs = null;

    if(idx === 4){
    stage5ResetPhase3Ramp();
      stage5ResetPhase3Ramp();
      showStage5Timer(false);
    }

    bossMaxHp = currentMode === 'shared' ? stage.bossMaxHp : (window.RPG_BALANCE?.get('bossMaxHp',stage.bossMaxHp) ?? stage.bossMaxHp);
    bossHp = bossMaxHp;
    bossVariantPhase = 1;
    baseHitDamage = currentMode === 'shared' ? stage.hitDamage : (window.RPG_BALANCE?.get('hitDamage',stage.hitDamage) ?? stage.hitDamage);

    // Let already-prefetched artwork decode; never stall gameplay indefinitely for art.
    // v148.14: if this stage's pictures/music are not saved yet and take more than 0.65 s,
    // the loading screen covers the download (later stages are usually prefetched during play).
    const artReady=window.RPG_MEDIA?.stage(stage,true);
    if(window.RPG_LOADING){
      await window.RPG_LOADING.assets(battleAssets(stage),{label:battleLoadingLabel(),delay:650});
      if(!isUiFlow(flow)) return;
      // v158.1 saved on the Chromebook is not the same as ready: also let the boss and background finish decoding
      // (at most 1.5 s) so the stage never appears half-drawn.
      if(artReady){await Promise.race([artReady,new Promise(resolve=>setTimeout(resolve,1500))]);if(!isUiFlow(flow)) return;}
    }else if(artReady){
      await Promise.race([artReady,new Promise(resolve=>setTimeout(resolve,650))]);
      if(!isUiFlow(flow)) return;
    }
    await setStageArt(stage);
    if(currentMode==='story'&&isUiFlow(flow)){
      // A prefetched URL can still be waiting on the visible image element.
      const waitForImage=img=>img?.hasAttribute('src')&&img.decode?img.decode().catch(()=>{}):null;
      await Promise.race([Promise.all([waitForImage(bgImg),waitForImage(bossImg)]),sleep(600)]);
    }
    window.RPG_PERF?.track(`Stage ${idx+1} art`,performance.now()-stageLoadStart);
    if(!isUiFlow(flow)) return;

    updateUI();

    msgBox.innerHTML = "";

    if(currentMode!=='shared'){
      window.RPG_IMPACT?.scene({boss:stage.bossName,chapter:currentMode==='story'?(window.RPG_CONQUEST?.run?.chapter?.id||String(storySelectedStage?.id||'').split('-')[0]):''});
      if(currentMode==='story')window.RPG_ADVENTURE_FX?.uncover?.();
      else window.RPG_MOTION?.stage(stage.stageName,stage.bossName);
    }
    const okDialogue = await showBossDialogue(stage, flow);
    if(!okDialogue || !isUiFlow(flow)) return;

    const okCountdown = await countdown(3, flow);
    if(!okCountdown || !isUiFlow(flow)) return;
    if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle(currentMode)){
      if(currentMode==='shared'){resetGame(false);return;}
      await window.RPG_SCHOOL.waitLesson();
      if(!isUiFlow(flow))return;
    }

    // Consume the freshest cached Firestore values after the intro/countdown,
    // rather than only when the slideshow first opened.
    const newMaxHp=currentMode === 'shared' ? stage.bossMaxHp : (window.RPG_BALANCE?.get('bossMaxHp',stage.bossMaxHp) ?? stage.bossMaxHp);
    if(newMaxHp!==bossMaxHp){bossMaxHp=newMaxHp;bossHp=newMaxHp;updateUI();}
    baseHitDamage=currentMode === 'shared' ? stage.hitDamage : (window.RPG_BALANCE?.get('hitDamage',stage.hitDamage) ?? stage.hitDamage);
    gameState = "playing";
    setInputsEnabled(true);
    if(currentMode==='normal'&&idx===0)finishNormalGuide();
    // Download/decode only the NEXT stage's art in idle time. The current stage stays responsive.
    window.RPG_MEDIA?.next(STAGES[stageIndex+1]);
    recordRankedStage();
    if(currentMode !== "shared") mechanicEvent('onStageStart');

    stagePlayStartMs = nowMs();
    setSleepyBgmGain(1);
    window.RPG_CH1_SPECIAL?.start(currentMode,storySelectedStage?.id||'');
    window.RPG_VALCREST?.start(currentMode,storySelectedStage?.id||'');
    window.RPG_VESPER?.start(currentMode,storySelectedStage?.id||'');
    window.RPG_HARD?.start(currentMode,storySelectedStage?.id||''); // v209 Territory 4
    window.RPG_MOTION?.monitor();
    // Normal carry HP. Fletcher can activate Last Stand at 1 HP;
    // Mara queues Emergency Readiness if already below her HP threshold.
    // Both are initialized after the countdown, with a fresh stage clock.
    const fletcherStageEffect=operatorPassive?.onStageStart?.(playerHp,stageElapsedSec(),wordsOnField);
    s2StageStart(); // v192
    heartStageStart(stageElapsedSec());kuroneClutchUntil=-1;kuroneShoutBtn?.classList.remove('is-urgent');
    if(fletcherStageEffect?.type==='fletcher-last-stand'){
      spawnAccMs=0;
      pushMsg('FLETCHER · LAST STAND (3s INVULNERABLE)',true);
      renderFletcherStatus(stageElapsedSec());
    }
    if(!["story","shared"].includes(currentMode)) try{ window.RPG_REWARDS?.startStage(currentMode,stageIndex); }catch(_){}

    // Normal Stage 4 mechanic removed.

    stagePausedTotalMs = 0;
    stagePauseStartMs = null;

    spawnAccMs = 0;

    // v148.20: a mode's battle music (bgm-slots.js) plays when the stage has none of its own.
    setBgm(stage.playBgmFile || (currentMode==='story'?'':BGM_SLOT(currentMode)), stage.playBgmLoop !== false);

  }

  // A cloud/balance fetch can finish after the player has pressed BACK.
  // Invalidate that pending launch before any stale continuation reopens battle UI.
  let pendingRunSerial=0;
  const cancelPendingRun=()=>{pendingRunSerial++;startingBattle=null;};
  // v148.14 Loading screen. Every battle start checks which pictures and music it needs; files the
  // Chromebook does not have yet download while a random illustration is shown (loading-screen.js).
  // If the checks are quick and everything is saved, no loading screen appears.
  function battleLoadingLabel(){
    if(currentMode==='story')return `ADVENTURE · ${storySelectedStage?.id||''}`.replace(/ · $/,'');
    return ({normal:'NORMAL MODE',practice:'PRACTICE',shared:'ALL GRADES CHALLENGE',challenge:'CHALLENGE'})[currentMode]||'PREPARING BATTLE';
  }
  function battleAssets(stage){
    const list=[stage?.bgFile,stage?.bossFile,stage?.bossFile2,stage?.bossFile3,stage?.playBgmFile];
    // Every mode's squad (Adventure, Normal, Practice, Ranked): each operator's battle art, icon and attack cut-in.
    // v158.1 was Adventure only, so in other modes the operator panel art popped in after the battle had started.
    const ids=storySquad?.ids?.length?storySquad.ids:[activeOperatorId||getSelectedOperator?.()].filter(Boolean);
    for(const id of ids)if(/^[a-z][a-z0-9_]{0,39}$/.test(id))list.push(id==='mc'?'assets/characters/mc.webp':emberMedia(`assets/recruitment/${id}.webp`),emberMedia(`assets/profile-icons/${id}.webp`),...(id==='mc'?[]:[emberMedia(`assets/deployment/${id}.webp`)]));
    return [...new Set(list.filter(Boolean))];
  }
  // ---- v223 Battle history for the Teacher Dashboard (battle-log.js): one line per battle, saved with the XP ----
  let battle=null;
  const battleMode=()=>currentMode==='normal'?'N':currentMode==='practice'?'P':currentMode==='shared'?(rankedCalibActive?'C':rankedTutorialActive?'T':'R'):
    currentMode==='story'?(window.RPG_REQUEST_RUN?.active?.()?'L':'A'):'';
  function battleDetail(mode){
    if(mode==='N')return stageIndex+1;
    if(mode==='A')return storyBattleStage?.id||storySelectedStage?.id||'';
    if(mode==='L')return window.RPG_REQUEST_RUN?.hype?.()??'';
    if(mode==='R'){const g=duelInfo?.ghost;return g?(g.bot?'bot':g.id):'';}
    return '';
  }
  // v226 who fought: the squad, or the one operator of Practice and Normal
  const battleOps=()=>{const ids=storySquad.enabled?[...new Set((storySquad.ids||[]).filter(Boolean))]:[];return ids.length?ids.slice(0,3):[activeOperatorId||getSelectedOperator?.()||'mc'];};
  function battleOpen(){
    if(!window.RPG_BATTLE_LOG||window.RPG_SIM_MODE||DEV_CHEATS_ENABLED||ADVENTURE_CONTEXT.simulator)return;
    const mode=battleMode();if(!mode)return;
    if(mode==='L'&&battle?.mode==='L'){battle.banked=false;return;} // the next wave of the same stream
    battle={at:Date.now(),mode,detail:battleDetail(mode),ops:battleOps(),sec:0,words:0,misses:0,banked:false};
  }
  // Words are counted per stage: keep what a finished wave added before the next one starts from zero.
  function battleBank(){if(battle&&!battle.banked){battle.words+=guildCorrectThisRun;battle.misses+=mistakes;battle.banked=true;}}
  function battleWrite(b,result){
    if(!profile)return;
    const row={...b,result:'PCT'.includes(b.mode)?'-':result};if(!window.RPG_BATTLE_LOG.counts(row))return;
    profile.battles=window.RPG_BATTLE_LOG.merge(profile.battles,window.RPG_BATTLE_LOG.line(row));
    if(row.words>0)profile.playedAt=Math.max(profile.playedAt||0,Date.now()); // Ranked and Request Live give no XP
    battleUnsaved=true;saveProfile(profile);
  }
  function battleClose(result){
    if(!battle)return;
    try{
      battleBank();const b=battle;battle=null;b.detail=battleDetail(b.mode)||b.detail;
      battleWrite(b,result);
    }catch(e){battle=null;console.warn('Battle history:',e);}
  }
  // The tab is closed in the middle of a battle: note it on this Chromebook. If the battle goes on after all, its end replaces this line.
  window.addEventListener?.('pagehide',()=>{
    if(!battle)return;
    try{const b={...battle,detail:battleDetail(battle.mode)||battle.detail};if(!b.banked){b.words+=guildCorrectThisRun;b.misses+=mistakes;}battleWrite(b,'Q');}catch(_){/* history only */}
  });

  async function startGame(){
    if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle(currentMode)){resetGame(false);return;}
    const loading=window.RPG_LOADING?.begin({label:battleLoadingLabel()});
    const ticket={interrupted:false,loading};
    startingBattle=ticket;
    try{return await startGameInner(loading);}finally{if(startingBattle===ticket)startingBattle=null;loading?.end();}
  }
  async function startGameInner(loading){
    const thisRun=++pendingRunSerial;
    const stillStarting=()=>thisRun===pendingRunSerial;
    window.RPG_PERF?.begin('Start run (cloud + art)');
    // Overlap the first stage's static assets with the required Firebase data request.
    void window.RPG_MEDIA?.stage(STAGES[0],true);
    window.__adventureChallengeClearing = false;
    endlessReset();
    cleanupContinueListeners();
    resetField();
    hideBossBubble();
    showStage5Timer(false);

    stageIndex = 0;
    mistakes = 0;guildCorrectThisRun = 0;guildStoryAttemptId = currentMode === "story" ? crypto.randomUUID() : null;
    // A fresh Firebase check is mandatory for ranked modes. Practice/Story reuse
    // the last verified session snapshot for five minutes, refreshing when stale.
    // The sign-in prefetch stores verified vocabulary but does not populate WORDS.
    // Restore it before deciding a recent server download can be reused.
    if(vocabLastServerSuccess && !assignedVocabPool && !restoreVerifiedVocab())vocabLastServerSuccess=false;
    const modeNeedsRank=['normal','challenge','shared'].includes(currentMode);
    const supportsCache=['practice','story','normal'].includes(currentMode);
    const connectionOkay=Boolean(ADVENTURE_CONTEXT.online&&!window.RPG_V66_DISCONNECTED&&navigator.onLine);
    const mintPick=currentMode==='story'?storySquad.ids[0]==='mint'&&storySquad.ids.length===1:['normal','practice'].includes(currentMode)&&getSelectedOperator()==='mint';
    const recallRequest=mintPick&&(window.RPG_CONQUEST?.run?.mint?.difficulty||mintChoice)==='super';
    const needsRefresh=modeNeedsRank||recallRequest||vocabRefreshedForMode!=='normal'||!vocabLastServerSuccess||Date.now()-vocabRefreshedAt>VOCAB_REFRESH_INTERVAL_MS;
    let live=false;
    if(connectionOkay){
      if(!needsRefresh&&currentMode!=='shared')live=true;
      else { live=await refreshVocabFromServer(currentMode,{fresh:recallRequest});if(!stillStarting())return; }
    }
    // A connection interrupted after successful loading is still unranked.
    const canRank=Boolean(live&&!startingBattle?.interrupted&&!window.RPG_V66_DISCONNECTED&&navigator.onLine);
    if(!canRank){
      // A successful authoritative rejection must not be overridden by an older cache.
      if(vocabServerRejected || !supportsCache || !restoreVerifiedVocab()){
        resetGame(false);
        const reason=vocabServerRejected?vocabLastError:
          (!connectionOkay?'No verified class vocabulary is stored on this Chromebook. Reconnect and sign in once.':
          (vocabLastError||'Class vocabulary has not downloaded. Check your class assignment in the Teacher Dashboard and try again.'));
        loading?.end(true);alert(reason);
        return;
      }
      setLocalOnlyRun(true);
    }else setLocalOnlyRun(!!(currentMode==='story'&&window.RPG_CONQUEST?.run?.unranked));
    if(currentMode==='story'&&storyBattleStage)storyBattleStage.words=WORDS;
    if(currentMode==='shared'?SHARED_WORDS.length===0:WORDS.length===0){
      setLocalOnlyRun(false);
      resetGame(false);
      loading?.end(true);alert('No active vocabulary in this group. Ask your teacher to add words in Vocabulary Manager.');
      return;
    }
    // Do not pretend a cached/unverified snapshot is an official ranked game.
    if(['normal','challenge'].includes(currentMode)&&!runLocalOnly){
      try{await window.RPG_V66.prepareBalanceRun(currentMode,currentMode==='challenge'?['1']:['1','2','3','4','5']);if(!stillStarting())return;}
      catch(e){
        if(supportsCache&&restoreVerifiedVocab())setLocalOnlyRun(true);
        else{resetGame(false);loading?.end(true);alert('Cannot load game settings. '+String(e.message||e));return;}
      }
    }
    if(['practice','story'].includes(currentMode)&&!runLocalOnly){
      const storyId=storySelectedStage?.id||'1-1';
      const stageIds=currentMode==='story'?[storyId]:['1'];
      const chapterId=currentMode==='story'?storyId.split('-')[0]:null;
      try{await window.RPG_V66?.fetchSoloBalance?.(currentMode,stageIds,chapterId);if(!stillStarting())return;}catch(e){
        console.info('Using saved teacher difficulty settings:',e?.message||e);
      }
      if(window.RPG_V66_DISCONNECTED||!navigator.onLine)setLocalOnlyRun(true);
    }
    if(!stillStarting())return;
    continuesLeft = (currentMode === "practice") ? Infinity : (currentMode === "shared" ? 0 : MAX_CONTINUES);
    resetRunScoring();
    const hitLabel=document.getElementById('conquestLastHit');if(hitLabel)hitLabel.textContent='';
    if(currentMode === "shared") resetSharedBuckets();
    prepareOperatorForRun();
    mintRun=null;
    if(activeOperatorId==='mint'){
      const operation=currentMode==='story'?window.RPG_CONQUEST?.run:null;
      mintRun=operation?.mint||{difficulty:mintChoice==='super'&&window.RPG_MINT.unlocked()?'super':'hard',misses:new Map()};
      if(operation)operation.mint=mintRun;
      continuesLeft=0;
      if(mintRecall()){
        mintRun.words=window.RPG_MINT.vocabulary(mintRaw||WORDS,normalizeAnswer);
        mintRun.pairs=new Map(mintRun.words.map(w=>[window.RPG_MINT.key(w.prompt),normalizeAnswer(w.answer)]));
        if(!mintRun.words.length){
          window.RPG_CONQUEST?.abort();resetGame(false);loading?.end(true);
          alert('No unambiguous Japanese prompts in this list. Choose Hard or ask your teacher to update the vocabulary.');return;
        }
      }
    }
    mintChoice=null;
    emberBegin();
    if(storySquad.enabled)document.body.classList.add('story-squad-layout');
    if(window.RPG_SCHOOL&&!window.RPG_SCHOOL.requireBattle(currentMode)){resetGame(false);return;}
    startRankedRun();
    playerMaxHp = BASE_PLAYER_MAX_HP + (operatorPassive?.getMaxHpBonus()||0);
    playerHp = playerMaxHp;
    if(currentMode==='story'&&window.RPG_CONQUEST?.run){
      const operation=window.RPG_CONQUEST.run;
      playerMaxHp=window.RPG_CONQUEST.stats(activeOperatorId,operatorPassive?.getMaxHpBonus?.()||0).hp;
      playerHp=operation.hp===null?playerMaxHp:operation.hp;
      if(runLocalOnly)operation.unranked=true;
    }
    if(storySquad.enabled)renderStorySquad();

    // Download anything the first stage still needs while the loading picture shows.
    await loading?.assets(battleAssets(STAGES[0]));
    if(!stillStarting())return;
    await loading?.end();
    if(!stillStarting())return;
    if(startingBattle?.interrupted||window.RPG_V66_DISCONNECTED||!navigator.onLine)setLocalOnlyRun(true);
    showOverlay(false);
    if(runLocalOnly)pushMsg('CACHED VOCAB · UNRANKED · NOT SAVED',true);
    battleOpen();
    await startStage(0);
    if(!stillStarting())return;
    window.RPG_PERF?.end('Start run (cloud + art)');
  }

  // ---- Global jump to the *first launch* intro screen (LOAD → START) ----
  // Used by the memory wipe cheat and can be safely called from anywhere.
  function hardResetCoreToIdle(){
    cancelPendingRun();
    mintRun=null;mintChoice=null;
    window.RPG_ADVENTURE_FX?.cancel?.();
    stopStorySquad();
    stopDefeatUI();
    cleanupPauseListeners();
    clearResumeCountdown();
    pausedBgmState = null;
setMode("normal");
    normalCleared = loadNormalCleared();

    // Restart resets score + penalty
    resetAllRunScoring();

    gameState = "idle";
    resetField();
    hideBossBubble();
    showStage5Timer(false);

    spawnAccMs = 0;
    spawnCountThisStage = 0;

    midFightBubbleShown = false;

    playerMaxHp = BASE_PLAYER_MAX_HP;
    playerHp = playerMaxHp;
    mistakes = 0;
    stageIndex = 0;
    bossHp = 0;
    bossMaxHp = 0;
    bossVariantPhase = 1;

    continuesLeft = (currentMode === "practice") ? Infinity : MAX_CONTINUES;
    continuePromptUntilMs = 0;

    stagePlayStartMs = 0;
    stagePausedTotalMs = 0;
    stagePauseStartMs = null;

    if(!isMenuTrack(currentBgm))stopBgm();
    try{ setStageArt(STAGES[0],{idle:true}); }catch(_){/* ignore */}

    // Hide the in-game overlay (mode select, dialogue, etc.) so the intro can be seen.
    showOverlay(false);
    try{
      overlayChoices.classList.remove("show");
      overlayChoices.innerHTML = "";
    }catch(_){/* ignore */}

    setInputsEnabled(false);
    updateUI();
  }

  function goToFirstLaunchScreen(noteText){
    hardResetCoreToIdle();

    // Clear message log (optional)
    try{ msgBox.innerHTML = ""; }catch(_){/* ignore */}

    // Force-show the intro overlay even if it has already been shown once.
    showIntroStartScreen(true);

    // Show a note to confirm the wipe happened.
    try{
      if(noteText) introNote.textContent = noteText;
    }catch(_){/* ignore */}
  }

  function resetGame(reopenStoryMap = false){
    if(gameState!=='modeselect'&&gameState!=='idle'&&!window.RPG_SIM_MODE)window.RPG_MOTION?.back();
    cancelPendingRun();
    battleClose('Q'); // v223 left before the end (a finished battle is already closed)
    mintRun=null;mintChoice=null;
    if(window.RPG_EMBER){emberRun=null;if(emberBar)emberBar.hidden=true;}
    window.RPG_ADVENTURE_FX?.cancel?.();
    rankedCalibActive=false; // v148.81 leaving the speed check: nothing saved, back to Ranked
    if(rankedTutorialActive&&gameState!=='victory'){rankedTutorialActive=false;if(tutorialHolding){tutorialHolding=false;window.RPG_TUTORIAL_GUIDE?.clear?.();}} // v148.44
    heartOmertaUntil=0;heartEscorts=[];wordLane?.classList?.remove('operator-heart-omerta');heartStatusEl?.remove();heartStatusEl=null;heartStatusText='';
    closeRankings();
    try{endlessReset();}catch(_){/* v148.72 leaving a duel clears its panel, ghost picture and duel rules */}
    window.RPG_MEDIA?.next(null);
    stopStorySquad();
    const returnToStoryMap = currentMode === "story" && reopenStoryMap;
    if(!returnToStoryMap){storySelectedStage=null;storyBattleStage=null;}
    stopDefeatUI();
    cleanupPauseListeners();
    clearResumeCountdown();
    pausedBgmState = null;
if(gameState === "paused"){ try{ showOverlay(false); }catch(_){/* ignore */} }

    // Cancel any in-progress async UI flow (countdown/dialogue/etc.) so it can’t resume after reset.
    cancelUiFlow();

    // Helper: wipe state back to a clean idle baseline (no screen shown yet)
    function hardResetCore(){
      setLocalOnlyRun(false);
      setMode("normal");
      normalCleared = loadNormalCleared();

      // Restart resets score + penalty
      resetAllRunScoring();

      gameState = "idle";
      resetField();
      hideBossBubble();
      showStage5Timer(false);

      spawnAccMs = 0;
      spawnCountThisStage = 0;
      midFightBubbleShown = false;

      playerMaxHp = BASE_PLAYER_MAX_HP;
      playerHp = playerMaxHp;
      mistakes = 0;
      stageIndex = 0;
      bossHp = 0;
      bossMaxHp = 0;
      bossVariantPhase = 1;

      continuesLeft = (currentMode === "practice") ? Infinity : MAX_CONTINUES;
      continuePromptUntilMs = 0;

      stagePlayStartMs = 0;
      stagePausedTotalMs = 0;
      stagePauseStartMs = null;

      if(!isMenuTrack(currentBgm))stopBgm(); // v148.20: menu music carries on into Mode Select
      setStageArt(STAGES[0],{idle:true});

      setInputsEnabled(false);
      updateUI();
    }

    function goToModeSelect(){
      hardResetCore();

      msgBox.innerHTML = "";

      showModeSelectScreen();
    }

    // Every victory returns to Mode Select when the player chooses MENU.
    // First-clear unlocks and score submission are handled before this navigation.
    if(gameState === "victory"){
      goToModeSelect();
      return;
    }

    // Default reset path: back to MODE SELECT (Story reopens its stage map).
    goToModeSelect();
    if(returnToStoryMap && window.RPG_STORY) window.RPG_STORY.openMap(launchStoryStage);
  }

  function onBossDefeated(){
    if(gameState !== "playing") return;
    window.RPG_CH1_SPECIAL?.suspend(); // Never obscure the clear screen.
    setSleepyBgmGain(1);
    if(window.RPG_V66_DISCONNECTED||!navigator.onLine)setLocalOnlyRun(true);

    setInputsEnabled(false);
    hideBossBubble();
    const reveal=window.RPG_IMPACT?.ending()||Promise.resolve(true);
    if(currentMode==='story'&&window.RPG_CONQUEST?.run){void completeConquestEncounter(reveal).catch(error=>{console.error('Conquest transition:',error);window.RPG_STORY?.cancelConquestOverlay?.();resetGame(false);alert('Adventure could not continue. Please try again.');});return;}

    (async () => {
      gameState='stageclear';pauseStageClock();
      const transitionToken=uiFlowToken;
      const clearedStage = STAGES[stageIndex];
      const isFinal = (stageIndex === STAGES.length - 1);
      if(currentMode==='normal'&&stageIndex===0&&!runLocalOnly)saveNormalStage1();
      if(!await reveal||!isUiFlow(transitionToken)||gameState!=='stageclear')return;
      pushMsg("✅ Boss defeated!");
      if(currentMode === "story"){
        emberFinish();
        if(!await showStageClearScreen(clearedStage)) return;
        await completeStoryStage(storySelectedStage,damageTakenThisStage);
        return;
      }
      try{ window.RPG_REWARDS?.stageClear(); }catch(_){}

      if(!await showStageClearScreen(clearedStage)) return;
      try{ requestCloudCheckpointSave("stage-clear"); }catch(_){/* ignore */}

      try{ checkChallengeAchievementsAfterStageClear(); }catch(_){/* ignore */}

      if(isFinal){
        onVictory();
      }else{
        stageIndex++;
        await startStage(stageIndex);
      }
    })();
  }

  // ---- v148.26 Endless All Grades Challenge -------------------------------------------------
  let endlessSavedSec=-1,endlessLevel=1,endlessLevelReached=1,endlessEndReason='',endlessEndAt=0,endlessHudEl=null,endlessHudText='';
  // v148.44 Ranked tutorial: 15 s, a new Level every 5 s, guide pop-ups that hold the game.
  const TUTORIAL_SEC=45,TUTORIAL_LEVEL_SEC=15;
  // v148.81 speed check ramp: words arrive at 0.3/s, +0.016/s every second (1.26/s at 1:00, 2.2/s at 2:00);
  // it ends once 7+ words have stayed on the field for 4 s (you fell behind), at a knockout, or at 2:30.
  const CALIB=Object.freeze({rate0:0.3,ratePerSec:0.016,minSpawnMs:300,levelSec:15,behindWords:7,behindSec:4,maxSec:150,windowSec:20});
  let calibBehind=0,calibClears=[],calibDone=false;
  const calibSpawnMs=t=>Math.max(CALIB.minSpawnMs,Math.round(1000/(CALIB.rate0+CALIB.ratePerSec*Math.max(0,t))));
  function calibFinish(reason){
    if(calibDone||!rankedCalibActive)return;calibDone=true;
    const t=stageElapsedSec(),m=duelMeter?.result?.()||{n:0,miss:0,chars:0,sec:0};
    pauseStageClock();setInputsEnabled(false);gameState='calib-done';battleClose('-'); // v223
    // your speed = keystroke meter and, when you were behind, what you actually cleared in the last 20 s
    const meterAps=m.n>=5&&m.sec>0?m.n/m.sec:0,from=Math.max(0,t-CALIB.windowSec),late=calibClears.filter(x=>x>=from).length;
    const tputAps=reason!=='max'&&late>=6?late/Math.min(CALIB.windowSec,Math.max(1,t)):0;
    const aps=meterAps&&tputAps?(meterAps+tputAps)/2:(meterAps||tputAps);
    const ok=aps>0&&window.RPG_DUEL?.rememberPlacement?.(ADVENTURE_CONTEXT.card_code,{n:m.n,miss:m.miss,chars:m.chars,sec:m.n/aps});
    if(!ok)window.RPG_RANKED?.markReturn?.(); // too few words: back to Ranked, no matchmaking
    const b=document.createElement('div');b.className='calib-done';b.innerHTML=ok?'<b>✓ SPEED CHECK DONE</b><span>Finding your match…</span>':'<b>SPEED CHECK</b><span>Not enough words to check. Try again when you are ready.</span>';
    (document.getElementById('battlefield')||document.body).appendChild(b);
    setTimeout(()=>{b.remove();rankedCalibActive=false;resetGame(false);},ok?1500:2600);
  }
  // each frame of the speed check: falling behind or the time limit ends it
  function calibFrame(t){
    if(!rankedCalibActive||calibDone)return false;
    if(!duelMeter)duelMeter=window.RPG_DUEL?.createMeter?.()||null;
    calibBehind=wordsOnField.length>=CALIB.behindWords?calibBehind+Math.max(0,t-(calibFrame.last??t)):0;calibFrame.last=t;
    if(calibBehind>=CALIB.behindSec&&t>20){calibFinish('behind');return true;}
    if(t>=CALIB.maxSec){calibFinish('max');return true;}
    return false;
  } // v148.71 a tutorial duel against a slow training ghost (ends at its KO or 0:45)
  const endlessLevelSec=()=>rankedCalibActive?CALIB.levelSec:rankedTutorialActive?TUTORIAL_LEVEL_SEC:(window.RPG_ENDLESS?.levelSec||30);
  function endlessLevelAt(t){if(rankedCalibActive)return 1+Math.floor(Math.max(0,t)/CALIB.levelSec);return rankedTutorialActive?Math.min(TUTORIAL_SEC/TUTORIAL_LEVEL_SEC,1+Math.floor(Math.max(0,t)/TUTORIAL_LEVEL_SEC)):window.RPG_ENDLESS.level(t);}
  function endlessLevelNow(){return currentMode==='shared'&&window.RPG_ENDLESS?endlessLevelAt(stageElapsedSec()):1;}
  let tutorialStep=0,tutorialHolding=false;
  // v148.71 Ranked = ghost duels: what each part of the screen means.
  const TUTORIAL_STEPS=[
   {at:.4,target:'#wordLane',title:'Type to attack',text:'Type fast! Streaks send words to the ghost.'},
   {at:4,target:'.ghost-lane-wrap',title:'The ghost',text:'Fill its screen to KO it!'},
   {at:14,target:'#wordLane',title:'It fights back',text:'👻 words come from the ghost. Type 🎯 fast!'},
   {at:15,target:'.storySquadVisual',title:'Win or lose',text:'KO the ghost before 3:00. No pause!'}
  ];
  function tutorialHold(step){
    const g=window.RPG_TUTORIAL_GUIDE;if(!g||tutorialHolding)return;
    tutorialHolding=true;pauseStageClock();setInputsEnabled(false);gameState='tutorial-hold';
    g.show({target:step.target,allowTarget:false,chibi:RANKED_CHIBI(),kicker:'RANKED TUTORIAL',title:step.title,text:step.text,
      button:{label:'GOT IT',onClick:()=>{g.clear();tutorialHolding=false;if(gameState!=='tutorial-hold')return;
        resumeStageClock();lastTs=0;gameState='playing';setInputsEnabled(true);answerInput?.focus?.();}}});
  }
  function endlessClock(sec){sec=Math.max(0,Math.floor(sec));return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;}
  function endlessReset(){calibBehind=0;calibClears=[];calibDone=false;calibFrame.last=undefined;endlessLevel=1;endlessLevelReached=1;endlessEndReason='';endlessEndAt=0;endlessHudEl?.remove();endlessHudEl=null;endlessHudText='';document.body.classList.remove('endless-run');duelStop();}
  // ---- v148.71 Ghost duel (Ranked) -----------------------------------------------------------
  // duel-ghost.js decides; this part carries out its actions on the real field.
  let duelMeter=null,duelRt=null,duelInfo=null,duelFx={},duelResult=null,duelLane=null,duelLastTyped='',duelHpEl=null;
  function duelStop(){duelMeter=null;duelRt=null;duelInfo=null;duelResult=null;duelFx={};globalThis.RPG_DUEL_LIVE=false;wordLane?.classList?.remove('duel-fog','duel-hide');document.body.classList.remove('duel-run','duel-split');duelLane?.destroy();duelLane=null;duelLastTyped='';duelHpEl?.remove();duelHpEl=null;window.RPG_DUEL_FX?.reset?.();}
  // v148.74 the opponent's HP bar replaces the BGM bar (bottom right): full = empty backlog, 0 = KO.
  function duelHpBar(v){
    if(!duelHpEl){const slot=document.getElementById('storyEnemySlot');if(!slot)return;
      duelHpEl=document.createElement('div');duelHpEl.className='statRow duelHpRow';
      duelHpEl.innerHTML='<div class="name"></div><div class="bars"><div class="barLine"><span>HP</span><div class="meter"><div class="duelHpFill"></div><div class="duelHpSoft"></div></div><span><b class="duelHpText"></b></span></div></div>';
      duelHpEl.querySelector('.name').textContent=window.RPG_DUEL.opponentLabel(v);slot.prepend(duelHpEl);duelHpEl._last='';}
    // v148.75 solid = HP left; pale part = words still on its pile that it may yet clear (they harden after 5 s)
    const cap=Math.round(v.cap),hp=Math.max(0,Math.min(cap,Math.ceil(v.cap-v.back-1e-6))),soft=Math.max(0,Math.round((v.back-(v.hard||0))*2)/2),key=hp+'/'+cap+'/'+soft;
    if(duelHpEl._last===key)return;duelHpEl._last=key;
    duelHpEl.querySelector('.duelHpFill').style.width=`${v.cap?hp/v.cap*100:0}%`;
    const sEl=duelHpEl.querySelector('.duelHpSoft');sEl.style.left=`${v.cap?hp/v.cap*100:0}%`;sEl.style.width=`${v.cap?Math.min(soft,v.cap-hp)/v.cap*100:0}%`;
    duelHpEl.querySelector('.duelHpText').textContent=hp+'/'+cap;
    duelHpEl.classList.toggle('is-low',hp<=cap*0.25);
  }
  function duelStart(){
    if(duelRt||!duelPending||currentMode!=='shared'||!window.RPG_DUEL)return;
    const p=duelPending;duelPending=null;
    duelInfo={ghost:window.RPG_DUEL.cleanGhost(p.ghost),tutorial:!!p.tutorial};duelResult=null;
    duelRt=window.RPG_DUEL.createDuel({ghost:p.ghost,tutorial:!!p.tutorial,seed:Date.now()&0x7fffffff,myOps:storySquad.ids.slice(0,2),myPace:window.RPG_DUEL.myPace?.(ADVENTURE_CONTEXT.card_code)||0}); // v158.1 slow ghosts catch up
    duelMeter=window.RPG_DUEL.createMeter?.()||null; // v148.81 your real typing speed (hidden)
    duelRt.setLive(activeOperatorId);duelFx={};globalThis.RPG_DUEL_LIVE=true; // field-clearing passives trigger less often in a duel
    // v148.73 two lanes: yours, and the ghost's screen showing what your attacks do
    document.body.classList.add('duel-run','duel-split');
    const pool=typeof SHARED_WORDS!=='undefined'&&SHARED_WORDS.length?SHARED_WORDS:[];
    duelLane=window.RPG_DUEL.createLane?.(document.getElementById('battlefield'),{name:window.RPG_DUEL.opponentLabel(duelInfo.ghost),
      spawnMs:t=>duelRt?duelRt.spawnMs(t):1600,lastTyped:()=>duelLastTyped,
      pickWord:()=>pool.length?pool[Math.floor(Math.random()*pool.length)]:null})||null;
    requestAnimationFrame(()=>{try{laneResized();}catch(_){}}); // your lane just got narrower
  }
  function duelFieldFrac(){const rows=wordsOnField.reduce((c,w)=>c+(w.state==='landed'?wordRows(w):0),0);return rows/Math.max(1,Math.floor(laneHeight()/30));}
  function duelHpFrac(){const n=storySquad.ids.length||2,left=Math.max(0,n-1-storySquad.knockedOut.length);return Math.max(0,Math.min(1,(left+playerHp/Math.max(1,playerMaxHp))/n));}
  function duelMarkCleared(w){if(duelRt)duelRt.markHit(w.duelMark);w.duelMark=null;}
  function duelTag(w,text){try{if(w.tagEl)w.tagEl.textContent=text;}catch(_){}}
  function duelMarkTarget(){
    const H=laneHeight(),ok=w=>w&&!w.duelMark&&!w.foxfireHidden&&!/\boperator-/.test(w.el?.className||'')&&(w.state==='falling'||w.state==='landed')&&window.RPG_WORD_READABLE?.(w,H)!==false;
    const falling=wordsOnField.filter(w=>ok(w)&&w.state==='falling').sort((a,b)=>b.y-a.y);
    return falling[0]||wordsOnField.filter(w=>ok(w)).sort((a,b)=>b.y-a.y)[0]||null;
  }
  function duelAction(a,t){
    const D=window.RPG_DUEL;
    if(a.type==='drop'){
      // queue above the highest falling word so ghost words never sit on top of other words
      const top=wordsOnField.reduce((m,w)=>w.state==='falling'&&Number.isFinite(w.y)?Math.min(m,w.y):m,Infinity);
      const y0=Math.min(-30,Number.isFinite(top)?top-36:-30);
      for(let i=0;i<a.n;i++){
        const w=spawnOneWord({forceOperatorSpawn:true,countSpawn:false,skipMechanicHooks:true,y:y0-i*36});
        if(!w)break;w.duelAttack=true;w.el.classList.add('duel-attack');w.el.classList.remove('operator-ember-ready');duelTag(w,'👻');
      }
      window.RPG_DUEL_FX?.throwWord?.({from:'ghost',op:a.op,n:a.n,tag:'👻'}); // v148.78 its operator throws the words at you
      globalThis.RPG_SFX?.whoosh?.();
    }else if(a.type==='ghost-ko'){pushMsg(`KO! ${String(D?.opName(a.op)||'ITS 2ND OPERATOR').toUpperCase()} TAKES OVER`,true);globalThis.RPG_SFX?.whoosh?.(); // v148.76 its 1st operator is down
    }else if(a.type==='damage'){damagePlayer(a.n,'ghost '+(D?.opName(a.op)||''));}
    else if(a.type==='fog'){const sec=s2StatusIn('fog',a.sec);if(!(sec>0))return;duelFx.fogUntil=t+sec;window.RPG_DUEL_FX?.throwWord?.({from:'ghost',op:a.op,tag:'🌫'});}
    else if(a.type==='hide'){const sec=s2StatusIn('hide',a.sec);if(!(sec>0))return;duelFx.hideUntil=t+sec;window.RPG_DUEL_FX?.throwWord?.({from:'ghost',op:a.op,tag:'🦊'});}
    else if(a.type==='haste'){const sec=s2StatusIn('haste',a.sec);if(!(sec>0))return;duelFx.hasteUntil=t+sec;duelFx.hasteMult=a.mult||1.3;window.RPG_DUEL_FX?.throwWord?.({from:'ghost',op:a.op,tag:'⏩'});}
    else if(a.type==='rush'){const sec=s2StatusIn('rush',a.sec);if(!(sec>0))return;duelFx.rushUntil=t+sec;duelFx.rushMult=a.mult||1.1;}
    else if(a.type==='mark'){
      let w=duelMarkTarget();
      if(!w){const top=wordsOnField.reduce((m,x)=>x.state==='falling'&&Number.isFinite(x.y)?Math.min(m,x.y):m,Infinity);
        w=spawnOneWord({forceOperatorSpawn:true,countSpawn:false,skipMechanicHooks:true,y:Math.min(-30,Number.isFinite(top)?top-36:-30)});}
      if(!w){duelRt?.markHit(a.key);return;}
      window.RPG_DUEL_FX?.throwWord?.({from:'ghost',op:a.op,tag:'🎯'});
      w.duelMark=a.key;w.el.classList.add('duel-mark');w.el.style.setProperty('--duel-mark-sec',a.sec+'s');duelTag(w,'🎯');
    }else if(a.type==='unmark'){
      const w=wordsOnField.find(x=>x.duelMark===a.key);
      if(w){w.duelMark=null;w.el.classList.remove('duel-mark');duelTag(w,w.duelAttack?'👻':'');}
    }
  }
  // v148.89 the ramp steps up every 30 s: flash ⏩ FASTER! (at 0:30 / 1:00 / 1:30 / 2:00), then FINAL 30s at 2:30.
  function duelCue(text,kind){
    if(!wordLane)return;wordLane.querySelector('.duel-cue')?.remove();
    const el=document.createElement('div');el.className=`duel-cue is-${kind}`;el.setAttribute('aria-hidden','true');el.textContent=text;
    wordLane.appendChild(el);setTimeout(()=>el.remove(),1600);
    if(kind==='final')window.RPG_SFX?.burst?.();
  }
  function duelRampCue(t){
    if(rankedTutorialActive||!duelRt?.fallMul)return;
    const D=window.RPG_DUEL?.D||{},L=D.levelSec||30,end=D.durSec||180,step=Math.floor(t/L);
    if(t>=end-30){if(!duelFx.final30){duelFx.final30=true;duelFx.rampStep=step;duelCue('⏱ FINAL 30s','final');}return;}
    if(step>0&&step!==duelFx.rampStep){duelFx.rampStep=step;duelCue('⏩ FASTER!','faster');}
  }
  // Runs every playing frame in a duel. Returns true when the duel just ended.
  function duelStep(t){
    duelStart();if(!duelRt)return false;
    let attacks=0;for(const w of wordsOnField)if(w.duelAttack)attacks++;
    const acts=duelRt.tick(t,{neutral:!!window.RPG_HEART_NEUTRAL?.(),attackOnField:attacks,hpFrac:duelHpFrac()});
    const v=duelFx.view=duelRt.view(); // one view per frame (the panel and the ghost lane reuse it)
    for(const a of acts){duelAction(a,t);if(gameState!=='playing')return true;}
    duelLane?.frame(t,v);duelHpBar(v);
    duelRampCue(t);
    // v148.78 your active operator throws what you send (batched: at most one throw every 0.35 s)
    window.RPG_DUEL_FX?.frame?.();
    if((v.sent||0)>(duelFx.sentSeen||0)){duelFx.sendQ=(duelFx.sendQ||0)+(v.sent-(duelFx.sentSeen||0));duelFx.sentSeen=v.sent;}
    if(duelFx.sendQ>0&&t-(duelFx.lastThrow??-9)>=0.35){window.RPG_DUEL_FX?.throwWord?.({from:'player',op:duelFx.proxyStrike?'proxy':activeOperatorId,n:duelFx.sendQ,text:duelLastTyped,fill:v.fill});duelFx.proxyStrike=false;duelFx.sendQ=0;duelFx.lastThrow=t;}
    wordLane?.classList?.toggle('duel-fog',(duelFx.fogUntil||0)>t);
    wordLane?.classList?.toggle('duel-hide',(duelFx.hideUntil||0)>t);
    const f=duelRt.finished;
    if(f&&!window.__adventureChallengeClearing){
      duelResult={won:!!f.win,how:f.how,t:f.t};
      if(endlessHudEl)window.RPG_DUEL.renderPanel(endlessHudEl,duelRt.view(),{tutorial:rankedTutorialActive,score:getActiveScore()}); // show the full bar
      duelLane?.frame(t,duelRt.view());duelHpBar(duelRt.view());
      endlessFinish(rankedTutorialActive?'tutorial':f.win?'duel-win':'duel-time');return true;
    }
    return false;
  }
  // v148.27: the Level panel takes the boss's place on the right (no boss in Ranked endless).
  function renderEndlessHud(t){
    if(currentMode!=='shared'){endlessHudEl?.remove();endlessHudEl=null;document.body.classList.remove('endless-run');return;}
    if(!endlessHudEl||!endlessHudEl.isConnected){
      endlessHudEl=document.createElement('div');endlessHudEl.className='endless-hud';endlessHudEl.setAttribute('aria-live','off');
      if(duelRt){document.getElementById('battlefield')?.appendChild(endlessHudEl);document.body.classList.add('endless-run');} // v148.74 the opponent's panel mirrors your squad panel
      else endlessHudEl.innerHTML='<span class="eh-tag">'+(rankedCalibActive?'SPEED CHECK · DOESN\'T COUNT':rankedTutorialActive?'TUTORIAL · DOESN\'T COUNT':'RANKED · ENDLESS')+'</span><span class="eh-score"><small>SCORE</small><b>0</b><em class="eh-risk" hidden></em></span><span class="eh-lv">LEVEL <b>1</b></span><span class="eh-time">0:00</span><span class="eh-bar"><i></i></span><span class="eh-next">NEXT LEVEL IN 30s</span>';
      if(!duelRt){(document.querySelector('.bossInner')||wordLane)?.appendChild(endlessHudEl);endlessHudText='';endlessScoreShown=-1;setEndlessScore(getActiveScore());
      document.body.classList.add('endless-run');}
    }
    if(duelRt){window.RPG_DUEL.renderPanel(endlessHudEl,duelFx.view||duelRt.view(),{tutorial:rankedTutorialActive,score:getActiveScore()});return;}
    const E=window.RPG_ENDLESS,L=endlessLevelSec(),into=E?t%L:0,next=E?L-into:0;
    const risk=passiveRiskMultiplier(),riskEl=endlessHudEl.querySelector('.eh-risk');
    if(riskEl){const rt=risk>1?`RISK BONUS ×${risk.toFixed(2)}`:risk<1?`SLOWED ×${risk.toFixed(2)}`:'';if(riskEl.textContent!==rt){riskEl.textContent=rt;riskEl.hidden=!rt;riskEl.classList.toggle('is-low',risk<1);}}
    const text=`${endlessLevel}|${endlessClock(t)}|${Math.ceil(next)}`;
    if(text!==endlessHudText){
      endlessHudText=text;
      endlessHudEl.querySelector('.eh-lv b').textContent=String(endlessLevel);
      endlessHudEl.querySelector('.eh-time').textContent=endlessClock(t);
      endlessHudEl.querySelector('.eh-next').textContent=`NEXT LEVEL IN ${Math.ceil(next)}s`;
      endlessHudEl.querySelector('.eh-bar i').style.width=`${E?Math.min(100,into/L*100):0}%`;
    }
  }
  // v148.47: the score sits big in the Level panel (the small Score / Best line is hidden in Ranked).
  let endlessScoreShown=-1;
  function setEndlessScore(v){
    if(!endlessHudEl)return;v=Math.max(0,Math.floor(Number(v)||0));if(v===endlessScoreShown)return;
    const el=endlessHudEl.querySelector('.eh-score b');if(!el)return;
    const up=endlessScoreShown>=0&&v>endlessScoreShown;endlessScoreShown=v;el.textContent=v.toLocaleString('en-US');
    if(up){el.classList.remove('is-up');void el.offsetWidth;el.classList.add('is-up');}
  }
  // Called each playing frame in All Grades. Returns true when the run just ended.
  function endlessFrame(t){
    const E=window.RPG_ENDLESS;if(!E)return false;
    const lv=endlessLevelAt(t);
    if(lv>endlessLevel){
      endlessLevel=lv;endlessLevelReached=Math.max(endlessLevelReached,lv);
      if(E.healPerLevel>0&&s2Healable())playerHp=Math.min(playerMaxHp,playerHp+E.healPerLevel);
      pushMsg(`LEVEL ${lv}! FASTER WORDS${E.healPerLevel>0?` · +${E.healPerLevel} HP`:''}`,true);
      updateUI();
    }
    if(duelStep(t))return true;
    if(calibFrame(t))return true;
    renderEndlessHud(t);
    if(Math.floor(t)!==endlessSavedSec){endlessSavedSec=Math.floor(t);rankedPendingSave();if(currentMode!=='shared')return true;} // v148.30 survives a closed tab
    if(E.capSec>0&&t>=E.capSec&&!window.__adventureChallengeClearing){endlessFinish('cap');return true;}
    if(rankedTutorialActive){
      const step=TUTORIAL_STEPS[tutorialStep];
      if(step&&t>=step.at&&!tutorialHolding){tutorialStep++;tutorialHold(step);return false;}
      if(!duelRt&&t>=TUTORIAL_SEC&&!window.__adventureChallengeClearing){endlessFinish('tutorial');return true;} // no duel module: the old 15-second practice
    }
    return false;
  }
  function rankedConfirmEnd(){
    const msg='Leave this duel now? It counts as a LOSS.';
    return window.RPG_RANKED?.confirm?window.RPG_RANKED.confirm(msg,{title:'END_DUEL.exe',yes:'LEAVE DUEL',no:'KEEP FIGHTING'}):Promise.resolve(window.confirm(msg));
  }
  function endlessQuitCounts(){return currentMode==='shared'&&['playing','paused'].includes(gameState)&&!runLocalOnly&&!!rankedRun&&!rankedRun.submitted&&stageElapsedSec()>=10;}
  function endlessFinish(reason){
    // The bell wins a tie with a knockout, a quit or the final ghost tick.
    window.RPG_SCHOOL?.refresh?.();
    if(currentMode!=='shared'||window.__adventureChallengeClearing)return;
    window.__adventureChallengeClearing=true;
    endlessEndReason=reason;endlessEndAt=stageElapsedSec();endlessLevelReached=Math.max(endlessLevelReached,endlessLevel);
    if(duelRt&&!duelResult)duelResult={won:false,how:reason,t:endlessEndAt}; // knocked out or left: a loss
    rankedPendingSave();
    if(currentMode!=='shared')return; // The save rechecks school time.
    pauseStageClock();
    setInputsEnabled(false);
    onVictory();
  }

  // v148.71 what the Ranked result window shows about the duel
  function duelView(){
    if(!duelInfo)return null;
    const g=duelInfo.ghost,st=duelRt?.stats||{};
    return {won:!!duelResult?.won,how:endlessEndReason,position:g?.position??null,bot:!!g?.bot,ops:g?.ops||[],
      sent:Math.round(st.sent||0),blocked:Math.round(st.blocked||0),attacks:Math.round(st.attacks||0),marksHit:st.marksHit||0,marksMissed:st.marksMissed||0,
      fill:Math.round((duelRt?.view?.().fill||0)*100)};
  }
  function onVictory(){
    battleClose(currentMode!=='shared'||duelResult?.won?'W':endlessEndReason==='quit'?'Q':'L'); // v223
    emberFinish();
  if(window.RPG_V66_DISCONNECTED||!navigator.onLine||!ADVENTURE_CONTEXT.online)setLocalOnlyRun(true);
  if(runLocalOnly){try{window.RPG_LOCAL_PRACTICE?.record({mode:currentMode,score:getActiveScore()});}catch(_){}}
  cleanupContinueListeners();
  gameState = "victory";
  // v158.1 VICTORY plays first: rewards (Guild Coins, Battle Pass points, permits) wait ~2.5 s before ITEMS ACQUIRED
  // shows on top of it; pressing MENU earlier lets them show straight away.
  const releaseVictoryRewards=currentMode==='normal'?(window.RPG_ACQUIRE?.hold?.()||(()=>{})):(()=>{});
  setTimeout(releaseVictoryRewards,2500);
  if(currentMode!=='shared')globalThis.RPG_SFX?.fanfare?.(); // v148.43
  setInputsEnabled(false);
  hideBossBubble();
  showStage5Timer(false);

  // Coin payment requires a successfully submitted, non-cheat, online ranked run.
  // Each rank token is redeemable for Guild Coins only once in Firestore.
  const guildEligible=!runLocalOnly&&['normal'].includes(currentMode);
  const guildMode=currentMode,guildMint=mintRun?.difficulty,guildCorrect=guildCorrectThisRun,guildMisses=mistakes;
  const guildSync=guildEligible ? (async()=>{
    const ranked=await submitRankedCompletion();
    if(!ranked?.ok || window.RPG_V66_DISCONNECTED)return {awarded:0,error:ranked?.quota?'NOT SAVED · CLASS DAILY LIMIT REACHED':'RUN NOT VERIFIED'};
    // v169 Guild Coins and Battle Pass points (v148.16) are asked for together: they share one save
    const coins=Promise.resolve().then(()=>window.RPG_GUILD.claim({mode:guildMode,runToken:ranked.token,mint:guildMint,correct:guildCorrect,incorrect:guildMisses}));
    void Promise.resolve().then(()=>window.RPG_PASS?.afterRun?.({mode:guildMode,runToken:ranked.token,correct:guildCorrect,incorrect:guildMisses})).catch(e=>console.warn('Battle Pass claim:',e));
    try{return await coins;}
    catch(e){console.warn('Guild Coin claim:',e);return {awarded:0,error:'COINS NOT SAVED'};}
  })() : (async()=>{
    const ranked=await submitRankedCompletion();
    // v148.16: All Grades Challenge clears also earn Battle Pass points.
    if(ranked?.ok&&ranked.mode==='shared'&&!runLocalOnly&&!window.RPG_V66_DISCONNECTED)void window.RPG_PASS?.afterRun?.({mode:'shared',runToken:ranked.token,correct:guildCorrect,incorrect:guildMisses});
    return ranked;
  })();

  // Keep first-clear unlocks, but never change victory navigation based on them.
  const firstNormalClear = currentMode === "normal" && !normalCleared;

  // If Normal mode was cleared, unlock Challenge permanently
  if(currentMode === "normal" && !normalCleared && !runLocalOnly){
    normalCleared = true;
    saveNormalCleared();
    try{ unlockAchievement("normal_clear"); }catch(_){/* ignore */}
    pushMsg("CHALLENGE UNLOCKED", true);
    try{ requestCloudCheckpointSave("normal-mode-clear"); }catch(_){/* ignore */}
  }

  const victoryBgmFile = AUDIO.victoryBgm;
  setBgm(victoryBgmFile, true);

  const clearedCount = STAGES.length;
  const unlocked = firstNormalClear ? " · CHALLENGE UNLOCKED" : "";
  let desc = runLocalOnly?`${clearedCount} STAGES CLEARED · UNRANKED · NOT SAVED`:`${clearedCount} STAGES CLEARED${unlocked}`;
  let title = "VICTORY!";
  if(currentMode==='shared'){ // v148.26 Endless → v148.71 ghost duel
    const g=duelInfo?.ghost,won=!!duelResult?.won;
    title = duelInfo ? (won?"GHOST KO!":"DEFEAT") : endlessEndReason==='cap' ? "TIME CAP!" : "RUN OVER";
    desc = duelInfo ? `VS ${window.RPG_DUEL.opponentLabel(g).toUpperCase()} · ${endlessClock(endlessEndAt)}${endlessEndReason==='duel-time'?' · TIME UP':endlessEndReason==='quit'?' · LEFT':''}${runLocalOnly?' · UNRANKED · NOT SAVED':''}`
      : `LEVEL ${endlessLevelReached} · ${endlessClock(endlessEndAt)}${runLocalOnly?' · UNRANKED · NOT SAVED':''}`;
    if(duelInfo&&duelRt){duelInfo.recording=duelRt.recording();const v=duelRt.view(),D=window.RPG_DUEL; // v148.79 matchmaking learns your pattern (pace, accuracy, how close it was)
      if(D?.rememberDuel)D.rememberDuel(ADVENTURE_CONTEXT.card_code,duelInfo.recording,{won,how:duelResult?.how==='ko'?'ko':endlessEndReason,t:endlessEndAt,hp:duelHpFrac(),down:v.down,fill:v.fill,bot:!!g?.bot,tutorial:!!duelInfo.tutorial,meter:duelMeter?.result?.()});
      else D?.rememberPace?.(ADVENTURE_CONTEXT.card_code,duelInfo.recording);}
  }

  showOverlay(true);
  setOverlayText(title, desc, "");
  // The old instruction pointed to a Reset control underneath this modal.
  // Place the real action inside the modal so it works on Chromebooks and touchscreens.
  overlay.style.cursor = "default";
  overlayChoices.classList.add("show");
  overlayChoices.innerHTML = `${guildEligible?'<div class="guild-result" id="guildResult" role="status">SAVING GUILD COINS…</div>':''}<button type="button" class="choiceBtn victory-continue" ${guildEligible?'disabled':''}>MENU</button>`;
  const menuButton=overlayChoices.querySelector('.victory-continue');
  menuButton?.addEventListener('click',async event=>{event.stopPropagation();if(mintRecall())await mintReview();releaseVictoryRewards();if(gameState==='victory')resetGame(false);});
  if(guildEligible)void Promise.resolve(guildSync).then(data=>{
    if(gameState!=='victory')return;
    const msg=overlayChoices.querySelector('#guildResult');
    if(msg)msg.textContent=data?.awarded?`+${data.awarded} GUILD COINS · ${data.coins} TOTAL${data.mintUnlocked?' · SUPER HARD UNLOCKED':''}`:data?.duplicate?`ALREADY CLAIMED · ${data.coins} TOTAL`:(data?.error||'COINS NOT SAVED');
  }).catch(e=>{const msg=overlayChoices.querySelector('#guildResult');if(msg)msg.textContent='COINS NOT SAVED';console.warn(e)}).finally(()=>{if(menuButton)menuButton.disabled=false;});
  pushMsg("🏆 VICTORY!");
  // v148.25 Ranked result window (All Grades Challenge), then back to the Ranked screen.
  if(currentMode==='shared'&&window.RPG_RANKED?.result){
    if(rankedTutorialActive){ // v148.44: practice result, nothing saved; the tutorial counts as done
      markRankedTutorialDone();
      window.RPG_RANKED.result(Promise.resolve(null),{tutorial:true,score:getActiveScore(),level:endlessLevelReached,time:endlessClock(endlessEndAt),reason:endlessEndReason,duel:duelView(),
        onDone:()=>{rankedTutorialActive=false;if(gameState==='victory')resetGame(false);}});
    }else window.RPG_RANKED.result(Promise.resolve(guildSync).then(r=>r?.quota?r:(r?.ranked||null)),{score:getActiveScore(),level:endlessLevelReached,time:endlessClock(endlessEndAt),reason:endlessEndReason,duel:duelView(),onDone:()=>{if(gameState==='victory')resetGame(false);}});
  }
}

  async function cheatSkipToStage5(){
    if(currentMode !== "normal" || STAGES.length < 5){
      pushMsg("CHEAT: Normal Mode のみ対応", true);
      return;
    }
    if(stageIndex === 4){
      pushMsg("CHEAT: すでにStage 5です", true);
      return;
    }

    pushMsg("CHEAT: Stage 5へスキップ！", true);

    resetField();
    hideBossBubble();
    showStage5Timer(false);
    showOverlay(false);

    playerHp = clamp(playerHp, 1, playerMaxHp);
    updateUI();

    stageIndex = 4;
    await startStage(4);
  }

  // v209 a word typed in a region's panel (Black Ledger, Resonance): a normal hit on the boss (none while a meeting shields it).
  function hardHit(entry,mult){
    guildCorrectThisRun++;addScore(calcMinimumWordScore({answer:entry.answer,prompt:entry.prompt,state:'landed',y:0}));addXp(1);
    if(!(mult>0)){updateUI();return;}
    const run=window.RPG_CONQUEST?.run;let dmg=baseHitDamage*mult;
    if(run)dmg=window.RPG_CONQUEST.manualDamage(entry.answer,baseHitDamage*mult,0,window.RPG_CONQUEST.stats(activeOperatorId,operatorPassive?.getMaxHpBonus?.()||0)).amount;
    damageBoss(dmg);
    if(gameState!=='playing')window.RPG_HARD?.reset(); // the last hit closed the stage: no panel over the clear screen
  }
  // v212 a word on the field broken by Resonance: it leaves with one normal hit, and counts as cleared for nobody.
  function hardShatter(w){
    if(gameState!=='playing'||!wordsOnField.includes(w))return;
    const run=window.RPG_CONQUEST?.run;removeWord(w.id);
    damageBoss(run?window.RPG_CONQUEST.manualDamage(w.answer,baseHitDamage,0,window.RPG_CONQUEST.stats(activeOperatorId,operatorPassive?.getMaxHpBonus?.()||0)).amount:baseHitDamage);
    if(gameState!=='playing')window.RPG_HARD?.reset();
  }
  // v213 the pack: words torn off the field (no hit, no score), and one bite worth a share of the boss's full HP.
  function hardRemove(w){if(gameState==='playing'&&wordsOnField.includes(w)){globalThis.RPG_FX?.autoClear?.(w.el,'aveline');removeWord(w.id);}}
  function hardStrike(part){if(gameState!=='playing')return;damageBoss(Math.max(.1,Math.round(bossMaxHp*part*10)/10));if(gameState!=='playing')window.RPG_HARD?.reset();}
  // Runs before the simulation; true = the battlefield is stopped (Ledger, meeting, Resonance or curtain).
  function hardEvent(dt){
    const B=window.RPG_HARD;if(!B?.active())return false;
    const op=operatorPassive?.debug?.()||{},t=stageElapsedSec();
    const stopped=B.event(dt,{field:wordLane,vocabulary:operatorStageWordEntries(),typing:!!answerInput.value,typed:answerInput.value,hit:hardHit,shatter:hardShatter,
      // Timed operator hunts finish first: their words could not be typed behind the panel.
      blocked:!!op.lupaActive||(!!op.houndPhase&&op.houndPhase!=='none')||t<storySquadGraceUntil,quiet:heartNeutral()||s2Silenced(t),
      stop:()=>{if(stagePauseStartMs==null)pauseStageClock();},go:()=>{resumeStageClock();spawnAccMs=0;},
      clearInput:()=>{answerInput.value='';answerInput.focus();},notify:text=>pushMsg(text,true),damage:damagePlayer});
    return stopped;
  }

  function submitAnswer(){
    if(gameState !== "playing") return;
    // A blackout never penalizes a word the player could not see.
    if(window.RPG_CH1_SPECIAL?.isFullyClosed()){answerInput.value="";return;}
    const raw = answerInput.value.trim();
    answerInput.value = "";
    // v148.30: an empty Enter (e.g. pressing Enter twice) is ignored: no miss, no damage.
    if(!raw){answerInput.focus();return;}
    // v209 the Black Ledger / a Commission meeting is open: answers go to its words only.
    if(window.RPG_HARD?.busy()){window.RPG_HARD.submit(raw,{hit:hardHit});answerInput.focus();return;}

    const rawLower = raw.toLowerCase();
    if(DEV_CHEATS_ENABLED && rawLower === DEBUG_MODE_CODE){
      debugMode = true;
      saveDebugMode(true);
      pushMsg("🛠 DEBUG MODE ON", true);
      showDebugStagePicker();
      return;
    }

    // Cheat: wipe all saved memory (unlock + hi-scores + debug flags)
    if(DEV_CHEATS_ENABLED && rawLower === CHEAT_MEMORY_WIPE){
      wipeGameMemory();
      pushMsg("🧹 MEMORY WIPED (bossTyping_*)", true);

      // Return to the *very first launch* intro screen (LOAD → START).
      // NOTE: This must be a top-level helper (not inside resetGame), so cheats can call it from anywhere.
      goToFirstLaunchScreen("🧹 セーブデータを削除しました (MEMORY WIPED)");
      return;
    }

    // Cheat: +100,000 coins
    if(DEV_CHEATS_ENABLED && rawLower === CHEAT_MONEY){
      try{ addCoins(CHEAT_MONEY_AMOUNT); }catch(_){/* ignore */}
      try{ pushMsg(`💰 +${fmtCoins(CHEAT_MONEY_AMOUNT)} coins!`, true); }catch(_){/* ignore */}
      try{ renderProfileHeader(); }catch(_){/* ignore */}
      return;
    }

    if(DEV_CHEATS_ENABLED && raw === CHEAT_SKIP_STAGE5){
      cheatSkipToStage5();
      return;
    }

    const ok = findMatchAndClear(raw);
    // v148.81 duel typing speed: Enter ends the word (waiting = more words were already there)
    if(ok&&rankedCalibActive)calibClears.push(stageElapsedSec());
    if(duelMeter&&(duelRt||rankedCalibActive)&&currentMode==='shared')duelMeter.submit(ok,raw.length,performance.now(),wordsOnField.length>0);
    // v209 almost right for a hidden word: one more letter, no HP lost, no streak broken.
    const almost=ok?null:window.RPG_HARD?.nearMiss(raw,wordsOnField);
    if(almost){pushMsg(almost);answerInput.focus();return;}
    if(!ok){
      if(mintRecall()){
        const targets=wordsOnField.filter(w=>!w.foxfireHidden&&!w.ex2Hacked);
        if(targets.length===1)mintMiss(targets[0]);
        else for(const w of targets)if(normalizeAnswer(raw).length>=2&&normalizeAnswer(w.answer).startsWith(normalizeAnswer(raw)))mintMiss(w);
      }
      mechanicEvent('onMistake',null,{input:raw});
      mistakes++;
      if(duelRt&&currentMode==='shared')duelRt.miss(stageElapsedSec()); // v148.71 breaks your send streak
      pushMsg(`MISS: ${raw || "(blank)"}`);
      if(!s2Mistake()&&(s2ProxyIn()||!operatorOnMistake()))damagePlayer(storyIncomingDamage("missDamage",1), "input miss"); // v192 Encore / Proxy
      updateUI();
    }

    answerInput.focus();
  }

  // Throttle the main loop while in menus/paused states to reduce CPU/GPU usage.
  const IDLE_TICK_MS = 120; // ~8fps
  let tickCatchUp=false;

  // Only one source may advance the simulation. A queued frame survives tab hiding,
  // so explicitly hand it off to the background timer and back on visibility changes.
  let tickFrame=null,tickTimer=null;
  function cancelScheduledTick(){
    if(tickFrame!==null){cancelAnimationFrame(tickFrame);tickFrame=null;}
    if(tickTimer!==null){clearTimeout(tickTimer);tickTimer=null;}
  }
  // v220 one bad frame must not end the battle: note it, leave it out and go on with the next one.
  let badFrames=0;
  function safeTick(ts){
    try{tick(ts);badFrames=0;}
    catch(e){
      tickCatchUp=false;simNowMs=0;
      if(++badFrames<=3)console.error('Battle frame skipped',e);
      if(badFrames===180)pushMsg('This battle has a problem. Press MODE SELECT to leave.',true);
      scheduleTick(gameState!=='playing');
    }
  }
  function runFrame(ts){tickFrame=null;safeTick(ts);}
  function queueFrame(){tickTimer=null;tickFrame=requestAnimationFrame(runFrame);}
  function backgroundTick(){tickTimer=null;safeTick(performance.now());}
  function scheduleTick(idle){
    if(tickCatchUp||tickTimer!==null||tickFrame!==null)return;
    if(document.hidden&&currentMode==='shared'&&['playing','squad-deploy'].includes(gameState)){
      tickTimer=setTimeout(backgroundTick,250);
    }else if(idle)tickTimer=setTimeout(queueFrame,IDLE_TICK_MS);
    else queueFrame();
  }

  // v148.30 Ranked: a long gap (hidden tab, slow device) is replayed in 100 ms steps instead of
  // being dropped, so the run carries on exactly as if the tab had stayed open.
  const RANKED_STEP_MS=100,RANKED_MAX_CATCHUP_MS=180000;
  function tick(ts){
    if(currentMode==='shared'&&gameState==='playing'&&lastTs&&ts-lastTs>200){
      const until=ts,start=lastTs,stop=Math.min(until,start+RANKED_MAX_CATCHUP_MS)-RANKED_STEP_MS;
      tickCatchUp=true;
      try{for(let at=start+RANKED_STEP_MS;at<=stop&&gameState==='playing'&&currentMode==='shared';at+=RANKED_STEP_MS){simNowMs=at;tickCore(at);}}
      finally{tickCatchUp=false;simNowMs=0;}
    }
    tickCore(ts);
  }
  function tickCore(ts){
    if(document.hidden&&!(currentMode==='shared'&&['playing','squad-deploy'].includes(gameState))){lastTs=0;scheduleTick(true);return;}
    let dt = 0;
    if(lastTs){
      const rawDt = (ts - lastTs) / 1000;
      const MAX_DT = 0.2;
      dt = Math.min(rawDt, MAX_DT);
      const lost = rawDt - dt;
      if(lost > 0 && gameState === "playing" && stagePlayStartMs && stagePauseStartMs == null){
        // Keep stage timers in sync with simulation when frames hitch.
        stagePausedTotalMs += lost * 1000;
      }
    }
    lastTs = ts;
    if(battle&&gameState==='playing')battle.sec+=dt; // v223
    if(gameState==='playing'&&hardEvent(dt)){updateUIThrottled();scheduleTick(false);return;} // v209
    
if(gameState === "continuePrompt"){
      updateContinueCountdownText();
      updateUIThrottled();
      scheduleTick(true);
      return;
    }

if(gameState === "paused"){
  // Freeze simulation & mechanics while paused.
  scheduleTick(true);
  return;
}

    if(gameState === "playing"){
      const stage = STAGES[stageIndex];
      const elapsed = stageElapsedSec();
      if(rankedRun && rankedRun.mode === currentMode && Math.floor(elapsed)!==rankedRun.lastAuditSec){
        rankedRun.lastAuditSec=Math.floor(elapsed);auditRankedStage();
      }
      // The original Challenge ended with the BGM; the combined game has no bundled songs.
      // A 120-second survival clear replaces the BGM-end trigger.
      if(currentMode === "shared" && endlessFrame(elapsed)){ scheduleTick(true); return; }
      if(currentMode === "challenge" && elapsed >= 120 && !window.__adventureChallengeClearing){
        window.__adventureChallengeClearing = true;
        gameState = "stageClearing";
        setInputsEnabled(false);
        (async()=>{ if(await showStageClearScreen(stage)) onVictory(); })();
        scheduleTick(true);
        return;
      }
      // Sleepy runs on the pause-aware stage clock. Delirium changes text once at full closure.
      // Regular words and overflow impacts continue; Panic hazards freeze in complete darkness.
      // Only fresh normal spawns wait until the eyes start opening.
      // v148.19 Heart's Omertà: while it lasts every stage / enemy mechanic is held and skipped.
      const heartNeutralNow=heartFrame(elapsed,dt);
      const chapterBlackout=!heartNeutralNow&&!!window.RPG_CH1_SPECIAL?.frame(elapsed,{
        words:wordsOnField,lane:wordLane,vocabulary:currentMode==='story'?operatorStageWordEntries():[],
        normalize:normalizeAnswer,onClosed:()=>{answerInput.value='';},onRelabel:fitAnswerToRight
      });
      setSleepyBgmGain(window.RPG_CH1_SPECIAL?.bgmGain?.() ?? 1);
      const battleDt=dt; // Regular battle time continues during Sleepy darkness.
      const riftMotion=window.RPG_CH1_SPECIAL?.motionMultiplier?.()??1;
      const panicMotion=window.RPG_CH1_SPECIAL?.motionMultiplier?.(true)??1;
      const spawnDt=chapterBlackout?0:dt; // Do not spawn new, unseen words during the blackout.
      const readableHeight=laneHeight();
      if(readableHeight!==lastBattleLaneHeight||restackDirty){lastBattleLaneHeight=readableHeight;restackLanded();restackDirty=false;}
      const isReadable=w=>window.RPG_WORD_READABLE(w,readableHeight);
      operatorPassive?.protectDeadlines?.(dt,{words:wordsOnField,isReadable,blackout:chapterBlackout,blackoutSeconds:window.RPG_CH1_SPECIAL?.blackoutSeconds?.()??(chapterBlackout?dt:0)});
      operatorPassive?.tick(elapsed);
      syncChainCleaveHex(elapsed);
      operatorPassive?.syncAdrenaline?.(wordsOnField,playerHp);
      const fletcherPhase=operatorPassive?.getAdrenalinePhase?.(elapsed)||'off';
      if(fletcherPhase!==lastFletcherPhase){
        spawnAccMs=0; // never burst pending words after switching phases
        if(lastFletcherPhase==='last-stand'&&fletcherPhase==='overdrive')pushMsg('FLETCHER · OVERDRIVE (+25% FALL / +20% SPAWNS)',true);
        lastFletcherPhase=fletcherPhase;
      }
      renderFletcherStatus(elapsed);
      // Low-cost arena status indication, cleared when the timed freeze expires.
      wordLane?.classList?.toggle('operator-frozen-domain',!!operatorPassive?.isFieldFrozen(elapsed));
      wordLane?.classList?.toggle('operator-sovereign-guard',operatorPassive?.rule?.id==='cassian'&&!!operatorPassive?.isInvulnerable(elapsed));
      // v148.67: from ranked level 15 an overflow no longer stops new words; the stack keeps growing
      // (extra rows queue above the top edge and slide into view as words are cleared).
      const overflowSpawnPaused = (overflow && !(currentMode==='shared' && !rankedTutorialActive && endlessLevelNow() >= OVERFLOW_SPAWN_LAST_RANKED_LEVEL+1)) || (ts < overflowSpawnGraceUntilMs);
      const operatorPause = operatorSpawnPaused(elapsed) || s2SpawnPaused(elapsed);
      const vesperDebug=window.RPG_VESPER?.active()?operatorPassive?.debug?.():null;
      const vesperEvent=heartNeutralNow?false:window.RPG_VESPER?.frame(elapsed,{words:wordsOnField,field:wordLane,height:readableHeight,lupaActive:!!vesperDebug?.lupaActive,lupaTargets:vesperDebug?.lupaTargets||[],paused:elapsed<storySquadGraceUntil||!!operatorPassive?.isFieldFrozen(elapsed)||!!operatorPassive?.isDangerHold?.(elapsed),grace:elapsed<storySquadGraceUntil,hold:!!operatorPassive?.isFieldFrozen(elapsed)||!!operatorPassive?.isDangerHold?.(elapsed),spawn:spawnOneWord,damage:damagePlayer,notify:text=>pushMsg(text,true)})??false;
      if(gameState!=='playing'){scheduleTick(true);return;}
      if(window.RPG_VESPER?.takeLupa()&&operatorPassive?.rule?.id==='lupa')operatorStartLupa();
      const valcrestEvent=heartNeutralNow?false:window.RPG_VALCREST?.frame(elapsed,{words:wordsOnField,height:laneHeight(),fallSpeed:(window.RPG_BALANCE?.get('fallSpeedPxPerSec',stage.fallSpeedPxPerSec)??stage.fallSpeedPxPerSec)*(operatorPassive?.getFallMultiplier(elapsed)||1),paused:overflowSpawnPaused||operatorPause||chapterBlackout||!!operatorPassive?.isFieldFrozen(elapsed)||!!operatorPassive?.isDangerHold?.(elapsed),lupaActive:!!operatorPassive?.debug?.().lupaActive,spawn:spawnOneWord,notify:text=>pushMsg(text,true),field:wordLane})??false;
      if(!heartNeutralNow)window.RPG_HARD?.frame(elapsed,{words:wordsOnField,field:wordLane,vocabulary:currentMode==='story'?operatorStageWordEntries():[],height:laneHeight(),scale:laneK,boss:bossMaxHp>0?bossHp/bossMaxHp:1,recall:mintRecall(),paused:overflowSpawnPaused||operatorPause||chapterBlackout||elapsed<storySquadGraceUntil,spawn:o=>{const w=spawnOneWord(o);spawnAccMs=0;return w;},damage:damagePlayer,remove:hardRemove,strike:hardStrike});if(gameState!=='playing'){scheduleTick(true);return;} // v209 (the next ordinary word waits: it would cover the pair)
      const duelFrame=!!window.RPG_VALCREST?.dueling();
      if(!overflowSpawnPaused && !operatorPause && !valcrestEvent && !vesperEvent){
        spawnAccMs += spawnDt * 1000;
      }else{
        spawnAccMs = 0;
      }
      let spawnMs = currentMode === 'shared' ? (window.RPG_ENDLESS?.spawnMs(endlessLevelNow()) ?? stage.spawnEveryMs) : (window.RPG_BALANCE?.get('spawnEveryMs',stage.spawnEveryMs) ?? stage.spawnEveryMs);
      // v148.71 duel: your words come at the ghost's own typing pace (fair at every skill level).
      if(currentMode==='shared'&&rankedCalibActive)spawnMs=calibSpawnMs(elapsed);
      if(currentMode==='shared'&&duelRt)spawnMs=Math.round(duelRt.spawnMs(elapsed)/(duelFx.rushUntil>elapsed?(duelFx.rushMult||1.1):1));
      if(stageIndex === 4){
        spawnMs = stage5CurrentSpawnMs(elapsed);
      }

      if(currentMode === "challenge"){
        spawnMs = Math.max(220, Math.round(spawnMs / challengeRampMultiplier(elapsed)));
      }
      // Spawn frequency: Last Stand -90% => 10x interval; Overdrive +20% => /1.2 interval.
      // Apply after stage mechanics so both phases scale the actual stage pace.
      spawnMs = Math.max(80, Math.round(spawnMs * (operatorPassive?.getSpawnIntervalMultiplier?.(elapsed)||1) * s2SpawnMult(elapsed) / mintRate() / (window.RPG_HARD?.spawnMult()||1)));
        let loops = 0;
        if(!overflowSpawnPaused && !operatorPause && !chapterBlackout && !valcrestEvent && !vesperEvent){
          while(spawnAccMs >= spawnMs && loops < 6){
            spawnWord();
            spawnAccMs -= spawnMs;
            loops++;
          }
        }

      // Resolve deferred operator charges once the restricted event is over.
      if(!operatorEventRestricted()){
        if(operatorPendingLupa&&operatorPassive?.rule?.id==='lupa')operatorStartLupa();
        if(operatorPendingHound&&operatorPassive?.rule?.id==='hound'){
          if(operatorPassive.debug().houndPhase==='chain'&&!operatorPassive.debug().houndPreyId)applyOperatorFieldEffect({type:'hound-force-spawn'});
          else operatorPendingHound=false;
        }
        if(operatorPendingCrossbow&&operatorPassive?.rule?.id==='crossbow'){
          const entry=operatorPendingCrossbow;operatorPendingCrossbow=null;
          const spawned=spawnOneWord({prompt:entry.prompt,answer:entry.answer,forceOperatorSpawn:true});
          if(spawned)operatorPassive.markCrossbowWord(spawned);
        }
      }
      // Operator effects advance after new spawns. Hidden Foxfire words cannot
      // be typed/moved until their turn, and Hound can force a chain target.
      const frameLaneHeight=laneHeight();
      if(laneHeightCache<0)laneResized(); // first frame after a resize: refresh the pixel scale
      const fieldEffect=operatorPassive?.updateField(wordsOnField,elapsed,{hp:playerHp,laneHeight:frameLaneHeight,isReadable,restricted:operatorEventRestricted()});
      // Lupa's focus/6-second countdown must advance with the live stage clock.
      // Do this AFTER updateField so a timeout removes the marks immediately.
      operatorRefreshLupaVisuals(elapsed);
      heartField(elapsed,frameLaneHeight);renderHeartStatus(elapsed);
      s2Tick(elapsed,dt);if(gameState!=='playing'){scheduleTick(true);return;} // v192
      if(fieldEffect?.type==='auto-eliminate'){
        const autoDamage=operatorAutoEliminate(fieldEffect.wordId,true);
        if(autoDamage>0)damageBoss(autoDamage);
        if(gameState!=='playing'){scheduleTick(true);return;}
      }else{
        applyOperatorFieldEffect(fieldEffect);
        if(fieldEffect?.type==='lupa-timeout'&&fieldEffect.selfDamage>0){
          damagePlayer(fieldEffect.selfDamage,'Moonlit Ambush timeout');
          if(gameState!=='playing'){scheduleTick(true);return;}
        }
      }

      const h = frameLaneHeight;
      let fallSpeed = (stageIndex === 4)
        ? stage5CurrentFallSpeed(elapsed)
        : (currentMode === 'shared' ? (duelRt&&window.RPG_ENDLESS?.baseFall ? +(window.RPG_ENDLESS.baseFall*Math.min(window.RPG_ENDLESS.maxFallFactor||2.2,duelRt.fallMul?.(elapsed)||1)).toFixed(2) /* v148.89 duel ramp */ : (window.RPG_ENDLESS?.fallSpeed(endlessLevelNow()) ?? stage.fallSpeedPxPerSec)) : (window.RPG_BALANCE?.get('fallSpeedPxPerSec',stage.fallSpeedPxPerSec) ?? stage.fallSpeedPxPerSec));

      if(currentMode === "challenge"){
        fallSpeed *= challengeRampMultiplier(elapsed);
      }
      if(currentMode==='shared'&&duelRt&&duelFx.hasteUntil>elapsed)fallSpeed*=s2HasteMult(duelFx.hasteMult||1.3,elapsed); // v148.71 ghost Nora
      if(currentMode==='story')fallSpeed*=window.RPG_HARD?.fallMult()||1; // v209 Vendetta
      // PERF: Avoid repeated .filter() inside the per-word loop.
      const words = wordsOnField;
      // Words fall at different speeds here: a faster one waits behind a slower one instead of covering it.
      const inLine=!!(window.RPG_VALCREST?.active()||window.RPG_HARD?.active());
      if(inLine)words.sort((a,b)=>b.y-a.y);
      let valcrestCeiling=Infinity;
      let landedCount = 0;
      for(let i=0;i<words.length;i++){
        if(words[i].state === "landed") landedCount+=wordRows(words[i]);
      }

      let needsRestack = restackDirty;
      restackDirty = false;
      const challengeCometImpactIds = [];

      for(let i=0;i<words.length;i++){
        const w = words[i];
        if(w.ex2Hacked) continue;
        if(w.foxfireHidden) continue; // Hidden rewind queue is in stasis.
        if(w.state !== "falling") continue;

        let v = (Number.isFinite(w.fallSpeedOverride)
          ? w.fallSpeedOverride
          : (fallSpeed * (w.fallMult || 1) * (w.emberSpeed||1))) * (operatorPassive?.getFallMultiplier(elapsed)||1) * s2WordFall(w,elapsed) * mintFall();
        // Only Panic and Duel have the two-second readability cap. Infiltration retains its configured speed.
        if(w.chapterPanic||w.valcrestKind==='duel')v=Math.min(v,Math.max(1,h-30*wordRows(w))/2);
        const frozenByOperator=!!operatorPassive?.isWordFrozen(w,elapsed)||!!s2?.frozen?.(elapsed);
        const wordMotion=s2HasteMult(w.chapterPanic?panicMotion:riftMotion,elapsed); // v192 Freya halves Disorientation's rush
        const valcrestMotion=window.RPG_VALCREST?.motion(w,elapsed)??1;
        if(vesperEvent){setWordY(w.el,w.y);continue;}
        if(valcrestMotion===0){if(inLine&&!w.ignoreCollision)valcrestCeiling=Math.min(valcrestCeiling,w.y);setWordY(w.el,w.y);continue;}
        if(frozenByOperator||wordMotion===0){if(inLine&&!w.ignoreCollision)valcrestCeiling=Math.min(valcrestCeiling,w.y);setWordY(w.el,w.y);continue;}
        if(!frozenByOperator&&wordMotion!==0)w.y += v * battleDt * wordMotion;
        if(inLine&&!w.ignoreCollision){w.y=Math.min(w.y,valcrestCeiling-30*wordRows(w));valcrestCeiling=w.y;}
        // Word-specific Shield Advance holds also suspend custom movement hooks.
        if(!frozenByOperator&&wordMotion!==0&&!operatorPassive?.isFieldFrozen(elapsed))mechanicEvent('onTick',w,{dt:battleDt*wordMotion});

        const baseCount = Number.isFinite(w.spawnBaseCount) ? w.spawnBaseCount : landedCount;
        const gIdx = (w.groupIndex || 0);
        const ignoreCollide = !!w.ignoreCollision;
        const targetY = ignoreCollide ? (h - 30*wordRows(w)) : (h - 30 * (baseCount + gIdx + wordRows(w)));

        // Use the existing collision plane, including grouped words. No layout reads.
        if(s2SpiteLines)try{window.RPG_S2_WORDS?.track(w,targetY>0?w.y/targetY:1,s2SpiteLines);}catch(_){}
        if(w.challengeComet){
          challengeUpdateCometGlow(w, (w.y || 0) / Math.max(1, h - 30));
        }

        if(w.y >= targetY){
          w.y = targetY;
          mintMiss(w);
          if(w.valcrestKind==='duel'){const hit=w.valcrestMiss||1;globalThis.RPG_FX?.impact?.(w.el,'duel');removeWord(w.id);damagePlayer(hit,'Duel');if(gameState!=='playing'){scheduleTick(true);return;}i--;continue;}
          // Panic is a falling hazard, never a stacked word. Exactly one hit at the floor.
          if(w.chapterPanic){
            const panicDamage=window.RPG_CH1_SPECIAL?.panicDamage()||1;
            globalThis.RPG_FX?.impact?.(w.el,'panic');
            removeWord(w.id);
            damagePlayer(panicDamage,'Panic word');
            if(gameState!=='playing'){scheduleTick(true);return;}
            i--;continue;
          }

          if(w.challengeComet){
            challengeUpdateCometGlow(w, 1);
            challengeCometImpactIds.push(w.id);
            setWordY(w.el, w.y);
            continue;
          }

          w.state = "landed";
          window.RPG_CH1_SPECIAL?.clearRepression?.(w);
          window.RPG_VESPER?.land(w,elapsed,fraction=>{if(bossHp>0){bossHp=Math.min(bossMaxHp,window.RPG_CONQUEST?.q?.(bossHp+bossMaxHp*fraction)??(bossHp+bossMaxHp*fraction));updateUI();}});
          // Bottom insertion must win the tie against an existing lowest row.
          if(w.vesperBottom){w.y=h;delete w.vesperBottom;}
          if(inLine&&!w.ignoreCollision)valcrestCeiling=w.y;
          w.el.classList.add("landed");
          mechanicEvent('onLand',w);
          // v209 a hidden word reached the stack: it hurts, then shows its spelling.
          const secretHit=window.RPG_HARD?.land(w)||0;
          if(secretHit>0){setWordY(w.el,w.y);restackDirty=true;damagePlayer(secretHit/10,'Hidden word');if(gameState!=='playing'){scheduleTick(true);return;}}
          if(shootingStarActive() && w.ex1Highlighted){
            ex1ArmPermafrost(w);
          }

          landedCount+=wordRows(w);
          needsRestack = true;
        }

        setWordY(w.el, w.y);
      }

      if(challengeCometImpactIds.length){
        for(const id of challengeCometImpactIds){
          const w = wordsOnField.find(x => x && x.id === id);
          if(w) challengeHandleCometLanding(w);
          if(gameState!=='playing'){scheduleTick(true);return;}
        }
      }

      stage5UpdateFrost();
      ex1UpdatePermafrost();
      if(gameState!=='playing'){scheduleTick(true);return;}

      if(needsRestack) restackLanded();

      const wasOverflowing = overflow;
      overflow = wordsOnField.reduce((count,w)=>count+(w.state==='landed'?wordRows(w):0),0) >= Math.floor(h / 30);
      wordLane?.classList?.toggle('operator-overflow-readable',overflow);
      if(overflow){
        overflowSpawnGraceUntilMs = 0;
        if(!vesperEvent&&!duelFrame&&!window.RPG_VALCREST?.dueling())overflowAcc += battleDt;
        if(operatorPassive?.isDangerHold?.(elapsed))overflowAcc=0; // Kurone's DANGER pause: no overflow damage
        if(!vesperEvent&&!duelFrame&&!window.RPG_VALCREST?.dueling()&&overflowAcc >= 1){
          const ticks = Math.floor(overflowAcc);
          overflowAcc -= ticks;
          damagePlayer(ticks*storyIncomingDamage("overflowDamage",1), "overflow");
        }
      }else{
        // v148.66: from ranked level 10 the short "breather" after clearing an overflow is gone —
        // spawning carries straight on (students were farming the pause to stretch runs).
        if(wasOverflowing && !(currentMode==='shared' && !rankedTutorialActive && endlessLevelNow() >= OVERFLOW_GRACE_LAST_RANKED_LEVEL+1)){
          overflowSpawnGraceUntilMs = ts + OVERFLOW_SPAWN_RESUME_GRACE_MS;
          spawnAccMs = 0;
        }
        overflowAcc = 0;
      }

      handleStage5PhaseTriggers();
      updateStage5Timer();
      updateUIThrottled();
    } else {
      updateStage5Timer();
      updateStage4Timer();
      updateUIThrottled();
    }

    scheduleTick(gameState!=='playing');
  }

  startCmd && startCmd.addEventListener("click", () => {
    if(["playing","countdown","dialogue","stageclear","continuePrompt","modeselect"].includes(gameState)) return;
    try{ tryPlayBgmFromGesture(); }catch(_){/* ignore */}
    showModeSelectScreen();

  });

pauseCmd && pauseCmd.addEventListener("click", (e) => {
  // A click is a real user gesture: make resuming audio reliable on Safari/iPad.
  try{ tryPlayBgmFromGesture(); }catch(_){/* ignore */}
  togglePause(true);
});

// Global Pause hotkey (ESC): pause/resume.
window.addEventListener("keydown", (e) => {
  if(e.key !== "Escape") return;
  if(gameState === "playing"){
    e.preventDefault();
    pauseGame();
  }else if(gameState === "paused"){
    e.preventDefault();
    resumeGame(true);
  }
});

  resetCmd && resetCmd.addEventListener("click", () => {
    resetGame(false);
  });
runCmd.addEventListener("click", () => {
    // v148.54: the 15-second Ranked tutorial cannot be skipped by leaving (it would count as done).
    if(rankedTutorialActive&&['playing','tutorial-hold','squad-deploy'].includes(gameState)){pushMsg('Finish the tutorial duel first!',true);return;}
    // v148.26 Endless: leaving a ranked run ends it with the current score (no dodging a loss).
    // v148.30: no pause in Ranked, so Mode Select ends the run right away with the score so far.
    // v148.72 duel: ask first (a mis-tap would be a loss); the duel keeps running behind the question.
    if(endlessQuitCounts()){ void rankedConfirmEnd().then(ok=>{if(ok&&endlessQuitCounts())endlessFinish('quit');}); return; }
    if(currentMode==='shared'&&['playing','squad-deploy'].includes(gameState)){ resetGame(false); return; } // under 10 s: not counted
    if(gameState === 'playing' && !window.RPG_TUTORIAL_GUIDE?.active?.() && !window.confirm('Leave this run and return to Mode Select?')) return;
    if(currentMode==='practice')emberFinish();
    resetGame(false);
  });

  answerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    submitAnswer();
  });

  bgmVol.addEventListener("input", () => {
    const v = Number(bgmVol.value) / 100;
    isMuted = false;
    try{ bgm.muted = false; }catch(_){/* ignore */}
    bgmMuteBtn.textContent = "MUTE";
    setBgmVolume(v);
    // Slider movement is a user gesture on most browsers: retry play.
    tryPlayBgm();
  });
  bgmMuteBtn.addEventListener("click", toggleMute);

  document.documentElement.style.setProperty("--wordH", String(30));
  initSfxPool();
  setBgmVolume(0.35);
  function bootGame(){
    try{ renderProfileHeader(); }catch(_){/* ignore */}
    resetGame();
    if(window.RPG_RESUME_MODE_SELECT === true && (Number(window.ADVENTURE_PLAYER?.tutorial?.version)!==0 || Number(window.ADVENTURE_PLAYER?.tutorial?.step||1)>=4)){
      window.RPG_RESUME_MODE_SELECT = false;
      showModeSelectScreen();
    }else{
      showIntroStartScreen();
    }
  }

  // ---- Adventure Editor stage test (adventure.html?sim=1 inside the editor) -------------------
  // Plays one stage with the editor's unsaved values. Nothing is saved: the page runs offline
  // as a throwaway player, results only go back to the editor panel.
  if(window.RPG_SIM_MODE){
    const post=msg=>{try{window.parent.postMessage({source:'rpg-sim',...msg},location.origin);}catch(_){}};
    let simStage=null,lastState='',startedAt=0;
    const report=outcome=>{post({type:'end',outcome,stageId:simStage?.id||'',damage:Math.round(damageTakenThisStage*10),seconds:Math.round(stageElapsedSec()),mistakes,correct:guildCorrectThisRun,bossHpLeft:Math.round(bossHp*10),bossHpMax:Math.round(bossMaxHp*10),playerHp:Math.round(playerHp*10)});};
    // After a result the game would open the territory map: show a calm idle screen instead.
    const idle=()=>{try{stopBgm();}catch(_){}resetGame(false);try{showOverlay(false);}catch(_){}post({type:'idle'});};
    if(window.RPG_STORY){window.RPG_STORY.openMap=idle;window.RPG_STORY.openStageSelect=idle;}
    setInterval(()=>{
      // Skip the "Ready for battle?" line so a test starts straight away.
      if(simStage&&gameState==='dialogue')window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));
      if(!simStage||gameState===lastState)return;lastState=gameState;
      if(gameState==='playing'&&!startedAt){startedAt=Date.now();post({type:'started',stageId:simStage.id});}
      if(['stageclear','stageClearing','victory'].includes(gameState))report('clear');
      if(['continuePrompt','gameover'].includes(gameState))report('defeat');
    },150);
    setInterval(()=>{if(simStage&&gameState==='playing')post({type:'live',seconds:Math.round(stageElapsedSec()),damage:Math.round(damageTakenThisStage*10),bossHpLeft:Math.round(bossHp*10),bossHpMax:Math.round(bossMaxHp*10),words:wordsOnField.length,mistakes});},500);
    window.RPG_SIM={
      // Runs the stage exactly like Adventure does: as a one-stage territory operation with a
      // 3-operator squad, Adventure HP/ATK/DEF, Adventure damage rules and the Adventure HUD.
      launch(stage,squad,chapter){
        try{stopDefeatUI();}catch(_){}
        try{stopBgm();}catch(_){}
        try{window.RPG_STORY?.cancelConquestOverlay?.();}catch(_){}
        resetGame(false);
        storySquad.ids=[];window.RPG_CONQUEST?.abort?.();
        const ids=[...new Set((Array.isArray(squad)?squad:[]).filter(id=>/^[a-z][a-z0-9_]{0,39}$/.test(id)))];
        for(const id of ['alden','livia','kade','mc'])if(ids.length<3&&!ids.includes(id))ids.push(id);
        window.RPG_SIM_SQUAD=ids.slice(0,3);
        simStage={...stage,intro:[],outro:[],type:'battle-only'};lastState='';startedAt=0;
        try{hideIntroStartScreen();}catch(_){}
        if(chapter&&window.RPG_CONQUEST?.begin){
          const op={...chapter,stages:[simStage],conquest:{...(chapter.conquest||{}),visibility:'enabled',enabled:true}};
          return launchStoryStage(op);
        }
        return launchStoryStage(simStage);
      },
      stop(){simStage=null;try{stopDefeatUI();}catch(_){}idle();}
      ,field(){const h=laneHeight();return {h,words:wordsOnField.map(w=>({a:w.answer,s:w.state,y:Math.round(w.y),k:w.vesperKind||'',ex:!!w.vesperExecution,r:window.RPG_WORD_READABLE(w,h),c:String(w.el?.className||'').replace(/\bword\b/,'').trim().slice(0,80)}))};}
      ,state(){const e=stageElapsedSec();return {gameState,bossHp,bossMaxHp,playerHp,elapsed:e,words:wordsOnField.length,run:!!window.RPG_CONQUEST?.run,
        op:operatorPassive?.rule?.id||'',acts:operatorPassive?.debug?.()?.activations||0,squadIndex:storySquad?.index,knockedOut:[...(storySquad?.knockedOut||[])],
        spawnPaused:!!operatorPassive?.isSpawnPaused?.(e),fieldFrozen:!!operatorPassive?.isFieldFrozen?.(e),dangerHold:!!operatorPassive?.isDangerHold?.(e),
        valcrestBusy:!!window.RPG_VALCREST?.busy?.(),vesperExec:!!window.RPG_VESPER?.executing?.(),inputDisabled:!!document.getElementById('answerInput')?.disabled,
        badWords:wordsOnField.filter(w=>!Number.isFinite(w.y)||w.y>LANE_LOGICAL+60||(!w.el||!w.el.isConnected)).length,
        frozenWords:wordsOnField.filter(w=>w.state==='falling'&&(operatorPassive?.isWordFrozen?.(w,e))).length};}
    };
  }
  window.RPG_SCHOOL?.bind({
    changed:()=>window.RPG_RANKED?.schoolChanged?.(),
    running:()=>Boolean(startingBattle||IN_RUN_STATES.has(gameState)),
    ranked:()=>currentMode==='shared'&&Boolean(startingBattle||IN_RUN_STATES.has(gameState)),
    hold(){finishBackgroundStage();saveBeforeLock();}, // v225
    protectRanked(){
      if(currentMode==='shared'&&rankedRun?.run_token&&!rankedRun.submitted)rankedPendingClear(rankedRun.run_token);
    },
    cancelRanked(){
      if(currentMode!=='shared'||rankedTutorialActive||rankedCalibActive)return false;
      return this.cancelBattle();
    },
    cancelBattle(){
      saveBeforeLock(); // v225
      if(!startingBattle&&!IN_RUN_STATES.has(gameState))return false;
      battleClose('S'); // v223 stopped by the school lock
      // No quit, knockout, reward or result submission. The matching recovery
      // record was removed by protectRanked before Mode Select can flush it.
      if(rankedRun&&!rankedRun.submitted){
        rankedRun.invalid=true;
        rankedRun.schoolCancelled=true;
        window.RPG_V66?.cancelSchoolDuel?.(rankedRun.run_token);
      }
      rankedRun=null;duelPending=null;
      startingBattle?.loading?.end(true);
      window.__adventureChallengeClearing=true;
      if(currentMode==='shared')window.RPG_RANKED?.schoolExit?.();
      resetGame(false);
      return true;
    },
    restore(){lastTs=0;backgroundStage=null;if(currentMode==='shared'&&gameState==='playing')rankedPendingSave();}
  });
  window.addEventListener?.('ember-evolved',()=>{
    document.querySelector('.operator-hero-name')?.closest('.operator-showcase')?.emRefresh?.();
    if(gameState==='modeselect')renderProfileHeader();
  });
  void window.RPG_EMBER?.flush();
  window.RPG_MAIL_HOME=()=>gameState==='modeselect'&&!startingBattle&&!rankedSelectOpen&&!normalSelectOpen&&!practiceSelectOpen&&!document.body.classList.contains('story-squad-picker-open')&&modeSelectVisible();
  bootGame();
  window.RPG_ADVENTURE_READY=true;
  if(window.RPG_SIM_MODE){try{window.parent.postMessage({source:'rpg-sim',type:'ready'},location.origin);}catch(_){}}

  scheduleTick(false);
})();