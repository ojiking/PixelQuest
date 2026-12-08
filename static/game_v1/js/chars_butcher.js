// 육포 공장 보스 '강철 가면 도살자' 고밀도 복셀 모델 (복셀 4.5cm)
// 기준: docs/art/meatfactory/c5v2_boss.webp(앞·옆), c6v2_boss_action.webp(공격 자세), s5v2_boss_arena.webp(무대)
// 실루엣 핵심: 둥글게 터질 듯한 비만 몸통 + 네모난 용접 강철 투구(창살 입) + 두 겹 리벳 어깨 갑옷
//             + 양손에 키만큼 긴 녹슨 마체테 두 자루 (원화보다 두 배 이상 길게 — 사용자 요청)
// 마체테는 손(handF/handB) 격자에 함께 들어 있어 팔과 같이 휘두름 (사이보그 쇠톱처럼 늘 들고 있음, 손이 잘리면 같이 떨어짐)
import { VoxGrid, hash3, meshGrid } from './voxel.js';
import { shade, pick, grime, mul, recolor, Sub, ell, rbox, armShape, legShape, assemble, H } from './chars_hd.js';

// ---------------------------------------------------------------- 색 (흙빛·녹·쇳빛, 선명한 건 피뿐)
const SKIN = 0xd4927e;                                     // 창백한 분홍 살 (털 없이 늘어진 살) — [charvis] 원화처럼 조금 더 분홍 (예전 0xcc8c76은 화면에서 갈색 갑옷과 섞였음)
const IRON = 0x6e5646, RUST_O = 0x84543a, RUST_K = 0x47382e;   // 녹슨 쇠: 기본 / 주황 녹 / 검은 때
const RIV = 0x9c9082, RIV_L = 0xb4a894;                    // 리벳 머리
const LEA = 0x4a3222, LEA_D = 0x3a281c;                    // 가죽 끈
const APRON = 0xc4b99c, APRON_G = 0xa49478;                // 누런 흰 앞치마 + 때
const PANT = 0x5a5638;                                     // 칙칙한 올리브 바지
const BL = [0xa8141c, 0x8e1018, 0xc01c22, 0x701016];       // 피 (선명한 빨강 ~ 마른 검붉은)
const BLADE = 0x8c8882, BLADE_E = 0xb6b2a8, BLADE_S = 0x5e5a54;   // 칼날 몸 / 날 / 등
const THREAD = 0xd8ccb4, SCAR = 0x8a3a30;                  // 꿰맨 흉터 실 / 흉터 살

// ---------------------------------------------------------------- 뼈대 수치 (큰 체형보다 훨씬 굵고 몸통이 길며 다리는 짧게)
const SKEL = { THn: 20, AU: 13, AL: 13, LU: 9, LL: 10, shZ: 22.5, hipZ: 0.36, shUp: 4, headUp: -1 };
const ARM = { W: 15, D: 15, AH: 26, f1: 6, w1: 7, fo1: 11, b1: 18, foreBulge: true, foIn: 0, wIn: 1 };
const LEG = { Wx: 18, D: 15, LH: 19, boot1: 8, toe: 17, px0: 2, px1: 14, sole: 2 };
const TOR = { X: 20, TH: 20, D: 34 };
// 마체테: 칼날 길이(복셀, 키 약 52칸만큼) / 등~날 폭(손잡이 쪽 → 끝) / 손목에서 아래로 꺾인 각(라디안, 앞손·뒷손 다르게 → 대기 자세에서 두 자루가 V자로 벌어져 보임)
export const MACHETE = { len: 52, w0: 8, w1: 11, tiltF: .78, tiltB: .2 };

