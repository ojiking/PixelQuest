// 육포 공장(챕터 3) 바닥 장식 — 지형(factory.js)·소품(factory_props.js)과 따로 만듦. 자리는 조립된 배치(lay)에서 계산 → 어떤 조립에도 맞음
//  ① 미리 칠한 핏자국: 핏자국 맵(fx.js Stains, 표면 텍스처)에 직접 칠함 — 묵은 얼룩, 시체를 끌고 간 자국, 배수로·배수구로 흐르는 핏줄기,
//     경사로를 타고 흘러내린 줄, 우리·건조대·도구 벽 앞 핏방울. 층을 옮겨 맵이 지워질 때마다 새 높이 범위에 다시 칠함 (Stains.setBase)
//  ② 피 웅덩이: 물웅덩이(puddles.js puddleBlob)를 진한 검붉은 색으로 — 물 재질(gl.js)에 반사 약하게·물결 거의 없게 (끈적한 피)
//  ③ 흩어진 조각: 뼈(넓적다리·갈비·척추·두개골·턱)·살점(비계 줄)·내장 줄·사슬 더미·바닥 고리 사슬·족쇄(열림·닫힘, 잘린 발이 낀 것)·잔 부스러기
//     뒤 난간에서 늘어뜨린 사슬. 모두 판정 없고 낮음 (싸우는 캐릭터가 가려지지 않게)
//  ④ 꼬챙이에 꽂은 인간돼지 머리: 길 뒤·앞 가장자리, 전투 구역 입구 줄, 경사로 꼭대기 꼬치, 전망 난간, 시체 방 입구·방 안·왕좌 양옆
//     꼬챙이(피가 흘러내림)는 합친 메시, 머리는 인간돼지 모델의 잘린 머리(chars_humanpig.js)를 여러 번 그림
// 컨베이어·꼬챙이 구덩이 위에는 두지 않음. 무너지는 판(피날레) 위 장식은 판과 함께 떨어지게 판 행렬로 그림. 시체 구덩이 바닥도 덮음
// 정적인 것은 x 청크로 합친 메시(화면 근처·같은 높이대만 그림), 가벼운 화면은 잔 부스러기를 뺌. 수치 config.js FACTORY_FLOOR
import { FACTORY_FLOOR, FACTORY_CAGE, FACTORY_FINALE, FACTORY_PROPS } from './config.js';
import { VoxGrid, FACES, hash3 } from './voxel.js';
import { Chunks, chunkVisible, shadeC, mixC, vnoise } from './env.js';
import { puddleBlob } from './puddles.js';
import { rng } from './factory.js';
import { mat4 } from './math.js';
import { getModel } from './models.js';
import { atmosSpots, buildFactoryAtmos, drawFactoryAtmos, disposeFactoryAtmos } from './factory_atmos.js';   // [indoorvis] 훈연로·김 배관·배수구 김

// ---------------------------------------------------------------- 색 (흙빛·녹·누런 뼈, 선명한 건 피뿐)
const BONE = 0xbfae8c, BONE_D = 0x92815f, BONE_L = 0xd4c6a4, MARROW = 0x7a3a2a;
const MEAT = 0x6e2620, MEAT_D = 0x4e1814, MEAT_L = 0x8a3428, FAT = 0xc4ae92, FAT_D = 0xa08c72, GRISTLE = 0xb0948a;
const GUT = 0x8a5048, GUT_D = 0x663630, GUT_L = 0xa06a5c;
const IRON = 0x4e4a46, IRON_D = 0x34302d, IRON_L = 0x7a746c, RUST = 0x6e442c, RUST_D = 0x4a2e20;
const SKIN = 0xb89e8e, SKIN_D = 0x947c6e, BLOOD = 0x9a1214, BLOOD_D = 0x5e0c0e, BLOOD_L = 0xb41a18;
const WOUND = [0xb81c22, 0x8e1018, 0xc8302a];

const Z0 = -6.6, DF = 6.0, Z1F = 7, RZ0 = -4.2, RZ1 = 5.6, PZ0 = -6.2;   // factory.js 바닥 모양과 같은 값 (바닥 뒤 끝·앞 끝, 경사로 폭, 구덩이 뒤 끝)
const GUT0 = -4.15, GUT1 = -3.75, RAIL_Z = -6.4, RAIL_H = 1.0;           // 피 배수로 z 범위, 뒤 난간 z·높이
const SZ0 = -6, SZN = 130;                                                // 핏자국 맵 z 시작(fx.js), 칸 수 (z -6 ~ 7)

const hv = (x, y, z, s = 0) => hash3(x * 7 + s, y * 13 + 3, z * 5 + 11);
const rustC = (seed = 0) => (x, y, z) => { const n = vnoise((x + seed) * .3, (y + z) * .3, 5); return hv(x, y, z, seed) < .12 ? RUST_D : n > .6 ? RUST : n > .4 ? mixC(RUST_D, IRON, .5) : hv(x, y, z, seed + 1) < .3 ? IRON_D : IRON; };
const boneC = (seed = 0) => (x, y, z) => { const h = hv(x, y, z, seed); return h < .08 ? BLOOD_D : h < .14 ? MARROW : h < .32 ? BONE_D : h > .86 ? BONE_L : BONE; };
const meatC = (seed = 0, fa = .9, fb = .6) => (x, y, z) => {
  const h = hv(x, y, z, seed), band = Math.sin((x * fa + z * fb) * 1.1 + y * .7 + seed);
  if (band > .82) return h < .5 ? FAT : FAT_D;                    // 비계 줄
  if (h < .12) return BLOOD_L; if (h < .3) return MEAT_D; if (h > .85) return MEAT_L; return MEAT;
};

// ---------------------------------------------------------------- 복셀 도구
function rod(g, x0, y0, z0, x1, y1, z1, r, col) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 1.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t, cz = z0 + (z1 - z0) * t;
    for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
      if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 + (z + .5 - cz) ** 2 <= r * r + .25) g.set(x, y, z, typeof col === 'function' ? col(x, y, z) : col);
  }
}
function ell(g, cx, cy, cz, rx, ry, rz, col, rough = 0, seed = 0) {
  for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const d = ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 + ((z + .5 - cz) / rz) ** 2 + (hv(x, y, z, seed) - .5) * rough;
    if (d <= 1) g.set(x, y, z, typeof col === 'function' ? col(x, y, z) : col);
  }
}
// 땅에 눕힌 사슬: 점 목록(복셀 좌표, y = 바닥 위 높이)을 따라 고리를 번갈아 눕혔다(구멍 보이게) 세웠다(작은 아치)
function chainPath(g, pts, col) {
  let flat = true, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay, az] = pts[i - 1], [bx, by, bz] = pts[i], L = Math.hypot(bx - ax, bz - az, by - ay) || 1;
    const tx = (bx - ax) / L, tz = (bz - az) / L, px = -tz, pz = tx;
    for (let s = acc; s < L; s += 2.4) {
      const cx = ax + tx * s, cy = ay + (by - ay) * s / L, cz = az + tz * s, c = col(Math.round(cx), Math.round(cy), Math.round(cz));
      if (flat) for (let k = -1; k <= 1; k++) for (const sd of [-1, 1]) g.set(Math.round(cx + tx * k + px * sd), Math.round(cy), Math.round(cz + tz * k + pz * sd), c);
      else { for (const k of [-1, 1]) g.set(Math.round(cx + tx * k), Math.round(cy), Math.round(cz + tz * k), c); g.set(Math.round(cx), Math.round(cy) + 1, Math.round(cz), shadeC(c, 1.15)); }
      flat = !flat; acc = s + 2.4 - L;
    }
  }
}
// 세로로 늘어진 사슬 (props의 chain과 같은 무늬)
function chainV(g, cx, cz, y0, y1, col) {
  for (let y = y0, i = 0; y <= y1; y += 3, i++) {
    const c = col(cx, y, cz);
    if (i % 2) { g.set(cx, y, cz, c); g.set(cx, y + 2, cz, c); g.set(cx - 1, y + 1, cz, c); g.set(cx + 1, y + 1, cz, c); }
    else { g.set(cx, y, cz, c); g.set(cx, y + 2, cz, c); g.set(cx, y + 1, cz - 1, c); g.set(cx, y + 1, cz + 1, c); }
  }
}

