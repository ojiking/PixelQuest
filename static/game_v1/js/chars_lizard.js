// [lizard] 트리플 골든 드래곤의 직접 부하 — 황금 리자드맨 (챕터 6 대공동) 고밀도 복셀 모델 (4.5cm, chars_hd.js 틀)
// 사용자 2026-12-05 "트리플 골드 드래곤의 직접 부하들도 만들어줘" · "황금색 리자드맨이 어울릴거 같아"
// 기준 원화: docs/art/chapter6/lizard/lizard_b.webp (앞으로 구부정한 짐승형 — 등 가시·긴 꼬리) + lizard_a.webp
//  공통: 바랜 황금 비늘(어두운 갈색 테) · 크림빛 배 판 · 긴 주둥이와 들쭉날쭉한 이빨 · 세로 동공의 호박색 눈 · 뿔 · 붉은 갈색 볏과 등 가시 ·
//        땅에 끌리는 긴 꼬리(몸통 격자에 함께 굽힘) · 세 갈래 발톱 손발 · 그을린 청동 갑옷과 가죽끈 · 해골 목걸이 · 붉은 걸레 허리천
//  'lz_warrior' 발톱 전사 · 'lz_spear' 창잡이(등에 던질 창 셋) · 'lz_spitter' 불침쟁이(빛나는 목 주머니) · 'lz_guard' 비늘 방패 수호병(큰 체형, 가시 철퇴 꼬리)
//  LZ_POINTS: AI가 쓰는 부위 안 지점(입·창끝) — 복셀 좌표 → m (lizard_foes.js)
import { VoxGrid, hash3 } from './voxel.js';
import { H, shade, pick, tone, grime, mul, Sub, ell, rbox, torsoShape, armShape, legShape, assemble } from './chars_hd.js';

// ---------------------------------------------------------------- 색 (선명한 건 눈·목 주머니 불빛·피뿐)
const GOLD = 0xbb943c, GOLD_L = 0xd2ae52, GOLD_D = 0x94722e, EDGE = 0x62441e;   // 바랜 황금 비늘 · 밝은 · 어두운 · 비늘 테(갈색)
const BELLY = 0xc4ac78, BELLY_D = 0x9e8656;                                      // 배 판 (크림빛 황토)
const SPINE = 0x84442a, SPINE_D = 0x5e2e1e;                                      // 볏·등 가시 (붉은 갈색)
const BONE = 0xd6caa8, BONE_D = 0xa8987a;                                        // 뿔·발톱·이빨·해골
const GUM = 0x5a1616, THROAT = 0x2a0c0c;                                         // 입속
const EYE = 0xffb024, PUPIL = 0x140c06;                                          // 호박색 눈 + 세로 동공
const BRZ = 0x4e3c2c, BRZ_L = 0x6e563a, RIVET = 0x9c7e4a;                        // 그을린 청동 갑옷 · 밝은 테 · 리벳
const LEA = 0x4a3222, LEA_D = 0x33231a;                                          // 가죽끈
const RAG = 0x7a2c22, RAG_D = 0x541e18;                                          // 붉은 걸레 허리천
const WOOD = 0x5a3a22, WOOD_D = 0x3e2818;                                        // 창 자루
const BLOOD = 0x8e1a16;                                                          // 발톱 끝 마른 피
const FIRE = [0xff8a28, 0xffb848, 0xe0561a, 0xffd070];                           // 목 주머니 불빛

