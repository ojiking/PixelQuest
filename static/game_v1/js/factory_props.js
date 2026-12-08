// 육포 공장(챕터 3) 소품·장식 — 지형(factory.js)과 따로 만듦. 자리는 조립된 배치(파트의 slot: decor·racks·hooks·cages)에서 옴
//  ① 녹슨 철망 + 철조망: 뒤 난간 위 짧은 토막, 꼬챙이 구덩이 가장자리 (배치 v2: 길 뒤를 막는 긴 울타리·우리 줄은 없앰 — 먼 배경이 보이게)
//  ② 머리 위 갈고리 레일(I빔) + 사슬 + 매달린 고기 자루·고깃덩이·해골 새장 (천천히 흔들림 — 그릴 때 회전만 줌). hooks 파트에만
//  ③ 섬뜩한 장식 묶음: 뼈 울타리, 해골 피라미드, 갈비뼈 아치, 정육 도구 벽, 뼈 담근 소금물 통, 돼지 도장 자루·육포 상자, 돼지 얼굴 칠판
//  ④ 부술 수 있는 육포 건조대(Prop 'jerkyRack' — props.js): 부수면 인간 육포(회복)가 떨어짐. 모델은 아래 FACTORY_PROP_BUILDERS
//  ⑤ 탈출 우리: 무거운 녹슨 쇠우리 틀(정적) + 문(움직임, cageGate 모델). 안의 인간돼지는 진짜 'humanpig' 모델 (game.js drawCages)
//  ⑥ 피날레: 통로(끌려가다 떨어진 조각) → 시체 방(뒤·앞 가장자리·구석 시체 더미, 바닥 시체 턱 FACTORY_FINALE.mounds, 흩어진 조각, 도살자의 시체 왕좌·도마, 도구 벽·해골 더미, 천장에서 늘어진 고깃덩이)
// 장식은 모두 걸어다니는 길(LANE) 밖(뒤쪽 띠 z -5.9 ~ -3.6, 앞쪽 끝 z 5.15 ~)에만 둠. 수치는 config.js FACTORY_PROPS
// 정적인 것은 x 구간별로 합친 메시(청크)로 → 그리는 횟수가 적음. 흔들리는 것만 따로 그림
import { FACTORY_PROPS, FACTORY_CAGE, FACTORY_FINALE, FACTORY_LINE, LANE } from './config.js';
import { applyHit } from './combat.js';
import { rackOk } from './factory.js';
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
// z 방향으로 뻗은 I빔 (도축 라인이 뒤에서 길로 들어오는 토막)
function railBeamZ(len) {
  const s = .06, n = Math.round(len / s), g = new VoxGrid(7, 8, n), c = rustSteel(len * 5);
  box(g, 0, 7, 0, 6, 7, n - 1, c); box(g, 0, 0, 0, 6, 0, n - 1, c); box(g, 3, 1, 0, 3, 6, n - 1, c);
  for (let z = 2; z < n; z += 6) for (const x of [0, 6]) { g.set(x, 7, z, STEEL_L); g.set(x, 0, z, STEEL_L); }
  return g;
}
// 레일을 높은 트러스에 매다는 쇠막대 (위로 길게)
function hangerRod(h) { const n = Math.round(h / .06), g = new VoxGrid(2, n, 2), c = rustSteel(h * 3); box(g, 0, 0, 0, 1, n - 1, 1, c); return g; }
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


