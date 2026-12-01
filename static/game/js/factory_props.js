// 육포 공장(챕터 3) 소품·장식 — 지형(factory.js)과 따로 만듦
//  ① 녹슨 철망 울타리 + 위에 감긴 철조망: 길 뒤쪽 긴 울타리, 1층 우리(갇힌 인간돼지), 2층 끝 난간, 꼬챙이 구덩이 가장자리
//  ② 머리 위 갈고리 레일(I빔) + 사슬 + 매달린 고기 자루·고깃덩이·해골 새장 (천천히 흔들림 — 그릴 때 회전만 줌)
//  ③ 섬뜩한 장식: 뼈 울타리, 해골 피라미드, 갈비뼈 아치(구역 입구), 정육 도구 벽, 뼈 담근 소금물 통, 돼지 얼굴 도장 자루·육포 상자, 돼지 얼굴 칠판 메뉴
//  ④ 부술 수 있는 육포 건조대(Prop 'jerkyRack' — props.js): 부수면 인간 육포(회복)가 떨어짐. 모델은 아래 FACTORY_PROP_BUILDERS
// 장식은 모두 걸어다니는 길(LANE) 밖(뒤쪽 띠 z -5.9 ~ -3.5, 앞쪽 끝 z 5.2 ~)에만 둠. 수치는 config.js FACTORY_PROPS
// 정적인 것은 x 구간별로 합친 메시(청크)로 → 그리는 횟수가 적음. 흔들리는 것만 따로 그림
import { FACTORY_PROPS, LANE } from './config.js';
import { VoxGrid, meshGrid, hash3, FACES } from './voxel.js';
import { Chunks, box, line, shadeC, mixC, vnoise, rgb } from './env.js';
import { H } from './chars_hd.js';

// ---------------------------------------------------------------- 색 (흙빛·녹·뼈·마른 가죽, 선명한 건 피뿐)
const RUST = 0x7a4a2e, RUST_D = 0x553222, RUST_L = 0x8e5a38, STEEL = 0x6c6864, STEEL_D = 0x484542, STEEL_L = 0x8a8680;
const WOOD = 0x6e5038, WOOD_D = 0x4a3524, WOOD_L = 0x86623f;
const BONE = 0xc2b292, BONE_D = 0x968665, BONE_L = 0xd6c8a8;
const BLOOD = 0x9a1214, BLOOD_D = 0x5e0c0e, BLOOD_L = 0xb01a18;
const BURLAP = 0x93805e, BURLAP_D = 0x76654a, FLESH = 0xbc937c, FLESH_D = 0x92705c, MEAT = 0x7a2a22, MEAT_D = 0x5a1c18, FAT = 0xc8b49a;
const JERKY = 0x5a1e16, JERKY_D = 0x3e140f, JERKY_L = 0x74291d, CHALK = 0xc4beb0, BOARD = 0x2c2a27, BRINE = 0x5c5a36, STRAW = 0x8f8358, SKULL_EYE = 0x1e1612;

const hv = (x, y, z, s = 0) => hash3(x * 7 + s, y * 13 + 3, z * 5 + 11);
// 얼룩진 녹 쇠: 큰 얼룩(노이즈) + 잔 알갱이
const rustSteel = (seed = 0, k = 1) => (x, y, z) => {
  const n = vnoise((x + seed) * .18, (y + z) * .18, 3);
  const c = n > .62 ? RUST : n > .48 ? mixC(RUST_D, STEEL_D, .5) : n > .3 ? STEEL : STEEL_D;
  return shadeC(hv(x, y, z, seed) < .15 ? RUST_D : c, k);
};
const vary = (c, a = .14, seed = 0) => (x, y, z) => shadeC(c, 1 - a + hv(x, y, z, seed) * a * 2);
const woodC = (c = WOOD, seed = 0) => (x, y, z) => shadeC(hv(x >> 1, y, z, seed) < .18 ? WOOD_D : c, .9 + hv(x, y >> 2, z, seed + 1) * .2);
const boneC = (seed = 0) => (x, y, z) => { const h = hv(x, y, z, seed); return h < .1 ? BLOOD : h < .25 ? BONE_D : h > .85 ? BONE_L : BONE; };
// 피가 흘러내린 줄: 위에서 아래로 몇 줄 (x마다 길이가 다름)
const drip = (base, seed = 0, len = 6, p = .25) => (x, y, z, top) => (hash3(x + seed, 7, z) < p && top - y < 1 + hash3(x + seed, 9, z) * len) ? (top - y < 2 ? BLOOD_L : BLOOD) : base(x, y, z);

function ell(g, cx, cy, cz, rx, ry, rz, col) {
  for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 + ((z + .5 - cz) / rz) ** 2 > 1) continue;
    g.set(x, y, z, typeof col === 'function' ? col(x, y, z) : col);
  }
}
// 굵은 선 (반지름 r 원기둥 비슷하게)
function rod(g, x0, y0, z0, x1, y1, z1, r, col) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 1.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t, cz = z0 + (z1 - z0) * t;
    for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r + .3) g.set(x, y, z, typeof col === 'function' ? col(x, y, z) : col);
  }
}
// 글자·그림 도장 ('#' = 색, 위 행부터). 'z' = z 고정 면(가로 = x), 'x' = x 고정 면(가로 = z)
function stamp(g, rows, ax, ay, az, axis, c) {
  rows.forEach((row, r) => [...row].forEach((ch, i) => {
    if (ch !== '#') return;
    if (axis === 'x') g.set(ax, ay - r, az + i, c); else g.set(ax + i, ay - r, az, c);
  }));
}
// 돼지 얼굴 (9×9): 귀, 눈, 콧구멍 있는 코 — 자루·상자·칠판에 찍는 공장 상표
const PIG = [
  '##.....##',
  '#.#####.#',
  '.#.....#.',
  '#..#.#..#',
  '#.......#',
  '#..###..#',
  '#..#.#..#',
  '.#.###.#.',
  '..#####..',
];
// 사슬 (세로, 고리가 번갈아 가로·세로로 보임). x,z 중심, y0→y1
function chain(g, cx, cz, y0, y1, col = RUST_D) {
  for (let y = y0, i = 0; y <= y1; y += 3, i++) {
    if (i % 2) { g.set(cx, y, cz, col); g.set(cx, y + 2, cz, col); g.set(cx - 1, y + 1, cz, col); g.set(cx + 1, y + 1, cz, col); }
    else { g.set(cx, y, cz, col); g.set(cx, y + 2, cz, col); g.set(cx, y + 1, cz - 1, col); g.set(cx, y + 1, cz + 1, col); }
  }
}