// ================================================================ 흩어진 조각 모델 (복셀 크기 s, 바닥 y = 0)
// 돌려줌 { g, s }. 놓을 때 그리드 가운데가 그 자리에 오게
function femur(R) {
  const s = .035, n = 9 + Math.floor(R() * 5), a = R() * Math.PI, W = n + 6, g = new VoxGrid(W, 4, W), c = W / 2;
  const dx = Math.cos(a) * n / 2, dz = Math.sin(a) * n / 2, px = -Math.sin(a), pz = Math.cos(a), col = boneC(n);
  rod(g, c - dx, 1, c - dz, c + dx, 1, c + dz, .9, col);
  ell(g, c - dx * 1.1, 1.4, c - dz * 1.1, 1.6, 1.4, 1.6, col);                                    // 넓적다리뼈 머리
  for (const sd of [-1, 1]) ell(g, c + dx * 1.05 + px * sd, 1.2, c + dz * 1.05 + pz * sd, 1.1, 1.2, 1.1, col);   // 무릎 쪽 두 혹
  if (R() < .4) ell(g, c + dx * .2, 1.6, c + dz * .2, 1.2, .8, 1.2, MEAT_D);                     // 덜 발린 살점
  return { g, s };
}
function rib(R) {
  const s = .03, rr = 6 + R() * 3, a0 = R() * 6.28, sw = 1.6 + R() * .6, W = Math.ceil(rr * 2 + 4), g = new VoxGrid(W, 3, W), c = W / 2, col = boneC(7);
  let prev = null;
  for (let t = 0; t <= 1.0001; t += .08) {
    const a = a0 + sw * t, p = [c + Math.cos(a) * rr - Math.cos(a0 + sw / 2) * rr * .5, .6 + Math.sin(t * 3.1) * .8, c + Math.sin(a) * rr - Math.sin(a0 + sw / 2) * rr * .5];
    if (prev) rod(g, ...prev, ...p, .55, col);
    prev = p;
  }
  return { g, s };
}
function vertebra(R) {
  const s = .03, g = new VoxGrid(8, 4, 8), col = boneC(3), a = R() < .5;
  ell(g, 4, 1, 4, 1.7, 1.2, 1.7, col);
  if (a) { rod(g, 4, 1.5, 4, 4, 1.5, 7.4, .5, col); rod(g, .6, 1, 4.5, 7.4, 1, 4.5, .5, col); }   // 가시돌기·가로돌기
  else { rod(g, 4, 1.5, 4, 7.4, 1.5, 4, .5, col); rod(g, 4.5, 1, .6, 4.5, 1, 7.4, .5, col); }
  g.set(4, 2, 4, BONE_D);
  return { g, s };
}
function skullPiece(R) {
  const s = .035, g = new VoxGrid(11, 5, 11), seed = Math.floor(R() * 99);
  if (R() < .6) {   // 깨진 두개골 뚜껑 (사발처럼 엎어짐): 껍데기 + 들쭉날쭉 깨진 가장자리 + 눈구멍 하나
    for (let z = 0; z < 11; z++) for (let y = 0; y < 5; y++) for (let x = 0; x < 11; x++) {
      const d = Math.hypot(x + .5 - 5.5, (y + .5) * 1.25, z + .5 - 5.5);
      if (d > 5 || d < 3.7) continue;
      if (y <= 1 && hv(x, y, z, seed) < .45) continue;
      g.set(x, y, z, boneC(seed)(x, y, z));
    }
    g.set(9, 1, 5, -1); g.set(9, 1, 6, -1); g.set(9, 2, 5, -1);
  } else {          // 아래턱: 말굽 모양 + 누런 이빨
    for (let t = 0; t <= 1.0001; t += .06) {
      const a = Math.PI * (t - .5) * 1.1, x = 5.5 + Math.cos(a) * 4, z = 5.5 + Math.sin(a) * 4.4;
      g.set(Math.round(x), 0, Math.round(z), BONE); g.set(Math.round(x), 1, Math.round(z), BONE_D);
      if (Math.abs(t - .5) < .3 && hv(t * 40, 1, 1, seed) < .7) g.set(Math.round(x), 2, Math.round(z), 0xd8cca4);
    }
  }
  return { g, s };
}
function meatChunk(R, big = 1) {
  const s = .035, rx = (2.6 + R() * 2.2) * big, rz = (2.2 + R() * 1.8) * big, ry = 1.4 + R() * 1.1 * big, W = Math.ceil(Math.max(rx, rz) * 2 + 3), g = new VoxGrid(W, Math.ceil(ry * 2 + 1), W), seed = Math.floor(R() * 99);
  ell(g, W / 2, 0, W / 2, rx, ry * 1.6, rz, meatC(seed, .6 + R(), R()), .6, seed);
  if (R() < .5) rod(g, W / 2 - rx * .8, 1, W / 2, W / 2 + rx * .9, 1.2, W / 2 + (R() - .5) * 3, .6, boneC(seed));   // 뼈가 삐져나온 고깃덩이
  if (R() < .5) for (let i = 0; i < 6; i++) g.set(Math.floor(W / 2 + (R() - .5) * rx * 2.4), 0, Math.floor(W / 2 + (R() - .5) * rz * 2.4), GRISTLE);   // 질긴 힘줄 부스러기
  return { g, s };
}
function guts(R) {
  const s = .035, n = 26 + Math.floor(R() * 26), W = 34, g = new VoxGrid(W, 4, W);
  let x = W / 2, z = W / 2, a = R() * 6.28, va = 0;
  const pts = [];
  for (let i = 0; i < n; i++) {
    va = va * .7 + (R() - .5) * .9; a += va;
    const nx = x + Math.cos(a) * 1.2, nz = z + Math.sin(a) * 1.2;
    if (nx < 3 || nz < 3 || nx > W - 3 || nz > W - 3) { a += 2.2; continue; }
    x = nx; z = nz; pts.push([x, z]);
  }
  pts.forEach(([px, pz], i) => {
    const k = Math.floor(i / 3);
    rod(g, px, 1.1, pz, px, 1.1, pz, 1.25, (xx, yy, zz) => (i % 5 === 0 ? GUT_D : hv(xx, yy, zz, k) < .15 ? BLOOD : yy >= 2 && hv(xx, 1, zz, 3) < .4 ? GUT_L : GUT));
  });
  return { g, s };
}
function shard(R) {
  const s = .03, g = new VoxGrid(3, 2, 3), meat = R() < .45, c = meat ? (R() < .5 ? MEAT : MEAT_D) : (R() < .5 ? BONE : BONE_D);
  g.set(1, 0, 1, c); if (R() < .7) g.set(Math.floor(R() * 3), 0, Math.floor(R() * 3), c); if (R() < .3) g.set(1, 1, 1, meat ? BLOOD_L : BONE_L);
  return { g, s };
}
// 족쇄 (발목 쇠고리): 눕힌 굵은 고리 + 경첩. open = 반쯤 열림, foot = 잘린 발이 그대로 낀 것
function shackleInto(g, cx, cz, R, open, foot, seed = 0) {
  const col = rustC(seed);
  for (let z = Math.floor(cz - 5); z <= cz + 5; z++) for (let x = Math.floor(cx - 5); x <= cx + 5; x++) {
    const d = Math.hypot(x + .5 - cx, z + .5 - cz), ang = Math.atan2(z + .5 - cz, x + .5 - cx);
    if (d < 2.6 || d > 3.8) continue;
    if (open && ang > -.2 && ang < 1.5) continue;                          // 열린 틈
    for (let y = 0; y < 2; y++) g.set(x, y, z, col(x, y, z));
  }
  g.fill(Math.round(cx - 4.5), 0, Math.round(cz - 1), Math.round(cx - 3.5), 2, Math.round(cz), IRON_L);   // 경첩
  if (open) for (let t = 0; t <= 1; t += .2) { const a = 1.5 + t * .9, x = cx + 3.4 + Math.cos(a) * 3.2 - .8, z = cz + Math.sin(a) * 3.2 + 2; g.set(Math.round(x), 0, Math.round(z), col(x | 0, 0, z | 0)); g.set(Math.round(x), 1, Math.round(z), IRON); }   // 젖혀진 반쪽
  if (foot) {
    const a = R() * 6.28, fx = Math.cos(a), fz = Math.sin(a);
    for (let y = 0; y < 5; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {   // 발목 (위 끝은 잘린 단면: 가운데 뼈)
      if (x * x + z * z > 5) continue;
      g.set(Math.round(cx) + x, y, Math.round(cz) + z, y === 4 ? (x === 0 && z === 0 ? BONE_L : WOUND[(x + z + 9) % 3]) : hv(x, y, z, seed) < .2 ? SKIN_D : SKIN);
    }
    for (let t = 0; t <= 7; t += .5) for (let w = -1.8; w <= 1.8; w += .6) {                  // 발등·발가락
      const x = Math.round(cx + fx * t - fz * w), z = Math.round(cz + fz * t + fx * w), h = t > 6 ? 1 : t < 2 ? 3 : 2;
      for (let y = 0; y < h; y++) g.set(x, y, z, t > 6.2 && (Math.round(w * 2) & 1) ? -1 : (hv(x, y, z, seed) < .15 ? BLOOD : SKIN));
    }
  }
}
function shackle(R, foot) {
  const s = .03, W = 24, g = new VoxGrid(W, 6, W), open = !foot && R() < .5, seed = Math.floor(R() * 99);
  shackleInto(g, 9, 12, R, open, foot, seed);
  if (R() < .7) {   // 둘째 고리(수갑처럼 짝) 또는 짧은 사슬 토막
    const pts = [[13, 0, 12], [17, 0, 12 + (R() - .5) * 6]]; chainPath(g, pts, rustC(seed + 1));
    if (R() < .5) shackleInto(g, 19.5, pts[1][2], R, R() < .5, false, seed + 2);
  }
  return { g, s };
}
function chainPile(R) {
  const s = .04, W = 22, g = new VoxGrid(W, 6, W), col = rustC(Math.floor(R() * 99)), pts = [];
  let a = R() * 6.28;
  for (let i = 0; i < 26; i++) { const r = 7.5 - i * .25, y = Math.min(3, Math.floor(i / 9)); a += .55 + R() * .2; pts.push([W / 2 + Math.cos(a) * r, y, W / 2 + Math.sin(a) * r]); }
  chainPath(g, pts, col);
  return { g, s };
}
// 바닥 고리 + 끌려 나온 사슬 (끝에 족쇄가 달리기도)
function ringChain(R, footRate) {
  const s = .035, W = 44, g = new VoxGrid(W, 6, W), seed = Math.floor(R() * 99), col = rustC(seed);
  const bx = 8, bz = W / 2;
  g.fill(bx - 2, 0, bz - 2, bx + 2, 0, bz + 2, IRON_D);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) g.set(bx + dx, 1, bz + dz, IRON_L);   // 볼트
  for (let t = 0; t <= Math.PI; t += .3) g.set(Math.round(bx + Math.cos(t) * 2), 1 + Math.round(Math.sin(t) * 2.4), bz, col(bx, 1, bz));   // 세운 고리
  const pts = [[bx + 1, 0, bz]]; let x = bx + 1, z = bz, a = (R() - .5) * 1.2;
  for (let i = 0; i < 6; i++) { a += (R() - .5) * .9; x += Math.cos(a) * 4.5; z += Math.sin(a) * 4.5; x = Math.min(W - 9, x); z = Math.max(6, Math.min(W - 6, z)); pts.push([x, 0, z]); }
  chainPath(g, pts, col);
  if (R() < .6) shackleInto(g, x + 3.5, z, R, R() < .5, R() < footRate, seed + 3);
  return { g, s, ox: bx * s };   // ox: 고리가 그리드 왼쪽에서 떨어진 거리
}
// 뒤 난간에서 늘어뜨린 사슬 (위 손잡이에 감겨 바닥까지 → 바닥에 몇 고리 끌림, 끝에 족쇄가 달리기도)
function railChain(R, footRate) {
  const s = .04, H = Math.round(RAIL_H / s) + 2, D = 18, g = new VoxGrid(6, H, D), col = rustC(Math.floor(R() * 99));
  g.fill(1, H - 3, 0, 4, H - 1, 2, IRON_D);                                // 손잡이에 감은 고리
  chainV(g, 3, 2, 0, H - 4, col);
  const n = 2 + Math.floor(R() * 3), pts = [[3, 0, 2]];
  for (let i = 0; i < n; i++) pts.push([3 + (R() - .5) * 3, 0, 2 + (i + 1) * 3.2]);
  chainPath(g, pts, col);
  if (R() < .45) shackleInto(g, 3, Math.min(D - 4, 2 + n * 3.2 + 2), R, R() < .5, R() < footRate);
  return { g, s };
}
// 머리를 꽂는 쇠꼬챙이: 각진 쇠막대 + 뾰족한 끝(머리를 뚫고 나옴) + 위에서 흘러내린 피 + 받침(바닥 판 / 난간 고정 꺾쇠)
function stake(h, seed, rail) {
  const s = .05, n = Math.round(h / s), g = new VoxGrid(5, n + 1, 5), col = rustC(seed);
  for (let y = 0; y < n - 3; y++) for (const [x, z] of [[2, 2], [3, 2], [2, 3], [3, 3]]) {
    const drip = hash3(x + seed, 7, z) < .7 && n - y < 6 + hash3(x + seed, 9, z) * n * .45;   // 기둥 따라 흘러내린 피 (길이가 줄마다 다름)
    g.set(x, y, z, drip ? (n - y < 9 ? BLOOD_L : BLOOD) : col(x, y, z));
  }
  for (let y = n - 3; y <= n; y++) g.set(2, y, 2, y > n - 2 ? 0xa8121a : BLOOD);   // 뾰족한 끝 (피 범벅)
  if (rail) { g.fill(1, Math.round(.5 / s), 1, 4, Math.round(.5 / s) + 1, 1, IRON_D); g.fill(1, Math.round(.95 / s), 1, 4, Math.round(.95 / s) + 1, 1, IRON_D); }   // 난간 꺾쇠 2개
  else { g.fill(0, 0, 0, 4, 0, 4, IRON_D); g.set(0, 1, 0, IRON_L); g.set(4, 1, 4, IRON_L); }                                                                   // 바닥 받침 판 + 볼트
  return { g, s };
}

