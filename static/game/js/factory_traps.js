// 육포 공장 함정 (2026-12-02 사용자: '모든 화면에 함정 기믹이 최소 하나는 있어야 한다, 조금 더 어렵게')
// 수치는 config.js FACTORY_TRAPS. 도축 라인(HookLine)·역회전 컨베이어(BeltReverser)처럼 stage.traps에 들어가 매 프레임 update·draw
//  분쇄기 해치(grinder) — 바닥 철문이 주기적으로 열려(경광등·덜컹 예고) 그 아래 톱니 드럼이 돎. 열린 동안 위에 선 적은 빨려 들어가 다짐육,
//                         주인공·펄리수는 크게 다치며 튕겨 나옴 (뛰어서 넘어가면 안전)
//  고기 압착기(press)     — 머리 위 레일(길을 가로지름, z 방향)에 매달린 쇳덩이가 정거장(앞·가운데·뒤) 하나를 골라 그림자(점점 짙어짐)·김·쇳소리로
//                         예고한 뒤 내리찍음. 깔린 적은 짓이겨지고 주인공은 크게 다쳐 쓰러짐. 다른 정거장은 안전
//  바닥 원형 톱(saw)      — 바닥 홈(x 방향)을 따라 불꽃(예고) → 톱날이 솟아 한쪽 끝에서 다른 끝까지 달려가고 가라앉음, 다음엔 반대 방향.
//                         다리를 베어 냄 (뛰거나 홈 라인을 벗어나면 안전)
// 적도 다침 → 주인공이 적을 유인해 쓸 수 있음. 함정으로 죽인 적은 고어 보너스(작은 노란 글씨, GORE_BONUS mince·press·saw)
// 배치: planFactoryTraps(lay) — 파트 데이터(FACTORY_PARTS[*].traps) + 자동 채우기(화면 폭 창마다 위험 요소가 하나 이상 있게, 구덩이·우리·건조대·레일과 안 겹치게)
// 무기방: 층 시험장(F)에 셋 다 있음, U 키 = 주인공 앞에 함정 세우기 순환 (labSpawnTrap)
import { FACTORY_TRAPS as T, FACTORY_PARTS, FACTORY_CAGE, LANE } from './config.js';
import { mat4, sign, rand } from './math.js';
import { applyHit } from './combat.js';
import { MeshBuilder, VoxGrid, meshGrid, hash3 } from './voxel.js';
import { grid, box, cyl, emitGrid } from './env.js';
import { rng } from './factory.js';

const M = mat4.create();
const log = (g, k) => { g.trapLog ??= {}; g.trapLog[k] = (g.trapLog[k] || 0) + 1; };   // 테스트·확인용 횟수 (tools/tests/factory_traps.js)
const onScreen = (g, x, pad = 3) => Math.abs(x - g.camX) < g.viewHalf + pad;
const C = T.color;