// ================================================================ 탈출 우리 (FACTORY_CAGE): 무거운 녹슨 쇠우리 — 틀은 정적, 앞 문은 따로 움직임
const CV = .05;   // 우리·시체 복셀 (m)
function cageFrame(seed) {
  const C = FACTORY_CAGE, W = Math.round(C.w / CV), Hh = Math.round(C.h / CV), D = Math.round(C.d / CV), g = new VoxGrid(W, Hh, D), col = rustSteel(seed);
  const red = (x, y, z) => (y < 10 && hv(x, y, z, seed) < .12) ? BLOOD : col(x, y, z);   // 아래쪽 창살에 묻은 피
  box(g, 0, 0, 0, W - 1, 1, D - 1, col);                                                  // 바닥 철판
  for (let x = 2; x < W - 2; x++) for (let z = 2; z < D - 2; z++) { const h = hv(x, 2, z, seed); if (h < .4) g.set(x, 2, z, h < .12 ? BLOOD_D : h < .3 ? STRAW : shadeC(STRAW, .78)); }   // 지푸라기·핏물
  for (const x of [0, W - 3]) for (const z of [0, D - 3]) box(g, x, 0, z, x + 2, Hh - 1, z + 2, (xx, y, zz) => shadeC(col(xx, y, zz), .85));   // 모서리 기둥
  for (const y of [Hh - 2, Hh - 1]) { box(g, 0, y, 0, W - 1, y, 1, col); box(g, 0, y, D - 2, W - 1, y, D - 1, col); box(g, 0, y, 0, 1, y, D - 1, col); box(g, W - 2, y, 0, W - 1, y, D - 1, col); }   // 위 테두리
  for (let x = 3; x < W - 3; x += 4) box(g, x, Hh - 1, 2, x, Hh - 1, D - 3, col);         // 지붕 창살
  for (let x = 3; x < W - 3; x += 4) box(g, x, 2, 0, x, Hh - 3, 0, red);                  // 뒤 창살
  for (let z = 3; z < D - 3; z += 4) for (const x of [0, W - 1]) box(g, x, 2, z, x, Hh - 3, z, red);   // 옆 창살
  const ym = Math.round(Hh * .5);
  box(g, 0, ym, 0, W - 1, ym, 0, col); box(g, 0, ym, 0, 0, ym, D - 1, col); box(g, W - 1, ym, 0, W - 1, ym, D - 1, col);
  box(g, 0, 0, D - 2, W - 1, 2, D - 1, col);                                              // 앞 문턱
  for (let x = 1; x < W - 1; x++) if (hv(x, 9, 9, seed) < .2) for (let y = 3; y < 3 + hv(x, 3, 1, seed) * 8; y++) g.set(x, y, 0, BLOOD);   // 뒤 창살에 흘러내린 피
  return g;
}
// 우리 문 (원점 = 왼쪽 경첩 아래, 두께 가운데): 세로 창살 + 가로 띠 + 자물쇠 + 감긴 사슬
function paintGate(g) {
  const W = g.w, Hh = g.h, col = rustSteel(17);
  for (let x = 0; x < W; x += 4) box(g, x, 0, 0, x, Hh - 1, 1, col);
  for (const y of [0, 1, Math.round(Hh * .5), Hh - 2, Hh - 1]) box(g, 0, y, 0, W - 1, y, 1, col);
  box(g, 0, 0, 0, 1, Hh - 1, 1, shadeC(STEEL_D, .9));                                     // 경첩 쪽 기둥
  box(g, W - 5, Math.round(Hh * .45), 0, W - 1, Math.round(Hh * .45) + 3, 2, STEEL_L);    // 자물쇠
  for (let x = W - 9; x < W; x++) g.set(x, Math.round(Hh * .55) + ((x >> 1) & 1), 2, x % 2 ? RUST_D : STEEL_D);   // 감긴 사슬
  for (let x = 2; x < W - 2; x += 3) if (hv(x, 1, 2) < .3) g.set(x, 2 + (x % 4), 1, BLOOD);
}
FACTORY_PROP_BUILDERS.fp_gate = r => { const C = FACTORY_CAGE, g = new VoxGrid(Math.round((C.w - .2) / CV), Math.round((C.h - .2) / CV), 3); paintGate(g); return meshGrid(r, g, CV, [0, 0, 1.5]); };

