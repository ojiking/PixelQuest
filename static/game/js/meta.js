// 영구 성장(로그라이트 메타) 저장/계산
import { retroPay, payTrophies, funSet } from './trophy_rewards.js';   // [trophy2]
import { PLAYER, BOT, UPGRADES, BASE_UNLOCKS, HEAT, TROPHIES, TROPHY_SLOTS, PEARL_ANDROID, NC_FUND, SCORP_MATE, ALPHA3_ON, ALPHA3, SAVE_KEYS } from './config.js';
import { a3Default, a3PlayerStats, mergeA3, payDex } from './alpha3.js';   // [alpha3]

const KEY = SAVE_KEYS.meta;   // [a3official] 공식 알파3 = pixelquest_meta_v1 · 끈 예전 게임(?a3=0) = pixelquest_meta_old (처음엔 지금 기록을 복사해서 시작)
const DEFAULT = () => ({ scrap: 0, up: {}, runs: 0, wins: 0, bestStage: 0, botClass: 'attack', heat: 0, bestChapter: 0, stats: {}, trophies: {}, equip: [], title: null, seen: [], unlocks: {}, mate: 'pearl', endingSeen: false, endings: {}, ncFund: 0 });   // [ending] endings = 본 엔딩 갈래 { pearl, scorpion } · ncFund = 나이트클럽 발전 기금에 넣은 골드   // [goldaxe] endingSeen = 엔딩을 봄 (markEndingSeen)   // [scorpmate] unlocks.scorpionMate · mate = 'pearl' | 'scorpion'

export function loadMeta() {
  let m;
  try { m = { ...DEFAULT(), ...JSON.parse(localStorage.getItem(KEY) || (!ALPHA3_ON && localStorage.getItem('pixelquest_meta_v1')) || '{}') }; }
  catch { m = DEFAULT(); }
  // 예전 볼트 업그레이드를 새 체계로 옮김
  const mv = { b_hp: 't_hp', b_pow: 'a_pow', b_spin: 'a_spin' };
  for (const [o, n] of Object.entries(mv)) if (m.up[o]) { m.up[n] = Math.max(m.up[n] || 0, m.up[o]); delete m.up[o]; }
  // [scorpup] 예전 BFG 줄 중장갑·꼬리 연장 → 전갈 장갑·꼬리 강화의 엔딩 뒤 단계로 이어 붙임 (엔딩 전 5단계는 다 산 것으로 침 — 덜 산 만큼은 덤)
  if (ALPHA3_ON) for (const [o, n] of [['z_hp', 's_hp'], ['z_tail', 's_pow']]) if (m.up[o]) { m.up[n] = Math.max(m.up[n] || 0, 5) + m.up[o]; delete m.up[o]; }
  // 최대 레벨이 줄어든 업그레이드: 넘친 레벨은 부품으로 돌려줌
  for (const u of UPGRADES) {
    const lv = m.up[u.id] || 0;
    if (lv > u.max) { m.scrap += u.cost.slice(u.max, lv).reduce((a, b) => a + b, 0); m.up[u.id] = u.max; }
  }
  m.heat = Math.min(m.heat || 0, heatMax(m));
  m.stats ||= {}; m.trophies ||= {}; m.equip ||= []; m.seen ||= [];
  if (m.endingSeen && !m.trophies.goldaxe) { m.trophies.goldaxe = true; m.stats.ending ||= 1; }   // [goldtrophy] 예전에 엔딩을 본 저장에도 진열대 황금 대도끼
  m.unlocks ||= {}; if (m.mate !== 'scorpion' && !(ALPHA3_ON && m.mate === 'both')) m.mate = 'pearl';   // [scorpmate]   // [alpha3] 'both' = 동료 둘
  m.endings ||= {}; m.ncFund ||= 0;   // [ending]
  if (ALPHA3_ON) { m.stats.bestCh = Math.max(m.stats.bestCh || 0, m.bestChapter || 0); retroPay(m); }   // [trophy2] 예전 저장: 얻은 전리품 골드 소급 (한 번)
  if (ALPHA3_ON) { m.a3 = { ...a3Default(), ...(m.a3 || {}) }; m.bestLoop = Math.max(1, m.bestLoop || 1); if (m.mate === 'both' && !m.unlocks.dualMate) m.mate = 'pearl'; }   // [alpha3]
  return m;
}

