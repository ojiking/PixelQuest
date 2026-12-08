// 지옥 나이트클럽(다음 스테이지) 캐릭터 — 고밀도 복셀 모델 (복셀 4.5cm, chars_hd.js 틀 사용)
// 기준 원화: docs/art/nightclub/ (결정 사항은 README.md)
//  채찍 여전사 셋  c1_whip_women.webp — 빨간 모히칸(마른 체형) · 흰 단발(근육질) · 검은 레게(떡대)
//      'whip_mohawk' / 'whip_bob' / 'whip_dreads'. 가시 박힌 강철·가죽 비키니, 가시 목걸이, 징 박힌 건틀릿,
//      찢어진 망사 스타킹, 무릎까지 오는 가시 장화, 번진 검은 화장 + 미친 눈(핏발·풀린 눈동자) — '광기'가 중요(사용자)
//      채찍은 게임의 휘어지는 무기(FLEX)로 손에 붙음: 이 파일의 NC_FLEX.nc_whip (검은 가죽 채찍, 손잡이 모델 'nc_whip_handle')
//  전류 폭탄수     c3_shock_bomber.webp — 'shocker': 자홍색 산발, 이마의 고글, 파랗게 빛나는 전류 폭탄 띠(탄띠). 던지는 폭탄 'shock_bomb'
//  애완 인간돼지   v2_pets_b.webp — 'bigpig'(입마개 철망) / 'bigpig_ring'(코뚜레+사슬): 육포 공장 인간돼지 네 발 뼈대(chars_humanpig.js)를
//      뚱뚱한 변종으로 그대로 쓰고 가죽 마구·가시 목걸이·채찍 자국·징 박힌 손목·발목 띠를 덧칠 → actor.crawlPose 그대로 동작
//  보스 지옥 나이트클럽 여왕  v2_boss_d.webp (+ 동작 v3_boss_act_a/b) — 'queen': 거대한 근육질 여자, 엄청나게 큰 엉덩이·굵은 허벅지,
//      용접 마스크형 강철 투구(붉게 빛나는 유리 창, 눈 안 보임) + 가시 왕관, 등 배터리(파란 전지)와 투구를 잇는 붉은 케이블,
//      가시 어깨 갑옷, 사슬 달린 가시 강철 비키니, 해골 허리판·마구 끈, 큰 가시 장화, 길고 사나운 붉은 머리.
//      무기 = 긴 쇠사슬 끝의 가시 철구: 철구 'queen_ball' + 사슬 고리 'queen_chain_link' (AI가 drawQueenFlail로 그림 — 아래 QUEEN_FLAIL 참고)
//  춤추는 손님 둘   v7_latex_dancers.webp — 'dancer_m' / 'dancer_f': 온몸을 검은 라텍스로 감싼 클럽 손님(남: 떡대, 여: 늘씬 + 두건 위로 솟은 포니테일)
//      배경 군중으로 많이 그리므로 장식을 적게 (보통 사람 부위 구조 → 절차적 춤 자세 가능)
// 부위 이름(head, torso, armF/B, handF/B, legF/B, shinF/B)은 다른 적과 같음 → 판정·절단·핏자국 그대로 동작.
import { VoxGrid, meshGrid, hash3 } from './voxel.js';
import { mat4 } from './math.js';
import { H, shade, pick, tone, grime, mul, recolor, Sub, ell, rbox, faceBase, torsoShape, armShape, legShape, assemble } from './chars_hd.js';
import { buildHumanpig } from './chars_humanpig.js';
import { NIGHTCLUB_CROWD } from './config.js';

// ---------------------------------------------------------------- 공통 색
const LEA = 0x2a2426, LEA_D = 0x1a1618, LEA_L = 0x433a3c;          // 검은 가죽
const STEEL = 0x8a8e92, STEEL_D = 0x5c6064, STEEL_L = 0xc4c8ca, TIP = 0xe4e6e4;
const STUD = 0xa8a69e, STUD_L = 0xcfcdc4;
const RUST = 0x84543a, RUST_K = 0x47382e;
const IRON = 0x6e6660;                                               // 여왕 투구·철구: 녹슨 쇳빛
const NET = 0x3a2a2a;                                                // 망사 실
const MAKEUP = 0x16101a, MAKEUP_S = 0x2a1e2c;                        // 번진 검은 화장
const GLOW = [0x9af4ff, 0x52c8ff, 0x2a8cff];                         // 파랗게 빛나는 전류 (밝은 → 어두운)
const WELT = [0x8e4a40, 0x76403a, 0x9e5a4e];                         // 채찍 자국 (피보다 탁하게)
const skinT = c => (x, y, z) => pick(x, y, z, c, shade(c, .9), shade(c, 1.07), .2, .1);
const leather = (x, y, z) => pick(x, y, z, LEA, LEA_D, LEA_L, .22, .12);
const steel = (x, y, z) => pick(x, y, z, STEEL, STEEL_D, STEEL_L, .2, .12);
const metal = (x, y, z) => grime(x, y, z, grime(x, y, z, pick(x, y, z, IRON, shade(IRON, .88), shade(IRON, 1.12), .22, .1), RUST, .14, 3), RUST_K, .05, 17);
const stud = (g, x, y, z) => g.set(x, y, z, hash3(x, y, z) < .5 ? STUD : STUD_L);
const surf = (g, x, y, z) => g.get(x, y, z) >= 0 && (g.get(x + 1, y, z) < 0 || g.get(x - 1, y, z) < 0 || g.get(x, y + 1, z) < 0 || g.get(x, y - 1, z) < 0 || g.get(x, y, z + 1) < 0 || g.get(x, y, z - 1) < 0);

// 원뿔 가시: 밑면 중심 (x,y,z), 방향 d(아무 방향), 길이 len, 밑면 반지름 r0 — 끝 30%는 밝은 쇳빛
function cone(g, x, y, z, d, len, r0, c = STEEL, ct = TIP) {
  const l = Math.hypot(...d), dx = d[0] / l, dy = d[1] / l, dz = d[2] / l, R = Math.ceil(r0) + 1;
  for (let k = -R; k <= Math.ceil(len) + R; k++) for (let j = -R - len; j <= R + len; j++) for (let i = -R - len; i <= R + len; i++) {
    const px = x + i, py = y + j, pz = z + k;
    const vx = i, vy = j, vz = k, t = vx * dx + vy * dy + vz * dz;
    if (t < -.4 || t > len) continue;
    const rr = Math.hypot(vx - dx * t, vy - dy * t, vz - dz * t), rad = r0 * (1 - Math.max(0, t) / len) + .35;
    if (rr <= rad) g.set(px, py, pz, t > len * .68 ? ct : t < len * .25 ? shade(c, .82) : c);
  }
}
// 사슬: 점들을 잇는 선 위에 고리를 번갈아 (밝은 테·어두운 구멍) 그림
function chainLine(g, pts, c = STEEL, cd = STEEL_D) {
  let n = 0;
  for (let p = 1; p < pts.length; p++) {
    const [x0, y0, z0] = pts[p - 1], [x1, y1, z1] = pts[p], m = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)) || 1;
    for (let i = 0; i < m; i++, n++) {
      const x = Math.round(x0 + (x1 - x0) * i / m), y = Math.round(y0 + (y1 - y0) * i / m), z = Math.round(z0 + (z1 - z0) * i / m);
      g.set(x, y, z, n % 3 === 1 ? cd : c);
    }
  }
}
// 격자를 사방으로 넓힌 새 격자 (가시·갑옷 자리) — 팔 격자는 위(어깨 관절)로는 못 넓힘
function widen(a, L, R, B, Z) {
  const g = new VoxGrid(a.g.w + L + R, a.g.h + B, a.g.d + 2 * Z);
  for (let z = 0; z < a.g.d; z++) for (let y = 0; y < a.g.h; y++) for (let x = 0; x < a.g.w; x++) { const c = a.g.get(x, y, z); if (c >= 0) g.set(x + L, y + B, z + Z, c); }
  const px = a.px + L, py = a.py + B, pz = a.pz + Z;
  return { g, s: new Sub(g, px, py, pz), W: a.W, D: a.D, px, py, pz };
}
// 다리 격자를 뒤(x0)·옆(z)으로 넓힘 → assemble legO를 [원래 x + bx, D/2 + pz]로
function padLeg(g0, bx, pz) {
  const g = new VoxGrid(g0.w + bx, g0.h, g0.d + 2 * pz);
  for (let z = 0; z < g0.d; z++) for (let y = 0; y < g0.h; y++) for (let x = 0; x < g0.w; x++) { const c = g0.get(x, y, z); if (c >= 0) g.set(x + bx, y, z + pz, c); }
  return { g, s: new Sub(g, bx, 0, pz) };
}
// 머리 격자: 아래로 dy칸 여유 (늘어진 머리카락), 원점은 뱀돌이 얼굴 좌표 기준
function headGrid(w, h, d, dx, dy, dz) {
  const g = new VoxGrid(w, h, d), s = new Sub(g, dx, dy, dz);
  return { g, s, origin: [12.5 + dx, dy, 9 + dz] };
}
// 몸통 격자: 아래 down칸·뒤 dx칸·옆 pz칸 여유
function torsoGrid(P, dx = 5, up = 20, pz = 5, down = 3, front = 7) {
  const X = P.X ?? 10, TH = P.TH ?? 9, D = P.D ?? 18;
  const g = new VoxGrid(X + dx + front, TH + up + down, D + 2 * pz), s = new Sub(g, dx, down, pz);
  return { g, s, origin: [X / 2 + dx, down, D / 2 + pz], joint: TH - 1 + down, far: down };
}
// 몸 앞면(+x)에서 처음 만나는 복셀의 x
const frontX = (g, y, z, x0 = 40, x1 = -20) => { for (let x = x0; x >= x1; x--) if (g.get(x, y, z) >= 0) return x; return -99; };

// =====================================================================================
// 미친 얼굴 (여전사·폭탄수 공용): 번진 검은 화장, 핏발 선 흰자, 바늘구멍 같은 동공 / 풀린 눈, 미친 웃음
// o.eyes: 'manic'(바늘구멍 동공) | 'glazed'(위로 풀린 눈) — o.mouth: faceBase 입 모양
// =====================================================================================
function madFace(s, o) {
  const skin = o.skin;
  faceBase(s, { skin, mouth: o.mouth ?? 'grin', brow: 0x140c0a, cranium: o.cranium ?? 3, eyeH: 3, eyeY: 3, angry: o.angry ?? true, earring: STEEL_L, scalp: o.scalp });
  // 눈: 흰자를 크게(3x3) + 핏발 + 동공
  for (const [z0, side] of [[4, 0], [11, 1]]) {
    s.fill(17, 3, z0, 17, 5, z0 + 2, 0xf4eee6);
    const pz = z0 + (side ? 0 : 2);                                                    // 동공이 서로 다른 쪽을 봄 (사시 — 미친 눈)
    if (o.eyes === 'glazed') { s.set(17, 5, z0 + 1, 0x2a1a14); s.set(17, 5, pz, 0x2a1a14); }   // 눈동자가 위로 풀림
    else s.set(17, 4, z0 + 1, 0x0a0606);                              // 바늘구멍 동공 (가운데 한 점)
    s.set(17, 3, z0 + (side ? 2 : 0), 0xd0706a); s.set(17, 5, z0 + (side ? 0 : 2), 0xd88a80);   // 핏발
  }
  // 번진 아이섀도: 눈 둘레를 검게 + 아래로 흘러내린 눈물 자국 (번진 화장)
  for (const z0 of [3, 10]) for (let y = 2; y <= 7; y++) for (let z = z0; z <= z0 + 4; z++) {
    const c = s.get(17, y, z); if (c === 0xf4eee6 || c === 0x0a0606 || c === 0x2a1a14 || c === 0xd0706a || c === 0xd88a80) continue;
    if (y >= 6 && hash3(z, y, 5) < .3) continue;
    if (s.get(17, y, z) >= 0 && s.get(18, y, z) < 0) s.set(17, y, z, y >= 6 ? MAKEUP_S : MAKEUP);
  }
  for (const [z, n] of [[4, 4], [6, 3], [12, 5], [13, 2]]) for (let i = 1; i <= n; i++) recolor(s, 17, 3 - i, z, i === n ? MAKEUP_S : MAKEUP);   // 흘러내린 마스카라 줄
  // 입술: 검붉게 번짐
  for (let z = 4; z <= 13; z++) { const c = s.get(17, 4, z); if (z >= 5 && z <= 12 && c >= 0 && c !== MAKEUP && hash3(z, 4, 9) < .4) s.set(17, 0, z, 0x3a1622); }
  if (o.paint) for (const [y, z] of o.paint) recolor(s, 17, y, z, 0x8a2a2a);         // 얼굴 칼자국 (폭탄수)
}

