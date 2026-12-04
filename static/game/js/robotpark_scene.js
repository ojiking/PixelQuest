// [robotpark] 뮤턴트 로봇 공장 배경 (판정 없음): 버려진 놀이공원을 개조한 로봇 공장 — docs/art/robotpark/bg_*.webp
//  정적 구조물은 x 구간 청크(env.js Chunks)로 합쳐 화면 근처만 그림 (near = 길 뒤 구조물 · far = 먼 풍경 · ground = 바닥 무늬 · glow = 빛나는 정점색)
//  돌아가는 놀이기구(회전목마 지붕·관람차 바퀴·곤돌라)와 레일 위를 흐르는 로봇 몸통·바닥 컨베이어 살은 ParkScene이 매 프레임 그림 (stage.traps에 들어감)
//  색: 흙빛·녹·햇볕에 바랜 페인트 (config.js ROBOTPARK.color). 선명한 건 로봇 붉은 눈·경광등·전구(glow)·용접 불꽃뿐
//  마스코트는 우리만의 '녹슨 웃는 광대 로봇' (실제 캐릭터·브랜드 흉내 금지)
import { ROBOTPARK as R } from './config.js';
import { mat4, rand } from './math.js';
import { MeshBuilder } from './voxel.js';
import { Chunks, grid, box, cyl, line, emitGrid, h3, shadeC, mixC } from './env.js';

const C = R.color;
const M = mat4.create();
const pk = (arr, x, y, z) => arr[Math.floor(h3(x, y, z) * arr.length) % arr.length];
const rustC = (x, y, z) => pk(C.rust, x, y, z);
const steelC = (x, y, z) => (h3(x, y + 3, z) < .22 ? pk(C.rust, x, y, z) : pk(C.steel, x, y, z));
// 바랜 페인트: 군데군데 벗겨져 녹이 드러남
const paint = (col, x, y, z, peel = .2) => (h3(x * 3, y, z + 9) < peel ? pk(C.rust, x, y, z) : shadeC(col, .92 + h3(x, y, z) * .14));
const stripeRC = (k, x, y, z) => paint(k % 2 ? pk(C.red, x, y, z) : pk(C.cream, x, y, z), x, y, z);   // 빨강·크림 줄무늬
const hazC = (k) => (k % 2 ? C.yellow[0] : 0x2e2a26);

// 그리드 하나를 만들어 칠한 뒤 청크에 붙임: 월드 (x, y, z) = 그리드 최소 모서리, w·h·d (m), s 복셀(m)
function V(ch, s, x, y, z, w, h, d, fill, opt = {}) {
  const g = grid(w / s, h / s, d / s);
  fill(g);
  ch.add(g, s, x, y, z, { seed: (x * 7 + z * 3) | 0, ...opt });
  return g;
}

// ================================================================ 공통 소품
// 철망 울타리 + 위에 철조망 (x0~x1, z) — 철망은 앞뒤 면만(thin)
function fence(c, x0, x1, z) {
  for (let x = x0; x < x1 - .5; x += 6) {
    const w = Math.min(6, x1 - x);
    V(c.near, .1, x, 0, z, w, 2.4, .1, g => {
      for (let i = 0; i < g.w; i++) for (let y = 2; y < 21; y++) if ((i + y) % 3 === 0 || (i - y + 99) % 3 === 0) if (h3(i, y, x) > .07) g.set(i, y, 0, h3(i, y, 1) < .3 ? C.rust[1] : C.steel[1]);
    }, { thin: true });
    V(c.near, .1, x, 0, z - .05, w, 2.6, .2, g => {
      for (let p = 0; p < g.w; p += 25) box(g, p, 0, 0, p, 23, 1, steelC);   // 기둥
      box(g, 0, 21, 0, g.w - 1, 21, 0, C.rust[0]);
      for (let i = 0; i < g.w; i++) { const a = i * .9; g.set(i, 23 + Math.round(Math.sin(a) * 1.5), Math.round(.5 + Math.cos(a) * .5), C.steel[2]); }   // 철조망 코일
    });
  }
}
// 콘크리트 방호벽 (바랜 빨강·크림 사선 줄무늬)
function jersey(c, x, z, rot = 0) {
  V(c.near, .1, x, 0, z, 1.4, .8, .5, g => {
    for (let y = 0; y < 8; y++) { const ins = y > 4 ? y - 4 : 0; box(g, 0, y, Math.min(2, ins >> 1), 13, y, 4 - Math.min(2, ins >> 1), (xx, yy, zz) => paint(((xx + yy + rot) >> 2) % 2 ? C.red[0] : C.cream[1], xx, yy, zz + x, .15)); }
  });
}
function sandbags(c, x, z, w) {
  V(c.near, .1, x, 0, z, w, .7, .6, g => {
    for (let row = 0; row < 3; row++) for (let b = (row % 2) * 2; b < g.w - 2; b += 5) box(g, b, row * 2 + 1, row, b + 4, row * 2 + 2, 5 - row, (xx, yy, zz) => (yy === row * 2 + 2 && (xx === b || xx === b + 4) ? -2 : pk(C.sand, xx, yy, zz)));
  });
}
function barrel(c, x, z, col = C.rust[0]) {
  V(c.near, .1, x - .3, 0, z - .3, .6, .9, .6, g => cyl(g, 'y', 3, 3, 3, 0, 8, (xx, yy, zz) => (yy === 2 || yy === 6 ? C.rust[3] : paint(col, xx, yy, zz + x, .3))));
}
// 낮은 녹슨 난간 (앞쪽 가장자리 — 캐릭터 발을 가리지 않게 낮게)
function railing(c, x, z, w) {
  V(c.near, .1, x, 0, z, w, .8, .1, g => { box(g, 0, 7, 0, g.w - 1, 7, 0, rustC); box(g, 0, 3, 0, g.w - 1, 3, 0, rustC); for (let p = 0; p < g.w; p += 6) box(g, p, 0, 0, p, 7, 0, rustC); });
}
// 경광등 (빛남) + 받침
function beacon(c, x, y, z) {
  V(c.near, .1, x - .1, y, z - .1, .2, .2, .2, g => box(g, 0, 0, 0, 1, 1, 1, C.dark));
  V(c.glow, .1, x - .1, y + .2, z - .1, .2, .2, .2, g => box(g, 0, 0, 0, 1, 1, 1, C.beacon));
}
// 로봇 머리 (네모난 해골 얼굴, 붉은 눈) — s .06
function robotHead(c, x, y, z) {
  V(c.near, .06, x, y, z, .48, .42, .42, g => {
    box(g, 0, 0, 0, 7, 6, 6, (xx, yy, zz) => steelC(xx + x * 9, yy, zz));
    box(g, 1, 1, 6, 6, 1, 6, C.dark);           // 이빨 줄
    for (let i = 1; i < 7; i += 2) g.set(i, 1, 6, C.steel[2]);
    box(g, 1, 4, 6, 2, 4, 6, -2); box(g, 5, 4, 6, 6, 4, 6, -2);
  });
  V(c.glow, .06, x + .06, y + .24, z + .36, .36, .06, .06, g => { box(g, 0, 0, 0, 1, 0, 0, C.eye); box(g, 4, 0, 0, 5, 0, 0, C.eye); });
}
// 작업등 / 투광등 (전구 빛남 + 불빛 자리)
function lampHead(c, x, y, z) {
  V(c.near, .1, x - .25, y, z - .2, .5, .3, .3, g => box(g, 0, 0, 0, 4, 2, 2, C.dark));
  V(c.glow, .1, x - .2, y + .05, z + .1, .4, .2, .1, g => box(g, 0, 0, 0, 3, 1, 0, C.bulb));
}
// 전구 줄 (늘어진 전선 + 전구 — 빛남)
function bulbs(c, x0, x1, y, z, sag = .5) {
  const n = Math.max(2, Math.round((x1 - x0) / .6));
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, yy = y - Math.sin(t * Math.PI) * sag;
    if (i % 2 === 0) V(c.glow, .08, x, yy - .08, z, .08, .08, .08, g => g.set(0, 0, 0, h3(i, 2, x) < .25 ? C.beacon : C.bulb));
  }
  V(c.near, .05, x0, y - sag - .05, z, x1 - x0, sag + .1, .05, g => { for (let i = 0; i < g.w; i++) { const t = i / (g.w - 1); g.set(i, Math.round((1 - Math.sin(t * Math.PI)) * sag / .05), 0, C.dark); } });
}
// 삼각 깃발 줄 (바랜 빨강·크림·노랑)
function bunting(c, x0, x1, y, z) {
  const W = x1 - x0;
  V(c.near, .1, x0, y - 1.2, z, W, 1.3, .1, g => {
    for (let i = 0; i < g.w; i++) {
      const t = i / (g.w - 1), sy = Math.round(12 - Math.sin(t * Math.PI) * 5);
      g.set(i, sy, 0, C.dark);
      const k = Math.floor(i / 5), u = i % 5;
      if (u < 4) { const col = [C.red[0], C.cream[0], C.yellow[1], C.olive[0]][k % 4]; for (let d = 1; d <= 4 - Math.abs(u - 1.5) * 1.6; d++) g.set(i, sy - d, 0, paint(col, i, d, k)); }
    }
  }, { thin: false });
}
// 격자 철골 기둥 (h m, 폭 w)
function lattice(ch, x, z, w, h, s = .1) {
  V(ch, s, x - w / 2, 0, z - w / 2, w, h, w, g => {
    const n = g.w - 1;
    for (const [a, b] of [[0, 0], [n, 0], [0, n], [n, n]]) box(g, a, 0, b, a, g.h - 1, b, rustC);
    for (let y = 0; y < g.h; y += n) { box(g, 0, y, 0, n, y, 0, rustC); box(g, 0, y, n, n, y, n, rustC); box(g, 0, y, 0, 0, y, n, rustC); box(g, n, y, 0, n, y, n, rustC); }
    for (let y = 0; y + n < g.h; y += n) { line(g, 0, y, n, n, y + n, n, C.rust[1]); line(g, 0, y, 0, n, y + n, 0, C.rust[1]); }
  });
}