// 비늘: 줄마다 엇갈린 3×2 비늘 + 갈색 테 + 얼룩
const scale = (seed = 0, base = GOLD) => (x, y, z) => {
  const row = Math.floor((y + 30) / 2), off = row % 2 ? 1 : 0, col = Math.floor((x + z + off * 2 + 60) / 3);
  if ((y + 30) % 2 === 0 && hash3(col + seed, row, 3) < .75) return EDGE;
  if ((x + z + off * 2 + 60) % 3 === 0 && hash3(col, row + seed, 5) < .35) return shade(base, .78);
  return pick(x, y, z, base, GOLD_D, GOLD_L, .22, .14);
};
const belly = (x, y) => (y % 2 ? BELLY : BELLY_D);
const bronze = (x, y, z) => grime(x, y, z, pick(x, y, z, BRZ, shade(BRZ, .82), BRZ_L, .24, .12), 0x2a2018, .06, 3);
const box = (g, x0, y0, z0, x1, y1, z1, f) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.set(x, y, z, typeof f === 'function' ? f(x, y, z) : f); };
const line = (g, a, b, f, r = 0) => {
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])) * 2 + 1;
  for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, rr = typeof r === 'function' ? r(t) : r;
    for (let dz = -Math.ceil(rr); dz <= Math.ceil(rr); dz++) for (let dy = -Math.ceil(rr); dy <= Math.ceil(rr); dy++) if (dy * dy + dz * dz <= rr * rr + .3) g.set(Math.round(x), Math.round(y + dy), Math.round(z + dz), f(t)); }
};
// 뿔·가시: a에서 b로 가늘어지는 원뿔 (끝은 tip 색)
const horn = (g, a, b, r0, c = BONE, tip = BONE_D) => line(g, a, b, t => (t > .7 ? tip : c), t => r0 * (1 - t) + .2);
// 작은 해골 (3×3, 앞 = +x): 눈구멍 둘·이빨 줄
function skull(g, x, y, z) {
  box(g, x - 1, y - 1, z - 1, x, y + 1, z + 1, (xx, yy, zz) => pick(xx, yy, zz, BONE, BONE_D, 0xe6dcc0));
  g.set(x + 1, y + 1, z - 1, BONE); g.set(x + 1, y + 1, z, BONE); g.set(x + 1, y + 1, z + 1, BONE);
  g.set(x + 1, y, z - 1, 0x1a1410); g.set(x + 1, y, z, BONE_D); g.set(x + 1, y, z + 1, 0x1a1410);
  g.set(x + 1, y - 1, z, BONE_D);
}

// ---------------------------------------------------------------- 체형
const LB = {
  n:   { height: 1.7, SK: { THn: 9, AU: 7, AL: 9, LU: 8, LL: 10, shZ: 13, hipZ: .23, shUp: 3 }, T: { X: 11, TH: 9, D: 20, chestY: [5, 7], trap: 3, neck: [7, 13] },
         A: { W: 10, D: 10, AH: 16, f1: 4, w1: 6, fo1: 9, b1: 12, foreBulge: true, padY: 4, padX: 2 }, L: { Wx: 17, D: 10, LH: 18, boot1: 6, toe: 13, px0: 1, px1: 10, sole: 1 }, tail: 30 },
  big: { height: 2.2, SK: { THn: 12, AU: 9, AL: 11, LU: 10, LL: 11, shZ: 16.5, hipZ: .3, shUp: 3 }, T: { X: 14, TH: 12, D: 26, chestY: [7, 10], trap: 4, neck: [9, 17], inset: y => y <= 1 ? 3 : y <= 4 ? 1 : 0 },
         A: { W: 13, D: 13, AH: 20, f1: 5, w1: 8, fo1: 11, b1: 15, foreBulge: true, padY: 5, padX: 2 }, L: { Wx: 20, D: 12, LH: 21, boot1: 7, toe: 15, px0: 1, px1: 12, sole: 1 }, tail: 36 },
  lean:{ height: 1.75, SK: { THn: 9, AU: 7, AL: 9, LU: 9, LL: 10, shZ: 10.5, hipZ: .18, shUp: 2 }, T: { X: 9, TH: 9, D: 16, chestY: [5, 6], trap: 2, neck: [5, 10] },
         A: { W: 8, D: 8, AH: 16, f1: 3, w1: 5, fo1: 8, b1: 11, padY: 4, padX: 2 }, L: { Wx: 15, D: 8, LH: 19, boot1: 6, toe: 11, px0: 1, px1: 8, sole: 1 }, tail: 30 },
};

