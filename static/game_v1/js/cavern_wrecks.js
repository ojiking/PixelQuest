// [cvwreck] 대공동의 부서지고 뒤집힌 자동차·트럭 (판정은 stage.solid 칸만 — 터지지 않음)
//  사용자 2026-12-05 "부서지고 뒤집어진 자동차 등도 넣어줘 (폭발은 하지 않아)" · "차가 뒤집힌거는 좀 찌그려져 보여야" · "규칙적으로 줄서듯이 배치하지 않았으면"
//   · "유저가 가지 못하는 먼쪽에는 뒤집히거나 멈춰있는 커다란 트럭같은것도 넣어줘"
//  승용차 모델(env_models.js paintCar, 0.045 m)·트럭(여기서 0.09 m로 칠함)을 0.09 m 격자로 다시 뽑으며 돌림:
//  뒤집힘(지붕 짓눌림)·옆으로 누움·지붕 짓눌림·타 버린 뼈대·앞이 처박힘·두 대 겹침, 트럭은 서 있음·뒤집힘·옆으로 누움·낭떠러지에 걸쳐 기울어짐·꺾인 트레일러.
//  깨진 유리는 비우고, 패인 자국·그을음·녹을 칠함. 걷는 길 뒤쪽 끝에 걸친 승용차 몇 대는 올라설 수 있는 장애물(stage.solid). 트럭은 모두 갈 수 없는 길 뒤 멀리
import { CAVERN as C, LANE } from './config.js';
import { VoxGrid, hash3 } from './voxel.js';
import { grid, shadeC, mixC, vnoise } from './env.js';
import { paintCar } from './env_models.js';

