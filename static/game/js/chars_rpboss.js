// [rpboss] 챕터 5 '뮤턴트 로봇 공장' 보스 — 뮤턴트 두목(맨몸) · 거대 로봇 외골격 모델 (chars_hd.js 공용 틀, 복셀 4.5cm)
// 원화: docs/art/robotpark/boss_a.webp(외골격 정면·옆·뒤), mutant_a.webp(파란 근육질 뮤턴트 — 가운데 거구), bg_boss.webp(서커스 천막 격납고)
//  'rp_boss'           : 1차전 맨몸 두목 — 코발트빛 파란 피부, 리벳 박힌 강철 팬티만, 꿰맨 흉터, 두개골 볼트, 짧은 검은 모히칸, 붉은 눈, 강철 작업화
//  'rp_boss_exo'       : 2차전 외골격 — 바랜 빨강·크림 줄무늬 철판 + 리벳 + 놀이공원 전구 테두리, 조종석에 두목 상반신(조종간을 쥠),
//                        앞팔(카메라 쪽) = 거대 집게, 뒷팔 = 6열 회전포, 어깨 경광등 둘, 머리 = 전구 박힌 별 간판, 등 = 주황 통풍구 발전기,
//                        조종석 아래 = 화염 분사구. 부서지는 부위의 단면은 붉은 상처 대신 검은 기름 묻은 쇠 단면 (피 없음)
//  'rp_boss_exo_empty' : 같은 외골격, 조종석이 빈 것 (1차전 동안 무대 가운데 서 있는 반쯤 조립된 로봇 · 쓰러진 잔해)
// AI는 boss_mutant.js, 수치는 config.js RPBOSS. 부위 위치(총구·집게 끝·화염구·조종석)는 아래 RPBOSS_MODEL (모델 m, scale 곱하기 전)
import { VoxGrid, meshGrid, hash3 } from './voxel.js';
import { H, shade, pick, tone, grime, mul, recolor, Sub, ell, rbox, line, faceBase, torsoShape, armShape, legShape, assemble } from './chars_hd.js';

// ---------------------------------------------------------------- 색 (흙빛 팔레트 — 선명한 건 붉은 눈·전구·경광등·통풍구 불빛뿐)
const SKB = 0x6c6a8c;                  // 뮤턴트 피부: [mutflesh] 멍든 청보랏빛 잿빛 살 (졸개 뮤턴트 chars_robotpark.js와 같은 색 — 예전 코발트는 쇠처럼 보여서)
const SCAR = 0x6a3444, THREAD = 0xc8b89a, VEIN = 0x4c2a44;   // [mutflesh] 핏줄 검붉게
const IRON = 0x6a6660, IRON_D = 0x45423e, IRON_L = 0x8e8a82, RUST = 0x7a4a2c, RUST_K = 0x4e3020;
const STUD = 0xa8a69e, STUD_L = 0xc4c0b6;
const RED = 0x94382c, CREAM = 0xc4b494, HAZ = 0xbe9a2c, HAZ_K = 0x1e1c1a;
const BULB = 0xffd27a, BULB_D = 0xc89a48, EYE = 0xff3a28, SIREN = 0xd8301e, VENT = 0xffa040, VENT_D = 0xc8642a;
const OIL = 0x161412, HOSE = 0x7a2a22, HOSE_D = 0x5a1e1a, LEA = 0x4a3a2e;

// [mutflesh] 얼룩진 살 (멍·창백·누런 기 큰 얼룩 + 잔 얼룩)
const skinT = (x, y, z) => {
  const v = (hash3(Math.floor((x + 1) / 3) + 71, Math.floor(y / 3), Math.floor((z + 2) / 3)) + hash3(Math.floor(x / 4) + 7, Math.floor((y + 2) / 4) + 71, Math.floor(z / 4))) / 2;
  const c = v < .25 ? 0x58465f : v > .8 ? 0x8c8292 : v > .74 ? 0x76786a : SKB;
  return pick(x, y, z, c, shade(c, .88), shade(c, 1.08), .22, .12);
};
const metal = (x, y, z) => grime(x, y, z, grime(x, y, z, pick(x, y, z, IRON, shade(IRON, .88), shade(IRON, 1.1), .22, .1), RUST, .12, 3), RUST_K, .05, 17);
const redP = (x, y, z) => grime(x, y, z, pick(x, y, z, RED, shade(RED, .88), shade(RED, 1.08), .22, .1), RUST, .1, 5);
const creamP = (x, y, z) => grime(x, y, z, pick(x, y, z, CREAM, shade(CREAM, .9), shade(CREAM, 1.05), .2, .1), 0x8a7a5e, .12, 7);
const stud = (g, x, y, z) => g.set(x, y, z, hash3(x, y, z) < .5 ? STUD : STUD_L);
const surf = (g, x, y, z) => g.get(x, y, z) >= 0 && (g.get(x + 1, y, z) < 0 || g.get(x - 1, y, z) < 0 || g.get(x, y + 1, z) < 0 || g.get(x, y - 1, z) < 0 || g.get(x, y, z + 1) < 0 || g.get(x, y, z - 1) < 0);
const frontX = (g, y, z, x0 = 40, x1 = -20) => { for (let x = x0; x >= x1; x--) if (g.get(x, y, z) >= 0) return x; return -99; };
// 꿰맨 흉터: 점들을 잇는 검붉은 줄 + 가로 실밥 (겉면만)
function stitch(g, pts, axisZ = false) {
  for (let p = 1; p < pts.length; p++) {
    const [a, b] = [pts[p - 1], pts[p]], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])) || 1;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(a[0] + (b[0] - a[0]) * i / n), y = Math.round(a[1] + (b[1] - a[1]) * i / n), z = Math.round(a[2] + (b[2] - a[2]) * i / n);
      if (g.get(x, y, z) < 0) continue;
      g.set(x, y, z, SCAR);
      if (i % 2 === 0) { if (axisZ) { recolor(g, x, y + 1, z, THREAD); recolor(g, x, y - 1, z, THREAD); } else { recolor(g, x, y + 1, z, THREAD); recolor(g, x, y - 1, z, THREAD); } }
    }
  }
}

