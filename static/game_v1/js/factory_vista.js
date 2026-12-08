// 육포 공장(챕터 3) 먼 풍경 — 걷는 길이 아닌 곳에만 (판정 없음)
//  (가) 걷는 길 뒤 (z < FACTORY_VISTA.z0): 길보다 낮은 거대한 홀과 먼 시설 → 카메라가 내려다보는 각도라 '낮게' 깔아야 멀리까지 보임
//  (나) 2층 앞 아래 홀 (lowerHall, z > frontZ[0])
//  (다) 무너진 바닥과 함께 떨어지는 수직 갱도 + 맨 아래 시체 산 (corpsepit)
// 레벨 조립이 주는 구간 목록 lay.vista = [{ a, b, theme, floorY, topY? }] 마다 테마 만들기 함수가 [a, b]를 채움 (없으면 DEFAULT_VISTA)
//  테마: breeding(인간돼지 우리·무리·사육사·구정물 컨베이어·층층 우리) / conveyors(높이·깊이가 다른 컨베이어 여러 줄·사일로)
//        slaughter(움직이는 도축 레일·도마 앞 칼질하는 일꾼·고기 분쇄기·통로·굴뚝 김) / lowerHall(앞 아래 홀: 분류 컨베이어·우리)
//        bosshall(끝없이 늘어선 매달린 시체 줄·사슬·따뜻한 등) / corpsepit(피날레: 갱도 벽·철골·사슬·매달린 시체·층마다 등·바닥 잔해 더미 → 통로 낮은 벽 → 시체 방 깊은 방·시체 산·매달린 시체 줄·불통)
// 정적인 것은 (x, y) 칸별로 합친 메시 → 화면에 보이는 칸만 그림 / 움직이는 것(무리·레일·짐·칼질·김)은 모델을 여러 번 그리거나 인스턴스 큐브
// 먼 곳의 빛은 실제 불빛(최대 8개) 대신 색에 미리 칠한 '빛 웅덩이' + 빛나는 전구. 수치는 config.js FACTORY_VISTA
import { drawFactoryAtmosFx } from './factory_atmos.js';   // [indoorvis]
import { FACTORY_VISTA as V } from './config.js';
import { VoxGrid, MeshBuilder, FACES, hash3 } from './voxel.js';
import { emitGrid, shadeC, mixC, vnoise, rgb } from './env.js';
import { mat4 } from './math.js';

// 조립 목록이 없을 때 (v2 배치 기준)
export const DEFAULT_VISTA = [
  { a: 0, b: 30, theme: 'breeding' },
  { a: 30, b: 42, theme: 'conveyors' },
  { a: 42, b: 52, theme: 'lowerHall' },
  { a: 42, b: 52, theme: 'slaughter' },
  { a: 52, b: 70, theme: 'slaughter' },
  { a: 70, b: 84, theme: 'conveyors' },
  { a: 84, b: 112, theme: 'bosshall' },
];
// (bosshall은 지금 조립 파트에서 쓰지 않지만 테마로 남겨 둠)

// ---------------------------------------------------------------- 색 (흙빛·녹·때, 선명한 건 피와 전구뿐)
const RUST = 0x6e4430, RUST_D = 0x4a2e20, RUST_L = 0x86583a, STEEL = 0x5e5a56, STEEL_D = 0x3c3936, STEEL_L = 0x7e7872;
const CONC = 0x4e4842, CONC_D = 0x37322e, MUD = 0x3e3226, STRAW = 0x7a6c48, STRAW_D = 0x5a4f36;
const FLESH = 0xc0937a, FLESH_D = 0x946c58, FLESH_P = 0xa88a7e, FLESH_G = 0x8a7a6e, MEAT = 0x8a2620, MEAT_D = 0x5c1814, FAT = 0xc8b49a;
const BLOOD = 0x8e1214, BLOOD_D = 0x55100f, BONE = 0xbcae90, BURLAP = 0x8c7a58, EYE = 0x1a1210;
const PIG_SKIN = 0xd09a80;   // 무리 인간돼지 살색 (진창 위에서 또렷하게 조금 밝은 분홍)
const APRON = 0xa49a88, PANTS = 0x3e3a2e, BOOT = 0x2a2420, CAP = 0x6e6a62, WOOD = 0x5e4430, WOOD_D = 0x3e2c20, BELT = 0x1c1a18, SLOP = 0x5a4026;
const hv = (x, y, z, s = 0) => hash3(x * 7 + s, y * 13 + 3, z * 5 + 11);

// ---------------------------------------------------------------- 작은 도구
let RND = Math.random;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rr = (a, b) => a + (b - a) * RND();
const ri = (a, b) => Math.floor(rr(a, b + 1));

function ell(g, cx, cy, cz, rx, ry, rz, col) {
  for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 + ((z + .5 - cz) / rz) ** 2 > 1) continue;
    g.set(x, y, z, typeof col === 'function' ? col(x, y, z) : col);
  }
}
function rod(g, x0, y0, z0, x1, y1, z1, r, col) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 1.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t, cz = z0 + (z1 - z0) * t;
    for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r + .3) g.set(x, y, z, typeof col === 'function' ? col(x, y, z) : col);
  }
}
// 그리드 돌리기: dir 0 = 그대로(+x를 봄), 1 = -x, 2 = +z, 3 = -z (가로·세로를 맞바꿈)
function orient(g, dir) {
  if (!dir) return g;
  const sw = dir >= 2, o = sw ? new VoxGrid(g.d, g.h, g.w) : new VoxGrid(g.w, g.h, g.d);
  for (let z = 0; z < g.d; z++) for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = g.data[x + g.w * (y + g.h * z)]; if (c < 0) continue;
    if (dir === 1) o.set(g.w - 1 - x, y, z, c);
    else if (dir === 2) o.set(z, y, x, c);
    else o.set(z, y, g.w - 1 - x, c);
  }
  return o;
}

// ---------------------------------------------------------------- 모델 (복셀 그리드)
// 인간돼지 (+x를 봄, 네 발로 김): 대머리·코뚜레·쇠목걸이·지푸라기 허리 가리개. frame 0/1 = 걸음, pose 0 걷기 / 1 고개 숙여 먹기 / 2 뚱뚱이
function pigGrid(seed, frame = 0, pose = 0) {
  const g = new VoxGrid(21, 13, 10);
  const fat = pose === 2, tone = hv(seed, 1, 1) < .3 ? FLESH_P : PIG_SKIN;
  const sk = (x, y, z) => { const h = hv(x, y, z, seed); return h < .1 ? FLESH_D : h < .14 ? BLOOD : h > .9 ? shadeC(tone, 1.08) : tone; };
  const hd = pose === 1 ? -2.6 : 0, cz = 4.5;
  ell(g, 8.5, 6.2, cz, fat ? 6.6 : 6, fat ? 3.3 : 2.6, fat ? 3.9 : 3.1, sk);         // 몸통
  ell(g, 6.5, fat ? 8 : 7.6, cz, 3.8, 1.6, 2.5, sk);                                  // 굽은 등
  for (let x = 4; x < 13; x += 2) g.set(x, fat ? 10 : 9, 4, FLESH_D);                  // 등뼈
  ell(g, 13.2, 6.4, cz, 1, 2.9, 3.3, RUST_D);                                         // 쇠목걸이
  ell(g, 16.2, 6.8 + hd, cz, 2.4, 2.4, 2.3, (x, y, z) => hv(x, y, z, seed + 4) < .1 ? FLESH_D : shadeC(tone, 1.05));   // 대머리
  for (const z of [2, 7]) g.set(15, 7 + hd, z, FLESH_D);                              // 귀
  for (const z of [3, 6]) g.set(18, 7 + hd, z, EYE);                                  // 눈
  for (let z = 3; z <= 6; z++) g.set(18, 5 + hd, z, z % 2 ? BONE : BLOOD);            // 이빨·피
  g.set(19, 6 + hd, 4, STEEL_L); g.set(19, 5 + hd, 4, STEEL_L); g.set(19, 4 + hd, 5, STEEL_L); g.set(19, 4 + hd, 4, STEEL_L);   // 코뚜레
  const f = frame ? 1 : -1;
  for (const z of [1.5, 7.5]) {
    const o = z < 4 ? f : -f;
    rod(g, 13, 5, z, 13.6 + o, 0, z, .9, sk);                                         // 앞발(팔)
    rod(g, 4, 5, z, 4.6 - o * .5, 2.4, z, 1, sk); rod(g, 4.6 - o * .5, 2.4, z, 3 + o, 0, z, .8, sk);   // 뒷다리(무릎 굽힘)
  }
  ell(g, 3, 5.6, cz, 2, 1.7, 3.4, (x, y, z) => hv(x, y, z, 9) < .5 ? STRAW : STRAW_D);   // 지푸라기 허리 가리개
  return g;
}
// 매달린 인간돼지 시체 (거꾸로, 원점 = 갈고리 꼭대기): 벌어진 다리·갈라진 배(갈비뼈)·늘어진 팔·머리 (headless면 잘린 목)
function carcassGrid(seed, headless = false) {
  const g = new VoxGrid(12, 27, 7), tone = [FLESH, FLESH_P, FLESH_G][seed % 3];
  const sk = (x, y, z) => { const h = hv(x, y, z, seed); return h < .12 ? FLESH_D : h < .17 ? BLOOD : tone; };
  g.fill(5, 25, 3, 6, 26, 3, STEEL_D); g.fill(1, 24, 3, 10, 24, 3, STEEL);           // 갈고리 + 벌림대
  rod(g, 2.5, 23.5, 3, 4, 15, 3, 1.3, sk); rod(g, 8.5, 23.5, 3, 7, 15, 3, 1.3, sk);     // 다리
  ell(g, 5.5, 11.5, 3, 3.5, 5.6, 2.7, sk);                                           // 몸통
  for (let y = 7; y <= 16; y++) for (let x = 4; x <= 7; x++) for (let z = 4; z <= 6; z++) if (g.get(x, y, z) >= 0) g.set(x, y, z, (x === 4 || x === 7) && y % 2 ? BONE : hv(x, y, z, 3) < .5 ? MEAT : MEAT_D);   // 갈라진 배
  rod(g, 1.7, 10, 3, .8, 2, 3, .9, sk); rod(g, 9.3, 10, 3, 10.2, 2, 3, .9, sk);          // 늘어진 팔
  if (headless) { ell(g, 5.5, 5.3, 3, 1.6, 1, 1.6, MEAT); g.set(5, 4, 3, BLOOD); g.set(6, 3, 3, BLOOD); g.set(5, 1, 3, BLOOD); }
  else {
    ell(g, 5.5, 3.6, 3, 2.3, 2.3, 2.1, sk);
    for (const x of [4, 7]) g.set(x, 3, 5, EYE);
    g.set(5, 1, 4, STEEL_L); g.set(6, 1, 4, STEEL_L); g.set(5, 0, 4, BLOOD);
  }
  return g;
}
// 일꾼 (+z = 카메라 쪽을 봄): 장화·바지·피 묻은 앞치마·맨팔·뜨개 모자. arm: 오른팔까지 붙일지(칼질하는 팔은 따로 움직임), frame = 걸음
function workerGrid(seed, arm = true, frame = 0, mask = false) {
  const g = new VoxGrid(11, 23, 7);
  const sk = (x, y, z) => hv(x, y, z, seed) < .12 ? FLESH_D : FLESH;
  const ap = (x, y, z) => { const h = hv(x, y, z, seed + 2); return h < .25 ? BLOOD : h < .32 ? BLOOD_D : APRON; };
  const f = frame ? 1 : 0, F = (x0, y0, z0, x1, y1, z1, c) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.set(x, y, z, typeof c === 'function' ? c(x, y, z) : c); };   // 색 함수도 받는 채우기
  F(2, 0, 2 + f, 4, 1, 4 + f, BOOT); F(6, 0, 2 - f, 8, 1, 4 - f, BOOT);
  F(2, 2, 2, 4, 8, 4, PANTS); F(6, 2, 2, 8, 8, 4, PANTS);
  F(1, 9, 1, 9, 16, 5, sk); F(1, 9, 1, 9, 10, 5, RUST_D);                   // 몸통 + 허리띠
  F(2, 5, 6, 8, 15, 6, ap); F(1, 9, 5, 9, 15, 5, ap);                        // 앞치마
  F(3, 17, 2, 7, 20, 5, sk); g.set(4, 19, 6, EYE); g.set(6, 19, 6, EYE);           // 머리
  if (mask) { F(3, 17, 6, 7, 19, 6, BURLAP); g.set(4, 18, 6, EYE); g.set(6, 18, 6, EYE); }
  F(3, 20, 2, 7, 22, 5, CAP);
  F(0, 10, 2, 0, 15, 4, sk); F(0, 9, 3, 0, 9, 4, FLESH_D);                   // 왼팔
  if (arm) { F(10, 10, 2, 10, 15, 4, sk); F(10, 9, 3, 10, 9, 4, FLESH_D); }
  return g;
}
// 칼질하는 오른팔 (원점 = 어깨): 팔 + 식칼
function choppingArm() {
  const g = new VoxGrid(3, 13, 6);
  g.fill(1, 5, 1, 1, 12, 2, FLESH); g.fill(1, 4, 1, 1, 4, 2, FLESH_D);
  g.fill(1, 0, 2, 1, 3, 5, STEEL_L); g.fill(1, 0, 5, 1, 1, 5, BLOOD); g.fill(1, 3, 1, 1, 4, 1, WOOD_D);
  return g;
}

