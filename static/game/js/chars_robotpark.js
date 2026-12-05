// [rpfoes] 뮤턴트 로봇 공장(놀이공원 개조, 챕터 5 예정) 적 모델 — 고밀도 복셀(4.5cm, chars_hd.js 틀)
// 기준 원화: docs/art/robotpark/ (결정 README.md) — 뮤턴트 mutant_a·mutant_b.webp, 로봇 B안 robots_b.webp
//  뮤턴트 ([mutflesh] 살아 있는 살덩이: 멍든 청보랏빛 얼룩 살 · 종양·혹 · 처진 뱃살·등 혹 · 가죽 팬티(녹슨 리벳) · 꿰맨 흉터 · 볼트 하나 · 맨발 또는 낡은 작업화, 짜리몽땅 큰 머리·큰 주먹)
//    'mt_brawler' 주먹꾼 · 'mt_welder' 용접공(이마 고글·등 가스통·손 토치) · 'mt_brute' 거구(종양으로 부푼 살덩이 팔, 큰 체형)
//    'mt_skinny' 실험 흉터 마른 놈(갈비뼈·등에 붉은 액체 관) · 'mt_wrench' 큰 파이프 렌치 · 'mt_remote' 안테나 조종기(고글) · 'mt_riveter' 리벳총(호스)
//    손에 든 연장은 손(handF) 격자에 같이 굽힘 → 팔이 잘리면 연장도 같이 날아감. 부위 이름은 다른 적과 같음 → 판정·절단·핏자국 그대로
//  로봇 (바랜 군용 올리브·쇳빛 + 놀이기구 부품, 붉은 눈·리벳·유압·전선) — 자체 뼈대(rig): 부위 이름은 같고, 잘린 면은 피 대신 검은 기름·구리 전선 색
//    'rb_skull' 해골 인간형(앞팔 회전 기관총·뒷팔 원형 톱날) · 'rb_drill' 범퍼카 몸통 드릴 전차(다리 = 무한궤도, 팔 = 드릴)
//    'rb_drone' 회전목마 지붕 집게 드론(머리 = 지붕, 팔 = 추진기, 다리 = 집게 팔) · 'rb_horse' 회전목마 말머리 화염방사 거구(등 연료통 = 약점)
//  RB_POINTS: AI가 쓰는 부위 안 지점(총구·노즐·연료통·눈) — 복셀 좌표 → m (robotpark_foes.js)
import { VoxGrid, meshGrid, hash3 } from './voxel.js';
import { mat4 } from './math.js';   // [scorpanim] 꼬리 행렬
import { H, shade, pick, tone, grime, mul, recolor, Sub, ell, rbox, faceBase, torsoShape, armShape, legShape, assemble } from './chars_hd.js';

// ---------------------------------------------------------------- 색
// [mutflesh] 뮤턴트 = 살아 있는 살덩이로 보이게 (사용자 2026-12-04 "뮤턴트들이 로봇처럼 보여"): 고른 코발트 → 멍든 청보랏빛 잿빛 살 + 얼룩(멍·창백·누런 기)
const SKIN = 0x7c6e8e, BRUISE = 0x5c4660, PALLID = 0x9c8a98, JAUND = 0x86826e, SORE = 0x7a4650;   // 뮤턴트 피부: 기본 · 멍 · 창백 · 누런 기 · 짓무른 자리
const TUMOR = 0x8a6676, TUMOR_D = 0x6e4c5c;                                                // 종양·혹 (분홍빛 도는 살)
const VEIN = 0x583a56, STITCH = 0x56303e, STAPLE = 0x8e8068;                                // 검붉은 핏줄, 꿰맨 흉터 살, 누런 실밥 (쇠 스테이플 → 실)
const HAIR = 0x2a2220, NAIL = 0x9a8c6c, GUM = 0x3a1418, TOOTH = 0xc4b48a, TOOTH_D = 0x9c8c66;   // 털 · 누런 발톱 · 입속 · 누런 이
const BRIEF = 0x4e3a2c, BRIEF_D = 0x36281e, RIVET = 0x8a6a4a, RAG = 0x6c604a;              // 팬티: 때 탄 가죽 + 녹슨 리벳, 앞에 늘어진 걸레 천
const BOOT = 0x5a4434, BOOT_D = 0x3e2e22, SOLE = 0x221c18;                                  // 낡은 가죽 작업화 (쇠 앞코 없음)
const STEEL = 0x8a8e92, STEEL_D = 0x5c6064, STEEL_L = 0xc0c4c4;
const RUST = 0x7a4a2c, RUST_D = 0x553220;
const LEA = 0x5a3e2a;                                                                      // 고글 가죽끈
const OLIVE = 0x5e6238, IRON = 0x5a5652, BONE = 0x8e8a80;                                  // 로봇: 바랜 올리브 · 쇳빛 · 해골 금속
const HAZ = 0xb09640, HAZ_K = 0x26241f;                                                    // 경고 줄무늬 (채도 낮춘 노랑 + 검정)
const EYE = 0xff2a18, EYE_L = 0xff9070, EYE_D = 0x8a1208;                                   // 붉은 눈 (선명 — 피·눈·불꽃·경광등만)
const AMBER = 0xf0b040;                                                                    // 경광등·전조등
const CABLE = 0x7a3a2e, CABLE_D = 0x4a2420;                                                 // 붉은 전선 (탁하게)
const PISTON = 0xb08e34, CHROME = 0xaaa69c;                                                 // 노란 유압 피스톤 · 크롬 막대
const CARN_R = 0x8e3a30, CARN_C = 0xd4c8ac, GOLD = 0xa88a48;                                // 바랜 놀이기구 빨강 · 크림 · 금박
const BULBS = [0x9a6a5a, 0x7a8a6a, 0x6a7a9a, 0xa89a5a, AMBER, 0xe8d8a0];                   // 놀이기구 전구 (대부분 꺼져 바램, 몇 개만 켜짐)
const OIL = [0x16130f, 0x221d18, 0x2e2822, 0x3a3229, 0xb06a3a, 0x16130f];                  // 로봇 잘린 면: 검은 기름 + 구리 전선
const WOUND = [0xc81e24, 0x9e1219, 0xe0382c, 0xb3161d];

// [mutflesh] 얼룩진 살: 큰 얼룩(멍·창백·누런 기, 3~4칸 덩어리) + 잔 얼룩 + 드문 짓무른 자리 — 고른 색 면이 쇠처럼 보이지 않게
const flesh = (seed = 0) => (x, y, z) => {
  const v = (hash3(Math.floor((x + 1) / 3) + seed, Math.floor(y / 3), Math.floor((z + 2) / 3)) + hash3(Math.floor(x / 4) + 7, Math.floor((y + 2) / 4) + seed, Math.floor(z / 4))) / 2;
  const c = v < .25 ? BRUISE : v > .8 ? PALLID : v > .74 ? JAUND : SKIN;
  return hash3(x * 7 + seed, y * 3, z * 5) < .005 ? SORE : pick(x, y, z, c, shade(c, .94), shade(c, 1.05), .24, .12);   // 잔 얼룩은 약하게 (쇠처럼 자글자글하지 않게)
};
// 종양·혹: 분홍빛 살 + 검붉은 실핏줄
const tumor = seed => (x, y, z) => { const h = hash3(x + seed, y * 3, z * 5); return h < .07 ? VEIN : h < .3 ? TUMOR_D : pick(x, y, z, TUMOR, shade(TUMOR, .9), shade(TUMOR, 1.1)); };
// faceBase가 칠한 고른 피부(SKIN의 명암 단계)를 얼룩진 살로 바꿈 — 눈·입 등 다른 색은 그대로
const SKIN_K = [1, .9, .92, .828, .84, .85, .8, 1.05, 1.1, .7].map(k => [shade(SKIN, k), k]);
function fleshify(g, x0, y0, z0, x1, y1, z1, seed) {
  const f = flesh(seed);
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = g.get(x, y, z); if (c < 0) continue; const m = SKIN_K.find(e => e[0] === c); if (m) g.set(x, y, z, shade(f(x, y, z), m[1])); }
}
const metal = (c, rs = .1, seed = 0) => (x, y, z) => grime(x, y, z, grime(x, y, z, pick(x, y, z, c, shade(c, .86), shade(c, 1.12), .24, .12), hash3(x, z, y) < .5 ? RUST : RUST_D, rs, 7 + seed), 0x2a2620, .03, 31 + seed);
const olive = metal(OLIVE, .08, 1), iron = metal(IRON, .1, 2), bone = metal(BONE, .06, 3), carn = metal(CARN_R, .07, 4), cream = metal(CARN_C, .06, 5);
const haz = (a, b) => (((a + b) >> 1) & 1) ? HAZ : HAZ_K;
const surf = (g, x, y, z) => g.get(x, y, z) >= 0 && (g.get(x + 1, y, z) < 0 || g.get(x - 1, y, z) < 0 || g.get(x, y + 1, z) < 0 || g.get(x, y - 1, z) < 0 || g.get(x, y, z + 1) < 0 || g.get(x, y, z - 1) < 0);
const frontX = (g, y, z, x0 = 40, x1 = -20) => { for (let x = x0; x >= x1; x--) if (g.get(x, y, z) >= 0) return x; return -99; };
const box = (g, x0, y0, z0, x1, y1, z1, f, cut = 0) => rbox(g, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), typeof f === 'function' ? f : () => f, cut);
// 세로 원기둥 (가운데 cx, cz · 반지름 r · y0..y1)
function cylY(g, cx, cz, r, y0, y1, f) { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) { const d = Math.hypot(x - cx, z - cz); if (d <= r + .2) g.set(x, y, z, f(x, y, z, d)); } }
// x축 원판 (옆에서 보이는 바퀴·톱날 — 가운데 cy, cz는 x-y 평면 기준)
function discZ(g, cx, cy, z0, z1, r, f) { for (let z = z0; z <= z1; z++) for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r + .3) g.set(x, y, z, f(x, y, z, d)); } }
// 꿰맨 자국: 점들을 잇는 검은 실 + 가로지르는 쇠 스테이플 (겉면 복셀만 다시 칠함)
function stitches(g, pts, nx = 1, nz = 0) {
  let n = 0;
  for (let p = 1; p < pts.length; p++) {
    const [x0, y0, z0] = pts[p - 1], [x1, y1, z1] = pts[p], m = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)) || 1;
    for (let i = 0; i < m; i++, n++) {
      const x = Math.round(x0 + (x1 - x0) * i / m), y = Math.round(y0 + (y1 - y0) * i / m), z = Math.round(z0 + (z1 - z0) * i / m);
      recolor(g, x, y, z, STITCH);
      if (n % 2 === 0) { recolor(g, x, y + 1, z, STAPLE); recolor(g, x, y - 1, z, STAPLE); if (nz) { recolor(g, x, y, z + 1, STAPLE); recolor(g, x, y, z - 1, STAPLE); } }
    }
  }
}
// 격자를 사방으로 넓힘 (팔에 연장 자리) — L 뒤·R 앞·B 아래·Z 양옆
function grow(a, L, R, B, Z) {
  const g = new VoxGrid(a.g.w + L + R, a.g.h + B, a.g.d + 2 * Z);
  for (let z = 0; z < a.g.d; z++) for (let y = 0; y < a.g.h; y++) for (let x = 0; x < a.g.w; x++) { const c = a.g.get(x, y, z); if (c >= 0) g.set(x + L, y + B, z + Z, c); }
  const px = a.px + L, py = (a.py ?? 0) + B, pz = a.pz + Z;
  return { g, s: new Sub(g, px, py, pz), W: a.W, D: a.D, px, py, pz };
}
function headGrid(w = 30, h = 34, d = 30, dx = 5, dz = 6) { const g = new VoxGrid(w, h, d), s = new Sub(g, dx, 0, dz); return { g, s, origin: [12.5 + dx, 0, 9 + dz] }; }
function torsoGrid(P, dx = 8, up = 20, pz = 6, down = 3, front = 7) {
  const X = P.X ?? 10, TH = P.TH ?? 9, D = P.D ?? 18;
  const g = new VoxGrid(X + dx + front, TH + up + down, D + 2 * pz), s = new Sub(g, dx, down, pz);
  return { g, s, origin: [X / 2 + dx, down, D / 2 + pz], joint: TH - 1 + down, far: down };
}

