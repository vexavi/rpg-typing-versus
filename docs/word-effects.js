/* Typing Adventure v157. A presentation-only layer for the word lane. */
(function () {
  'use strict';
  // Each emblem uses a 24-unit grid. Only the accent path moves.
  const symbols = {
    emberBlade:['M7 14 16 4 22 2 20 8 10 17ZM4 11l9 9M8 16l-5 5','M11 13l7-7M2 18l4 4M5 2v6M2 5h6'],
    emberCut:['M2 6l6 6-6 6M22 6l-6 6 6 6','M15 2 9 22'],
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
    'operator-ember-ready':['SLASH','emberBlade','#ffdf77','ember-ready'],
    'operator-ember-short':['CUT','emberCut','#ffaf98','ember-cut'],
    'operator-ember-slow':['CUT ½','emberCut','#b6f9ff','ember-slow'],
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

  // The two 144 x 28 half-bars meet under the badge. Each motif has a solid
  // silhouette, a steady contour, and a moving highlight. No text is drawn here.
  const patterns = {
    emberBlade:['#ffcb41','arc',
      'M0 5 106 14 0 16ZM30 21 141 12 38 25Z',
      'M1 7 92 14 0 16M27 22 139 12 57 22',
      'M0 15 109 14M25 22 137 12M89 9l3 9M86 15l10-3'],
    emberCut:['#ff5c4a','claw',
      'M0 2H18L31 14 18 26H0L12 14ZM34 2H46L60 14 46 26H34L48 14Z',
      'M3 1 17 14 3 27M19 1 33 14 19 27M39 1 53 14 39 27M52 14H144',
      'M8 2 22 14 8 26M35 2 49 14 35 26M63 21 129 10'],
    venom:['#8fee21','bubbles',
      'M0 9Q13 26 28 17T53 17Q68 26 79 21T104 21Q126 29 144 21V28H0Z M10 6a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M64 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
      'M0 9Q13 26 28 17T53 17Q68 26 79 21T104 21Q126 29 144 21 M26 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M84 14a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
      'M14 21a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M38 9h1M49 16h1M61 25a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M78 8h1M102 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0M123 22h1'],
    armor:['#59bbff','lock',
      'M0 0H34L26 9H12L6 19V28H0ZM38 0H70L62 9H30ZM74 0H104L96 9H66ZM108 0H138L130 9H100ZM12 28L20 19H52L44 28ZM48 28L56 19H88L80 28ZM84 28L92 19H124L116 28Z',
      'M0 11H26L35 1M30 11H62L70 1M66 11H96L105 1M100 11H130L138 1M10 27L19 17H53M46 27L55 17H89M82 27L91 17H125',
      'M6 3H26M40 3H61M76 3H95M110 3H130M21 22H41M57 22H77M93 22H113'],
    pact:['#ff326b','beat',
      'M0 14H25L30 8L35 24L43 2L49 18L55 14H81L87 9L91 24L99 2L105 18L112 14H144V28H0Z',
      'M0 14H25L30 8L35 24L43 2L49 18L55 14H81L87 9L91 24L99 2L105 18L112 14H144',
      'M0 14H25L30 8L35 24L43 2L49 18L55 14H81L87 9L91 24L99 2L105 18L112 14H144'],
    panic:['#ff2847','alarm',
      'M-6 28 9 0H23L8 28ZM19 28 34 0H48L33 28ZM44 28 59 0H73L58 28ZM69 28 84 0H98L83 28ZM94 28 109 0H123L108 28ZM119 28 134 0H148L133 28Z',
      'M2 2H142M2 26H142M9 26 22 2M34 26 47 2M59 26 72 2M84 26 97 2M109 26 122 2',
      'M0 2H16M25 2H41M50 2H66M75 2H91M100 2H116M125 2H141M13 26H21M38 26H46M63 26H71M88 26H96M113 26H121'],
    death:['#ff2041','closing',
      'M0 0H120L108 5H20L36 14L20 23H108L120 28H0L22 14ZM52 0H96L75 14L96 28H52L73 14Z',
      'M3 1 25 14 3 27M25 1 47 14 25 27M52 1 74 14 52 27M96 1 74 14 96 27M101 1 123 14 101 27',
      'M4 2 23 14 4 26M28 2 47 14 28 26M55 2 74 14 55 26M100 2 119 14 100 26'],
    lock:['#a3bacf','lock',
      'M0 0H144V6H0ZM0 22H144V28H0ZM3 0H11V28H3ZM34 0H41V28H34ZM65 0H72V28H65ZM96 0H103V28H96ZM127 0H134V28H127Z',
      'M0 6H144M0 22H144M11 6V22M41 6V22M72 6V22M103 6V22M134 6V22',
      'M6 3H8M37 3H39M68 3H70M99 3H101M130 3H132M6 25H8M37 25H39M68 25H70M99 25H101M130 25H132'],
    tower:['#729dcf','lock',
      'M0 0H144V10H126V4H112V10H94V4H80V10H62V4H48V10H30V4H16V10H0ZM0 28V18H16V24H30V18H48V24H62V18H80V24H94V18H112V24H126V18H144V28Z',
      'M1 11H17V5H29V11H49V5H61V11H81V5H93V11H113V5H125V11H143M1 17H17V23H29V17H49V23H61V17H81V23H93V17H113V23H125V17H143',
      'M4 3H13M34 3H44M66 3H76M98 3H108M130 3H140M4 25H13M34 25H44M66 25H76M98 25H108M130 25H140'],
    flag:['#f3bb51','step',
      'M3 0H25V23L14 15L3 23ZM32 0H54V23L43 15L32 23ZM61 0H83V23L72 15L61 23ZM90 0H112V23L101 15L90 23ZM119 0H141V23L130 15L119 23Z',
      'M3 25 14 18 25 25M32 25 43 18 54 25M61 25 72 18 83 25M90 25 101 18 112 25M119 25 130 18 141 25',
      'M14 4V12M10 8H18M43 4V12M39 8H47M72 4V12M68 8H76M101 4V12M97 8H105M130 4V12M126 8H134'],
    flank:['#459bff','closing',
      'M0 0H15L32 14L15 28H0L17 14ZM35 0H50L67 14L50 28H35L52 14ZM70 0H85L102 14L85 28H70L87 14ZM105 0H120L137 14L120 28H105L122 14Z',
      'M16 1 33 14 16 27M51 1 68 14 51 27M86 1 103 14 86 27M121 1 138 14 121 27',
      'M1 2 16 14 1 26M36 2 51 14 36 26M71 2 86 14 71 26M106 2 121 14 106 26'],
    duel:['#ffbf23','cross',
      'M0 0H30L117 28H92ZM0 28H30L117 0H92ZM110 14L125 4L140 14L125 24Z',
      'M1 1 100 27M1 27 100 1M32 1 117 27M32 27 117 1M107 14 125 2 143 14 125 26Z',
      'M14 2 102 26M14 26 102 2M120 14 125 10 130 14 125 18Z'],
    dive:['#cf5bff','drop',
      'M0 0 17 11 34 0V11L17 22 0 11ZM36 0 53 11 70 0V11L53 22 36 11ZM72 0 89 11 106 0V11L89 22 72 11ZM108 0 125 11 142 0V11L125 22 108 11Z',
      'M0 15 17 26 34 15M36 15 53 26 70 15M72 15 89 26 106 15M108 15 125 26 142 15',
      'M2 4 17 14 32 4M38 4 53 14 68 4M74 4 89 14 104 4M110 4 125 14 140 4'],
    mist:['#9960ef','mist',
      'M0 12Q28-7 62 11T128 7L144 2V28H0ZM0 4Q42 28 74 9T144 9V0H0Z',
      'M0 8Q30 35 62 14T123 13L144 17M0 20Q30-7 65 10T129 9L144 11',
      'M0 22Q18 24 38 11T83 13M60 16Q89 33 122 12T158 4'],
    drift:['#768cff','wind',
      'M0 3Q48 1 95 16T144 14Q114 32 66 14Q31 6 0 15ZM0 20Q34 9 68 20T144 19V28H0Z',
      'M0 7Q39 0 85 17T142 6M0 18Q22 9 54 19T122 24M38 2Q62 3 100 12',
      'M1 7Q20 3 34 6M60 13Q92 19 105 22M13 16Q33 13 58 22M97 7Q112 14 127 10'],
    wolf:['#ee173f','claw',
      'M5 31Q30 1 61-4Q31 11 24 31ZM43 31Q64 0 99-4Q75 8 63 31ZM82 31Q104 0 137-4Q108 12 104 31Z',
      'M4 28Q30 2 55 0M42 28Q70 1 95 0M81 28Q107 1 133 0M24 28 33 14M64 28 72 16M105 28 112 16',
      'M18 26Q30 8 49 2M56 26Q68 8 87 2M96 26Q108 8 127 2'],
    moon:['#ffc565','moon',
      'M2 0Q-7 21 27 28H62Q16 22 27 0ZM50 0Q32 23 82 28H105Q56 22 67 0ZM96 0Q80 23 129 28H144Q102 20 110 0Z',
      'M29 0Q19 20 61 26M69 0Q61 21 105 26M112 0Q106 19 143 26',
      'M23 1Q8 25 54 26M64 1Q48 25 94 26M107 1Q91 25 137 26'],
    bolt:['#ffcf0e','arc',
      'M0 8 37 17 31 7 74 16 64 1 112 14 106 5 144 17 109 12 120 22 74 11 86 27 39 14 44 24Z',
      'M0 11 38 19 35 10 80 21 70 6 115 18 108 8 143 17M29 17 18 21 25 27M77 20 56 24 59 27M90 11 99 5 94 0',
      'M0 10 40 20 35 10 80 21 70 6 115 18 108 8 143 17'],
    chain:['#b363ff','runes',
      'M4 14 22 0 40 14 22 28ZM44 14 62 0 80 14 62 28ZM84 14 102 0 120 14 102 28ZM124 14 142 0 160 14 142 28Z',
      'M0 14 22 1 44 14 22 27ZM40 14 62 1 84 14 62 27ZM80 14 102 1 124 14 102 27ZM120 14 142 1 164 14 142 27Z',
      'M15 8 22 19 29 8M22 4V24M55 8 62 19 69 8M62 4V24M95 8 102 19 109 8M102 4V24M135 8 142 19'],
    cut:['#ff449a','claw',
      'M0 21 100 1 59 13 144 8 28 28 75 15ZM0 7 39 3 0 13Z',
      'M0 21 100 1 59 13 144 8 28 28M0 7 39 3',
      'M6 23 83 6M62 15 132 10M1 11 23 6'],
    flame:['#ff681d','fire',
      'M0 25Q8 15 7 6Q19 11 16 19C34 13 26 6 36 0Q34 13 44 12L42 22Q51 22 53 8Q67 12 64 20Q76 16 80 0Q94 9 89 19Q101 16 105 5Q114 11 111 21Q124 19 130 3Q141 12 144 19V28H0Z',
      'M4 27 10 16 16 25Q28 23 34 7Q43 18 38 25Q51 28 56 15L64 25Q78 21 81 7Q89 18 85 24Q99 23 104 13L113 26Q125 26 131 11L140 26',
      'M10 26 12 22M27 23 33 17M55 23 57 20M71 26 80 17M103 25 105 21M127 23 131 19M21 10l1-2M66 8l2-4M118 15l1-3'],
    rewind:['#ff9535','rewind',
      'M1 14 22 0V28ZM24 14 45 0V28ZM53 14 74 0V28ZM76 14 97 0V28ZM105 14 126 0V28ZM128 14 149 0V28Z',
      'M23 2 3 14 23 26M46 2 26 14 46 26M75 2 55 14 75 26M98 2 78 14 98 26M127 2 107 14 127 26',
      'M18 4 4 14 18 24M41 4 27 14 41 24M70 4 56 14 70 24M93 4 79 14 93 24M122 4 108 14 122 24'],
    crown:['#e5aa55','gilt',
      'M0 27V5L16 16L24 3L32 16L48 5V27ZM50 27V5L66 16L74 3L82 16L98 5V27ZM100 27V5L116 16L124 3L132 16L148 5V27Z',
      'M0 7 16 18 24 4 32 18 48 7M50 7 66 18 74 4 82 18 98 7M100 7 116 18 124 4 132 18 148 7M0 23H144',
      'M7 26H41M57 26H91M107 26H141M24 1V5M74 1V5M124 1V5'],
    ice:['#44dfff','frost',
      'M0 0H144L116 6 111 21 104 4 83 13 80 3 64 6 58 19 55 6 37 12 29 3 13 23 9 4ZM0 28 28 17 31 24 43 12 45 23 68 21 77 7 80 23 95 14 105 24 122 18 128 23 140 9 144 28Z',
      'M0 3 8 7 13 23 17 5 29 3 37 12 40 3 58 19 64 3 80 3 83 13 104 4 111 21 116 6 144 1M12 25 28 17 31 24 43 12 45 23 68 21 77 7 80 23 95 14 105 24 122 18',
      'M11 5 13 18M36 24 42 16M58 11 62 4M72 22 76 13M108 5 111 18M135 22 140 13'],
    live:['#ff428c','beat',
      'M3 9H9V19H3ZM15 5H21V23H15ZM27 2H33V26H27ZM39 9H45V19H39ZM51 4H57V24H51ZM63 9H69V19H63ZM75 1H81V27H75ZM87 7H93V21H87ZM99 4H105V24H99ZM111 8H117V20H111ZM123 6H129V22H123ZM135 1H141V27H135Z',
      'M5 9V19M17 5V23M29 2V26M41 9V19M53 4V24M65 9V19M77 1V27M89 7V21M101 4V24M113 8V20M125 6V22M137 1V27',
      'M6 11V17M18 7V21M30 4V24M42 11V17M54 6V22M66 11V17M78 3V25M90 9V19M102 6V22M114 10V18M126 8V20M138 3V25'],
    aim:['#ff9026','focus',
      'M0 0H27V6H6V22H27V28H0ZM94 0H112V28H94V22H106V6H94ZM69 14 81 8V20Z',
      'M54 1a13 13 0 1 0 .1 0M54 7a7 7 0 1 0 .1 0M9 14H46M62 14H134M54 0V9M54 19V28',
      'M20 3H32V9M20 25H32V19M88 3H76V9M88 25H76V19M51 14H57'],
    shade:['#b27bfd','mist',
      'M0 28V16Q10-11 22 12T45 12T68 12T91 12T114 12T137 12L144 20V28Z',
      'M0 18Q10-9 22 14T45 14T68 14T91 14T114 14T137 14L144 22',
      'M9 12V16M15 12V16M55 12V16M61 12V16M101 12V16M107 12V16'],
    comet:['#48c8ff','wind',
      'M0 1 79 13 122 11 49 5 105 2ZM0 28 82 13 144 16 83 18 135 25 71 20Z M103 14a8 8 0 1 0 16 0a8 8 0 1 0-16 0',
      'M0 4 97 13M13 25 95 16M32 13 94 14M101 14a10 10 0 1 0 20 0a10 10 0 1 0-20 0',
      'M29 8 111 14 54 17M5 22 64 17M109 14h5'],
    sun:['#ffae1a','heat',
      'M0 2 58 11 31 0 70 9 78 0 82 9 126 0 95 11 144 8 108 15 144 24 91 18 120 28 82 20 75 28 69 20 30 28 57 18 0 26 49 14Z',
      'M76 4a10 10 0 1 0 .1 0M40 14H59M93 14H127M46 2 61 9M88 8 108 2M46 26 61 19M88 20 108 26',
      'M76 7a7 7 0 1 0 .1 0M73 14h6M76 11v6'],
    star:['#ffe353','heat',
      'M0 15 23 11 30 0 37 11 67 15 38 18 30 28 23 18ZM68 10 79 8 83 1 87 8 98 10 87 12 83 20 79 12ZM91 18 109 15 116 4 121 15 144 18 121 21 116 28 109 21Z',
      'M2 15H57M30 2V26M71 10H96M83 4V16M97 18H132M116 6V26',
      'M21 15H39M30 9V21M79 10H87M83 7V13M109 18H123M116 14V22']
  };

  // Operators and stages that share a small icon still get different bars.
  const variants = {
    'operator-ember-slow':['#59dcff',...patterns.emberCut.slice(1)],
    'operator-hound-prey':['#ee254c','focus',
      'M3 3 42 9 66 21 33 17 12 11ZM72 21 98 9 141 3 129 11 107 17ZM29 0 56 4 64 14ZM108 0 83 4 75 14Z',
      'M8 5 39 10 62 20 30 15ZM78 20 101 10 134 5 110 15ZM22 19 53 27M85 27 119 19',
      'M27 9 46 15 38 11ZM112 9 94 15 101 11Z'],
    'nitrate-full':['#ffae00','arc',
      'M0 0H144V4H0ZM0 24H144V28H0ZM11 22L21 6H39L29 22ZM38 22L48 6H66L56 22ZM65 22L75 6H93L83 22ZM93 15L112 7L109 16L144 8L103 22L107 12Z',
      'M11 22L21 6H39L29 22ZM38 22L48 6H66L56 22ZM65 22L75 6H93L83 22ZM3 2H141M3 26H141',
      'M9 16L37 10L32 18L65 9L61 20L95 11L90 17L111 9L107 19L144 9'],
    'return':['#f8af68','rewind',
      'M0 0H144V5H0ZM0 23H144V28H0ZM40 2 21 14 40 26H25L6 14L25 2ZM88 2 69 14 88 26H73L54 14L73 2ZM136 2 117 14 136 26H121L102 14L121 2Z',
      'M0 2H144M0 26H144M27 2 8 14 27 26M75 2 56 14 75 26M123 2 104 14 123 26',
      'M41 5 27 14 41 23M89 5 75 14 89 23M137 5 123 14 137 23'],
    'operator-shadow-hold':['#b968ff','lock',
      'M0 0H25L125 28H100ZM0 28H25L125 0H100Z',
      'M0 0 102 28M24 0 126 28M0 28 102 0M24 28 126 0',
      'M9 3 26 8M36 10 53 15M64 18 80 22M93 25 102 27M9 25 26 20M36 18 53 13M64 10 80 6M93 3 102 1'],
    'operator-shield-hold':['#ffbe34','frost',
      'M0 0 18 8 36 0V13L18 27 0 13ZM37 0 55 8 73 0V13L55 27 37 13ZM74 0 92 8 110 0V13L92 27 74 13ZM111 0 129 8 147 0V13L129 27 111 13Z',
      'M0 13 18 27 36 13M37 13 55 27 73 13M74 13 92 27 110 13M111 13 129 27 147 13M18 8V26M55 8V26M92 8V26M129 8V26',
      'M1 3 18 11 35 3M38 3 55 11 72 3M75 3 92 11 109 3M112 3 129 11 146 3'],
    'vesper-execution-target':['#ff2679','focus',
      'M1 14Q40-12 94 14Q40 40 1 14ZM95 14 124 1 111 14 124 27Z',
      'M1 14Q40-12 94 14Q40 40 1 14ZM47 3a11 11 0 1 0 .1 0M97 14 120 3M97 14 120 25M102 14H144',
      'M47 6 50 14 47 22 44 14ZM13 14H31M63 14H85'],
    'operator-crossbow-adrenaline':['#ff6836','wind',
      'M0 2H137L78 8H0ZM0 10H144L98 17H0ZM0 20H110L54 27H0Z',
      'M0 2H136M0 12H143M0 25H88M72 28 99 0M88 28 115 0',
      'M2 4H40M24 14H86M12 22H48M78 4H99M102 14H129'],
    'rift-freeze':['#a586ff','lock',
      'M8 3H19V25H8ZM24 3H35V25H24ZM56 3H67V25H56ZM72 3H83V25H72ZM104 3H115V25H104ZM120 3H131V25H120Z',
      'M2 1H41M2 27H41M50 1H89M50 27H89M98 1H137M98 27H137',
      'M11 5V22M27 5V22M59 5V22M75 5V22M107 5V22M123 5V22'],
    'rift-rush':['#ff7941','drop',
      'M0 0 20 20 40 0H53L20 28 0 11ZM47 0 77 20 107 0H120L77 28 34 0ZM114 0 137 18 144 10V22L137 28 101 0Z',
      'M1 6 20 24 46 2M42 1 77 24 112 1M110 2 137 24 144 18',
      'M11 5 20 14 29 5M63 4 77 13 91 4M126 4 137 13 144 7'],
    'duel-mark':['#ff745e','focus',
      'M0 0 30 14 0 28ZM27 0 57 14 27 28ZM117 0 87 14 117 28ZM144 0 114 14 144 28Z',
      'M2 0 32 14 2 28M29 0 59 14 29 28M115 0 85 14 115 28M142 0 112 14 142 28M72 0V28',
      'M72 4 82 14 72 24 62 14Z']
  };

  function visual(mark){
    const spec=variants[mark[5]]||patterns[mark[1]];
    return {spec,hue:mark[3]==='toxic'?'#adff08':spec[0]};
  }
  function drawBand(rack,edge,mark){
    const {spec,hue}=visual(mark);
    const line=span(rack,'wf-line wf-'+edge);
    line.dataset.action=mark[3];
    line.dataset.shape=mark[1];
    line.dataset.flow=spec[1];
    line.setAttribute('aria-hidden','true');
    const svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 144 28');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('focusable','false');
    for(const d of spec.slice(2)){
      const p=document.createElementNS(NS,'path');
      p.setAttribute('d',d);
      svg.appendChild(p);
    }
    line.appendChild(svg);
    return {line,hue};
  }

  const fields=['operator-nitrate-ready','operator-frozen-domain','rift-freeze','rift-rush','kurone-trending','operator-nitrate-banked','operator-conquest-units'];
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
      s.push([...mark,time,k]);
    }
    for(const k of skillKeys)if(has(k)){
      let mark=skills[k],time='';
      if(k==='operator-hound-prey'){
        if(has('operator-hound-chain'))mark=['HUNT','wolf','#ff8186','hunt'];
        time=clockValue(word.getAttribute('data-hunt-time'));
      }
      if(k==='operator-nitrate-wrath'){
        if(field[5])mark=['SHIELD FULL','armor','#ffe55b','clamp'];
        else if(field[0])mark=[field[6]?'WRATH +70':'WRATH +7','bolt','#ff9959','surge'];
      }
      if(k==='operator-crossbow-bullseye' && field[6])mark=['BULLSEYE +10',...mark.slice(1)];
      const key=has('operator-hound-chain')&&k==='operator-hound-prey'?'hunt':
        mark[3]==='surge'?'nitrate-full':k==='operator-heart-returned'?'return':k;
      p.push([...mark,time,key]);
    }
    if(!has('landed') && !has('operator-foxfire-hidden')){
      if(field[1])p.push(['FROST','ice','#a3ebff','ice','']);
      if(field[2])s.push(['STASIS','ice','#c8b1ff','ice','','rift-freeze']);
      else if(field[3])s.push(['RUSH','dive','#ffa46a','dive','','rift-rush']);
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
    chip.style.setProperty('--signal',visual(list[0]).hue);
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
  // v158.2 a Japanese prompt that is too long for its space gets a smaller font instead of being cut with "…".
  // Only when it does not fit: a prompt that fits keeps the normal size, and the English answer never changes.
  function fitPrompt(word){
    try{
      const pr=word&&word.querySelector&&word.querySelector('.prompt');if(!pr||!pr.style)return;
      if(pr.style.removeProperty)pr.style.removeProperty('font-size');
      if((pr.textContent||'').trim().length<4)return;
      const room=Number(pr.clientWidth),need=Number(pr.scrollWidth);
      if(!(room>0&&need>room+1))return;
      const cs=typeof getComputedStyle==='function'?getComputedStyle(pr):null;
      const size=parseFloat(cs&&cs.fontSize)||18;
      pr.style.fontSize=Math.max(10,Math.floor(size*room/need*10)/10)+'px';
    }catch(_){/* measuring is optional: never break the word effects */}
  }
  if(typeof window!=='undefined')window.RPG_FIT_PROMPT=fitPrompt;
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
        for(const a of ['data-wf','data-wf-tag'])word.removeAttribute(a);
        word.style.removeProperty('--wf-left');
        word.style.removeProperty('--wf-right');
        memo.delete(word);
        fitPrompt(word); // the badges are gone: more room again
      }
      return;
    }
    // Time is deliberately outside the identity so every tenth of a second only changes text.
    const layout=[s,p].map(list=>list.map(m=>m[0]+m[1]+(m[5]||'')).join('+')).join('|');
    if(!state || state.layout!==layout || state.rack.parentNode!==word){
      const rack=document.createElement('span');
      rack.className='wf-rack';
      // Measure only the gap between the two languages. Keep the absolute
      // artwork outside the container so it still spans the entire row.
      const badges=span(rack,'wf-badges');
      const stage=plate(badges,s,'stage'), passive=plate(badges,p,'passive');
      const mix=s.length && p.length;
      if(mix)rack.classList.add('wf-pair');
      const a=s[0]||p[0], b=p[0]||s[1]||s[0];
      const left=drawBand(rack,'left',a),right=drawBand(rack,'right',b);
      word.style.setProperty('--wf-left',left.hue);
      word.style.setProperty('--wf-right',right.hue);
      state?.rack.remove();
      word.appendChild(rack);
      word.setAttribute('data-wf',mix?'pair':s.length?'stage':'passive');
      state={layout,rack,stage,passive,left:left.line,right:right.line};
      memo.set(word,state);
      fitPrompt(word); // the badges take room between the two languages
    }
    const legacy=(tag?.textContent||'').trim();
    flag(word,'data-wf-tag',!legacy || /^(?:★(?:\s*\d+(?:\.\d+)?)?|[☾☄☀️🎯👻]+)$/u.test(legacy));
    // Do not restart the motif or the original duel progress bar as time ticks.
    const urgent=m=>!!m?.[4] && parseFloat(m[4])<=2;
    flag(state.left,'data-wf-urgent',urgent(s[0]||p[0]));
    flag(state.right,'data-wf-urgent',urgent(p[0]||s[1]||s[0]));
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
        }else if(t.classList?.contains('tag')){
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