// 판에서 쌓인 기록을 누적하고 새로 얻은 전리품 목록을 돌려줌
export function mergeRunStats(m, run) {
  const s = m.stats;
  for (const [k, v] of Object.entries(run.stat || {})) s[k] = (k.startsWith('boss_') || k === 'clutch' || k === 'bath') ? Math.max(s[k] || 0, 0) + v : (s[k] || 0) + v;
  run.stat = {};
  s.runs = m.runs;
  s.bestCh = Math.max(s.bestCh || 0, m.bestChapter || 0);   // [trophy2] '동네 해결사' (챕터 1 깸)
  mergeA3(m, run);   // [alpha3] 숙련도·무기 달성도·도감 합치기 + 계산 기록
  for (const t of run.seen || []) if (!m.seen.includes(t)) m.seen.push(t);
  const got = [];
  for (const t of TROPHIES) if (!m.trophies[t.id] && t.test(s)) { m.trophies[t.id] = true; got.push(t); }
  if (ALPHA3_ON && got.some(t => t.a3)) { mergeA3(m, run); for (const t of TROPHIES) if (!m.trophies[t.id] && t.test(s)) { m.trophies[t.id] = true; got.push(t); } }   // [alpha3] 칭호 개수 칭호
  if (ALPHA3_ON) payTrophies(m, got);   // [trophy2] 등급 골드 · 모은 개수 이정표
  if (ALPHA3_ON) for (const rw of payDex(m)) got.push({ name: `도감 ${Math.round(rw.at * 100)}% — 골드 +${rw.gold}`, a3: true, dex: true });   // [alpha3] 도감 완성률 보상
  return got;
}

export function toggleEquip(m, id) {
  const i = m.equip.indexOf(id);
  if (i >= 0) m.equip.splice(i, 1);
  else if (m.trophies[id] && m.equip.length < TROPHY_SLOTS) m.equip.push(id);
  saveMeta(m);
}

// 해금 조건 (예: 육포 공장은 챕터 2 클리어 뒤)
export function needMet(meta, u) { return (!u.need || ((meta.bestChapter || 0) >= (u.need.bestChapter ?? 0) && (!u.need.ending || !!meta.endings?.[u.need.ending]) && (!u.need.scorpMate || !!meta.unlocks?.scorpionMate))) && tierMet(meta, u); }   // [ending] need.ending = 그 엔딩을 봐야 함   // [alpha3] need.scorpMate · 단계 잠금
// [alpha3] 단계 잠금: 다음 단계가 속한 묶음의 조건 ('ch5' = 챕터 5 클리어 · 'loop2' = 2회차) — 못 채웠으면 그 묶음 이름을 돌려줌
export function tierLock(meta, u) {
  if (!u.tiers) return null;
  const nx = (meta.up[u.id] || 0) + 1;
  if (nx <= u.base) return null;
  const t = u.tiers.find(t => nx <= t[0]);
  if (!t) return null;
  const ok = t[1] === 'ch5' ? (meta.bestChapter || 0) >= ALPHA3.gateChapter : t[1] === 'loop2' ? (meta.bestLoop || 1) >= 2 : t[1] === 'scorp' ? !!meta.endings?.scorpion : true;   // [scorpup] 'scorp' = 전갈 엔딩
  return ok ? null : t[1];
}
export function tierMet(meta, u) { return !tierLock(meta, u); }
export function needText(meta, u) { const t = tierLock(meta, u); return t ? ALPHA3.tierText[t] : u.need?.text ?? ''; }

export function heatMax(m) { return Math.min(HEAT.max, m.wins || 0); }

// 해금된 콘텐츠 (무기 드롭·지역·최종 보스 후보)
export function unlocked(meta) {
  const u = { weapons: [...BASE_UNLOCKS.weapons], biomes: [...BASE_UNLOCKS.biomes], bosses: [...BASE_UNLOCKS.bosses], factory: !!BASE_UNLOCKS.factory };   // [nounlock] 육포 공장은 처음부터
  for (const up of UPGRADES) {
    if (!up.unlock || !(meta.up[up.id] > 0)) continue;
    if (up.unlock.weapons) u.weapons.push(...up.unlock.weapons);
    if (up.unlock.biome) u.biomes.push(up.unlock.biome);
    if (up.unlock.boss) u.bosses.push(up.unlock.boss);
    if (up.unlock.factory) u.factory = true;   // 챕터 3 = 육포 공장
  }
  if (goldAxeOpen(meta)) u.weapons.push('goldaxe');   // [goldaxe] 엔딩을 본 뒤: 황금 대도끼가 무기 뽑기에 아주 드물게 섞임 (config.js GOLD_AXE)
  return u;
}

