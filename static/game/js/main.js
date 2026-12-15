// 진입점: 화면 흐름(타이틀 → 정비소 → 런 → 특성 선택 → 결과), HUD, 메인 루프
import { LAB_FOE_SETS } from './factory_foes.js';   // [foevar] 무기방 V 키 묶음 이름
import { VX_OFF_KEY } from './voxedit.js';   // [voxedit]
const vxOffNow = () => { try { return localStorage.getItem(VX_OFF_KEY) === '1'; } catch { return false; } };
import { loadCast } from './pc_cast.js';
import { Renderer } from './gl.js';
import { Input } from './input.js';
import { Texts } from './fx.js';
import { Game, pickPerks, nextChapter, chapterLabel } from './game.js';   // [loop] 회차
import { PERKS, PERK_PICK, UPGRADES, WEAPONS, BOT, HEAT, TROPHIES, TROPHY_SLOTS, BERSERK, CAMERA, ENEMIES, MUSIC, INTRO, KIAI, WHIP_SFX, BOSS_INTRO, BONUS_ROAD, AI_CHAT, TROPHY_REWARD, OUTFITS, OUTFIT_PARTS, FUN } from './config.js';   // [whipsfx] WHIP_SFX
import { BUTCHER, HIT_ASSIST, HERO_VO } from './config.js';   // 무기방 Y 키 = 도살자 바로 격노
import { QUEEN } from './config.js';   // [queen] 무기방 R 키 = 여왕 바로 격노
import { TUT_LEVEL } from './config.js';   // [tutmain] 튜토리얼 이름
import { ENDING, NC_FUND } from './config.js';   // [ending] 엔딩·나이트클럽 발전 기금
import { SCORP_MATE } from './config.js';   // [scorpmate] 정비소에 세울 전갈 모델
import { HUD_TRAIL } from './config.js';
import { ALPHA3_ON, ALPHA3, NIGHTCLUB_CHAPTER as A3_NC, SAVE_KEYS } from './config.js';   // [alpha3] 성장 확장
import { TR_ON, tierOf, progOf, rewardText, lookName, lookOpen, funOpen, sourceOf, outfitColors, outfitBase, setOutfit, toggleFun, soonOf } from './trophy_rewards.js';   // [trophy2]
import { FAMS, mastLevel, starsOf, dexList, dexPct, famOfWeapon } from './alpha3.js';   // [alpha3]   // [uipulp] 체력바 뼈색 '방금 깎인 양'
import { PEARL_ANDROID } from './config.js';   // [pearlvanity] 펄리수 엔딩 뒤 정비소엔 거울 앞 인간형 펄리수
import { DEV_CHAPTERS, CHAPTER_CUTS, STAGE_SELECT } from './config.js';   // [chcuts] 챕터 시작 컷신
import { DEV_CHAPTERS as _DC } from './config.js';   // [devch] 개발자 챕터 선택
import { spawnRpBoss, rpbossSkipToExo } from './boss_mutant.js';   // [rpboss] 무기방 Shift+Q = 뮤턴트 두목 소환, Shift+R = 바로 2차전(외골격)
import { Hideout } from './hideout.js';
import { getModel, setHeroOutfit } from './models.js';   // [trophy2] setHeroOutfit
import { STAGE_COUNT, stageCount } from './level.js';
import { loadMeta, saveMeta, resetMeta, computeStats, upgradeCost, buyUpgrade, level, botLevel, heatMax, mergeRunStats, toggleEquip, unlocked, needMet, mateOf, unlockScorpMate, goldAxeOpen, setGoldAxeOpen, markEndingSeen, ncFundLevel, investFund, needText, a3Ending, a3NightclubClear } from './meta.js';   // [ending] markEndingSeen·나이트클럽 발전 기금   // [scorpmate] mateOf·unlockScorpMate
import { shuffle } from './math.js';
import { setupTouch, IS_MOBILE } from './touch.js';
import { setupFullscreen, toggleFull, fullLabel, FS_OK } from './fullscreen.js';   // [fullscreen] 휴대폰 전체 화면
import { Tutorial } from './tutorial.js';   // [tutorial] 첫 스테이지 튜토리얼
import { play as playSfx, sawLoop, engineLoop, isMuted, setMuted, sample as playSample, samplesOn, setSamplesOn, soundSet, setSoundSet, restorePunchy, fileSfx, recHit, recHitsOn, setRecHits, restoreRecHits, flameLoop, kiai, kiaiVoice, setKiaiVoice, restoreKiai, sawRec, bladeLoop, whip, whipOn, whipMode, setWhipMode, whipLabel, restoreWhip, labWhip, whipTest, loadAllFileSfx, heroVo, heroVoMode, setHeroVoMode } from './sfx.js';   // [herovo] 죽음 비명·GO 외침   // [whipsfx] 채찍 소리
import { gunSfx, gunOn, elecSfx, gunElecTick, cycleMode as cycleGunElec, modeLabel as gunElecLabel, auditionGun, auditionElec, labGunElec, restoreGunElec } from './gunsfx.js';   // [gunsfx][elecsfx] 총소리·전기 소리
import { playMusic, stopMusic, syncMusicMute, musicOn, setMusicOn } from './music.js';
import { playIntro } from './intro.js';
import { playEnding, preloadEnding, playCuts, preloadImgs } from './ending.js';   // [ending] 트리플 골든 드래곤 뒤 엔딩 컷신
import { scream, screamOn, setScreamOn, restoreScream, laugh, laughModes, getLaughMode, setLaughMode, laughLabel, getLaughRate, cycleLaughRate, fvoice, fvoiceOn, setFvoiceOn, restoreFvoice, fvoiceAudition } from './scream.js';   // [ncfoes] 웃음 목소리 · [fvoice] 여성 목소리

// [webpolish] 서비스 워커(sw.js): 받은 파일을 기기에 저장 → 다시 올 때 바로 뜸, 인터넷 없이도 실행
//  https 사이트(github.io)에서만 — 내 컴퓨터(localhost)는 고친 그림·소리가 바로 보이게 안 씀, 자동 테스트도 안 씀(?sw=1이면 강제로 씀), ?sw=0 = 끄고 저장본 지움
(() => { try {
  if (!('serviceWorker' in navigator)) return;
  const q = new URLSearchParams(location.search).get('sw');
  if (q === '0') { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())); self.caches?.keys().then(ks => ks.forEach(k => k.startsWith('tgd-') && caches.delete(k))); return; }
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  if (q !== '1' && (navigator.webdriver || local || location.protocol !== 'https:')) return;
  const reg = () => navigator.serviceWorker.register('sw.js').catch(() => {});
  if (document.readyState === 'complete') reg(); else addEventListener('load', reg, { once: true });
} catch { /* 지원 안 함 */ } })();
const $ = id => document.getElementById(id);
// [bootbar] 로딩 바(index.html #boot) 진행 알리기 — 무거운 준비 사이사이 한 번씩 화면을 그리게 잠깐 쉼. booted 전에는 키·전체 화면 이벤트를 받지 않음
let booted = false;
const bootStep = (v, t) => { (window.__bootLog ??= []).push([t, Math.round(performance.now())]); window.__boot?.set(v, t); return new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 60); }); };
import { PART_NAME as CARRY_NAME } from './game.js';
const screen = $('screen');
const hud = $('hud');

let renderer;
try {
  renderer = new Renderer($('view'));
  renderer.nyStudy = location.hostname === '127.0.0.1' && location.port === '8766' &&
    new URLSearchParams(location.search).get('scene') === 'nyc';
  if (renderer.pcGraphics) renderer.cast = await loadCast();
  renderer.pixelScale = renderer.software ? 3 : CAMERA.pixelScale;   // 소프트웨어 렌더러면 예전처럼 큰 픽셀로 (가볍게)
} catch (e) {
  screen.innerHTML = `<div class="panel"><h1>실행 불가</h1><p>${e.message}</p></div>`;
  throw e;
}
const input = new Input();
const touch = setupTouch($('stage'), input);
setupFullscreen(IS_MOBILE);   // [fullscreen] 첫 터치에 전체 화면 (안드로이드)
// 전체 화면이 켜지고 꺼지면 타이틀·일시정지 메뉴 글씨를 다시 그림
addEventListener('pqfullscreen', () => { if (!booted) return; if (mode === 'title') showTitle(); else if (mode === 'pause') { mode = 'run'; togglePause(); } });
const texts = new Texts($('texts'));
let meta = loadMeta();
setHeroOutfit(outfitColors(meta));   // [trophy2] 슈퍼 맥스 옷 색
let mode = 'title';
let pausedFrom = null;
let perkChoices = [];
let bannerT = 0;
let resetArmed = false;
// 개발자 모드 (2026-12-01 사용자: '테스트하는 사람들이 생겨서 무기방 메뉴를 숨기고 나만 부르고 싶다')
// 주소 끝에 ?dev=1 을 붙여 한 번 열면 그 브라우저에 기억(pq_dev) → 타이틀에 무기방 버튼·B 키 적 소환이 보임. ?dev=0 이면 다시 숨김
// 자동 테스트(navigator.webdriver)는 늘 개발자 모드. 코드는 공개돼 있어 '보안'이 아니라 '테스터 눈에 안 띄게'가 목적
const DEV = (() => {
  try {
    const q = new URLSearchParams(location.search).get('dev');
    if (q === '1') localStorage.setItem('pq_dev', '1');
    if (q === '0') localStorage.removeItem('pq_dev');
    return navigator.webdriver || localStorage.getItem('pq_dev') === '1';
  } catch { return !!navigator.webdriver; }
})();
let hubCont = false;      // 보스를 잡고 아지트에 온 경우: 다음 챕터로 이어서
// [continue] 아케이드 이어서 하기 (2026-12-08 사용자 "아케이드 모드일때 게임을 멈추고 나중애 다시 플레이할때 "게임 이어서 하기"를 넣어줘" "5번째 판애서 게임오버가 되면 5판째부터 재도전할수 있게" "선택지로 "처음부터하기"도 지원해야 해")
//  아케이드 판이 챕터를 깨면 '다음 챕터 시작 직전' 상태를 저장 → 창을 닫았거나 쓰러져도 그 챕터부터 다시 (아지트를 거쳐 출발 — 업그레이드 가능)
//  스테이지 선택·개발자 챕터 선택·무기방·튜토리얼 판은 저장을 건드리지 않음. '처음부터 하기'·기록 초기화 = 저장 지움
const SAVE_KEY = SAVE_KEYS.arcade;   // [a3official] 공식 알파3 = pq_arcade_save_v1 · 끈 예전 게임 = pq_arcade_save_old
const isArcade = r => !!r && !r.picked && !r.dev && !r.lab && !r.tutorial;
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return s && s.chapter >= 1 ? s : null; } catch { return null; } }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch {} }
function writeSave(r, cp = null) {   // [midsave] cp = { x, name } — 챕터 6 중간 저장 (그 챕터를 그 자리부터). 없으면 다음 챕터 시작 직전
  const nx = cp ? { chapter: r.chapter, loop: r.loop } : nextChapter(r), p = game.player;
  const s = { v: 1, chapter: nx.chapter, loop: nx.loop, ...(cp ? { cpX: cp.x, cpName: cp.name } : {}), perks: [...(r.perks || [])], hp: p ? +(p.hp / p.maxHp).toFixed(3) : 1, boss: r.boss,
    kills: r.kills || 0, severs: r.severs || 0, maxCombo: r.maxCombo || 0, time: Math.round(r.time || 0), banked: r.banked || 0,
    introduced: [...(r.introduced || [])], seen: [...(r.seen || [])], at: Date.now() };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch {}
}
const saveLabel = s => chapterLabel(null, s.chapter, s.loop) + (s.cpX ? ` · ${s.cpName}` : '');   // [midsave] 중간 저장이면 자리 이름도
// 저장된 판을 되살려 아지트 '다음 스테이지로' 상태로 (거기서 Enter = 그 챕터 출발)
function continueSaved(fromStart = false) {   // [midsave] fromStart = 중간 저장은 버리고 그 챕터 처음부터
  let s = loadSave(); if (!s) return false;
  if (fromStart && s.cpX) { s = { ...s }; delete s.cpX; delete s.cpName; }
  stopMusic(); setScreen(''); panel = null;
  game.restoreRun(computeStats(meta), s);
  aiCtx = { kind: 'cont' };   // [aichat]
  hubCont = true;
  showHub();
  return true;
}
function startFresh() { clearSave(); hubCont = false; if (mode === 'title') { startFromTitle(true); } else startRun(); }
let panel = null;         // 아지트에서 열린 창: hero / bot / diff / trophy
// [bootbar] 아지트 3D 장면은 처음 쓸 때 만듦 (타이틀이 뜬 뒤 쉬는 틈에 미리 만들어 둠 — 예전엔 타이틀 전에 만들어 타이틀이 늦게 떴음)
let hideoutObj = null;
const hub3 = () => hideoutObj ??= (window.__hideoutObj = new Hideout(renderer));   // 디버그용 window.__hideoutObj (테스트 hideout_pearl.js)

await bootStep(.88, '게임 준비 중');
const game = new Game(renderer, input, texts, {
  banner: (text, dur) => showBanner(text, dur),
  onStageStart: (i, o) => { if (o?.tutorial) { playMusic(MUSIC.tutorial ?? MUSIC.fallback); return; }   // [tutmain] 테스트 룸 = 밝은 곡
    if (game.run?.lab) { if (game.lab?.trial) playMusic(o?.nightclub ? 'nightclub' : o?.robotpark ? (MUSIC.biome.robotpark ?? MUSIC.fallback) : o?.cavern ? (MUSIC.biome.cavern ?? MUSIC.fallback) : 'factory'); else stopMusic(); return; }   // [robotpark] 로봇 공장 시험 플레이 곡   // 무기방은 조용히 — 육포 공장 시험 플레이(G)만 스테이지 곡
    if (mode !== 'run' && mode !== 'perk' && mode !== 'tally') return;   // 타이틀 뒤에서 미리 만든 판은 조용히
    playMusic(MUSIC.biome[game.run?.biomes?.[i]] ?? MUSIC.fallback); },   // 지역(바이옴)별 곡 (무기방은 조용히)
  onTutorialEnd: skipped => tutorialEnd(skipped),   // [tutmain] 튜토리얼 끝(또는 건너뜀)
  onBossZone: type => { if (!game.run?.lab || game.lab?.trial) playMusic(MUSIC.boss[type] ?? MUSIC.boss.boss); },   // 보스 구역에 들어서면 보스 곡
  onBossSpawn: type => showBossIntro(type),   // 보스가 나타나는 순간: 일러스트 + 큰 이름
  onBonusStart: () => { if (!game.run?.lab) playMusic('bonus'); else stopMusic(); },   // 보너스 스테이지 '캐딜락 돌진' (무기방에서 시험할 땐 조용히)
  onBonusResult: (r, next) => { if (!r.wreck && !game.run?.lab) { (meta.bonusClear ??= {})[r.kind || 'road'] = true; saveMeta(meta); } showBonusResult(r, next); },   // [bonusskip] 끝까지 간 미니게임 기록
  onBonusDone: () => { setScreen(''); mode = 'run'; hud.classList.remove('hidden'); game.afterBonus(); },   // 챕터 2 시작 보너스가 끝남 → 챕터 첫 스테이지   // 보너스 스테이지 결과 화면 (GOOD JOB!! / 얌전한 정리)
  onStageClear: final => showStageClear(final, () => (final ? finishChapter() : showPerks())),   // 결과 화면(STAGE CLEAR!!) → 특성 고르기 / 챕터 결과   // final = 챕터 끝 (보스 처치)
  onMidPerk: () => { if (mode === 'run' && PERKS.some(p => !game.run.perks.has(p.id))) showPerks(true); },   // [midperk] 긴 스테이지 중간: 구역 정리 뒤 특성 고르기 (다 가졌으면 건너뜀)
  onRunEnd: () => finishRun(false),
  onMidSave: (x, name) => { if (isArcade(game.run)) { writeSave(game.run, { x, name }); showBanner(`중간 저장 — ${name}`, 1.8); } },   // [midsave] 챕터 6 중간 저장 (지면 여기서 이어서)
  onScorpUnlock: () => unlockScorpMate(meta),   // [scorpmate] 빈 전갈에 처음 올라탐 → 동료 전갈 영구 해금 (새로 해금이면 true)
  onBonusEnd: r => { startLab(); showBanner(`보너스 결과 — ${bonusLine(r)}`, 3.2); },   // 무기방에서 시험한 보너스 스테이지 → 무기방으로
});
game.dev = DEV;   // 개발자 모드 (B 키 적 소환 등)
// [godmode] 개발자 모드 전용 본 게임 무적 켬/끔 — 화면 왼쪽 아래 버튼 · Shift+\ (2026-12-06 사용자 "게임을 테스트 해야 하는데 자꾸 죽어서 할수가 없어"). 선택은 브라우저에 저장(pq_god). 일반 모드는 버튼도 없고 늘 꺼짐
const godBtn = document.createElement('button');
godBtn.id = 'god-btn'; godBtn.type = 'button'; godBtn.tabIndex = -1;
function setGod(on) {
  game.god = !!(DEV && on);
  try { game.god ? localStorage.setItem('pq_god', '1') : localStorage.removeItem('pq_god'); } catch {}
  godBtn.textContent = `무적 ${game.god ? '켬' : '끔'}`; godBtn.classList.toggle('on', game.god);
  if (game.god && game.player) game.player.hp = game.player.maxHp;
}
if (DEV) {
  hud.appendChild(godBtn);
  godBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); setGod(!game.god); });
  let saved = false; try { saved = localStorage.getItem('pq_god') === '1'; } catch {}
  setGod(saved);
} else game.god = false;
game.sfx = playSfx;
game.sample = playSample;
game.fileSfx = (name, k) => fileSfx(name, k);
game.recHit = (name, k) => recHit(name, k);
game.heroVo = (kind, k) => heroVo(kind, k);   // [herovo] 주인공 죽음 비명·GO 외침 (config.js HERO_VO)
game.kiai = (kind, k) => kiai(kind, k);   // 주인공 기합 (config.js KIAI, 무기방 , 키)   // 타격음 녹음 (시험 중, 무기방 / 키)   // 파일 효과음 (config.js FILE_SFX, 예: 폭발)
game.whip = (kind, opt) => whip(kind, opt);   // [whipsfx] 채찍 '휙'·'딱' (config.js WHIP_SFX, 무기방 소리 탭 Shift+/) — 예전 모드면 false
game.whipOn = () => whipOn();   // [whipsfx]
game.gunSfx = (kind, o) => gunSfx(game, kind, o);   // [gunsfx] 총소리 한 발·탄 맞음 (config.js GUN_SFX, 무기방 Shift+1~5) — 예전 모드면 false
game.gunOn = kind => gunOn(kind);   // [gunsfx]
game.elecSfx = (kind, o) => elecSfx(game, kind, o);   // [elecsfx] 전기 한 번 소리 (전기 바닥·감전 등은 gunElecTick이 살펴서 냄)
game.whipLead = WHIP_SFX.lead; game.whipQueen = { rate: WHIP_SFX.queenRate, vol: WHIP_SFX.queenVol, swingOnly: true };   // [whipsfx] 여왕 철구 '휙'
game.laugh = (a) => laugh(a);   // [ncfoes] 채찍 여전사 '오호호호호!!' (config.js NIGHTCLUB_FOES.laugh, 무기방 Shift+;)
game.fvoice = (cue, a) => fvoice(cue, a);   // [fvoice] 여성 외침 (config.js FVOICE.cues, 무기방 Shift+,)
game.scream = (kind, a) => scream(kind, a);   // 비명 장치 (config.js SCREAM, 무기방 ; 키)   // 녹음·생성 효과음 묶음 (config.js SFX_SAMPLES, 무기방 '효과음' 옵션으로 켬)
window.__game = game; // 디버그용

// 배경으로 쓸 미리보기 스테이지
function preview() {
  game.startRun(computeStats(meta));
  game.running = false;
  game.camX = 9;
}

// ------------------------------------------------------------ 화면들
// [menunav] 콘솔식 메뉴 이동 상태 (장치는 keydown 앞)
const NAV_HINT = `<div class="navhint"><span><kbd>↑↓←→</kbd> 이동</span><span><kbd>J</kbd><kbd>Enter</kbd> 선택</span><span><kbd>K</kbd><kbd>Esc</kbd> 뒤로</span></div>`;
const NAV_HINT_PERK = `<div class="navhint"><span><kbd>←→</kbd> 이동</span><span><kbd>J</kbd><kbd>Enter</kbd> 선택</span></div>`;   // 특성은 꼭 하나 골라야 해서 '뒤로' 없음
const NAV_LOCK = { hub: 350, perk: 700 };   // 막 들어온 뒤 선택을 받지 않는 시간(밀리초)
let navEl = null, navIdx = -1, navKey = '', navBack = -1, navLock = 0;
function setScreen(html, cls = '') {
  if (IS_MOBILE) html = html.replace(/ \((Enter|Esc|K·Esc|1·2·3)\)/g, ''); // 모바일에선 키보드 안내 숨김
  screen.className = 'overlay ' + cls; screen.dataset.panel = '';   // [hubscroll] 다른 화면이 뜨면 기억한 창 지움
  screen.innerHTML = html;
  screen.classList.toggle('hidden', !html);
  if (mode !== 'hub' && mode !== 'perk') { navKey = ''; navEl = null; }   // [menunav]
}

