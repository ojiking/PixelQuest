// 육포 공장(챕터 3) 식인종 세 명 — 고밀도 복셀 모델 (복셀 4.5cm, chars_hd.js 틀 사용)
// 기준 원화: docs/art/meatfactory/c1v2_cannibals.webp (왼쪽부터 도살꾼 · 해체꾼 · 조련사)
// 실루엣만으로 구별되게 과장:
//  도살꾼(cannibal) — 짧고 떡 벌어진 체형 + 높고 둥근 털실 머리망 + 크고 네모난 강철 견갑
//  해체꾼(skinner)  — 길쭉하고 마른 체형, 뾰족한 꿰맨 가죽 두건, 고개를 앞으로 숙인 굽은 등, 긴 팔
//  조련사(handler)  — 큰 체형(덩치보다 더 넓음), 둥근 방독면 머리 + 양옆으로 튀어나온 정화통 + 허리의 사슬 뭉치·갈고리
// 무기(마체테·체인 등)는 게임이 손에 따로 붙이므로 여기서는 만들지 않는다 (허리에 건 갈고리·사슬은 장식).
import { VoxGrid, hash3 } from './voxel.js';
import { desat, shade, pick, tone, grime, mul, recolor, Sub, ell, rbox, line, stamp, faceBase, torsoShape, armShape, legShape, assemble } from './chars_hd.js';

// ---------------------------------------------------------------- 공통 색 (채도 낮은 흙빛 + 녹·쇳빛, 선명한 건 피뿐)
const SK = { ruddy: 0xc98c6a, pale: 0xc8a080, tan: 0xbf8a62 };
const PLATE = 0x6c6862, RUST = 0x7a4a2c, RUST_D = 0x5a3420;           // 녹슨 강철판
const STEEL = 0x8a8e92, STEEL_D = 0x4e5256, STEEL_L = 0xb4b8ba;
const STUD = 0xa8a69e, STUD_D = 0x7a7872;
const APRON = 0xcdc3ab, ROPE = 0xc2b48e, BONE = 0xd8ccae, THREAD = 0xd8d0c0;
const BLOOD = [0x8e1418, 0x6a1612, 0xa81a1e, 0x7a1414];
const skinT = c => (x, y, z) => pick(x, y, z, c, shade(c, .9), shade(c, 1.07), .2, .1);
// 녹슨 강철판 재질 (seed로 얼룩 위치를 바꿈)
const plate = (seed = 0, base = PLATE) => (x, y, z) => grime(x, y, z, grime(x, y, z, pick(x, y, z, base, shade(base, .82), shade(base, 1.14), .26, .14), RUST, .2, seed), RUST_D, .07, seed + 9);
// 사슬 장갑: 고리 무늬(밝은 점·어두운 구멍이 번갈아)
const mail = (x, y, z) => ((x + y + z) % 2 ? (hash3(x, y, z) < .3 ? STEEL_L : STEEL) : (y % 2 ? STEEL_D : 0x3a3c40));
// 핏자국: 세로로 흘러내린 줄무늬 (같은 열·덩어리에서 이어짐)
const bloodAt = (x, y, z, p, seed = 0) => hash3(x * 3 + seed, Math.floor(y / 3) + seed * 2, z * 5 + 1) < p;
const bloodC = (x, y, z) => BLOOD[Math.floor(hash3(x, y * 3, z) * BLOOD.length)];
// 더러운 앞치마: 기본 미색 + 때 + 피 줄무늬 (아래로 갈수록 피가 많음)
const apronC = (pBase = .12, seed = 0) => (x, y, z) => {
  const p = pBase + Math.max(0, -y) * .03;
  if (bloodAt(x, y, z, p, seed)) return bloodC(x, y, z);
  return grime(x, y, z, pick(x, y, z, APRON, shade(APRON, .88), shade(APRON, 1.05), .24, .12), 0x9a8a6a, .12, seed + 3);
};
const stud = (g, x, y, z) => g.set(x, y, z, hash3(x, y, z) < .5 ? STUD : 0xbcbab2);
// 팔 바깥면(앞팔 +z, 뒷팔 -z)에서 가장 바깥 복셀의 z
const outerZ = (g, x, y, front) => { if (front) { for (let z = 20; z >= -6; z--) if (g.get(x, y, z) >= 0) return z; } else { for (let z = -6; z <= 20; z++) if (g.get(x, y, z) >= 0) return z; } return -99; };
const frontX = (g, y, z, x0 = 26, x1 = 0) => { for (let x = x0; x >= x1; x--) if (g.get(x, y, z) >= 0) return x; return -99; };
// 원기둥 (axis 방향으로 a0..a1, 가로 단면 중심 (u,v), 반지름 r)
function cyl(g, axis, u, v, r, a0, a1, f) {
  for (let a = Math.min(a0, a1); a <= Math.max(a0, a1); a++) for (let i = Math.floor(u - r); i <= Math.ceil(u + r); i++) for (let j = Math.floor(v - r); j <= Math.ceil(v + r); j++) {
    const d = Math.hypot(i + .5 - u, j + .5 - v); if (d > r) continue;
    const p = axis === 'x' ? [a, i, j] : axis === 'y' ? [i, a, j] : [i, j, a];   // x축: (y,z) / y축: (x,z) / z축: (x,y)
    g.set(p[0], p[1], p[2], f(p[0], p[1], p[2], d / r, a));
  }
}