// 낭떠러지 어둠 되돌리기: 렌더러는 층 바닥(uDeepY = 0) 아래로 내려갈수록 어둡게 칠함(구덩이용) → 길보다 낮은 홀이 너무 묻히지 않게 꼭짓점 색을 미리 밝혀 둠
// (-5.5 ~ 0 m 사이만, 시체 구덩이처럼 아주 깊은 곳은 그 층 기준이라 그대로)
const deepK = y => { if (y >= 0 || y < -5.5) return 1; const d = Math.min(1, (y + 5.5) / 5), m = .04 + .96 * d; return Math.min(V.deepComp[1], Math.pow(1 / m, V.deepComp[0])); };
function deepComp(mb) {
  const P = mb.pos, C = mb.col, C2 = mb.col2;
  for (let i = 0; i < mb.n; i++) { const k = deepK(P[i * 3 + 1]); if (k !== 1) for (let j = 0; j < 3; j++) { C[i * 3 + j] *= k; C2[i * 3 + j] *= k; } }
}
// ---------------------------------------------------------------- 칸별 메시 (x 8m · y 6m)
class VChunks {
  constructor() { this.map = new Map(); this.faces = 0; }
  at(x, y, z) {
    const k = Math.floor(x / 8) + ':' + Math.floor(y / 6) + ':' + (z > -18 ? 0 : z > -30 ? 1 : 2);   // 깊이 띠: 0 가까움 · 1 중간 · 2 멂
    let c = this.map.get(k);
    if (!c) { c = { mb: new MeshBuilder(), x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 }; this.map.set(k, c); }
    return c;
  }
  grow(c, x0, x1, y0, y1, z0, z1) { c.x0 = Math.min(c.x0, x0); c.x1 = Math.max(c.x1, x1); c.y0 = Math.min(c.y0, y0); c.y1 = Math.max(c.y1, y1); c.z0 = Math.min(c.z0, z0); c.z1 = Math.max(c.z1, z1); }
  build(r) {
    const out = [];
    for (const c of this.map.values()) if (c.mb.n) { deepComp(c.mb); const mesh = c.mb.build(r); mesh.noShadow = true; out.push({ x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, z0: c.z0, z1: c.z1, mesh }); }
    return out;
  }
}

// ---------------------------------------------------------------- 만들기 맥락
class Ctx {
  constructor(r) {
    // det: 잔 장식(정지한 무리·시체·철망 살·일꾼·사슬) — 가벼운 화면에선 안 그림
    this.r = r; this.coarse = new VChunks(); this.det = new VChunks(); this.ch = this.coarse; this.glow = [new MeshBuilder(), new MeshBuilder(), new MeshBuilder()]; this.shafts = new MeshBuilder();
    this.lamps = []; this.lampIdx = new Map(); this.fog = [];
    this.anim = { pigs: [], walkers: [], rails: [], belts: [], choppers: [], steam: [], fires: [] };
  }
  // 먼 작업등 (전구 + 빛 웅덩이)
  lamp(x, y, z, k = V.lamp.k, r = V.lamp.r, shade = true) {
    k *= V.lamp.gain; r *= V.lamp.reach;
    const L = { x, y, z, k, r };
    this.lamps.push(L);
    for (let b = Math.floor((x - r) / 8); b <= Math.floor((x + r) / 8); b++) { if (!this.lampIdx.has(b)) this.lampIdx.set(b, []); this.lampIdx.get(b).push(L); }
    const gl = this.glow[z > -18 ? 0 : z > -30 ? 1 : 2];
    boxTo(gl, x - .16, y - .2, z - .16, x + .16, y, z + .16, [1, 1, 1]);
    if (shade) {   // 빛줄기 (먼지 속으로 퍼지는 사다리꼴, 반투명)
      const S = V.lamp.shaft, w0 = .25, w1 = S[1], y1 = y - S[0], mb = this.shafts, n = mb.n, zz = z + .2;
      for (const p of [[x - w0, y - .2], [x + w0, y - .2], [x + w1, y1], [x - w1, y1]]) { mb.pos.push(p[0], p[1], zz); mb.nrm.push(0, 0, 1); mb.col.push(1, 1, 1); mb.col2.push(1, 1, 1); mb.strip.push(0); }
      mb.idx.push(n, n + 2, n + 1, n, n + 3, n + 2, n, n + 1, n + 2, n, n + 2, n + 3); mb.n += 4;
    }
    if (shade) { this.box(x - .32, y, z - .32, x + .32, y + .16, z + .32, STEEL_D, false); this.box(x - .03, y + .16, z - .03, x + .03, y + 3, z + .03, STEEL_D, false); }
  }
  light(x, y, z) {
    const ls = this.lampIdx.get(Math.floor(x / 8)); if (!ls) return 0;
    let k = 0;
    for (const L of ls) { const d = Math.hypot(x - L.x, (y - L.y) * 1.2, z - L.z); if (d < L.r) k += L.k * (1 - d / L.r) ** 2; }
    return k;
  }
  lit(c, x, y, z) { const k = this.light(x, y, z); return k > .01 ? mixC(shadeC(c, 1 + k), V.lamp.warm, Math.min(.35, k * .14)) : c; }
  // 상자 (보이는 면만: 위·앞·양옆, under = 아랫면도). lit = 빛 웅덩이 칠함. 긴 상자는 4m씩 잘라 칸에 나눔
  box(x0, y0, z0, x1, y1, z1, col, lit = true, under = false) {
    if (x1 - x0 > 4.01) { const n = Math.ceil((x1 - x0) / 4), w = (x1 - x0) / n; for (let i = 0; i < n; i++) this.box(x0 + i * w, y0, z0, x0 + (i + 1) * w, y1, z1, col, lit, under); return; }
    if (y1 - y0 > 6.01) { const n = Math.ceil((y1 - y0) / 6), h = (y1 - y0) / n; for (let i = 0; i < n; i++) this.box(x0, y0 + i * h, z0, x1, y0 + (i + 1) * h, z1, col, lit, under); return; }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, c = this.ch.at(cx, cy, cz);
    this.ch.grow(c, x0, x1, y0, y1, z0, z1);
    const base = lit ? this.lit(col, cx, y1, z1) : col, j = .92 + hash3(Math.round(cx * 10), Math.round(cy * 10), Math.round(cz * 10)) * .14;
    boxTo(c.mb, x0, y0, z0, x1, y1, z1, rgb(base).map(v => v * j), under);
    this.ch.faces += 4;
  }
  // 바닥 (1m 판, 꼭짓점마다 빛 웅덩이 밝기) col(x, z) → 정수 색
  floor(x0, x1, z0, z1, y, col, step = 1) {
    for (let x = x0; x < x1 - 1e-6; x += step) for (let z = z0; z < z1 - 1e-6; z += step) {
      const xe = Math.min(x1, x + step), ze = Math.min(z1, z + step), c = this.ch.at((x + xe) / 2, y, (z + ze) / 2);
      this.ch.grow(c, x, xe, y, y, z, ze);
      const sh = [[x, z], [x, ze], [xe, ze], [xe, z]].map(([px, pz]) => 1 + this.light(px, y, pz) * .9);
      const cc = col(x + .5 * step, z + .5 * step), k = this.light((x + xe) / 2, y, (z + ze) / 2);
      c.mb.quad(FACES[2], x, y, z, xe - x, 0, ze - z, rgb(k > .05 ? mixC(cc, V.lamp.warm, Math.min(.3, k * .12)) : cc), undefined, 0, sh);
    }
  }
  // 앞(+z)을 보는 벽 col(x, y) — tile m 판
  wallZ(x0, x1, y0, y1, z, col, tile = 1) {
    for (let x = x0; x < x1 - 1e-6; x += tile) for (let y = y0; y < y1 - 1e-6; y += tile) {
      const xe = Math.min(x1, x + tile), ye = Math.min(y1, y + tile), c = this.ch.at((x + xe) / 2, (y + ye) / 2, z);
      this.ch.grow(c, x, xe, y, ye, z, z);
      const sh = [[x, y], [xe, y], [xe, ye], [x, ye]].map(([px, py]) => 1 + this.light(px, py, z + .3) * .8);
      c.mb.quad(FACES[4], x, y, z - 1, xe - x, ye - y, 1, rgb(col(x + tile / 2, y + tile / 2)), undefined, 0, sh);
    }
  }
  // 옆(±x)을 보는 벽 (구간 경계의 단차)
  wallX(x, z0, z1, y0, y1, side, col, tile = 1.5) {
    const f = FACES[side > 0 ? 0 : 1];
    for (let z = z0; z < z1 - 1e-6; z += tile) for (let y = y0; y < y1 - 1e-6; y += tile) {
      const ze = Math.min(z1, z + tile), ye = Math.min(y1, y + tile), c = this.ch.at(x, (y + ye) / 2, (z + ze) / 2);
      this.ch.grow(c, x, x, y, ye, z, ze);
      c.mb.quad(f, side > 0 ? x - 1 : x, y, z, 1, ye - y, ze - z, rgb(this.lit(col(z, y), x, y, z)));
    }
  }
  // 복셀 그리드 붙이기 (빛 웅덩이를 색에 칠함)
  grid(g, s, ox, oy, oz, opt) {
    const cx = ox + g.w * s / 2, cy = oy + g.h * s / 2;
    if (this.light(cx, cy, oz + g.d * s / 2) > .001 || this.light(ox, oy, oz) > .001) {
      const d = g.data;
      for (let z = 0; z < g.d; z++) for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const i = x + g.w * (y + g.h * z); if (d[i] >= 0) d[i] = this.lit(d[i], ox + x * s, oy + y * s, oz + z * s); }
    }
    const c = this.ch.at(cx, cy, oz + g.d * s / 2);
    this.ch.grow(c, ox, ox + g.w * s, oy, oy + g.h * s, oz, oz + g.d * s);
    this.ch.faces += emitGrid(c.mb, g, s, ox, oy, oz, { jitter: .1, ...opt });
  }
  // 잔 장식으로 만들기 (가벼운 화면에서 빠짐)
  fine(f) { this.ch = this.det; f(); this.ch = this.coarse; }
  // 반투명 안개막
  fogCard(x0, x1, y0, y1, z, a) {
    const mb = new MeshBuilder(); mb.quad(FACES[4], x0, y0, z - 1, x1 - x0, y1 - y0, 1, [1, 1, 1]);
    this.fog.push({ mb, x0, x1, y0, y1, z, a });
  }
}
// 상자 면 (뒤·아래는 카메라에서 안 보임)
function boxTo(mb, x0, y0, z0, x1, y1, z1, col, under = false) {
  for (const f of FACES) {
    if (f.n[2] === -1 || (f.n[1] === -1 && !under)) continue;
    mb.quad(f, x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, col);
  }
}