// =====================================================================================
// 1) 뮤턴트 두목 (맨몸) — 거구보다 더 큰 체형
// =====================================================================================
const MB = { THn: 18, AU: 12, AL: 14, LU: 12, LL: 11, shZ: 23, hipZ: .42, shUp: 4, headUp: -2 };
const MB_ARM = { W: 15, D: 15, AH: 26, f1: 7, w1: 8, fo1: 13, b1: 19, foreBulge: true, foIn: 0 };
const MB_LEG = { Wx: 19, D: 16, LH: 23, boot1: 9, toe: 18, px0: 2, px1: 14, sole: 2 };
const MB_TOR = { X: 18, TH: 18, D: 32 };

function mutantHead(pilot = false) {
  const g = new VoxGrid(34, 34, 34), s = new Sub(g, 6, 4, 8);
  faceBase(s, { skin: SKB, mouth: 'snarl', brow: 0x161420, thickBrow: true, jaw: true, cranium: 2.4, earring: STUD_L,
    scalp: (x, y, z) => skinT(x, y, z), noseC: shade(SKB, .95) });
  // 붉게 빛나는 눈 (흰자 → 붉은 빛, 가운데 뜨거운 점)
  for (const z0 of [4, 11]) for (let y = 4; y <= 5; y++) for (let z = z0; z <= z0 + 2; z++) s.set(17, y, z, y === 5 && z === z0 + 1 ? 0xffc8a0 : EYE);
  // 툭 튀어나온 아래턱 + 위로 솟은 송곳니 (원화의 주걱턱)
  for (let z = 4; z <= 13; z++) { s.set(18, 0, z, shade(SKB, .9)); s.set(18, 1, z, z % 3 === 0 ? 0xe8e2d2 : shade(SKB, .92)); }
  for (const z of [5, 12]) { s.set(18, 2, z, 0xe8e2d2); s.set(18, 3, z, 0xd8d0be); }
  // 이마뼈가 눈을 덮음
  for (let z = 2; z <= 15; z++) { s.set(18, 7, z, shade(SKB, .9)); s.set(19, 6, z, z <= 7 || z >= 10 ? 0x161420 : shade(SKB, .8)); }
  // 두개골 볼트 (관자놀이 양옆 — 프랑켄슈타인처럼)
  for (const [z, o] of [[2, -1], [15, 1]]) {
    for (let y = 4; y <= 7; y++) for (let x = 9; x <= 12; x++) s.set(x, y, z + o, (x + y) % 3 === 0 ? IRON_D : IRON_L);
    for (let y = 5; y <= 6; y++) for (let x = 10; x <= 11; x++) { s.set(x, y, z + 2 * o, IRON); s.set(x, y, z + 3 * o, STUD_L); }
  }
  // 이마를 가로지르는 꿰맨 흉터 + 정수리 세로 흉터
  stitch(s, [[17, 9, 3], [17, 10, 8], [16, 11, 13]], true);
  stitch(s, [[15, 12, 8], [11, 13, 9], [6, 11, 9]]);
  // 짧은 검은 모히칸 (원화 boss_a 조종사)
  for (let x = 5; x <= 16; x++) for (let z = 7; z <= 10; z++) {
    let top = -1; for (let y = 20; y >= 8; y--) if (s.get(x, y, z) >= 0) { top = y; break; }
    if (top < 0) continue;
    const h = 2 + (x >= 9 && x <= 14 ? 1 : 0) + (hash3(x, z, 3) < .3 ? 1 : 0);
    for (let y = top + 1; y <= top + h; y++) s.set(x, y, z, pick(x, y, z, 0x1c1a1e, 0x2a2630, 0x121014));
  }
  // 뺨 흉터 한 줄
  for (let i = 0; i < 4; i++) recolor(s, 17, 3 - i + 1, 13 - i, SCAR);
  return { g, s, origin: [12.5 + 6, 4, 9 + 8] };
}