// =====================================================================================
// 뮤턴트 (공용 틀, [mutflesh] height = 예전 머리 꼭대기 높이로 고정 — 혹·털로 판정 키가 바뀌지 않게) — V: { build: 'n' | 'big' | 'lean', head(s), torso(t, T), toolF(a, A) (앞손 연장), opts }
// =====================================================================================
const MB = {
  n:    { height: 1.75, SK: { THn: 9, AU: 7, AL: 9, LU: 8, LL: 10, shZ: 13, hipZ: .23, shUp: 3 }, T: { X: 11, TH: 9, D: 21, chestY: [5, 7], trap: 3, neck: [7, 14] },
          A: { W: 10, D: 10, AH: 16, f1: 5, w1: 6, fo1: 9, b1: 12, foreBulge: true }, L: { Wx: 14, D: 10, LH: 18, boot1: 7, toe: 13, px0: 1, px1: 10, sole: 2 } },
  big:  { height: 2.2, SK: { THn: 12, AU: 9, AL: 11, LU: 10, LL: 11, shZ: 16.5, hipZ: .3, shUp: 3 }, T: { X: 14, TH: 12, D: 27, chestY: [7, 10], trap: 4, neck: [9, 18], inset: y => y <= 1 ? 3 : y <= 4 ? 1 : 0 },
          A: { W: 13, D: 13, AH: 20, f1: 6, w1: 8, fo1: 11, b1: 15, foreBulge: true }, L: { Wx: 16, D: 12, LH: 21, boot1: 8, toe: 15, px0: 1, px1: 12, sole: 2 } },
  lean: { height: 1.8, SK: { THn: 9, AU: 7, AL: 9, LU: 9, LL: 10, shZ: 10, hipZ: .17, shUp: 2 }, T: { X: 8, TH: 9, D: 15, chestY: [5, 6], trap: 1 },
          A: { W: 7, D: 7, AH: 16, f1: 3, w1: 5, fo1: 8, b1: 11 }, L: { Wx: 11, D: 7, LH: 19, boot1: 6, toe: 10, px0: 1, px1: 7, sole: 2 } },
};
// [mutflesh] 머리: 울퉁불퉁한 대머리(옆머리에 혹·성긴 털) + 짝짝이 눈(가까운 눈이 툭 튀어나오고 핏발) + 송곳니 삐져나온 벌린 입 + 이마 꿰맨 흉터 + 볼트 하나
function mutantHead(V) {
  const hd = headGrid(), s = hd.s, fl = flesh(3);
  const browC = shade(SKIN, .62);
  faceBase(s, { skin: SKIN, mouth: 'grit', brow: browC, thickBrow: true, cranium: 3.1, scalp: fl, jaw: V.lean ? false : true, ears: true, bigNose: true, eyes: false });
  fleshify(s, 0, -2, 0, 20, 14, 18, 3);                                                     // faceBase가 칠한 고른 피부 → 얼룩진 살
  // 정수리 혹 (카메라 쪽 옆머리 위 큰 혹 + 뒤통수 작은 혹) — 네모난 머리 윤곽을 깸
  ell(s, 10.5, 10.4, 12.6, 2.6, 2.4, 2.3, tumor(5)); ell(s, 8, 8.6, 5, 1.8, 1.8, 1.6, tumor(6));
  for (let y = 9; y <= 13; y++) for (let z = 2; z <= 16; z++) for (let x = 6; x <= 18; x++) {   // 성긴 털 (정수리 겉면에 듬성듬성)
    if (!surf(s, x, y, z) || s.get(x, y + 1, z) >= 0 || x >= 17) continue;
    const h = hash3(x * 5, y * 3, z * 7);
    if (h < .07) s.set(x, y, z, HAIR); else if (h < .1 && y < 12) s.set(x, y + 1, z, HAIR);   // 몇 가닥은 한 칸 삐침
  }
  // 눈: 카메라 쪽(z 11~13)은 크게 툭 튀어나온 핏발 선 눈, 반대쪽은 처진 작은 눈
  for (let y = 3; y <= 6; y++) for (let z = 10; z <= 14; z++) if (y === 3 || y === 6 || z === 10 || z === 14) recolor(s, 17, y, z, shade(SKIN, .74));   // 눈 둘레 그늘 (테두리만)
  s.fill(18, 4, 11, 18, 5, 13, 0xb8a888); s.fill(17, 4, 11, 17, 5, 13, 0xb8a888);           // 툭 튀어나온 누런 흰자 (가까운 눈이 큼)
  s.set(18, 5, 13, 0x8a3a34); s.set(18, 4, 11, 0x8a3a34);                                   // 핏발
  s.set(18, 4, 12, 0x16100c); s.set(18, 5, 12, 0x2a1810);                                   // 동공 (한쪽으로 쏠림)
  s.set(17, 4, 5, 0xa89878); s.set(17, 4, 6, 0x16100c); s.fill(17, 5, 4, 17, 5, 6, shade(SKIN, .66));   // 먼 쪽 처진 작은 눈 (윗눈꺼풀이 덮음)
  for (let z = 3; z <= 15; z++) { const c = shade(SKIN, z === 8 || z === 9 ? .8 : .68); s.set(18, 7, z, c); if (z >= 10 && z <= 14) s.set(18, 6, z, shade(SKIN, .78)); }   // 툭 튀어나온 눈두덩 (가까운 쪽이 더 부음)
  // 입: 비뚤게 벌린 입(검붉은 입속) + 빠진 데 많은 누런 윗니 + 아래턱에서 솟은 송곳니 둘 + 검보랏빛 입술
  const wide = V.mouth === 'frown' ? 0 : 1;
  for (let z = 5; z <= 12; z++) {
    s.set(17, 3, z, shade(SKIN, .6));                                                       // 윗입술
    s.set(17, 2, z, hash3(z, 2, 9) < .45 ? GUM : (z % 2 ? TOOTH : TOOTH_D));
    s.set(17, 1, z, wide && z >= 6 ? GUM : shade(SKIN, .6));
    s.set(17, 0, z, shade(SKIN, .72));                                                      // 아랫입술
  }
  for (const z of [5, 12]) { s.set(18, 1, z, TOOTH_D); s.set(18, 2, z, TOOTH); }            // 송곳니 (아래턱에서 위로)
  for (let z = 5; z <= 12; z++) s.set(18, 0, z, shade(SKIN, .86));                          // 툭 나온 아래턱 (주걱턱)
  // 이마 꿰맨 흉터 (실밥) + 카메라 쪽 관자놀이 볼트 하나 (수술 자국 — 쇠는 이것만)
  stitches(s, [[17, 9, 3], [18, 9, 7], [17, 10, 11], [16, 11, 15]], 1, 0);
  box(s, 11, 6, 15, 12, 7, 16, (x, y, z) => pick(x, y, z, STEEL_D, STEEL, RUST)); box(s, 10, 5, 17, 13, 8, 17, (x, y) => (x + y) % 2 ? RUST : STEEL_D);
  s.set(12, 4, 15, SORE); s.set(11, 8, 15, SORE);                                          // 볼트 둘레 짓무름
  recolor(s, 11, 5, 2, SORE); recolor(s, 12, 5, 2, SORE); s.set(12, 3, 2, -1);             // 먼 쪽 귀 찢김
  if (V.lean) { for (let y = 1; y <= 3; y++) for (const z of [3, 14]) recolor(s, 13, y, z, shade(SKIN, .6)); }   // 움푹한 볼
  return hd;
}
// 핏줄: 겉면을 따라 구불구불 내려가는 검붉은 줄 (가끔 한 칸 불룩)
function veins(g, x0, x1, y0, y1, z0, z1, n, seed) {
  for (let k = 0; k < n; k++) {
    let z = z0 + Math.floor(hash3(k, seed, 3) * (z1 - z0 + 1)), dz = hash3(k, seed, 9) < .5 ? -1 : 1;
    for (let y = y1; y >= y0; y--) {
      if (hash3(k, y, seed) < .35) z += dz; if (z < z0 || z > z1) dz = -dz;
      const fx = frontX(g, y, z, x1, x0); if (fx > -99) { g.set(fx, y, z, VEIN); if (hash3(k, y, seed + 5) < .18 && fx + 1 <= x1 && g.get(fx + 1, y, z) < 0) g.set(fx + 1, y, z, shade(VEIN, 1.2)); }
    }
  }
}
// 털 (겉면에 듬성듬성 — 가슴·팔뚝·정강이)
// [mutflesh] 층마다 가로 단면(x-z)의 모서리를 둥글게 깎음 — 상자 같은 몸통·팔다리를 살덩이처럼 (p 작을수록 둥긂)
function roundLayers(g, y0, y1, x0, x1, z0, z1, p = 2.6) {
  for (let y = y0; y <= y1; y++) {
    let ax = 1e9, bx = -1e9, az = 1e9, bz = -1e9;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (g.get(x, y, z) >= 0) { ax = Math.min(ax, x); bx = Math.max(bx, x); az = Math.min(az, z); bz = Math.max(bz, z); }
    if (bx - ax < 3 || bz - az < 3) continue;
    const cx = (ax + bx) / 2, cz = (az + bz) / 2, rx = (bx - ax) / 2 + .5, rz = (bz - az) / 2 + .5;
    for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) if (Math.abs((x - cx) / rx) ** p + Math.abs((z - cz) / rz) ** p > 1.04) g.set(x, y, z, -1);
  }
}
function hairy(g, x0, x1, y0, y1, z0, z1, p, seed) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const fx = frontX(g, y, z, x1, x0); if (fx > -99 && hash3(fx + seed, y * 3, z * 5) < p) g.set(fx, y, z, HAIR); }
}
// 사마귀·짓무른 자리 (겉면 아무 데나 몇 칸)
function warts(g, w, h, d, n, seed, oy = 0) {
  for (let k = 0; k < 200 && n > 0; k++) {
    const x = Math.floor(hash3(k, seed, 1) * w), y = oy + Math.floor(hash3(k, seed, 2) * h), z = Math.floor(hash3(k, seed, 3) * d);
    if (!surf(g, x, y, z)) continue;
    g.set(x, y, z, hash3(k, seed, 4) < .5 ? SORE : TUMOR_D); n--;
  }
}
function mutant(r, V) {
  const B = MB[V.build], T = { ...B.T }, big = V.build === 'big', lean = V.build === 'lean';
  if (!lean) T.belly = big ? [2, 7, 3] : [2, 5, 2];                                          // [mutflesh] 처진 뱃살 (팬티 위로 늘어짐)
  const hd = mutantHead(V);
  hd.origin[0] -= lean ? 2.5 : 2;                                                          // [mutflesh] 머리를 앞으로 내밀고(아래 headUp으로 어깨에 묻음) — 등 혹과 함께 구부정한 짐승 실루엣
  V.head?.(hd.s);
  // 몸통: 얼룩진 맨살 + 가죽 팬티(녹슨 리벳) + 처진 가슴·뱃살 + 등 혹 + 어깨 종양 + 꿰맨 흉터 + 가슴털
  const tg = torsoGrid(T), t = tg.s, sk = flesh(11), brief = tone(BRIEF, .3, .12, .82, 1.1);
  torsoShape(t, T, (rg, x, y, z) => rg === 'belt' ? ((x + z) % 5 === 0 && y === 1 ? RIVET : brief(x, y, z)) : sk(x, y, z));
  roundLayers(t, 0, T.TH - 1, -2, T.X + 5, 0, T.D, lean ? 2.4 : 2.2);                    // 둥근 몸통 단면
  const zc = T.D / 2;
  if (!lean) {
    for (let z = 3; z < T.D - 3; z++) { const fx = frontX(t, 2, z, T.X + 4, 0); if (fx > -99) mul(t, fx, 2, z, .74); }   // 뱃살 아래 접힌 그늘
    const by = big ? 4 : 3, bx0 = frontX(t, by, Math.floor(zc), T.X + 4, 0); if (bx0 > -99) t.set(bx0, by, Math.floor(zc), shade(SKIN, .5));   // 배꼽
    for (const z of [Math.round(T.D / 3) + 1, T.D - 2 - Math.round(T.D / 3)]) {               // 처진 가슴 젖꼭지 + 아래 그늘
      const fx = frontX(t, T.chestY[0], z, T.X + 4, 0); if (fx > -99) t.set(fx, T.chestY[0], z, 0x5e3e4e);
      const fy = frontX(t, T.chestY[0] - 1, z, T.X + 4, 0); if (fy > -99) mul(t, fy, T.chestY[0] - 1, z, .78);
    }
    hairy(t, 0, T.X + 3, T.chestY[0] - 1, T.TH - 1, Math.floor(zc) - 3, Math.ceil(zc) + 2, .16, 4);   // 가슴털
    hairy(t, 0, T.X + 4, 2, 5, Math.floor(zc) - 1, Math.ceil(zc), .3, 9);                       // 배꼽 아래 털 줄
  } else {
    for (let y = T.chestY[0] - 3; y <= T.chestY[1]; y += 2) for (let z = 1; z < T.D - 1; z++) { const fx = frontX(t, y, z, T.X + 3, 0); if (fx > -99 && Math.abs(z - zc) > 1.5) mul(t, fx, y, z, .74); }   // 갈비뼈
  }
  // 등 혹 (비대칭으로 솟은 굽은 등) — 상자 같은 몸통 윤곽을 깸
  if (!lean) ell(t, -.5, T.TH - 2.5, zc + 2, big ? 3.6 : 3, big ? 4 : 3.4, big ? 6 : 5, flesh(13), x => x < 1);
  // 어깨 종양 덩어리 (카메라 쪽 승모근 위 — 분홍빛 혹 둘·셋)
  { const ty = T.TH + (T.trap ?? 2) - 1, tz = T.D - (lean ? 3 : 4);
    ell(t, T.X / 2 - .5, ty, tz, lean ? 2.2 : 2.8, lean ? 2.2 : 2.6, lean ? 2 : 2.6, tumor(7));
    ell(t, T.X / 2 + 1.8, ty + 1.6, tz - 1.5, 1.6, 1.6, 1.5, tumor(8));
    if (big) ell(t, T.X / 2 - 2.5, ty + .5, tz - 3, 1.8, 1.6, 1.6, tumor(9)); }
  const sp = []; for (let i = 0; i <= 8; i++) { const y = Math.round(T.TH + 1 - i * (T.TH - 1) / 8), z = Math.round(T.D - 3 - i * (T.D * .55) / 8); sp.push([frontX(t, y, z, T.X + 4, 0), y, z]); }
  stitches(t, sp.filter(p => p[0] > -99), 1, 0);
  veins(t, 0, T.X + 3, 3, T.TH, 2, T.D - 3, big ? 3 : 2, 11);
  warts(t, T.X + 3, T.TH, T.D, big ? 3 : 2, 17);
  // 팬티 앞: 녹슨 쇠 버클 하나 + 늘어진 걸레 천 (다리 사이로 내려옴) + 해진 자국
  const bx = frontX(t, 1, Math.floor(zc), T.X + 3, 0);
  for (let z = 0; z < T.D; z++) for (let x = -1; x <= T.X + 4; x++) if (t.get(x, 1, z) >= 0 && hash3(x, z, 41) < .12) t.set(x, 1, z, BRIEF_D);
  box(t, bx + 1, 0, Math.floor(zc) - 1, bx + 1, 1, Math.ceil(zc), (x, y, z) => pick(x, y, z, RUST, RUST_D, 0x7a6a5a));
  const rag = tone(RAG, .3, .14, .8, 1.1);
  for (let y = -3; y <= -1; y++) for (let z = Math.floor(zc) - 2; z <= Math.ceil(zc) + 1; z++) for (let x = bx; x <= bx + 1; x++) if (!(y === -3 && (z + x) % 2)) t.set(x, y, z, grime(x, y, z, rag(x, y, z), 0x4a3e2e, .2, 3));
  V.torso?.(t, T);
  // 팔: 얼룩진 맨팔 + 큰 주먹(벗겨진 손마디) + 핏줄 + 팔뚝 털 + 가까운 팔 울퉁불퉁한 이두
  const mkArm = front => {
    const fa = flesh(front ? 21 : 23), A = B.A;
    const a0 = armShape(A, (rg, x, y, z) => rg === 'fist' && y === A.f1 && x >= A.W - 2 && hash3(x, z, 7) < .5 ? SORE : fa(x, y, z), front);
    const s = a0.s;
    roundLayers(s, 1, A.b1, -1, A.W + 1, -1, A.D, 2.4);                                   // 둥근 주먹·팔뚝 단면 (주먹 밑면은 그대로)
    if (front && !lean) ell(s, A.W / 2 + .5, A.b1 - .5, A.D - 1.2, A.W / 2 - 1, 2.2, 1.7, flesh(25));   // 한쪽으로 부푼 이두
    veins(s, 0, A.W, A.f1 + 1, A.AH - 4, 0, A.D - 1, big ? 4 : 2, front ? 5 : 6);
    if (!lean) hairy(s, 0, A.W, A.w1 + 1, A.fo1, 0, A.D - 1, .1, front ? 3 : 4);
    warts(s, A.W, A.AH, A.D, 1, front ? 31 : 33);
    if (!lean) stitches(s, [[A.W - 2, A.b1 - 1, front ? A.D - 1 : 0], [A.W - 5, A.b1 + 2, front ? A.D - 1 : 0]], 0, 0);   // 어깨 꿰맨 자국
    if (front && V.toolF) return V.toolF(a0, A);
    if (!front && V.toolB) return V.toolB(a0, A);
    return a0;
  };
  const armF = mkArm(true), armB = mkArm(false);
  // 다리: 얼룩진 맨다리 + 위 3줄 가죽 팬티 + 맨발(발가락·누런 발톱) 또는 낡은 가죽 작업화(발목에 걸레 천)
  const L = B.L, top = L.LH - 3, fleg = flesh(31), bare = V.bare, boot = tone(BOOT, .26, .12, .82, 1.12);
  const leg = legShape(L, (rg, x, y, z) => {
    if (rg === 'pant') return y >= top ? ((x + z) % 5 === 1 && y === top + 1 ? RIVET : brief(x, y, z)) : fleg(x, y, z);
    if (bare) return rg === 'sole' && y === 0 ? shade(fleg(x, y, z), .8) : fleg(x, y, z);
    if (rg === 'sole') return x % 2 ? SOLE : 0x14100c;
    if (y === L.boot1 || y === L.boot1 - 3) return BOOT_D;
    return grime(x, y, z, boot(x, y, z), 0x3a2c20, .14, 8);
  });
  roundLayers(leg, L.boot1 + 1, L.LH - 1, 0, L.Wx - 1, 0, L.D - 1, 2.4);                  // 둥근 허벅지·정강이 단면
  if (bare) {
    // 맨발: 신발 모양을 지우고 다시 빚음 — 발목(정강이가 그대로 내려옴) + 둥근 발등 + 넓적한 발바닥 + 발가락 넷(누런 발톱)
    for (let y = 0; y <= L.boot1; y++) for (let z = 0; z < L.D; z++) for (let x = 0; x < L.Wx; x++) leg.set(x, y, z, -1);
    const ax = (L.px0 + L.px1) / 2, zc = (L.D - 1) / 2;
    for (let y = 3; y <= L.boot1; y++) for (let z = 0; z < L.D; z++) for (let x = L.px0; x <= L.px1; x++) if (((x - ax) / ((L.px1 - L.px0) / 2 + .2)) ** 2 + ((z - zc) / (zc + .3)) ** 2 <= 1) leg.set(x, y, z, fleg(x, y, z));   // 발목
    ell(leg, (L.toe + L.px0) / 2 - .5, 1.6, zc, (L.toe - L.px0) / 2 + .6, 2.6, zc + .7, fleg, (x, y) => y >= 0);   // 발 덩어리
    for (let z = 0; z < L.D; z++) for (let x = 0; x <= L.toe; x++) if (leg.get(x, 0, z) >= 0) leg.set(x, 0, z, shade(fleg(x, 0, z), .78));   // 발바닥 그늘
    const nT = 4;
    for (let i = 0; i < nT; i++) {                                                          // 발가락: 앞으로 한 칸 삐져나온 혹 넷 + 발톱
      const z0 = Math.round(i * L.D / nT), z1 = Math.round((i + 1) * L.D / nT) - 2;
      for (let z = z0; z <= z1; z++) for (let y = 0; y <= 1; y++) { const fx = frontX(leg, y, z, L.Wx - 1, 0); if (fx > -99 && fx + 1 < L.Wx) leg.set(fx + 1, y, z, y === 1 ? NAIL : fleg(fx + 1, y, z)); }
    }
    hairy(leg, 0, L.px1 + 1, L.boot1 + 1, top - 1, 0, L.D - 1, .12, 6);
  } else {
    for (let y = L.boot1 + 1; y <= L.boot1 + 2; y++) for (let z = 0; z < L.D; z++) for (let x = 0; x <= L.px1 + 1; x++) if (surf(leg, x, y, z)) leg.set(x, y, z, grime(x, y, z, rag(x, y, z), 0x4a3e2e, .2, 5));
  }
  veins(leg, 0, L.px1 + 1, L.boot1 + 2, top - 1, 0, L.D - 1, 1, 21);
  warts(leg, L.px1 + 1, top - L.boot1 - 2, L.D, 1, 41, L.boot1 + 2);
  return assemble(r, { ...B.SK, headUp: -1, head: hd, torso: tg, armF, armB, leg, legO: [(L.px0 + L.px1) / 2 + .5, L.D / 2],
    opts: { height: B.height, brawl: V.brawl ?? (lean ? { arm: .3, hand: .5, leg: .3 } : { arm: .18, hand: .8, leg: .26 }), armSpread: lean ? .28 : .42, legSpread: lean ? .1 : .16, ...V.opts } });
}