// ================================================================ 시체 (시체 구덩이): 누운 몸 여러 개를 겹쳐 쌓은 더미 — 창백하거나 멍든 살, 잘린 단면, 핏물
const SKIN = [0xbc937c, 0xa8826a, 0x9c8a74, 0xb49c84, 0x8e7a6a];
function corpseBlob(g, cx, cy, cz, flip, seed, k = 1) {
  const skin = SKIN[Math.floor(hv(seed, 1, 1) * SKIN.length)];
  const S = (x, y, z) => { const h = hv(x, y, z, seed); return h < .1 ? BLOOD : h < .2 ? shadeC(skin, .8) : h < .26 ? 0x6a5a58 : skin; };
  const d = flip ? -1 : 1;
  ell(g, cx, cy, cz, 6 * k, 2.4 * k, 3.6 * k, S);                                         // 몸통
  if (hv(seed, 2, 2) < .7) ell(g, cx + d * 8 * k, cy + .5, cz, 2.4 * k, 2.2 * k, 2.4 * k, S);   // 머리 (가끔 없음)
  else ell(g, cx + d * 6.5 * k, cy, cz, 1.4, 1.4, 2, (x, y, z) => hv(x, y, z, 3) < .5 ? BLOOD_L : MEAT);   // 목 단면
  for (const [sz, cut] of [[-2.5, hv(seed, 3, 3) < .3], [2.5, hv(seed, 4, 4) < .3]]) {
    const L = cut ? 4 : 10;
    rod(g, cx - d * 5 * k, cy, cz + sz * k, cx - d * (5 + L) * k, cy - .5, cz + sz * 1.4 * k, 1.1 * k, S);   // 다리
    if (cut) ell(g, cx - d * (5 + L) * k, cy - .5, cz + sz * 1.4 * k, 1.3, 1.3, 1.3, (x, y, z) => hv(x, y, z, 5) < .4 ? BONE : BLOOD_L);
  }
  rod(g, cx + d * 3 * k, cy + 1, cz + 3.2 * k, cx + d * (1 + hv(seed, 6, 6) * 6) * k, cy - .5, cz + 7 * k, .9 * k, S);   // 팔
}
function corpsePile(w, d, h, seed) {
  const W = Math.round(w / CV), D = Math.round(d / CV), Hh = Math.round(h / CV) + 8, g = new VoxGrid(W, Hh, D);
  box(g, 0, 0, 0, W - 1, 0, D - 1, (x, y, z) => { const n = vnoise(x * .2 + seed, z * .2, 8); return n > .38 ? (n > .62 ? BLOOD_D : 0x6e1010) : -2; });   // 핏물
  const n = Math.max(1, Math.round(w * d * h * 2.2));
  for (let i = 0; i < n; i++) {
    const t = i / n, cx = 6 + hv(i, seed, 1) * (W - 12), cz = 5 + hv(i, seed, 2) * Math.max(1, D - 10);
    const cy = 2.5 + t * Math.max(0, Hh - 12) * (1 - Math.abs(cx - W / 2) / W * 1.2);      // 가운데가 높게 쌓임
    corpseBlob(g, cx, Math.max(2.5, cy), cz, hv(i, seed, 3) < .5, seed * 31 + i, .85 + hv(i, seed, 4) * .3);
  }
  for (let i = 0; i < w * 2; i++) { const x = Math.floor(hv(i, seed, 7) * W), z = Math.floor(hv(i, seed, 8) * D); rod(g, x, 1, z, x + 3, 1, z + 1, .6, BONE); }   // 뼈
  return g;
}
// 바닥에 흩어진 조각: 팔다리 하나·머리·갈비뼈·고깃덩이 (납작하게)
function scrap(seed) {
  const g = new VoxGrid(16, 6, 12), k = hv(seed, 0, 1), skin = SKIN[seed % SKIN.length];
  if (k < .35) { rod(g, 2, 1.5, 5, 13, 1.5, 7, 1.2, skin); ell(g, 13, 1.5, 7, 1.4, 1.4, 1.4, BLOOD_L); }
  else if (k < .6) { ell(g, 8, 2.5, 6, 2.6, 2.4, 2.6, skin); g.set(10, 3, 8, SKULL_EYE); g.set(7, 3, 8, SKULL_EYE); box(g, 6, 0, 3, 10, 0, 9, BLOOD_D); }
  else if (k < .8) { for (let x = 3; x < 13; x += 2) rod(g, x, 1, 2, x, 2, 9, .5, BONE); rod(g, 2, 1, 5, 14, 1, 5, .6, BONE_D); }
  else ell(g, 8, 1.5, 6, 5, 1.5, 4, (x, y, z) => hv(x, y, z, 2) < .4 ? MEAT : MEAT_D);
  return g;
}