const W = C.wrecks, T = C.wrecks.trucks;
const GLASS = new Set([0x1e2630, 0x3a4a56]);
const cache = new Map();
// 원본 모델: { g, w, h, d, res(m), roof(지붕이 시작하는 칸 높이) }
function srcCar(i, burnt) {
  const k = 'car' + i + (burnt ? 'b' : '');
  if (!cache.has(k)) { const g = new VoxGrid(88, 33, 40); paintCar(g, i, burnt); cache.set(k, { g, w: 88, h: 33, d: 40, res: .045, roof: 17 }); }
  return cache.get(k);
}
const box3 = (g, x0, y0, z0, x1, y1, z1, f) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const c = typeof f === 'function' ? f(x, y, z) : f; if (c !== undefined) g.set(x, y, z, c); } };
// 트럭 칠하기 (0.09 m 칸, 앞 = +x): kind box(상자 트럭) · tanker(탱크로리) · trailer(세미 트레일러만) · cab(트랙터 머리만)
function srcTruck(kind, ci) {
  const k = 'truck' + kind + ci;
  if (cache.has(k)) return cache.get(k);
  const P = T.paint, body = P.body[ci % P.body.length], cabC = P.cab[ci % P.cab.length];
  const len = kind === 'cab' ? 30 : kind === 'trailer' ? 118 : kind === 'tanker' ? 104 : 84, w = 27, h = 38;
  const g = new VoxGrid(len, h, w), cabX = kind === 'trailer' ? len : len - 27;   // 머리(앞 27칸 = 2.4 m) 시작 x
  const n = (x, y, z, sd) => vnoise(x * .11, y * .13 + z * .09, sd + ci * 7);
  const rust = (c, x, y, z) => (n(x, y, z, 1) > .66 ? mixC(c, P.rust, .7) : n(x, y, z, 2) < .2 ? shadeC(c, .7) : c);
  // 바퀴 (반지름 5칸) — 축 x 목록
  const axles = kind === 'cab' ? [6, 22] : kind === 'trailer' ? [12, 24] : kind === 'tanker' ? [10, 22, len - 20] : [10, 22, len - 20];
  for (const ax of axles) for (let x = ax - 5; x <= ax + 5; x++) for (let y = 0; y <= 10; y++) { const d = Math.hypot(x - ax, y - 5); if (d > 5.2) continue; for (const z of [0, 1, 2, w - 3, w - 2, w - 1]) g.set(x, y, z, d < 2.2 && (z === 0 || z === w - 1) ? P.hub : (x + y) % 4 ? P.tire : 0x262422); }
  // 차대 (긴 쇠틀)
  const cx0 = kind === 'cab' ? 0 : 2, cx1 = kind === 'trailer' ? len - 8 : len - 1;
  box3(g, cx0, 6, 6, cx1, 8, 8, P.frame); box3(g, cx0, 6, w - 9, cx1, 8, w - 7, P.frame);
  if (kind !== 'trailer' && kind !== 'tanker') { /* 상자·머리는 아래 칠함 */ }
  // 짐칸
  if (kind === 'box' || kind === 'trailer') {
    const x1 = kind === 'trailer' ? len - 1 : cabX - 2;
    box3(g, kind === 'trailer' ? 0 : 1, 9, 1, x1, h - 2, w - 2, (x, y, z) => {
      const shell = x === 0 || x === x1 || y === 9 || y === h - 2 || z === 1 || z === w - 2;
      if (!shell) return 0x1a1714;   // 속을 채움 (속 빈 껍질은 돌리면 안쪽 면이 잔뜩 생겨 느림)
      let c = body;
      if (x % 7 === 0 && (z === 1 || z === w - 2)) c = shadeC(body, .78);          // 옆판 골
      if (y > h - 4) c = shadeC(body, .88);
      if (x === 0 && (z === Math.floor(w / 2))) c = P.frame;                       // 뒷문 가운데 이음
      return rust(c, x, y, z);
    });
  }
  if (kind === 'tanker') {   // 원통 탱크 (반지름 11칸, 중심 높이 21)
    for (let x = 1; x < cabX - 2; x++) for (let y = 9; y < h; y++) for (let z = 0; z < w; z++) {
      const d = Math.hypot(y - 21, z - (w - 1) / 2); if (d > 11.3) continue;
      let c = x % 16 < 1 ? shadeC(P.tank, .7) : P.tank; if (y < 14) c = shadeC(c, .8);
      g.set(x, y, z, rust(c, x, y, z));
    }
    box3(g, 20, 32, 10, 24, 33, 16, P.frame);   // 위 뚜껑
  }
  // 머리 (운전석)
  if (kind !== 'trailer') {
    const x0 = kind === 'cab' ? 0 : cabX;
    box3(g, x0, 9, 1, len - 1, 30, w - 2, (x, y, z) => {
      const inner = x > x0 && x < len - 1 && y > 9 && y < 30 && z > 1 && z < w - 2;
      if (inner) return x < len - 3 && y < 19 ? 0x1a1816 : undefined;   // 아래쪽 속은 채움 (창 안쪽만 비움)
      const front = x === len - 1, side = z === 1 || z === w - 2;
      let c = cabC;
      if (front && y >= 20 && y <= 28 && z > 3 && z < w - 4) c = 0x1e2630;                     // 앞 유리
      else if (side && y >= 20 && y <= 27 && x > len - 12 && x < len - 2) c = 0x3a4a56;         // 옆 창
      else if (front && y >= 11 && y <= 17) c = (y + z) % 2 ? P.grille : 0x1a1a1a;              // 그릴
      else if (front && y < 11) c = P.frame;                                                    // 범퍼
      return GLASS.has(c) ? c : rust(c, x, y, z);
    });
    if (kind === 'cab') box3(g, 4, 9, 4, 6, h - 3, 6, P.frame);   // 배기관
  }
  const m = { g, w: len, h, d: w, res: .09, roof: kind === 'trailer' ? h : 20, flipK: T.flipCrush, outS: T.s };
  cache.set(k, m); return m;
}
const rad = d => d * Math.PI / 180;
// 차 하나의 자세: 차 가운데 바닥 기준(m) 좌표 → 돌린 좌표. 반환 = { fwd(p), inv(q) }
function poseOf(shape, yaw, tilt = 0) {
  const cy = Math.cos(rad(yaw)), sy = Math.sin(rad(yaw));
  let roll = rad(tilt), pitch = 0;
  if (shape === 'flip') roll += Math.PI; else if (shape === 'side') roll += Math.PI / 2; else if (shape === 'nose') pitch = -rad(W.nosePitch); else if (shape === 'tip') pitch = -rad(T.tipPitch);
  const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = ([x, y, z]) => {
    let a = y * cr - z * sr, b = y * sr + z * cr; y = a; z = b;           // 옆으로 굴림 (x축)
    a = x * cp - y * sp; b = x * sp + y * cp; x = a; y = b;               // 앞뒤로 기울임 (z축)
    return [x * cy + z * sy, y, -x * sy + z * cy];                         // 돌림 (y축)
  };
  const inv = ([x, y, z]) => {
    let a = x * cy - z * sy, b = x * sy + z * cy; x = a; z = b;
    a = x * cp + y * sp; b = -x * sp + y * cp; x = a; y = b;
    a = y * cr + z * sr; b = -y * sr + z * cr; y = a; z = b;
    return [x, y, z];
  };
  return { fwd, inv };
}
// 짓눌린 지붕: 원래 높이 y(칸) → 눌린 높이, 그 반대 (R = 지붕이 시작하는 칸)
const squash = (y, k, R) => (y < R ? y : R + (y - R) * k);
const unsquash = (y, k, R) => (y < R ? y : R + (y - R) / k);