function mutantTorso() {
  const { X, TH, D } = MB_TOR, dx = 8, dn = 11, pz = 8;
  const g = new VoxGrid(X + dx + 10, TH + dn + 14, D + 2 * pz), s = new Sub(g, dx, dn, pz), zc = D / 2;
  // 근육 덩어리: 가슴통 + 광배근 + 승모근 (목 없이 머리가 파묻힘)
  ell(s, X / 2, 11, zc, X / 2 + .5, 8.5, zc - .2, skinT, (x, y) => y >= 3 && y <= TH + 1);
  for (const zz of [zc - 10, zc + 10]) ell(s, X / 2 - 1, 12, zz, 7.5, 7, 7, skinT, (x, y) => y >= 4);
  ell(s, X / 2 - 1, TH, zc, 7.5, 5, 13.5, skinT, (x, y) => y >= TH - 4);
  ell(s, X / 2, 3, zc, X / 2 - .5, 5, 11.5, skinT, (x, y) => y >= -2 && y <= 7);
  // 큰 가슴 근육 두 덩어리 + 복근 홈
  for (const zz of [zc - 5.5, zc + 5.5]) ell(s, X - 1.5, TH - 6, zz, 3.2, 4, 5.6, skinT, (x, y) => y >= TH - 11);
  for (let y = 0; y <= TH - 11; y++) for (let z = Math.floor(zc) - 4; z <= Math.ceil(zc) + 3; z++) { const fx = frontX(s, y, z, X + 8, 0); if (fx > -99 && (y % 3 === 0 || z === Math.floor(zc) - 1 || z === Math.floor(zc))) mul(s, fx, y, z, .84); }
  for (const zz of [zc - 5.5, zc + 5.5]) for (let z = Math.floor(zz) - 4; z <= Math.ceil(zz) + 4; z++) { const y = TH - 10, fx = frontX(s, y, z, X + 8, 0); if (fx > -99) mul(s, fx, y, z, .78); }   // 가슴 아래 그늘
  // 강철 팬티: 골반을 감싼 쇠 + 리벳 띠 + 큰 버클 + 앞 V판
  ell(s, X / 2 - .5, -2, zc, X / 2 + 1.5, 6, zc + 1.5, metal, (x, y) => y <= 3 && y >= -9);
  for (let y = 1; y <= 3; y++) for (let z = -3; z <= D + 2; z++) for (let x = -6; x <= X + 6; x++) if (surf(s, x, y, z) && y >= 1) s.set(x, y, z, y === 2 && (x + z) % 4 === 0 ? STUD : y === 3 ? IRON_L : shade(LEA, 1.05));
  const bf = frontX(s, 2, Math.floor(zc), X + 8, 0) + 1;
  for (let y = 0; y <= 4; y++) for (let z = Math.floor(zc) - 3; z <= Math.floor(zc) + 2; z++) { s.set(bf, y, z, (y === 0 || y === 4 || z === Math.floor(zc) - 3 || z === Math.floor(zc) + 2) ? IRON_L : IRON_D); }
  s.set(bf + 1, 2, Math.floor(zc), STUD_L); s.set(bf + 1, 2, Math.floor(zc) - 1, STUD_L);
  for (let y = -1; y >= -8; y--) { const w = Math.max(0, Math.round((y + 8) * .7)); for (let z = Math.floor(zc) - w; z <= Math.ceil(zc) - 1 + w; z++) { const fx = Math.max(frontX(s, y, z, X + 8, 0), X - 3); s.set(fx + 1, y, z, (y + z) % 3 === 0 ? STUD : metal(fx + 1, y, z)); } }
  for (let y = -8; y <= 0; y++) for (let z = -2; z <= D + 1; z++) for (let x = -8; x <= X + 6; x++) if (surf(s, x, y, z) && s.get(x, y, z) !== SKB && (x * 3 + y * 5 + z) % 11 === 0 && hash3(x, y, z) < .6) stud(s, x, y, z);
  // 꿰맨 흉터: 왼어깨 → 오른 옆구리 대각선 (원화) + 배 가로 흉터
  const scarPts = [];
  for (let i = 0; i <= 12; i++) { const y = TH - 2 - i, z = Math.round(4 + i * 1.9), fx = frontX(s, y, z, X + 8, 0); if (fx > -99) scarPts.push([fx, y, z]); }
  if (scarPts.length > 1) stitch(s, scarPts);
  const sc2 = []; for (let i = 0; i <= 7; i++) { const y = 5, z = Math.round(zc - 6 + i * 1.6), fx = frontX(s, y, z, X + 8, 0); if (fx > -99) sc2.push([fx, y, z]); }
  if (sc2.length > 1) stitch(s, sc2);
  // 핏줄 (어깨·가슴 옆, 짙은 보라)
  for (const [y0, z0, dz] of [[TH - 3, 2, 1], [TH - 4, D - 3, -1]]) for (let i = 0; i < 7; i++) { const y = y0 - i, z = z0 + dz * Math.round(i * .6 + Math.sin(i) * .6); for (let x = X + 6; x >= 0; x--) if (s.get(x, y, z) >= 0) { if (hash3(x, y, z) < .8) s.set(x, y, z, VEIN); break; } }
  // 등: 척추를 따라 박힌 볼트 줄 (실험의 흔적)
  for (let y = 4; y <= TH - 2; y += 3) { const z = Math.floor(zc); for (let x = -8; x <= X; x++) if (s.get(x, y, z) >= 0) { s.set(x - 1, y, z, IRON_L); s.set(x - 1, y, z - 1, IRON_D); s.set(x - 2, y, z, STUD_L); break; } }
  return { g, s, origin: [X / 2 + dx, dn, D / 2 + pz], joint: TH - 1 + dn, far: dn };
}

function mutantArm(front) {
  const a0 = armShape(MB_ARM, (rg, x, y, z) => rg === 'wrist' ? (y === MB_ARM.w1 ? IRON_L : metal(x, y, z)) : skinT(x, y, z), front);
  // 둘레 여유 (어깨 근육 부풀림)
  const L = 5, R = 5, Z = 5, g = new VoxGrid(a0.g.w + L + R, a0.g.h, a0.g.d + 2 * Z);
  for (let z = 0; z < a0.g.d; z++) for (let y = 0; y < a0.g.h; y++) for (let x = 0; x < a0.g.w; x++) { const c = a0.g.get(x, y, z); if (c >= 0) g.set(x + L, y, z + Z, c); }
  const a = { g, W: a0.W, D: a0.D, px: a0.px + L, py: a0.py, pz: a0.pz + Z };
  const s = new Sub(g, a.px, a.py, a.pz), W = MB_ARM.W, D = MB_ARM.D, AH = MB_ARM.AH, oz = front ? D - 1 : 0, og = front ? 1 : -1;
  // 터질 듯한 삼각근
  ell(s, W / 2, AH - 4, D / 2 + og * 1, W / 2 + 2.2, 5.5, D / 2 + 2.2, skinT, (x, y, z) => s.get(x, y, z) < 0 && y >= AH - 9);
  // 쇠 손목 띠 리벳
  for (let z = 0; z < D; z += 3) { s.set(W, MB_ARM.w1 - 1, z, STUD); s.set(-1, MB_ARM.w1 - 1, z, STUD); }
  // 이두 흉터 + 핏줄
  stitch(s, [[3, AH - 9, oz + og], [W - 3, AH - 12, oz + og]], true);
  for (let i = 0; i < 8; i++) { const y = MB_ARM.fo1 - i + 6, z = Math.round(D / 2 + Math.sin(i * .9) * 2); recolor(s, W - 1, y, z, VEIN); }
  // 어깨 볼트 (뒷팔엔 쇠 고리)
  if (front) { for (let y = AH - 6; y <= AH - 4; y++) for (let x = W / 2 - 1; x <= W / 2 + 1; x++) s.set(x, y, oz + og * 3, IRON_L); s.set(W / 2, AH - 5, oz + og * 4, STUD_L); }
  else for (let k = 0; k < 24; k++) { const an = k / 24 * Math.PI * 2, x = Math.round(W / 2 + Math.cos(an) * (W / 2 + 1)), z = Math.round(D / 2 + Math.sin(an) * (D / 2 + 1)); s.set(x, AH - 10, z, k % 2 ? IRON_L : IRON_D); }
  // 주먹 마디: 굳은살 (짙게)
  for (let z = 1; z < D - 1; z++) mul(s, W - 1, MB_ARM.f1, z, .85);
  return a;
}