// ---------------------------------------------------------------- 공통 부품
const concCol = (seed, k = 1) => (x, y) => { const n = vnoise(x * .4, y * .6, seed); let c = mixC(CONC, CONC_D, Math.min(1, n * 1.2)); if (vnoise(x * 1.7, 3, seed) > .72 && vnoise(x, y * .3, seed + 5) > .4) c = mixC(c, BLOOD_D, .7); return shadeC(c, k); };
const plateCol = (seed, k = 1) => (x, y) => { const px = Math.floor(x / 1.2), py = Math.floor(y / 1.2), n = vnoise(x * .3, y * .3, seed), t = hash3(px, py, seed); let c = n > .6 ? RUST : t > .5 ? mixC(RUST_D, STEEL_D, .5) : STEEL_D; if (hash3(Math.floor(x * 1.5), 7, seed) < .14 && vnoise(x * 2, y * .2, seed + 1) > .35) c = mixC(c, BLOOD_D, .8); return shadeC(c, k * (.9 + t * .2)); };
// 걷는 길 뒤 낭떠러지 벽 (층 바닥 → 홀 바닥) + 위쪽 테두리
function retaining(cx, a, b, hy, topAt) {
  for (let x = Math.floor(a); x < b; x++) {
    const top = topAt(x + .5); if (top - hy < .05) continue;
    cx.wallZ(x, x + 1, hy, top - .25, V.z0, concCol(7, .85));
    cx.box(x, top - .25, V.z0 - .05, x + 1, top - .03, V.z0 + 1.2, STEEL_D, false);   // 끝 테두리 (바닥판 밑에 숨음 — 바닥판이 짧으면 보임)
  }
}
// 쇠기둥 줄 (규모감): z에 간격마다 홀 바닥에서 위로, 가로 들보
function columns(cx, a, b, z, y0, y1, gap = 8, beamY = null) {
  for (let x = Math.ceil(a / gap) * gap; x < b; x += gap) {
    cx.box(x - .22, y0, z - .22, x + .22, y1, z + .22, RUST_D);
    for (let y = y0 + 1.5; y < y1 - 1; y += 3) { cx.box(x - .3, y, z - .3, x + .3, y + .14, z + .3, STEEL_D); }   // 이음 판
  }
  if (beamY != null) cx.box(a, beamY, z - .2, b, beamY + .45, z + .2, RUST);
}
// 컨베이어 (x 방향, 위가 y). legs = 다리를 내릴 바닥 높이
function conveyor(cx, a, b, y, z, w, legs, items) {
  cx.box(a, y - .12, z - w / 2, b, y, z + w / 2, BELT, false);                          // 고무 띠
  cx.box(a, y - .32, z + w / 2, b, y + .08, z + w / 2 + .1, RUST);                     // 앞 틀
  cx.box(a, y - .32, z - w / 2 - .1, b, y + .08, z - w / 2, STEEL_D);
  for (let x = a + .4; x < b; x += .8) cx.box(x - .08, y - .3, z + w / 2 + .1, x + .08, y - .14, z + w / 2 + .16, STEEL_L);   // 롤러 끝
  if (legs != null) for (let x = a + 1; x < b; x += 3) { cx.box(x - .07, legs, z + w / 2 - .1, x + .07, y - .3, z + w / 2, STEEL_D); cx.box(x - .07, legs, z - w / 2, x + .07, y - .3, z - w / 2 + .1, STEEL_D); }
  if (items) cx.anim.belts.push({ x0: a, x1: b, y0: y, y1: y, z, ...items });
}
// 기울어진 컨베이어 (x0,y0 → x1,y1): 복셀 그리드로
function inclineBelt(cx, x0, y0, x1, y1, z, w, legsY, items) {
  const s = .12, n = Math.ceil((x1 - x0) / s), H = Math.ceil((Math.abs(y1 - y0) + 1) / s), D = Math.ceil((w + .3) / s);
  const g = new VoxGrid(n + 1, H + 1, D), yb = Math.min(y0, y1) - .5;
  for (let i = 0; i <= n; i++) {
    const t = i / n, yy = Math.round((y0 + (y1 - y0) * t - yb) / s);
    for (let k = 0; k < D; k++) { g.set(i, yy, k, k === 0 || k === D - 1 ? RUST : BELT); g.set(i, yy - 1, k, STEEL_D); if (k === D - 1) g.set(i, yy + 1, k, i % 7 ? RUST : STEEL_L); }
  }
  cx.grid(g, s, x0, yb, z - D * s / 2);
  for (let x = x0 + 1; x < x1 - .5; x += 3) { const yy = y0 + (y1 - y0) * (x - x0) / (x1 - x0); cx.box(x - .07, legsY, z + w / 2 - .1, x + .07, yy - .5, z + w / 2, STEEL_D); }
  if (items) cx.anim.belts.push({ x0, x1, y0: y0 + s, y1: y1 + s, z, ...items });
}
const beltItems = kind => ({ kind, v: rr(V.belt.speed[0], V.belt.speed[1]) * (RND() < .5 ? -1 : 1), gap: rr(V.belt.gap[0], V.belt.gap[1]), seed: ri(0, 999) });
// 철망 울타리 (멀리서도 보이게 굵은 기둥·가로대 + 듬성한 세로 살)
function fence(cx, x0, x1, z, y, h, bars = true) {
  for (let x = x0; x <= x1 + 1e-6; x += 1.5) cx.box(x - .06, y, z - .06, x + .06, y + h + .1, z + .06, RUST_D);
  for (const k of [.35, .72, 1]) cx.box(x0, y + h * k - .03, z - .03, x1, y + h * k + .03, z + .03, k === 1 ? RUST : STEEL_D);
  if (bars) cx.fine(() => { for (let x = x0 + .25; x < x1; x += .45) cx.box(x - .015, y + .05, z - .015, x + .015, y + h, z + .015, STEEL_D, false); });
}
function fenceZ(cx, x, z0, z1, y, h) {
  for (let z = z0; z <= z1 + 1e-6; z += 1.5) cx.box(x - .06, y, z - .06, x + .06, y + h + .1, z + .06, RUST_D);
  for (const k of [.35, .72, 1]) cx.box(x - .03, y + h * k - .03, z0, x + .03, y + h * k + .03, z1, STEEL_D);
}
// 정지한 인간돼지 (복셀 그리드, 방향 4가지)
const PIGS = new Map();
function pigStatic(cx, x, y, z, dir, pose, seed) {
  const key = dir + ':' + pose + ':' + (seed % 6);
  let g = PIGS.get(key);
  if (!g) { g = orient(pigGrid(seed % 6, seed & 1, pose), dir); PIGS.set(key, g); }
  const s = V.pig.vox, cp = new VoxGrid(g.w, g.h, g.d); cp.data.set(g.data);
  cx.fine(() => cx.grid(cp, s, x - g.w * s / 2, y, z - g.d * s / 2));
}
function carcassStatic(cx, x, yTop, z, seed, vox = V.rail.vox) {
  const g = carcassGrid(seed % 9, seed % 4 === 0);
  cx.fine(() => cx.grid(g, vox, x - g.w * vox / 2, yTop - g.h * vox, z - g.d * vox / 2));
}
// 빛 웅덩이 바닥 얼룩 (피)
const bloodFloor = (base, seed, p = .7) => (x, z) => { const n = vnoise(x * .45, z * .45, seed); return n > p ? (n > p + .12 ? BLOOD_D : mixC(base(x, z), BLOOD_D, .6)) : base(x, z); };
const concFloor = seed => (x, z) => { const n = vnoise(x * .3, z * .3, seed), m = vnoise(x * 1.3, z * 1.3, seed + 2); return mixC(CONC, CONC_D, Math.min(1, n * .9 + m * .3)); };