// 음악만 끄기/켜기 (효과음은 그대로, 브라우저에 저장) — 타이틀 ♪ 버튼·일시정지 메뉴·N 키
function musicLabel() { return `♪ 음악 ${musicOn() ? '켬' : '끔'}${IS_MOBILE ? '' : ' (N)'}`; }
function toggleMusic() {
  setMusicOn(!musicOn());
  for (const b of document.querySelectorAll('[data-act="music"]')) b.textContent = musicLabel();
  showBanner(musicOn() ? '음악 켜짐' : '음악 꺼짐', 1);
}
function showTitle() {
  mode = 'title';
  document.body.classList.toggle('crt-on', !!game.r.crt);   // [crt2] 무기방 9번 브라운관 필터가 켜져 있으면 타이틀에도 강한 브라운관 무늬 (그림 파일은 그대로, CSS 필터만)
  playMusic('title');   // 타이틀 곡 (audio/bgm/title.mp3)
  hud.classList.add('hidden');
  const sv = loadSave();   // [continue]
  // 타이틀(세 겹): 폐허 뉴욕 도트 배경(img/title_bg.png) → 큰 픽셀 로고 → 맨 앞 도트 인물(img/title_hero.png: 피 묻은 주먹의 골든 드래곤 + 뒤에 몸이 가려진 빨간 재킷 여성 = 살아 있던 시절의 펄리수) + 픽셀 로고(img/, 힉스필드 시안 C) + 80년대 브라운관 효과
  setScreen(`
    <div class="tbg"></div>
    <div class="thero"></div>
    <div class="title">
      <img class="tlogo" src="img/title_logo.png" alt="트리플 골든드래곤 TRIPLE GOLDEN DRAGON">
      <div class="tcenter">
        <div class="tcoin">INSERT COIN</div>
        <div class="tstart${sv ? ' three' : ''}">${sv ? `<button class="tplate on tcont" data-act="cont"><b>이어서 하기</b><small>${saveLabel(sv)}부터 · Enter</small></button><button class="tplate" data-act="fresh"><b>처음부터 하기</b><small>챕터 1부터 · 업그레이드는 그대로</small></button>` : `<button class="tplate on" data-act="start"><b>아케이드 모드</b><small>챕터 1부터 끝까지 · Enter</small></button>`}<button class="tplate" data-act="stagesel" ${stageSelAny() ? '' : 'disabled'}><b>스테이지 선택</b><small class="tmode">${stageSelAny() ? '깬 챕터 하나만' : '<i class="pp-lock"></i>아케이드에서 챕터를 깨면 열림'}</small></button></div>
      </div>
      ${DEV ? `<div class="tmenu">
        <div class="row"><button class="btn ghost small" data-act="lab">무기방 <small>(개발자 전용)</small></button><a class="btn ghost small" href="editor.html" target="_blank" rel="noopener">복셀 편집기</a></div>
        ${devChapterRow()}
      </div>` : ''}
      <div class="tmusicbox"><button class="btn small tmusic" data-act="music">${musicLabel()}</button>
      ${IS_MOBILE && fullLabel() ? `<button class="btn small tmusic tfull" data-act="fullscreen">${fullLabel()}</button>` : ''}</div>
      <details class="tcontrols"><summary>조작법</summary>
      ${IS_MOBILE ? `<div class="controls">
        <div><b>왼쪽 아래 드래그</b> 이동 (위아래 = 라인 이동)</div>
        <div><b>공격</b> 연타 콤보 · 전기톱은 누르고 있기 · 날아차기·내려찍기는 정비소에서 해금</div>
        <div><b>대쉬</b> 대쉬 중 공격 = 숄더 태클 (적이 날아가 다른 적과 충돌) · 대쉬 중 점프 = 멀리뛰기</div>
        <div><b>점프</b> 낭떠러지와 벽을 넘기 · <b>줍기/던지기</b> 팔·다리·머리는 들고 공격으로 휘두르기 · 폭탄 드럼통도 던질 수 있음</div>
        <div><b>전술</b> 펄리수 전술 변경 · <b>❚❚</b> 일시정지</div>
        <div class="dim">가로 화면으로 플레이하세요</div>
      </div>` : `<div class="controls">
        <div><b>WASD / 방향키</b> 이동 (위아래 = 라인 이동)</div>
        <div><b>J</b> 공격 (연타 콤보, 전기톱은 누르고 있기)</div>
        <div><b>K</b> 점프 · 날아차기·내려찍기·더블 점프는 정비소에서 해금</div>
        <div><b>Shift</b> 또는 좌우 두 번: 대쉬 · 대쉬 중 <b>J</b> 숄더 태클 · 대쉬 중 <b>K</b> 멀리뛰기</div>
        <div><b>L</b> 줍기/던지기 · 팔·다리·머리를 들면 <b>J</b>로 휘두르기 · 폭탄 드럼통도 들어서 던지기</div>
        <div><b>T</b> 펄리수 전술 · <b>M</b> 소리 켜기/끄기 · <b>Esc</b> 일시정지</div>
        <div class="dim"><b>P</b> 픽셀 크기${DEV ? ' · <b>B</b> (테스트) 적 소환' : ''}</div>
      </div>`}
      </details>
    </div>
    <div class="crt"></div>`, 'titlescr');
}

// ------------------------------------------------------------ 아지트 (정비소)
// 3D 아지트 장면 위에 버튼을 띄우고, 누르면 해당 창이 열림
const hubUI = document.createElement('div');
hubUI.id = 'hubui'; hubUI.className = 'hidden';
$('stage').appendChild(hubUI);

function upgradeCard(u) {
  const lv = level(meta, u.id), cost = upgradeCost(meta, u);
  const locked = !needMet(meta, u);   // 아직 조건을 못 채운 해금 (예: 육포 공장 — 챕터 2 클리어)
  const can = cost != null && meta.scrap >= cost && !locked;
  // [uipulp] 상태: max = 다 올림 · need = 조건 못 채움(잠김) · poor = 골드 모자람 — 단계는 금색 칸(채움/빈칸), 해금 항목은 '해금' 이름표
  const st = cost == null ? 'max' : locked ? 'need' : can ? '' : 'poor';
  const pips = u.unlock ? `<span class="utag">해금</span>` : `<span class="pips" title="${lv} / ${u.max}">${'<i class="on"></i>'.repeat(lv)}${'<i></i>'.repeat(Math.max(0, u.max - lv))}</span>`;
  return `<div class="ucard ${st}">
    <div class="uname"><span class="un">${u.name}</span>${pips}</div>
    <div class="udesc">${u.desc}${locked ? `<br><span class="uneed">잠김 · ${needText(meta, u)}</span>` : ''}</div>
    <button class="btn small ucost" data-buy="${u.id}" ${can ? '' : 'disabled'}>${cost == null ? (u.unlock ? '해금됨' : 'MAX') : `<i class="gc"></i>${cost}`}</button>
  </div>`;
}
function groupCards(names) {
  return names.map(g => {
    const list = UPGRADES.filter(u => u.group === g);   // [botmerge] 펄리수 형태 구분 없음
    return list.length ? `<div class="ugroup"><h3>${g}</h3>${list.map(upgradeCard).join('')}</div>` : '';
  }).join('');
}

// [ending] 나이트클럽 발전 기금 (펄리수 엔딩 뒤 펄리수 창): 단계·진행 막대·투자 버튼
function fundHtml() {
  const f = meta.ncFund || 0, lv = ncFundLevel(meta), L = NC_FUND.levels, next = L[lv], prev = lv ? L[lv - 1].at : 0;
  const k = next ? (f - prev) / (next.at - prev) : 1;
  const say = L.slice(0, Math.max(1, lv)).filter(l => l.say).at(-1).say;   // [fundcosmos] 단계마다 바뀌는 펄리수 말
  const can = a => meta.scrap >= NC_FUND.step && next ? '' : 'disabled';
  return `<div class="fund"><h3>나이트클럽 발전 기금 <small class="dim">— “${say}”</small></h3>
    <div class="fundrow"><b>${lv ? L[lv - 1].name : '아직 빈 터'} <small class="dim">(${lv} / ${L.length}단계)</small></b><span class="dim">${next ? `다음: ${next.name} (${f.toLocaleString()} / ${next.at.toLocaleString()})` : '우주 최고의 나이트클럽 완성!'}</span></div>
    <div class="fundbar"><i style="width:${Math.round(k * 100)}%"></i></div>
    <div class="dim">단계마다 골드 획득 +${Math.round(NC_FUND.scrap * 100)}% · 펄리수 공격력 +${Math.round(NC_FUND.pow * 100)}% (지금 +${Math.round(NC_FUND.scrap * 100 * lv)}% · +${Math.round(NC_FUND.pow * 100 * lv)}%)</div>
    <div class="fundbtns"><button class="btn small" data-fund="${NC_FUND.step}" ${can()}>투자 <i class="gc"></i>${NC_FUND.step}</button>
    <button class="btn small" data-fund="${NC_FUND.bulk}" ${meta.scrap >= NC_FUND.bulk && next ? '' : 'disabled'}>투자 <i class="gc"></i>${NC_FUND.bulk.toLocaleString()}</button>
    <button class="btn small" data-fund="all" ${can()}>가진 만큼 투자</button></div></div>`;
}

function panelHtml(kind, msg) {
  // [uipulp] 창 짜임: 머리(제목 + 보유 골드) · 알림 · 가운데만 스크롤(.hbody) · 닫기 줄은 늘 아래에 보임
  const bank = `<div class="bank">보유 골드 <b><i class="gc"></i>${Math.floor(meta.scrap)}</b></div>`;
  const close = `<div class="row"><button class="btn primary" data-act="close">닫기 (K·Esc)</button></div>`;
  const wrap = (title, body, side = bank) => `<div class="panel hub hub-${kind}"><div class="hhead"><h1>${title}</h1>${side}</div>${msg ? `<div class="msg">${msg}</div>` : ''}<div class="hbody">${body}</div>${close}</div>`;
  if (kind === 'hero') return wrap('주인공 단련', `<div class="ugrid">${groupCards(['해금 · 무기고', '슈퍼 맥스 · 기본', '슈퍼 맥스 · 무기', ...(ALPHA3_ON ? ['슈퍼 맥스 · 고어', '슈퍼 맥스 · 보급'] : []), '슈퍼 맥스 · 기술'])}</div>`);   // [alpha3] 고어·보급 줄
  if (kind === 'bot') {
    // [botmerge] 동료 창 = 두 단: 왼쪽 펄리수 · 오른쪽 전갈 로봇 (2026-12-12 사용자 — 예전엔 동료 고르기·형태 고르기·업그레이드가 섞여 어지러웠음)
    //  단 머리 카드 = 데리고 갈 동료 고르기(전갈을 얻기 전엔 펄리수만, 전갈 쪽은 '조건 만족 시 해금' — 해금 조건은 일부러 밝히지 않음)
    const mate = mateOf(meta), scorpOpen = !!meta.unlocks?.scorpionMate;
    const andr = !!meta.endings?.pearl, bfg = !!meta.endings?.scorpion;
    const head = (k, n, d) => scorpOpen ? `<button class="cls matehead ${k === mate ? 'on' : ''}" data-mate="${k}"><b>${n}</b><span>${d}</span></button>` : `<div class="cls matehead ${k === 'pearl' ? 'on' : ''}"><b>${n}</b><span>${d}</span></div>`;
    const pearlHead = head('pearl', andr ? '인간형 펄리수' : '펄리수', andr ? '기억을 되찾은 여동생 — 인간형 안드로이드, 채찍' : '뇌만 남은 여동생 — 전술은 판 중 T 키로 바꿈');
    const scorpHead = scorpOpen ? head('scorpion', bfg ? '전갈 로봇 BFG' : '전갈 로봇', bfg ? '하이퍼셀을 단 궁극의 병기 — 플라즈마 연발탄 · 꼬리 · L로 올라타 조종' : '공장에서 빼앗은 전갈 — 혼자 꼬리로 하반신 파괴 · 옆에서 L로 올라타 조종')
      : `<div class="cls matehead locked"><b>전갈 로봇</b><span>🔒 조건 만족 시 해금</span></div>`;
    const both = ALPHA3_ON && meta.unlocks?.dualMate ? `<div class="clspick matepick mateboth"><button class="cls ${mate === 'both' ? 'on' : ''}" data-mate="both"><b>펄리수 + 전갈 로봇</b><span>진 엔딩 특전 — 둘 다 데려감 (둘 다 공격력 ×${ALPHA3.dual.pow})</span></button></div>` : '';   // [alpha3]
    // [ending] 펄리수 엔딩 뒤: 인간형 펄리수 업그레이드 + 나이트클럽 발전 기금 · 전갈 엔딩 뒤: BFG 업그레이드
    const common = UPGRADES.filter(u => u.group === '펄리수' && !u.cls);
    const pearlCards = andr ? `${fundHtml()}<div class="ugroup"><h3>인간형 펄리수</h3>${UPGRADES.filter(u => u.group === '인간형 펄리수').map(upgradeCard).join('')}</div><div class="ugroup"><h3>펄리수 · 공용</h3>${common.map(upgradeCard).join('')}</div>` : groupCards(['펄리수']);
    const scorpCards = !scorpOpen ? '' : ALPHA3_ON ? groupCards(['전갈 · 몸', '전갈 · 꼬리', '전갈 · 탑승', '전갈 · 무기'])   // [scorpup] 엔딩 전·후 한 줄 — 엔딩이 필요한 칸·단계는 같은 자리에 자물쇠
      : bfg ? groupCards(['전갈 로봇 BFG']) : '';
    const scorpBody = scorpCards || (scorpOpen ? `<p class="dim matenote">전갈 엔딩을 보면 BFG 업그레이드가 열립니다.</p>` : '');
    const title = andr ? `동료 업그레이드 <small class="dim">인간형 펄리수 · 채찍</small>` : `동료 업그레이드 <small class="dim">펄리수 Lv ${botLevel(meta)}</small>`;   // [botmerge] 사용자 "펄리수 업그레이드보다는 동료 업그레이드가 맞는 표현"
    return wrap(title, `${both}<div class="matecols"><div class="matecol">${pearlHead}${pearlCards}</div><div class="matecol${scorpOpen ? '' : ' off'}">${scorpHead}${scorpBody}</div></div>`);
  }
  if (kind === 'diff') return wrap('난이도 선택', heatRow());
  if (kind === 'trophy') {
    const got = TROPHIES.filter(t => meta.trophies[t.id]).length;
    const st = { ...(meta.stats || {}), bestCh: meta.bestChapter || 0 };
    const list = TR_ON ? TROPHIES.map((t, i) => [t, i]).sort((a, b) => tierOf(a[0].id) - tierOf(b[0].id) || a[1] - b[1]).map(a => a[0]) : TROPHIES;   // [trophy2] 쉬운 것부터
    const cards = list.map(t => {
      const has = meta.trophies[t.id], on = meta.equip.includes(t.id), isTitle = meta.title === t.id;
      // [trophy2] 등급 별 · 보상 · 진행률 막대
      const tier = TR_ON ? tierOf(t.id) : 0, pr = TR_ON && !has ? progOf(t, st) : null;
      const stars = tier ? `<span class="tstar t${tier}" title="${TROPHY_REWARD.starName[tier]}">${'★'.repeat(tier)}</span>` : '';
      const ggDone = TR_ON && t.id === 'goodguest' ? Object.entries(meta.a3?.nc || {}).filter(([, v]) => v === 0).map(([k]) => `${k}회차`) : [];   // [goodguest] 달성한 회차만 (못 한 회차·손님 수는 안 보임)
      const ggLine = ggDone.length ? `<div class="treward got">달성: ${ggDone.join(' · ')}</div>` : '';
      const bar = pr && pr[1] > 1 ? `<div class="tprog"><i style="width:${Math.round(pr[0] / pr[1] * 100)}%"></i><span>${pr[0].toLocaleString()} / ${pr[1].toLocaleString()}</span></div>` : '';
      const rw = TR_ON ? `<div class="treward ${has ? 'got' : ''}">${has ? '받음' : '보상'}: ${rewardText(t.id)}</div>` : '';
      return `<div class="ucard tcard ${has ? '' : 'locked'} ${on ? 'on' : ''}">
        <div class="uname">${stars}<span class="un">${has ? t.name : '???'}</span><span class="utag">${t.kind === 'title' ? '호칭' : '전리품'}</span>${on ? '<span class="utag eq">장착</span>' : ''}${isTitle ? '<span class="utag eq">다는 중</span>' : ''}</div>
        <div class="udesc">${has ? '' : '조건: '}${t.cond}${t.fx ? `<br><span class="fx">효과: ${t.fxDesc}</span>` : ''}</div>${bar}${ggLine}${rw}
        <div class="tbtns">${has && t.fx ? `<button class="btn small" data-equip="${t.id}" ${!on && meta.equip.length >= TROPHY_SLOTS ? 'disabled' : ''}>${on ? '장착 해제' : '장착'}</button>` : ''}
        ${has && t.kind === 'title' ? `<button class="btn small ghost" data-title="${t.id}">${isTitle ? '호칭 해제' : '호칭 달기'}</button>` : ''}</div>
      </div>`;
    }).join('');
    const ms = TR_ON ? msLine(got) : '';
    return wrap(`전리품 진열대 <small class="dim">${got} / ${TROPHIES.length}</small>`,
      `${a3Tabs('trophy')}${ms}<div class="tnote dim">호칭은 체력바 옆에 표시됩니다${TR_ON ? ' · 얻으면 골드, 일부는 옷 색·재미 설정이 열림 (꾸미기 탭)' : ''}</div><div class="ugrid tgrid">${cards}</div>`,
      `<div class="bank">효과 장착 <b>${meta.equip.length} / ${TROPHY_SLOTS}</b></div>`);
  }
  if (TR_ON && kind === 'look') return lookPanel(wrap);   // [trophy2] 꾸미기 (옷장 · 재미 설정)
  if (ALPHA3_ON && (kind === 'mast' || kind === 'wpn' || kind === 'dex')) return a3Panel(kind, wrap);   // [alpha3]
  return '';
}

// [alpha3] 전리품 진열대 창의 탭: 전리품 · 숙련도 · 무기 달성도 · 도감
function a3Tabs(cur) {
  if (!ALPHA3_ON) return '';
  return `<div class="a3tabs">${[['trophy', '전리품'], ...(TR_ON ? [['look', '꾸미기']] : []), ['mast', '숙련도'], ['wpn', '무기 달성도'], ['dex', '도감']].map(([k, n]) => `<button class="btn small ${k === cur ? 'primary' : 'ghost'}" data-open="${k}">${n}</button>`).join('')}</div>`;
}
// [trophy2] 모은 개수 이정표 줄 (진열대 위)
function msLine(got) {
  const T = meta.tr || {}, L = TROPHY_REWARD.milestones;
  const cells = L.map((m, i) => { const n = m.all ? TROPHIES.length : m.n, ok = T.ms & (1 << i); const extra = [m.look ? lookName(m.look) : '', m.fun ? FUN[m.fun].name : ''].filter(Boolean).join(' · ');
    return `<span class="tms ${ok ? 'ok' : got >= n ? 'ok' : ''}"><b>${m.all ? '전부' : n + '개'}</b> ${m.gold}골드${extra ? ' · ' + extra : ''}</span>`; }).join('');
  return `<div class="tmsrow">${cells}</div>`;
}
// [trophy2] 꾸미기 탭: 옷장(부위별 색 칸 — 잠긴 칸은 얻는 조건) + 재미 설정(켜기/끄기)
function lookPanel(wrap) {
  const T = meta.tr || {}, cur = T.outfit || {};
  const rows = OUTFIT_PARTS.map(([part, pname]) => {
    const ids = Object.keys(OUTFITS).filter(id => OUTFITS[id].part === part);
    const sw = (c, set) => set ? `<i class="osw set">${Object.values(set).slice(0, 3).map(v => `<em style="background:#${v.toString(16).padStart(6, '0')}"></em>`).join('')}</i>` : `<i class="osw" style="background:#${c.toString(16).padStart(6, '0')}"></i>`;
    const base = part === 'set' ? `<button class="ocell ${!cur.set ? 'on' : ''}" data-outfit="set:">${sw(0, null).replace('osw"', 'osw none"')}<span>없음</span></button>`
      : `<button class="ocell ${!cur[part] ? 'on' : ''}" data-outfit="${part}:">${sw(outfitBase(part))}<span>기본</span></button>`;
    const cells = ids.map(id => { const o = OUTFITS[id], open = lookOpen(meta, id);
      return open ? `<button class="ocell ${cur[part] === id ? 'on' : ''}" data-outfit="${part}:${id}">${sw(o.c, o.set)}<span>${o.name}</span></button>`
        : `<div class="ocell locked" title="${sourceOf('look', id)}">${sw(o.c ?? 0, o.set)}<span>🔒 ${o.name}</span><small>${sourceOf('look', id)}</small></div>`; }).join('');
    return `<div class="orow"><h4>${pname}</h4><div class="ocells">${base}${cells}</div></div>`;
  }).join('');
  const funs = Object.keys(FUN).map(id => { const F = FUN[id], open = funOpen(meta, id), on = open && T.fun?.[id];
    return `<div class="ucard tcard ${open ? '' : 'locked'} ${on ? 'on' : ''}"><div class="uname"><span class="un">${F.name}</span>${on ? '<span class="utag eq">켬</span>' : ''}</div>
      <div class="udesc">${F.desc}${open ? '' : `<br><span class="dim">얻는 법: ${sourceOf('fun', id)}</span>`}</div>
      <div class="tbtns">${open ? `<button class="btn small ${on ? '' : 'primary'}" data-fun="${id}">${on ? '끄기' : '켜기'}</button>` : ''}</div></div>`; }).join('');
  return wrap(`꾸미기 <small class="dim">옷장 · 재미 설정</small>`,
    `${a3Tabs('look')}<div class="tnote dim">겉모습만 바뀝니다 — 능력치는 그대로. 아지트의 슈퍼 맥스가 바로 갈아입어요</div><div class="owrap">${rows}</div><h3 class="osub">재미 설정 <small class="dim">장착 칸을 쓰지 않음</small></h3><div class="ugrid tgrid">${funs}</div>`);
}
function applyOutfit() { setHeroOutfit(outfitColors(meta)); }   // [trophy2] 옷 색 → 모델 열쇠