function mutantLeg() {
  const P = MB_LEG;
  const g0 = legShape(P, (rg, x, y, z) => rg === 'pant' ? skinT(x, y, z) : rg === 'sole' ? (x % 2 ? 0x2a2420 : 0x1c1814) : rg === 'boot' ? (y >= P.sole + 1 && x >= P.toe - 5 && y <= P.sole + 3 ? metal(x, y, z) : tone(LEA, .26, .14)(x, y, z)) : tone(LEA)(x, y, z));
  const g = new VoxGrid(g0.w + 2, g0.h, g0.d + 6), s = new Sub(g, 2, 0, 3);
  for (let z = 0; z < g0.d; z++) for (let y = 0; y < g0.h; y++) for (let x = 0; x < g0.w; x++) { const c = g0.get(x, y, z); if (c >= 0) g.set(x + 2, y, z + 3, c); }
  const D = P.D;
  // 굵은 허벅지·종아리
  ell(s, 8.4, 18, D / 2, 9, 7, 8.6, skinT, (x, y) => y >= P.boot1 + 1);
  ell(s, 7.6, 12.2, D / 2, 7, 3, 7.2, skinT, (x, y) => y >= P.boot1 + 1);
  // 작업화: 쇠 띠 두 줄 + 윗단 테 + 버클
  for (const y of [P.sole + 4, P.boot1]) for (let z = -1; z <= D; z++) for (let x = -1; x <= P.Wx; x++) if (s.get(x, y, z) >= 0 && surf(s, x, y, z)) s.set(x, y, z, (x + z) % 3 === 0 ? STUD : IRON_D);
  for (const z of [-1, D]) { s.set(7, P.sole + 4, z, IRON_L); s.set(8, P.sole + 4, z, IRON_L); }
  // 무릎 흉터
  for (let i = 0; i < 6; i++) { const y = 13 + Math.round(i * .4), z = 4 + i, fx = frontX(s, y, z, P.Wx + 4, 0); if (fx > -99) s.set(fx, y, z, i % 2 ? SCAR : THREAD); }
  return g;
}

function rpBoss(r) {
  const head = mutantHead(), torso = mutantTorso(), armF = mutantArm(true), armB = mutantArm(false), leg = mutantLeg();
  return assemble(r, { ...MB, height: 2.45, head, torso, armF, armB, leg, legO: [(MB_LEG.px0 + MB_LEG.px1) / 2 + .5 + 2, MB_LEG.D / 2 + 3],
    opts: { brawl: { arm: .2, hand: .55, leg: .16 }, armSpread: .2, legSpread: .2 } });
}

// =====================================================================================
// 2) 거대 로봇 외골격 (조종석에 두목)
// =====================================================================================
const EX = { THn: 22, AU: 14, AL: 16, LU: 13, LL: 13, shZ: 29, hipZ: .55, shUp: 3, headUp: -3 };
const EX_TOR = { X: 24, TH: 22, D: 40 };
const EX_ARM = { W: 18, D: 18, AH: 30, PY: 16 };      // PY: 팔 아래로 삐져나오는 집게·포신 길이(칸)
const EX_LEG = { Wx: 24, D: 18, LH: 26 };
// 바랜 빨강·크림 세로 줄무늬 철판 (놀이기구 페인트)
const stripe = (x, y, z, k = 5) => (Math.floor((z + 100) / k) % 2 ? redP(x, y, z) : creamP(x, y, z));
// 전구 테두리: 하나 건너 전구(노랑) / 쇠 받침
const bulb = (g, x, y, z, i) => g.set(x, y, z, i % 2 ? BULB : IRON_D);
// 리벳 박은 판 테두리
function rivetEdge(g, x0, y0, z0, x1, y1, z1, step = 3) {
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const edge = (y === y0 || y === y1 || z === z0 || z === z1);
    if (edge && surf(g, x, y, z) && (x + y + z) % step === 0) stud(g, x, y, z);
  }
}

// 조종석에 앉은 두목 상반신 (조종간을 쥠) — 원점 = 조종석 바닥 가운데. g = 몸통 Sub
function pilotBust(s, cx, cy, cz) {
  // 어깨·가슴
  ell(s, cx, cy + 4, cz, 3.2, 3.6, 7.5, skinT, (x, y) => y >= cy);
  for (const dz of [-4.5, 4.5]) ell(s, cx + .5, cy + 5.5, cz + dz, 2.6, 2.6, 3, skinT);
  // 가슴 가죽 멜빵 (원화) + 버클
  for (const dz of [-3, 3]) for (let y = cy; y <= cy + 8; y++) { const z = Math.round(cz + dz), fx = frontX(s, y, z, cx + 8, cx - 4); if (fx > -99) s.set(fx, y, z, y === cy + 4 ? IRON_L : LEA); }
  // 머리 (작은 복셀 머리: 파란 피부·붉은 눈·모히칸·볼트)
  const hx = cx + .5, hy = cy + 9;
  rbox(s, Math.round(hx - 3), hy, Math.round(cz - 3.5), Math.round(hx + 3), hy + 6, Math.round(cz + 3.5), skinT, 1);
  const fx = Math.round(hx + 3) + 1;
  for (let z = Math.round(cz - 3); z <= Math.round(cz + 3); z++) { s.set(fx, hy + 4, z, 0x161420); s.set(fx, hy, z, shade(SKB, .9)); s.set(fx, hy + 1, z, z % 2 ? 0xe8e2d2 : 0x2a1c14); }   // 이마뼈 · 주걱턱 · 이
  for (const dz of [-2, 2]) { s.set(fx, hy + 3, Math.round(cz + dz), EYE); s.set(fx, hy + 3, Math.round(cz + dz) + (dz > 0 ? -1 : 1), EYE); s.set(fx + 1, hy + 2, Math.round(cz), shade(SKB, .95)); }
  for (let x = Math.round(hx - 3); x <= Math.round(hx + 2); x++) for (let z = Math.round(cz) - 1; z <= Math.round(cz); z++) { s.set(x, hy + 7, z, 0x1c1a1e); if (x >= Math.round(hx - 1)) s.set(x, hy + 8, z, 0x2a2630); }   // 모히칸
  for (const z of [Math.round(cz - 4.5), Math.round(cz + 4.5)]) { s.set(Math.round(hx), hy + 3, z, IRON_L); s.set(Math.round(hx), hy + 4, z, IRON_D); }   // 두개골 볼트
  // 팔: 어깨에서 앞으로 → 조종간 (붉은 손잡이 공)
  for (const dz of [-5.5, 5.5]) {
    const z = Math.round(cz + dz);
    for (let i = 0; i <= 5; i++) ell(s, cx + 1 + i * .9, cy + 5 - i * .55, z, 1.7, 1.7, 1.8, skinT);
    const jx = Math.round(cx + 7), jy = Math.round(cy + 1);
    ell(s, jx, jy + 1, z, 1.6, 1.4, 1.6, skinT);                                   // 주먹
    for (let y = jy - 4; y <= jy - 1; y++) s.set(jx, y, z, IRON_D);                 // 조종간 막대
    s.set(jx, jy + 3, z, 0xb02a20); s.set(jx + 1, jy + 3, z, 0xc8382a);              // 붉은 손잡이 공
  }
}