// ---------------------------------------------------------------- 머리: 앞(+x)으로 긴 주둥이, 목 = y 0
// 격자 Sub 좌표: 두개골 x 0..15, 주둥이 x 12..24, z 0..17 (가운데 8.5)
const HEAD_DX = 8, HEAD_DZ = 7;
function lizardHead(V) {
  const g = new VoxGrid(44, 46, 32), s = new Sub(g, HEAD_DX, 7, HEAD_DZ), sc = scale(5), zc = 8.5;
  const big = V.build === 'big';
  // 두개골 + 볼
  ell(s, 7, 7, zc, 7.5, 7, 7.6, sc);
  ell(s, 11, 4, zc, 5, 4.5, 7.2, sc);
  // 위 주둥이: 앞으로 갈수록 좁아지고 낮아짐
  for (let x = 11; x <= 24; x++) {
    const t = (x - 11) / 13, hw = 4.6 - t * 1.6, top = Math.round(9.5 - t * 2.5);
    for (let y = 4; y <= top; y++) for (let z = Math.ceil(zc - hw); z <= Math.floor(zc + hw); z++) s.set(x, y, z, y === top && x % 3 === 0 ? EDGE : sc(x, y, z));
  }
  s.set(24, 7, 7, 0x1a1008); s.set(24, 7, 10, 0x1a1008);                               // 콧구멍
  // 아래턱 (벌린 입 한 줄 아래)
  for (let x = 10; x <= 22; x++) { const hw = 4 - (x - 10) / 12 * 1.4; for (let y = 0; y <= 2; y++) for (let z = Math.ceil(zc - hw); z <= Math.floor(zc + hw); z++) s.set(x, y, z, y === 0 ? belly(x, y) : sc(x, y, z)); }
  // 입: 붉은 입속 + 위아래 들쭉날쭉한 이빨
  for (let x = 11; x <= 23; x++) for (let z = 5; z <= 12; z++) {
    const edge = z === 5 || z === 12 || x >= 21;
    s.set(x, 3, z, edge ? ((x + z) % 2 ? BONE : GUM) : (x < 14 ? THROAT : GUM));
    if (edge && x % 2 === 0) s.set(x, 4, z, BONE);                                     // 윗니가 아래로
    if (edge && x % 2 === 1 && x < 22) s.set(x, 2, z, BONE_D);                         // 아랫니가 위로
  }
  for (const z of [5, 12]) { s.set(18, 1, z, BONE); s.set(20, 5, z, BONE); }           // 큰 송곳니
  // 눈: 옆면에 호박색 눈 + 세로 동공 + 툭 튀어나온 눈두덩
  for (const [z, d] of [[1, -1], [16, 1]]) {
    s.fill(12, 8, z, 13, 9, z, EYE); s.set(13, 8, z, PUPIL); s.set(13, 9, z, PUPIL);
    for (let x = 10; x <= 15; x++) s.set(x, 10, z + (x > 11 && x < 15 ? 0 : -d), EDGE);
    for (let x = 11; x <= 15; x++) s.set(x, 11, z - d, shade(GOLD_D, .8));
  }
  // 뿔 둘: 뒤로 휘어 위로 (큰 체형은 더 큼)
  const hr = big ? 2.2 : 1.6;
  for (const [z, d] of [[2, -1], [15, 1]]) { horn(s, [5, 12, z], [-1, 15, z + d * 2], hr); horn(s, [-1, 15, z + d * 2], [-5, 20, z + d * 3], hr * .6); }
  // 볏: 정수리에서 뒤통수까지 붉은 갈색 가시 줄 (뒤로 갈수록 큼) + 볼 옆 가시 부채
  for (let i = 0; i < 6; i++) { const x = 11 - i * 2.2, y0 = 13 - i * .3; horn(s, [x, y0, zc], [x - 2.5, y0 + 4 + i * .9, zc], 1.4, SPINE, SPINE_D); }
  for (const [z, d] of [[1, -1], [16, 1]]) for (let i = 0; i < 3; i++) horn(s, [2 - i, 4 + i * 2.5, z], [-3 - i, 3 + i * 3, z + d * 3], 1, SPINE, SPINE_D);
  V.head?.(s, zc);
  return { g, s, origin: [9 + HEAD_DX - (V.lean ? 3 : 2), 7, zc + HEAD_DZ] };
}