// ================================================================ A 정문 광장
// 녹슨 아치 정문 + 웃는 광대 로봇 마스코트 머리 (우리만의 원본: 원뿔 모자·빨간 둥근 코·찢어진 웃음·한쪽 눈은 붉은 로봇 눈)
function gateArch(c, x, z) {
  const s = .2;
  for (const px of [x - 5.2, x + 4.0]) V(c.near, s, px, 0, z, 1.2, 6.2, 1.2, g => {   // 기둥 (바랜 크림 벽돌 + 빨간 띠, 덩굴 대신 녹물)
    box(g, 0, 0, 0, 5, 30, 5, (xx, yy, zz) => (yy % 6 === 5 ? pk(C.red, xx, yy, zz) : (xx + zz + (yy >> 1)) % 7 === 0 ? shadeC(C.cream[0], .8) : paint(pk(C.cream, xx, yy, zz), xx, yy, zz + px, .12)));
    box(g, 0, 28, 0, 5, 30, 5, pk(C.brick, 1, 2, 3));
  });
  for (const px of [x - 4.6, x + 4.6]) beacon(c, px, 6.2, z + .6);
  // 아치 띠 (반원, 빨강·크림 줄무늬)
  V(c.near, s, x - 4.0, 3.6, z + .1, 8.0, 3.4, 1.0, g => {
    const cx = g.w / 2, R0 = 14.5, R1 = 19.5;
    for (let i = 0; i < g.w; i++) for (let y = 0; y < g.h; y++) { const d = Math.hypot(i + .5 - cx, y + 9); if (d < R0 || d > R1) continue; const k = Math.floor(Math.atan2(y + 9, i + .5 - cx) * 9); box(g, i, y, 0, i, y, 4, stripeRC(k, i, y, 0)); }
  });
  // 부서진 철문 두 짝 (안쪽으로 열림)
  for (const [gx, sgn] of [[x - 4.0, 1], [x + 4.0, -1]]) V(c.near, .1, Math.min(gx, gx + sgn * 2.6), 0, z - 1.4, 2.6, 3.6, 1.6, g => {
    for (let i = 0; i < 26; i++) { const xx = sgn > 0 ? i : 25 - i, zz = Math.round(i * .5); if (i % 3 === 0) box(g, xx, 0, zz, xx, 33 - (h3(i, 1, gx) < .3 ? 6 : 0), zz, rustC); g.set(xx, 30, zz, C.rust[2]); g.set(xx, 8, zz, C.rust[2]); }
  });
  // 마스코트: 녹슨 웃는 광대 로봇 머리 + 원뿔 모자 + 아치에 걸친 손
  const ms = .12, mx = x - 1.4, my = 6.6;
  V(c.near, ms, mx, my, z - .2, 2.8, 3.8, 1.6, g => {
    const cx = 11.5, cy = 9;
    for (let i = 0; i < 24; i++) for (let y = 0; y < 19; y++) for (let k = 0; k < 13; k++) {
      const d = Math.hypot((i - cx) / 11, (y - cy) / 9.5, (k - 7) / 6.5);
      if (d > 1) continue;
      let col = paint(pk(C.cream, i, y, k), i, y, k, .16);
      if (k > 9 && y > 2 && y < 7 && Math.abs(i - cx) < 7 - (6 - y) * .6) col = y === 4 || y === 5 ? (i % 2 ? 0xd8ccb4 : C.dark) : C.dark;   // 찢어진 웃음 (이빨)
      if (k > 9 && y >= 8 && y <= 10 && Math.abs(i - cx) < 2) col = C.red[2];   // 둥근 코 (바랜 빨강)
      if (k > 9 && y >= 12 && y <= 14 && Math.abs(i - 6.5) < 2) col = C.dark;    // 눈구멍
      if (k > 9 && y >= 12 && y <= 14 && Math.abs(i - 16.5) < 2) col = C.dark;
      if (y < 9 && (i < 4 || i > 19) && h3(i, y, k) < .3) col = rustC(i, y, k);
      g.set(i, y, k, col);
    }
    for (let y = 19; y < 32; y++) { const r = (32 - y) * .55; cyl(g, 'y', 11.5, 7, r, y, y, (xx, yy, zz) => stripeRC(Math.floor(Math.atan2(zz - 7, xx - 11.5) * 2 + yy * .3), xx, yy, zz)); }   // 원뿔 모자
    box(g, 11, 31, 6, 12, 31, 7, C.yellow[0]);   // 방울
  });
  V(c.glow, ms, mx + ms * 15, my + ms * 12, z - .2 + ms * 12, ms * 3, ms * 3, ms * 1, g => box(g, 0, 0, 0, 2, 2, 0, C.eye));   // 오른쪽 눈 = 붉은 로봇 눈
  V(c.glow, ms, mx + ms * 5, my + ms * 13, z - .2 + ms * 12, ms * 2, ms * 1, ms * 1, g => box(g, 0, 0, 0, 1, 0, 0, 0xff6a3a));   // 왼쪽 눈구멍 속 희미한 불빛
  V(c.near, ms, mx + 2.8, my - .3, z, 1.4, 1.0, .8, g => { box(g, 0, 0, 0, 11, 4, 6, (xx, yy, zz) => paint(C.cream[2], xx, yy, zz, .25)); for (let f = 0; f < 4; f++) box(g, 2 + f * 3, 5, 1, 3 + f * 3, 7, 5, C.cream[1]); });   // 손 (아치를 짚음)
}
// 매표소를 개조한 초소: 줄무늬 차양 + 창 안 포탑 로봇(붉은 눈) + 앞 모래주머니
function booth(c, x, z) {
  V(c.near, .1, x, 0, z, 2.4, 2.9, 1.8, g => {
    box(g, 0, 0, 0, 23, 17, 17, (xx, yy, zz) => (yy > 8 && yy < 15 && xx > 3 && xx < 20 && zz > 12 ? -1 : paint(pk(C.cream, xx, yy, zz), xx, yy, zz + x, .15)));
    box(g, 0, 0, 17, 23, 2, 17, (xx) => pk(C.red, xx, 1, 2));
    for (let y = 18; y < 29; y++) { const ins = (y - 18) * 1.1 | 0; box(g, ins, y, ins, 23 - ins, y, 17 - Math.min(ins, 8), (xx, yy, zz) => stripeRC((xx >> 2), xx, yy, zz)); }   // 줄무늬 지붕
    for (let xx = 0; xx < 24; xx++) if (xx % 4 < 2) box(g, xx, 15, 17, xx, 17, 17, stripeRC(xx >> 2, xx, 0, 0));   // 물결 차양
  });
  // 창 안 포탑 로봇
  V(c.near, .08, x + .6, 1.0, z + .6, 1.2, .5, .9, g => { box(g, 2, 0, 1, 11, 5, 9, steelC); box(g, 11, 2, 4, 14, 3, 5, C.dark); });
  V(c.glow, .08, x + .9, 1.35, z + 1.36, .4, .08, .08, g => { g.set(0, 0, 0, C.eye); g.set(3, 0, 0, C.eye); });
  sandbags(c, x - .2, z + 1.9, 2.8);
}
// 회전목마 받침(정적) — 돌아가는 지붕·매달린 몸통은 ParkScene
function carouselBase(c) {
  const K = R.carousel;
  V(c.near, .15, K.x - K.r - .3, 0, K.z - K.r - .3, (K.r + .3) * 2, .6, (K.r + .3) * 2, g => {
    const cx = g.w / 2;
    cyl(g, 'y', cx, cx, cx - .2, 0, 3, (xx, yy, zz) => (yy === 3 ? (Math.floor(Math.atan2(zz - cx, xx - cx) * 4) % 2 ? C.yellow[1] : C.rust[0]) : paint(C.red[1], xx, yy, zz, .3)));
  });
  V(c.near, .15, K.x - .35, 0, K.z - .35, .7, 5.4, .7, g => box(g, 0, 0, 0, 4, 35, 4, (xx, yy) => (yy % 5 === 0 ? C.yellow[0] : rustC(xx, yy, 0))));   // 가운데 기둥
}
function floodTower(c, x, z) {
  lattice(c.near, x, z, .6, 6.6);
  V(c.near, .1, x - .7, 6.6, z - .2, 1.4, .2, .4, g => box(g, 0, 0, 0, 13, 1, 3, rustC));
  for (const dx of [-.45, .45]) lampHead(c, x + dx, 6.8, z);
  c.lamps.push({ x, y: R.lampY, z: z + 2.5 });
}

