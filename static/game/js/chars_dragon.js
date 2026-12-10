// [tgdragon] 최종 보스 '트리플 골든 드래곤' 모델 (2026-12-05 사용자: "보스 트리플 골든 드래곤 만들어줘")
//  원화 docs/art/chapter6/ch6_boss4.webp: 머리 셋 황금용 — 둘은 어깨 위 긴 목, 하나는 아래(몸통 앞 아래)에서 짧고 굵은 목으로 살짝 내밂(약점),
//  찢어진 막 날개 둘, 굵은 뒷다리, 갈고리 앞발톱, 바닥까지 늘어진 꼬리, 피 묻은 비늘. 빛나는 눈·입 속 불.
//  뼈대 (부위 이름은 사람과 같게 — 판정·절단·자세 코드를 그대로 씀):
//   torso = 몸통·앞발톱·꼬리·등 가시 (구워 넣음) · armF/armB = 어깨 위 목 둘 · handF/handB = 위 머리 둘 · head = 아래 머리 · legF/legB + shinF/shinB = 뒷다리
//   날개는 부위가 아니라 따로 그리는 메시 (dragonWings — boss_dragon.js가 몸통 행렬에 붙여 퍼덕임)
//  목·위 머리 격자는 '팔처럼' 아래(-y)로 뻗게 만듦: 목을 앞으로 들면(rz ≈ 1.6) 격자의 +x가 위 → 머리 윗면(눈·뿔)은 +x 쪽, 아래턱은 -x 쪽
//  잘린 면은 붉은 살 (로봇의 기름 색이 아님)
import { H, pick, grime, shade, ell } from './chars_hd.js';
import { VoxGrid, meshGrid, hash3 } from './voxel.js';
import { pg, box } from './chars_robotpark.js';

// ---------------------------------------------------------------- 색 (황금 리자드맨보다 한 톤 짙고 무거운 옛 금 — 피·눈·불만 선명)
const GOLD = 0xb8903a, GOLD_D = 0x8a6a2a, GOLD_L = 0xd6b45a, GOLD_K = 0x5e4620;   // 비늘 · 그늘 · 반짝 · 비늘 틈
const BELLY = 0xcbb27a, BELLY_D = 0xa48c58;                                        // 배·목 아래 판
const BONE = 0xd8cdb0, BONE_D = 0xa49878, HORN = 0x8c7a5a;                          // 이빨·발톱·뿔
const BLOOD = 0x7a1610, BLOOD_D = 0x4e0c08;                                        // 묻은 피
const EYE = 0xffc23a, EYE_L = 0xfff0a0, MAW = 0xff6a1a, MAW_D = 0x9a2408;           // 눈·입 속 불
const MEM = 0x9a7a44, MEM_D = 0x6e5430, VEIN = 0x5a2a18;                           // 날개 막 · 핏줄
const WOUND = [0x8a1a12, 0x6a120c, 0xa82a1a, 0x4e0c08, 0xb84a30];                    // 잘린 면 (붉은 살)

// 비늘: 줄마다 어긋난 반달 비늘 무늬 + 가끔 피 얼룩
const scale = (x, y, z) => {
  const row = Math.floor(y / 2), off = row & 1, u = (x + z + off * 2) & 3;
  const base = u === 0 ? GOLD_K : pick(x, y, z, GOLD, GOLD_D, GOLD_L, .26, .16);
  return grime(x, y, z, base, hash3(x, y, z) < .5 ? BLOOD : BLOOD_D, .035, 41);
};
const belly = (x, y, z) => grime(x, y, z, (y & 1) ? BELLY : BELLY_D, BLOOD, .03, 43);
const bone = (x, y, z) => pick(x, y, z, BONE, BONE_D, 0xece4cc, .25, .12);

// 부위 메시 (chars_robotpark.js mkPart와 같은 방식 — 잘린 면만 붉은 살)
function mkPart(r, P, joint) {
  const grid = P.g, jr = joint + P.oy;
  const paint = (g, y) => { for (let z = 0; z < grid.d; z++) for (let x = 0; x < grid.w; x++) if (grid.get(x, y, z) >= 0) g.set(x, y, z, WOUND[(x * 7 + z * 3 + y) % WOUND.length]); };
  const cut = new VoxGrid(grid.w, grid.h, grid.d); cut.data.set(grid.data); paint(cut, jr);
  const stump = new VoxGrid(grid.w, grid.h, grid.d); paint(stump, jr);
  return { ...meshGrid(r, grid, H, P.o, { ao: true }), cut: meshGrid(r, cut, H, P.o, { ao: true }), stump: meshGrid(r, stump, H, P.o).mesh };
}
// 두 점 사이 굵기가 변하는 원기둥 (공 이어 붙이기)
function tube(g, a, b, r0, r1, f) {
  const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.5));
  for (let i = 0; i <= n; i++) { const t = i / n, r = r0 + (r1 - r0) * t; ell(g, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r, r, r, f); }
}
function line(g, a, b, f) { const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])) + 1; for (let i = 0; i <= n; i++) { const t = i / n; g.set(Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t), typeof f === 'function' ? f(i, n) : f); } }