// ================================================================ 철망 울타리
// 판 하나: 마름모 철망(얇게 — 앞면만 그림) + 기둥·위아래 봉 + (coil) 위에 둥글게 감긴 철조망 / (barb) 철조망 한 줄
// axis 'x' = 화면을 마주 보는 판, 'z' = 앞뒤로 뻗은 판 (옆에서 보면 얇음)
function fencePanel(ch, x0, y0, z0, len, h, o = {}) {
  const s = FACTORY_PROPS.fenceVox, n = Math.max(2, Math.round(len / s)), m = Math.max(2, Math.round(h / s)), ax = o.axis ?? 'x';
  const seed = Math.round(x0 * 13 + z0 * 7);
  const put = (gr, lx, ly, lz, opt) => {   // 판 좌표(u=길이, v=높이, w=두께) → 그리드 회전
    if (ax === 'x') ch.add(gr, s, x0 + lx, y0 + ly, z0 + lz, opt ?? {});
    else ch.add(gr, s, x0 + lz, y0 + ly, z0 + lx, opt ?? {});
  };
  const mk = (U, V, W) => ax === 'x' ? new VoxGrid(U, V, W) : new VoxGrid(W, V, U);
  const set = (gr, u, v, w, c) => ax === 'x' ? gr.set(u, v, w, c) : gr.set(w, v, u, c);
  // 철망 (마름모 구멍). 녹 얼룩·찢어진 구멍 조금
  const mesh = mk(n + 1, m + 1, 1), hole = o.hole ?? FACTORY_PROPS.fenceHole;
  for (let u = 1; u < n; u++) for (let v = 1; v < m; v++) {
    if (!((u + v) % hole === 0 || (u - v + 6000) % hole === 0)) continue;
    if (o.torn && vnoise(u * .12 + seed, v * .12, 5) > .78) continue;                  // 찢어져 벌어진 곳
    const k = vnoise((u + seed) * .09, v * .09, 1);
    set(mesh, u, v, 0, k > .58 ? RUST : k > .42 ? RUST_D : k > .25 ? STEEL_D : STEEL);
  }
  put(mesh, 0, 0, 0, ax === 'x' ? { thin: true, jitter: .2, seed } : { jitter: .2, seed });
  // 기둥·봉 (철망 앞뒤로 한 칸씩 두께)
  const top = m + (o.coil ? 4 : 0);
  const fr = mk(n + 1, top + 1, 3), col = rustSteel(seed);
  const posts = Math.max(1, Math.round(len / 2.2));
  for (let i = 0; i <= posts; i++) {
    const u0 = Math.min(n - 1, Math.round(i * n / posts));
    for (let v = 0; v <= top; v++) for (let du = 0; du < 2; du++) for (let w = 0; w < 3; w++) set(fr, u0 + du, v, w, col(u0 + du, v, w));
    if (o.coil) for (let k = 1; k <= 4; k++) set(fr, u0, m + k, 0, col(u0, m + k, 0));                // 철조망 받침 (뒤로 꺾인 팔)
  }
  for (let u = 0; u <= n; u++) for (const v of [0, m]) set(fr, u, v, 1, col(u, v, 1));
  if (o.mid) for (let u = 0; u <= n; u++) set(fr, u, Math.round(m * .5), 1, col(u, 1, 1));
  put(fr, 0, 0, -s, null);
  // 둥근 철조망 (나선) — 판 위에 얹음
  if (o.coil) {
    const R = Math.round(FACTORY_PROPS.coilR / s), cg = mk(n + 1, 2 * R + 3, 2 * R + 3), pitch = FACTORY_PROPS.coilPitch / s;
    for (let t = 0; t <= n; t += .12) {
      const a = t / pitch * Math.PI * 2, v = R + 1 + Math.round(Math.sin(a) * R), w = R + 1 + Math.round(Math.cos(a) * R), u = Math.round(t + Math.cos(a) * 1.2);
      if (u < 0 || u > n) continue;
      const c = hv(u, v, w, seed) < .3 ? RUST : STEEL_D;
      set(cg, u, v, w, c);
      if (hv(u, v, w, seed + 5) < .07) { set(cg, u, v + 1, w, STEEL); set(cg, u, v, w + 1, STEEL); }   // 가시
    }
    put(cg, 0, (m + 1) * s, -(R + 1) * s + .5 * s, null);
  } else if (o.barb) {   // 철조망 한 줄 (가시 4칸마다)
    const bg = mk(n + 1, 3, 3);
    for (let u = 0; u <= n; u++) { set(bg, u, 1, 1, u % 2 ? RUST_D : STEEL_D); if (u % 4 === 0) { set(bg, u, 0, 1, STEEL); set(bg, u, 2, 1, STEEL); set(bg, u, 1, 0, STEEL); set(bg, u, 1, 2, STEEL); } }
    put(bg, 0, (m + 1) * s, -s, null);
  }
}
// 긴 울타리: len을 2m 안팎의 판으로 나눔 (gaps: [a, b] 구간은 비움 — 아치·문 자리)
function fenceRun(ch, x0, x1, y0, z, h, o = {}) {
  const segs = Math.max(1, Math.round((x1 - x0) / 2));
  const w = (x1 - x0) / segs;
  for (let i = 0; i < segs; i++) {
    const a = x0 + i * w;
    if (o.gaps?.some(([g0, g1]) => a + w > g0 && a < g1)) continue;
    fencePanel(ch, a, typeof y0 === 'function' ? y0(a + w / 2) : y0, z, w, h, { ...o, torn: o.torn && hash3(Math.round(a * 3), 1, 2) < .35 });
  }
}
function fenceRunZ(ch, x, z0, z1, y0, h, o = {}) {
  const segs = Math.max(1, Math.round((z1 - z0) / 2)), w = (z1 - z0) / segs;
  for (let i = 0; i < segs; i++) fencePanel(ch, x, y0, z0 + i * w, w, h, { ...o, axis: 'z' });
}
// 쇠창살 문 (우리 앞) — 세로 창살 + 가로 띠 + 빗장
function gate(ch, x0, y0, z0, w, h) {
  const s = FACTORY_PROPS.fenceVox, n = Math.round(w / s), m = Math.round(h / s), g = new VoxGrid(n + 1, m + 1, 3), col = rustSteel(x0 * 9);
  for (let u = 0; u <= n; u += 3) for (let v = 0; v <= m; v++) { g.set(u, v, 1, col(u, v, 1)); }
  for (const v of [0, 1, Math.round(m * .5), m - 1, m]) for (let u = 0; u <= n; u++) for (let w2 = 0; w2 < 3; w2++) g.set(u, v, w2, col(u, v, w2));
  box(g, n - 5, Math.round(m * .45), 0, n - 2, Math.round(m * .45) + 2, 2, STEEL_L);   // 빗장
  ch.add(g, s, x0, y0, z0 - s);
}