// [goldaxe] 황금 대도끼 해금 여부 (엔딩을 봤거나, 무기방 PageUp 키로 켬)
export function goldAxeOpen(meta) { return !!meta?.unlocks?.goldAxe; }
// [goldaxe] ★ 엔딩 훅: 엔딩을 본 순간 부름 (main.js — 챕터 6 트리플 골든 드래곤 처치 뒤 ending.js 컷신). 처음 보면 true (해금 알림을 띄울 때 씀)
// [ending] branch = 'pearl' | 'scorpion' (데려간 동료): 그 갈래의 해금 — 인간형 펄리수 / 전갈 로봇 BFG
export function markEndingSeen(meta, branch) {
  const first = !meta.endingSeen;
  meta.endingSeen = true;
  meta.unlocks = { ...(meta.unlocks || {}), goldAxe: true };
  meta.stats = meta.stats || {}; meta.stats.ending = (meta.stats.ending || 0) + 1; meta.trophies = { ...(meta.trophies || {}), goldaxe: true };   // [goldtrophy] 클리어 특전: 전리품 진열대에 황금 대도끼
  if (branch === 'pearl' || branch === 'scorpion') meta.endings = { ...(meta.endings || {}), [branch]: true };
  saveMeta(meta);
  return first;
}
// [alpha3] 엔딩 기록 (회차별 동료) + 진 엔딩 판정 — main.js finishChapter가 markEndingSeen 앞에 부름
//  진 엔딩 = ALPHA3.trueEnd.loop(2)회차 이상에서, 1회차 엔딩과 다른 동료로 엔딩 + 그 회차 나이트클럽 손님을 아무도 안 죽임 (meta.a3.nc[회차] === 0)
//  동료 둘('both')로 깬 판은 진 엔딩을 이미 본 뒤라 그대로 둠. 처음 보면 true
export function a3Ending(meta, branch, loop) {
  if (!ALPHA3_ON) return false;
  const A = meta.a3 ||= a3Default();
  const first = A.endLoop[1] ?? Object.keys(meta.endings || {}).find(k => k !== branch && meta.endings[k]) ?? null;   // 알파3 전에 본 엔딩도 1회차 기록으로 침
  const isTrue = loop >= ALPHA3.trueEnd.loop && !!first && first !== branch && A.nc[loop] === 0;
  if (loop === 1 || !A.endLoop[1]) A.endLoop[loop] ??= branch;
  else A.endLoop[loop] = branch;
  meta.stats = meta.stats || {};
  if (loop >= 2) meta.stats.loop2end = (meta.stats.loop2end || 0) + 1;
  const newly = isTrue && !A.trueEnd;
  if (isTrue) { A.trueEnd = true; meta.unlocks = { ...(meta.unlocks || {}), dualMate: true }; meta.stats.trueend = (meta.stats.trueend || 0) + 1; }
  saveMeta(meta);
  return { isTrue, newly };
}
// [alpha3] 나이트클럽을 깼을 때: 그 회차 손님 처치 수 기록 (진 엔딩 조건 · '착한 손님')
export function a3NightclubClear(meta, loop, innocents) {
  if (!ALPHA3_ON) return;
  const A = meta.a3 ||= a3Default();
  A.nc[loop] = innocents | 0;
  if (!innocents) { meta.stats.ncclean = (meta.stats.ncclean || 0) + 1; }
}
// [goldaxe] 개발자 시험용: 황금 대도끼 해금만 켬/끔 (엔딩 기록 endingSeen은 그대로)
export function setGoldAxeOpen(meta, on) { meta.unlocks = { ...(meta.unlocks || {}), goldAxe: !!on }; saveMeta(meta); }

export function saveMeta(m) {
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* 저장 불가 환경 */ }
}

export function resetMeta() { const m = DEFAULT(); saveMeta(m); return m; }

export function level(meta, id) { return meta.up[id] || 0; }