// ---------------------------------------------------------------- 뮤턴트 연장 (앞손 격자에 함께 굽힘: 주먹 아래(-y)로 뻗음 = 팔을 앞으로 뻗으면 앞을 향함)
// 용접 토치: 놋쇠 관 + 앞으로 꺾인 노즐 (끝 = 불꽃 나오는 자리 RB_POINTS.mt_welder)
function toolTorch(a0, A) {
  const a = grow(a0, 0, 5, 10, 0), s = a.s, cz = Math.floor(A.D / 2), cx = Math.floor(A.W / 2);
  const BR = (x, y, z) => pick(x, y, z, 0x8a6e3a, 0x6e5a30, 0xa8884a);
  box(s, cx - 1, -8, cz - 1, cx, 1, cz, BR);
  box(s, cx - 1, -9, cz - 1, cx + 4, -8, cz, BR); box(s, cx + 3, -10, cz - 1, cx + 4, -10, cz, 0x2a2420);   // 꺾인 노즐 + 그을린 끝
  box(s, cx - 2, -3, cz - 2, cx + 1, -2, cz + 1, STEEL_D);                                 // 밸브 고리
  box(s, cx - 3, -1, cz, cx - 2, 3, cz, CABLE); box(s, cx - 4, 2, cz, cx - 3, 6, cz, CABLE_D);   // 손목으로 올라가는 호스
  return a;
}
// 큰 파이프 렌치: 붉은 칠 벗겨진 손잡이 + 끝의 큰 턱
function toolWrench(a0, A) {
  const a = grow(a0, 2, 9, 19, 1), s = a.s, cz = Math.floor(A.D / 2), cx = Math.floor(A.W / 2);
  const RD = (x, y, z) => grime(x, y, z, pick(x, y, z, 0x7e3428, 0x642a20, 0x904034), STEEL_D, .14, 4);
  box(s, cx - 1, -13, cz - 1, cx + 1, 1, cz, RD);
  const SJ = (x, y, z) => pick(x, y, z, STEEL, STEEL_D, STEEL_L);
  box(s, cx - 2, -18, cz - 1, cx + 2, -13, cz + 1, SJ);                                   // 턱 몸통
  box(s, cx + 2, -18, cz - 1, cx + 8, -16, cz + 1, SJ);                                   // 아래 턱
  box(s, cx + 2, -14, cz - 1, cx + 8, -13, cz + 1, SJ);                                   // 위 턱
  for (let x = cx + 3; x <= cx + 8; x += 2) { s.set(x, -15, cz, STEEL_D); s.set(x, -15, cz - 1, STEEL_D); }   // 톱니
  for (let y = -12; y <= -10; y++) s.set(cx + 2, y, cz, STEEL_L);                          // 조절 나사
  return a;
}
// 조종기: 경고 줄무늬 상자 + 버튼 + 붉은 불 달린 안테나(+x: 팔을 앞으로 들면 위를 향함)
function toolRemote(a0, A) {
  const a = grow(a0, 2, 14, 8, 1), s = a.s, cz = Math.floor(A.D / 2), cx = Math.floor(A.W / 2);
  box(s, cx - 3, -6, cz - 3, cx + 3, 0, cz + 3, (x, y, z) => x === cx + 3 ? haz(y, z) : iron(x, y, z), 1);
  s.set(cx - 4, -2, cz - 1, EYE); s.set(cx - 4, -2, cz + 1, 0x3a8a3a); s.set(cx - 4, -4, cz, AMBER);   // 버튼 (팔 안쪽면)
  for (let x = cx + 4; x <= cx + 13; x++) s.set(x, -1, cz, x % 3 ? STEEL : STEEL_D);
  box(s, cx + 14, -2, cz - 1, cx + 14, 0, cz + 1, EYE); s.set(cx + 15, -1, cz, EYE_L);    // 안테나 끝 붉은 불
  return a;
}
// 리벳총: 주황 칠 몸통 + 쇠 총열 + 뒤로 감긴 호스
function toolRiveter(a0, A) {
  const a = grow(a0, 4, 4, 14, 0), s = a.s, cz = Math.floor(A.D / 2), cx = Math.floor(A.W / 2);
  const OR = (x, y, z) => grime(x, y, z, pick(x, y, z, 0x8a4a2a, 0x6e3a22, 0x9c5a34), RUST_D, .12, 3);
  box(s, cx - 2, -8, cz - 2, cx + 2, 1, cz + 1, OR, 1);
  box(s, cx - 1, -13, cz - 1, cx + 1, -9, cz, (x, y, z) => y === -13 ? 0x1e1a16 : pick(x, y, z, STEEL, STEEL_D, STEEL_L));
  box(s, cx + 3, -6, cz - 1, cx + 3, -3, cz, STEEL_D);                                    // 방아쇠 손잡이
  for (let i = 0; i < 12; i++) { const ang = i / 11 * Math.PI * 1.2; s.set(Math.round(cx - 3 - Math.sin(ang) * 3), Math.round(-4 + Math.cos(ang) * 5), cz, i % 2 ? CABLE : CABLE_D); }   // 호스 고리
  return a;
}
// [mutflesh] 거구의 살덩이 몽둥이 팔 (예전 로봇 팔 몽둥이 → 살로): 실험으로 부풀어 오른 거대한 주먹 덩어리 + 분홍 종양 혹 + 손마디를 뚫고 나온 뼈 가시 + 손목을 두른 꿰맨 자국
function toolMeatArm(a0, A) {
  const a = grow(a0, 4, 6, 18, 2), s = a.s, cz = (A.D - 1) / 2, cx = (A.W - 1) / 2, fm = flesh(51);
  ell(s, cx + 1, -5, cz, A.W / 2 + 2.6, 7.6, A.D / 2 + 1.8, fm);                          // 부푼 주먹 덩어리
  ell(s, cx + .5, -.5, cz, A.W / 2 + .6, 3.2, A.D / 2 + .4, fm);                           // 손목 쪽으로 이어지는 살
  for (const [x, y, z, rr, sd] of [[cx + 5, -3, cz + 4, 2.6, 1], [cx - 3, -8, cz - 3, 2.2, 2], [cx + 2, -1, cz - 5, 1.9, 3], [cx - 2, -2, cz + 5, 1.7, 4], [cx + 6, -9, cz - 1, 2, 5]]) ell(s, x, y, z, rr, rr * .9, rr, tumor(60 + sd));   // 종양 혹
  for (let i = 0; i < 4; i++) { const z = Math.round(cz - 3 + i * 2); for (let k = 0; k <= 2; k++) s.set(Math.round(cx + 7 + k), -11 - k + (i % 2), z, k === 2 ? 0xd8ccb0 : 0xbcae90); }   // 손마디를 뚫고 나온 뼈 가시
  for (let x = Math.floor(cx + 4); x <= cx + 8; x++) for (let z = 0; z < A.D; z++) if (s.get(x, -12, z) >= 0 && hash3(x, z, 3) < .3) s.set(x, -12, z, SORE);   // 벗겨진 주먹 끝
  veins(s, -4, A.W + 6, -12, 1, -1, A.D, 6, 57);
  for (let z = -1; z <= A.D; z++) for (let x = -2; x <= A.W + 2; x++) if (surf(s, x, 2, z)) s.set(x, 2, z, (x + z) % 2 ? STITCH : STAPLE);   // 손목을 두른 꿰맨 자국 (붙인 팔)
  return a;
}