// ================================================================ 모델 (복셀 0.1 m, 렌더러마다 한 번 만듦)
const meshCache = new WeakMap();
function mesh(r, key) {
  let m = meshCache.get(r);
  if (!m) { m = new Map(); meshCache.set(r, m); }
  if (!m.has(key)) m.set(key, BUILD[key](r));
  return m.get(key);
}
// w·h·d(m) 그리드를 칠해서 메시로. o = 로컬 원점이 그리드 안에서 놓일 자리(m)
function vox(r, w, h, d, o, fill, s = .1, opt = {}) {
  const g = grid(w / s, h / s, d / s);
  fill(g, s);
  const mb = new MeshBuilder();
  emitGrid(mb, g, s, -o[0], -o[1], -o[2], { jitter: .1, cull: false, ...opt });
  return mb.build(r);
}
const stripe = (x, z) => ((x + z) >> 1) & 1 ? C.haz : C.hazDark;   // 경고 줄무늬 (바랜 노랑·검정)
const rust = (x, y, z) => ((x * 7 + y * 13 + z * 5) % 11 < 3 ? C.rust : C.steel);
const BUILD = {
  // ---- 분쇄기 해치: 테두리(경고 줄무늬) + 시꺼먼 구멍 + 문짝 2장 + 톱니 드럼 + 경광등
  grFrame: r => { const G = T.grinder, W = G.w + .3, D = G.d + .3; return vox(r, W, .1, D, [W / 2, 0, D / 2], (g) => {
    box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, (x, y, z) => (x < 2 || x > g.w - 3 || z < 2 || z > g.d - 3) ? stripe(x, z) : -2);
  }); },
  grHole: r => { const G = T.grinder; return vox(r, G.w, .1, G.d, [G.w / 2, .1, G.d / 2], (g) => box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, (x, y, z) => ((x * 3 + z * 5) % 13 === 0 ? C.blood : C.pit))); },
  grDoor: r => { const G = T.grinder, W = G.w / 2; return vox(r, W, .1, G.d, [0, 0, G.d / 2], (g) => {   // 경첩이 x=0 (오른쪽으로 뻗음)
    box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, (x, y, z) => (z % 4 === 0 ? C.seam : (x + z * 3) % 9 === 0 ? C.rust : C.steel));
    box(g, 0, 0, 0, 0, 0, g.d - 1, C.bolt);
    for (let z = 2; z < g.d - 1; z += 5) box(g, g.w - 2, 0, z, g.w - 1, 0, z, C.blood);   // 문틈에 낀 핏물
  }); },
  grDrum: r => { const G = T.grinder; return vox(r, G.w - .2, .7, .7, [(G.w - .2) / 2, .35, .35], (g) => {   // x축 드럼 (회전축 = 원점)
    cyl(g, 'x', 3.5, 3.5, 2.6, 0, g.w - 1, (x, y, z) => (Math.atan2(y - 3.5, z - 3.5) * 2.5 + 20 | 0) % 2 ? C.blade : C.bladeDark);
    for (let x = 0; x < g.w; x += 2) for (let a = 0; a < 8; a++) {   // 톱니
      const an = a / 8 * Math.PI * 2 + x * .4, y = Math.round(3.5 + Math.sin(an) * 3.2 - .5), z = Math.round(3.5 + Math.cos(an) * 3.2 - .5);
      g.set(x, y, z, (a + x) % 3 ? C.edge : C.blood);
    }
  }); },
  lampPost: r => vox(r, .2, .9, .2, [.1, 0, .1], (g) => { box(g, 0, 0, 0, 1, 6, 1, C.frame); box(g, 0, 7, 0, 1, 7, 1, C.shade); }),
  lampBulb: r => vox(r, .2, .2, .2, [.1, 0, .1], (g) => box(g, 0, 0, 0, 1, 1, 1, 0xffffff)),
  // ---- 고기 압착기: 머리 위 레일(z 방향) + 실린더 + 쇳덩이 머리(바닥에 이빨·핏자국) + 그림자 판
  prRail: r => { const L = LANE.zMax - LANE.zMin + 1.6; return vox(r, .5, .4, L, [.25, 0, .8 - LANE.zMin], (g) => {
    box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (x, y, z) => (y === 1 || y === 2) && x > 0 && x < g.w - 1 ? -2 : rust(x, y, z));   // I형 철골
    for (let z = 2; z < g.d; z += 12) box(g, 1, 3, z, 3, 3, z + 1, C.bolt);
  }, .1); },
  prHang: r => vox(r, .1, 4, .1, [.05, 0, .05], (g) => { for (let y = 0; y < g.h; y++) g.set(0, y, 0, y % 2 ? C.chain : C.chainDark); }),   // 레일을 위에 매단 사슬
  prRod: r => vox(r, .3, 1, .3, [.15, 0, .15], (g) => { box(g, 0, 0, 0, 2, 9, 2, (x, y, z) => x === 1 && z === 1 ? C.edge : C.blade); }),   // 피스톤 (높이 1 m → 세로로 늘려 그림)
  prCar: r => vox(r, .8, .5, .8, [.4, 0, .4], (g) => { box(g, 0, 0, 0, 7, 4, 7, rust); box(g, 1, 4, 1, 6, 4, 6, C.frame); }),   // 레일 위 수레
  prHead: r => { const P = T.press; return vox(r, P.w, P.h, P.d, [P.w / 2, 0, P.d / 2], (g) => {
    box(g, 0, 2, 0, g.w - 1, g.h - 1, g.d - 1, (x, y, z) => y === g.h - 1 ? C.frame : (y === 2 || y === 3) ? C.bladeDark : rust(x, y, z));
    for (let x = 1; x < g.w - 1; x += 2) for (let z = 1; z < g.d - 1; z += 2) { g.set(x, 1, z, (x + z) % 3 ? C.bladeDark : C.blood); g.set(x, 0, z, (x * z) % 4 ? C.blood : C.edge); }   // 바닥 이빨 (피 묻음)
    for (let x = 0; x < g.w; x += 4) box(g, x, 4, g.d - 1, x + 1, g.h - 2, g.d - 1, stripe(x, 0));   // 앞면 경고 줄무늬
    for (let x = 0; x < g.w; x++) for (let y = 2; y < 5; y++) if ((x * 5 + y) % 7 === 0) g.set(x, y, g.d - 1, C.blood);   // 흘러내린 피
  }); },
  prShadow: r => { const P = T.press; return vox(r, P.w, .02, P.d, [P.w / 2, 0, P.d / 2], (g) => box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, 0x000000), .1, { jitter: 0 }); },
  prMark: r => { const P = T.press, W = P.w + .2, D = P.d + .2; return vox(r, W, .1, D, [W / 2, 0, D / 2], (g) => {   // 바닥 테두리(찍히는 자리 표시)
    box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, (x, y, z) => (x === 0 || x === g.w - 1 || z === 0 || z === g.d - 1) && ((x + z) >> 1) % 2 ? 0xffffff : -2);
  }); },
  // ---- 바닥 원형 톱: 홈(x 방향, 경고 줄무늬 테두리) + 톱날 원판(x-y 평면 — 옆 카메라에서 동그랗게 보임)
  sawSlot: r => { const S = T.saw, L = S.len + 1.2; return vox(r, L, .1, .5, [L / 2, 0, .25], (g) => {
    box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, (x, y, z) => (z === 0 || z === g.d - 1 || x === 0 || x === g.w - 1) ? stripe(x, z * 2) : (x % 6 === 0 ? C.seam : C.pit));
  }); },
  sawBlade: r => { const S = T.saw, R = S.r, n = Math.round(R / .05) * 2 + 2; return vox(r, n * .05, n * .05, .1, [n * .025, n * .025, .05], (g) => {
    const c = n / 2;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      const dx = x + .5 - c, dy = y + .5 - c, d = Math.hypot(dx, dy), an = Math.atan2(dy, dx);
      if (d > c) continue;
      const tooth = d > c - 1.6 && ((an * 16 / Math.PI + 32) % 2) < 1;
      if (d > c - 1.6 && !tooth) continue;
      const col = d < 1.6 ? C.bolt : d < 2.6 ? C.bladeDark : tooth ? ((x * y) % 3 ? C.edge : C.blood) : (Math.abs(Math.sin(an * 3)) > .9 && d > c * .5 ? C.blood : d % 3 < 1 ? C.bladeDark : C.blade);
      g.set(x, y, 0, col); g.set(x, y, 1, d < 2.6 ? C.bolt : col);
    }
  }, .05); },
};