// ---------------------------------------------------------------- 공통 격자 (chars_enemies.js와 같은 규칙)
function headGrid(w = 28, h = 30, d = 28, dx = 4, dz = 5) {
  const g = new VoxGrid(w, h, d), s = new Sub(g, dx, 0, dz);
  return { g, s, origin: [12.5 + dx, 0, 9 + dz] };
}
// 몸통: 허리 아래로 down칸(앞치마가 허벅지까지 늘어짐), 뒤로 dx칸 여유
function torsoGrid(P, dx = 5, up = 20, pz = 5, down = 3) {
  const X = P.X ?? 10, TH = P.TH ?? 9, D = P.D ?? 18;
  const g = new VoxGrid(X + dx + 7, TH + up + down - 3, D + 2 * pz), s = new Sub(g, dx, down, pz);
  return { g, s, origin: [X / 2 + dx, down, D / 2 + pz], joint: TH - 1 + down, far: down };
}
function bootDeco(g, P, B) {
  const Wx = P.Wx ?? 13, D = P.D ?? 9, b1 = P.boot1 ?? 6, so = P.sole ?? 1;
  for (let x = 0; x < Wx; x++) for (let z = 0; z < D; z++) if (x % 2 === 0) mul(g, x, 0, z, .72);
  for (let z = 0; z < D; z++) for (let x = 0; x < Wx; x++) mul(g, x, so, z, 1.12);
  if (B.toe) for (let y = so + 1; y <= so + 2; y++) for (let z = 0; z < D; z++) for (let x = (P.toe ?? 12) - 3; x < Wx; x++) recolor(g, x, y, z, B.toe(x, y, z));
  if (B.collar) for (let z = 0; z < D; z++) for (let x = 0; x < Wx; x++) recolor(g, x, b1, z, B.collar);
  if (B.blood) for (let z = 0; z < D; z++) for (let x = 0; x < Wx; x++) for (let y = so + 1; y <= b1; y++) if (hash3(x * 7, y, z * 3 + B.blood) < .07) recolor(g, x, y, z, bloodC(x, y, z));
}
// 강철 무릎 보호대 (정강이 위쪽 앞면, 리벳 2개)
function kneeGuard(g, x, y0, y1, z0, z1, f) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { g.set(x, y, z, f(x, y, z)); if (y > y0 && y < y1 && z > z0 && z < z1) g.set(x + 1, y, z, f(x + 1, y, z)); }
  stud(g, x + 1, y1 - 1, z0 + 1); stud(g, x + 1, y1 - 1, z1 - 1);
  for (let z = z0; z <= z1; z++) recolor(g, x, y0, z, shade(PLATE, .7));
}
// 리벳 박힌 쇠 팔찌 (팔 격자 s의 y0..y1 줄 바깥 껍질)
function bracer(a, y0, y1, f) {
  const s = a.s;
  for (let y = y0; y <= y1; y++) for (let z = -1; z <= a.D; z++) for (let x = -1; x <= a.W; x++) {
    if (s.get(x, y, z) < 0) continue;
    const edge = s.get(x + 1, y, z) < 0 || s.get(x - 1, y, z) < 0 || s.get(x, y, z + 1) < 0 || s.get(x, y, z - 1) < 0;
    if (edge) s.set(x, y, z, y === y0 || y === y1 ? shade(PLATE, .72) : f(x, y, z));
  }
  for (let z = 1; z < a.D - 1; z += 3) stud(s, a.W, Math.round((y0 + y1) / 2), z);
}