// =====================================================================================
// 채찍 여전사 (공용 틀) — V: { skin, build: 'lean' | 'ath' | 'stocky', hair(s), eyes, mouth }
// =====================================================================================
const BUILD = {
  lean:   { SK: { THn: 9, AU: 7, AL: 9, LU: 8, LL: 10, shZ: 10.5, hipZ: .18, shUp: 3 }, T: { X: 9, TH: 9, D: 16, chestY: [5, 6] },
            A: { W: 8, D: 8, AH: 16, f1: 4, w1: 6, fo1: 8, b1: 11 }, L: { Wx: 12, D: 8, LH: 18, boot1: 9, toe: 11, px0: 1, px1: 8, sole: 2 } },
  ath:    { SK: { THn: 9, AU: 7, AL: 9, LU: 8, LL: 10, shZ: 11.5, hipZ: .2, shUp: 3 }, T: { X: 10, TH: 9, D: 18, chestY: [5, 6] },
            A: { W: 9, D: 9, AH: 16, f1: 4, w1: 6, fo1: 8, b1: 11, foreBulge: true }, L: { Wx: 13, D: 9, LH: 18, boot1: 9, toe: 12, px0: 1, px1: 9, sole: 2 } },
  stocky: { SK: { THn: 12, AU: 9, AL: 11, LU: 10, LL: 11, shZ: 15, hipZ: .28, shUp: 3 }, T: { X: 13, TH: 12, D: 23, belly: [2, 7, 3], chestY: [7, 9], inset: y => y <= 1 ? 2 : y <= 4 ? 1 : 0 },
            A: { W: 12, D: 12, AH: 20, f1: 5, w1: 7, fo1: 10, b1: 14, foreBulge: true }, L: { Wx: 15, D: 12, LH: 21, boot1: 11, toe: 14, px0: 1, px1: 11, sole: 2 } },
};
// 망사 스타킹: 마름모 그물 + 찢어진 구멍(맨살)
const fishnet = skin => (x, y, z) => {
  if (hash3(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3) + 40) < .16) return skinT(skin)(x, y, z);    // 찢어진 구멍
  return ((x + y + z) % 4 === 0 || (y - x - z + 400) % 4 === 0) ? NET : skinT(shade(skin, .96))(x, y, z);
};
// 가시 비키니 윗도리 + 어깨끈 + 가시 목걸이 (몸통 격자 t)
function spikedTop(t, P, big) {
  const X = P.X, TH = P.TH, D = P.D, zc = D / 2, off = big ? 4.4 : D * .17 + .6, cy = (P.chestY[0] + P.chestY[1]) / 2;
  for (const zz of [zc - off, zc + off]) {
    ell(t, X - .5, cy, zz, big ? 2.6 : 1.9, big ? 2.6 : 2.0, big ? 3.2 : 2.5, (x, y, z) => (x + y + z) % 5 === 0 ? STUD : leather(x, y, z), (x) => x >= X - 2);
    // 컵 위 강철판 + 가운데 큰 가시 + 위·바깥 작은 가시
    for (let y = Math.floor(cy - 1); y <= Math.ceil(cy + 1); y++) for (let z = Math.floor(zz - 1.5); z <= Math.ceil(zz + .5); z++) { const fx = frontX(t, y, z, X + 6, X - 3); if (fx > -99) t.set(fx, y, z, steel(fx, y, z)); }
    cone(t, frontX(t, Math.round(cy), Math.floor(zz), X + 6, X - 3) + 1, Math.round(cy), Math.floor(zz), [1, 0, 0], big ? 4 : 3, big ? 1.3 : 1);
    if (big) cone(t, X - 1, Math.round(cy) + 2, Math.floor(zz + (zz > zc ? 2 : -2)), [.6, .5, zz > zc ? .6 : -.6], 3, .9);
  }
  // 컵 사이 끈 + 아래 띠 (옆구리 둘레) + 어깨 위로 넘어가는 끈
  for (let z = Math.floor(zc - 1); z <= Math.ceil(zc); z++) { const fx = frontX(t, Math.round(cy), z, X + 3, X - 3); if (fx > -99) t.set(fx, Math.round(cy), z, STEEL_L); }
  const by = P.chestY[0] - 1;
  for (let z = 0; z < D; z++) for (let x = -2; x <= X + 3; x++) if (surf(t, x, by, z)) t.set(x, by, z, leather(x, by, z));
  for (const zz of [Math.round(zc - off), Math.round(zc + off)]) for (let y = by; y <= TH + 2; y++) for (let x = -2; x <= X + 3; x++) if (surf(t, x, y, zz) && (y >= P.chestY[1] || x < X - 2)) t.set(x, y, zz, leather(x, y, zz));
  // 승모근 위 가시 박힌 어깨끈 판
  for (const zz of [Math.round(zc - off) , Math.round(zc + off)]) { const ty = (() => { for (let y = TH + 4; y >= 0; y--) if (t.get(Math.round(X / 2), y, zz) >= 0) return y; return TH; })();
    cone(t, Math.round(X / 2), ty + 1, zz, [0, 1, zz > zc ? .35 : -.35], big ? 4 : 3, big ? 1.2 : .9); }
  // 가시 목걸이: 목 둘레 검은 띠 + 바깥으로 뻗은 가시
  const ncx = X / 2 + .5, rx = X / 2 - .6, rz = D / 2 - (big ? 5 : 4);
  for (let y = TH; y <= TH + 1; y++) for (let z = -2; z < D + 2; z++) for (let x = -2; x <= X + 2; x++) {
    const d = Math.hypot((x + .5 - ncx) / rx, (z + .5 - zc) / rz);
    if (d <= 1.05 && d >= .62) t.set(x, y, z, y === TH + 1 && (x + z) % 3 === 0 ? STUD : leather(x, y, z));
  }
  for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI, dx = Math.cos(a), dz = Math.sin(a);   // 앞쪽 반원에 가시
    cone(t, Math.round(ncx - .5 + dx * rx), TH, Math.round(zc - .5 + dz * rz), [dx, .15, dz], 2.4, .7); }
  // 허리띠: 쇠 버클 + 옆으로 늘어진 사슬
  const fx = frontX(t, 1, Math.floor(zc), X + 4, 0);
  for (let y = 0; y <= 2; y++) for (let z = Math.floor(zc) - 2; z <= Math.ceil(zc) + 1; z++) t.set(fx + 1, y, z, y === 1 && z >= zc - 1 && z <= zc ? LEA_D : steel(fx + 1, y, z));
  for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 6; i++) { const z = Math.round(zc + s * (2.5 + i)), y = -Math.round(Math.sin(i / 6 * Math.PI) * 3); pts.push([frontX(t, Math.max(0, y), z, X + 4, 0) + 1, y, z]); } chainLine(t, pts); }
}
// 징 박힌 건틀릿 + 가시 어깨판 (팔)
function spikedArm(P, skin, front, big) {
  const a0 = armShape(P, (rg, x, y, z) => {
    if (rg === 'fist') return y >= P.f1 - 1 && x < P.W - 1 ? leather(x, y, z) : skinT(skin)(x, y, z);         // 손가락 없는 장갑: 손등 띠만 가죽, 주먹은 맨살
    if (rg === 'wrist' || rg === 'fore') return leather(x, y, z);
    return skinT(skin)(x, y, z);
  }, front);
  const a = widen(a0, 2, 3, 0, 3), s = a.s, W = P.W, D = P.D, oz = front ? D - 1 : 0, og = front ? 1 : -1;
  // 건틀릿: 위·아래 쇠 테두리 + 징 줄 + 바깥 가시 두 개
  for (const y of [P.w1, P.fo1]) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (surf(s, x, y, z)) s.set(x, y, z, y === P.fo1 ? STEEL_L : STEEL_D);
  for (let y = P.w1 + 1; y < P.fo1; y++) for (let x = 1; x < W - 1; x += 2) if ((y + x) % 2 === 0) { stud(s, x, y, oz); stud(s, x, y, D - 1 - oz); }
  for (let y = P.w1 + 1; y < P.fo1; y++) for (let z = 1; z < D - 1; z += 2) if ((y + z) % 2) stud(s, W - 1, y, z);
  cone(s, Math.round(W / 2) - 1, P.w1 + 1, oz + og, [0, .25, og], big ? 3 : 2.4, .8);
  cone(s, Math.round(W / 2) + 1, P.fo1 - 1, oz + og, [0, .25, og], big ? 3 : 2.4, .8);
  // 어깨 가시판: 어깨 바깥을 덮는 가죽 판 + 강철 테 + 바깥·위로 뻗은 가시 셋
  const AH = P.AH, cz = D / 2 + og * 1.2;
  ell(s, W / 2, AH - 3, cz, W / 2 + 1.2, 3.2, D / 2 + 1.1, (x, y, z) => y <= AH - 5 ? STEEL_D : leather(x, y, z), (x, y, z) => (z + .5 - D / 2) * og > -1.5 && y >= AH - 6);
  for (const [dx, dy, len] of [[-2, -3, big ? 4 : 3], [1, -2, big ? 4.5 : 3.5], [3, -4, big ? 3.5 : 2.5]]) cone(s, Math.round(W / 2 + dx), AH + dy, Math.round(cz + og * (D / 2)), [dx * .12, .45, og], len, .9);
  return a;
}
// 무릎까지 오는 가시 장화 (다리 격자 → 옆으로 넓혀 가시 자리)
function spikedBootLeg(P, skin, big) {
  const top = P.LH - 2;                                                             // 맨 위 2줄 = 가죽 비키니 아랫도리
  const g0 = legShape(P, (rg, x, y, z) => {
    if (rg === 'pant') return y >= top ? leather(x, y, z) : fishnet(skin)(x, y, z);
    if (rg === 'sole') return (x % 2) ? 0x2a2426 : 0x18141a;
    return leather(x, y, z);
  });
  const { g, s } = padLeg(g0, 0, 3), D = P.D, b1 = P.boot1;
  // 장화 끈 띠 + 앞의 쇠 버클 (3~4개)
  for (let y = P.sole + 2; y <= b1; y += 3) {
    for (let z = 0; z < D; z++) for (let x = 0; x < P.Wx; x++) if (surf(s, x, y, z)) s.set(x, y, z, LEA_L);
    const fx = frontX(s, y, Math.floor(D / 2), P.Wx, 0);
    for (let z = Math.floor(D / 2) - 1; z <= Math.floor(D / 2) + 1; z++) { s.set(fx + 1, y, z, STEEL_L); s.set(fx + 1, y + 1, z, z === Math.floor(D / 2) ? LEA_D : STEEL); }
  }
  // 바깥(양옆)으로 뻗은 가시 줄
  for (let y = P.sole + 3; y <= b1 - 1; y += 3) for (const [z, dz] of [[0, -1], [D - 1, 1]]) cone(s, Math.round(P.px0 + (P.px1 - P.px0) / 2), y, z + dz, [0, .1, dz], big ? 3 : 2.5, .9);
  // 장화 윗단: 바깥으로 한 칸 접힌 테
  for (let z = -1; z <= D; z++) for (let x = P.px0 - 1; x <= P.px1 + 1; x++) if (s.get(x, b1, z) < 0 && (s.get(x, b1, z + 1) >= 0 || s.get(x, b1, z - 1) >= 0 || s.get(x + 1, b1, z) >= 0 || s.get(x - 1, b1, z) >= 0)) s.set(x, b1, z, LEA_D);
  // 앞코 쇠 덧판
  for (let y = P.sole + 1; y <= P.sole + 2; y++) for (let z = 0; z < D; z++) for (let x = P.toe - 2; x <= P.toe; x++) recolor(s, x, y, z, steel(x, y, z));
  return g;
}
function whipWoman(r, V) {
  const B = BUILD[V.build], big = V.build === 'stocky', skin = V.skin;
  // 머리 (아래로 14칸 여유 — 늘어진 레게 머리)
  const hd = headGrid(34, 48, 36, 8, 14, 9), s = hd.s;
  madFace(s, { skin, eyes: V.eyes, mouth: V.mouth, scalp: V.scalp, cranium: V.cranium });
  V.hair(s);
  // 몸통
  const tg = torsoGrid(B.T, 6, 22, 7, 4, 8), t = tg.s, T = B.T;
  torsoShape(t, T, (rg, x, y, z) => rg === 'belt' ? leather(x, y, z) : skinT(skin)(x, y, z));
  // 복근 (앞면 가운데 2줄) + 배꼽
  for (let y = 2; y < T.chestY[0] - 1; y++) for (let z = Math.floor(T.D / 2) - 2; z <= Math.ceil(T.D / 2) + 1; z++) { const fx = frontX(t, y, z, T.X + 5, 0); if (fx > -99 && (y % 2 === 0 || z === Math.floor(T.D / 2) - 1 || z === Math.floor(T.D / 2))) mul(t, fx, y, z, .88); }
  // 흉터 한 줄 (옆구리)
  for (let i = 0; i < 4; i++) recolor(t, 2 + i, T.chestY[0] - 2 + (i >> 1), T.D - 1 - (T.inset ? T.inset(T.chestY[0]) : 0), 0x8a3a30);
  spikedTop(t, T, big);
  const armF = spikedArm(B.A, skin, true, big), armB = spikedArm(B.A, skin, false, big);
  const leg = spikedBootLeg(B.L, skin, big);
  return assemble(r, { ...B.SK, head: hd, torso: tg, armF, armB, leg, legO: [(B.L.px0 + B.L.px1) / 2 + .5, B.L.D / 2 + 3],
    opts: { brawl: { arm: .2, hand: .9, leg: .24 }, armSpread: .3, legSpread: .12, female: true } });
}