// 머리·몸 장식
const goggles = s => {
  for (let z = 2; z <= 15; z++) for (let x = 6; x <= 19; x++) for (const y of [9, 10]) if (s.get(x, y, z) >= 0 && (s.get(x, y, z + 1) < 0 || s.get(x, y, z - 1) < 0 || s.get(x + 1, y, z) < 0 || s.get(x - 1, y, z) < 0)) s.set(x, y, z, LEA);
  for (const zc of [6, 11]) for (let y = 8; y <= 11; y++) for (let z = zc - 2; z <= zc + 1; z++) { const d = Math.hypot(y - 9.5, z - zc + .5); if (d > 2.2) continue; s.set(18, y, z, 0x6a5a40); s.set(19, y, z, d > 1.3 ? 0x8a7a50 : 0x4a6a5a); }
};
function gasTank(t, T) {   // 용접공 등 가스통 (탁한 빨강, 위 밸브)
  const zc = T.D / 2;
  cylY(t, -4, zc - .5, 3.2, 1, T.TH + 3, (x, y, z) => y === T.TH + 3 ? shade(0x7e3228, .8) : grime(x, y, z, pick(x, y, z, 0x7e3228, 0x682a22, 0x8e3c30), RUST, .12, 2));
  box(t, -5, T.TH + 4, Math.floor(zc) - 1, -3, T.TH + 5, Math.floor(zc), STEEL); box(t, -6, T.TH + 6, Math.floor(zc) - 2, -2, T.TH + 6, Math.floor(zc) + 1, 0x8a2a20);
  for (let y = 2; y <= T.TH; y += 4) for (let z = 0; z < T.D; z++) for (let x = -1; x <= T.X; x++) if (surf(t, x, y, z) && t.get(x, y, z) !== 0x7e3228 && x > -1) t.set(x, y, z, LEA);   // 멜빵
}
function backTubes(t, T) {   // 실험체 등의 붉은 액체 관 (아치 셋)
  for (const [z, h] of [[3, 7], [T.D / 2, 9], [T.D - 4, 7]]) for (let i = 0; i <= 14; i++) {
    const a = i / 14 * Math.PI, x = Math.round(-1 - Math.sin(a) * 4), y = Math.round(2 + (1 - Math.cos(a)) / 2 * h);
    t.set(x, y, Math.round(z), i % 4 === 0 ? STEEL : (i % 2 ? 0xa03a3a : 0xc86a6a)); t.set(x - 1, y, Math.round(z), 0x8a2a2a);
  }
  for (const z of [3, T.D / 2, T.D - 4]) box(t, -1, 1, Math.round(z) - 1, 0, 2, Math.round(z) + 1, STEEL_D);
}

// =====================================================================================
// 로봇 뼈대: 부위마다 격자를 따로 만들고(관절이 원점) 사람 부위 이름에 붙임 — 잘린 면은 검은 기름·구리 전선 색
// =====================================================================================
// 부위 격자: s 좌표 (0,0,0) = 관절. 팔다리는 y < 0, 몸통·머리는 y >= 0
function pg(w, h, d, ox, oy, oz) { const g = new VoxGrid(w, h, d); return { g, s: new Sub(g, ox, oy, oz), o: [ox + .5, oy, oz + .5], oy }; }
function mkPart(r, P, joint, far = null, wound = OIL) {
  const grid = P.g, jr = joint + P.oy, fr = far == null ? null : far + P.oy;
  const paint = (g, y) => { for (let z = 0; z < grid.d; z++) for (let x = 0; x < grid.w; x++) if (grid.get(x, y, z) >= 0) g.set(x, y, z, wound[(x * 7 + z * 3 + y) % wound.length]); };
  const copy = () => { const g = new VoxGrid(grid.w, grid.h, grid.d); g.data.set(grid.data); return g; };
  const cut = copy(); paint(cut, jr);
  const stump = new VoxGrid(grid.w, grid.h, grid.d); paint(stump, jr);
  const out = { ...meshGrid(r, grid, H, P.o, { ao: true }), cut: meshGrid(r, cut, H, P.o, { ao: true }), stump: meshGrid(r, stump, H, P.o).mesh };
  if (fr != null) { const tb = copy(); paint(tb, jr); paint(tb, fr); const b = copy(); paint(b, fr); out.cutTB = meshGrid(r, tb, H, P.o, { ao: true }); out.cutB = meshGrid(r, b, H, P.o, { ao: true }); }
  return out;
}
// o: { legF, shinF, legB, shinB, torso, head, armF, handF, armB, handB } 각각 { P(pg), joint, far? } + 치수(복셀) LU LL TH AU AL + shY shZ hipZ headY(복셀) headX
function rig(r, o) {
  const m = k => mkPart(r, o[k].P, o[k].joint, o[k].far);
  const LH = (o.LU + o.LL) * H, shY = o.shY * H, shZ = o.shZ * H, hipZ = o.hipZ * H;
  return {
    height: o.height, armLen: (o.AU + o.AL) * H, armULen: o.AU * H, handLen: o.AL * H, legLen: LH, legULen: o.LU * H,
    brawl: o.brawl ?? { arm: .15, hand: .6, leg: .2 }, armSpread: o.armSpread ?? .2, legSpread: o.legSpread ?? .06, robot: true, ...o.opts,
    parts: {
      legB:  { ...m('legB'),  pivot: [0, LH, -hipZ] },
      shinB: { ...m('shinB'), pivot: [0, -o.LU * H, 0], parent: 'legB' },
      armB:  { ...m('armB'),  pivot: [0, shY, -shZ] },
      handB: { ...m('handB'), pivot: [0, -o.AU * H, 0], parent: 'armB' },
      torso: { ...m('torso'), pivot: [0, LH, 0] },
      head:  { ...m('head'),  pivot: [(o.headX ?? 0) * H, LH + o.headY * H, 0] },
      legF:  { ...m('legF'),  pivot: [0, LH, hipZ] },
      shinF: { ...m('shinF'), pivot: [0, -o.LU * H, 0], parent: 'legF' },
      armF:  { ...m('armF'),  pivot: [0, shY, shZ] },
      handF: { ...m('handF'), pivot: [0, -o.AU * H, 0], parent: 'armF' },
    },
  };
}
const rivet = (g, x, y, z) => recolor(g, x, y, z, hash3(x, y, z) < .5 ? STEEL_L : 0x9a968c);
// 전선 고리: 두 점 사이에 아래로 처진 붉은 전선
function cable(g, a, b, sag = 2, c = CABLE) { const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])) + 2; for (let i = 0; i <= n; i++) { const t = i / n; g.set(Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag), Math.round(a[2] + (b[2] - a[2]) * t), i % 3 ? c : CABLE_D); } }