// ---------------------------------------------------------------- 재질
const metal = (x, y, z) => grime(x, y, z, grime(x, y, z, pick(x, y, z, IRON, shade(IRON, .9), shade(IRON, 1.08), .22, .1), RUST_O, .14, 3), RUST_K, .05, 17);
const skinC = (x, y, z) => pick(x, y, z, SKIN, shade(SKIN, .93), shade(SKIN, 1.04), .2, .08);
const SKINS = new Set([SKIN, shade(SKIN, .93), shade(SKIN, 1.04)]), isSkin = c => SKINS.has(c);
const leather = (x, y, z) => pick(x, y, z, LEA, LEA_D, shade(LEA, 1.12), .22, .1);
const blood = (x, y, z, k = 0) => BL[Math.floor(hash3(x * 5 + k, y * 3 + 1, z * 7 + 2) * BL.length)];
const bloody = (x, y, z, c, p, k = 0) => hash3(x * 11 + k, y * 13 + 3, z * 17 + 5) < p ? blood(x, y, z, k) : c;
const stud = (g, x, y, z) => g.set(x, y, z, hash3(x, y, z) < .5 ? RIV : RIV_L);
// 표면 복셀 (여섯 이웃 중 하나라도 비었으면)
const surf = (g, x, y, z) => g.get(x, y, z) >= 0 && (g.get(x + 1, y, z) < 0 || g.get(x - 1, y, z) < 0 || g.get(x, y + 1, z) < 0 || g.get(x, y - 1, z) < 0 || g.get(x, y, z + 1) < 0 || g.get(x, y, z - 1) < 0);
// 부드러운 얼룩 (격자 해시를 겹선형 보간) — 핏자국을 낱알이 아닌 덩어리로
function vnoise(a, b, sc, seed) {
  const fa = a / sc, fb = b / sc, ia = Math.floor(fa), ib = Math.floor(fb), ta = fa - ia, tb = fb - ib;
  const h = (i, j) => hash3(i * 7 + seed, j * 13 + 3, seed * 5 + 1);
  const sa = ta * ta * (3 - 2 * ta), sb = tb * tb * (3 - 2 * tb);
  return (h(ia, ib) * (1 - sa) + h(ia + 1, ib) * sa) * (1 - sb) + (h(ia, ib + 1) * (1 - sa) + h(ia + 1, ib + 1) * sa) * sb;
}
// 꿰맨 흉터: 면 위 선 + 수직으로 걸친 실밥 (axis 'z' = z 고정 면(가로 x), 'x' = x 고정 면(가로 z))
function scar(g, a0, b0, a1, b1, c, axis) {
  const n = Math.max(Math.abs(a1 - a0), Math.abs(b1 - b0)) || 1;
  const P = (u, v) => axis === 'z' ? [u, v, c] : [c, v, u];
  for (let i = 0; i <= n; i++) {
    const a = Math.round(a0 + (a1 - a0) * i / n), b = Math.round(b0 + (b1 - b0) * i / n);
    recolor(g, ...P(a, b), SCAR);
    if (i % 2 === 1) { recolor(g, ...P(a, b + 1), THREAD); recolor(g, ...P(a, b - 1), THREAD); }
  }
}

// =====================================================================================
// 머리: 머리 전체를 덮은 용접 강철 투구 (사람 얼굴 없음) — 정면 = +x
// =====================================================================================
function helmet() {
  const dx = 6, dz = 7, g = new VoxGrid(34, 26, 34), s = new Sub(g, dx, 0, dz);
  // 네모난 몸통 (x 5..19, y 0..11, z 1..16) + 위는 둥근 돔
  rbox(s, 5, 0, 1, 19, 11, 16, metal, 2);
  ell(s, 12, 11, 8.5, 7.6, 4.2, 8.1, metal, (x, y) => y >= 11);
  for (let z = -1; z <= 18; z++) for (let x = 3; x <= 21; x++) if (surf(s, x, 5, z)) mul(s, x, 5, z, .78);   // 가로 용접선
  // 이마 띠: 앞·옆을 두르는 철띠 (한 칸 튀어나옴) + 리벳
  for (let y = 8; y <= 9; y++) {
    for (let z = 1; z <= 16; z++) s.set(20, y, z, shade(IRON, y === 9 ? 1.06 : .86));
    for (let x = 5; x <= 19; x++) { s.set(x, y, 0, shade(IRON, .92)); s.set(x, y, 17, shade(IRON, .92)); }
  }
  for (let z = 2; z <= 15; z += 4) stud(s, 21, 9, z);
  for (let x = 7; x <= 18; x += 5) { stud(s, x, 9, -1); stud(s, x, 9, 18); }
  // 정수리를 앞뒤로 넘는 세로 등줄 (z 8..9, 한 칸 솟음) + 리벳
  for (let x = 3; x <= 20; x++) for (const z of [8, 9]) {
    let top = -1; for (let y = 22; y >= 0; y--) if (s.get(x, y, z) >= 0) { top = y; break; }
    if (top >= 10) { s.set(x, top + 1, z, shade(IRON, 1.1)); if (x % 4 === 1 && z === 8) stud(s, x, top + 2, z); }
  }
  for (let y = 5; y <= 13; y++) for (const z of [8, 9]) if (s.get(20, y, z) < 0 || y <= 9) s.set(y <= 9 ? 21 : 20, y, z, shade(IRON, 1.12));   // 앞면 세로 등줄
  stud(s, 22, 7, 8);
  // 귀 볼트: 옆면 둥근 판 + 볼트 머리
  for (const [z, o] of [[0, -1], [17, 1]]) {
    for (let y = 2; y <= 7; y++) for (let x = 9; x <= 14; x++) if (!((y === 2 || y === 7) && (x === 9 || x === 14))) s.set(x, y, z + o, shade(IRON, .96));
    s.fill(10, 3, z + 2 * o, 13, 6, z + 2 * o, shade(IRON, 1.12)); s.fill(11, 4, z + 3 * o, 12, 5, z + 3 * o, RIV_L);
  }
  // 눈 틈: 좁고 어두운 가로 틈 (안쪽 끝이 내려가 화난 인상) + 틈 속 희미한 붉은 빛
  for (const [z0, z1, zi] of [[2, 7, 7], [10, 15, 10]]) for (let z = z0; z <= z1; z++) {
    s.set(19, 7, z, 0x100a08); s.set(18, 7, z, 0x0a0606);
    if (z === zi || z === (zi === 7 ? 6 : 11)) { s.set(19, 6, z, 0x100a08); s.set(18, 6, z, 0x0a0606); }
  }
  s.set(19, 7, 4, 0x6a1612); s.set(19, 7, 13, 0x6a1612);
  // 입 창살: 튀어나온 틀 + 세로 쇠창살 + 그 뒤 깜깜한 입, 아래로 피가 흘러내림
  for (let y = 0; y <= 4; y++) for (let z = 2; z <= 15; z++) { s.set(19, y, z, 0x0e0806); s.set(18, y, z, 0x0e0806); }
  for (let z = 1; z <= 16; z++) for (const y of [0, 4]) { s.set(19, y, z, metal(19, y, z)); s.set(20, y, z, shade(IRON, y ? 1.08 : .92)); }
  for (let y = 0; y <= 4; y++) for (const z of [1, 16]) { s.set(19, y, z, metal(19, y, z)); s.set(20, y, z, shade(IRON, .95)); }
  for (let z = 3; z <= 14; z += 2) for (let y = 1; y <= 3; y++) s.set(20, y, z, y === 1 && hash3(z, y, 3) < .6 ? BL[0] : shade(IRON, 1.18));
  for (const z of [1, 16]) { stud(s, 21, 4, z); stud(s, 21, 0, z); }
  for (const z of [5, 9, 13]) { s.set(20, 0, z, BL[2]); s.set(21, 0, z, BL[1]); }
  // 녹·피 튄 자국 (드문드문)
  for (let y = 0; y <= 8; y++) for (let z = -3; z <= 20; z++) for (let x = 2; x <= 23; x++) if (surf(s, x, y, z) && vnoise(x + z, y, 3, 31) > .8) s.set(x, y, z, blood(x, y, z));
  return { g, s, origin: [12.5 + dx, 0, 8.5 + dz] };
}

