// [indoorvis] 육포 공장 분위기 장식 (2026-12-03 기획 "게임 전체적으로 비주얼을 개선 · 각 지역의 컨셉에 충실") — 판정 없음
//  원화(docs/art/meatfactory/s2v2_processing·s3v2_floors)와 비교해 비어 있던 것: 불빛 색의 대비(전부 노란 작업등뿐), 김·연기(공장이 살아 있는 느낌),
//  '인간 육포를 만드는 곳'이라는 이야기 소품. 그래서
//  ① 훈연로: 뒤쪽 띠에 녹슨 철판 화덕 — 열린 문 안이 주황으로 이글거리고(빛나는 정점색, 일렁임) 육포 줄이 실루엣으로 걸림,
//     문 앞 바닥에 주황 빛 웅덩이(더하기 혼합), 굴뚝이 화면 위로 빠져나가며 그을음 연기, 문 옆엔 땔감 대신 잘린 팔다리 더미
//  ② 김 배관: 뒤 난간 앞 세로 관이 박자마다 '푸쉭' 하얀 김을 뿜음
//  ③ 바닥 배수구: 더운 핏물에서 옅은 김이 낮게 피어오름
// 자리는 조립된 배치(lay)에서 계산 (우리·구덩이·경사로·장식 묶음·갈고리 레일·철망 토막 자리는 피함). 바닥 장식(factory_floor.js)이 이 자리를 비워 둠.
// 수치 config.js FACTORY_ATMOS
import { FACTORY_ATMOS, FACTORY_CAGE, FACTORY_PROPS } from './config.js';
import { VoxGrid, FACES, MeshBuilder, hash3, hexToRgb } from './voxel.js';
import { Chunks, chunkVisible, shadeC, mixC, vnoise } from './env.js';
import { mat4 } from './math.js';

const A = FACTORY_ATMOS;
// 색 (흙빛·녹·그을음 — 선명한 건 불빛과 피뿐)
const BRICK = 0x5a3a2c, BRICK_D = 0x45291f, MORTAR = 0x2a221e, SOOT = 0x1c1816, RIVET = 0x8a7e72, FRAME = 0x34302c;
const RUST = 0x6e442c, RUST_D = 0x4a2e20, RUST_L = 0x86583a, IRON = 0x4e4a46, IRON_D = 0x34302d, IRON_L = 0x6c665e;
const JERKY = 0x4a1812, JERKY_D = 0x30100c, BLOOD = 0x8e1214, BLOOD_D = 0x5a0c0e, DIAL = 0xb8ac90, BONE = 0xbfae8c;
const SKIN = [0xb89e8e, 0xa8826a, 0x9c8a74], CUT = 0xa8181c;
const hv = (x, y, z, s = 0) => hash3(x * 7 + s, y * 13 + 3, z * 5 + 11);
const rustC = seed => (x, y, z) => { const n = vnoise((x + seed) * .25, (y + z) * .25, 9); return hv(x, y, z, seed) < .1 ? RUST_D : n > .62 ? RUST : n > .45 ? mixC(RUST_D, IRON, .5) : hv(x, y, z, seed + 1) < .25 ? IRON_D : IRON; };
const box = (g, x0, y0, z0, x1, y1, z1, c) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.set(x, y, z, typeof c === 'function' ? c(x, y, z) : c); };
function rod(g, x0, y0, z0, x1, y1, z1, r, col) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 2) + 1;
  for (let i = 0; i <= n; i++) { const t = i / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t, cz = z0 + (z1 - z0) * t;
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++)
      if ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r + .25) g.set(x, y, z, typeof col === 'function' ? col(x, y, z, t) : col); }
}