// ================================================================ 우리 안: 갇힌 인간돼지 (움직이지 않는 덩어리)
function captive(flip, seed) {
  const g = new VoxGrid(22, 16, 11), F = (x, y, z) => { const h = hv(x, y, z, seed); return h < .12 ? FLESH_D : h < .16 ? BLOOD : h > .9 ? shadeC(FLESH, 1.1) : FLESH; };
  const X = x => flip ? 21 - x : x;
  const e = (cx, cy, cz, rx, ry, rz, c) => ell(g, X(cx), cy, cz, rx, ry, rz, c);
  const pose = hv(seed, 1, 2);
  e(9, 8, 5.5, 6.5, 3.6, 3.8, F);                              // 웅크린 몸통 (등이 둥글게)
  e(10, 10.4, 5.5, 4, 2.2, 3, F);                              // 등 혹 (척추가 튀어나옴)
  for (let x = 5; x < 15; x += 2) g.set(X(x), 12, 5, FLESH_D);
  e(16.2, 9 + pose * 2, 5.5, 2.8, 2.6, 2.5, F);                // 머리 (앞으로 숙임)
  for (const z of [4, 7]) g.set(X(18), Math.round(9.5 + pose * 2), z, SKULL_EYE);   // 눈
  for (let z = 4; z <= 7; z++) g.set(X(19), Math.round(8 + pose * 2), z, z % 2 ? BONE_L : BLOOD);   // 이빨 + 피
  g.set(X(19), Math.round(7 + pose * 2), 5, BLOOD_L); g.set(X(19), Math.round(6 + pose * 2), 5, BLOOD);   // 침 섞인 피
  for (const z of [3, 8]) {                                    // 팔 (앞발처럼 짚음)
    line(g, X(14), 7, z, X(15), 3, z, FLESH, 1); line(g, X(15), 3, z, X(16), 0, z, FLESH_D, 1);
    line(g, X(5), 7, z, X(3), 3, z, FLESH, 1); line(g, X(3), 3, z, X(6), 0, z, FLESH_D, 1);   // 접은 다리
  }
  box(g, X(flip ? 6 : 3), 5, 2, X(flip ? 3 : 6), 7, 9, (x, y, z) => hv(x, y, z, 4) < .5 ? STRAW : shadeC(STRAW, .8));   // 지푸라기 허리 가리개
  return g;
}

// ================================================================ 뼈 · 해골
// 해골 하나 (5×5×5, +z가 얼굴)
function skull(g, x, y, z, seed = 0, bloody = .3) {
  const C = (a, b, c) => { const h = hv(a, b, c, seed); return h < bloody * .4 ? BLOOD : h < .25 ? BONE_D : BONE; };
  box(g, x, y + 1, z, x + 4, y + 4, z + 4, C); box(g, x + 1, y, z + 1, x + 3, y, z + 4, C);
  g.set(x + 1, y + 2, z + 4, SKULL_EYE); g.set(x + 3, y + 2, z + 4, SKULL_EYE); g.set(x + 2, y + 1, z + 4, BONE_D);
  g.set(x + 1, y, z + 4, BONE_L); g.set(x + 3, y, z + 4, BONE_L); g.set(x + 2, y, z + 4, SKULL_EYE);
  if (hv(seed, 2, 3) < bloody) for (let k = 4; k > 1; k--) g.set(x + 1 + (seed % 3), y + k, z + 4, BLOOD);
}
// 해골 피라미드 (층 rows, 앞뒤 2줄) + 바닥 핏물
function skullPyramid(rows = 4) {
  const g = new VoxGrid(rows * 5 + 6, rows * 5 + 2, 14);
  box(g, 0, 0, 0, rows * 5 + 5, 0, 13, (x, y, z) => vnoise(x * .3, z * .3, 4) > .45 ? BLOOD_D : -2);
  for (let r = 0; r < rows; r++) for (let i = 0; i < rows - r; i++) for (const zz of [1, 7]) {
    if (zz === 1 && r === rows - 1) continue;
    skull(g, 3 + r * 2.5 + i * 5 | 0, 1 + r * 5, zz + (r % 2), i * 7 + r * 3 + zz, .45);
  }
  return g;
}
// 뼈 울타리: 정강이뼈 기둥 + 철조망 가로줄 + 녹슨 받침
function boneFence(len = 2.6) {
  const n = Math.round(len / .05), g = new VoxGrid(n, 26, 6);
  for (let x = 1; x < n - 2; x += 5) {
    const t = 18 + Math.floor(hv(x, 1, 1) * 6), col = boneC(x);
    box(g, x, 2, 2, x + 1, t, 3, col);
    box(g, x - 1, t, 1, x + 2, t + 2, 4, col);                 // 뼈 머리 (두 갈래)
    g.set(x, t + 2, 2, -1); g.set(x + 1, t + 2, 3, -1);
    for (let y = 2; y < 2 + hv(x, 3, 3) * 8; y++) g.set(x, y, 4, BLOOD);   // 아래 피 묻음
  }
  for (const b of [0, n - 4]) box(g, b, 0, 0, b + 3, 4, 5, rustSteel(b));   // 받침
  for (const y of [7, 14]) for (let x = 0; x < n; x++) { g.set(x, y + ((x >> 2) & 1), 4, x % 3 ? RUST_D : STEEL_D); if (x % 5 === 2) g.set(x, y + 2, 4, STEEL); }
  return g;
}
// 갈비뼈 아치 (구역 입구): 척추를 반원으로 굽히고 갈비뼈를 앞뒤로 뻗음. 아래 기둥에 녹슨 띠
function ribArch() {
  const W = 52, Hh = 64, D = 16, g = new VoxGrid(W, Hh, D), cx = W / 2 - .5, R = 21;
  const legH = 26;
  for (const side of [-1, 1]) {
    const x = Math.round(cx + side * R);
    for (let y = 0; y <= legH; y++) {
      box(g, x - 2, y, 6, x + 2, y, 9, (y % 3 === 0) ? BONE_D : boneC(x)(x, y, 7));
      if (y % 3 === 1) for (let k = 1; k <= 5; k++) { g.set(x - 3 - (k >> 2), y, 6 - k + 2, BONE); g.set(x - 3 - (k >> 2), y, 9 + k - 2, BONE); g.set(x + 3 + (k >> 2), y, 6 - k + 2, BONE); g.set(x + 3 + (k >> 2), y, 9 + k - 2, BONE); }   // 갈비뼈
      if (hv(x, y, 1) < .08) g.set(x + side * 3, y, 10, BLOOD);
    }
    for (const yb of [2, legH - 3]) box(g, x - 3, yb, 4, x + 3, yb + 2, 11, rustSteel(yb));   // 녹슨 띠
  }
  for (let a = 0; a <= Math.PI; a += .025) {                    // 위 반원
    const x = Math.round(cx + Math.cos(a) * R), y = Math.round(legH + Math.sin(a) * (R + 4));
    box(g, x - 2, y - 1, 6, x + 2, y + 2, 9, boneC(7)(x, y, 7));
    if (Math.round(a * 40) % 3 === 0) {
      const nx = Math.cos(a), ny = Math.sin(a);
      for (let k = 1; k <= 6; k++) for (const zz of [5 - k + 1, 10 + k - 1]) g.set(Math.round(x + nx * (2 + k * .4)), Math.round(y + ny * (2 + k * .4)), Math.max(0, Math.min(D - 1, zz)), k > 4 && hv(x, k, zz) < .4 ? BLOOD : BONE);
    }
    if (hv(x, y, 3) < .1) for (let d = 1; d < 2 + hv(x, y, 4) * 7; d++) g.set(x, y - 2 - d, 10, d < 3 ? MEAT : BLOOD);   // 고기 찌꺼기 늘어짐
  }
  skull(g, Math.round(cx) - 2, legH + R + 3, 8, 3, .8);         // 꼭대기 해골
  return g;
}