// =====================================================================================
// 몸통: 터질 듯한 비만 몸 + 강철 목 고리 + 피범벅 앞치마 + 허리띠(쇠 버클판·사슬·갈고리·고깃덩이)
// =====================================================================================
function torso() {
  const { X, TH, D } = TOR, dx = 6, dn = 15, pz = 5;
  const g = new VoxGrid(X + dx + 16, TH + dn + 6, D + 2 * pz), s = new Sub(g, dx, dn, pz);
  const zc = D / 2;
  // 덩어리: 몸통 + 앞으로 처진 큰 배 + 가슴살 + 옆구리 살 + 목·어깨 둘레 살
  ell(s, X / 2, 9, zc, X / 2 + 1, 12.5, zc + .8, skinC, (x, y) => y >= 0 && y <= TH + 1);
  ell(s, 13.5, 6, zc, 13.5, 10, zc - 1.2, skinC, (x, y) => y >= -3);
  ell(s, 3, 13, zc, 8.5, 8, zc - 2.5, skinC, (x, y) => y <= TH + 3);                            // 등에 솟은 살 혹 (옆에서 둥근 등)
  for (const z of [zc - 7.5, zc + 7.5]) ell(s, X - 4, 14.5, z, 6, 4.4, 7.4, skinC);
  for (const z of [5, D - 5]) ell(s, X / 2 + 1, 6, z, 9, 5, 4.4, skinC, (x, y) => y >= -1);
  ell(s, X / 2 - 1, TH - 1, zc, X / 2 + .5, 4, zc - 2, skinC, (x, y) => y >= TH - 4);
  // 살 접힌 주름 (가슴 아래, 배 가운데)
  for (let z = 0; z < D; z++) for (const y of [11]) { let fx = -1; for (let x = X + 14; x >= 0; x--) if (s.get(x, y, z) >= 0) { fx = x; break; } if (fx > 0) mul(s, fx, y, z, .82); }
  // 앞치마: 앞쪽 겉면을 누런 흰 천으로 (위는 좁은 가슴판, 배 부분은 넓게) — 덩어리 핏자국 + 흘러내린 줄기
  const band = y => y >= TH - 5 ? [zc - 7, zc + 6] : y >= TH - 7 ? [zc - 10, zc + 9] : [4, D - 5];
  const apronC = (x, y, z) => {
    const [a, b] = band(y), edge = z === a || z === b;
    let c = grime(x, y, z, pick(x, y, z, APRON, shade(APRON, .93), shade(APRON, 1.04), .2, .08), APRON_G, .1, 21);
    if (edge) c = shade(c, .78);
    const n = vnoise(y, z, 3.2, 5) * .7 + vnoise(y, z, 1.6, 9) * .3;
    const streak = vnoise(0, z, 1.2, 77) > .62 && y < 2 + vnoise(1, z, 2, 78) * 14;          // 아래로 흘러내린 피 줄기
    const lim = .73 - Math.max(0, 8 - y) * .012;                                              // 아래쪽일수록 더 젖음 — [charvis] .68 → .73: 원화처럼 누런 앞치마 바탕이 읽히게 (살아 있는 적은 피 덜)
    if (n > lim + .12) return blood(x, y, z, 3) === BL[2] ? BL[0] : blood(x, y, z, 3);
    if (n > lim || streak) return hash3(x, y, z) < .7 ? BL[1] : BL[3];
    return c;
  };
  for (let y = -3; y < TH; y++) for (let z = 0; z < D; z++) {
    const [a, b] = band(y); if (z < a || z > b) continue;
    for (let x = X + 14; x >= X / 2 + 1; x--) if (s.get(x, y, z) >= 0) { if (!surf(s, x, y, z)) break; s.set(x, y, z, apronC(x, y, z)); }
  }
  // 앞치마 아랫단: 배 밑에서 정강이까지 늘어진 판 + 찢어진 끝단
  for (let z = 3; z <= D - 4; z++) {
    let fx = -1; for (let x = X + 14; x >= 0; x--) if (s.get(x, -2, z) >= 0) { fx = x; break; }
    if (fx < 0) fx = X - 1;
    const px = Math.max(fx - 1, X - 1), hem = -12 - Math.round(hash3(z, 41, 3) * 2.4) - (z % 4 === 0 ? 1 : 0);
    for (let y = -3; y >= hem; y--) { s.set(px, y, z, apronC(px, y, z)); s.set(px - 1, y, z, shade(APRON, .66)); }
    if (hash3(z, 7, 7) < .5) { s.set(px, hem - 1, z, BL[0]); if (hash3(z, 8, 7) < .5) s.set(px, hem - 2, z, BL[3]); }   // 끝단에 맺힌 핏방울
    if (hash3(z, 8, 9) < .2) { s.set(px, hem + 1, z, -1); s.set(px - 1, hem + 1, z, -1); }                              // 해진 구멍
  }
  // 앞치마 가슴끈 → 승모근 넘어 등 뒤 X자 (가죽 + 쇠 버클)
  for (let y = TH - 5; y <= TH + 4; y++) for (const z0 of [zc - 9, zc + 7]) for (let z = z0; z <= z0 + 2; z++) for (let x = -3; x <= X + 8; x++) if (surf(s, x, y, z)) s.set(x, y, z, leather(x, y, z));
  for (const z0 of [zc - 9, zc + 7]) { let fx = 0; for (let x = X + 8; x >= 0; x--) if (s.get(x, TH - 4, z0 + 1) >= 0) { fx = x; break; }
    for (let y = TH - 6; y <= TH - 3; y++) for (let z = z0 - 1; z <= z0 + 3; z++) if (y === TH - 6 || y === TH - 3 || z === z0 - 1 || z === z0 + 3) s.set(fx + 1, y, z, shade(IRON, 1.25)); }
  for (let i = 0; i <= 30; i++) for (const sg of [1, -1]) {
    const z = Math.round(zc + sg * (i - 15) * .95), y = 2 + Math.round(i * .55);
    for (let w = 0; w <= 2; w++) { let bx = 99; for (let x = -3; x <= X; x++) if (s.get(x, y + w, z) >= 0) { bx = x; break; } if (bx < 99) s.set(bx, y + w, z, leather(bx, y + w, z)); }
  }
  // 허리띠: 배 아래를 두르는 두꺼운 가죽 + 리벳, 앞에 큰 쇠 버클판
  for (let y = -1; y <= 2; y++) for (let z = -1; z <= D; z++) for (let x = -3; x <= X + 14; x++) if (surf(s, x, y, z)) s.set(x, y, z, (y === 1 && (x + z) % 5 === 0) ? RIV : leather(x, y, z));
  let bfx = 0; for (let x = X + 14; x >= 0; x--) if (s.get(x, 0, zc) >= 0) { bfx = x; break; }
  for (let y = -2; y <= 3; y++) for (let z = zc - 5; z <= zc + 4; z++) { s.set(bfx + 1, y, z, metal(bfx + 1, y, z)); s.set(bfx, y, z, metal(bfx, y, z)); }
  for (const [y, z] of [[3, zc - 5], [3, zc + 4], [-2, zc - 5], [-2, zc + 4]]) stud(s, bfx + 2, y, z);
  // 늘어진 사슬 고리 + 세로 사슬 끝 갈고리 (앞치마 위)
  const cx = bfx;
  const chain = (z0, z1, sag) => { for (let z = z0; z <= z1; z++) { const t = (z - z0) / (z1 - z0), y = -2 - Math.round(Math.sin(t * Math.PI) * sag), c = z % 2 ? 0x9a948a : 0x6a645c; s.set(cx + 1, y, z, c); if (z % 2 === 0) s.set(cx + 1, y + 1, z, c); } };
  chain(4, zc - 4, 7); chain(zc + 3, D - 5, 9); chain(zc - 9, zc + 8, 4);
  const hook = (z, len) => {
    for (let y = -2; y >= -2 - len; y--) s.set(cx + 1, y, z, y % 2 ? 0x8a847a : 0x5e5850);
    const by = -3 - len;                                                                             // J자 갈고리 (끝이 피에 젖음)
    for (const [dy, dz] of [[0, 0], [-1, 0], [-2, 0], [-3, 0], [-4, 1], [-4, 2], [-3, 3], [-2, 3]]) s.set(cx + 1, by + dy, z + dz, dy <= -3 ? BL[0] : 0xa8a298);
    s.set(cx + 1, by - 1, z + 3, BL[1]);
  };
  hook(7, 3); hook(zc + 10, 6);
  // 옆에 매단 고깃덩이 (붉은 살 + 흰 지방 줄 + 뼈 끝)
  const meat = (x0, z0) => {
    for (let y = -9; y <= -2; y++) for (let z = z0; z <= z0 + 3; z++) for (let x = x0; x <= x0 + 5; x++) {
      if ((y === -9 || y === -2) && (x === x0 || x === x0 + 5)) continue;
      s.set(x, y, z, (y + x) % 4 === 0 ? 0xd8c4ac : hash3(x, y, z) < .4 ? 0x7e1c1a : 0xa0362c);
    }
    s.fill(x0 + 2, -1, z0 + 1, x0 + 3, 0, z0 + 2, 0xe0d8c8);
  };
  meat(X / 2 + 4, -1); meat(X / 2 - 3, D - 3); meat(X / 2 + 4, D - 3);
  rbox(s, 5, -6, -1, 10, -1, 2, leather, 1); s.set(10, -2, -1, RIV);                               // 옆 가죽 주머니
  // 강철 목 고리: 투구 밑동을 둘러싼 두꺼운 리벳 고리 (어깨 위로 솟음)
  const ocx = X / 2 + 1.5;
  for (let y = TH - 2; y <= TH + 2; y++) for (let z = -3; z <= D + 2; z++) for (let x = -4; x <= X + 6; x++) {
    const d = Math.hypot((x + .5 - ocx) / 11.6, (z + .5 - zc) / 12.2), din = Math.hypot((x + .5 - ocx) / 8.8, (z + .5 - zc) / 9.4);
    if (d <= 1 && din > 1) s.set(x, y, z, y === TH + 2 ? shade(IRON, 1.1) : y === TH - 2 ? shade(IRON, .8) : metal(x, y, z));
  }
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, x = Math.round(ocx - .5 + Math.cos(a) * 11.8), z = Math.round(zc - .5 + Math.sin(a) * 12.4); stud(s, x, TH, z); }
  // 몸의 꿰맨 흉터 + 피 튄 자국 (맨살 쪽)
  scar(s, 2, TH - 3, 9, TH - 6, 1, 'z'); scar(s, 4, 9, 11, 7, D - 2, 'z'); scar(s, 3, TH - 2, 9, TH - 1, D - 2, 'z');
  for (let y = -3; y < TH + 3; y++) for (let z = 0; z < D; z++) for (let x = -3; x <= X + 14; x++) if (isSkin(s.get(x, y, z)) && vnoise(y + x, z, 2.2, 61) > .8) s.set(x, y, z, blood(x, y, z, 2));
  return { g, s, origin: [X / 2 + dx, dn, D / 2 + pz], joint: TH - 1 + dn, far: dn };
}