// ---------------------------------------------------------------- 머리 모양 셋 (실루엣으로 구별)
// 빨간 모히칸: 민 옆머리(거뭇한 점) + 정수리를 따라 높게 솟은 붉은 가시 부채
const RED = 0xb4321e;
function hairMohawk(s) {
  for (let k = 0; k < 11; k++) {
    const t = k / 10, bx = 6 + 11 * t, ang = (t - .45) * 1.5, L = 6 + Math.sin(t * Math.PI) * 6;
    for (let i = 0; i <= L; i++) {
      const x = Math.round(bx + Math.sin(ang) * i), y = Math.round(11 + Math.cos(ang) * i), thin = i > L * .6;
      const c = i > L * .8 ? 0xd2522e : i < L * .3 ? 0x8a2216 : RED;
      for (let z = thin ? 8 : 7; z <= (thin ? 9 : 10); z++) { s.set(x, y, z, pick(x, y, z, c, shade(c, .85), shade(c, 1.1), .2, .1)); if (!thin) s.set(x + 1, y, z, pick(x + 1, y, z, c, shade(c, .85), c)); }
    }
  }
  for (let x = 6; x <= 17; x++) for (let z = 7; z <= 10; z++) for (let y = 9; y <= 13; y++) if (s.get(x, y, z) >= 0 && s.get(x, y + 1, z) < 0) s.set(x, y, z, 0x8a2216);   // 모히칸 밑동
}
const SCALP_SHAVED = skin => (x, y, z) => hash3(x, y, z) < .35 ? 0x5a3424 : shade(skin, .95);
// 흰 단발: 턱선까지 내려오는 둥근 바가지 머리 + 비스듬한 앞머리
const WHITE = 0xe0dcd4;
function hairBob(s, C = WHITE, hi = 0xf6f2ea) {   // [ending] C·hi = 머리색·윤기 (인간형 펄리수는 검은 단발)
  const hc = (x, y, z) => { const k = (z + Math.round(x * .5)) % 3; return k === 0 ? shade(C, .86) : hash3(x, y, z) < .12 ? hi : C; };
  ell(s, 11.8, 8.4, 8.5, 7.4, 6.8, 8.2, hc, (x, y, z) => y >= 1 && (y >= 8 || x <= 13 || z <= 2 || z >= 15) && !(x >= 16 && y <= 7));
  for (let z = 2; z <= 15; z++) for (let x = 6; x <= 16; x++) if (s.get(x, 1, z) >= 0 && (z <= 2 || z >= 15 || x <= 8)) s.set(x, 0, z, shade(C, .8));   // 끝단 (안쪽으로 말림)
  for (let z = 2; z <= 15; z++) { const lo = z >= 9 ? 6 : z >= 6 ? 7 : 8; for (let y = lo; y <= 10; y++) { s.set(18, y, z, hc(18, y, z)); s.set(17, Math.max(y, 8), z, hc(17, y, z)); } }   // 앞머리 (한쪽으로 비스듬히 눈썹까지)
}
// 검은 레게: 정수리를 덮은 검은 머리 + 등·어깨까지 늘어진 굵은 가닥 수십 개 + 은 구슬
const DREAD = 0x1e1a1c;
function hairDreads(s) {
  const hc = (x, y, z) => pick(x, y, z, DREAD, 0x2c2628, 0x121012, .25, .15);
  ell(s, 11.8, 9.2, 8.5, 6.6, 4.8, 7.5, hc, (x, y, z) => y >= 8 && !(x >= 17 && y <= 9));
  for (let k = 0; k < 34; k++) {
    const a = -Math.PI * .7 + (k / 33) * Math.PI * 1.4;                               // 앞(얼굴, a=π) 쪽만 빼고 둘레 전체
    const ox = Math.cos(a), oz = Math.sin(a), sx = 11.8 - ox * 5.6, sz = 8.5 + oz * 6.8, sy = 9 + Math.round(hash3(k, 2, 3) * 3);
    const len = 13 + Math.round(hash3(k, 1, 5) * 9) - (ox < -.5 ? 0 : 4), spread = 1 + hash3(k, 4, 4) * .8;
    for (let i = 0; i <= len; i++) {
      const x = Math.round(sx - ox * spread * Math.min(i, 4) * .5 - (i > 6 ? .3 * (i - 6) * Math.max(0, -ox) : 0)), y = sy - i, z = Math.round(sz + oz * spread * Math.min(i, 5) * .45);
      const bead = i % 7 === 4;
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s.set(x + dx, y, z + dz, bead ? (dx + dz) % 2 ? STEEL_L : 0x8c7a5a : hc(x + dx, y, z + dz));
    }
  }
}

// =====================================================================================
// 전류 폭탄수: 자홍색 산발 + 이마의 고글 + 파란 폭탄 탄띠 + 허리 가방
// =====================================================================================
const MAG = 0xa61e58;
function shocker(r) {
  const skin = 0xcf9466, B = BUILD.ath;
  const hd = headGrid(40, 44, 40, 12, 8, 11), s = hd.s;
  madFace(s, { skin, eyes: 'manic', mouth: 'grin', cranium: 3, paint: [[2, 4], [3, 5], [1, 4], [2, 13]] });
  // 자홍색 산발: 정수리에서 뒤·위·옆으로 사방에 뻗친 굵은 가닥 (던지는 동작 때 휘날리는 실루엣)
  const hc = (x, y, z) => pick(x, y, z, MAG, shade(MAG, .78), shade(MAG, 1.18), .24, .14);
  ell(s, 11.6, 9.5, 8.5, 6.6, 4.8, 7.6, hc, (x, y, z) => y >= 8 && !(x >= 16 && y <= 10));
  for (let k = 0; k < 46; k++) {
    const th = hash3(k, 1, 1) * Math.PI * 2, ph = .25 + hash3(k, 2, 2) * 1.2;
    let dx = -Math.abs(Math.cos(th)) * Math.sin(ph) - .35, dy = Math.cos(ph) * .9 + .15, dz = Math.sin(th) * Math.sin(ph) * 1.1;
    const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    const len = 7 + hash3(k, 3, 3) * 8, x0 = 11 + dx * 4, y0 = 10 + dy * 3, z0 = 8.5 + dz * 5;
    for (let i = 0; i <= len; i++) {
      const x = Math.round(x0 + dx * i), y = Math.round(y0 + dy * i - (i * i) * .012), z = Math.round(z0 + dz * i), thick = i < len * .6;
      s.set(x, y, z, hc(x, y, z)); if (thick) { s.set(x, y + 1, z, hc(x, y + 1, z)); s.set(x, y, z + 1, hc(x, y, z + 1)); }
    }
  }
  for (let z = 4; z <= 13; z++) for (let y = 8; y <= 11; y++) if (z % 3 !== 0 || y >= 10) { s.set(18, y, z, hc(18, y, z)); }      // 이마로 흘러내린 앞머리
  // 고글: 이마 위 가죽 끈 + 두 개의 둥근 렌즈 (금속 테, 푸르스름한 유리)
  for (let z = 1; z <= 16; z++) for (let x = 6; x <= 19; x++) for (const y of [11, 12]) if (s.get(x, y, z) >= 0 && (s.get(x, y, z + 1) < 0 || s.get(x, y, z - 1) < 0 || s.get(x + 1, y, z) < 0 || s.get(x - 1, y, z) < 0)) s.set(x, y, z, leather(x, y, z));
  for (const zc of [6, 11]) {
    for (let y = 10; y <= 14; y++) for (let z = zc - 2; z <= zc + 2; z++) {
      const d = Math.hypot(y - 12, z - zc); if (d > 2.6) continue;
      s.set(19, y, z, d > 1.6 ? STEEL : STEEL_D); s.set(20, y, z, d > 1.6 ? STEEL_L : d < .8 ? 0x9ab0e0 : 0x5a6aa8);
    }
  }
  // 몸통 + 탄띠
  const tg = torsoGrid(B.T, 7, 22, 7, 4, 9), t = tg.s, T = B.T;
  torsoShape(t, T, (rg, x, y, z) => rg === 'belt' ? leather(x, y, z) : skinT(skin)(x, y, z));
  spikedTop(t, T, false);
  // 탄띠: 오른쪽 어깨 → 왼쪽 허리로 몸 앞을 비스듬히 가로지르는 갈색 가죽 띠 + 전류 폭탄 4개
  const BAND = 0x6a4a2e, zc = T.D / 2;
  const bandPt = u => [T.X + 1, Math.round(T.TH + 1 - u * (T.TH + 1)), Math.round(zc + 6 - u * 13)];
  for (let i = 0; i <= 40; i++) { const u = i / 40, [, y, z] = bandPt(u); for (let w = 0; w <= 1; w++) { const fx = frontX(t, y + w, z, T.X + 6, -3); if (fx > -99) t.set(fx, y + w, z, pick(fx, y, z, BAND, shade(BAND, .8), shade(BAND, 1.1))); } }
  for (let i = 0; i <= 40; i++) { const u = i / 40, y = Math.round(T.TH + 1 - u * (T.TH + 1)), z = Math.round(zc + 6 - u * 13); for (let x = -2; x <= 2; x++) if (surf(t, x, y, z)) t.set(x, y, z, BAND); }   // 등 쪽
  for (const u of [.12, .36, .6, .84]) {
    const [, y, z] = bandPt(u), fx = frontX(t, y, z, T.X + 6, -3) + 1;
    for (let yy = y - 2; yy <= y + 2; yy++) for (let zz = z - 1; zz <= z + 1; zz++) for (let xx = fx; xx <= fx + 2; xx++) {
      const cap = yy === y - 2 || yy === y + 2;
      t.set(xx, yy, zz, cap ? STEEL_D : (yy - y + 1) % 2 === 0 ? GLOW[(xx + zz) % 2] : GLOW[2]);
    }
    t.set(fx + 1, y + 3, z, STEEL);                                                    // 꼭지
  }
  // 허리 가방 (오른쪽 엉덩이)
  rbox(t, T.X - 6, -3, T.D - 1, T.X - 1, 2, T.D + 2, (x, y, z) => pick(x, y, z, 0x7a4a2a, 0x5e3820, 0x8e5a36), 1);
  for (let x = T.X - 6; x <= T.X - 1; x++) t.set(x, 2, T.D + 2, 0x5e3820); t.set(T.X - 3, 1, T.D + 3, STEEL_L);
  const armF = spikedArm(B.A, skin, true, false), armB = spikedArm(B.A, skin, false, false);
  // 다리: 맨 허벅지 + 가터 끈 + 정강이 중간까지 오는 가시 장화
  const LP = { ...B.L, boot1: 7 };
  const g0 = legShape(LP, (rg, x, y, z) => rg === 'pant' ? (y >= LP.LH - 2 ? leather(x, y, z) : y === 13 || y === 12 ? (x + z) % 4 === 0 ? STEEL_L : LEA : skinT(skin)(x, y, z)) : rg === 'sole' ? 0x1c181a : leather(x, y, z));
  const { g: leg, s: ls } = padLeg(g0, 0, 3);
  for (let y = LP.sole + 2; y <= LP.boot1; y += 2) for (let z = 0; z < LP.D; z++) for (let x = 0; x < LP.Wx; x++) if (surf(ls, x, y, z)) ls.set(x, y, z, y === LP.boot1 ? STEEL : LEA_L);
  for (const [z, dz] of [[0, -1], [LP.D - 1, 1]]) { cone(ls, 5, 4, z + dz, [0, .1, dz], 2.5, .9); cone(ls, 5, 7, z + dz, [0, .2, dz], 2.5, .9); }
  cone(ls, LP.px1 + 1, 9, Math.floor(LP.D / 2), [1, .2, 0], 2.5, .9);                 // 무릎 가시
  return assemble(r, { ...B.SK, head: hd, torso: tg, armF, armB, leg, legO: [(LP.px0 + LP.px1) / 2 + .5, LP.D / 2 + 3],
    opts: { brawl: { arm: .25, hand: 1.1, leg: .26 }, armSpread: .36, legSpread: .16, female: true } });
}

// 던지는 전류 폭탄: 쇠 뚜껑 둘 사이에 파랗게 빛나는 코일 + 꼭지 (원점 = 가운데, 높이 약 0.45m)
function shockBomb(r) {
  const g = new VoxGrid(9, 11, 9);
  for (let y = 0; y <= 9; y++) for (let z = 0; z < 9; z++) for (let x = 0; x < 9; x++) {
    const d = Math.hypot(x - 4, z - 4), cap = y <= 1 || y >= 8;
    if (d > (cap ? 3.9 : 3.4)) continue;
    g.set(x, y, z, cap ? (y === 0 || y === 9 ? STEEL_D : steel(x, y, z)) : d > 2.7 ? ((y % 2) ? GLOW[1] : GLOW[0]) : GLOW[2]);
  }
  for (const x of [1, 7]) for (let y = 2; y <= 7; y++) g.set(x, y, 4, STEEL_D);   // 세로 받침살
  g.set(4, 10, 4, STEEL_L); g.set(4, 10, 3, RUST);                               // 꼭지
  return meshGrid(r, g, H, [4.5, 5, 4.5]);
}