// ================================================================ 핏자국 칠판 (0.1 m 칸 2D 누적 — 칸마다 최댓값)
class Acc {
  constructor(x0, x1, z0, z1, ok) { this.x0 = x0; this.z0 = z0; this.nx = Math.max(1, Math.ceil((x1 - x0) * 10)); this.nz = Math.max(1, Math.ceil((z1 - z0) * 10)); this.a = new Uint8Array(this.nx * this.nz); this.ok = ok; }
  put(x, z, v) {
    const i = Math.floor((x - this.x0) * 10), k = Math.floor((z - this.z0) * 10);
    if (i < 0 || k < 0 || i >= this.nx || k >= this.nz || v < 12) return;
    if (!this.ok(this.x0 + (i + .5) / 10, this.z0 + (k + .5) / 10)) return;
    const j = i + this.nx * k; if (v > this.a[j]) this.a[j] = Math.min(255, v);
  }
  // 울퉁불퉁한 얼룩 (rx, rz 반지름 m)
  blob(cx, cz, rx, rz, v, seed = 0) {
    for (let x = cx - rx * 1.3; x <= cx + rx * 1.3; x += .1) for (let z = cz - rz * 1.3; z <= cz + rz * 1.3; z += .1) {
      const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 + (hash3(Math.floor(x * 10), seed, Math.floor(z * 10)) - .5) * .45 + (vnoise(x * 3, z * 3, seed) - .5) * .6;
      if (d < 1) this.put(x, z, v * (.78 + .22 * (1 - d)));
    }
  }
  // 흩뿌린 핏방울: 가운데 얼룩 + 바깥으로 튄 방울(일부는 길쭉하게 끌림)
  splat(cx, cz, r, v, R) {
    this.blob(cx, cz, r * .5, r * .4, v, Math.floor(R() * 999));
    const n = 8 + Math.floor(R() * 10);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, d = r * (.5 + R() * 1.6), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d * .8, len = R() < .4 ? R() * .25 : 0;
      for (let t = 0; t <= len; t += .05) this.put(x + Math.cos(a) * t, z + Math.sin(a) * t * .8, v * (1 - t * 2));
      if (R() < .5) this.put(x + .1, z, v * .8);
    }
  }
  // 시체를 끌고 간 자국: 경로를 따라 폭 w, 나란한 줄무늬(손가락으로 문댄 듯) + 길이를 따라 옅어지고 끊김
  smear(pts, w, v0, v1, seed) {
    let tot = 0; for (let i = 1; i < pts.length; i++) tot += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let s0 = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L;
      for (let s = 0; s < L; s += .05) {
        const g = (s0 + s) / tot, fade = (v0 + (v1 - v0) * g) * (.7 + .5 * vnoise((s0 + s) * 1.6, 1, seed));
        if (vnoise((s0 + s) * 1.1, 3, seed) < .22 && g > .3) continue;                       // 끊긴 자리
        const ww = w * (.8 + .3 * vnoise((s0 + s) * 2, 5, seed));
        for (let u = -ww / 2; u <= ww / 2; u += .05) {
          const streak = .45 + .55 * hash3(Math.round(u * 20) + 40, seed, 3), edge = Math.abs(u) / (ww / 2);
          if (edge > .8 && hash3(Math.floor((s0 + s) * 10), Math.round(u * 20), seed) < .5) continue;
          this.put(ax + tx * s - tz * u, az + tz * s + tx * u, fade * streak);
        }
      }
      s0 += L;
    }
  }
  // 가는 핏줄기 (폭 0.1~0.2 m): (x, z)에서 dx, dz 방향으로 len m, 살짝 구불구불
  rivulet(x, z, dx, dz, len, v, seed, w = .1) {
    const L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
    for (let s = 0; s < len; s += .05) {
      const wob = (vnoise(s * 1.5, 7, seed) - .5) * .5, px = x + tx * s - tz * wob, pz = z + tz * s + tx * wob, vv = v * (.75 + .25 * vnoise(s * 3, 9, seed));
      this.put(px, pz, vv); if (w > .1) this.put(px - tz * .1, pz + tx * .1, vv * .85);
    }
  }
}