export function upgradeCost(meta, u) {
  const lv = level(meta, u.id);
  return lv >= u.max ? null : u.cost[lv];
}

export function buyUpgrade(meta, id) {
  const u = UPGRADES.find(x => x.id === id);
  const cost = upgradeCost(meta, u);
  if (cost == null || meta.scrap < cost || !needMet(meta, u)) return false;
  meta.scrap -= cost;
  meta.up[id] = level(meta, id) + 1;
  saveMeta(meta);
  return true;
}

export function computeStats(meta) {
  const L = id => level(meta, id);
  const cls = 'attack';   // [botmerge] 형태 고르기 없앰 — 바탕은 예전 공격형, 업그레이드는 예전 두 형태 것이 모두 붙음
  const C = BOT.classes[cls];
  // 장착한 전리품 효과
  const fx = new Set((meta.equip || []).filter(id => meta.trophies?.[id]).map(id => TROPHIES.find(t => t.id === id)?.fx).filter(Boolean));
  const mate = mateOf(meta), scorp = mate === 'scorpion', dual = mate === 'both';   // [scorpmate] 동료 전갈: 펄리수 전용 기능(구조 프로토콜·방패형 도발)은 끔   // [alpha3] dual = 동료 둘 (펄리수 + 전갈)
  // 동료 능력치 (scorp = 전갈 쪽) — [alpha3] 동료 둘이면 두 번 만들고 둘 다 공격력 ×ALPHA3.dual.pow
  const botStats = (scorp, dpow = 1) => {
    const b = {
        cls, model: C.model, scale: C.scale,
        maxHp: C.hp + 30 * L('t_hp'),
        power: C.power * (1 + 0.15 * L('a_pow')),
        speedMul: 1 + 0.1 * L('a_speed'),
        speed: C.speed,
        tactics: 1 + L('b_ai'),
        rescue: !scorp && L('b_rescue') > 0,   // [scorpmate]
        spin: L('a_spin') > 0,
        blade: L('a_blade') > 0,
        taunt: !scorp && L('t_taunt') > 0,   // [scorpmate]
        mate: scorp ? 'scorpion' : 'pearl',   // [scorpmate] 판 시작 때 데려갈 동료 (scorp_mate.js makeBot)
        // [ending] 펄리수 엔딩 뒤 = 인간형 펄리수 (pearl_mate.js) · 전갈 엔딩 뒤 = 전갈 BFG (scorp_bfg.js)
        android: !scorp && !!meta.endings?.pearl ? {
          maxHp: PEARL_ANDROID.hp + 25 * L('q_hp'), power: PEARL_ANDROID.power * (1 + .12 * L('q_pow')) * (1 + NC_FUND.pow * ncFundLevel(meta)),
          speedMul: 1 + .08 * L('q_speed'), reach: 1 + .12 * L('q_reach'), dmgTaken: 1 - .1 * L('q_guard'),
          spin: L('q_spin') > 0, shock: L('q_shock') > 0, blade: L('q_blade') > 0, twin: L('q_twin') > 0, regen: L('q_regen'), heel: L('q_heel') > 0, fling: L('q_fling') > 0, neck: L('q_neck') > 0, nova: L('q_nova') > 0,   // [pearlskills]
        } : null,
        bfg: scorp && !!meta.endings?.scorpion ? {
          maxHp: SCORP_MATE.hp + 40 * L('z_hp'), pow: 1 + .15 * L('z_pow'), rate: L('z_rate'), range: L('z_range'), tail: 1 + .15 * L('z_tail'),
          pierce: L('z_pierce') > 0, blast: L('z_blast') > 0, charge: L('z_charge') > 0, dmgTaken: 1 - .1 * L('z_armor'),
        } : null,
        bash: L('t_bash') > 0,
        dmgTaken: 1 - 0.12 * L('t_guard'),
    };
    if (scorp && ALPHA3_ON) {   // [alpha3] 전갈 장갑·꼬리 강화   // [scorpup] 한 줄로 합침 — 엔딩 뒤 단계(장갑 6~·꼬리 6~)는 예전 중장갑·꼬리 연장 값
      const hp = L('s_hp'), pw = L('s_pow');
      b.sHp = 30 * Math.min(5, hp) + 40 * Math.max(0, hp - 5); b.sPow = 1 + .12 * Math.min(5, pw);
      b.sup = { fix: L('s_fix'), poison: L('s_poison') > 0, spin: L('s_spin') > 0, saddle: L('s_saddle'), dash: L('s_dash'), tail: 1 + .15 * Math.max(0, pw - 5) };
      if (b.bfg) { b.bfg.maxHp = SCORP_MATE.hp; b.bfg.tail = b.sup.tail; }   // 체력·꼬리는 위 두 칸이 맡음
    }
    if (dpow !== 1) { b.power *= dpow; b.dualPow = dpow; if (b.android) b.android.power *= dpow; if (b.bfg) b.bfg.pow *= dpow; }
    return b;
  };
  const dp = dual ? ALPHA3.dual.pow : 1;
  return {
    title: meta.title && meta.trophies?.[meta.title] ? TROPHIES.find(t => t.id === meta.title)?.name : null,
    unlocked: unlocked(meta),
    fun: funSet(meta),   // [trophy2] 켜 둔 재미 설정
    heat: meta.heat || 0,
    player: {
      maxHp: PLAYER.hp + 15 * L('p_hp') + (fx.has('hp15') ? 15 : 0), power: 1 + 0.08 * L('p_pow'),
      speedMul: 1 + 0.05 * L('p_speed'), regen: 0.1 * L('p_regen'), scrapMul: 1 + 0.1 * L('p_scrap') + NC_FUND.scrap * ncFundLevel(meta),   // [ending] 나이트클럽 발전 기금 단계마다 골드 +
      wpow: 1 + 0.1 * L('p_wpow'), wspd: 1 + 0.06 * L('p_wspd'), durMul: 1 + 0.15 * L('p_dur'), throwMul: 1 + 0.2 * L('p_throw'),
      flykick: L('p_flykick') > 0, djump: L('p_djump') > 0, stomp: L('p_stomp') > 0, otg: L('p_otg') > 0,
      combo4: L('p_combo') > 0, dashLv: L('p_dash'), backMul: 1.5 + 0.25 * L('p_back'), fx,
      a3: a3PlayerStats(meta, L),   // [alpha3] 숙련도·무기 별·고어 장인·보급 (꺼져 있으면 null)
    },
    bot: botStats(scorp, dp),
    bot2: dual ? { ...botStats(true, dp), rescue: false, taunt: false, mate: 'scorpion' } : null,   // [alpha3] 둘째 동료 = 전갈 (구조·도발은 첫 동료만)
  };
}