// [finale] 도살자의 시체 왕좌 (시체 방 뒤 가운데, 3.4 × 3.3 × 2.2 m): 시체를 쌓은 받침·앉는 자리 + 뒤로 높이 쌓은 등받이 + 해골 관 + 팔걸이 해골
function throneGrid(seed) {
  const W = 68, Hh = 84, D = 44, g = new VoxGrid(W, Hh, D);
  // 녹슨 쇠 의자 뼈대 (뒤 두 기둥 + 가로대 + 뾰족한 끝에 꽂힌 해골) — 시체 산과 구별되는 왕좌 윤곽
  for (const px of [9, 55]) { box(g, px, 0, 3, px + 3, 74, 6, rustSteel(px)); for (let k = 0; k < 4; k++) box(g, px + 1, 75 + k, 4, px + 2, 75 + k, 5, k < 3 ? STEEL_L : BLOOD); skull(g, px - 1, 66, 7, px, .9); }
  for (const y of [48, 62]) box(g, 9, y, 4, 58, y + 2, 5, rustSteel(y));
  for (let x = 14; x < 54; x += 5) box(g, x, 63, 4, x, 66 + (x % 3), 5, STEEL);   // 가로대 위 가시
  box(g, 0, 0, 0, W - 1, 0, D - 1, (x, y, z) => { const n = vnoise(x * .15 + seed, z * .15, 8); return n > .3 ? (n > .6 ? BLOOD_D : 0x6e1010) : -2; });   // 핏물
  let i = 0;
  for (let y = 3; y < 20; y += 3.2) for (let x = 8; x < W - 8; x += 9) corpseBlob(g, x + hv(i, 1, seed) * 4, y, 10 + hv(i, 2, seed) * 24, ++i % 2 === 0, seed + i, .95);   // 받침
  for (let y = 21; y < 54; y += 3) {   // 등받이: 위로 갈수록 좁게
    const half = 26 - (y - 21) * .38;
    for (let x = W / 2 - half; x < W / 2 + half; x += 10) corpseBlob(g, x + hv(i, 3, seed) * 3, y, 7 + hv(i, 4, seed) * 6, ++i % 2 === 0, seed + i, .8);
  }
  for (const sx of [3, W - 15]) for (let y = 18; y < 30; y += 4) corpseBlob(g, sx + 6, y, 24, sx > 10, seed + ++i, .7);   // 팔걸이
  for (let x = 14; x < W - 18; x += 6) skull(g, x, 54 + Math.round(Math.sin(x * .4) * 2 + 2), 9, x + seed, .7);   // 해골 관
  for (const sx of [5, W - 11]) skull(g, sx, 31, 26, sx + 3, .9);
  for (let x = 2; x < W - 2; x++) if (hv(x, 9, seed) < .18) for (let z = D - 1; z > 0; z--) { let y = Hh - 1; while (y > 0 && g.get(x, y, z) < 0) y--; if (y > 2) { for (let k = 0; k < 2 + hv(x, z, 1) * 6 && y - k > 0; k++) if (g.get(x, y - k, z) >= 0) g.set(x, y - k, z, k < 2 ? BLOOD_L : BLOOD); break; } }   // 흘러내린 피
  return g;
}
// [finale] 도마: 굵은 통나무 토막 + 나이테 + 피에 젖은 윗면 + 박힌 큰 식칼 + 고깃덩이 (1.2 × 1.25 m)
function choppingBlock(seed) {
  const g = new VoxGrid(24, 25, 24), c = 11.5, R = 10.5, top = 15;
  for (let y = 0; y <= top; y++) for (let x = 0; x < 24; x++) for (let z = 0; z < 24; z++) {
    const d = Math.hypot(x - c, z - c); if (d > R + (y < 2 ? 1 : 0)) continue;
    g.set(x, y, z, y === top ? (hv(x, y, z, seed) < .55 ? BLOOD : (Math.round(d) % 3 ? WOOD_L : WOOD_D)) : d > R - 1.2 ? (hv(x >> 1, y, z, seed) < .3 ? WOOD_D : WOOD) : WOOD_L);
  }
  for (let x = 0; x < 24; x++) for (let z = 12; z < 24; z++) if (g.get(x, top - 1, z) >= 0 && hv(x, 3, z, seed) < .22) for (let y = top - 1; y > top - 3 - hv(x, z, 4) * 9 && y > 0; y--) if (Math.hypot(x - c, z - c) > R - 1.2) g.set(x, y, z, BLOOD);   // 옆으로 흘러내린 피
  box(g, 6, top - 2, 11, 15, top + 5, 12, (x, y) => y > top + 3 ? STEEL : hv(x, y, 2) < .3 ? BLOOD : STEEL_L);   // 박힌 식칼 날 (반쯤 박힘)
  box(g, 15, top + 3, 11, 21, top + 4, 12, WOOD_D);                                                              // 손잡이
  ell(g, 6, top + 2, 6, 3, 1.6, 2.4, (x, y, z) => hv(x, y, z, 6) < .3 ? FAT : MEAT);                            // 고깃덩이
  return g;
}