function exoTorso(withPilot) {
  const { X, TH, D } = EX_TOR, dx = 12, dn = 9, pz = 4, up = 10;
  const g = new VoxGrid(X + dx + 6, TH + dn + up, D + 2 * pz), s = new Sub(g, dx, dn, pz), zc = D / 2;
  // 차체: 모서리 깎은 큰 상자 — 빨강·크림 줄무늬, 가운데 철판
  rbox(s, 0, 0, 0, X - 1, TH - 1, D - 1, (x, y, z) => (z <= 4 || z >= D - 5) ? metal(x, y, z) : stripe(x, y, z, 6), 2);
  // 아래 허리(골반) 상자: 노랑·검정 경고 줄무늬
  rbox(s, 3, -7, 7, X - 4, -1, D - 8, (x, y, z) => (y === -1 ? IRON_D : ((x + y + 100) % 6 < 3 ? HAZ : HAZ_K)), 1);
  for (let z = 7; z <= D - 8; z += 4) for (const y of [-6, -2]) stud(s, X - 4, y, z);
  // 조종석: 앞면 위쪽을 파냄 → 안쪽 어두운 벽·의자
  const C = { x0: 12, y0: 8, y1: TH - 3, z0: 10, z1: D - 11 };
  for (let y = C.y0; y <= C.y1; y++) for (let z = C.z0; z <= C.z1; z++) for (let x = C.x0; x < X; x++) s.set(x, y, z, -1);
  for (let y = C.y0; y <= C.y1; y++) for (let z = C.z0; z <= C.z1; z++) s.set(C.x0 - 1, y, z, (y + z) % 5 === 0 ? IRON_D : 0x2a2622);   // 뒷벽
  for (let z = C.z0; z <= C.z1; z++) for (let x = C.x0; x < X; x++) s.set(x, C.y0 - 1, z, x === X - 1 ? IRON_L : IRON_D);           // 바닥
  rbox(s, C.x0, C.y0, Math.round(zc - 6), C.x0 + 3, C.y0 + 9, Math.round(zc + 5), (x, y, z) => tone(LEA, .3, .14)(x, y, z), 1);    // 가죽 의자 등받이
  // 조종석 틀: 두꺼운 쇠틀 + 전구 줄 (원화의 놀이기구 전구)
  let bi = 0;
  for (let y = C.y0 - 1; y <= C.y1 + 1; y++) for (const z of [C.z0 - 1, C.z1 + 1]) { s.set(X - 1, y, z, IRON_L); s.set(X, y, z, (y % 2) ? BULB : IRON_D); }
  for (let z = C.z0 - 1; z <= C.z1 + 1; z++) { s.set(X - 1, C.y1 + 1, z, IRON_L); bulb(s, X, C.y1 + 1, z, bi++); s.set(X, C.y0 - 2, z, (z % 2) ? BULB : IRON_D); }
  // 조종석 아래 계기판 + 주황 통풍 창살 (안쪽이 빛남) + 화염 분사구
  for (let y = 2; y <= C.y0 - 3; y++) for (let z = Math.round(zc - 7); z <= Math.round(zc + 6); z++) s.set(X, y, z, y === 2 || y === C.y0 - 3 ? IRON_L : (z % 2 ? VENT : IRON_D));
  rbox(s, X, 0, Math.round(zc - 3), X + 3, 2, Math.round(zc + 2), (x, y, z) => x === X + 3 && y === 1 && z >= Math.round(zc - 2) && z <= Math.round(zc + 1) ? OIL : metal(x, y, z), 1);   // 분사구 (속이 검은 노즐)
  for (let z = Math.round(zc - 3); z <= Math.round(zc + 2); z++) { s.set(X + 2, 3, z, VENT_D); }
  // 앞면 철판 리벳 + 아래 테두리 전구
  rivetEdge(s, X - 1, 0, 0, X - 1, TH - 1, D - 1, 3);
  for (let z = 2; z <= D - 3; z++) if (z < Math.round(zc - 7) || z > Math.round(zc + 6)) bulb(s, X, 1, z, z);
  // 등: 발전기 상자 + 주황 통풍구 + 굵은 붉은 호스(관 마디)
  rbox(s, -9, 3, 9, -1, TH - 2, D - 10, metal, 1);
  for (let k = 0; k < 3; k++) { const y0 = 6 + k * 4; for (let z = 13; z <= D - 14; z++) { s.set(-10, y0, z, IRON_L); s.set(-10, y0 + 1, z, VENT); s.set(-10, y0 + 2, z, VENT_D); } }
  for (let y = 5; y <= TH - 4; y++) for (let z = D - 13; z <= D - 11; z++) s.set(-10, y, z, (y + z) % 4 < 2 ? HAZ : HAZ_K);
  for (const sg of [-1, 1]) {
    const pts = [[-6, TH - 2, zc + sg * 6], [-3, TH + 3, zc + sg * 11], [2, TH + 2, zc + sg * 16], [5, TH - 2, zc + sg * 18]];
    for (let p = 1; p < pts.length; p++) for (let i = 0; i <= 8; i++) {
      const u = i / 8, x = pts[p - 1][0] + (pts[p][0] - pts[p - 1][0]) * u, y = pts[p - 1][1] + (pts[p][1] - pts[p - 1][1]) * u, z = pts[p - 1][2] + (pts[p][2] - pts[p - 1][2]) * u;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (Math.abs(a) + Math.abs(b) < 2) s.set(Math.round(x + a), Math.round(y), Math.round(z + b), (p * 8 + i) % 2 ? HOSE_D : HOSE);
    }
  }
  // 위: 경광등 둘 (붉은 유리통 + 쇠 뚜껑)
  for (const z0 of [3, D - 7]) {
    for (let y = TH; y <= TH + 1; y++) for (let z = z0; z <= z0 + 3; z++) for (let x = 6; x <= 9; x++) s.set(x, y, z, IRON_D);
    for (let y = TH + 2; y <= TH + 5; y++) for (let z = z0; z <= z0 + 3; z++) for (let x = 6; x <= 9; x++) { const edge = x === 6 || x === 9 || z === z0 || z === z0 + 3; if (!(edge && (x === 6 || x === 9) && (z === z0 || z === z0 + 3))) s.set(x, y, z, edge ? (y % 2 ? SIREN : shade(SIREN, 1.15)) : 0xff8a60); }
    for (let z = z0; z <= z0 + 3; z++) for (let x = 6; x <= 9; x++) s.set(x, TH + 6, z, IRON_L);
  }
  // 몸통 옆 경고판 + 녹 자국 + 리벳 줄
  for (const z of [-1, D]) for (let y = 3; y <= TH - 4; y++) for (let x = 3; x <= X - 4; x++) if (y === 3 || y === TH - 4 || x === 3 || x === X - 4) s.set(x, y, z, (x + y) % 3 === 0 ? STUD : IRON_L);
  for (let k = 0; k < 40; k++) { const x = Math.floor(hash3(k, 1, 9) * X), y = Math.floor(hash3(k, 2, 9) * TH), z = hash3(k, 3, 9) < .5 ? 0 : D - 1; recolor(s, x, y, z, RUST); recolor(s, x, y - 1, z, RUST_K); }
  if (withPilot) pilotBust(s, C.x0 + 2, C.y0, zc - .5);
  else {   // 빈 조종석: 늘어진 안전띠 + 꺼진 조종간
    for (const dz of [-5, 5]) { const z = Math.round(zc + dz); for (let y = C.y0 + 1; y <= C.y0 + 4; y++) s.set(C.x0 + 7, y, z, IRON_D); s.set(C.x0 + 7, C.y0 + 5, z, 0x6a2a24); for (let y = C.y0 + 2; y <= C.y0 + 8; y++) s.set(C.x0 + 4, y, z, LEA); }
  }
  return { g, s, origin: [X / 2 + dx, dn, D / 2 + pz], joint: TH - 1 + dn, far: dn };
}