function a3Panel(kind, wrap) {
  const A = meta.a3 || {}, M = ALPHA3.mastery, loopOk = (meta.bestLoop || 1) >= M.loop;
  if (kind === 'mast') {
    const cards = FAMS.map(f => {
      const L = mastLevel(A.xp?.[f]), pow = Math.min(L.lv, M.powCap), gold = Math.max(0, L.lv - M.powCap);
      return `<div class="ucard tcard"><div class="uname"><span class="un">${M.fams[f]}</span><span class="utag">Lv ${L.lv}</span></div>
        <div class="udesc">다음 레벨까지 ${L.cur} / ${L.need} 처치<div class="fundbar"><i style="width:${Math.round(L.cur / L.need * 100)}%"></i></div>
        그 계열 공격력 +${Math.round(pow * M.pow * 100)}%${gold ? ` · 고어 골드 +${Math.round(gold * M.gold * 100)}%` : ''}${loopOk ? '' : ' <span class="uneed">(2회차부터 적용)</span>'}</div></div>`;
    }).join('');
    return wrap('숙련도', `${a3Tabs('mast')}<div class="tnote dim">무기 계열로 적을 처치하면 쌓임 · 레벨마다 그 계열 공격력 +1% (15레벨까지), 그 뒤로는 고어 골드 +2%씩 끝없이${loopOk ? '' : ' · <b>보너스는 2회차부터 적용 — 지금도 쌓이고 있음</b>'}</div><div class="ugrid tgrid">${cards}</div>`);
  }
  if (kind === 'wpn') {
    const S = ALPHA3.stars;
    const cards = Object.entries(WEAPONS).filter(([k, w]) => w.name && !w.egg).map(([k, w]) => {
      const r = A.wpn?.[k], n = starsOf(r), nx = S.req[n];
      return `<div class="ucard tcard ${r ? '' : 'locked'}"><div class="uname"><span class="un">${r ? w.name : '???'}</span><span class="utag">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span></div>
        <div class="udesc">${r ? `처치 ${r.kill} · 절단 ${r.sever} · 보스 ${r.boss}` : '아직 이 무기로 적을 처치하지 않음'}<br>${nx ? `다음 별: ${nx.t}` : '별 5개 — 위력 +' + Math.round(S.pow5 * 100) + '%'} · 내구도 +${Math.round(S.dur * n * 100)}% <span class="dim">(${ALPHA3.mastery.fams[famOfWeapon(k)]})</span></div></div>`;
    }).join('');
    return wrap('무기 달성도', `${a3Tabs('wpn')}<div class="tnote dim">별마다 그 무기 내구도 +${Math.round(S.dur * 100)}% · 별 5개 = 위력 +${Math.round(S.pow5 * 100)}%</div><div class="ugrid tgrid">${cards}</div>`);
  }
  // 도감
  const L = dexList(), pct = dexPct(meta), W = ALPHA3.dex.ways;
  const cards = L.map(k => {
    const d = A.dex?.[k], e = ENEMIES[k];
    return `<div class="ucard tcard ${d ? '' : 'locked'}"><div class="uname"><span class="un">${d ? e.name : '???'}</span>${e.boss ? '<span class="utag">보스</span>' : ''}</div>
      <div class="udesc">${d ? `처치 ${d.k} · 체력 ${e.hp ?? '?'}<br><span class="dim">처치 방법 ${d.w.length} / ${Object.keys(W).length}${d.w.length ? ' — ' + d.w.map(w => W[w]).join(', ') : ''}</span>` : '처치하면 기록됨'}</div></div>`;
  }).join('');
  const rw = ALPHA3.dex.rewards.map((r, i) => `<span class="${(A.dexPaid || 0) & (1 << i) ? '' : 'dim'}">${Math.round(r.at * 100)}% 골드 ${r.gold}${(A.dexPaid || 0) & (1 << i) ? ' ✓' : ''}</span>`).join(' · ');
  return wrap(`도감 <small class="dim">${L.filter(k => A.dex?.[k]).length} / ${L.length} (${Math.round(pct * 100)}%)</small>`, `${a3Tabs('dex')}<div class="tnote dim">완성 보상: ${rw}</div><div class="ugrid tgrid">${cards}</div>`);
}

function showHub(msg = '') {
  if (mode !== 'hub') aiChatEnter();   // [aichat] 아지트에 들어올 때마다 한마디
  mode = 'hub';
  playMusic('hideout');   // 아지트 곡 (같은 곡이 이미 나오면 그대로 이어짐)
  hud.classList.add('hidden');
  $('banner').classList.add('hidden'); bannerT = 0;
  hub3().setState(meta, mateOf(meta) === 'scorpion' ? SCORP_MATE.model : meta.endings?.pearl ? PEARL_ANDROID.model : BOT.classes.attack.model, unlocked(meta).bosses);   // [scorpmate] 전갈을 고르면 정비소에 전갈 · [pearlvanity] 펄리수 엔딩을 봤으면 인간형 펄리수
  const ch = game.run?.chapter || 1, sv = hubCont ? null : loadSave();   // [continue]
  hubUI.innerHTML = `
    <div class="hinfo"><div class="hbank pp-plate"><span class="hcap">정비소</span><b><i class="gc"></i>${Math.floor(meta.scrap)}</b><span class="hst">출동 ${meta.runs}회 · 최고 챕터 ${meta.bestChapter || 0}${ALPHA3_ON ? ` · ${meta.bestLoop > 1 ? meta.bestLoop + '회차 · ' : ''}<b>ALPHA 3</b>` : ''}</span></div>
      ${hubCont ? `<div class="hcont">${game.run?.resumed ? `이어서 하기 — ${chapterLabel(null, nextChapter(game.run).chapter, nextChapter(game.run).loop)}${game.run.resumeName ? ` · ${game.run.resumeName}` : ''}부터. 업그레이드 후 출발` : `${chapterLabel(game.run)} 클리어! 업그레이드 후 다음 챕터로`}</div>` : ''}${!panel && msg ? `<div class="msg">${msg}</div>` : ''}</div>
    <button class="hbtn" data-open="hero" data-anchor="hero"><span class="hl pp-plate"><i class="hg"></i>주인공 단련</span></button>
    <button class="hbtn" data-open="bot" data-anchor="bot"><span class="hl pp-plate"><i class="hg"></i>동료 업그레이드</span></button>
    <button class="hbtn" data-open="diff" data-anchor="wanted"><span class="hl pp-plate"><i class="hg"></i>난이도 선택${meta.heat ? ` <span class="hheat">${meta.heat}</span>` : ''}</span></button>
    <button class="hbtn" data-open="trophy" data-anchor="trophy"><span class="hl pp-plate"><i class="hg"></i>전리품 진열대</span></button>

    <button class="btn primary hgo" data-act="${!hubCont && sv ? 'cont' : 'start'}">${hubCont ? `다음 스테이지로 ▶ ${chapterLabel(null, nextChapter(game.run).chapter, nextChapter(game.run).loop)}` : sv ? `이어서 하기 ▶ ${saveLabel(sv)}` : '아케이드 모드 시작'} (Enter)</button>
    ${IS_MOBILE ? '' : NAV_HINT}
    <div class="hside">${!hubCont ? '<button class="btn ghost small htut" data-act="tutagain">튜토리얼 다시 하기</button>' : ''}<button class="btn ghost small hreset" data-act="reset">기록 초기화</button></div>${!hubCont ? `<div class="hdevch">${DEV ? devChapterRow() : ''}<div class="row">${sv ? '<button class="btn ghost small" data-act="fresh">처음부터 하기</button>' : ''}<button class="btn ghost small" data-act="stagesel" ${stageSelAny() ? '' : 'disabled title="아케이드 모드에서 챕터를 깨면 열림"'}>스테이지 선택 ▶</button></div></div>` : ''}`;   // [tutmain] 아지트에서만 다시 하기 ([hubmobile] 오른쪽 아래 .hside, 좁은 화면은 오른쪽 위)   // [chselect] 깬 챕터 고르기 (보통 모드)   // [devch] 개발자 챕터 선택 (새 게임일 때만)
  if (IS_MOBILE) hubUI.innerHTML = hubUI.innerHTML.replace(/ \((Enter|Esc)\)/g, '');
  hubUI.classList.remove('hidden');
  hubUI.classList.toggle('paneled', !!panel);   // [uipulp] 창이 열리면 뒤의 정비소 버튼은 숨김 (창 버튼과 겹쳐 눌리지 않게)
  if (panel) {
    // [hubscroll] 같은 창을 다시 그릴 때(업그레이드 버튼 등) 스크롤 자리를 그대로 (예전: 누를 때마다 맨 위로 올라감)
    //  안내 줄(업그레이드 완료! 등)이 생겨 목록이 아래로 밀리면 그만큼 더 내려 항목이 화면의 같은 자리에 있게
    const SC = '.hbody, .panel', keep = screen.dataset.panel === panel && !screen.classList.contains('hidden') ? [...screen.querySelectorAll(SC)].map(e => [e.scrollTop, e.getBoundingClientRect().top]) : null;
    setScreen(panelHtml(panel, msg), 'wide hubpanel'); screen.dataset.panel = panel;
    if (keep) screen.querySelectorAll(SC).forEach((e, i) => { const [st, top] = keep[i] ?? [0, 0]; e.scrollTop = st + (e.getBoundingClientRect().top - top); });
  } else { setScreen(''); screen.dataset.panel = ''; }
  navRefresh();   // [menunav]
}
function openPanel(kind, msg = '') { panel = kind; showHub(msg); }
function leaveHub() { panel = null; hubUI.classList.add('hidden'); navKey = ''; navEl = null; }

// 난이도 선택 (클리어할 때마다 한 단계씩 열림)
function heatRow() {
  const mx = heatMax(meta), h = meta.heat || 0;
  if (!mx) return `<div class="heat dim">난이도: 보스를 처음 잡으면 해금 — 적이 강해지는 대신 골드를 더 얻음</div>`;
  // [uipulp] ◀ 숫자 ▶ 큰 조절기 + 단계 칸(금) + 효과 세 줄 (적 쪽은 피 빨강, 골드는 금)
  return `<div class="heat"><div class="hstep"><button class="btn small" data-heat="-1" ${h <= 0 ? 'disabled' : ''}>◀</button>
    <span class="hvbox"><span class="hlbl">난이도</span><b class="hv">${h}</b><span class="hmx">/ ${mx}</span></span><button class="btn small" data-heat="1" ${h >= mx ? 'disabled' : ''}>▶</button></div>
    <div class="hpips">${Array.from({ length: mx }, (_, i) => `<i class="${i < h ? 'on' : ''}"></i>`).join('')}</div>
    <div class="hfx"><span>적 체력 <em>+${Math.round(HEAT.enemyHp * h * 100)}%</em></span><span>적 공격력 <em>+${Math.round(HEAT.enemyPow * h * 100)}%</em></span><span>골드 <b>+${Math.round(HEAT.scrap * h * 100)}%</b></span></div></div>`;
}

// ------------------------------------------------------------ 무기방 (개발자 전용)
const labUI = document.createElement('div');
labUI.id = 'labui'; labUI.className = 'hidden';
$('stage').appendChild(labUI);
const labTags = document.createElement('div');
labTags.id = 'labtags'; labTags.className = 'hidden';
$('stage').appendChild(labTags);

const labFunLabel = () => { const f = [...(game.stats?.fun || [])]; return !f.length ? '끔' : f.length > 1 ? '모두' : FUN[f[0]].name; };   // [trophy2]
const voLabel = k => { const m = heroVoMode(k); return m === 'rand' ? '무작위' : m === 'off' ? '끔' : `${m}번`; };   // [herovo]
function renderLabUI() {
  const L = game.lab;
  // 휴대폰: 화면 위쪽 가운데에 [옵션] 버튼만 두고 눌러서 펼침 (조이스틱·공격 버튼을 가리지 않게)
  // PC: 오른쪽 옵션 창을 접고 펼 수 있음 (` 키 또는 버튼, 고른 상태는 브라우저에 저장 — 창을 작게 띄워 볼 때 화면을 덜 가리게)
  if (L.open == null) { try { L.open = IS_MOBILE ? false : localStorage.getItem('pq_lab_open') !== '0'; } catch { L.open = !IS_MOBILE; } }
  const open = !!L.open;
  labUI.classList.toggle('open', open);
  labUI.classList.toggle('folded', !open);
  const tog = IS_MOBILE ? `🔧 무기방 옵션 ${open ? '▲ 접기' : '▼'}` : open ? '▲ 옵션 접기 (`)' : '🔧 무기방 옵션 펼치기 (`)';
  // 옵션을 종류별 탭으로 묶음 (2026-12-02 사용자: 휴대폰에서 메뉴가 너무 많아 조작이 어렵다) — 휴대폰은 고른 탭만 2열로, PC는 탭 줄 + 고른 탭
  const B = (k, t) => `<button class="btn small" data-lab="${k}">${t}</button>`;
  const tabs = [
    ['전투', [B('tutlevel', '튜토리얼 레벨 시험판 — 시스템 AI 테스트 룸 (H)'), B('attack', `적 공격: <b>${L.attack ? '켬' : '끔'}</b> (1)`), B('count', `적 수: <b>${L.count}</b> (2)`), B('infinite', `내구도: <b>${L.infinite ? '무한' : '정상'}</b> (3)`),
      B('rage', '피 뒤집어쓰기 → 광폭 (4)'), B('puddle', '발밑에 피 웅덩이 (5)'),
      B('fire', '불 번짐 시험: 적 무리에 불붙이기 (\\)'), B('taunt', "갱스터 도발 시험 (')"),
      B('goldaxe', `황금 대도끼 해금(엔딩 뒤 보상): <b>${goldAxeOpen(meta) ? '해금됨' : '잠김'}</b> (PgUp)`)]],   // [goldaxe] 본 게임 해금만 켬/끔 — 진열대에는 늘 있음
    ['조정', [B('hitstop', `히트스톱: <b>${['끔', '보통', '강하게'][game.hitstopMode ?? 1]}</b> (-)`),
      B('hitfeel', `타격감: <b>${game.hitfeel ? '새 방식' : '예전'}</b> (])`), B('hitassist', `공격 판정: <b>${HIT_ASSIST.on ? '너그럽게' : '예전'}</b> (Shift+])`), B('mortal', `주인공 무적: <b>${game.lab?.mortal ? '끔 — 실제처럼 다침' : '켬'}</b> (Shift+\\)`), B('aggro', `적 조정(깡패·방패병): <b>${game.aggro ? '새 방식' : '예전'}</b> (.)`), B('gfx2', `고사양 그래픽: <b>${gfx2Label()}</b> (F9)`), B('firefx', `불·폭발 이펙트: <b>${game.firefx ? '새 방식' : '예전'}</b> (F8)`), B('herovis', `주인공 표시: <b>${game.herovis ? '켬' : '끔'}</b> (F7)`), B('fxdemo', '　└ 크기별 폭발 시험 (Shift+F8)')]],   // [ps5vis-r]
    ['육포 공장', [B('trial', '육포 공장 시험 플레이 — 무작위 배치 (G)'), B('floors', `층 시험장: <b>${L.floors ? '켬' : '끔'}</b> (F)`),
      B('foes', `공장 적 소환: <b>${LAB_FOE_SETS[((L.foeSet ?? -1) + 1) % LAB_FOE_SETS.length].name}</b> (V)`), B('foeshow', `공장 적 작전 연기: <b>${game.foeShow === false ? '끔' : '켬'}</b> (Shift+V)`),   // [foeshow]   // [foevar] 묶음 이름은 factory_foes.js
      B('traps', `공장 함정 세우기: <b>${['분쇄기 해치', '고기 압착기', '바닥 원형 톱'][((L.trapI ?? -1) + 1) % 3]}</b> (U)`),
      B('ch3', '본 게임 챕터 3(육포 공장)부터 시작 — 기록은 남음')]],
    ['나이트클럽', [B('club', '지옥 나이트클럽 시험 플레이 — 무작위 방 조립 (O)'), B('clubMood', `조명 분위기: <b>${({ party: '파티', alarm: '경보', boss: '보스' })[game.stage?.nightclub?.forced] ?? '자동'}</b>`),   // [nightclub]
      B('shock', '전기 바닥 시험 (주인공 앞)'), B('ncfoes', `나이트클럽 적 소환: <b>${game.labNcNext()}</b> (E)`), B('ncacro', `여전사 체술: <b>${game.ncAcro === false ? '끔' : '켬'}</b> (Shift+E)`)]],   // [ncfoes]   // [acro]
    ['로봇 공장', [B('rpfoes', `로봇 공장 적 소환: <b>${game.labRpNext()}</b> (T)`), B('rpscorp', '빈 전갈 로봇 + 하반신 파괴 시험 — L로 타고 J로 꼬리 (Shift+T)'), B('lzfoes', `황금 리자드맨 소환: <b>${game.labLzNext()}</b> (PageDown)`), B('beastMob', '고철 짐승 + 졸개 무리 — 난전 (Shift+Insert)'),   // [lizard]
     
      B('mate', `동료 바꾸기: <b>${game.bot?.hidden ? '쉬는 중' : game.bot?.scorpMate ? '전갈 로봇' : '펄리수'}</b> (Z)`), B('scorpUp', `전갈 업그레이드: <b>${game.labScorpUp ? '모두 최대' : '저장대로'}</b> (Ctrl+Z)`), B('mateReset', `전갈 동료 해금 초기화: <b>${meta.unlocks?.scorpionMate ? '해금됨' : '잠김'}</b> (Shift+Z)`), B('mateEnd', `엔딩 뒤 동료: <b>${game.bot?.pearlAndroid ? '인간형 펄리수' : game.bot?.bfg ? '전갈 BFG' : '-'}</b> (X)`), B('ending', '엔딩 보기 — 지금 동료의 갈래 (Shift+X)'), B('endingTrue', '진 엔딩 보기 (Ctrl+Shift+X)'), B('chcuts', '챕터 시작 컷신 보기 — 2→6 차례로 (Shift+C)'), B('vxOff', `복셀 편집기로 고친 모델: <b>${vxOffNow() ? '끔 (코드 원본)' : '켬'}</b> — 바꾸면 새로고침`)]],   // [voxedit]   // [scorpmate]   // [ending]   // [rpfoes]
    ['보스', [   // [labboss] 게임에 나오는 모든 보스전 (2026-12-06 사용자: "트리플 골든 드래곤 보스전을 무기방 보스전 항목에 넣어줘. 게임에 나오는 다른 모든 보스전도 거기에 넣어줘")
      B('bossDemo', '챕터 1 · 철거반장 굴삭'), B('bossCyborg', '챕터 2 · 사이보그 폭주왕 쇠톱'), B('bossButcher', '챕터 3 · 강철 가면 도살자'), B('btrage', '　└ 도살자 바로 격노 (Y)'),
      B('queen', '챕터 4 · 지옥 나이트클럽 여왕 (Q)'), B('qnrage', '　└ 여왕 바로 격노 (R)'), B('rpboss', '챕터 5 · 뮤턴트 두목 (Shift+Q)'), B('rpexo', '　└ 두목 바로 2차전: 외골격 (Shift+R)'),
      B('tgd', '챕터 6 · 트리플 골든 드래곤 — 하늘부터 (Delete)'), B('tgdGround', '　└ 용 땅 싸움부터 / 있으면 격노 (Shift+Delete)'), B('beast', '챕터 6 · 고철 짐승 — 보스급 중립 (Insert)'),
      B('boss', `보스 차례로 소환: ${{ cyborg: '사이보그 폭주왕', butcher: '강철 가면 도살자' }[L.nextBoss] ?? '철거반장'} (0)`), B('bonus', '보너스 스테이지: 캐딜락 돌진 (=)'), B('bike', '보너스 스테이지: 대공동으로 (Shift+=)')]],
    ['그래픽', [B('light', `조명: <b>${game.r.lightMode ? '새 조명' : '예전'}</b> (7)`), B('hq', `그림자·후처리: <b>${game.r.hq ? '켬' : '끔'}</b> (8)`),
      B('crt', `브라운관 효과: <b>${game.r.crt ? '켬' : '끔'}</b> (9)`), B('model', `슈퍼 맥스 모델: <b>${game.player.modelKey === 'player_v1' ? '예전' : '새 모델'}</b> (6)`),
      ...(TR_ON ? [B('trOutfit', `전리품 옷 색 시험: <b>${L.trOut ? lookName(L.trOut) : '지금 옷'}</b>`), B('trFun', `재미 설정 시험: <b>${labFunLabel()}</b>`)] : [])]],   // [trophy2] 잠금 무시하고 입혀 보기 · 켜 보기
    ['소리', [B('scream', `비명: <b>${screamOn() ? '켬' : '끔'}</b> (;)`), B('laugh', `여전사 웃음: <b>${laughLabel()}</b> (Shift+;)`), B('laughRate', `웃음 속도: <b>${getLaughRate()}배</b>`),   // [ncfoes] B('kiai', `주인공 기합: <b>${kiaiVoice() ? KIAI.names[kiaiVoice()] : '끔'}</b> (,)`),
      B('rechits', `타격음 녹음: <b>${recHitsOn() ? '켬' : '끔'}</b> (/)`), B('punchy', `타격음: <b>${['예전 합성음', '강화 합성음', '강화2 합성음'][soundSet()]}</b> ([)`),
      B('voDeath', `죽음 비명: <b>${voLabel('death')}</b>`), B('voDeathTest', '죽음 비명 들어 보기'), B('voGogo', `GO 외침: <b>${voLabel('gogo')}</b>`), B('voGogoTest', 'GO 외침 들어 보기'),   // [herovo]
      B('whip', `채찍 소리: <b>${whipLabel()}</b> (Shift+/)`), B('whipTest', `채찍 소리 들어 보기 (Shift+')`),   // [whipsfx]
      B('fvoice', `여성 목소리: <b>${fvoiceOn() ? '켬' : '끔'}</b> (Shift+,)`), B('fvoiceTest', '여성 목소리 들어 보기 (Shift+.)'),   // [fvoice]
      ...GUNSFX_KEYS.map(([k, which, kind], i) => B(k, `${which === 'gun' ? '총소리' : '전기'} ${({ rivet: '리벳총', mg: '해골 기관총', cannon: '보스 회전포', impact: '탄 맞음', floor: '전기 바닥', bomb: '전류 폭탄', hero: '주인공 감전', flail: '여왕 철구' })[kind]}: <b>${gunElecLabel(which, kind)}</b> (Shift+${i < 4 ? i + 1 : i + 2})`)),   // [gunsfx][elecsfx]
      B('gunPlasma', `총소리 플라즈마(전갈 BFG): <b>${gunElecLabel('gun', 'plasma')}</b> (Shift+G)`), B('gunTest', '총소리 들어 보기 (Shift+5)'),   // [plasma]
       B('elecTest', '전기 소리 들어 보기 (Shift+0)')]],   // [gunsfx][elecsfx]
    ['로봇 공장', [B('rpark', '뮤턴트 로봇 공장 시험 플레이 — 놀이시설 함정 9구역 (Home)')]],   // [robotpark]
    ['대공동', [B('cavern', game.stage?.cavern ? '대공동: 다음 장치 앞으로 (End)' : '대공동 시험장 — 길 연출 장치 7가지 (End)'), B('cvshock', '웅덩이 감전 시험: 웅덩이에 적 + 전기 바닥 (Shift+End)')]],   // [cavern]
  ];
  if (L.tab == null) { try { L.tab = +(localStorage.getItem('pq_lab_tab') ?? 0) || 0; } catch { L.tab = 0; } }
  L.tab = Math.max(0, Math.min(tabs.length - 1, L.tab | 0));
  const tabRow = `<div class="labtabs">${tabs.map(([n], i) => `<button class="btn small labtab${i === L.tab ? ' on' : ''}" data-lab="tab${i}">${n}</button>`).join('')}</div>`;
  const body = IS_MOBILE ? tabs[L.tab][1].join('') : tabs.map(([n, list]) => `<div class="labgrp">${n}</div>${list.join('')}`).join('');   // PC: 모든 옵션을 종류별 제목 아래 (단축키로 바로 씀)
  labUI.innerHTML = `<button class="btn small labtoggle" data-lab="toggle">${tog}</button>` + (!open ? '' : `<div class="lt">무기방 <span class="dim">개발자 전용</span></div>${IS_MOBILE ? tabRow : ''}<div class="labopts">
    ${body}
    <button class="btn small ghost" data-lab="exit">나가기</button></div>`);
  if (IS_MOBILE) labUI.innerHTML = labUI.innerHTML.replace(/ \([^()<>\s]\)/g, '');   // 휴대폰: 단축키 표시 '(G)' 등 지움
  labTags.innerHTML = L.slots.map((s, i) => `<span data-i="${i}">${s.group ? `<b class="grp">${s.group}</b> ` : ''}${WEAPONS[s.type].name}</span>`).join('');   // [labrack] 묶음 첫 무기에 묶음 이름
}
// [gunsfx][elecsfx] 무기방 소리 탭: [버튼 키, 'gun'|'elec', 종류] — Shift+1~4 · Shift+6~9
const GUNSFX_KEYS = [['gunRivet', 'gun', 'rivet'], ['gunMg', 'gun', 'mg'], ['gunCannon', 'gun', 'cannon'], ['gunImpact', 'gun', 'impact'],
  ['elecFloor', 'elec', 'floor'], ['elecBomb', 'elec', 'bomb'], ['elecHero', 'elec', 'hero'], ['elecFlail', 'elec', 'flail']];