// ================================================================ 테마
const THEMES = {
  // ---- 인간돼지 사육장: 우리 여러 줄, 무리, 구유, 통로의 사육사, 머리 위 구정물 컨베이어, 맨 뒤 층층 우리
  breeding(cx, a, b, fy, hy) {
    const P = V.pen, rows = [];
    for (let zf = V.z0 - 2.4; zf - P.d > P.zBack; zf -= P.d + P.aisle) rows.push(zf);
    const penAt = (x, z) => rows.some(zf => z <= zf && z >= zf - P.d) && x > a && x < b;
    // 통로 위 작업등 (빛 먼저: 바닥·우리에 칠해짐)
    rows.forEach((zf, i) => { const az = zf - P.d - P.aisle / 2; for (let x = a + 2 + (i % 2) * 4.5; x < b; x += V.lamp.every) cx.lamp(x, hy + 3.3, az); });
    // 바닥: 우리 안은 어두운 진창(인간돼지가 또렷하게) + 지푸라기·핏물 조금, 통로는 콘크리트
    cx.floor(a, b, V.zFar, V.z0, hy, bloodFloor((x, z) => penAt(x, z) ? (vnoise(x * .9, z * .9, 4) > .62 ? STRAW_D : vnoise(x * 2.1, z * 2.1, 6) > .6 ? BLOOD_D : MUD) : concFloor(3)(x, z), 5, .74));
    rows.forEach((zf, ri_) => {
      const zb = zf - P.d, far = zf < -24;
      for (let x = a + .5; x + P.w <= b + .01; x += P.w) {
        fence(cx, x, x + P.w, zf, hy, P.h, ri_ === 0);
        fenceZ(cx, x, zb, zf, hy, P.h);
        if (ri_ === rows.length - 1) fence(cx, x, x + P.w, zb, hy, P.h, false);
        cx.box(x + .5, hy, zb + .15, x + 3, hy + .38, zb + .6, RUST);                   // 구유
        cx.box(x + .55, hy + .38, zb + .2, x + 2.95, hy + .42, zb + .55, SLOP);
        const n = ri(V.pig.perPen[0], V.pig.perPen[1]);
        for (let i = 0; i < n; i++) {
          const atTrough = i < 2, px = atTrough ? x + 1 + i * 1.1 : rr(x + .7, x + P.w - .7), pz = atTrough ? zb + 1.05 : rr(zb + 1.2, zf - .5);
          pigStatic(cx, px, hy, pz, atTrough ? 3 : ri(0, 3), atTrough ? 1 : RND() < .15 ? 2 : RND() < .3 ? 1 : 0, ri(0, 99));
        }
        for (let i = 0; i < V.pig.anim; i++) cx.anim.pigs.push({ x: rr(x + .8, x + P.w - .8), z: rr(zb + 1.2, zf - .6), y: hy, bx0: x + .6, bx1: x + P.w - .6, bz0: zb + 1, bz1: zf - .5, tx: 0, tz: 0, wait: rr(0, 3), sp: rr(V.pig.speed[0], V.pig.speed[1]), h: rr(0, 6.3), ph: rr(0, 9), m: ri(0, 1) });
      }
      // 통로의 사육사 + 사슬에 끌려가는 인간돼지
      const az = zb - P.aisle / 2;
      if (ri_ < 3) for (let x = a + rr(0, 4); x < b - 8; x += rr(12, 20)) cx.anim.walkers.push({ x0: x, x1: x + rr(7, 11), z: az, y: hy, ph: rr(0, 30), sp: V.handler.speed * rr(.8, 1.2) });
    });
    // 첫 통로 위 구정물 컨베이어
    if (rows.length > 2) { const z = rows[2] - P.d - P.aisle / 2; conveyor(cx, a, b, hy + 2.2, z + .2, .7, hy, beltItems('slop')); }   // 셋째 통로 위 (가까운 우리를 가리지 않게)
    // 맨 뒤: 3층 우리 (쇠틀 + 칸마다 인간돼지)
    const tz = P.zBack - 2.5;
    for (let t = 0; t < 3; t++) {
      const y = hy + t * 1.6;
      cx.box(a, y, tz - 1.6, b, y + .14, tz + .2, STEEL_D);
      for (let x = a; x < b; x += 2) {
        cx.box(x - .07, y, tz - .05, x + .07, y + 1.6, tz + .1, RUST_D);
        if (RND() < .7) pigStatic(cx, x + 1, y + .14, tz - .8, ri(0, 1), RND() < .4 ? 1 : 0, ri(0, 99));
      }
      for (let x = a + .2; x < b; x += .4) cx.box(x - .02, y + .14, tz + .1, x + .02, y + 1.55, tz + .14, STEEL_D, false);
      cx.box(a, y + 1.45, tz + .1, b, y + 1.6, tz + .22, RUST);
      if (t === 1) for (let x = a + 3; x < b; x += 11) cx.lamp(x, y + 1.4, tz + .6, .9, 4);
    }
    columns(cx, a, b, -22.4, hy, fy + 7, 8, fy + 5.4);
  },

  // ---- 엇갈리는 먼 컨베이어 + 사일로
  conveyors(cx, a, b, fy, hy) {
    for (let x = a + 3; x < b; x += V.lamp.every + 2) cx.lamp(x, hy + 3.5, -16);
    cx.floor(a, b, V.zFar, V.z0, hy, bloodFloor(concFloor(8), 9, .76));
    const lines = [[-10.6, fy - .5, 'crate'], [-15.5, fy + 1.1, 'sack'], [-21, hy + 1.1, 'meat'], [-27, fy + 2.4, 'crate'], [-34, hy + 2.6, 'sack']];
    for (const [z, y, k] of lines) conveyor(cx, a - 1, b + 1, y, z, .9, hy, beltItems(k));
    if (b - a > 8) inclineBelt(cx, a + 1, hy + 1, b - 1, fy + 2.2, -18.6, .8, hy, beltItems('meat'));
    for (let x = a + 3; x < b; x += 9) {                                            // 사일로 (뒤)
      const g = new VoxGrid(16, 40, 16), seed = ri(0, 99);
      for (let y = 0; y < 40; y++) for (let z = 0; z < 16; z++) for (let i = 0; i < 16; i++) { const d = Math.hypot(i - 7.5, z - 7.5), rad = y < 8 ? 3 + y * .6 : 7.5; if (d <= rad && d > rad - 1.2) g.set(i, y, z, y % 8 === 0 ? STEEL_L : vnoise(i * .3, y * .2, seed) > .55 ? RUST : STEEL_D); }
      cx.grid(g, .25, x - 2, hy, -42);
    }
    columns(cx, a, b, -24.6, hy, fy + 7, 8, fy + 5);
  },

  // ---- 도축 라인: 움직이는 레일(매달린 시체), 도마 앞 일꾼, 두 번째 레일, 통로, 분쇄기, 굴뚝
  slaughter(cx, a, b, fy, hy) {
    for (let x = a + 2; x < b; x += 4) cx.lamp(x, hy + 3.2, -16.4, 1.2, 5);
    for (let x = a + 4; x < b; x += 10) cx.lamp(x, hy + 3.6, -29, 1.3, 7);
    const gut = (x, z) => (z > -11.2 && z < -10) ? (vnoise(x * .5, z, 3) > .3 ? BLOOD_D : BLOOD) : concFloor(11)(x, z);
    cx.floor(a, b, V.zFar, V.z0, hy, bloodFloor(gut, 13, .66));
    // 레일 A (가까이, 걷는 층보다 2.4m 위)
    const ry = fy + 2.4;
    cx.box(a, ry, -10.75, b, ry + .3, -10.25, RUST);
    for (let x = Math.ceil(a / 6) * 6; x < b; x += 6) cx.box(x - .15, hy, -11.1, x + .15, ry + .3, -10.8, RUST_D);
    cx.anim.rails.push({ x0: a, x1: b, y: ry, z: -10.5, gap: V.rail.gap, v: V.rail.speed, ph: rr(0, 9) });
    // 도마 + 일꾼
    for (let x = a + 2; x < b - 1; x += 4) {
      cx.box(x - .8, hy, -17.2, x + .8, hy + .85, -16.4, WOOD);
      cx.box(x - .8, hy + .85, -17.2, x + .8, hy + .92, -16.4, BLOOD_D);
      cx.box(x - .4, hy + .92, -17, x + .3, hy + 1.1, -16.6, MEAT);
      const g = workerGrid(ri(0, 99), false, 0, RND() < .4);
      cx.fine(() => cx.grid(g, .08, x - .44, hy, -18.25));
      cx.anim.choppers.push({ x: x + .4, y: hy + 1.28, z: -18, ph: rr(0, 1) });
    }
    // 레일 B (뒤, 반대로 흐름)
    const rby = hy + 3.6;
    cx.box(a, rby, -22.25, b, rby + .3, -21.75, RUST);
    for (let x = Math.ceil(a / 6) * 6 + 3; x < b; x += 6) cx.box(x - .15, hy, -22.6, x + .15, rby + .3, -22.3, RUST_D);
    cx.anim.rails.push({ x0: a, x1: b, y: rby, z: -22, gap: V.rail.gap * 1.1, v: -V.rail.speed * .8, ph: rr(0, 9) });
    // 통로 (캣워크)
    const cy = hy + 4.2;
    cx.box(a, cy, -27.2, b, cy + .1, -25.8, STEEL_D);
    cx.box(a, cy + 1, -25.85, b, cy + 1.06, -25.75, RUST);
    for (let x = a; x < b; x += 1.2) cx.box(x - .03, cy, -25.85, x + .03, cy + 1, -25.75, RUST_D);
    for (let x = a + 3; x < b; x += 7) cx.fine(() => cx.grid(workerGrid(ri(0, 99), true, 0, true), .08, x, cy + .1, -27));
    // 고기 분쇄기 (구간마다 하나)
    const gx = (a + b) / 2;
    {
      const s = .2, g = new VoxGrid(32, 26, 18), seed = ri(0, 99), m = (i, y, z) => vnoise(i * .3, y * .3 + z * .1, seed) > .58 ? RUST : hv(i, y, z) < .1 ? RUST_D : STEEL;
      for (let i = 2; i < 30; i++) for (let y = 0; y < 26; y++) for (let z = 0; z < 18; z++) {
        if (y < 5 && i > 4 && i < 27 && z > 2 && z < 16) g.set(i, y, z, STEEL_D);                                 // 받침
        if (Math.hypot(y - 11, z - 9) < 6.5 && i > 4 && i < 24) g.set(i, y, z, i % 5 === 0 ? STEEL_L : m(i, y, z));   // 통
        const fw = 3 + (y - 16) * .7;                                                                            // 깔때기
        if (y >= 16 && y < 25 && Math.abs(i - 12) < fw && Math.abs(z - 9) < fw * .8) g.set(i, y, z, (Math.abs(i - 12) > fw - 1.2 || Math.abs(z - 9) > fw * .8 - 1.2) ? m(i, y, z) : y > 21 ? (hv(i, y, z) < .5 ? MEAT : FLESH_D) : -1);
        if (Math.hypot(y - 10, z - 9) < 3.2 && i >= 24 && i < 29) g.set(i, y, z, i === 28 && Math.hypot(y - 10, z - 9) < 2.4 ? MEAT : STEEL_L);   // 주둥이
      }
      for (let y = 0; y < 10; y++) for (let z = 7; z < 11; z++) if (hv(28, y, z) < .7) g.set(29, y, z, y < 3 ? MEAT_D : MEAT);   // 쏟아지는 고기
      cx.grid(g, s, gx - 3.2, hy, -32);
      conveyor(cx, gx + 2.6, b + 4, hy + .7, -30.2, .9, hy, { ...beltItems('mince'), v: .5 });
    }
    // 굴뚝 + 김
    for (let x = a + rr(2, 6); x < b; x += rr(12, 18)) {
      const g = new VoxGrid(8, 64, 8), seed = ri(0, 99);
      for (let y = 0; y < 64; y++) for (let z = 0; z < 8; z++) for (let i = 0; i < 8; i++) { const d = Math.hypot(i - 3.5, z - 3.5); if (d < 3.8 && d > 2.4) g.set(i, y, z, y % 10 < 1 ? STEEL_D : vnoise(i, y * .3, seed) > .5 ? RUST : RUST_D); }
      cx.grid(g, .25, x - 1, hy, -43);
      cx.anim.steam.push({ x: x, y: hy + 3, z: -42, ph: rr(0, 1) });
    }
    columns(cx, a, b, -13.6, hy, fy + 7, 6);
    columns(cx, a, b, -36, hy, fy + 9, 8, hy + 7);
  },

  // ---- 2층 앞 아래 홀 (앞쪽): 분류 컨베이어 + 우리
  lowerHall(cx, a, b, fy, hy) {
    const Z0 = V.frontZ[0], Z1 = V.frontZ[1];
    for (let x = a + 2; x < b; x += 6) cx.lamp(x, hy + 2.8, Z0 + 3);
    cx.floor(a, b, Z0, Z1, hy, bloodFloor(concFloor(21), 22, .72));
    cx.wallX(a, Z0, Z1, hy, fy, -1, () => CONC_D); cx.wallX(b, Z0, Z1, hy, fy, 1, () => CONC_D);
    conveyor(cx, a, b, hy + 1, Z0 + 1.6, .9, hy, beltItems('crate'));
    for (let x = a + .5; x + 4 <= b; x += 4) {
      fence(cx, x, x + 4, Z0 + 3, hy, 1.1, false); fenceZ(cx, x, Z0 + 3, Z0 + 7, hy, 1.1);
      for (let i = 0; i < 4; i++) pigStatic(cx, rr(x + .6, x + 3.4), hy, rr(Z0 + 3.6, Z0 + 6.4), ri(0, 3), ri(0, 1), ri(0, 99));
      cx.anim.pigs.push({ x: x + 2, z: Z0 + 5, y: hy, bx0: x + .6, bx1: x + 3.4, bz0: Z0 + 3.6, bz1: Z0 + 6.4, tx: 0, tz: 0, wait: 1, sp: .4, h: 0, ph: rr(0, 9), m: 0 });
    }
  },

  // ---- 도축장 홀: 끝없이 늘어선 매달린 시체 줄
  bosshall(cx, a, b, fy, hy) {
    const B = V.boss, ry = hy + B.railY;
    for (let x = a + 3; x < b; x += 11) cx.lamp(x, ry - .3, -13.6, 1.5, 6);
    for (let x = a + 8; x < b; x += 13) cx.lamp(x, ry - .3, -23, 1.4, 7);
    for (let x = a + 5; x < b; x += 15) cx.lamp(x, ry - .3, -35, 1.3, 7);
    cx.floor(a, b, V.zFar, V.z0, hy, bloodFloor((x, z) => mixC(CONC_D, MUD, vnoise(x * .3, z * .3, 31)), 32, .55));
    B.rows.forEach((z, i) => {
      cx.box(a - 2, ry, z - .2, b + 2, ry + .28, z + .2, RUST_D);
      for (let x = Math.ceil(a / 7) * 7 + i; x < b; x += 7) cx.box(x - .05, ry + .28, z - .05, x + .05, ry + 6, z + .05, STEEL_D);   // 천장으로 오르는 사슬
      if (i === 0) { cx.anim.rails.push({ x0: a, x1: b, y: ry, z, gap: B.gap, v: 0, ph: 0, swing: 1 }); return; }
      const vox = z < -24 ? .1 : V.rail.vox;
      for (let x = a + rr(0, 1); x < b; x += B.gap * rr(.85, 1.25)) if (RND() < .9) carcassStatic(cx, x, ry, z, ri(0, 99), vox);
    });
    for (let x = Math.ceil(a / 8) * 8 + 4; x < b; x += 8) for (const z of [-17.8, -29]) cx.box(x - .25, hy, z - .25, x + .25, ry + 6, z + .25, RUST_D);
  },

  // ---- 피날레 [finale 2026-12-02]: 구간 하나를 셋으로 — 갱도(a ~ e.pass) · 통로(e.pass ~ e.room) · 시체 방(e.room ~ b). pass/room이 없으면 전부 갱도
  corpsepit(cx, a, b, fy, hy, e) {
    const sB = e.pass ?? b, rA = e.room ?? b;
    pitShaft(cx, a, sB, fy, e);
    if (rA > sB) pitPassage(cx, sB, rA, fy);
    if (b > rA) corpseRoom(cx, rA, b, fy);
  },
};