// 치수 (복셀): 허벅지 LU · 정강이+발 LL (엉덩이 높이 = LU+LL) · 어깨 높이(엉덩이 기준) shY · 목 길이 AU · 머리 길이 AL · 목 사이 shZ · 엉덩이 너비 hipZ · 아래 머리 위치 headX/headY
export const TGD_DIM = { LU: 11, LL: 11, AU: 17, AL: 18, shY: 25, shZ: 7, hipZ: 10, headX: 9, headY: -3 };
const D = TGD_DIM;

// ---------------------------------------------------------------- 몸통 (꼬리·앞발톱·등 가시 포함) — 원점 = 엉덩이 가운데
function torso() {
  const T = pg(70, 60, 32, 46, 22, 16), t = T.s;
  ell(t, -7, 7, 0, 11, 9, 11, scale);                                   // 엉덩이
  ell(t, 1, 14, 0, 14, 13, 12, (x, y, z) => (x > 6 && y < 19 && Math.abs(z) < 9) ? belly(x, y, z) : scale(x, y, z));   // 배·가슴 통 (앞 아래는 배판)
  ell(t, -1, 23, 0, 11, 7, 13, scale);                                  // 어깨 혹
  for (const s of [-1, 1]) ell(t, 1, 25, s * 7, 5, 4, 5, scale);        // 목 뿌리 둘
  // 꼬리: 엉덩이 뒤에서 아래로 늘어져 바닥을 끌고 뒤로 뻗음 (끝은 가시 뭉치)
  const N = 30; let prev = null;
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = -12 - u * 32, y = 7 - Math.pow(u, .8) * 26 + Math.max(0, u - .75) * 8, z = Math.sin(u * 3.2) * 4, r = 6.5 * (1 - u) + 1.4;
    ell(t, x, y, z, r, r, r, (xx, yy, zz) => yy < y - r * .5 ? belly(xx, yy, zz) : scale(xx, yy, zz));
    if (i % 3 === 0 && i < N) { const h = Math.round(r * .55 + 1.5); line(t, [Math.round(x), Math.round(y + r), Math.round(z)], [Math.round(x - 1), Math.round(y + r + h), Math.round(z)], (k, n) => k === n ? HORN : BONE_D); }
    prev = [x, y, z];
  }
  for (const [dx, dy, dz] of [[-3, 2, 0], [-3, 0, 2], [-3, 0, -2], [-2, 3, 1]]) line(t, [Math.round(prev[0]), Math.round(prev[1]), Math.round(prev[2])], [Math.round(prev[0] + dx), Math.round(prev[1] + dy), Math.round(prev[2] + dz)], bone);
  // 등 가시: 어깨 혹에서 엉덩이까지
  for (let x = 6; x >= -16; x -= 3) {
    const yb = x > -4 ? 29 - Math.abs(x + 1) * .25 : 15 + (x + 16) * .9, h = x > -6 ? 5 : 3;
    for (let k = 0; k < h; k++) box(t, x - Math.round(k * .5), Math.round(yb + k), -1 + (k > h - 2 ? 1 : 0), x - Math.round(k * .5), Math.round(yb + k), 0, k === h - 1 ? HORN : BONE_D);
  }
  // 앞다리·갈고리 발톱 (구워 넣음 — 앞으로 내민 채 웅크림): 어깨 → 팔꿈치 → 손목
  for (const s of [-1, 1]) {
    tube(t, [6, 21, s * 11], [12, 14, s * 13], 4.2, 3.4, scale);
    tube(t, [12, 14, s * 13], [17, 7, s * 12], 3.4, 2.6, scale);
    ell(t, 18, 6, s * 12, 3, 2.4, 3.2, scale);
    for (const dz of [-2, 0, 2]) for (let i = 0; i < 6; i++) { const x = 20 + i, y = 6 - Math.round(i * i * .22); box(t, x, y - 1, s * 12 + dz, x, y, s * 12 + dz, i > 3 ? (i === 5 ? BLOOD : BONE_D) : bone(x, y, dz)); }
    for (let i = 0; i < 3; i++) t.set(17 - i, 3 - i, s * 12, BONE_D);   // 뒤 발톱
    for (const y of [9, 12]) t.set(16, y, s * 14, BLOOD);               // 발톱 위 피
  }
  // 가슴 흉터·피 줄기
  for (let y = 8; y <= 24; y++) { const x = 12 + Math.round(Math.sin(y * .5)), z = 3 + (y % 3 === 0 ? 1 : 0); if (t.get(x, y, z) >= 0) t.set(x, y, z, y > 18 ? BLOOD : BLOOD_D); }
  for (let y = 18; y >= 4; y--) for (const z of [-5, 7]) if ((y + z) % 4) { const x = Math.round(Math.sqrt(Math.max(0, 1 - ((y - 14) / 13) ** 2 - (z / 12) ** 2)) * 14) + 1; if (t.get(x, y, z) >= 0) t.set(x, y, z, BLOOD_D); }
  return T;
}