// =====================================================================================
// 팔: 늘어진 맨살 팔 + 두 겹 리벳 어깨 갑옷 + 쇠 팔목 보호대 + 쇠 장갑 + 거대한 녹슨 마체테
// =====================================================================================
// armShape 격자를 사방으로 넓힌 새 격자 (어깨 갑옷·칼날이 들어갈 자리). 위로는 못 넓힘 (위 끝 = 어깨 관절)
function widen(a, L, R, B, Z) {
  const g = new VoxGrid(a.g.w + L + R, a.g.h + B, a.g.d + 2 * Z);
  for (let z = 0; z < a.g.d; z++) for (let y = 0; y < a.g.h; y++) for (let x = 0; x < a.g.w; x++) { const c = a.g.get(x, y, z); if (c >= 0) g.set(x + L, y + B, z + Z, c); }
  const px = a.px + L, py = a.py + B, pz = a.pz + Z;
  return { g, s: new Sub(g, px, py, pz), W: a.W, D: a.D, px, py, pz };
}
// 마체테: 주먹을 꿰뚫는 손잡이 → 날밑 → 손목에서 tilt만큼 아래로 꺾인 긴 칼날 (넓적한 면이 카메라 쪽 = z로 얇음)
function machete(s, W, D, tilt) {
  const M = MACHETE, ca = Math.cos(tilt), sa = Math.sin(tilt);
  const gx = W / 2 - .5, gy = 3, zc = Math.floor(D / 2);                    // 쥔 점 (주먹 한가운데)
  const dir = [ca, -sa], nrm = [-sa, -ca];                                   // 칼날 방향 / 날 쪽 (아래)
  const t0 = W / 2 + 1.5, tEnd = t0 + M.len;
  const ex = Math.ceil(tEnd * ca + M.w1) + 3, ey = Math.ceil(tEnd * sa + M.w1) + 4;
  for (let y = Math.floor(gy - ey); y <= gy + 14; y++) for (let x = -8; x <= Math.ceil(gx + ex); x++) {
    const rx = x + .5 - gx, ry = y + .5 - gy, t = rx * dir[0] + ry * dir[1], u = rx * nrm[0] + ry * nrm[1];
    if (t >= -t0 - 2 && t < t0 && Math.abs(u) <= 1.5) {                      // 손잡이 (주먹 뒤로 짧게) + 쇠 고리 끝
      for (let z = zc - 1; z <= zc; z++) if (s.get(x, y, z) < 0) s.set(x, y, z, t < -t0 ? RIV : hash3(x, y, z) < .5 ? 0x3a2a1e : 0x2a1e16);
      continue;
    }
    if (t >= t0 - 1 && t < t0 + 1 && u >= -4 && u <= M.w0 - 1) { for (let z = zc - 2; z <= zc + 1; z++) s.set(x, y, z, metal(x, y, z)); continue; }   // 날밑
    if (t < t0 + 1 || t > tEnd) continue;
    const k = (t - t0) / M.len, w = M.w0 + (M.w1 - M.w0) * k;               // 끝으로 갈수록 넓어짐 (식칼처럼)
    if (u < -2.5 || u > w) continue;
    if (t > tEnd - (u + 2.5) * .8) continue;                                 // 끝: 날 쪽을 비스듬히 자른 네모 끝
    const edge = u > w - 1.8, spine = u < -1.2, ti = Math.floor(t);
    if (edge && (hash3(ti, 3, 9) < .2 || (ti % 10 === 6 && u > w - 3))) continue;   // 이 빠진 날
    for (let z = zc - 1; z <= zc; z++) {
      let c = edge ? pick(x, y, z, BLADE_E, shade(BLADE_E, .92), shade(BLADE_E, 1.05)) : spine ? shade(BLADE_S, hash3(x, y, z) < .3 ? .88 : 1) : pick(x, y, z, BLADE, shade(BLADE, .9), shade(BLADE, 1.06), .22, .1);
      if (!edge && vnoise(t, u, 2.5, 13) > .62) c = vnoise(t, u, 1.3, 14) > .5 ? 0x7a4a2c : 0x684028;   // 녹 얼룩 (덩어리)
      // 피: 끝·날 쪽으로 갈수록 흠뻑, 덩어리 + 흘러내린 줄
      const n = vnoise(t, u, 2.2, 23) + k * .55 + (u / w) * .2 - .55;
      if (n > .5) c = blood(x, y, z, 9); else if (n > .42) c = BL[3];
      s.set(x, y, z, c);
    }
  }
  // 날에서 흘러내리는 핏방울 (날 줄에 매달림, 아래 = 손 기준 아래)
  for (let t = t0 + 14; t < tEnd - 2; t += 3) {
    if (hash3(t, 5, 5) > .5) continue;
    const k = (t - t0) / M.len, w = M.w0 + (M.w1 - M.w0) * k - 1;
    const x = Math.round(gx + dir[0] * t + nrm[0] * w), y = Math.round(gy + dir[1] * t + nrm[1] * w);
    for (let i = 1; i <= 1 + Math.round(hash3(t, 1, 2) * 3); i++) { s.set(x, y - i, zc - 1, i > 2 ? BL[3] : BL[0]); s.set(x, y - i, zc, BL[1]); }
  }
}
function mkArm(front) {
  const tilt = front ? MACHETE.tiltF : MACHETE.tiltB;
  const a0 = armShape(ARM, (rg, x, y, z) => {
    if (rg === 'fist') return hash3(x, y, z) < .25 ? shade(LEA, .95) : metal(x, y, z);          // 쇠 장갑 (가죽 덧댐)
    if (rg === 'wrist' || rg === 'fore') return metal(x, y, z);                                  // 리벳 팔목 보호대
    return skinC(x, y, z);
  }, front);
  const M = MACHETE, reach = M.len + ARM.W / 2 + 4;
  const a = widen(a0, 6, Math.ceil(reach * Math.cos(tilt) + M.w1 * Math.sin(tilt)) + 4, Math.ceil(reach * Math.sin(tilt) + M.w1) + 4, 3);
  const s = a.s, W = ARM.W, D = ARM.D, oz = front ? D - 1 : 0;
  // 팔목 보호대 테두리: 위아래로 한 칸 튀어나온 띠 + 리벳
  for (const y of [7, 11]) for (let z = -1; z <= D; z++) for (let x = -1; x <= W; x++) if ((x === -1 || x === W || z === -1 || z === D) && !((x === -1 || x === W) && (z === -1 || z === D))) s.set(x, y, z, y === 11 ? shade(IRON, 1.08) : shade(IRON, .9));
  for (let x = 2; x < W - 1; x += 4) { stud(s, x, 9, D); stud(s, x, 9, -1); }
  for (let z = 2; z < D - 1; z += 4) { stud(s, W, 9, z); stud(s, -1, 9, z); }
  for (let z = 2; z < D - 1; z += 3) stud(s, W, 5, z);                                            // 주먹 마디 리벳
  // 어깨 갑옷: 어깨 위와 바깥쪽을 덮는 둥근 판 (바깥으로 갈수록 아래로 길게 늘어짐) + 그 아래 바깥쪽 겹판, 리벳
  const AH = ARM.AH, og = front ? 1 : -1, cz = D / 2 + og * 1.5;
  const outer = z => Math.max(-1, Math.min(1, (z + .5 - D / 2) * og / (D / 2 + 3)));        // 1 = 바깥, -1 = 목 쪽
  ell(s, W / 2, AH - 5, cz, W / 2 + 3.4, 5.8, D / 2 + 3.2, metal, (x, y, z) => y >= AH - 5 - Math.round((outer(z) + 1) * 2.2));
  for (let y = AH - 11; y <= AH - 9; y++) ell(s, W / 2, y, cz, W / 2 + 2.6, 1.6, D / 2 + 2.6, (x, yy, z) => yy === AH - 9 ? shade(IRON, 1.08) : metal(x, yy, z), (x, yy, z) => yy === y && outer(z) > .05);
  for (let y = AH - 11; y < AH; y++) for (let z = -6; z <= D + 5; z++) for (let x = -6; x <= W + 5; x++) {
    if (!surf(s, x, y, z) || isSkin(s.get(x, y, z))) continue;
    if (s.get(x, y - 1, z) < 0 && Math.hypot(x + .5 - W / 2, z + .5 - cz) > W / 2) { mul(s, x, y, z, .7); if ((x + z) % 3 === 0 && s.get(x, y + 1, z) >= 0) stud(s, x, y + 1, z); }   // 판 아래 가장자리 그늘 + 리벳 줄
    else if (y >= AH - 4 && hash3(x, y * 3, z) < .06) stud(s, x, y, z);
  }
  // 늘어진 맨살 팔의 꿰맨 흉터 (바깥쪽 면)
  scar(s, 2, 15, 10, 13, oz, 'z'); scar(s, 4, 11, 11, 10, oz, 'z'); scar(s, W - 1, 13, W - 1, 14, 4, 'x');
  for (let y = 9; y <= 16; y++) for (let z = -2; z <= D + 1; z++) for (let x = -2; x <= W + 1; x++) if (isSkin(s.get(x, y, z)) && vnoise(x + z, y, 2, 44) > .8) s.set(x, y, z, blood(x, y, z, 4));
  machete(s, W, D, tilt);
  return a;
}