// ================================================================ 공통: 함정 피해
// 맞힐 수 있는 몸 (숨음·잡혀 들림·꼬챙이·KO 제외)
const canHit = a => !a.dead && !a.remove && !a.hidden && !a.grabbedBy && !a.impaled && a.state !== 'ko';
// 함정이 a를 침 — 적이 이걸로 죽으면 고어 보너스(작은 노란 글씨 + 골드)
function trapHit(g, trap, a, h, gore) {
  const was = a.dead, ok = applyHit(g, a, { attacker: null, ...h });
  if (ok && a.team === 'enemy' && !was && a.dead) { g.goreBonus(a, gore); log(g, trap.kind + 'Kill'); }
  if (ok) log(g, trap.kind + (a.team === 'hero' ? 'HitHero' : 'HitEnemy'));
  return ok;
}
// 함정 자리의 시체·떨어진 조각을 붉게 갈아 버림 (game.spikeShredAt과 같지만 층 높이를 셈)
function shredAt(g, inside, y0, top) {
  let n = 0;
  for (const a of g.actors) if (a.dead && !a.remove && a.destructible && a.team !== 'hero' && !a.impaled && inside(a.x, a.z) && a.y - y0 < top) { a.spikeShred(true); n++; }
  const L = g.gibs.list, M0 = mat4.create(), S = T.shred;
  for (let i = L.length - 1; i >= 0; i--) {
    const gb = L[i];
    if (gb.thrown || gb.mince || !inside(gb.pos[0], gb.pos[2]) || gb.pos[1] - y0 > top) continue;   // 이미 다짐육·고기 판인 조각은 그대로 (컨베이어로 흘러감)
    n++;
    for (const m of gb.members) g.debris.burst(m.voxels, g.gibs.matrix(gb, m, M0), { frac: S.frac, size: S.size, impulse: [0, S.up, 0], spread: 2.2, bloodFrac: S.blood });
    g.bleed(gb.pos[0], gb.pos[1] + .2, gb.pos[2], Math.random() < .5 ? 1 : -1, 14);
    L.splice(i, 1);
  }
  return n;
}
// ---- 다짐육·눌린 고기 판: 압착기(컨베이어 위)가 찍어 낸 고기 조각 — 보통 떨어진 조각(gibs.js)처럼 바닥에 멈춰 컨베이어에 실려 가고 끝에서 떨어짐
//  kind 'patty' = 눌린 고기 판(이빨 자국 격자), 'mince' = 다짐육 덩어리. 줍기·던지기도 보통 조각과 같음 (이름 '조각')
const MEAT = [0x8a2a24, 0xa03a30, 0x7a201c, 0xb4524a], FAT = 0xc8a08c, DRIED = 0x4a1012;
function meatModel(r, kind, v) {
  const key = kind + v;
  let m = meshCache.get(r); if (!m) { m = new Map(); meshCache.set(r, m); }
  if (m.has(key)) return m.get(key);
  let g, o;
  if (kind === 'patty') {   // 0.6 × 0.12 × 0.45 m 판, 윗면에 압착기 이빨 자국(어두운 점 격자), 비계 줄
    g = new VoxGrid(12, 3, 9); o = [6, 0, 4.5];
    for (let x = 0; x < 12; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 9; z++) {
      if ((x === 0 || x === 11) && (z === 0 || z === 8)) continue;   // 모서리 둥글게
      let c = MEAT[Math.floor(hash3(x + v * 13, y, z) * 4)];
      if ((x + z * 2 + v) % 7 === 0) c = FAT;
      if (y === 2 && x % 3 === 1 && z % 3 === 1) c = DRIED;
      g.set(x, y, z, c);
    }
  } else {                  // 0.25 m 안팎 울퉁불퉁한 덩어리
    g = new VoxGrid(6, 4, 6); o = [3, 0, 3];
    for (let x = 0; x < 6; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 6; z++) {
      const d = Math.hypot(x - 2.5, (y - 1) * 1.4, z - 2.5) + hash3(x + v * 7, y, z) * 1.6;
      if (d > 3.2) continue;
      g.set(x, y, z, hash3(x, y + v, z) < .18 ? FAT : hash3(x, y, z + v) < .15 ? DRIED : MEAT[Math.floor(hash3(x + v, y, z) * 4)]);
    }
  }
  const out = meshGrid(r, g, .05, o);
  m.set(key, out);
  return out;
}
const MM = mat4.create();
export function spawnMeat(g, x, y, z, kind, n = 1) {
  for (let i = 0; i < n; i++) {
    const md = meatModel(g.r, kind, Math.floor(Math.random() * 3));
    mat4.identity(MM); mat4.translate(MM, x + rand(-.5, .5), y + .15, z + rand(-.4, .4));
    g.gibs.spawnGroup([{ mesh: md.mesh, voxels: md.voxels, M: MM }], [rand(-1.2, 1.2), rand(1.5, 3.5), rand(-.6, .6)], 'mince', kind === 'patty' ? .15 : .6);
    const gb = g.gibs.list[g.gibs.list.length - 1]; if (gb) { gb.mince = kind; if (kind === 'patty') { gb.wx = gb.wz = 0; } }
  }
  log(g, kind);
}
// 경고 시작 정보 글씨 (작게, 화면 근처일 때만, 함정마다 몇 초에 한 번)
function warnText(g, trap, x, y, z, text) {
  if (!onScreen(g, x, 0) || g.time - (trap.textT ?? -99) < T.textEvery) return;
  trap.textT = g.time;
  g.texts.add(x, y, z, text, 'back');
}

