// [alpha3] 알파3 — 성장 확장 (기획 docs/plans/progression.md, 수치 config.js ALPHA3)
//  스위치(ALPHA3_ON)를 켰을 때만 기록·효과가 생김. 끄면 모든 함수가 아무 일도 하지 않음 (예전 게임 그대로)
//  ① 숙련도: 무기 계열마다 처치 경험치 → 레벨 (1회차부터 쌓임, 보너스는 2회차부터 — computeStats가 meta.bestLoop로 정함)
//  ② 무기 달성도: 무기마다 처치·절단·보스 마무리 → 별 1~5 (별마다 내구도 +, 5개 = 위력 +)
//  ③ 도감: 적 종류마다 처치 수·처치 방법
//  ④ 엽기 전리품 기록: game.stat 키 (config.js TROPHIES_A3)
//  ⑤ 진 엔딩 뒤 동료 둘: makeBot2 (두 번째 동료는 첫 동료와 같은 규칙 — 쓰러지면 자가 수리, 보너스 스테이지는 쉼)
//  판 동안의 기록은 run.a3에 모았다가 챕터를 깨거나 쓰러질 때 meta.a3로 합침 (mergeA3 — meta.js mergeRunStats가 부름)
import { ALPHA3_ON, ALPHA3, WEAPONS, ENEMIES, TROPHIES_A3 } from './config.js';
import { makeBot } from './scorp_mate.js';

export const A3 = ALPHA3_ON;
const M = ALPHA3.mastery, S = ALPHA3.stars;
export const FAMS = Object.keys(M.fams);

// 무기 계열: 들고 있는 것으로 정함 (잘린 팔다리·머리·몸 = 부위, 무기 = 공격 방식)
export function famOfWeapon(type) {
  const w = WEAPONS[type];
  if (!w) return 'fist';
  return w.mode === 'cut' ? 'blade' : w.mode === 'saw' || w.mode === 'burn' ? 'saw' : w.mode === 'blast' ? 'gun' : 'blunt';
}
export function famOf(p) { return p.carry?.part ? 'gib' : p.weapon ? famOfWeapon(p.weapon.type) : 'fist'; }

// 경험치 → 레벨 (n → n+1에 xpBase + xpStep·n)
export function mastLevel(xp = 0) {
  let n = 0, need = M.xpBase;
  while (xp >= need) { xp -= need; n++; need = M.xpBase + M.xpStep * n; }
  return { lv: n, cur: xp, need };
}
// 무기 별 수 (기록 w = { kill, sever, boss })
export function starsOf(w) { if (!w) return 0; let n = 0; for (const q of S.req) { if ((w[q.k] || 0) >= q.n) n++; else break; } return n; }

// 저장 기본값 (meta.a3)
export function a3Default() { return { xp: {}, wpn: {}, dex: {}, dexPaid: 0, endLoop: {}, nc: {}, trueEnd: false }; }

// ---------------- 게임 안 기록 (game.js가 부름) ----------------
const on = g => A3 && g.run && !g.run.lab && !g.tut;
const rec = g => (g.run.a3 ||= { xp: {}, wpn: {}, dex: {} });
export function a3Stat(g, k, n = 1) { if (on(g)) g.stat(k, n); }
export function a3Gore(g, key) { if (on(g)) g.stat('g_' + key); }