// =====================================================================================
// 애완 인간돼지 (큰 덩치): 육포 공장 인간돼지 뚱보 뼈대 + 가죽 마구·가시 목걸이·채찍 자국
// =====================================================================================
function bigpig(r, muzzle) {
  const H_LEA = 0x4a3222, H_LEA_D = 0x342216, H_LEA_L = 0x5e4230;
  const hlea = (x, y, z) => pick(x, y, z, H_LEA, H_LEA_D, H_LEA_L, .22, .12);
  return buildHumanpig(r, {
    fat: true, tag: false, loin: false, ring: !muzzle,
    headDeco(s, c) {
      // 머리 둘레 가죽 끈 (입마개를 붙잡는 끈) + 정수리를 넘는 끈
      const band = (y) => { for (let z = 1; z <= 16; z++) for (let x = 6; x <= 18; x++) if (s.get(x, y, z) >= 0 && (s.get(x, y, z + 1) < 0 || s.get(x, y, z - 1) < 0 || s.get(x - 1, y, z) < 0)) s.set(x, y, z, hlea(x, y, z)); };
      if (muzzle) {
        band(6);
        for (let x = 7; x <= 16; x++) { const y = c.topY(s, x, 8, 6, 20); if (y >= 0) { s.set(x, y, 8, hlea(x, y, 8)); s.set(x, y, 9, hlea(x, y, 9)); } }
        // 입마개 철망: 입·턱 앞을 감싼 상자 모양 철창 (앞면 세로살 + 가로 테, 옆면 살)
        const IR = c.IRON_L, ID = c.IRON;
        for (let y = -4; y <= 4; y++) for (let z = 4; z <= 13; z++) {
          const rim = y === -4 || y === 4 || y === 0 || z === 4 || z === 13;
          if (rim || z % 2 === 0) s.set(21, y, z, rim ? IR : ID);
        }
        for (let x = 15; x <= 20; x++) for (const z of [4, 13]) for (let y = -4; y <= 4; y++) if (y === -4 || y === 4 || x % 2 === 0) s.set(x, y, z, y === 4 ? IR : ID);
        for (let x = 15; x <= 20; x++) for (let z = 4; z <= 13; z++) if (z % 2 === 0 || x === 20) s.set(x, -4, z, ID);
        for (const z of [4, 13]) { s.set(21, 4, z, c.STUD); s.set(21, -4, z, c.STUD); }
        c.chain(s, [[21, -6], [21, -8], [20, -10], [20, -12]], 8);                       // 철망 아래 늘어진 사슬
      }
      // 귀에 뚫은 쇠고리
      s.set(11, 2, 0, c.IRON_L); s.set(11, 1, 0, c.IRON_L); s.set(11, 2, 17, c.IRON_L); s.set(11, 1, 17, c.IRON_L);
    },
    torsoDeco(t, c) {
      const { L, Dz, czT, topY } = c;
      // 둘레 띠: 어깨 뒤(앞다리 바로 뒤)와 배 가운데를 감는 징 박힌 가죽 띠
      const ring = x0 => { for (let x = x0; x <= x0 + 1; x++) for (let y = -10; y < 30; y++) for (let z = -4; z < Dz + 4; z++) if (surf(t, x, y, z)) t.set(x, y, z, x === x0 && (y + z) % 3 === 0 ? c.STUD : hlea(x, y, z)); };
      ring(L - 7); ring(Math.round(L * .4));
      // 등줄기 띠 + 교차점 쇠고리
      for (let x = 1; x < L - 2; x++) for (const z of [Math.floor(czT) - 1, Math.floor(czT)]) { const y = topY(t, x, z, -6, 30); if (y >= 0) t.set(x, y, z, x % 3 === 0 && z === Math.floor(czT) ? c.STUD : hlea(x, y, z)); }
      for (const x0 of [L - 7, Math.round(L * .4)]) { const y = topY(t, x0, Math.floor(czT), -6, 30); for (const [dx, dy] of [[-1, 1], [0, 2], [1, 1], [-1, 0], [1, 0]]) t.set(x0 + dx, y + dy, Math.floor(czT), c.IRON_L); }
      // 옆구리 대각 끈: 두 띠를 잇는 X자
      for (const sgn of [1, -1]) for (let i = 0; i <= 10; i++) { const x = Math.round(L * .4 + 1 + i * (L - 8 - L * .4) / 10), y = Math.round(c.cyT - 3 + i * .6); c.sideZ(t, x, y, sgn, -4, Dz + 3, H_LEA); c.sideZ(t, x, y + 1, sgn, -4, Dz + 3, H_LEA_D); }
      // 목걸이 가시 (쇠 목걸이 둘레에 바깥으로)
      const p = c.prof(L - 2);
      for (let i = 0; i < 9; i++) { const a = -.15 * Math.PI + i / 8 * Math.PI * 1.3, dy = Math.sin(a), dz = Math.cos(a);
        cone(t, L - 1, Math.round(p.cy + dy * (p.ry * .9 + 1.2)), Math.round(czT + dz * (p.rz * .78 + 1.2)), [.15, dy, dz], 3, .9); }
      // 채찍 자국: 등·옆구리를 비스듬히 가로지르는 붉은 줄 (탁하게)
      for (let k = 0; k < 6; k++) {
        const x0 = 2 + Math.floor(hash3(k, 1, 9) * (L - 6)), sl = hash3(k, 2, 9) < .5 ? 1 : -1;
        for (let i = 0; i < 12; i++) { const z = Math.round(czT - 6 + i * 1.1), x = x0 + Math.round(i * .45 * sl); const y = topY(t, x, z, -6, 30);
          if (y >= 0 && t.get(x, y, z) !== c.STUD && (t.get(x, y, z) >> 16) > 0xb0) t.set(x, y, z, WELT[(i + k) % 3]); }
        for (const sgn of [1, -1]) for (let i = 0; i < 5; i++) { const x = x0 + i, y = Math.round(c.cyT + 2 - i); const zz = c.sideZ(t, x, y, sgn, -4, Dz + 3, -2); if (zz >= 0) t.set(x, y, zz, WELT[(i + k) % 3]); }
      }
    },
    armDeco(g, front, c) {   // 손목: 징 박힌 가죽 띠
      for (let y = 3; y <= 5; y++) for (let z = 0; z < c.AD; z++) for (let x = 0; x < 13; x++) if (g.get(x, y, z) >= 0) g.set(x, y, z, y === 4 && (x + z) % 2 === 0 ? STUD : hlea(x, y, z));
    },
    legDeco(g, c) {          // 발목: 징 박힌 가죽 띠
      for (let y = 3; y <= 5; y++) for (let z = 0; z < c.LD; z++) for (let x = 0; x < 14; x++) if (g.get(x, y, z) >= 0 && y >= 3) g.set(x, y, z, y === 4 && (x + z) % 2 === 0 ? STUD : hlea(x, y, z));
    },
  });
}

// =====================================================================================
// 보스: 지옥 나이트클럽 여왕 (배율 1에서 키 약 2.6m — 게임에선 config 배율 약 1.8로 키움, 도살자처럼)
// =====================================================================================
const Q_SKIN = 0xd08a62;
const qSkin = (x, y, z) => pick(x, y, z, Q_SKIN, shade(Q_SKIN, .9), shade(Q_SKIN, 1.06), .22, .1);
const QSK = new Set([Q_SKIN, shade(Q_SKIN, .9), shade(Q_SKIN, 1.06)]), isQSkin = c => QSK.has(c);
const Q_HAIR = [0x9a2418, 0x7a1a10, 0xb83a24, 0x86200f];
const qHair = (x, y, z) => { const w = (y + Math.round(Math.sin(z * .7 + x * .4) * 2) + 40) % 4; return Q_HAIR[w === 0 ? 1 : w === 3 && hash3(x, y, z) < .5 ? 2 : hash3(x, y, z) < .2 ? 3 : 0]; };
const Q_VISOR = [0xff4a2a, 0xe8321e, 0xb8221a, 0xff9a70];
const SCAR_Q = 0x8a2a24, HOSE = 0xa02a20, HOSE_D = 0x701c16;
const Q = { THn: 18, AU: 13, AL: 13, LU: 13, LL: 11, shZ: 21, hipZ: .4, shUp: 4, headUp: -1 };
const Q_ARM = { W: 14, D: 14, AH: 26, f1: 6, w1: 7, fo1: 11, b1: 18, foreBulge: true, foIn: 0 };
const Q_LEG = { Wx: 19, D: 17, LH: 24, boot1: 10, toe: 18, px0: 2, px1: 15, sole: 2 };
const Q_TOR = { X: 18, TH: 18, D: 30 };
// 철구·사슬 (게임 배율 곱하기 전 m) — AI용 붙는 자리:
//  손잡이 = handF 부위 행렬에서 (0, -handLen, 0) (다른 무기와 같은 쥔 점, queenGrip)
//  철구 'queen_ball' 원점 = 공 가운데, 사슬 고리(눈)는 +y 쪽 eye m 떨어진 곳 (drawQueenFlail이 손 쪽을 향하게 돌림)
//  사슬 고리 'queen_chain_link' 원점 = 고리 가운데, 긴 축 = x, 고리 간격 pitch m (하나 건너 90° 돌려 엮음)
export const QUEEN_FLAIL = { ballR: 5.5 * H, eye: 9 * H, pitch: 4 * H, length: 2.2 };   // length: 손~철구 사슬 기본 길이(m, 배율 1)