// =====================================================================================
// 해골 로봇: 해골 얼굴 + 안테나 경광등, 경고 줄무늬 가슴, 가시 어깨판, 앞팔 회전 기관총 · 뒷팔 원형 톱날, 유압 다리
// =====================================================================================
const SK_D = { LU: 9, LL: 11, TH: 13, AU: 8, AL: 7, shZ: 12, hipZ: 5 };
function skullLeg() {
  const U = pg(11, 10, 11, 5, 10, 5), u = U.s;
  box(u, -4, -9, -4, 4, -1, 4, olive, 1); box(u, -3, -10, -3, 3, -10, 3, IRON);
  for (let y = -8; y <= -2; y += 3) for (const z of [-4, 4]) rivet(u, 2, y, z);
  box(u, 4, -7, -1, 5, -3, 1, (x, y, z) => haz(y, x));                                     // 허벅지 앞 경고판
  const L = pg(18, 12, 13, 7, 12, 6), l = L.s;
  box(l, -2, -2, -3, 2, -1, 3, STEEL_D);                                                   // 무릎 관절
  box(l, -3, -8, -3, 2, -3, 3, iron, 1);
  box(l, 3, -8, -1, 3, -2, 1, (x, y) => y > -5 ? PISTON : CHROME);                          // 정강이 앞 유압 피스톤
  box(l, -4, -11, -5, 8, -9, 5, (x, y, z) => y === -11 ? 0x24221e : x >= 6 ? haz(x + y, z) : iron(x, y, z), 1);   // 큰 네모 발 (앞코 줄무늬)
  for (const z of [-5, 5]) for (let x = -3; x <= 7; x += 3) rivet(l, x, -10, z);
  return { U, L };
}
function skull(r) {
  const D = SK_D;
  const legF = skullLeg(), legB = skullLeg();
  // 몸통 (x -6..5, y 0..12, z -9..9)
  const T = pg(22, 20, 26, 10, 1, 13), t = T.s;
  box(t, -4, 0, -5, 3, 2, 5, IRON, 1);                                                     // 골반
  box(t, -2, 3, -3, 2, 4, 3, (x, y, z) => (z + y) % 2 ? CHROME : STEEL_D);                 // 허리 유압 척추
  box(t, -6, 5, -9, 5, 12, 9, olive, 1);                                                   // 가슴 상자
  for (let y = 7; y <= 10; y++) for (let z = -5; z <= 5; z++) t.set(6, y, z, haz(y, z + 20));   // 가슴 경고판
  box(t, 6, 11, -5, 6, 11, 5, IRON); box(t, 6, 6, -5, 6, 6, 5, IRON);
  for (const [y, z] of [[12, -9], [12, 9], [5, -9], [5, 9], [11, -6], [11, 6], [6, -6], [6, 6]]) rivet(t, 6, y, z);
  box(t, -8, 6, -4, -7, 11, 4, iron, 1); for (const z of [-2, 2]) box(t, -9, 8, z, -9, 14, z, (x, y) => y > 13 ? 0x2a2622 : STEEL_D);   // 등 배터리 + 배기관
  cable(t, [-5, 5, -9], [3, 4, -9], 2); cable(t, [-5, 5, 9], [3, 4, 9], 2); cable(t, [-6, 11, 8], [-6, 4, 6], 1);
  // 머리: 해골 (x -5..5, y 0..12, z -5..5)
  const Hh = pg(16, 20, 14, 6, 0, 7), h = Hh.s;
  box(h, -2, 0, -2, 2, 1, 2, STEEL_D);                                                     // 목
  box(h, -4, 2, -4, 4, 4, 4, bone, 1);                                                     // 턱
  for (let z = -3; z <= 3; z++) { h.set(5, 3, z, z % 2 ? 0xd8d0bc : 0x2a2622); h.set(5, 2, z, 0x2a2622); }   // 이빨
  box(h, -5, 5, -5, 4, 11, 5, bone, 2);                                                    // 두개골
  box(h, -4, 12, -4, 3, 12, 4, bone);
  for (const zc of [-3, 2]) { box(h, 5, 7, zc, 5, 9, zc + 1, 0x14100c); h.set(5, 8, zc + (zc < 0 ? 1 : 0), EYE); h.set(6, 8, zc + (zc < 0 ? 1 : 0), EYE_L); h.set(5, 7, zc + (zc < 0 ? 1 : 0), EYE_D); }   // 눈구멍 + 붉은 눈
  h.set(5, 5, 0, 0x14100c); h.set(5, 6, 0, 0x14100c); h.set(5, 5, -1, 0x14100c);          // 코 구멍
  for (let x = -4; x <= 3; x++) h.set(x, 11, 0, x % 2 ? STEEL_D : BONE);                   // 정수리 이음선
  for (const z of [-5, 5]) { box(h, -2, 6, z + Math.sign(z), 1, 9, z + Math.sign(z), iron); rivet(h, 0, 8, z + 2 * Math.sign(z)); }   // 귀 볼트판
  box(h, -4, 13, 2, -3, 17, 2, STEEL_D); h.set(-4, 18, 2, EYE); h.set(-3, 18, 2, EYE); h.set(-4, 19, 2, EYE_L);   // 안테나 경광등
  // 팔 (어깨판에 가시)
  const mkU = front => {
    const P = pg(14, 12, 16, 7, 9, 8), s = P.s, oz = front ? 1 : -1;
    box(s, -2, -8, -2, 2, -5, 2, IRON, 1);
    ell(s, 0, -2.5, oz * 1.2, 5.4, 3.6, 5.2, (x, y, z) => y <= -5 ? IRON : olive(x, y, z), (x, y) => y >= -6 && y <= 0);
    for (const [dx, dy] of [[-2, 0], [1, 1], [3, -1]]) for (let i = 0; i < 3; i++) s.set(dx, -1 + dy + i, oz * (5 + i), i === 2 ? STEEL_L : STEEL);   // 가시
    for (let i = 0; i < 3; i++) s.set(0, 1 + i, oz * 2, i === 2 ? STEEL_L : STEEL);
    return P;
  };
  // 회전 기관총 (앞팔): 팔뚝 + 여섯 총열 묶음 (아래 = 총구, RB_POINTS.rb_skull.muzzle)
  const G = pg(14, 22, 14, 7, 21, 7), gg = G.s;
  box(gg, -3, -5, -3, 3, -1, 3, (x, y, z) => y === -3 ? haz(x, z) : iron(x, y, z), 1);
  for (const y of [-7, -14]) cylY(gg, 0, 0, 3.3, y, y, (x, yy, z) => pick(x, yy, z, STEEL_D, IRON, STEEL));
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, bx = Math.round(Math.cos(a) * 2), bz = Math.round(Math.sin(a) * 2); for (let y = -19; y <= -6; y++) gg.set(bx, y, bz, y === -19 ? 0x0e0c0a : STEEL); }
  cylY(gg, 0, 0, 1, -18, -6, () => STEEL_D);
  // 원형 톱날 (뒷팔): 팔뚝 + 톱니 원판 (x-y 평면)
  const S = pg(22, 24, 12, 9, 23, 6), ss = S.s;
  box(ss, -3, -5, -3, 3, -1, 3, (x, y, z) => y === -3 ? haz(x, z) : iron(x, y, z), 1);
  box(ss, -1, -8, -1, 1, -6, 1, STEEL_D);
  discZ(ss, 1, -14, 0, 0, 7, (x, y, z, d) => d > 6.4 ? ((Math.round(Math.atan2(y + 14, x - 1) * 6) & 1) ? STEEL_L : STEEL) : d < 1.6 ? 0x2a2622 : d < 2.6 ? STEEL_D : grime(x, y, z, STEEL, RUST_D, .12, 4));
  discZ(ss, 1, -14, -1, 1, 1.4, () => STEEL_D);
  return rig(r, { ...D, height: (D.LU + D.LL + D.TH + 13) * H, shY: D.LU + D.LL + D.TH - 2, headY: D.TH,
    legF: { P: legF.U, joint: -1 }, shinF: { P: legF.L, joint: -1 }, legB: { P: legB.U, joint: -1 }, shinB: { P: legB.L, joint: -1 },
    torso: { P: T, joint: 12, far: 0 }, head: { P: Hh, joint: 0 },
    armF: { P: mkU(true), joint: -1 }, handF: { P: G, joint: -1 }, armB: { P: mkU(false), joint: -1 }, handB: { P: S, joint: -1 },
    brawl: { arm: .25, hand: .9, leg: .22 }, armSpread: .22 });
}