// ================================================================ 정육·육포 소품
// 정육 도구 벽: 나무판 + 식칼·톱·갈고리 + 아래 선반
function toolWall() {
  const g = new VoxGrid(40, 26, 5), w = woodC(WOOD, 3);
  box(g, 0, 0, 0, 39, 25, 1, w);
  for (const x of [0, 39]) box(g, x, 0, 0, x, 25, 2, WOOD_D);
  for (const y of [0, 25]) box(g, 0, y, 0, 39, y, 2, rustSteel(y));
  const B = (x, y) => hv(x, y, 9) < .2 ? BLOOD : hv(x, y, 8) < .5 ? STEEL_L : STEEL;
  box(g, 3, 13, 2, 8, 20, 2, B); box(g, 5, 20, 2, 6, 23, 2, WOOD_D);                // 식칼 1
  box(g, 10, 12, 2, 14, 19, 2, B); box(g, 11, 19, 2, 12, 22, 2, WOOD_D);            // 식칼 2
  for (let y = 9; y <= 22; y++) { g.set(17, y, 2, STEEL_D); g.set(18, y, 2, y % 2 ? STEEL_L : BLOOD); }   // 톱 날
  box(g, 16, 22, 2, 21, 23, 2, WOOD); box(g, 21, 9, 2, 21, 22, 2, STEEL_D);
  for (const x of [26, 32]) { for (let y = 15; y <= 22; y++) g.set(x, y, 2, STEEL_D); for (let k = 0; k < 4; k++) g.set(x + k, 14 - (k > 2 ? 1 : 0) + (k === 3 ? 2 : 0), 2, k === 3 ? BLOOD : STEEL); g.set(x + 3, 15, 2, BLOOD); g.set(x + 3, 16, 2, STEEL); }   // 갈고리
  box(g, 1, 4, 2, 38, 5, 4, woodC(WOOD_L, 4));                  // 선반
  box(g, 6, 6, 3, 10, 7, 4, (x, y, z) => hv(x, y, z) < .5 ? FAT : BLOOD);   // 피 묻은 천
  box(g, 22, 6, 3, 27, 6, 4, STEEL_D);                          // 숫돌
  for (let x = 2; x < 38; x++) if (hv(x, 1, 1) < .25) for (let y = 3; y > 3 - hv(x, 2, 2) * 4; y--) g.set(x, y, 2, BLOOD);
  return g;
}
// 뼈 담근 소금물 통: 나무통 + 쇠테 + 탁한 물 + 뼈 + 흘러넘친 국물
function brineBarrel(seed) {
  const g = new VoxGrid(16, 22, 16);
  for (let y = 0; y <= 17; y++) {
    const r = 6.5 + Math.sin(y / 17 * Math.PI) * 1;
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const d = Math.hypot(x - 7.5, z - 7.5);
      if (d > r) continue;
      if (y === 17) g.set(x, y, z, d > r - 1.2 ? WOOD_D : vary(BRINE, .2, seed)(x, y, z));
      else if (d > r - 1.2) g.set(x, y, z, (y === 3 || y === 13) ? rustSteel(seed)(x, y, z) : ((Math.round(Math.atan2(z - 7.5, x - 7.5) * 4) % 2) ? WOOD : WOOD_D));
      if (y < 17 && d > r - 1.2 && y > 10 && hv(x, y, z, seed) < .08) g.set(x, y, z, BRINE);   // 넘쳐 흐른 국물
    }
  }
  rod(g, 5, 16, 6, 9, 21, 9, .7, BONE); ell(g, 9, 21, 9, 1.3, 1, 1.3, BONE_L);   // 뼈 1
  rod(g, 10, 16, 10, 12, 20, 6, .7, BONE_D); ell(g, 12, 20, 6, 1.2, 1, 1.2, BONE);
  g.set(6, 17, 10, MEAT); g.set(7, 17, 10, MEAT_D); g.set(10, 17, 5, MEAT);
  return g;
}
// 돼지 도장 자루 (burlap) — 묶은 주둥이
function sack(seed, big = 1) {
  const W = Math.round(12 * big), Hh = Math.round(15 * big), g = new VoxGrid(W, Hh + 3, W);
  ell(g, W / 2, Hh * .45, W / 2, W / 2, Hh * .5, W / 2 - .5, (x, y, z) => { const h = hv(x, y, z, seed); return h < .2 ? BURLAP_D : (x + y) % 2 && h < .5 ? shadeC(BURLAP, .94) : BURLAP; });
  box(g, W / 2 - 1, Hh - 2, W / 2 - 1, W / 2 + 1, Hh + 1, W / 2 + 1, BURLAP_D);
  box(g, W / 2 - 2, Hh - 2, W / 2 - 2, W / 2 + 2, Hh - 2, W / 2 + 2, 0x6a5a3a);   // 묶은 끈
  stamp(g, PIG, Math.round(W / 2 - 4.5), Math.round(Hh * .78), W - 1, 'z', 0x6a2a1e);
  for (let x = 1; x < W - 1; x++) for (let z = W - 3; z < W; z++) if (g.get(x, 1, z) >= 0 && hv(x, 1, z, seed) < .4) g.set(x, 1, z, BLOOD_D);
  return g;
}
// 육포 상자 (뚜껑 없음, 돼지 도장, 안에 육포)
function jerkyCrate(seed, full = true) {
  const g = new VoxGrid(16, 12, 12), w = woodC(0x8a6a48, seed);
  box(g, 0, 0, 0, 15, 10, 11, (x, y, z) => (y % 4 === 3) ? WOOD_D : w(x, y, z));
  box(g, 1, 1, 1, 14, 10, 10, -1);
  box(g, 1, 0, 1, 14, 0, 10, WOOD_D);
  for (const x of [0, 15]) for (const z of [0, 11]) box(g, x, 0, z, x, 10, z, WOOD_D);
  stamp(g, PIG, 3, 8, 11, 'z', 0x5a2018);
  if (full) for (let x = 1; x <= 14; x++) for (let z = 1; z <= 10; z++) {
    const h = 8 + Math.round(hv(x, 2, z, seed) * 3);
    for (let y = 1; y <= h; y++) g.set(x, y, z, (x + z * 2) % 5 === 0 ? JERKY_D : ((x >> 1) + z) % 3 ? JERKY : JERKY_L);
  }
  return g;
}
// 돼지 얼굴 칠판 메뉴 (A자 받침)
function chalkboard() {
  const g = new VoxGrid(22, 32, 10), w = woodC(WOOD, 7);
  for (const x of [0, 20]) { line(g, x, 0, 1, x, 30, 4, WOOD); line(g, x + 1, 0, 1, x + 1, 30, 4, WOOD_D); line(g, x, 0, 9, x, 26, 5, WOOD_D); }   // 다리 (앞뒤)
  box(g, 1, 8, 4, 20, 30, 5, (x, y, z) => (x === 1 || x === 20 || y === 8 || y === 30) ? w(x, y, z) : vary(BOARD, .15)(x, y, z));
  // 칠판 면 (기울어 있지만 복셀이라 앞면에 그림): 돼지 얼굴 + 육포 줄 + 점선 가격
  stamp(g, PIG, 6, 28, 6, 'z', CHALK);
  for (const [y, k] of [[17, 0], [13, 1]]) {
    for (let x = 3; x <= 8; x++) { g.set(x, y, 6, (x + k) % 2 ? JERKY_L : JERKY); g.set(x, y - 1, 6, JERKY); }
    for (let x = 11; x <= 18; x += 2) g.set(x, y - 1, 6, CHALK);
  }
  for (let x = 3; x <= 18; x++) if (hv(x, 3, 1) < .2) g.set(x, 9, 6, BLOOD);
  return g;
}
// 먹이 구유 (우리 안): 쇠 구유 + 고기 찌꺼기
function trough() {
  const g = new VoxGrid(28, 8, 10), c = rustSteel(5);
  box(g, 0, 0, 0, 27, 6, 9, c); box(g, 1, 2, 1, 26, 6, 8, -1);
  box(g, 1, 2, 1, 26, 4, 8, (x, y, z) => { const h = hv(x, y, z, 2); return h < .3 ? MEAT : h < .5 ? MEAT_D : h < .6 ? BONE : h < .7 ? FAT : BLOOD_D; });
  return g;
}
// 바닥 지푸라기 (얇게 흩어짐)
function straw(w, d, seed) {
  const g = new VoxGrid(w, 1, d);
  for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) { const n = vnoise((x + seed) * .2, z * .2, 6); if (n > .5 && hv(x, 0, z, seed) < .7) g.set(x, 0, z, hv(x, 1, z) < .5 ? STRAW : shadeC(STRAW, .78)); }
  return g;
}
// 핏물 웅덩이 (바닥에 얇게)
function bloodPool(w, d, seed) {
  const g = new VoxGrid(w, 1, d);
  for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) { const r = Math.hypot((x - w / 2) / (w / 2), (z - d / 2) / (d / 2)) + vnoise(x * .3 + seed, z * .3, 8) * .5; if (r < 1) g.set(x, 0, z, r < .5 ? BLOOD_D : 0x6e1010); }
  return g;
}