// 갱도: 위층부터 바닥까지 갱도 벽(겹친 녹슨 판·철골·배관·사슬·매달린 시체·층마다 등) + 바닥엔 무너져 내린 잔해 더미(시체 몇 구 섞임) + 무너진 바닥 끝
function pitShaft(cx, a, b, fy, e) {
  const T = V.pit, top = (e.upperY ?? e.topY ?? 3) + 9, wz = T.wallZ;   // 위층 바닥 + 9 m까지 (factory.js 갱도 옆벽과 같은 높이)
  for (let y = fy + 3; y < top - 2; y += T.lampEvery) for (let x = a + 2 + ((y * 7) % 5); x < b; x += 9) cx.lamp(x, y, wz + 1.6, 1.2, 5.5);
  for (let x = a + 3; x < b; x += 10) cx.lamp(x, fy + 1, -8.6, 1.6, 6, false);    // 불통 불빛
  // 뒷벽 (겹친 판: 층마다 조금씩 앞뒤로 어긋남) + 흘러내린 피
  for (let y = fy - 1, k = 0; y < top; y += 4, k++) cx.wallZ(a, b, y, Math.min(top, y + 4), wz + (k % 2) * .35, plateCol(40 + k), 1.2);
  for (let y = fy + 4; y < top; y += 4) cx.box(a, y - .12, wz, b, y + .12, wz + .6, RUST_D);   // 판 이음 띠
  cx.wallX(a, wz, V.z0, fy - 1, top, 1, plateCol(50, .8)); cx.wallX(b, wz, V.z0, fy - 1, top, -1, plateCol(51, .8));   // 옆벽 (factory.js 갱도 벽 x와 맞춤)
  // 앞쪽 철골 층 (갱도를 지나가는 느낌: 가로 들보·세로 기둥·배관)
  for (let x = a; x <= b; x += 6) cx.box(x - .25, fy, T.girderZ - .25, x + .25, top, T.girderZ + .25, RUST_D);
  for (let y = fy + 5; y < top; y += 5) { cx.box(a, y, T.girderZ - .3, b, y + .45, T.girderZ + .3, RUST); }
  for (let x = a + 1.5; x < b; x += 7) cx.box(x - .2, fy, wz + .7, x + .2, top, wz + 1.1, (x | 0) % 2 ? STEEL_D : RUST_D);   // 세로 배관
  // 사슬·갈고리 + 벽 갈고리에 매달린 시체 (높이마다)
  for (let yb = fy + 2.5; yb < top - 3; yb += 8) for (let x = a + rr(0, 2); x < b; x += T.chainGap * rr(.7, 1.3)) {
    const z = rr(-12.6, -8.4), y0 = rr(yb, yb + 6), len = rr(2, 7);
    cx.fine(() => { for (let y = y0; y < y0 + len; y += .25) cx.box(x - .04, y, z - .04, x + .04, y + .18, z + .04, RUST_D, false); });
    cx.box(x - .04, y0 - .3, z - .04, x + .2, y0, z + .04, STEEL_L, false);
  }
  for (let y = fy + 6; y < top - 2; y += rr(4, 7)) for (let x = a + rr(0, 3); x < b; x += rr(2.5, 5)) carcassStatic(cx, x, y, wz + 1.2, ri(0, 99), .08);
  // 바닥: 무너져 내린 잔해 더미 (콘크리트 덩이·휜 철판·부러진 들보, 뒤로 갈수록 높게) + 깔린 시체 몇 구
  cx.floor(a, b, wz, V.z0, fy - .02, bloodFloor((x, z) => mixC(CONC_D, MUD, vnoise(x * .4, z * .4, 63)), 64, .62));
  for (let i = 0; i < (b - a) * 7; i++) {
    const x = rr(a + .2, b - .4), z = rr(wz + .2, V.z0 - .3), t = (V.z0 - z) / (V.z0 - wz), h = rr(.25, .5 + t * 1.6), w = rr(.3, 1.1), d = rr(.3, 1);
    const y0 = fy + Math.max(0, t * 2.4 - h * .6 + rr(-.3, .3));
    const c = RND() < .5 ? shadeC(CONC, rr(.75, 1.05)) : RND() < .6 ? shadeC(RUST_D, rr(.8, 1.1)) : STEEL_D;
    cx.box(x, y0, z, x + w, y0 + h, Math.min(V.z0 - .05, z + d), RND() < .12 ? mixC(c, BLOOD_D, .7) : c);
  }
  for (let i = 0; i < 4; i++) { const x = rr(a + 1, b - 2), z = rr(wz + 1, -9.5); cx.box(x, fy, z, x + rr(2, 4), fy + .25, z + .3, RUST); }   // 부러진 들보 (바닥에 누움)
  cx.fine(() => { for (let i = 0; i < 3; i++) carcassStatic(cx, rr(a + 1, b - 1), fy + rr(.6, 1.2), rr(-12, -8.5), ri(0, 99), .08); });
  for (let x = a + 3; x < b; x += 10) { cx.box(x - .3, fy, -8.9, x + .3, fy + .8, -8.3, RUST); cx.anim.fires.push({ x, y: fy + .8, z: -8.6 }); }   // 불통
  // 갱도 중간 뒷벽의 부서진 통로 (떨어지며 지나가는 표지) — 9 m마다, 군데군데 끊김
  for (let y = fy + 9, k = 0; y < top - 4; y += 9, k++) {
    const x0 = a + rr(0, 3), x1 = Math.min(b, x0 + rr(5, 9));
    cx.box(x0, y, wz + .3, x1, y + .14, wz + 1.7, STEEL_D, true, true);
    cx.box(x0, y + 1, wz + 1.6, x1, y + 1.06, wz + 1.7, RUST);
    for (let x = x0; x < x1; x += 1.1) cx.box(x - .03, y, wz + 1.6, x + .03, y + 1, wz + 1.7, RUST_D);
    cx.box(x1 - .1, y - 2.4, wz + .9, x1 + .1, y, wz + 1.1, RUST_D);                         // 끊긴 끝에서 늘어진 버팀대
  }
  // 무너진 위층 바닥 끝 (뒷벽에 남은 찢어진 철판 + 늘어진 컨베이어)
  const dy = e.upperY ?? e.topY ?? 3;
  for (let x = a; x < b; x += .5) {
    const n = vnoise(x * .35, 1, 71); if (n < .4) continue;
    const z1 = -7.3 - (1 - n) * 3.5 - hash3(x * 2 | 0, 2, 7) * .6;
    cx.box(x, dy - .4, wz + .2, x + .5, dy, z1, STEEL_D, true, true); cx.box(x, dy, wz + .2, x + .5, dy + .05, z1, RUST);
  }
  for (let x = a + 2; x < b - 3; x += 11) {
    const s = .12, g = new VoxGrid(30, 36, 8);
    for (let i = 0; i < 30; i++) { const y = Math.round(35 - i * 1.1 - i * i * .02); for (let k = 0; k < 8; k++) { g.set(i, y, k, k === 0 || k === 7 ? RUST : BELT); if (i % 4 === 0) g.set(i, y - 1, k, STEEL_L); } }
    cx.grid(g, s, x, dy - 4.3, -10.4);
  }
  cx.fogCard(a, b, fy, fy + 6, -11, .1); cx.fogCard(a, b, fy, dy + 6, -13.4, .14);
}

