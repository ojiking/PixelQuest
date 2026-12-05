// [beast] 고철 짐승 — 챕터 6 대공동의 중립 중장갑 병기 (2026-12-05 사용자: "고철 짐승도 만들어줘")
//  원화 docs/art/chapter6/beast/beast_a.webp (A안): 찌그러진 승용차 앞부분을 통째로 용접한 몸통(바랜 올리브 보닛·동그란 전조등·라디에이터 그릴),
//  앞유리 틈의 붉은 눈 하나, 이빨처럼 뼈를 박은 범퍼, 사슬에 매단 해골·소뼈, 어깨 경고 줄무늬 철판,
//  양팔 = 탄띠 달린 회전 기관총(쌍기관총), 머리 자리 = 붉은 탄두 여섯 개의 미사일 상자, 등 = 해골 표시 붉은 연료통(약점, 새는 기름) + 배기관 둘,
//  유압 피스톤(바랜 노랑) 두 다리, 뼈 발톱 큰 발
//  뼈대는 로봇 공장 로봇과 같은 rig(chars_robotpark.js) — 부위 이름이 같아 판정·절단·기름 고어가 그대로 됨
//  BS_POINTS: AI가 쓰는 지점(총구 둘·미사일 상자·연료통·눈·배기관) — scrap_beast.js
import { H, pick, grime, shade } from './chars_hd.js';
import { hash3 } from './voxel.js';
import { pg, rig, box, cylY, discZ, rivet, cable, metal, haz } from './chars_robotpark.js';

// ---------------------------------------------------------------- 색 — 로봇 공장 로봇(바랜 올리브)과 다르게: 녹슨 검은 쇳빛 차체 + 붉은 연료통 + 뼈
const BODY = 0x3e3a36, BODY_D = 0x2c2926, BODY_L = 0x55504a;   // 그을린 검은 쇳빛 차체
const RUST = 0x7a4a2c, RUST_D = 0x553220, IRON = 0x5a5652, STEEL = 0x8a8e92, STEEL_D = 0x5c6064, STEEL_L = 0xc0c4c4;
const TANK = 0x8c3428, TANK_D = 0x6a2820;                // 탁한 빨강 연료통
const PISTON = 0xb08e34, CHROME = 0xaaa69c;
const BONE = 0xcdbf9e, BONE_D = 0x9e9070;
const GLASS = 0x141614, LAMP = 0xc8b878, EYE = 0xff2a18, EYE_L = 0xff9070, WARHEAD = 0xb02a1e;
const BELT = 0xa08a3a, BELT_D = 0x6e5e28, SOOT = 0x1e1b18;
const body = (x, y, z) => grime(x, y, z, grime(x, y, z, pick(x, y, z, BODY, BODY_D, BODY_L, .25, .12), hash3(x, z, y) < .5 ? RUST : RUST_D, .22, 21), 0x6a5a48, .04, 23);   // 녹 얼룩이 많은 검은 철판
const rust = metal(RUST, .05, 12), iron = metal(IRON, .1, 13), steel = metal(STEEL, .1, 14);
const tank = (x, y, z) => grime(x, y, z, pick(x, y, z, TANK, TANK_D, shade(TANK, 1.1)), RUST_D, .1, 15);

// 치수 (복셀): 허벅지 LU · 정강이+발 LL · 몸통 TH · 총 받침 AU · 기관총 AL · 받침 깊이 shZ · 엉덩이 깊이 hipZ
//  실루엣: 가로로 길고 낮게 웅크린 코뿔소·불도그 — 몸통이 다리보다 훨씬 앞뒤로 길고(약 2.9 m) 넓음(약 2 m), 짧고 굵은 새 다리(무릎이 뒤로 꺾임),
//  팔 없음(기관총은 턱 아래), 등에 솟은 혹 위 미사일 상자 — 서 있는 사람 꼴인 로봇 공장 로봇과 한눈에 다르게
const D = { LU: 10, LL: 12, TH: 28, AU: 3, AL: 22, shZ: 6, hipZ: 12 };

