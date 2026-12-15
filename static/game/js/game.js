// 게임 월드: 스테이지 진행, 카메라, 웨이브, 투사체, 폭발, 렌더링
import { mat4, clamp, rand, randi, sign, shuffle, pick, weightedPick } from './math.js';
import { CH_EASE, FUN } from './config.js';   // [ch2ease]
import { BFG, CAMERA, LIGHT, GORE_BONUS, CHAPTER, STAGE_HEAL, ZONE_HEAL, EARLY_CHARGER_MAX, HERO_BLAST, HEAT, BLOOD, BIOMES, BOT, LANE, WEAPONS, ENEMIES, LIMB_WEAPONS, limbKind, TRAPS, PARKED_CAR, LIFT, HEAD_KILL, BOSS_DEATH, HITSTOP, HITFEEL, HEADLESS, BONUS_ROAD, BIKE_CLIMB, BURN, TAUNT, AGGRO, FACTORY, FACTORY_PROPS, BOSS_FF, LAB_RACK, GOLD_AXE, AIR_THROW, HIT_ASSIST, SUPPLY, PERK_PICK, FIREFX } from './config.js';
import { BonusRoad } from './bonus.js';
import { BikeClimb } from './bike_climb.js';   // [bikeclimb] 챕터 6 앞 보너스 스테이지 '대공동으로'
import { assembleFactory, factoryFixedLayout } from './factory.js';
import { FACTORY_TRIAL, FACTORY_FINALE, FACTORY_CAGE } from './config.js';
import { LOOP, TUT_LEVEL } from './config.js';   // [loop] 회차
import { BUTCHER } from './config.js';   // 강철 가면 도살자 시체 던지기 (boss_butcher.js)
import { Debris, Stains } from './fx.js';
import { buildPuddles } from './puddles.js';
import { Gibs, bleed } from './gibs.js';
import { getModel, WEAPON_MODEL } from './models.js';
import { Player } from './player.js';
import { Companion } from './companion.js';
import { Enemy } from './enemy.js';
import { Stage, stageCount, PIT, SEG_HINTS } from './level.js';
import { startTutorialLevel } from './tutorial_level.js';   // [tutlevel] 튜토리얼 레벨 시험판 (무기방 H)
import { FACTORY_CHAPTER, CHAPTER_BIOMES } from './config.js';
import { fuseOf } from './bal2.js';   // [bal2] 밸런스 시험 스위치 '폭발 정리'
import { bomberDeath, updateBombers, fillBombers, fuseBlink, FUSE_TINT } from './bomber.js';   // [bomberfuse] 폭죽 꼬마 불붙이기·불발·늦은 폭발
import { NIGHTCLUB_CHAPTER, DEV_CHAPTERS, PERKS } from './config.js';   // [devch] 개발자 챕터 선택
import { chunkVisible } from './env.js';
import { drawFactoryVista } from './factory_vista.js';   // [vista] 육포 공장 먼 풍경
import { drawFactoryFloor } from './factory_floor.js';   // [floor] 육포 공장 바닥 장식
import { Item, Prop, fillWeaponRings } from './props.js';
const CAR_FLASH = [1, 1, 1, .6], CAR_ALARM = [1, .85, .3, .18];
import { applyHit } from './combat.js';
import { updateFoeShots, fillFoeShots, drawFoeShots, labSpawnFoes, pigTrickle, pigSpawnGap, eatHit } from './factory_foes.js';   // [foes] 육포 공장 적: 갈고리·사슬·식칼·인간돼지 떼
import { updateNcFoes, drawNcFoes, fillNcFoes, labSpawnNcFoes, LAB_NC_SETS } from './nightclub_foes.js';   // [ncfoes] 나이트클럽 적: 전류 폭탄·감아 당기기·던진 관객·이름표
import { labSpawnTrap } from './factory_traps.js';   // [traps] 무기방 U 키
import { assembleNightclub, partAt as ncPartAt } from './nightclub.js';   // [nightclub] 지옥 나이트클럽 시험 플레이 (무기방 O 키)
import { spawnElectricZone, MOB as NC_MOB } from './nightclub_lights.js';   // [nightclub] 전기 바닥 (무기방 시험)
import { NIGHTCLUB_TRIAL } from './config.js';   // [nightclub]
import { ROBOTPARK_CHAPTER, ROBOTPARK } from './config.js';   // [robotpark] 뮤턴트 로봇 공장 (챕터 5)
import { assembleRobotPark } from './robotpark.js';   // [robotpark]
import { cavernLayout, CAVERN_SPOTS } from './cavern.js';   // [cavern] 챕터 6 대공동 길 연출 시험장
import { rainAt } from './cavern_weather.js';   // [ps5vis-r] 젖은 바닥 세기 (그래픽 V2)
import { CAVERN, CAVERN_CHAPTER, MIDSAVE } from './config.js';   // [cavern] · [midsave] 챕터 6 중간 저장 자리
import { ONSCREEN, WEAPON_PICK, HERO_VIS } from './config.js';   // [weaponpick]   // [onscreen] 화면 안에서 싸우기·보이지 않는 벽
import { drawQueenFx } from './boss_queen.js';   // [queen] 여왕 철구·사슬 + 바닥 예고
import { drawRpBossFx } from './boss_mutant.js';   // [rpboss] 뮤턴트 두목: 빈 로봇·잔해·떨어진 부위·바닥 예고·예광탄·충격파
import { drawButcherFx } from './boss_butcher.js';   // [bossfix] 도살자 회전 베기 바닥 고리·칼끝 궤적
import { makeBot, installScorpMate } from './scorp_mate.js';
import { updateBfg, fillBfg } from './scorp_bfg.js';   // [ending] 전갈 BFG 플라즈마탄   // [scorpmate] 동료 전갈 로봇 (펄리수 대신)
import { installBeast, updateBeast, fillBeast, labSpawnBeast } from './scrap_beast.js';
import { installTgd, updateTgd, fillTgd, drawTgdFx, labSpawnTgd } from './boss_dragon.js';   // [tgdragon] 최종 보스 트리플 골든 드래곤   // [beast] 고철 짐승 (중립 중장갑 — 주인공 편·적 가리지 않음)
import { installShow, fillShow, newShowGroup, startEntry } from './foe_show.js';   // [foeshow] 육포 공장 적 작전 연기 (본 게임 챕터 3)
import { installLz, updateLzFoes, fillLzFoes, labSpawnLzFoes, labLzNext } from './lizard_foes.js';   // [lizard] 황금 리자드맨 (트리플 골든 드래곤의 부하)
import { FireFx } from './firefx.js';
import { makeBot2, a3Kill, a3Sever, a3Gore, a3GoreMul, a3Stat, a3DurMul, a3Tick } from './alpha3.js';   // [alpha3] 성장 확장 (스위치를 켰을 때만 기록·효과)   // [firefx] 불·폭발 이펙트 (무기방 시제품)
import { installRp, updateRpFoes, drawRpFoes, labSpawnRpFoes, labEmptyScorpion, labRpNext } from './robotpark_foes.js';   // [rpfoes] 뮤턴트 로봇 공장 적 (기름 고어·전갈 탑승·하반신 파괴)

export const PART_NAME = { head: '머리', armF: '팔', armB: '팔', handF: '아래팔', handB: '아래팔', legF: '다리', legB: '다리', shinF: '정강이', shinB: '정강이', torso: '몸통', upper: '상반신', lower: '하반신' };

// 가중치 기반 무기 뽑기
// 이번 런에 나올 수 있는 무기 (정비소 해금에 따라)
let WEAPON_POOL = null, WEAPON_MUL = {};
export const weaponOk = k => !WEAPON_POOL || WEAPON_POOL.includes(k);
export function rollWeapon(exclude = []) {
  const w = {};
  for (const [k, d] of Object.entries(WEAPONS)) {
    if (exclude.includes(k) || !weaponOk(k)) continue;
    if (d.egg) { if (WEAPON_POOL?.includes(k)) w[k] = GOLD_AXE.dropWeight; continue; }   // [goldaxe] 이스터에그 무기: 해금돼 이번 판 목록에 있을 때만 아주 드물게 (목록 없음 = 무기방 → 안 나옴)
    w[k] = (d.weight ?? 1) * (WEAPON_MUL[k] ?? 1);
  }
  if (!Object.values(w).some(v => v > 0)) return 'pipe';
  return weightedPick(w);
}
const IDENT = mat4.create();
const M = mat4.create();
const RAGE_M1 = mat4.create(), RAGE_M2 = mat4.create();

// [nounlock] 챕터별 보스 (2026-12-04 사용자 "첫 보스는 공사장 보스, 두번째 보스는 폭주족 보스"): 1 = 철거반장, 2 = 사이보그 폭주왕, 5 이후는 무작위(직전 보스 제외 목록)
// 챕터 지역 2곳: CHAPTER_BIOMES 후보(열린 지역만) 순서 무작위, 모자라면 나머지 지역에서 채움 (챕터 1 = 항구·초원, 2 = 뉴욕 거리·공업지대)
function chapterBiomes(ch, U) {
  const want = (CHAPTER_BIOMES[ch] || []).filter(b => U.biomes.includes(b));
  return [...shuffle(want), ...shuffle(U.biomes.filter(b => !want.includes(b)))].slice(0, 2);
}
// [loop] 다음 챕터 번호·회차 (챕터 6 다음은 챕터 1, 회차 +1) · 화면에 쓰는 챕터 이름 'CHAPTER 1 (2회차)'
export function nextChapter(r) { const c = (r?.chapter || 0) + 1; return c > LOOP.chapters ? { chapter: 1, loop: (r?.loop || 1) + 1 } : { chapter: c, loop: r?.loop || 1 }; }
export function chapterLabel(r, ch = r?.chapter || 1, loop = r?.loop || 1) { return `CHAPTER ${ch}${loop > 1 ? ` (${loop}회차)` : ''}`; }
function bossFor(ch, list) { return ch === 1 ? 'boss' : ch === 2 ? 'cyborg' : pick(list); }

// [perks2] 특성 n장 뽑기: 한 장마다 등급을 비율(PERK_PICK.weights — 등급 전체의 비율)로 먼저 정하고 그 등급에서 하나 — 같은 특성은 한 번만, 그 등급이 다 떨어지면 남은 등급에서
export function pickPerks(pool, n) {
  const W = PERK_PICK.weights, left = [...pool], out = [];
  while (out.length < n && left.length) {
    const tiers = [...new Set(left.map(p => p.tier ?? 'c'))];
    const tot = tiers.reduce((s, t) => s + (W[t] ?? 1), 0);
    let r = Math.random() * tot, t = tiers[tiers.length - 1];
    for (const k of tiers) { r -= W[k] ?? 1; if (r < 0) { t = k; break; } }
    const of = left.filter(p => (p.tier ?? 'c') === t), pk = of[Math.floor(Math.random() * of.length)];
    out.push(pk); left.splice(left.indexOf(pk), 1);
  }
  return out;
}

export class Game {
  constructor(renderer, input, texts, hooks) {
    this.r = renderer; this.input = input; this.texts = texts; this.hooks = hooks;
    this.debris = new Debris();
    this.fireFx = new FireFx(); this.firefx = 1;   // [firefx] 새 불·폭발 이펙트 (2026-12-10 사용자 "이펙트는 넣도록 하고" — 본 게임 켬, 무기방 F8 = 예전과 비교)
    this.stains = new Stains(renderer);
    // 피 입자가 닿았을 때: 캐릭터 부위에 묻히거나 배경에 자국을 남김
    this.bloodHooks = {
      actor: (x, y, z) => this.bloodHitActor(x, y, z),
      stain: (x, y, z, axis, sign, size, r, g, b) => this.stains.add(x, y, z, axis, sign, size, r, g, b),
    };
    this.gibs = new Gibs(this);
    this.time = 0;
    this.proj = mat4.create(); this.view = mat4.create(); this.vp = mat4.create();
    this.actors = []; this.enemies = []; this.props = []; this.traps = []; this.items = []; this.projectiles = [];
    this.tokens = new Map();
    this.hitstopT = 0; this.shakeMag = 0;
    try { const v = localStorage.getItem('pq_hitstop'); this.hitstopMode = v == null ? 1 : +v; } catch { this.hitstopMode = 1; }
    // 타격감 방식: 0 = 예전(세계 전체 정지 + 무작위 흔들림), 1 = 새 방식(HITFEEL: 맞은 적 떨림·방향 있는 흔들림·콤보 강약). 저장값 없으면 새 방식(기본)
    this.hitfeel = this.savedHitfeel();
    this.aggro = this.savedAggro();   // 적 공격성: 1 = 새 방식(기본), 0 = 예전
    this.camK = [0, 0]; this.camKV = [0, 0];   // 방향 있는 화면 흔들림(스프링) 변위·속도 (x, y)
    this.hsHeat = 0; this.hsEaseT = 0; this.hsEaseOn = false; this.hfSnap = [];
    this.camX = 8; this.viewHalf = 7; this.aspect = 16 / 9;
    this.lock = null; this.zoneIdx = 0;
    this.shadowBuf = new Float32Array(256 * 7);
    this.ropeBuf = new Float32Array(1200 * 7);
    this.running = false;
    this.combo = 0; this.comboT = 0;
    this.goT = 0;
    this.herovis = 1;   // [herovis] 주인공 발밑 고리·가려지면 비쳐 보이기·맞음 맥박·흰금 연기 (config.js HERO_VIS — 본 게임 기본 켬, 무기방 F7 = 예전과 비교)
  }

  // ------------------------------------------------ 런 / 스테이지
  startRun(stats) {
    this.stats = stats;
    const U = stats.unlocked ?? { biomes: Object.keys(BIOMES), bosses: ['boss', 'cyborg'], weapons: null };
    WEAPON_POOL = U.weapons;
    this.heat = stats.heat || 0;
    WEAPON_MUL = stats.player.fx?.has('golfLuck') ? { golf: 3 } : {};
    this.run = {
      chapter: 1, stat: {}, stage: 0, scrap: 0, kills: 0, severs: 0, maxCombo: 0, time: 0,
      perks: new Set(), biomes: chapterBiomes(1, U), boss: bossFor(1, U.bosses), introduced: new Set(), seen: new Set(), rescueUsed: false, // 바이옴 순서·최종 보스 무작위
    };
    if (this.r.nyStudy) this.run.biomes = ['city','city'];
    this.player = new Player(this, stats.player);
    this.bot = makeBot(this, stats.bot); this.bot2 = makeBot2(this, stats);   // [scorpmate] 고른 동료 (펄리수 / 전갈)
    this.giveStartWeapon();
    this.rescuePending = false;
    this.endTimer = -1;
    this.loadStage(0);
  }

  // [continue] 저장된 아케이드 진행 되살리기 (main.js loadSave): 챕터 s.chapter를 시작하기 직전 상태만 만듦 — 스테이지는 안 읽음.
  //  아지트 '다음 스테이지로' → continueRun이 이어 받음 (특성·체력 비율·판 기록 유지, 골드는 이미 아지트에 있음)
  restoreRun(stats, s) {
    this.stats = stats;
    const U = stats.unlocked ?? { biomes: Object.keys(BIOMES), bosses: ['boss', 'cyborg'], weapons: null };
    WEAPON_POOL = U.weapons;
    this.heat = stats.heat || 0;
    WEAPON_MUL = stats.player.fx?.has('golfLuck') ? { golf: 3 } : {};
    this.run = {
      chapter: Math.max(0, (s.chapter | 0) - 1), loop: Math.max(1, s.loop | 0), stat: {}, stage: 0, scrap: 0,
      kills: s.kills || 0, severs: s.severs || 0, maxCombo: s.maxCombo || 0, time: s.time || 0, banked: s.banked || 0,
      perks: new Set(s.perks || []), biomes: [], boss: s.boss || 'boss', introduced: new Set(s.introduced || []), seen: new Set(s.seen || []), rescueUsed: false, resumed: true,
      resumeCp: s.cpX || 0, resumeName: s.cpX ? s.cpName : null,   // [midsave] 챕터 6 중간 저장 자리 — continueRun이 그 자리로 출발
    };
    this.player = new Player(this, stats.player);
    this.player.hp = Math.max(1, Math.round(this.player.maxHp * Math.min(1, Math.max(.2, s.hp ?? 1))));
    this.bot = makeBot(this, stats.bot); this.bot2 = makeBot2(this, stats);
    this.rescuePending = false;
    this.endTimer = -1;
    return this.run;
  }

  // 전리품 효과: 시작 무기
  giveStartWeapon() {
    const fx = this.stats.player.fx;
    if (fx?.has('startGoldAxe')) this.player.weapon = { type: 'goldaxe', dur: WEAPONS.goldaxe.dur };   // [goldtrophy] 클리어 특전 (내구도 없음 — WEAPONS.goldaxe.noWear)
    else if (fx?.has('startSaw')) this.player.weapon = { type: 'chainsaw', dur: Math.round(WEAPONS.chainsaw.dur / 2) };
    else if (fx?.has('startLid')) this.player.weapon = { type: 'manhole', dur: WEAPONS.manhole.dur };
    else if (this.run?.devWeapon) this.player.weapon = { type: this.run.devWeapon, dur: WEAPONS[this.run.devWeapon].dur };
    else if (this.stats.player.a3?.start && !this.player.weapon && !this.run?.lab) { const t = this.stats.player.a3.start; this.player.weapon = { type: t, dur: Math.round(WEAPONS[t].dur * this.stats.player.durMul * a3DurMul(this, t)) }; }   // [alpha3] 단골 무기상   // [devch] 개발자 챕터 선택: 건너뛴 챕터 보상 시작 무기
  }
  // [devch] 챕터 선택 (main.js — 개발자 모드는 모든 챕터, [chselect] 보통은 깬 챕터만): 챕터 ch부터 새 판. 건너뛴 챕터 보상 = 특성 무작위 + 시작 무기 + 그 챕터 적 강화 (config.js DEV_CHAPTERS)
  //  챕터 1 = 그냥 새 판 / 2 = 보너스 스테이지부터 (본 게임 챕터 2 시작과 같음) / 3 = 육포 공장 (해금 여부 무시) / 4 = 지옥 나이트클럽
  startDevChapter(stats, ch, loop = 1) {   // [devloop] loop = 회차 ('이 챕터부터 다시'가 지금 회차를 그대로 — 예전엔 늘 1회차로 돌아가 3회차에서도 '2회차'로 보임)
    ch = Math.max(1, Math.min(DEV_CHAPTERS.list.length, ch | 0));
    loop = Math.max(1, loop | 0);
    this.startRun(stats);
    const r = this.run;
    r.dev = { chapter: ch, loop };   // '이 챕터부터 다시'·기록(최고 챕터 안 올림)용
    if (ch <= 1 && loop <= 1) return r;
    r.loop = loop;   // continueRun의 nextChapter가 이 회차를 이어 받음
    // 건너뛴 챕터마다 보스 전 스테이지 수만큼 특성 (육포 공장·나이트클럽은 스테이지 하나라 0개)
    let n = 0;
    for (let c = 1; c < ch; c++) n += c === FACTORY_CHAPTER.chapter || c === NIGHTCLUB_CHAPTER.chapter || c === ROBOTPARK_CHAPTER.chapter || c === CAVERN_CHAPTER.chapter ? (PERK_PICK.skipped[c] ?? 0) : stageCount({}) - 1;   // [robotpark] · [midperk] 긴 챕터는 중간 특성 수만큼
    for (const p of pickPerks(PERKS, n)) r.perks.add(p.id);   // [perks2] 등급 비율대로   // 즉시 효과(강인함 등)는 continueRun의 applyPerks가 새 주인공에 적용
    r.chapter = ch - 1;
    this.continueRun(stats, { factory: ch === FACTORY_CHAPTER.chapter, nightclub: ch === NIGHTCLUB_CHAPTER.chapter, cavern: ch === CAVERN_CHAPTER.chapter, devWeapon: DEV_CHAPTERS.weapon[ch] });   // [cavern] 6 = 대공동   // [robotpark] 챕터 5는 continueRun이 챕터 번호로 고름
    return r;
  }
  // ------------------------------------------------ 무기방 (개발자 전용 실험실)
  // 모든 무기를 위쪽 라인에 일렬로 진열. 버리거나 던지거나 부서지면 사라지고 제자리에 다시 생김.
  // 가장 평범한 적(골목 깡패)이 어슬렁거림. 적 공격·적 수·내구도 무한은 실시간 옵션
  // [tutmain] 본 게임 튜토리얼 (main.js — 처음 시작 때 인트로 뒤 · 아지트 '튜토리얼 다시 하기'): 테스트 룸 하나만 있는 판. 끝나면 hooks.onTutorialEnd(건너뛰었는지)
  startTutorialRun(stats, mobile = false) {
    this.stats = stats;
    WEAPON_POOL = null; WEAPON_MUL = {}; this.heat = 0;
    this.run = {
      tutorial: true, chapter: 1, stat: {}, stage: 0, scrap: 0, kills: 0, severs: 0, maxCombo: 0, time: 0,
      perks: new Set(), biomes: ['plains'], boss: 'boss', introduced: new Set(), seen: new Set(['grunt']), rescueUsed: true,
      hintSeen: new Set(Object.keys(SEG_HINTS)),
    };
    this.lab = null;
    this.player = new Player(this, stats.player);
    this.bot = makeBot(this, stats.bot); this.bot2 = makeBot2(this, stats);
    this.rescuePending = false; this.endTimer = -1;
    return startTutorialLevel(this, mobile);
  }
  startLab(stats) {
    this.stats = stats;
    WEAPON_POOL = null; WEAPON_MUL = {};
    this.heat = 0;
    this.run = {
      lab: true, chapter: 1, stat: {}, stage: 0, scrap: 0, kills: 0, severs: 0, maxCombo: 0, time: 0,
      perks: new Set(), biomes: ['plains'], boss: 'boss', introduced: new Set(), seen: new Set(['grunt']), rescueUsed: true,
      hintSeen: new Set(Object.keys(SEG_HINTS)),
    };
    this.lab = { attack: false, count: 1, infinite: true, spawnT: 0.6, slots: [] };
    this.player = new Player(this, stats.player);
    this.bot = makeBot(this, stats.bot); this.bot2 = makeBot2(this, stats);   // [scorpmate] 고른 동료 (펄리수 / 전갈)
    this.rescuePending = false;
    this.endTimer = -1;
    this.loadStage(0);
    // 볼트는 쉬게 함 (실험 방해 방지)
    Object.assign(this.bot, { hidden: true, x: -40, koT: 1e9 }); this.bot.setState('ko');
    {   // [labrack] 진열대: LAB_RACK 묶음 순서대로, 묶음 사이를 띄움 (목록에 없는 무기는 '기타'로 끝에)
      const listed = new Set(LAB_RACK.groups.flatMap(g => g[1])), ok = t => WEAPONS[t] && WEAPONS[t].lab !== false;
      const groups = [...LAB_RACK.groups, ['기타', Object.keys(WEAPONS).filter(t => !listed.has(t))]];
      let x = 6;
      for (const [name, list] of groups) {
        const ts = list.filter(ok); if (!ts.length) continue;
        ts.forEach((type, i) => { this.lab.slots.push({ type, x, z: LANE.zMin + 0.7, item: null, group: i === 0 ? name : null }); x += LAB_RACK.step; });
        x += LAB_RACK.gap;
      }
    }
    this.player.x = 6; this.player.z = 0.6;
    this.banner('무기방 — 개발자 전용', 1.6);
  }

  // 무기방 '육포 공장 시험 플레이'(G 키): 파트를 무작위로 이어 붙인 배치(assembleFactory) + 파트마다 정해진 전투 구역 → 마지막은 바닥 붕괴·낙하·시체 구덩이 보스
  //  적 공격 켜짐, 펄리수 같이 싸움, 주인공은 실제로 다침. 쓰러지면 같은 배치로 처음부터 다시, 다 깨면 '시험 클리어' 후 층 시험장으로
  //  seed: 배치 번호 (안 주면 무작위). 버그 재현용으로 window.__factorySeed·배너·콘솔에 남김
  labTrial(seed = null, keep = false) {
    if (!this.run?.lab) return;
    if (keep && this.stage?.rpark) return this.labRobotPark(seed, true);
    if (keep && this.stage?.cavern) return this.labCavern(this.lab.cvCheck ?? 0);   // [cavern] 대공동: 마지막으로 지난 장치 앞에서 다시   // [robotpark] 로봇 공장 시험 중 쓰러짐 → 처음부터 다시
    if (keep && this.lab.club) return this.labClub(seed, true);   // [nightclub] 나이트클럽 시험 중 쓰러짐 → 같은 배치로 다시
    const L = this.lab; L.club = false; L.floors = true; L.trial = true; L.attack = true; L.count = 0; L.trialEndT = -1;
    this.run.boss = 'butcher'; this.run.seen = new Set(['grunt']);
    if (seed == null) seed = keep && L.trialSeed != null ? L.trialSeed : (Math.random() * 1e9) | 0;
    L.trialSeed = seed; if (typeof window !== 'undefined') window.__factorySeed = seed;
    const lay = assembleFactory(seed);
    console.info(`[육포 공장] 배치 #${seed}: ${lay.seq.join(' → ')} (${lay.L} m)`);
    this.loadStage(0, { factory: lay, trial: true });
    Object.assign(this.bot, { hidden: false, koT: 0, x: 1.6, z: 0.9 }); this.bot.hp = this.bot.maxHp; this.bot.setState('idle');
    for (const s of L.slots) s.item = null;
    this.player.hp = this.player.maxHp; this.player.weapon = null;
    this.items.push(new Item('weapon', FACTORY_TRIAL.start, 4.5, 0.5));
    this.banner(`육포 공장 — 시험 플레이 (배치 #${seed})`, 2.2);
  }
  updateTrial(dt) {
    const L = this.lab;
    if (this.tut) { if (this.tut.update(dt) === 'end') { this.tut = null; L.trial = false; L.floors = true; this.labFloors(); this.banner('튜토리얼 시험 클리어 — 무기방으로', 2.2); } return; }   // [tutlevel]
    this.updateZones(dt);
    if (L.trialEndT >= 0) { L.trialEndT -= dt; if (L.trialEndT < 0) { L.trial = false; L.floors = !!L.club || !!this.stage?.rpark || !!this.stage?.cavern; L.club = false; this.labFloors(); } return; }   // [robotpark] 로봇 공장도 무기방 마당으로   // 끝 → 층 시험장 ([nightclub] 나이트클럽은 평범한 무기방 마당으로)
    if (this.stage?.cavern) { const cp = CAVERN_SPOTS.filter(s => this.player.x > s[0] - .5).pop(); if (cp) L.cvCheck = cp[0]; if (this.player.x < this.stage.L - 6) return; }   // [cavern] 끝까지 걸어가야 클리어 ([cvzones] 구역 10개를 깬 뒤 길 끝까지) · 지난 장치 기억
    if (!this.lock && this.zoneIdx >= this.stage.zones.length) { L.trialEndT = 3; this.banner(L.club || this.stage?.rpark || this.stage?.cavern ? '시험 클리어 — 무기방으로' : '시험 클리어 — 층 시험장으로', 2.6); }   // [robotpark]
  }