// ---------------------------------------------------------------- 몸통 + 꼬리 (꼬리는 몸통 격자에 함께 — 몸을 돌리면 같이 휩쓸림)
function lizardTorso(V, B) {
  const T = { ...B.T }, X = T.X, TH = T.TH, D = T.D, tl = B.tail, down = 24, dx = tl + 6, pz = 8;
  const g = new VoxGrid(X + dx + 8, TH + 22 + down, D + 2 * pz), t = new Sub(g, dx, down, pz), zc = (D - 1) / 2, sc = scale(11);
  torsoShape(t, T, (rg, x, y, z) => rg === 'belt' ? (y === 1 && (x + z) % 4 === 0 ? RIVET : LEA) : x >= X - 2 && Math.abs(z - zc) < D * .3 ? belly(x, y) : sc(x, y, z));
  // 꼬리: 엉덩이 뒤에서 땅까지 내려가며 가늘어짐 (위쪽 줄에 비늘 테, 아래 배 판)
  const L = B.L.LH, path = u => [-1 - tl * u, 2 - (L - 2) * Math.pow(u, 1.25) - (u > .8 ? (u - .8) * 4 : 0), zc];
  const r0 = Math.min(TH * .42, D * .22) + .5;
  for (let i = 0; i <= tl * 2; i++) {
    const u = i / (tl * 2), [cx, cy, cz] = path(u), r = r0 * (1 - u) + 1.1;
    for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++) for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      if (dy * dy + dz * dz > r * r + .4) continue;
      const x = Math.round(cx), y = Math.round(cy + dy), z = Math.round(cz + dz);
      t.set(x, y, z, dy < -r * .5 ? belly(x, y) : sc(x, y, z));
    }
  }
  // 등·꼬리 가시: 붉은 갈색, 등 가운데가 가장 큼
  const spikes = V.spiky ?? 1;
  for (let y = 2; y <= TH + 1; y += 2) { const k = 1 - Math.abs(y - TH * .6) / TH; horn(t, [0, y, zc], [-3 - k * 4 * spikes, y + 2, zc], 1.3 + k, SPINE, SPINE_D); }
  for (let i = 2; i < tl * 2 - 6; i += 5) { const u = i / (tl * 2), [cx, cy] = path(u), r = r0 * (1 - u) + 1.1; horn(t, [Math.round(cx), Math.round(cy + r), zc], [Math.round(cx - 2), Math.round(cy + r + 3 * (1 - u) + 1), zc], 1.1 * (1 - u) + .4, SPINE, SPINE_D); }
  // 가죽 허리띠 + 청동 버클 + 붉은 걸레 허리천(앞 가운데, 다리 사이로)
  box(t, X, 0, Math.floor(zc) - 1, X, 1, Math.ceil(zc) + 1, (x, y, z) => (z === Math.floor(zc) ? 0x2a2018 : RIVET));
  for (let y = -6; y <= -1; y++) for (let z = Math.floor(zc) - 3; z <= Math.ceil(zc) + 3; z++) if (!(y < -3 && hash3(z, y, 7) < .4)) t.set(X - 1, y, z, (y + z) % 3 ? RAG : RAG_D);
  // 비스듬한 가죽끈 (어깨 → 옆구리)
  for (let i = 0; i <= TH; i++) { const z = Math.round(zc + 1 + (TH - i) * .55); if (z < D) { t.set(X, i, z, LEA); t.set(X - 1, i, z, LEA_D); } }
  // 해골 목걸이 + 금 이빨
  const ny = TH - 2;
  if (!V.noNecklace) for (const [z, big] of [[Math.round(zc) - 4, 0], [Math.round(zc), 1], [Math.round(zc) + 4, 0]]) { if (big) skull(t, X + 1, ny, z); else { t.set(X + 1, ny, z, 0xc8a040); t.set(X + 1, ny - 1, z, 0xc8a040); } }
  for (let z = Math.round(zc) - 6; z <= Math.round(zc) + 6; z++) if (t.get(X + 1, ny + 1, z) < 0) t.set(X, ny + 1, z, LEA_D);
  // 어깨 청동 갑옷 + 가시 (카메라 쪽 크게)
  const sy = TH + (T.trap ?? 2) - 1;
  for (const [z, k] of [[D - 3, 1], [2, .8]]) { ell(t, X / 2, sy, z, X / 2 + 1, 2.6 * k + .4, 3 * k + .5, bronze); horn(t, [Math.round(X / 2), sy + 2, z], [Math.round(X / 2) - 1, sy + 5 + k * 2, z + (z > zc ? 1 : -1)], 1.2, BONE, BONE_D); }
  V.torso?.(t, T, { zc, path, r0, tl });
  return { g, s: t, origin: [X / 2 + dx, down, D / 2 + pz], joint: TH - 1 + down, far: down };
}