function leg() {
  // 허벅지: 엉덩이에서 뒤아래로 비스듬한 굵은 장갑 덩어리 (무릎이 뒤로 튀어나옴)
  const U = pg(30, 16, 24, 17, 14, 12), u = U.s;
  for (let y = -10; y <= -1; y++) { const c = Math.round((y + 1) * .7); box(u, c - 7, y, -8, c + 6, y, 8, (x, yy, z) => yy === -5 && x > c ? PISTON : rust(x, yy, z)); }
  discZ(u, -8, -10, -9, 9, 4.2, (x, y, z, d) => d < 1.4 ? STEEL_L : d < 2.6 ? STEEL_D : iron(x, y, z));   // 뒤로 튀어나온 무릎 바퀴
  for (const z of [-8, 8]) rivet(u, -2, -3, z);
  // 정강이: 무릎(뒤)에서 앞아래로 + 노란 유압 + 아주 큰 발 + 뼈 발톱
  const L = pg(38, 16, 30, 17, 15, 15), l = L.s;
  for (let y = -10; y <= -1; y++) { const c = -7 + Math.round((-y) * .75); box(l, c - 4, y, -6, c + 4, y, 6, (x, yy, z) => x === c + 4 && yy > -8 ? PISTON : iron(x, yy, z)); }
  box(l, -9, -13, -11, 12, -11, 11, (x, y, z) => y === -13 ? SOOT : body(x, y, z), 1);      // 넓은 발판
  for (const z of [-9, -2, 5]) for (let i = 0; i < 6; i++) { const x = 13 + i, y = -11 - Math.round(i * i * .1); box(l, x, y - 1, z, x, y, z + 3, i > 4 ? BONE_D : BONE); }   // 뼈 발톱 셋
  for (let i = 0; i < 4; i++) box(l, -9 - i, -12, -2, -9 - i, -11, 2, i === 3 ? BONE_D : BONE);   // 뒤꿈치 발톱
  return { U, L };
}