// ================================================================ 분쇄기 해치
// 닫힘(closed) → 예고(warn: 경광등 깜빡·문짝 덜컹·쇳소리) → 열림(open: 문짝이 위로 젖혀지고 드럼이 돎, 위에 선 몸을 갈아 버림) → 닫힘
export class GrinderHatch {
  constructor(o) { this.kind = 'grinder'; this.x = o.x; this.z = o.z; this.y = o.y ?? 0; this.t = o.t ?? rand(0, T.grinder.closed); this.open = 0; this.spin = 0; this.flash = 0; this.rattle = 0; }
  get cycle() { const G = T.grinder; return G.closed + G.warn + G.open; }
  get phase() { const G = T.grinder; return this.t < G.closed ? 'closed' : this.t < G.closed + G.warn ? 'warn' : 'open'; }
  inside(x, z, pad = 0) { const G = T.grinder; return Math.abs(x - this.x) < G.w / 2 + pad && Math.abs(z - this.z) < G.d / 2 + pad; }
  update(dt, g) {
    const G = T.grinder, ph0 = this.phase;
    this.t = (this.t + dt) % this.cycle;
    const ph = this.phase, vis = onScreen(g, this.x);
    const want = ph === 'open' ? 1 : 0;
    this.open += (want - this.open) * Math.min(1, dt * (want ? 14 : 7));
    this.spin += dt * (ph === 'open' ? G.spin : ph === 'warn' ? G.spin * .4 : 0);
    this.flash = ph === 'warn' ? (Math.sin(g.time * 18) > 0 ? 1 : .25) : ph === 'open' ? .7 : 0;
    this.rattle = ph === 'warn' ? (Math.random() - .5) * .12 : 0;
    if (ph0 !== ph && vis) {
      if (ph === 'warn') { g.sfx?.('alarm'); g.sfx?.('engine'); log(g, 'grinderWarn'); warnText(g, this, this.x, this.y + 1.2, this.z, '분쇄기'); }
      if (ph === 'open') { g.sfx?.('crush'); g.shake(.06); log(g, 'grinderOpen'); }
      if (ph === 'closed') g.sfx?.('clang');
    }
    if (ph === 'warn' && vis && Math.random() < dt * 14) g.debris.sparks(this.x + rand(-G.w / 2, G.w / 2), this.y + .05, this.z + rand(-G.d / 2, G.d / 2), 0xfff0b0, 2, 2);
    if (ph !== 'open' || this.open < .6) return;
    if (vis && Math.random() < dt * 10) g.debris.puff(this.x + rand(-.6, .6), this.y + .1, this.z + rand(-.5, .5), [0x6a0c12, 0x8a1418, 0x4a0a0c], 2, 2.5, .1, .5, 1);   // 튀는 고기 가루
    shredAt(g, (x, z) => this.inside(x, z), this.y, .6);
    for (const a of g.actors) {
      if (!canHit(a) || a.y - this.y > G.hitY || !this.inside(a.x, a.z, -.05)) continue;
      const hero = a.team === 'hero', big = a.isBoss;
      const dir = sign(a.x - this.x) || (Math.random() < .5 ? 1 : -1);
      if (hero || big) {   // 주인공·펄리수·보스: 크게 다치며 튕겨 나옴
        if (trapHit(g, this, a, { dmg: hero ? G.dmg : G.bossDmg, knock: G.knock, dir, zone: 'low', knockdown: true, launch: G.launch, sever: .3, mode: 'saw', hitstop: .08, shake: .25 }, 'mince')) {
          g.bleed(a.x, a.y + .4, a.z, dir, 26); g.sfx?.('crush');
        }
      } else {             // 적: 빨려 들어가 다짐육 (붉게 산산조각 + 팔다리가 위로 튐)
        a.latchOn = null;
        if (trapHit(g, this, a, { dmg: Math.max(1, Math.ceil(a.hp)), knock: 1, dir, zone: 'low', sever: 0, spike: this, mode: 'crush', hitstop: .05, shake: .2 }, 'mince')) {
          g.bleed(this.x, this.y + .3, this.z, dir, 40); g.sfx?.('splat');
        }
      }
    }
  }
  draw(r, g) {
    if (!onScreen(g, this.x, 4)) return;
    const G = T.grinder, y = this.y;
    mat4.identity(M); mat4.translate(M, this.x, y + .004, this.z); r.drawMesh(mesh(r, 'grFrame'), M);
    if (this.open > .02 || this.phase === 'warn') {
      mat4.identity(M); mat4.translate(M, this.x, y + .012, this.z); r.drawMesh(mesh(r, 'grHole'), M);
      for (const dz of [-.42, .42]) {   // 톱니 드럼 둘이 서로 안쪽으로 돎 (윗부분만 바닥 위로 보임)
        mat4.identity(M); mat4.translate(M, this.x, y - .17, this.z + dz); mat4.rotateX(M, this.spin * (dz < 0 ? 1 : -1)); r.drawMesh(mesh(r, 'grDrum'), M);
      }
    }
    const ang = this.open * G.doorAng;
    for (const s of [-1, 1]) {   // 문짝: 바깥 경첩을 축으로 위로 젖혀짐 (예고 땐 덜컹)
      mat4.identity(M); mat4.translate(M, this.x + s * G.w / 2, y + .03 + Math.abs(this.rattle) * .3, this.z);
      mat4.rotateZ(M, (s < 0 ? 1 : -1) * (ang + this.rattle * .5));
      if (s > 0) mat4.scale(M, -1, 1, 1);
      r.drawMesh(mesh(r, 'grDoor'), M);
    }
    // 경광등 (해치 뒤 왼쪽 모서리)
    const lx = this.x - G.w / 2 - .25, lz = this.z - G.d / 2 - .15;
    mat4.identity(M); mat4.translate(M, lx, y, lz); r.drawMesh(mesh(r, 'lampPost'), M);
    mat4.identity(M); mat4.translate(M, lx, y + .72, lz);
    const f = this.flash; r.drawMesh(mesh(r, 'lampBulb'), M, f ? [C.beacon[0] * f, C.beacon[1] * f, C.beacon[2] * f, 1] : [.25, .12, .05, 1]);
  }
}