// ---------------------------------------------------------------- 팔: 비늘 팔 + 청동 팔찌 + 세 갈래 발톱 (끝에 마른 피)
function lizardArm(V, B, front) {
  const A = B.A, sc = scale(front ? 21 : 23);
  const a = armShape({ ...A, noFingers: true }, (rg, x, y, z) => (rg === 'wrist' ? bronze(x, y, z) : sc(x, y, z)), front), s = a.s;
  for (let y = A.w1 - 1; y <= A.w1; y++) for (let z = 0; z < A.D; z++) for (let x = 0; x < A.W; x++) if (s.get(x, y, z) >= 0 && (x === 0 || x === A.W - 1 || z === 0 || z === A.D - 1)) s.set(x, y, z, y === A.w1 ? RIVET : BRZ_L);
  // 발톱 셋: 주먹 앞 아래에서 앞으로 휘며 내려옴
  for (const z of [1, Math.floor(A.D / 2), A.D - 2]) { s.set(A.W - 1, 0, z, BONE_D); s.set(A.W - 1, -1, z, BONE); s.set(A.W, -2, z, BONE); s.set(A.W, -3, z, BLOOD); s.set(A.W + 1, -4, z, BLOOD); }
  for (const z of [1, A.D - 2]) mul(s, A.W - 1, 2, z, .8);
  if (front && V.toolF) return V.toolF(a, A);
  if (!front && V.toolB) return V.toolB(a, A);
  return a;
}

// ---------------------------------------------------------------- 다리: 굵은 비늘 허벅지 + 새 발 (앞발가락 셋 + 뼈 발톱)
function lizardLeg(V, B) {
  const L = B.L, sc = scale(31);
  const leg = legShape(L, (rg, x, y, z) => (rg === 'pant' && y >= L.LH - 2 ? LEA : sc(x, y, z)));
  for (let y = 0; y <= L.boot1; y++) for (let z = 0; z < L.D; z++) for (let x = 0; x < L.Wx; x++) leg.set(x, y, z, -1);
  const ax = (L.px0 + L.px1) / 2, zc = (L.D - 1) / 2;
  for (let y = 2; y <= L.boot1; y++) for (let z = 0; z < L.D; z++) for (let x = L.px0; x <= L.px1; x++) if (((x - ax) / ((L.px1 - L.px0) / 2)) ** 2 + ((z - zc) / (zc + .2)) ** 2 <= 1) leg.set(x, y, z, sc(x, y, z));
  ell(leg, ax, 1.2, zc, (L.px1 - L.px0) / 2 + .5, 1.8, zc + .5, sc, (x, y) => y >= 0);
  for (const z of [1, Math.round(zc), L.D - 2]) {                                       // 발가락 셋 + 발톱
    for (let x = Math.round(ax); x <= L.toe; x++) { leg.set(x, 0, z, sc(x, 0, z)); leg.set(x, 1, z, sc(x, 1, z)); if (z > 0) leg.set(x, 0, z - 1, sc(x, 0, z - 1)); }
    leg.set(L.toe + 1, 1, z, BONE); leg.set(L.toe + 2, 0, z, BONE_D); leg.set(L.toe + 1, 0, z, BONE);
  }
  leg.set(L.px0 - 1 >= 0 ? L.px0 - 1 : 0, 1, Math.round(zc), BONE);                    // 뒤 며느리발톱
  // 정강이 청동 정강이받이
  for (let y = L.boot1 + 1; y <= L.boot1 + 4; y++) for (let z = 1; z < L.D - 1; z++) if (leg.get(L.px1, y, z) >= 0) leg.set(L.px1 + 1, y, z, y === L.boot1 + 1 || y === L.boot1 + 4 ? RIVET : BRZ);
  return leg;
}