export function a3Kill(g, v, h = {}) {
  if (!on(g) || v.team === 'neutral' || v.team === 'hero') return;
  const a = rec(g), p = g.player, by = h.attacker;
  g.stat('kills');
  if (!ALPHA3.dex.skip.includes(v.type) && ENEMIES[v.type]) {
    const d = a.dex[v.type] ||= { k: 0, w: [] };
    d.k++;
    const way = h.headless ? 'headless' : h.bisect ? 'bisect' : h.mode === 'blast' ? 'blast' : h.spike ? 'spike' : h.explosion ? 'explosion' : v.burnT > 0 ? 'burn' : h.mode === 'crush' ? 'crush' : h.thrown ? 'thrown' : h.gibPart ? 'gib' : null;
    if (way && !d.w.includes(way)) d.w.push(way);
  }
  if (/pig/i.test(v.type) && by?.team === 'hero') g.stat('pigkill');
  if (by === p) {
    const fam = h.gibPart || h.thrown ? 'gib' : famOf(p);
    a.xp[fam] = (a.xp[fam] || 0) + (v.isBoss ? M.bossXp : 1);
    if (p.weapon && !h.gibPart && !h.thrown && !h.projKind) {
      const w = a.wpn[p.weapon.type] ||= { kill: 0, sever: 0, boss: 0 };
      w.kill++; if (v.isBoss) w.boss++;
    }
    if (h.gibPart) g.stat('gibkill');
    else if (h.thrown) g.stat('bodykill');
    else if (p.carry?.part) { const k = p.carry.part; if (/^(arm|hand)/.test(k)) g.stat('armkill'); else if (/^(leg|shin)/.test(k)) g.stat('legkill'); }
    if (v.isBoss && !p.weapon && !p.carry) g.stat('nowpnBoss');
    if (p.rpRide) g.stat('ridekill');
  } else if (by && (by === g.bot || by === g.bot2)) {
    g.stat('matekill');
    if (by.pearlAndroid) g.stat('pqkill');
    if (by.bfg) g.stat('bfgkill');
  }
}

export function a3Sever(g, v, k, h = {}) {
  if (!on(g) || h.attacker !== g.player) return;
  const p = g.player, a = rec(g);
  if (p.weapon) { const w = a.wpn[p.weapon.type] ||= { kill: 0, sever: 0, boss: 0 }; w.sever++; }
  if (k === 'head' && p.carry?.part === 'head') g.stat('headbash');   // 잘린 머리로 머리를 부숨 → '머리를 쓰세요'
  if (k === 'head' && v.def?.robot) g.stat('robohead');
}

// 매 프레임: 이번 챕터에 무기를 들었는지 (맨주먹 신사) · 두 번째 동료 따라오기
export function a3Tick(g) {
  if (!A3 || !g.run) return;
  if (g.player?.weapon && g.run.a3) g.run.a3.chWpn = true;
  else if (g.player?.weapon) rec(g).chWpn = true;
  const b2 = g.bot2, b = g.bot, p = g.player;
  if (!b2 || !p) return;
  const hide = !!g.bonus || !!b?.hidden || !!g.tut;
  if (hide !== !!b2.hidden) {
    b2.hidden = hide;
    if (!hide) { b2.x = p.x - 2; b2.z = p.z + .5; b2.y = b2.groundY = g.floorAt?.(b2.x, b2.z) ?? p.y; b2.vx = b2.vy = b2.vz = 0; if (b2.state === 'ko') b2.hp = Math.max(b2.hp, 1); }
  }
  // 너무 멀리 떨어지면(층 이동·순간이동) 주인공 뒤로
  if (!hide && b2.state !== 'ko' && Math.abs(b2.x - p.x) > 14) { b2.x = p.x - 2; b2.z = p.z; b2.y = b2.groundY = g.floorAt?.(b2.x, b2.z) ?? p.y; b2.vx = b2.vy = b2.vz = 0; }
}

// 효과 배율
export function a3GoreMul(g) {
  const A = g.stats?.player?.a3;
  if (!A) return 1;
  return A.gore * (A.mastGold?.[famOf(g.player)] ?? 1);
}
export function a3DurMul(g, type) { return g.stats?.player?.a3?.wpnDur?.[type] ?? 1; }
// combat.js buildHit: 주인공 공격 배율 (숙련 공격력 · 무기 별 5개 · 부위 무기 장인)
export function a3HitMul(att, held) {
  const A = att.st8?.a3;
  if (!A) return 1;
  const fam = famOf(att);
  let m = A.mastPow?.[fam] ?? 1;
  if (held && att.weapon) m *= A.wpnPow?.[att.weapon.type] ?? 1;
  if (fam === 'gib') m *= A.gib;
  return m;
}
export function a3SeverMul(att) { return att.st8?.a3?.sever ?? 1; }