// ================================================================ 갈고리 레일 (I빔) + 받침 기둥
function railBeam(len) {
  const s = .06, n = Math.round(len / s), g = new VoxGrid(n, 8, 7), c = rustSteel(len * 3);
  box(g, 0, 7, 0, n - 1, 7, 6, c); box(g, 0, 0, 0, n - 1, 0, 6, c); box(g, 0, 1, 3, n - 1, 6, 3, c);   // 위아래 날개 + 가운데 판
  for (let x = 2; x < n; x += 6) for (const z of [0, 6]) { g.set(x, 7, z, STEEL_L); g.set(x, 0, z, STEEL_L); }   // 리벳
  for (let x = 0; x < n; x++) if (hv(x, 5, 1) < .06) for (let y = 0; y > -1; y--) g.set(x, 0, 3, BLOOD_D);
  return g;
}
function railColumn(h, arm) {
  const s = .06, m = Math.round(h / s), a = Math.round(arm / s), g = new VoxGrid(6, m + 1, a + 4), c = rustSteel(h * 7);
  box(g, 1, 0, 0, 4, m, 3, c);                                  // 기둥 (z 0~3 = 뒤쪽)
  box(g, 1, m - 3, 0, 4, m, a + 3, c);                          // 앞으로 뻗은 팔
  for (let k = 0; k < Math.min(a, 12); k++) box(g, 2, m - 4 - k, 4 + k, 3, m - 4 - k, 4 + k, c);   // 버팀대
  box(g, 0, 0, 0, 5, 1, 3, STEEL_D);
  return g;
}