// =====================================================================================
// 드릴 전차: 바랜 빨강 범퍼카 몸통(고무 범퍼·놀이기구 전구·전조등) + 좌석의 센서 머리 + 양옆 드릴 팔 + 무한궤도
// =====================================================================================
const DR_D = { LU: 7, LL: 5, TH: 12, AU: 6, AL: 16, shZ: 13, hipZ: 8 };
function track(upper) {
  // 무한궤도 반쪽: 위(허벅지 자리) = 위 벨트 + 바퀴 윗부분 / 아래(정강이 자리) = 아래 벨트 + 바퀴 아랫부분
  const P = upper ? pg(26, 8, 7, 12, 7, 3) : pg(26, 6, 7, 12, 5, 3), s = P.s;
  const y0 = upper ? -7 : -5, y1 = -1, ytop = upper ? -1 : 99, ybot = upper ? -99 : -5;
  for (let x = -11; x <= 11; x++) for (let y = y0; y <= y1; y++) for (let z = -2; z <= 2; z++) {
    const belt = y === ytop || y === ybot || Math.abs(x) === 11 || (Math.abs(x) === 10 && (upper ? y >= -2 : y <= -4));
    if (Math.abs(x) === 11 && ((upper && y === -1) || (!upper && y === -5))) continue;      // 둥근 모서리
    if (belt) s.set(x, y, z, (x + (upper ? 0 : 1)) % 2 ? 0x2a2622 : 0x3c3630);
    else if (z === -2 || z === 2) { const wc = [-7, 0, 7].reduce((m, c) => Math.abs(x - c) < Math.abs(x - m) ? c : m, 0), d = Math.hypot(x - wc, (upper ? y : y - 7) + 6.5); s.set(x, y, z, d < 1.3 ? STEEL_L : d < 3.2 ? iron(x, y, z) : RUST_D); }   // 바퀴 셋 (위·아래 반쪽을 이어 하나의 원)
    else s.set(x, y, z, 0x1e1a16);
  }
  return P;
}
function drill(r) {
  const D = DR_D;
  // 몸통 (x -11..11, y 0..12, z -10..10)
  const T = pg(30, 22, 26, 15, 1, 13), t = T.s;
  for (let y = 0; y <= 2; y++) for (let z = -10; z <= 10; z++) for (let x = -12; x <= 12; x++) { const e = Math.max(Math.abs(x) / 12, Math.abs(z) / 10); if (e <= 1 && !(Math.abs(x) >= 11 && Math.abs(z) >= 9)) t.set(x, y, z, y === 1 && e > .9 ? 0x3a342e : 0x26221e); }   // 고무 범퍼
  box(t, -11, 3, -9, 11, 8, 9, (x, y, z) => y === 5 ? cream(x, y, z) : carn(x, y, z), 2);
  for (let x = -10; x <= 10; x += 2) for (const z of [-10, 10]) t.set(x, 3, z, BULBS[(x + 20 + (z > 0 ? 3 : 0)) % BULBS.length]);   // 옆 전구 줄
  for (let z = -8; z <= 8; z += 2) t.set(12, 3, z, BULBS[(z + 20) % BULBS.length]);
  for (const zc of [-6, 6]) for (let y = 5; y <= 8; y++) for (let z = zc - 2; z <= zc + 1; z++) { const d = Math.hypot(y - 6.5, z - zc + .5); if (d <= 1.9) t.set(12, y, z, d < 1 ? 0xfff0c0 : AMBER); }   // 전조등 (켜짐)
  box(t, 12, 4, -2, 12, 7, 1, (x, y, z) => (y + z) % 2 ? IRON : 0x2a2622);               // 그릴
  box(t, -11, 9, -8, -6, 13, 8, (x, y, z) => x === -6 ? shade(CARN_R, .7) : carn(x, y, z), 1);   // 등받이
  box(t, -5, 8, -7, 7, 9, 7, 0x1e1a16);                                                    // 좌석 바닥 (머리가 앉는 자리)
  box(t, 6, 9, -9, 9, 10, 9, (x, y, z) => carn(x, y, z), 1);                               // 앞 계기판 턱
  for (const z of [-9, 9]) box(t, -3, 9, z, 5, 10, z, GOLD);                               // 손잡이 쇠테
  box(t, -13, 4, -4, -12, 8, 4, iron, 1); for (const z of [-2, 2]) box(t, -14, 9, z, -14, 15, z, (x, y) => y > 14 ? 0x2a2622 : STEEL_D);   // 뒤 엔진 + 배기관
  for (let x = -9; x <= 9; x += 6) for (const z of [-9, 9]) rivet(t, x, 7, z);
  box(t, -11, 15, 6, -11, 17, 6, STEEL_D); t.set(-11, 18, 6, AMBER); t.set(-11, 19, 6, AMBER);   // 뒤 안테나 경광등
  // 머리: 센서 상자 + 붉은 바이저
  const Hh = pg(12, 12, 12, 6, 0, 6), h = Hh.s;
  box(h, -1, 0, -1, 1, 1, 1, STEEL_D);
  box(h, -4, 2, -4, 4, 8, 4, iron, 1);
  for (let z = -3; z <= 3; z++) { h.set(5, 6, z, z === 0 ? EYE_L : EYE); h.set(5, 5, z, EYE_D); }
  for (const z of [-4, 4]) rivet(h, 3, 7, z);
  h.set(0, 9, 0, STEEL_D); h.set(0, 10, 0, EYE);
  // 드릴 팔: 위 = 경고 줄무늬 어깨 / 아래 = 드릴 (끝 = RB_POINTS.rb_drill.tip)
  const mkU = () => { const P = pg(12, 8, 12, 6, 7, 6), s = P.s; box(s, -4, -6, -4, 4, -1, 4, (x, y, z) => Math.abs(z) === 4 || x === 4 ? haz(x + y, z + y) : iron(x, y, z), 1); cylY(s, 0, 0, 2, -7, -7, () => STEEL_D); return P; };
  const mkD = () => {
    const P = pg(14, 19, 14, 7, 18, 7), s = P.s;
    cylY(s, 0, 0, 4.2, -3, -1, (x, y, z) => y === -2 ? haz(x, z) : iron(x, y, z));
    for (let y = -16; y <= -4; y++) { const rr = 4 * (y + 16.5) / 12.5; cylY(s, 0, 0, rr, y, y, (x, yy, z) => { const a = Math.atan2(z, x) + yy * .55; return (Math.round(a * 1.6) & 1) ? STEEL : pick(x, yy, z, STEEL_D, RUST_D, STEEL_D); }); }
    s.set(0, -17, 0, STEEL_L);
    return P;
  };
  return rig(r, { ...D, height: (D.LU + D.LL + 9 + 11) * H, shY: D.LU + D.LL + 7, headY: 9, headX: 1,
    legF: { P: track(true), joint: -1 }, shinF: { P: track(false), joint: -1 }, legB: { P: track(true), joint: -1 }, shinB: { P: track(false), joint: -1 },
    torso: { P: T, joint: 12, far: 0 }, head: { P: Hh, joint: 0 },
    armF: { P: mkU(), joint: -1 }, handF: { P: mkD(), joint: -1 }, armB: { P: mkU(), joint: -1 }, handB: { P: mkD(), joint: -1 },
    brawl: { arm: 1.15, hand: .35, leg: 0 }, armSpread: 0, legSpread: 0, opts: { tracks: true } });
}

// =====================================================================================
// 집게 드론: 회전목마 지붕(빨강·크림 줄무늬 원뿔 + 금테 전구 + 깃발) + 붉은 눈 동체 + 양옆 추진기 + 아래 유압 집게 팔
// =====================================================================================
const DN_D = { LU: 10, LL: 9, TH: 9, AU: 3, AL: 9, shZ: 10, hipZ: 0 };
function drone(r) {
  const D = DN_D;
  const T = pg(18, 14, 18, 9, 1, 9), t = T.s;
  ell(t, 0, 4.5, 0, 6.6, 5, 6.6, (x, y, z) => y === 4 ? HAZ_K : y <= 1 ? IRON : olive(x, y, z), (x, y) => y >= 0 && y <= 9);
  for (let y = 3; y <= 6; y++) for (let z = -2; z <= 1; z++) { const d = Math.hypot(y - 4.5, z + .5); if (d <= 2.1) t.set(7, y, z, d < .8 ? 0xffd0c0 : d < 1.6 ? EYE : EYE_D); }   // 큰 붉은 눈 렌즈
  for (let y = 3; y <= 6; y++) for (let z = -3; z <= 2; z++) if (t.get(6, y, z) >= 0 && Math.hypot(y - 4.5, z + .5) > 2.1 && Math.hypot(y - 4.5, z + .5) < 3.1) t.set(6, y, z, STEEL_L);
  for (let y = 3; y <= 6; y++) for (const z of [-6, 6]) recolor(t, -1, y, z, y % 2 ? AMBER : 0x3a2a1a);   // 옆 통풍구 불빛
  for (let a = 0; a < 16; a++) { const x = Math.round(Math.cos(a / 16 * Math.PI * 2) * 5.6), z = Math.round(Math.sin(a / 16 * Math.PI * 2) * 5.6); rivet(t, x, 8, z); }
  cylY(t, 0, 0, 2, 0, 0, () => STEEL_D);
  // 머리 = 회전목마 지붕 (y 0..15)
  const Hh = pg(28, 18, 28, 14, 0, 14), h = Hh.s;
  for (let y = 0; y <= 9; y++) { const rr = y <= 1 ? 11.5 : 11 * (1 - (y - 1) / 9.2); cylY(h, 0, 0, rr, y, y, (x, yy, z, d) => {
    if (yy <= 1) return d > rr - 1.2 ? ((Math.round(Math.atan2(z, x) * 7) & 1) ? GOLD : BULBS[(Math.round(Math.atan2(z, x) * 7) + 30) % BULBS.length]) : GOLD;
    return (Math.round(Math.atan2(z, x) * 8 / Math.PI) & 1) ? cream(x, yy, z) : carn(x, yy, z); }); }
  for (let y = 2; y <= 9; y++) for (let a = 0; a < 40; a++) { const ang = a / 40 * Math.PI * 2, rr = 11 * (1 - (y - 1) / 9.2) - .3; const x = Math.round(Math.cos(ang) * rr), z = Math.round(Math.sin(ang) * rr); if (hash3(x, y, z) < .06) recolor(h, x, y, z, RUST); }
  cylY(h, 0, 0, 1.4, 10, 11, () => GOLD); h.set(0, 12, 0, GOLD);
  for (let y = 13; y <= 16; y++) h.set(0, y, 0, STEEL_D);
  box(h, 1, 15, 0, 4, 16, 0, (x, y) => (x + y) % 2 ? CARN_R : shade(CARN_R, .8)); h.set(5, 16, 0, CARN_R);   // 깃발
  // 추진기 (팔 = 짧은 지지대 + 원통 추진기, 아래 노즐 불빛)
  const mkU = () => { const P = pg(8, 4, 8, 4, 3, 4), s = P.s; box(s, -2, -3, -2, 2, -1, 2, iron, 1); return P; };
  const mkT = () => {
    const P = pg(10, 11, 10, 5, 11, 5), s = P.s;
    cylY(s, 0, 0, 3.4, -8, -1, (x, y, z) => y === -3 ? haz(x, z) : y === -8 ? 0x2a2622 : olive(x, y, z));
    cylY(s, 0, 0, 2, -9, -9, (x, y, z, d) => d < 1 ? 0xffe090 : 0xf08a30);                   // 노즐 불빛 (불꽃)
    for (const z of [-3, 3]) rivet(s, 0, -5, z);
    return P;
  };
  // 집게 팔: 다리 둘 = 유압 팔 앞·뒤 반쪽 (같은 자리) / 정강이 둘 = 앞·뒤 집게 손가락 (벌리기 = 정강이 rz)
  const mkArm = front => {
    const P = pg(10, 11, 8, 5, 11, 4), s = P.s, zs = front ? [0, 1] : [-1, -1];
    for (let y = -10; y <= -1; y++) for (const z of zs) for (let x = -1; x <= 1; x++) s.set(x, y, z, y >= -8 && y <= -4 && x === 1 ? (y > -6 ? PISTON : CHROME) : iron(x, y, z));
    if (front) { cylY(s, 0, 0, 1.6, -10, -10, () => STEEL_D); cable(s, [-2, -2, 1], [-2, -9, 1], 0, CABLE); } else cable(s, [2, -2, -1], [2, -9, -1], 0, CABLE_D);
    return P;
  };
  const mkClaw = front => {
    const P = pg(14, 10, 8, 7, 10, 4), s = P.s, sd = front ? 1 : -1;
    box(s, -2, -2, -2, 2, -1, 2, (x, y, z) => haz(x + 3, z + y));
    for (let i = 0; i < 8; i++) { const x = sd * (1 + Math.round(Math.sin(i / 7 * 2.2) * 3.4)) - (i > 5 ? sd * (i - 5) : 0), y = -2 - i; box(s, x, y, -1, x + sd, y, 1, (xx, yy, z) => i >= 6 ? STEEL_L : i % 3 === 0 ? haz(i, z) : pick(xx, yy, z, STEEL, STEEL_D, IRON)); }
    return P;
  };
  return rig(r, { ...D, height: (D.LU + D.LL + D.TH + 13) * H, shY: D.LU + D.LL + 6, headY: D.TH,
    legF: { P: mkArm(true), joint: -1 }, shinF: { P: mkClaw(true), joint: -1 }, legB: { P: mkArm(false), joint: -1 }, shinB: { P: mkClaw(false), joint: -1 },
    torso: { P: T, joint: 9, far: 0 }, head: { P: Hh, joint: 0 },
    armF: { P: mkU(), joint: -1 }, handF: { P: mkT(), joint: -1 }, armB: { P: mkU(), joint: -1 }, handB: { P: mkT(), joint: -1 },
    brawl: { arm: 0, hand: 0, leg: 0 }, armSpread: 0, legSpread: 0, opts: { fly: true } });
}