function queenHelmet() {
  const hd = headGrid(46, 64, 50, 12, 22, 16), s = hd.s;
  // 투구 몸통: 네모난 용접 마스크 (x 5..20, y 0..14, z 0..17) + 납작한 윗면
  rbox(s, 5, 0, 0, 20, 14, 17, metal, 2);
  for (let z = -1; z <= 18; z++) for (let x = 4; x <= 21; x++) if (surf(s, x, 7, z)) mul(s, x, 7, z, .8);     // 가로 용접선
  // 붉게 빛나는 유리 창: 앞면 튀어나온 쇠틀 + 안쪽 유리 (눈은 안 보임)
  for (let y = 4; y <= 11; y++) for (let z = 1; z <= 16; z++) {
    const frame = y === 4 || y === 11 || z === 1 || z === 16;
    s.set(21, y, z, frame ? shade(IRON, 1.2) : y >= 10 ? Q_VISOR[3] : y === 5 ? Q_VISOR[2] : (y + z) % 7 === 0 ? Q_VISOR[3] : Q_VISOR[(z + y) % 3 === 0 ? 1 : 0]);
    if (frame) s.set(22, y, z, (y + z) % 4 === 0 ? STUD : shade(IRON, 1.05));
  }
  // 창 아래 숨구멍 판 (세로 틈)
  for (let y = 0; y <= 3; y++) for (let z = 3; z <= 14; z++) s.set(21, y, z, z % 2 === 0 && y >= 1 && y <= 2 ? 0x140c0a : metal(21, y, z));
  // 귀 볼트 + 케이블 꽂는 원통 (옆면)
  for (const [z, o] of [[0, -1], [17, 1]]) {
    for (let y = 3; y <= 9; y++) for (let x = 8; x <= 14; x++) if (Math.hypot(x - 11, y - 6) <= 3.4) s.set(x, y, z + o, shade(IRON, 1.05));
    for (let y = 4; y <= 8; y++) for (let x = 9; x <= 13; x++) if (Math.hypot(x - 11, y - 6) <= 2.2) s.set(x, y, z + 2 * o, STEEL);
    for (let i = 0; i <= 6; i++) for (let y = 4; y <= 6; y++) s.set(10 - i, y - Math.round(i * .5), z + 3 * o, i % 2 ? HOSE_D : HOSE);   // 뒤로 꺾여 나가는 케이블
  }
  // 가시 왕관: 윗면 앞쪽 테 + 위로 솟은 가시 다섯 + 가운데 해골
  for (let z = 0; z <= 17; z++) for (let x = 15; x <= 20; x++) { s.set(x, 15, z, x === 20 ? shade(IRON, 1.15) : metal(x, 15, z)); }
  for (const [z, len, r] of [[1, 5, 1.4], [5, 6, 1.6], [8.5, 9, 2.1], [12, 6, 1.6], [16, 5, 1.4]]) cone(s, 18, 16, Math.floor(z), [.15, 1, 0], len, r, IRON);
  for (const z of [0, 17]) cone(s, 12, 13, z, [0, .8, z ? .6 : -.6], 4, 1.2, IRON);
  // 해골 장식 (왕관 앞, 창 위)
  const BONE = 0xd8ccae;
  for (let y = 12; y <= 15; y++) for (let z = 7; z <= 10; z++) s.set(22, y, z, BONE);
  s.set(22, 14, 7, 0x1a0e0a); s.set(22, 14, 10, 0x1a0e0a); s.set(23, 14, 7, 0xff3a2a); s.set(23, 14, 10, 0xff3a2a); s.set(22, 13, 8, 0x3a2a20); s.set(22, 13, 9, 0x3a2a20);
  for (let z = 7; z <= 10; z++) s.set(22, 12, z, z % 2 ? 0x3a2a20 : BONE);
  // 리벳: 앞·옆 테두리
  for (let z = 1; z <= 16; z += 3) { s.set(21, 13, z, STUD); }
  for (let x = 7; x <= 19; x += 4) for (const z of [-1, 18]) s.set(x, 12, z, STUD);
  // 길고 사나운 붉은 머리: 투구 위·뒤로 부풀어 등까지 늘어지는 곱슬 갈기
  const out = (x, y, z) => !(x >= 5 && x <= 22 && y >= 0 && y <= 15 && z >= -1 && z <= 18) || x <= 6;
  ell(s, 9, 15, 8.5, 9, 6.5, 9.5, qHair, (x, y, z) => out(x, y, z) && x <= 15);
  // [charvis] 원화: 가시 왕관 뒤로 불꽃처럼 높이 치솟은 붉은 갈기 덩어리 (예전: 가닥이 흩어져 피 튄 자국처럼 보였음)
  ell(s, 5, 21, 8.5, 8.5, 9, 10.5, qHair, (x, y, z) => out(x, y, z) && x <= 13 && !(x >= 14 && y <= 22));
  for (let k = 0; k < 9; k++) { const z0 = 1 + k * 2, h = 6 + Math.round(Math.sin(k * 1.7) * 2 + 2); for (let i = 0; i < h; i++) { const X = 3 - Math.round(i * .5) + Math.round(Math.sin(i * .9 + k) * 1.2), Y = 28 + i, Z = z0 + Math.round(Math.cos(i * .8 + k) * .8); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s.set(X + a, Y, Z + b, qHair(X + a, Y, Z + b)); } }   // 위로 말려 올라간 곱슬 끝
  ell(s, 3, 7, 8.5, 7, 10, 11, qHair, (x, y, z) => out(x, y, z));
  ell(s, 1, -6, 8.5, 6, 11, 10, qHair, (x, y, z) => out(x, y, z) && x <= 5);
  for (let k = 0; k < 70; k++) {                                                        // 사방으로 삐친 곱슬 가닥
    const th = hash3(k, 1, 7) * Math.PI * 2, ph = hash3(k, 2, 7) * Math.PI * .9;
    const dx = -Math.abs(Math.cos(th) * Math.sin(ph)) - .2, dy = Math.cos(ph), dz = Math.sin(th) * Math.sin(ph);
    let x = 6 + dx * 6, y = 9 + dy * 8, z = 8.5 + dz * 10;
    const len = 4 + hash3(k, 3, 7) * 6;
    for (let i = 0; i < len; i++) { x += dx; y += dy - .25 + Math.sin(i * 1.3 + k) * .5; z += dz + Math.cos(i * 1.1 + k) * .4;
      const X = Math.round(x), Y = Math.round(y), Z = Math.round(z); if (out(X, Y, Z)) { s.set(X, Y, Z, qHair(X, Y, Z)); s.set(X, Y + 1, Z, qHair(X, Y + 1, Z)); } }
  }
  return hd;
}
function queenTorso() {
  const { X, TH, D } = Q_TOR, dx = 18, dn = 13, pz = 9;
  const g = new VoxGrid(X + dx + 10, TH + dn + 16, D + 2 * pz), s = new Sub(g, dx, dn, pz), zc = D / 2;
  // 근육 덩어리: 가슴통 + 넓은 광배근 + 잘록한 허리 + 승모근
  ell(s, X / 2, 12, zc, X / 2 + .3, 7.5, zc - .5, qSkin, (x, y) => y >= 6 && y <= TH + 1);
  for (const zz of [zc - 9, zc + 9]) ell(s, X / 2 - 1, 12.5, zz, 7, 6.5, 6.5, qSkin, (x, y) => y >= 5);
  ell(s, X / 2, 4, zc, X / 2 - .3, 6.5, 11.5, qSkin, (x, y) => y >= -1 && y <= 9);
  ell(s, X / 2 - 1.5, TH, zc, 6.5, 3.6, 11.5, qSkin, (x, y) => y >= TH - 3);
  // 엉덩이·골반: 허리보다 훨씬 넓은 골반 + 뒤로 크게 튀어나온 두 덩어리 (옆에서 봐도 읽히게 — 엉덩이 내려찍기 기술)
  ell(s, X / 2 - 1, -1, zc, X / 2 + 2, 6.5, zc + 3.5, qSkin, (x, y) => y <= 4 && y >= -3);
  for (const zz of [zc - 7.6, zc + 7.6]) ell(s, -4, -4, zz, 12.5, 9.2, 9.2, qSkin);
  // 가슴 근육 (비키니 아래) + 복근
  for (const zz of [zc - 4.6, zc + 4.6]) ell(s, X - 2, TH - 6, zz, 3, 3.6, 4.6, qSkin, (x, y) => y >= TH - 10);
  for (let y = 1; y <= 9; y++) for (let z = Math.floor(zc) - 4; z <= Math.ceil(zc) + 3; z++) { const fx = frontX(s, y, z, X + 8, 0); if (fx > -99 && (y % 3 === 0 || z === Math.floor(zc) - 1 || z === Math.floor(zc))) mul(s, fx, y, z, .84); }
  // 강철 가시 비키니: 반구 두 개 + 가운데 큰 가시 + 둘레 작은 가시, 컵 사이·목걸이로 이어진 사슬
  const cy = TH - 6;
  for (const zz of [zc - 4.8, zc + 4.8]) {
    ell(s, X + .2, cy, zz, 3, 3.8, 4.4, metal, (x) => x >= X - 3);
    const fx = frontX(s, cy, Math.floor(zz), X + 8, X - 4);
    cone(s, fx + 1, cy, Math.floor(zz), [1, 0, 0], 5, 1.6, IRON);
    for (const [ddy, ddz] of [[2.6, 0], [-2.6, 0], [0, 3.2], [0, -3.2]]) { const yy = Math.round(cy + ddy), z2 = Math.round(zz + ddz), f2 = frontX(s, yy, z2, X + 8, X - 6); if (f2 > -99) cone(s, f2, yy, z2, [1, ddy * .25, ddz * .25], 2.5, .9, IRON); }
    for (let a = 0; a < 10; a++) { const yy = Math.round(cy + Math.sin(a * .63) * 3.3), z2 = Math.round(zz + Math.cos(a * .63) * 3.9), f2 = frontX(s, yy, z2, X + 8, X - 6); if (f2 > -99) stud(s, f2, yy, z2); }
  }
  // 목 쇠고리 + 앞의 O자 고리
  const ncx = X / 2 + 1;
  for (let y = TH - 1; y <= TH + 1; y++) for (let z = -2; z <= D + 2; z++) for (let x = -2; x <= X + 4; x++) {
    const d = Math.hypot((x + .5 - ncx) / 7.6, (z + .5 - zc) / 8.6), di = Math.hypot((x + .5 - ncx) / 5.4, (z + .5 - zc) / 6.4);
    if (d <= 1 && di > 1) s.set(x, y, z, y === TH + 1 ? shade(IRON, 1.12) : metal(x, y, z));
  }
  for (let y = TH - 5; y <= TH - 1; y++) for (let z = Math.floor(zc) - 2; z <= Math.floor(zc) + 2; z++) if (Math.abs(Math.hypot(y - (TH - 3), z - zc + .5) - 1.9) < .7) s.set(ncx + 8, y, z, STEEL_L);
  // 사슬: 컵 사이 / 컵 → 목걸이 고리 / 컵 → 옆구리 둘러 등
  chainLine(s, [[X + 2, cy, Math.round(zc - 2)], [X + 2, cy - 1, Math.round(zc + 2)]]);
  for (const sg of [-1, 1]) {
    chainLine(s, [[X + 2, cy + 3, Math.round(zc + sg * 4)], [ncx + 8, TH - 4, Math.round(zc + sg * 1)]]);
    const pts = []; for (let i = 0; i <= 8; i++) { const z = Math.round(zc + sg * (8 + i * .9)), y = cy - 1 + Math.round(Math.sin(i / 8 * Math.PI) * -1.5), x = frontX(s, y, z, X + 8, -12) + 1; if (x > -98) pts.push([x - Math.round(i * .9), y, z]); }
    if (pts.length > 1) chainLine(s, pts);
  }
  // 허리띠 (골반 위): 징 박힌 검은 가죽 + 쇠 가장자리, 앞의 해골 판 + 아래로 늘어진 세모 쇠 앞판
  for (let y = 0; y <= 2; y++) for (let z = -6; z <= D + 6; z++) for (let x = -14; x <= X + 6; x++) if (surf(s, x, y, z)) s.set(x, y, z, y === 1 && (x + z) % 4 === 0 ? STUD : y === 2 ? STEEL_D : leather(x, y, z));
  const bf = frontX(s, 1, Math.floor(zc), X + 8, 0) + 1, BONE = 0xd8ccae;
  for (let y = -2; y <= 4; y++) for (let z = Math.floor(zc) - 3; z <= Math.floor(zc) + 2; z++) { if ((y === -2 || y === 4) && (z === Math.floor(zc) - 3 || z === Math.floor(zc) + 2)) continue; s.set(bf, y, z, BONE); s.set(bf - 1, y, z, BONE); }
  for (const z of [Math.floor(zc) - 2, Math.floor(zc) + 1]) { s.set(bf, 2, z, 0x1a0e0a); s.set(bf + 1, 2, z, 0xff3a2a); }   // 붉게 빛나는 눈구멍
  s.set(bf, 0, Math.floor(zc) - 1, 0x2a1a14); s.set(bf, 0, Math.floor(zc), 0x2a1a14);
  for (let z = Math.floor(zc) - 2; z <= Math.floor(zc) + 1; z++) s.set(bf, -2, z, z % 2 ? 0x2a1a14 : BONE);
  for (let y = -3; y >= -12; y--) { const w = Math.max(0, Math.round((y + 12) * .45)); for (let z = Math.floor(zc) - w; z <= Math.ceil(zc) - 1 + w; z++) { const fx = Math.max(frontX(s, y, z, X + 6, 0), X - 3); s.set(fx + 1, y, z, (y + z) % 4 === 0 ? STUD : metal(fx + 1, y, z)); } }
  cone(s, X - 1, -13, Math.floor(zc), [.3, -1, 0], 3, 1, IRON);
  for (const sg of [-1, 1]) { const pts = []; for (let i = 0; i <= 8; i++) { const z = Math.round(zc + sg * (3 + i * 1.2)), y = -1 - Math.round(Math.sin(i / 8 * Math.PI) * 4); const fx = frontX(s, y, z, X + 8, -2); if (fx > -99) pts.push([fx + 1, y, z]); } if (pts.length > 1) chainLine(s, pts); }
  // 엉덩이 마구: 가운데 세로 끈 + 양쪽 대각 끈 + 쇠 O자 고리 (뒤에서 보는 끈 장식)
  const back = (y, z) => { for (let x = -16; x <= X; x++) if (s.get(x, y, z) >= 0) return x; return 99; };
  for (let y = 2; y >= -11; y--) for (let z = Math.floor(zc) - 1; z <= Math.floor(zc); z++) { const bx = back(y, z); if (bx < 99) s.set(bx, y, z, leather(bx, y, z)); }
  for (const sg of [-1, 1]) for (let i = 0; i <= 18; i++) { const y = 1 - Math.round(i * .62), z = Math.round(zc + sg * (2 + i * .62)); for (let w = 0; w <= 1; w++) { const bx = back(y - w, z); if (bx < 99) s.set(bx, y - w, z, leather(bx, y - w, z)); } }
  for (const sg of [-1, 1]) { const z = Math.round(zc + sg * 8), y = -5, bx = back(y, z); if (bx < 99) for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) s.set(bx - 1, y + a, z + b, STEEL_L); }
  // 배터리 팩 (등): 쇠 상자 + 파랗게 빛나는 전지 셋 + 노랑·검정 경고 판 + 옆 창
  const P0 = -12, P1 = -1, Z0 = Math.floor(zc) - 7, Z1 = Math.floor(zc) + 6;
  rbox(s, P0, 4, Z0, P1, 18, Z1, metal, 1);
  for (let i = 0; i < 3; i++) { const z0 = Z0 + 1 + i * 3; for (let y = 7; y <= 15; y++) for (let z = z0; z <= z0 + 1; z++) { s.set(P0, y, z, y === 7 || y === 15 ? STEEL : GLOW[y % 3 === 0 ? 0 : 1]); s.set(P0 + 1, y, z, GLOW[2]); } for (let y = 6; y <= 16; y++) s.set(P0 - 1, y, z0 + 2, shade(IRON, 1.1)); }
  for (let y = 5; y <= 16; y++) for (let z = Z1 - 4; z <= Z1 - 1; z++) s.set(P0 - 1, y, z, (y + z) % 4 < 2 ? 0xc8a020 : 0x1c1a18);
  for (const z of [Z0 - 1, Z1 + 1]) for (let y = 8; y <= 14; y++) for (let x = P0 + 2; x <= P0 + 8; x++) s.set(x, y, z, (x - P0) % 3 === 1 ? STEEL_D : GLOW[(y + x) % 2]);
  for (let x = P0; x <= P1; x += 3) { s.set(x, 18, Z0, STUD); s.set(x, 18, Z1, STUD); }
  // 붉은 케이블: 팩 윗면에서 투구 양옆 귀 볼트로 (머리 관절 근처, 관 마디 무늬)
  for (const sg of [-1, 1]) {
    const pts = [[-7, 18, zc + sg * 4], [-6, 22, zc + sg * 7], [-2, 25, zc + sg * 10], [3, 26, zc + sg * 12]];
    for (let p = 1; p < pts.length; p++) for (let i = 0; i <= 8; i++) {
      const u = i / 8, x = pts[p - 1][0] + (pts[p][0] - pts[p - 1][0]) * u, y = pts[p - 1][1] + (pts[p][1] - pts[p - 1][1]) * u, z = pts[p - 1][2] + (pts[p][2] - pts[p - 1][2]) * u;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (Math.abs(a) + Math.abs(b) < 2) s.set(Math.round(x + a), Math.round(y), Math.round(z + b), (p * 8 + i) % 2 ? HOSE_D : HOSE);
    }
  }
  // 흉터 (팔·배·엉덩이에 몇 줄, 피는 적게)
  for (const [x0, y0, z0, n] of [[X - 2, 7, 3, 5], [-6, -6, Math.floor(zc) + 6, 6], [-4, -3, Math.floor(zc) - 10, 5]]) for (let i = 0; i < n; i++) { const yy = y0 - Math.round(i * .5), xx = x0 + (x0 < 0 ? 0 : -i), zz = z0 + i; for (let x = xx + 4; x >= xx - 12; x--) if (isQSkin(s.get(x, yy, zz))) { if (surf(s, x, yy, zz)) s.set(x, yy, zz, SCAR_Q); break; } }
  return { g, s, origin: [X / 2 + dx, dn, D / 2 + pz], joint: TH - 1 + dn, far: dn };
}
function queenArm(front) {
  const a0 = armShape(Q_ARM, (rg, x, y, z) => qSkin(x, y, z), front);
  const a = widen(a0, 6, 6, 0, 14), s = a.s, W = Q_ARM.W, D = Q_ARM.D, AH = Q_ARM.AH, og = front ? 1 : -1, oz = front ? D - 1 : 0;
  // 가시 어깨 갑옷: 어깨를 덮는 둥근 쇠판 + 아래 겹판 + 바깥·위로 뻗은 큰 가시
  const cz = D / 2 + og * 1.5, outer = z => Math.max(-1, Math.min(1, (z + .5 - D / 2) * og / (D / 2 + 3)));
  ell(s, W / 2, AH - 5, cz, W / 2 + 3.4, 5.8, D / 2 + 3.2, metal, (x, y, z) => y >= AH - 5 - Math.round((outer(z) + 1) * 2.2));
  for (let y = AH - 11; y <= AH - 9; y++) ell(s, W / 2, y, cz, W / 2 + 2.6, 1.6, D / 2 + 2.6, (x, yy, z) => yy === AH - 9 ? shade(IRON, 1.1) : metal(x, yy, z), (x, yy, z) => yy === y && outer(z) > .05);
  for (let y = AH - 11; y < AH; y++) for (let z = -9; z <= D + 8; z++) for (let x = -6; x <= W + 5; x++) if (surf(s, x, y, z) && !isQSkin(s.get(x, y, z)) && s.get(x, y - 1, z) < 0 && (x + z) % 3 === 0) stud(s, x, y, z);
  const ez = Math.round(cz + og * (D / 2 + 2.4));
  for (const [dx, dy, len, rr] of [[0, -2, 8, 2.1], [-4, -3, 6, 1.7], [4, -3, 6, 1.7], [0, -7, 5, 1.5]]) cone(s, Math.round(W / 2 + dx), AH + dy, ez, [dx * .1, dy > -5 ? .55 : .1, og], len, rr, IRON);
  if (front) {
    // 쇠사슬을 감은 팔뚝: 고리 무늬 띠 세 줄 + 주먹 앞으로 빠져나온 사슬
    for (const y0 of [6, 9, 12]) for (let y = y0; y <= y0 + 1; y++) {
      let i = 0;
      for (let k = 0; k < 64; k++) { const a = k / 64 * Math.PI * 2, x = Math.round(W / 2 - .5 + Math.cos(a) * (W / 2 + .9)), z = Math.round(D / 2 - .5 + Math.sin(a) * (D / 2 + .9)); if (s.get(x, y, z) < 0 || isQSkin(s.get(x, y, z))) { s.set(x, y, z, ((k >> 1) + y) % 3 === 0 ? STEEL_D : (y === y0 ? STEEL : STEEL_L)); i++; } }
    }
    chainLine(s, [[W, 12, Math.floor(D / 2)], [W, 6, Math.floor(D / 2) + 1], [W, 1, Math.floor(D / 2)]]);
  } else {
    // 뒷팔: 가시 박힌 쇠 팔찌
    for (let y = Q_ARM.w1; y <= Q_ARM.fo1 + 1; y++) for (let z = -1; z <= D; z++) for (let x = -1; x <= W; x++) { const ins = x >= 0 && x < W && z >= 0 && z < D; if (!ins && s.get(x, y, z) < 0 && (s.get(Math.max(0, Math.min(W - 1, x)), y, Math.max(0, Math.min(D - 1, z))) >= 0)) s.set(x, y, z, y === Q_ARM.w1 || y === Q_ARM.fo1 + 1 ? shade(IRON, 1.1) : metal(x, y, z)); }
    for (const [x, zz, d] of [[Math.round(W / 2), oz + og * 2, [0, .2, og]], [W + 1, Math.round(D / 2), [1, .2, 0]], [Math.round(W / 2), D - 1 - oz - og * 2, [0, .2, -og]]]) cone(s, x, 9, zz, d, 4, 1.3, IRON);
  }
  // 이두에 흉터 한 줄
  for (let i = 0; i < 5; i++) recolor(s, 3 + i, 16 - Math.round(i * .4), oz, SCAR_Q);
  return a;
}
function queenLeg() {
  const P = Q_LEG;
  const g0 = legShape(P, (rg, x, y, z) => rg === 'pant' ? qSkin(x, y, z) : rg === 'sole' ? (x % 2 ? 0x2a2420 : 0x1c1814) : metal(x, y, z));
  const { g, s } = padLeg(g0, 2, 4), D = P.D;
  // 굵은 허벅지: 다리 위쪽을 크게 부풀림
  ell(s, 8.4, 18, D / 2, 9.2, 8, 8.9, qSkin, (x, y) => y >= P.boot1 + 1);
  ell(s, 8.6, 11.5, D / 2, 7.6, 3, 7.6, qSkin, (x, y) => y >= P.boot1 + 1);
  // 허벅지 끈: 가죽 띠 + 바깥 쇠고리
  for (let y = 16; y <= 17; y++) for (let z = -2; z <= D + 1; z++) for (let x = -2; x <= P.Wx; x++) if (surf(s, x, y, z)) s.set(x, y, z, y === 17 && (x + z) % 4 === 0 ? STUD : leather(x, y, z));
  // 큰 가시 장화: 리벳 띠 + 윗단 넓은 테 + 옆·앞 가시
  for (const y of [P.sole + 2, P.sole + 5, P.boot1]) for (let z = -1; z <= D; z++) for (let x = -1; x <= P.Wx; x++) {
    if (s.get(x, y, z) >= 0 && surf(s, x, y, z)) s.set(x, y, z, (x + z) % 3 === 0 ? STUD : shade(IRON, .78));
    else if (y === P.boot1 && s.get(x, y, z) < 0 && (s.get(x + 1, y, z) >= 0 || s.get(x - 1, y, z) >= 0 || s.get(x, y, z + 1) >= 0 || s.get(x, y, z - 1) >= 0) && x <= P.px1 + 1) s.set(x, y, z, shade(IRON, 1.12));
  }
  for (const [z, dz] of [[-1, -1], [D, 1]]) for (const y of [4, 8]) cone(s, 8, y, z, [0, .15, dz], 3.5, 1.2, IRON);
  cone(s, P.px1 + 1, 8, Math.floor(D / 2), [1, .25, 0], 3.5, 1.2, IRON);
  cone(s, P.toe + 1, 3, Math.floor(D / 2), [1, 0, 0], 2.5, 1, IRON);
  // 허벅지 칼자국 (앞면)
  for (let i = 0; i < 6; i++) { const y = 13 + Math.round(i * .5), z = 4 + i; const fx = frontX(s, y, z, P.Wx + 4, 0); if (fx > -99) s.set(fx, y, z, SCAR_Q); }
  return g;
}
function queen(r) {
  const head = queenHelmet(), torso = queenTorso(), armF = queenArm(true), armB = queenArm(false), leg = queenLeg();
  return assemble(r, { ...Q, height: 3.06 /* [charvis] 키(철구·판정 높이)는 예전 그대로 — 높아진 갈기는 장식 */, head, torso, armF, armB, leg, legO: [(Q_LEG.px0 + Q_LEG.px1) / 2 + .5 + 2, Q_LEG.D / 2 + 4],
    opts: { brawl: { arm: .18, hand: .5, leg: .12 }, armSpread: .16, legSpread: .2, female: true, flail: QUEEN_FLAIL } });
}
// 철구: 녹슨 쇠공 + 리벳 이음 띠 + 사방 가시 + 위쪽 사슬 고리(눈). 원점 = 공 가운데
function queenBall(r) {
  const R = 5.5, C = 13, g = new VoxGrid(27, 27, 27);
  ell(g, C, C, C, R, R, R, (x, y, z) => (Math.abs(y + .5 - C) < .7 || Math.abs(x + .5 - C) < .7) ? ((x + y + z) % 3 === 0 ? STUD : shade(IRON, .72)) : metal(x, y, z));
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) dirs.push([a, b, c]);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) dirs.push([a, 0, b]);
  for (const d of dirs) { const l = Math.hypot(...d); cone(g, Math.round(C + d[0] / l * (R - 1)), Math.round(C + d[1] / l * (R - 1)), Math.round(C + d[2] / l * (R - 1)), d, 4.5, 1.6, IRON); }
  // 사슬 고리(눈): 위쪽 받침 + x-y 평면 고리
  for (let y = Math.floor(C + R - 1); y <= C + R + 1; y++) for (let x = C - 2; x <= C + 1; x++) for (let z = C - 2; z <= C + 1; z++) g.set(x, y, z, STEEL_D);
  for (let y = Math.floor(C + R); y <= C + R + 6; y++) for (let x = C - 4; x <= C + 4; x++) { const d = Math.hypot(x + .5 - C, y + .5 - (C + R + 3)); if (d >= 1.4 && d <= 2.9) for (let z = C - 1; z <= C; z++) g.set(x, y, z, d > 2.3 ? STEEL : STEEL_L); }
  return meshGrid(r, g, H, [C, C, C]);
}
// 사슬 고리 하나: 긴 축 x (바깥 6칸 × 높이 4칸 × 두께 2칸, 가운데 구멍). 원점 = 고리 가운데
function chainLink(r) {
  const g = new VoxGrid(6, 4, 2);
  for (let z = 0; z < 2; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) {
    if ((x === 0 || x === 5) && (y === 0 || y === 3)) continue;
    if (x >= 1 && x <= 4 && y >= 1 && y <= 2) continue;
    g.set(x, y, z, y === 3 ? STEEL_L : (x + z) % 3 === 0 ? RUST : STEEL);
  }
  return meshGrid(r, g, H, [3, 2, 1]);
}