// ================================================================ 흔들리는 매달린 것 (모델: 원점 = 레일 아래 매달린 점, 아래로 늘어짐)
const hang = (r, w, h, d, paint) => { const g = new VoxGrid(w, h, d); paint(g); return meshGrid(r, g, H, [w / 2, h, d / 2]); };
const trolley = (g, cx, cz, top) => { box(g, cx - 2, top - 2, cz - 1, cx + 2, top, cz + 1, STEEL_D); g.set(cx - 2, top, cz, STEEL_L); g.set(cx + 2, top, cz, STEEL_L); };
const hookAt = (g, cx, cz, y) => { for (let k = 0; k < 4; k++) g.set(cx, y - k, cz, STEEL); g.set(cx + 1, y - 4, cz, STEEL); g.set(cx + 2, y - 3, cz, STEEL); g.set(cx + 2, y - 2, cz, BLOOD); };
export const FACTORY_PROP_BUILDERS = {
  // 고기 자루: 사슬 → 갈고리 → 피 배어 나온 자루 (돼지 도장)
  fp_sack: r => hang(r, 14, 46, 14, g => {
    trolley(g, 7, 7, 45); chain(g, 7, 7, 20, 42); hookAt(g, 7, 7, 21);
    const s = sack(11, 1.05);
    for (let x = 0; x < s.w; x++) for (let y = 0; y < s.h; y++) for (let z = 0; z < s.d; z++) { const c = s.get(x, y, z); if (c >= 0) g.set(x + 1, y + 2, z + 1, y < 5 && hv(x, y, z) < .45 ? BLOOD : c); }
    for (let k = 0; k < 3; k++) g.set(7, 1 - k, 9, BLOOD);   // 바닥으로 떨어지는 핏방울
  }),
  // 고깃덩이 묶음: 거꾸로 매달린 몸통 고기 + 드러난 갈비뼈 + 묶은 밧줄
  fp_carcass: r => hang(r, 16, 52, 12, g => {
    trolley(g, 8, 6, 51); chain(g, 8, 6, 34, 48); hookAt(g, 8, 6, 35);
    ell(g, 8, 18, 6, 5.5, 14, 4.5, (x, y, z) => { const h = hv(x, y, z, 5); return h < .15 ? FAT : h < .5 ? MEAT : h < .7 ? MEAT_D : BLOOD; });
    for (let y = 12; y <= 26; y += 2) for (let x = 4; x <= 12; x++) if (Math.abs(x - 8) > 1) g.set(x, y, 10, BONE);   // 갈비뼈
    for (let y = 10; y <= 28; y++) g.set(8, y, 10, BONE_D);                                                           // 척추
    for (const y of [8, 30]) box(g, 2, y, 1, 14, y, 11, (x, yy, z) => g.get(x, yy, z) >= 0 ? 0x6a5a3a : -2);         // 밧줄
    for (const x of [5, 11]) box(g, x - 1, 31, 5, x + 1, 34, 7, FLESH_D);                                            // 묶인 다리 끝
    for (let k = 0; k < 5; k++) g.set(8, 4 - k, 7, k < 2 ? BLOOD_L : BLOOD);
  }),
  // 빈 갈고리 + 짧은 사슬
  fp_hook: r => hang(r, 8, 30, 8, g => { trolley(g, 4, 4, 29); chain(g, 4, 4, 8, 26); hookAt(g, 4, 4, 9); g.set(6, 4, 4, BLOOD); }),
  // 해골이 든 새장
  fp_cage: r => hang(r, 20, 56, 20, g => {
    trolley(g, 10, 10, 55); chain(g, 10, 10, 34, 52);
    const c = rustSteel(4);
    for (let y = 0; y <= 30; y++) for (let a = 0; a < 16; a++) {
      const ang = a / 16 * Math.PI * 2, rr = y > 24 ? 8 - (y - 24) * 1.1 : 8, x = Math.round(10 + Math.cos(ang) * rr), z = Math.round(10 + Math.sin(ang) * rr);
      if (y % 10 === 0 || y === 30 || a % 2 === 0) g.set(x, y, z, c(x, y, z));
    }
    ell(g, 10, 0, 10, 8, .6, 8, c);
    skull(g, 7, 13, 9, 2, .2);                                  // 앉은 해골
    for (let y = 4; y <= 12; y++) g.set(9, y, 11, BONE_D);
    for (let y = 6; y <= 11; y += 2) for (let x = 7; x <= 12; x++) if (x !== 9) g.set(x, y, 11, BONE);
    rod(g, 9, 4, 11, 14, 3, 13, .6, BONE); rod(g, 9, 4, 11, 5, 2, 13, .6, BONE);       // 다리뼈
    rod(g, 11, 11, 11, 15, 7, 12, .6, BONE); rod(g, 15, 7, 12, 16, 12, 14, .5, BONE_D);  // 창살 잡은 팔
    box(g, 4, 1, 6, 16, 1, 14, (x, y, z) => hv(x, y, z) < .25 ? BLOOD_D : -2);
  }),
  // ---- 부술 수 있는 육포 건조대 (Prop 'jerkyRack'): 나무 기둥 두 개 + 가로대 3줄 + 늘어진 육포 줄 (원점 = 바닥 가운데)
  jerkyRack: r => { const g = new VoxGrid(26, 34, 9); paintRack(g); return meshGrid(r, g, H, [13, 0, 4.5]); },
  // ---- 인간 육포 (회복 아이템): 끈으로 묶은 검붉은 육포 다발
  jerky: r => { const g = new VoxGrid(9, 4, 7); paintJerky(g); return meshGrid(r, g, H, [4.5, 0, 3.5]); },
};
function paintRack(g) {
  const w = woodC(WOOD_L, 2);
  for (const x of [1, 23]) {
    box(g, x, 0, 3, x + 1, 33, 5, w);
    box(g, x - 1, 0, 0, x + 2, 1, 8, WOOD_D);                  // 발
    box(g, x, 30, 3, x + 1, 33, 5, rustSteel(x));              // 쇠 꼭지
    line(g, x + (x < 10 ? 1 : 0), 2, 1, x + (x < 10 ? 1 : 0), 7, 3, WOOD_D);
  }
  for (const y of [31, 20, 9]) {
    box(g, 1, y, 4, 24, y, 4, rustSteel(y));                    // 쇠 가로대
    for (let x = 3; x <= 22; x += 2) {                          // 육포 줄: 길이·색 다르게, 끝이 말림
      const L = 6 + Math.floor(hv(x, y, 1) * 4), c = hv(x, y, 2) < .3 ? JERKY_L : hv(x, y, 3) < .3 ? JERKY_D : JERKY;
      for (let k = 1; k <= L; k++) { g.set(x, y - k, 4, k === L ? JERKY_D : c); if (k < L - 1) g.set(x, y - k, 5, shadeC(c, .85)); }
      if (hv(x, y, 4) < .3) g.set(x, y - L - 1, 4, BLOOD);       // 떨어지는 핏물
    }
  }
}
function paintJerky(g) {
  for (let i = 0; i < 4; i++) {                                 // 육포 네 줄 (엇갈려 쌓임)
    const z = [0, 2, 4, 6][i], y = i % 2, x0 = i === 3 ? 1 : 0;
    for (let x = x0; x < 9 - (i === 1 ? 1 : 0); x++) for (let dz = 0; dz < 1 + (i < 3 ? 1 : 0); dz++) if (z + dz < 7) g.set(x, y, z + dz, (x + i) % 3 === 0 ? JERKY_L : (x + dz) % 4 === 1 ? JERKY_D : JERKY);
  }
  for (let z = 0; z < 7; z++) { g.set(4, 2, z, 0x8a7a50); }     // 묶은 끈
  g.set(4, 3, 3, 0x8a7a50); g.set(5, 3, 3, 0x8a7a50);
}