// ---------------------------------------------------------------- 자리
// 돌려줌: { smokers: [{ x(왼쪽 끝), y, w }], vents: [{ x, y }], blocked(x, z, m) — 바닥 장식이 피할 자리 }
export function atmosSpots(lay, elev, viewMin = FACTORY_PROPS.viewMinX) {
  const S = A.smoker, C = FACTORY_CAGE, P = FACTORY_PROPS, fin = lay.finale, endX = fin ? fin.a : lay.L;
  const floorY = x => { const q = lay.ramps.find(q => x >= q.a && x < q.b); return q ? Math.min(q.from, q.to) : elev(x); };
  const fences = []; for (let x = 3; x < endX - P.fenceLen; x += P.fenceEvery) fences.push([x, x + P.fenceLen]);
  const flat = (a, b) => { const y = floorY(a); for (let x = a; x <= b; x += .25) if (Math.abs(floorY(x) - y) > .01) return false; return true; };
  const clear = (a, b, fence = true) => a > viewMin && b < endX - .5 && flat(a, b)
    && !lay.pits.some(p => b > p.a - .6 && a < p.b + .6) && !lay.ramps.some(q => b > q.a - .5 && a < q.b + .5)
    && !lay.cages.some(c => b > c.x - C.w / 2 - .3 && a < c.x + C.w / 2 + .3)
    && !(lay.lines ?? []).some(l => [l.x0, l.x1].some(x => b > x - 1 && a < x + 1))
    && !lay.decor.some(d => d.side === 'back' && b > d.x - 2 && a < d.x + 2.6)
    && !(lay.hooks ?? []).some(h => b > h.a - .3 && a < h.b + .3)
    && !(fence && fences.some(([f0, f1]) => b > f0 - .2 && a < f1 + .2));
  const smokers = [], vents = [], W = S.w + (S.fuel ? 1.1 : 0);
  for (let x = Math.max(viewMin + 1, S.first); x < endX - W - 1;) {
    if (clear(x - .2, x + W + .2)) { smokers.push({ x, y: floorY(x), w: S.w }); x += S.every; } else x += .5;
  }
  const V = A.vent, nearSmoker = x => smokers.some(s => x > s.x - 1.5 && x < s.x + W + 1.5);
  for (let x = Math.max(viewMin + 1, V.first); x < endX - 1;) {
    if (clear(x - .3, x + .5, false) && !nearSmoker(x)) { vents.push({ x, y: floorY(x) }); x += V.every; } else x += .5;
  }
  const blocked = (x, z, m = 0) => (z < -4.4 + m && smokers.some(s => x > s.x - .3 - m && x < s.x + W + .3 + m))
    || (z < -5.5 + m && vents.some(v => Math.abs(x - v.x) < .5 + m));
  return { smokers, vents, blocked };
}