// ================================================================ B 롤러코스터 조립 라인
// 머리 위 코스터 레일 (트롤리 길, x 방향) + 격자 기둥
function coasterLine(c, a, b) {
  const T = R.trolley;
  for (let x = a; x < b; x += 8) {
    const w = Math.min(8, b - x);
    V(c.near, .1, x, T.y, T.z - .5, w, .5, 1.0, g => {
      box(g, 0, 0, 1, g.w - 1, 1, 1, rustC); box(g, 0, 0, 8, g.w - 1, 1, 8, rustC);   // 두 레일
      for (let i = 0; i < g.w; i += 3) box(g, i, 2, 0, i, 2, 9, C.rust[3]);             // 침목
      box(g, 0, 3, 4, g.w - 1, 4, 5, (xx) => (xx % 10 < 5 ? C.yellow[1] : C.dark));   // 등뼈 (바랜 경고색)
    });
  }
  for (let x = a + 2; x < b; x += 6) lattice(c.near, x, T.z - 1.0, .5, T.y + .3);
}
// 용접대 + 노란 로봇 팔 (정적 자세, 끝에서 불꽃 — ParkScene)
function weldStation(c, x, z) {
  V(c.near, .1, x - 1.1, 0, z - .6, 2.2, .9, 1.2, g => {
    box(g, 0, 0, 0, 21, 7, 11, steelC);
    box(g, 0, 8, 0, 21, 8, 11, (xx, yy, zz) => hazC((xx + zz) >> 1));
  });
  V(c.near, .1, x - .4, .9, z - .3, .8, 3.0, .7, g => {   // 산업용 팔: 받침 → 위팔 → 아래팔 (레일 쪽으로)
    box(g, 1, 0, 1, 6, 3, 5, C.yellow[1]);
    for (let y = 4; y < 18; y++) box(g, 2 + ((y - 4) / 5 | 0), y, 2, 4 + ((y - 4) / 5 | 0), y, 4, y % 6 === 0 ? C.dark : paint(C.yellow[0], 2, y, 3, .2));
    for (let i = 0; i < 9; i++) box(g, 5 - (i >> 2), 18 + i, 2, 6 - (i >> 2), 18 + i, 4, paint(C.yellow[1], i, 18, 3, .2));
    box(g, 3, 27, 2, 4, 29, 4, C.dark);
  });
  c.welds.push({ x: x - .05, y: 3.75, z: z - .1 });
  beacon(c, x + 1.0, .9, z - .4);
}
// 로봇 머리 선반 (붉은 눈이 줄줄이)
function headShelf(c, x, z) {
  V(c.near, .1, x, 0, z, 2.6, 2.7, .7, g => { for (let y = 0; y < 27; y += 9) box(g, 0, y, 0, 25, y, 6, rustC); for (const p of [0, 25]) box(g, p, 0, 0, p, 26, 6, rustC); });
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) if (h3(i, row, x) > .15) robotHead(c, x + .15 + i * .6, .1 + row * .9, z + .15);
}
// 놀이기구 매표소 건물 (물결 지붕 + 햇살 무늬 — bg_coaster 왼쪽)
function rideKiosk(c, x, z) {
  V(c.near, .15, x, 0, z, 4.2, 4.8, 2.4, g => {
    box(g, 0, 0, 0, 27, 21, 15, (xx, yy, zz) => (zz === 15 && xx > 4 && xx < 23 && yy < 18 ? (yy < 1 ? C.dark : -1) : paint(pk(C.cream, xx, yy, zz), xx, yy, zz, .22)));
    box(g, 5, 0, 8, 22, 17, 8, 0x3a3230);   // 안쪽 어둠
    for (let y = 22; y < 32; y++) { const w = 14 - (y - 22) * 1.2; box(g, Math.round(14 - w), y, 4, Math.round(13 + w), y, 15, (xx, yy, zz) => { const a = Math.atan2(yy - 22, xx - 13.5); return Math.floor(a * 6) % 2 ? C.red[0] : C.yellow[1]; }); }   // 햇살 무늬 박공
    for (let xx = 0; xx < 28; xx++) box(g, xx, 20 - (xx % 4 < 2 ? 1 : 0), 15, xx, 21, 15, (xx >> 1) % 2 ? C.yellow[0] : C.red[1]);
    for (const p of [0, 27]) box(g, p, 0, 15, p, 21, 15, C.rust[0]);
  });
  V(c.near, .1, x + .2, 3.0, z + 2.4, 3.8, .2, .1, g => box(g, 0, 0, 0, g.w - 1, 0, 0, C.dark));
  for (let i = 0; i < 3; i++) robotHead(c, x + .9 + i * .9, .05, z + 1.6);
}
// 탈선한 코스터 열차 (햇살 무늬 바랜 차체, 부서진 레일 더미)
function derailedCar(c, x, z) {
  V(c.near, .1, x, 0, z, 4.0, 1.6, 2.0, g => {
    for (let i = 0; i < 40; i++) { const lift = Math.round(i * .22); for (let y = lift; y < lift + 9; y++) for (let k = 2; k < 17; k++) {
      const shell = y < lift + 2 || k < 4 || k > 14 || i % 13 < 2;
      if (!shell && y > lift + 3) continue;
      g.set(i, y, k, shell ? (Math.floor(Math.atan2(y - lift, i % 13 - 6) * 4) % 2 ? C.red[0] : C.yellow[1]) : C.dark);
    } }
    for (let i = 0; i < 40; i += 4) box(g, i, 0, 0, i + 2, 0, 19, C.rust[3]);
  });
  V(c.near, .1, x + 4, 0, z + .5, 2.5, .7, 1.6, g => { for (let k = 0; k < 4; k++) line(g, 0, k, 2 + k * 3, 24, 6 - k, 14 - k * 2, rustC); });
}
// 바닥 레일이 길을 가로지르는 자리 표시 기둥(경광등) — 열차 자체는 robotpark_traps.js
function crossingPost(c, x, z) { V(c.near, .1, x - .1, 0, z - .1, .2, 2.2, .2, g => box(g, 0, 0, 0, 1, 21, 1, (xx, yy) => hazC(yy >> 2))); beacon(c, x, 2.2, z); }
// 케이블 다발 (바닥을 기어감)
function cables(c, x0, x1, z) { V(c.near, .1, x0, 0, z, x1 - x0, .2, .4, g => { for (let k = 0; k < 3; k++) for (let i = 0; i < g.w; i++) g.set(i, Math.round(Math.sin(i * .3 + k) * .5 + .5), k + Math.round(Math.sin(i * .17 + k * 2)), k === 1 ? C.red[1] : C.dark); }); }
// 제어함 (경광등)
function cabinet(c, x, z) { V(c.near, .1, x, 0, z, .9, 1.6, .6, g => { box(g, 0, 0, 0, 8, 15, 5, steelC); box(g, 2, 9, 5, 6, 12, 5, C.dark); }); beacon(c, x + .45, 1.6, z + .3); }