// ---------------------------------------------------------------- 철구·사슬 그리기 도우미 (보스 AI·무기방에서 씀)
const _M = mat4.create(), _P = mat4.create(), _B = mat4.create();
// 쥔 점(세계 좌표): handF 끝 (다른 무기 손잡이와 같은 자리)
export function queenGrip(a, out = [0, 0, 0]) {
  a.rootMatrix(_M); a.partMatrix('handF', _M, _P); mat4.translate(_P, 0, -a.model.handLen, 0);
  return mat4.point(out, _P, 0, 0, 0);
}
// 위치 p, x축 방향 ax(단위), x축 둘레로 roll 돌리고 배율 s인 행렬
function frame(out, p, ax, roll, s) {
  const ref = Math.abs(ax[1]) < .9 ? [0, 1, 0] : [1, 0, 0];
  let zx = ax[1] * ref[2] - ax[2] * ref[1], zy = ax[2] * ref[0] - ax[0] * ref[2], zz = ax[0] * ref[1] - ax[1] * ref[0];
  const zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
  const yx = zy * ax[2] - zz * ax[1], yy = zz * ax[0] - zx * ax[2], yz = zx * ax[1] - zy * ax[0];
  const c = Math.cos(roll), sn = Math.sin(roll);
  const Y = [yx * c + zx * sn, yy * c + zy * sn, yz * c + zz * sn], Z = [zx * c - yx * sn, zy * c - yy * sn, zz * c - yz * sn];
  out.fill(0);
  out[0] = ax[0] * s; out[1] = ax[1] * s; out[2] = ax[2] * s;
  out[4] = Y[0] * s; out[5] = Y[1] * s; out[6] = Y[2] * s;
  out[8] = Z[0] * s; out[9] = Z[1] * s; out[10] = Z[2] * s;
  out[12] = p[0]; out[13] = p[1]; out[14] = p[2]; out[15] = 1;
  return out;
}
// 여왕의 쇠사슬 철구 그리기: a = 여왕 Actor, ball = [x,y,z] 공 가운데(세계 좌표), o.sag = 사슬 처짐(m, 늘어진 사슬), o.spin = 공 돌기(rad), o.tint
// 손(쥔 점) → 공의 눈까지 고리를 엮어 그림 (공은 눈이 손 쪽을 향하게 돔). 돌려주는 값: 쥔 점 [x,y,z]
export function drawQueenFlail(r, a, ball, o = {}) {
  const s = a.scale, p0 = queenGrip(a), F = QUEEN_FLAIL;
  let dx = p0[0] - ball[0], dy = p0[1] - ball[1], dz = p0[2] - ball[2]; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
  // 공: +y(눈)가 손 쪽 → 축 바꾼 frame (x축 자리에 눈 방향을 넣고 -90° 돌림)
  frame(_B, ball, [dx, dy, dz], o.spin ?? 0, s);
  const t0 = [_B[0], _B[1], _B[2]], t1 = [_B[4], _B[5], _B[6]];   // 눈 방향을 y축으로: x ← -y, y ← x
  _B[0] = -t1[0]; _B[1] = -t1[1]; _B[2] = -t1[2]; _B[4] = t0[0]; _B[5] = t0[1]; _B[6] = t0[2];
  r.drawMesh(getBallMesh(r), _B, o.tint);
  const e = [ball[0] + dx * F.eye * s, ball[1] + dy * F.eye * s, ball[2] + dz * F.eye * s];
  // 사슬: 손 → 눈 (2차 베지어, 가운데를 sag만큼 아래로)
  const sag = o.sag ?? 0, mid = [(p0[0] + e[0]) / 2, (p0[1] + e[1]) / 2 - sag * 2, (p0[2] + e[2]) / 2];
  const bez = (u, k) => (1 - u) * (1 - u) * p0[k] + 2 * u * (1 - u) * mid[k] + u * u * e[k];
  let len = 0, prev = p0; const N = 24; for (let i = 1; i <= N; i++) { const q = [bez(i / N, 0), bez(i / N, 1), bez(i / N, 2)]; len += Math.hypot(q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]); prev = q; }
  const n = Math.max(2, Math.round(len / (F.pitch * s))), link = getLinkMesh(r);
  for (let i = 0; i < n; i++) {
    const u = (i + .5) / n, p = [bez(u, 0), bez(u, 1), bez(u, 2)], u2 = Math.min(1, u + .02), u1 = Math.max(0, u - .02);
    let ax = [bez(u2, 0) - bez(u1, 0), bez(u2, 1) - bez(u1, 1), bez(u2, 2) - bez(u1, 2)]; const l = Math.hypot(...ax) || 1; ax = ax.map(v => v / l);
    r.drawMesh(link, frame(_M, p, ax, i % 2 ? Math.PI / 2 : 0, s), o.tint);
  }
  return p0;
}
// 철구·고리 메시 (models.js getModel 캐시를 거치지 않고 여기서 한 번만 만듦 — 순환 import 피함)
let ballMesh = null, linkMesh = null;
const getBallMesh = r => (ballMesh ??= queenBall(r)).mesh;
const getLinkMesh = r => (linkMesh ??= chainLink(r)).mesh;