// ---------------------------------------------------------------- 훈연로 모델 (복셀 S.vox, 원점 = 뒤 왼쪽 아래)
function smokerGrid() {
  const S = A.smoker, s = S.vox, W = Math.round(S.w / s), H = Math.round(S.h / s), DB = Math.round(S.d / s), D = DB + 14, g = new VoxGrid(W, H, D);
  const plate = rustC(3);
  const fz = DB - 1, ox0 = 8, ox1 = W - 9, oy0 = 5, oy1 = H - 9;   // 앞면 z · 문 구멍 x·y 범위
  // 벽돌 받침 (두 줄)
  box(g, 0, 0, 0, W - 1, 1, fz, (x, y, z) => ((x + (y & 1) * 2) % 4 === 0 || z % 5 === 0 && y === 1) ? MORTAR : hv(x, y, z) < .3 ? BRICK_D : BRICK);
  // 몸통 (두께 2칸 철판, 속은 빔) — 판 이음·리벳·위쪽 그을음·문 위 그을음 줄기
  const body = (x, y, z) => {
    const seam = x % 8 === 1 || y % 9 === 2, rv = x % 8 === 1 && y % 9 === 2;
    let c = rv ? RIVET : seam ? shadeC(plate(x, y, z), .78) : plate(x, y, z);
    const soot = Math.max(0, (y - (H - 11)) / 9) + (x >= ox0 - 1 && x <= ox1 + 1 && y > oy1 ? .55 + (y - oy1) * .06 : 0);
    if (soot > 0) c = mixC(c, SOOT, Math.min(.9, soot));
    if (y < 6 && hv(x, y, z, 5) < .12) c = BLOOD_D;                                                  // 밑동에 튄 묵은 피
    return c;
  };
  for (let z = 1; z <= fz; z++) for (let y = 2; y <= H - 3; y++) for (let x = 1; x <= W - 2; x++) {
    const wall = x < 3 || x > W - 4 || y < oy0 - 1 || y > H - 6 || z < 3 || z > fz - 2;
    if (!wall) continue;
    if (z > fz - 2 && x >= ox0 && x <= ox1 && y >= oy0 && y <= oy1) continue;                       // 문 구멍
    g.set(x, y, z, body(x, y, z));
  }
  box(g, 0, H - 2, 0, W - 1, H - 1, fz + 1, (x, y, z) => mixC(IRON_D, SOOT, .5 + hv(x, y, z) * .3));   // 지붕 (한 칸 내민 덮개)
  // 문틀 (앞으로 한 칸 튀어나온 두꺼운 쇠 테 + 리벳)
  for (let y = oy0 - 1; y <= oy1 + 1; y++) for (let x = ox0 - 1; x <= ox1 + 1; x++) {
    if (x >= ox0 && x <= ox1 && y >= oy0 && y <= oy1) continue;
    g.set(x, y, fz + 1, (x + y) % 4 === 0 ? RIVET : mixC(FRAME, SOOT, y > oy1 ? .5 : .15));
  }
  // 문짝: 왼쪽 경첩에서 약 70° 열림 (안쪽 면은 그을음)
  const dw = ox1 - ox0 + 1;
  for (let t = 0; t < dw; t++) {
    const lx = ox0 - 1 - Math.round(t * .34), lz = fz + 2 + Math.round(t * .94);
    for (let y = oy0; y <= oy1; y++) for (const dz of [0, 1]) g.set(lx, y, lz - dz, t === dw - 1 || y === oy0 || y === oy1 || (y - oy0) % 6 === 0 ? FRAME : mixC(plate(lx, y, lz), SOOT, dz ? .2 : .65));
    if (t === dw - 3) for (let y = oy0 + 7; y <= oy0 + 10; y++) g.set(lx + 1, y, lz, IRON_L);       // 걸쇠 손잡이
  }
  // 속: 쇠막대 두 줄에 걸린 인간 육포 (불빛 앞 실루엣)
  for (const [ry, rz, sh] of [[oy1 - 2, 6, 0], [oy1 - 9, 8, 1]]) {
    box(g, 3, ry, rz, W - 4, ry, rz, IRON_D);
    for (let x = 4 + sh; x < W - 4; x += 2) {
      const L = 4 + Math.floor(hv(x, ry, rz) * 4), c = hv(x, ry, 2) < .35 ? JERKY_D : JERKY;
      for (let k = 1; k <= L; k++) g.set(x, ry - k, rz, k === L ? JERKY_D : c);
    }
  }
  // 오른쪽 압력계 + 밸브 바퀴, 문턱 아래로 흘러내린 핏물·기름
  const gx = ox1 + 4, gy = oy1 - 4;
  box(g, gx - 1, gy - 1, fz + 1, gx + 1, gy + 1, fz + 1, DIAL); g.set(gx, gy, fz + 2, SOOT); g.set(gx + 1, gy + 1, fz + 2, SOOT);
  for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2; g.set(gx + Math.round(Math.cos(t) * 2), gy - 7 + Math.round(Math.sin(t) * 2), fz + 1, a % 3 ? RUST : RUST_L); }
  g.set(gx, gy - 7, fz + 1, IRON_L);
  for (let x = ox0; x <= ox1; x++) if (hv(x, 1, 3) < .4) for (let y = oy0 - 1; y > oy0 - 3 - hv(x, 2, 2) * 3; y--) g.set(x, y, fz + 1, hv(x, y, 1) < .5 ? BLOOD : BLOOD_D);
  return { g, W, H, D, DB, fz, ox0, ox1, oy0, oy1 };
}
// 굴뚝 (4칸 관 + 이음 띠 + 위 갓), 원점 = 관 아래 왼쪽 뒤
function chimneyGrid(len) {
  const s = A.smoker.vox, n = Math.round(len / s), g = new VoxGrid(6, n + 2, 6), c = rustC(11);
  for (let y = 0; y < n; y++) {
    const ring = y % 12 === 0, top = Math.min(1, Math.max(0, (y - n * .55) / (n * .45)));
    for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) {
      const inner = x >= 1 && x <= 4 && z >= 1 && z <= 4;
      if (!inner && !ring) continue;
      g.set(x, y, z, ring ? IRON_L : mixC(c(x, y, z), SOOT, top * .85));
    }
  }
  box(g, 0, n, 0, 5, n + 1, 5, SOOT);
  return g;
}
// 문 옆 땔감: 잘린 팔다리 더미 (단면 붉게·뼈)
function fuelGrid(seed) {
  const g = new VoxGrid(18, 10, 14), s = .06;
  for (let i = 0; i < 6; i++) {
    const y = 1.5 + (i >> 1) * 2.2, z0 = 2 + hv(i, 1, seed) * 8, x0 = 1 + hv(i, 2, seed) * 3, len = 10 + hv(i, 3, seed) * 4, sk = SKIN[i % 3];
    const x1 = Math.min(16, x0 + len), z1 = z0 + (hv(i, 4, seed) - .5) * 4;
    rod(g, x0, y, z0, x1, y + (hv(i, 5, seed) - .5), z1, 1.15, (x, yy, z, t) => t > .93 ? (hv(x, yy, z) < .4 ? BONE : CUT) : hv(x, yy, z, i) < .08 ? BLOOD_D : sk);
  }
  box(g, 0, 0, 0, 17, 0, 13, (x, y, z) => vnoise(x * .3 + seed, z * .3, 4) > .45 ? BLOOD_D : -2);
  return { g, s };
}