// ================================================================ 배치 (시험장 배치에 맞춰). 결과: { chunks, swing }
// lay = factoryTestLayout(), elev(x) = 바닥 높이
export function buildFactoryProps(r, lay, elev) {
  const P = FACTORY_PROPS, ch = new Chunks(8), swing = [];
  const zB = P.backFenceZ, zPen = P.penFrontZ;
  const s5 = .05, s6 = .06;
  const at = (g, s, x, z, y = null) => ch.add(g, s, x, y ?? elev(x + g.w * s / 2), z);
  const floors = lay.floors, F1 = floors[0], F2 = floors[floors.length - 1];
  const pits = lay.pits;
  const end = Math.min(F2.b, lay.L);                                // 카메라가 가는 끝
  const fb = f => Math.min(f.b, lay.L + 6);                         // 층 끝 (화면에 보일 수 있는 데까지만 만듦)
  const v1 = Math.max(F1.a, P.viewMinX);                            // 카메라가 보여 주는 왼쪽 끝 (그보다 왼쪽 장식은 안 보임)
  const inPit = (a, b) => pits.some(p => b > p.a - .2 && a < p.b + .2);
  // ⓪ 뒤 울타리 너머 바닥: 지형 바닥(z -6까지)과 뒷벽 사이 틈이 하얗게 비어 보여서 어두운 흙바닥 띠로 메움 (층 바닥보다 2cm 아래)
  const fill = (a, b, y) => { for (let x = a; x < b; x += 4) { const x1 = Math.min(b, x + 4), mb = ch.mb(x, x1, P.backFillZ); mb.quad(FACES[2], x, y - .02, P.backFillZ, x1 - x, 0, zB + .4 - P.backFillZ, rgb(0x2a2420)); } };
  for (const f of floors) fill(Math.max(f.a, P.viewMinX - 6), fb(f), f.y);
  for (const rp of lay.ramps) fill(rp.a, rp.b, rp.from);
  // ① 길 뒤쪽 긴 울타리 (위에 둥근 철조망). 2층은 아치 자리 비움
  const arch = { x: F2.a + 1.5, w: 52 * s5 };
  fenceRun(ch, F1.a, F1.b, F1.y, zB, P.fenceH, { coil: true, torn: true });
  for (const rp of lay.ramps) fenceRun(ch, rp.a, rp.b, rp.from, zB, P.fenceH, { coil: true });   // 경사로 뒤 (1층 바닥)
  fenceRun(ch, F2.a, fb(F2), F2.y, zB, P.fenceH, { coil: true, torn: true, gaps: [[arch.x - .1, arch.x + arch.w + .1]] });
  // 2층 가장자리: 경사로 뒤쪽 낭떠러지(2층 → 1층) 난간 + 앞쪽 끝 난간(화면 아래 끝, 낮게)
  fenceRunZ(ch, F2.a + .05, zB, lay.ramps[0] ? -4.3 : -3.6, F2.y, P.railH, { barb: true });
  fenceRun(ch, F2.a, fb(F2), F2.y, P.frontRailZ, P.frontRailH, { mid: true, gaps: pits.map(p => [p.a - .4, p.b + .4]) });
  // 꼬챙이 구덩이 가장자리: 길 밖(뒤·앞)만 막음 — 길은 뛰어 건너야 하므로 비움
  for (const p of pits) {
    const y = elev(p.a - .1);
    fencePanel(ch, p.a, y, P.pitBackZ, p.b - p.a, P.railH, { barb: true });
    fencePanel(ch, p.a, y, P.pitFrontZ, p.b - p.a, P.railH, { barb: true });
    for (const x of [p.a - .06, p.b]) { fencePanel(ch, x, y, zB + .1, P.pitBackZ - zB - .1, P.railH, { axis: 'z', barb: true }); fencePanel(ch, x, y, P.pitFrontZ, 1.5, P.railH, { axis: 'z', barb: true }); }
  }
  // ② 1층 우리: 앞 울타리(문 하나) + 옆 칸막이 + 갇힌 인간돼지 + 구유 + 지푸라기
  const pens = [{ a: v1, b: v1 + 10, y: F1.y }, { a: v1 + 10.5, b: v1 + 15.5, y: F1.y }, { a: end - 9.5, b: end - 1.5, y: F2.y }].filter(p => p.b < (floors.find(f => p.a >= f.a && p.a < f.b)?.b ?? 0));
  pens.forEach((pn, k) => {
    const gx = pn.a + (pn.b - pn.a) * .5 - .7;
    fenceRun(ch, pn.a, gx, pn.y, zPen, P.penH, { barb: true, hole: P.penHole });
    gate(ch, gx, pn.y, zPen, 1.4, P.penH + .2);
    fenceRun(ch, gx + 1.4, pn.b, pn.y, zPen, P.penH, { barb: true, hole: P.penHole });
    for (const x of [pn.a, pn.b]) fencePanel(ch, x, pn.y, zB, zPen - zB, P.penH, { axis: 'z', coil: false, barb: true });
    for (let x = pn.a + .3; x < pn.b - 1; x += 2.6) at(straw(46, 40, x * 3), s5, x, zB + .1, pn.y + .01);
    at(trough(), s5, pn.b - 2.6 - k * .7, zB + .5, pn.y);
    for (let i = 0, n = 3 + (k % 2); i < n; i++) {
      const x = pn.a + .6 + (i + hash3(k, i, 1) * .5) * (pn.b - pn.a - 1.6) / n, z = zPen - .95 - hash3(i, k, 2) * .7;
      at(captive(hash3(i, k, 3) < .5, i * 5 + k), P.captiveVox, x, z, pn.y);
    }
  });
  // ③ 머리 위 갈고리 레일 (층마다) + 받침 기둥 + 매달린 것들(흔들림)
  const kinds = ['fp_sack', 'fp_carcass', 'fp_sack', 'fp_hook', 'fp_carcass', 'fp_sack'];
  let hi = 0;
  for (const f of floors) {
    const yR = f.y + P.railY, b = fb(f), len = b - f.a;
    for (let x = f.a; x < b; x += 8) { const L = Math.min(8, b - x); ch.add(railBeam(L), s6, x, yR, P.railZ - 3.5 * s6); }
    for (let x = f.a + 2; x < b - 1; x += P.columnGap) if (!inPit(x, x + .4)) ch.add(railColumn(P.railY + .45, P.railZ - zB + .1), s6, x, f.y, zB - .35);
    for (let x = f.a + 1.2; x < b - .5; x += P.hookGap) {
      const kind = (Math.abs(x - (f.a + len * .62)) < P.hookGap / 2) ? 'fp_cage' : kinds[hi++ % kinds.length];
      swing.push({ model: kind, x: x + hash3(Math.round(x * 3), 1, 1) * .4, y: yR, z: P.railZ, ph: hash3(Math.round(x * 5), 2, 2) * 6.28, amp: P.swayAmp * (kind === 'fp_cage' ? 1.6 : .6 + hash3(Math.round(x), 3, 3)), w: P.swaySpeed * (.8 + hash3(Math.round(x), 4, 4) * .5) });
    }
  }
  // ④ 섬뜩한 장식 (뒤쪽 띠, 길 밖)
  const bz = (d, s) => P.backBandZ - d * s;                         // 뒤쪽 띠 앞 끝에서 깊이 d칸 들어간 z
  // 1층 끝(경사로 앞): 정육 도구 벽 + 소금물 통 + 자루
  const x1 = F1.b - 4;
  at(toolWall(), s5, x1 - 2.2, zB + .15);
  at(brineBarrel(1), s5, x1 + .2, bz(16, s5)); at(brineBarrel(2), s5, x1 + 1.05, bz(16, s5) - .25);
  at(sack(3), s5, x1 + 2.1, bz(12, s5)); at(sack(4, 1.2), s5, x1 + 2.6, bz(14, s5) - .3);
  // 경사로 뒤 (1층 바닥): 해골 피라미드 + 육포 상자 더미 + 핏물
  for (const rp of lay.ramps) {
    at(bloodPool(40, 24, 2), s5, rp.a + .3, zB + .2, rp.from + .01);
    at(skullPyramid(4), s5, rp.a + .5, zB + .2, rp.from);
    at(jerkyCrate(1), s5, rp.a + 3, zB + .2, rp.from); at(jerkyCrate(2), s5, rp.a + 3.8, zB + .2, rp.from); at(jerkyCrate(3, false), s5, rp.a + 3.4, zB + .2, rp.from + .55);
    at(boneFence(3.2), s5, rp.a + 5.5, zB + .3, rp.from);
  }
  // 2층 입구: 갈비뼈 아치 (뒤 울타리 문 자리) + 아치 양옆 해골
  at(ribArch(), s5, arch.x, zB - .35);
  // 2층 정육장 (꼬챙이 구덩이 ~ 컨베이어 뒤): 도구 벽, 칠판, 소금물 통, 자루, 육포 상자, 뼈 울타리
  const bx = (pits[0]?.b ?? F2.a + 8) + 1;
  at(chalkboard(), s5, bx, bz(10, s5));
  at(toolWall(), s5, bx + 2, zB + .15);
  at(brineBarrel(5), s5, bx + 4.4, bz(16, s5)); at(brineBarrel(6), s5, bx + 5.3, bz(16, s5) - .3);
  for (let i = 0; i < 4; i++) at(jerkyCrate(10 + i, i !== 2), s5, bx + 7 + (i % 2) * .85, bz(12, s5) - .15, elev(bx + 7) + (i >> 1) * .55);
  at(sack(7), s5, bx + 9, bz(12, s5)); at(sack(8, 1.2), s5, bx + 9.6, bz(14, s5) - .35); at(sack(9, .9), s5, bx + 9.3, bz(10, s5) + .1);
  at(boneFence(3.2), s5, bx + 11, zB + .3);
  at(skullPyramid(3), s5, bx + 14.5, zB + .3);
  // 2층 아치 ~ 꼬챙이 구덩이 사이: 큰 해골 피라미드 + 피 웅덩이
  const ex = arch.x + arch.w + .15;
  if (!inPit(ex, ex + 1.3)) { at(bloodPool(28, 26, 7), s5, ex, zB + .2, F2.y + .01); at(skullPyramid(4), s5, ex, zB + .2); }
  // 앞쪽 끝 (화면 아래, 길 밖): 자루·상자 몇 개
  for (const [x, f] of [[v1 + 3, F1], [v1 + 16.5, F1], [F2.a + 12, F2], [F2.a + 30, F2]]) {
    if (x > Math.min(f.b, lay.L) - 1 || inPit(x - 1, x + 1.5)) continue;
    at(jerkyCrate(x | 0), s5, x, P.frontBandZ, f.y); at(sack(x | 0), s5, x + .9, P.frontBandZ + .1, f.y);
  }
  return { chunks: ch.build(r), swing, faces: ch.faces };
}

// 부술 수 있는 육포 건조대 자리 (길 가장자리: 앞쪽 끝). [x, z]
export function jerkyRackSpots(lay) {
  const out = [];
  for (const f of lay.floors) for (const k of FACTORY_PROPS.rackAt) {
    const a = Math.max(f.a, FACTORY_PROPS.viewMinX + 3), x = a + k * (Math.min(f.b, lay.L) - a);
    if (lay.pits.some(p => x > p.a - 2 && x < p.b + 2) || lay.belts.some(b => x > b.a - 1 && x < b.b + 1)) continue;
    out.push([x, LANE.zMax - .7]);
  }
  return out;
}