// ================================================================ 배치 (조립된 배치에 맞춰). 결과: { chunks, swing, faces, cages, pitDecor }
// lay = assembleFactory()/factoryFixedLayout(), elev(x) = 바닥 높이
export function buildFactoryProps(r, lay, elev) {
  const P = FACTORY_PROPS, C = FACTORY_CAGE, ch = new Chunks(8), swing = [];
  const zB = P.backFenceZ, s5 = .05, s6 = .06, fin = lay.finale;
  const floorY = x => { const rp = lay.ramps.find(q => x >= q.a && x < q.b); return rp ? Math.min(rp.from, rp.to) : elev(x); };   // 경사로 밑 = 낮은 층
  const at = (g, s, x, z, y = null) => ch.add(g, s, x, y ?? floorY(x + g.w * s / 2), z);
  const pits = lay.pits;
  const inPit = (a, b) => pits.some(p => b > p.a - .2 && a < p.b + .2);
  const onRamp = (a, b) => lay.ramps.some(q => b > q.a - .2 && a < q.b + .2);
  const nearCage = (a, b) => lay.cages.some(c => b > c.x - C.w / 2 - .3 && a < c.x + C.w / 2 + .3)
    || (lay.lines ?? []).some(l => [l.x0, l.x1].some(x => b > x - .9 && a < x + .9));   // 도축 라인이 뒤로 빠지는 자리도 비움
  const endX = fin ? fin.a : lay.L;
  // ① 뒤 난간 위 짧은 철망 토막 (띄엄띄엄 — 벽처럼 잇지 않음)
  for (let x = 3; x < endX - P.fenceLen; x += P.fenceEvery) {
    if (inPit(x, x + P.fenceLen) || onRamp(x, x + P.fenceLen) || nearCage(x, x + P.fenceLen) || lay.decor.some(d => d.side === 'back' && Math.abs(d.x - x - 1) < 2.5)) continue;
    fencePanel(ch, x, floorY(x), -6.25, P.fenceLen, P.fenceH, { barb: true, torn: hash3(x | 0, 2, 3) < .5 });
  }
  // 꼬챙이 구덩이 가장자리: 길 밖(뒤·앞)만 막음 — 길은 뛰어 건너야 하므로 비움
  for (const p of pits) {
    const fp = fin && p.a >= fin.pass, y = fp ? fin.floorY : elev(p.a - .1), front = y > .01 || fp ? 6.0 : 7.0;   // [finale] 통로 구덩이: 착지 뒤 바닥 높이
    fencePanel(ch, p.a, y, P.pitBackZ, p.b - p.a, P.railH, { barb: true });
    fencePanel(ch, p.a, y, P.pitFrontZ, p.b - p.a, P.railH, { barb: true });
    for (const x of [p.a - .06, p.b]) { fencePanel(ch, x, y, -6.1, P.pitBackZ + 6.1, P.railH, { axis: 'z', barb: true }); fencePanel(ch, x, y, P.pitFrontZ, front - .15 - P.pitFrontZ, P.railH, { axis: 'z', barb: true }); }
  }
  // ② 탈출 우리 틀 (문·갇힌 인간돼지는 game.drawCages가 따로 그림)
  lay.cages.forEach((c, i) => at(cageFrame(i * 7 + 3), CV, c.x - C.w / 2, C.zBack, c.y));
  // ③ 머리 위 갈고리 레일 (hooks 파트) + 받침 기둥 + 매달린 것들(흔들림)
  const kinds = ['fp_sack', 'fp_carcass', 'fp_sack', 'fp_hook', 'fp_carcass', 'fp_sack'];
  let hi = 0;
  for (const hk of lay.hooks) {
    const yR = hk.y + P.railY, a = hk.a, b = hk.b, len = b - a;
    for (let x = a; x < b - .01; x += 8) { const L = Math.min(8, b - x); ch.add(railBeam(L), s6, x, yR, P.railZ - 3.5 * s6); }
    for (let x = a + 1; x < b - .5; x += P.columnGap) if (!inPit(x, x + .4) && !nearCage(x, x + .4)) ch.add(railColumn(P.railY + .45, P.railZ - P.railColZ + .1), s6, x, hk.y, P.railColZ - 3 * s6);
    for (let x = a + .8; x < b - .5; x += P.hookGap) {
      const kind = (Math.abs(x - (a + len * .62)) < P.hookGap / 2) ? 'fp_cage' : kinds[hi++ % kinds.length];
      swing.push({ model: kind, x: x + hash3(Math.round(x * 3), 1, 1) * .4, y: yR, z: P.railZ, ph: hash3(Math.round(x * 5), 2, 2) * 6.28, amp: P.swayAmp * (kind === 'fp_cage' ? 1.6 : .6 + hash3(Math.round(x), 3, 3)), w: P.swaySpeed * (.8 + hash3(Math.round(x), 4, 4) * .5) });
    }
  }
  // ③-2 도축 라인 (hookLine 파트): 뒤 → x1에서 길로 → x0까지 길을 가로지름 → 뒤로. 레일·매단 막대는 정적, 고깃덩이는 swing(HookLine이 매 프레임 자리를 옮김)
  const lines = [];
  for (const l of lay.lines ?? []) {
    const F = FACTORY_LINE, yR = l.y + F.railH, zb = F.back, w = 3.5 * s6;
    ch.add(railBeamZ(l.z - zb + w * 2), s6, l.x0 - w, yR, zb - w);
    ch.add(railBeamZ(l.z - zb + w * 2), s6, l.x1 - w, yR, zb - w);
    for (let x = l.x0; x < l.x1 - .01; x += 8) ch.add(railBeam(Math.min(8, l.x1 - x)), s6, x, yR, l.z - w);
    const rods = [[l.x0, l.z], [l.x1, l.z], [l.x0, -5], [l.x1, -5]];
    for (let x = l.x0 + 3.5; x < l.x1 - 2; x += 3.5) rods.push([x, l.z]);
    for (const [x, z] of rods) ch.add(hangerRod(11.2 - yR), s6, x - s6, yR + 8 * s6, z - s6);   // 높은 트러스(11 m)까지
    const len = (l.z - zb) * 2 + (l.x1 - l.x0), n = Math.max(1, Math.round(len / F.gap)), hooks = [];
    for (let i = 0; i < n; i++) { const h = { model: i % 4 === 3 ? 'fp_sack' : 'fp_carcass', x: l.x1, y: yR, z: zb, ph: i * 1.9, amp: F.swing, w: P.swaySpeed * 1.3, bump: 0 }; swing.push(h); hooks.push(h); }
    lines.push(new HookLine(l, hooks, len));
  }
  // ④ 장식 묶음 (파트의 decor 자리)
  const bz = (d, s) => P.backBandZ - d * s;                         // 뒤쪽 띠 앞 끝에서 깊이 d칸 들어간 z
  for (const d of lay.decor) {
    const x = d.x, y = d.y, back = d.side === 'back', fz = P.frontBandZ + (y > .01 ? 0 : .25);
    if (x < P.viewMinX || inPit(x - 1, x + 2)) continue;
    switch (d.kind) {
      case 'tools': at(toolWall(), s5, x - 1, zB + .15, y); break;
      case 'brine': at(brineBarrel(x | 0), s5, x - .5, back ? bz(16, s5) : fz, y); at(brineBarrel((x | 0) + 1), s5, x + .4, (back ? bz(16, s5) : fz) - .3, y); break;
      case 'sacks': at(sack(x | 0), s5, x - .6, back ? bz(12, s5) : fz, y); at(sack((x | 0) + 1, 1.2), s5, x, (back ? bz(14, s5) : fz) + .05, y); at(sack((x | 0) + 2, .9), s5, x + .7, (back ? bz(10, s5) : fz) + .1, y); break;
      case 'crates': for (let i = 0; i < 3; i++) at(jerkyCrate((x | 0) + i, i !== 2), s5, x - .8 + (i % 2) * .85, back ? bz(12, s5) - .15 : fz, y + (i >> 1) * .55); break;
      case 'bones': at(boneFence(3.2), s5, x, zB + .3, y); break;
      case 'skulls': at(bloodPool(40, 24, x | 0), s5, x - .4, zB + .2, y + .01); at(skullPyramid(4), s5, x, zB + .2, y); break;
      case 'chalk': at(chalkboard(), s5, x, bz(10, s5), y); break;
      case 'arch': at(ribArch(), s5, x - 1.3, zB - .35, y); break;
    }
  }
  // ⑤ 피날레 [finale 2026-12-02]: 갱도 바닥(판이 떨어진 자리 — 장식 없음, 먼 배경의 잔해 더미) → 통로(끌려가다 버려진 조각·사슬) → 시체 방
  //  시체 방: 뒤 가장자리 시체 더미 줄 + 양 끝 구석 높은 더미 + 앞 가장자리 낮은 더미 + 올라설 수 있는 턱(FACTORY_FINALE.mounds) + 흩어진 조각
  //   + 뒤 가운데 도살자의 시체 왕좌·도마(큰 식칼이 박힘) + 양옆 도구 벽·해골 더미 + 천장에서 늘어진 고깃덩이
  let pitDecor = 0;
  if (fin) {
    const F = FACTORY_FINALE, yD = fin.floorY, s1 = fin.pass, r0 = fin.room, b = fin.b, tx = fin.a + F.throne;
    const put = (g, x, z, y = yD, s = CV) => { ch.add(g, s, x, y, z); pitDecor++; };
    const nearThrone = (x, w = 0) => x + w > tx - 2.6 && x < tx + 2.6;
    // 통로: 뒤쪽 띠에 끌려가다 떨어진 조각·핏물, 문 앞 낮은 더미
    for (let x = s1 + 1.2, i = 0; x < r0 - 1; x += 2.2, i++) { if (inPit(x - .5, x + 1)) continue; put(scrap(i * 5 + 2), x, -5.4 + (i % 2) * .6); put(bloodPool(26, 16, i + 40), x - .3, -5.6, yD + .005); }
    put(corpsePile(2.2, 1.6, .7, 913), r0 - 2.6, -6.5);
    // 시체 방 뒤 가장자리 (높게, 왕좌 자리는 비움) + 앞 가장자리 (낮게 — 발이 가려지지 않게)
    for (let x = r0 + 2.8; x < b - 3.2; x += P.corpsePileGap) {
      if (!nearThrone(x, 2.6)) put(corpsePile(2.6, 2.2, 1.1 + hash3(x | 0, 1, 1) * .8, (x * 7) | 0), x, -6.5);
      put(corpsePile(2.4, 1.1, .45, (x * 11) | 0), x + .4, 4.85);
    }
    // 양 끝 구석: 벽까지 쌓인 높은 시체 산 (방이 시체로 꽉 찬 느낌 — 잠긴 화면 밖에서 걸어 들어올 때 보임)
    for (const [x, sd] of [[r0 + .2, 71], [b - 3.0, 73]]) { put(corpsePile(2.8, 3.2, 2.4, sd), x, -6.5); put(corpsePile(2.6, 1.3, .7, sd + 1), x + .1, 4.6); }
    for (const [mx, mz, ml, mh] of F.mounds) put(corpsePile(ml, 1, mh, (mx * 13) | 0), fin.a + mx, Math.floor(mz));   // 올라설 수 있는 시체 턱 (높이 칸은 level.landFinale)
    for (let i = 0; i < P.corpseScatter; i++) {
      const x = r0 + 1 + hash3(i, 5, 1) * (b - r0 - 2.5), z = -2.8 + hash3(i, 5, 2) * 7;
      if (F.mounds.some(([mx, mz, ml]) => x > fin.a + mx - 1 && x < fin.a + mx + ml + .5 && Math.abs(z - mz) < 1.3)) continue;
      put(scrap(i * 3 + 1), x, z); put(bloodPool(30, 20, i), x - .4, z - .3, yD + .005);
    }
    // 도살자의 시체 왕좌 + 도마 (뒤 가운데 — 잠긴 화면 한가운데 뒤에 보임) + 양옆 도구 벽·해골 더미
    const th = throneGrid(907);
    put(th, tx - th.w * CV / 2, -6.6);
    const bk = choppingBlock(5);
    put(bk, tx - .2 - bk.w * CV / 2, -4.45);
    put(bloodPool(70, 30, 9), tx - 1.75, -4.9, yD + .006);
    put(toolWall(), tx - 4.9, -6.45); put(toolWall(), tx + 2.9, -6.45);
    put(skullPyramid(3), tx + 5.2, -6.3); put(skullPyramid(3), tx - 6.4, -6.3);
    // 천장 보에서 늘어진 사슬 + 매달린 고깃덩이 (흔들림) — 시체 방만
    const yR = yD + 6.6, top = yD + 9.2;
    for (let x = r0 + 1.5; x < b - 1; x += P.corpseHangGap) {
      if (Math.abs(x - tx) < 1.2) continue;
      const z = -4.4 + hash3(x | 0, 7, 7) * 1.2, cg = new VoxGrid(3, Math.round((top - yR) / s6), 3);
      chain(cg, 1, 1, 0, cg.h - 1); ch.add(cg, s6, x - s6, yR, z - s6);
      swing.push({ model: hash3(x | 0, 8, 8) < .6 ? 'fp_carcass' : 'fp_hook', x, y: yR, z, ph: x, amp: P.swayAmp * 1.3, w: P.swaySpeed });
    }
  }
  return { chunks: ch.build(r), swing, faces: ch.faces, pitDecor, lines };
}