// ---------------------------------------------------------------- 목 (팔 자리): 관절에서 -y로 뻗음, +x = 등쪽(가시), -x = 배판
function neck() {
  const N = pg(12, 22, 12, 6, 20, 6), n = N.s;
  for (let y = 0; y >= -D.AU; y--) {
    const r = 4.4 - (-y / D.AU) * 1.4;
    for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) { const d = Math.hypot(x, z); if (d <= r) n.set(x, y, z, x < -r * .45 ? belly(x, y, z) : scale(x, y, z)); }
    if (y % 3 === 0 && y < 0) { const r1 = Math.ceil(r); n.set(r1, y, 0, BONE_D); n.set(r1 + 1, y, 0, HORN); }
  }
  for (let y = -4; y >= -14; y -= 3) n.set(-3, y, 2, BLOOD);   // 목 아래 피
  return N;
}
// ---------------------------------------------------------------- 위 머리 (손 자리): 관절(목 끝)에서 -y로 주둥이, +x = 머리 윗면(눈·뿔), -x = 아래턱
function upperHead(side) {
  const P = pg(18, 24, 16, 8, 22, 8), h = P.s;
  ell(h, 1, -5, 0, 4.6, 5.5, 4.6, scale);                               // 뒤통수
  for (let y = -6; y >= -18; y--) {                                     // 위턱 (끝으로 갈수록 좁아짐)
    const u = (-y - 6) / 12, w = Math.round(3.6 - u * 1.6);
    box(h, 0, y, -w, Math.round(3.6 - u * 1.4), y, w, scale);
    box(h, -4 + Math.round(u * 1.2), y, -w + 1, -2, y, w - 1, y < -16 ? scale : belly);   // 아래턱
    h.set(-1, y, 0, MAW_D); h.set(-1, y, w - 1, MAW); h.set(-1, y, -w + 1, MAW);           // 다문 입 사이로 보이는 불빛
    if (y % 2 === 0) for (const z of [-w, w]) { h.set(-1, y, z, bone(0, y, z)); if (y < -12) h.set(-2, y, z, BLOOD); }   // 이빨
  }
  for (const z of [-2, 2]) h.set(2, -19, z, GOLD_K);                    // 콧구멍
  for (const z of [-4, 4]) { h.set(3, -7, z, EYE_L); h.set(3, -8, z, EYE); h.set(4, -7, z, EYE); box(h, 4, -9, z > 0 ? 3 : -4, 5, -6, z > 0 ? 4 : -3, GOLD_D); h.set(3, -7, z, EYE_L); }   // 이글거리는 눈 + 눈썹뼈
  for (const z of [-3, 3]) { line(h, [4, -3, z], [8, 1, z + Math.sign(z) * 2], (k, n) => k > n - 2 ? HORN : BONE_D); line(h, [3, -2, z], [5, 1, z + Math.sign(z) * 3], HORN); }   // 뒤로 휜 뿔 둘씩
  for (let y = -2; y >= -6; y--) for (const z of [-5, 5]) h.set(0, y, z, GOLD_D);   // 볏
  for (let y = -17; y >= -21; y--) h.set(-3, y, side, y % 2 ? BLOOD : BLOOD_D);       // 턱에서 떨어지는 피
  return P;
}
// ---------------------------------------------------------------- 아래 머리 (약점): 엉덩이 앞 아래에서 짧고 굵은 목으로 앞으로 내밂, +x = 앞
function crotchHead() {
  const P = pg(26, 20, 16, 3, 10, 8), h = P.s;
  ell(h, 2, 0, 0, 5, 5.5, 5.5, scale);                                  // 짧고 굵은 목
  ell(h, 9, 1, 0, 5, 5, 4.6, scale);                                    // 뒤통수
  for (let x = 10; x <= 21; x++) {
    const u = (x - 10) / 11, w = Math.round(3.6 - u * 1.5);
    box(h, x, -1, -w, x, Math.round(4 - u * 1.6), w, scale);           // 위턱
    box(h, x, -5 + Math.round(u * 1.3), -w + 1, x, -3, w - 1, x > 19 ? scale : belly);   // 아래턱 (조금 벌림)
    for (let z = -w + 1; z <= w - 1; z++) h.set(x, -2, z, z === 0 ? MAW : MAW_D);         // 벌린 입 속 불
    if (x % 2 === 0) for (const z of [-w, w]) { h.set(x, -2, z, bone(x, 0, z)); h.set(x, -3, z, x > 15 ? BLOOD : BONE_D); }   // 이빨
  }
  for (const z of [-4, 4]) { h.set(12, 3, z, EYE); h.set(13, 3, z, EYE_L); box(h, 11, 4, z > 0 ? 3 : -4, 14, 4, z > 0 ? 4 : -3, GOLD_D); }   // 눈 + 눈썹
  for (const z of [-3, 3]) line(h, [10, 5, z], [6, 9, z + Math.sign(z) * 2], (k, n) => k > n - 2 ? HORN : BONE_D);   // 뒤로 누운 뿔
  for (let x = 13; x <= 21; x += 2) h.set(x, -6, (x % 4) - 1, BLOOD);   // 침처럼 흐르는 피
  return P;
}
// ---------------------------------------------------------------- 뒷다리: 굵은 허벅지(앞아래) → 정강이(뒤아래) → 발톱 큰 발
function thigh() {
  const U = pg(24, 22, 20, 12, 20, 10), u = U.s;
  ell(u, 1, -4, 0, 8.5, 7, 8, scale);
  tube(u, [1, -5, 0], [3, -10, 0], 6.5, 4.6, scale);
  for (let y = -2; y >= -9; y -= 3) u.set(9, y, 3, BLOOD_D);
  return U;
}
function shin() {
  const L = pg(28, 16, 24, 12, 14, 12), l = L.s;
  tube(l, [3, 0, 0], [-3, -7, 0], 4.4, 3.2, scale);                     // 정강이 (뒤로 꺾임)
  ell(l, 0, -9, 0, 6, 2.5, 6, scale);                                   // 발등
  for (const dz of [-4, 0, 4]) for (let i = 0; i < 7; i++) { const x = 4 + i, y = -9 - Math.round(i * i * .06) - (i > 4 ? 1 : 0); box(l, x, y - 1, dz - (i < 3 ? 1 : 0), x, y, dz, i > 4 ? (i === 6 ? BLOOD : HORN) : bone(x, y, dz)); }   // 앞 발톱 셋
  for (let i = 0; i < 4; i++) l.set(-6 - i, -10 - (i > 2 ? 1 : 0), 0, i > 2 ? HORN : BONE_D);   // 뒤 발톱
  box(l, -6, -11, -5, 7, -11, 5, (x, y, z) => l.get(x, y + 1, z) >= 0 ? GOLD_K : -1);           // 발바닥
  return L;
}