function labOption(k) {
  if (k === 'voDeath' || k === 'voGogo') {   // [herovo] 무작위 → 1~n → 끔 → 무작위 (저장 → 본 게임에도), 바꾸면 바로 들려줌
    const kind = k === 'voDeath' ? 'death' : 'gogo', n = HERO_VO.kinds[kind].n, list = ['rand', ...Array.from({ length: n }, (_, i) => i + 1), 'off'];
    const m = list[(list.indexOf(heroVoMode(kind)) + 1) % list.length];
    setHeroVoMode(kind, m); if (m !== 'off') heroVo(kind, 1, m); renderLabUI(); return;
  }
  if (k === 'voDeathTest' || k === 'voGogoTest') { heroVo(k === 'voDeathTest' ? 'death' : 'gogo', 1, heroVoMode(k === 'voDeathTest' ? 'death' : 'gogo') === 'off' ? 'rand' : undefined); return; }
  const L = game.lab;
  if (!game.run?.lab || !L) return;
  if (/^tab\d$/.test(k)) { L.tab = +k.slice(3); try { localStorage.setItem('pq_lab_tab', String(L.tab)); } catch {} renderLabUI(); return; }   // 옵션 탭 고르기 (브라우저에 저장)
  if (IS_MOBILE && ['rage', 'puddle', 'fire', 'taunt', 'boss', 'btrage', 'foes', 'traps', 'floors', 'shock', 'ncfoes', 'rpfoes', 'rpscorp', 'lzfoes', 'beast', 'beastMob', 'tgd', 'tgdGround', 'bossDemo', 'bossCyborg', 'bossButcher', 'mate', 'mateEnd'].includes(k)) L.open = false;   /* [scorpmate] mate */   // 휴대폰: 바로 실행하는 버튼은 누르면 창을 접어 바로 싸울 수 있게
  if (IS_MOBILE && ['rage', 'puddle', 'fire', 'taunt', 'boss', 'btrage', 'queen', 'qnrage', 'rpboss', 'rpexo', 'foes', 'traps', 'floors', 'shock'].includes(k)) L.open = false;   // [rpboss] rpboss·rpexo
    // 휴대폰: 바로 실행하는 버튼은 누르면 창을 접어 바로 싸울 수 있게
  if (k === 'toggle') { L.open = !L.open; if (!IS_MOBILE) try { localStorage.setItem('pq_lab_open', L.open ? '1' : '0'); } catch {} }   // 옵션 패널 펼치기/접기 (PC는 저장)
  if (k === 'attack') L.attack = !L.attack;
  if (k === 'count') { L.count = L.count === 1 ? 3 : L.count === 3 ? 0 : 1; for (const e of game.enemies.filter(e => !e.dead).slice(L.count)) { e.dead = true; e.remove = true; game.releaseToken(e); } }
  if (k === 'infinite') L.infinite = !L.infinite;
  const pick = { bossDemo: 'boss', bossCyborg: 'cyborg', bossButcher: 'butcher' }[k];   // [labboss] 챕터 1~3 보스를 하나씩 골라 소환 (아래 'boss' 소환과 같은 방식)
  if (pick) { for (const e of game.enemies) if (e.isBoss && !e.dead) { e.dead = true; e.remove = true; game.releaseToken(e); } L.nextBoss = pick; k = 'boss'; }
  if (k === 'boss') {   // 보스 처치 연출(슬로우 모션·산산조각) 시험용: 철거반장 / 사이보그 폭주왕 번갈아
    const type = ['cyborg', 'butcher'].includes(L.nextBoss) ? L.nextBoss : 'boss', e = game.spawnEnemy(type, 1); setTimeout(() => showBossIntro(type), 0);   // 무기방에서도 등장 소개
    e.x = game.player.x + 4; e.z = game.player.z; L.nextBoss = { boss: 'cyborg', cyborg: 'butcher', butcher: 'boss' }[type];   // 철거반장 → 사이보그 → 강철 가면 도살자 순서
  }
  if (k === 'btrage') {   // 도살자 격노(체력 50%↓ 단계) 바로 시험: 살아 있는 도살자가 없으면 앞에 세움 (적 공격은 1번으로 켬)
    let e = game.enemies.find(b => b.type === 'butcher' && !b.dead);
    if (!e) { e = game.spawnEnemy('butcher', 1); e.x = game.player.x + 5; e.z = game.player.z; }
    e.hp = Math.min(e.hp, Math.floor(e.maxHp * BUTCHER.rage.hp) - 1);
  }
  if (k === 'queen' || k === 'qnrage') {   // [queen] 지옥 나이트클럽 여왕: 주인공 앞에 세움(등장 소개 포함) / 바로 격노(체력 50%↓ — 없으면 세우고)
    let e = game.enemies.find(b => b.type === 'queen' && !b.dead);
    if (!e || k === 'queen') { e = game.spawnEnemy('queen', 1); e.x = game.player.x + 5; e.z = game.player.z; if (k === 'queen') setTimeout(() => showBossIntro('queen'), 0); }
    if (k === 'qnrage') e.hp = Math.min(e.hp, Math.floor(e.maxHp * QUEEN.rage.hp) - 1);
  }
  if (k === 'rpboss' || k === 'rpexo') {   // [rpboss] 챕터 5 뮤턴트 두목: 주인공 앞에 세움(빈 로봇·등장 소개 포함) / 바로 2차전(외골격 — 없으면 세우고)
    let e = game.enemies.find(b => b.type === 'rp_boss' && !b.dead);
    if (!e || k === 'rpboss') { e = spawnRpBoss(game, game.player.x + 5, game.player.z); if (k === 'rpboss') setTimeout(() => showBossIntro('rp_boss'), 0); }
    if (k === 'rpexo') rpbossSkipToExo(e);
  }
  if (k === 'floors') game.labFloors();
  if (k === 'traps') game.labTraps();   // [traps] 육포 공장 함정 세우기 순환: 분쇄기 해치 → 고기 압착기 → 바닥 원형 톱 (주인공 앞)
  if (k === 'foeshow') { game.foeShow = game.foeShow === false; showBanner(`육포 공장 적 작전 연기: ${game.foeShow ? '켬' : '끔 (예전)'}`, 1.2); }   // [foeshow] 등장 연출·기다리는 몸짓 비교 (무기방에서만)
  if (k === 'foes') game.labFoes();   // [foes] 육포 공장 적 소환 순환: 인간돼지 무리 → 도살꾼 → 해체꾼 → 조련사+돼지 → 섞인 무리 (적 공격 자동 켬)
  if (k === 'rpark') { game.labRobotPark(); L.open = false; }
  if (k === 'tutlevel') { game.labTutorial(IS_MOBILE); L.open = false; }   // [tutlevel] 튜토리얼 레벨 시험판
  if (k === 'cavern') { if (game.stage?.cavern) game.labCavernNext(); else { game.labCavern(); L.open = false; } }   // [cavern] 대공동 시험장 / 안에서는 다음 장치 앞으로
  if (k === 'cvshock') { game.labCavernShock(); if (IS_MOBILE) L.open = false; }   // [cavern] 웅덩이 감전 시험   // [robotpark] 뮤턴트 로봇 공장 시험 플레이
  if (k === 'club') { game.labClub(); L.open = false; }   // [nightclub] 지옥 나이트클럽 시험 플레이 (방 무작위 조립 → 앱스 보스)
  if (k === 'beast' || k === 'beastMob') game.labBeast(k === 'beastMob');
  if (k === 'tgd' || k === 'tgdGround') { const had = game.enemies.some(e => e.def?.tgd && !e.dead); game.labTgd(k === 'tgdGround'); if (k === 'tgd' && !had) setTimeout(() => showBossIntro('tg_dragon'), 0); }   // [labboss] 하늘부터 부르면 등장 소개도   // [tgdragon] 트리플 골든 드래곤 (boss_dragon.js)   // [beast] 고철 짐승 소환 (scrap_beast.js)
  if (k === 'lzfoes') game.labLzFoes();   // [lizard] 황금 리자드맨 소환 순환 (lizard_foes.js LAB_LZ_SETS)
  if (k === 'rpfoes') game.labRpFoes();   // [rpfoes] 뮤턴트 로봇 공장 적 소환 순환 (적 공격 자동 켬, robotpark_foes.js LAB_RP_SETS)
  if (k === 'rpscorp') game.labRpScorp();
  if (k === 'mate') game.labSetMate(game.bot?.scorpMate && !game.bot.hidden ? 'pearl' : 'scorpion');
  if (k === 'vxOff') { try { vxOffNow() ? localStorage.removeItem(VX_OFF_KEY) : localStorage.setItem(VX_OFF_KEY, '1'); } catch { } location.reload(); return; }   // [voxedit] 고친 모델 ↔ 코드 원본 비교 (모델은 처음 만들 때 정해지므로 새로고침)
  if (k === 'scorpUp') { game.labScorpUp = !game.labScorpUp; game.labSetMate(game.bot?.bfg ? 'bfg' : 'scorpion'); }   // [scorpup] 무기방: 전갈 업그레이드(강철 안장·돌진 집게·독침·꼬리 회전·자가 수리) 모두 최대 ↔ 저장대로
  if (k === 'mateEnd') game.labSetMate(game.bot?.pearlAndroid ? 'bfg' : 'android');   // [ending] 인간형 펄리수 ↔ BFG 전갈 (엔딩을 안 봤어도 시험용 기본값)
  if (k === 'chcuts') { labChapterCuts(); return; }   // [chcuts]
  if (k === 'ending') { labEnding(); return; }
  if (k === 'endingTrue') { labEnding('true'); return; }   // [trueend] 진 엔딩 컷신만 보기   // [ending] 엔딩 컷신만 보기 (해금·기록 없음) → 무기방으로   // [scorpmate] 동료를 펄리수 ↔ 전갈로 바로 바꿈 (저장 안 함, 깨어 있는 상태로)
  if (k === 'goldaxe') { setGoldAxeOpen(meta, !goldAxeOpen(meta)); showBanner(`황금 대도끼 해금: ${goldAxeOpen(meta) ? '켬 — 본 게임 무기 뽑기에 드물게 나옴' : '끔'} (시험용)`, 1.4); }   // [goldaxe] 엔딩 해금 시험 (저장됨)
  if (k === 'mateReset') { meta.unlocks = { ...(meta.unlocks || {}), scorpionMate: false }; meta.mate = 'pearl'; saveMeta(meta); showBanner('전갈 동료 해금 초기화 (시험용)', 1.4); }   // [scorpmate]   // [rpfoes] 빈 전갈 + 뮤턴트 둘·해골 로봇 (적 공격 끔 — 하반신 파괴 바로 시험)
  if (k === 'ncfoes') game.labNcFoes();   // [ncfoes] 나이트클럽 적·층 주인 소환 순환 (적 공격 자동 켬, nightclub_foes.js LAB_NC_SETS)
  if (k === 'ncacro') { game.ncAcro = game.ncAcro === false; showBanner(`채찍 여전사 체술: ${game.ncAcro ? '켬' : '끔 (예전 치고 빠지기)'}`, 1.2); }   // [acro] 체술(재주넘기·순간 돌진·공중 채찍) 켜고 끄기 비교 (본 게임에도 적용, 저장 안 함)
  if (k === 'clubMood') game.labClubMood();   // [nightclub] 조명 분위기 순환 (나이트클럽 안에서만)
  if (k === 'shock') game.labShock();   // [nightclub] 전기 바닥 (예고 → 감전)
  if (k === 'trial') { game.labTrial(); L.open = false; }   // 육포 공장 시험 플레이 (파트 무작위 조립 — 전투 구역 2~3개 + 바닥 붕괴·시체 구덩이 보스) — 옵션 창은 접어 화면을 가리지 않게 (` 키로 다시 펼침)   // 육포 공장 층 이동 기반 시험
  if (k === 'aggro') { game.aggro = game.aggro ? 0 : 1; try { localStorage.setItem('pq_aggro', String(game.aggro)); } catch {} }   // 적 공격성 예전/새 방식 (저장 → 본 게임에도 적용, 저장값 없으면 새 방식)
  if (k === 'mortal' && game.lab) { game.lab.mortal = !game.lab.mortal; game.player.hp = game.player.maxHp; }   // [labmortal] 무기방 무적 끄기 — 실제 피해를 느껴 봄 (쓰러지면 체력만 다시 채움)
  if (k === 'hitassist') HIT_ASSIST.on = !HIT_ASSIST.on;   // [hitassist] 주인공 편 공격 판정 너그럽게/예전 비교 (본 게임은 늘 너그럽게)
  if (k === 'herovis') { game.herovis = game.herovis ? 0 : 1; game.banner?.(`주인공 표시: ${game.herovis ? '켬 (발밑 고리·비쳐 보이기·흰금 맥박)' : '끔 (예전)'}`, 1.4); }   // [herovis] 무기방에서만 비교 (저장 안 함)
  if (k === 'firefx') { game.firefx = game.firefx ? 0 : 1; game.banner?.(`불·폭발 이펙트: ${game.firefx ? '새 방식' : '예전'}`, 1.4); }   // [firefx] 무기방에서만 비교 (저장 안 함)
  if (k === 'fxdemo') game.labFxDemo();   // [firefx] 드럼통·오토바이·차 크기 폭발을 차례로
  if (k === 'hitfeel') { game.hitfeel = game.hitfeel ? 0 : 1; try { localStorage.setItem('pq_hitfeel2', String(game.hitfeel)); } catch {} }   // 타격감 예전/새 방식 (고른 값은 저장 → 본 게임에도 적용, 저장값 없으면 새 방식)
  if (k === 'hitstop') { game.hitstopMode = ((game.hitstopMode ?? 1) + 1) % 3; try { localStorage.setItem('pq_hitstop', String(game.hitstopMode)); } catch {} }   // 히트스톱 끔/보통/강하게 (본 게임에도 적용)
  if (k === 'gfx2') toggleGfx2();   // [ps5vis] 그래픽 V2 켬/끔 (본 게임에도 적용)
  if (k === 'crt') { game.r.crt = game.r.crt ? 0 : 1; try { localStorage.setItem('pq_crt', game.r.crt ? '1' : '0'); } catch {} document.body.classList.toggle('crt-on', !!game.r.crt); }   // 레트로 브라운관 효과 (본 게임에도 적용)
  if (k === 'hq') game.r.hq = game.r.hq ? 0 : 1;   // 고품질 렌더링(그림자·윤곽선·빛 번짐·색 보정) 켜고 끄기 비교
  if (k === 'trOutfit' && TR_ON) {   // [trophy2] 옷 색 차례로 입혀 보기 (잠금 무시 · 무기방에서만 — 나가면 저장된 옷으로)
    const ids = [null, ...Object.keys(OUTFITS)], i = (ids.indexOf(L.trOut ?? null) + 1) % ids.length; L.trOut = ids[i];
    const o = L.trOut ? OUTFITS[L.trOut] : null, key = setHeroOutfit(o ? (o.set || { [o.part]: o.c }) : outfitColors(meta));
    const p = game.player; if (p.modelKey !== 'player_v1') { p.modelKey = key; p.model = getModel(game.r, key); }
  }
  if (k === 'trFun' && TR_ON) {   // [trophy2] 재미 설정 차례로: 끔 → 하나씩 → 모두
    const ks = Object.keys(FUN), opts = [[], ...ks.map(x => [x]), ks];
    L.trFunI = ((L.trFunI ?? 0) + 1) % opts.length; game.stats.fun = new Set(opts[L.trFunI]);
  }
  if (k === 'light') game.r.lightMode = game.r.lightMode ? 0 : 1;   // 새/예전 조명 비교 (틈새 그늘은 모델에 구워져 있어 그대로)
  if (k === 'model') {   // 새/예전 뱀돌이 모델 바꿔 보기 (선택은 브라우저에 저장 → 본 게임에도 적용)
    const p = game.player, key = p.modelKey === 'player_v1' ? 'player' : 'player_v1';
    try { localStorage.setItem('pq_hero_model', key === 'player_v1' ? 'v1' : 'v2'); } catch {}
    p.modelKey = key; p.model = getModel(game.r, key);
  }
  if (k === 'puddle') { const p = game.player, fy = p.floor ?? game.floorAt(p.x, p.z); for (let i = 0; i < 14; i++) game.stains.add(p.x + (Math.random() - .5) * 1.4, fy, p.z + (Math.random() - .5) * 1.0, 1, 1, 0.5); }   // 발자국 시험용
  if (k === 'fire') {   // 불 번짐 시험: 앞에 깡패 무리를 뭉쳐 세우고 맨 앞 한 명에 불 (주인공이 붙인 불로 쳐서 연쇄 화형 보너스도 확인)
    const p = game.player;
    for (let i = 0; i < 6; i++) { const e = game.spawnEnemy(i === 5 ? 'brute' : 'grunt', 1); e.x = p.x + p.facing * (2.4 + (i % 3) * .75); e.z = Math.max(-3, Math.min(4.5, p.z + (Math.floor(i / 3) - .5) * .7)); e.cool = 3; }
    const first = game.enemies.filter(e => !e.dead).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    if (first) game.ignite(first, 3, p, 0);
  }
  if (k === 'kiai') { const list = [null, ...KIAI.voices], i = list.indexOf(kiaiVoice()); setKiaiVoice(list[(i + 1) % list.length], true); }   // 기합 목소리: 끔 → Knox → Barrett → Grady → Desmond (저장 → 본 게임에도 적용)
  if (k === 'rechits') setRecHits(!recHitsOn(), true);   // 타격음 녹음 켬/끔 (고른 값은 저장 → 본 게임에도 적용)
  if (k === 'taunt') { if (!game.enemies.some(e => !e.dead)) { const e = game.spawnEnemy('grunt', 1); e.x = game.player.x + 3; e.z = game.player.z; } game.tauntNear(null, true); }   // 가장 가까운 적이 바로 비웃음 (없으면 깡패를 세움)
  if (k === 'scream') setScreamOn(!screamOn(), true);
  if (k === 'laughRate') { cycleLaughRate(); laugh(null, true); }   // [ncfoes] 웃음 재생 속도 1.0 → 1.15 → 1.3(기본) → 1.45 (저장)
  if (k === 'laugh') { const M = laughModes(); setLaughMode(M[(M.indexOf(getLaughMode()) + 1) % M.length], true); laugh(null, true); }   // [ncfoes] 웃음 목소리 순환: 후보 1~6 → 무작위 → 끔 (고르면 바로 한 번 들려줌, 저장 → 본 게임에도)   // 비명 장치 켬/끔 (고른 값은 저장 → 본 게임에도 적용, 저장값 없으면 켬)
  if (k === 'rage') { const p = game.player; if (!p.berserk) { p.rageCd = 0; p.enterBerserk(); } }   // 바로 광폭 (대기 시간 무시)
  if (k === 'whip') { const M = WHIP_SFX.modes; setWhipMode(M[(M.indexOf(whipMode()) + 1) % M.length], true); whipTest(); }   // [whipsfx] 채찍 소리 순환: 예전 → 후보 1~5 → 합성 채찍 (고르면 바로 한 번 들려줌, 저장 → 본 게임에도)
  if (k === 'whipTest') whipTest();   // [whipsfx] 휘두름 + '딱' 한 번
  if (k === 'fvoice') { setFvoiceOn(!fvoiceOn(), true); if (fvoiceOn()) fvoice('kiai', null, true); }   // [fvoice] 여성 목소리 켬/끔 (저장 → 본 게임에도, 켜면 기합 한 번)
  if (k === 'fvoiceTest') fvoiceAudition();
  const gk = GUNSFX_KEYS.find(x => x[0] === k);   // [gunsfx][elecsfx] 종류별 후보 순환 (저장 → 본 게임에도) + 고르면 그 종류만 바로 들려줌
  if (gk) { cycleGunElec(gk[1], gk[2]); gk[1] === 'gun' ? auditionGun(game, gk[2]) : auditionElec(game, gk[2]); }
  if (k === 'gunPlasma') { cycleGunElec('gun', 'plasma'); auditionGun(game, 'plasma'); }   // [plasma] 후보 순환 + 바로 들려줌 (저장 → 본 게임에도)
  if (k === 'gunTest') auditionGun(game);   // [gunsfx] 리벳 3연사 → 기관총 → 보스 회전포 → 탄 맞음
  if (k === 'elecTest') auditionElec(game);   // [elecsfx] 쇠창살 예고·전기 바닥 → 전류 폭탄 → 주인공 감전 → 여왕 철구   // [fvoice] 종류별로 하나씩 차례로
  if (k === 'punchy') setSoundSet((soundSet() + 1) % 3);   // 타격음 3단 순환: 예전 → 강화 → 강화2 → 예전 (직접 싸우며 비교, 저장 안 함 — 나가면 본 게임 설정 = 강화2)
  if (k === 'sfxnew') setSamplesOn(!samplesOn());   // 새 효과음 ↔ 예전 합성음: 직접 싸우면서 비교 (브라우저에 저장 → 본 게임에도 적용)
  if (k === 'exit') { leaveLab(); showTitle(); return; }
  if (k === 'ch3') { leaveLab(); startRun(); game.run.chapter = 2; mode = 'run'; game.continueRun(computeStats(meta), { factory: true }); return; }   // 해금 여부와 상관없이 육포 공장   // 개발자: 챕터 1·2를 건너뛰고 본 게임 챕터 3(육포 공장)부터 (아지트에서 다음 챕터로 가는 것과 같은 continueRun)
  if (k === 'bonus' || k === 'bike') { labUI.classList.add('hidden'); labTags.classList.add('hidden'); game.startBonus('lab', k === 'bike' ? 'bike' : 'car'); return; }   // [bikeclimb] Shift+= = 오토바이 '대공동으로'   // 보너스 스테이지 바로 시험 (끝나면 무기방으로)
  renderLabUI();
}
function startLab() {
  stopMusic();
  setSoundSet(2);   // 무기방은 강화2 타격음(SOUNDS3, 시험 중)으로 시작 ([ 키로 예전 → 강화 → 강화2 순환 비교)
  game.aggro = 1;   // 무기방은 적 공격성 새 방식으로 시작 (. 키로 예전과 비교)
  game.hitfeel = 1;   // 무기방은 타격감 새 방식으로 시작 (] 키로 예전 방식과 비교)
  game.herovis = 1;   // [herovis] 무기방은 주인공 표시를 켜고 시작 (F7로 예전과 비교)
  game.firefx = 1;   // [firefx] 무기방도 새 불·폭발 이펙트로 시작 (F8로 예전과 비교)
  setScreamOn(true);   // 무기방은 비명 장치를 켜고 시작 (; 키로 끔·켬 비교, 저장 안 함)
  labGunElec();   // [gunsfx][elecsfx] 무기방은 저장된 총소리·전기 소리, 없으면 시험 후보(labDefault)
  labWhip();   // [whipsfx] 무기방은 저장된 채찍 소리, 없으면 시험 후보(WHIP_SFX.labDefault)로 시작 (저장 안 함)
  loadAllFileSfx();   // [webpolish] 무기방은 후보 소리를 바로 들어 볼 수 있게 전부 받음
  setRecHits(true);    // 무기방은 타격음 녹음을 켜고 시작 (/ 키로 합성음과 비교)
  if (!kiaiVoice()) setKiaiVoice(KIAI.main);   // 무기방은 기합을 켜고 시작 (저장된 목소리가 있으면 그것, 끔으로 저장했으면 Barrett — 저장 안 함)
  leaveHub(); hubCont = false;
  game.startLab(computeStats(meta));
  mode = 'run';
  setScreen('');
  hud.classList.remove('hidden');
  $('hp-bot').closest('.unit').classList.add('hidden');
  renderLabUI();
  labUI.classList.remove('hidden'); labTags.classList.remove('hidden');
}
function leaveLab() {
  labUI.classList.add('hidden'); labTags.classList.add('hidden');
  if (TR_ON) { applyOutfit(); if (game.lab) game.lab.trOut = null; }   // [trophy2] 무기방에서 입혀 본 옷은 저장된 옷으로 되돌림
  restorePunchy();   // 무기방을 나가면 본 게임 설정(저장된 값, 기본 = 강화2 타격음 SOUNDS3)으로
  game.aggro = game.savedAggro();
  game.hitfeel = game.savedHitfeel();   // 타격감도 본 게임 설정(저장된 값, 기본 = 새 방식)으로
  game.herovis = 1;   // [herovis] 본 게임도 켬 (2026-12-11 사용자 '넣자' — 무기방 F7로 바꿔 놓았어도 되돌림)
  game.firefx = 1;   // [firefx] 본 게임도 새 불·폭발 이펙트 (무기방에서 F8로 바꿔 놓았어도 되돌림)
  HIT_ASSIST.on = true;   // [hitassist] 본 게임은 늘 너그러운 판정
  restoreScream();
  restoreFvoice();   // [fvoice]
  restoreRecHits();
  restoreGunElec();   // [gunsfx][elecsfx] 본 게임 설정(저장값, 없으면 gameDefault)으로
  restoreWhip();   // [whipsfx] 채찍 소리도 본 게임 설정(저장된 값, 없으면 예전)으로
  restoreKiai();   // 기합도 본 게임 설정(저장된 목소리, 없으면 Barrett)으로   // 타격음 녹음도 본 게임 설정(저장된 값, 기본 = 켬)으로   // 비명 장치도 본 게임 설정(저장된 값, 기본 = 켬)으로
  $('hp-bot').closest('.unit').classList.remove('hidden');
  if (game.run?.lab) { game.running = false; game.run.lab = false; preview(); }
}
labUI.addEventListener('click', e => { const t = e.target.closest('[data-lab]'); if (t) { playSfx('ui'); labOption(t.dataset.lab); } });
// 진열대 무기 이름표를 무기 위에 붙임
const LAB_TAG_NEAR = 3;   // 무기방 이름표를 보여 주는 거리(m)
function placeLabTags() {
  if (!game.run?.lab || !game.lab) return;
  const st = $('stage'), W = st.clientWidth, H = st.clientHeight, v = game.vp;
  for (const el of labTags.children) {
    const s = game.lab.slots[+el.dataset.i], y = 1.0;
    const cx = v[0] * s.x + v[4] * y + v[8] * s.z + v[12], cy = v[1] * s.x + v[5] * y + v[9] * s.z + v[13], cw = v[3] * s.x + v[7] * y + v[11] * s.z + v[15];
    const sx = (cx / cw * 0.5 + 0.5) * W, sy = (1 - (cy / cw * 0.5 + 0.5)) * H;
    // 이름표는 뱀돌이 근처(LAB_TAG_NEAR m 안) 무기와 든 무기만 → 한 줄로 겹쳐 읽을 수 없던 문제. 이웃끼리는 위아래로 엇갈리게
    const held = game.player.weapon?.type === s.type, near = Math.abs(s.x - game.player.x) < LAB_TAG_NEAR;
    el.style.display = game.lab.floors || game.lab.trial || (!near && !held) || sx < -60 || sx > W + 60 ? 'none' : '';   // 육포 공장(층 시험장)·모든 시험 플레이엔 진열대가 없으니 이름표도 숨김 ([tutlevel] trial 추가)
    el.style.transform = `translate(${sx}px, ${sy - (+el.dataset.i % 2) * 16}px) translate(-50%, -100%)`;
    el.classList.toggle('held', held);
  }
}