// ================================================================ C 관람차 광장
function ferrisLegs(c) {
  const F = R.ferris;
  V(c.far, .25, F.x - 5.5, 0, F.z - 1.2, 11, F.y + .5, .5, g => {
    for (const sgn of [-1, 1]) line(g, 22 + sgn * 21, 0, 0, 22, g.h - 2, 0, C.rust[0], 1);
    for (let y = 6; y < g.h - 4; y += 8) { const half = (1 - y / g.h) * 21; box(g, Math.round(22 - half), y, 0, Math.round(22 + half), y, 0, C.rust[1]); }
  });
  V(c.far, .25, F.x - 5.5, 0, F.z + .7, 11, F.y + .5, .5, g => { for (const sgn of [-1, 1]) line(g, 22 + sgn * 21, 0, 0, 22, g.h - 2, 0, C.rust[2], 1); });
  // 크레인 팔: 관람차 옆에 매달린 집게 (정적)
  V(c.far, .2, F.x - 9, 3.2, F.z + 2, 6, 6.4, .4, g => { line(g, 29, 31, 1, 2, 31, 1, C.yellow[1], 1); for (let y = 12; y < 30; y++) g.set(4, y, 1, C.dark); box(g, 1, 8, 0, 7, 11, 2, steelC); for (const d of [-1, 1]) line(g, 4 + d * 3, 8, 1, 4 + d * 4, 2, 1, C.steel[0]); });
}
function pressTower(c, x, z) {
  V(c.near, .2, x, 0, z, 4.4, 6.6, 2.4, g => {
    for (const p of [0, 18]) box(g, p, 0, 2, p + 3, 31, 9, (xx, yy, zz) => paint(C.red[1], xx, yy, zz, .35));
    box(g, 0, 26, 1, 21, 32, 10, (xx, yy, zz) => paint(C.brick[0], xx, yy, zz, .4));
    box(g, 4, 15, 2, 17, 19, 9, (xx) => hazC(xx >> 1));
    box(g, 8, 20, 4, 13, 25, 7, C.steel[2]);
    box(g, 2, 0, 0, 19, 3, 11, steelC);
    for (let y = 0; y < 30; y += 2) g.set(22, y, 5, C.dark);
  });
  beacon(c, x + .6, 6.6, z + 1.2); beacon(c, x + 3.8, 6.6, z + 1.2);
}
// 경품 노점 (줄무늬 차양 + 톱니·로봇 머리 진열)
function stall(c, x, z, heads) {
  V(c.near, .12, x, 0, z, 3.2, 3.2, 1.8, g => {
    box(g, 0, 0, 2, 26, 8, 14, (xx, yy, zz) => (zz === 14 ? stripeRC(xx >> 2, xx, yy, zz) : paint(C.brick[1], xx, yy, zz, .2)));
    for (const p of [0, 26]) box(g, p, 0, 13, p, 22, 14, C.rust[1]);
    box(g, 0, 0, 0, 26, 22, 1, (xx, yy, zz) => paint(C.canvas[1], xx, yy, zz, .2));
    for (let y = 22; y < 26; y++) box(g, 0, y, y - 22, 26, y, 14 + (y - 22), (xx, yy, zz) => stripeRC((xx >> 2) + 9, xx, yy, zz));
    for (let xx = 0; xx < 27; xx++) if ((xx >> 1) % 2) box(g, xx, 20, 18, xx, 21, 18, stripeRC((xx >> 2) + 9, xx, 0, 0));
  });
  if (heads) for (let i = 0; i < 4; i++) robotHead(c, x + .3 + i * .7, 1.1, z + .5);
  else V(c.near, .08, x + .3, 1.08, z + .6, 2.6, .5, .5, g => { for (let i = 0; i < 6; i++) cyl(g, 'z', 2.5 + i * 5.4, 3, 2.6, 0, 2, (xx, yy) => (Math.floor(Math.atan2(yy - 3, xx - 2.5 - i * 5.4) * 2.6) % 2 ? C.steel[0] : C.steel[2])); });   // 톱니 무더기
  bulbs(c, x, x + 3.2, 3.15, z + 1.9, .15);
}
// 서커스 천막 (먼 풍경, 원뿔 + 줄무늬, 찢긴 자리)
function circusTent(ch, x, z, r, h, s = .3) {
  V(ch, s, x - r, 0, z - r, r * 2, h + 1.2, r * 2, g => {
    const cx = g.w / 2, H0 = Math.round(h * .4 / s), H = Math.round(h / s);
    for (let y = 0; y <= H; y++) { const rr = y < H0 ? cx - .4 : (cx - .4) * (1 - (y - H0) / (H - H0 + 1)); cyl(g, 'y', cx, cx, rr, y, y, (xx, yy, zz) => (h3(xx, yy, zz + x) < .05 ? -2 : stripeRC(Math.floor((Math.atan2(zz - cx, xx - cx) + 3.2) * 3), xx, yy, zz))); }
    box(g, Math.floor(cx), H, Math.floor(cx), Math.floor(cx), H + 3, Math.floor(cx), C.dark);
    box(g, Math.floor(cx) + 1, H + 2, Math.floor(cx), Math.floor(cx) + 2, H + 3, Math.floor(cx), C.red[0]);
  });
}
// 범퍼카장 울타리: 뒤·앞 낮은 타이어 벽 + 기둥 + 조명 문틀 (판정 없음 — 함정 bumper가 벽 x에서 튕겨 돌아감)
function bumperArena(c, a, b) {
  for (const [z, h] of [[-4.15, .7], [5.15, .45]]) for (let x = a; x < b; x += 7.3) {
    const w = Math.min(7.3, b - x);
    V(c.near, .1, x, 0, z, w, h, .4, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, 3, (xx, yy, zz) => (yy === g.h - 1 ? stripeRC(xx >> 2, xx, yy, zz) : (xx % 6 === 0 ? 0x1e1c1a : 0x2c2a28))));
  }
  for (const x of [a, b]) for (const z of [-4.2, 5.1]) V(c.near, .1, x - .15, 0, z, .3, 1.2, .3, g => box(g, 0, 0, 0, 2, 11, 2, (xx, yy) => hazC(yy >> 2)));
  for (const x of [a + 2, b - 2]) {   // 조명 문틀 (뒤쪽)
    V(c.near, .1, x - .15, 0, -5.2, .3, 4.4, .3, g => box(g, 0, 0, 0, 2, 43, 2, steelC));
    lampHead(c, x, 4.4, -5.0); c.lamps.push({ x, y: 4.2, z: -1 });
  }
  V(c.near, .1, a + 2, 4.3, -5.2, b - a - 4, .3, .3, g => { box(g, 0, 0, 1, g.w - 1, 0, 1, rustC); box(g, 0, 2, 1, g.w - 1, 2, 1, rustC); for (let i = 0; i < g.w; i += 3) box(g, i, 0, 1, i, 2, 1, C.rust[2]); });
  for (let x = a + 4; x < b - 3; x += 5) beacon(c, x, 4.6, -5.1);
}