// =====================================================================================
// 다리: 펑퍼짐한 올리브 바지 + 리벳 박힌 거대한 장화
// =====================================================================================
function mkLeg() {
  const PT = (x, y, z) => grime(x, y, z, pick(x, y, z, PANT, shade(PANT, .88), shade(PANT, 1.07), .24, .12), 0x4a402c, .1, 41);
  const g = legShape(LEG, (rg, x, y, z) => rg === 'pant' ? PT(x, y, z) : rg === 'sole' ? (x % 2 ? 0x2a221c : 0x1e1814) : grime(x, y, z, leather(x, y, z), RUST_O, .1));
  // 바지가 장화 위로 불룩하게 접혀 쌓임
  ell(g, 8, LEG.boot1 + 3, LEG.D / 2, 7.6, 3, LEG.D / 2 + .4, (x, y, z) => (y + Math.round(z / 3)) % 3 === 0 ? shade(PANT, .78) : PT(x, y, z), (x, y) => y > LEG.boot1);
  // 장화: 쇠 앞코, 발목 쇠띠 2줄 + 리벳, 피 얼룩
  for (let y = LEG.sole + 1; y <= LEG.sole + 3; y++) for (let z = 0; z < LEG.D; z++) for (let x = LEG.toe - 4; x <= LEG.toe; x++) recolor(g, x, y, z, metal(x, y, z));
  for (const y of [LEG.boot1 - 1, LEG.boot1 - 4]) for (let z = 0; z < LEG.D; z++) for (let x = 0; x <= LEG.toe; x++) if (surf(g, x, y, z)) g.set(x, y, z, metal(x, y, z));
  for (const y of [LEG.boot1 - 1, LEG.boot1 - 4]) {
    for (let z = 1; z < LEG.D; z += 4) if (g.get(0, y, z) >= 0) stud(g, 0, y, z);
    for (const z of [0, LEG.D - 1]) for (let x = 2; x <= LEG.toe - 2; x += 4) if (g.get(x, y, z) >= 0) stud(g, x, y, z);
  }
  for (let y = 0; y <= LEG.LH; y++) for (let z = 0; z < LEG.D; z++) for (let x = 0; x < LEG.Wx; x++) if (surf(g, x, y, z) && vnoise(x + z, y, 2, 52) > (y <= LEG.boot1 ? .74 : .82)) g.set(x, y, z, blood(x, y, z, 6));
  return g;
}