// ================================================================ 만들기
// lay = 조립된 배치, elev(x) = 바닥 높이 함수, racks = 건조대 자리 [[x, z]] (jerkyRackSpots)
export function buildFactoryFloor(r, lay, elev, racks = []) {
  const F = FACTORY_FLOOR, C = FACTORY_CAGE, R = rng(((lay.seed ?? 0) * 7919 + 1013) >>> 0), rr = (a, b) => a + R() * (b - a), ri = (a, b) => Math.floor(rr(a, b + 1));
  const fin = lay.finale, s1 = fin ? fin.a + fin.slab : Infinity, endX = fin ? fin.a : lay.L, XE = fin ? fin.b : lay.L + 4;
  const rampAt = x => lay.ramps.find(q => x >= q.a && x < q.b);
  const pitAt = x => lay.pits.some(p => x >= p.a && x < p.b);
  const beltIn = (x, z) => lay.belts.some(b => x >= b.a && x < b.b && z >= b.z0 && z < b.z1 + 1);
  const floorY = x => { if (fin && x >= fin.a) return fin.floorY; const q = rampAt(x); return q ? Math.min(q.from, q.to) : elev(x); };   // 층 바닥 (경사로 밑은 낮은 층, 피날레 = 구덩이 바닥)
  const rampY = (x, q) => q.from + (q.to - q.from) * (x - q.a) / (q.b - q.a);
  const surfY = (x, z) => { const q = (!fin || x < fin.a) && rampAt(x); return q && z >= RZ0 && z < RZ1 ? rampY(x, q) : floorY(x); };
  const zFront = x => (rampAt(x) || floorY(x) > .01 || (fin && x >= fin.a)) ? DF : Z1F;
  const inPit = (x, m = 0) => lay.pits.some(p => x > p.a - m && x < p.b + m);
  const beltHit = (x, z, m = 0) => lay.belts.some(b => x > b.a - m && x < b.b + m && z > b.z0 - m && z < b.z1 + 1 + m);
  const onRamp = (x, m = 0) => lay.ramps.some(q => x > q.a - m && x < q.b + m);
  const onSlab = (x, m = 0) => fin && x > fin.a - m && x < s1 + m;
  const cageHit = (x, z, m = 0) => lay.cages.some(c => Math.abs(x - c.x) < C.w / 2 + m && z < C.zBack + C.d + m);
  const rackHit = (x, z, m = 0) => racks.some(([rx, rz]) => Math.abs(x - rx) < .7 + m && Math.abs(z - rz) < .7 + m);
  const mounds = fin ? FACTORY_FINALE.mounds.map(([mx, mz, ml]) => [fin.a + mx, Math.floor(mz), ml]) : [];
  const moundHit = (x, z, m = 0) => mounds.some(([mx, mz, ml]) => x > mx - m && x < mx + ml + m && z > mz - m && z < mz + 1 + m)
    || (fin && Math.abs(x - (fin.a + FACTORY_FINALE.throne)) < 2 + m && z < -3.5 + m);   // [finale] 시체 왕좌·도마 자리도 비움
  const r0 = fin ? fin.room : Infinity, tx = fin ? fin.a + FACTORY_FINALE.throne : 0, mid = fin ? (fin.room + fin.b) / 2 : 0;   // [finale] 시체 방 시작·왕좌·한가운데
  const decorHit = (x, z, m = 0) => lay.decor.some(d => Math.abs(d.x - x) < 1.6 + m && (d.side === 'back' ? z < -3.3 : z > 4.6));   // factory_props 장식 묶음 자리
  // 배수구 (factory.js와 같은 규칙으로 다시 계산 — 핏줄기가 흘러들 곳)
  const grates = [];
  for (let x = -15; x < (fin ? fin.a : lay.L + 4) - 2; x += 5.5) {
    const gx = Math.round(x * 2) / 2, gz = (Math.round(x) & 1) ? .5 : 2.5;
    if (!pitAt(gx - .5) && !pitAt(gx + 1.5) && !rampAt(gx) && !rampAt(gx + 1) && !beltIn(gx, gz) && !beltIn(gx + 1, gz + .75)) grates.push({ x: gx + .5, z: gz + .37 });
  }
  const grateHit = (x, z, m = 0) => grates.some(g => Math.abs(x - g.x) < .6 + m && Math.abs(z - g.z) < .45 + m);
  const viewMin = FACTORY_PROPS.viewMinX;
  const atm = atmosSpots(lay, elev, viewMin);   // [indoorvis] 훈연로·김 배관 자리 (조각·머리·사슬을 두지 않음)
  // 조각을 놓아도 되는 자리 (반지름 m)
  const free = (x, z, m = .2) => x > viewMin && x < XE - .8 && !onSlab(x, .3 + m) && z > -6.15 + m && z < zFront(x) - .25 - m && !inPit(x, .35 + m) && !beltHit(x, z, .25 + m)
    && !onRamp(x, .3 + m) && !cageHit(x, z, .2 + m) && !rackHit(x, z, m) && !moundHit(x, z, .2 + m) && !grateHit(x, z, m) && !atm.blocked(x, z, m);   // [indoorvis]
  // 핏자국을 칠해도 되는 칸 (컨베이어·구덩이·무너지는 판은 빼고, 경사로는 칠함)
  const stainOK = (x, z) => x > -1 && x < XE && z >= SZ0 && z < zFront(x) - .02 && z > Z0 + .05 && !(pitAt(x) && z >= PZ0) && !beltIn(x, z) && !onSlab(x);

  // ---------------------------------------------------------------- ① 핏자국
  const A = new Acc(-1, XE, SZ0, SZ0 + SZN / 10, stainOK), sd = (lay.seed ?? 0) % 997;
  for (let i = 0; i < A.nx; i++) for (let k = 0; k < A.nz; k++) {                    // 묵은 얼룩 (넓게 깔린 마른 피)
    const x = A.x0 + (i + .5) / 10, z = A.z0 + (k + .5) / 10, pit = fin && x >= r0;   // [finale] 흥건한 건 시체 방만 (통로는 보통)
    const n = vnoise(x * .55, z * .7, 31 + sd) * .62 + vnoise(x * 2.2, z * 2.2, 37) * .38 + (z > GUT0 - .6 && z < GUT1 + .5 ? .12 : 0);
    const T = pit ? F.pitMottle : F.mottle;
    if (n > T) A.put(x, z, 200 + Math.min(55, (n - T) * 600));   // 높은 값 = 짙게 마른 묵은 피
  }
  for (let x = -1; x < endX; x += .1) {                                                // 피 배수로: 거의 꽉 찬 짙은 피 (끊기는 곳만 비움)
    const fill = vnoise(x * .45, 2, 41 + sd);
    if (fill > .3) for (let z = GUT0; z < GUT1; z += .1) A.put(x, z, 170 + fill * 70);
  }
  const L10 = (endX - Math.max(-1, viewMin)) / 10;
  for (const g of grates) {                                                            // 배수구: 둘레 고인 피 + 흘러드는 줄기
    A.blob(g.x, g.z, .85, .6, 195, ri(0, 999));
    for (let k = 0; k < 3; k++) { const a = rr(0, 6.28), d = rr(1.2, 2.6); A.rivulet(g.x + Math.cos(a) * d, g.z + Math.sin(a) * d * .7, -Math.cos(a), -Math.sin(a) * .7, d - .3, 150, ri(0, 999)); }
  }
  for (let i = 0; i < Math.round(L10 * F.rivulets); i++) {                             // 걷는 길에서 뒤쪽 배수로로 흘러드는 가는 줄기
    const x = rr(viewMin, endX), z0 = rr(-1.5, 3.5);
    A.rivulet(x, z0, rr(-.3, .3), -1, z0 - GUT1 + .05, rr(110, 170), ri(0, 999), R() < .3 ? .2 : .1);
  }
  const drag = (x0, z0, x1, z1, wob = .4) => {                                         // 끈 자국: 시작에 고인 피 + 구불구불한 경로
    const n = Math.max(3, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .8)), seed = ri(0, 999), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t + Math.sin(t * 5 + seed) * wob * Math.sin(t * 3.14)]); }
    A.blob(x0, z0, .45, .35, 225, seed);
    A.smear(pts, rr(.32, .52), 250, 160, seed);
  };
  for (let i = 0; i < Math.round(L10 * F.drags); i++) {
    const x0 = rr(viewMin, endX - 3), dir = R() < .5 ? 1 : -1, len = rr(...F.dragLen), z0 = rr(-3, 4.2);
    drag(x0, z0, x0 + dir * len, Math.max(-3.4, Math.min(4.4, z0 + rr(-2, 2))));
  }
  for (const p of lay.pits) { const z = rr(-2, 3); drag(p.a - rr(4, 7), z + rr(-1, 1), p.a - .05, z, .3); }   // 구덩이로 끌고 가 던져 넣은 자국
  for (const c of lay.cages) { const d = R() < .5 ? 1 : -1; drag(c.x, -4.5, c.x + d * rr(3, 6), rr(-1.5, 2.5)); A.splat(c.x + rr(-.8, .8), -4.2, .5, 95, R); }   // 우리 앞: 끌려 나간 자국 + 막 튄 피
  for (const b of lay.belts) { const z = Math.min(4.2, b.z1 + 1 + .6), x1 = b.v > 0 ? b.a + 1 : b.b - 1; drag(x1 + (b.v > 0 ? -1 : 1) * rr(3, 5), z, x1, z - .1, .2); }   // 컨베이어에 올려놓으러 끈 자국 (벨트 옆)
  for (const [x, z] of racks) A.splat(x, z - .1, .55, 90, R);                          // 육포 건조대 밑 (떨어진 핏물)
  for (const d of lay.decor) if (['tools', 'skulls', 'brine', 'bones'].includes(d.kind)) A.splat(d.x + rr(-.5, .8), d.side === 'back' ? -5.2 : 5.2, .6, 110, R);   // 도구 벽·해골 더미 앞
  for (let i = 0; i < Math.round(L10 * F.splats); i++) A.splat(rr(viewMin, endX), rr(-3.3, 4.5), rr(.3, .7), R() < .5 ? rr(70, 110) : rr(140, 200), R);
  for (const q of lay.ramps) for (let i = 0; i < F.rampDrips; i++) {                  // 경사로: 위에서 아래로 흘러내린 줄
    const up = q.to > q.from, z = rr(RZ0 + .3, RZ1 - .3), x0 = up ? rr(q.b - 4, q.b) : rr(q.a, q.a + 4);
    A.rivulet(x0, z, up ? -1 : 1, rr(-.1, .1), rr(4, 10), rr(120, 190), ri(0, 999), R() < .5 ? .2 : .1);
  }
  if (fin) {                                                                           // [finale] 통로: 시체를 방으로 끌고 간 자국 / 시체 방: 흥건하게 + 한가운데 피범벅 + 왕좌 앞으로 끈 자국
    for (let i = 0; i < 3; i++) { const z = rr(-2.5, 3.5); drag(s1 + rr(.5, 2), z, r0 + rr(2, 5), z + rr(-1.2, 1.2), .5); }
    for (let i = 0; i < 4; i++) A.splat(rr(s1 + .5, r0), rr(-4.5, 4.5), rr(.3, .6), rr(80, 200), R);
    for (let i = 0; i < 7; i++) A.blob(rr(r0 + 1, fin.b - 1), rr(-5, 4.5), rr(.6, 1.4), rr(.5, 1.1), rr(180, 240), ri(0, 999));
    A.blob(mid, .6, 3.6, 2.6, 190, ri(0, 999)); A.blob(mid + rr(-1.5, 1.5), rr(-1, 2), 2.2, 1.6, 120, ri(0, 999));   // 한가운데: 넓게 고인 피 (가운데는 막 흘린 선홍)
    for (let i = 0; i < 6; i++) A.splat(mid + rr(-5, 5), rr(-3, 4.5), rr(.5, 1), rr(70, 140), R);
    for (let i = 0; i < 4; i++) { const x0 = rr(r0 + 1, fin.b - 3); drag(x0, rr(-2, 4), tx + rr(-1, 1), -3.4); }        // 왕좌 앞으로 끌고 간 자국
    for (let i = 0; i < 3; i++) { const x0 = rr(r0 + 1, fin.b - 4); drag(x0, rr(-4, 3), x0 + rr(2, 5), rr(-3, 4)); }
    for (let i = 0; i < 8; i++) A.splat(rr(r0 + .5, fin.b - .5), rr(-4.5, 4.8), rr(.4, .8), rr(80, 200), R);
  }

  // ---------------------------------------------------------------- ② 피 웅덩이 (메시 + 밑에 진한 핏자국 → 밟으면 피 발자국)
  const pud = new Chunks(10), P = F.puddles;
  const pudN = Math.round(L10 * P.per10m) + (fin ? 5 : 0);
  let pudCells = 0;
  for (let i = 0; i < pudN; i++) {
    const inPitHall = fin && i >= pudN - 5;   // [finale] 시체 방 웅덩이
    const cx = inPitHall ? rr(r0 + 1, fin.b - 1.5) : rr(viewMin + 1, endX - 1), cz = R() < .25 ? rr(-5.6, -4.4) : rr(-3, 4.3);
    if (!free(cx, cz, .3)) continue;
    const y0 = floorY(cx), rx = rr(...P.size) * (inPitHall ? 1.5 : 1), rz = rx * rr(.45, .8);
    const ok = (x, z) => stainOK(x, z) && !beltHit(x, z, .15) && !inPit(x, .25) && !onRamp(x, .15) && !moundHit(x, z, .1) && Math.abs(floorY(x) - y0) < .01 && !(rampAt(x));
    const n = puddleBlob(pud.mb(cx - rx * 2, cx + rx * 2, cz), { cx, cz, rx, rz, i, seed: sd, ok, y: y0, tint: P.tint, rim: P.rim, rnd: rr, onCell: (x, z, w) => A.put(x, z, w ? 235 : 150) });
    pudCells += n.cells;
  }
  const puddles = pud.build(r);
  for (const c of puddles) { c.mesh.water = { ripple: P.ripple, refl: P.refl }; c.mesh.noShadow = true; c.y = floorY((c.x0 + c.x1) / 2); }

  // ---------------------------------------------------------------- ③ 흩어진 조각 · 사슬 · 족쇄
  const main = new Chunks(8), fine = new Chunks(8), slabCh = new Chunks(6), counts = { bones: 0, meat: 0, guts: 0, chains: 0, shards: 0, railChains: 0, heads: 0, stakes: 0 };
  const items = [], put = (ch, it, x, z, y) => (items.push([+x.toFixed(2), +z.toFixed(2), +y.toFixed(2), +(Math.max(it.g.w, it.g.d) * it.s / 2).toFixed(2)]), ch.add(it.g, it.s, x - it.g.w * it.s / 2, y, z - it.g.d * it.s / 2, { jitter: .1 }));
  const spot = (back, m) => {   // 빈 자리 하나 (뒤쪽 띠 / 걷는 길)
    for (let t = 0; t < 8; t++) {
      const x = rr(viewMin, XE), z = back ? rr(-6.0, -3.4) : rr(-3.3, 5.6);
      if (fin && x >= endX && x < s1) continue;
      if (free(x, z, m)) return [x, z];
    }
    return null;
  };
  const kinds = [
    ['bones', F.bones, .12, () => { const k = R(); return k < .35 ? femur(R) : k < .6 ? rib(R) : k < .8 ? vertebra(R) : skullPiece(R); }],
    ['meat', F.meat, .15, () => meatChunk(R, R() < .2 ? 1.4 : 1)],
    ['guts', F.guts, .4, () => guts(R)],
    ['chains', F.chains, .4, () => { const k = R(); return k < .3 ? chainPile(R) : k < .65 ? shackle(R, R() < F.footRate) : ringChain(R, F.footRate); }],
    ['shards', F.shards, .03, () => shard(R)],
  ];
  const pitLen = fin ? fin.b - s1 : 0, floorLen = endX - viewMin;
  for (const [key, per10, m, make] of kinds) {
    const n = Math.round((floorLen + pitLen) / 10 * per10);
    for (let i = 0; i < n; i++) {
      const p = spot(R() < F.backBand && key !== 'shards' ? true : false, m); if (!p) continue;
      const [x, z] = p, it = make();
      put(key === 'shards' ? fine : main, it, x, z, floorY(x));
      counts[key]++;
    }
  }
  // 시체 방 바닥에 더 (배율만큼) [finale]
  if (fin) for (let i = 0; i < Math.round((fin.b - r0) / 10 * (F.bones + F.meat) * (F.pitMul - 1)); i++) {
    const x = rr(r0 + .4, fin.b - .9), z = rr(-6, 5.5);
    if (!free(x, z, .15)) continue;
    put(main, R() < .5 ? meatChunk(R, 1.2) : (R() < .5 ? femur(R) : rib(R)), x, z, fin.floorY); counts[R() < .5 ? 'meat' : 'bones']++;
  }
  // 뒤 난간에서 늘어뜨린 사슬 (우리·구덩이·경사로·장식 묶음 자리는 피함)
  for (let i = 0; i < Math.round(floorLen / 10 * F.railChains); i++) {
    const x = rr(viewMin + 1, endX - 1);
    if (inPit(x, .6) || onRamp(x, .6) || cageHit(x, -6, .4) || decorHit(x, -6, -.4) || onSlab(x, .5) || atm.blocked(x, -6, .3)) continue;   // [indoorvis]
    const it = railChain(R, F.footRate);
    main.add(it.g, it.s, x - it.g.w * it.s / 2, floorY(x), RAIL_Z + .1, { jitter: .08 }); items.push([+x.toFixed(2), -6, floorY(x), .12]);
    counts.railChains++;
  }
  // 무너지는 판 위: 핏자국(판은 핏자국 맵을 안 받음 → 납작한 사각형으로) + 조각 몇 개 — 판 행렬로 같이 떨어짐
  if (fin) {
    const yU = fin.yUp, SA = new Acc(fin.a, s1, -6.5, DF - .25, () => true);
    for (let i = 0; i < SA.nx; i++) for (let k = 0; k < SA.nz; k++) { const x = SA.x0 + (i + .5) / 10, z = SA.z0 + (k + .5) / 10, nn = vnoise(x * .55, z * .7, 53) * .62 + vnoise(x * 2.2, z * 2.2, 57) * .38; if (nn > F.mottle) SA.put(x, z, 120 + (nn - F.mottle) * 520); }
    SA.blob(fin.a + 4, 1, .7, .5, 220, 5); SA.smear([[fin.a + 1.5, -2], [fin.a + 4, -1.4], [fin.a + 7, -.2], [fin.a + 9.5, .3]], .45, 215, 120, 77);
    const smb = slabCh.mb(fin.a, s1, -6.5), top = FACES[2];
    for (let k = 0; k < SA.nz; k++) for (let i = 0; i < SA.nx; i++) {
      const v = SA.a[i + SA.nx * k] / 255; if (!v) continue;
      const h = hash3(i, 5, k), c = [.42 + .2 * (1 - v) + h * .06, .025, .035 + .02 * h];
      smb.quad(top, SA.x0 + i / 10, yU + .005 - 1, SA.z0 + k / 10, .1, 1, .1, c);
    }
    for (let i = 0; i < 10; i++) { const x = rr(fin.a + .6, s1 - .6), z = rr(-5.8, 5.2), k = R(); put(slabCh, k < .4 ? femur(R) : k < .7 ? meatChunk(R) : k < .85 ? shackle(R, true) : rib(R), x, z, yU); }
  }

  // ---------------------------------------------------------------- ④ 꼬챙이에 꽂은 인간돼지 머리
  const HD = F.heads, heads = [], usedX = [];
  const headSpot = (x, z, m = .5) => !inPit(x, .8) && !onRamp(x, .3) && !onSlab(x, .4) && !beltHit(x, z, .4) && !cageHit(x, z, .4) && !rackHit(x, z, .3) && !decorHit(x, z, -.3) && !grateHit(x, z) && !moundHit(x, z, .4) && !atm.blocked(x, z, .3) && x > viewMin + .5 && x < XE - .6 && !usedX.some(u => Math.abs(u[0] - x) < m && Math.abs(u[1] - z) < 1);
  // 꼬챙이 하나 (n = 머리 수, rail = 뒤 난간에 고정): 꼬챙이는 합친 메시, 머리는 그릴 목록
  const pike = (x, z, h, n, rail = false) => {
    const y = floorY(x), seed = ri(0, 999), it = stake(h, seed, rail);
    main.add(it.g, it.s, x - 2.5 * it.s, y, z - 2.5 * it.s, { jitter: .08 }); items.push([+x.toFixed(2), +z.toFixed(2), y, .15]);
    A.blob(x, z + .05, .3, .22, 225, seed);                                            // 밑동에 고인 피 (핏자국 맵)
    for (let k = 0; k < n; k++) {
      const ry = -Math.PI / 2 + rr(-.75, .75), fx = Math.cos(ry), fz = -Math.sin(ry);   // 얼굴(+x)이 카메라 쪽(+z)을 대충 보게
      const py = y + h - .42 - k * HD.gap;
      heads.push({ x: x - fx * .15, y: py, z: z - fz * .15, ry, pitch: rr(-.3, .05), roll: rr(-.12, .12), seed: [rr(0, 50), rr(0, 50), rr(0, 50)] });
    }
    usedX.push([x, z]); counts.stakes++; counts.heads += n;
  };
  const backZ = () => HD.backZ + rr(-.3, .35);
  // 전투 구역 입구: 길 뒤 가장자리에 머리 줄 (3~5개)
  for (const zn of lay.zones) {
    if (zn.after) continue;
    const n = ri(...HD.rowN), x0 = zn.trigger - 1.5 - n * HD.rowGap;
    for (let k = 0; k < n; k++) { const x = x0 + k * HD.rowGap + rr(-.08, .08), z = HD.backZ + rr(-.15, .15); if (headSpot(x, z, .4)) pike(x, z, rr(HD.h[0], HD.h[0] + .3), 1); }
  }
  // 경사로 꼭대기·바닥: 꼬치 (한 꼬챙이에 머리 여러 개)
  for (const q of lay.ramps) for (const [x, up] of [[q.b + .9, q.to > q.from], [q.a - .9, q.from > q.to]]) {
    const z = backZ();
    if (headSpot(x, z)) pike(x, z, up ? HD.h[1] : HD.h[1] - .3, up ? ri(...HD.kebabN) : 2);
  }
  // 전망 난간: 뒤 난간에 고정한 머리 + 앞 가장자리 낮은 머리 하나
  for (const gl of lay.galleries) {
    const x = (gl.a + gl.b) / 2 + rr(-2, 2);
    if (headSpot(x, HD.railZ)) pike(x, HD.railZ, rr(1.6, 1.9), 1, true);
    const xf = gl.a + rr(1, 2.5), zf = HD.frontZ[1];
    if (headSpot(xf, zf)) pike(xf, zf, rr(...HD.frontH), 1);
  }
  // 길 곳곳: 뒤 가장자리 하나씩 (가끔 꼬치, 가끔 난간 고정) + 드물게 앞 가장자리 낮은 것
  for (let x = viewMin + 3 + rr(0, 4); x < endX - 1; x += HD.every * rr(.7, 1.3)) {
    const rail = R() < .35, z = rail ? HD.railZ : backZ();
    if (headSpot(x, z)) pike(x, z, rail ? rr(1.5, 1.9) : rr(...HD.h), R() < .25 ? 2 : 1, rail);
    if (R() < .35) { const xf = x + rr(2, 5), zf = HD.frontZ[floorY(xf) > .01 ? 1 : 0]; if (headSpot(xf, zf)) pike(xf, zf, rr(...HD.frontH), 1); }
  }
  // [finale] 시체 방 입구(통로 끝): 문 양옆 뒤 꼬치 2 + 앞 낮은 것 1 / 방 안 뒤 가장자리 꼬치 2 / 왕좌 양옆 높은 꼬챙이
  if (fin) {
    for (const x of [r0 - 1.7, r0 - .9]) { const z = -5.5 + rr(-.1, .1); if (headSpot(x, z, .3)) pike(x, z, HD.h[1] + rr(0, .3), ri(...HD.kebabN)); }
    if (headSpot(r0 - 1.3, 5.45)) pike(r0 - 1.3, 5.45, rr(...HD.frontH), 1);
    if (headSpot(r0 + 1.4, -5.7)) pike(r0 + 1.4, -5.7, HD.h[1], 2);
    for (const x of [r0 + 6.5, fin.b - 6]) if (headSpot(x, -4.1)) pike(x, -4.1, HD.h[1], ri(...HD.kebabN));
    for (const d of [-2.6, 2.6]) if (headSpot(tx + d, -3.7, .2)) pike(tx + d, -3.7, HD.h[1] + .5, 1);
  }
  // 칠판 → 핏자국 칸 목록 [x, z, 표면 높이, 값, 경사로 여부]
  const ent = [];
  for (let k = 0; k < A.nz; k++) for (let i = 0; i < A.nx; i++) {
    const v = A.a[i + A.nx * k]; if (!v) continue;
    const x = A.x0 + (i + .5) / 10, z = A.z0 + (k + .5) / 10, q = (!fin || x < fin.a) && rampAt(x) && z >= RZ0 && z < RZ1;
    ent.push(x, z, surfY(x, z), v, q ? 1 : 0);
  }
  const E = new Float32Array(ent);
  // 지금 핏자국 맵 높이 범위 안의 칸만 칠함 (층을 옮겨 맵이 지워질 때마다 fx.js Stains가 다시 부름). 바닥 한 칸 + 아래 한 칸, 경사로는 위아래 한 칸 더
  const paint = st => {
    const d = st.data, W = st.W, Hh = st.H, D = st.D, o = st.o, res = st.res;
    for (let j = 0; j < E.length; j += 5) {
      const ix = Math.floor((E[j] - o[0]) * res), iz = Math.floor((E[j + 1] - o[2]) * res);
      if (ix < 0 || iz < 0 || ix >= W || iz >= D) continue;
      const iy0 = Math.floor((E[j + 2] - .03 - o[1]) * res), v = E[j + 3], ramp = E[j + 4];
      for (let dy = -1; dy <= (ramp ? 1 : 0); dy++) {
        const iy = iy0 + dy; if (iy < 0 || iy >= Hh) continue;
        const idx = ix + W * (iy + Hh * iz); if (v > d[idx]) d[idx] = v;
      }
    }
    st.dirty = [0, W - 1, 0, Hh - 1, 0, D - 1];
  };

  const tag = (list, extra) => list.map(c => { c.mesh.noShadow = true; return Object.assign(c, extra, { y: floorY((c.x0 + c.x1) / 2) }); });
  const chunks = [...tag(main.build(r), { fine: false }), ...tag(fine.build(r), { fine: true })];
  const slabChunks = fin ? slabCh.build(r) : [];
  for (const c of slabChunks) c.mesh.noShadow = true;
  const faces = main.faces + fine.faces + slabCh.faces;
  const atmos = buildFactoryAtmos(r, lay, elev, atm);   // [indoorvis]
  return { atmos, chunks, puddles, slabChunks, heads, items, paint, stainH: F.stain.h, stainY0: F.stain.y0, stainCells: E.length / 5, pudCells, faces, counts, grates: grates.length };
}