// ---------------------------------------------------------------- 날개 (따로 그리는 메시): 원점 = 날개 뿌리(어깨 뒤), +z 쪽 날개 (z<0 날개는 mirror)
//  뼈: 뿌리 → 팔꿈치(위·바깥) → 손목(높이) → 손가락 뼈 넷이 뒤·바깥·아래로 부채꼴, 사이 막은 찢어진 구멍과 핏줄
function wing(mirror) {
  const W = 46, Hh = 50, Dd = 44, g = new VoxGrid(W, Hh, Dd), ox = 30, oy = 4, oz = mirror ? Dd - 3 : 2;
  const P = (x, y, z) => [x + ox, y + oy, (mirror ? -z : z) + oz];
  const set = (x, y, z, c) => { const p = P(x, y, z); g.set(p[0], p[1], p[2], c); };
  const seg = (a, b, r, f) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.6); for (let i = 0; i <= n; i++) { const t = i / n, c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) if (dx * dx + dy * dy + dz * dz <= r * r + .5) set(Math.round(c[0] + dx), Math.round(c[1] + dy), Math.round(c[2] + dz), typeof f === 'function' ? f(i, n) : f); } };
  const elbow = [-4, 22, 14], wrist = [-10, 40, 24];
  const tips = [[-6, 43, 38], [-18, 34, 39], [-26, 20, 33], [-28, 6, 22]];
  // 막: 뿌리·팔꿈치·손목·손가락 끝을 잇는 부채꼴 삼각형들을 채움 (구멍·찢긴 끝)
  const tri = (a, b, c) => {
    const n = 34;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v, x = a[0] * w + b[0] * u + c[0] * v, y = a[1] * w + b[1] * u + c[1] * v, z = a[2] * w + b[2] * u + c[2] * v;
      const xi = Math.round(x), yi = Math.round(y), zi = Math.round(z);
      if (hash3(Math.floor(xi / 3), Math.floor(yi / 3), Math.floor(zi / 3) + 7) < .07) continue;   // 찢어진 구멍
      if (w < .06 && hash3(xi, yi, zi) < .45) continue;                                            // 끝이 너덜너덜
      const vein = (Math.abs(u - v) < .04 || Math.abs(w - .5) < .03);
      set(xi, yi, zi, vein ? VEIN : grime(xi, yi, zi, pick(xi, yi, zi, MEM, MEM_D, shade(MEM, 1.12), .3, .12), BLOOD, .05, 51));
    }
  };
  tri([0, 0, 0], elbow, [-24, 4, 12]);
  tri(elbow, wrist, tips[3]);
  tri(wrist, tips[0], tips[1]); tri(wrist, tips[1], tips[2]); tri(wrist, tips[2], tips[3]);
  tri(elbow, tips[3], [-24, 4, 12]);
  // 뼈 (막 위로)
  seg([0, 0, 0], elbow, 2, (i) => scale(i, 3, 1)); seg(elbow, wrist, 1.5, (i) => scale(i, 5, 2));
  for (const tp of tips) seg(wrist, tp, 1, (i, n) => i > n - 2 ? HORN : GOLD_D);
  for (const [dx, dy, dz] of [[1, 2, 0], [2, 1, 1], [0, 3, 1]]) set(wrist[0] + dx, wrist[1] + dy, wrist[2] + dz, BONE);   // 손목 갈고리
  set(wrist[0] + 2, wrist[1] + 4, wrist[2] + 1, HORN);
  return { grid: g, o: [ox + .5, oy, oz + .5] };
}
export function dragonWings(r) {
  const out = {};
  for (const [k, m] of [['near', false], ['far', true]]) { const w = wing(m); out[k] = meshGrid(r, w.grid, H, w.o, { ao: true }).mesh; }
  return out;
}