// ---------------------------------------------------------------- 연장
function grow(a, L, R, B, Z) {
  const g = new VoxGrid(a.g.w + L + R, a.g.h + B, a.g.d + 2 * Z);
  for (let z = 0; z < a.g.d; z++) for (let y = 0; y < a.g.h; y++) for (let x = 0; x < a.g.w; x++) { const c = a.g.get(x, y, z); if (c >= 0) g.set(x + L, y + B, z + Z, c); }
  const px = a.px + L, py = (a.py ?? 0) + B, pz = a.pz + Z;
  return { g, s: new Sub(g, px, py, pz), W: a.W, D: a.D, px, py, pz };
}
// 창: 주먹을 꿰뚫는 자루(위로 조금, 아래로 길게 — 팔을 앞으로 뻗으면 앞을 향함) + 미늘 달린 황금 창날 + 붉은 술
const SPEAR = { down: 30, up: 8, blade: 7 };
function toolSpear(a0, A) {
  const S = SPEAR, a = grow(a0, 3, 3, S.down + S.blade + 2, 2), s = a.s, cz = Math.floor(A.D / 2), cx = Math.floor(A.W / 2);
  for (let y = -S.down; y <= A.AH + S.up - 8; y++) for (const z of [cz, cz - 1]) s.set(cx, y, z, y % 6 === 0 ? 0x7a2c22 : (y + z) % 3 ? WOOD : WOOD_D);
  const by = -S.down - 1;
  for (let i = 0; i < S.blade; i++) { const w = i < 2 ? 2 : i < 5 ? 1 : 0; for (let x = cx - w; x <= cx + w; x++) for (const z of [cz, cz - 1]) s.set(x, by - i, z, i === S.blade - 1 ? GOLD_L : pick(x, by - i, z, 0xb89440, 0x96762e, 0xd0aa54)); }
  for (const d of [-1, 1]) { s.set(cx + d * 3, by + 1, cz, 0x96762e); s.set(cx + d * 2, by, cz, 0xb89440); }   // 미늘
  for (let y = by + 1; y <= by + 4; y++) s.set(cx + 1, y, cz + 1, y % 2 ? RAG : RAG_D);  // 붉은 술
  return a;
}
// 비늘 방패 (먼 팔): 주먹 앞에 세운 큰 원반 — 황금 비늘 + 청동 테 + 가운데 징
function toolShield(a0, A) {
  const R = 12, a = grow(a0, 0, 5, 8, R), s = a.s, cz = A.D / 2 - .5, cy = 3;
  for (let z = Math.floor(cz - R); z <= Math.ceil(cz + R); z++) for (let y = cy - R; y <= cy + R; y++) {
    const d = Math.hypot(z - cz, (y - cy) * 1.1); if (d > R) continue;
    for (let x = A.W + 1; x <= A.W + 3; x++) {
      if (x === A.W + 3 && d < R - 1.4) continue;                                          // 앞면만 한 겹 더 (가장자리는 두꺼운 테)
      const row = Math.floor((y + 40) / 3), sh = (Math.floor((z + 40 + (row % 2) * 1.5) / 3));
      const c = d > R - 1.4 ? (Math.round(Math.atan2(y - cy, z - cz) * 6) % 3 ? BRZ_L : RIVET) : (y + 40) % 3 === 0 && hash3(sh, row, 1) < .8 ? EDGE : pick(x, y, z, GOLD, GOLD_D, GOLD_L);
      s.set(x, y, z, c);
    }
  }
  ell(s, A.W + 4, cy, cz, 1.4, 2, 2, bronze); s.set(A.W + 5, cy, Math.round(cz), BONE);  // 가운데 징 + 뼈 가시
  return a;
}
// 등에 멘 던질 창 셋 (창잡이)
function backSpears(t, T, o) {
  const zc = o.zc;
  box(t, -3, 1, Math.floor(zc) - 2, -2, T.TH - 1, Math.ceil(zc) + 2, (x, y, z) => (y % 4 === 0 ? RIVET : LEA));   // 창 통
  for (const [dz, h] of [[-1.5, 0], [0, 2], [1.5, 1]]) {
    const z = Math.round(zc + dz), top = T.TH + 9 + h;
    for (let y = 0; y <= top; y++) t.set(-4 + Math.round(y * .12), y, z, y % 5 ? WOOD : WOOD_D);
    const tx = -4 + Math.round(top * .12);
    for (let i = 1; i <= 4; i++) t.set(tx, top + i, z, i === 4 ? GOLD_L : 0xb89440);
    t.set(tx - 1, top + 1, z, 0x96762e); t.set(tx + 1, top + 1, z, 0x96762e);
  }
}
// 불침쟁이 목 주머니: 아래턱 밑에 부푼 주머니, 갈라진 비늘 틈으로 불빛
function throatSac(s, zc) {
  ell(s, 13, -1.5, zc, 5.5, 4.2, 5.6, (x, y, z) => {
    const crack = hash3(Math.floor(x / 2), Math.floor((y + 9) / 2), Math.floor(z / 2)) < .55;
    return crack ? FIRE[(x + y * 3 + z) & 3] : pick(x, y, z, 0x8a5226, 0x6e3e1c, 0xa86630);
  });
  for (let x = 20; x <= 23; x++) s.set(x, 3, 8, FIRE[x & 3]);                              // 입가에 불씨
}
// 가시 철퇴 꼬리 끝 (수호병)
function maceTail(t, T, o) {
  const [cx, cy, cz] = o.path(1);
  ell(t, Math.round(cx) - 1, Math.round(cy) + 2, cz, 3.6, 3.4, 3.6, bronze);
  for (const [dx, dy, dz] of [[-4, 0, 0], [0, 4, 0], [0, 0, 4], [0, 0, -4], [-3, 3, 0], [2, 3, 2], [2, 3, -2], [-3, 0, 3], [-3, 0, -3]]) horn(t, [Math.round(cx) - 1, Math.round(cy) + 2, Math.round(cz)], [Math.round(cx) - 1 + dx * 1.5, Math.round(cy) + 2 + dy * 1.5, Math.round(cz + dz * 1.5)], 1, BONE, BONE_D);
}