// 통로: 길 바로 뒤를 막은 낮은 콘크리트 벽(얼룩·끌린 핏자국·금) + 철판 덧댐 + 갈고리 사슬 몇 줄 + 벽에 걸린 시체 하나 — 좁고 답답하게 (갱도·방과 달리 깊이가 없음)
function pitPassage(cx, a, b, fy) {
  const wz = V.z0 - .3, top = fy + 11;
  cx.lamp((a + b) / 2 + 1, fy + 3.6, wz + 1.3, .8, 4.5, false);
  cx.wallZ(a, b, fy - 1, top, wz, concCol(81, .8), 1);
  for (let x = a + rr(.5, 2); x < b - 1; x += rr(2.5, 4)) { const w = rr(1, 2.2), y0 = fy + rr(1.2, 4); cx.box(x, y0, wz, Math.min(b, x + w), y0 + rr(.8, 1.8), wz + .08, RND() < .5 ? RUST_D : STEEL_D); }   // 덧댄 철판
  for (let x = a + 1; x < b - .5; x += rr(.6, 1.4)) if (RND() < .45) { const h = rr(.6, 2.6); cx.box(x, fy, wz, x + rr(.08, .2), fy + h, wz + .05, BLOOD_D, false); }   // 벽 아래 튄·흘러내린 피
  for (let x = a + 1.5; x < b - 1; x += rr(2.2, 3.4)) { const y0 = fy + rr(3.6, 5), len = rr(.8, 2.2); cx.fine(() => { for (let y = y0 - len; y < y0; y += .25) cx.box(x - .04, y, wz + .25 - .04, x + .04, y + .18, wz + .25 + .04, RUST_D, false); }); cx.box(x - .1, y0, wz, x + .1, y0 + .12, wz + .35, STEEL_D, false); }
  carcassStatic(cx, a + (b - a) * .3, fy + 3.8, wz + .4, ri(0, 99), .08);
  cx.box(a, top - .4, wz, b, top, wz + .6, RUST_D);
}

// 시체 방: 깊고 넓은 방(뒷벽 FACTORY_FINALE.roomBack — config FACTORY_VISTA.room) — 뒤로 갈수록 높아지는 거대한 시체 산, 매달린 시체 줄, 쇠기둥, 불통, 따뜻한 등
function corpseRoom(cx, a, b, fy) {
  const R = V.room, wz = R.backZ, top = fy + R.h;
  for (const z of R.lampZ) for (let x = a + 3.5 + (z === R.lampZ[1] ? 3.7 : 0); x < b - 1; x += 7.4) cx.lamp(x, fy + R.lampY, z, 1.25, 7);
  for (let x = a + 4; x < b - 2; x += 8.5) cx.lamp(x, fy + 1, -8.4, 1.6, 6, false);   // 불통 불빛
  cx.floor(a, b, wz, V.z0, fy - .02, bloodFloor((x, z) => mixC(MUD, BLOOD_D, vnoise(x * .4, z * .4, 61) * .6), 62, .5));
  for (let y = fy - 1, k = 0; y < top; y += 4, k++) cx.wallZ(a, b, y, Math.min(top, y + 4), wz, plateCol(70 + k, .85), 1.2);
  for (let y = fy + 4; y < top; y += 4) cx.box(a, y - .12, wz, b, y + .12, wz + .5, RUST_D);
  cx.wallX(a, wz, V.z0, fy - 1, top, 1, plateCol(77, .75)); cx.wallX(b, wz, V.z0, fy - 1, top, -1, plateCol(78, .75));   // 방 옆벽
  columns(cx, a + 3.7, b - 1, wz + .6, fy, top, 7.4, fy + R.railY + 1.6);
  columns(cx, a + 7.4, b - 1, R.colZ, fy, top, 7.4);
  // 천장 레일에 매달린 시체 줄 (줄마다 높이·간격 조금씩)
  for (const z of R.rows) {
    const ry = fy + R.railY + rr(-.3, .3);
    cx.box(a + .3, ry, z - .06, b - .3, ry + .16, z + .06, RUST_D);
    for (let x = a + rr(.4, 1.2); x < b - .4; x += R.gap * rr(.8, 1.4)) if (RND() < .85) carcassStatic(cx, x, ry, z, ri(0, 99), .08);
  }
  corpseMound(cx, a, b, fy, wz, V.z0, R.mound);
  for (let x = a + 4; x < b - 2; x += 8.5) { cx.box(x - .3, fy, -8.7, x + .3, fy + .8, -8.1, RUST); cx.anim.fires.push({ x, y: fy + .8, z: -8.4 }); }   // 불통 (시체 산 앞)
  cx.fogCard(a, b, fy - .2, fy + 7, -12.5, .1); cx.fogCard(a, b, fy - .2, fy + 9, -16, .16);
}