  // [nightclub] 무기방 '지옥 나이트클럽 시험 플레이'(O 키): 방 무작위 조립(assembleNightclub) + 방마다 전투 구역 → 앱스(오르간 DJ 제단) 보스
  //  적 공격 켜짐·펄리수 같이 싸움. 쓰러지면 같은 배치로 처음부터, 다 깨면 '시험 클리어' 후 평범한 무기방 마당으로. 시드는 배너·콘솔·window.__clubSeed
  labClub(seed = null, keep = false) {
    if (!this.run?.lab) return;
    const L = this.lab; L.floors = false; L.trial = true; L.club = true; L.attack = true; L.count = 0; L.trialEndT = -1;
    this.run.boss = NIGHTCLUB_TRIAL.boss; this.run.seen = new Set(['grunt']);
    if (seed == null) seed = keep && L.clubSeed != null ? L.clubSeed : (Math.random() * 1e9) | 0;
    L.clubSeed = seed; if (typeof window !== 'undefined') window.__clubSeed = seed;
    const lay = assembleNightclub(seed);
    console.info(`[나이트클럽] 배치 #${seed}: ${lay.seq.join(' → ')} (${lay.L} m)`);
    this.loadStage(0, { nightclub: lay, trial: true });
    Object.assign(this.bot, { hidden: false, koT: 0, x: 1.6, z: 0.9 }); this.bot.hp = this.bot.maxHp; this.bot.setState('idle');
    for (const s of L.slots) s.item = null;
    this.player.hp = this.player.maxHp; this.player.weapon = null;
    this.items.push(new Item('weapon', NIGHTCLUB_TRIAL.start, 4.5, 0.5));
    this.banner(`지옥 나이트클럽 — 시험 플레이 (배치 #${seed})`, 2.2);
  }
  // [robotpark] 무기방 '뮤턴트 로봇 공장 시험 플레이'(Home 키): 순서 고정 4구간 9구역 + 놀이시설 함정 → 천막 격납고 보스 (ROBOTPARK_CHAPTER.boss)
  //  적 공격 켜짐·펄리수 같이 싸움. 쓰러지면 처음부터, 다 깨면 '시험 클리어' 후 무기방 마당으로. at: 시작 x (테스트·스크린샷용 — 그 앞 구역은 끝난 것으로)
  labRobotPark(seed = null, keep = false, at = 0) {
    if (!this.run?.lab) return;
    const L = this.lab; L.floors = false; L.trial = true; L.club = false; L.attack = true; L.count = 0; L.trialEndT = -1;
    this.run.boss = ROBOTPARK_CHAPTER.boss; this.run.seen = new Set(['grunt']);
    if (seed == null) seed = (Math.random() * 1e9) | 0;
    const lay = assembleRobotPark(seed);
    console.info(`[로봇 공장] ${lay.seq.join(' → ')} (${lay.L} m, 구역 ${lay.zones.length})`);
    this.loadStage(0, { robotpark: lay, trial: true });
    Object.assign(this.bot, { hidden: false, koT: 0, x: 1.6, z: 0.9 }); this.bot.hp = this.bot.maxHp; this.bot.setState('idle');
    for (const s of L.slots) s.item = null;
    this.player.hp = this.player.maxHp; this.player.weapon = null;
    this.items.push(new Item('weapon', ROBOTPARK.start, 4.5, 0.5));
    if (at > 0) { this.zoneIdx = this.stage.zones.filter(z => z.trigger < at).length; this.player.x = at; this.bot.x = at - 1.4; this.camX = at; for (const h of [this.player, this.bot]) h.y = h.groundY = this.floorAt(h.x, h.z); }   // [rplevels] 지하에서 시작해도 그 바닥에
    this.banner('뮤턴트 로봇 공장 — 시험 플레이', 2.2);
  }
  // [tutlevel] 무기방 '튜토리얼 레벨 시험판'(H 키): 테스트 룸 — 걷기·갱 때리기·낭떠러지 점프·무기·골대 던지기 (tutorial_level.js)
  labTutorial(mobile = false) { if (this.run?.lab && !this.bonus) return startTutorialLevel(this, mobile); }
  // [cavern] 무기방 '대공동 시험장'(End 키): 챕터 6 길 연출 장치 일곱 가지 (고속도로 경사로 → 화물 엘리베이터 전투 → 에스컬레이터 오르막·드럼통 → 낭떠러지 웅덩이 → 지붕 오르막 → 무너지는 지붕 미끄럼 → 둥지 리프트)
  //  적 공격 켜짐·펄리수 같이 싸움. 쓰러지면 마지막으로 지난 장치 앞에서 다시, 끝까지 가면 '시험 클리어' 후 무기방 마당으로. at: 시작 x (그 앞 구역은 끝난 것으로)
  labCavern(at = 0) {
    if (!this.run?.lab) return;
    const L = this.lab; L.floors = false; L.trial = true; L.club = false; L.attack = true; L.count = 0; L.trialEndT = -1; L.cvCheck = at;
    this.run.boss = 'boss'; this.run.seen = new Set(['grunt']);
    this.loadStage(0, { cavern: cavernLayout(), trial: true });
    Object.assign(this.bot, { hidden: false, koT: 0, x: 1.6, z: 0.9 }); this.bot.hp = this.bot.maxHp; this.bot.setState('idle');
    for (const s of L.slots) s.item = null;
    this.player.hp = this.player.maxHp; this.player.weapon = null;
    this.items.push(new Item('weapon', CAVERN.start, 4.5, 0.5, { y: this.floorAt(4.5, .5) }));
    if (at > 0) this.cavernGo(at);
    this.banner('대공동 — 길 연출 장치 시험장', 2.2);
  }
  // [cavern] 시험장 안에서 x로 옮김 (그 앞 구역은 끝난 것으로, 엘리베이터는 그 자리에 맞게 위·아래로)
  cavernGo(x) {
    const st = this.stage; if (!st?.cavern) return;
    this.lock = null; this.zoneIdx = st.zones.filter(z => z.trigger < x).length;
    for (const a of this.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; this.releaseToken(a); }
    for (const Lf of st.cvLifts) { if (x < Lf.b) Lf.reset(); else { Lf.reset(); Lf.y = Lf.def.bottom; Lf.state = 'arrived'; Lf.openK = 1; } }
    this.player.x = x; this.bot.x = x - 1.4; this.camX = x; this.camMax = x;
    for (const h of [this.player, this.bot]) { h.vx = h.vy = h.vz = 0; h.y = h.groundY = this.floorAt(h.x, h.z); h.grounded = true; }
    this.camY = this.player.y; if (this.lab) this.lab.cvCheck = x; st.cvMoodInit = false;   // [cvmood] 순간이동하면 조명도 바로 그 자리 것으로
  }
  // [midsave] 챕터 6 중간 저장: 앞 구역을 다 정리하고 저장 자리를 지나 땅에 서면 hooks.onMidSave (저장은 main.js — 아케이드 판만)
  checkMidSave() {
    const r = this.run, st = this.stage, p = this.player;
    if (!r || r.lab || r.tutorial || this.bonus || !st?.cavern || this.lock || !p?.alive || !p.grounded) return;
    for (const [x, name] of MIDSAVE.cavern) {
      if (x <= (r.cpX || 0) || p.x < x) continue;
      if (this.zoneIdx < st.zones.filter(z => z.trigger < x).length) break;
      r.cpX = x; r.cpName = name; this.hooks.onMidSave?.(x, name);
    }
  }
  labCavernNext() {   // End 키 (시험장 안): 다음 장치 앞으로
    if (!this.stage?.cavern) return this.labCavern();
    const L = this.lab, i = L.cvSpot = ((L.cvSpot ?? -1) + 1) % CAVERN_SPOTS.length, [x, name] = CAVERN_SPOTS[i];
    this.cavernGo(x); this.banner(`대공동 — ${name}`, 1.6);
  }
  labCavernShock() {   // Shift+End: 웅덩이에 적 셋 + 전기 바닥 (웅덩이 전체 감전 시험)
    if (!this.stage?.cavern) { this.labCavern(); }
    const P = CAVERN.pool, Z = P.labZone;
    if (this.player.x < P.a - 8 || this.player.x > P.b + 8) this.cavernGo(P.a + 4);
    const p = this.player, cx = Math.min(P.b - 3, Math.max(P.a + 3, p.x + 5));
    for (let i = 0; i < 3; i++) { const e = this.spawnEnemy(i ? 'grunt' : 'humanpig', 1); e.x = cx + 1 + i * 1.3; e.z = -1.5 + i * 1.5; e.y = e.groundY = this.floorAt(e.x, e.z); e.entered = true; e.cool = 2; }
    this.banner('웅덩이 감전 시험 — 전기 바닥이 물에 닿으면 웅덩이 전체', 1.8);
    return spawnElectricZone(this, cx + 2.5, 0, { r: Z.r, warn: Z.warn, dur: Z.dur });
  }
  // [nightclub] 무기방: 조명 분위기 순환 (자동 → 파티 → 경보 → 보스 → 자동) / 주인공 앞에 전기 바닥 (예고 뒤 감전)
  labClubMood() { const nc = this.stage?.nightclub; if (!nc) return null; const o = [null, 'party', 'alarm', 'boss'], i = (o.indexOf(nc.forced) + 1) % o.length; nc.setMood(o[i]); this.banner(`조명: ${o[i] ?? '자동'}`, 1.2); return o[i]; }
  labShock() { if (!this.run?.lab || this.bonus) return; const p = this.player; return spawnElectricZone(this, p.x + p.facing * 2.2, p.z, { r: 1.5, dur: 3 }); }

  // 무기방 '층 시험장': 육포 공장 층 이동 기반(구조물 모양 포함) ↔ 평범한 무기방 마당 전환
  // [foes] 무기방 V 키: 육포 공장 적 소환 순환 (factory_foes.js LAB_FOE_SETS)
  labFoes() { if (this.run?.lab && !this.bonus) return labSpawnFoes(this); }
  // [ncfoes] 무기방 E 키: 나이트클럽 적·층 주인 소환 순환 (nightclub_foes.js LAB_NC_SETS)
  labNcFoes() { if (this.run?.lab && !this.bonus) return labSpawnNcFoes(this); }
  labRpFoes() { if (this.run?.lab && !this.bonus) return labSpawnRpFoes(this); }   // [rpfoes] 무기방 T
  labRpScorp() { if (this.run?.lab && !this.bonus) return labEmptyScorpion(this); }   // [rpfoes] 무기방 Shift+T
  labRpNext() { return labRpNext(this); }   // [rpfoes]
  labLzFoes() { if (this.run?.lab && !this.bonus) return labSpawnLzFoes(this); }   // [lizard] 무기방 PageDown
  labLzNext() { return labLzNext(this); }   // [lizard]
  labBeast(crowd) { if (this.run?.lab && !this.bonus) return labSpawnBeast(this, crowd); }
  labTgd(ground) { if (this.run?.lab && !this.bonus) return labSpawnTgd(this, ground); }   // [tgdragon] 무기방 Delete / Shift+Delete   // [beast] 무기방 Insert
  labNcNext() { return LAB_NC_SETS[((this.lab?.ncSet ?? -1) + 1) % LAB_NC_SETS.length].name; }
  // [traps] 무기방 U 키: 주인공 앞에 육포 공장 함정 세우기 순환 (분쇄기 해치 → 고기 압착기 → 바닥 원형 톱, factory_traps.js)
  labTraps() { if (this.run?.lab && !this.bonus) return labSpawnTrap(this); }

  labFloors() {
    if (!this.run?.lab) return;
    this.lab.floors = !this.lab.floors; this.lab.trial = false; this.lab.attack = false;
    this.loadStage(0, this.lab.floors ? { factory: factoryFixedLayout() } : {});   // 층 시험장은 고정 배치(v2)
    Object.assign(this.bot, { hidden: true, x: -40, koT: 1e9 }); this.bot.setState('ko');
    for (const s of this.lab.slots) s.item = null;   // 진열대 무기는 updateLab이 다시 채움 (평범한 마당에서만)
    this.player.x = 6; this.player.z = 0.6;
    if (this.lab.floors) { this.player.weapon = null; this.items.push(new Item('weapon', FACTORY_TRIAL.start, 7.5, 0.6)); }   // 층 시험장: 진열대 대신 시작 무기 하나
    this.banner(this.lab.floors ? '층 시험장 — 경사 컨베이어로 2층, 꼬챙이 구덩이, 바닥 컨베이어' : '무기방 — 개발자 전용', 2);
  }

  updateLab(dt) {
    const L = this.lab, p = this.player;
    if (!L.mortal) p.hp = p.maxHp;                             // 실험 중엔 죽지 않음 ([labmortal] 무적 끄기 Shift+\ 이면 실제처럼 다침)
    if (L.infinite && p.weapon) p.weapon.dur = WEAPONS[p.weapon.type].dur;
    // 진열대: 집어 간 무기만 빼고, 사라진 자리는 다시 채움
    for (const s of L.floors ? [] : L.slots) {   // 육포 공장(층 시험장·시험 플레이)은 실제 스테이지처럼 — 진열대 없음, 시작 무기 하나만 (2026-12-02 사용자)
      const held = p.weapon?.type === s.type;
      const flying = this.projectiles.some(pr => pr.kind === 'weapon' && pr.weaponType === s.type);
      if ((!s.item || s.item.remove) && !held && !flying) {
        s.item = new Item('weapon', s.type, s.x, s.z, { y: 1.2, vy: 1 });
        this.items.push(s.item);
        this.debris.puff(s.x, 0.3, s.z, [0xd8d0c0, 0xffffff], 5, 1, .1, .35, -0.3);
      }
    }
    // 실험용 적: 정해진 수만큼 유지, 공격은 옵션
    const alive = this.enemies.filter(e => !e.dead && !e.remove);
    if (alive.length < L.count) {
      L.spawnT -= dt;
      if (L.spawnT <= 0) { L.spawnT = 1.0; const e = this.spawnEnemy(L.floors ? 'humanpig' : 'grunt', Math.random() < .5 ? -1 : 1); e.weapon = null; }
    }
    if (!L.attack) for (const e of alive) { e.cool = Math.max(e.cool, 1); if (e.state === 'attack' && e.attackPhase?.() === 'startup') { e.interrupt(); e.setState('idle'); } }
  }

  stat(k, n = 1) { if (this.run?.stat) this.run.stat[k] = (this.run.stat[k] || 0) + n; }

  // 보스를 잡고 아지트에 다녀온 뒤: 같은 판을 이어서 다음 챕터 (특성·처치 기록 유지, 업그레이드 반영)
  continueRun(stats, force = {}) {
    const prev = this.player, ratio = prev ? Math.max(0.2, prev.hp / prev.maxHp) : 1;
    this.stats = stats;
    const U = stats.unlocked;
    WEAPON_POOL = U.weapons;
    WEAPON_MUL = stats.player.fx?.has('golfLuck') ? { golf: 3 } : {};
    this.heat = stats.heat || 0;
    const r = this.run;
    const bosses = U.bosses.length > 1 ? U.bosses.filter(b => b !== r.boss) : U.bosses;
    const cp = r.resumeCp || 0; r.resumeCp = 0; r.resumeName = null;   // [midsave] 중간 저장에서 이어서 (그 챕터를 다시 — 아래 nextChapter가 같은 챕터를 줌)
    const nx = nextChapter(r);   // [loop] 챕터 6 다음은 챕터 1 (회차 +1)
    Object.assign(r, { chapter: nx.chapter, loop: nx.loop, stage: 0, scrap: 0, biomes: chapterBiomes(nx.chapter, U), boss: bossFor(nx.chapter, bosses), rescueUsed: false, fallSaved: false, resumed: false });
    r.endingPlayed = false; r.endingBranch = null; r.endingFirst = false; r.a3End = null;   // [loopend] 엔딩 표시는 그 챕터에서만 — 2회차 챕터 6에서 엔딩·회차 기록(진 엔딩 판정)이 다시 돌게, 다음 챕터 결과에 해금 줄이 남지 않게   // [continue] 되살린 판 표시는 출발하면 끔
    r.devWeapon = force.devWeapon || null;   // [devch] 개발자 챕터 선택 시작 무기 (다음 챕터부터는 없음)
    r.factory = r.chapter === FACTORY_CHAPTER.chapter && !!(U.factory || force.factory);   // [nounlock] 처음부터 켜짐 (BASE_UNLOCKS.factory)   // 챕터 3: 육포 공장 (긴 스테이지 하나 + 강철 가면 도살자)
    if (r.factory) { r.biomes = ['factory']; r.boss = 'butcher'; }
    r.nightclub = r.chapter === NIGHTCLUB_CHAPTER.chapter;   // 챕터 4 = 지옥 나이트클럽 (2026-12-04 보통 판에 넣음, 해금 조건 없음 — 개발자 챕터 선택도 같은 길)
    if (r.nightclub) { r.biomes = ['nightclub']; r.boss = 'queen'; }
    r.robotpark = r.chapter === ROBOTPARK_CHAPTER.chapter;   // [robotpark] 챕터 5 = 뮤턴트 로봇 공장 (순서 고정 긴 스테이지 하나 → 천막 격납고 보스, 6 이후는 다시 무작위)
    if (r.robotpark) { r.biomes = ['robotpark']; r.boss = ROBOTPARK_CHAPTER.boss; }
    r.cavern = r.chapter === CAVERN_CHAPTER.chapter;   // [ch6main] 챕터 6 = 대공동 → 둥지의 트리플 골든 드래곤 (2026-12-06 사용자 "챕터 6을 본 게임에 연결해줘" — 예전엔 개발자 챕터 선택으로만, 보통 판은 무작위 지역). 7 이후는 다시 무작위
    if (r.cavern) { r.biomes = ['cavern']; r.boss = 'tg_dragon'; }
    r.cpX = 0; r.cpName = null;   // [midsave] 이번 챕터에서 지난 중간 저장 자리
    this.player = new Player(this, stats.player);
    this.bot = makeBot(this, stats.bot); this.bot2 = makeBot2(this, stats);   // [scorpmate] 고른 동료 (펄리수 / 전갈)
    this.applyPerks();
    this.player.hp = Math.min(this.player.maxHp, Math.round(this.player.maxHp * (ratio + STAGE_HEAL + stats.player.regen)));
    this.giveStartWeapon();
    this.rescuePending = false;
    this.endTimer = -1;
    // [midsave] 중간 저장에서 이어서: 보너스 스테이지 없이 그 자리로 (앞 구역은 끝난 것으로, 엘리베이터는 내려간 상태)
    const spot = cp && r.cavern ? MIDSAVE.cavern.find(m => m[0] === cp) : null;
    if (spot) { this.loadStage(0); this.cavernGo(cp); r.cpX = cp; r.cpName = spot[1]; this.banner(`${chapterLabel(r)} — ${spot[1]}부터`, 2.6); return; }
    // 두 번째 회차(챕터 2) 시작: 첫 스테이지 전에 보너스 스테이지 '캐딜락 돌진' → 끝나면 afterBonus()로 챕터 첫 스테이지
    if (BONUS_ROAD.enabled && BONUS_ROAD.chapters.includes(r.chapter)) { this.startBonus('chapter'); return; }
    // [bikeclimb] 챕터 6(대공동) 시작: 보너스 스테이지 '대공동으로' (개발자 챕터 선택 6으로 시작해도 나옴 — 캐딜락과 같음)
    if (BIKE_CLIMB.enabled && BIKE_CLIMB.chapters.includes(r.chapter)) { this.startBonus('chapter', 'bike'); return; }
    this.loadStage(0);
    this.banner(`${chapterLabel(r)} — ${this.stage.biome.name}`, 2.6);
  }
  // 챕터 시작 보너스 스테이지가 끝남 → 그 챕터의 첫 스테이지로 (무기도 새로 쥐여 줌)
  afterBonus() {
    this.loadStage(0);
    this.giveStartWeapon();
    this.running = true;
    this.banner(`${chapterLabel(this.run)} — ${this.stage.biome.name}`, 2.6);
  }

  // 판 중에 고른 특성의 즉시 효과 (새로 만든 뱀돌이·볼트에 다시 적용)
  applyPerks(only = null) {
    const pl = this.player, bot = this.bot;
    for (const id of only ? [only] : this.run.perks) {
      if (id === 'tough') { pl.maxHp += 25; pl.hp = pl.maxHp; }
      if (id === 'overclock') { bot.atkSpeed *= 1.25; bot.speed *= 1.25; }
      if (id === 'botpower') bot.power *= 1.35;
      if (id === 'swift') { pl.spd *= PERK_PICK.swift; pl.zspd *= PERK_PICK.swift; }   // [perks2] 가벼운 발
    }
  }

  // 스테이지 클리어 결과 화면용 기록: 적 종류별 처치 수, 부위 파괴, 최대 콤보, 시작 시점의 부품·시간
  resetStageStat() { const r = this.run; this.stageStat = { types: {}, severs0: r.severs, scrap0: r.scrap, time0: r.time, combo: 0 }; }
  stageKill(e) { const s = this.stageStat; if (s && e.type) s.types[e.type] = (s.types[e.type] || 0) + 1; }
  stageResult() {
    const r = this.run, s = this.stageStat ?? { types: {}, severs0: 0, scrap0: 0, time0: 0, combo: 0 };
    return { types: { ...s.types }, severs: r.severs - s.severs0, scrap: Math.max(0, Math.floor(r.scrap - s.scrap0)), time: r.time - s.time0, combo: s.combo, stage: r.stage, chapter: r.chapter || 1 };
  }

  loadStage(i, opts = {}) {
    if (this.run?.factory && !this.run.lab && !opts.factory) opts = { ...opts, factory: assembleFactory((Math.random() * 1e9) | 0), zones: true };
    if (this.run?.nightclub && !this.run.lab && !opts.nightclub) { const seed = (Math.random() * 1e9) | 0; if (typeof window !== 'undefined') window.__clubSeed = seed; opts = { ...opts, nightclub: assembleNightclub(seed) }; }   // [devch] 챕터 4 지옥 나이트클럽: 매번 방 무작위 조립 (구역·앱스 여왕은 시험 플레이와 같음)   // 챕터 3 육포 공장: 매번 파트를 무작위로 조립 (구역·탈출 우리·붕괴 피날레는 시험 플레이와 같음)
    if (this.run?.cavern && !this.run.lab && !opts.cavern) opts = { ...opts, cavern: cavernLayout() };   // [cavern] 챕터 6 대공동 (개발자 챕터 선택)
    if (this.run?.robotpark && !this.run.lab && !opts.robotpark) { const seed = (Math.random() * 1e9) | 0; opts = { ...opts, robotpark: assembleRobotPark(seed) }; }   // [robotpark] 챕터 5 뮤턴트 로봇 공장
    if (this.stage) this.stage.dispose(this.r);
    this.bonus = null; this.tut = null;   // [tutlevel] 다른 스테이지로 가면 튜토리얼 시험판 끝
    this.hooks.onStageStart?.(i, opts);   // 스테이지 음악 (main.js) — opts.nightclub이면 나이트클럽 곡
    for (const h of [this.player, this.bot]) if (h) { h.seated = null; h.lean = 0; h.spin = 0; h.mounted = false; h.revving = false; }   // 보너스 스테이지(캐딜락) 좌석 자세 풀기 — 안 풀면 다음 판에서도 앉은 자세로 굳음
    this.resetStageStat();
    this.run.stage = i;
    this.stage = new Stage(this, i, this.run.biomes[i], opts);
    this.camY = undefined;
    const fd = this.stage.floorDecor;   // [floor] 육포 공장: 층을 다 담는 높은 맵 + 미리 칠한 바닥 핏자국
    this.stains.init(this.stage.L, 0, fd?.stainH, fd?.stainY0);   // 스테이지 크기에 맞는 새 핏자국 맵
    if (fd) this.stains.setBase(fd.paint);   // [floor]
    this.props = this.stage.props; this.traps = this.stage.traps; this.items = this.stage.items;
    this.projectiles = []; this.foeShots = []; this.ncShots = []; this.ncThrown = []; this.enemies = []; this.tokens.clear();
    this.debris.clear(); this.fireFx.clear(); this.gibs.clear(); this.texts.clear();
    for (const h of [this.player, this.bot]) {
      h.vx = h.vy = h.vz = 0; h.y = 0; h.groundY = 0; h.impaled = false; h.grounded = true; h.fellOut = false; h.hidden = false; h.facing = 1; h.attack = null; h.weapon = h === this.player ? h.weapon : null;
      h.latchers = []; h.latchMash = 0; h.latchFace = null;   // [foes] 매달린 인간돼지 풀기
      if (h.state !== 'ko') h.setState('idle');
    }
    // [goldtrophy] 황금 대도끼 장착 중이면 스테이지마다 빈손일 때 다시 쥐여 줌 (버렸어도 다음 스테이지 시작엔 다시 듦)
    if (!this.run?.lab && !this.player.weapon && this.stats.player.fx?.has('startGoldAxe')) this.player.weapon = { type: 'goldaxe', dur: WEAPONS.goldaxe.dur };
    this.player.x = 3; this.player.z = 0;
    this.bot.x = 1.6; this.bot.z = 0.9;
    if (i > 0) {
      const heal = Math.min(this.player.maxHp - this.player.hp, Math.round(this.player.maxHp * (STAGE_HEAL + this.stats.player.regen)));
      this.player.hp += heal;
      if (heal > 0) this.stageHealMsg = `+${heal}`;
      if (this.bot.state === 'ko') { this.bot.setState('idle'); this.bot.hp = Math.round(this.bot.maxHp * 0.5); }
    }
    this.actors = [this.player, this.bot, ...(this.bot2 ? [this.bot2] : [])];
    this.camX = 0; this.camMax = 0; this.zoomK = 1; this.zoomWant = 1; this.lock = null; this.zoneIdx = 0;
    this.lastSafe = { x: 3, z: 0, y: 0 };
    this.curSeg = null;
    this.running = true;
    this.banner(`STAGE ${i + 1} — ${this.stage.biome.name}`, 2.4);
    if (this.stageHealMsg) { this.texts.add(3, 2.6, 0, `${this.stageHealMsg} 회복`, 'heal'); this.stageHealMsg = null; }
  }

  // ------------------------------------------------ 보너스 스테이지 (캐딜락 돌진, bonus.js)
  // from: 'chapter' = 챕터 보스를 잡은 뒤 (끝나면 챕터 결과) / 'lab' = 무기방 = 키 (끝나면 무기방으로)
  startBonus(from = 'chapter', kind = 'car') {   // [bikeclimb] kind 'bike' = 오토바이 '대공동으로'
    const bike = kind === 'bike', BB = bike ? BIKE_CLIMB : BONUS_ROAD;
    this.hooks.onBonusStart?.(kind);     // 보너스 스테이지 곡 (main.js)
    if (this.stage) this.stage.dispose(this.r);
    this.stage = new Stage(this, this.run.stage, 'city', { bonus: BB, bike });
    this.stains.init(this.stage.L, BB.stainWindow, BB.stainH);   // 긴 코스: 핏자국 맵은 창만 만들고 차를 따라 밂
    this.props = this.stage.props; this.traps = []; this.items = [];
    this.projectiles = []; this.foeShots = []; this.ncShots = []; this.ncThrown = []; this.enemies = []; this.tokens.clear(); this.flashes = [];
    this.debris.clear(); this.fireFx.clear(); this.gibs.clear(); this.texts.clear();
    this.lock = null; this.zoneIdx = 0; this.curSeg = null; this.endTimer = -1; this.rescuePending = false;
    this.tauntQ = null; this.lastTaunt = -99;
    this.slowT = 0; this.bannerLater = null; this.hitstopT = 0; this.hsEaseT = 0; this.hsHeat = 0; this.camK = [0, 0]; this.camKV = [0, 0]; this.hfSnap = []; this.combo = 0; this.goT = 0; this.midPerkT = 0;
    for (const h of [this.player, this.bot]) {
      h.interrupt(); h.vx = h.vy = h.vz = 0; h.grounded = true; h.fellOut = false; h.hidden = false; h.facing = 1; h.invuln = 0;
      h.carry = null; h.grabbing = null; if (h.berserk) { h.berserk = false; h.berserkT = 0; }
      if (h.state === 'ko' || h.hp <= 0) h.hp = Math.max(1, Math.round(h.maxHp * 0.5));
      h.setState('idle');
    }
    this.player.weapon = null;                                  // 두 손은 핸들에 (무기는 다음 챕터에 새로 시작)
    this.actors = [this.player, this.bot, ...(this.bot2 ? [this.bot2] : [])];
    this.camX = 0; this.camMax = 0; this.camY = undefined; this.zoomK = this.zoomWant = 1;
    this.bonus = bike ? new BikeClimb(this, from) : new BonusRoad(this, from);
    this.running = true;
    this.banner(bike ? '보너스 스테이지 — 대공동으로' : '보너스 스테이지 — 캐딜락 돌진', 2.6);
  }

  // ------------------------------------------------ 메인 업데이트
  // 실제로 시뮬레이션이 진행됐으면 true (히트스톱 중엔 입력을 보존하기 위해 false)
  update(dt) {
    this.tickHitFeel(dt);   // 맞은 적 떨림·화면 스프링·연속 정지 누적은 실제 시간으로 (히트스톱 중에도)
    // 슬로우 모션 (보스 처치): 실제 시간으로 줄어들고, 마지막 30% 동안 서서히 원래 속도로
    if (this.bannerLater && (this.bannerLater.t -= dt) <= 0) { this.banner(this.bannerLater.text, 2.2); this.bannerLater = null; }   // 슬로우 모션이 끝난 뒤 알림
    if (this.slowT > 0) {
      this.slowT -= dt;
      const f = Math.max(0, this.slowT) / BOSS_DEATH.time;
      dt *= f < .3 ? 1 - (1 - this.slowK) * (f / .3) : this.slowK;
    }
    this.frameDt = dt;
    if (!this.running) return false;
    if (this.hitstopT > 0) {
      this.hitstopT -= dt; this.shakeMag *= Math.pow(0.02, dt);
      if (this.hitstopT <= 0 && this.hsEaseOn) this.hsEaseT = HITFEEL.easeTime;   // 새 방식: 긴 정지가 풀릴 때 몇 프레임 느리게
      return false;
    }
    if (this.hsEaseT > 0) {   // 정지 뒤 감속 복귀 (0.3배 → 1배)
      const u = 1 - this.hsEaseT / HITFEEL.easeTime;
      this.hsEaseT -= dt;
      dt *= HITFEEL.easeFrom + (1 - HITFEEL.easeFrom) * Math.max(0, Math.min(1, u));
    }
    this.time += dt;
    this.run.time += dt;
    this.shakeMag *= Math.pow(0.02, dt);

    if (!this.bonus) this.handleDevKeys();
    if (this.stage.factory) { this.updateCollapse(dt); this.updateCages(dt); }   // 육포 공장: 무너지는 바닥(캐릭터를 싣고 움직임 — 물리 전에) · 탈출 우리
    for (const a of this.actors) if (!(this.bonus && a.team === 'hero') && !((a === this.bot || a === this.bot2) && a.hidden)) a.update(dt);   // [labghost] 쉬는(숨긴) 동료는 움직이지 않음 — 무기방에서 인간형 펄리수 나노 수리가 쓰러짐을 풀어 안 보이는 채로 싸우던 버그   // 보너스: 골든 드래곤·펄리수는 차에 앉아 있음 (bonus.js가 자리에 앉힘)
    if (this.bonus) this.bonus.update(dt);
    const P = this.player;
    if (this.stats?.fun?.has('goldTrail')) this.funTrail(P, dt);   // [trophy2] 재미 설정 '금빛 발자국'
    // 새 지형 구간에 들어서면 짧게 안내
    const seg = this.stage.segments.find(sg => P.x >= sg.a && P.x < sg.b);
    // 지형 안내는 한 판에 종류별로 처음 한 번만 (같은 종류 구간이 여러 번 나오거나 경계를 오가도 다시 안 뜸)
    if (seg && seg !== this.curSeg) {
      this.curSeg = seg;
      this.run.hintSeen ??= new Set();
      if (SEG_HINTS[seg.type] && !this.run.hintSeen.has(seg.type)) { this.run.hintSeen.add(seg.type); this.banner(SEG_HINTS[seg.type], 1.6); }
    }
    if (P.grounded && P.floor > -90 && P.state !== 'ko' && [-.4, .4].every(d => this.floorAt(P.x + d, P.z) > -90 && this.floorAt(P.x, P.z + d * .7) > -90) && !this.stage.voidAt?.(P.x, P.z) && !this.stage.beltAt?.(P.x, P.z) && !this.traps.some(t => t.inBand && P.x >= t.a - .5 && P.x <= t.b + .5)) {   // 움직이는 엘리베이터 위·옆은 빼고   // [pitwall] 컨베이어 위도 빼고 (구조 프로토콜로 되살아나 쓰러져 있는 동안 컨베이어가 구덩이로 실어 가 또 떨어짐)   // [balance1] 지하(음수 바닥)도 안전한 자리로 셈 — 예전엔 0 이상만이라 대공동 승강로에서 위층으로 되돌아가 다시 떨어짐
      this.lastSafe = { x: P.x, z: P.z, y: P.floor };
    }
    this.separate();
    this.updateFire(dt);
    this.updateTaunt(dt);
    this.updateFlung();
    this.clampHeroes();
    this.updateProjectiles(dt);
    a3Tick(this, dt);   // [alpha3] 두 번째 동료 따라오기·맨손 기록
    updateFoeShots(this, dt);   // [foes] 해체꾼 갈고리·조련사 사슬 끌어오기·날아가는 식칼
    updateNcFoes(this, dt);   // [ncfoes] 전류 폭탄·던진 관객·감전 응징 창·이름표
    updateTgd(this, dt);   // [tgdragon] 날기·추락·드럼통·불덩이·불바다·황금 폭포
    updateBeast(this, dt);   // [beast] 기관총 탄·유도 미사일·배기 연기·발소리
    updateBfg(this, dt);   // [ending] 전갈 BFG 플라즈마탄
    updateLzFoes(this, dt);   // [lizard] 투창·불침·불바다
    updateRpFoes(this, dt);   // [rpfoes] 안장 위 기수·주인공, 리벳·총알, 기름 웅덩이, 드론에 매달린 상대
    for (const it of this.items) it.update(dt, this);
    for (const p of this.props) p.update(dt, this);
    for (const t of this.traps) t.update(dt, this);
    this.updateCars(dt);
    updateBombers(this, dt);   // [bomberfuse] 불붙은 폭죽 꼬마·남은 폭탄
    // [rescuefix] 구조 프로토콜 안전장치: 펄리수가 막히거나 다른 상태에 묶여 BOT.rescueWarp초 안에 못 오면 부스터로 곁에 와서 수리 시작
    this.rescueT = this.rescuePending ? (this.rescueT ?? 0) + dt : 0;
    if (this.rescuePending && this.rescueT > BOT.rescueWarp && this.bot && this.bot.state !== 'repair' && this.bot.state !== 'ko') {
      const b = this.bot, p = this.player, s = this.stage.safeSpot?.(p.x - .75, p.z) ?? { x: p.x - .75, z: p.z };
      b.interrupt?.(); b.flung = null; b.hitstun = 0;
      b.x = s.x; b.z = s.z; b.y = this.floorAt(s.x, s.z); b.vx = b.vy = b.vz = 0; b.grounded = true; b.facing = p.x > b.x ? 1 : -1;
      this.debris.puff(b.x, b.y + .5, b.z, [0xff8a1f, 0xffe14a, 0x888888], 12, 2, .15, .4, -0.5);
      b.setState('repair'); this.say(b, '구조 프로토콜 가동!');
    }
    this.debris.update(dt, (x, z) => this.floorAt(x, z), this.bloodHooks);
    this.fireFx.update(dt, (x, z) => this.floorAt(x, z));   // [firefx]
    for (const a of this.actors) { a.updateBlood(dt); a.updateSettle(dt); }
    this.updateLHint();
    this.gibs.update(dt);

    for (const a of this.actors) if (a.remove) this.releaseToken(a);
    this.actors = this.actors.filter(a => !a.remove || a.team === 'hero');
    this.enemies = this.actors.filter(a => a.team === 'enemy');
    this.items = this.items.filter(i => !i.remove);
    this.props = this.props.filter(p => !p.broken);

    if (this.god && !this.run.lab) this.player.hp = this.player.maxHp;   // [godmode] 개발자 모드 무적: 체력을 늘 채움
    if (this.bonus) { /* 보너스: 차·장애물은 bonus.update */ } else if (this.run.lab && this.lab?.trial) this.updateTrial(dt); else if (this.run.lab) this.updateLab(dt); else if (this.run.tutorial) { if (this.tut?.update(dt) === 'end') { const sk = this.tut.skipped; this.tut = null; this.running = false; this.hooks.onTutorialEnd?.(sk); return true; } }   /* [tutmain] 본 게임 튜토리얼 (테스트 룸 — 구역 없음) */ else { this.updateZones(dt); this.checkMidSave(); }
    this.updateCamera(dt);
    if (!this.run.lab || this.bonus) this.cullBehind(dt);
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.goT > 0 && !this.goWas && this.player.alive && !this.bonus) this.heroVo?.('gogo');   // [herovo] GO ▶ 표시가 새로 뜰 때 'Go! Go! Go!'
    this.goWas = this.goT > 0;
    if (this.goT > 0) this.goT -= dt;
    if (this.midPerkT > 0 && (this.midPerkT -= dt) <= 0 && this.player.alive) this.hooks.onMidPerk?.();   // [midperk]
    if (!this.run.lab) for (const e of this.enemies) if (e.isBoss && e.alive && !e.halfFed && e.hp < e.maxHp * .5) { e.halfFed = true; this.supplyDrop(SUPPLY.bossHalfFood); }   // [balance1] 보스 체력 절반: 음식 보급