function hull() {
  // 몸통 (x -30..28, y -4..34, z -19..19): 골반 → 아래로 처진 앞 차체(앞 = +x) → 등의 혹 → 꼬리 쪽 연료통
  const T = pg(62, 42, 40, 31, 5, 20), t = T.s;
  box(t, -7, -2, -12, 7, 3, 12, IRON, 1);                                                   // 골반 + 엉덩이 관절
  // 몸통 덩어리: 길이 방향으로 높이가 변하는 단면 (앞은 낮고 가운데 혹이 높음)
  for (let x = -24; x <= 22; x++) {
    const u = (x + 24) / 46, top = Math.round(13 + Math.sin(u * Math.PI * .95 + .15) * 13), bot = x > 4 ? 2 + Math.round((x - 4) * .3) : 2, w = Math.round(17 - Math.abs(u - .45) * 8);
    for (let y = bot; y <= top; y++) for (let z = -w; z <= w; z++) {
      const r = Math.max(0, (y - top + 4)) + Math.max(0, Math.abs(z) - w + 3);   // 위 모서리 둥글게
      if (r > 5 && Math.abs(z) > w - 3 && y > top - 3) continue;
      t.set(x, y, z, body(x, y, z));
    }
  }
  // 앞: 찌그러진 차 앞부분(보닛·그릴·전조등) + 뼈를 박은 범퍼 (x 22..28, 낮게)
  box(t, 22, 7, -15, 25, 16, 15, (x, y, z) => y === 16 ? BODY_D : body(x, y, z), 1);
  for (let y = 8; y <= 13; y++) for (let z = -8; z <= 8; z++) t.set(26, y, z, (y % 2 === 0 || Math.abs(z) === 8) ? STEEL_D : SOOT);   // 라디에이터 그릴 (입처럼)
  for (const zc of [-12, 12]) for (let y = 10; y <= 14; y++) for (let z = zc - 2; z <= zc + 2; z++) if (Math.hypot(y - 12, z - zc) < 2.3) t.set(26, y, z, Math.hypot(y - 12, z - zc) < 1.3 ? LAMP : STEEL);   // 전조등
  box(t, 26, 4, -18, 29, 7, 18, (x, y, z) => (z + 18) % 9 < 2 ? STEEL_D : steel(x, y, z), 1);   // 범퍼 (몸통보다 넓게)
  for (let z = -16; z <= 16; z += 4) for (let i = 0; i < 5; i++) t.set(29 + (i > 2 ? 1 : 0), 7 + i, z, i > 3 ? BONE_D : BONE);   // 범퍼 위로 솟은 뼈 엄니
  for (let z = -15; z <= 15; z += 3) for (let i = 0; i < 4; i++) t.set(28, 3 - i, z, i > 2 ? BONE_D : BONE);    // 범퍼 아래 뼈 이빨
  // 이마: 보닛 위 앞유리 틈 + 붉은 외눈 (BS_POINTS.eye)
  box(t, 18, 17, -10, 21, 20, 10, (x, y) => y === 20 ? BODY_D : GLASS);
  for (const [dy, dz, c] of [[0, 0, EYE], [0, 1, EYE], [1, 0, EYE_L], [1, 1, EYE], [-1, 0, 0x8a1208]]) t.set(22, 18 + dy, dz, c);
  for (let z = -11; z <= 11; z++) t.set(22, 21, z, z % 3 ? RUST_D : IRON);               // 눈썹 철판
  // 어깨 장갑: 앞다리 위로 둥글게 부푼 두꺼운 판 + 가시 볼트
  for (const sd of [-1, 1]) {
    for (let x = -4; x <= 18; x++) for (let y = 6; y <= 24; y++) { const d = Math.hypot((x - 7) / 11, (y - 15) / 9); if (d < 1) for (let k = 0; k < 3; k++) t.set(x, y, sd * (17 + k), k === 2 && d > .8 ? RUST_D : body(x, y, sd * (17 + k))); }
    for (const [x, y] of [[2, 20], [10, 21], [14, 13], [0, 11]]) { t.set(x, y, sd * 20, STEEL); t.set(x, y, sd * 21, STEEL_L); }
    box(t, -20, 3, sd * 15, 18, 5, sd * 18, (x, y, z) => (x >> 2) % 2 ? RUST_D : body(x, y, z));   // 아래로 처진 옆 치마 철판
  }
  // 사슬 + 해골 (옆구리)
  for (const sd of [-1, 1]) for (const x0 of [-10, 4]) { for (let y = 3; y >= -3; y--) t.set(x0, y, sd * 18, y % 2 ? STEEL : STEEL_D); box(t, x0 - 1, -6, sd * 18 - 1, x0 + 1, -4, sd * 18 + 1, (x, y) => y === -5 && x === x0 + 1 ? SOOT : BONE); }
  // 등 꼬리 쪽 연료통 (약점 — BS_POINTS.tank): 가로(z축) 큰 원통 + 띠 + 해골 표시 + 새는 꼭지
  discZ(t, -26, 16, -13, 13, 7, (x, y, z, d) => Math.abs(z) === 13 || Math.abs(z) === 6 ? (d > 6 ? STEEL_D : IRON) : tank(x, y, z));
  for (let y = 13; y <= 19; y++) for (let z = -3; z <= 3; z++) { const sk = (y === 17 && Math.abs(z) === 1) || (y === 14 && z === 0); if (Math.abs(z) + Math.abs(y - 16) < 4.2) t.set(-33, y, z, sk ? TANK_D : BONE); }
  box(t, -31, 9, 3, -30, 10, 4, STEEL_D); t.set(-31, 8, 3, 0xd08a2a); t.set(-31, 7, 3, 0xb06a1a);
  for (const [y, z] of [[22, -10], [22, 10], [10, 0]]) cable(t, [-20, y, z], [-24, y + 1, z], 2, 0x6e4a2a);
  // 배기관 둘: 혹 뒤에서 위로 (BS_POINTS.pipe)
  for (const z of [-7, 6]) box(t, -16, 26, z, -15, 36, z + 1, (x, y) => y > 34 ? SOOT : y % 4 === 0 ? STEEL_D : RUST);
  return T;
}