// 타이틀에서 시작: 페이지를 연 뒤 첫 판이면 인트로 컷신 → 게임. 자동 테스트(navigator.webdriver)는 인트로를 건너뜀 (window.__intro = true면 보여 줌)
let introSeen = false;
function startFromTitle(fresh = false) {
  if (mode !== 'title') return;
  if (!fresh && loadSave()) { continueSaved(); return; }   // [continue] 저장이 있으면 Enter = 이어서 하기
  if (introSeen || (navigator.webdriver && !window.__intro)) { startRun(); return; }
  introSeen = true; mode = 'intro';
  // 컷 그림이 하나라도 없으면(아직 준비 전 등) 인트로 없이 바로 시작
  const imgs = INTRO.cuts.map(c => new Promise(ok => { const im = new Image(); im.onload = () => ok(true); im.onerror = () => ok(false); im.src = c.img; }));
  Promise.all(imgs).then(r => { if (mode !== 'intro') return; if (r.every(Boolean)) { playMusic('intro'); playIntro(screen, () => { if (mode === 'intro') startRun(); }); } else startRun(); });
}
// 보스 등장 소개: 게임을 멈추고 일러스트가 쾅 들어오며 이름이 크게 (BOSS_INTRO). 끝나거나 아무 키를 누르면 이어서
let bossIntro = null;
function showBossIntro(type) {
  const B = BOSS_INTRO[type];
  if (!B || game.bonus || mode !== 'run' || bossIntro) return;
  mode = 'bossintro';
  // [queen] 일러스트가 없는 보스(BOSS_INTRO.queen.img = null)는 그림 없이 이름·소개 글만
  setScreen(`${B.img ?`<div class="bimg" style="background-image:url(${B.img})"></div>` : ''}<div class="bshade"></div><div class="ibar top"></div><div class="ibar bot"></div>
    <div class="bwrap"><div class="bwarn">WARNING · BOSS</div><div class="bname" style="font-size:min(10.5vw, ${(90 / [...ENEMIES[type].name].length).toFixed(1)}vw, 170px)">${ENEMIES[type].name}</div><div class="btag">${B.tag}</div></div><div class="bflash"></div><div class="crt"></div>`, 'bossintro');
  playSfx('boom'); game.fileSfx?.('explode', 1.1); game.shake(.6);
  const t0 = performance.now();
  bossIntro = { t0, timer: setTimeout(endBossIntro, BOSS_INTRO.time * 1000) };
}
function endBossIntro() {
  if (!bossIntro) return;
  clearTimeout(bossIntro.timer); bossIntro = null;
  if (mode === 'bossintro') { mode = 'run'; setScreen(''); }
}
function skipBossIntro() { if (bossIntro && performance.now() - bossIntro.t0 > BOSS_INTRO.skipAfter * 1000) endBossIntro(); }
addEventListener('keydown', e => { if (mode === 'bossintro' && !e.repeat) skipBossIntro(); });
addEventListener('pointerup', () => { if (mode === 'bossintro') skipBossIntro(); });

// [tutmain] 튜토리얼 테스트 룸 (2026-12-07 사용자 "튜토리얼 본 게임에 넣자"): 처음 시작(아케이드 — 인트로 컷신 뒤)에 한 번 → 끝내거나 건너뛰면 meta.tutorial 저장 → 챕터 1
//  다음부터는 자동으로 건너뜀, 다시 하기는 아지트 '튜토리얼 다시 하기'(끝나면 아지트로). 자동 테스트(navigator.webdriver)는 건너뜀 (window.__tutorial = true면 함)
let tutFrom = null;
function startTutorialRun(from) {
  stopMusic(); leaveHub(); hubCont = false; tutFrom = from;
  mode = 'run';
  game.startTutorialRun(computeStats(meta), IS_MOBILE);
  setScreen(''); hud.classList.remove('hidden');
}
function tutorialEnd(skipped) {
  if (!meta.tutorial) { meta.tutorial = true; saveMeta(meta); }
  const from = tutFrom; tutFrom = null;
  if (from === 'hub') { showHub(skipped ? '' : '튜토리얼 완료'); return; }
  startRun(true);
}
function startRun(noTut = false) {
  if (!noTut && !meta.tutorial && (!navigator.webdriver || window.__tutorial)) { startTutorialRun('start'); return; }   // [tutmain] 처음 시작이면 튜토리얼 먼저
  stopMusic();
  leaveHub(); hubCont = false;
  mode = 'run';                     // 먼저 run으로 (스테이지 음악이 시작 판에서 나오게)
  game.startRun(computeStats(meta));
  setScreen('');
  hud.classList.remove('hidden');
  startTutorial();
}

// [tutorial] 첫 스테이지 튜토리얼: 본 게임 챕터 1 첫 스테이지 · 아직 안 끝냈으면 (meta.tutorial). 첫 스테이지를 깨면 끝으로 저장
let tutor = null;
const tutorBox = document.createElement('div');
tutorBox.id = 'tutor'; tutorBox.className = 'hidden';
$('stage').appendChild(tutorBox);
function startTutorial() {
  endTutorial();
  const r = game.run;
  return;   // [tutmain] 예전 챕터 1 위 튜토리얼 상자는 테스트 룸 튜토리얼로 바뀌어 더 쓰지 않음 (조작법은 화면 아래 띠가 늘 안내)
  if (meta.tutorial || !r || r.lab || r.dev || r.picked || r.chapter !== 1 || r.stage !== 0) return;   // eslint-disable-line no-unreachable
  tutor = new Tutorial(game, IS_MOBILE); window.__tutor = tutor;
}
function endTutorial(done = false) {
  if (tutor) { tutor.undo(); tutor = null; }
  tutorBox.classList.add('hidden');
  if (done && !meta.tutorial) { meta.tutorial = true; saveMeta(meta); }
}
let tutorHtml = '';
function updateTutorial(dt) {
  if (!tutor) return;
  if (game.run?.stage !== 0 || game.run?.chapter !== 1) { endTutorial(true); return; }   // 첫 스테이지를 지남 = 끝
  const v = mode === 'run' ? tutor.tick(dt) : null;
  const show = (mode === 'run' || mode === 'pause') && !(game.bonus && !game.bonus.done);
  tutorBox.classList.toggle('hidden', !show);
  if (!v) return;
  const html = (v.step ? `<div class="tt-step${v.ok ? ' ok' : ''}"><span class="tt-n">${v.ok ? '✓' : `${v.n + 1}/${v.total}`}</span> ${v.step}</div>` : '')
    + (v.tip ? `<div class="tt-tip">${v.tip}</div>` : '')
    ;
  if (html !== tutorHtml) { tutorHtml = html; tutorBox.innerHTML = html; }
  const tip = tutorBox.querySelector('.tt-tip'); if (tip) tip.style.opacity = String(v.tipK);
  if (!html) tutorBox.classList.add('hidden');
}

// [tutlevel] 시스템 AI 대사 상자 (튜토리얼 레벨 시험판 — 얼굴 그림 + 글자가 하나씩 찍히는 대사 + 작은 키 안내)
const aiBox = document.createElement('div');
aiBox.id = 'aibox'; aiBox.className = 'hidden';
aiBox.innerHTML = '<img class="ai-face" src="img/system_ai.png" alt=""><div class="ai-body"><div class="ai-name">시스템 AI</div><div class="ai-text"></div><div class="ai-hint"></div></div><button class="ai-skip" type="button">건너뛰기</button>';   // [tutskip]
$('stage').appendChild(aiBox);
const aiText = aiBox.querySelector('.ai-text'), aiHint = aiBox.querySelector('.ai-hint');
const aiSkip = aiBox.querySelector('.ai-skip');
function tutSkip() { if (game.tut && mode === 'run') game.tut.skip(); }   // [tutskip] 버튼·Tab
aiSkip.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tutSkip(); });
// [tutkeys] PC는 키 이름을 큰 키캡으로 강조 (2026-12-12 사용자 "어떤 키를 눌러야 하는지 지금보다 훨씬 강조해서") — 휴대폰은 글자 그대로
const AI_KEYS = /(방향키|WASD|Shift|Tab|\b[JKL]\b)/g;
function aiHintHtml(h) {
  const esc = h.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  if (touch) return esc;
  return `<span class="ai-do">▶ 지금 할 일</span><span class="ai-keys">${esc.replace(AI_KEYS, '<kbd>$1</kbd>')}</span>`;
}
function updateAiBox() {
  const v = game.tut && (mode === 'run' || mode === 'pause') ? game.tut.view() : null;
  aiBox.classList.toggle('hidden', !v);
  if (!v) return;
  if (aiText.textContent !== v.text) aiText.textContent = v.text;
  aiBox.classList.toggle('pop', v.pop);
  const h = v.hint ?? '';
  if (aiHint.dataset.h !== h) { aiHint.dataset.h = h; aiHint.innerHTML = aiHintHtml(h); }
  aiHint.style.display = h ? '' : 'none';
  const armed = game.tut.skipArm > 0, lbl = armed ? '한 번 더 누르면 건너뜀' : touch ? '건너뛰기' : '건너뛰기 (Tab)';   // [tutskip]
  if (aiSkip.textContent !== lbl) aiSkip.textContent = lbl;
  aiSkip.classList.toggle('armed', armed);
}

// [devch] 개발자 챕터 선택 (?dev=1 일 때만 — 2026-12-03 기획: '일단은 개발자모드로 진행하고, 챕터를 자유롭게 고를지 여부는 좀 있다가 정하자')
//  타이틀(무기방 버튼 아래)·아지트(새 게임일 때 왼쪽 아래)에 [챕터 1~4] 버튼. 건너뛴 챕터 보상은 game.startDevChapter (config.js DEV_CHAPTERS)
function devChapterRow() {
  return `<div class="row devch"><span class="dim">챕터 선택 (개발자)</span>${DEV_CHAPTERS.list.map(c => `<button class="btn ghost small" data-act="devch${c.ch}" title="${c.desc}">${c.ch}</button>`).join('')}</div>`;
}
// [stagesel] 스테이지 선택 모드 (2026-12-07 사용자 "아케이드 모드는 쭉 처음부터 끝까지 달리는게 아케이드 모드" "스테이지 선택 모드 도 따로 넣어주고" "베어너클4 의 시스템을 참고하면 될거 같아"): 고른 챕터 하나만 하고 끝(결과 → 아지트) — finishChapter의 hubCont = !r.picked
// [chselect] 깬 챕터 고르기 (2026-12-06 사용자 "한번 깬 챕터는 재플레이시 자유롭게 고를수 있게 해줘"): 아지트 새 게임일 때 최고 챕터(meta.bestChapter)까지
//  건너뛴 챕터 보상(특성·시작 무기·적 강화)은 개발자 챕터 선택과 같음 (game.startDevChapter). 기록은 보통 판처럼 셈
function pickChapters() { return DEV_CHAPTERS.list.filter(c => c.ch <= Math.min(meta.bestChapter || 0, DEV_CHAPTERS.list.length)); }
// [stagesel] 스테이지 선택 화면 (2026-12-07 사용자 "처음부터 두가지 메뉴를 보여주는게 낫지. 아케이드모드를 시작안한 상태에서는 비활성화 하면 되고"):
//  타이틀·아지트의 '스테이지 선택' → 챕터 1~6 목록(깬 챕터만 열림, 나머지는 자물쇠 · 개발자 모드는 모두 열림) → 고르면 그 챕터 하나만. Esc·뒤로 = 돌아감
const stageSelOpen = ch => DEV || pickChapters().some(c => c.ch === ch);
const stageSelAny = () => DEV || pickChapters().length > 0;
let stageFrom = 'title';
function showStageSelect(from) {
  if (!stageSelAny()) return;
  stageFrom = from; leaveHub(); mode = 'stagesel';
  setScreen(`<div class="panel stagesel"><h1>스테이지 선택</h1><p class="dim">고른 챕터 하나만 플레이 · 깬 챕터만 열림</p>
    <div class="sslist">${STAGE_SELECT.map(s => { const open = stageSelOpen(s.ch);
      return `<button class="sscard${open ? '' : ' locked'}" data-act="pickch${s.ch}" ${open ? '' : 'disabled'}><span class="ssimg" style="background-image:url(${s.img})">${open ? '' : '<i class="pp-lock"></i>'}</span><span class="sstxt"><b>CHAPTER ${s.ch}</b><span class="ssname">${open ? s.name : '잠김'}</span>${open ? `<small class="dim">${s.boss}</small>` : ''}</span></button>`; }).join('')}</div>
    <button class="btn ghost ssback" data-act="stageback">◀ 뒤로 (Esc)</button></div>`, 'wide stageselscr');
}
function stageBack() { setScreen(''); if (stageFrom === 'hub') showHub(); else showTitle(); }
function startPickChapter(ch) {
  if (!stageSelOpen(ch)) return;   // [stagesel] 깬 챕터만 (개발자 모드는 모두)
  stopMusic();
  leaveHub(); hubCont = false; panel = null;
  chapterCuts(ch, () => startPicked(ch));   // [chcuts] 고른 챕터의 시작 컷신 먼저
}
function startPicked(ch) {
  mode = 'run';
  game.startDevChapter(computeStats(meta), ch);
  game.run.dev = null; game.run.picked = ch;   // 개발자 표시는 지움 (기록은 보통 판처럼)
  setScreen('');
  hud.classList.remove('hidden');
  if (!game.bonus) showBanner(`스테이지 선택 · ${chapterLabel(game.run)} — ${game.stage.biome.name}`, 2.6);
}
const devSkipped = r => DEV && (r?.dev?.chapter ?? 1) > 1;   // 챕터 2 이상을 골라 앞 챕터를 건너뛴 판
function startDevChapter(ch, loop = 1) {   // [devloop] 쓰러짐 화면 '이 챕터부터 다시'는 그 회차 그대로
  if (!DEV) return;
  if (game.run?.lab) leaveLab();
  stopMusic();
  leaveHub(); hubCont = false; panel = null;
  mode = 'run';
  game.startDevChapter(computeStats(meta), ch, loop);
  setScreen('');
  hud.classList.remove('hidden');
  if (!game.bonus) showBanner(`${chapterLabel(game.run)} — ${game.stage.biome.name} (개발자 챕터 선택)`, 2.6);
}

// 화면 아래 조작법 안내
const HELP_DESKTOP = `<b>이동</b> WASD · <b>공격</b> J · <b>점프</b> K · <b>대쉬</b> Shift · <b>줍기·잡기/던지기</b> L · <b>전술</b> T · <b>도움말 끄기</b> H`;
const HELP_MOBILE = `적에게 붙어 <b>줍기</b> = 번쩍 들기 → <b>공격</b> 내동댕이 / <b>줍기</b> 던지기`;
// 한 번에 하나씩 돌아가며 보여주는 팁
const HELP_TIPS = IS_MOBILE ? [] : [
  '적에게 붙어 L = 머리 위로 번쩍 들기 → J 바닥에 내동댕이 / L 앞으로 던지기 (든 채로 걸을 수 있음, 오래 들면 뿌리침)', '청록색으로 번쩍이며 ! 가 뜨면 강한 공격 예고', '대쉬 중 J = 숄더 태클', '무기·팔다리·머리는 L로 줍고 J로 휘두르기', '드럼통·오토바이는 L로 들어 던지기',
  '날아차기·내려찍기·더블 점프는 정비소에서 해금', '주차된 차는 때리면 폭발한다',
];
// [helpbar] 조작법 띠는 늘 보임 (2026-12-06 사용자: "화면 아래쪽에 조작키 안내는 유지를 해줘야해." "튜터리얼이 자세하지도 않기 때문에 금방 잊을거야")
//  H = 켜기/끄기 (저장 pq_help_off) · 무기방엔 없음 · 보너스 스테이지는 그 스테이지 조작법으로 바꿔 보여 줌
let helpOff = false; try { helpOff = localStorage.getItem('pq_help_off') === '1'; } catch (e) {}
const helpBar = document.createElement('div');
helpBar.id = 'helpbar';
helpBar.className = 'hidden';
const helpMain = document.createElement('div');
const helpTip = document.createElement('div');
helpTip.className = 'dim';
const HELP_BASE = IS_MOBILE ? HELP_MOBILE : HELP_DESKTOP;
helpMain.innerHTML = HELP_BASE;
helpBar.appendChild(helpMain);
if (HELP_TIPS.length) helpBar.appendChild(helpTip);
function setHelpOff(off) { helpOff = off; try { localStorage.setItem('pq_help_off', off ? '1' : '0'); } catch (e) {} showBanner(off ? '조작법 안내 끔 (H = 다시 켜기)' : '조작법 안내 켬', 1.2); }
$('stage').appendChild(helpBar);
const bikeFade = document.createElement('div');   // [bikeclimb] 보너스 '대공동으로' 끝 암전 (구멍 안은 보여 주지 않음)
bikeFade.style.cssText = 'position:absolute;inset:0;background:#000;pointer-events:none;display:none;opacity:0;z-index:5';
$('stage').appendChild(bikeFade);
// [bonusskip] 한 번 깬 미니게임(보너스 스테이지)을 다시 할 때 화면 위 가운데 '넘기기' 버튼 (사용자 2026-12-09 "한번 깬 미니게임을 다시 할때는 상단에 미니게임 그냥 넘기기 버튼을 넣어줘")
const bonusSkip = document.createElement('button');
bonusSkip.className = 'btn small bonusskip'; bonusSkip.textContent = '미니게임 넘기기 ▶▶'; bonusSkip.style.display = 'none';
bonusSkip.addEventListener('click', e => { e.stopPropagation(); if (game.bonus && !game.bonus.done && mode === 'run') { playSfx('ui'); game.bonus.skip(); } });
document.body.appendChild(bonusSkip);