// ---------------------------------------------------------------- 김 배관 모델 (복셀 .06, 원점 = 아래 가운데)
function ventGrid(h) {
  const s = .06, n = Math.round(h / s), g = new VoxGrid(7, n + 4, 7), c = rustC(21);
  box(g, 0, 0, 0, 6, 1, 6, IRON_D);                                                     // 바닥 판
  box(g, 2, 2, 2, 4, n, 4, c);                                                          // 세로 관
  for (const y of [8, Math.round(n * .55)]) box(g, 1, y, 1, 5, y + 1, 5, IRON_L);       // 플랜지
  box(g, 2, n, 2, 4, n + 2, 6, c);                                                      // 앞으로 꺾인 끝
  box(g, 2, n + 3, 5, 4, n + 3, 6, SOOT);                                               // 위로 뚫린 구멍
  for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI * 2; g.set(3 + Math.round(Math.cos(t) * 2), Math.round(n * .4) + Math.round(Math.sin(t) * 2), 6, a & 1 ? RUST : RUST_L); }   // 밸브 바퀴
  return { g, s, top: (n + 4) * s, nozzleZ: 5.5 * s - 3.5 * s };
}

// ---------------------------------------------------------------- 만들기
export function buildFactoryAtmos(r, lay, elev, spots) {
  const S = A.smoker, s = S.vox, ch = new Chunks(8), smokers = [], vents = [];
  const sm = smokerGrid(), chim = chimneyGrid(S.chimney - S.h);
  for (const sp of spots.smokers) {
    const ox = sp.x, oy = sp.y, oz = S.z;
    ch.add(sm.g, s, ox, oy, oz, { jitter: .1 });
    const cx = ox + (sm.W - 10) * s, cz = oz + 3 * s;
    ch.add(chim, s, cx, oy + sm.H * s, cz, { jitter: .08 });
    if (S.fuel) { const f = fuelGrid(Math.round(ox * 3)); ch.add(f.g, f.s, ox + S.w + .05, oy, oz + S.d + .05, { jitter: .1 }); }
    // 속 불빛: 안쪽 다섯 면 (아래 밝은 주황 → 위 어두운 붉은빛), 빛을 받지 않는 정점색
    const gm = new MeshBuilder(), [lo, hi] = S.glow, e = .006;
    const X0 = ox + 3 * s + e, X1 = ox + (sm.W - 3) * s - e, Y0 = oy + (sm.oy0 - 1) * s + e, Y1 = oy + (sm.H - 5) * s - e, Z0 = oz + 3 * s + e, Z1 = oz + (sm.fz - 1) * s;
    const sh = (yy) => { const t = (yy - Y0) / (Y1 - Y0); return [lo[0] + (hi[0] - lo[0]) * t, lo[1] + (hi[1] - lo[1]) * t, lo[2] + (hi[2] - lo[2]) * t]; };
    const vq = (f, x, y, z, sx, sy, sz, ys) => { const b = gm.n; gm.quad(f, x, y, z, sx, sy, sz, [1, 1, 1]); for (let i = 0; i < 4; i++) { const c = sh(ys[i]); gm.col[(b + i) * 3] = c[0]; gm.col[(b + i) * 3 + 1] = c[1]; gm.col[(b + i) * 3 + 2] = c[2]; gm.col2[(b + i) * 3] = c[0]; gm.col2[(b + i) * 3 + 1] = c[1]; gm.col2[(b + i) * 3 + 2] = c[2]; } };
    vq(FACES[4], X0, Y0, Z0, X1 - X0, Y1 - Y0, 0, [Y0, Y0, Y1, Y1]);                     // 뒤 안벽 (+z를 봄)
    vq(FACES[2], X0, Y0, Z0, X1 - X0, 0, Z1 - Z0, [Y0, Y0, Y0, Y0]);                     // 바닥 (가장 밝게 — 숯불)
    vq(FACES[0], X0, Y0, Z0, 0, Y1 - Y0, Z1 - Z0, [Y0, Y1, Y1, Y0]);                     // 왼쪽 안벽
    vq(FACES[1], X1, Y0, Z0, 0, Y1 - Y0, Z1 - Z0, [Y0, Y0, Y1, Y1]);                     // 오른쪽 안벽
    vq(FACES[3], X0, Y1, Z0, X1 - X0, 0, Z1 - Z0, [Y1, Y1, Y1, Y1]);                     // 천장
    for (let i = 0; i < 9; i++) { const bx = X0 + .1 + hv(i, 1, ox | 0) * (X1 - X0 - .3), bz = Z0 + .05 + hv(i, 2, ox | 0) * (Z1 - Z0 - .2), bs = .08 + hv(i, 3, ox | 0) * .08; for (const f of FACES) gm.quad(f, bx, Y0, bz, bs, bs * .6, bs, [1.25, .8, .35]); }   // 숯 덩이
    const glow = gm.build(r); glow.noShadow = true;
    // 바닥 빛 웅덩이 (문 앞, 더하기 혼합) — 빛 세기를 정점색으로
    const pm = new MeshBuilder(), [hw, len] = S.pool, pcx = ox + (sm.ox0 + sm.ox1 + 1) / 2 * s, pz0 = oz + (sm.fz + 1) * s, nx = 14, nz = 9;
    const I = (x, z) => { const u = (x - pcx) / hw, v = (z - pz0) / len; return Math.exp(-(u * u * 2.4 + v * v * 2.6)) * Math.min(1, 1.3 - v * .3); };
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const x0 = pcx - hw + 2 * hw * i / nx, x1 = pcx - hw + 2 * hw * (i + 1) / nx, z0 = pz0 + len * k / nz, z1 = pz0 + len * (k + 1) / nz;
      const sh4 = [I(x0, z0), I(x0, z1), I(x1, z1), I(x1, z0)]; if (Math.max(...sh4) < .02) continue;
      pm.quad(FACES[2], x0, oy + .02, z0, x1 - x0, 0, z1 - z0, lo, lo, 0, sh4);
    }
    const pool = pm.build(r); pool.noShadow = true;
    smokers.push({ x: ox, y: oy, glow, pool, ph: hv(ox | 0, 1, 1) * 6.28, door: [pcx, oy + (sm.oy0 + 1) * s, pz0], lip: oy + (sm.oy1 + 1) * s, top: [cx + 3 * s, oy + S.chimney, cz + 3 * s] });
  }
  const vg = ventGrid(A.vent.h);
  for (const v of spots.vents) { ch.add(vg.g, vg.s, v.x - 3.5 * vg.s, v.y, A.vent.z - 3.5 * vg.s, { jitter: .08 }); vents.push({ x: v.x, y: v.y, top: [v.x, v.y + vg.top, A.vent.z + 2 * vg.s], ph: hv(v.x | 0, 3, 3) * 9 }); }
  // 배수구 (factory.js 바닥과 같은 규칙)
  const fin = lay.finale, XE = fin ? fin.a : lay.L + 4, drains = [];
  const pitAt = x => lay.pits.find(p => x >= p.a && x < p.b), rampAt = x => lay.ramps.find(q => x >= q.a && x < q.b);
  const beltIn = (x, z) => lay.belts.some(b => x >= b.a && x < b.b && z >= b.z0 && z < b.z1 + 1);
  for (let x = -15; x < XE - 2; x += 5.5) {
    const gx = Math.round(x * 2) / 2, gz = (Math.round(x) & 1) ? .5 : 2.5;
    if (!pitAt(gx - .5) && !pitAt(gx + 1.5) && !rampAt(gx) && !rampAt(gx + 1) && !beltIn(gx, gz) && !beltIn(gx + 1, gz + .75)) drains.push({ x: gx + .5, y: elev(gx), z: gz + .37, ph: hv(gx * 2 | 0, 4, 4) });
  }
  const chunks = ch.build(r);
  for (const c of chunks) { c.y = elev((c.x0 + c.x1) / 2); }
  return { chunks, smokers, vents, drains, buf: new Float32Array(600 * 7), faces: ch.faces };
}
export function disposeFactoryAtmos(r, at) {
  if (!at) return;
  for (const c of at.chunks) r.deleteMesh(c.mesh);
  for (const s of at.smokers) { r.deleteMesh(s.glow); r.deleteMesh(s.pool); }
}