export function botLevel(meta) {
  return 1 + UPGRADES.filter(u => u.group === '펄리수').reduce((s, u) => s + (meta.up[u.id] || 0), 0);
}

// [ending] 나이트클럽 발전 기금: 지금 단계(0 = 아직 없음)·다음 문턱
export function ncFundLevel(meta) { const f = meta.ncFund || 0; return NC_FUND.levels.filter(l => f >= l.at).length; }
export function investFund(meta, amt = NC_FUND.step) {   // amt골드를 넣음 (step 단위로 내림, 가진 만큼까지, 마지막 단계를 넘겨 넣지 않음 · 펄리수 엔딩을 봐야 함). 넣었으면 true
  const room = Math.max(0, NC_FUND.levels.at(-1).at - (meta.ncFund || 0));   // [fundcosmos]
  amt = Math.floor(Math.min(amt, meta.scrap, room) / NC_FUND.step) * NC_FUND.step;
  if (!meta.endings?.pearl || amt <= 0) return false;
  meta.scrap -= amt; meta.ncFund = (meta.ncFund || 0) + amt; saveMeta(meta); return true;
}

// [scorpmate] 동료 선택: 전갈은 해금(빈 전갈에 처음 올라탐)된 뒤에만
export function mateOf(meta) { return ALPHA3_ON && meta.mate === 'both' && meta.unlocks?.dualMate ? 'both' : meta.mate === 'scorpion' && meta.unlocks?.scorpionMate ? 'scorpion' : 'pearl'; }   // [alpha3] 'both' = 진 엔딩 뒤 동료 둘 (첫 동료 = 펄리수, 둘째 = 전갈)
export function unlockScorpMate(meta) {   // 새로 해금했으면 true
  meta.unlocks ||= {};
  if (meta.unlocks.scorpionMate) return false;
  meta.unlocks.scorpionMate = true; saveMeta(meta); return true;
}