// ---------------------------------------------------------------- 조립
function lizard(r, V) {
  const B = LB[V.build];
  const hd = lizardHead(V), tg = lizardTorso(V, B);
  const armF = lizardArm(V, B, true), armB = lizardArm(V, B, false), leg = lizardLeg(V, B);
  const L = B.L;
  return assemble(r, { ...B.SK, headUp: -1, head: hd, torso: tg, armF, armB, leg, legO: [(L.px0 + L.px1) / 2 + .5, L.D / 2],
    opts: { height: B.height, brawl: V.brawl ?? { arm: .3, hand: 1.0, leg: .3 }, armSpread: V.build === 'lean' ? .3 : .44, legSpread: .18, ...V.opts } });
}

export const LIZARD_BUILDERS = {
  lz_warrior: r => lizard(r, { build: 'n', spiky: 1.2 }),
  lz_spear:   r => lizard(r, { build: 'lean', lean: true, toolF: toolSpear, torso: backSpears, brawl: { arm: .5, hand: 1.2, leg: .28 } }),
  lz_spitter: r => lizard(r, { build: 'n', head: throatSac, noNecklace: true }),
  lz_guard:   r => Object.assign(lizard(r, { build: 'big', spiky: 1.4, toolB: toolShield, torso: maceTail }), { ownShield: true }),   // 방패가 손에 구워져 있음 → 맨홀 방패를 따로 그리지 않음
};
// AI가 쓰는 지점: 부위 이름 + 부위 원점 기준 위치(m). 입 = 머리 격자 주둥이 끝 · 창끝 = 앞손 아래로 자루+날
export const LZ_POINTS = {
  lz_spitter: { mouth: ['head', [12 * H, 3 * H, 0]] },
  lz_spear: { tip: ['handF', [0, -(9 + SPEAR.down + SPEAR.blade) * H, 0]] },
};