// ================================================================ D 서커스 천막 격납고 (보스)
function tentHall(c, a, b) {
  const s = .25, z = -10.5;
  V(c.near, s, a, 0, z, b - a, 9.5, .5, g => {   // 뒤 천막 벽: 세로 줄무늬, 찢긴 구멍(뒤 하늘 대신 어둠), 늘어진 자락
    for (let i = 0; i < g.w; i++) for (let y = 0; y < g.h; y++) {
      if (vnoiseHole(i, y, a)) continue;
      const k = Math.floor((i + Math.sin(y * .15) * 2) / 6);
      box(g, i, y, 0, i, y, 1, y < 2 ? C.dark : stripeRC(k, i, y, 0));
    }
  });
  for (const px of [a + 4, a + 15, b - 4]) V(c.near, .2, px - .25, 0, -9.6, .5, 9.6, .5, g => box(g, 0, 0, 0, 1, 47, 1, (xx, yy) => (yy % 8 === 0 ? C.yellow[1] : rustC(xx, yy, px))));   // 천막 기둥
  // 비계 탑 (양쪽) + 작업등
  for (const px of [a + 2.2, b - 2.6]) { lattice(c.near, px, -7, 1.2, 5.4, .1); V(c.near, .1, px - .9, 5.4, -7.8, 1.8, .2, 1.6, g => box(g, 0, 0, 0, 17, 1, 15, C.rust[1])); lampHead(c, px, 5.6, -6.8); c.lamps.push({ x: px + 1.5, y: 4.4, z: -2 }); }
  // 원형 무대 + 반쯤 조립된 거대 로봇 (붉은 눈, 빨강·크림 장갑판, 비어 있는 가슴 프레임)
  const cx = (a + b) / 2 + .5;
  V(c.near, .2, cx - 3.6, 0, -9.6, 7.2, .8, 3.6, g => { const ox = g.w / 2; for (let i = 0; i < g.w; i++) for (let k = 0; k < g.d; k++) { const d = Math.hypot(i + .5 - ox, (k + .5 - g.d) * 1.9); if (d > ox) continue; box(g, i, 0, k, i, 3, k, (xx, yy, zz) => (yy === 3 ? (Math.floor(Math.atan2(zz - g.d, xx - ox) * 6) % 2 ? C.red[0] : C.cream[0]) : stripeRC(xx >> 1, xx, yy, zz))); } });
  giantRobot(c, cx, .8, -9.2);
  for (const sx of [-3.2, 3.2]) { V(c.near, .2, cx + sx - .8, 0, -6.4, 1.6, .8, 1.0, g => { for (let y = 0; y < 4; y++) box(g, 0, y, 4 - y, 7, y, 4, (xx, yy) => (yy % 2 ? C.steel[1] : C.steel[2])); }); }
  // 왕좌 (톱니·전구)
  const tx = b - 7;
  V(c.near, .15, tx - 1.5, 0, -7.4, 3.0, 4.2, 1.6, g => {
    for (let y = 0; y < 4; y++) box(g, 0, y, 0, 19, y, 10, (xx, yy) => (yy % 2 ? C.red[2] : C.red[0]));
    box(g, 4, 4, 1, 15, 9, 6, (xx, yy, zz) => paint(C.red[1], xx, yy, zz, .2));
    box(g, 5, 10, 1, 14, 22, 3, (xx, yy, zz) => paint(C.red[0], xx, yy, zz, .2));
    for (let k = 0; k < 7; k++) { const an = (k - 3) * .38; line(g, 9.5, 14, 2, Math.round(9.5 + Math.sin(an) * 9), Math.round(14 + Math.cos(an) * 13), 2, k % 2 ? C.yellow[1] : C.cream[0], 1); }
    for (const gx of [2, 17]) cyl(g, 'z', gx, 9, 3.2, 0, 1, (xx, yy) => (Math.floor(Math.atan2(yy - 9, xx - gx) * 2.6) % 2 ? C.yellow[1] : C.rust[1]));
  });
  for (let k = 0; k < 7; k++) { const an = (k - 3) * .38; V(c.glow, .1, tx - .05 + Math.sin(an) * 1.4, 2.1 + Math.cos(an) * 2.0, -7.0, .1, .1, .1, g => g.set(0, 0, 0, C.bulb)); }
  // 매달린 사슬·갈고리
  for (let x = a + 6; x < b - 5; x += 4.3) V(c.near, .1, x, 4.8 + h3(x, 1, 2) * 1.2, -6.2, .3, 4.8, .1, g => { for (let y = 3; y < g.h; y++) g.set(1, y, 0, y % 2 ? C.steel[1] : C.dark); box(g, 0, 0, 0, 2, 0, 0, C.steel[2]); g.set(0, 1, 0, C.steel[2]); g.set(2, 1, 0, C.steel[2]); });
  bunting(c, a + 4, cx - 2, 6.4, -8.4); bunting(c, cx + 2, b - 4, 6.4, -8.4);
  // 입구 천막 자락 (구간 경계)
  V(c.near, .2, a - .6, 0, -6.4, 1.2, 7, 1.6, g => { for (let i = 0; i < g.w; i++) for (let y = 0; y < g.h; y++) for (let k = 0; k < g.d; k++) if (k < 2 + Math.sin(y * .3 + i) || y > 30) g.set(i, y, k, stripeRC((y >> 3) + i, i, y, k)); });
  // 공구 선반·크레인·톱니 더미 (왼쪽)
  V(c.near, .1, a + 5, 0, -6.6, 2.2, 2.2, .8, g => { for (let y = 0; y < 22; y += 7) box(g, 0, y, 0, 21, y, 7, rustC); for (const p of [0, 21]) box(g, p, 0, 0, p, 21, 7, rustC); for (let i = 2; i < 20; i += 4) box(g, i, 1, 2, i + 2, 4, 5, steelC); });
}
const vnoiseHole = (i, y, a) => y > 14 && h3(Math.floor(i / 3) + a, Math.floor(y / 3), 77) < .09;
// 반쯤 조립된 거대 로봇 장식 (보스 무대 뒤, 판정 없음)
function giantRobot(c, x, y0, z) {
  const s = .2;
  V(c.near, s, x - 2.4, y0, z - .6, 4.8, 6.2, 2.0, g => {
    const pan = (xx, yy, zz) => ((xx + yy * 2) % 9 < 4 ? paint(C.red[0], xx, yy, zz, .2) : paint(C.cream[1], xx, yy, zz, .2));
    for (const lx of [5, 15]) { box(g, lx - 2, 0, 2, lx + 2, 2, 8, C.steel[1]); box(g, lx - 2, 3, 3, lx + 2, 11, 7, pan); }   // 다리
    box(g, 4, 12, 2, 19, 14, 8, C.steel[0]);
    for (let yy = 15; yy < 24; yy++) { box(g, 4, yy, 2, 19, yy, 2, rustC); box(g, 4, yy, 8, 4, yy, 8, rustC); box(g, 19, yy, 8, 19, yy, 8, rustC); }   // 비어 있는 가슴 프레임
    box(g, 7, 16, 3, 16, 22, 7, (xx, yy) => (yy % 3 === 0 ? C.dark : C.steel[2]));
    box(g, 3, 24, 2, 20, 26, 8, pan);
    box(g, 0, 18, 3, 3, 26, 7, pan); box(g, 0, 10, 3, 2, 17, 6, C.steel[1]);   // 왼팔 (달림)
    box(g, 20, 22, 3, 23, 26, 7, C.steel[1]);   // 오른팔은 아직 없음 (어깨만)
    box(g, 8, 27, 3, 15, 30, 7, (xx, yy, zz) => steelC(xx, yy, zz));   // 해골 머리
    box(g, 9, 27, 8, 14, 27, 8, C.dark);
  });
  V(c.glow, s, x - 2.4 + 9 * s, y0 + 29 * s, z - .6 + 8 * s, s * 5, s, s, g => { g.set(0, 0, 0, C.eye); g.set(1, 0, 0, C.eye); g.set(3, 0, 0, C.eye); g.set(4, 0, 0, C.eye); });
  c.welds.push({ x: x + 2.4, y: y0 + 4.6, z: z + .5 });
  V(c.near, .1, x + 2.8, 0, z - .3, .8, 4.8, .7, g => { box(g, 1, 0, 1, 6, 3, 5, C.yellow[1]); for (let yy = 4; yy < 44; yy++) box(g, 3 - (yy > 30 ? (yy - 30) >> 2 : 0), yy, 2, 4 - (yy > 30 ? (yy - 30) >> 2 : 0), yy, 4, yy % 7 === 0 ? C.dark : C.yellow[0]); });
}