// 진 엔딩 뒤 동료 둘: 두 번째 동료 (stats.bot2 — meta.js computeStats)
export function makeBot2(g, stats) {
  if (!A3 || !stats.bot2) return null;
  const b = makeBot(g, stats.bot2);
  b.mate2 = true;
  return b;
}

// ---------------- 영구 기록 (meta.js가 부름) ----------------
export function mergeA3(m, run) {
  if (!A3) return;
  const A = m.a3 ||= a3Default(), r = run.a3;
  if (r) {
    for (const [k, v] of Object.entries(r.xp || {})) A.xp[k] = (A.xp[k] || 0) + v;
    for (const [k, v] of Object.entries(r.wpn || {})) { const w = A.wpn[k] ||= { kill: 0, sever: 0, boss: 0 }; w.kill += v.kill; w.sever += v.sever; w.boss += v.boss; }
    for (const [k, v] of Object.entries(r.dex || {})) { const d = A.dex[k] ||= { k: 0, w: [] }; d.k += v.k; for (const w of v.w) if (!d.w.includes(w)) d.w.push(w); }
    run.a3 = { xp: {}, wpn: {}, dex: {}, chWpn: r.chWpn };
  }
  // 누적에서 계산하는 기록 (전리품 판정용 — 덮어씀)
  const s = m.stats;
  for (const f of FAMS) s['mlv_' + f] = mastLevel(A.xp[f]).lv;
  s.star5 = Object.values(A.wpn).filter(w => starsOf(w) >= 5).length;
  s.dexPct = Math.floor(dexPct(m) * 100);
  s.a3titles = Object.keys(m.trophies || {}).filter(id => id in TID).length;
}
const TID = Object.fromEntries(TROPHIES_A3.map(t => [t.id, 1]));

export function dexList() { return Object.keys(ENEMIES).filter(k => !ALPHA3.dex.skip.includes(k)); }
export function dexPct(m) { const L = dexList(), d = m.a3?.dex || {}; return L.filter(k => d[k]?.k > 0).length / L.length; }
// 도감 완성률 보상: 아직 안 받은 단계의 골드를 지급하고 받은 것 목록을 돌려줌
export function payDex(m) {
  if (!A3) return [];
  const A = m.a3 ||= a3Default(), p = dexPct(m), got = [];
  ALPHA3.dex.rewards.forEach((rw, i) => { if (p >= rw.at && !(A.dexPaid & (1 << i))) { A.dexPaid |= 1 << i; m.scrap += rw.gold; got.push(rw); } });
  return got;
}

// computeStats가 부름: 주인공 쪽 알파3 효과 (꺼져 있으면 null)
export function a3PlayerStats(m, L) {
  if (!A3) return null;
  const A = m.a3 || a3Default(), loopOk = (m.bestLoop || 1) >= M.loop;
  const mastPow = {}, mastGold = {};
  for (const f of FAMS) {
    const lv = mastLevel(A.xp[f]).lv;
    mastPow[f] = loopOk ? 1 + M.pow * Math.min(lv, M.powCap) : 1;
    mastGold[f] = loopOk ? 1 + M.gold * Math.max(0, lv - M.powCap) : 1;
  }
  const wpnDur = {}, wpnPow = {};
  for (const [k, w] of Object.entries(A.wpn)) { const n = starsOf(w); wpnDur[k] = 1 + S.dur * n; wpnPow[k] = n >= 5 ? 1 + S.pow5 : 1; }
  const st = L('g_start');
  return {
    mastPow, mastGold, wpnDur, wpnPow, loopOk,
    gore: 1 + .12 * L('g_gore'), sever: 1 + .1 * L('g_sever'), gib: 1 + .12 * L('g_gib'),
    supply: .15 * L('g_supply'), food: 1 + .1 * L('g_food'),
    start: st >= 3 ? 'axe' : st === 2 ? 'machete' : st === 1 ? 'pipe' : null,
  };
}