// ================================================================ 고기 압착기
// 이동(move: 수레가 다음 정거장으로) → 겨눔(aim: 그림자가 짙어지고 쇳덩이가 부들부들, 김이 샘) → 내리찍음(slam) → 눌러 있음(hold) → 올라감(rise)
export class MeatPress {
  constructor(o) {
    const P = T.press;
    this.kind = 'press'; this.x = o.x; this.y = o.y ?? 0; this.stops = o.stops ?? P.stops; this.si = o.si ?? 0; this.z = this.stops[this.si];
    this.cz = this.z; this.t = o.t ?? rand(0, 1.5); this.drop = 0; this.hit = new Set(); this.flash = 0;
    this.belt = !!o.belt;   // 컨베이어 위 압착기: 찍힌 것은 다짐육이 되어 컨베이어로 흘러가고, 빈 판이면 눌린 고기 판이 나옴
  }
  get cycle() { const P = T.press; return P.move + P.aim + P.slam + P.hold + P.rise; }
  get phase() {
    const P = T.press, t = this.t;
    return t < P.move ? 'move' : t < P.move + P.aim ? 'aim' : t < P.move + P.aim + P.slam ? 'slam' : t < P.move + P.aim + P.slam + P.hold ? 'hold' : 'rise';
  }
  inside(x, z, pad = 0) { const P = T.press; return Math.abs(x - this.x) < P.w / 2 + pad && Math.abs(z - this.cz) < P.d / 2 + pad; }
  update(dt, g) {
    const P = T.press, ph0 = this.phase;
    this.t += dt;
    if (this.t >= this.cycle) { this.t -= this.cycle; this.from = this.cz; this.si = (this.si + 1) % this.stops.length; this.z = this.stops[this.si]; this.landed = false; this.hit.clear(); }
    const ph = this.phase, vis = onScreen(g, this.x), t = this.t;
    if (ph === 'move') { const u = Math.min(1, t / P.move), e = u * u * (3 - 2 * u); this.cz = (this.from ?? this.z) + (this.z - (this.from ?? this.z)) * e; }
    else this.cz = this.z;
    const t2 = t - P.move - P.aim;   // 내리찍기 시작부터
    this.drop = ph === 'slam' ? Math.min(1, t2 / P.slam) ** 2 : ph === 'hold' ? 1 : ph === 'rise' ? 1 - (t2 - P.slam - P.hold) / P.rise : 0;
    this.aimK = ph === 'aim' ? (t - P.move) / P.aim : ph === 'slam' ? 1 : 0;
    this.flash = ph === 'aim' ? (Math.sin(g.time * (10 + this.aimK * 14)) > 0 ? 1 : .3) : 0;
    if (ph0 !== ph && vis) {
      if (ph === 'aim') { g.sfx?.('flame'); g.sfx?.('clang'); log(g, 'pressWarn'); warnText(g, this, this.x, this.y + 1.6, this.cz, '압착기'); }
      if (ph === 'move') g.sfx?.('engine');
    }
    if (ph === 'aim' && vis && Math.random() < dt * 16) {   // 김이 샘 (머리 옆에서 하얀 김)
      const hy = this.y + P.upY;
      g.debris.puff(this.x + (Math.random() < .5 ? -1 : 1) * P.w / 2, hy + rand(.2, .6), this.cz + rand(-.6, .6), [0xe8e4dc, 0xcfcac0], 1, 1.4, .12, .5, -0.9);
    }
    const landing = !this.landed && (ph === 'hold' || ph === 'rise');   // 바닥에 닿는 순간 (느린 프레임에 slam을 건너뛰어도 한 번은 맞게)
    if (landing) this.landed = true;
    if ((ph === 'slam' && this.drop > .7) || landing) {
      if (landing) {   // 바닥에 닿음: 쾅 + 피·먼지 + 화면 흔들림
        if (vis) { g.sfx?.('crush'); g.sfx?.('heavy'); g.shake(.3); }
        g.debris.puff(this.x, this.y + .1, this.cz, [0xbdb6a6, 0x9c958a, 0x6a0c12], 18, 3.2, .14, .5, -0.2);
        this.minced = shredAt(g, (x, z) => this.inside(x, z), this.y, 2.2);   // 깔린 시체·조각
        log(g, 'pressSlam');
      }
      for (const a of g.actors) {
        if (!canHit(a) || this.hit.has(a) || a.y - this.y > P.hitTop || !this.inside(a.x, a.z, .1)) continue;
        this.hit.add(a);
        const hero = a.team === 'hero', dir = sign(a.x - this.x) || 1;
        a.latchOn = hero ? a.latchOn : null;
        if (trapHit(g, this, a, hero ? { dmg: P.dmg, knock: P.knock, dir, zone: 'head', knockdown: true, launch: 3, mode: 'crush', sever: .4, hitstop: .1, shake: .3 }
          : { dmg: a.isBoss ? P.bossDmg : P.enemyDmg, knock: P.knock, dir, zone: 'head', knockdown: true, launch: 2, mode: 'crush', sever: 3, spike: a.isBoss ? null : this, hitstop: .08, shake: .3 }, 'press')) {
          g.bleed(a.x, a.y + .6, a.z, dir, 30); g.sfx?.('splat');
          if (this.belt) this.minced = (this.minced || 0) + (a.dead ? 1 : .5);   // 주인공·펄리수가 깔려도 살점이 뜯겨 나감
        }
      }
      // 컨베이어 위 압착기: 찍어 낸 것 → 다짐육 덩어리 + 눌린 고기 판, 아무것도 없었으면 눌린 고기 판 하나 (공장 생산 라인처럼) — 화면 근처만
      if (landing && this.belt && onScreen(g, this.x, 6)) {
        const k = this.minced || 0, M = T.press.mince;
        if (k > 0) { spawnMeat(g, this.x, this.y, this.cz, 'mince', Math.min(M.max, Math.ceil(k * M.per))); spawnMeat(g, this.x, this.y, this.cz, 'patty', 1); }
        else spawnMeat(g, this.x, this.y, this.cz, 'patty', 1);
        this.minced = 0;
      }
    }
    // 눌러 있는 동안 밑으로 걸어 들어가지 못하게 (쇳덩이에 막힘): 안에 있는 몸을 바깥으로 밂
    if (ph === 'hold') for (const a of g.actors) if (!a.dead && !a.hidden && this.inside(a.x, a.z, .05) && a.y - this.y < 1) a.x = this.x + (sign(a.x - this.x) || 1) * (P.w / 2 + .1);
  }
  draw(r, g) {
    if (!onScreen(g, this.x, 4)) return;
    const P = T.press, y = this.y, top = y + P.railY, hy = y + P.upY - this.drop * P.upY;
    const shake = this.phase === 'aim' ? Math.sin(g.time * 70) * .03 * this.aimK : 0;
    // 레일 (길을 가로지르는 I형 철골) + 위로 매단 사슬
    mat4.identity(M); mat4.translate(M, this.x, top, 0); r.drawMesh(mesh(r, 'prRail'), M);
    for (const z of [LANE.zMin - .5, LANE.zMax + .5]) { mat4.identity(M); mat4.translate(M, this.x, top + .4, z); r.drawMesh(mesh(r, 'prHang'), M); }
    // 수레 + 피스톤 + 쇳덩이
    mat4.identity(M); mat4.translate(M, this.x, top - .5, this.cz); r.drawMesh(mesh(r, 'prCar'), M);
    const rodLen = top - .5 - (hy + P.h);
    if (rodLen > .02) { mat4.identity(M); mat4.translate(M, this.x, hy + P.h, this.cz); mat4.scale(M, 1, rodLen, 1); r.drawMesh(mesh(r, 'prRod'), M); }
    mat4.identity(M); mat4.translate(M, this.x + shake, hy, this.cz); r.drawMesh(mesh(r, 'prHead'), M);
    // 그림자 (겨누는 동안 점점 짙어짐) + 찍히는 자리 테두리 (겨누는 동안 붉게 깜빡)
    const k = this.phase === 'move' ? .12 : this.phase === 'aim' ? .15 + this.aimK * .5 : this.phase === 'slam' ? .7 : this.phase === 'hold' ? 0 : .2;
    if (k > 0) { mat4.identity(M); mat4.translate(M, this.x, y + .015, this.cz); r.drawMesh(mesh(r, 'prShadow'), M, null, 0, k); }
    if (this.flash) { mat4.identity(M); mat4.translate(M, this.x, y + .008, this.cz); const f = this.flash; r.drawMesh(mesh(r, 'prMark'), M, [C.beacon[0] * f, C.beacon[1] * f * .5, C.beacon[2] * f * .3, 1]); }
  }
}