// ================================================================ 먼 풍경 (전 구간): 폐허 뉴욕 실루엣·물탱크·굴뚝·먼 코스터 언덕
function farSkyline(c, L) {
  for (let x = -14; x < L + 16; x += 16) V(c.far, .5, x, 0, -34, 16, 14, 1, g => {
    for (let i = 0; i < g.w; i++) { const hgt = 8 + Math.floor(h3(Math.floor((i + x * 2) / 5), 3, 1) * 16); for (let y = 0; y < hgt; y++) g.set(i, y, 0, (y % 4 === 1 && i % 3 === 1 && h3(i, y, x) < .5) ? 0x5e544e : 0x7a6c64); }
  });
  for (let x = 0; x < L; x += 23 + h3(x, 1, 1) * 10) {   // 먼 코스터 언덕 (녹슨 레일)
    V(c.far, .3, x, 0, -27, 14, 9, .3, g => {
      for (let i = 0; i < g.w; i++) { const y = Math.round(16 + Math.sin(i * .12 + x) * 8 + Math.sin(i * .05) * 4); g.set(i, y, 0, C.rust[1]); g.set(i, y - 1, 0, C.rust[3]); if (i % 7 === 0) for (let yy = 0; yy < y; yy++) if (yy % 3 || i % 14 === 0) g.set(i, yy, 0, C.rust[0]); }
    });
  }
  for (let x = 8; x < L; x += 37) V(c.far, .3, x, 5, -25, 2.4, 4, 2.4, g => { cyl(g, 'y', 4, 4, 3.6, 4, 11, (xx, yy) => (yy % 3 === 0 ? 0x4e4034 : 0x6a5444)); for (let yy = 12; yy < 13; yy++) box(g, 1, yy, 1, 7, yy, 7, 0x4e4034); for (const [a, b] of [[1, 1], [7, 7], [1, 7], [7, 1]]) box(g, a, 0, b, a, 3, b, 0x3e3430); });   // 물탱크
  for (let x = 30; x < L; x += 51) V(c.far, .4, x, 0, -26, 1.2, 11, 1.2, g => box(g, 0, 0, 0, 2, 26, 2, (xx, yy) => (yy > 23 ? 0x3a302a : 0x6e584a)));   // 굴뚝
}

// ================================================================ 바닥 무늬 (envGround — 고품질에서만): 균열·잡초·배수구·페인트 줄
function groundDecor(c, L, belt) {
  for (let x = -6; x < L + 6; x += 1.7 + h3(x * 3, 1, 9) * 2.5) {   // 균열 (구불구불한 어두운 선)
    const z = -4 + h3(x, 2, 9) * 9.5, len = 1 + h3(x, 3, 9) * 2.2;
    if (belt && x > belt.a - 1 && x < belt.b + 1) continue;
    V(c.ground, .1, x, -.09, z, len, .1, .6, g => { let k = 3; for (let i = 0; i < g.w; i++) { k = Math.max(0, Math.min(5, k + (h3(i, 4, x) < .3 ? -1 : h3(i, 5, x) < .3 ? 1 : 0))); g.set(i, 0, k, C.crack); } }, { bottom: false });
  }
  for (let x = -6; x < L + 6; x += 3 + h3(x, 7, 7) * 5) {   // 마른 잡초 (뒤 가장자리·앞 가장자리)
    const z = h3(x, 8, 8) < .5 ? -4.1 + h3(x, 9, 9) * .5 : 5 + h3(x, 9, 1) * 2;
    V(c.ground, .06, x, 0, z, .36, .36, .24, g => { for (let i = 0; i < 6; i++) { const hh = 2 + Math.floor(h3(i, x, 3) * 4); for (let y = 0; y < hh; y++) g.set(i, y, (i * 2 + y) % 4, pk(C.weed, i, y, x)); } });
  }
  for (let x = 12; x < L; x += 19) V(c.ground, .1, x, -.08, 5.2, 1.0, .1, .5, g => box(g, 0, 0, 0, 9, 0, 4, (xx, yy, zz) => (xx % 2 && zz > 0 && zz < 4 ? 0x141210 : C.steel[1])), { bottom: false });   // 배수구
}

// ================================================================ 앞쪽 가장자리 (낮은 잔해·난간·방호벽, 캐릭터 발을 가리지 않게 z ≥ 6)
function frontEdge(c, L) {
  for (let x = -10; x < L + 12; x += 4 + h3(x, 1, 5) * 5) {
    const k = h3(x, 2, 5), z = 6.2 + h3(x, 3, 5) * 1.2;
    if (k < .3) railing(c, x, z, 2 + h3(x, 4, 5) * 2);
    else if (k < .5) jersey(c, x, z, 1);
    else V(c.near, .15, x, 0, z, 1.5, .6, .9, g => { for (let i = 0; i < g.w; i++) for (let kk = 0; kk < g.d; kk++) { const hh = Math.floor(h3(i, kk, x) * 4 * (1 - Math.abs(i - 5) / 6)); for (let y = 0; y < hh; y++) g.set(i, y, kk, h3(i, y, kk) < .3 ? pk(C.brick, i, y, kk) : 0x6e6a64); } });
  }
}