// 별 간판 (머리 부위): 전구 박힌 큰 별 + 아래 반원 전구 띠 (원화 정면 위)
function exoCrown() {
  const g = new VoxGrid(40, 34, 48), s = new Sub(g, 8, 2, 4), zc = 20;
  // 받침: 쇠 상자 + 반원 띠
  rbox(s, 2, 0, zc - 12, 12, 3, zc + 11, metal, 1);
  for (let k = 0; k <= 30; k++) { const an = Math.PI * k / 30, z = Math.round(zc - .5 + Math.cos(an) * 14), y = Math.round(3 + Math.sin(an) * 7); for (let x = 9; x <= 11; x++) s.set(x, y, z, x === 11 ? (k % 2 ? BULB : IRON_D) : redP(x, y, z)); s.set(10, y + 1, z, CREAM); }
  // 큰 별 (z-y 평면, 두께 3칸) — 빨간 판 + 가장자리 전구
  const R1 = 10, R0 = 4.2, cy = 15;
  const inStar = (y, z) => { const a = Math.atan2(y - cy, z - zc + .5), r = Math.hypot(y - cy, z - zc + .5); const k = ((a + Math.PI / 2) / (2 * Math.PI / 5) % 1 + 1) % 1; const t = Math.abs(k - .5) * 2; const lim = R0 + (R1 - R0) * Math.pow(t, 2.2) ; return r <= lim; };
  for (let y = cy - 12; y <= cy + 12; y++) for (let z = zc - 12; z <= zc + 12; z++) if (inStar(y, z)) {
    const edge = !inStar(y + 1, z) || !inStar(y - 1, z) || !inStar(y, z + 1) || !inStar(y, z - 1);
    for (let x = 8; x <= 11; x++) s.set(x, y, z, x === 11 ? (edge ? ((y + z) % 2 ? BULB : BULB_D) : redP(x, y, z)) : IRON_D);
  }
  for (let y = cy - 2; y <= cy + 2; y++) for (let z = zc - 3; z <= zc + 2; z++) if (Math.hypot(y - cy, z - zc + .5) < 2.6) s.set(12, y, z, CREAM);   // 가운데 크림색 원
  return { g, s, origin: [8 + 7, 2, 4 + zc] };
}