// =====================================================================================
// 1) 도살꾼 — 털실 머리망(높고 둥근) + 리벳 강철 턱 가리개 + 네모난 녹슨 견갑 + 가슴판 + 피 묻은 앞치마(밧줄 허리띠)
//    짧은 다리·넓은 몸통의 땅딸막한 체형
// =====================================================================================
function cannibal(r) {
  const skin = SK.ruddy, KNIT = 0xb4b0a6, SHIRT = 0x4e3626, PANT = 0x4a3a2e;
  const hd = headGrid(); const s = hd.s;
  faceBase(s, { skin, stub: 0x6a4a36, mouth: 'grit', brow: 0x24140a, thickBrow: true, cranium: 3, jaw: true });
  // 머리망: 이마까지 눌러쓴 높고 둥근 털실 모자 (뜨개 무늬 + 말아 올린 테)
  const knit = (x, y, z) => { const k = (x + z + (y % 2)) % 2; const c = k ? KNIT : shade(KNIT, .76); return hash3(x, y, z) < .1 ? shade(c, .85) : c; };
  ell(s, 11.8, 9.6, 8.5, 7.6, 10.6, 8.1, knit, (x, y) => y >= 8);                                 // 망 안에 뭉친 머리로 둥글게 높이 솟음
  ell(s, 12, 8.6, 8.5, 7.6, 1.3, 8.1, (x, y, z) => ((x + z) % 2 ? shade(KNIT, .9) : shade(KNIT, .7)), (x, y) => y >= 8 && y <= 9);   // 말아 올린 테
  for (let z = 6; z <= 11; z++) recolor(s, 12, 20, z, shade(KNIT, .7));
  // 강철 턱 가리개: 입·턱을 덮는 리벳 판 + 숨구멍 줄 + 옆으로 감는 가죽끈
  const jp = plate(4, 0x76726a);
  for (let y = 0; y <= 3; y++) for (let z = 3; z <= 14; z++) s.set(18, y, z, jp(18, y, z));
  for (let y = 0; y <= 2; y++) for (let z = 5; z <= 12; z++) s.set(19, y, z, jp(19, y, z));
  for (let y = 0; y <= 3; y++) for (let x = 13; x <= 18; x++) { s.set(x, y, 2, jp(x, y, 2)); s.set(x, y, 15, jp(x, y, 15)); }
  for (let z = 6; z <= 11; z++) if (z % 2) s.set(19, 1, z, 0x1e1a18);                          // 숨구멍
  for (const z of [5, 12]) { stud(s, 20, 2, z); stud(s, 20, 0, z); }
  for (const [x, z] of [[18, 3], [18, 14], [14, 2], [14, 15]]) stud(s, x, 3, z < 3 || z > 14 ? z : z);
  for (let x = 7; x <= 12; x++) for (const z of [2, 15]) { s.set(x, 3, z, 0x3a2618); s.set(x, 4, z, 0x3a2618); }   // 끈
  // 몸통: 넓고 두꺼움. 가죽 셔츠 위에 앞치마, 가슴판, 밧줄 허리띠
  const T = { X: 11, TH: 9, D: 20, inset: y => y <= 1 ? 3 : y <= 3 ? 1 : 0, chestY: [4, 7], chestZ: [5, 14] };
  const tg = torsoGrid(T, 5, 20, 11, 9); const t = tg.s;
  const ap = apronC(.1, 1), sh = tone(SHIRT, .3, .14);
  torsoShape(t, T, (rg, x, y, z) => {
    if (rg === 'belt') return (x + z + y) % 3 ? ROPE : shade(ROPE, .75);
    if (rg === 'trap') return (z >= 4 && z <= 5) || (z >= 14 && z <= 15) ? 0x3a2618 : sh(x, y, z);
    if (x >= 9 && z >= 3 && z <= 16) return ap(x, y, z);
    return sh(x, y, z);
  });
  // 가슴판: 찌그러진 리벳 강철판 (앞으로 한 칸 더)
  const cp = plate(7);
  for (let y = 3; y <= 8; y++) for (let z = 4; z <= 15; z++) {
    const edge = y === 3 || y === 8 || z === 4 || z === 15;
    t.set(12, y, z, edge ? shade(PLATE, .78) : cp(12, y, z)); t.set(11, y, z, shade(PLATE, .7));
  }
  for (const [y, z] of [[7, 5], [7, 14], [4, 5], [4, 14], [7, 9], [7, 10]]) stud(t, 13, y, z);
  t.set(13, 5, 8, shade(PLATE, .6)); t.set(13, 6, 11, shade(PLATE, .6));                       // 찌그러진 자국
  for (let y = 9; y <= 11; y++) for (const z of [5, 14]) for (let x = 3; x <= 12; x++) if (t.get(x, y, z) >= 0 || y === 9) t.set(x, y, z, 0x3a2618);   // 어깨끈
  for (const z of [5, 14]) { t.set(13, 8, z, STEEL_L); t.set(13, 8, z + (z < 9 ? 1 : -1), STEEL_D); }
  // 네모난 견갑: 몸통 어깨 위에 얹은 상자 모양 녹슨 강철판 (어깨보다 높고 넓게 — 실루엣의 핵심)
  for (const side of [-1, 1]) {
    const pz0 = side > 0 ? 15 : -10, pz1 = side > 0 ? 29 : 4, outer = side > 0 ? pz1 : pz0, pp = plate(side > 0 ? 11 : 12);
    for (let y = 5; y <= 14; y++) for (let z = pz0; z <= pz1; z++) for (let x = -1; x <= 11; x++) {
      const top = y >= 12, wall = Math.abs(z - outer) <= 1, end = (x === -1 || x === 11) && y >= 9;
      if (!(top || wall || end) || (y < 9 && !wall)) continue;
      if (y === 14 && (wall || x === -1 || x === 11)) continue;                              // 위 모서리를 한 칸 깎아 둥글게
      t.set(x, y, z, y === 11 || y === 8 || (top && y === 12 && !wall) ? shade(PLATE, .66) : pp(x, y, z));   // 겹 이음선
    }
    for (const x of [0, 4, 7, 10]) { stud(t, x, 13, outer + side); stud(t, x, 10, outer + side); stud(t, x, 6, outer + side); }
    for (let x = 0; x <= 10; x += 2) stud(t, x, 15, side > 0 ? 22 : -3);
    for (let x = -1; x <= 11; x++) if (hash3(x, 7, side + 5) < .5) recolor(t, x, 5, outer, RUST_D);
  }
  // 밧줄 매듭 + 늘어진 끝
  t.fill(11, 0, 8, 12, 1, 11, ROPE); t.set(12, 1, 9, shade(ROPE, .7)); t.set(12, 0, 10, shade(ROPE, .7));
  for (let y = -1; y >= -5; y--) { t.set(11, y, 8, y % 2 ? ROPE : shade(ROPE, .8)); t.set(11, y + (y < -3 ? 1 : 0), 11, y % 2 ? shade(ROPE, .8) : ROPE); }
  // 앞치마 아랫단: 허벅지까지 늘어지는 피범벅 천 (아래가 너덜너덜)
  for (let z = 3; z <= 16; z++) {
    const len = 7 + Math.floor(hash3(z, 2, 9) * 2.5);
    for (let y = -1; y >= -len; y--) for (let x = 9; x <= 10; x++) t.set(x, y, z, ap(x, y, z));
  }
  // 팔: 맨 근육 팔 + 리벳 쇠 팔찌 + 사슬 장갑 + 크고 네모난 견갑
  const AP = { W: 10, D: 10, AH: 16, f1: 4, w1: 6, fo1: 8, b1: 11, padZ: 4, padX: 1, foreBulge: true };
  const mkArm = front => {
    const a = armShape(AP, (rg, x, y, z) => rg === 'fist' ? mail(x, y, z) : skinT(skin)(x, y, z), front);
    const sb = a.s, W = 10, D = 10;
    bracer(a, 5, 8, plate(3));
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) { recolor(sb, x, 5, z, mail(x, 5, z)); }   // 장갑 목
    // 팔뚝 피 얼룩
    for (let y = 6; y <= 12; y++) for (let x = 0; x < W; x++) if (hash3(x * 5, y, front ? 3 : 4) < .05) recolor(sb, x, y, front ? D - 1 : 0, bloodC(x, y, 0));
    return a;
  };
  const armF = mkArm(true), armB = mkArm(false);
  // 다리: 짧고 굵음. 가죽 바지 + 강철 무릎 보호대 + 무거운 장화
  const LP = { Wx: 13, D: 10, LH: 16, boot1: 6, toe: 12, px0: 1, px1: 9 };
  const PT = tone(PANT, .28, .16);
  const leg = legShape(LP, (rg, x, y, z) => rg === 'pant' ? PT(x, y, z) : rg === 'sole' ? 0x262220 : tone(0x3e2a1e)(x, y, z));
  bootDeco(leg, LP, { collar: 0x2a1e16, toe: plate(5), blood: 3 });
  kneeGuard(leg, 10, 5, 9, 1, 8, plate(6));
  for (let z = 0; z < 10; z++) { recolor(leg, 1, 7, z, 0x2a1e16); }
  return assemble(r, { THn: 9, AU: 7, AL: 9, LU: 7, LL: 9, shZ: 12.5, hipZ: .23, shUp: 3, head: hd, torso: tg, armF, armB, leg,
    opts: { brawl: { arm: .1, hand: .7, leg: .28 }, armSpread: .42 } });   // 팔꿈치를 넓게 벌린 땅딸막한 자세
}