// ================================================================ 그리기 (game.render — 소품 다음)
const M = mat4.create(), HM = mat4.create();
export function drawFactoryFloor(r, game) {
  const ff = game.stage?.floorDecor;
  if (!ff || game.stage.floorDecorOff) return;
  const cx = game.camX, cy = game.camY ?? 0, lite = r.software, L = FACTORY_FLOOR.lite, IDM = mat4.identity(M);
  drawFactoryAtmos(r, game);   // [indoorvis]
  for (const c of ff.chunks) {
    if (lite && c.fine && !L.fine) continue;
    if (Math.abs(c.y - cy) > 9 || !chunkVisible(c, cx)) continue;
    r.drawMesh(c.mesh, IDM, null, 0, 1, null, true);
  }
  if (!lite || L.puddles) for (const c of ff.puddles) {
    if (Math.abs(c.y - cy) > 9 || !chunkVisible(c, cx)) continue;
    r.drawMesh(c.mesh, IDM, null, 0, lite ? 1 : FACTORY_FLOOR.puddles.alpha, null, false);
  }
  if (!lite || L.heads) {
    const hm = getModel(r, 'humanpig').parts.head, mesh = (hm.cut ?? hm).mesh, splat = FACTORY_FLOOR.heads.splat;
    for (const h of ff.heads) {
      if (Math.abs(h.x - cx) > game.viewHalf + 3 || Math.abs(h.y - cy) > 9) continue;
      mat4.identity(HM); mat4.translate(HM, h.x, h.y, h.z); mat4.rotateY(HM, h.ry); mat4.rotateZ(HM, h.pitch); mat4.rotateX(HM, h.roll);
      r.drawMesh(mesh, HM, null, 0, 1, [splat, h.seed[0], h.seed[1], h.seed[2]], false);
    }
  }
  // 무너지는 판 위 장식: game.drawSlab과 같은 행렬 (판 높이 st.y, 기울기 tilt)
  const sl = game.stage.slab, fin = game.stage.factory?.finale;
  if (ff.slabChunks.length && sl && fin) {
    const S = fin.st, scx = (sl.x0 + sl.x1) / 2;
    if (Math.abs(scx - cx) > game.viewHalf + 12) return;
    mat4.identity(HM); mat4.translate(HM, scx, S.y, 0); mat4.rotateZ(HM, S.tilt || 0); mat4.translate(HM, -scx, -fin.yUp, 0);
    for (const c of ff.slabChunks) r.drawMesh(c.mesh, HM, null, 0, 1, null, false);
  }
}
export function disposeFactoryFloor(r, ff) {
  if (!ff) return;
  for (const c of [...ff.chunks, ...ff.puddles, ...ff.slabChunks]) r.deleteMesh(c.mesh);
  disposeFactoryAtmos(r, ff.atmos);   // [indoorvis]
}