// 외골격 팔: 위팔 = 큰 어깨 갑옷(별 문양) + 유압 피스톤 / 아래팔 = 집게(앞) 또는 회전포(뒤)
function exoArm(front) {
  const { W, D, AH, PY } = EX_ARM, P = 6, ZP = 7;
  const g = new VoxGrid(W + 2 * P, AH + PY + 4, D + 2 * ZP), s = new Sub(g, P, PY, ZP), oz = front ? D - 1 : 0, og = front ? 1 : -1;
  const AL = EX.AL;
  // 어깨 갑옷: 아래팔보다 훨씬 큰 상자 (빨강 + 크림 별)
  rbox(s, -3, AL + 4, -3, W + 2, AH - 2, D + 2, (x, y, z) => (y === AL + 4 ? IRON_D : redP(x, y, z)), 2);
  for (let y = AL + 5; y <= AH - 3; y++) for (let z = -3; z <= D + 2; z++) if ((y + z) % 7 === 0) recolor(s, W + 2, y, z, CREAM);
  // 별 문양 (바깥 면)
  const sz = oz + og * 3, cy = AL + 10, cx = W / 2;
  for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 5; x <= cx + 5; x++) {
    const a = Math.atan2(y - cy, x - cx), r = Math.hypot(y - cy, x - cx), k = ((a + Math.PI / 2) / (2 * Math.PI / 5) % 1 + 1) % 1, t = Math.abs(k - .5) * 2;
    if (r <= 2 + 3.2 * Math.pow(t, 2.2)) s.set(Math.round(x), y, sz + og, creamP(x, y, sz));
  }
  rivetEdge(s, -3, AL + 4, -3, W + 2, AH - 2, D + 2, 3);
  // 어깨 위 전구 줄 + 작은 경광등
  for (let x = -2; x <= W + 1; x++) bulb(s, x, AH - 1, front ? D + 1 : -2, x);
  // 위팔 관절: 굵은 피스톤 (어깨 아래로)
  for (let y = AL; y <= AL + 4; y++) ell(s, W / 2, y, D / 2, 5, 1, 5, (x, yy, z) => (yy + x) % 2 ? IRON_L : IRON);
  // 팔꿈치 원통
  for (let y = AL - 3; y <= AL; y++) for (let z = 2; z <= D - 3; z++) for (let x = 2; x <= W - 3; x++) if (Math.hypot(x - W / 2 + .5, y - AL + 1.5) < 4.5) s.set(x, y, z, (z === 2 || z === D - 3) ? IRON_L : IRON_D);
  if (front) {
    // 아래팔: 네모난 쇠 팔뚝(크림 줄) + 노랑 경고 띠
    rbox(s, 2, 2, 2, W - 3, AL - 3, D - 3, (x, y, z) => (y >= AL - 8 && y <= AL - 6) ? ((x + y + z) % 4 < 2 ? HAZ : HAZ_K) : stripe(x, y, z, 4), 1);
    rivetEdge(s, 2, 2, 2, W - 3, AL - 3, D - 3, 3);
    // 집게: 손목 원판 + 큰 집게 두 개(앞 = +x, 뒤 = -x), 안쪽 톱니 (아래 = -y)
    for (let y = -1; y <= 1; y++) ell(s, W / 2, y, D / 2, 6.5, 1, 6.5, (x, yy, z) => yy === 0 ? IRON_L : IRON_D);
    for (const side of [1, -1]) {
      for (let i = 0; i <= PY; i++) {
        const y = -2 - i, u = i / PY;
        const bend = Math.sin(u * Math.PI * .9) * 3.6 - u * u * 3.5;   // 바깥으로 벌어졌다가 끝이 안으로 굽음
        const xc = W / 2 + side * (3 + bend), th = Math.max(1, Math.round(3.2 - u * 2.2));
        for (let z = 3; z <= D - 4; z++) for (let t = 0; t < th; t++) {
          const x = Math.round(xc + side * t);
          const inner = t === 0;
          s.set(x, y, z, inner && (i + z) % 3 === 0 ? IRON_L : (z === 3 || z === D - 4) ? IRON_D : (u < .5 ? creamP(x, y, z) : metal(x, y, z)));
          if (inner && i % 3 === 1 && i < PY - 1) s.set(x - side, y, z, IRON_L);   // 안쪽 톱니
        }
      }
    }
  } else {
    // 아래팔: 회전포 — 둥근 탄창 몸통(경고 줄무늬) + 6열 포신
    for (let y = 2; y <= AL - 3; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const r = Math.hypot(x - W / 2 + .5, z - D / 2 + .5);
      if (r <= 8.2) s.set(x, y, z, r > 7.2 ? ((y >= 5 && y <= 9) ? ((Math.floor(Math.atan2(z - D / 2, x - W / 2) * 3) + y) % 2 ? HAZ : HAZ_K) : redP(x, y, z)) : IRON_D);
    }
    for (const y of [2, AL - 3]) for (let k = 0; k < 36; k++) { const an = k / 36 * Math.PI * 2, x = Math.round(W / 2 - .5 + Math.cos(an) * 8), z = Math.round(D / 2 - .5 + Math.sin(an) * 8); if (k % 3 === 0) stud(s, x, y, z); }
    // 포신 받침 원판 + 포신 6개 (아래로) + 끝 고리
    for (let y = -1; y <= 1; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (Math.hypot(x - W / 2 + .5, z - D / 2 + .5) <= 6.5) s.set(x, y, z, y === 0 ? IRON_L : IRON);
    for (let b = 0; b < 6; b++) {
      const an = b / 6 * Math.PI * 2, bx = W / 2 - .5 + Math.cos(an) * 3.6, bz = D / 2 - .5 + Math.sin(an) * 3.6;
      for (let y = -PY; y <= -2; y++) for (let z = Math.floor(bz - 1); z <= Math.ceil(bz + 1); z++) for (let x = Math.floor(bx - 1); x <= Math.ceil(bx + 1); x++) {
        const r = Math.hypot(x - bx, z - bz);
        if (r <= 1.45) s.set(x, y, z, y === -PY ? (r < .8 ? OIL : IRON_L) : (r < .7 && y < -PY + 2 ? OIL : (y + b) % 5 === 0 ? IRON_L : IRON_D));
      }
    }
    for (const y of [-6, -PY + 2]) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const r = Math.hypot(x - W / 2 + .5, z - D / 2 + .5); if (r <= 5.6 && r >= 4.6) s.set(x, y, z, IRON_L); }
    // 탄띠: 몸통 쪽으로 늘어진 놋쇠 탄
    for (let i = 0; i < 12; i++) { const y = AL - 5 - Math.round(Math.sin(i / 11 * Math.PI) * -3) - i, x = 1 - Math.round(i * .3); for (let z = D / 2 - 2; z <= D / 2 + 1; z++) s.set(x, y, z, i % 2 ? 0xb89a48 : 0x8a7034); }
  }
  return { g, W, D, px: P, py: PY, pz: ZP };
}