// ================================================================ 도축 라인 (파트 hookLine): 매달린 고깃덩이가 레일을 따라 흘러가며 부딪힌 사람을 밀쳐 넘어뜨림
// 함정처럼 stage.traps에 들어가 매 프레임 update (그리기는 swing 목록 — game.drawFactoryProps). 수치 FACTORY_LINE
export class HookLine {
  constructor(l, hooks, len) { this.l = l; this.hooks = hooks; this.len = len; this.s = 0; this.cool = new Map(); this.x = (l.x0 + l.x1) / 2; this.z = l.z; }
  // 레일 위 거리 s → 자리: 들어오는 토막(x1, 뒤 → 길) · 가로 토막(x1 → x0, 왼쪽으로) · 나가는 토막(x0, 길 → 뒤)
  at(s) {
    const l = this.l, zb = FACTORY_LINE.back, d = l.z - zb, w = l.x1 - l.x0;
    if (s < d) return { x: l.x1, z: zb + s, seg: 0 };
    if (s < d + w) return { x: l.x1 - (s - d), z: l.z, seg: 1 };
    return { x: l.x0, z: l.z - (s - d - w), seg: 2 };
  }
  update(dt, game) {
    const F = FACTORY_LINE, l = this.l, gap = this.len / this.hooks.length;
    this.s = (this.s + F.speed * dt) % this.len;
    for (const [a, t] of this.cool) { if (t - dt <= 0) this.cool.delete(a); else this.cool.set(a, t - dt); }
    this.hooks.forEach((h, i) => {
      const p = this.at((this.s + i * gap) % this.len);
      h.x = p.x; h.z = p.z;
      h.bump = Math.max(0, h.bump - dt * .5); h.amp = F.swing + h.bump;
      if (p.z < LANE.zMin - .5 || Math.abs(p.x - game.camX) > game.viewHalf + 3) return;   // 길 밖·화면 밖
      for (const a of game.actors) {
        if (a.dead || a.remove || a.hidden || this.cool.has(a) || a.y - l.y > F.hitTop || a.y < l.y - 1) continue;
        if (Math.abs(a.x - p.x) > F.hitR[0] || Math.abs(a.z - p.z) > F.hitR[1]) continue;
        const dir = p.seg === 1 ? -1 : (Math.sign(a.x - p.x) || 1);   // 가로 토막: 흘러가는 쪽(왼쪽)으로 밀침
        this.cool.set(a, F.cool);
        if (applyHit(game, a, { attacker: null, dmg: a.team === 'hero' ? F.dmg[0] : F.dmg[1], knock: F.knock, dir, zone: 'mid', knockdown: true, launch: 3.2, sever: .4, hitstop: .03, shake: .12 })) {
          h.bump = F.bump;
          game.debris.puff(a.x, a.y + 1.1, a.z, [0x6a0c12, 0x8a1418], 6, 1.6, .1, .4, -0.3);   // 고깃덩이에서 튀는 핏방울
        }
      }
    });
  }
  draw() {}
}

// 부술 수 있는 육포 건조대 자리 (길 앞 가장자리, 파트의 racks). [x, z, 바닥 높이]
export function jerkyRackSpots(lay) {
  return lay.racks.filter(rk => rackOk(lay, rk.x)).map(rk => [rk.x, LANE.zMax - .7]);
}