// ================================================================ 조립: 정적 청크
// 돌려줌: near·far·ground·glow 청크 목록, lamps(불빛 자리), welds(용접 불꽃 자리)
export function buildParkScenery(r, lay) {
  const c = { near: new Chunks(8), far: new Chunks(16), ground: new Chunks(12), glow: new Chunks(16), lamps: [], welds: [] };
  const L = lay.L, sec = k => lay.sections.find(s => s.key === k);
  // ---- A 정문 광장
  const A = sec('entrance');
  fence(c, A.a - 14, A.a + 2.4, -4.8);
  gateArch(c, A.a + 9.2, -6.8);
  booth(c, A.a + 2.2, -7.4); booth(c, A.a + 13.8, -7.4);
  jersey(c, A.a + 4.0, -5.1); jersey(c, A.a + 12.2, -5.1, 2);
  fence(c, A.a + 17, A.a + 26, -4.8); fence(c, A.a + 37, A.b, -4.8);
  carouselBase(c);
  floodTower(c, A.a + 21.5, -6.2); floodTower(c, A.a + 40.5, -6.4);
  barrel(c, A.a + 18.4, -5.4); barrel(c, A.a + 19.1, -5.6, C.olive[0]); sandbags(c, A.a + 36, -5.3, 2);
  bulbs(c, A.a + 26.5, A.a + 35.5, 3.4, -5.6, .6);
  // ---- B 롤러코스터 조립 라인
  const B = sec('coaster');
  coasterLine(c, B.a, B.b);
  headShelf(c, B.a + 1, -6.2); rideKiosk(c, B.a + 4, -8.6);
  cabinet(c, B.a + 9.5, -5.4); cables(c, B.a + 8, B.a + 18, -4.6);
  for (const x of [66.5, 72.5, 79.5, 86]) weldStation(c, x, -5.2);
  cabinet(c, 89.5, -5.3);
  crossingPost(c, 95.2, -4.5); crossingPost(c, 98.8, -4.5);
  derailedCar(c, 101, -7.2);
  jersey(c, 91, -5.0); jersey(c, 103.5, -5.0, 1);
  for (let x = B.a + 3; x < B.b; x += 12) bunting(c, x, x + 6, 6.4, -8.5);
  // ---- C 관람차 광장
  const Cc = sec('ferris');
  ferrisLegs(c);
  pressTower(c, Cc.a + 2, -8.2);
  fence(c, Cc.a + 7, Cc.a + 12, -4.8); fence(c, Cc.a + 18, Cc.a + 22, -4.8);
  bumperArena(c, R.zones[6].a + .6, R.zones[6].b - .6);
  for (let k = 0; k < 4; k++) stall(c, 150.4 + k * 2.9, -6.2, k % 2 === 0);
  circusTent(c.far, 142, -16, 4.5, 6); circusTent(c.far, 152, -18, 3.5, 5); circusTent(c.far, 108, -14, 3, 4);
  bunting(c, Cc.a + 2, Cc.a + 20, 6.8, -9);
  floodTower(c, Cc.a + 13.5, -6.2);
  // ---- D 서커스 천막 격납고
  const D = sec('tent');
  tentHall(c, D.a, D.b);
  // ---- 전 구간
  farSkyline(c, L);
  groundDecor(c, L, R.belt);
  frontEdge(c, L);
  return { near: c.near.build(r), far: c.far.build(r), ground: c.ground.build(r), glow: c.glow.build(r), lamps: c.lamps, welds: c.welds, faces: c.near.faces + c.far.faces + c.ground.faces + c.glow.faces };
}

// ================================================================ 움직이는 모델 (렌더러마다 한 번)
const cache = new WeakMap();
function model(r, key) {
  let m = cache.get(r); if (!m) { m = new Map(); cache.set(r, m); }
  if (!m.has(key)) m.set(key, BUILD[key](r));
  return m.get(key);
}
export const parkModel = model;
// w·h·d(m) 그리드를 칠해 메시로. o = 로컬 원점의 그리드 안 자리(m). 돌아가는 물건이라 뒷면도 그림(cull 끔)
export function vox(r, w, h, d, o, fill, s = .1, opt = {}) {
  const g = grid(w / s, h / s, d / s);
  fill(g);
  const mb = new MeshBuilder();
  emitGrid(mb, g, s, -o[0], -o[1], -o[2], { jitter: .1, cull: false, ...opt });
  return mb.build(r);
}
// 로봇 몸통 (빨강·크림 장갑판, 아래는 무한궤도 반쪽 — bg_coaster 레일에 걸린 몸통). 원점 = 위 고리
export const torsoFill = g => {
  const cx = g.w / 2 - .5;
  box(g, 2, 2, 1, g.w - 3, 9, g.d - 2, (x, y, z) => ((x + y) % 7 < 4 ? paint(C.red[0], x, y, z, .2) : paint(C.cream[1], x, y, z, .2)));
  box(g, 1, 6, 2, 2, 9, g.d - 3, C.steel[1]); box(g, g.w - 3, 6, 2, g.w - 2, 9, g.d - 3, C.steel[1]);   // 어깨 관절
  box(g, 3, 0, 2, g.w - 4, 1, g.d - 3, (x) => (x % 2 ? C.dark : C.steel[0]));   // 궤도
  box(g, Math.floor(cx) - 1, 10, 3, Math.ceil(cx) + 1, 11, 5, C.steel[2]);   // 고리
  box(g, 4, 5, g.d - 1, g.w - 5, 6, g.d - 1, C.dark);
};
const BUILD = {
  torso: r => vox(r, 1.2, 1.2, .9, [.6, 1.15, .45], torsoFill),
  trolley: r => vox(r, .6, .3, .6, [.3, 0, .3], g => { box(g, 0, 0, 0, 5, 2, 5, C.rust[0]); box(g, 2, 0, 2, 3, 0, 3, C.dark); }),
  chain: r => vox(r, .1, 1, .1, [.05, 1, .05], g => { for (let y = 0; y < 10; y++) g.set(0, y, 0, y % 2 ? C.steel[1] : C.dark); }),
  // 회전목마 지붕: 원뿔 줄무늬 + 별 장식 띠 (y 원점 = 지붕 아래)
  carTop: r => { const K = R.carousel, rr = K.r + .4; return vox(r, rr * 2, 2.6, rr * 2, [rr, 0, rr], g => {
    const cx = g.w / 2;
    for (let y = 0; y < 4; y++) cyl(g, 'y', cx, cx, cx - .3, y, y, (x, yy, z) => { const a = Math.atan2(z - cx, x - cx), k = Math.floor((a + 3.2) * 4); return yy === 2 && k % 2 ? C.yellow[1] : paint(k % 3 === 0 ? C.olive[1] : C.cream[1], x, yy, z, .2); });
    for (let y = 4; y < 26; y++) cyl(g, 'y', cx, cx, (cx - .3) * (1 - (y - 4) / 23), y, y, (x, yy, z) => stripeRC(Math.floor((Math.atan2(z - cx, x - cx) + 3.2) * 3), x, yy, z));
    for (let i = 0; i < g.w; i++) for (let k = 0; k < g.d; k++) if (Math.abs(Math.hypot(i - cx, k - cx) - (cx - .5)) < .6 && (i + k) % 2) g.set(i, 0, k, C.red[1]);   // 물결 테두리
  }, .2); },
  carBulbs: r => { const K = R.carousel, rr = K.r + .4; return vox(r, rr * 2, .2, rr * 2, [rr, 0, rr], g => { const cx = g.w / 2; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.set(Math.floor(cx + Math.cos(a) * (cx - .6)), 0, Math.floor(cx + Math.sin(a) * (cx - .6)), i % 4 ? C.bulb : C.beacon); } }, .2); },
  // 관람차 바퀴 (x-y 평면, 원점 = 축): 테 두 겹 + 바큇살 + 축
  wheel: r => { const F = R.ferris, rr = F.r + .3; return vox(r, rr * 2, rr * 2, .6, [rr, rr, .3], g => {
    const cx = g.w / 2, R1 = cx - .5, R2 = R1 * .62;
    for (let i = 0; i < g.w; i++) for (let y = 0; y < g.h; y++) {
      const d = Math.hypot(i + .5 - cx, y + .5 - cx), a = Math.atan2(y + .5 - cx, i + .5 - cx);
      const spoke = Math.abs(((a / (Math.PI * 2) * F.cars * 2) % 1 + 1) % 1 - .5) * d * .32 < .5 && d < R1;
      const rim = Math.abs(d - R1) < .9 || Math.abs(d - R2) < .5;
      if (rim || spoke || d < 2.2) for (let k = 0; k < 3; k++) if (rim || k === 1) g.set(i, y, k, d < 2.2 ? C.steel[0] : (Math.floor(a * 9) % 5 === 0 ? C.yellow[1] : rustC(i, y, k)));
    }
  }, .2); },
  // 곤돌라 (원점 = 매단 점): 바랜 색 통 + 안에 로봇 부품
  gondola: r => vox(r, 1.4, 1.6, 1.2, [.7, 1.6, .6], g => {
    box(g, 6, 13, 5, 7, 15, 6, C.dark);
    box(g, 1, 3, 1, 12, 8, 10, (x, y, z) => (y === 8 ? C.yellow[1] : paint((x >> 2) % 2 ? C.red[1] : C.olive[0], x, y, z, .25)));
    box(g, 2, 4, 2, 11, 8, 9, -1);
    for (let i = 0; i < 4; i++) box(g, 2 + i * 3, 7, 3 + (i % 2) * 3, 3 + i * 3, 9, 5 + (i % 2) * 3, i % 2 ? C.steel[2] : C.steel[0]);
    box(g, 0, 9, 0, 13, 9, 11, C.rust[1]); box(g, 0, 12, 0, 13, 12, 11, C.rust[0]);
    for (const [x, z] of [[0, 0], [13, 0], [0, 11], [13, 11]]) box(g, x, 9, z, x, 12, z, C.rust[2]);
    box(g, 2, 0, 2, 11, 2, 9, C.rust[3]);
  }),
  // 바닥 컨베이어 살 (벨트 전체 한 덩어리, 0.5 m 간격 — 시간만큼 밀어 그림)
  belt: r => { const Bt = R.belt, W = Bt.b - Bt.a - .5, z0 = -3.6, z1 = 4.6; return vox(r, W, .1, z1 - z0, [0, .08, -z0], g => { for (let x = 0; x < g.w; x += 5) box(g, x, 0, 0, x + 1, 0, g.d - 1, (xx, yy, zz) => (zz % 10 === 0 ? C.dark : C.steel[2])); }, .1); },
};