// =====================================================================================
// 2) 해체꾼 — 뾰족한 꿰맨 가죽 두건(눈구멍) + 쇠창살 입 가리개 + 손가락뼈 목걸이 + 넝마 앞치마
//    길쭉하고 마른 몸, 고개를 앞으로 빼고 등이 굽음, 긴 팔
// =====================================================================================
function skinner(r) {
  const skin = SK.pale, HOOD = 0x7a5434, VEST = 0x4a3628, PANT = 0x3e342c;
  const hd = headGrid(30, 34, 28, 5, 5); const s = hd.s;
  const hood = (x, y, z) => grime(x, y, z, pick(x, y, z, HOOD, shade(HOOD, .84), shade(HOOD, 1.1), .28, .14), 0x5a3a22, .1, 2);
  faceBase(s, { skin: HOOD, eyes: false, brow: false, ears: false, nose: false, mouth: 'none', cranium: 3 });
  // 두건: 머리 전체를 감싸는 둥근 가죽 + 뒤로 휜 뾰족한 꼭지
  ell(s, 12.4, 5.5, 8.5, 6.4, 6.6, 7.0, hood);
  for (let k = 0; k <= 10; k++) {
    const y = 11 + k, cx = 12 - k * .55, rr = 5.6 - k * .48;
    ell(s, cx, y, 8.5, rr, .9, rr * 1.05, hood);
  }
  // 가운데 솔기 (정수리→이마) + 가로 실밥
  for (let y = 7; y <= 22; y++) for (const z of [8]) {
    const fx = frontX(s, y, z); if (fx < 0) continue;
    s.set(fx, y, z, 0x3a2414); if (y % 2) { recolor(s, fx, y, z - 1, THREAD); recolor(s, fx, y, z + 1, THREAD); }
  }
  // 뺨·옆머리를 가로지르는 꿰맨 자국 (X자 실밥)
  for (const [z0, y0] of [[3, 8], [13, 9]]) for (let i = 0; i < 5; i++) {
    const y = y0 - i, z = z0 + (z0 < 8 ? -0 : 0), fx = frontX(s, y, z);
    if (fx >= 0) { s.set(fx, y, z, 0x3a2414); recolor(s, fx, y, z + 1, i % 2 ? THREAD : 0x3a2414); recolor(s, fx, y, z - 1, i % 2 ? 0x3a2414 : THREAD); }
  }
  // 눈구멍: 어둡게 파인 구멍 + 안쪽에서 번뜩이는 눈
  for (const z0 of [4, 11]) for (let y = 4; y <= 6; y++) for (let z = z0; z <= z0 + 2; z++) {
    const fx = frontX(s, y, z); if (fx < 0) continue;
    s.set(fx, y, z, 0x120a06); s.set(fx - 1, y, z, 0x120a06);
    if (y === 5 && z === z0 + 1) s.set(fx - 1, y, z, 0xc8b890);
    for (const [yy, zz] of [[y + 1, z], [y - 1, z]]) { const f2 = frontX(s, yy, zz); if (f2 >= 0 && (yy === 7 || yy === 3)) recolor(s, f2, yy, zz, THREAD); }
  }
  // 쇠창살 입 가리개: 세로 살 + 위아래 테 + 리벳
  for (let y = 0; y <= 3; y++) for (let z = 3; z <= 14; z++) {
    const fx = Math.max(18, frontX(s, y, z) + 1);
    const frame = y === 0 || y === 3 || z === 3 || z === 14;
    s.set(fx, y, z, frame ? STEEL_D : z % 2 ? STEEL : 0x1a1614);
    if (frame) s.set(fx + 1, y, z, plate(8)(fx + 1, y, z));
  }
  stud(s, 20, 3, 3); stud(s, 20, 3, 14); stud(s, 20, 0, 3); stud(s, 20, 0, 14);
  // 몸통: 좁고 길쭉함 + 굽은 등(뒤 위쪽 혹) + 작은 가슴판 + 손가락뼈 목걸이
  const T = { X: 9, TH: 10, D: 14, inset: y => y <= 1 ? 2 : y <= 3 ? 1 : 0, chestY: [6, 8], chestZ: [4, 9] };
  const tg = torsoGrid(T, 7, 20, 5, 11); const t = tg.s;
  const vt = tone(VEST, .3, .16), ap = apronC(.16, 2);
  torsoShape(t, T, (rg, x, y, z) => {
    if (rg === 'belt') return z >= 7 && z <= 8 && x >= 7 ? STUD : tone(0x2a1e16)(x, y, z);
    if (x >= 8 && z >= 3 && z <= 11 && y <= 2) return ap(x, y, z);
    return vt(x, y, z);
  });
  ell(t, 1.2, 10, 7, 4.8, 4.8, 6.2, vt, (x, y, z) => x <= 4);                                      // 굽은 등
  // 가슴판 (작고 녹슨)
  const cp = plate(9);
  for (let y = 3; y <= 6; y++) for (let z = 3; z <= 10; z++) t.set(10, y, z, (y === 3 || z === 3 || z === 10) ? shade(PLATE, .75) : cp(10, y, z));
  stud(t, 11, 6, 3); stud(t, 11, 6, 10);
  // 손가락뼈 목걸이: 끈 + 매달린 뼈 (가슴판 위)
  for (let z = 2; z <= 11; z++) { t.set(10, 8 - (z >= 5 && z <= 8 ? 1 : 0), z, 0x3a2414); t.set(9, 9, z, 0x3a2414); }
  for (const [z, L] of [[3, 2], [5, 3], [7, 4], [9, 3], [11, 2]]) {
    const y0 = z >= 5 && z <= 8 ? 6 : 7;
    for (let i = 0; i < L; i++) t.set(11, y0 - i, z, i === L - 1 ? 0xe8dcc0 : i % 2 ? shade(BONE, .85) : BONE);
    t.set(11, y0 - L, z, 0xb8ac90);
  }
  // 넝마 앞치마: 허리 아래로 길이가 제각각인 천 조각 (사이사이 틈)
  for (let z = 2; z <= 11; z++) {
    if (z % 3 === 1) continue;
    const len = 6 + Math.floor(hash3(z, 5, 4) * 6);
    for (let y = -1; y >= -len; y--) for (let x = 7; x <= 8; x++) if (!(y === -len && hash3(x, y, z) < .5)) t.set(x, y, z, ap(x, y, z));
  }
  // 허리에 건 작은 갈고리
  for (let y = 0; y >= -4; y--) t.set(6, y, 14, STEEL); t.set(7, -4, 14, STEEL); t.set(8, -3, 14, STEEL_L);
  // 팔: 길고 마른 팔 + 둥근 강철 어깨판 + 가죽 감은 팔뚝 + 사슬 장갑
  const AP = { W: 7, D: 7, AH: 21, f1: 4, w1: 8, fo1: 12, b1: 16, padZ: 3, padX: 1 };
  const mkArm = front => {
    const WRAP = 0x5a4030;
    const a = armShape(AP, (rg, x, y, z) => {
      if (rg === 'fist') return mail(x, y, z);
      if (rg === 'wrist' || rg === 'fore') return (x + y * 2 + z) % 4 === 0 ? shade(WRAP, .7) : tone(WRAP, .2, .1)(x, y, z);
      return skinT(skin)(x, y, z);
    }, front);
    const sb = a.s, pp = plate(front ? 13 : 14);
    ell(sb, 3.5, 19.5, front ? 4.5 : 2.5, 4.8, 3.2, 5.0, (x, y, z) => y === 17 ? shade(PLATE, .7) : pp(x, y, z), (x, y) => y >= 17);   // 둥근 어깨판
    { const zs = outerZ(sb, 3, 19, front); if (zs > -99) stud(sb, 3, 19, zs + (front ? 1 : -1)); }
    for (let y = 9; y <= 15; y++) for (let x = 0; x < 7; x++) if (hash3(x * 3, y, front ? 7 : 8) < .06) recolor(sb, x, y, front ? 6 : 0, bloodC(x, y, 1));
    return a;
  };
  const armF = mkArm(true), armB = mkArm(false);
  // 다리: 길고 가늘다. 바지 + 정강이 붕대 + 장화
  const LP = { Wx: 12, D: 7, LH: 23, boot1: 7, toe: 11, px0: 1, px1: 7 };
  const PT = tone(PANT, .28, .16);
  const leg = legShape(LP, (rg, x, y, z) => rg === 'pant' ? (y >= 8 && y <= 11 && (y + z) % 3 === 0 ? 0x8a7a5e : PT(x, y, z)) : rg === 'sole' ? 0x262220 : tone(0x3a2a1e)(x, y, z));
  bootDeco(leg, LP, { collar: 0x2a1e16, blood: 5 });
  kneeGuard(leg, 8, 10, 13, 1, 5, plate(10));
  return assemble(r, { THn: 10, AU: 9, AL: 12, LU: 11, LL: 12, shZ: 9.5, hipZ: .17, shUp: 3, legO: [5, 3.5], head: { ...hd, origin: [hd.origin[0] - 4, 0, hd.origin[2]] }, headUp: -1,
    torso: tg, armF, armB, leg, opts: { brawl: { arm: .3, hand: .35, leg: .2 }, armSpread: .2 } });   // 고개를 앞으로 뺀 채 긴 팔을 앞으로 늘어뜨림
}