function pod() {   // 등 혹 위 미사일 상자 (머리 부위 — 젖히며 쏨, BS_POINTS.pod 앞면)
  const P = pg(22, 14, 22, 11, 1, 11), p = P.s;
  box(p, -3, 0, -3, 3, 1, 3, STEEL_D);
  box(p, -9, 2, -8, 7, 10, 8, (x, y, z) => y === 10 && ((x + z) >> 1) % 2 ? STEEL_D : iron(x, y, z), 1);
  for (const y of [4, 8]) for (const z of [-5, -1, 3]) {
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) p.set(8, y + dy, z + dz, Math.abs(dz) + Math.abs(dy) === 2 ? IRON : SOOT);
    p.set(9, y, z, WARHEAD); p.set(8, y, z, WARHEAD);
  }
  for (const z of [-8, 8]) box(p, -7, 3, z, 5, 9, z, (x, y) => ((x + y) >> 1) % 2 ? RUST : RUST_D);
  return P;
}

function mount() {   // 기관총 받침 (배 아래의 짧은 관절 — 팔처럼 보이지 않게 몸통 안쪽에 숨음)
  const P = pg(12, 6, 12, 6, 5, 6), s = P.s;
  box(s, -3, -4, -3, 3, -1, 3, IRON, 1);
  return P;
}
function minigun(front) {   // 탄띠 달린 회전 기관총 (턱 아래, 아래 = 총구, BS_POINTS.gunF/gunB)
  const G = pg(18, 28, 18, 9, 27, 9), g = G.s;
  box(g, -3, -4, -3, 3, -1, 3, IRON, 1);
  cylY(g, 0, 0, 4.4, -10, -5, (x, y, z) => (y === -8 ? STEEL_D : RUST_D));
  for (const y of [-14, -21]) cylY(g, 0, 0, 3.6, y, y, (x, yy, z) => pick(x, yy, z, STEEL_D, IRON, STEEL));
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, bx = Math.round(Math.cos(a) * 2.3), bz = Math.round(Math.sin(a) * 2.3); for (let y = -23; y <= -11; y++) g.set(bx, y, bz, y === -23 ? 0x0e0c0a : STEEL); }
  cylY(g, 0, 0, 1, -22, -11, () => STEEL_D);
  const oz = front ? 1 : -1;
  for (let i = 0; i <= 10; i++) { const y = -8 + Math.round(i * .3), x = -4 - Math.round(Math.sin(i / 10 * Math.PI) * 3), z = oz * (4 + Math.round(i * .25)); g.set(x, y, z, i % 2 ? BELT : BELT_D); g.set(x, y - 1, z, BELT_D); }
  return G;
}

export function scrapBeast(r) {
  const LF = leg(), LB = leg();
  return rig(r, { ...D, height: (D.LU + D.LL + D.TH + 8) * H, shY: D.LU + D.LL - 3, headY: D.TH - 2, headX: 4,
    legF: { P: LF.U, joint: -1 }, shinF: { P: LF.L, joint: -1 }, legB: { P: LB.U, joint: -1 }, shinB: { P: LB.L, joint: -1 },
    torso: { P: hull(), joint: 34, far: 0 }, head: { P: pod(), joint: 0 },
    armF: { P: mount(), joint: -1 }, handF: { P: minigun(true), joint: -1 }, armB: { P: mount(), joint: -1 }, handB: { P: minigun(false), joint: -1 },
    brawl: { arm: 1.5, hand: 0, leg: .05 }, armSpread: .0, legSpread: .14, opts: { beast: true } });
}

// AI가 쓰는 부위 안 지점 (m, 배율 1)
export const BS_POINTS = {
  gunF: ['handF', [0, -23 * H, 0]], gunB: ['handB', [0, -23 * H, 0]],
  pod: ['head', [9 * H, 6 * H, 0]], tank: ['torso', [-28 * H, 16 * H, 0]], eye: ['torso', [22 * H, 18 * H, 0]], pipe: ['torso', [-15.5 * H, 36 * H, -6.5 * H]],
};
export const BEAST_BUILDERS = { scrap_beast: scrapBeast };