let midPick = false;   // [midperk] 스테이지 중간 특성 고르기 (고르면 그 자리에서 이어서)
function showPerks(mid = false) {
  mode = 'perk'; midPick = mid;
  const owned = game.run.perks;
  perkChoices = pickPerks(PERKS.filter(p => !owned.has(p.id)), 3);
  setScreen(`
    <div class="panel perkpick">
      <h1>${mid ? `구역 ${game.zoneIdx} / ${game.stage.zones.length} 정리` : `STAGE ${game.run.stage + 1} 클리어!`}</h1>
      <p class="dim">${mid ? '이번 판에 가져갈 특성을 하나 고르세요' : '다음 스테이지에 가져갈 특성을 하나 고르세요'} (1·2·3)</p>${IS_MOBILE ? '' : NAV_HINT_PERK}
      <div class="perks">${perkChoices.map((p, i) => `
        <button class="perk t-${p.tier ?? 'c'}" data-perk="${i}"><div class="pk"><kbd>${i + 1}</kbd>${p.tier === 'l' ? '<span class="ptier">전설</span>' : p.tier === 'r' ? '<span class="ptier">희귀</span>' : ''}</div><div class="pn">${p.name}</div><div class="pd">${p.desc}</div></button>`).join('')}
      </div>
    </div>`);
  navRefresh();   // [menunav]
}

function choosePerk(i) {
  const p = perkChoices[i];
  if (!p) return;
  game.run.perks.add(p.id);
  game.applyPerks(p.id);
  setScreen('');
  mode = 'run';
  if (midPick) { midPick = false; return; }   // [midperk] 그 자리에서 이어서
  game.loadStage(game.run.stage + 1);
}

// 결과 공통: 부품을 저장하고 기록을 누적, 새 전리품 표시
function bankRun(bonus) {
  const r = game.run;
  const gained = Math.floor(r.scrap) + bonus;
  meta.scrap += gained;
  r.banked = (r.banked || 0) + gained;
  r.scrap = 0;
  return gained;
}
let ggNote = 0;   // [goodguest] 이번 회차 나이트클럽을 관객 0명으로 깼으면 그 회차 (결과 화면에 한 번 알림)
function trophyLine(got) {
  // [trophy2] 등급 골드는 이름 옆 작은 노란 글씨 · 맨 아래 '곧 얻을 전리품' 한 줄 (착한 손님처럼 숨은 것은 안 나옴)
  const line = got.length ? `<div class="newt"><span class="pp-tag">새 전리품</span> ${got.map(t => `<b>${t.name}</b>${t.gold ? ` <span class="tgold">+${t.gold}골드</span>` : ''}`).join(', ')} <span class="dim">(아지트 진열대에서 확인)</span></div>` : '';
  const so = soonOf(meta);
  const gg = ggNote ? `<div class="tsoon"><span class="tgold">착한 손님</span> — ${ggNote}회차 나이트클럽을 관객 한 명도 해치지 않고 깸</div>` : ''; ggNote = 0;
  return line + gg + (so ? `<div class="tsoon dim">곧: ${meta.trophies[so.t.id] ? so.t.name : so.t.cond} <b>${so.cur.toLocaleString()} / ${so.n.toLocaleString()}</b></div>` : '');
}
function runStats(r) {
  const t = Math.floor(r.time);
  return `<div>처치 <b>${r.kills}</b> · 부위 파괴 <b>${r.severs}</b> · 최대 콤보 <b>${r.maxCombo}</b></div>
    <div>플레이 시간 <b>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b></div>
    <div class="dim">특성: ${[...r.perks].map(id => PERKS.find(p => p.id === id).name).join(', ') || '없음'}</div>`;
}