// 외골격 다리: 넓은 쇠발(무한궤도 같은 밑창) + 피스톤 정강이 + 전구 띠 + 굵은 허벅지 갑옷
function exoLeg() {
  const { Wx, D, LH } = EX_LEG, LL = EX.LL;
  const g = new VoxGrid(Wx + 4, LH, D + 6), s = new Sub(g, 2, 0, 3);
  // 발: 앞뒤로 긴 쇠발 + 홈 파인 밑창
  rbox(s, -1, 0, -1, Wx - 1, 1, D, (x, y, z) => y === 0 ? (x % 2 ? 0x2a2622 : 0x1c1a18) : IRON_D, 1);
  rbox(s, 0, 2, 0, Wx - 3, 5, D - 1, (x, y, z) => (y === 5 ? IRON_L : (x >= Wx - 8 ? ((x + y + 100) % 6 < 3 ? HAZ : HAZ_K) : metal(x, y, z))), 2);
  for (let z = 1; z < D - 1; z += 3) { stud(s, Wx - 3, 4, z); stud(s, 0, 4, z); }
  // 정강이: 가운데 피스톤 + 앞 갑옷판(빨강) + 전구 띠
  const cx = 8;
  for (let y = 6; y < LL; y++) ell(s, cx, y, D / 2, 4.5, 1, 4.5, (x, yy, z) => (yy % 3 ? IRON : IRON_L));
  rbox(s, cx + 1, 6, 2, cx + 6, LL - 1, D - 3, (x, y, z) => stripe(x, y, z, 4), 1);
  for (let z = 1; z <= D - 2; z++) bulb(s, cx + 7, LL - 3, z, z);
  for (let y = 6; y < LL; y++) for (const z of [0, D - 1]) if (y % 2 === 0) s.set(cx - 2, y, z, IRON_L);   // 옆 유압관
  // 무릎 원통
  for (let y = LL - 2; y <= LL + 2; y++) for (let z = 1; z <= D - 2; z++) for (let x = cx - 5; x <= cx + 5; x++) if (Math.hypot(x - cx, y - LL) < 4.2) s.set(x, y, z, (z === 1 || z === D - 2) ? IRON_L : IRON_D);
  // 허벅지 갑옷: 굵은 상자 + 크림 줄 + 리벳
  rbox(s, cx - 6, LL + 2, -1, cx + 6, LH - 2, D, (x, y, z) => (y === LL + 2 ? IRON_D : stripe(x, y, z, 5)), 2);
  rivetEdge(s, cx - 6, LL + 2, -1, cx + 6, LH - 2, D, 3);
  for (let z = 0; z < D; z++) bulb(s, cx + 7, LL + 3, z, z + 1);
  for (let y = LH - 2; y < LH; y++) ell(s, cx, y, D / 2, 5.5, 1, 6, (x, yy, z) => IRON);
  return { g, legO: [cx + 2 + .5, D / 2 + 3] };
}

// 부서진 부위의 단면: 붉은 상처 대신 검은 기름 묻은 쇠 (작은 판)
function oilStump(r) {
  const g = new VoxGrid(9, 2, 9);
  for (let z = 0; z < 9; z++) for (let x = 0; x < 9; x++) if (Math.hypot(x - 4, z - 4) <= 4.2) { g.set(x, 0, z, hash3(x, z, 1) < .5 ? OIL : IRON_D); if (hash3(x, z, 2) < .3) g.set(x, 1, z, hash3(x, z, 3) < .5 ? IRON_L : 0x2a2622); }
  return meshGrid(r, g, H, [4.5, 1, 4.5]).mesh;
}

function exo(r, withPilot) {
  const head = exoCrown(), torso = exoTorso(withPilot), armF = exoArm(true), armB = exoArm(false), L = exoLeg();
  const m = assemble(r, { ...EX, height: 3.05, head, torso, armF, armB, leg: L.g, legO: L.legO,
    opts: { brawl: { arm: .12, hand: .35, leg: .12 }, armSpread: .1, legSpread: .14, exo: true } });
  // 피 없는 기계: 잘린 면·단면도 쇠 (severPart를 쓰지 않지만, 만약을 위해 붉은 상처 메시를 모두 원래 메시로)
  const st = oilStump(r);
  for (const k in m.parts) { const p = m.parts[k]; p.stump = st; p.cut = { mesh: p.mesh, voxels: p.voxels }; if (p.cutTB) p.cutTB = p.cut; if (p.cutB) p.cutB = p.cut; }
  return m;
}

// ---------------------------------------------------------------- 부위 위치 (모델 m — scale을 곱해 씀, 부위 행렬 기준)
// muzzle: 회전포 총구 (handB 부위 원점에서) · claw: 집게 끝 (handF) · nozzle: 화염 분사구 (torso) · cockpit: 조종석 두목 가슴 (torso)
export const RPBOSS_MODEL = {
  muzzle: [0, -(EX.AL + EX_ARM.PY) * H, 0],
  claw: [0, -(EX.AL + EX_ARM.PY * .8) * H, 0],
  nozzle: [(EX_TOR.X / 2 + 3.5) * H, (2 - 0) * H, 0],
  cockpit: [4 * H, 13 * H, 0],
  crownY: (EX.LU + EX.LL + EX.THn + EX.headUp) * H,
};

export const RPBOSS_BUILDERS = {
  rp_boss: rpBoss,
  rp_boss_exo: r => exo(r, true),
  rp_boss_exo_empty: r => exo(r, false),
};