// ================================================================ 바닥 원형 톱
// 숨음(hide) → 예고(warn: 출발 끝 홈에서 불꽃·쇳소리) → 솟음(rise) → 달림(run: 홈 끝까지) → 가라앉음(sink) → 다음은 반대 방향
export class FloorSaw {
  constructor(o) { this.kind = 'saw'; this.x = o.x; this.z = o.z; this.y = o.y ?? 0; this.t = o.t ?? rand(0, T.saw.hide); this.dir = o.dir ?? 1; this.spin = 0; this.cool = new Map(); this.sx = this.x - this.dir * T.saw.len / 2; this.up = 0; }
  get cycle() { const S = T.saw; return S.hide + S.warn + S.rise + S.len / S.speed + S.rise; }
  get phase() {
    const S = T.saw, t = this.t, run = S.len / S.speed;
    return t < S.hide ? 'hide' : t < S.hide + S.warn ? 'warn' : t < S.hide + S.warn + S.rise ? 'rise' : t < S.hide + S.warn + S.rise + run ? 'run' : 'sink';
  }
  inside(x, z, pad = 0) { const S = T.saw; return Math.abs(x - this.x) < S.len / 2 + S.r + pad && Math.abs(z - this.z) < .3 + pad; }
  update(dt, g) {
    const S = T.saw, ph0 = this.phase;
    this.t += dt;
    if (this.t >= this.cycle) { this.t -= this.cycle; this.dir = -this.dir; }
    const ph = this.phase, t = this.t, run = S.len / S.speed, vis = onScreen(g, this.x, 4);
    const x0 = this.x - this.dir * S.len / 2;
    const tr = t - S.hide - S.warn - S.rise;
    this.sx = ph === 'run' ? x0 + this.dir * S.speed * tr : ph === 'sink' ? x0 + this.dir * S.len : x0;
    this.up = ph === 'rise' ? (t - S.hide - S.warn) / S.rise : ph === 'run' ? 1 : ph === 'sink' ? 1 - (tr - run) / S.rise : 0;
    this.spin += dt * (ph === 'hide' ? 0 : S.spin) * this.dir;
    for (const [a, c] of this.cool) { if (c - dt <= 0) this.cool.delete(a); else this.cool.set(a, c - dt); }
    if (ph0 !== ph && vis) {
      if (ph === 'warn') { g.sfx?.('swing'); g.sfx?.('clang'); log(g, 'sawWarn'); warnText(g, this, x0, this.y + 1.1, this.z, '톱날'); }
      if (ph === 'rise') g.sfx?.('cut');
    }
    if (ph === 'warn' && vis && Math.random() < dt * 30) g.debris.sparks(x0, this.y + .05, this.z, 0xfff0b0, 3, 3.5);   // 출발 끝 홈에서 튀는 불꽃 (어느 쪽에서 나오는지)
    if (this.up < .5) return;
    if (vis && Math.random() < dt * 22) g.debris.sparks(this.sx - this.dir * .3, this.y + .05, this.z, 0xffd27a, 2, 3);
    if (ph === 'run' && vis && Math.random() < dt * 6) g.sfx?.('cut');
    shredAt(g, (x, z) => Math.abs(x - this.sx) < S.r && Math.abs(z - this.z) < .4, this.y, .5);
    for (const a of g.actors) {
      if (!canHit(a) || this.cool.has(a) || a.y - this.y > S.hitY || Math.abs(a.x - this.sx) > S.r + a.radius * .5 || Math.abs(a.z - this.z) > S.hitZ) continue;
      this.cool.set(a, S.cool);
      const hero = a.team === 'hero';
      a.latchOn = hero ? a.latchOn : null;
      if (trapHit(g, this, a, hero ? { dmg: S.dmg, knock: S.knock, dir: this.dir, zone: 'low', mode: 'saw', sever: .5, hitstun: .4, hitstop: .06, shake: .15 }
        : { dmg: a.isBoss ? S.bossDmg : S.enemyDmg, knock: S.knock, dir: this.dir, zone: 'low', mode: 'saw', sever: S.sever, hitstun: .5, hitstop: .06, shake: .15, strong: true }, 'saw')) {
        g.bleed(a.x, a.y + .4, a.z + .1, this.dir, 16);
      }
    }
  }
  draw(r, g) {
    if (!onScreen(g, this.x, T.saw.len / 2 + 4)) return;
    const S = T.saw, y = this.y;
    mat4.identity(M); mat4.translate(M, this.x, y + .004, this.z); r.drawMesh(mesh(r, 'sawSlot'), M);
    if (this.up <= 0 && this.phase !== 'warn') return;
    const cy = y - S.r - .05 + this.up * (S.r * 1.4 + .05) + (this.phase === 'warn' ? S.r * .3 + Math.sin(g.time * 50) * .03 : 0);   // 솟으면 톱날 위 끝이 바닥 위 약 0.95 m · 예고 땐 톱니 끝만 살짝
    mat4.identity(M); mat4.translate(M, this.sx, cy, this.z); mat4.rotateZ(M, -this.spin); r.drawMesh(mesh(r, 'sawBlade'), M);
  }
}