// 시체 산: 몸통·팔다리·머리를 쌓아 올린 복셀 덩어리 (6m 조각마다)
function corpseMound(cx, a, b, fy, wz, z0, H) {
  const s = .12, D = Math.ceil((z0 - wz) / s), Hh = Math.ceil((H + 1) / s);
  for (let x0 = a; x0 < b; x0 += 6) {
    const W = Math.ceil(Math.min(6, b - x0) / s), g = new VoxGrid(W, Hh, D), top = new Int16Array(W * D), seed = ri(0, 9999);
    const cap = (i, k) => { const t = 1 - k / D, n = vnoise((x0 + i * s) * .5, k * s * .5, seed); return Math.max(0, (Math.pow(t, 1.3) * H * (.6 + n * .6) + n * .5) / s); };   // 뒤(k 작음)일수록 높음
    const tone = () => [FLESH, FLESH_P, FLESH_G, FLESH_D, MEAT][ri(0, 4)];
    const N = Math.round(W * D / 16);
    for (let n = 0; n < N; n++) {
      const i = ri(2, W - 3), k = ri(1, D - 2), lim = cap(i, k); if (top[i + W * k] > lim) continue;
      const y = top[i + W * k] + 2, c = tone(), sk = (x, yy, z) => hv(x, yy, z, n) < .12 ? BLOOD : hv(x, yy, z, n + 1) < .1 ? FLESH_D : c, along = RND() < .5;
      if (along) ell(g, i, y, k, 3.2, 1.6, 2, sk); else ell(g, i, y, k, 2, 1.6, 3.2, sk);
      if (RND() < .6) ell(g, i + (along ? 4 : 0), y + .5, k + (along ? 0 : 4), 1.5, 1.5, 1.5, hv(i, y, k) < .3 ? MEAT : c);   // 머리
      for (let l = 0; l < 3; l++) { const dx = rr(-5, 5), dz = rr(-5, 5); rod(g, i, y, k, i + dx, y + rr(-1, 2.5), k + dz, .8, RND() < .2 ? BONE : sk); }
      for (let x = i - 6; x <= i + 6; x++) for (let z = k - 6; z <= k + 6; z++) if (x >= 0 && z >= 0 && x < W && z < D) { let t = top[x + W * z]; while (t < Hh - 1 && g.get(x, t, z) >= 0) t++; top[x + W * z] = t; }
    }
    for (let i = 0; i < W; i++) for (let k = 0; k < D; k++) { const t = top[i + W * k]; if (t > 0 && hv(i, t, k, 5) < .12) g.set(i, t - 1, k, hv(i, t, k, 6) < .5 ? BLOOD : BLOOD_D); }
    cx.grid(g, s, x0, fy - .1, wz);
  }
}

// ================================================================ 만들기
// 돌려줌: { chunks, glow[3], models, anim, fog }. 걷는 길 바닥판 부피(z -6 ~ 7, 층 높이 위)에는 아무것도 두지 않음
export function buildFactoryVista(r, lay, elev) {
  const t0 = performance.now();
  RND = mulberry(lay.vistaSeed ?? (Math.random() * 1e9 | 0));
  PIGS.clear();
  const list = (lay.vista?.length ? lay.vista : DEFAULT_VISTA).map(e => ({ ...e }));
  // 2층 앞 아래 홀(lowerHall)만 있는 구간은 뒤쪽에 도축 라인을 함께 (전망 난간에서 앞뒤로 다 보이게)
  for (const e of [...list]) if (e.theme === 'lowerHall' && !list.some(q => q !== e && q.theme !== 'lowerHall' && q.a < e.b && q.b > e.a)) list.push({ ...e, theme: 'slaughter' });
  const el = elev ?? (() => 0);
  const maxElev = (a, b) => { let m = -1e9; for (let x = a; x <= b; x += .5) m = Math.max(m, el(x)); return m; };
  for (const e of list) e.fy = e.floorY ?? maxElev(e.a, e.b);
  const upper = Math.max(...list.filter(e => e.theme !== 'corpsepit').map(e => e.fy), 0);
  for (const e of list) if (e.theme === 'corpsepit') e.upperY ??= e.topY ?? upper;
  // 뒤쪽 테마 (lowerHall 빼고) — 맨 처음·끝 구간은 바깥으로 늘림 (먼 곳은 화면에 넓게 보임)
  const back = list.filter(e => e.theme !== 'lowerHall' && THEMES[e.theme]).sort((p, q) => p.a - q.a);
  if (back.length && back[0].theme !== 'corpsepit') back[0].a0 = back[0].a - V.edgePad;
  if (back.length && back[back.length - 1].theme !== 'corpsepit') back[back.length - 1].b0 = back[back.length - 1].b + V.edgePad;
  const cx = new Ctx(r);
  for (const e of list) {
    const th = THEMES[e.theme]; if (!th) continue;
    const a = e.a0 ?? e.a, b = e.b0 ?? e.b, hy = e.fy - (V.drop[e.theme] ?? 2.5);
    e.hy = hy;
    th(cx, a, b, e.fy, hy, e);
    if (e.theme !== 'lowerHall' && e.theme !== 'corpsepit') {
      retaining(cx, a, b, hy, x => (x >= e.a && x < e.b) ? el(x) : e.fy);
      cx.wallZ(a, b, hy, hy + 16, V.zFar, plateCol(90 + list.indexOf(e), .7), 2);   // 맨 뒤 벽
      for (const [z, al, h] of V.fogCards) cx.fogCard(a, b, hy - .2, hy + h, z, al);
    }
    // corpsepit 안개막은 테마 안에서 (갱도·시체 방 따로) [finale]
  }
  // 이웃 구간 홀 높이가 다르면 경계에 옆벽 (높은 쪽 홀의 낭떠러지 단면)
  for (let i = 0; i + 1 < back.length; i++) {
    const p = back[i], q = back[i + 1], x = q.a, hp = p.hy, hq = q.hy;
    if (p.theme === 'corpsepit' || q.theme === 'corpsepit' || Math.abs(hp - hq) < .05) continue;
    if (hp > hq) cx.wallX(x, V.zFar, V.z0, hq, hp, 1, concCol(5, .8)); else cx.wallX(x, V.zFar, V.z0, hp, hq, -1, concCol(5, .8));
  }
  // 움직이는 것들의 모델
  // 움직이는 무리·사육사 모델은 사육장 홀 높이에 맞춰 미리 밝힘 (정적 메시의 deepComp와 같은 값)
  const hyPig = (list.find(e => e.theme === 'breeding')?.fy ?? 0) - V.drop.breeding;
  const pv = V.pig.vox;
  const model = (g, s, o, k = 1) => {   // 회전해서 그리므로 모든 면 (cull 끔)
    const mb = new MeshBuilder(); emitGrid(mb, g, s, -o[0] * s, -o[1] * s, -o[2] * s, { cull: false, jitter: .1 });
    if (k !== 1) for (let i = 0; i < mb.col.length; i++) { mb.col[i] *= k; mb.col2[i] *= k; }
    const m = mb.build(r); m.noShadow = true; return m;
  };
  const kPig = deepK(hyPig + .4);
  const models = {
    pig: [[pigGrid(1, 0), pigGrid(1, 1)], [pigGrid(4, 0, 2), pigGrid(4, 1, 2)]].map(fr => fr.map(g => model(g, pv, [g.w / 2, 0, g.d / 2], kPig))),
    carcass: [0, 1, 2, 3].map(i => { const g = carcassGrid(i * 3 + 1, i === 3); return model(g, V.rail.vox, [g.w / 2, g.h, g.d / 2]); }),
    walker: [0, 1].map(f => { const g = orient(workerGrid(7, true, f), 2); return model(g, .08, [g.w / 2, 0, g.d / 2], kPig); }),
    arm: model(choppingArm(), .08, [1.5, 12.5, 1.5]),
  };

  const out = {
    chunks: [...cx.coarse.build(r), ...cx.det.build(r).map(c => ({ ...c, fine: true }))], glow: cx.glow.map(m => { const mesh = m.n ? m.build(r) : null; if (mesh) mesh.noShadow = true; return mesh; }),
    fog: cx.fog.map(f => ({ ...f, mesh: f.mb.build(r), mb: undefined })),
    shafts: cx.shafts.n ? cx.shafts.build(r) : null,
    models, anim: cx.anim, list, faces: cx.coarse.faces + cx.det.faces,
    inst: new Float32Array(V.maxInst * 7), steamBuf: new Float32Array(400 * 7), fireBuf: new Float32Array(400 * 7),
  };
  for (const p of out.anim.pigs) { p.tx = p.x; p.tz = p.z; }
  out.buildMs = Math.round(performance.now() - t0);
  return out;
}

export function disposeFactoryVista(r, v) {
  if (!v) return;
  for (const c of v.chunks) r.deleteMesh(c.mesh);
  for (const m of v.glow) if (m) r.deleteMesh(m);
  for (const f of v.fog) r.deleteMesh(f.mesh);
  if (v.shafts) r.deleteMesh(v.shafts);
  const M = v.models;
  for (const m of [...M.pig.flat(), ...M.carcass, ...M.walker, M.arm]) r.deleteMesh(m);
}