function butcher(r) {
  const head = helmet(), tg = torso(), armF = mkArm(true), armB = mkArm(false), leg = mkLeg();
  return assemble(r, {
    ...SKEL, head, torso: tg, armF, armB, leg, legO: [8, LEG.D / 2],
    // 대기 자세: 주먹을 배 옆에 두고 앞손 칼은 앞쪽 바닥으로, 뒷손 칼은 비스듬히 위로 (두 자루가 V자로 벌어짐)
    opts: { brawl: { arm: .15, hand: .45, leg: .3 }, armSpread: .16, legSpread: .14 },
  });
}

// 도살자가 구덩이에서 집어 던지는 시체 (boss_butcher.js btHurl → 투사체 'bt_corpse'): 축 늘어진 창백한 몸 + 잘린 단면·피 (원점 = 몸 가운데)
function corpse(r) {
  const g = new VoxGrid(40, 20, 16), SK = [0xbc937c, 0xa8826a, 0x9c8a74];
  const S = (x, y, z) => { const h = hash3(x, y * 3, z * 5); return h < .14 ? blood(x, y, z, 9) : h < .26 ? shade(SK[0], .8) : h < .3 ? 0x6a5a58 : SK[(x + z) % 3 === 0 ? 1 : 0]; };
  ell(g, 19, 9, 8, 9.5, 5.6, 6, S);                                                   // 몸통
  ell(g, 31.5, 10, 8, 4, 3.8, 3.8, S);                                              // 머리 (축 늘어짐)
  for (const z of [5, 11]) { ell(g, 7, 7 + (z & 2), z, 7, 1.8, 1.8, S); ell(g, 1.5, 7 + (z & 2), z, 1.6, 1.6, 1.6, (x, y, zz) => hash3(x, y, zz) < .5 ? 0xe0d4bc : BL[0]); }   // 다리 (한쪽 끝은 잘린 뼈·단면)
  ell(g, 22, 4, 13.5, 6, 1.6, 1.6, S); ell(g, 22, 13, 2.5, 5, 1.6, 1.6, S);         // 축 늘어진 팔
  for (let x = 12; x < 27; x++) for (let z = 4; z < 13; z++) if (vnoise(x, z, 2.5, 77) > .62) for (let y = 12; y < 15; y++) if (g.get(x, y, z) >= 0 && g.get(x, y + 1, z) < 0) g.set(x, y, z, blood(x, y, z, 11));   // 등에 핏자국
  return meshGrid(r, g, H, [20, 9, 8]);
}

export const BUTCHER_BUILDERS = { butcher, bt_corpse: corpse };
