/* v148.20 Background music for each screen. v148.21: Adventure, Normal, Practice, All Grades,
 * Battle Pass and Collection tracks added (Valcrest / Vesper battle themes are built into the engine
 * like The Rift's: story/audio/valcrest-battle.webm and vesper-battle.webm).
 * Put the music file in story/audio/ (.webm Opus is smallest; .mp3 / .m4a also work) and write
 * its path here. An empty slot keeps whatever menu music is already playing.
 *
 *   title       – title screen (starts with the first tap / key press)
 *   modeSelect  – Mode Select; the title music carries straight into it
 *   adventure   – Adventure map, Hall of Banners and stage select (Adventure battles keep
 *                 their own stage music from the Adventure Editor)
 *   normal / practice / shared – battle music for Normal Mode, Practice and All Grades
 *                 Challenge when the stage has no music of its own (empty = no battle music)
 *   battlePass / rankings – while those panels are open (empty = menu music continues)
 *   collection  – Collection page (empty = no music there)
 * Recruitment keeps its own featured-operator music (recruitment-bgm.js).
 */
window.RPG_BGM_SLOTS=Object.freeze({
 title:'story/audio/menu-theme.webm',
 modeSelect:'story/audio/menu-theme.webm',
 adventure:'story/audio/adventure-menu.webm',
 normal:'story/audio/normal-battle.webm',
 practice:'story/audio/practice-battle.webm',
 shared:'story/audio/ranked-battle.webm', // v148.46 All Grades Challenge (Ranked) battle theme
 battlePass:'story/audio/battle-pass.webm',
 rankings:'',
 ranked:'story/audio/ranked-menu.webm', // v148.46 Ranked screen; keeps playing through the tutorial visual and operator pick
 collection:'story/audio/collection-auras.webm'
});