// ================================================================ ParkScene: 돌아가는 놀이기구·흐르는 몸통·컨베이어 살·용접 불꽃 + 빛나는 청크 (stage.traps에 들어감)
const GLOW = [1, 1, 1, -1];
export class ParkScene {
  constructor(game, stage, lay, scenery) {
    this.lay = lay; this.sc = scenery; this.t = 0; this.weldT = 0;
    this.x = undefined; this.z = undefined;   // stage.traps 안에 있음 (safeSpot·물웅덩이가 함정 자리로 보지 않게)
  }
  update(dt, g) {
    this.t += dt;
    // 용접 불꽃: 화면 근처 용접 팔만, 가끔 반짝 (불빛도 잠깐)
    this.weldT -= dt;
    if (this.weldT <= 0) {
      this.weldT = rand(R.weld.every[0], R.weld.every[1]);
      const near = this.sc.welds.filter(w => Math.abs(w.x - g.camX) < g.viewHalf + 1);
      if (near.length) {
        const w = near[Math.floor(Math.random() * near.length)];
        g.debris.sparks(w.x, w.y, w.z, 0xffd890, R.weld.n, 3.2);
        g.debris.sparks(w.x, w.y, w.z, 0xffffff, 3, 2);
        (g.flashes ??= []).push({ x: w.x, y: w.y, z: w.z + .6, r: 3.2, k: 1.1, t: .12, life: .12 });
      }
    }
  }
  draw(r, g) {
    const cam = g.camX, vis = (x, pad) => Math.abs(x - cam) < g.viewHalf + pad;
    const k = R.glow.eye;
    for (const c of this.sc.glow) if (c.x1 > cam - 22 && c.x0 < cam + 22) r.drawMesh(c.mesh, IDENT, [k, k, k, -1], 0, 1, null, false);
    // 회전목마 지붕 + 매달린 로봇 몸통 (천천히 돎)
    const K = R.carousel, a = this.t * K.spin;
    if (vis(K.x, 12)) {
      mat4.identity(M); mat4.translate(M, K.x, 5.4, K.z); mat4.rotateY(M, a); r.drawMesh(model(r, 'carTop'), M);
      const sw = g.carouselWarn ? (Math.floor(g.time * 8) % 2 ? 1.6 : .4) : .9;
      mat4.identity(M); mat4.translate(M, K.x, 5.32, K.z); mat4.rotateY(M, a); r.drawMesh(model(r, 'carBulbs'), M, [sw, sw, sw, -1]);
      for (let i = 0; i < 6; i++) {
        const an = a + i / 6 * Math.PI * 2, px = K.x + Math.cos(an) * (K.r - .8), pz = K.z - Math.sin(an) * (K.r - .8), bob = Math.sin(this.t * 1.7 + i) * .15;
        mat4.identity(M); mat4.translate(M, px, 5.4, pz); r.drawMesh(model(r, 'chain'), M);
        mat4.identity(M); mat4.translate(M, px, 4.4 + bob, pz); mat4.rotateY(M, an); r.drawMesh(model(r, 'torso'), M);
      }
    }
    // 관람차 (바퀴가 천천히 돌고 곤돌라는 똑바로 매달림)
    const F = R.ferris, fa = this.t * F.spin;
    if (vis(F.x, 26)) {
      mat4.identity(M); mat4.translate(M, F.x, F.y, F.z); mat4.rotateZ(M, fa); r.drawMesh(model(r, 'wheel'), M);
      for (let i = 0; i < F.cars; i++) {
        const an = fa + i / F.cars * Math.PI * 2, px = F.x + Math.cos(an) * F.r, py = F.y + Math.sin(an) * F.r;
        mat4.identity(M); mat4.translate(M, px, py, F.z + .7); mat4.rotateZ(M, Math.sin(this.t * .8 + i) * .06); r.drawMesh(model(r, 'gondola'), M);
      }
    }
    // 코스터 조립 레일: 트롤리에 걸린 로봇 몸통이 흐름 (구간 B)
    const T = R.trolley, span = T.b - T.a;
    for (let x0 = T.a; x0 < T.b; x0 += T.gap) {
      const x = T.a + (((x0 - T.a) + this.t * T.v) % span + span) % span;
      if (!vis(x, 3)) continue;
      mat4.identity(M); mat4.translate(M, x, T.y - .3, T.z); r.drawMesh(model(r, 'trolley'), M);
      mat4.identity(M); mat4.translate(M, x, T.y - .3, T.z); mat4.rotateZ(M, Math.sin(this.t * 2 + x) * .05); r.drawMesh(model(r, 'torso'), M);
    }
    // 바닥 컨베이어 살 (벨트 속도로 흐름)
    const Bt = R.belt;
    if (vis((Bt.a + Bt.b) / 2, (Bt.b - Bt.a) / 2 + 2)) {
      const o = ((this.t * Bt.v) % .5 + .5) % .5;
      mat4.identity(M); mat4.translate(M, Bt.a + o, .0, 0); r.drawMesh(model(r, 'belt'), M);
    }
  }
}
const IDENT = mat4.create();