// 한 대를 격자에 그림 → ch.add. base: 바닥 높이(m), 반환 = 차 윗면 높이(m, 겹쳐 쌓기용)
function carAt(ch, x, y0, z, shape, yaw, ci, seed, lift = 0, src = null) {
  const burnt = shape === 'burnt', crushed = shape === 'crush' || shape === 'stackBase';
  src ??= srcCar(ci, burnt);
  const K0 = crushed ? W.crushK : shape === 'flip' ? (src.flipK ?? W.flipCrush) : 1;        // 뒤집힌 차도 무게에 지붕이 짓눌림 (사용자 "뒤집힌거는 좀 찌그려져 보여야")
  const kAt = sx => (K0 >= 1 ? 1 : Math.max(.15, K0 * (1 + W.crushVar * (vnoise(sx * .07, 3, seed) - .5) * 2)));   // 앞뒤로 고르지 않게 눌림
  const bend = (hash3(seed, 1, 2) - .5) * 2 * W.bend * .045 / src.res, bendAt = sx => bend * Math.sin(Math.PI * Math.min(1, Math.max(0, sx / SW)));   // 차체가 활처럼 휨
  const tilt = shape === 'side' || shape === 'nose' || shape === 'tip' ? 0 : (src.res > .05 ? .4 : 1) * (hash3(seed, 5, 7) - .5) * 2 * W.tilt;   // 비스듬히 기움
  const { fwd, inv } = poseOf(shape === 'stackBase' ? 'crush' : shape, yaw, tilt), s = src.outS ?? W.s;   // 트럭은 멀어서 굵은 칸
  const SW = src.w, SH = src.h, SD = src.d, SRC = src.res, RF = src.roof;
  // 원래 상자(가운데 바닥 원점, m)의 여덟 꼭짓점을 돌려 범위를 구함
  const hx = SW * SRC / 2, hz = SD * SRC / 2, hy = (squash(SH, K0, RF) + Math.abs(bend)) * SRC;
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const cx of [-hx, hx]) for (const cy of [-Math.abs(bend) * SRC, hy]) for (const cz of [-hz, hz]) { const p = fwd([cx, cy, cz]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } }
  const gw = Math.ceil((hi[0] - lo[0]) / s) + 1, gh = Math.ceil((hi[1] - lo[1]) / s) + 1, gd = Math.ceil((hi[2] - lo[2]) / s) + 1;
  const g = grid(gw, gh, gd);
  let minIy = 1e9;
  for (let ix = 0; ix < gw; ix++) for (let iy = 0; iy < gh; iy++) for (let iz = 0; iz < gd; iz++) {
    const q = inv([lo[0] + (ix + .5) * s, lo[1] + (iy + .5) * s, lo[2] + (iz + .5) * s]);
    const sx = Math.floor(q[0] / SRC + SW / 2), sz = Math.floor(q[2] / SRC + SD / 2), sy = Math.floor(unsquash(q[1] / SRC - bendAt(sx), kAt(sx), RF));
    let c = src.g.get(sx, sy, sz);
    if (c < 0) continue;
    const h = hash3(sx >> 1, sy >> 1, (sz >> 1) + seed);
    if (GLASS.has(c)) { if (h < W.glassGone) continue; }                  // 깨진 유리
    else if (h < W.dent && sy > 6) continue;                                // 패인 자국·떨어진 판
    const n = vnoise(sx * .12, sy * .15 + sz * .07, seed + 3);
    if (!burnt) { if (n > 1 - W.soot * .5) c = shadeC(c, .45); else if (n < .25) c = mixC(c, 0x5e3a24, .6); c = mixC(c, 0x5a5048, .35); }   // 그을음·녹·흙먼지로 빛바램
    g.set(ix, iy, iz, c); if (iy < minIy) minIy = iy;
  }
  // 실제로 칠한 가장 낮은 칸이 바닥에 닿게 (처박힌 차는 더 박힘 — 바닥 아래 칸은 잘라냄)
  const sink = shape === 'nose' ? W.nsink : 0, cut = Math.round(sink / s);
  if (cut) for (let ix = 0; ix < gw; ix++) for (let iy = minIy; iy < minIy + cut; iy++) for (let iz = 0; iz < gd; iz++) g.set(ix, iy, iz, -1);
  const baseY = y0 + lift - (minIy + cut) * s;
  ch.add(g, s, x + lo[0], baseY, z + lo[2], { seed: seed | 0, bottom: false });
  let top = 0; for (let ix = 0; ix < gw; ix++) for (let iy = gh - 1; iy > top; iy--) for (let iz = 0; iz < gd; iz++) if (g.get(ix, iy, iz) >= 0) { top = iy; break; }
  return baseY + (top + 1) * s;
}
// 돌린 차의 앞뒤(z) 반폭 (m)
const zHalf = (yaw, hx = 1.98, hz = .9) => hx * Math.abs(Math.sin(rad(yaw))) + hz * Math.abs(Math.cos(rad(yaw)));