// =====================================================================================
// 춤추는 손님 (배경 군중, 가볍게): 온몸을 감싼 검은 라텍스 — 남(떡대) / 여(늘씬 + 포니테일)
// 반짝이는 라텍스: 어두운 바탕 + 밝은 하이라이트 복셀 (색 조명이 비치면 잘 보이게)
// =====================================================================================
const LTX = 0x17151b, LTX_M = 0x24222a, LTX_H = 0x5a5866, LTX_S = 0x9a98a8;
// 위쪽·앞쪽 면에 세로 하이라이트 줄 (광택)
const latex = (x, y, z) => { const h = (x * 3 + z * 5 + Math.floor(y / 4)) % 11; return h === 0 ? LTX_S : h <= 2 ? LTX_H : hash3(x, y, z) < .3 ? LTX_M : LTX; };
const STRAP = 0x5a3a26, STRAP_D = 0x40281a, BUCKLE = 0xb4b0a4;                    // 갈색 가죽 끈·쇠 버클
const strapC = (x, y, z) => pick(x, y, z, STRAP, STRAP_D, shade(STRAP, 1.15), .2, .1);
// 둘레 띠 (격자 g의 y줄 겉면) + 앞(+x)에 네모 버클
function band(g, y, x0, x1, z0, z1, buckle = true) {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (surf(g, x, y, z)) g.set(x, y, z, strapC(x, y, z));
  if (!buckle) return;
  const zc = Math.floor((z0 + z1) / 2), fx = frontX(g, y, zc, x1, x0);
  if (fx > -99) for (const [dy, dz] of [[1, -1], [1, 0], [1, 1], [0, -1], [0, 1], [-1, -1], [-1, 0], [-1, 1]]) g.set(fx + 1, y + dy, zc + dz, BUCKLE);
}
function latexHood(s, female) {
  // 머리 전체를 덮은 라텍스 두건: 가늘게 뚫린 눈구멍(화난 눈만 보임) + 얼굴 한가운데를 세로로 내리는 지퍼 + 뒤통수 끈
  faceBase(s, { skin: LTX, mouth: 'frown', eyes: false, brow: false, nose: false, ears: false, cranium: female ? 3.2 : 2.6, scalp: latex });
  for (let y = 0; y <= 12; y++) for (let z = 1; z <= 16; z++) for (let x = 5; x <= 19; x++) if (s.get(x, y, z) >= 0) s.set(x, y, z, latex(x, y, z));
  for (let y = 7; y <= 9; y++) for (const z of [3, 14]) for (let x = 15; x <= 17; x++) recolor(s, x, y, z, -1);
  s.fill(18, 3, 7, 18, 4, 10, LTX_M);                                             // 코 볼록
  const EY = 0xc89070;
  for (const [z0, pz] of [[4, 6], [11, 11]]) {                                   // 눈구멍: 살빛 틈 + 노려보는 동공 + 위를 누르는 두건 주름
    s.fill(17, 5, z0, 17, 5, z0 + 2, EY); s.set(17, 5, pz, 0x140c08);
    s.set(17, 6, pz === 6 ? z0 + 2 : z0, EY);                                    // 안쪽 끝이 올라간 화난 눈매
    for (let z = z0 - 1; z <= z0 + 3; z++) s.set(18, 6, z, LTX_H);
  }
  for (let y = -1; y <= 9; y++) { s.set(18, y, 8, y % 2 ? STEEL_L : STEEL_D); s.set(18, y, 9, y % 2 ? STEEL_D : STEEL_L); }   // 세로 지퍼
  s.set(19, 1, 8, BUCKLE); s.set(19, 0, 8, BUCKLE);                              // 지퍼 손잡이
  for (let y = 2; y <= 10; y += 2) { s.set(5, y, 7, BUCKLE); s.set(5, y, 10, BUCKLE); s.set(4, y + 1, 8, 0x8a7a60); s.set(4, y + 1, 9, 0x8a7a60); }   // 뒤통수 끈 구멍 + X자 끈
  if (female) {
    // 정수리에서 높이 솟았다가 뒤로 늘어지는 굵은 포니테일 (묶음 쇠고리 + 여러 가닥)
    for (let y = 12; y <= 14; y++) for (let x = 9; x <= 12; x++) for (let z = 7; z <= 10; z++) s.set(x, y, z, y === 13 ? BUCKLE : LTX);
    for (let k = 0; k < 7; k++) {
      const z0 = 6 + (k % 4) + (k > 3 ? .5 : 0), sp = (k - 3) * .18;
      for (let i = 0; i <= 26; i++) {
        const u = i / 26, x = Math.round(11 - u * 9 - Math.sin(u * 2.6) * 1.5), y = Math.round(15 + Math.sin(Math.min(1, u * 1.6) * Math.PI * .5) * 5 - Math.max(0, u - .35) * 26), z = Math.round(z0 + sp * i * .4);
        s.set(x, y, z, (i + k) % 6 === 0 ? 0x3a3640 : 0x0e0c10); s.set(x - 1, y, z, 0x16141a);
      }
    }
  } else {
    for (let x = 6; x <= 18; x++) for (const z of [8, 9]) { let top = -1; for (let y = 20; y >= 0; y--) if (s.get(x, y, z) >= 0) { top = y; break; } if (top >= 0 && x <= 15) s.set(x, top + 1, z, x % 3 === 0 ? STUD : LTX_M); }   // 정수리 솔기
  }
}
// [crowdlod] 가벼운 관객 머리: 거의 상자인 검은 두건 + 밝게 뚫린 눈구멍 둘 (굵은 복셀 2칸 단위에 맞춰 줄여도 남게 — 짝수 칸에서 시작)
function boxHood(s, female) {
  const L = NIGHTCLUB_CROWD.boxHead;
  s.fill(6, 0, 2, 17, 11, 15, LTX);                                              // 머리 상자
  s.fill(8, 12, 4, 15, 13, 13, LTX);                                             // 정수리 한 단 (위가 둥그스름하게)
  for (const z0 of [4, 10]) s.fill(14, 6, z0, 17, 7, z0 + 3, L.eye);             // 눈구멍 (굵은 칸 가로 2 × 세로 1)
  if (female) {   // 포니테일은 남김 (남녀 구별)
    s.fill(8, 14, 6, 11, 15, 9, LTX);
    for (let i = 0; i <= 10; i++) { const x = 8 - Math.round(i * .6), y = 15 - Math.round(Math.max(0, i - 3) * 1.6); s.fill(x - 1, y - 1, 6, x, y, 9, 0x0e0c10); }
  }
}
function dancer(r, female) {
  const SK = female ? { THn: 9, AU: 7, AL: 9, LU: 9, LL: 10, shZ: 10, hipZ: .19, shUp: 3 } : { THn: 11, AU: 8, AL: 10, LU: 8, LL: 10, shZ: 14, hipZ: .24, shUp: 3 };
  const T = female ? { X: 9, TH: 9, D: 15, chestY: [5, 6] } : { X: 12, TH: 11, D: 23, chestY: [6, 9], inset: y => y <= 1 ? 3 : y <= 3 ? 2 : 0 };
  const AP = female ? { W: 7, D: 7, AH: 16, f1: 4, w1: 6, fo1: 8, b1: 11 } : { W: 11, D: 11, AH: 18, f1: 5, w1: 6, fo1: 9, b1: 12, foreBulge: true };
  const LP = female ? { Wx: 11, D: 8, LH: 19, boot1: 8, toe: 10, px0: 1, px1: 7, sole: 2 } : { Wx: 13, D: 10, LH: 18, boot1: 7, toe: 12, px0: 1, px1: 9, sole: 2 };
  const hd = headGrid(30, 44, 30, 8, 6, 6);
  if (NIGHTCLUB_CROWD.lowPoly && NIGHTCLUB_CROWD.boxHead) { boxHood(hd.s, female); hd.g.lodDown = 1; } else latexHood(hd.s, female);
  const tg = torsoGrid(T, 5, 18, 5, 3, 6), t = tg.s;
  torsoShape(t, T, (rg, x, y, z) => latex(x, y, z));
  if (female) {   // 잘록한 허리·엉덩이 곡선 (옆에서 구별되게)
    for (const zz of [T.D / 2 - 3, T.D / 2 + 3]) ell(t, 2.5, 1, zz, 4, 3, 3.6, latex, (x, y) => y >= -2);
    for (const zz of [T.D / 2 - 2.6, T.D / 2 + 2.6]) ell(t, T.X - .5, 5.5, zz, 1.6, 1.8, 2.2, latex);
  }
  const zc = T.D / 2;
  for (let y = 1; y < T.TH; y++) { const fx = frontX(t, y, Math.floor(zc), T.X + 3, 0); if (fx > -99) t.set(fx, y, Math.floor(zc), y % 2 ? STEEL_L : STEEL_D); }   // 앞 지퍼
  if (!female) {
    // X자 가슴 마구 + 가운데 큰 O자 고리
    for (let i = 0; i <= 14; i++) for (const sg of [-1, 1]) { const y = 1 + Math.round(i * (T.TH - 1) / 14), z = Math.round(zc + sg * (7 - i)); for (let x = -2; x <= T.X + 3; x++) if (surf(t, x, y, z) && (x >= T.X - 2 || x <= 1)) t.set(x, y, z, strapC(x, y, z)); }
    const fy = Math.round(T.TH / 2 + .5), fx = frontX(t, fy, Math.floor(zc), T.X + 3, 0) + 1;
    for (let y = fy - 2; y <= fy + 2; y++) for (let z = Math.floor(zc) - 2; z <= Math.floor(zc) + 2; z++) if (Math.abs(Math.hypot(y - fy, z - Math.floor(zc)) - 1.9) < .6) t.set(fx, y, z, BUCKLE);
  }
  band(t, 1, -2, T.X + 3, -1, T.D);                                              // 허리띠 + 버클
  if (!female) band(t, 2, -2, T.X + 3, -1, T.D, false);
  const ncx = T.X / 2 + .5;                                                      // 목 끈(초커) + 앞 고리
  for (let z = -1; z <= T.D; z++) for (let x = -1; x <= T.X + 1; x++) { const d = Math.hypot((x + .5 - ncx) / (T.X / 2 - .5), (z + .5 - zc) / (T.D / 2 - 3.5)); if (d <= 1.05 && d >= .6) t.set(x, T.TH, z, (x + z) % 4 === 0 ? BUCKLE : STRAP); }
  t.set(T.X, T.TH - 1, Math.floor(zc), BUCKLE); t.set(T.X, T.TH - 2, Math.floor(zc), BUCKLE);
  const mkArm = front => {
    const a = armShape(AP, (rg, x, y, z) => latex(x, y, z), front);
    band(a.s, AP.w1, 0, AP.W, 0, AP.D - 1); band(a.s, AP.w1 - 1, 0, AP.W, 0, AP.D - 1, false);   // 손목 버클 띠
    if (!female) band(a.s, AP.fo1 + 2, 0, AP.W, 0, AP.D - 1, false);           // 팔뚝 띠
    return a;
  };
  const armF = mkArm(true), armB = mkArm(false);
  const leg = legShape(LP, (rg, x, y, z) => rg === 'sole' ? 0x0a080c : latex(x, y, z));
  for (const y of [LP.boot1 - 1, LP.boot1 + 2]) band(leg, y, 0, LP.Wx, 0, LP.D - 1);   // 장화 버클 띠 두 줄
  return assemble(r, { ...SK, head: hd, torso: tg, armF, armB, leg, legO: [(LP.px0 + LP.px1) / 2 + .5, LP.D / 2],
    opts: { brawl: { arm: .1, hand: .4, leg: .15 }, armSpread: .2, legSpread: .08, female, crowd: true, lod: NIGHTCLUB_CROWD.lowPoly } });
}