// =====================================================================================
// 3) 조련사 (큰 체형) — 둥근 방독면(동그란 고글 두 개·코 정화통·양옆 정화통) + 겹겹 리벳 갑옷판
//    + 앞치마에 매단 갈고리 + 사슬 뭉치. 덩치보다 더 넓고 무거운 몸
// =====================================================================================
function handler(r) {
  const skin = SK.tan, HOOD = 0x3a2e26, BRASS = desat(0x9a8250, .3), GLASS = 0x222a2c, PANT = 0x3a3028;
  const hd = headGrid(32, 30, 34, 6, 8); const s = hd.s;
  faceBase(s, { skin: HOOD, eyes: false, brow: false, ears: false, nose: false, mouth: 'none', cranium: 3 });
  // 둥근 머리: 검은 가죽 두건 + 앞쪽은 쇠·놋쇠 방독면 판
  const ht = tone(HOOD, .26, .14), br = (x, y, z) => grime(x, y, z, pick(x, y, z, BRASS, shade(BRASS, .82), shade(BRASS, 1.15), .26, .14), RUST, .1, 6);
  ell(s, 12.2, 6.2, 8.5, 7.6, 8.2, 8.1, (x, y, z) => x >= 15 && y <= 10 ? plate(15, 0x7a766c)(x, y, z) : ht(x, y, z));
  for (let z = -1; z <= 18; z++) for (let x = 3; x <= 21; x++) for (const y of [8, 11]) {   // 머리끈 두 줄
    const top = s.get(x, y + 1, z) < 0 || s.get(x, y, z + 1) < 0 || s.get(x, y, z - 1) < 0 || s.get(x - 1, y, z) < 0;
    if (s.get(x, y, z) >= 0 && top && x < 16) s.set(x, y, z, 0x2a1e16);
  }
  for (let x = 5; x <= 17; x += 3) for (const z of [8, 9]) { let y = 20; while (y > 0 && s.get(x, y, z) < 0) y--; stud(s, x, y, z); }                      // 정수리 리벳 줄
  // 고글: 앞으로 튀어나온 둥근 렌즈 두 개 (놋쇠 테)
  for (const zc of [5, 12]) {
    cyl(s, 'x', 7, zc, 2.8, 18, 20, (x, y, z, d) => d > .7 ? br(x, y, z) : x === 20 ? (y >= 7 && z <= zc ? 0x5a6a68 : GLASS) : GLASS);
    for (let y = 4; y <= 10; y++) for (let z = zc - 3; z <= zc + 3; z++) if (s.get(21, y, z) < 0 && s.get(20, y, z) >= 0 && Math.hypot(y + .5 - 7, z + .5 - zc) > 2.1) s.set(21, y, z, shade(BRASS, .8));
  }
  // 코 정화통: 가운데로 길게 튀어나온 둥근 통 (홈 두 줄)
  cyl(s, 'x', 2, 8.5, 2.6, 18, 22, (x, y, z, d) => x === 22 ? (d < .45 ? 0x161212 : shade(STEEL, .8)) : x === 20 ? STEEL_D : plate(16, 0x7a766c)(x, y, z));
  // 양옆 정화통: 볼 아래에서 옆으로 튀어나옴 (실루엣이 귀처럼 넓어짐)
  for (const side of [-1, 1]) {
    const z0 = side < 0 ? 1 : 16, z1 = side < 0 ? -7 : 24;
    line(s, 17, 2, side < 0 ? 3 : 14, 17, 2, z0, STEEL_D);
    cyl(s, 'z', 16.5, 3, 3.0, z0, z1, (x, y, z, d, a) => a === z1 ? (d < .5 ? 0x161212 : STEEL_D) : (a - z0) * side % 3 === 1 ? shade(BRASS, .7) : br(x, y, z));
  }
  // 몸통: 넓은 큰 체형 + 겹겹 리벳 갑옷판 + 사슬 띠(어깨→허리) + 갈고리 앞치마 + 사슬 뭉치
  const T = { X: 13, TH: 12, D: 24, inset: y => y <= 1 ? 3 : y <= 4 ? 1 : 0, chestY: [6, 10], chestZ: [5, 18], belly: [2, 6, 2] };
  const tg = torsoGrid(T, 6, 22, 7, 10); const t = tg.s;
  const ap = apronC(.18, 3), lt = tone(0x4a3828, .3, .16);
  torsoShape(t, T, (rg, x, y, z) => {
    if (rg === 'belt') return z >= 11 && z <= 12 && x >= 11 ? STUD : tone(0x2a1e16)(x, y, z);
    if ((rg === 'belly' || x >= 11) && y <= 5 && z >= 3 && z <= 20) return ap(x, y, z);
    return lt(x, y, z);
  });
  // 가슴 갑옷: 두 겹 강철판 (위판이 아래판을 덮음)
  const cp = plate(17);
  for (let y = 6; y <= 12; y++) for (let z = 4; z <= 19; z++) {
    const edge = y === 6 || y === 12 || z === 4 || z === 19 || y === 9;
    t.set(14, y, z, edge ? shade(PLATE, .72) : cp(14, y, z)); t.set(13, y, z, shade(PLATE, .62));
  }
  for (let z = 5; z <= 18; z += 3) { stud(t, 15, 11, z); stud(t, 15, 7, z); }
  // 목 둘레 쇠 고리(목걸이 깃) + 고리
  for (let z = 6; z <= 17; z++) for (let x = 4; x <= 13; x++) if (t.get(x, 13, z) >= 0 && (x >= 12 || z <= 7 || z >= 16)) t.set(x, 14, z, plate(18)(x, 14, z));
  t.set(15, 12, 11, STEEL_L); t.set(15, 12, 12, STEEL_L); t.set(16, 11, 11, STEEL); t.set(16, 11, 12, STEEL);
  // 사슬 띠: 왼어깨에서 오른허리로 비스듬히 (고리 무늬)
  for (let i = 0; i <= 16; i++) {
    const y = 13 - Math.round(i * 11 / 16), z = 4 + Math.round(i * 16 / 16), x = 15 + (y >= 6 && y <= 12 ? 0 : -1) + (y <= 5 ? 0 : 0);
    const xx = y <= 5 ? 14 + (y <= 3 ? 1 : 0) : x;
    t.set(xx, y, z, i % 2 ? STEEL_L : STEEL); t.set(xx, y, z + 1, i % 2 ? STEEL_D : STEEL); if (i % 2 === 0) t.set(xx + 1, y, z, STEEL_D);
  }
  // 앞치마 아랫단 (무릎 위까지, 너덜너덜) + 허리띠 주머니
  for (let z = 3; z <= 20; z++) {
    const len = 8 + Math.floor(hash3(z, 7, 3) * 3);
    for (let y = -1; y >= -len; y--) for (let x = 12; x <= 13; x++) t.set(x, y, z, ap(x, y, z));
  }
  for (const z of [1, 21]) rbox(t, 5, -2, z - 1, 10, 1, z + 1, tone(0x4a3420, .3, .16), 1);
  // 허리띠에 매단 갈고리 세 개 (J자, 끝에 피)
  for (const z of [7, 11, 16]) {
    const xh = 15; line(t, xh, 1, z, xh, -5, z, STEEL); line(t, xh, 1, z + 1, xh, -4, z + 1, STEEL_D);
    t.set(xh, -6, z, STEEL); t.set(xh + 1, -6, z, STEEL); t.set(xh + 2, -5, z, STEEL); t.set(xh + 2, -4, z, STEEL_L); t.set(xh + 2, -3, z, 0xa81a1e);
    t.set(xh, 1, z, STUD); t.set(xh, 2, z, STEEL_D);
  }
  // 사슬 뭉치: 오른쪽 허리 앞에 둥글게 감아 건 체인 (세로 고리 두 겹)
  for (const [cy, cz, rr] of [[-2, 21.5, 4.2], [-4, 22.5, 3.4]]) for (let a = 0; a < 28; a++) {
    const th = a / 28 * Math.PI * 2, y = Math.round(cy + Math.sin(th) * rr), z = Math.round(cz + Math.cos(th) * rr * .8);
    t.set(14, y, z, a % 2 ? STEEL_L : STEEL); t.set(15, y, z, a % 2 ? STEEL_D : STEEL);
  }
  // 팔: 굵은 맨팔 + 겹겹 둥근 견갑(3겹) + 리벳 팔찌 + 사슬 장갑
  const AP = { W: 12, D: 12, AH: 20, f1: 5, w1: 7, fo1: 10, b1: 14, foreBulge: true, padZ: 4, padX: 1 };
  const mkArm = front => {
    const a = armShape(AP, (rg, x, y, z) => rg === 'fist' ? mail(x, y, z) : grime(x, y, z, skinT(skin)(x, y, z), 0x8a5a3a, .06, 4), front);
    const sb = a.s, pp = plate(front ? 19 : 20), oc = front ? 7.5 : 4.5;
    bracer(a, 6, 10, plate(21));
    for (let k = 0; k < 3; k++) ell(sb, 5.8, 18.6 - k * 2.4, oc, 7.4 - k * .3, 3.4, 7.8 - k * .4, (x, y, z) => y === Math.round(18.6 - k * 2.4 - 2.6) ? shade(PLATE, .66) : pp(x, y, z), (x, y) => y >= 15 - k * 2.4);
    for (let x = 1; x <= 11; x += 3) for (const y of [17, 14]) { const zs = outerZ(sb, x, y, front); if (zs > -99) stud(sb, x, y, zs + (front ? 1 : -1)); }
    return a;
  };
  const armF = mkArm(true), armB = mkArm(false);
  // 다리: 굵음. 바지 + 큰 무릎판 + 정강이 강철판 + 강철 앞코 장화
  const LP = { Wx: 15, D: 12, LH: 21, boot1: 7, toe: 14, px0: 1, px1: 11 };
  const PT = tone(PANT, .28, .16);
  const leg = legShape(LP, (rg, x, y, z) => rg === 'pant' ? PT(x, y, z) : rg === 'sole' ? 0x1e1c1a : tone(0x2e2420)(x, y, z));
  bootDeco(leg, LP, { collar: 0x1e1814, toe: plate(22), blood: 7 });
  kneeGuard(leg, 12, 8, 12, 1, 10, plate(23));
  for (let y = 4; y <= 7; y++) for (let z = 2; z <= 9; z++) recolor(leg, 12, y, z, plate(24)(12, y, z));
  return assemble(r, { THn: 12, AU: 9, AL: 11, LU: 10, LL: 11, shZ: 16.5, hipZ: .3, shUp: 3, head: hd, torso: tg, armF, armB, leg, legO: [6.5, 6],
    opts: { brawl: { arm: .1, hand: .6, leg: .28 }, armSpread: .38 } });
}

export const CANNIBAL_BUILDERS = { cannibal, skinner, handler };