    if (this.endTimer >= 0) {
      this.endTimer -= dt;
      if (this.endTimer < 0) { this.running = false; this.hooks.onRunEnd(false); }
    }
    if (!this.bonus && !this.run.lab && !this.run.tutorial && !this.lock && this.zoneIdx >= this.stage.zones.length && this.player.x > this.stage.L - 5 && this.endTimer < 0) {
      this.running = false;
      const final = this.run.stage + 1 >= stageCount(this.run);
      this.hooks.onStageClear(final);
    }
    return true;
  }

  handleDevKeys() {
    const inp = this.input;
    if (inp.pressed('KeyT')) {
      const n = this.stats.bot.tactics;
      if (n > 1) {
        this.bot.tactic = (this.bot.tactic + 1) % n;
        this.say(this.bot, `전술: ${this.bot.tacticDef.name}`);
      } else this.say(this.bot, '전술 칩 미장착 (정비소)');
    }
    if (this.dev && inp.pressed('KeyB')) this.spawnEnemy(pick(Object.keys(ENEMIES).filter(k => !ENEMIES[k].boss)), Math.random() < .5 ? -1 : 1);
  }

  separate() {
    const list = this.actors;
    const ramming = x => x.state === 'attack' && x.attack?.run && (x.attack.def.nc === 'ram' || x.attack.def.nc === 'pin');   // [onscreen]
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.state === 'down' || a.state === 'ko' || a.latchOn) continue;   // [foes] 매달린 인간돼지는 밀지 않음
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.state === 'down' || b.state === 'ko' || b.latchOn) continue;
        if (a.team === 'hero' && b.team === 'hero') continue; // 주인공 ↔ 볼트: 충돌 없음 (겹쳐 지나감)
        if (this.bonus && (a.team === 'hero' || b.team === 'hero')) continue;   // 보너스: 차에 탄 사람은 밀지 않음 (차가 직접 판정)
        // [onscreen] 질주하는 황소 돼지는 주인공 편을 몸으로 밀지 않음 — 맞히거나(날림) 겹쳐 지나감. 예전엔 일어나는 중·무적일 때
        //  판정은 건너뛰고 몸 밀어내기만 돼서 '맞았는데 날아가지 않고 그냥 밀려남'
        if ((a.team === 'hero' && ramming(b)) || (b.team === 'hero' && ramming(a))) continue;
        if (a.acro?.pass || b.acro?.pass) continue;   // [acro] 재주넘기·순간 돌진 중인 채찍 여전사는 몸으로 밀지 않음 (머리 위로 넘어감)
        const dx = b.x - a.x, dz = b.z - a.z;
        const minX = (a.radius + b.radius) * 0.9;
        if (Math.abs(dx) < minX && Math.abs(dz) < 0.32) {
          const push = (minX - Math.abs(dx)) * 0.5;
          const s = dx === 0 ? (Math.random() < .5 ? -1 : 1) : sign(dx);
          // [dashpush] 대쉬 중인 주인공은 밀리지 않음 (사용자 2026-12-03 "대쉬중에는 안밀려야해") — 상대만 밀려남
          const aFix = a.state === 'attack' || a.state === 'dash', bFix = b.state === 'attack' || b.state === 'dash';
          if (!aFix) a.x -= s * push * (bFix ? 2 : 1);
          if (!bFix) b.x += s * push * (aFix ? 2 : 1);
        }
      }
      for (const p of this.props) {
        if (p.broken || (this.bonus && a.team === 'hero')) continue;
        const dx = a.x - p.x, dz = (a.z - p.z) * 1.4, d = Math.hypot(dx, dz), min = a.radius + p.radius;
        if (d < min && d > 0.0001 && a.y - p.y < 0.8 && p.y - a.y < 1.5) {   // [ghostmoto] 머리 위 높이 있는 소품(다른 층)엔 막히지 않음
          a.x += dx / d * (min - d); a.z += dz / d * (min - d) / 1.4;
          // 정면으로 밀고 들어가면 옆으로 미끄러져 돌아감 (상자·드럼통에 꽉 막히지 않게)
          if (Math.abs(a.vx) > 0.5 && Math.sign(a.vx) === -Math.sign(dx) && Math.abs(dz) < min * 0.8) {
            const side = Math.abs(dz) > 0.02 ? Math.sign(dz) : (p.z > 1 ? -1 : 1);
            a.z = clamp(a.z + side * 2.2 * (1 / 60), LANE.zMin, LANE.zMax);
          }
        }
      }
    }
  }

  clampHeroes() {
    if (this.bonus) return;
    const L = this.stage.L;
    for (const h of [this.player, this.bot]) {
      // [onscreen] 깊이마다 다른 화면 폭 (예전: viewHalf 하나 — 앞쪽 라인에선 몸이 화면 밖으로 나갔음)
      const b = this.screenBounds(h);
      const lo = b ? b[0] : this.lock ? this.lock.cx - this.viewHalf + 0.4 : this.camX - this.viewHalf + 0.4;
      const hi = b ? Math.min(b[1], L - 1) : this.lock ? this.lock.cx + this.viewHalf - 0.4 : L - 1;
      h.x = clamp(h.x, lo, hi);
    }
  }

  // ------------------------------------------------ [onscreen] 화면 안에서 싸우기 (수치 config.js ONSCREEN)
  // 깊이 z(높이 y)에서 화면에 보이는 반폭(m). 원근 카메라라 앞쪽(z가 큼)일수록 좁음 — viewHalf는 z≈2 근처 값
  // [tgdragon] 실제 카메라 줌 = 설정값 × 장면 줌(zoomK — 거대 보스가 있으면 뒤로 빠짐, updateCamera가 zoomWant로 부드럽게 따라감)
  get camZoom() { return CAMERA.zoom * (this.zoomK ?? 1); }
  //  뒤로 빠질 때 바라보는 점도 뒤(−z)로 옮김: 앞쪽 바닥 끝 너머 빈 곳 대신 위쪽(거대한 보스)에 화면을 씀. zoomShift = 줌 1 → 0 사이 1당 옮기는 거리(m)
  get camLookZ() { return CAMERA.look[1] - (1 - (this.zoomK ?? 1)) * (this.zoomShift ?? 0); }
  halfAt(z, y = 0.9) {
    const Z = this.camZoom, ly = CAMERA.look[0], lz = this.camLookZ;
    const hy = (CAMERA.eye[0] - ly) / Z, hz = (CAMERA.eye[1] - lz) / Z, n = Math.hypot(hy, hz);
    const cy = this.stage?.elev ? (this.camY ?? 0) : 0;
    const depth = ((cy + ly + hy - y) * hy + (lz + hz - z) * hz) / n;   // 카메라 앞 방향 거리
    return Math.max(2, depth * Math.tan(CAMERA.fov * Math.PI / 360) * (this.aspect || 16 / 9));
  }
  // 몸 가운데가 화면 끝에서 margin 안쪽에 있나 (실제 카메라 기준)
  onScreenAt(x, z, y = 0.9, margin = 0) { return Math.abs(x - this.camX) < this.halfAt(z, y) - margin; }
  // 보이지 않는 벽: 살아 있는 캐릭터가 지날 수 없는 x 범위 [lo, hi] (null = 벽 없음)
  //  주인공·펄리수 = 잠긴 구역(또는 화면) 끝, 적 = 한 번 화면에 들어온 뒤의 화면 끝. 낭떠러지·계단 허공은 그대로(바닥 판정은 손대지 않음)
  screenBounds(a) {
    if (this.bonus || !this.stage || !a || a.dead || a.remove || a.hidden || a.team === 'neutral') return null;
    if (a.fellOut || a.impaled || a.grabbedBy || a.latchOn || a.ncHeldBy || a.mounted || a.y < (a.groundY ?? a.y) - .6) return null;   // 떨어지는 중·잡힘·매달림·오토바이는 벽 없음
    const O = ONSCREEN, h = this.halfAt(a.z, (a.y || 0) + .9 * (a.scale || 1));
    if (a.team === 'hero') {
      if (a.state === 'ko') return null;
      const c = this.lock ? this.lock.cx : this.camX, m = O.heroMargin;
      if (this.lock && (this.zoomK ?? 1) < 1) { const hk = h * this.zoomK; return [c - hk + m, c + hk - m]; }   // [tgdzoom] 카메라가 뒤로 빠져도 싸우는 구역은 평소 넓이 그대로
      if (a === this.player && !this.lock) return this.run?.lab ? null : [c - h + m, Infinity];   // 자유 스크롤: 카메라가 주인공을 따라감 (뒤로는 못 감)
      return this.lock ? this.pitSafeBounds(c - h + m, c + h - m) : [c - h + m, c + h - m];
    }
    if (!a.entered) return null;
    const m = O.foeMargin + (a.radius ?? .35);
    return [this.camX - h + m, this.camX + h - m];
  }
  // [pitwall] 잠긴 구역 끝 보이지 않는 벽이 구덩이(낭떠러지·꼬챙이 구덩이) 위에 걸리면 벽을 구덩이 앞 가장자리로 당김
  //  (예전: 구덩이 쪽으로 뛰면 벽에 막혀 그 위에서 떨어짐 — 육포 공장 추락 대부분, QA 2026-12-09). 길 폭 절반 이상이 빈 x만 구덩이로 봄
  pitSafeBounds(lo, hi) {
    const O = ONSCREEN, st = this.stage, memo = (this.lock.pitMemo ??= new Map()), key = Math.round(lo * 5) + ',' + Math.round(hi * 5);
    if (memo.has(key)) return memo.get(key);
    const hole = x => { if (st.spikePit?.(x)) return true; let n = 0, k = 0; for (let z = LANE.zMin + .3; z <= LANE.zMax - .3; z += .5, k++) if (st.heightAt(x, z) <= -90) n++; return n * 2 >= k; };
    let a = lo, b = hi;
    for (let x = hi + .3; x >= hi - O.pitScan; x -= .1) if (hole(x)) b = Math.min(b, x - O.pitGap);   // 오른쪽 벽: 가장 안쪽 구덩이 가장자리
    for (let x = lo - .3; x <= lo + O.pitScan; x += .1) if (hole(x)) a = Math.max(a, x + O.pitGap);
    const r = b - a > 4 ? [a, b] : [lo, hi];   // 너무 좁아지면 예전 그대로
    memo.set(key, r); return r;
  }
  // 물리(actor.physics)에서 다음 x를 받아 벽에 막거나 튕김. 날아가던 몸(넘어짐·경직)은 수평 속도를 거꾸로 × bounce + 흙먼지·쿵
  screenWall(a, nx) {
    const b = this.screenBounds(a);
    if (!b || (nx >= b[0] && nx <= b[1])) return nx;
    const side = nx < b[0] ? -1 : 1, edge = side < 0 ? b[0] : b[1];
    if ((nx - a.x) * side <= 0) return nx;                    // 밖에서 안쪽으로 들어오는 중이면 그대로
    const O = ONSCREEN, fly = a.state === 'down' || a.state === 'hurt' || a.state === 'dying' || !a.grounded;
    if (fly && Math.abs(a.vx) > O.bounceMin && a.vx * side > 0) {
      a.vx = -a.vx * O.bounce;
      if (this.time - (a.wallBumpT ?? -9) > .25) {             // 흙먼지 + 쿵 (한 번 튕길 때 한 번)
        a.wallBumpT = this.time;
        this.debris.puff(edge + side * .25, a.y + .7 * (a.scale || 1), a.z, [0xbdb6a6, 0x9c958a, 0x8a8478], 9, 1.8, .13, .4, 0.1);
        this.sfx?.('thud'); if (!(a.quietT > this.time)) this.shake(.06);   // [bfgquiet] 전갈 BFG에 날아간 몸은 화면 흔들림 없음
        (this.onscreenLog ??= {}).bounce = (this.onscreenLog.bounce || 0) + 1;
      }
    } else if (a.vx * side > 0) a.vx = 0;
    return (a.x - edge) * side > 0 ? a.x : edge;               // 이미 밖이면 더 나가지만 않게
  }

  updateCamera(dt) {
    this.zoomK = (this.zoomK ?? 1) + ((this.zoomWant ?? 1) - (this.zoomK ?? 1)) * Math.min(1, dt * 1.6);   // [tgdragon] 장면 줌 (용이 화면에 있으면 뒤로 빠짐)
    this.viewHalf = Math.min(10.5, 5.3 * this.aspect - 0.6) / this.camZoom;   // 화면에 보이는 반폭 (카메라를 당기면 좁아짐)
    let target = this.bonus ? this.bonus.camTarget() : this.lock ? this.lock.cx : this.run?.lab ? this.player.x : Math.max(this.camX, this.player.x + 1.2);   // 무기방은 좌우 자유 / 보너스는 차를 따라감 (각도·높이·거리는 그대로)
    const vhK = this.viewHalf * (this.zoomK ?? 1);   // [tgdzoom] 카메라가 뒤로 빠져도 무대 끝 제한은 평소 화면 폭 기준 (끝에 있는 보스 구역에서 보스가 화면 끝으로 밀리지 않게)
    target = clamp(target, vhK - 1.5, this.stage.L - vhK + 1);
    if (this.camX === 0) this.camX = target;
    this.camX += (target - this.camX) * Math.min(1, dt * (this.bonus ? 8 : 4));
    // 층(육포 공장): 카메라는 각도 그대로 높이만 주인공이 딛은 층을 따라감 + 핏자국 맵도 그 층으로 옮김
    const fy = this.stage.elev ? (this.player?.groundY ?? 0) : 0;
    const falling = this.stage.factory?.finale?.st.phase === 'fall' || this.stage.factory?.finale?.st.phase === 'hang';   // 피날레 낙하 중엔 빨리 따라감
    this.camY = (this.camY ?? fy) + (fy - (this.camY ?? fy)) * Math.min(1, dt * (falling ? FACTORY_FINALE.camFollow : FACTORY.camFollow));
    this.stains.setFloor?.(Math.round(fy * 2) / 2);
    if (this.bonus || this.stains.win) this.stains.follow(this.camX);   // [carpet] 긴 스테이지(나이트클럽)도 창 모드면 따라 밂
  }

  // 화면은 뒤로 돌아가지 않으므로, 지나온 화면 밖(왼쪽)의 시체·부위·아이템·오브젝트는 정리 (다시 볼 일이 없음)
  cullBehind(dt) {
    this.camMax = Math.max(this.camMax || 0, this.camX);
    this.cullT = (this.cullT || 0) - dt;
    if (this.cullT > 0) return;
    this.cullT = 0.5;
    const cut = this.camMax - this.viewHalf - 3;     // 전투 구역 고정 때 화면이 살짝 되돌아오는 만큼 여유
    const g0 = this.gibs.list.length;
    this.gibs.list = this.gibs.list.filter(g => g.pos[0] > cut);
    this.gibs.spurts = this.gibs.spurts.filter(s => s.actor.x > cut);
    for (const a of this.actors) if (a.team === 'enemy' && a.dead && a.x < cut) a.remove = true;
    for (const it of this.items) if (it.x < cut) it.remove = true;
    for (const p of this.props) if (p.x < cut && p.fuse < 0) p.broken = true;
    this.culled = (this.culled || 0) + g0 - this.gibs.list.length;
  }

  // ------------------------------------------------ 육포 공장: 탈출 우리 (FACTORY_CAGE)
  // 우리마다 진짜 'humanpig' 모델이 갇혀 창살을 흔듦 (적 목록엔 없음 — 그리기·자세만). 구역 웨이브가 시작되면 그 웨이브의 인간돼지 일부가
  //  화면 끝 대신 근처 우리에서 문을 부수고 뛰쳐나옴(cageWave → burstCage). 매복 우리(ambush)는 주인공이 가까이 오면 터짐
  initCages() {
    const st = this.stage, C = FACTORY_CAGE;
    if (!st.cages || st.cagesReady) return;
    st.cagesReady = true;
    const spots = [[-.55, .42], [.55, .6], [0, 1.05], [-.7, 1.15], [.75, 1.2]];   // [foes] 2026-12-02 우리마다 최대 5마리 (떼거리)
    for (const c of st.cages) {
      c.captives = [];
      for (let k = 0; k < c.n; k++) {
        const [dx, dz] = spots[k % spots.length];
        const e = new Enemy(this, 'humanpig', c.x + dx, C.zBack + dz);
        e.y = c.y + .1; e.grounded = true; e.facing = k % 2 ? -1 : 1; e.homeX = e.x; e.homeZ = e.z; e.ph = k * 1.7 + c.x;
        c.captives.push(e);
      }
      c.burstQ = [];
    }
  }
  // 이 웨이브 큐에서 인간돼지를 우리 몫만큼 빼서 우리에서 내보낼 예약
  cageWave(L) {
    const st = this.stage, zi = L.zone.idx;
    if (!st.cages || zi == null) return;
    this.initCages();
    let k = 0;
    for (const c of st.cages) {
      if (c.zone !== zi) continue;
      let take = 0;
      const want = c.release[L.wave] ?? 0;
      while (take < want && c.left - take > 0) { const i = L.queue.indexOf('humanpig'); if (i < 0) break; L.queue.splice(i, 1); take++; }
      if (take) c.burstQ.push({ t: .5 + k++ * .5, n: take });
    }
  }
  cagesBusy() { return !!this.stage.cages?.some(c => c.burstQ?.length || c.captives?.some(e => e.leap)); }
  // 문을 부수고 n마리를 내보냄
  burstCage(c, n) {
    const C = FACTORY_CAGE;
    n = Math.min(n, c.captives.filter(e => !e.leap).length);
    if (n <= 0) return 0;
    if (c.gateT < 0) {   // 문이 터짐: 불꽃·녹 가루·쇳소리·짧은 흔들림
      c.gateT = 0;
      const gx = c.x, gy = c.y + .8, gz = C.zBack + C.d;
      this.debris.sparks(gx + .9, gy, gz, 0xfff0b0, 16, 5);
      this.debris.puff(gx, c.y + .4, gz, [0x6a4630, 0x553222, 0x8a7a68], 18, 2.4, .14, .7, -0.2);
      this.sfx?.('clang'); this.sfx?.('crush'); this.shake(.25);
    }
    const free = c.captives.filter(e => !e.leap);
    for (let i = 0; i < n; i++) {
      const e = free[i];
      let x1 = c.x + (i - (n - 1) / 2) * 1.3, z1 = C.landZ + (i % 2) * .5;
      if (this.floorAt(x1, z1) < -90 || this.stage.spikePit(x1)) { const s = this.stage.safeSpot(x1, z1); x1 = s.x; z1 = s.z; }
      e.leap = { t: -i * C.burstGap, x0: e.x, z0: e.z, y0: e.y, x1, z1 };
      c.left--;
    }
    return n;
  }
  updateCages(dt) {
    const st = this.stage, C = FACTORY_CAGE, p = this.player;
    if (!st.cages?.length) return;
    this.initCages();
    for (const c of st.cages) {
      if (c.gateT >= 0) c.gateT += dt;
      for (const b of c.burstQ) b.t -= dt;
      while (c.burstQ.length && c.burstQ[0].t <= 0) this.burstCage(c, c.burstQ.shift().n);
      // 매복 우리: 전투가 있는 판(시험 플레이·본 게임)에서 주인공이 가까이 오면 터짐
      if (c.ambush && !c.fired && st.zones.length && p.alive && Math.abs(p.x - c.x) < C.ambushR && Math.abs(p.y - c.y) < 1.5) { c.fired = true; this.burstCage(c, c.ambush); }
      const near = Math.abs(p.x - c.x) < 7 && Math.abs(p.y - c.y) < 2;
      for (let i = c.captives.length - 1; i >= 0; i--) {
        const e = c.captives[i];
        e.st += dt;
        if (e.leap && e.leap.t >= 0) {   // 뛰쳐나옴: 포물선으로 길 위에 떨어짐 → 진짜 적으로 바꿈
          const L = e.leap, u = Math.min(1, (L.t += dt) / C.leapT);
          if (e.state !== 'jump') e.setState('jump');
          e.x = L.x0 + (L.x1 - L.x0) * u; e.z = L.z0 + (L.z1 - L.z0) * u;
          e.y = L.y0 + (this.floorAt(L.x1, L.z1) - L.y0) * u + Math.sin(u * Math.PI) * C.leapH;
          e.facing = L.x1 >= L.x0 ? (p.x >= e.x ? 1 : -1) : -1;
          if (u >= 1) {
            const ne = this.spawnEnemy('humanpig', 1);
            ne.x = L.x1; ne.z = L.z1; ne.y = this.floorAt(L.x1, L.z1); ne.groundY = ne.y; ne.mad = true; ne.cool = .35; ne.facing = e.facing; ne.fromCage = true;
            this.debris.puff(ne.x, ne.y + .1, ne.z, [0xbdb6a6, 0x9c958a], 8, 1.4, .14, .45, -0.2);
            c.captives.splice(i, 1);
          }
        } else {   // 갇혀 있음: 가까이 오면 창살에 몸을 부딪치며 울부짖음(taunt·제자리 질주), 아니면 헐떡임
          if (e.leap) { if ((e.leap.t += dt) < 0 && e.state !== 'taunt') e.setState('taunt'); }
          else {
            const ph = (this.time * .9 + e.ph) % 3;
            const want = near ? (ph < 1.2 ? 'taunt' : 'walk') : 'idle';
            if (e.state !== want) { e.setState(want); e.tauntT = 99; }
            if (near) e.facing = p.x >= e.x ? 1 : -1;
          }
          if (e.state === 'walk') e.walkPhase += dt * 9;
          e.x = e.homeX + (e.state === 'walk' ? Math.sin(this.time * 11 + e.ph) * .06 : 0);   // 창살에 부딪쳐 들썩임
          e.z = e.homeZ;
        }
        e.pose(dt);
      }
    }
  }
  drawCages(r) {
    const st = this.stage, C = FACTORY_CAGE;
    if (!st.cages?.length || !st.cagesReady) return;
    const gate = getModel(r, 'fp_gate').mesh;
    for (const c of st.cages) {
      if (Math.abs(c.x - this.camX) > this.viewHalf + 4) continue;
      const u = c.gateT < 0 ? 0 : Math.min(1, c.gateT / .22), k = u < 1 ? u * u * (3 - 2 * u) * 1.12 : 1 - Math.sin(Math.min(1, (c.gateT - .22) / .5) * Math.PI) * .08;   // 확 젖혀졌다 살짝 되튐
      mat4.identity(M); mat4.translate(M, c.x - C.w / 2 + .1, c.y + .1, C.zBack + C.d - .06);
      mat4.rotateY(M, C.gateOpen * k + (c.gateT < 0 && c.captives?.some(e => e.state === 'taunt') ? Math.sin(this.time * 30) * .015 : 0));   // 닫힌 문도 들이받히면 덜컹
      r.drawMesh(gate, M, null, 0, 1, null, true);
      for (const e of c.captives) e.draw(r);
    }
  }

  // ------------------------------------------------ 육포 공장 피날레: 바닥 붕괴 → 단계별 낙하 → 시체 구덩이 (FACTORY_FINALE)
  // 무너지는 바닥(slab)은 움직이는 발판: makeElev가 st.y를 바닥 높이로 돌려주고, 여기서 판 위 캐릭터·아이템·조각을 판과 같이 옮김
  //  (groundY도 판 높이로 맞춰 추락사·추락 비명이 나지 않게). 단계: idle → crack(금 감) → fall ↔ hang(걸려 덜컹, stops마다) → landed
  updateCollapse(dt) {
    const fin = this.stage.factory.finale;
    if (!fin) return;
    const F = FACTORY_FINALE, S = fin.st, p = this.player;
    S.phase ??= 'idle';
    if (S.phase === 'landed') return;
    if (S.phase === 'idle') {
      if (p.alive && p.x >= fin.trigger && p.grounded && p.y > fin.yUp - .5) {
        S.phase = 'crack'; S.t = 0; S.tilt = 0;
        this.banner('⚠ 바닥이 무너진다 ⚠', 1.4); this.sfx?.('alarm'); this.sfx?.('clang');
      }
      return;
    }
    S.t += dt;
    const onSlab = x => x >= fin.a - .2 && x < fin.a + fin.slab + .2;
    const bits = (n, k = 1) => { for (let i = 0; i < n; i++) { const x = fin.a + Math.random() * fin.slab; this.debris.puff(x, S.y, rand(-5, 5), [0x5a5550, 0x6b4a36, 0x2a2624], 3, 1.5 * k, .12, .6, 1); } };
    if (S.phase === 'crack') {   // 금이 가며 삐걱: 가볍게 떨리고 먼지·불꽃
      if (Math.random() < dt * 8) { this.shake(.08); bits(2); }
      if (Math.random() < dt * 3) this.debris.sparks(fin.a + Math.random() * fin.slab, S.y, rand(-4, 5), 0xfff0b0, 5, 3);
      if (S.t > F.crack * .5 && !S.c2) { S.c2 = true; this.sfx?.('crush'); this.shake(.2); }
      if (S.t >= F.crack) this.dropSlab(0);
      return;
    }
    if (S.phase === 'fall') {
      S.v = Math.min(F.vmax, S.v + F.grav * dt);
      const target = S.stop < F.stops.length ? F.stops[S.stop] : fin.floorY;
      const ny = Math.max(target, S.y - S.v * dt);
      S.tilt += (Math.sin(S.t * 5) * .02 - S.tilt) * Math.min(1, dt * 4);
      this.moveSlab(fin, ny, onSlab);
      if (Math.random() < dt * 10) bits(1, 2);
      this.slabScrape(fin, dt);   // [bossfix] 판 끝이 갱도 벽을 긁으며 떨어짐: 불꽃·끼익·낮은 진동
      if (ny <= target) { if (S.stop < F.stops.length) this.joltSlab(fin, S.stop); else this.landSlab(fin, onSlab); }
      return;
    }
    if (S.phase === 'hang') {    // 걸려서 삐걱이며 흔들림 → 다시 끊어져 떨어짐
      S.tilt = Math.sin(S.t * 6) * .012 * (1 + S.stop) + S.tilt0 * Math.max(0, 1 - S.t * 2);
      if (Math.random() < dt * 4) { this.shake(.06 + S.stop * .03); bits(2); }
      if (Math.random() < dt * 2.5) this.debris.sparks(fin.a + (Math.random() < .5 ? .4 : fin.slab - .4), S.y - .6, rand(-4, 5), 0xfff0b0, 6, 3);
      if (S.t > S.hangT * .6 && !S.creak) { S.creak = true; this.sfx?.('clang'); }
      if (S.t >= S.hangT) this.dropSlab(S.stop + 1);
    }
  }
  dropSlab(stop) {
    const S = this.stage.factory.finale.st, fin = this.stage.factory.finale;
    S.phase = 'fall'; S.stop = stop; S.v = stop ? 2.5 : 1; S.t = 0; S.creak = false;
    this.sfx?.(stop ? 'clang' : 'boom'); this.sfx?.('crush'); this.shake(stop ? .45 : .7);
    this.fileSfx?.('slam', .7);   // [bossfix] 끊어지며 '쿵' (사용자가 고른 내동댕이 녹음)
    this.rumble(stop ? 120 : 200, .5);
    if (!stop) {   // 처음 무너질 때: 펄리수도 판 위로 (같이 떨어짐), 판 밖에 있던 사람도 판 위로
      for (const h of [this.player, this.bot]) if (!h.hidden && h.state !== 'ko') { h.x = clamp(h.x, fin.a + .8, fin.a + fin.slab - .8); if (h === this.bot) { h.x = clamp(this.player.x - 1.2, fin.a + .8, fin.a + fin.slab - .8); h.y = S.y; } }
    }
  }
  // 판을 ny로 옮김 (판 위 캐릭터·아이템·조각도 같이)
  moveSlab(fin, ny, onSlab) {
    const S = fin.st, dy = ny - S.y;
    for (const a of this.actors) {
      if (!onSlab(a.x) || a.y < S.y - .5 || a.y > S.y + 6) continue;
      a.y += dy; a.groundY = ny; a.fellOut = false;
      if (a.team === 'enemy') a.fallScream = true;   // 계획된 낙하: 추락 비명 없음
    }
    for (const it of this.items) if (onSlab(it.x) && it.y > S.y - .5 && it.y < S.y + 6) it.y += dy;
    for (const g of this.gibs.list) if (onSlab(g.pos[0]) && g.pos[1] > S.y - .5 && g.pos[1] < S.y + 6) g.pos[1] += dy;
    S.y = ny;
  }
  // 걸림: 세게 덜컹 (흔들림·정지·불꽃·쇳소리), 판 위 캐릭터는 휘청 → 잠시 매달려 삐걱
  joltSlab(fin, i) {
    const F = FACTORY_FINALE, S = fin.st;
    S.phase = 'hang'; S.t = 0; S.hangT = F.hang[i] ?? 1; S.tilt0 = (i % 2 ? -1 : 1) * .04 * (1 + i * .5); S.creak = false;
    this.slabImpact(fin, i, false);   // [bossfix] 걸릴 때마다 '쿵!' — 녹음+합성음 겹침, 큰 흔들림·멈춤·화면 밀림·흙먼지·불꽃·진동 (점점 세게)
    for (const a of this.actors) {
      if (a.dead || a.hidden || a.state === 'ko' || Math.abs(a.y - S.y) > .3 || a.x < fin.a - .2 || a.x > fin.a + fin.slab + .2) continue;
      if (a.state === 'idle' || a.state === 'walk' || a.state === 'jump') { a.interrupt?.(); a.setState('hurt'); a.hitstun = a.team === 'hero' ? .3 : .5; a.hurtK = .6; }
    }
    // 두 번째로 걸렸을 때: 위에서 인간돼지가 뛰어내려 같이 떨어짐 (판 위 싸움)
    if (i === F.riders.at && this.stage.zones.length) for (const t of F.riders.types) {
      const e = this.spawnEnemy(t, 1);
      e.x = fin.a + 1.5 + Math.random() * (fin.slab - 3); e.z = rand(-2.5, 3.5); e.y = S.y + 4 + Math.random() * 2; e.groundY = S.y; e.mad = true; e.fallScream = true; e.vy = 0;
    }
  }
  landSlab(fin, onSlab) {
    const F = FACTORY_FINALE, S = fin.st;
    this.moveSlab(fin, fin.floorY, onSlab);
    S.phase = 'landed'; S.tilt = 0;
    this.stage.landFinale();
    for (const a of this.actors) { if (a.x >= fin.a) a.groundY = fin.floorY; }
    this.slabImpact(fin, F.stops.length, true);   // [bossfix] 마지막 착지: 가장 센 '쾅!' + 시체 더미에 처박혀 피·살점이 사방으로
    this.sfx?.('splat');
    for (let i = 0; i < F.land.bleed; i++) this.bleed(fin.a + Math.random() * fin.slab, fin.floorY + .2 + Math.random() * .6, rand(-4, 5), Math.random() < .5 ? -1 : 1, F.land.blood);   // 시체 더미에 처박힘: 피·살점이 튐
    this.debris.puff(fin.a + fin.slab / 2, fin.floorY + .3, 0, [0x5a5550, 0x6e1010, 0x8a7a68], 40, 5, .18, 1, .6);
    for (let i = 0; i < F.land.chunks; i++)   // 살점·뼛조각 덩어리가 높이 튐
      this.debris.puff(fin.a + Math.random() * fin.slab, fin.floorY + .4, rand(-4, 5), [0x7a1010, 0x5a0c0c, 0xbc937c, 0x9c8a74], 6, 6, .2, 1.4, .3);
    for (let i = 0; i < 14; i++) this.stains?.add?.(fin.a + Math.random() * fin.slab, fin.floorY, rand(-3.5, 5), 1, 1, .5 + Math.random() * .6);
  }
  // [bossfix] 2026-12-02 사용자: '바닥 붕괴 연출이 임팩트가 약하다 — 떨어지고 걸릴 때마다 최소한 묵직한 쿵 소리와 화면 흔들림·진동'
  //  i = 몇 번째 걸림 (0, 1, 2), land = 마지막 착지. 수치 FACTORY_FINALE.impact (걸릴수록 세게)
  slabImpact(fin, i, land) {
    const F = FACTORY_FINALE, I = F.impact, S = fin.st, k = land ? I.landK : 1 + i * I.step;
    this.shake(land ? F.landShake : F.jolt[i] ?? .8);
    this.hitstopT = Math.max(this.hitstopT, land ? I.landStop : I.stop + i * I.stopStep);
    this.camK[1] = -I.kick * k; this.camKV[1] = 0;   // 화면이 아래로 '덜컥' 내려앉았다 튀어 오름 (스프링)
    this.fileSfx?.('slam', Math.min(1.6, I.slamVol * k));   // 사용자가 고른 '쿠웅' 녹음 (내동댕이)
    if (land) this.fileSfx?.('explode', I.blastVol);       // 착지는 폭발 녹음을 낮게 깔아 '쾅'
    this.sfx?.('heavy', Math.min(1.6, k)); this.sfx?.('crush', Math.min(1.5, .8 + .2 * k)); this.sfx?.('clang', land ? .7 : 1); if (land || i >= 1) this.sfx?.('boom', .5 + .25 * k);
    this.rumble(land ? I.landVib : I.vib + i * I.vibStep, Math.min(1, .55 + .15 * k));
    const y = S.y;
    for (const x of [fin.a + .3, fin.a + fin.slab - .3]) {   // 걸린 자리(판 양 끝): 불꽃·녹 가루
      this.debris.sparks(x, y - .4, rand(-3, 4), 0xfff0b0, Math.round(I.sparks * k), 6);
      this.debris.puff(x, y - .3, rand(-4, 4), [0x6a4630, 0x5a5550, 0x3a3532], Math.round(10 * k), 2.8, .16, .9, 1);
    }
    for (let j = 0; j < I.dust * k; j++) {   // 판 둘레로 퍼지는 흙먼지 (발밑에서 옆으로 확 퍼짐)
      const x = fin.a + Math.random() * fin.slab, z = rand(-4, 5.5);
      this.debris.puff(x, y + .15, z, [0x8a8274, 0x6e675c, 0x5a544c], 3, 3.4, .2, .9, -.4);
    }
    for (let j = 0; j < 4 + i * 3; j++) this.debris.puff(fin.a + Math.random() * fin.slab, y + 7 + Math.random() * 4, rand(-4, 4), [0x5a5550, 0x3a3532], 2, 1.2, .22, 1.6, 1);   // 위에서 떨어지는 파편
    for (const a of this.actors) {   // 판 위 캐릭터는 휘청 (착지는 무릎이 꺾이듯 짧게)
      if (a.dead || a.hidden || a.state === 'ko' || Math.abs(a.y - y) > .3 || a.x < fin.a - .2 || a.x > fin.a + fin.slab + .2) continue;
      if (a.state === 'idle' || a.state === 'walk' || a.state === 'jump') { a.interrupt?.(); a.setState('hurt'); a.hitstun = (a.team === 'hero' ? .3 : .5) * (land ? .8 : 1); a.hurtK = .6; }
    }
  }
  // [bossfix] 자유 낙하 중: 판 양 끝이 갱도 벽을 긁음 — 속도에 따라 불꽃·끼익·낮은 흔들림
  slabScrape(fin, dt) {
    const S = fin.st, I = FACTORY_FINALE.impact, v = S.v / FACTORY_FINALE.vmax;
    this.shakeMag = Math.max(this.shakeMag, I.fallShake * v);
    if (Math.random() < dt * I.scrapeSparks * v) for (const x of [fin.a + .15, fin.a + fin.slab - .15]) this.debris.sparks(x, S.y + rand(-.3, .2), rand(-4, 5), 0xffd27a, 4, 4);
    S.scrapeT = (S.scrapeT ?? 0) - dt;
    if (S.scrapeT <= 0 && v > .2) { S.scrapeT = I.scrapeGap; this.sfx?.(Math.random() < .5 ? 'clang' : 'crush', .25 + .3 * v); }
  }
  // [bossfix] 휴대폰 진동 · 게임패드 진동 (지원할 때만, 실패해도 조용히)
  rumble(ms, k = .6) {
    try { if (navigator.vibrate && matchMedia?.('(pointer: coarse)').matches) navigator.vibrate(Math.round(ms)); } catch (e) { /* 지원 안 함 */ }
    try { for (const gp of navigator.getGamepads?.() ?? []) gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: Math.round(ms), strongMagnitude: k, weakMagnitude: k * .6 })?.catch?.(() => {}); } catch (e) { /* 지원 안 함 */ }
  }
  drawSlab(r) {
    const sl = this.stage.slab, fin = this.stage.factory?.finale;
    if (!sl || !fin) return;
    const S = fin.st, cx = (sl.x0 + sl.x1) / 2;
    if (Math.abs(cx - this.camX) > this.viewHalf + 12) return;
    mat4.identity(M); mat4.translate(M, cx, S.y, 0); mat4.rotateZ(M, S.tilt || 0); mat4.translate(M, -cx, -fin.yUp, 0);
    r.drawMesh(sl.mesh, M, null, 8, 1, null, false);
    for (const c of sl.chunks) r.drawMesh(c.mesh, M, null, 0, 1, null, false);
  }

  // ------------------------------------------------ 전투 구역 / 웨이브
  updateZones(dt) {
    const zones = this.stage.zones;
    if (!this.lock) {
      const z = zones[this.zoneIdx];
      if (z && (!z.after || this.stage.factory?.finale?.st.landed) && this.player.x >= z.trigger) {   // [finale] after 'landed': 떨어진 뒤 걸어서 시체 방 한가운데(trigger)에 와야 잠김
        this.lock = { cx: z.cx ?? z.trigger + this.viewHalf * 0.35, zone: z, wave: -1, queue: [], spawnT: 0, nextT: 0.4 };
        if (z.boss) this.hooks.onBossZone?.(this.run.boss ?? 'boss');
        if (z.boss && this.player.alive && this.player.hp < this.player.maxHp * SUPPLY.bossRoomHp) { const p = this.player, hv = Math.round(p.maxHp * SUPPLY.bossRoomHp) - p.hp; p.hp += hv; this.texts.add(p.x, p.y + 2.4, p.z, `+${hv}`, 'heal'); this.debris.puff(p.x, p.y + 1, p.z, this.herovis ? HERO_VIS.puff.heal : [0x7af08f, 0xc8ffd0], 14, 1.6, .1, .6, -0.6); }   // [balance1] 보스방 앞 정비: 체력을 60%까지   // 보스 구역: 보스 곡으로 (main.js)
        this.queueTaunt('zone');   // 무리가 나타나면 가끔 하나가 비웃음
      }
      return;
    }
    const L = this.lock;
    if (L.queue.length) {
      L.spawnT -= dt;
      if (L.spawnT <= 0) {
        L.spawnT = 0.45;
        let qi = 0;
        if (L.queue[0] === 'humanpig' && this.stage.factory) L.spawnT = pigSpawnGap();   // [foes] 인간돼지 떼는 우르르 (짧은 간격)
        // 첫 스테이지: 돌격 헬멧은 한 번에 한 명만 (살아 있으면 다른 적을 먼저 내보내고, 없으면 기다림)
        if (this.run.stage === 0) {
          const busy = this.enemies.filter(e => e.type === 'charger' && !e.dead).length >= EARLY_CHARGER_MAX;
          if (busy) { qi = L.queue.findIndex(t => t !== 'charger'); if (qi < 0) return; }
        }
        const type = L.queue.splice(qi, 1)[0];
        const hunt = L.theme === 'hunt' && (type === 'handler' || type === 'humanpig');
        const se = this.spawnEnemy(type, ENEMIES[type].boss ? 1 : hunt ? L.side : (Math.random() < 0.5 ? -1 : 1));
        if (hunt && se) se.hunt = true;   // [foevar] 조련사가 사슬에 묶을 돼지 (factory_foes.js handler)
        if (se && L.theme) { if (!L.showGrp || L.showGrp.wave !== L.wave) { L.showGrp = newShowGroup(this, L.theme); if (L.showGrp) L.showGrp.wave = L.wave; } startEntry(this, se, L.showGrp, !L.showGrp?.members.length); }   // [foeshow] 웨이브 테마 등장 연출 (FOE_SHOW.main이 false면 본 게임은 꺼짐)
        if (ENEMIES[type].boss) this.hooks.onBossSpawn?.(type);   // 보스 등장 소개 화면 (main.js)
      }
      return;
    }
    if (this.cagesBusy()) return;                                      // 탈출 우리에서 뛰쳐나오는 중
    const alive = this.enemies.filter(e => !e.remove && !e.impaled);   // 꼬챙이에 꽂힌 시체는 남아 있어도 끝난 것으로
    if (alive.length) { pigTrickle(this, L, dt); this.unstick(L, alive, dt); return; }   // [foes] 싸우는 동안 화면 끝에서 인간돼지가 더 기어 나옴 (육포 공장)
    L.nextT -= dt;
    if (L.nextT > 0) return;
    L.wave++;
    if (L.wave < L.zone.waves.length) {
      const wv = L.zone.waves[L.wave];
      L.theme = wv.find(k => k[0] === '#')?.slice(1) ?? null;   // [foevar] 테마 웨이브 표시('#hunt' 등)를 떼어 냄 (config.js FACTORY_WAVES)
      L.side = Math.random() < .5 ? -1 : 1;                     // [foevar] 돼지 사냥: 조련사와 묶인 돼지가 한쪽에서 함께 들어옴
      L.queue = wv.filter(k => k[0] !== '#');
      L.nextT = 0.8;
      this.cageWave(L);   // 육포 공장: 이 웨이브의 인간돼지 일부는 근처 탈출 우리에서 뛰쳐나옴
      const bt = L.queue.find(k => ENEMIES[k].boss);
      if (bt) this.banner(`⚠ ${ENEMIES[bt].name} 등장 ⚠`, 2.2);
    } else {
      this.lock = null;
      this.zoneIdx++;
      this.goT = 2.5;
      // 구역 정리 보상: 체력 회복
      const p = this.player;
      if (p.alive && ZONE_HEAL > 0) {
        const heal = Math.min(p.maxHp - p.hp, Math.round(p.maxHp * ZONE_HEAL));
        if (heal > 0) { p.hp += heal; this.texts.add(p.x, p.y + 2.4, p.z, `+${heal}`, 'heal'); this.debris.puff(p.x, p.y + 1, p.z, [0x7af08f, 0xc8ffd0], 14, 1.6, .1, .6, -0.6); }
      }
      this.rationZ = 0;   // [balance1] 전투 식량 구역 상한 초기화
      if (this.zoneIdx < this.stage.zones.length) this.supplyDrop();   // [supply] 후반 챕터 구역 정리 보급
      if (this.longKind() && this.zoneIdx < this.stage.zones.length - 1 && this.zoneIdx % PERK_PICK.every === 0) this.midPerkT = PERK_PICK.delay;   // [midperk] 긴 스테이지 중간 특성 고르기 (보스 구역 바로 앞은 빼고)
    }
  }

  // 진행 막힘 방지: 화면 밖에 오래 있거나 제자리에 묶인 적은 화면 안으로 옮기고,
  // 그래도 웨이브가 40초간 변화 없으면 남은 적을 정리
  // x0 → x1 사이를 같은 z 라인으로 걸어갈 수 있나 (낭떠러지·넘을 수 없는 벽 검사, 다른 z 라인도 시도)
  reachable(x0, x1, z) {
    const zs = [z, LANE.zMin + 0.4, 0, 1.5, LANE.zMax - 0.4];
    return zs.some(zz => {
      let prev = this.floorAt(x0, zz);
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 0.4) {
        const f = this.floorAt(x, zz);
        if (f < -90 || f - prev > 1.2) return false;
        prev = f;
      }
      return true;
    });
  }

  unstick(L, alive, dt) {
    if (L.lastCount !== alive.length) { L.lastCount = alive.length; L.idleT = 0; }
    L.idleT = (L.idleT || 0) + dt;
    for (const e of alive) {
      if (e.dead) continue;
      const off = Math.abs(e.x - L.cx) > this.viewHalf - 0.3;
      e.offT = off ? (e.offT || 0) + dt : 0;
      const moved = Math.hypot(e.x - (e.lastPX ?? e.x), e.z - (e.lastPZ ?? e.z));
      e.lastPX = e.x; e.lastPZ = e.z;
      const t = e.target;
      const far = !t || Math.hypot(t.x - e.x, t.z - e.z) > 2.5;
      // 공격 차례(토큰)를 기다리며 일부러 거리를 두고 맴도는 적은 '막힘'으로 보지 않음 (예전엔 이 적들이 몇 초마다 순간이동했음)
      const waiting = (e.def.ai === 'brawler' || e.def.ai === 'shield') && !e.tokenTarget && !off;   // 토큰을 쓰는 AI만
      e.stuckT = moved < 0.01 && far && !waiting && e.state !== 'attack' && e.state !== 'down' ? (e.stuckT || 0) + dt : 0;
      // 걷고는 있는데 다가오지 못함 (벽·낭떠러지 건너편에서 제자리걸음)
      const dT = t ? Math.hypot(t.x - e.x, (t.z - e.z) * 1.5) : 0;
      if (!far || waiting || e.state === 'attack' || e.state === 'down' || e.grabbedBy || dT < (e.bestD ?? 1e9) - 0.4) { e.bestD = dT; e.noProgT = 0; }
      else e.noProgT = (e.noProgT || 0) + dt;
      const kiter = e.def.ai === 'kiter' && e.hasArms() && !off;   // 거리를 두는 적은 제외
      // [bossfix] 보스는 화면 밖에 오래 있을 때만 옮김: 보스는 칼 길이만큼 거리를 두고 맴돌아('far' 2.5 m보다 멂) '다가오지 못함'으로 잘못 세어져
      //  싸우는 도중 몇 초마다 화면 끝으로 순간 이동했음 ('보스가 갑자기 사라짐'의 둘째 원인)
      if (e.offT > 3.5 || (!e.isBoss && (e.stuckT > 5 || (!kiter && e.noProgT > 4.5)))) {
        e.bestD = undefined; e.noProgT = 0;
        const side = e.x < L.cx ? -1 : 1;
        let s = this.stage.safeSpot(L.cx + side * (this.viewHalf - 1.5), this.player.z);
        if (!this.reachable(s.x, this.player.x, s.z)) s = this.stage.safeSpot(L.cx - side * (this.viewHalf - 1.5), this.player.z);
        this.debris.puff(e.x, e.y + 0.5, e.z, [0x9c958a, 0x7a7266], 8, 1.5, .14, .35, -0.3);
        e.x = s.x; e.z = s.z; e.y = this.floorAt(s.x, s.z); e.vx = e.vy = e.vz = 0;
        if (e.goItem) { (e.goItem.gib ?? e.goItem).claimed = 'blocked'; e.goItem = null; }
        e.offT = 0; e.stuckT = 0;
      }
    }
    if (L.idleT > 25) {
      for (const e of alive) {
        if (e.isBoss && !e.dead) continue;   // 보스는 절대 지우지 않음 (위의 순간이동으로 화면 안에 데려옴)
        if (!e.dead) this.run.kills++; e.dead = true; e.remove = true; this.releaseToken(e);
      }
      L.idleT = 0;
    }
  }

  spawnEnemy(type, side) {
    const cx = this.lock ? this.lock.cx : this.camX;
    let spot = this.stage.safeSpot(cx + side * (this.viewHalf + 1.2), rand(LANE.zMin + 0.2, LANE.zMax - 0.2));
    // 플레이어 쪽으로 걸어올 길이 낭떠러지로 끊겨 있으면 화면 가장자리 안쪽에서 등장
    if (!this.reachable(spot.x, cx, spot.z)) spot = this.stage.safeSpot(cx + side * (this.viewHalf - 1.2), spot.z);
    const ch = (this.run.factory ? FACTORY_CHAPTER.chMul : this.run.nightclub ? NIGHTCLUB_CHAPTER.chMul : this.run.robotpark ? ROBOTPARK_CHAPTER.chMul : this.run.cavern ? CAVERN_CHAPTER.chMul : (this.run.chapter || 1) - 1) + LOOP.chBonus * ((this.run.loop || 1) - 1);   // [loop] 회차마다 더 셈   // [robotpark]   // [devch] 나이트클럽도 정한 배율   // 육포 공장은 시험 플레이로 맞춘 난이도 근처로
    const ez = (this.run.loop || 1) === 1 && !this.run.factory && !this.run.nightclub && !this.run.robotpark && !this.run.cavern && !this.run.lab ? CH_EASE[this.run.chapter || 1] : null;   // [ch2ease] 1회차 챕터 완화
    const chE = ez?.ch ?? ch, bz = ENEMIES[type]?.boss ? ez?.boss : null;
    const e = new Enemy(this, type, spot.x, spot.z, (1 + this.run.stage * 0.15) * (1 + HEAT.enemyHp * this.heat) * (1 + CHAPTER.enemyHp * chE) * (bz?.hp ?? 1));
    e.power *= (1 + HEAT.enemyPow * this.heat) * (1 + CHAPTER.enemyPow * chE) * (bz?.pow ?? 1);   // 난이도 · 챕터
    if (this.stage.elev) { const fy = this.floorAt(spot.x, spot.z); if (fy > -90) { e.y = fy; e.groundY = fy; } }   // 층(육포 공장): 그 자리 바닥 높이에서 시작 (깊은 시체 구덩이에서 '떨어져 죽지' 않게)
    // 처음 보는 적은 이름을 알려줌 (기본 적 제외)
    if (this.run.seen && !this.run.seen.has(type)) {
      this.run.seen.add(type);
      if (!['grunt', 'thrower'].includes(type) && !ENEMIES[type].boss) this.banner(`새로운 적: ${ENEMIES[type].name}`, 1.8);
    }
    this.stage.onSpawn?.(e, this);   // [cavern] 화물 엘리베이터 전투: 새 적은 판 위로 뛰어듦
    this.actors.push(e);
    this.enemies.push(e);
    return e;
  }

  pickTarget(e) {
    // 방패형 볼트의 도발: 근처 적은 볼트를 먼저 노림
    if (this.stats.bot.taunt && this.bot.alive && Math.hypot(this.bot.x - e.x, this.bot.z - e.z) < 5) return this.bot;
    const c = [];
    if (this.player.alive) c.push([this.player, Math.abs(this.player.x - e.x) * 0.8]);
    if (this.bot.alive) c.push([this.bot, Math.abs(this.bot.x - e.x)]);
    if (this.bot2?.alive && !this.bot2.hidden) c.push([this.bot2, Math.abs(this.bot2.x - e.x)]);   // [alpha3] 두 번째 동료
    if (!c.length) return null;
    c.sort((a, b) => a[1] - b[1]);
    return c[0][0];
  }

  savedAggro() { try { return localStorage.getItem('pq_aggro') === '0' ? 0 : 1; } catch { return 1; } }
  // 지금 쓰는 적 공격성 수치 (config.js AGGRO)
  aggroP() { return this.aggro === 0 ? AGGRO.old : AGGRO.new; }

  requestToken(e, t) {
    if (e.tokenTarget === t) return true;
    if (e.tokenTarget) this.releaseToken(e);
    let s = this.tokens.get(t);
    if (!s) { s = new Set(); this.tokens.set(t, s); }
    for (const o of s) if (o.dead || o.remove) s.delete(o);
    const max = t === this.player ? this.aggroP().tokens : t.def?.beast ? 3 : 1;   // [beast] 고철 짐승에게는 여럿이 덤빔
    if (s.size >= max) return false;
    s.add(e); e.tokenTarget = t;
    return true;
  }

  releaseToken(e) {
    if (!e.tokenTarget) return;
    this.tokens.get(e.tokenTarget)?.delete(e);
    e.tokenTarget = null;
  }

  // ------------------------------------------------ 피해 / 사망
  onDamage(v, dmg, h, back) {
    this.tut?.onDamage(v, h);   // [tutstrict] 튜토리얼: 갱이 무엇에 맞았는지
    // 실제로 싸우고 있으면(적이 맞거나 주인공이 맞음) '진행 막힘' 강제 해제 타이머를 되돌림
    // (예전엔 적 수가 25초간 안 바뀌면 지워서, 오래 걸리는 보스전에서 보스가 체력이 남은 채 사라졌음)
    if (this.lock && (v.team === 'enemy' || h.attacker?.team === 'enemy')) this.lock.idleT = 0;
    if (h.ignite) return; // 화염 지속 피해 숫자는 생략 (화면이 지저분해짐)
    const cls = v.team === 'hero' ? 'hurt' : (dmg >= 18 ? 'crit' : '');
    this.texts.add(v.x, v.y + 1.9 * v.scale, v.z, String(dmg), cls);
  }

  // 맨주먹 타격선: 주먹이 닿는 거리까지 짧은 흰 줄기 (얼마나 닿는지 눈으로 보이게)
  punchStreak(a, d) {
    const len = d.range[1] * a.scale, y = a.y + (d.anim === 'kick' ? 0.75 : 1.28) * a.scale, f = a.facing;
    const x0 = a.x + f * 0.35;
    for (let i = 0; i < 14; i++) {
      const u = i / 13;
      for (const dy of [-0.04, 0.04]) this.debris.spawn(x0 + f * u * (len - 0.35), y + dy, a.z + 0.08, f * 3, 0, 0, 1, 1, .9, .08 * (1 - u * .45), .1 + u * .04, 0);
    }
    this.debris.sparks(a.x + f * len, y, a.z + .05, 0xffffff, 3, 2.5);
  }

  // 되튀는 피: 맞은 자리에서 공격자 쪽(약간 위)으로 핏방울을 뿌림
  backsplash(v, att, n) {
    const d = Math.sign(att.x - v.x) || -1, y = v.y + 1.15 * v.scale;
    const reach = Math.max(0.4, Math.abs(att.x - v.x));
    for (let i = 0; i < n; i++) {
      const [r, g, b] = [[.78, .12, .14], [.62, .07, .1], [.88, .22, .17]][i % 3];
      // 공격자 몸까지 날아가도록 거리에 맞춘 속도
      this.debris.spawn(v.x + d * 0.15, y + (Math.random() - .3) * .3, v.z + (Math.random() - .5) * .2,
        d * (reach * 3.2 + Math.random() * 2), 1 + Math.random() * 2.5, (att.z - v.z) * 2 + (Math.random() - .5) * 1.2, r, g, b, .06 + Math.random() * .05, 1.5, 1, 1);
    }
  }

  // 숄더 태클 시작: 뒤로 흙먼지 + 앞으로 바람 줄기
  dashBurst(p) {
    const d = p.facing;
    this.debris.puff(p.x - d * .3, p.y + .15, p.z, [0xd8d0c0, 0xb8b0a0, 0xffffff], 14, 2.2, .16, .45, -0.3);
    for (let i = 0; i < 16; i++) this.debris.spawn(p.x + d * (0.3 + Math.random() * .6), p.y + 0.4 + Math.random() * 1.2, p.z + (Math.random() - .5) * .4, -d * (7 + Math.random() * 5), 0, 0, .9, .97, 1, .05, .18 + Math.random() * .1, 0);
    this.sfx?.('dash');
  }
  // 숄더 태클 명중: 충격파 고리 + 섬광 + 묵직한 소리
  dashImpact(p, v) {
    const x = (p.x + v.x) / 2, y = p.y + 1.0, z = v.z;
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; this.debris.spawn(x, y, z, Math.cos(a) * 6, Math.sin(a) * 6, (Math.random() - .5) * 1.5, 1, .95, .7, .09, .22, 0); }
    this.debris.sparks(x, y, z + .2, 0xffffff, 18, 7);
    this.debris.puff(v.x, v.y + .1, v.z, [0xd8d0c0, 0x9c958a], 12, 2.5, .18, .5, -0.2);
    this.shake(0.32); this.hitstop(0.15);
    this.sfx?.('heavy'); this.sfx?.('thud');
  }

  // 고어 보너스: 작은 글씨로 '머리 절단 +3', 동전이 반짝이며 튐. 실제 부품(돈) 지급
  foeEatHit(v, h) { eatHit(this, v, h); }   // [foevar] combat.js applyHit → 먹던 돼지
  goreBonus(v, key) {
    const b = GORE_BONUS[key];
    if (!b || !this.run) return;
    const n = Math.max(1, Math.round(b.v * this.stats.player.scrapMul * (1 + HEAT.scrap * this.heat) * (this.run.perks?.has('bloodgold') ? PERK_PICK.bloodgold : 1) * a3GoreMul(this)));   // [perks2] 피 묻은 돈   // [alpha3] 고어 장인·숙련 골드
    a3Gore(this, key);   // [alpha3] 고어 종류별 기록 (엽기 전리품)
    this.run.scrap += n;
    const y = (v.y ?? 0) + 2.2 * (v.scale ?? 1);
    this.texts.add(v.x, y, v.z, `${b.label} +${n}`, 'coin');
    const coinN = (3 + n) * (this.stats?.fun?.has('coinRain') ? FUN.coinRain.mul : 1);   // [trophy2] 재미 설정 '동전 비' (반짝이만, 골드 양은 그대로)
    for (let i = 0; i < coinN; i++) this.debris.spawn(v.x, y - 0.4, v.z, (Math.random() - .5) * 2.5, 3 + Math.random() * 2.5, (Math.random() - .5) * 1.2, 1, .84, 0, .09, .7, .8);
    this.sfx?.('coin');
  }

  severPart(v, k, dir, h = {}) {
    // 머리 즉사는 체력이 HEAD_KILL.hpFrac 이하일 때만 (그 전엔 머리가 버팀: 체력이 남았는데 갑자기 죽지 않게)
    const headFrac = h.attacker === this.player && this.run?.perks.has('executioner') ? PERK_PICK.executioner : HEAD_KILL.hpFrac;   // [perks2] 처형자
    if (k === 'head' && !v.dead && v.hp > v.maxHp * headFrac) { v.parts.head.hp = Math.max(1, v.parts.head.max * 0.05); return; }
    v.severPart(k, dir, h);
    if (k !== 'head' && !v.dead && v.hp > 0 && v.team === 'enemy') this.scream?.('sever', v);   // 비명 장치: 살아서 팔다리가 잘림 → 찢어지는 비명
    if (h.attacker === this.player) this.backsplash(v, this.player, BLOOD.backsplash * 2);   // 절단: 크게 되튐
    if (h.attacker === this.player && this.run?.perks.has('vampire') && this.player.alive) { const p = this.player, hv = Math.min(p.maxHp - p.hp, PERK_PICK.vampire); if (hv > 0) { p.hp += hv; this.texts.add(p.x, p.y + 2.3, p.z, `+${hv}`, 'heal'); } }   // [perks2] 피의 맛
    if (v.mounted && /^(leg|shin)/.test(k)) this.dismount(v, dir);
    this.run.severs++; this.stat('severs'); a3Sever(this, v, k, h);   // [alpha3] 무기 달성도·머리를 쓰세요
    this.sfx?.(h.mode === 'crush' ? 'crush' : 'splat');
    const crush = h.mode === 'crush';
    if (h.attacker === this.player) {
      const part = k.replace(/[FB]$/, '');
      this.goreBonus(v, h.fling > 2 && k === 'head' ? 'homerun' : crush ? (k === 'head' ? 'crushHead' : 'crush') : part);
    }
    if (k === 'head' && !v.dead) this.kill(v, { ...h, dir, knock: 3, bisect: 0, headless: true });
  }

  // 오함마 충격파: 내려찍은 지점 주변 적의 다리를 부숨
  groundShock(att, a) {
    const d = a.def, w = WEAPONS[att.weapon?.type];
    if (!w) return;
    const x = att.x + att.facing * (d.shock.at ?? 1.1) * att.scale, z = att.z;   // [goldaxe] at: 충격파 중심까지 거리 (긴 무기는 더 앞)
    this.debris.puff(x, att.y + 0.1, z, [0xbdb6a6, 0x9c958a, 0x7a7266], 30, 4, .2, .5, 0.6);
    this.shake(0.3);
    for (const v of this.actors) {
      if (v.team === att.team || a.hit.has(v) || v.dead || v.y - v.floor > 0.5) continue;
      const dist = Math.hypot(v.x - x, (v.z - z) * 1.3);
      if (dist > d.shock.radius) continue;
      a.hit.add(v);
      applyHit(this, v, {
        attacker: att, dmg: w.dmg * d.shock.dmg * att.power * (w.bossMul && v.isBoss ? w.bossMul : 1), knock: 2, dir: sign(v.x - x) || att.facing, zone: d.shock.zone,
        knockdown: false, sever: w.bossMul && v.isBoss ? (w.bossSever ?? w.sever) : w.sever, mode: 'crush', hitstun: .45, hitstop: 0, shake: 0,
      });
    }
  }

  kill(v, h) {
    if (v.team === 'hero') return this.heroDown(v, h);
    // 보스 공격에 휘말려 죽은 졸개: 같은 종류가 잠시 뒤 다시 나옴 (전투 구역 대기열에 추가 → 구역이 끝나지 않음)
    if (h?.ff && v.team === 'enemy' && !v.isBoss && BOSS_FF.replace && this.lock?.queue && this.lock.queue.length < BOSS_FF.maxQueue) {
      this.lock.queue.push(v.type); this.lock.spawnT = Math.max(this.lock.spawnT ?? 0, BOSS_FF.delay);
    }
    if (v.type === 'bomber') bomberDeath(this, v);   // [bomberfuse] 고어 없이 죽어도 같은 규칙
    v.onKilled?.(h);   // [nightclub] 관객: 골드·숨은 집계·광기 (nightclub_crowd.js Dancer)
    v.dead = true;
    if (h?.attacker === this.player) this.player.feedRage?.();   // 광폭 중 처치 → 광폭 연장
    v.interrupt();
    v.setState('dying');
    v.vx = h.dir * Math.max(3, h.knock) * 1.1; v.vy = 6; v.liftOff(); v.grounded = false;
    if (h.knock >= 7.5) v.flung = { owner: h.attacker, hit: new Set() };
    v.facing = -h.dir;
    if (v.mounted) this.dismount(v, h.dir, true);
    // 머리 없는 몸: 목이 날아가면 바로 쓰러지지 않고 피를 뿜으며 몇 걸음 비틀거림 (보스·다리 없는 적 제외)
    const headless = h.headless && v.destructible && !v.isBoss && v.legCount?.() > 0;
    if (headless) {
      v.setState('headless'); v.headlessT = rand(HEADLESS.time[0], HEADLESS.time[1]);
      v.vx = 0; v.vy = 0; v.flung = null; v.facing = Math.random() < .6 ? h.dir : -h.dir;   // 대개 맞은 방향으로 비틀
      this.gibs.spurt(v, 'head', HEADLESS.spurt);
    }
    if (v.grabbedBy) this.releaseGrab(v.grabbedBy);
    if (v.weapon) this.dropWeapon(v);
    if (v.carry && v !== this.player) this.dropCarry(v);   // 적이 들고 있던 머리통 등은 떨어뜨림
    if (v.blocks) this.dropShield(v);
    if (v.goItem) { const gi = v.goItem.gib ?? v.goItem; if (gi.claimed === v) gi.claimed = null; v.goItem = null; }
    this.releaseToken(v);
    if (v.team !== 'neutral') { this.run.kills++; this.stageKill(v); }
    a3Kill(this, v, h);   // [alpha3] 숙련도·무기 달성도·도감·엽기 전리품 기록   // [nightclub] 관객은 처치 수·결과 화면에 안 셈 (숨은 집계는 따로)
    // 비명 장치: 머리가 날아감 = 뚝 끊기고 꾸르륵 / 보스 = 아주 낮고 길게 / 그 밖 = 단말마 (꺼져 있으면 예전 생성 효과음, 그것도 기본은 꺼짐)
    if (!this.scream?.(h.headless ? 'headOff' : v.isBoss ? 'boss' : 'death', v)) this.sample?.(v.type === 'brute' || v.isBoss ? 'bruteGroan' : 'enemyDeath');
    if (h.strong || h.mode === 'blast' || h.mode === 'crush' || h.bisect || h.explosion || h.spike || v.isBoss) {
      if (!this.recHit?.('kill', v.isBoss ? 1.15 : 1)) { this.sample?.('killGore', false, 1.15); this.sfx?.('kill', v.isBoss ? 1.45 : 1.2, true); }   // 부서지는 처치: 녹음(시험 중, 무기방 / 키) 또는 합성음
    }   // 부서지는 처치: 뼈 으스러짐·살 터짐·낮은 붐 (강화 타격음일 때)
    if (h.explosion) { this.stat('blast'); this.goreBonus(v, 'blast'); }
    if (v.isBoss) { this.stat('boss_' + v.type); if (this.player.hp <= 10 && this.player.alive) this.stat('clutch'); }
    if (this.run.perks.has('ration') && (this.rationZ ?? 0) < SUPPLY.rationCap) { const p = this.player, hv = Math.min(3, p.maxHp - p.hp, SUPPLY.rationCap - (this.rationZ ?? 0)); p.hp += hv; this.rationZ = (this.rationZ ?? 0) + hv; }   // [balance1] 전투 식량: 구역당 최대 rationCap
    if (h?.attacker === this.player && !v.isBoss && v.team === 'enemy' && this.run.perks.has('corpsebomb') && Math.random() < PERK_PICK.corpsebomb.chance) { const C = PERK_PICK.corpsebomb; this.explode(v.x, v.z, C.r, C.dmg, v, 'hero'); }   // [perks2] 시체 폭탄 (주인공 편은 안 맞음)
    const [a, b] = v.def.scrap;
    const n = randi(a, b);
    const pieces = Math.min(n, 10);
    for (let i = 0; i < pieces; i++) {
      this.items.push(new Item('scrap', null, v.x, v.z, { y: v.y + 1, vy: rand(4, 7), vx: rand(-2, 2), value: n / pieces }));
    }
    if (v.isBoss) this.bossDeath(v, h);
    // 가시 함정에 찔려 죽음: 가시에 꿰여 붉게 산산조각 나며 흩어짐
    if (h.spike && v.destructible && !v.remove && !v.isBoss) {
      v.spikeShred(false);
      this.shake(0.3, h); this.killStop(h);
      return;
    }
    // 샷건으로 처치: 산산조각 (부위가 사방으로 멀리 날아감)
    if (h.mode === 'blast' && v.destructible && !v.remove) {
      v.blastApart(h.dir);
      if (h.attacker === this.player) this.goreBonus(v, 'shatter');
      this.hitstop(0.1); this.killStop(h);
      return;
    }
    // 전기톱/도끼 마무리: 허리가 두 동강
    if (h.bisect && v.destructible && !v.remove && Math.random() < h.bisect) {
      v.bisect(h.dir);
      if (h.attacker === this.player) this.goreBonus(v, 'bisect');
      this.hitstop(0.12); this.shake(0.3, h);
      this.killStop(h);
    }
    // 강한 일격(무기·맨손 마무리 계열)으로 쓰러뜨림: 넘어진 뒤가 아니라 맞은 순간 무기 성질대로 부서짐 (약한 공격은 예전처럼 넘어진 뒤 토막)
    if (h.strong && v.destructible && !v.remove && !v.isBoss && !headless) {
      v.impactBreak(h);
      this.shake(h.mode === 'crush' ? 0.35 : 0.25, h);
      this.killStop(h);
    }
  }
  // 마지막 일격의 히트스톱 (무기방 '-' 키: 끔 / 보통 / 강하게)
  killStop(h) {
    if (h?.quiet) return;   // [bfgquiet] 전갈 BFG로 죽은 적은 처치 정지·화면 밀림 없음
    const m = this.hitstopMode ?? 1;
    if (!this.hitfeel) { if (m) this.hitstopT = Math.max(this.hitstopT, m === 2 ? HITSTOP.killStrong : HITSTOP.kill); return; }
    // 새 방식: 처치는 길게 멈추고(연속 감쇠 없음 — 마무리는 확실히 박히게), 맞은 적이 크게 떨리고 화면이 맞은 방향으로 크게 밀림
    const F = HITFEEL, t = m ? (m === 2 ? F.killStrong : F.kill) : 0;
    if (t) this.stopFor(t, false);
    const v = this.hfLastV;
    if (v && !v.remove && !v.hidden) this.shakeActor(v, h?.dir || v.hfDir || 1, F.shakeKill, Math.max(t, F.shakeMinT), true);
    if (h?.dir) this.kick(h.dir, m === 2 ? F.kickKillStrong : F.kickKill, true);
  }

  // [herovis] A. 주인공 발밑 고리: 촘촘한 흰금 두 겹 + 바라보는 쪽 쐐기, 숨 쉬듯 밝아지고 적에게 둘러싸이면 더 밝게 (바닥 무기 고리 = 크림 점선과 모양이 다름)
  fillHeroRing(buf, n, cap) {
    const p = this.player, R = HERO_VIS.ring, C = HERO_VIS.col;
    if (!p || p.hidden || !p.alive || this.bonus) return n;
    const y = (this.floorAt?.(p.x, p.z) ?? 0) + R.y;
    if (p.y - y > 3) return n;   // 높이 떠 있으면(낭떠러지·탈것 점프) 그리지 않음
    let near = 0;
    for (const e of this.enemies) if (e.alive && Math.abs(e.x - p.x) < R.crowd.r && Math.abs(e.z - p.z) < R.crowd.r * .6) near++;
    const k = (R.k[0] + (R.k[1] - R.k[0]) * (.5 + .5 * Math.sin(this.time * 4))) * (near >= R.crowd.n ? R.crowd.k : 1);
    const put = (x, z, sz, kk) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = sz; buf[o + 4] = C[0] * kk; buf[o + 5] = C[1] * kk; buf[o + 6] = C[2] * kk; n++; };
    for (const [rr, kk] of [[R.r, k], [R.r2, k * R.inner]]) {
      const m = Math.ceil(Math.PI * 2 * rr / R.step);
      for (let i = 0; i < m; i++) { const a = i / m * Math.PI * 2; put(p.x + Math.cos(a) * rr, p.z + Math.sin(a) * rr * R.squash, R.size, kk); }
    }
    const f = p.facing || 1, W = R.wedge;
    for (let i = 0; i < W.n; i++) { const t = i / (W.n - 1); put(p.x + f * (R.r + .06 + t * W.len), p.z, R.size * (1.5 - t * .8), k * W.k); }
    return n;
  }

  heroDown(v, h) {
    if (v === this.player && this.run?.perks.has('secondwind') && !this.run.secondUsed && !this.run.lab) { this.run.secondUsed = true; v.hp = Math.round(v.maxHp * PERK_PICK.secondwind); v.invuln = 2; this.texts.add(v.x, v.y + 2.4, v.z, '오뚝이', 'heal'); this.debris.puff(v.x, v.y + 1, v.z, [0xffe066, 0xfff4c0], 16, 1.8, .1, .6, -0.6); return; }   // [perks2] 오뚝이: 판마다 한 번 버팀
    if (v === this.player && this.god && !this.run?.lab) { v.hp = v.maxHp; v.invuln = 1.5; return; }   // [godmode] 개발자 모드 무적: 쓰러지지 않음
    if (v === this.player && this.run?.lab && this.lab?.mortal && !this.lab.trial) { this.banner('쓰러짐 — 체력 회복 (무적 꺼짐)', 1.6); v.hp = v.maxHp; v.invuln = 2; return; }   // [labmortal] 무기방 무적 끔: 죽는 대신 다시 채움
    if (v === this.player && this.tut) { v.hp = v.maxHp; return; }   // [tutlevel] 튜토리얼에선 쓰러지지 않음
    if (v === this.player && this.run?.lab && this.lab?.trial) { this.banner('쓰러짐 — 처음부터 다시', 1.8); setTimeout(() => this.lab?.trial && this.labTrial(null, true), 1200); v.hp = 1; v.invuln = 9; return; }   // 시험 플레이: 다시 시작
    this.queueTaunt('ko', h.attacker?.team === 'enemy' ? h.attacker : null);   // 주인공·펄리수가 쓰러지면 비웃음
    if (v === this.player) a3Stat(this, 'downs');   // [alpha3]
    v.hp = 0;
    v.interrupt();
    v.setState('ko');
    v.vx = (h.dir || 1) * 4; v.vy = 5; v.liftOff(); v.facing = -(h.dir || 1);
    v.weapon && v === this.player && !this.run?.perks.has('grip') && this.dropWeapon(v);   // [perks2] 단단한 그립
    if (v.carry) this.dropCarry(v);
    if (v === this.bot || v === this.bot2) {   // [alpha3] 두 번째 동료도 같은 규칙 (쓰러져도 판이 끝나지 않음)
      v.koT = v.koTime ?? BOT.koTime; this.sample?.('robotDown');   // [scorpmate] 동료 전갈은 SCORP_MATE.koTime
      this.say(v, '펄리수 다운… 자가 수리 중');
      if (this.rescuePending) { this.heroVo?.('death'); this.explodeHero(this.player, h.dir || 1); this.endTimer = 2.6; }   // [herovo]
      return;
    }
    if (this.stats.bot.rescue && !this.run.rescueUsed && this.bot.alive) {
      this.run.rescueUsed = true;
      this.rescuePending = true;
      this.say(this.bot, '버텨! 지금 간다!');
    } else {
      if (v === this.player) this.heroVo?.('death');   // [herovo] 처참한 죽음 비명
      this.explodeHero(v, h.dir || 1, h.spike);
      this.endTimer = 2.6;
    }
  }

  // 가시 함정이 솟구칠 때 그 위에 있는 시체(쓰러진 적)·떨어진 부위 조각을 붉게 갈아 없앰
  spikeShredAt(t) {
    const S = TRAPS.spike.shred, H = TRAPS.spike.height, M0 = mat4.create();
    for (const a of this.actors) {
      if (!a.dead || a.remove || !a.destructible || a.team === 'hero' || !t.on(a.x, a.z) || a.y > H) continue;
      a.spikeShred(true);
    }
    const L = this.gibs.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const g = L[i];
      if (g.thrown || !t.on(g.pos[0], g.pos[2]) || g.pos[1] > H) continue;
      for (const m of g.members) this.debris.burst(m.voxels, this.gibs.matrix(g, m, M0), { frac: S.frac, size: S.size, impulse: [0, S.up, 0], spread: 2.2, bloodFrac: S.blood });
      this.bleed(g.pos[0], g.pos[1] + .2, g.pos[2], Math.random() < .5 ? 1 : -1, 20);
      L.splice(i, 1);
    }
  }

  // 플레이어 사망: 온몸이 터지며 붉은 복셀을 대량으로 뿌림
  explodeHero(p, dir, spike = false) {
    if (p.hidden) return;
    const root = p.rootMatrix(mat4.create());
    if (spike) {   // 가시에 꿰여 죽음: 몸통은 붉은 가루로 터지고 팔다리가 위로 흩어짐
      const S = TRAPS.spike.shred;
      for (const { k, list } of p.groups(root, ['torso'])) for (const m of list) this.debris.burst(m.voxels, m.M, { frac: S.frac, size: S.size, impulse: [0, S.up, 0], spread: 3, bloodFrac: S.blood });
    }
    const cx = p.x, cy = p.y + 1, cz = p.z;
    for (const { k, list } of p.groups(root, ['head', 'torso', 'armF', 'armB', 'legF', 'legB'])) {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 4;
      p.game.gibs.spawnGroup(list, [Math.cos(a) * sp + dir * 2, 6 + Math.random() * 5, Math.sin(a) * sp * 0.4], k, 1.4);
    }
    for (let i = 0; i < 4; i++) this.bleed(cx, cy + Math.random() * 0.6, cz, i % 2 ? 1 : -1, 90);
    this.debris.puff(cx, cy, cz, [0xc81e24, 0x9e1219, 0xe0382c, 0x6a0a10], 80, 6, .22, 1.6, 1);
    p.hidden = true;

    this.hitstop(0.3); this.shake(0.8);
    this.sfx?.('death');
  }

  // ------------------------------------------------ 갱스터 도발 (TAUNT): 근처 적 하나가 멈춰 서서 비웃음 (그동안 공격 안 함)
  // why = 'knock'(주인공을 넘어뜨림) / 'ko'(주인공·펄리수 쓰러짐) / 'zone'(무리가 나타남). prefer = 먼저 고려할 적(때린 적)
  queueTaunt(why, prefer = null) {
    const T = TAUNT[why];
    if (!T || this.tauntQ || this.bonus || Math.random() > T.chance) return;
    this.tauntQ = { t: T.delay, prefer };
  }
  updateTaunt(dt) {
    if (!this.tauntQ || (this.tauntQ.t -= dt) > 0) return;
    const pref = this.tauntQ.prefer; this.tauntQ = null;
    this.tauntNear(pref);
  }
  canTaunt(e) {
    return e && !e.dead && !e.remove && e.team === 'enemy' && ['idle', 'walk'].includes(e.state) && e.grounded && !e.grabbedBy && !e.mounted && !(e.panicT > 0)
      && Math.abs(e.x - this.player.x) < TAUNT.range;
  }
  tauntNear(prefer, force = false) {
    if (!force && this.time - (this.lastTaunt ?? -99) < TAUNT.gap) return false;
    const p = this.player;
    const e = this.canTaunt(prefer) ? prefer : this.enemies.filter(o => this.canTaunt(o)).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    if (!e) return false;
    const len = this.scream?.('taunt', e) || 0;   // 비명 장치가 꺼져 있으면 소리 없이 자세만
    this.lastTaunt = this.time;
    e.interrupt?.(); e.setState('taunt'); e.tauntT = Math.min(TAUNT.maxT, len || TAUNT.maxT); e.vx = e.vz = 0;
    e.facing = Math.sign(p.x - e.x) || e.facing;
    this.releaseToken(e);
    return true;
  }

  // ------------------------------------------------ 불 (화염 스프레이): 불붙이기 · 패닉 · 번짐
  // gen = 몇 번째로 옮은 불인지 (0 = 직접 붙임). 옮은 불은 적에게만. 새로 불붙었으면 true
  ignite(a, time, by, gen = 0) {
    if (!a || a.dead || a.remove) return false;
    if (gen > 0 && (a.team !== 'enemy' || a.burnT > 0 || a.burnCd > 0 || gen > BURN.spread.maxGen)) return false;
    const big = a.isBoss || BURN.noPanic.includes(a.type);
    const fresh = !(a.burnT > 0);
    const t = time * (gen ? BURN.spreadTime : 1) * (big ? BURN.bigMul : 1);
    a.burnT = Math.max(a.burnT || 0, t); a.burnBy = by ?? a.burnBy;
    if (fresh) {
      a.burnGen = gen; a.burnDealt = 0; a.burnTick = BURN.tick;
      const k = (gen ? BURN.spreadDmg : 1) * (big ? BURN.bigMul : 1);
      a.burnDmgK = k; a.burnCap = (a.maxHp ?? 50) * BURN.maxFrac * k;
    } else a.burnGen = Math.min(a.burnGen ?? gen, gen);
    if (a.team === 'enemy' && !big && !(a.panicT > 0)) {
      a.panicT = Math.min(a.burnT, rand(BURN.panic.time[0], BURN.panic.time[1])); a.panicTurn = 0;
      if (['idle', 'walk', 'attack', 'jump'].includes(a.state) && !a.grabbedBy && !a.mounted) { if (a.state === 'attack') a.interrupt(); a.setState('panic'); }
      this.releaseToken(a);
    }
    if (fresh && gen > 0) { this.sfx?.('flame'); this.flashLight(a.x, a.y + 1, a.z, { r: 3, k: .9, life: .3 }); }   // 옮아붙는 순간 확 번쩍
    return fresh;
  }
  // 불붙은 적끼리 닿으면 옮겨붙음 (잠깐 닿아 있어야), 폭발 드럼통에 닿으면 도화선에 불
  updateFire(dt) {
    const S = BURN.spread;
    this.fireFrame = (this.fireFrame || 0) + 1;
    for (const a of this.actors) {
      if (!(a.burnT > 0) || a.dead || a.remove || a.team !== 'enemy') continue;
      if ((a.burnGen ?? 0) < S.maxGen) for (const o of this.actors) {
        if (o === a || o.team !== 'enemy' || o.dead || o.remove || o.burnT > 0 || o.burnCd > 0) continue;
        if (Math.abs(o.x - a.x) > a.radius + o.radius + S.radius || Math.abs(o.z - a.z) > S.z || Math.abs(o.y - a.y) > S.y) continue;
        if (o.fireTouchF !== this.fireFrame - 1 && o.fireTouchF !== this.fireFrame) o.fireTouch = 0;
        o.fireTouchF = this.fireFrame; o.fireTouch += dt;
        if (o.fireTouch >= S.contact && this.ignite(o, BURN.time, a.burnBy, (a.burnGen ?? 0) + 1) && a.burnBy === this.player) this.goreBonus(o, 'burn');
      }
      for (const p of this.props) if (p.kind === 'barrel' && !p.broken && p.fuse < 0 && Math.abs(p.x - a.x) < BURN.barrel && Math.abs(p.z - a.z) < BURN.barrel * .8) p.fuse = TRAPS.barrel.fuse;
    }
  }

  // ------------------------------------------------ 날아가는 몸 (볼링)
  // 세게 맞아 날아가는 적이 다른 적과 부딪히면 둘 다 피해. 맞은 적도 날아가며 연쇄
  updateFlung() {
    for (const a of this.actors) {
      const f = a.flung;
      if (!f) continue;
      if (a.remove || (a.grounded && Math.abs(a.vx) < 2.5)) { a.flung = null; continue; }
      const spd = Math.abs(a.vx);
      if (spd < 3) continue;
      const dir = Math.sign(a.vx);
      for (const o of this.actors) {
        if (o === a || (o.team !== a.team && o.team !== 'neutral') || f.hit.has(o) || o.dead || o.remove || o.state === 'down') continue;
        if (Math.abs(o.x - a.x) > a.radius + o.radius + 0.1 || Math.abs(o.z - a.z) > 0.55 || Math.abs(o.y - a.y) > 1.3) continue;
        f.hit.add(o);
        applyHit(this, o, {
          attacker: f.owner, thrown: a, dmg: 6 + spd * 0.9, knock: spd * 0.78, dir, zone: 'mid', knockdown: true,   // [rpfoes] thrown: 던진 몸 (뮤턴트로 로봇을 부수면 '고철 +2')
          sever: 0.8, hitstop: .07, shake: .14,
        });
        if (o.flung) o.flung.hit.add(a);
        if (a.burnT > 0 && this.ignite(o, BURN.time, a.burnBy, (a.burnGen ?? 0) + 1) && a.burnBy === this.player) this.goreBonus(o, 'burn');   // 불덩이 볼링: 날아가는 불붙은 몸이 부딪힌 적에게 불을 옮김
        if (!a.dead) { a.hp -= 5; if (a.hp <= 0) this.kill(a, { dir, knock: spd * 0.4 }); }
        a.vx *= 0.45;

        this.sfx?.('thud');
      }
      for (const p of this.props) {
        if (p.broken || f.hit.has(p)) continue;
        if (Math.abs(p.x - a.x) > a.radius + p.radius || Math.abs(p.z - a.z) > 0.6 || a.y - p.y > 1.2) continue;
        f.hit.add(p);
        p.hit(this, 20, dir);
      }
      const car = this.carAt(a.x, a.z, a.radius, a.y);
      if (car && !f.hit.has(car)) { f.hit.add(car); this.hitCar(car, 25, dir); }
    }
  }

  wallSlam(a) {
    const dmg = Math.round(Math.abs(a.vx) * 1.2);

    this.shake(0.15); this.hitstop(0.05);
    this.debris.puff(a.x + Math.sign(a.vx) * .3, a.y + 1, a.z, [0xbdb6a6, 0x8a8478], 10, 2, .14, .4, 0.3);
    this.sfx?.('thud');
    if (!a.dead) { a.hp -= dmg; a.flash = 0.1; if (a.hp <= 0) this.kill(a, { dir: -Math.sign(a.vx), knock: 3 }); }
    a.flung = null;
  }

  // 내려찍기 착지: 흙먼지 + 화면 흔들림
  stompImpact(a) {
    this.debris.puff(a.x, a.y + 0.1, a.z, [0xbdb6a6, 0x9c958a, 0x7a7266], 22, 3.5, .18, .45, 0.5);
    this.shake(0.28);
    this.sfx?.('heavy');
  }

  // ------------------------------------------------ 지형
  floorAt(x, z) { return this.stage.heightAt(x, z); }
  wallAt(x, z, y) { const h = this.stage.heightAt(x, z); return h !== PIT && h > y + 0.4; }

  // 낭떠러지로 떨어짐: 적은 즉사, 플레이어도 사망(구조 프로토콜이 있으면 마지막 안전 지점에서 부활 대기)
  // 꼬챙이 구덩이(육포 공장): 꼬챙이 끝에 꿰뚫려 걸림. 적 = 그 자리에서 죽어 꽂힌 채 남음(+골드), 주인공·펄리수 = 추락과 같음
  impale(a) {
    const st = this.stage, tip = st.floorBase(a.x) - FACTORY.spikeDepth + 1.0;
    if (a.team !== 'enemy') { a.y = Math.min(a.y, tip); if (!a.fellOut) { a.fellOut = true; this.fallOut(a); } return; }
    a.impaled = true; a.y = tip; a.vx = a.vy = a.vz = 0;
    this.bleed(a.x, tip + .9, a.z, a.facing, 18);
    if (Math.abs(a.x - this.camX) < this.viewHalf + 2) { this.sfx?.('hitBlade'); this.scream?.('death', a); }
    if (!a.dead) {
      a.hp = 0; a.dead = true; a.state = 'dying'; this.releaseToken(a);
      this.run.kills++; this.stageKill(a);
      this.goreBonus(a, 'impale');
    }
  }
  fallOut(a) {
    a.vx = a.vz = 0;
    if (Math.abs(a.x - this.camX) < this.viewHalf + 2) this.sfx?.('fall');
    if (a.team === 'enemy') {
      if (!a.dead) {
        a.dead = true;
        this.releaseToken(a);
        this.run.kills++; this.stageKill(a);

      }
      a.remove = true;
      return;
    }
    if (a === this.player && this.tut) { this.tut.onFall(a); return; }   // [tutlevel] 떨어지면 핀잔 + 낭떠러지 앞으로
    if (a === this.player && this.run?.lab && this.lab?.trial) { this.heroDown(a, {}); return; }   // 시험 플레이: 떨어져도 처음부터 다시
    if (a === this.player && this.god && !this.run?.lab) { const s = this.lastSafe; a.x = s.x; a.z = s.z; a.y = s.y; a.vy = 0; a.fellOut = false; a.hp = a.maxHp; a.invuln = 1.5; return; }   // [godmode] 개발자 모드 무적: 떨어지면 마지막 안전한 자리로
    const safe = a === this.player ? this.lastSafe : this.lastSafe;
    if (a === this.bot || a === this.bot2) {   // [alpha3] 두 번째 동료도
      // 볼트: 플레이어 근처로 복귀해서 자가 수리
      a.x = safe.x - 1; a.z = safe.z; a.y = safe.y; a.vy = 0; a.fellOut = false;
      if (a.state !== 'ko') { a.hp = 0; a.interrupt(); a.setState('ko'); a.koT = BOT.koTime; this.say(a, '추락… 자가 수리 중'); }
      return;
    }
    this.stat('fall');
    if (this.stats.player.fx?.has('parachute') && !this.run.fallSaved && a.hp > 30) {
      this.run.fallSaved = true;
      a.x = safe.x; a.z = safe.z; a.y = safe.y; a.vy = 0; a.fellOut = false; a.hp -= 30; a.invuln = 1.5;
      this.texts.add(a.x, a.y + 2.4, a.z, '추락 전문가! -30', 'hurt');
      return;
    }

    a.hp = 0; a.interrupt(); a.setState('ko');
    if (a.weapon) a.weapon = null;
    if (a.carry) a.carry = null; // 낭떠러지로 같이 떨어짐
    if (this.stats.bot.rescue && !this.run.rescueUsed && this.bot.alive) {
      this.run.rescueUsed = true;
      this.rescuePending = true;
      a.x = safe.x; a.z = safe.z; a.y = safe.y; a.vy = 0; a.fellOut = false;
      this.say(this.bot, '붙잡았다! 버텨!');
    } else {
      this.heroVo?.('death');   // [herovo] 낭떠러지 추락사도 비명
      a.hidden = true;
      this.endTimer = 1.6;
    }
  }

  revivePlayer() {
    const p = this.player;
    this.rescuePending = false;
    p.hp = Math.round(p.maxHp * BOT.rescueHpRatio);
    p.setState('getup');
    this.texts.add(p.x, p.y + 2.4, p.z, '부활!', 'heal');
  }

  onShatter(v) {
    if (v.type === 'bomber') bomberDeath(this, v);   // [bomberfuse] 불붙기 전엔 불발, 불붙었으면 몸 자리에서 남은 시간 뒤 터짐 (예전: 언제 죽어도 즉시 폭발)
  }

  // ff: 이 폭발을 일으킨 보스 (졸개도 휘말리되 보스 자신은 안 다침, 죽은 졸개는 보충 — config.js BOSS_FF)
  // [firefx] 무기방 시험: 주인공 앞에 드럼통(2.5 m)·오토바이(3.2 m)·차(4.5 m) 크기 폭발을 0.9초 간격으로 (피해 없음)
  labFxDemo() {
    const p = this.player, f = p.facing || 1, list = [[4, 2.5], [8, 3.2], [13, 4.5]];
    list.forEach(([d, r], i) => setTimeout(() => { if (this.run?.lab) this.explode(p.x + f * d, clamp(p.z, LANE.zMin + .5, LANE.zMax - .5), r, 0, null, 'hero'); }, i * 900));
  }
  explode(x, z, radius, dmg, source, spareTeam = null, ff = null, heroK = 1, quiet = false) {   // heroK: 주인공 편이 받는 피해 추가 배율 ([carblast] 차 폭발) · [bfgquiet] quiet = 화면 흔들림·정지 없는 가벼운 폭발 (전갈 BFG 연발)
    const y0 = this.stage.elev ? this.stage.floorBase(x) : 0;   // [bossfix] 층(육포 공장)이 있으면 그 자리 바닥 높이에서 터짐 (예전: 늘 y 0 — 시체 방 y -36에선 하늘에서 터짐)
    const Q = quiet ? BFG.quiet : null;
    this.flashLight(x, y0 + 1.2, z, Q ? { ...LIGHT.blast, k: LIGHT.blast.k * Q.flash } : this.firefx ? { ...LIGHT.blast, k: LIGHT.blast.k * FIREFX.light } : LIGHT.blast);   // 폭발 순간 주변이 번쩍 ([firefx] 새 이펙트면 더 세게)
    if (this.stats?.player.fx?.has('pyro')) radius *= 1.25;
    if (source && source.type === 'bomber') {
      source.exploded = true;
      source.dead = true;
      this.releaseToken(source);
      source.shatter();
    }
    if (this.firefx) {   // [firefx] 섬광 → 불덩이 → 버섯 연기 → 불씨 → 흙먼지 고리 → 그을음·남은 불길 + 검게 탄 파편 몇 개
      this.fireFx.boom(x, y0, z, Q ? radius * Q.fx : radius, (fx, fz) => this.floorAt(fx, fz));
      this.debris.puff(x, y0 + 0.6, z, [0x2a2622, 0x3a342e, 0x1c1a18], 7, 5, .11, 1.2, 1);
    } else this.debris.puff(x, y0 + 0.8, z, [0xffe14a, 0xff8a1f, 0xd94a2a, 0x555555, 0x8a8a8a], 70, 5.5, .26, .8, 0.15);
    if (!Q || this.time - (this._qBoomT ?? -9) > Q.sfxGap) {   // [bfgquiet] 연발 폭발은 소리를 몰아서 (겹쳐 울리지 않게)
      if (Q) this._qBoomT = this.time;
      if (!this.fileSfx?.('explode')) this.sfx?.('boom');   // 폭발: 사용자가 준 녹음 (아직 못 불러왔으면 합성음)
    }
    if (!Q) { this.shake(0.45); this.hitstop(0.07); }   // [bfgquiet] 전갈 BFG 폭발은 화면 흔들림·정지 없음 (사용자: 화면이 진동하고 프레임이 끊겨 어지러움)
    for (const a of this.actors) {
      if (a === source || a === ff || a.dead || a.team === spareTeam) continue;
      if (this.stage.elev && Math.abs(a.y - y0) > 2.5) continue;   // [bossfix] 다른 층은 안 맞음
      const d = Math.hypot(a.x - x, (a.z - z) * 1.2);
      if (d > radius) continue;
      const heroMul = a.team === 'hero' ? HERO_BLAST * heroK : 1;
      applyHit(this, a, { attacker: a.team === 'neutral' && spareTeam === 'hero' ? this.player : null, ff: a.team === 'enemy' ? ff : null, explosion: true, dmg: dmg * (1 - d / radius * 0.5) * heroMul, knock: 6, dir: sign(a.x - x) || 1, zone: 'all', knockdown: true, sever: 2, hitstop: 0, shake: 0, quiet });   // [nightclub] 주인공 편이 던진 폭발물에 죽은 관객은 주인공 몫 (숨은 집계)
    }
    for (const p of this.props) {
      if (p.broken) continue;
      if (Math.hypot(p.x - x, (p.z - z) * 1.2) < radius) p.hit(this, 999, sign(p.x - x) || 1);
    }
    // 근처 차량 유폭 (연쇄 폭발)
    for (const c of this.cars()) {
      const nx = Math.max(c.x, Math.min(x, c.x + c.len)), nz = Math.max(c.z, Math.min(z, c.z + c.dep));
      if (Math.hypot(nx - x, (nz - z) * 1.2) < radius) this.hitCar(c, 999, sign(c.x + c.len / 2 - x) || 1);
    }
  }

  // 튄 피가 캐릭터에 닿음 → 맞은 높이의 부위에 묻음 (일부는 그대로 통과해 뒤로 날아감)
  bloodHitActor(x, y, z) {
    for (const a of this.actors) {
      if (a.hidden || a.remove || a.fellOut) continue;
      if (Math.abs(a.x - x) > 0.42 * a.scale || Math.abs(a.z - z) > 0.38) continue;
      const lying = a.state === 'down' || a.state === 'dying' || a.state === 'ko';
      const top = lying ? 0.55 : a.model.height * a.scale;
      if (y < a.y - 0.05 || y > a.y + top) continue;
      const f = (y - a.y) / top, F = z >= a.z ? 'F' : 'B';
      let k;
      if (lying) k = ['head', 'torso', 'torso', 'arm' + F, 'leg' + F, 'shin' + F][Math.floor(Math.random() * 6)];
      else if (f > 0.8) k = 'head';
      else if (f > 0.45) k = ['torso', 'torso', 'arm' + F, 'hand' + F][Math.floor(Math.random() * 4)];
      else if (f > 0.22) k = 'leg' + F;
      else k = 'shin' + F;
      const amt = a.team === 'hero' ? BLOOD.heroAmt : BLOOD.enemyAmt;
      a.addBlood(k, amt);
      // 옆 부위로 번짐 (과장)
      const NB = { head: ['torso'], torso: ['head', 'armF', 'armB', 'legF'], armF: ['torso', 'handF'], armB: ['torso', 'handB'], handF: ['armF'], handB: ['armB'],
        legF: ['torso', 'shinF'], legB: ['torso', 'shinB'], shinF: ['legF'], shinB: ['legB'] };
      for (const n of NB[k] || []) a.addBlood(n, amt * (a.team === 'hero' ? BLOOD.spread : BLOOD.enemySpread));
      return Math.random() > BLOOD.passThrough;
    }
    return false;
  }

  // ------------------------------------------------ 주차된 차 (부수면 폭발)
  // 주차 차량 모델 행렬: 줄인 차를 충돌 칸(len × dep)의 가운데에 놓음
  carMatrix(c, out) {
    const [sx, sy, sz] = PARKED_CAR.scale, L = 3.96 * sx, D = 1.8 * sz;
    mat4.identity(out); mat4.translate(out, c.x + (c.len - L) / 2, 0, c.z + (c.dep - D) / 2);
    return mat4.scale(out, sx, sy, sz);
  }
  cars() { return this.stage.solids.filter(s => s.car && !s.wreck); }
  // (x, z) 근처(여유 pad)에 있는 차
  carAt(x, z, pad = 0, y = 0) {
    if (y > 1.6) return null;
    for (const c of this.stage.solids) {
      if (!c.car || c.wreck) continue;
      if (x > c.x - pad && x < c.x + c.len + pad && z > c.z - pad * 0.6 && z < c.z + c.dep + pad * 0.6) return c;
    }
    return null;
  }
  hitCar(c, dmg, dir) {
    if (!c.car || c.wreck) return;
    const cx = c.x + c.len / 2, cz = c.z + c.dep / 2;
    const first = c.hp === c.max;
    c.hp -= dmg; c.flash = 0.1;
    this.debris.sparks(cx - dir * c.len * 0.4, 0.9, cz + 0.6, 0xfff3a0, 8, 3);
    this.debris.puff(cx, 1.2, cz + 0.4, [0xbfe6ff, 0x8fc8ee, 0xe8f6ff], 6, 2.5, .07, .5, 0.05); // 유리 파편
    if (first) { this.sfx?.('alarm'); c.alarmT = 2.5; }
    if (c.hp <= 0 && c.fuse < 0) { c.fuse = fuseOf('car');}   // [bal2] 도화선 시간
  }
  updateCars(dt) {
    if (!this.stage.biome.city) return;
    for (const c of this.stage.solids) {
      if (!c.car) continue;
      if (c.flash > 0) c.flash -= dt;
      if (c.alarmT > 0) c.alarmT -= dt;
      const cx = c.x + c.len / 2, cz = c.z + c.dep / 2;
      if (c.wreck) {   // 잔해: 불타며 연기
        c.smokeT -= dt;
        if (c.smokeT <= 0 && c.burnT > 0) { c.smokeT = 0.12; this.debris.puff(cx + rand(-1, 1), 1.1, cz, [0xff8a1f, 0xffd24a, 0x444444, 0x666666], 2, 1.2, .14, .9, -0.15); }
        if (c.burnT > 0) c.burnT -= dt;
        continue;
      }
      if (c.hp < c.max * 0.5) {
        c.smokeT -= dt;
        if (c.smokeT <= 0) { c.smokeT = c.fuse >= 0 ? 0.04 : 0.25; this.debris.puff(cx + c.len * 0.3, 1.2, cz, c.fuse >= 0 ? [0xff8a1f, 0x555555] : [0x777777, 0x999999], 2, 1, .12, .8, -0.15); }
      }
      if (c.fuse >= 0) {
        c.fuse -= dt;
        if (c.fuse < 0) this.explodeCar(c);
      }
    }
  }
  explodeCar(c) {
    const cx = c.x + c.len / 2, cz = c.z + c.dep / 2;
    c.wreck = true; c.burnT = 9; c.fuse = -1;
    this.carMatrix(c, M);
    this.debris.burst(getModel(this.r, c.model).voxels, M, { frac: .45, size: .13, spread: 6 });
    c.model = 'carwreck';
    this.stains.removeBox(c.x, c.x + c.len, c.z, c.z + c.dep, 0.9);  // 지붕 위 핏자국은 함께 날아감
    for (let x = c.x; x < c.x + c.len; x++) for (let z = c.z; z < c.z + c.dep; z++) this.stage.solid.set(x + ',' + z, PARKED_CAR.h * .75);
    this.debris.puff(cx, 1.4, cz, [0xffe14a, 0xff8a1f, 0xd94a2a, 0x333333], 60, 7, .3, 1.1, -0.1);

    this.explode(cx, cz, TRAPS.car.radius, TRAPS.car.dmg, null, null, null, TRAPS.car.heroMul ?? 1);   // [carblast]
    this.shake(0.7);
  }

  // ------------------------------------------------ 아이템 / 무기
  // L 키가 지금 무엇을 할지 (우선순위: 바닥 무기·음식 > 들고 있는 것 던지기 > 드럼통·오토바이 > 무기 던지기 > 적 잡기 > 신체 조각)
  lAction(p) {
    let best = null, bd = 1e9;
    const noLoot = this.tut?.noLoot;   // [tutthrow] 튜토리얼 던지기 단계: 줍기 대신 갱 들기만
    for (const it of noLoot ? [] : this.items) {
      if (it.kind === 'scrap' || it.kind === 'food') continue;   // 음식은 닿으면 자동으로 먹음
      const dx = Math.abs(it.x - p.x), dz = Math.abs(it.z - p.z);
      if (dx < WEAPON_PICK.dx && dz < WEAPON_PICK.dz && dx + dz < bd) { best = it; bd = dx + dz; }   // [weaponpick] 무기는 넓게 · 시체·조각·잡기보다 늘 먼저
    }
    if (best) return { type: 'item', obj: best, x: best.x, y: 0.7, z: best.z, verb: '줍기', label: best.kind === 'food' ? '음식' : WEAPONS[best.type].name };
    if (p.carry) return { type: 'throwCarry' };
    if (!p.weapon) {
      const bar = this.props.find(b => b.kind === 'barrel' && !b.broken && b.fuse < 0 && Math.abs(b.x - p.x) < 1.0 && Math.abs(b.z - p.z) < 0.65);
      if (bar) return { type: 'barrel', obj: bar, x: bar.x, y: 1.3, z: bar.z, verb: '들기', label: '드럼통' };
      const moto = this.props.find(b => b.kind === 'moto' && !b.broken && b.fuse < 0 && Math.abs(b.x - p.x) < 1.3 && Math.abs(b.z - p.z) < 0.7);
      if (moto) return { type: 'moto', obj: moto, x: moto.x, y: 1.1, z: moto.z, verb: '들기', label: '오토바이' };
    }
    if (p.weapon) return { type: 'throwWeapon' };
    const e = this.grabbable(p);
    if (e) return { type: 'grab', obj: e, x: e.x, y: e.y + 2.2 * e.scale, z: e.z, verb: '번쩍 들기', label: e.blockedGrab ? '방패에 막힘' : '' };
    const gib = noLoot ? null : this.gibs.nearest(p.x, p.z, p.y);   // [gibcatch] 튀는 중인 것도
    if (gib) return { type: 'gib', obj: gib, x: gib.pos[0], y: gib.pos[1] + 0.6, z: gib.pos[2], verb: '줍기', label: PART_NAME[gib.part] ?? '조각' };
    return null;
  }

  eatFood(p, it) {
    const heal = Math.min(p.maxHp - p.hp, Math.round((it.heal ?? 30) * (p === this.player && this.run?.perks.has('snack') ? PERK_PICK.snack : 1) * (p === this.player ? this.stats.player.a3?.food ?? 1 : 1)));   // [alpha3] 튼튼한 위장   // [perks2] 영양 보충
    this.lastEat = { model: it.model ?? 'food', heal, t: this.time };   // 자동 테스트 확인용
    p.hp += heal;
    this.texts.add(p.x, p.y + 2.3, p.z, `+${heal}`, 'heal');
    this.debris.puff(p.x, p.y + 1, p.z, this.herovis && (p === this.player) ? HERO_VIS.puff.heal : [0x7af08f, 0xc8ffd0], 10, 1.4, .1, .5, -0.6);   // [herovis] 주인공 회복은 흰금
    this.sfx?.('pickup');
  }

  interact(p) {
    const act = this.lAction(p);
    if (!act) { this.sfx?.('clang'); return; }
    const o = act.obj;
    switch (act.type) {
      case 'item':
        o.remove = true;
        this.sfx?.('pickup');
        if (o.kind === 'food') {
          const hv = Math.round(30 * (this.run?.perks.has('snack') ? PERK_PICK.snack : 1));   // [perks2] 영양 보충
          p.hp = Math.min(p.maxHp, p.hp + hv);
          this.texts.add(p.x, p.y + 2.2, p.z, `+${hv}`, 'heal');
        } else {
          if (p.carry) this.dropCarry(p);
          if (p.weapon) this.dropWeapon(p);
          const fresh = o.dur === WEAPONS[o.type].dur;
          const dur = o.dur * (fresh && this.run.perks.has('durable') ? 1.6 : 1) * (fresh ? this.stats.player.durMul * a3DurMul(this, o.type) : 1);   // [alpha3] 무기 별 내구도
          p.weapon = { type: o.type, dur: Math.round(dur) };
          if (o.type === 'manhole') this.stat('manhole');
          this.texts.add(p.x, p.y + 2.3, p.z, WEAPONS[o.type].name, 'item');
        }
        return;
      case 'throwCarry': p.startAttack(p.carry.kind === 'barrel' || p.carry.kind === 'moto' ? 'pThrowBarrel' : 'pThrowGib'); return;
      case 'barrel': case 'moto':
        o.broken = true; // 바닥에서 치움
        p.carry = { kind: act.type };
        this.texts.add(p.x, p.y + 2.6, p.z, act.type === 'barrel' ? '폭탄 드럼통 — 던져라!' : '오토바이 번쩍! — 던져라!', 'item');
        this.sfx?.('pickup');
        return;
      case 'throwWeapon': p.startAttack('pThrow'); return;
      case 'grab':
        if (o.blockedGrab) { this.texts.add(o.x, o.y + 2.2 * o.scale, o.z, '막음!', 'item'); this.sfx?.('clang'); return; }
        this.startGrab(p, o); return;
      case 'gib': {
        p.carry = this.gibs.take(o);
        if (!o.rest) { o.rest = true; o.vel = [0, 0, 0]; o.wx = o.wz = 0; this.gibCatch = (this.gibCatch || 0) + 1; }   // [gibcatch] 튀는 중에 낚아챔 (확인용 횟수)
        this.sfx?.('pickup');
        const lk = limbKind(o.part);
        p.carry.limb = lk; p.carry.local = null;
        if (lk) p.carry.dur = LIMB_WEAPONS[lk].dur;
        this.texts.add(p.x, p.y + 2.3, p.z, (PART_NAME[o.part] ?? '조각') + (lk ? ' — 휘둘러라!' : ''), 'item');
      }
    }
  }

  // L 키 대상 표시 (대상 위에 '[L] 줍기: 쇠파이프' 같은 라벨)
  updateLHint() {
    if (this.bonus) {   // 보너스 스테이지(운전 중): L 키 안내 없음, 대신 캐딜락 밑에 하트(차 체력)를 따라다니게
      this.texts.setHint(null);
      const c = this.bonus.car;
      this.texts.setFollow(this.bonus.followHp ? this.bonus.followHp() : this.bonus.done ? null : { x: c.x, y: 0, z: c.z + BONUS_ROAD.car.wid / 2 + .15, hp: Math.max(0, c.hp), max: BONUS_ROAD.car.hp });   // [bikeclimb] 오토바이는 자기 하트
      return;
    }
    this.texts.setFollow(null);
    const p = this.player;
    const act = (p.state === 'idle' || p.state === 'walk') && p.alive ? this.lAction(p) : null;
    if (!act || act.x === undefined) { this.texts.setHint(null); return; }
    const key = document.documentElement.classList.contains('mobile') ? '줍기' : 'L';
    this.texts.setHint({ x: act.x, y: act.y, z: act.z, html: `<b>[${key}]</b> ${act.verb}${act.label ? ': ' + act.label : ''}` });
  }

  // ------------------------------------------------ 잡기 (크루드버스터식: 적을 머리 위로 번쩍 들어 → 던지기 / 내동댕이)
  grabbable(p) {
    let best = null, bd = 1e9;
    for (const e of this.enemies) {
      if (e.dead || e.isBoss || e.def?.noGrab || e.mounted ||   // [beast] 고철 짐승은 못 듦
          e.grabbedBy || e.flipping || e.y > 0.4 + (e.floor ?? 0) || e.invuln > 0) continue;
      if (e.state === 'down' || e.state === 'getup' || e.state === 'dying') continue;
      const dx = (e.x - p.x) * p.facing, dz = Math.abs(e.z - p.z);
      const tg = this.tut?.noLoot ? TUT_LEVEL.grab : null;   // [tutthrow] 튜토리얼 던지기 단계는 넓게
      if (dx < -0.15 || dx > (tg?.dx ?? 0.95) * Math.max(1, e.scale * 0.85) || dz > (tg?.dz ?? 0.45)) continue;
      if (dx + dz < bd) { best = e; bd = dx + dz; }
    }
    // 방패병: 정면에서는 방패에 막힘 (뒤나 가드 브레이크 중에는 잡힘)
    if (best) best.blockedGrab = !!(best.shieldUp?.() && best.facing === -p.facing && best.guardBroken <= 0);
    return best;
  }

  startGrab(p, e) {
    e.interrupt(); this.releaseToken(e);
    if (e.goItem) { (e.goItem.gib ?? e.goItem).claimed = null; e.goItem = null; }
    p.interrupt();
    p.grabbing = e; p.grabT = 0; p.knees = 0;
    e.grabbedBy = p; e.facing = -p.facing; e.vx = e.vz = 0;
    e.setState('hurt'); e.hitstun = 99;
    p.setState('grab');
    if (!this.kiai?.('effort')) this.sample?.('heroRoar');   // 번쩍 들 때 힘쓰는 소리 (Barrett)   // 새 효과음: 번쩍 들 때 포효
    // 덩치(슈퍼아머)는 금방 뿌리침
    e.grabEscape = e.def.poise ? LIFT.hold[1] : LIFT.hold[0];
    this.sfx?.('thud');
  }

  releaseGrab(p, escaped = false) {
    const e = p?.grabbing;
    if (p) { p.grabbing = null; if (p.state === 'grab') p.setState('idle'); }
    if (!e) return;
    e.grabbedBy = null;
    if (escaped && !e.dead) {
      e.x = p.x + p.facing * 0.6; e.vy = 2; e.fall = 0;                 // 머리 위에서 뿌리치고 앞으로 뛰어내림
      e.setState('idle'); e.cool = Math.min(e.cool, 0.3);
      p.vx = -p.facing * 4; p.setState('hurt'); p.hitstun = 0.25;
      this.texts.add(e.x, e.y + 2.2 * e.scale, e.z, '뿌리침!', 'hurt');
      this.sfx?.('swing');
    }
  }

  // 든 상태에서 J: 바닥에 내동댕이 — 바로 앞 바닥에 처박아 큰 피해 + 주변 적도 충격파로 넘어짐. 죽으면 그 자리에서 짓이겨지며 터짐
  grabSlam(p) {
    const e = p.grabbing;
    if (!e) return;
    const S = LIFT.slam, dir = p.facing, air = !p.grounded && p.y > 0.35 + (p.floor ?? 0);   // 공중에서 = 점프 내동댕이 (더 세게)
    const R = S.radius * (air ? LIFT.air.radius : 1);
    this.releaseGrab(p);
    if (air) p.vy = Math.min(p.vy, -6);                                        // 같이 쿵 내려앉음
    e.x = p.x + dir * 0.85; e.z = p.z; e.y = 0.25 + (e.floor ?? 0); e.fall = Math.PI / 2; e.facing = -dir;
    const dmg = S.dmg * p.power * (this.stats.player.fx?.has('knee') ? 1.4 : 1) * (air ? LIFT.air.dmg : 1);
    applyHit(this, e, {
      attacker: p, grab: true, dmg, knock: 2.5, dir, zone: 'all', knockdown: true, launch: S.bounce,
      sever: air ? 1.6 : 1.1, mode: 'crush', strong: true, hitstop: air ? .16 : .12, shake: air ? .5 : .35,
    });
    // 충격파: 처박힌 자리 주변의 다른 적도 넘어짐
    for (const o of this.enemies) {
      if (o === e || o.dead || o.y > 0.5 + (o.floor ?? 0)) continue;
      const d = Math.hypot(o.x - e.x, (o.z - e.z) * 1.3);
      if (d < R) applyHit(this, o, { attacker: p, dmg: S.splash * p.power, knock: 4, dir: Math.sign(o.x - e.x) || dir, zone: 'low', knockdown: true, launch: 3.5, sever: 0.3, hitstop: .04, shake: .1 });
    }
    this.debris.puff(e.x, e.y + 0.15, e.z, [0x8a7a62, 0x6a5e4c, 0xa89880], 18, 3.2, .16, .5, 0.4);   // 바닥 먼지
    this.bleed(e.x, e.y + 0.5, e.z, dir, 18);
    this.addCombo();
    if (e.dead) { this.stat('knee'); this.goreBonus(e, 'knee'); }
    if (!this.recHit?.('slam', air ? 1.15 : 1) && !this.sample?.('bodySlam', false, air ? 1.25 : 1)) this.sfx?.('slam', air ? 1.35 : 1.1);   // 녹음(시험 중, 무기방 / 키) 또는 합성음   // 바닥 '쿠웅' (예전 소리에선 heavy)   // 새 효과음: 바닥에 쿵 (점프 내동댕이는 더 크게)
  }

  // 든 상태에서 L: 앞으로 던지기 → 날아가는 몸이 되어 다른 적과 부딪힘 (볼링)
  grabThrow(p) {
    const e = p.grabbing;
    if (!e) return;
    const T = LIFT.throw, dir = p.facing;
    this.releaseGrab(p);
    e.x = p.x + dir * 0.6; e.y = p.y + p.model.height * p.scale * T.y; e.facing = -dir;
    applyHit(this, e, {
      attacker: p, grab: true, dmg: T.dmg * p.power * this.stats.player.throwMul, knock: T.knock, dir, zone: 'all',
      knockdown: true, launch: T.up, sever: 0.5, hitstop: .08, shake: .2,
    });
    this.tut?.onThrow(e);   // [tutlevel] 골대 판정
    this.addCombo();
    this.sfx?.('heavy');
  }

  dropWeapon(a) {
    if (!a.weapon) return;
    if (this.run?.lab && a === this.player) { this.debris.puff(a.x, a.y + 0.8, a.z, [0xd8d0c0, 0xffffff], 6, 1.2, .1, .35, -0.3); a.weapon = null; return; }   // 무기방: 버린 무기는 사라짐(진열대에 다시 생김)
    this.items.push(new Item('weapon', a.weapon.type, a.x, a.z, { y: a.y + 0.8, vy: 3, vx: -a.facing * 1.5, dur: Math.min(a.weapon.dur, WEAPONS[a.weapon.type].dur) }));
    a.weapon = null;
  }

  breakWeapon(a) {
    const vox = getModel(this.r, WEAPON_MODEL[a.weapon.type]).voxels;
    mat4.identity(M); mat4.translate(M, a.x + a.facing * 0.6, 1.0, a.z);
    this.debris.burst(vox, M, { frac: 0.8, size: 0.1, spread: 2 });
    this.texts.add(a.x, a.y + 2.3, a.z, '무기 파손!', 'hurt');
    this.sfx?.('crush');
    a.weapon = null;
  }

  // 샷건 총구 불꽃 + 산탄 궤적
  muzzleFlash(tip, dir) {
    const [x, y, z] = tip;
    this.flashLight(x + dir * .3, y, z, LIGHT.muzzle);
    // 큰 총구 섬광 (밝은 덩어리 몇 개) + 총열 끝 충격파
    for (let i = 0; i < 6; i++) this.debris.spawn(x + dir * (.1 + i * .12), y + (Math.random() - .5) * .1, z, dir * 2, 0, 0, 1, .95, .7, .26 - i * .03, .06, 0);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; this.debris.spawn(x + dir * .15, y, z, dir * 1.5, Math.cos(a) * 3, Math.sin(a) * 3, 1, 1, .85, .05, .1, 0); }
    this.debris.puff(x + dir * .2, y, z, [0xffffff, 0xfff3a0, 0xffb03a], 18, 3, .16, .12, 0);
    for (let i = 0; i < 18; i++) {
      const sp = 26 + Math.random() * 10;
      this.debris.spawn(x, y, z, dir * sp, (Math.random() - .45) * 5, (Math.random() - .5) * 9, 1, .9, .6, .06, .14, 0);
    }
    this.debris.puff(x + dir * .6, y + .1, z, [0x9c9c9c, 0x6a6a6a], 8, 1.2, .2, .7, -0.4);
    this.shake(0.38);
    if (!this.recHit?.('shotgun')) this.sfx?.('shot');   // 샷건 발사: 녹음(시험 중, 무기방 / 키) 또는 합성음
  }

  // 펌프 장전: 철컥 소리와 함께 붉은 탄피가 뒤로 튀어 나감, 총구에선 연기
  shellEject(a) {
    const f = a.facing, x = a.x + f * .3, y = a.y + 1.25 * a.scale;
    this.debris.spawn(x, y, a.z + .1, -f * (1.2 + Math.random()), 3.5 + Math.random(), (Math.random() - .5) * .8, .78, .14, .12, .08, 2.2, 1);
    this.debris.spawn(x, y, a.z + .1, -f * (1.0 + Math.random()), 3.2 + Math.random(), (Math.random() - .5) * .8, .85, .66, .2, .05, 2.2, 1);
    const tip = a.weaponTip ? a.weaponTip(1.1) : [x + f, y, a.z];
    this.debris.puff(tip[0], tip[1] + .05, tip[2], [0x8a8a8a, 0x6a6a6a], 4, .5, .16, .9, -0.6);
    if (!this.recHit?.('pump')) this.sfx?.('pump');   // 샷건 장전 철컥: 녹음(시험 중, 무기방 / 키) 또는 합성음
  }

  // 화염 분사 입자 (위로 피어오르는 불길)
  flameSpray(tip, dir, dt) {
    if (this.firefx) { this.fireFx.spray(tip, dir, dt); return; }   // [firefx C] 새 불 (무기방 F8)
    const [x, y, z] = tip;
    const n = Math.ceil(dt * 240);
    for (let i = 0; i < n; i++) {
      const c = [[1, .92, .45], [1, .7, .15], [1, .5, .08], [.92, .3, .06], [.45, .4, .38]][Math.floor(Math.random() * 5)];
      const sp = 6 + Math.random() * 3.5;
      // 멀리 갈수록 커지며 위로 피어오름
      this.debris.spawn(x, y, z, dir * sp, (Math.random() - .25) * 2, (Math.random() - .5) * 3, c[0], c[1], c[2], .12 + Math.random() * .16, .3 + Math.random() * .18, -0.35);
    }
  }

  // 탄약·연료를 다 쓴 무기를 내던짐
  discardWeapon(a) {
    const w = a.weapon;
    if (!w) return;
    a.weapon = null;
    this.texts.add(a.x, a.y + 2.3, a.z, WEAPONS[w.type].ammo ? '탄약 소진!' : '연료 소진!', 'hurt');
    const vox = getModel(this.r, WEAPON_MODEL[w.type]).voxels;
    mat4.identity(M); mat4.translate(M, a.x - a.facing * .4, 1.0, a.z);
    this.debris.burst(vox, M, { frac: .7, size: .1, spread: 1.6, impulse: [-a.facing * 2, 2, 0] });
  }

  // 방패병의 맨홀 뚜껑이 떨어짐 → 플레이어가 주워 쓸 수 있음
  dropShield(v) {
    if (!v.blocks) return;
    v.blocks = false;
    this.items.push(new Item('weapon', 'manhole', v.x, v.z, { y: v.y + 1, vy: 4, vx: -v.facing * 1.5 }));
    this.texts.add(v.x, v.y + 2.2 * v.scale, v.z, '방패 떨어짐!', 'sever');
    this.sfx?.('clang');
  }

  // 오토바이 돌진에 치임
  bikeHit(b, a) {
    const saw = b.isBoss && b.weapon?.type === 'chainsaw';   // 보스: 전기톱 팔을 내밀고 지나감
    const ok = applyHit(this, a, { attacker: b, dmg: (a.team === 'enemy' ? 14 : 16) * (b.isBoss ? 1.4 : 1), knock: b.isBoss ? 9 : 8, dir: b.facing, zone: saw ? 'mid' : 'low', knockdown: true, sever: saw ? 2.4 : 1.3, mode: saw ? 'saw' : 'knock', launch: 6.5, hitstop: .06, shake: .2 });
    if (saw && ok) this.bleed(a.x, a.y + 1.1 * a.scale, a.z + .2, b.facing, 14);
    return ok;   // [dashhit] 맞혔는지 (enemy.js 오토바이 돌진이 무적에 막힌 몸을 다시 칠 수 있게)
  }

  // 폭주족이 오토바이에서 떨어짐 → 오토바이는 바닥 오브젝트(주워서 던지기 가능)
  dismount(v, dir = 1, dying = false) {
    if (!v.mounted) return;
    v.mounted = false; v.revving = false; v.bikePhase = null;
    const s = this.stage.safeSpot(v.x - dir * 0.6, v.z);
    const m = new Prop('moto', s.x, s.z, this.stage.floorBase(s.x));   // [ghostmoto] 그 자리 바닥 높이 (예전: 늘 0 — 대공동 경사로 아래(−6 m)에서 6 m 위 허공에 안 보이게 떠서 보이지 않는 벽이 됨)
    m.tilt = dir > 0 ? Math.PI : 0;
    this.props.push(m);
    this.debris.sparks(v.x, v.y + 0.4, v.z + 0.2, 0xfff3a0, 14, 4);
    this.sfx?.('clang');
    if (!dying) {

      if (!v.weapon && Math.random() < 0.5) v.weapon = { type: pick(['chain', 'bat', 'pipe']), dur: 6 };
    }
  }

  // 들고 있던 것을 발밑에 내려놓음 (드럼통은 다시 오브젝트로)
  dropCarry(a) {
    const c = a.carry;
    a.carry = null;
    if (!c) return;
    if (c.kind === 'bt_corpse') { this.corpseSplat(a.x + a.facing * .6 * a.scale, a.y + 1, a.z, a.facing); return; }   // 도살자가 들던 시체: 떨어져 터짐
    if (c.kind === 'barrel' || c.kind === 'moto') {
      const s = this.stage.safeSpot(a.x + a.facing * 0.5, a.z);
      const b = new Prop(c.kind, s.x, s.z, this.stage.floorBase(s.x));   // [ghostmoto] 그 자리 바닥 높이
      this.props.push(b);
      return;
    }
    this.gibs.drop(c, a.x, a.z);
  }

  // 휘두르던 신체 부위가 박살남
  breakCarry(a) {
    const c = a.carry;
    a.carry = null;
    if (!c) return;
    (c.lastM ?? []).forEach((M, i) => this.debris.burst(c.members[i].voxels, M, { frac: .85, size: .1, spread: 2.4 }));
    this.bleed(a.x + a.facing * 0.8, a.y + 1.2, a.z, a.facing, 30);
    this.texts.add(a.x, a.y + 2.3, a.z, '박살!', 'sever');
    this.sfx?.('splat');
  }

  breakProp(p, dir) {
    p.broken = true;
    this.sfx?.('woodBreak');   // [propsfx] 상자·건조대 부서지는 '와지끈'
    mat4.identity(M); mat4.translate(M, p.x, p.y, p.z);
    this.debris.burst(getModel(this.r, p.model).voxels, M, { frac: 0.5, size: p.kind === 'jerkyRack' ? 0.09 : 0.14, impulse: [dir * 2, 1, 0] });
    if (p.kind === 'jerkyRack') {   // 육포 건조대: 인간 육포(회복, 닿으면 자동 섭취)만 떨어짐
      const [a, b] = FACTORY_PROPS.jerkyDrops;
      for (let i = 0, n = randi(a, b); i < n; i++) this.items.push(new Item('food', null, p.x + rand(-.3, .3), p.z + rand(-.2, .2), { y: p.y + .6, vy: rand(3.5, 5), vx: rand(-1.5, 1.5), model: 'jerky', heal: FACTORY_PROPS.jerkyHeal }));
      return;
    }
    for (let n = this.run?.perks.has('looter') ? 2 : 1, k = 0; k < n; k++) this.crateLoot(p);   // [perks2] 상자 털이: 하나 더
  }
  crateLoot(p) {
    const roll = Math.random();
    const foodTo = this.longKind() ? 0.5 + SUPPLY.crateFood : 0.75;   // [supply] 긴 스테이지 챕터는 상자에서 음식이 더 잘 나옴 (무기 50% 그대로, 골드 쪽을 줄임)
    if (roll < 0.5) this.items.push(new Item('weapon', rollWeapon(), p.x, p.z, { y: p.y + 0.5, vy: 4 }));
    else if (roll < foodTo) this.items.push(new Item('food', null, p.x, p.z, { y: p.y + 0.5, vy: 4 }));
    else for (let i = 0; i < 2; i++) this.items.push(new Item('scrap', null, p.x, p.z, { y: p.y + .5, vy: rand(4, 6), vx: rand(-2, 2) }));
  }

  // [supply] 긴 스테이지 챕터(육포 공장·나이트클럽·로봇 공장·대공동)면 그 종류 이름, 아니면 null
  longKind() { const r = this.run; return !r || r.lab ? null : r.factory ? 'factory' : r.nightclub ? 'nightclub' : r.robotpark ? 'robotpark' : r.cavern ? 'cavern' : null; }
  // [supply] 구역 정리 보급: 주인공 앞에 음식(가끔 무기)이 위에서 떨어짐
  supplyDrop(force = 0) {
    const kind = this.longKind(), p = this.player;
    if (!p.alive || (!kind && !force)) return;
    let n = force || (SUPPLY.zoneFood[kind] ?? 0);
    if (!n) return;
    if (!force && Math.random() < SUPPLY.extraChance + (this.stats.player.a3?.supply ?? 0)) n++;   // [alpha3] 고물상 연줄
    const list = Array.from({ length: n }, () => ['food']);
    if (!force && Math.random() < SUPPLY.weaponChance) list.push(['weapon', rollWeapon()]);
    list.forEach(([k, type], i) => {
      let s = this.stage.safeSpot?.(p.x + p.facing * (SUPPLY.ahead + i * .6), p.z + (i % 2 ? .35 : -.2)) ?? { x: p.x + p.facing * SUPPLY.ahead, z: p.z };
      if (Math.abs(this.floorAt(s.x, s.z) - (p.floor ?? p.y)) > .4) s = { x: p.x + p.facing * .5 * (i + 1) * .5, z: p.z };   // [balance1] 다른 층·뒤쪽에 떨어지면 못 먹음 → 주인공 바로 옆 같은 층에
      const fl = this.floorAt(s.x, s.z);
      this.items.push(new Item(k, type ?? null, s.x, s.z, { y: (fl > -90 ? fl : p.y) + SUPPLY.dropH + i * .5, vy: 0 }));
    });
    this.texts.add(p.x + p.facing * SUPPLY.ahead, p.y + 2.6, p.z, '보급', 'item');
    this.supplyLog = (this.supplyLog ?? 0) + 1;   // 확인용 (테스트)
  }

  // [trophy2] 재미 설정 '금빛 발자국': 땅에서 빠르게 움직이면 발밑에 흰금 불티 (눈요기만)
  funTrail(P, dt) {
    const F = FUN.goldTrail;
    if (!P.alive || !P.grounded || Math.hypot(P.vx || 0, P.vz || 0) < F.speed) return;
    this.trailAcc = (this.trailAcc || 0) + dt * F.rate;
    for (; this.trailAcc >= 1; this.trailAcc--) this.debris.spawn(P.x + (Math.random() - .5) * .4, (P.floor > -90 ? P.floor : P.y) + .05, P.z + (Math.random() - .5) * .3,
      (Math.random() - .5) * .8, 1 + Math.random() * 1.6, (Math.random() - .5) * .5, 1, .9, .55, .06, .45, .5);
  }

  collectScrap(v) {
    this.run.scrap += v * (this.run.perks.has('scrapper') ? 1.5 : 1) * this.stats.player.scrapMul * (1 + HEAT.scrap * this.heat);
    this.sfx?.('coin');
  }

  // ------------------------------------------------ 투사체
  spawnProjectile(o) {
    let dmg = o.dmg;
    if (o.team === 'hero' && this.run.perks.has('thrower')) dmg *= 1.8;
    if (o.owner === this.player) dmg *= this.stats.player.throwMul;
    this.projectiles.push({
      ...o, dmg,
      vx: o.dir * (o.kind === 'weapon' ? 11 : o.kind === 'barrel' || o.kind === 'moto' ? 9 : o.kind === 'shuriken' ? 13 : 7.5), vy: o.kind === 'brick' ? 2.5 : o.kind === 'barrel' || o.kind === 'moto' ? 1.5 : o.kind === 'shuriken' ? 0 : 1.2,
      spin: 0, life: 2.5, dead: false, fy0: this.floorAt(o.x, o.z),   // fy0: 던진 곳 바닥 높이 (층·시체 구덩이에서도 떨어져 사라지는 기준)
    });
    if (o.air && (o.kind === 'barrel' || o.kind === 'moto')) { const p = this.projectiles[this.projectiles.length - 1]; p.vx = o.dir * AIR_THROW.vx; p.vy = AIR_THROW.vy; p.life = Math.max(p.life, AIR_THROW.life); }   // [airthrow] 점프 중 던지기: 위로 높이·멀리
    if (o.kind === 'bt_corpse') { const C = BUTCHER.hurl.corpse, p = this.projectiles[this.projectiles.length - 1]; p.vx = o.dir * C.speed; p.vy = C.vy; p.dmg = C.dmg; }   // 도살자가 던진 시체
  }

  updateProjectiles(dt) {
    for (const pr of this.projectiles) {
      pr.life -= dt;
      pr.vy -= (pr.kind === 'barrel' || pr.kind === 'moto' ? 14 : pr.kind === 'shuriken' ? 0 : pr.kind === 'bt_corpse' ? BUTCHER.hurl.corpse.grav : 7) * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt;
      pr.spin += dt * (pr.kind === 'moto' ? 7 : 16);
      if (pr.life <= 0) { pr.dead = true; continue; }
      for (const a of this.actors) {
        if (a.team === pr.team || !a.alive || a.state === 'down') continue;
        const big = pr.kind === 'barrel' ? 0.25 : pr.kind === 'moto' ? 0.45 : pr.kind === 'bt_corpse' ? 0.35 : 0;
        const ha = pr.team === 'hero' && HIT_ASSIST.on ? a.radius * HIT_ASSIST.depthBody : 0;   // [hitassist] 주인공 편이 던진 것은 맞는 쪽 몸 두께만큼 깊이를 넓힘
        if (Math.abs(a.x - pr.x) > 0.3 + big + a.radius || Math.abs(a.z - pr.z) > 0.45 + big + ha) continue;
        if (pr.y < a.y - 0.1 || pr.y > a.y + 1.9 * a.scale) continue;
        if (pr.kind === 'barrel' || pr.kind === 'moto') { this.projectileEnd(pr); break; }
        if (pr.kind === 'bt_corpse') {   // 도살자가 던진 시체: 넘어뜨림 → 터지며 피·살점
          applyHit(this, a, { attacker: pr.owner, dmg: pr.dmg * (pr.owner?.power ?? 1), knock: BUTCHER.hurl.corpse.knock, dir: sign(pr.vx), zone: 'high', knockdown: true, sever: .4, mode: 'crush', hitstop: .1, shake: .2 });
          this.projectileEnd(pr); break;
        }
        const isW = pr.kind === 'weapon';
        applyHit(this, a, {
          attacker: pr.owner, projKind: pr.kind, dmg: pr.dmg * (pr.owner?.power ?? 1), knock: isW ? 5 : pr.kind === 'shuriken' ? 1.2 : 2.5, dir: sign(pr.vx), zone: 'high', hitstun: pr.kind === 'shuriken' ? .18 : undefined,
          knockdown: isW, sever: isW ? WEAPONS[pr.weaponType].sever : 0.6, hitstop: .06, shake: .08,
        });
        this.projectileEnd(pr);
        break;
      }
      if (!pr.dead && pr.team === 'hero') {
        for (const p of this.props) {
          if (p.broken || Math.abs(p.x - pr.x) > p.radius + 0.1 || Math.abs(p.z - pr.z) > 0.6 || pr.y - p.y > 1.2) continue;
          if (pr.kind !== 'barrel' && pr.kind !== 'moto') p.hit(this, pr.dmg, sign(pr.vx));
          this.projectileEnd(pr);
          break;
        }
      }
      if (!pr.dead && pr.kind !== 'shuriken') {
        const car = this.carAt(pr.x, pr.z, 0.1, pr.y);
        if (car && pr.y < 1.4) { if (pr.kind !== 'barrel' && pr.kind !== 'moto') this.hitCar(car, pr.dmg * 1.5, sign(pr.vx)); this.projectileEnd(pr); }
      }
      if (!pr.dead && pr.y <= this.floorAt(pr.x, pr.z)) this.projectileEnd(pr);
      if (pr.y < (pr.fy0 > -90 ? pr.fy0 : 0) - 6) pr.dead = true;
    }
    this.projectiles = this.projectiles.filter(p => !p.dead);
  }

  projectileEnd(pr) {
    pr.dead = true;
    if (pr.kind === 'barrel') {
      // 던진 드럼통: 닿는 순간 폭발 (조금 더 강력)
      if (pr.blast) { this.explode(pr.x, pr.z, pr.blast.radius, pr.blast.dmg, null, null, pr.owner); return; }   // 졸개도 휘말림 (BOSS_FF)   // 철거반장이 던진 드럼통 (config.js ATTACKS.eHurl.blast)
      this.explode(pr.x, pr.z, TRAPS.barrel.radius * 1.1, TRAPS.barrel.dmg * 1.2 * (pr.owner === this.player ? this.stats.player.throwMul : 1), null, pr.team); // 던진 쪽 편은 피해 없음
      return;
    }
    if (pr.kind === 'bt_corpse') { this.corpseSplat(pr.x, pr.y + .2, pr.z, sign(pr.vx)); return; }
    if (pr.kind === 'moto') {
      // 던진 오토바이: 충돌 즉시 대폭발 + 부품이 사방으로
      const T = TRAPS.moto;
      mat4.identity(M); mat4.translate(M, pr.x, Math.max(this.stage.floorBase(pr.x) + 0.3, pr.y), pr.z);
      this.debris.burst(getModel(this.r, 'moto').voxels, M, { frac: .7, size: .12, spread: 5 });

      this.explode(pr.x, pr.z, T.throwRadius, T.throwDmg * (pr.owner === this.player ? this.stats.player.throwMul : 1), null, pr.team);
      return;
    }
    if (pr.kind === 'weapon' && pr.dur > 1 && !this.run.lab) {
      this.items.push(new Item('weapon', pr.weaponType, pr.x, pr.z, { y: Math.max(this.stage.floorBase(pr.x) + 0.2, pr.y), vy: 3, vx: -sign(pr.vx) * 1.5, dur: pr.dur - 1 }));
    } else {
      const key = pr.kind === 'weapon' ? WEAPON_MODEL[pr.weaponType] : pr.kind === 'barrel' || pr.kind === 'moto' ? pr.kind : pr.kind === 'shuriken' ? 'shuriken' : 'brick';
      mat4.identity(M); mat4.translate(M, pr.x, Math.max(this.stage.floorBase(pr.x) + 0.1, pr.y), pr.z);
      this.debris.burst(getModel(this.r, key).voxels, M, { frac: 0.9, size: 0.1, spread: 2 });
    }
  }

  // 도살자가 던진 시체가 부딪혀 터짐 (떨어뜨려도 같음): 살점 블록 + 피 + 바닥 핏자국
  corpseSplat(x, y, z, dir) {
    mat4.identity(M); mat4.translate(M, x, y, z);
    this.debris.burst(getModel(this.r, 'bt_corpse').voxels, M, { frac: .6, size: .12, spread: 3.5, impulse: [dir * 1.5, 2, 0] });
    this.bleed(x, y, z, dir, 40);
    const fy = this.floorAt(x, z);
    if (fy > -90) for (let i = 0; i < 6; i++) this.stains.add(x + rand(-.7, .7), fy, z + rand(-.5, .5), 1, 1, .5);
    this.sfx?.('splat'); this.shake(.12);
  }

  bleed(x, y, z, dir, n) { bleed(this.debris, x, y, z, dir, this.stats?.player.fx?.has('gore2') ? n * 2 : n); }

  // ------------------------------------------------ 연출
  hitstop(t) {   // 무기방 '-' 키로 끔(0)/보통(1)/강하게(2) 비교
    const m = this.hitstopMode ?? 1;
    if (!m || !t) return;
    if (this.hitfeel) { this.stopFor(m === 2 ? t * HITFEEL.strongMul : t, true); return; }   // 새 방식: 연속 감쇠 적용
    this.hitstopT = Math.max(this.hitstopT, Math.min(HITSTOP.cap, m === 2 ? t * HITSTOP.mul : t));
  }
  // ------------------------------------------------ 타격감 새 방식 (HITFEEL, 무기방 ] 키)
  savedHitfeel() { try { return localStorage.getItem('pq_hitfeel2') === '0' ? 0 : 1; } catch { return 1; } }   // 2026-11-30 사용자 승인: 기본 = 새 방식 (예전 시험 때 저장된 pq_hitfeel은 무시)
  // 정지 시작: chain이면 최근 정지 누적(hsHeat)에 따라 줄임. 실제로 늘어난 만큼만 누적
  stopFor(t, chain) {
    const F = HITFEEL;
    if (chain) t *= Math.max(F.chainMin, 1 - Math.max(0, this.hsHeat - F.chainFree) * F.chainK);
    t = Math.min(F.cap, t);
    const add = t - Math.max(0, this.hitstopT);
    if (add <= 0) return;
    this.hitstopT = t; this.hsHeat += add;
    this.hsEaseOn = t >= F.easeMin;
    this.hfLastStop = t;
  }
  // 맞은 캐릭터 떨림: 그리는 위치만 맞은 방향 축으로 진동 (actor.hitShakeOffset). 정지 시간 동안 줄어들며 0으로
  shakeActor(a, dir, amp, dur, force) {
    if (!a || a.remove) return;
    const F = HITFEEL;
    amp = Math.min(F.shakeMax, amp);
    if (!force && a.hfT > 0 && a.hfAmp * a.hfT / a.hfDur > amp) return;   // 더 센 떨림이 진행 중이면 유지
    a.hfAmp = amp; a.hfDur = a.hfT = Math.max(dur, 1e-3); a.hfDir = dir || 1; a.hfPh = 0;
  }
  // 방향 있는 화면 흔들림: 맞은 방향으로 '툭' 밀어 놓고 스프링으로 감쇠 진동하며 돌아옴
  kick(dir, amp, down) {
    const F = HITFEEL;
    amp = Math.min(F.kickMax, amp);
    const x = -dir * F.kickSign * amp;   // 카메라를 반대로 옮기면 화면 속 장면이 맞은 방향으로 밀려 보임
    this.camK[0] = Math.abs(x) >= Math.abs(this.camK[0]) * .7 ? x + this.camK[0] * .3 : this.camK[0];
    this.camKV[0] = 0;
    if (down) { this.camK[1] = Math.max(this.camK[1], amp * F.kickY); this.camKV[1] = 0; }
    const lim = F.kickMax; this.camK[0] = Math.max(-lim, Math.min(lim, this.camK[0]));
  }
  // combat.js applyHit에서 부름: 예전 방식이면 예전 그대로, 새 방식이면 콤보 강약·떨림·방향 흔들림
  hitFeel(v, h) {
    if (h.quiet) { v.quietT = this.time + 3; if (!h.explosion) this.shakeActor(v, h.dir || 1, HITFEEL.tickShake, HITFEEL.tickShakeT); return; }   // [bfgquiet] 맞은 적만 살짝 떨림 (정지·화면 흔들림 없음)
    if (!this.hitfeel) { v.hurtK = 1; this.hitstop(h.hitstop); this.shake(h.shake); return; }
    const F = HITFEEL, m = this.hitstopMode ?? 1, dir = h.dir || 1, onHero = v.team === 'hero';
    const atk = h.attacker;
    if (!h.hitstop) {   // 지속 타격(화염·전기톱 틱)·폭발: 정지 없이 약한 지속 떨림만 (폭발은 기존 무작위 흔들림)
      if (h.explosion) { this.shake(h.shake); return; }
      this.shakeActor(v, dir, F.tickShake, F.tickShakeT);
      v.hurtK = F.hurtLight;
      return;
    }
    const heavy = !!(h.finisher || h.knockdown || h.big);
    let t = h.hitstop * (heavy ? F.heavy : F.light) + (heavy ? F.heavyAdd : 0);
    if (onHero) t = Math.min(F.heroHurtMax, t * F.heroHurt);
    if (m === 2) t *= F.strongMul;
    if (m) this.stopFor(t, true);
    const stopT = m ? Math.max(0, this.hitstopT) : 0;
    const amp = ((heavy ? F.shakeHeavy : F.shakeLight) + (h.dmg || 0) * F.shakeDmg) * (onHero ? F.heroShakeK : 1);
    this.shakeActor(v, dir, amp, Math.max(stopT, F.shakeMinT));
    if (atk && !atk.remove) this.shakeActor(atk, dir, amp * F.attackerK, Math.max(stopT, F.shakeMinT));
    this.hfLastV = v;
    v.hurtK = heavy ? F.hurtHeavy : F.hurtLight;
    if (!this.hfSnap.includes(v)) this.hfSnap.push(v);
    const k = Math.max(heavy ? F.kickHeavy : F.kickLight, (h.shake || 0) * F.kickShake) * (onHero ? F.kickHero : 1);
    this.kick(dir, k, heavy);
  }
  // 실제 시간으로: 떨림 위상·남은 시간, 화면 스프링, 연속 정지 누적 감소
  tickHitFeel(dt) {
    const F = HITFEEL;
    this.hfLastV = null;   // '방금 맞은 캐릭터'는 이번 업데이트 안에서만 (처치 정지가 엉뚱한 캐릭터를 떨게 하지 않게)
    this.hsHeat *= Math.exp(-dt / F.chainDecay);
    for (const a of this.actors) if (a.hfT > 0) { a.hfT -= dt; a.hfPh = (a.hfPh || 0) + dt * F.shakeHz * Math.PI * 2; }
    const w = F.springHz * Math.PI * 2, z = F.springDamp, K = this.camK, V = this.camKV;
    if (K[0] || K[1] || V[0] || V[1]) {
      const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;   // 작은 단계로 나눠 안정적으로
      for (let s = 0; s < n; s++) for (let i = 0; i < 2; i++) { V[i] += (-w * w * K[i] - 2 * z * w * V[i]) * h; K[i] += V[i] * h; }
      for (let i = 0; i < 2; i++) if (Math.abs(K[i]) < 1e-4 && Math.abs(V[i]) < 1e-3) K[i] = V[i] = 0;
    }
  }
  slowmo(time, k) { this.slowT = time; this.slowK = k; }
  // 보스 처치: 슬로우 모션 속에서 온몸이 산산조각 (부위가 사방으로 날아가고 몸통이 터짐) + 피 분수
  bossDeath(v, h) {
    this.bannerLater = { text: `${v.def.name} 격파`, t: BOSS_DEATH.time };   // 알림은 슬로우 모션이 끝난 뒤 (산산조각 나는 장면을 가리지 않게)
    this.slowmo(BOSS_DEATH.time, BOSS_DEATH.scale);
    this.shake(0.6);
    if (v.mounted) this.dismount(v, h.dir, true);
    if (v.destructible && !v.remove) {
      const dir = h.dir || 1;
      for (let i = 0; i < BOSS_DEATH.bleed; i++) this.bleed(v.x + rand(-.4, .4), v.y + rand(.6, 2.2) * v.scale, v.z + rand(-.2, .2), i % 2 ? dir : -dir, 60);
      v.blastApart(dir);
      if (h.attacker === this.player) this.goreBonus(v, 'shatter');
    }
  }
  // h(맞은 방향)를 주면 새 타격감 방식일 때 방향 있는 밀림으로 (예전 방식이거나 방향이 없으면 무작위 흔들림)
  shake(m, h) {
    if (h?.dir && this.hitfeel) { this.kick(h.dir, m * HITFEEL.kickShake, true); return; }
    this.shakeMag = Math.max(this.shakeMag, m);
  }
  banner(text, dur = 2) { this.hooks.banner(text, dur); }
  say(a, text) { if (a?.scorpMate) return; this.texts.add(a.x, a.y + 2.5 * a.scale, a.z, text, 'say'); }   // [scorpmate] 펄리수 말풍선 대사는 전갈일 때 건너뜀
  addCombo(isBot) {
    if (isBot) return;
    this.combo++; this.comboT = 1.6;
    this.run.maxCombo = Math.max(this.run.maxCombo, this.combo);
    if (this.stageStat) this.stageStat.combo = Math.max(this.stageStat.combo, this.combo);
  }

  // 바이옴 배경: 바닥 무늬, 장애물, 주차된 차·쓰레기통, 건물·구조물, 원경, 거리 장식, 간판 (화면 근처만)
  // 반복 배경(보너스 스테이지): 화면에 걸치는 구간 복사본의 x 오프셋들. 보통 스테이지는 [0]
  periodOffsets() {
    const P = this.stage.period;
    if (!P) return [0];
    const out = [], a = Math.floor((this.camX - this.viewHalf - 26) / P), b = Math.floor((this.camX + this.viewHalf + 26) / P);
    for (let k = a; k <= b; k++) out.push(k * P);
    return out;
  }
  offM(off) { this.offBuf ??= mat4.create(); mat4.identity(this.offBuf); this.offBuf[12] = off; return this.offBuf; }
  drawBiome(r) {
    const st = this.stage;
    for (const off of this.periodOffsets()) this.drawScenery(r, off);
    const near = x => Math.abs(x - this.camX) < this.viewHalf + 8;
    for (const s of st.solids) {
      if (!near(s.x)) continue;
      if (s.car) this.carMatrix(s, M); else { mat4.identity(M); mat4.translate(M, s.x + 0.02, 0, s.z + 0.1); }
      let tint = null;
      if (s.car && !s.wreck) {
        if (s.flash > 0) tint = CAR_FLASH;
        else if (s.fuse >= 0) tint = fuseBlink(this.time, s.fuse, fuseOf('car')) ? FUSE_TINT : null;   // [fusewarn] 폭발 예정: 주황 깜빡임
        else if (s.alarmT > 0 && Math.floor(this.time * 6) % 2) tint = CAR_ALARM;
        if (s.fuse >= 0) mat4.translate(M, (Math.random() - .5) * .08, 0, 0);
      }
      const m0 = r.mat; r.mat = s.car ? (s.wreck ? 2 | 8 : 2 | 4) : m0;   // [ps5vis-r] 차: 칠한 몸체 광택 + 크롬 · 부서진 차는 쇠만
      r.drawMesh(getModel(r, s.model).mesh, M, tint, 0, 1, null, true);
      if(st.taxiTrim && !s.wreck && (s.model==='car0'||s.model==='car1'))
        r.drawMesh(st.taxiTrim,M,tint,0,1,null,true);
      r.mat = m0;
    }
  }
  // 육포 공장 소품·장식 (factory_props.js): 합친 정적 메시(화면 근처 청크만) + 레일에 매달려 흔들리는 자루·고깃덩이·새장
  drawFactoryProps(r) {
    const fp = this.stage.factoryProps;
    if (!fp) return;
    for (const c of fp.chunks) if (chunkVisible(c, this.camX)) r.drawMesh(c.mesh, IDENT, null, 0, 1, null, true);
    for (const h of fp.swing) {
      if (Math.abs(h.x - this.camX) > this.viewHalf + 4) continue;
      mat4.identity(M); mat4.translate(M, h.x, h.y, h.z);
      mat4.rotateZ(M, Math.sin(this.time * h.w + h.ph) * h.amp); mat4.rotateX(M, Math.sin(this.time * h.w * .7 + h.ph * 2) * h.amp * .4);
      r.drawMesh(getModel(r, h.model).mesh, M, null, 0, 1, null, true);
    }
  }
  // 배경 한 벌 (off: 반복 구간 복사본의 x 오프셋, 보통 스테이지는 0)
  drawScenery(r, off) {
    const st = this.stage, cx = this.camX - off;
    const near = x => Math.abs(x - cx) < this.viewHalf + 8;
    const T = (x, y, z) => { mat4.identity(M); mat4.translate(M, x + off, y, z); return M; };
    const OFF = off ? this.offM(off) : IDENT;
    const chunks = (list, stained) => { for (const c of list ?? []) if (chunkVisible(c, cx)) r.drawMesh(c.mesh, OFF, null, 0, 1, null, stained); };
    if (st.roadMarks) r.drawMesh(st.roadMarks, OFF, null, 0);
    const lite = r.software;                                   // 그래픽카드 없는(소프트웨어) 환경: 장식층은 건너뜀 (가볍게)
    if (!lite) chunks(st.envGround, true);                     // 바닥 무늬 (핏자국이 묻음)
    if (!lite && !st.cavern) this.drawPuddles(r, OFF);         // 얕은 물웅덩이 (반투명이라 바닥 무늬 다음에) — [cvpuddle] 대공동은 바닥을 나중에 그려서 CavernScene.draw가 바닥 다음에 부름
    chunks(st.obstacles, true);                                // 벽·잔해·바리케이드
    chunks(st.pitEdges, false);                                // 낭떠러지 단면
    chunks(st.envNear, true);                                  // 길 뒤 건물·울타리·소품
    if (!lite) chunks(st.envFar, false);                       // 원경
    for (const f of st.facades ?? []) {                       // 뉴욕 외벽 (핏자국이 묻음)
      if (Math.abs(f.x + f.w / 2 - cx) > this.viewHalf + 8 + f.w / 2) continue;
      r.drawMesh(f.mesh, T(f.x, 0, -6), null, 0, 1, null, true);
    }
    for (const d of st.decor ?? []) {
      if (!near(d.x)) continue;
      T(d.x, 0, d.z);
      if (d.model === 'streetlamp') mat4.rotateZ(M, d.rot); else mat4.rotateY(M, d.rot);
      r.drawMesh(getModel(r, d.model).mesh, M, null, 0, 1, null, true);
    }
    for (const t of st.towers ?? []) {
      if (!near(t.x)) continue;
      r.drawMesh(getModel(r, 'watertower').mesh, T(t.x, t.y, t.z));
    }
    for (const p of st.poles ?? []) {
      if (!near(p.x)) continue;
      r.drawMesh(getModel(r, 'pole').mesh, T(p.x, 0, p.z));
    }
    for (const s of st.signs ?? []) {
      if (!near(s.x)) continue;
      r.drawMesh(s.mesh, T(s.x, s.y, s.z));
    }
    if (st.wireCount && !off) r.drawInstances(st.wires, st.wireCount);
  }

  // 얕은 물웅덩이 (첫 그림 때 만듦: 함정·차 위치를 피하려고). 반투명이라 깊이를 안 씀 → 반드시 바닥 다음에
  drawPuddles(r, OFF = IDENT) {
    const st = this.stage;
    if (st.puddles === undefined) st.puddles = buildPuddles(r, st, st.biome.puddles);
    if (!st.puddles) return;
    if (r.canReflect) {                                    // 웅덩이 자리 표시 → 근처 캐릭터를 뒤집어 비춤 → 그 위에 어두운 수면
      r.pass = 'mask'; r.drawMesh(st.puddles.mesh, OFF); r.pass = null;
      this.drawReflections(r);
    }
    r.drawMesh(st.puddles.mesh, OFF, null, 0, st.puddles.alpha, null, true);
  }
  // 물웅덩이에 비친 캐릭터: 웅덩이 근처(가로 3m·앞뒤 2.5m 안)에 있는 캐릭터만 위아래로 뒤집어 한 번 더 그림
  drawReflections(r) {
    const P = this.stage.puddles;
    if (!P?.centers?.length) return;
    const R = P.near ?? [3, 2.5];   // 웅덩이 중심에서 이 안(가로·앞뒤 m)에 있으면 비침 ([cvpuddle] 넓은 웅덩이는 더 넓게)
    const nearPuddle = a => P.centers.find(c => c[2] > 0 && Math.abs(a.x - c[0]) < R[0] && Math.abs(a.z - c[1]) < R[1] && Math.abs(a.y - (c[3] ?? 0)) < 1.5);
    r.pass = 'reflect'; r.mirror = true; r.rim = 0;
    for (const a of this.actors) { if (a.remove || a.hidden || Math.abs(a.x - this.camX) >= this.viewHalf + 2) continue; const c = nearPuddle(a); if (!c) continue; r.mirrorY0 = c[3] ?? 0; a.draw(r); }
    r.pass = null; r.mirror = false; r.mirrorY0 = 0;
  }

  // 알파 포그: 반투명 안개막 (뒤에서 앞으로), 색은 안개색 그대로
  drawFogCards(r) {
    const st = this.stage;
    if (!st.fogCards || !r.lightMode || r.software) return;
    const f = st.biome.fog;
    for (const c of st.fogCards) {
      mat4.identity(M); mat4.translate(M, 0, c.y, 0);
      r.drawMesh(c.mesh, M, [f[0], f[1], f[2], 1], 0, r.pcGraphics && st.biome.nyc ? c.a*.56 : c.a);
    }
  }
  // 공중에 떠다니는 입자: 먼지(도시·초원) / 모래바람(사막) / 눈송이(항구). 카메라를 따라 순환
  drawDust(r) {
    const P = this.stage.biome.particles;
    if (!P || !r.lightMode || r.software) return;
    const N = P.n, dt = this.frameDt || 1 / 60, snow = P.kind === 'snow', sand = P.kind === 'sand';
    if (!this.dust || this.dustKind !== P) {
      this.dustKind = P; this.dust = []; this.dustBuf = new Float32Array(N * 7);
      for (let i = 0; i < N; i++) this.dust.push({ x: rand(-14, 14), y: rand(0.1, snow ? 7 : sand ? 3 : 5), z: rand(-6, 5.5), v: rand(.5, 1.5) * P.speed, ph: rand(0, 6.3) });
    }
    const b = this.dustBuf, c = P.color;
    this.dust.forEach((d, i) => {
      if (snow) { d.y -= d.v * dt; d.x += (Math.sin(this.time * .7 + d.ph) * .3 + .15) * dt; if (d.y < 0) { d.y = 7; d.x = rand(-14, 14); } }
      else if (sand) { d.x += d.v * dt; d.y += Math.sin(this.time * 2 + d.ph) * .25 * dt; if (d.y < .05) d.y = 2.5; }
      else { d.x += d.v * dt; d.y += Math.sin(this.time * .8 + d.ph) * .08 * dt; }
      const wx = this.camX + ((d.x % 28) + 28) % 28 - 14;
      b.set([wx, d.y + (this.stage.cavern ? this.camY ?? 0 : 0), d.z, P.size * (1 + (i % 3) * .4), c[0], c[1], c[2]], i * 7);
    });
    r.drawInstances(b, N, P.alpha, true);
    if (r.pcGraphics && this.stage.biome.nyc && !this.stage.period) {
      // Each vent is anchored to a recessed street drain. Quantised motion
      // keeps individual puffs square without consuming gameplay randomness.
      const steam=this.nyMist ??= new Float32Array(7*96);
      let count=0;
      for(let x=-10.6;x<this.stage.L+12;x+=10.8) {
        if(Math.abs(x-this.camX)>10 || this.stage.heightAt(x,4.6)<0) continue;
        for(let i=0;i<44;i++) {
          const t=(i*.618+this.time*.61)%1, a=i*13.71+this.time;
          const q=v=>Math.round(v*32)/32;
          const radius=.11+.24*t;
          const k=count++*7;
          steam[k]=x+q(Math.cos(a)*radius+t*t*.38);
          steam[k+1]=q(.04+1.28*t);
          steam[k+2]=4.6+q(radius*Math.sin(a));
          steam[k+3]=q(.05+.20*Math.sin(t*Math.PI));
          steam[k+4]=.88;steam[k+5]=.83;steam[k+6]=.79;
        }
      }
      if(count) r.drawInstances(steam,count,.115,true);
    }
  }

  // ------------------------------------------------ 렌더링
  // 주인공 가슴 높이의 화면 위치(uv, 왼쪽 아래 0,0) → 비네트 중심. 부드럽게 따라가서 화면이 출렁이지 않게
  heroScreenUV() {
    const p = this.player, v = this.vp;
    if (!p) return [0.5, 0.5];
    const x = p.x, y = (p.y || 0) + 1.0, z = p.z;
    const cx = v[0] * x + v[4] * y + v[8] * z + v[12], cy = v[1] * x + v[5] * y + v[9] * z + v[13], cw = v[3] * x + v[7] * y + v[11] * z + v[15];
    const u = Math.min(0.85, Math.max(0.15, cx / cw * 0.5 + 0.5)), w = Math.min(0.85, Math.max(0.15, cy / cw * 0.5 + 0.5));
    const k = Math.min(1, (this.frameDt || 1 / 60) * 6);
    this.vigUV = this.vigUV ? [this.vigUV[0] + (u - this.vigUV[0]) * k, this.vigUV[1] + (w - this.vigUV[1]) * k] : [u, w];
    return this.vigUV;
  }
  // [ps5vis-r] 그래픽 V2 발밑 그림자 자리: 살아 있는 캐릭터(관객 빼고) 중 카메라 가운데에 가까운 12명 — [x, 바닥 y, z, 몸 크기, 공중 높이]
  blobList() {
    if (!this.r.v2Active) return null;
    const out = [];
    for (const a of this.actors) { if (a.dead || a.neutral || a.remove) continue; const gy = a.groundY ?? a.y; out.push([a.x, gy, a.z, a.scale ?? 1, Math.max(0, a.y - gy)]); }
    out.sort((p, q) => Math.abs(p[0] - this.camX) - Math.abs(q[0] - this.camX));
    return out.slice(0, 12);
  }
  // [ps5vis-r] 그래픽 V2 장면 이름 (config.js RENDER.v2.looks — 원경 흐림·젖은 바닥을 장면마다)
  lookKey() {
    const st = this.stage;
    if (st.nightclub) return ncPartAt(st.nightclub.lay, this.camX)?.view ? 'nightclubView' : 'nightclub';   // [dofwide] 바깥 풍경 계단(깨진 큰 창 너머 달밤 뉴욕)만 원경 흐림
    return st.cavern ? 'cavern' : st.rpark ? 'robotpark' : st.factory ? 'factory' : st.tutRoom ? 'tutorial' : st.bike ? (this.bonus?.dofOn ? 'bikeDive' : 'bike') : st.biomeKey;
  }
  render() {
    const r = this.r;
    this.aspect = r.resize();
    const sx = (Math.random() - .5) * this.shakeMag + this.camK[0], sy = (Math.random() - .5) * this.shakeMag + this.camK[1];   // 무작위 흔들림 + 방향 있는 밀림(새 방식)
    this.flushHitSnap();
    const Z = this.camZoom, ly = CAMERA.look[0], lz = this.camLookZ;   // 바라보는 점에서 카메라까지의 거리를 zoom만큼 줄임
    const cy = this.stage.elev ? (this.camY ?? 0) : 0;   // 층 높이 (각도는 그대로, 위아래로만 평행 이동)
    let eye = [this.camX + sx, cy + ly + (CAMERA.eye[0] - ly) / Z + sy, lz + (CAMERA.eye[1] - lz) / Z], look = [this.camX + sx * .5, cy + ly, lz];
    // Lower the city view around the same focal point. Keep the entire combat lane in frame.
    if (r.pcGraphics && this.stage.biome.nyc && !this.bonus && !this.stage.elev && !this.run.lab) {
      eye[1] = cy + 1.7 + 3.85 / Z + sy;
      eye[2] = lz + 17.75 / Z;
      look[1] = cy + 1.7;
    }
    const bv = this.bonus?.view?.(this.frameDt);   // [bikeclimb] 오토바이 '대공동으로'만: 뒤 시점 (사용자 "오토바이를 뒤에서 보는뷰")
    if (bv) { eye = [bv.eye[0], bv.eye[1] + sy, bv.eye[2] + sx]; look = bv.look; }
    mat4.perspective(this.proj, CAMERA.fov * Math.PI / 180, this.aspect, 0.3, this.stage.biome.far ?? 140);   // [bikescene] 먼 구름이 잘리지 않게 바이옴이 더 멀리 볼 수 있음
    mat4.lookAt(this.view, eye, look, [0, 1, 0]);
    mat4.multiply(this.vp, this.proj, this.view);
    const b = this.stage.biome;
    r.begin(this.vp, eye, { sky: b.sky, fog: b.fog, fogNear: (b.fogNear ?? 34) / (this.zoomK ?? 1), fogFar: (b.fogFar ?? 80) / (this.zoomK ?? 1),   /* [tgdzoom] 카메라가 뒤로 빠지면 안개도 그만큼 멀리 */ hfog: b.hfog, light: b.light ?? LIGHT, lights: this.collectLights(), near: 0.3, far: b.far ?? 140, focus: bv?.focus ?? [this.camX, cy, -1.5], blood: b.blood, vigCenter: this.heroScreenUV(), deepY: this.stage.deepY ? this.stage.deepY(cy, this.camX) : Math.min(0, cy), club: this.stage.nightclub?.shaderEnv(this, eye), post: this.stage.nightclub?.post, look: this.lookKey(), wet: this.stage.cavern ? rainAt(this.camX) : 0, blobs: this.blobList() });   // [clublight] 나이트클럽 스포트라이트·바닥 반사·후처리
    { const p = this.player, X = HERO_VIS.xray; r.xray = this.herovis && p && !p.hidden && !this.bonus ? [...X.col, X.alpha] : null; }
    { const S = WEAPON_PICK.see; r.xrayW = S.on && !this.bonus ? [...S.col, S.alpha] : null; }   // [wpsee] 바닥 무기가 시체에 묻히면 크림빛으로 비침   // [herovis] B. 가려지면 금빛으로 비침
    this.stains.flush();
    for (const off of this.periodOffsets()) r.drawMesh(this.stage.terrain, off ? this.offM(off) : IDENT, null, 8, 1, null, true);
    for (const b of this.stage.beltMeshes ?? []) {   // 육포 공장: 컨베이어 줄무늬가 벨트 속도로 흐름 (1m 간격이라 1m마다 제자리)
      const o = ((this.time * b.v) % 1 + 1) % 1;
      mat4.identity(M); mat4.translate(M, o, o * b.slope, 0);
      r.drawMesh(b.mesh, M, null, 0);
    }
    if (this.stage.glow) r.drawMesh(this.stage.glow, IDENT, FACTORY.lamp.glow, 0);   // 육포 공장 작업등 전구 (빛을 받지 않고 빛남)
    this.drawFactoryProps(r);
    drawFactoryFloor(r, this);   // [floor]
    this.drawSlab(r);
    drawFactoryVista(r, this);   // [vista]
    const sm = this.stage.cavern ? 1 | 8 : 8;   // [ps5vis-r] 재질 (그래픽 V2에서만 쓰임): 배경은 어두운 회색 옆면 = 쇠(셔터·철골·배관) · 대공동은 황금 자동도(보물 더미·금맥 — 표면 색으로 골라냄)
    r.mat = sm;
    this.drawBiome(r);
    r.mat = 0;
    if (this.stage.hazardN) r.drawInstances(this.stage.hazard, this.stage.hazardN);
    this.drawFogCards(r);
    r.mat = this.stage.factory ? 2 | 8 : this.stage.rpark ? 2 | 4 : sm;   // [ps5vis-r] 육포 공장 함정(분쇄기·압착기·톱)은 맨 쇠 자동 · 로봇 공장 놀이기구는 칠 광택 + 쇠
    for (const t of this.traps) t.draw(r, this);
    r.mat = 0;
    for (const p of this.props) { r.mat = p.kind === 'barrel' ? 4 : p.kind === 'moto' ? 2 | 4 : 0; p.draw(r, this); }   // [ps5vis-r] 드럼통 = 칠 광택 · 오토바이 = 칠 + 크롬 · 상자·건조대 = 무광
    r.mat = 0;
    for (const it of this.items) { r.mat = it.kind === 'scrap' ? 1 | 16 : it.kind === 'weapon' ? (it.type === 'goldaxe' ? 3 : 2) | 16 : 0; r.hv = it.kind === 'weapon' ? 2 : 0; it.draw(r, this); } r.hv = 0;   // [wpsee] 무기 = 비쳐 보이기 대상 2   // [ps5vis-r] 동전 = 황금 · 무기 = 맨 쇠
    r.mat = 0;
    if (this.bonus) this.bonus.draw(r);                   // 캐딜락 (+ 날아가는 오토바이)
    r.rim = LIGHT.rim;                                    // 캐릭터만 윤곽 빛
    const hfo = this.applyHitShake(true);                 // 맞은 캐릭터 떨림: 그리는 동안만 위치를 옮김 (그림자도 같이), 그린 뒤 되돌림
    try {
      const ncl = this.stage.nightclub;                   // [ncread] 나이트클럽: 캐릭터마다 조명(주인공 편·적·시체·관객)
      for (const a of this.actors) {
        if (ncl) r.act = ncl.actorLight(a, r); r.noShadowDraw = !!(a.neutral && NC_MOB(r));   // [clubopt] 휴대폰: 관객은 그림자 맵에 안 그림
        r.dead = !!a.dead; r.live = !a.dead && !a.neutral; r.mat = a.def?.lz || a.def?.tgd ? 1 | 4 : a.def?.robot || a.scorpMate || (a === this.bot && !a.android) ? 2 | 4 : 0;   // [ps5vis-r] 그래픽 V2: 시체 어둡게 · 살아 있는 캐릭터 윤곽선 · 황금(리자드맨·용)·맨 쇠(로봇·로봇 펄리수) 재질 (그림만)
        r.hv = a === this.player || (a === this.bot && HERO_VIS.xray.bot) ? 1 : 0;   // [herovis] 비쳐 보이기 대상
        a.draw(r);
      }
      r.hv = 0;
      r.dead = r.live = false; r.mat = 0;
      r.noShadowDraw = false;
      r.act = null;
      this.drawCages(r);                                  // 탈출 우리 문 + 갇힌 인간돼지
      r.rim = 0;
      for (const pr of this.projectiles) {
        mat4.identity(M); mat4.translate(M, pr.x, pr.y, pr.z); mat4.rotateZ(M, -pr.spin * sign(pr.vx));
        const key = pr.kind === 'weapon' ? WEAPON_MODEL[pr.weaponType] : pr.kind === 'barrel' || pr.kind === 'moto' || pr.kind === 'bt_corpse' ? pr.kind : pr.kind === 'shuriken' ? 'shuriken' : 'brick';
        r.mat = pr.kind === 'weapon' ? (pr.weaponType === 'goldaxe' ? 3 : 2) | 16 : pr.kind === 'shuriken' ? 2 | 16 : 0;   // [ps5vis-r] 날아가는 무기 = 맨 쇠
        r.drawMesh(getModel(r, key).mesh, M);
      }
      r.mat = 0;
      drawFoeShots(this, r);   // [foes] 날아가는 식칼
      drawNcFoes(this, r);   // [ncfoes] 전류 폭탄
      drawRpFoes(this, r);   // [rpfoes] 기름 웅덩이·리벳·총알·떨어진 머리 눈·꼬리 예고 원
      drawButcherFx(r, this);   // [bossfix] 회전 베기 예고 고리·궤적
      drawQueenFx(r, this);   // [queen] 여왕 철구·사슬 + 바닥 예고
      drawRpBossFx(r, this);   // [rpboss]
      r.mat = 1 | 4; r.live = true; drawTgdFx(r, this); r.mat = 0; r.live = false;   // [tgdragon] 날개 ([ps5vis-r] 황금·윤곽선은 몸과 같이)
      r.dead = true; this.gibs.draw(r); r.dead = false;   // [ps5vis-r] 떨어진 부위 = 시체처럼 한 톤 어둡게
      this.drawDust(r);
      let rn = 0;
      for (const a of this.actors) rn = a.fillRope(this.ropeBuf, rn, 1200);
      rn = fillFoeShots(this, this.ropeBuf, rn, 1200);   // [foes] 갈고리 사슬·조련사 휩쓸기 사슬
      rn = fillShow(this, this.ropeBuf, rn, 1200);   // [foeshow] 해체꾼 머리 위 갈고리 돌리기
      rn = fillBeast(this, this.ropeBuf, rn, 1200);
      rn = fillBfg(this, this.ropeBuf, rn, 1200);   // [ending] 플라즈마탄
      rn = fillTgd(this, this.ropeBuf, rn, 1200);   // [tgdragon] 예고·불길·불덩이·황금 폭포·드럼통·그림자   // [beast] 예고 점선·미사일 고리·탄
      rn = fillLzFoes(this, this.ropeBuf, rn, 1200);   // [lizard] 투창·불침·예고 고리·불바다 불씨
      rn = fillNcFoes(this, this.ropeBuf, rn, 1200);
      rn = fillBombers(this, this.ropeBuf, rn, 1200);   // [bomberfuse][fusewarn] 폭발 예정 둘레 깜빡이는 고리 (폭죽 꼬마·드럼통·오토바이·차)   // [ncfoes] 폭탄 착지 예고 고리·감아 당기는 채찍·조련 대장 사슬·챔피언 가시 갑옷
            r.drawInstances(this.ropeBuf, rn);
      { this.wpBuf ??= new Float32Array(400 * 7); const wn = fillWeaponRings(this, this.wpBuf, 0, 400); r.seeThru = WEAPON_PICK.see.on ? WEAPON_PICK.see.ring : 0; r.drawInstances(this.wpBuf, wn); r.seeThru = 0; }   // [weaponpick] 바닥 무기 고리 · [wpsee] 시체에 가려져도 비쳐 보임
      if (this.herovis) { this.hvBuf ??= new Float32Array(120 * 7); const hn = this.fillHeroRing(this.hvBuf, 0, 120); r.drawInstances(this.hvBuf, hn, 1, true); }   // [herovis] A. 주인공 발밑 흰금 고리 (빛 계산 없이 — 늘 같은 밝기)
      r.drawInstances(this.debris.inst, this.debris.fill());
      this.fireFx.lite = !!r.software; this.fireFx.draw(r);   // [firefx] 연기(반투명) → 불(더하기 혼합)
      this.stage.nightclub?.drawPost(r, this);   // [nightclub] 반투명 빛줄기·레이저·불꽃·오르간 빛살·안개막

      // 발밑 그림자 (라인 깊이를 읽게 해주는 핵심 장치)
      const sb = this.shadowBuf;
      let n = 0;
      const add = (x, z, s, fy = this.floorAt(x, z)) => {
        if (n >= 256 || fy === PIT) return;
        const o = n * 7;
        sb[o] = x; sb[o + 1] = fy - s / 2 + 0.03; sb[o + 2] = z; sb[o + 3] = s; sb[o + 4] = sb[o + 5] = sb[o + 6] = 0;
        n++;
      };
      for (const a of this.actors) if (!a.remove && !a.hidden) add(a.x, a.z, (a.fall > 0.5 ? 1.0 : 0.62) * a.scale * Math.max(0.4, 1 - (a.y - a.floor) / 4), a.floor);
      for (const it of this.items) add(it.x, it.z, 0.3);
      for (const gb of this.gibs.list) if (Math.abs(gb.pos[0] - this.camX) < this.viewHalf + 2) add(gb.pos[0], gb.pos[2], 0.35);
      for (const pr of this.projectiles) add(pr.x, pr.z, 0.25);
      if (this.bonus) this.bonus.shadows(add);
      r.drawInstances(sb, n, 0.16, true);   // 실제 해 그림자가 생겨 발밑 그림자는 옅은 접지 그림자로만
      this.drawHeroRing(r);
      this.drawRageEyes(r);
    } finally { r.act = null; if (hfo) this.applyHitShake(false); }
  }
  // 떨림 오프셋 적용(on) / 되돌림(off). 적용한 캐릭터가 있으면 true
  applyHitShake(on) {
    let any = false;
    for (const a of this.actors) {
      if (on) { const o = a.hitShakeOffset?.() || 0; a.hfApplied = o; if (o) { a.x += o; any = true; } }
      else if (a.hfApplied) { a.x -= a.hfApplied; a.hfApplied = 0; }
    }
    return any;
  }
  // 새 방식: 맞은 순간 자세를 조금 앞당겨 정지 화면에서도 '맞은 자세'가 보이게 (hurt 자세로 확 꺾임)
  flushHitSnap() {
    if (!this.hfSnap.length) return;
    for (const v of this.hfSnap) if (!v.remove && !v.hidden && (v.state === 'hurt' || v.state === 'down')) v.pose(HITFEEL.snap);
    this.hfSnap.length = 0;
  }

  // ------------------------------------------------ 불빛 (광원은 불만)
  // 순간 불빛 추가: 폭발·총구 섬광 등 (life초 동안 사그라듦)
  flashLight(x, y, z, def) { (this.flashes ||= []).push({ x, y, z, r: def.r, k: def.k, t: def.life, life: def.life }); }
  // 이번 프레임에 그릴 불빛 목록 (화면 근처, 가까운 것 우선 최대 8개)
  collectLights() {
    const out = [], F = LIGHT.fire, near = x => Math.abs(x - this.camX) < this.viewHalf + 6;
    if (this.flashes) {
      for (let i = this.flashes.length - 1; i >= 0; i--) {
        const f = this.flashes[i];
        f.t -= this.frameDt || 1 / 60;
        if (f.t <= 0) { this.flashes.splice(i, 1); continue; }
        if (near(f.x)) out.push({ x: f.x, y: f.y, z: f.z, r: f.r, k: f.k * (f.t / f.life), c: F });
      }
    }
    for (const c of this.stage.solids || []) {                     // 불타는 차 (일렁임)
      if (!c.car || !(c.burnT > 0)) continue;
      const cx = c.x + c.len / 2, cz = c.z + c.dep / 2;
      if (near(cx)) out.push({ x: cx, y: 1.6, z: cz, r: LIGHT.car.r, k: LIGHT.car.k * Math.min(1, c.burnT / 2) * (0.85 + 0.15 * Math.sin(this.time * 17 + cx)), c: F });
    }
    for (const a of this.actors) {                                 // 불붙은 캐릭터·화염 스프레이
      if (a.remove || a.hidden) continue;
      if (a.burnT > 0 && near(a.x)) out.push({ x: a.x, y: a.y + 1, z: a.z, r: LIGHT.burn.r, k: LIGHT.burn.k * (0.8 + 0.2 * Math.sin(this.time * 23 + a.x)), c: F });
      if (a.flaming > 0) a.flaming -= this.frameDt || 1 / 60;
      if (a.flaming > 0 && a.weaponTip) { const p = a.weaponTip(1.6); out.push({ x: p[0], y: p[1], z: p[2], r: LIGHT.flame.r, k: LIGHT.flame.k * (0.85 + 0.15 * Math.random()), c: F }); }
    }
    out.sort((p, q) => Math.abs(p.x - this.camX) - Math.abs(q.x - this.camX));
    if (this.stage.lamps) {                                        // 육포 공장 작업등: 고정 불빛, 순간 불빛 다음 남는 자리에 가까운 것부터
      const Lp = FACTORY.lamp, cy = this.camY ?? 0;
      const ls = this.stage.lamps.filter(l => near(l.x) && Math.abs(l.y - cy - 2.4) < 3.5).sort((p, q) => Math.abs(p.x - this.camX) - Math.abs(q.x - this.camX));
      for (const l of ls) out.push({ x: l.x, y: l.y, z: l.z, r: l.r ?? Lp.r, k: (l.k ?? Lp.k) * (l.flick ? 1 - l.flick * (.5 + .5 * Math.sin(this.time * 11 + l.x * 3) * Math.sin(this.time * 6.3 + l.z)) : 1), c: l.c ?? Lp.c });   // [cvmood] 등마다 반경·세기·색·일렁임을 따로 줄 수 있음 (대공동 화톳불·황금빛)
    }
    this.stage.nightclub?.pushLights(out, this);                   // [nightclub] 무빙 라이트 빛 웅덩이·오르간 역광
    const p = this.player, H = LIGHT.hero;                         // 주인공 주변 빛은 항상 포함
    const hk = H.k * (this.stage.biome.heroLight ?? 1);             // 바닥이 밝은 바이옴(모래·눈)은 약하게 → 발밑이 하얗게 날아가지 않게
    if (p && !p.hidden && hk > 0) return [{ x: p.x, y: p.y + H.up, z: p.z + H.front, r: H.r, k: hk, c: H.c, hero: true }, ...out.slice(0, 7)];   // [ncread] hero: 나이트클럽 안개 산란에서 뺌
    return out.slice(0, 8);
  }

  // 배트 풀스윙 잔상: 배트 끝 궤적을 따라 하얀 줄무늬 입자
  batTrail(a) {
    if (!a.weaponTip) return;
    for (const len of [1.0, 0.75, 0.5]) {
      const p = a.weaponTip(len);
      this.debris.spawn(p[0], p[1], p[2], 0, 0, 0, 1, 1, 1, 0.09 * len + 0.03, 0.12, 0);
    }
  }

  // [goldaxe] 황금 대도끼 잔상: 날 끝 궤적을 따라 금빛 알갱이 (채도 높은 금색 — 피 말고 유일하게 허락된 선명한 색)
  goldTrail(a) {
    if (!a.weaponTip) return;
    const T = GOLD_AXE.trail;
    for (const len of T.lens) {
      const p = a.weaponTip(len), k = len / T.lens[0];
      this.debris.spawn(p[0], p[1], p[2], 0, 0, 0, 1, .78 + .12 * k, .28, T.size * k + .03, .16, 0);
    }
  }

  // 광폭화 중 하얀 눈빛 (빨강 대신 흰색으로 — 피범벅이어도 눈에 띄게)
  drawRageEyes(r) {
    const p = this.player;
    if (!p?.berserk || p.hidden || !p.parts.head?.alive) return;
    p.rootMatrix(RAGE_M1); p.partMatrix('head', RAGE_M1, RAGE_M2);
    // 머리 모델(6칸) 기준 눈 위치: 앞면(x) 3.6칸, 높이 3.5칸, 좌우 -1.5 / +2.5칸 (V = 0.09m)
    const V = 0.09, s = p.model.headS ?? 6, E = p.model.eyes;   // 새 모델은 눈 위치를 직접 알려 줌
    const ex = E ? E[0][0] : (s / 2 + 0.6) * V, ey = E ? E[0][1] : 3.5 * V, z1 = E ? E[0][2] : (2.5 - (s + 2) / 2) * V, z2 = E ? E[1][2] : (s - 0.5 - (s + 2) / 2) * V;
    this.eyeBuf ??= new Float32Array(2 * 7); this.eyeGlow ??= new Float32Array(10 * 7);
    const b = this.eyeBuf, gb = this.eyeGlow, fl = 0.85 + Math.sin(this.time * 18) * 0.15, pt = [0, 0, 0];
    let n = 0;
    [z1, z2].forEach((z, i) => {
      mat4.point(pt, RAGE_M2, ex, ey, z);
      b.set([pt[0], pt[1], pt[2], 0.11, 1, 1, 1], i * 7);                                   // 눈 (선명한 흰색)
      gb.set([pt[0], pt[1], pt[2], 0.26 * fl, 1, 1, 1], n++ * 7);                           // 번지는 빛
      for (let k = 1; k <= 4; k++)                                                          // 뒤로 흩날리는 눈빛 꼬리
        gb.set([pt[0] - p.facing * (0.09 * k + 0.03), pt[1] + 0.012 * k, pt[2], 0.09 * (1 - k * 0.17) * fl, 1, 1, 1], n++ * 7);
    });
    r.drawInstances(gb, n, 0.4, true);
    r.drawInstances(b, 2, 1, true);
  }

  // 피범벅이 된 주인공 발밑의 흰 고리 (피와 같은 색이 되어 위치를 놓치지 않게)
  drawHeroRing(r) {
    const p = this.player;
    if (!p || p.hidden || !p.blood) return;
    const v = Object.values(p.blood), avg = v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
    const k = Math.min(1, (avg - BLOOD.ringFrom) / 0.2);
    if (k <= 0) return;
    this.ringBuf ??= new Float32Array(28 * 7);
    const b = this.ringBuf, fy = p.floor ?? this.floorAt(p.x, p.z), R = 0.48 * p.scale, pulse = 1 + Math.sin(this.time * 6) * 0.04;
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2, o = i * 7;
      b[o] = p.x + Math.cos(a) * R * pulse; b[o + 1] = fy + 0.02; b[o + 2] = p.z + Math.sin(a) * R * 0.75 * pulse; b[o + 3] = 0.07;
      b[o + 4] = b[o + 5] = b[o + 6] = 1;
    }
    r.drawInstances(b, 28, 0.45 + 0.4 * k, true);
  }
}

installRp(Game, Enemy, Player);
installShow(Enemy, Game);   // [foeshow] (Game: D 동료 죽음 반응)
installLz(Enemy, Game);
installBeast(Game, Enemy);
installTgd(Game, Enemy);   // [tgdragon] 트리플 골든 드래곤 AI·피해 규칙 (boss_dragon.js)   // [beast] 고철 짐승 AI·자세·연료통·적의 원한 (scrap_beast.js)   // [lizard] 황금 리자드맨 AI·자세 (lizard_foes.js)
installScorpMate(Game);   // [scorpmate] 동료 전갈: 해금·스테이지 이동 때 내리기·무기방 바꾸기 (scorp_mate.js)   // [rpfoes] 로봇 기름 고어·전갈 탑승·하반신 기어가기 (robotpark_foes.js)