// =====================================================================================
// [ending] 엔딩 뒤 인간형 펄리수 'pearl_android' (docs/art/ending/ p2_body·p4_happy): 하이퍼셀로 기억을 되찾은 여동생의 안드로이드 몸
//  2026-12-06 사용자: "펄리수의 모습은 오프닝 타이틀에 나오는 눈물흘리는 여성으로" — 타이틀 그림(img/title_hero.png)의 여동생 그대로:
//  긴 갈색 웨이브 머리, 밝은 살빛, 파란 눈, 깃을 세운 빨간 가죽 재킷(짧게) + 검은 바지·장화. 사람과 똑같아 보이는 안드로이드. 채찍은 FLEX 'whip'(손에 붙음 — pearl_mate.js)
// =====================================================================================
const PSKIN = 0xe9bf9c, JACKET = 0xa8261e, PHAIR = 0x5c2a16, PHAIR_L = 0x82401f, PHAIR_D = 0x3c1a0c, PEYE = 0x3a78c8;
const jacketC = (x, y, z) => pick(x, y, z, JACKET, shade(JACKET, .8), shade(JACKET, 1.14), .2, .1);
const pLatex = (x, y, z) => pick(x, y, z, 0x1e1b22, 0x131117, 0x38323e, .18, .12);
// 긴 갈색 웨이브 머리 (타이틀의 여동생): 정수리를 덮고, 얼굴 옆·뒤로 어깨 아래까지 물결치며 늘어짐 (앞 이마는 옆가르마 앞머리)
function hairLongWavy(s) {
  const hc = (x, y, z) => { const k = (y + Math.round(z * .7) + (x >> 1)) % 4; return k === 0 ? PHAIR_L : k === 2 ? PHAIR_D : hash3(x, y, z) < .15 ? PHAIR_L : PHAIR; };
  ell(s, 11.8, 9.6, 8.5, 7.2, 5.4, 8, hc, (x, y, z) => y >= 7 && !(x >= 17 && y <= 9));   // 정수리
  for (let z = 3; z <= 14; z++) for (let y = 9; y <= 11; y++) if (s.get(18, y, z) < 0 && (z <= 9 || y >= 10)) s.set(18, y, z, hc(18, y, z));   // 옆가르마 앞머리
  // 뒤·옆으로 늘어진 굵은 웨이브 다발 (얼굴 앞 x>=15는 비움)
  for (let k = 0; k < 26; k++) {
    const a = -Math.PI * .62 + (k / 25) * Math.PI * 1.24, ox = Math.cos(a), oz = Math.sin(a);
    const sx = 11.8 - ox * 6.2, sz = 8.5 + oz * 7.2, len = 16 + Math.round(hash3(k, 3, 1) * 6) - (ox < -.3 ? 0 : 3);
    for (let i = 0; i <= len; i++) {
      const w = Math.sin(i * .55 + k) * 1.1, x = Math.round(sx - ox * Math.min(i, 5) * .35), z = Math.round(sz + oz * (Math.min(i, 6) * .3 + w)), y = 10 - i;
      if (x >= 15) continue;
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0]]) if (s.get(x + dx, y, z + dz) < 0) s.set(x + dx, y, z + dz, hc(x + dx, y, z + dz));
    }
  }
}
// [pearlbody] 2026-12-06 사용자 "펄리수 모델링을 좀더 여성스러운 몸매로 수정해줘": 채찍 여전사 틀(BUILD.lean — 넓은 어깨·큰 주먹·일자 허리)을 버리고
//  좁은 어깨, 가슴 곡선, 잘록한 맨 허리, 둥근 골반·엉덩이, 가는 팔·작은 장갑 손, 긴 다리·도톰한 허벅지, 굽 있는 무릎 장화. 수치는 PEARL_BODY
const PEARL_BODY = {
  SK: { THn: 11, AU: 7, AL: 9, LU: 9, LL: 10, shZ: 8.6, hipZ: .15, shUp: 2 },
  T: { X: 8, TH: 11, D: 15, chestY: [7, 9], trap: 1,
       inset: y => y <= 1 ? 1 : y === 2 ? 2 : y <= 5 ? 4 : y === 6 ? 3 : y === 7 ? 2 : 1 },   // 골반(넓게) → 허리(잘록) → 가슴
  A: { W: 6, D: 6, AH: 16, f1: 3, w1: 5, fo1: 8, b1: 11, foIn: 1, wIn: 1 },      // 가는 팔, 작은 손
  L: { Wx: 10, D: 6, LH: 19, boot1: 9, toe: 9, px0: 1, px1: 6, sole: 2 },      // 긴 다리, 무릎까지 오는 장화
};
function pearlAndroid(r) {
  const B = PEARL_BODY, T = B.T, skin = PSKIN;
  const skinC = (x, y, z) => pick(x, y, z, skin, shade(skin, .93), shade(skin, 1.05), .16, .08);
  const hd = headGrid(34, 48, 36, 8, 14, 9), s = hd.s;
  faceBase(s, { skin, mouth: 'none', brow: 0x3a1a10, cranium: 3, eyeH: 2, eyeY: 4, angry: false, nose: true });
  for (let z = 6; z <= 11; z++) s.set(17, 1, z, 0xa83848);                    // 붉은 입술 + 살짝 올라간 입꼬리 (미소)
  s.set(17, 2, 5, 0xa83848); s.set(17, 2, 12, 0xa83848);
  for (const z of [5, 12]) { s.set(17, 4, z, PEYE); s.set(17, 5, z, shade(PEYE, .7)); }   // 파란 눈동자 (타이틀의 여동생)
  for (const z of [3, 4, 13, 14]) s.set(17, 6, z, 0x24120c);                  // 속눈썹 (눈 바깥 위로)
  hairLongWavy(s);
  // 몸통: 짧은 빨간 재킷(가슴 위) + 앞 가운데 검은 속옷 + 맨 허리(인조 피부) + 검은 바지 허리
  const tg = torsoGrid(T, 6, 22, 7, 4, 8), t = tg.s, zc = T.D / 2, hem = T.chestY[0] - 2;
  const openFront = (x, z) => x >= T.X - 2 && Math.abs(z + .5 - zc) < 2.6;    // 열린 재킷 앞 (검은 속옷이 보임)
  const body = (x, y, z) => y < 2 ? pLatex(x, y, z) : y < hem ? skinC(x, y, z) : openFront(x, z) ? pLatex(x, y, z) : jacketC(x, y, z);
  torsoShape(t, T, (rg, x, y, z) => body(x, y, z));
  // 가슴: 앞으로 둥글게 두 덩이 (가운데는 속옷, 바깥은 재킷)
  for (const zz of [zc - 3, zc + 3]) ell(t, T.X - .4, T.chestY[0] + 1.2, zz, 2.4, 2.2, 2.6, (x, y, z) => Math.abs(z + .5 - zc) < 2.2 || x >= T.X + 1 && Math.abs(z + .5 - zc) < 3.4 ? pLatex(x, y, z) : jacketC(x, y, z), (x) => x >= T.X - 2);
  // 골반·엉덩이: 옆으로 둥근 골반 + 뒤로 나온 엉덩이 (검은 바지)
  for (const zz of [zc - 4.4, zc + 4.4]) {
    ell(t, T.X / 2 - .3, .4, zz, T.X / 2 + .3, 2.8, 3.8, pLatex, (x, y) => y <= 2);
    ell(t, 1.2, .2, zz + (zz > zc ? -.6 : .6), 2.6, 2.6, 3.0, pLatex, (x, y) => x <= 3 && y <= 2);   // 엉덩이 (뒤 = -x)
  }
  for (let z = 0; z < T.D; z++) for (let x = -4; x <= T.X + 3; x++) if (surf(t, x, 2, z)) t.set(x, 2, z, 0x2c2830);   // 바지 허리단
  for (const dy of [0, 1]) { const fx = frontX(t, 3 + dy, Math.floor(zc), T.X + 4, 0); if (fx > -99) t.set(fx, 3 + dy, Math.floor(zc), shade(skin, .78)); }   // 배꼽 · 가운데 이음매
  for (const dy of [0, 1]) for (let z = 0; z < T.D; z++) for (let x = -2; x <= T.X + 4; x++) if (surf(t, x, hem + dy, z) && t.get(x, hem + dy, z) !== undefined && !openFront(x, z)) { if (dy === 0) t.set(x, hem, z, shade(JACKET, .7)); }   // 재킷 아랫단
  for (let y = hem; y < T.TH; y++) for (const z of [Math.floor(zc) - 3, Math.ceil(zc) + 2]) { const fx = frontX(t, y, z, T.X + 6, T.X - 3); if (fx > -99) t.set(fx, y, z, shade(JACKET, .66)); }   // 재킷 깃
  for (let y = T.TH; y <= T.TH + 2; y++) for (let z = 0; z < T.D; z++) for (let x = 0; x <= T.X; x++) {   // 세운 깃 (목 뒤·옆을 감쌈, 앞은 열림)
    const d = Math.hypot((x + .5 - T.X / 2) / (T.X / 2), (z + .5 - zc) / (T.D / 2 - 2.5));
    if (d <= 1.08 && d >= .72 && !(x >= T.X - 2 && Math.abs(z + .5 - zc) < 2.5)) t.set(x, y, z, y === T.TH + 2 ? shade(JACKET, 1.15) : jacketC(x, y, z));
  }
  // 팔: 재킷 소매 + 손목 맨살 + 검은 장갑 (가늘게)
  const mkArm = front => armShape(B.A, (rg, x, y, z) => rg === 'fist' ? pLatex(x, y, z) : rg === 'wrist' ? skinC(x, y, z) : jacketC(x, y, z), front);
  const armF = mkArm(true), armB = mkArm(false);
  // 다리: 허벅지는 위로 갈수록 도톰하게, 굽 있는 무릎 장화 (발 아치 밑을 비워 굽처럼)
  const L = B.L, leg = legShape(L, (rg, x, y, z) => rg === 'sole' ? 0x0a080c : y === L.boot1 ? 0x2c2830 : pLatex(x, y, z));
  for (let y = L.LH - 7; y < L.LH; y++) { const k = y >= L.LH - 4 ? 1 : 0; for (let z = 0; z < L.D; z++) { leg.set(L.px0 - 1, y, z, pLatex(L.px0 - 1, y, z)); if (k) leg.set(L.px1 + 1, y, z, pLatex(L.px1 + 1, y, z)); } }
  for (let y = L.sole + 2; y < L.boot1 - 2; y++) for (const x of [L.px0, L.px1]) for (const z of [0, L.D - 1]) leg.set(x, y, z, -1);   // 가는 종아리
  for (let x = 3; x <= 6; x++) for (let z = 0; z < L.D; z++) leg.set(x, 0, z, -1);                     // 굽: 아치 밑 비움
  for (let z = 0; z < L.D; z++) for (const x of [0, 1]) leg.set(x, 0, z, 0x18141a);
  return assemble(r, { ...B.SK, head: hd, torso: tg, armF, armB, leg, legO: [(L.px0 + L.px1) / 2 + .5, L.D / 2],
    opts: { brawl: { arm: .05, hand: .35, leg: .1 }, armSpread: .12, legSpread: .04, female: true } });
}

// 채찍 손잡이 (검은 가죽 감은 손잡이 + 쇠 머리·고리): w_whip_handle과 같은 크기·원점
function whipHandle(r) {
  const g = new VoxGrid(9, 4, 2);
  for (let x = 0; x <= 8; x++) for (let y = 1; y <= 2; y++) for (let z = 0; z <= 1; z++) g.set(x, y, z, x <= 1 ? STEEL : x >= 7 ? STEEL_D : (x + y) % 3 ? LEA : LEA_L);
  g.fill(0, 0, 0, 0, 3, 1, STEEL_L);
  return meshGrid(r, g, H, [3, 2, 1]);
}
// 휘어지는 채찍 설정 (config.js FLEX에 합칠 자리 — AI 작업에서 FLEX/WEAPONS에 넣을 것): 검은 가죽 긴 채찍, 끝에 쇠 가시
export const NC_FLEX = {
  nc_whip: { handleModel: 'nc_whip_handle', handle: .32, segs: 16, seg: .14, stiffIdle: .03, stiffAtk: .5, grav: 16, damp: .9,
             colors: [0x2a2426, 0x1a1618], tip: 0xc4c8ca, size: [.1, .05], crack: true },
};

export const NIGHTCLUB_BUILDERS = {
  whip_mohawk: r => whipWoman(r, { skin: 0xcf9466, build: 'lean', hair: hairMohawk, eyes: 'manic', mouth: 'grin', scalp: SCALP_SHAVED(0xcf9466), cranium: 3 }),
  whip_bob:    r => whipWoman(r, { skin: 0xd8a27c, build: 'ath', hair: hairBob, eyes: 'glazed', mouth: 'grin' }),
  whip_dreads: r => whipWoman(r, { skin: 0xb87a54, build: 'stocky', hair: hairDreads, eyes: 'manic', mouth: 'snarl' }),
  shocker, shock_bomb: shockBomb,
  bigpig: r => bigpig(r, true), bigpig_ring: r => bigpig(r, false),
  queen, queen_ball: queenBall, queen_chain_link: chainLink,
  dancer_m: r => dancer(r, false), dancer_f: r => dancer(r, true),
  nc_whip_handle: whipHandle,
  pearl_android: pearlAndroid,   // [ending] 인간형 펄리수
};