// =====================================================================================
// 말머리 거구: 회전목마 말머리(크림 + 붉은 갈기 + 금 굴레)를 어깨 뒤에 단 화염방사 거구, 세 개의 붉은 눈, 가슴 놀이기구 장식판,
//  등 연료통(약점 — RB_POINTS.rb_horse.tank), 앞팔 화염방사기(구멍 뚫린 냉각 덮개) · 뒷팔 붉은 집게
// =====================================================================================
const HR_D = { LU: 9, LL: 12, TH: 16, AU: 9, AL: 12, shZ: 15, hipZ: 6.5 };
function horse(r) {
  const D = HR_D;
  const mkLeg = () => {
    const U = pg(14, 10, 14, 7, 10, 7), u = U.s;
    box(u, -5, -9, -5, 5, -1, 5, (x, y, z) => y === -5 ? haz(x, z) : olive(x, y, z), 1);
    for (const z of [-5, 5]) rivet(u, 3, -3, z);
    const L = pg(22, 13, 16, 9, 13, 8), l = L.s;
    box(l, -3, -2, -4, 3, -1, 4, STEEL_D);
    box(l, -4, -9, -4, 3, -3, 4, iron, 1);
    box(l, 4, -9, -2, 5, -3, 1, (x, y) => y > -6 ? PISTON : CHROME);
    box(l, -6, -12, -6, 10, -10, 6, (x, y, z) => y === -12 ? 0x24221e : x >= 8 ? haz(x + y, z) : olive(x, y, z), 1);   // 큰 발
    for (let x = -4; x <= 8; x += 4) for (const z of [-6, 6]) rivet(l, x, -11, z);
    return { U, L };
  };
  const legF = mkLeg(), legB = mkLeg();
  // 몸통 (x -7..7, y 0..15, z -11..11) + 등 연료통 + 말머리
  const T = pg(34, 34, 30, 17, 1, 15), t = T.s;
  box(t, -5, 0, -7, 5, 3, 7, IRON, 1);
  box(t, -4, 4, -6, 4, 6, 6, (x, y, z) => (y + z) % 2 ? STEEL_D : IRON);
  box(t, -7, 7, -11, 7, 15, 11, olive, 2);
  for (let y = 9; y <= 13; y++) for (let z = -8; z <= 8; z++) t.set(8, y, z, (y === 9 || y === 13 || Math.abs(z) === 8) ? GOLD : (z + y) % 4 === 0 && (y === 11) ? BULBS[(z + 30) % BULBS.length] : carn(8, y, z));   // 가슴 장식판
  for (const z of [-5, 0, 5]) t.set(9, 11, z, AMBER);
  box(t, 8, 7, -6, 8, 7, 6, (x, y, z) => haz(z, y));
  for (const [y, z] of [[15, -11], [15, 11], [7, -11], [7, 11]]) rivet(t, 8, y, z);
  // 등 연료통 (약점): 굵은 원통 + 경고 띠 + 밸브
  cylY(t, -11, 0, 3.6, 6, 16, (x, y, z) => y === 9 || y === 13 ? haz(x + z, y) : y === 16 ? shade(0x7e3228, .7) : grime(x, y, z, pick(x, y, z, 0x7e3228, 0x682a22, 0x904036), RUST, .1, 3));
  box(t, -12, 17, -1, -10, 18, 0, STEEL); t.set(-11, 19, 0, 0x8a2a20);
  for (const y of [8, 14]) box(t, -8, y, -4, -8, y, 3, STEEL_D);
  cable(t, [-10, 16, 3], [-2, 15, 9], 2); cable(t, [-10, 7, -3], [-4, 5, -7], 1);
  box(t, 3, 16, 9, 6, 19, 12, iron, 1); for (let y = 16; y <= 19; y++) for (let z = 9; z <= 12; z++) t.set(7, y, z, (y + z) % 2 ? AMBER : 0x4a3a20);   // 어깨 경광등 상자
  // 말머리 (먼 쪽 어깨 위, 몸통에 고정): 목은 뒤에서 솟아 앞으로 굽고, 머리는 앞을 봄
  const HC = (x, y, z) => grime(x, y, z, pick(x, y, z, CARN_C, shade(CARN_C, .9), 0xe2d8c0, .2, .1), 0x8a7a60, .08, 6);
  const hz = -8;
  for (let i = 0; i <= 10; i++) { const x = -5 + Math.round(i * .5), y = 15 + i; box(t, x - 2, y, hz - 2, x + 2, y, hz + 2, HC); for (let z = hz - 1; z <= hz + 1; z++) t.set(x - 3, y, z, (i % 2) ? 0x8a3428 : 0x6e2a20); }   // 목 + 붉은 갈기
  box(t, -1, 22, hz - 2, 8, 27, hz + 2, HC, 2);                                            // 머리
  box(t, 6, 22, hz - 2, 9, 24, hz + 2, HC, 1);                                             // 주둥이
  t.set(9, 23, hz - 1, 0x2a2622); t.set(9, 23, hz + 1, 0x2a2622);                          // 콧구멍
  for (const z of [hz - 3, hz + 3]) { t.set(4, 25, z, 0x14100c); t.set(4, 26, z, EYE_D); }   // 눈
  for (const z of [hz - 2, hz + 1]) box(t, 0, 28, z, 1, 30, z + 1, HC);                    // 귀
  for (let i = 0; i < 6; i++) for (let z = hz - 1; z <= hz + 1; z++) t.set(-2 + (i >> 1), 27 - i, z, 0x8a3428);   // 앞머리 갈기
  for (let z = hz - 3; z <= hz + 3; z++) { t.set(5, 22, z, GOLD); t.set(2, 24, z, GOLD); }  // 굴레
  for (let y = 22; y <= 24; y++) for (const z of [hz - 3, hz + 3]) t.set(5 - (24 - y), y, z, GOLD);
  // 머리: 세 눈 로봇
  const Hh = pg(14, 14, 14, 7, 0, 7), h = Hh.s;
  box(h, -2, 0, -2, 2, 1, 2, STEEL_D);
  box(h, -4, 2, -5, 4, 9, 5, iron, 1);
  box(h, 5, 5, -4, 5, 7, 4, 0x14100c);
  for (const z of [-3, 0, 3]) { h.set(5, 6, z, EYE); h.set(6, 6, z, EYE_L); }
  for (let z = -3; z <= 3; z++) h.set(5, 3, z, z % 2 ? 0x2a2622 : STEEL_D);
  box(h, -2, 10, 3, -2, 12, 3, STEEL_D); h.set(-2, 13, 3, EYE);
  // 팔
  const mkU = front => { const P = pg(16, 11, 16, 8, 10, 8), s = P.s, oz = front ? 1 : -1; box(s, -2, -9, -2, 2, -6, 2, IRON, 1); box(s, -5, -6, -5, 5, 0, 5, (x, y, z) => z * oz === 5 && y > -5 ? haz(x + y, z) : olive(x, y, z), 2); for (const x of [-3, 3]) rivet(s, x, -1, oz * 5); return P; };
  const F = pg(14, 26, 14, 7, 25, 7), f = F.s;                                             // 화염방사기 (끝 = RB_POINTS.rb_horse.nozzle)
  box(f, -3, -4, -3, 3, -1, 3, IRON, 1);
  cylY(f, 0, 0, 4.4, -18, -5, (x, y, z, d) => d > 3.5 && (x + y + z) % 3 === 0 ? 0x14100c : y === -6 || y === -17 ? STEEL_D : olive(x, y, z));
  cylY(f, 0, 0, 2.4, -22, -19, (x, y, z, d) => y === -22 ? (d < 1.2 ? 0x0a0806 : 0x3a2a1a) : STEEL);
  f.set(2, -22, 0, 0xf08a30); f.set(-2, -22, 0, 0xf0b040);                                  // 점화 불씨
  cable(f, [-4, -3, 2], [-4, -15, 2], 1);
  const C = pg(24, 26, 14, 12, 25, 7), c = C.s;                                             // 붉은 집게
  box(c, -3, -4, -3, 3, -1, 3, IRON, 1);
  box(c, -4, -9, -4, 4, -5, 4, (x, y, z) => y === -7 ? haz(x, z) : iron(x, y, z), 1);
  const CL = (x, y, z) => grime(x, y, z, pick(x, y, z, 0x8a3226, 0x6e2a20, 0x9c3c2e), RUST_D, .1, 7);
  for (let i = 0; i <= 12; i++) { const a = i / 12 * 2.2; for (const sd of [-1, 1]) { const x = Math.round(sd * (1 + Math.sin(a) * 6)), y = -10 - Math.round((1 - Math.cos(a)) * 5) - Math.round(i * .4); box(c, x - 1, y, -2, x + 1, y, 2, i > 10 ? STEEL_L : CL); } }
  return rig(r, { ...D, height: (D.LU + D.LL + D.TH + 13) * H, shY: D.LU + D.LL + D.TH - 2, headY: D.TH,
    legF: { P: legF.U, joint: -1 }, shinF: { P: legF.L, joint: -1 }, legB: { P: legB.U, joint: -1 }, shinB: { P: legB.L, joint: -1 },
    torso: { P: T, joint: 15, far: 0 }, head: { P: Hh, joint: 0 },
    armF: { P: mkU(true), joint: -1 }, handF: { P: F, joint: -1 }, armB: { P: mkU(false), joint: -1 }, handB: { P: C, joint: -1 },
    brawl: { arm: .35, hand: 1.0, leg: .22 }, armSpread: .25 });
}