const KINDS = { grinder: GrinderHatch, press: MeatPress, saw: FloorSaw };
export const makeTrap = o => new KINDS[o.kind](o);

// ================================================================ 배치 (factory.js buildLayout 끝에서 lay.traps를 채움)
// 함정 하나가 x 방향으로 차지하는 구간 [a, b] (겹침·위험 구간 계산용)
export function trapSpan(t) {
  const half = t.kind === 'saw' ? T.saw.len / 2 + T.saw.r + .6 : t.kind === 'press' ? T.press.w / 2 + .2 : T.grinder.w / 2 + .35;
  return [t.x - half, t.x + half];
}
// 함정 z 범위 (건조대·우리 착지 자리 겹침 검사)
function trapZ(t) {
  if (t.kind === 'press') { const st = t.stops ?? T.press.stops; return [Math.min(...st) - T.press.d / 2, Math.max(...st) + T.press.d / 2]; }
  if (t.kind === 'saw') return [t.z - .5, t.z + .5];
  return [t.z - T.grinder.d / 2 - .3, t.z + T.grinder.d / 2 + .3];
}
// 위험 요소 구간 목록 (구덩이·컨베이어·경사 컨베이어·도축 레일·함정·피날레) — 화면마다 하나 이상인지 볼 때 씀 (테스트도 같은 함수)
export function hazardSpans(lay) {
  const out = [];
  for (const p of lay.pits) out.push([p.a, p.b, 'pit']);
  for (const b of lay.belts) out.push([b.a, b.b, b.rev ? 'revBelt' : 'belt']);
  for (const rp of lay.ramps) out.push([rp.a, rp.b, 'ramp']);
  for (const l of lay.lines ?? []) out.push([l.x0, l.x1, 'line']);
  for (const t of lay.traps ?? []) { const [a, b] = trapSpan(t); out.push([a, b, t.kind]); }
  if (lay.finale) out.push([lay.finale.a, lay.L, 'finale']);
  return out.sort((p, q) => p[0] - q[0]);
}
// 가장 긴 '위험 요소 없는 구간'들: [시작, 끝] 목록 (x0 = 판 시작, x1 = 판 끝)
export function hazardGaps(lay, x0 = 0, x1 = lay.L) {
  const gaps = [];
  let cur = x0;
  for (const [a, b] of hazardSpans(lay)) { if (a > cur) gaps.push([cur, a]); cur = Math.max(cur, b); }
  if (x1 > cur) gaps.push([cur, x1]);
  return gaps;
}
// 이 자리에 함정을 둘 수 있나 (평평한 한 층 위 · 구덩이·컨베이어·경사로·우리·건조대·도축 레일·다른 함정·피날레·시작 자리와 안 겹침)
export function trapOk(lay, t) {
  const F = T.fill, [a, b] = trapSpan(t), [z0, z1] = trapZ(t);
  if (a < F.startX) return false;
  const part = lay.parts.find(p => a >= p.a && a < p.b), part2 = lay.parts.find(p => b > p.a && b <= p.b);
  if (!part || !part2) return false;
  for (const p of lay.parts) if (p.b > a && p.a < b && (FACTORY_PARTS[p.key].ramp || FACTORY_PARTS[p.key].finale || Math.abs(p.y - part.y) > .01)) return false;
  if (lay.pits.some(p => b > p.a - F.pitPad && a < p.b + F.pitPad)) return false;
  if (t.kind !== 'press' && lay.belts.some(bt => b > bt.a - .3 && a < bt.b + .3 && z1 > bt.z0 && z0 < bt.z1 + 1)) return false;   // 압착기는 컨베이어 위도 됨 (실려 와서 깔림)
  if (t.kind !== 'press' && z0 < FACTORY_CAGE.landZ + 1 && lay.cages.some(c => b > c.x - FACTORY_CAGE.w / 2 - F.cagePad && a < c.x + FACTORY_CAGE.w / 2 + F.cagePad)) return false;   // 우리에서 뛰쳐나와 떨어지는 자리(뒤쪽 라인)만 피함
  if (lay.racks.some(rk => b > rk.x - F.rackPad && a < rk.x + F.rackPad && z1 > LANE.zMax - 1.6)) return false;
  if ((lay.lines ?? []).some(l => b > l.x0 - 1 && a < l.x1 + 1)) return false;
  if ((lay.traps ?? []).some(o => { const [oa, ob] = trapSpan(o); return b > oa - F.gap && a < ob + F.gap; })) return false;
  return true;
}
// 파트 데이터의 함정 + 자동 채우기. 돌려줌 lay.traps = [{ kind, x, z, y, t(시작 시각), si/dir }]
export function planFactoryTraps(lay, seed = 0) {
  const R = rng((seed ^ 0x5eed7) >>> 0), F = T.fill;
  lay.traps = [];
  const add = t => { if (!trapOk(lay, t)) return false; t.t = R() * 3; lay.traps.push(t); return true; };
  const yAt = x => (lay.parts.find(p => x >= p.a && x < p.b) ?? lay.parts[0]).y;
  // ① 파트에 정해 둔 함정 [x, 종류, z]
  for (const p of lay.parts) for (const [dx, kind, z] of FACTORY_PARTS[p.key].traps ?? []) add({ kind, x: p.a + dx, z: z ?? 0, y: p.y, part: p.key });
  // ② 컨베이어 위 압착기: 길이 minLen 이상인 바닥 컨베이어마다 하나 (정거장 = 컨베이어 폭 안의 z). 찍힌 것은 다짐육이 되어 컨베이어로 흘러감
  for (const bt of lay.belts) {
    if (bt.b - bt.a < F.beltPress.minLen) continue;
    const z0 = bt.z0, z1 = bt.z1 + 1, P = T.press;
    const stops = T.press.stops.filter(z => z - P.d / 2 >= z0 - .05 && z + P.d / 2 <= z1 + .05);
    if (!stops.length) stops.push((z0 + z1) / 2);
    const xs = [];
    for (let k = 0; k <= (bt.b - bt.a) / 2; k += .5) xs.push((bt.a + bt.b) / 2 + k, (bt.a + bt.b) / 2 - k);
    for (const x of xs) if (add({ kind: 'press', x: Math.round(x * 2) / 2, z: stops[0], stops, si: 0, y: yAt(x), belt: true })) break;
  }
  // ③ 자동 채우기: 위험 요소 없는 구간이 maxGap보다 길면 그 안에 함정을 놓음 (가운데부터 바깥으로 자리를 찾음, 놓을 때마다 다시 계산)
  const end = lay.finale ? lay.finale.a : lay.L;
  for (let guard = 0; guard < 40; guard++) {
    const gap = hazardGaps(lay, 0, end).filter(([a, b]) => b - a > F.maxGap).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
    if (!gap) break;
    const [ga, gb] = gap, mid = (ga + gb) / 2;
    let placed = false;
    const kinds = pickKinds(R, lay, mid);
    for (let k = 0; k <= (gb - ga) / 2 && !placed; k += .5) for (const x of k ? [mid + k, mid - k] : [mid]) {
      if (placed || x < ga || x > gb) continue;
      for (const kind of kinds) {
        const zs = shuffle(R, [...F.z[kind]]);
        for (const z of zs) { const o = { kind, x: Math.round(x * 2) / 2, z, y: yAt(x), auto: true }; if (kind === 'saw') o.dir = R() < .5 ? 1 : -1; if (add(o)) { placed = true; break; } }
        if (placed) break;
      }
    }
    if (!placed) break;   // 놓을 자리가 없음 (테스트가 잡음)
  }
  lay.traps.sort((p, q) => p.x - q.x);
  return lay.traps;
}
function shuffle(R, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// 자리에 맞는 함정 종류 순서: 전투 파트 안은 해치·압착기 위주, 쉬어 가는 파트는 톱·압착기 위주 (무게 FACTORY_TRAPS.fill.weights)
function pickKinds(R, lay, x) {
  const p = lay.parts.find(q => x >= q.a && x < q.b), arena = !!(p && FACTORY_PARTS[p.key].zone);
  const w = { ...F_W(arena) }, out = [];
  while (Object.keys(w).length) {
    const tot = Object.values(w).reduce((s, v) => s + v, 0); let u = R() * tot;
    for (const [k, v] of Object.entries(w)) { u -= v; if (u <= 0) { out.push(k); delete w[k]; break; } }
  }
  return out;
}
const F_W = arena => arena ? T.fill.weights.arena : T.fill.weights.rest;

// ================================================================ 무기방: U 키 = 주인공 앞에 함정 세우기 (해치 → 압착기 → 톱 순환, 같은 종류는 하나만)
const LAB_ORDER = ['grinder', 'press', 'saw'];
export function labSpawnTrap(g) {
  const L = g.lab; if (!L || !g.run?.lab) return null;
  const kind = LAB_ORDER[L.trapI = ((L.trapI ?? -1) + 1) % LAB_ORDER.length], p = g.player;
  for (let i = g.traps.length - 1; i >= 0; i--) if (g.traps[i].lab && g.traps[i].kind === kind) g.traps.splice(i, 1);
  const x = p.x + p.facing * (kind === 'saw' ? 2 + T.saw.len / 2 : 3.2), z = kind === 'press' ? 0 : kind === 'saw' ? p.z : Math.max(LANE.zMin + 1, Math.min(LANE.zMax - 1, p.z));
  const fy = g.stage.floorBase?.(x) ?? 0;
  const t = makeTrap({ kind, x, z, y: fy, t: 0, si: 1, dir: p.facing });
  t.lab = true;
  g.traps.push(t);
  g.banner(`무기방: ${{ grinder: '분쇄기 해치', press: '고기 압착기', saw: '바닥 원형 톱' }[kind]} (U — 다음 함정)`, 1.6);
  return kind;
}