// 장식 만들기 (cavern_dress.js buildCavernDress가 부름 — ctx.c.near 청크, ctx.Y(x) 바닥 높이)
export function buildCavernWrecks(ctx) {
  for (let [x, z, shape, yaw, ci, solid] of W.list) {
    const y = ctx.Y(x), seed = Math.floor(x * 31);
    if (!solid) z = Math.min(z, LANE.zMin - .15 - zHalf(yaw));                // 장식 차는 걷는 길 밖으로
    if (shape === 'stack') { const top = carAt(ctx.c.near, x, y, z, 'stackBase', yaw, (ci + 3) % 7, seed); carAt(ctx.c.near, x + .2, y, z + .05, 'flip', yaw + 12, ci, seed + 7, top - y - .05); }
    else carAt(ctx.c.near, x, y, z, shape, yaw, ci, seed);
  }
  // 트럭 (갈 수 없는 길 뒤 멀리): [x, z, 종류, 자세, 돌림(도), 색] — 자세 up 멈춰 섬 · flip 뒤집힘 · side 옆으로 누움 · tip 낭떠러지 끝에 걸쳐 앞으로 기울어짐
  //  종류 semi = 꺾인 세미 트레일러(트레일러 + 머리가 따로 꺾임)
  for (const [x, z, kind, pose, yaw, ci] of T.list) {
    const y = ctx.Y(x), seed = Math.floor(x * 17) + 5;
    if (kind === 'semi') {   // 꺾임: 트레일러 뒤 + 앞에 머리가 jack도 꺾여 붙음
      const a = rad(yaw), L = 118 * .09 / 2;
      carAt(ctx.c.near, x, y, z, pose, yaw, 0, seed, 0, srcTruck('trailer', ci));
      const hx = x + Math.cos(a) * (L + .6), hz = z - Math.sin(a) * (L + .6), b = yaw + T.jack, hb = rad(b);
      carAt(ctx.c.near, hx + Math.cos(hb) * 1.5, y, hz - Math.sin(hb) * 1.5, pose === 'tip' ? 'up' : pose, b, 0, seed + 3, 0, srcTruck('cab', ci));
    } else carAt(ctx.c.near, x, y, z, pose, yaw, 0, seed, 0, srcTruck(kind, ci));
  }
}
// 판정: 걷는 길에 걸친 차는 stage.solid 칸 (높이는 그 층 바닥 위 m — level.js heightAt이 층 높이를 더함)
export function cavernWreckSolids(stage) {
  const hx = 1.98, hz = .9;   // 승용차 반길이·반폭(m)
  for (const [x, z, shape, yaw, , solid] of W.list) {
    if (!solid) continue;
    const h = W.solidH[shape] ?? 1.3;
    const x0 = Math.floor(x - hx * Math.abs(Math.cos(rad(yaw))) - hz * Math.abs(Math.sin(rad(yaw))) + .35), x1 = Math.floor(x + hx * Math.abs(Math.cos(rad(yaw))) + hz * Math.abs(Math.sin(rad(yaw))) - .35);
    const z0 = Math.floor(z - zHalf(yaw) + .3), z1 = Math.floor(z + zHalf(yaw) - .3);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) stage.solid.set(cx + ',' + cz, h);
  }
}