// ---------------------------------------------------------------- 그리기 (drawFactoryFloor에서 매 프레임)
const IDM = mat4.create(), GT = new Float32Array(4), PT = new Float32Array(4);
export function drawFactoryAtmos(r, game) {
  const at = game.stage?.floorDecor?.atmos; if (!at) return;
  const cx = game.camX, cy = game.camY ?? 0, t = game.time, lite = r.software, LT = A.lite, vh = (game.viewHalf ?? 10) + 4;
  const near = (x, y) => Math.abs(x - cx) < vh && Math.abs(y - cy) < 9;
  for (const c of at.chunks) if (Math.abs(c.y - cy) < 9 && chunkVisible(c, cx)) r.drawMesh(c.mesh, IDM, null, 0);
  const S = A.smoker, vis = at.smokers.filter(s => near(s.x + 1.2, s.y));
  // 훈연로 불빛 (일렁임) + 바닥 빛 웅덩이
  for (const s of vis) {
    const f = 1 + (Math.sin(t * 9.3 + s.ph) * .5 + Math.sin(t * 15.7 + s.ph * 2) * .3 + Math.sin(t * 3.1 + s.ph) * .2) * S.flick;
    GT[0] = GT[1] = GT[2] = f; GT[3] = -1; r.drawMesh(s.glow, IDM, GT, 0);
    if (!lite || LT.pool) { r.blend = 'add'; PT[0] = PT[1] = PT[2] = 1; PT[3] = -1; r.drawMesh(s.pool, IDM, PT, 0, S.pool[2] * f); r.blend = null; }
  }
}
// 반투명·빛 입자 (연기·김·불티): 깊이를 안 쓰므로 먼 풍경(뒤)까지 다 그린 다음에 — drawFactoryVista 끝에서 부름
export function drawFactoryAtmosFx(r, game) {
  const at = game.stage?.floorDecor?.atmos; if (!at || game.stage.floorDecorOff) return;
  const cx = game.camX, cy = game.camY ?? 0, t = game.time, lite = r.software, LT = A.lite, vh = (game.viewHalf ?? 10) + 4;
  const near = (x, y) => Math.abs(x - cx) < vh && Math.abs(y - cy) < 9;
  const buf = at.buf; let n = 0;
  const put = (x, y, z, sz, c) => { if (n >= 600) return; buf[n * 7] = x; buf[n * 7 + 1] = y; buf[n * 7 + 2] = z; buf[n * 7 + 3] = sz; buf[n * 7 + 4] = c[0]; buf[n * 7 + 5] = c[1]; buf[n * 7 + 6] = c[2]; n++; };
  const vis = at.smokers.filter(s => near(s.x + 1.2, s.y));
  // 굴뚝 연기 (그을음, 반투명 큐브가 떠오르며 커지고 옆으로 흐름)
  if (!lite || LT.smoke) {
    const K = A.smoke;
    for (const s of vis) for (let k = 0; k < K.n; k++) {
      const u = ((t * K.speed + k / K.n + s.ph) % 1 + 1) % 1, w = Math.sin(k * 2.7 + t * .4) * .25;
      const c = [K.col[0] + u * .12, K.col[1] + u * .11, K.col[2] + u * .1];
      put(s.top[0] + u * u * K.drift + w, s.top[1] - .2 + u * K.rise, s.top[2] + Math.cos(k * 1.9) * .2 * u, K.size[0] + (K.size[1] - K.size[0]) * u, c);
    }
    for (const s of vis) for (let k = 0; k < K.leak; k++) {   // 문 위 틈에서 새어 나와 앞면을 타고 오르는 연기
      const u = ((t * K.speed * 1.4 + k / K.leak + s.ph * .7) % 1 + 1) % 1;
      put(s.door[0] + (hv(k, 4, 4) - .5) * 1.0 + u * .3, s.lip + u * 2.2, s.door[2] + .1 + u * .35, .25 + u * .8, [K.col[0] + .06, K.col[1] + .05, K.col[2] + .05]);
    }
  }
  if (n) r.drawInstances(buf, n, A.smoke.a, true);   // 빛을 받지 않는 색 (고품질 화면의 어두운 환경광에선 연기가 배경에 묻혀서)
  n = 0;
  // 김 배관: 박자마다 뿜음 (태어난 시각이 뿜는 구간 안인 입자만)
  if (!lite || LT.vents) {
    const V = A.vent, per = V.burst[0] + V.burst[1], rate = 1.4;
    for (const v of at.vents) {
      if (!near(v.x, v.y)) continue;
      for (let k = 0; k < V.n; k++) {
        const u = ((t * rate + k / V.n) % 1 + 1) % 1, tb = t - u / rate, ph = ((tb + v.ph) % per + per) % per;
        if (ph < V.burst[0]) continue;
        const e = Math.sin(Math.min(1, (ph - V.burst[0]) / V.burst[1]) * Math.PI);
        put(v.top[0] + Math.sin(k * 3.3) * .12 * u + u * .35, v.top[1] + u * V.rise, v.top[2] + u * .25, (V.size[0] + (V.size[1] - V.size[0]) * u) * (.5 + e * .5), V.col);
      }
    }
  }
  if (n) r.drawInstances(buf, n, A.vent.a, true);
  // 배수구 김 (아주 옅고 낮게)
  if (!lite || LT.drain) {
    n = 0; const D = A.drain;
    for (const d of at.drains) {
      if (!near(d.x, d.y)) continue;
      for (let k = 0; k < D.n; k++) { const u = ((t * .22 + k / D.n + d.ph) % 1 + 1) % 1; put(d.x + Math.sin(k * 2.1 + t * .5) * .3, d.y + .1 + u * D.rise, d.z + Math.cos(k * 1.3) * .2, D.size[0] + (D.size[1] - D.size[0]) * u, D.col); }
    }
    if (n) r.drawInstances(buf, n, D.a, true);
  }
  // 불티 (문 앞에서 튀어 오르고 굴뚝 끝에서 날림) — 더하기 혼합
  if (!lite || LT.embers) {
    n = 0; const E = A.embers;
    for (const s of vis) for (let k = 0; k < E.n; k++) {
      const u = ((t * (.5 + hv(k, 1, 1) * .4) + hv(k, 2, s.ph * 9 | 0)) % 1 + 1) % 1, top = k & 1, o = top ? s.top : s.door;
      const j = (hv(k, Math.floor(t * 2 + k), 3) - .5) * .5, b = 1 - u;
      put(o[0] + j + u * (top ? .8 : .2), o[1] + u * (top ? 1.6 : 1.1), o[2] + (top ? 0 : .2 + u * .4), .035 + b * .03, [E.col[0] * b, E.col[1] * b, E.col[2] * b]);
    }
    if (n) { r.blend = 'add'; r.drawInstances(buf, n, 1, true); r.blend = null; }
  }
}