// ---------------------------------------------------------------- 조립
function tgDragon(r) {
  const m = (P, joint) => mkPart(r, P, joint);
  const LH = (D.LU + D.LL) * H, shY = D.shY * H, shZ = D.shZ * H, hipZ = D.hipZ * H;
  const T = torso();
  return {
    height: (D.LU + D.LL + D.shY + 14) * H, armLen: (D.AU + D.AL) * H, armULen: D.AU * H, handLen: D.AL * H, legLen: LH, legULen: D.LU * H,
    brawl: { arm: .1, hand: .1, leg: .05 }, armSpread: 0, legSpread: .12, dragon: true,
    parts: {
      legB:  { ...m(thigh(), 0), pivot: [-4 * H, LH, -hipZ] },
      shinB: { ...m(shin(), 0), pivot: [0, -D.LU * H, 0], parent: 'legB' },
      armB:  { ...m(neck(), 0), pivot: [1 * H, LH + shY, -shZ] },
      handB: { ...m(upperHead(-2), 0), pivot: [0, -D.AU * H, 0], parent: 'armB' },
      torso: { ...m(T, 0), pivot: [0, LH, 0] },
      head:  { ...m(crotchHead(), 0), pivot: [D.headX * H, LH + D.headY * H, 0] },
      legF:  { ...m(thigh(), 0), pivot: [-4 * H, LH, hipZ] },
      shinF: { ...m(shin(), 0), pivot: [0, -D.LU * H, 0], parent: 'legF' },
      armF:  { ...m(neck(), 0), pivot: [1 * H, LH + shY, shZ] },
      handF: { ...m(upperHead(2), 0), pivot: [0, -D.AU * H, 0], parent: 'armF' },
    },
  };
}
// AI가 쓰는 부위 안 지점 (월드 위치는 boss_dragon.js pt): 입 셋 · 날개 뿌리 · 몸 가운데
export const TGD_POINTS = {
  mouthF: ['handF', [-1 * H, -20 * H, 0]], mouthB: ['handB', [-1 * H, -20 * H, 0]], mouthC: ['head', [22 * H, -2 * H, 0]],
  wingN: ['torso', [-3 * H, 26 * H, 9 * H]], wingF: ['torso', [-3 * H, 26 * H, -9 * H]], core: ['torso', [0, 14 * H, 0]],
};
export const DRAGON_BUILDERS = { tg_dragon: tgDragon };