// ================================================================ 그리기 (game.render에서 매 프레임)
const MT = mat4.create();
const GLOW_T = [new Float32Array(4), new Float32Array(4), new Float32Array(4)], FOG_T = new Float32Array(4), SHAFT_T = new Float32Array(4);
export function drawFactoryVista(r, game) {
  const v = game.stage?.vista; if (!v) return;
  const cx = game.camX, cy = game.camY ?? 0, t = game.time, dt = Math.min(.1, game.frameDt || 1 / 60), lite = r.software;
  // 화면에 보이는가 (카메라: z 15.5, 높이 카메라 층 + 8.6, 내려다보는 각 약 25°, 세로 화각 35°)
  const ex = z => (15.5 - z) * .6 + 1.5;
  const yTop = z => cy + 8.6 - .135 * (15.5 - z) + 1, yBot = z => cy + 8.6 - .93 * (15.5 - z) - 1;
  const seen = (x, y, z, m = 1) => Math.abs(x - cx) < ex(z) + m && y < yTop(z) + m && y > yBot(z) - m * 2;
  for (const c of v.chunks) {
    if (lite && (c.fine ? !V.lite.fine : (!V.lite.far && c.z0 < -30 && c.z1 < -26))) continue;
    if (c.x1 < cx - ex(c.z0) || c.x0 > cx + ex(c.z0)) continue;
    if (c.y0 > yTop(c.z1) || c.y1 < yBot(c.z0)) continue;
    r.drawMesh(c.mesh);
  }
  // 전구 (깊이별로 안개색에 조금씩 묻힘)
  const fog = game.stage.biome.fog, G = V.lamp.glow;
  v.glow.forEach((m, i) => { if (!m) return; const k = [.1, .35, .55][i], T = GLOW_T[i]; for (let j = 0; j < 3; j++) T[j] = G[j] * (1 - k) + fog[j] * k; T[3] = 1; r.drawMesh(m, undefined, T); });
  const A = v.anim, M = v.models;
  let n = 0; const ib = v.inst, cap = V.maxInst;
  const cube = (x, y, z, s, c) => { if (n >= cap) return; ib[n * 7] = x; ib[n * 7 + 1] = y; ib[n * 7 + 2] = z; ib[n * 7 + 3] = s; ib[n * 7 + 4] = c[0]; ib[n * 7 + 5] = c[1]; ib[n * 7 + 6] = c[2]; n++; };
  // 컨베이어 짐 (가벼운 화면에서도: 큐브 한 번 그리기)
  for (const b of A.belts) {
    const L = b.x1 - b.x0; if (cx + ex(b.z) < b.x0 || cx - ex(b.z) > b.x1) continue;
    const N = Math.floor(L / b.gap);
    for (let i = 0; i < N; i++) {
      const s = (((t * b.v + i * b.gap) % L) + L) % L, x = b.x0 + s, y = b.y0 + (b.y1 - b.y0) * s / L, h = hash3(i, b.seed, 3);
      if (!seen(x, y, b.z)) continue;
      if (b.kind === 'crate') { cube(x, y + .22, b.z, .44, CR); if (h < .7) cube(x, y + .47, b.z, .3, h < .35 ? MT1 : MT2); }
      else if (b.kind === 'sack') { cube(x, y + .2, b.z, .4, SK); cube(x + .14, y + .2, b.z + .05, .3, h < .4 ? BL : SK2); }
      else if (b.kind === 'slop') { cube(x, y + .1, b.z, .26, SL); cube(x + .2, y + .08, b.z - .1, .2, h < .5 ? SL2 : MT2); }
      else if (b.kind === 'mince') { cube(x, y + .08, b.z, .3, MT1); cube(x + .25, y + .07, b.z + .1, .22, MT2); }
      else { cube(x, y + .14, b.z, .3, h < .5 ? MT1 : FL); cube(x + .18, y + .12, b.z - .08, .22, h < .3 ? BN : MT2); }
    }
  }
  // 레일에 매달린 시체 (흘러감 / 제자리에서 흔들림) — 가벼운 화면도 가까운 레일은 그림 (도축 라인이 한눈에 보이게)
  for (const rl of A.rails) {
    if (lite && !V.lite.anim && rl.z < -12) continue;
    const L = rl.x1 - rl.x0, N = Math.floor(L / rl.gap);
    for (let i = 0; i < N; i++) {
      const s = (((t * rl.v + i * rl.gap + rl.ph) % L) + L) % L, x = rl.x0 + s;
      if (!seen(x, rl.y - 1, rl.z, 1.5)) continue;
      mat4.identity(MT); mat4.translate(MT, x, rl.y, rl.z);
      mat4.rotateZ(MT, Math.sin(t * 1.3 + i * 1.7) * (rl.swing ? .05 : .035) + (rl.v ? -Math.sign(rl.v) * .05 : 0));
      mat4.rotateY(MT, Math.sin(t * .4 + i) * .25);
      r.drawMesh(M.carcass[(i * 7 + (rl.z | 0)) & 3], MT);
    }
  }
  if (!lite || V.lite.anim) {
    // 우리 안 인간돼지 (돌아다니다 멈췄다)
    for (const p of A.pigs) {
      if (!seen(p.x, p.y, p.z, 1)) continue;
      let moving = false;
      if (p.wait > 0) p.wait -= dt;
      else {
        const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
        if (d < .1) { p.wait = rr(V.pig.wait[0], V.pig.wait[1]); p.tx = rr(p.bx0, p.bx1); p.tz = rr(p.bz0, p.bz1); }
        else { const k = Math.min(d, p.sp * dt) / d; p.x += dx * k; p.z += dz * k; p.h = Math.atan2(-dz, dx); moving = true; }
      }
      const fr = moving ? Math.floor((t + p.ph) * p.sp * 6) & 1 : 0;
      mat4.identity(MT); mat4.translate(MT, p.x, p.y + (moving ? Math.abs(Math.sin((t + p.ph) * p.sp * 9.4)) * .04 : 0), p.z); mat4.rotateY(MT, p.h + (moving ? 0 : Math.sin(t * 1.5 + p.ph) * .15));
      r.drawMesh(M.pig[p.m][fr], MT);
    }
    // 사육사 + 사슬에 끌려가는 인간돼지 (통로를 오감)
    for (const w of A.walkers) {
      const L = w.x1 - w.x0, ph = ((t * w.sp + w.ph) % (2 * L) + 2 * L) % (2 * L), dir = ph < L ? 1 : -1, x = ph < L ? w.x0 + ph : w.x1 - (ph - L);
      if (!seen(x, w.y, w.z, 3)) continue;
      const fr = Math.floor((t * w.sp + w.ph) * 3) & 1, px = x + dir * V.handler.chain;
      mat4.identity(MT); mat4.translate(MT, x, w.y + (fr ? .03 : 0), w.z); mat4.rotateY(MT, dir > 0 ? 0 : Math.PI);
      r.drawMesh(M.walker[fr], MT);
      mat4.identity(MT); mat4.translate(MT, px, w.y, w.z + .05); mat4.rotateY(MT, dir > 0 ? Math.sin(t * 3 + w.ph) * .2 : Math.PI + Math.sin(t * 3 + w.ph) * .2);
      r.drawMesh(M.pig[0][fr ^ 1], MT);
      const hx = x + dir * .3, hy = w.y + .85, cxx = px - dir * .3, cyy = w.y + .5;
      for (let k = 1; k < 8; k++) { const u = k / 8; cube(hx + (cxx - hx) * u, hy + (cyy - hy) * u - Math.sin(u * Math.PI) * .18, w.z + .05, .06, CH); }
    }
    // 도마 앞 일꾼 칼질
    for (const c of A.choppers) {
      if (!seen(c.x, c.y, c.z, 1)) continue;
      const a = ((t * V.chop + c.ph) % 1 + 1) % 1, th = a < .7 ? 1.25 + 1.4 * a / .7 : 2.65 - 1.4 * (a - .7) / .3   // 천천히 들어 올렸다가 도마로 빠르게 내리침;
      mat4.identity(MT); mat4.translate(MT, c.x, c.y, c.z); mat4.rotateX(MT, -th);
      r.drawMesh(M.arm, MT);
    }
  }
  if (n) r.drawInstances(ib, n);
  // 불통 불꽃 (빛나는 큐브, 일렁임)
  let fn = 0; const fb = v.fireBuf;
  for (const f of A.fires) {
    if (!seen(f.x, f.y, f.z, 1)) continue;
    for (let k = 0; k < 9 && fn < 400; k++) {
      const u = ((t * 1.7 + k * .37 + f.x) % 1), j = hash3(k, Math.floor(t * 8), f.x | 0);
      fb.set([f.x + (j - .5) * .4 * (1 - u), f.y + u * .9, f.z + (hash3(k, 3, 1) - .5) * .3, .24 * (1 - u * .7), 1, .45 + (1 - u) * .3, .15], fn * 7); fn++;
    }
  }
  if (fn) r.drawInstances(fb, fn, 1, true);
  drawFactoryAtmosFx(r, game);   // [indoorvis] 훈연로 연기·김 배관·배수구 김·불티 (반투명 — 먼 풍경을 다 그린 뒤에)
  if (lite && !V.lite.fog) return;
  // 굴뚝 김 (반투명 큐브가 떠오르며 퍼짐)
  let sn = 0; const sb = v.steamBuf;
  for (const s of A.steam) {
    if (!seen(s.x, s.y, s.z, 6)) continue;
    for (let k = 0; k < 10 && sn < 400; k++) { const u = ((t * .12 + k / 10 + s.ph) % 1); sb.set([s.x + u * 2.2 + Math.sin(k * 3.1) * .3, s.y + u * 7, s.z, .7 + u * 2.4, .42, .38, .34], sn * 7); sn++; }
  }
  if (sn) r.drawInstances(sb, sn, .22);
  // 작업등 빛줄기 (반투명)
  if (v.shafts) { const c = V.lamp.glow; SHAFT_T[0] = c[0]; SHAFT_T[1] = c[1] * .9; SHAFT_T[2] = c[2] * .8; SHAFT_T[3] = 1; v.shafts.noShadow = true; r.drawMesh(v.shafts, undefined, SHAFT_T, 0, V.lamp.shaftA); }
  // 안개막 (멀수록 짙게 — 깊이감)
  FOG_T[0] = fog[0]; FOG_T[1] = fog[1]; FOG_T[2] = fog[2]; FOG_T[3] = 1;
  for (const f of v.fog) {
    if (f.x1 < cx - ex(f.z) || f.x0 > cx + ex(f.z) || f.y0 > yTop(f.z) || f.y1 < yBot(f.z)) continue;
    r.drawMesh(f.mesh, undefined, FOG_T, 0, f.a);
  }
}
// 인스턴스 색
const CR = [.42, .3, .2], MT1 = [.55, .14, .12], MT2 = [.38, .09, .08], SK = [.55, .47, .34], SK2 = [.47, .4, .29], BL = [.45, .08, .08], SL = [.35, .25, .15], SL2 = [.28, .2, .12], FL = [.72, .55, .46], BN = [.72, .67, .56], CH = [.3, .19, .13];