// ---------------- 결과 화면 (스테이지 클리어 · 보너스 스테이지 공통)
// 큰 제목 → 줄마다 파바박 (숫자가 0부터 올라가며 동전 소리) → 맨 아래 번 부품을 크게 강조 (+ 이번 판 누적)
// calm = 큰 글씨·소리 없이 얌전하게 (보너스 스테이지가 중간에 끝났을 때)
let tally = null;
const enemyRows = types => Object.entries(types || {}).sort((a, b) => b[1] - a[1]).map(([t, n]) => [ENEMIES[t]?.name ?? t, n, '마리']);
function showTally({ title, sub = '', rows, total, runTotal, calm = false }, next) {
  mode = 'tally';
  const row = ([name, n, unit = '', pre = '', text]) => `<div class="brow"><span>${name}</span><b ${text ? '' : `data-n="${n}"`} data-pre="${pre}" data-unit="${unit}">${text ?? `${pre}0${unit ? ' ' + unit : ''}`}</b></div>`;
  setScreen(`<div class="panel bonusres ${calm ? 'calm' : 'win'}${rows.length > 10 ? ' many' : ''}">${title}${sub ? `<p class="dim">${sub}</p>` : ''}
    <div class="brows">${rows.map(row).join('')}</div>
    <div class="bfoot"><div class="btotal brow"><span>번 골드</span><b data-n="${total}" data-pre="+" data-unit="">+0</b></div>
    ${runTotal != null ? `<div class="brun dim">이번 판 누적 <b><i class="gc"></i>${runTotal}</b></div>` : ''}
    <div class="row"><button class="btn primary" data-act="tallynext">계속 (Enter)</button></div></div></div>${calm ? '' : '<div class="clearbg"></div>'}`, calm ? 'wide' : 'wide clearscr');   // 승리 결과 화면: 바탕에 도트 일러스트(시체 더미 위에서 보물상자 금화를 챙기는 주인공, img/clear_bg.png)
  const els = [...screen.querySelectorAll('.brow')];
  tally = { next, t: 0, start: performance.now(), els, step: calm ? .1 : .22, count: calm ? .18 : .32, win: !calm, done: false };
  if (!calm) { playSfx('heavy'); playMusic('clear'); }   // 승리 결과 화면: 승리 곡 (다음 스테이지에서 스테이지 곡으로 바뀜)
}
// 프레임마다: 줄이 차례로 튀어나오고 숫자가 올라감 (실제 시간 기준 — 화면이 느려도 같은 속도). 마지막 '번 부품'은 조금 뒤에 더 오래 올라감
function updateTally() {
  const b = tally;
  if (!b || b.done) return;
  b.t = Math.max(b.t, (performance.now() - b.start) / 1000);
  const t0 = b.win ? .55 : .1;
  let all = true;
  b.els.forEach((el, i) => {
    const last = i === b.els.length - 1;
    const t = b.t - t0 - i * b.step - (last ? b.step * 1.5 : 0);
    if (t < 0) { all = false; return; }
    if (!el.classList.contains('show')) { el.classList.add('show'); if (b.win) playSfx(last ? 'heavy' : 'coin'); }
    const v = el.querySelector('b');
    if (v.dataset.n == null) return;
    const n = +v.dataset.n, k = Math.min(1, t / (b.count * (last ? 2.2 : 1))), cur = Math.round(n * k);
    if (v.dataset.cur !== String(cur)) { v.dataset.cur = cur; v.textContent = `${v.dataset.pre}${cur}${v.dataset.unit ? ' ' + v.dataset.unit : ''}`; if (b.win && k < 1 && cur > 0 && cur % 2 === 0) playSfx('coin'); }
    if (k < 1) all = false;
  });
  if (all) b.done = true;
}
// Enter·클릭: 아직 올라가는 중이면 바로 다 보여 주고, 다 보였으면 다음으로
function tallyNext() {
  const b = tally;
  if (!b) return;
  if (!b.done) { b.t = 99; updateTally(); return; }
  tally = null; setScreen('');
  b.next();
}
// 일반 스테이지 클리어: STAGE CLEAR!! + 종류별 처치 수·부위 파괴·최대 콤보·시간 + 번 부품 → (특성 고르기 / 챕터 결과)
function showStageClear(final, next) {
  const s = game.stageResult(), t = Math.floor(s.time);
  const rows = enemyRows(s.types);
  rows.push(['부위 파괴', s.severs, '회']);
  if (s.combo > 1) rows.push(['최대 콤보', s.combo, '콤보']);
  rows.push(['걸린 시간', 0, '', '', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`]);
  showTally({ title: `<h1 class="goodjob">${final ? 'BOSS DOWN!!' : 'STAGE CLEAR!!'}</h1>`, sub: `${chapterLabel(game.run, s.chapter)} · STAGE ${s.stage + 1} / ${stageCount(game.run)} · ${game.stage.biome.name}`,
    rows, total: s.scrap, runTotal: Math.floor(game.run.scrap) }, next);
}
// 보너스 스테이지: 폭주족을 들이받고 끝까지 가면 GOOD JOB!! / 중간에 끝나면(차 대파·폭주족 놓침) 큰 글씨 없이 얌전하게
function showBonusResult(r, next) {
  if (r.kind === 'bike') return showBikeResult(r, next);   // [bikeclimb]
  const win = r.biker === 'caught' && !r.wreck;
  const rows = enemyRows(Object.fromEntries(Object.entries(r.types || {}).filter(([t]) => t !== 'biker')));
  if (r.biker === 'caught') rows.push(['폭주족', 1, '마리']);
  rows.push(['나무 상자', r.crates, '개'], ['폭탄 드럼통', r.barrels, '개']);
  if (win && r.best > 1) rows.push(['최대 연속', r.best, '연속']);
  showTally(win ? { title: `<h1 class="goodjob">GOOD JOB!!</h1>`, rows, total: r.scrap, runTotal: Math.floor(game.run.scrap) }
    : { title: `<h1>보너스 스테이지 끝</h1>`, sub: `${r.wreck ? '캐딜락이 망가졌다' : '폭주족은 달아났다'} — 그동안 깔아뭉갠 적 <b>${r.kills}</b> · 부순 상자 <b>${r.crates}</b>`, rows, total: r.scrap, runTotal: Math.floor(game.run.scrap), calm: true }, next);
}

// [bikeclimb] '대공동으로' 결과: 끝까지 올라 뛰어들면 GOOD JOB!! / 오토바이가 부서지면 얌전한 정리
function showBikeResult(r, next) {
  const win = !r.wreck;
  const rows = [['폭주족', r.kills, '마리'], ['쏴서 터뜨린 드럼통', r.drums, '개'], ['연쇄 폭발', r.chain, '회'], ['맞은 드럼통', r.hits, '번']];
  if (win && r.best > 1) rows.push(['최대 연속', r.best, '연속']);
  showTally(win ? { title: `<h1 class="goodjob">GOOD JOB!!</h1>`, sub: '대공동 도착', rows, total: r.scrap, runTotal: Math.floor(game.run.scrap) }
    : { title: `<h1>보너스 스테이지 끝</h1>`, sub: `오토바이가 부서졌다 — 그동안 날려 버린 폭주족 <b>${r.kills}</b>`, rows, total: r.scrap, runTotal: Math.floor(game.run.scrap), calm: true }, next);
}
// 보너스 스테이지 결과 한 줄 (작은 정보 글씨)
function bonusLine(b) {
  if (b.kind === 'bike') return `폭주족 ${b.kills} · 드럼통 명중 ${b.drums} · 맞음 ${b.hits}${b.wreck ? ' · 오토바이 대파' : ' · 대공동 도착'} · 골드 +${b.scrap}`;   // [bikeclimb]
  return `깔아뭉갬 ${b.kills} · 상자 ${b.crates} · 드럼통 ${b.barrels} · 폭주족 ${b.biker === 'caught' ? '들이받음' : b.biker === 'escaped' ? '놓침' : '-'}${b.wreck ? ' · 차 대파' : ''} · 골드 +${b.scrap}`;
}
// 보스를 잡음 → (보너스 스테이지) → 챕터 클리어 → 아지트에서 정비 후 다음 챕터로
// [chcuts] 챕터 시작 컷신 (사용자 줄거리, config.js CHAPTER_CUTS): 있으면 재생하고 끝나면(Esc 건너뛰기 포함) then
//  자동 테스트(webdriver)는 window.__chapterCuts를 켠 테스트만 봄 (다른 테스트 흐름은 예전 그대로)
let cutsCtl = null;   // 재생 중인 챕터 컷신 (테스트가 봄)
function chapterCuts(ch, then) {
  const cuts = CHAPTER_CUTS[ch];
  if (!CHAPTER_CUTS.enabled || !cuts?.length || window.__chapterCuts === false || (navigator.webdriver && !window.__chapterCuts)) { then(); return; }
  const prev = mode; mode = 'cuts';   // 게임 갱신은 mode가 'run'일 때만 → 그동안 멈춤
  hud.classList.add('hidden');
  preloadImgs(cuts.map(c => c.img)).then(() => {
    if (mode !== 'cuts') return;
    if (CHAPTER_CUTS.music) playMusic(CHAPTER_CUTS.music); else stopMusic();
    cutsCtl = playCuts(screen, cuts, () => { cutsCtl = null; stopMusic(); setScreen(''); mode = prev === 'cuts' ? 'run' : prev; then(); });
  });
}
// [chcuts] 무기방 Shift+C: 챕터 2~6 시작 컷신을 차례로 봄 → 끝나면 무기방으로
let labCutCh = 1;
function labChapterCuts() {
  labCutCh = labCutCh >= 6 ? 2 : labCutCh + 1;
  const keep = window.__chapterCuts; window.__chapterCuts = true;
  chapterCuts(labCutCh, () => { window.__chapterCuts = keep; mode = 'run'; hud.classList.remove('hidden'); });
}
// [ending] 무기방: 엔딩 컷신만 봄 (지금 동료의 갈래, 해금·기록 없음) → 끝나면 무기방으로 돌아옴
function labEnding(branch = endingBranch()) {   // [trueend] 'true' = 진 엔딩 (무기방 Ctrl+Shift+X)
  const prev = mode;
  mode = 'ending';   // 게임 갱신은 mode가 'run'일 때만 → 그동안 멈춤
  preloadEnding(branch).then(() => {
    playMusic(ENDING[branch]?.music ?? ENDING.music);
    endingCtl = playEnding(screen, branch, () => { endingCtl = null; stopMusic(); setScreen(''); mode = prev; });
  });
}
// [ending] 이번 판 엔딩 갈래 (데려온 동료): 전갈이면 'scorpion', 아니면 'pearl'
const endingBranch = () => (game.bot?.scorpMate ? 'scorpion' : 'pearl');
let endingCtl = null;   // 재생 중인 엔딩 (테스트가 봄)
function finishChapter() {
  stopMusic();
  const r = game.run;
  // [ending] 챕터 6 트리플 골든 드래곤을 쓰러뜨림 → 엔딩 컷신(동료에 따라 갈림) → 해금 → 이 챕터 결과 화면 (무기방 시험 보스는 제외)
  if (r.boss === 'tg_dragon' && !r.lab && !r.endingPlayed) {
    r.endingPlayed = true;
    const branch = endingBranch();
    r.a3End = a3Ending(meta, branch, r.loop || 1);   // [alpha3] 회차별 엔딩 기록 · 진 엔딩 판정 (markEndingSeen 앞 — 이번 갈래가 기록되기 전에 비교)
    r.endingBranch = branch; r.endingFirst = markEndingSeen(meta, branch);
    mode = 'ending';
    const show = r.a3End?.isTrue || game.bot2 ? 'true' : branch;   // [trueend] 진 엔딩(또는 동료 둘을 데려옴)이면 진 엔딩 컷신 — 해금·기록은 실제 동료 갈래(branch)로
    preloadEnding(show).then(() => {
      if (mode !== 'ending') return;
      playMusic(ENDING[show]?.music ?? ENDING.music);
      endingCtl = playEnding(screen, show, () => { endingCtl = null; stopMusic(); setScreen(''); finishChapter(); });
    });
    return;
  }
  mode = 'result';
  const bonus = r.bonusResult; r.bonusResult = null;
  const gained = bankRun(25);
  meta.wins++;
  if (!devSkipped(r)) meta.bestChapter = Math.max(meta.bestChapter || 0, r.chapter);   // [devch]
  let ncClean = false;
  if (ALPHA3_ON && !devSkipped(r)) {   // [alpha3] 회차·나이트클럽 손님·맨주먹 신사
    if (isArcade(r)) meta.bestLoop = Math.max(meta.bestLoop || 1, r.loop || 1, nextChapter(r).loop);
    ncClean = r.chapter === A3_NC.chapter && !(r.stat?.innocents || 0);   // [goodguest] 이번 회차 나이트클럽 관객 0명 (달성했을 때만 알려 줌 — 못 했을 땐 숫자 없음)
    if (r.chapter === A3_NC.chapter) a3NightclubClear(meta, r.loop || 1, r.stat?.innocents || 0);
    if (!r.a3?.chWpn) game.stat('nowpn');
    if (r.a3) r.a3.chWpn = false;
  }
  const got = mergeRunStats(meta, r);
  ggNote = ALPHA3_ON && !devSkipped(r) && ncClean ? (r.loop || 1) : 0;   // [goodguest] 결과 화면 한 줄 (trophyLine)
  saveMeta(meta);
  aiCtx = { kind: 'clear', ch: chapterLabel(r) };   // [aichat] 다음 아지트 한마디
  if (isArcade(r)) writeSave(r);   // [continue] 다음 챕터 시작 직전을 저장 (아지트에서 창을 닫아도, 다음 챕터에서 쓰러져도 거기부터)
  hubCont = !r.picked;   // [stagesel] 스테이지 선택 모드는 그 챕터 하나로 끝 (아케이드 모드만 다음 챕터로 이어 감)
  setScreen(`
    <div class="panel runend">
      <h1 class="win">${r.picked ? '스테이지 선택 — ' : ''}${chapterLabel(r)} 클리어!</h1>
      <div class="stats">
        <div>이번 챕터 골드 <b><i class="gc"></i>${gained}</b> <span class="dim">(보스 보너스 25 포함)</span></div>
        ${bonus ? `<div>보너스 스테이지 <span class="dim">${bonusLine(bonus)}</span></div>` : ''}
        ${runStats(r)}
      </div>
      ${trophyLine(got)}
      ${r.endingBranch ? `<div class="endunlock">${ENDING[r.endingBranch].unlockLines.map(t => `<div>${t}</div>`).join('')}<div>황금 대도끼가 무기 뽑기에 드물게 섞임</div>${r.a3End?.isTrue ? `<div><b>진 엔딩</b>${r.a3End.newly ? ' — 이제 펄리수와 전갈 로봇을 함께 데려갈 수 있음 (아지트 동료 선택)' : ''}</div>` : ''}</div>` : ''}
      <p class="dim">${r.picked ? '스테이지 선택 모드: 이 챕터로 끝. 골드는 아지트에 남습니다.' : '아지트에서 정비하고 다음 챕터로. 챕터가 오를수록 적이 강해집니다.'}</p>
      <button class="btn primary" data-act="hub">아지트로 (Enter)</button>
    </div>`);
}

function finishRun(win) {
  stopMusic();
  if (game.run?.lab) { leaveLab(); showTitle(); return; }   // 무기방은 기록·부품을 남기지 않음
  mode = 'result';
  const r = game.run;
  const gained = bankRun(0);
  meta.runs++;
  meta.bestStage = Math.max(meta.bestStage, r.stage + 1);
  if (!devSkipped(r)) meta.bestChapter = Math.max(meta.bestChapter || 0, (r.chapter || 1) - 1);   // [devch] 개발자 챕터 선택으로 건너뛴 판은 최고 챕터를 올리지 않음
  const got = mergeRunStats(meta, r);
  saveMeta(meta);
  hubCont = false;
  aiCtx = { kind: 'died' };   // [aichat]
  const cont = isArcade(r) ? loadSave() : null;   // [continue] 아케이드 판이면 저장된 챕터부터 이어서
  setScreen(`
    <div class="panel runend">
      <h1 class="lose">슈퍼 맥스 쓰러짐…</h1>
      <div class="stats">
        <div>도달 <b>${chapterLabel(r)} · STAGE ${r.stage + 1} / ${stageCount(game.run)}</b></div>
        ${runStats(r)}
        <div>획득 골드 <b><i class="gc"></i>${(r.banked || 0)}</b> <span class="dim">(이번 판 전체)</span></div>
      </div>
      ${trophyLine(got)}
      <p class="dim">죽어도 골드는 남습니다. ${cont ? `아지트에서 강화하고 ${saveLabel(cont)}부터 이어서.` : '아지트에서 슈퍼 맥스와 펄리수를 강화하고 처음부터 다시.'}</p>
      <div class="row rbtns">${cont ? `<button class="btn primary" data-act="cont">${saveLabel(cont)}부터 이어서 (Enter)</button>${cont.cpX ? ` <button class="btn ghost" data-act="cont0">${chapterLabel(null, cont.chapter, cont.loop)} 처음부터</button>` : ''} <button class="btn hubgo" data-act="hub">아지트로</button>` : '<button class="btn primary" data-act="hub">아지트로 (Enter)</button>'}${!DEV && r.picked > 1 && pickChapters().some(c => c.ch === r.picked) ? ` <button class="btn ghost" data-act="pickretry">CHAPTER ${r.picked} 다시</button>` : ''}${DEV ? ` <button class="btn ghost" data-act="devretry">이 챕터부터 다시 <small class="dim">(개발자 · ${chapterLabel(null, r.chapter || r.dev?.chapter || 1, r.loop || 1)})</small></button>` : ''}</div>
    </div>`);
}

// [uipulp] 일시정지 메뉴: 줄 목록(.pp-row) — 고른 줄 = 왼쪽 금 띠. ↑↓(W/S)로 옮기고 Enter로 고름, 마우스·터치는 바로 누름
let pauseSel = 0;   // 고른 줄 (소리·음악을 바꿔 다시 그려도 그 줄에 머묾)
function pauseRows() { return [...screen.querySelectorAll('.pausemenu .pp-row')]; }
function pauseMove(d) {
  const rows = pauseRows();
  if (!rows.length) return;
  pauseSel = (pauseSel + d + rows.length) % rows.length;
  rows.forEach((r, i) => r.classList.toggle('on', i === pauseSel));
  playSfx('ui');
}
// [ps5vis-r] 그래픽 V2 '재질·가독성' (config.js RENDER.v2): 켜고 끄면 바로 바뀜(다시 읽기 없음). 저장 pq_gfx2 — 테스터도 비교할 수 있게 개발자 모드가 아니어도 됨
function gfx2Label() { return !renderer.v2 ? '꺼짐' : renderer.software ? '켜짐 (가벼운 화면에선 차이 없음)' : renderer.v2Fail ? '켜짐 (이 기기에서 실패 — 예전 그래픽)' : '켜짐'; }
function toggleGfx2() { renderer.v2 = !renderer.v2; showBanner(`고사양 그래픽: ${gfx2Label()}`, 1.6); if (game.run?.lab) renderLabUI(); }
function togglePause() {
  if (mode === 'run') {
    mode = 'pause';
    const row = (a, label, key, i) => `<button class="pp-row${i === pauseSel ? ' on' : ''}${a === 'giveup' ? ' danger' : ''}" data-act="${a}" data-i="${i}"><span>${label}</span>${key ? `<kbd>${key}</kbd>` : ''}</button>`;
    setScreen(`<div class="panel pausemenu"><h1>일시정지</h1>
      <p class="ptac">${game.bot.scorpMate ? '전갈 로봇' : '펄리수'} 전술 <b>${game.bot.tacticDef.name}</b> <span class="dim">— ${game.bot.tacticDef.desc}</span></p>
      <div class="pmlist">${row('resume', '계속', 'Esc', 0)}${row('mute', `소리 전체 <em>${isMuted() ? '꺼짐' : '켜짐'}</em>`, 'M', 1)}${row('musicp', `음악 <em>${musicOn() ? '켜짐' : '꺼짐'}</em>`, 'N', 2)}${IS_MOBILE && fullLabel() ? row('fullscreen', fullLabel(), '', 3) : ''}${row('gfx2', `고사양 그래픽 <em>${gfx2Label()}</em>`, 'F9', IS_MOBILE && fullLabel() ? 4 : 3)}${row('giveup', '포기하고 정비소로', '', IS_MOBILE && fullLabel() ? 5 : 4)}</div>
      <div class="controls">${IS_MOBILE ? HELP_MOBILE : HELP_DESKTOP}</div></div>`);
    if (!IS_MOBILE) screen.querySelector('.pausemenu').addEventListener('mousemove', e => { const r = e.target.closest('.pp-row'); if (r && +r.dataset.i !== pauseSel) { pauseSel = +r.dataset.i; pauseRows().forEach((x, i) => x.classList.toggle('on', i === pauseSel)); } });
  } else if (mode === 'pause') {
    pauseSel = 0;
    mode = 'run';
    setScreen('');
  }
}

function showBanner(text, dur, err = false) {
  const b = $('banner');
  b.textContent = text;
  b.classList.toggle('err', err);   // 오류 알림: 작은 글씨·줄바꿈 (화면 밖으로 잘리지 않게)
  b.classList.remove('hidden');
  bannerT = dur;
}

// ------------------------------------------------------------ 입력 (메뉴)
screen.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-buy],[data-perk],[data-cls],[data-mate],[data-heat],[data-open],[data-equip],[data-title],[data-fund],[data-outfit],[data-fun]');   // [ending] data-fund
  if (!t) return;
  playSfx('ui');
  if (t.dataset.act === 'tallynext') { tallyNext(); return; }
  if (t.dataset.open) { openPanel(t.dataset.open); return; }
  if (t.dataset.equip) { toggleEquip(meta, t.dataset.equip); showHub(); return; }
  if (t.dataset.outfit != null && TR_ON) { const [part, id] = t.dataset.outfit.split(':'); setOutfit(meta, part, id || null); saveMeta(meta); applyOutfit(); showHub(); return; }   // [trophy2]
  if (t.dataset.fun && TR_ON) { toggleFun(meta, t.dataset.fun); saveMeta(meta); showHub(); return; }
  if (t.dataset.title) { meta.title = meta.title === t.dataset.title ? null : t.dataset.title; saveMeta(meta); showHub(); return; }
  if (t.dataset.mate) { meta.mate = t.dataset.mate === 'scorpion' ? 'scorpion' : t.dataset.mate === 'both' && ALPHA3_ON ? 'both' : 'pearl'; saveMeta(meta); showHub(`동료: ${mateOf(meta) === 'scorpion' ? '전갈 로봇' : '펄리수'}를 데려갑니다.`); return; }   // [scorpmate]
  if (t.dataset.cls) { meta.botClass = t.dataset.cls; saveMeta(meta); showHub(`펄리수를 ${BOT.classes[t.dataset.cls].name}으로 바꿨습니다.`); return; }
  if (t.dataset.heat) { meta.heat = Math.max(0, Math.min(heatMax(meta), (meta.heat || 0) + +t.dataset.heat)); saveMeta(meta); showHub(); return; }
  if (t.dataset.buy) { if (buyUpgrade(meta, t.dataset.buy)) showHub('업그레이드 완료!'); return; }
  if (t.dataset.fund) { const lv = ncFundLevel(meta); if (investFund(meta, t.dataset.fund === 'all' ? Infinity : +t.dataset.fund)) showHub(ncFundLevel(meta) > lv ? `나이트클럽이 커졌다: ${NC_FUND.levels[ncFundLevel(meta) - 1].name}` : '나이트클럽 발전 기금에 투자했다.'); return; }   // [ending]
  if (t.dataset.perk) { choosePerk(+t.dataset.perk); return; }
  act(t.dataset.act);
});


hubUI.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-open]');
  if (!t) return;
  playSfx('ui');
  if (t.dataset.open) { openPanel(t.dataset.open); return; }
  act(t.dataset.act);
});

function act(a) {
  if (a !== 'reset') resetArmed = false;
  if (/^devch\d$/.test(a)) { startDevChapter(+a.slice(5)); return; }   // [devch] 개발자 챕터 선택 버튼
  if (/^pickch\d$/.test(a)) { startPickChapter(+a.slice(6)); return; }
  if (a === 'stagesel') { showStageSelect(mode === 'hub' ? 'hub' : 'title'); return; }   // [stagesel]
  if (a === 'stageback') { stageBack(); return; }
  if (a === 'cont') { if (!continueSaved()) showHub(); return; }   // [continue] 이어서 하기
  if (a === 'cont0') { if (!continueSaved(true)) showHub(); return; }   // [midsave] 중간 저장을 두고 그 챕터 처음부터
  if (a === 'fresh') { startFresh(); return; }   // [continue] 처음부터 하기 (저장 지움)   // [chselect] 깬 챕터 고르기
  if (a === 'tutagain') { startTutorialRun('hub'); return; }   // [tutmain] 아지트 '튜토리얼 다시 하기'
  if (a === 'pickretry') { startPickChapter(game.run?.picked ?? 1); return; }   // [chselect] 쓰러짐 화면 '이 챕터부터 다시'
  if (a === 'devretry') { startDevChapter(game.run?.chapter || game.run?.dev?.chapter || 1, game.run?.loop || 1); return; }   // [devch] 쓰러짐 화면 '이 챕터부터 다시'
  switch (a) {
    case 'hub': panel = null; showHub(); break;
    case 'close': panel = null; showHub(); break;
    case 'lab': if (DEV) startLab(); break;
    case 'start':
      if (mode === 'hub' && hubCont && game.run) { leaveHub(); setScreen(''); hubCont = false; const go = () => { mode = 'run'; game.continueRun(computeStats(meta)); hud.classList.remove('hidden'); }; if (game.run.resumeCp) go(); else chapterCuts(nextChapter(game.run).chapter, go); }   // [chcuts] 다음 챕터 컷신 → 이어서 · [midsave] 중간 저장에서 이어서면 컷신 없이
      else if (mode === 'title') startFromTitle();
      else startRun();
      break;
    case 'resume': togglePause(); break;
    case 'mute': setMuted(!isMuted()); syncMusicMute(); mode = 'run'; togglePause(); break;
    case 'musicp': setMusicOn(!musicOn()); mode = 'run'; togglePause(); break;   // 일시정지 메뉴: 음악만 끄기/켜기
    case 'gfx2': toggleGfx2(); mode = 'run'; togglePause(); break;
    case 'music': toggleMusic(); break;   // 타이틀 ♪ 버튼
    case 'fullscreen':   // [fullscreen] 안드로이드 = 켜기/끄기, 아이폰 = 홈 화면 추가 안내 (글씨는 pqfullscreen 알림이 오면 다시 그림)
      if (FS_OK) toggleFull(); else showBanner('사파리 아래 공유 버튼 → 홈 화면에 추가 → 그 아이콘으로 열면 전체 화면', 4);
      break;
    case 'giveup':
      pauseSel = 0;
      if (game.bonus && !game.bonus.done) { mode = 'run'; setScreen(''); game.bonus.skip(); break; }   // 보너스 스테이지: 건너뛰기만 (챕터 클리어는 그대로)
      if (game.run?.lab) { leaveLab(); showTitle(); break; } game.running = false; finishRun(false); break;
    case 'reset':
      if (resetArmed) { resetArmed = false; meta = resetMeta(); applyOutfit(); clearSave(); hubCont = false; showHub('기록을 초기화했습니다.'); }
      else { resetArmed = true; showHub('한 번 더 누르면 골드·업그레이드·전갈 해금·엔딩 기록이 모두 지워집니다 (완전 초기화).'); }
      break;
  }
}

// [menunav] 콘솔식 메뉴 이동 — 아지트(창 안 포함)·특성 고르기 (2026-12-12 사용자 "일반적인 콘솔게임처럼")
//  방향키·WASD = 옮기기(화면에서 그 방향으로 가장 가까운 버튼), J·Enter·Space = 선택(콘솔 A), K·Esc·Backspace = 뒤로(콘솔 B — 창 닫기)
//  막 들어온 화면은 잠깐 선택을 받지 않음(싸우다 J를 연타하던 손에 특성이 저절로 골라지지 않게 — 사람은 착각하기 쉬움)
function navScope() { return mode === 'perk' ? screen.querySelector('.perks') : mode === 'hub' ? (panel ? screen.querySelector('.panel') : hubUI) : null; }
function navItems() {
  const s = navScope(); if (!s) return [];
  return [...s.querySelectorAll(mode === 'perk' ? '.perk' : 'button')].filter(b => !b.disabled && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
}
function navSet(el, scroll = false) {
  if (navEl && navEl !== el) navEl.classList.remove('kbsel');
  navEl = el || null;
  if (!navEl) return;
  navEl.classList.add('kbsel'); navIdx = navItems().indexOf(navEl);
  if (scroll) navEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
function navCur() { return navEl && navEl.isConnected && navItems().includes(navEl) ? navEl : null; }
function navRefresh() {
  if (IS_MOBILE) return;   // 휴대폰은 터치로만
  const key = mode + ':' + (mode === 'hub' ? panel || '' : '');
  if (key !== navKey) {
    const fresh = !navKey.startsWith(mode + ':');   // 다른 화면에서 막 들어옴
    if (key.startsWith('hub:') && navKey === 'hub:') navBack = navIdx;   // 창을 연 버튼 기억 → 닫으면 그 버튼으로
    navIdx = key === 'hub:' && navKey.startsWith('hub:') ? navBack : -1;
    if (fresh) { navBack = -1; navLock = performance.now() + (NAV_LOCK[mode] ?? 0); }
    navKey = key;
  }
  const it = navItems(); navEl = null;
  navSet(it[navIdx] ?? (mode === 'hub' && !panel ? hubUI.querySelector('.hgo') : null) ?? it[0]);
}
function navMove(dx, dy) {
  const it = navItems(); if (!it.length) return;
  const cur = navCur();
  if (!cur) { navRefresh(); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = Infinity;
  for (const b of it) {
    if (b === cur) continue;
    const r = b.getBoundingClientRect(), vx = r.left + r.width / 2 - ax, vy = r.top + r.height / 2 - ay;
    const along = vx * dx + vy * dy; if (along <= 2) continue;   // 그 방향에 있는 것만
    const side = Math.abs(vx * dy) + Math.abs(vy * dx), sc = along + side * 2.5;   // 옆으로 벗어난 만큼 멀게 침
    if (sc < bs) { bs = sc; best = b; }
  }
  if (!best && mode === 'perk') best = it[(it.indexOf(cur) + (dx + dy > 0 ? 1 : -1) + it.length) % it.length];   // 특성 줄은 끝에서 돌아감
  if (best) { navSet(best, true); playSfx('ui'); }
}
function navOk() {
  if (performance.now() < navLock) return;
  const cur = navCur();
  if (cur) { cur.click(); return; }
  if (mode === 'hub' && !panel) act(!hubCont && loadSave() ? 'cont' : 'start');   // [continue]
}
function navCancel() { if (mode === 'hub' && panel) { panel = null; showHub(); } }
for (const el of [screen, hubUI]) el.addEventListener('mousemove', e => {   // 마우스를 '움직여' 올린 버튼이 고른 버튼 (키보드와 마우스를 섞어도 하나만 빛남) — 화면이 바뀌어 가만히 있던 커서 밑에 버튼이 와도 고르지 않음(Enter가 엉뚱한 버튼을 누르지 않게)
  if (IS_MOBILE || (mode !== 'hub' && mode !== 'perk')) return;
  const b = e.target.closest('button'); if (b && b !== navEl && navItems().includes(b)) navSet(b);
});
const NAV_DIR = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };

addEventListener('keydown', e => {
  if (!booted) return;   // [bootbar] 로딩 중엔 키를 받지 않음
  if (e.repeat) return;
  if (e.code === 'KeyP') {
    const order = [1, 2, 3, 4];
    renderer.pixelScale = order[(order.indexOf(renderer.pixelScale) + 1) % order.length];
    showBanner(`픽셀 크기 x${renderer.pixelScale}`, 1);
  }
  if (e.code === 'F9') { e.preventDefault(); if (mode === 'pause') { toggleGfx2(); mode = 'run'; togglePause(); } else toggleGfx2(); return; }   // [ps5vis] 그래픽 V2 켬/끔 (어디서나)
  if (e.code === 'Escape' && mode === 'stagesel') { stageBack(); return; }   // [stagesel]
  if ((mode === 'hub' || mode === 'perk') && !IS_MOBILE && !e.ctrlKey && !e.altKey && !e.metaKey) {   // [menunav]
    if (NAV_DIR[e.code]) { e.preventDefault(); navMove(...NAV_DIR[e.code]); return; }
    if (['Enter', 'Space', 'KeyJ'].includes(e.code)) { e.preventDefault(); navOk(); return; }
    if (['Escape', 'Backspace', 'KeyK'].includes(e.code)) { e.preventDefault(); navCancel(); return; }
  }
  if (e.code === 'Escape') { if (mode === 'hub' && panel) { panel = null; showHub(); } else togglePause(); }
  if (e.code === 'KeyH' && mode === 'run' && !game.run?.lab) setHelpOff(!helpOff);   // [helpbar] H = 조작법 띠 켜기/끄기 (튜토리얼은 첫 스테이지가 끝나면 저절로 사라짐)
  if (e.code === 'KeyN') toggleMusic();
  if (e.code === 'KeyM') { setMuted(!isMuted()); syncMusicMute(); showBanner(isMuted() ? '소리 꺼짐' : '소리 켜짐', 1); }
  if (mode === 'pause' && ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'].includes(e.code)) pauseMove(e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 1);   // [uipulp] 일시정지 줄 옮기기
  if (e.code === 'Enter') {
    if (mode === 'pause') { e.preventDefault(); pauseRows()[pauseSel]?.click(); return; }
    if (mode === 'title') startFromTitle();
    else if (mode === 'result') { const pb = screen.querySelector('.runend [data-act="cont"]'); if (pb) { pb.click(); return; } panel = null; showHub(); }   // [continue] 쓰러짐 화면 Enter = 이어서
    else if (mode === 'tally') tallyNext();
    else if (mode === 'hub' && !panel) act(!hubCont && loadSave() ? 'cont' : 'start');   // [continue]
  }
  if (mode === 'perk' && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) choosePerk(+e.code.slice(5) - 1);
  if (mode === 'run' && game.run?.lab && e.code === 'Minus') labOption('hitstop');
  if (mode === 'run' && game.run?.lab && e.code === 'BracketLeft') labOption('punchy');
  if (mode === 'run' && game.run?.lab && e.code === 'F7') { e.preventDefault(); labOption('herovis'); }   // [herovis] F7 = 주인공 표시 켬/끔
  if (mode === 'run' && game.run?.lab && e.code === 'F8') { e.preventDefault(); labOption(e.shiftKey ? 'fxdemo' : 'firefx'); }   // [firefx] F8 = 새/예전 불·폭발 이펙트 · Shift+F8 = 크기별 폭발 시험
  if (mode === 'run' && game.run?.lab && e.code === 'BracketRight') labOption(e.shiftKey ? 'hitassist' : 'hitfeel');
  if (mode === 'run' && game.run?.lab && e.code === 'Backslash') labOption(e.shiftKey ? 'mortal' : 'fire');
  if (DEV && mode === 'run' && !game.run?.lab && e.code === 'Backslash' && e.shiftKey) setGod(!game.god);   // [godmode] 본 게임 무적 켬/끔
  if (mode === 'run' && game.run?.lab && e.code === 'Semicolon' && !e.shiftKey) labOption('scream');
  if (mode === 'run' && game.run?.lab && e.code === 'Semicolon' && e.shiftKey) labOption('laugh');   // [ncfoes] 여전사 웃음 목소리 고르기
  if (mode === 'run' && game.run?.lab && e.code === 'Period' && !e.shiftKey) labOption('aggro');
  if (mode === 'run' && game.run?.lab && e.code === 'Period' && e.shiftKey) labOption('fvoiceTest');   // [fvoice] 여성 목소리 들어 보기
  if (mode === 'run' && game.run?.lab && e.code === 'Comma' && e.shiftKey) labOption('fvoice');   // [fvoice] 여성 목소리 켬/끔
  if (mode === 'run' && game.run?.lab && e.code === 'KeyF') labOption('floors');
  if (mode === 'run' && game.run?.lab && e.code === 'KeyY') labOption('btrage');   // 강철 가면 도살자 바로 격노
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyQ') labOption(e.shiftKey ? 'rpboss' : 'queen');   // [rpboss] Shift+Q = 뮤턴트 두목 소환
    // [queen] 지옥 나이트클럽 여왕 소환
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyR') labOption(e.shiftKey ? 'rpexo' : 'qnrage');   // [rpboss] Shift+R = 두목 바로 2차전(외골격)
    // [queen] 여왕 바로 격노
  if (mode === 'run' && game.run?.lab && e.code === 'KeyG' && e.shiftKey) { labOption('gunPlasma'); return; }   // [plasma]
  if (mode === 'run' && game.run?.lab && e.code === 'KeyG') labOption('trial');
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'Home') labOption('rpark');
  if (e.code === 'Tab' && game.tut && mode === 'run') { e.preventDefault(); tutSkip(); return; }   // [tutskip] 튜토리얼 건너뛰기
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyH') labOption('tutlevel');   // [tutlevel] 튜토리얼 레벨 시험판
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'End') labOption(e.shiftKey ? 'cvshock' : 'cavern');   // [cavern] End = 대공동 시험장(안에서는 다음 장치) · Shift+End = 웅덩이 감전 시험   // [robotpark] 뮤턴트 로봇 공장 시험 플레이
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyO') labOption('club');   // [nightclub] 지옥 나이트클럽 시험 플레이
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyV') labOption(e.shiftKey ? 'foeshow' : 'foes');   // [foeshow] Shift+V = 적 작전 연기 켜기/끄기   // [foes] 공장 적 소환
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyE' && !e.shiftKey) labOption('ncfoes');
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyZ') labOption(e.ctrlKey ? 'scorpUp' : e.shiftKey ? 'mateReset' : 'mate');
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyC' && e.shiftKey) labOption('chcuts');   // [chcuts] 챕터 시작 컷신
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyX') labOption(e.shiftKey ? (e.ctrlKey ? 'endingTrue' : 'ending') : 'mateEnd');   // [ending] X = 인간형 펄리수 / BFG 전갈, Shift+X = 엔딩 보기   // [scorpmate] Z = 동료 바꾸기, Shift+Z = 전갈 해금 초기화
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'Insert') { e.preventDefault(); labOption(e.shiftKey ? 'beastMob' : 'beast'); }   // [beast] 고철 짐승 소환
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'Delete') { e.preventDefault(); labOption(e.shiftKey ? 'tgdGround' : 'tgd'); }   // [tgdragon] 트리플 골든 드래곤
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'PageDown') { e.preventDefault(); labOption('lzfoes'); }   // [lizard] 황금 리자드맨 소환 순환
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyT') labOption(e.shiftKey ? 'rpscorp' : 'rpfoes');   // [rpfoes] T = 로봇 공장 적 소환 순환, Shift+T = 빈 전갈
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyE' && e.shiftKey) labOption('ncacro');   // [acro] 여전사 체술 켜고 끄기   // [ncfoes] 나이트클럽 적 소환
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'KeyU') labOption('traps');   // [traps] 공장 함정 세우기
  if (mode === 'run' && game.run?.lab && e.code === 'PageUp') labOption('goldaxe');   // [goldaxe] 황금 대도끼 해금 켬/끔 (시험용)
  if (mode === 'run' && game.run?.lab && e.code === 'Quote' && !e.shiftKey) labOption('taunt');
  if (mode === 'run' && game.run?.lab && e.code === 'Quote' && e.shiftKey) labOption('whipTest');   // [whipsfx] 채찍 소리 들어 보기
  if (mode === 'run' && game.run?.lab && e.code === 'Slash' && !e.shiftKey) labOption('rechits');
  if (mode === 'run' && game.run?.lab && e.code === 'Slash' && e.shiftKey) labOption('whip');   // [whipsfx] 채찍 소리 고르기
  if (mode === 'run' && game.run?.lab && e.code === 'Backquote') labOption('toggle');
  if (mode === 'run' && game.run?.lab && e.code === 'Comma' && !e.shiftKey) labOption('kiai');   // 옵션 창 접기/펼치기
  if (mode === 'run' && game.run?.lab && !game.bonus && e.code === 'Equal') labOption(e.shiftKey ? 'bike' : 'bonus');
  if (mode === 'run' && game.run?.lab && e.shiftKey && /^Digit\d$/.test(e.code)) { const n = +e.code.slice(5); labOption(n === 5 ? 'gunTest' : n === 0 ? 'elecTest' : GUNSFX_KEYS[n < 5 ? n - 1 : n - 2][0]); return; }   // [gunsfx][elecsfx] Shift+1~4 총소리 종류 · Shift+5 총소리 들어 보기 · Shift+6~9 전기 종류 · Shift+0 전기 들어 보기
  if (mode === 'run' && game.run?.lab && !game.bonus && ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'].includes(e.code)) labOption(e.code === 'Digit0' ? 'boss' : ['attack', 'count', 'infinite', 'rage', 'puddle', 'model', 'light', 'hq', 'crt'][+e.code.slice(5) - 1]);
});

// ------------------------------------------------------------ HUD
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function setWidth(id, ratio) {
  const v = Math.max(0, Math.min(1, ratio)) * 100;
  const key = id + 'w';
  if (Math.abs((hudCache[key] ?? -1) - v) > 0.2) { hudCache[key] = v; $(id).style.width = v + '%'; }
}
// [uipulp] 체력바 뼈색 '방금 깎인 양' (id-trail): 체력이 줄면 잠깐 멈췄다가(HUD_TRAIL.delay) 천천히 따라 내려감, 늘면 바로 맞춤
const hpTrail = {};
function trailBar(id, ratio, dt) {
  ratio = Math.max(0, Math.min(1, ratio));
  const t = hpTrail[id] ??= { v: ratio, wait: 0, last: ratio };
  if (ratio < t.last - 1e-4) t.wait = HUD_TRAIL.delay;
  t.last = ratio;
  if (ratio >= t.v) t.v = ratio;
  else if ((t.wait -= dt) <= 0) t.v = Math.max(ratio, t.v - HUD_TRAIL.speed * dt);
  setWidth(id + '-trail', t.v);
}

function updateHud(dt) {
  if (DEV) godBtn.style.display = game.run && !game.run.lab ? '' : 'none';   // [godmode] 무기방엔 따로 있음(Shift+\ 무적 끄기)
  {
    const bon = game.bonus && !game.bonus.done ? game.bonus : null;
    const main = bon ? (IS_MOBILE ? null : (bon.hud?.()?.hint ?? 'W/S 차선 · D 가속 · A 감속')) : HELP_BASE;   // 보너스 = 그 스테이지 조작법 (휴대폰은 버튼에 쓰여 있음)
    if (main !== null && helpMain.dataset.k !== main) { helpMain.dataset.k = main; helpMain.innerHTML = main; }
    if (HELP_TIPS.length) { const tip = bon ? '' : '팁: ' + HELP_TIPS[Math.floor(performance.now() / 7000) % HELP_TIPS.length]; if (helpTip.textContent !== tip) helpTip.textContent = tip; }
    helpTip.style.display = bon || tutor ? 'none' : '';   // 튜토리얼 중엔 팁 줄은 빼고 조작키만
    helpBar.classList.toggle('hidden', !(mode === 'run' || mode === 'pause') || helpOff || !!game.run?.lab || main === null);
  }
  updateTutorial(dt);
  updateAiBox();   // [tutlevel]
  { const f = game.bonus && !game.bonus.done ? (game.bonus.fade || 0) : 0; if (bikeFade.dataset.f !== String(f)) { bikeFade.dataset.f = String(f); bikeFade.style.opacity = String(f); bikeFade.style.display = f > 0 ? '' : 'none'; } }   // [bikeclimb] 꼭대기에서 튀어 오르며 암전
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.add('hidden'); }
  const bonus = game.bonus && !game.bonus.done ? game.bonus : null;
  { const on = !!bonus && mode === 'run' && !game.run?.lab && !bonus.reason && !!meta.bonusClear?.[bonus.kind || 'road']; if (bonusSkip.dataset.on !== String(on)) { bonusSkip.dataset.on = String(on); bonusSkip.style.display = on ? '' : 'none'; } }   // [bonusskip]
  hud.classList.toggle('bonus', !!bonus);
  hud.classList.toggle('lab', !!game.run?.lab);   // [uipulp] 무기방: 휴대폰에선 정보 줄·보스 바 자리를 옮김 (ui_hud.css)
  $('bonus-hud').classList.toggle('hidden', !bonus || (mode !== 'run' && mode !== 'pause'));
  if (touch) {
    touch.show(mode === 'run');
    touch.setDriving?.(!!bonus, bonus?.kind);   // [bikeclimb] 오토바이는 공격·점프·도발 버튼을 남김
    if (mode === 'run') {
      const p = game.player;
      touch.setGrabLabel(p.carry || p.weapon ? '던지기' : '줍기');
    }
  }
  if (mode !== 'run' && mode !== 'pause') return;
  if (bonus) {   // 보너스 스테이지 HUD: 차 체력 칸·깔아뭉갠 수·상자·진행 막대 (작은 정보만)
    const h = bonus.hud();
    setText('bh-hp', '■'.repeat(Math.min(h.hp, h.max)) + '□'.repeat(Math.max(0, h.max - h.hp)));
    setText('bh-count', h.line ?? `깔아뭉갬 ${h.kills} · 상자 ${h.crates} · 드럼통 ${h.barrels}${h.streak >= 3 ? ` · ${h.streak}연속` : ''}`);   // [bikeclimb] 오토바이는 자기 줄
    setText('bh-biker', h.sub ?? (h.biker != null ? `폭주족까지 ${h.biker}m` : ''));
    setWidth('bh-prog', h.prog);
    setText('scrap-n', String(Math.floor(game.run.scrap)));
    setText('bh-name', h.name ?? '캐딜락');   // [bikeclimb]
    setText('bh-hint', h.hint ?? 'W/S 차선 · D 가속 · A 감속');
    setText('stage-info', `${h.title ?? '보너스 스테이지 · 캐딜락 돌진'} · ${Math.round(h.speed * 3.6)} km/h`);
    return;
  }
  const p = game.player, b = game.bot;
  setWidth('hp-player', p.hp / p.maxHp);
  trailBar('hp-player', p.hp / p.maxHp, dt);   // [uipulp]
  setWidth('hp-bot', b.hp / b.maxHp);
  setText('hp-player-t', `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`);
  {  // 광폭 게이지: 평소엔 채워지는 양, 광폭 중엔 남은 양(마를 때까지)
    const rg = p.berserk ? p.berserkT / BERSERK.duration : p.rage;
    setWidth('rage-fill', Math.max(0, Math.min(1, rg)));
    const rb = $('rage-bar'); rb.classList.toggle('on', !!p.berserk); rb.classList.toggle('full', !!p.berserk); rb.classList.toggle('cd', p.rageCd > 0);
    $('rage-vig').style.opacity = p.berserk ? String(BERSERK.vignette * (0.8 + 0.2 * Math.sin(performance.now() / 160))) : '0';
  }
  setText('weapon', p.grabbing ? '적을 번쩍 듦 (J 내동댕이 · L 던지기)' : p.carry?.kind === 'barrel' ? '폭탄 드럼통 (J/L 던지기)' : p.carry?.kind === 'moto' ? '오토바이 (J/L 던지기 — 폭발!)' : p.carry ? (p.carry.limb ? `${CARRY_NAME[p.carry.part] ?? '조각'} (${p.carry.dur}) J 휘두르기 · L 던지기` : `${CARRY_NAME[p.carry.part] ?? '조각'} 들고 있음 (J/L 던지기)`) : p.weapon ? `${WEAPONS[p.weapon.type].name} (${WEAPONS[p.weapon.type].ammo ? '탄 ' : WEAPONS[p.weapon.type].fuel ? '연료 ' : ''}${WEAPONS[p.weapon.type].noWear ? '∞' : p.weapon.dur})` : '맨손');   // [goldtrophy] 내구도 없는 무기는 ∞
  setText('bot-name', b.scorpMate ? (b.bfg ? '전갈 로봇 BFG' : '전갈 로봇') : b.pearlAndroid ? '인간형 펄리수 · 채찍' : `펄리수 Lv${botLevel(meta)}`);   // [scorpmate]   // [ending]
  setText('tactic', b.state === 'ko' ? `수리 중 ${Math.ceil(b.koT)}s` : game.rescuePending ? '구조 중!' : b.tacticDef.name);
  setText('scrap-n', String(Math.floor(game.run.scrap)));
  const z = game.stage.zones.length;
  { const mt = document.querySelector('#hud .unit.mate'); if (mt) mt.style.display = game.run.tutorial ? 'none' : ''; }   // [tutmain] 튜토리얼엔 펄리수가 없으니 동료 칸도 숨김
  if (game.run.tutorial) setText('stage-info', `튜토리얼 · ${TUT_LEVEL.title}`); else
  if (game.run.lab) setText('stage-info', `무기방 (개발자) · 적 공격 ${game.lab.attack ? '켬' : '끔'} · 적 ${game.lab.count}명`); else
  setText('stage-info', `${chapterLabel(game.run)} · STAGE ${game.run.stage + 1}/${stageCount(game.run)} · ${game.stage.biome.name} · 구역 ${Math.min(game.zoneIdx + 1, z)}/${z}`);
  setText('ptitle', game.stats.title ? `「${game.stats.title}」 ` : '');
  const boss = game.enemies.find(e => e.isBoss && !e.dead) ?? game.enemies.find(e => e.def?.beast && !e.dead && e.onScreen?.(1));   // [beast] 고철 짐승도 보스 체력바
  $('boss').classList.toggle('hidden', !boss);
  if (boss) { setText('boss-name', boss.def.name); setWidth('hp-boss', boss.hp / boss.maxHp); trailBar('hp-boss', boss.hp / boss.maxHp, dt); }   // [uipulp] 보스도 뼈색 조각
  $('go').classList.toggle('hidden', !(game.goT > 0 && Math.floor(game.time * 3) % 2 === 0));
  const c = $('combo');
  c.classList.toggle('hidden', game.combo < 2);
  if (game.combo >= 2) setText('combo', `${game.combo} HIT`);
  $('perks-hud').textContent = [...game.run.perks].map(id => PERKS.find(x => x.id === id).name).join(' · ');
}

// 아지트 버튼을 3D 장면 속 위치에 붙임
// [aichat] 아지트 시스템 AI 말풍선 (config.js AI_CHAT — 대사는 사용자가 고친 것)
const aiChat = document.createElement('div');
aiChat.id = 'aichat'; aiChat.className = 'hidden';
aiChat.innerHTML = '<div class="ac-name">시스템 AI</div><div class="ac-text"></div>';
$('stage').appendChild(aiChat);
const aiChatText = aiChat.querySelector('.ac-text');
let aiLine = '', aiT = 0, aiWait = 0, aiCtx = null;   // 지금 대사 · 뜬 뒤 지난 시간 · 뜨기까지 남은 시간 · 다음 아지트 방문의 상황(died/clear/cont)
const aiPick = v => (Array.isArray(v) ? v[IS_MOBILE ? 1 : 0] : v);
function aiRecent() { try { return JSON.parse(localStorage.getItem('pq_ai_recent') || '[]'); } catch { return []; } }
function aiChoose(ctxOk) {
  const C = AI_CHAT, rec = aiRecent(), ctx = [];
  if (ctxOk && TR_ON && meta.tr?.owed > 0) { const n = meta.tr.owed; meta.tr.owed = 0; saveMeta(meta); return TROPHY_REWARD.owedLine.replace('{n}', n.toLocaleString()); }   // [trophy2] 예전 저장 소급 골드 알림 (한 번)
  if (ctxOk && aiCtx) ctx.push(...(C.ctx[aiCtx.kind] || []).map(t => t.replace('{ch}', aiCtx.ch || '')));
  if (ctxOk && !meta.runs && !meta.wins) ctx.push(...C.ctx.first);
  if (meta.scrap >= C.rich) ctx.push(...C.ctx.rich);
  const pool = ctx.length && Math.random() < C.ctxP ? ctx : Math.random() < C.jokeP ? C.jokes : C.tips;
  const all = pool.map(aiPick), fresh = all.filter(t => !rec.includes(t));
  const pick = (fresh.length ? fresh : all)[Math.floor(Math.random() * (fresh.length || all.length))];
  try { localStorage.setItem('pq_ai_recent', JSON.stringify([pick, ...rec.filter(t => t !== pick)].slice(0, C.recent))); } catch {}
  return pick;
}
function aiSay(ctxOk = false) { aiLine = aiChoose(ctxOk); aiT = 0; aiChatText.textContent = ''; aiChat.classList.remove('pop'); void aiChat.offsetWidth; aiChat.classList.add('pop'); }
function aiChatEnter() { aiWait = AI_CHAT.delay; aiLine = ''; }
aiChat.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); playSfx('ui'); aiSay(false); aiWait = 0; });   // 누르면 다음 한마디
let aiClock = 0;
function updateAiChat() {
  const now = performance.now(), dt = Math.min(.5, aiClock ? (now - aiClock) / 1000 : 0); aiClock = now;   // 실제 시간 (느린 화면에서도 정해진 초만큼)
  const on = mode === 'hub' && !panel;
  if (on && aiWait > 0 && (aiWait -= dt) <= 0) { aiSay(true); aiCtx = null; }
  if (on && aiLine) aiT += dt;
  const show = on && aiLine && aiT < AI_CHAT.dur;
  aiChat.classList.toggle('hidden', !show);
  if (!show) return;
  const n = Math.min(aiLine.length, Math.floor(aiT * AI_CHAT.typeCps));
  if (aiChatText.textContent.length !== n) aiChatText.textContent = aiLine.slice(0, n);
  aiChat.classList.toggle('fade', aiT > AI_CHAT.dur - .6);
}

function placeHubButtons() {
  const st = $('stage'), W = st.clientWidth, H = st.clientHeight, A = hub3().anchors();
  for (const b of hubUI.querySelectorAll('[data-anchor]')) {
    let [x, y] = hub3().project(A[b.dataset.anchor], W, H);
    const hw = b.offsetWidth / 2 + 4; if (W > hw * 2) x = Math.min(Math.max(x, hw), W - hw);   // [uipulp] 좁은 화면에서 이름표가 화면 밖으로 나가지 않게
    b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;   // [uipulp] 이름표 아래 금색 지시선 끝(점)이 물건 자리에 닿게
  }
  if (!aiChat.classList.contains('hidden')) {   // [aichat] 말풍선: 꼬리 끝이 AI 머리 위, 화면 밖으로 안 나가게
    const [x, y] = hub3().project(A.ai, W, H), w = aiChat.offsetWidth, h = aiChat.offsetHeight;
    let left = Math.min(Math.max(x - w * .82, 6), W - w - 6), top = Math.max(y - h, 6);
    // [hubmobile] 물건 이름표(주인공 단련·펄리수 등)와 겹치면 가장 가까운 빈자리로 비켜 감 (옆 → 위)
    const sr = st.getBoundingClientRect(), labs = [...hubUI.querySelectorAll('.hbtn .hl')].map(e => e.getBoundingClientRect()).map(r => [r.left - sr.left, r.top - sr.top, r.right - sr.left, r.bottom - sr.top]);
    const mt = aiChat.offsetTop, hits = (l, t) => labs.some(([a, b, c, d]) => l < c + 8 && a < l + w + 8 && t + mt < d + 2 && b < t + mt + h + 2);   // mt = 말풍선 margin-top
    if (hits(left, top)) {
      let best = null;
      for (let dy = 0; dy <= 70 && !best; dy += 6) for (let l = x - w - 40; l <= x - 14; l += 4) {   // 왼쪽으론 조금 더 (꼬리는 끝에 붙음)
        const L = Math.min(Math.max(l, 6), W - w - 6), T = Math.max(top - dy, 6);
        if (!hits(L, T) && (!best || Math.abs(L - left) < Math.abs(best[0] - left))) best = [L, T];
      }
      if (best) [left, top] = best;
    }
    aiChat.style.transform = `translate(${left}px, ${top}px)`;
    aiChat.style.setProperty('--tail', `${Math.min(Math.max(x - left, 14), w - 14)}px`);
  }
}

// ------------------------------------------------------------ 루프
let last = performance.now();
// [nofreeze] 한 프레임에서 오류가 나도 루프가 끊기지 않게: 다음 프레임을 먼저 예약하고, 오류는 콘솔·localStorage(pq_last_errors, 최근 5개)에 남김.
//  같은 오류가 매 프레임 반복돼도 기록은 한 번만. 개발자 모드면 화면 아래 작은 글씨로 알림
const errSeen = new Set();
function reportFrameError(e) {
  const msg = String(e?.stack || e).split('\n').slice(0, 4).join(' | ');
  if (errSeen.has(msg)) return;
  errSeen.add(msg);
  console.error('[nofreeze] 프레임 오류', e);
  try { const L = JSON.parse(localStorage.getItem('pq_last_errors') || '[]'); L.push({ t: new Date().toISOString(), mode, msg }); localStorage.setItem('pq_last_errors', JSON.stringify(L.slice(-5))); } catch {}
  if (DEV) {   // 개발자 모드: 오류 내용 + 처음 난 파일:줄 (스크린샷으로 원인을 바로 찾게)
    const at = (String(e?.stack || '').match(/\/js\/([\w.]+\.js):(\d+)/) || []).slice(1).join(':');
    showBanner('오류 기록됨: ' + String(e?.message || e).slice(0, 70) + (at ? ' @ ' + at : ''), 6, true);
  }
}
// 화면을 잃었으면 (휴대폰 그래픽 메모리 부족) 알림: 새로 고침해야 다시 그려짐
window.addEventListener('pq-context-lost', () => showBanner('그래픽 메모리가 부족해 화면이 멈췄습니다 — 새로 고침해 주세요', 30, true));
function frame(now) {
  requestAnimationFrame(frame);
  try { frameBody(now); } catch (e) { reportFrameError(e); try { input.endFrame(); } catch {} }
}
function frameBody(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // 전기톱을 돌리는 동안 엔진 소리 / 화염 스프레이를 쏘는 동안 '쏴아아' 반복음 (예전엔 화염 스프레이에도 전기톱 엔진 소리가 났음)
  const pa = game.player?.attack, holding = mode === 'run' && !!pa?.def.hold && pa.t >= pa.def.startup && pa.t < pa.def.startup + pa.def.active;
  const sawOn = holding && !pa.def.flame;
  game.sawGrindT = Math.max(0, (game.sawGrindT || 0) - dt);
  game.sawRecOn = sawRec(sawOn, game.sawGrindT > 0);   // 전기톱 녹음: 도는 소리 + 적에 닿아 있으면 갈리는 소리 (못 불러왔으면 예전 합성 엔진음)
  sawLoop(sawOn && !game.sawRecOn);
  game.flameRec = flameLoop(holding && !!pa.def.flame && !game.player.weapon?.empty);   // 켜졌으면 틱마다 내던 예전 합성 불 소리는 생략
  const bc = game.bonus && !game.bonus.done && !game.bonus.car.wreck ? game.bonus.car : null;   // 캐딜락 엔진 소리 (속도에 따라 높아짐)
  engineLoop(mode === 'run' && !!bc, bc ? bc.v / 16.5 : 0);
  bladeLoop(mode === 'run' && !!bc && BONUS_ROAD.saw.on && game.bonus.kind !== 'bike', bc ? bc.v / 16.5 : 0);   // 캐딜락 톱날 윙윙
  gunElecTick(game, dt, mode === 'run');   // [gunsfx][elecsfx] 총열 '위잉'·전기 바닥 '지지직'·감전 지글 (게임이 멈추면 고리를 끔)
  if (mode === 'tally') updateTally();
  if (mode === 'run') {
    if (game.update(dt)) input.endFrame();
  } else {
    input.endFrame();
    if (mode !== 'pause' && mode !== 'perk' && mode !== 'bossintro' && game.stage) {
      game.time += dt;
      game.camX += dt * 0.4;
      if (game.camX > game.stage.L - 12) game.camX = 9;
    }
  }
  if (mode === 'hub') {
    hub3().update(dt);
    hub3().render(renderer.resize());
    updateAiChat();   // [aichat]
    placeHubButtons();
  } else if (game.stage && mode !== 'title') {   // [bootbar] 타이틀은 그림이 화면을 다 덮으므로 뒤 장면을 그리지 않음 (휴대폰 배터리·발열)
    if (!aiChat.classList.contains('hidden')) aiChat.classList.add('hidden');   // [aichat]
    game.render();
    texts.update(mode === 'run' ? dt : 0, game.vp);
    placeLabTags();
  }
  try { renderer.end(); }   // 모아 둔 그리기 명령 실행: 그림자 → 장면 → 후처리
  finally { updateHud(dt); }
}

await bootStep(.95, '거의 다 됐어요');
booted = true;
if (renderer.nyStudy) {
  if (renderer.pcGraphics) startRun(true);
  else setScreen('<div class="panel"><h1>뉴욕 PC 시험판</h1><p>데스크톱 브라우저에서 하드웨어 가속을 켜고 다시 열어 주세요.</p></div>');
} else showTitle();
window.__boot?.done(); // 타이틀 → 바로 게임 (정비소는 런이 끝난 뒤에)
requestAnimationFrame(frame);
// [bootbar] 타이틀이 뜬 뒤 쉬는 틈에 미리 만들어 둠: 뒤에 깔아 두는 첫 거리(preview — 예전엔 타이틀 전에 만들어 타이틀이 늦게 떴음) → 아지트 장면
//  그 사이 시작을 눌렀으면 시작한 판이 거리를 만들었으므로 preview는 건너뜀
const whenIdle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 300));
whenIdle(() => {
  if (mode === 'title' && !game.run) {
    preview();
    // 한 번 그려 둠(타이틀 그림에 가려 안 보임): 셰이더 준비·첫 그리기를 여기서 끝내 두면 시작을 누른 뒤 덜 기다림
    try { game.render(); renderer.end(); } catch (e) { console.warn('warm-up', e); }
  }
  whenIdle(() => hub3());
});