// ---------------------------------------------------------------- 전갈 로봇 (rb_scorpion — 2026-12-04 사용자 추가 요청)
// 회전 컵(놀이기구) 껍데기를 몸통으로 쓴 낮고 넓은 전갈: 등에 가죽 안장(뮤턴트 기수·주인공이 탐), 뒤에서 솟아 앞으로 굽은 마디 꼬리 + 금박 독침,
// 앞 집게 둘(팔 = 집게 팔, 손 = 붉은 집게), 옆 다리 셋씩(가운데 한 쌍만 움직이는 legF·legB, 나머지는 몸통에 고정). 꼬리 공격 = 몸통째 한 바퀴 회전(robotpark_foes.js)
const SC_D = { LU: 6, LL: 8, TH: 10, AU: 0, AL: 9, shZ: 8, hipZ: 10 };
function scorpion(r) {
  const D = SC_D, LH = D.LU + D.LL;
  // 움직이는 다리 한 쌍 (가운데): 바깥으로 벌어져 무릎이 솟았다가 바닥을 찍음
  const mkLeg = out => {
    const U = pg(12, 10, 16, 6, 9, 8), u = U.s;
    for (let i = 0; i <= 6; i++) box(u, -1, -i, out * Math.round(i * .7) - 1, 1, -i, out * Math.round(i * .7) + 1, i < 2 ? IRON : olive);
    rivet(u, 1, -2, out * 1);
    const L = pg(12, 12, 16, 6, 11, 8), l = L.s;
    for (let i = 0; i <= 8; i++) { const z = out * (Math.round(i * .5) + 0); box(l, -1, -i, z - 1, 1, -i, z + 1, i >= 7 ? STEEL_L : i === 4 ? haz(i, z) : iron(0, i, z)); }
    box(l, 0, 1, out * 1, 0, 1, out * 1, PISTON);
    return { U, L };
  };
  const legF = mkLeg(1), legB = mkLeg(-1);
  // 몸통: 회전 컵 껍데기 (x -14..13, y -4..8, z -10..10) + 고정 다리 둘씩 + 안장 + 꼬리
  const T = pg(52, 52, 44, 26, 16, 22), t = T.s;
  const SHELL = (x, y, z) => y >= 6 ? cream(x, y, z) : y === 5 ? GOLD : carn(x, y, z);
  ell(t, 0, 2, 0, 14.5, 6.5, 10.5, SHELL, (x, y) => y >= -3);
  box(t, -12, -4, -8, 11, -3, 8, IRON, 1);                                                       // 배판
  for (let x = -12; x <= 12; x++) for (const z of [-11, 11]) { t.set(x, 0, z, 0x2a2622); t.set(x, 1, z, 0x34302a); }   // 고무 범퍼 띠
  for (let x = -10; x <= 10; x += 4) for (const z of [-10, 10]) t.set(x, 3, z, BULBS[(x + 40) % BULBS.length]);          // 옆 전구 줄
  for (let z = -6; z <= 6; z++) for (let y = -2; y <= 3; y++) t.set(14, y, z, (y === -2 || y === 3) ? STEEL_D : haz(z, y)); // 앞 경고판
  for (const [x, z] of [[8, -8], [8, 8], [-8, -8], [-8, 8], [0, -9], [0, 9]]) rivet(t, x, 5, z);
  box(t, -9, 7, -6, -6, 9, 6, olive, 1); for (const z of [-4, 0, 4]) rivet(t, -6, 9, z);          // 꼬리 뿌리 덮개
  // 고정 다리 (앞·뒤 한 쌍씩): 몸 옆에서 바깥으로 솟았다가 바닥까지
  for (const x0 of [-9, 8]) for (const sd of [-1, 1]) {
    for (let i = 0; i <= 5; i++) box(t, x0 - 1, 1 + Math.round(i * .5), sd * (10 + i) - (sd < 0 ? 1 : 0), x0 + 1, 2 + Math.round(i * .5), sd * (10 + i) + (sd > 0 ? 1 : 0), olive);
    for (let y = 3; y >= -LH; y--) { const z = sd * (15 + Math.round((3 - y) * .18)); box(t, x0 - 1, y, z - 1, x0 + 1, y, z + 1, y < -LH + 2 ? STEEL_L : y === -4 ? haz(y, z) : iron(x0, y, z)); }
    rivet(t, x0 + 1, 3, sd * 15);
  }
  // 안장 (뮤턴트·주인공이 앉음): 가죽 + 크롬 손잡이
  box(t, -5, 8, -5, 4, 9, 5, (x, y, z) => y === 9 && (x + z) % 3 === 0 ? 0x3a2a1e : LEA, 1);
  box(t, -6, 10, -5, -5, 12, 5, LEA, 1);                                                         // 등받이
  for (const z of [-6, 6]) { box(t, 3, 9, z, 5, 9, z, CHROME); box(t, 5, 10, z, 5, 11, z, CHROME); }
  cable(t, [-9, 6, 9], [6, 4, 10], 1); cable(t, [-9, 6, -9], [6, 4, -10], 1);
  // 꼬리: 뒤에서 솟아 머리 위로 굽음 (마디마다 경고 띠 · 유압 막대) — [scorpanim] 몸통과 따로 두 토막(뿌리 A · 끝 B + 독침)으로 만들어
  //  꼬리 휘두르기 때 낮게 펴서 휘두름 (robotpark_foes.js rpPose가 e.scTail = [A 각도, B 각도]를 정함, 그리기는 model.drawExtra)
  //  tailSub: 몸통 좌표 그대로 칠하면 관절(R·J)이 원점인 격자에 들어감
  const tailSub = (w, h, d, ox, oy, oz, J) => { const g = new VoxGrid(w, h, d); return { g, s: new Sub(g, ox - J[0], oy - J[1], oz), o: [ox + .5, oy, oz + .5] }; };
  const TA = tailSub(20, 24, 11, 14, 6, 5, SC_TAIL.R), TB = tailSub(30, 20, 11, 5, 5, 5, SC_TAIL.J);
  const path = [[-13, 5, 3.6], [-17, 9, 3.4], [-20, 14, 3.2], [-21, 19, 3.0], [-20, 24, 2.9], [-16, 28, 2.8], [-11, 29.5, 2.6], [-6, 28, 2.5]];
  path.forEach(([cx, cy, rr], i) => { const f = (x, y, z, d) => d > .7 && i % 2 ? haz(x + y, z) : i % 2 ? olive(x, y, z) : iron(x, y, z); if (i <= 3) ell(TA.s, cx, cy, 0, rr - (i === 3 ? .4 : 0), rr - (i === 3 ? .4 : 0), rr - (i === 3 ? .4 : 0), f); if (i >= 3) ell(TB.s, cx, cy, 0, rr, rr, rr, f); });
  for (let i = 1; i < path.length; i++) { const [ax, ay] = path[i - 1], [bx, by] = path[i]; for (let k = 0; k <= 4; k++) { const u = k / 4; (i <= 3 ? TA : TB).s.set(Math.round(ax + (bx - ax) * u), Math.round(ay + (by - ay) * u), 4 - (i % 2), CHROME); } }
  cable(TA.s, [-12, 7, -3], [-20, 20, -3], 1);
  // 독침: 금박 원뿔 + 크롬 바늘 (앞 아래를 겨눔)
  for (let i = 0; i <= 5; i++) ell(TB.s, -3 + i * .3, 26 - i, 0, 2.6 - i * .35, 2.6 - i * .35, 2.6 - i * .35, (x, y, z) => i < 2 ? GOLD : CARN_R);
  for (let i = 0; i < 4; i++) TB.s.set(-1 + Math.round(i * .4), 20 - i, 0, STEEL_L);
  TB.s.set(-3, 27, 2, AMBER); TB.s.set(-3, 27, -2, AMBER);
  // 머리: 낮은 쇠 머리 + 붉은 눈 여럿
  const Hh = pg(14, 12, 18, 2, 4, 9), h = Hh.s;
  box(h, -1, -3, -6, 6, 4, 6, iron, 1);
  box(h, 7, -2, -4, 7, 3, 4, 0x14100c);
  for (const [y, z] of [[2, -3], [2, 3], [0, -1], [0, 1], [2, 0]]) { h.set(7, y, z, EYE); h.set(8, y, z, EYE_L); }
  for (const z of [-5, 5]) box(h, 6, -4, z, 8, -3, z, STEEL_L);                                   // 턱 송곳
  for (const z of [-6, 6]) rivet(h, 3, 4, z);
  // 집게 팔(앞으로 뻗음) + 붉은 집게
  const mkArm = out => { const P = pg(26, 8, 10, 2, 4, 5), s = P.s; box(s, 0, -2, -2, 17, 1, 2, (x, y, z) => x % 5 === 0 ? STEEL_D : olive(x, y, z), 1); box(s, 4, 2, -1, 14, 2, 0, (x) => x < 9 ? PISTON : CHROME); rivet(s, 16, 1, out * 2); return P; };
  const mkClaw = () => {
    const P = pg(30, 14, 12, 2, 7, 6), c = P.s;
    const CL = (x, y, z) => grime(x, y, z, pick(x, y, z, 0x8a3226, 0x6e2a20, 0x9c3c2e), RUST_D, .1, 7);
    box(c, 15, -3, -3, 19, 3, 3, CL, 1);
    for (let i = 0; i <= 7; i++) { const x = 20 + i, a = Math.sin(i / 7 * 1.6) * 2; box(c, x, Math.round(1 + a), -2, x, Math.round(3 + a * .4), 2, i > 5 ? STEEL_L : CL); box(c, x, Math.round(-3 - a * .4), -1, x, Math.round(-1 - a * .6), 1, i > 5 ? STEEL_L : CL); }
    return P;
  };
  const model = rig(r, { ...D, height: 1.35, shY: LH + 3, headY: 1, headX: 14,
    legF: { P: legF.U, joint: -1 }, shinF: { P: legF.L, joint: -1 }, legB: { P: legB.U, joint: -1 }, shinB: { P: legB.L, joint: -1 },
    torso: { P: T, joint: 8, far: -3 }, head: { P: Hh, joint: -2 },
    armF: { P: mkArm(1), joint: 0 }, handF: { P: mkClaw(), joint: 0 }, armB: { P: mkArm(-1), joint: 0 }, handB: { P: mkClaw(), joint: 0 },
    brawl: { arm: 0, hand: 0, leg: .05 }, armSpread: .12, legSpread: 0, opts: { scorp: true } });
  // [scorpanim] 꼬리 두 토막: 몸통(torso)에 붙여 그림 (몸통이 떨어져 나가면 같이 안 그림)
  const mA = meshGrid(r, TA.g, H, TA.o, { ao: true }).mesh, mB = meshGrid(r, TB.g, H, TB.o, { ao: true }).mesh;
  model.scTail = true;
  model.drawExtra = (e, rr, root, tint) => {
    if (!e.parts.torso.alive) return;
    scTailMats(e, root, TMA, TMB);
    const sp = e.splatFor?.('torso');
    rr.drawMesh(mA, TMA, tint, 0, 1, sp); rr.drawMesh(mB, TMB, tint, 0, 1, sp);
  };
  return model;
}
// [scorpanim] 꼬리 관절 (몸통 복셀 좌표): R = 뿌리(몸통에 붙는 곳), J = 가운데 마디, tip = 독침 끝(J 기준, 복셀)
export const SC_TAIL = { R: [-12, 6], J: [-21, 19], tip: [21, -2] };
const TMA = mat4.create(), TMB = mat4.create();
// 꼬리 두 토막의 월드 행렬 (e.scTail = [뿌리 각도, 끝 각도], 0이면 원래대로 머리 위로 굽은 꼬리)
export function scTailMats(e, root, outA, outB) {
  const [a, b] = e.scTail ?? [0, 0], R = SC_TAIL.R, J = SC_TAIL.J;
  e.partMatrix('torso', root, outA);
  mat4.translate(outA, R[0] * H, R[1] * H, 0); mat4.rotateZ(outA, a);
  mat4.copy(outB, outA); mat4.translate(outB, (J[0] - R[0]) * H, (J[1] - R[1]) * H, 0); mat4.rotateZ(outB, b);
}

// 부위 안 지점 (m, 배율 1) — robotpark_foes.js가 부위 행렬로 월드 위치를 구함
export const RB_POINTS = {
  rb_skull: { muzzle: ['handF', [0, -20 * H, 0]], eye: ['head', [5 * H, 8 * H, 0]] },
  rb_drill: { tip: ['handF', [0, -17 * H, 0]], tipB: ['handB', [0, -17 * H, 0]], eye: ['head', [5 * H, 6 * H, 0]] },
  rb_drone: { claw: ['shinF', [0, -8 * H, 0]], eye: ['torso', [7 * H, 4.5 * H, 0]] },
  rb_horse: { nozzle: ['handF', [0, -23 * H, 0]], tank: ['torso', [-11 * H, 11 * H, 0]], eye: ['head', [5 * H, 6 * H, 0]] },
  mt_welder: { nozzle: ['handF', [4.5 * H, -19 * H, 0]] },          // 뮤턴트 손: 원점 = 팔꿈치, 주먹 밑 = -AL(9)칸
  mt_riveter: { muzzle: ['handF', [0, -22 * H, 0]] },
  mt_remote: { antenna: ['handF', [10 * H, -10 * H, 0]] },
  rb_scorpion: { sting: ['torso', [-1 * H, 18 * H, 0]], eye: ['head', [8 * H, 1 * H, 0]], claw: ['handF', [26 * H, 0, 0]] },
};

export const ROBOTPARK_BUILDERS = {
  mt_brawler: r => mutant(r, { build: 'n', bare: true, mouth: 'snarl' }),   // [mutflesh] bare = 맨발
  mt_welder:  r => mutant(r, { build: 'n', head: goggles, torso: gasTank, toolF: toolTorch, mouth: 'snarl' }),
  mt_brute:   r => mutant(r, { build: 'big', toolF: toolMeatArm, bare: true, mouth: 'snarl' }),
  mt_skinny:  r => mutant(r, { build: 'lean', lean: true, bare: true, torso: backTubes, mouth: 'snarl' }),
  mt_wrench:  r => mutant(r, { build: 'n', toolF: toolWrench }),
  mt_remote:  r => mutant(r, { build: 'n', head: goggles, toolF: toolRemote, brawl: { arm: .5, hand: 1.3, leg: .24 } }),
  mt_riveter: r => mutant(r, { build: 'n', toolF: toolRiveter, mouth: 'frown' }),
  rb_skull: skull, rb_drill: drill, rb_drone: drone, rb_horse: horse, rb_scorpion: scorpion,
};
// [beast] 고철 짐승(chars_beast.js)이 같은 고물 로봇 틀을 씀
export { pg, rig, box, cylY, discZ, rivet, cable, metal, haz };
