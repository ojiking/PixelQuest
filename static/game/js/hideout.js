// 아지트(차고) 장면: 무너져 가는 뉴욕 벽돌 건물 1층 차고를 앞에서 잘라 본 디오라마 (기준: docs/art/ref/hideout_garage.webp)
// 왼쪽 = 녹슨 선반의 전리품·낡은 소파, 가운데 = 반쯤 열린 셔터 너머 폐허 거리·샌드백·역기 드는 골든 드래곤(뱀돌이),
// 뒷벽 오른쪽 = 코르크판 현상수배 포스터, 오른쪽 = 작업대·공구판·충전대 위의 볼트. 버튼은 main.js가 화면 위에 띄움 (anchor 좌표 제공)
import { mat4 } from './math.js';
import { VoxGrid, MeshBuilder } from './voxel.js';
import { grid, box, cyl, line, h3, vnoise, mixC, shadeC, emitGrid } from './env.js';
import { heroModelKey, getModel } from './models.js';
import { makeSign } from './city.js';
import { ENEMIES, TROPHIES } from './config.js';
import { Actor, PART_ORDER } from './actor.js';

// 아지트(실내): 흐린 환경광 + 천장 전등 세 개의 따뜻한 불빛
const HIDEOUT_LIGHT = { sky: [.5, .47, .46], ground: [.34, .28, .22], sun: [.46, .38, .3] };
const LAMP_X = [-3.6, 0.9, 5.2], LAMP_Y = 3.95, LAMP_Z = -0.9;
const LAMP_LIGHT = { r: 5.5, k: 1.6, c: [1, .74, .45] };   // 전등 불빛 (반경 m, 세기, 색)

const M = mat4.create(), PM = mat4.create(), TMP = [0, 0, 0], TMP2 = [0, 0, 0];
const DARK = [0.04, 0.04, 0.05, 0.92];      // 아직 모르는 적·못 얻은 전리품: 검은 실루엣
const GLOW = [1, .85, .3, .25];

// ---------------------------------------------------------------- 배치 (m)
const ROOM = { x0: -7.4, x1: 7.4, back: -3.2, front: 2.8, H: 5.3 };
const DOOR = { x0: -3.9, x1: -0.9, h: 3.0, open: 2.0 };      // 반쯤 열린 셔터 (아래 2m가 뚫림)
const HERO = [1.25, 0.15], BOT = [5.55, -1.0];
const SHELF_X = -6.65, SHELF_DX = 0.72, SHELF_Y = [2.06, 1.26, 0.46], SHELF_Z = -2.62;
const BOARD = { x0: 0.45, x1: 4.45, y0: 1.38, y1: 3.72 };   // 코르크판
const POSTER_S = 0.7;                                          // 포스터 크기 배율

// 색
const BRICK = [0x7e4636, 0x8a4e3a, 0x6e3e30, 0x965a44, 0x744032];
const MORT = 0x6e6258, PLASTER = 0xa89a86, PAINT = 0x5a6650;
const RUST = [0x6e4028, 0x7a4a2e, 0x5e3622, 0x865436];
const STEEL = 0x4a4844, CONC = [0x7a756e, 0x706b64, 0x827c74];
const jit = (c, k, a, b, d) => shadeC(c, 1 - k + h3(a, b, d) * k * 2);

export const POSTERS = ['grunt', 'thrower', 'charger', 'bomber', 'shield', 'brute', 'ninja', 'biker', 'boss', 'cyborg'];

export class Hideout {
  constructor(r) {
    this.r = r; this.t = 0;
    this.vp = mat4.create(); this.proj = mat4.create(); this.view = mat4.create();
    this.eye = [0, 3.7, 12.5];
    this.look = [0, 2.35, -1.2];
    this.parts = [];                 // 땀방울·불꽃 파티클 [x,y,z,vx,vy,vz,life,r,g,b,size]
    this.pbuf = new Float32Array(400 * 7);
    this.lights = LAMP_X.map(x => ({ x, y: LAMP_Y - 0.35, z: LAMP_Z, ...LAMP_LIGHT }));
    const t0 = performance.now();
    this.buildStatic();
    this.buildMs = Math.round(performance.now() - t0);
    const stub = { r, time: 0 };     // Actor가 필요로 하는 최소한의 game
    this.hero = new Actor(stub, heroModelKey(), { hp: 1, team: 'hero' });
    this.botKey = null;
  }

  // ---------------------------------------------------------------- 고정 장면 (몇 개의 큰 메시로 합침)
  buildStatic() {
    const r = this.r, m = this.m = {}, mb = new MeshBuilder();
    const add = (g, s, x, y, z) => emitGrid(mb, g, s, x, y, z, { jitter: .1 });
    this.buildRoom(add);
    this.buildOutside(add);
    this.buildLeft(add);
    this.buildCenter(add);
    this.buildRight(add);
    m.static = mb.build(r);

    // 움직이거나 상태에 따라 색이 바뀌는 것
    const vox = (w, h, d, s, origin, paint) => { const g = new VoxGrid(w, h, d), b = new MeshBuilder(); paint(g); emitGrid(b, g, s, -origin[0] * s, -origin[1] * s, -origin[2] * s, { jitter: .08, cull: false }); return b.build(r); };
    m.sign = makeSign(r, '골든 드래곤 아지트', 3.6, 0.9, 0x7a3a2e, 0xe0d4b8, false);     // 셔터 위 페인트 간판 (바랜 빨강·크림)
    m.signP = makeSign(r, '현상수배', 1.9, 0.55, 0x3a2a1e, 0xd0b878, false);
    // 샌드백 (위 고리 기준으로 흔들림)
    m.bag = vox(6, 22, 6, 0.1, [3, 22, 3], g => {
      cyl(g, 'y', 3, 3, 2.7, 0, 10, (x, y, z) => y === 0 || y === 10 ? 0x4a1e18 : (x + y * 3 + z) % 11 === 0 ? 0x6a2a22 : h3(x, y, z) < .12 ? 0xa89a74 : 0x8a3428);
      for (let y = 11; y < 22; y++) g.set(3, y, 3, y % 2 ? 0x5a5650 : 0x7a7670);   // 사슬
      g.set(2, 11, 3, 0x5a5650); g.set(4, 11, 3, 0x5a5650);
    });
    // 역기 (z 방향으로 긴 봉 + 원판)
    m.barbell = vox(3, 3, 34, 0.06, [1.5, 1.5, 17], g => { g.fill(1, 1, 0, 1, 1, 33, 0xb8bcc2); g.fill(1, 1, 4, 1, 1, 6, 0x6a6a66); g.fill(1, 1, 27, 1, 1, 29, 0x6a6a66); });
    m.plate = vox(2, 11, 11, 0.06, [1, 5.5, 5.5], g => { for (let y = 0; y < 11; y++) for (let z = 0; z < 11; z++) { const d = (y - 5) ** 2 + (z - 5) ** 2; if (d <= 26) { g.set(0, y, z, d <= 2 ? 0x8a8f96 : d > 20 ? 0x2e2e30 : 0x1e1e22); g.set(1, y, z, d <= 2 ? 0x8a8f96 : 0x1e1e22); } } });
    // 충전 표시칸, 정비 팔
    m.bar = vox(1, 1, 1, 0.06, [0.5, 0, 0], g => g.set(0, 0, 0, 0x6ab86a));
    m.arm = vox(3, 3, 18, 0.06, [1.5, 1.5, 0], g => { g.fill(0, 0, 0, 2, 2, 17, 0x6a6a66); g.fill(0, 0, 0, 2, 2, 2, 0x3a3836); g.fill(0, 0, 15, 2, 2, 17, 0x8a6a3a); g.set(1, 1, 17, 0xd8c890); });
    // 포스터 종이 (보스는 붉은 테두리)
    const paper = boss => g => { g.fill(0, 0, 0, 19, 25, 0, 0xd0c4a4); for (let i = 0; i < 20; i++) for (let j = 0; j < 26; j++) { if (h3(i, j, 3) < .06) g.set(i, j, 0, 0xb8aa88); if (i === 0 || i === 19 || j === 0 || j === 25 || (boss && (i === 1 || i === 18 || j === 1 || j === 24))) g.set(i, j, 0, boss ? 0x8a2e24 : 0xa89a78); } g.set(9, 25, 0, 0x8a2e24); g.set(10, 25, 0, 0x8a2e24); };
    m.poster = vox(20, 26, 1, 0.05, [10, 0, 0], paper(false));
    m.posterBoss = vox(20, 26, 1, 0.05, [10, 0, 0], paper(true));
    // 전리품 모델 (기존에 없는 것)
    m.medal = vox(7, 11, 1, 0.05, [3.5, 0, 0.5], g => {
      g.fill(1, 6, 0, 2, 10, 0, 0xa83a32); g.fill(4, 6, 0, 5, 10, 0, 0x3a5a8a);
      for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) if ((x - 3) ** 2 + (y - 2.5) ** 2 <= 9) g.set(x, y, 0, (x - 3) ** 2 + (y - 2.5) ** 2 <= 2 ? 0xfff3a0 : 0xe8b82a);
    });
    m.goldball = vox(5, 5, 5, 0.05, [2.5, 0, 2.5], g => { for (let z = 0; z < 5; z++) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((x - 2) ** 2 + (y - 2) ** 2 + (z - 2) ** 2 <= 5) g.set(x, y, z, 0xf2c230); });
    m.lighter = vox(4, 7, 2, 0.05, [2, 0, 1], g => { g.fill(0, 0, 0, 3, 4, 1, 0x3a3a3a); g.fill(0, 5, 0, 3, 5, 1, 0xb6bcc4); g.fill(1, 6, 0, 2, 6, 1, 0xff8a1f); });
    m.key = vox(9, 4, 1, 0.05, [4.5, 0, 0.5], g => { g.fill(0, 0, 0, 3, 3, 0, 0xa83a32); g.fill(4, 1, 0, 8, 2, 0, 0xc8ccd2); g.set(7, 0, 0, 0xc8ccd2); });
    m.stand = vox(6, 1, 4, 0.05, [3, 1, 2], g => g.fill(0, 0, 0, 5, 0, 3, 0x2a221c));
  }

  // 벽돌 벽 칠하기: 3가지 벽돌 + 움푹한 줄눈, 금, 벗겨진 회벽, 아래쪽 바랜 초록 칠 (u = 벽을 따라가는 좌표)
  brickAt(u, y, seed) {
    const row = (y / 3) | 0;
    if (y % 3 === 2 || (u + (row & 1) * 3) % 6 === 5) return -3;                 // 줄눈 (앞칸 비움)
    let c = BRICK[(h3(((u + (row & 1) * 3) / 6) | 0, row, seed) * BRICK.length) | 0];
    const paintTop = 12 + Math.floor(vnoise(u * .15, 0, seed + 4) * 3);
    if (y < paintTop && vnoise(u * .12, y * .12, seed + 2) > .28) c = mixC(PAINT, c, .18 + h3(u, y, seed) * .12);   // 초록 칠 (군데군데 벗겨짐)
    else if (vnoise(u * .08, y * .08, seed + 5) > .66) c = jit(PLASTER, .05, u, y, seed);                         // 남은 회벽
    if (y < 4) c = shadeC(c, .78);
    return c;
  }
  // 벽 한 장: 길이 n칸(0.1m) × 높이 hN, 위가 들쭉날쭉. axis 'x' = 뒷벽, 'z' = 옆벽. 반환 그리드 (두께 2칸: 0 = 바깥, 1 = 안쪽 면)
  wall(n, hN, seed, hole) {
    const g = grid(n, hN + 4, 2);
    for (let u = 0; u < n; u++) {
      const top = hN - 1 - Math.floor(vnoise(u * .06, 1, seed) * 9 + vnoise(u * .3, 2, seed) * 3);
      for (let y = 0; y <= top; y++) {
        if (hole && hole(u, y)) continue;
        const c = this.brickAt(u, y, seed);
        g.set(u, y, 0, c === -3 ? MORT : shadeC(c, .8));
        if (c !== -3) g.set(u, y, 1, c);
      }
      for (let y = top + 1; y < top + 1 + (vnoise(u * .2, 3, seed) > .55 ? 2 : 0); y++) g.set(u, y, 1, CONC[u % 3]);   // 위에 얹힌 콘크리트 조각
    }
    // 금: 위에서 아래로 갈라짐 (어두운 줄)
    for (let k = 0; k < n / 60; k++) { let u = 10 + Math.floor(h3(k, 1, seed) * (n - 20)), y = hN - 8; for (let i = 0; i < 26 && y > 4; i++) { if (g.get(u, y, 1) >= 0) g.set(u, y, 1, 0x2a221e); y--; u += h3(i, k, seed) < .5 ? -1 : 1; } }
    return g;
  }

  buildRoom(add) {
    const R = ROOM, W = Math.round((R.x1 - R.x0) * 10), HN = R.H * 10;
    // 뒷벽 (셔터 구멍)
    const hole = (u, y) => { const x = R.x0 + u / 10; return x >= DOOR.x0 && x < DOOR.x1 && y < DOOR.h * 10; };
    const back = this.wall(W, HN + 4, 11, hole);
    add(back, .1, R.x0, 0, R.back - .2);
    // 옆벽: 앞으로 갈수록 낮게 무너짐 (자른 단면)
    for (const [x, sd] of [[R.x0 - .2, 21], [R.x1, 31]]) {
      const n = 46, g = grid(2, HN + 4, n);
      for (let k = 0; k < n; k++) {
        const top = Math.floor((HN - 2) - (k / n) ** 1.6 * 34 - vnoise(k * .2, 5, sd) * 5);
        for (let y = 0; y <= top; y++) { const c = this.brickAt(k, y, sd); for (const t of [0, 1]) { const inner = sd === 21 ? 1 : 0; if (c === -3 && t === inner) continue; g.set(t, y, k, c === -3 ? MORT : t === inner ? c : shadeC(c, .8)); } }
      }
      add(g, .1, x, 0, R.back - .2);
    }
    // 바닥: 콘크리트 판 (앞쪽 단면이 보이게 0.5m 두께), 기름 얼룩·금
    const FW = W + 4, FD = Math.round((R.front - R.back) * 10) + 2, fl = grid(FW, 5, FD);
    for (let x = 0; x < FW; x++) for (let z = 0; z < FD; z++) {
      const edge = z >= FD - 2 && vnoise(x * .3, 9, 7) > .6;
      for (let y = 0; y < 5; y++) {
        if (edge && y === 4) continue;
        let c = y === 4 ? jit(vnoise(x * .12, z * .12, 3) > .55 ? CONC[0] : CONC[1], .025, x, z, 1) : (y % 2 ? 0x5e5852 : (x >> 2) % 3 === 0 ? 0x6e4a3a : 0x66605a);
        if (y === 4 && vnoise(x * .25, z * .25, 8) > .76) c = mixC(c, 0x2a2622, .45);                                  // 기름 얼룩
        
        fl.set(x, y, z, c);
      }
    }
    for (let k = 0; k < 9; k++) { let x = Math.floor(h3(k, 2, 3) * FW), z = Math.floor(h3(k, 3, 3) * FD); for (let i = 0; i < 30; i++) { if (fl.get(x, 4, z) >= 0) fl.set(x, 4, z, 0x3a3632); x += h3(i, k, 4) < .5 ? 1 : 0; z += h3(i, k, 5) < .5 ? 1 : -1; if (z < 0 || z >= FD) break; } }   // 금
    for (let x = 0; x < 9; x++) for (let z = 0; z < 3; z++) fl.set(16 + x + 70, 4, FD - 8 + z, x % 2 ? 0x1a1816 : 0x4a4640);   // 바닥 배수구
    add(fl, .1, R.x0 - .2, -.4, R.back - .2);
    // 천장 보 (녹슨 I빔) + 위에 얹힌 깨진 슬래브, 벽을 따라가는 배관
    for (const z of [-3.0, -2.0]) {
      const n = W + 4, g = grid(n, 4, 2);
      for (let x = 0; x < n; x++) for (let y = 0; y < 4; y++) for (let t = 0; t < 2; t++) if (y === 0 || y === 3 || t === 1) g.set(x, y, t, (x % 14 === 0 && y === 3) ? 0x8a8478 : jit(RUST[(x >> 3) % 4], .06, x, y, t));
      add(g, .1, R.x0 - .2, 4.85, z);
    }
    for (const x of [-7.3, 0.2, 7.2]) { const g = grid(2, 3, 26); for (let z = 0; z < 26; z++) { g.set(0, 0, z, RUST[1]); g.set(1, 0, z, RUST[2]); g.set(0, 2, z, RUST[0]); g.set(1, 2, z, RUST[1]); g.set(0, 1, z, RUST[2]); } add(g, .1, x, 5.15, -3.2); }
    // 배관: 뒷벽 위를 따라 가로 2줄 + 오른쪽으로 내려오는 관
    const pipe = grid(W, 4, 4);
    cyl(pipe, 'x', 1.5, 1.5, 1.2, 0, W - 1, x => (x % 30 < 2 ? 0x3a3836 : 0x6a6a64));
    cyl(pipe, 'x', 2.5, 2.5, .8, 0, W - 1, x => (x % 30 < 2 ? 0x3a3836 : RUST[1]));
    add(pipe, .1, R.x0, 4.45, R.back);
    const vp = grid(3, 44, 3); cyl(vp, 'y', 1.5, 1.5, 1.1, 0, 43, y => (y % 12 === 0 ? 0x3a3836 : 0x6a6a64)); add(vp, .1, 4.45, 0, R.back);
    // 천장 전등 줄
    for (const x of LAMP_X) { const g = grid(1, 10, 1); for (let y = 0; y < 10; y++) g.set(0, y, 0, 0x1a1a1a); add(g, .1, x - .05, LAMP_Y + .35, LAMP_Z); }
  }

  // 셔터 + 셔터 너머 바깥 (먼지 낀 폐허 거리, 안보다 밝은 안개빛)
  buildOutside(add) {
    const D = DOOR, R = ROOM, w = Math.round((D.x1 - D.x0) * 10);
    // 반쯤 올라간 셔터 (가로 골, 녹) + 위 감김 통 + 옆 철제 틀
    const sh = grid(w + 4, 22, 5);
    const SH = Math.round((D.h - D.open) * 10);   // 셔터 판 높이 (칸)
    for (let x = 0; x < w; x++) for (let y = 0; y < SH; y++) {
      const c = y % 2 ? 0x7a6e62 : 0x5e554c, rust = vnoise(x * .15, y * .2, 4);
      sh.set(x + 2, y, 1, rust > .55 ? mixC(c, RUST[(x + y) % 4], .8) : c);
    }
    for (let x = 0; x < w + 4; x++) for (let y = SH; y < SH + 4; y++) for (let z = 0; z < 5; z++) sh.set(x, y, z, y === SH || z === 4 ? 0x3e3a34 : jit(RUST[2], .06, x, y, z));
    for (const x of [0, 1, w + 2, w + 3]) for (let y = 0; y < SH; y++) for (let z = 0; z < 3; z++) sh.set(x, y, z, 0x3e3a34);
    for (let x = 4; x < w; x++) if (h3(x, 1, 2) < .5) sh.set(x, 0, 2, 0x8a8478);   // 손잡이 부분
    add(sh, .1, D.x0 - .2, D.open, R.back - .3);
    for (const x of [D.x0 - .2, D.x1]) { const g = grid(2, D.open * 10, 3); box(g, 0, 0, 0, 1, D.open * 10 - 1, 2, 0x3e3a34); add(g, .1, x, 0, R.back - .3); }
    // 바깥 땅: 흐린 아스팔트, 금, 잔해
    const ox0 = D.x0 - 4, gw = 100, gd = 120, ground = grid(gw, 2, gd);
    for (let x = 0; x < gw; x++) for (let z = 0; z < gd; z++) {
      let c = vnoise(x * .1, z * .1, 2) > .55 ? 0x9a9086 : 0x8e8680;
      if (vnoise(x * .3, z * .3, 5) > .78) c = 0x6e665e;
      ground.set(x, 0, z, c);
      if (h3(x, z, 9) < .03) ground.set(x, 1, z, h3(x, z, 3) < .5 ? 0x8a5a48 : 0x7a7470);
    }
    add(ground, .2, ox0, -.2, R.back - .4 - gd * .2);
    // 먼 폐허 건물 (흐린 실루엣, 창 구멍)
    const ruin = (x, z, w2, h2, seed, col) => {
      const g = grid(w2, h2, 3);
      for (let u = 0; u < w2; u++) { const top = h2 - 1 - Math.floor(vnoise(u * .3, 0, seed) * h2 * .35); for (let y = 0; y <= top; y++) for (let t = 0; t < 3; t++) g.set(u, y, t, (t === 2 && y % 4 >= 2 && u % 3 === 1 && y < top - 1) ? shadeC(col, .72) : col); }
      add(g, .4, x, 0, z);
    };
    ruin(ox0 + 0.5, -16, 10, 13, 1, 0xa0948c); ruin(ox0 + 5.5, -19, 8, 15, 2, 0xaaa098); ruin(ox0 + 2.5, -22, 12, 14, 3, 0xb2a8a0);
    // 고가도로 (상판 + 기둥) 과 첨탑 하나
    { const g = grid(40, 14, 4); for (let x = 0; x < 40; x++) { for (let t = 0; t < 4; t++) { g.set(x, 11, t, 0x8a827a); g.set(x, 12, t, 0x9a928a); } if (x % 12 === 3) for (let y = 0; y < 11; y++) for (let t = 1; t < 3; t++) g.set(x, y, t, 0x928a82); if (x % 2) g.set(x, 13, 0, 0x7a726a); } add(g, .3, ox0 + 1.5, 0, -12.5); }
    { const g = grid(3, 16, 3); for (let y = 0; y < 16; y++) { const r2 = y < 12 ? 1 : 0; for (let a = 1 - r2; a <= 1 + r2; a++) for (let b = 1 - r2; b <= 1 + r2; b++) g.set(a, y, b, 0xb8aea6); } add(g, .4, ox0 + 4.3, 0, -26); }
    // 녹슨 폐차·바리케이드는 기존 모델 (render에서 그림)
    this.outsideCar = [D.x0 + 0.4, -6.6];
    this.outsideBarrier = [D.x1 - 0.7, -4.6];
  }

  // 왼쪽: 녹슨 철제 선반(전리품), 낡은 소파, 팔레트 탁자, 깔개, 타이어, 기름통
  buildLeft(add) {
    const x0 = SHELF_X - .45, w = 31, hgt = 30, d = 6;
    const g = grid(w, hgt, d);
    for (const ux of [0, 15, 30]) for (const uz of [0, 5]) for (let y = 0; y < hgt; y++) g.set(ux, y, uz, y % 3 === 0 ? 0x2e2a26 : jit(0x6a5e52, .05, ux, y, uz));   // 구멍 뚫린 기둥
    for (const sy of [...SHELF_Y, 2.86]) { const y = Math.round(sy * 10) - 1; for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) g.set(x, y, z, z === d - 1 ? 0x5a4e44 : jit(vnoise(x * .3, y, 2) > .6 ? RUST[1] : 0x7a6e60, .06, x, y, z)); }
    add(g, .1, x0, 0, SHELF_Z - .35);
    // 맨 위 칸: 탄약 상자·공구함·라디오
    const topY = 2.86;
    const crate = (x, w2, h2, col) => { const c = grid(w2, h2, 4); box(c, 0, 0, 0, w2 - 1, h2 - 1, 3, (xx, yy) => (yy === h2 - 1 ? shadeC(col, 1.1) : xx === 0 || xx === w2 - 1 ? shadeC(col, .75) : col)); add(c, .1, x, topY, SHELF_Z - .3); };
    crate(x0 + .15, 7, 4, 0x5a6248); crate(x0 + .95, 6, 3, 0x7a3a30); crate(x0 + 1.7, 7, 4, 0x55595a); crate(x0 + 2.5, 5, 3, 0x5a6248);
    // 깔개 (붉은 무늬) + 낡은 소파 + 팔레트 탁자
    const rug = grid(30, 1, 22);
    for (let x = 0; x < 30; x++) for (let z = 0; z < 22; z++) { const bd = x < 2 || x > 27 || z < 2 || z > 19, pat = ((x >> 1) + (z >> 1)) % 4 === 0; rug.set(x, 0, z, bd ? 0xa08a6a : pat ? 0x5a2a22 : jit(0x7a3a2e, .05, x, z, 1)); }
    add(rug, .1, -4.95, .005, -2.45);
    const sofa = grid(22, 9, 9), S0 = 0x6a3a2e;
    box(sofa, 0, 0, 0, 21, 4, 8, (x, y) => (y === 4 ? shadeC(S0, 1.08) : S0));             // 앉는 곳
    box(sofa, 0, 5, 0, 21, 8, 2, (x, y) => (y === 8 ? shadeC(S0, 1.1) : S0));              // 등받이
    box(sofa, 0, 5, 0, 1, 6, 8, shadeC(S0, .9)); box(sofa, 20, 5, 0, 21, 6, 8, shadeC(S0, .9));   // 팔걸이
    for (let x = 2; x < 20; x++) for (let z = 3; z < 9; z++) if (h3(x, z, 4) < .12) sofa.set(x, 4, z, 0xa89a74);        // 해진 천
    for (let x = 11; x < 18; x++) for (let y = 2; y < 9; y++) if (sofa.get(x, y, 1) >= 0 || y > 4) sofa.set(x, y, y > 4 ? 0 : 8, 0xa8986e);   // 걸쳐 놓은 담요
    box(sofa, 4, 5, 3, 8, 7, 4, 0x8a7a56);                                                  // 쿠션
    add(sofa, .1, -4.75, 0, -2.4);
    const pal = grid(10, 4, 7);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) for (let z = 0; z < 7; z++) if (y % 2 ? z % 3 !== 2 : (x <= 1 || x >= 8 || x === 4 || x === 5)) pal.set(x, y, z, jit(y % 2 ? 0x8a7050 : 0x6e5a40, .06, x, y, z));
    pal.set(2, 4 - 1, 2, 0xb8b4aa); box(pal, 6, 3, 3, 7, 3, 4, 0x4e5a3a);
    add(pal, .1, -4.05, 0, -1.15);
    { const mug = grid(2, 3, 2); box(mug, 0, 0, 0, 1, 1, 1, 0xb8b4aa); add(mug, .06, -3.8, .4, -.95); const th = grid(2, 5, 2); box(th, 0, 0, 0, 1, 4, 1, 0x4e5a3a); add(th, .06, -3.4, .4, -.95); }
    // 타이어 더미 + 기대 놓은 타이어
    const tire = (x, y, z) => { const t = grid(8, 3, 8); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const dd = Math.hypot(a - 3.5, b - 3.5); if (dd < 4 && dd > 1.8) for (let k = 0; k < 3; k++) t.set(a, k, b, (a + b + k) % 4 ? 0x222220 : 0x2e2e2c); } add(t, .1, x, y, z); };
    for (let k = 0; k < 4; k++) tire(-7.1 + (k % 2) * .03, k * .3, 1.0);
    { const t = grid(3, 8, 8); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const dd = Math.hypot(a - 3.5, b - 3.5); if (dd < 4 && dd > 1.8) for (let k = 0; k < 3; k++) t.set(k, a, b, dd < 2.4 ? 0x6a6a64 : 0x222220); } add(t, .1, -6.25, 0, 1.2); }
    // 기름통 (바랜 빨강)
    { const j = grid(4, 6, 3); box(j, 0, 0, 0, 3, 4, 2, (x, y) => (x === 0 && y < 4 ? 0x5a2a22 : 0x7a3a30)); j.set(1, 5, 1, 0x3a3836); add(j, .1, -3.95, 0, -2.85); }
  }

  // 가운데: 샌드백 틀, 고무 매트, 벤치, 케틀벨, 원판, 타이어
  buildCenter(add) {
    // 샌드백 틀: 녹슨 기둥 + 가로 팔 + 받침
    const f = grid(9, 34, 4);
    for (let y = 0; y < 34; y++) for (let x = 0; x < 2; x++) for (let z = 1; z < 3; z++) f.set(x, y, z, y % 8 === 0 ? 0x3a3632 : jit(RUST[(y >> 3) % 4], .05, x, y, z));
    for (let x = 0; x < 9; x++) for (let y = 31; y < 33; y++) for (let z = 1; z < 3; z++) f.set(x, y, z, RUST[1]);
    line(f, 1, 26, 2, 6, 31, 2, RUST[2]); box(f, 0, 0, 0, 4, 0, 3, 0x3a3632);
    add(f, .1, -0.95, 0, -2.35);
    // 고무 매트 (붉은 테두리)
    const mat = grid(32, 1, 24);
    for (let x = 0; x < 32; x++) for (let z = 0; z < 24; z++) { const bd = x < 2 || x > 29 || z < 2 || z > 21; mat.set(x, 0, z, bd ? 0x7a3a30 : (x % 8 === 0 || z % 8 === 0) ? 0x2a2a2a : jit(0x3a3a38, .05, x, z, 2)); }
    add(mat, .1, -0.35, .006, -1.2);
    // 낮은 벤치 (수건 올린 나무 상자) + 케틀벨 + 기대 놓은 원판 + 타이어 2개
    const bench = grid(8, 6, 5); box(bench, 0, 0, 0, 7, 5, 4, (x, y, z) => (y === 5 ? 0x8a7050 : (x + y) % 4 === 0 ? 0x5e4a36 : 0x6e5a42)); box(bench, 1, 5, 1, 5, 5, 3, 0xb8b0a0); add(bench, .1, 2.55, 0, -1.05);
    const kb = grid(6, 7, 6); cyl(kb, 'y', 3, 3, 2.8, 0, 3, 0x2e2e2c); for (let y = 4; y < 7; y++) { kb.set(1, y, 3, 0x2e2e2c); kb.set(5, y, 3, 0x2e2e2c); } kb.set(2, 6, 3, 0x2e2e2c); kb.set(3, 6, 3, 0x2e2e2c); kb.set(4, 6, 3, 0x2e2e2c); kb.set(3, 4, 3, 0x2e2e2c);
    add(kb, .06, 2.7, .006, .35);
    for (const [x, z] of [[3.05, -0.35], [3.15, -0.15]]) { const p = grid(2, 9, 9); for (let y = 0; y < 9; y++) for (let zz = 0; zz < 9; zz++) { const dd = (y - 4) ** 2 + (zz - 4) ** 2; if (dd <= 17) p.set(0, y, zz, dd <= 2 ? 0x6a6a64 : 0x1e1e22), p.set(1, y, zz, 0x1e1e22); } add(p, .06, x, 0, z); }
    for (let k = 0; k < 2; k++) { const t = grid(8, 3, 8); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const dd = Math.hypot(a - 3.5, b - 3.5); if (dd < 4 && dd > 1.8) for (let kk = 0; kk < 3; kk++) t.set(a, kk, b, (a + b) % 4 ? 0x222220 : 0x2e2e2c); } add(t, .1, -0.5, k * .3, -1.0); }
  }

  // 오른쪽: 코르크판(현상수배), 작업대·서랍장·공구판·선반, 충전대, 전원함
  buildRight(add) {
    const B = BOARD, bw = Math.round((B.x1 - B.x0) * 10), bh = Math.round((B.y1 - B.y0) * 10);
    const board = grid(bw, bh, 1);
    for (let x = 0; x < bw; x++) for (let y = 0; y < bh; y++) {
      const fr = x < 2 || x >= bw - 2 || y < 2 || y >= bh - 2;
      board.set(x, y, 0, fr ? jit(0x4e3a28, .05, x, y, 1) : jit(vnoise(x * .3, y * .3, 4) > .5 ? 0x8e7048 : 0x9a7a52, .06, x, y, 2));
    }
    for (let k = 0; k < 7; k++) { const x = 3 + Math.floor(h3(k, 1, 8) * (bw - 8)), y = 3 + Math.floor(h3(k, 2, 8) * (bh - 7)); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) board.set(x + a, y + b, 0, 0xc8bc9c); board.set(x + 1, y + 2, 0, 0x8a2e24); }   // 쪽지·압정
    add(board, .1, B.x0, B.y0, ROOM.back);
    // 작업대 (나무 상판, 쇠 다리) + 서랍장 + 바이스·공구
    const bx0 = 4.65, bwN = 25, bench = grid(bwN, 10, 7);
    for (let x = 0; x < bwN; x++) for (let z = 0; z < 7; z++) { bench.set(x, 9, z, jit(0x7a5e40, .06, x, z, 3)); bench.set(x, 8, z, 0x4e3c2a); }
    for (const x of [0, 1, bwN - 2, bwN - 1]) for (let y = 0; y < 8; y++) for (const z of [0, 6]) bench.set(x, y, z, STEEL);
    box(bench, 1, 0, 1, 7, 7, 6, (x, y, z) => (z === 6 && (y === 2 || y === 5) ? 0x3a3a36 : z === 6 && x === 4 && (y === 3 || y === 6) ? 0x8a8478 : 0x5a6248));   // 서랍장
    add(bench, .1, bx0, 0, ROOM.back);
    { const v = grid(4, 4, 3); box(v, 0, 0, 0, 3, 2, 2, 0x3a4a5a); box(v, 1, 3, 0, 2, 3, 2, 0x3a4a5a); add(v, .1, bx0 + 1.9, 1.0, ROOM.back + .25); }
    // 공구판 (구멍 뚫린 판 + 공구 실루엣) + 위 선반의 상자들
    const pw = 23, ph = 14, peg = grid(pw, ph, 2);
    for (let x = 0; x < pw; x++) for (let y = 0; y < ph; y++) peg.set(x, y, 0, (x % 2 === 0 && y % 2 === 0) ? 0x5a4a38 : 0x8a6e4c);
    const tool = (x, y0, y1, c, head) => { for (let y = y0; y <= y1; y++) peg.set(x, y, 1, c); if (head) { peg.set(x - 1, y1, 1, c); peg.set(x + 1, y1, 1, c); } };
    [[2, 3, 10, 0x8a8a84, 1], [4, 5, 11, 0x8a8a84, 1], [6, 4, 10, 0x8a8a84, 1], [9, 2, 9, 0x6a3a2e, 0], [9, 10, 11, 0x5a5a56, 1], [12, 4, 11, 0x8a8a84, 1], [14, 3, 9, 0x7a3a30, 1]].forEach(t => tool(...t));
    for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { const dd = Math.hypot(a - 2.5, b - 2.5); if (dd < 3 && dd > 1.5) peg.set(16 + a, 5 + b, 1, 0x7a3a2e); }   // 감긴 전선
    add(peg, .1, bx0 + .15, 1.25, ROOM.back);
    const sh = grid(pw, 1, 4); box(sh, 0, 0, 0, pw - 1, 0, 3, STEEL); add(sh, .1, bx0 + .15, 2.75, ROOM.back);
    const boxC = (x, w2, h2, col) => { const c = grid(w2, h2, 3); box(c, 0, 0, 0, w2 - 1, h2 - 1, 2, (xx, yy) => (yy === h2 - 1 ? shadeC(col, 1.12) : col)); add(c, .1, x, 2.85, ROOM.back + .05); };
    boxC(bx0 + .2, 6, 4, 0x5a6248); boxC(bx0 + .9, 5, 3, 0x7a3a30); boxC(bx0 + 1.5, 7, 4, 0x55595a);
    // 작업 등 (꺾인 팔 + 갓)
    { const l = grid(8, 12, 3); line(l, 1, 0, 1, 1, 6, 1, 0x3a3836); line(l, 1, 6, 1, 6, 10, 1, 0x3a3836); box(l, 4, 9, 0, 7, 11, 2, 0x4e4a44); box(l, 0, 0, 0, 2, 0, 2, 0x2e2c2a); add(l, .1, bx0 + .2, 1.0, ROOM.back + .3); }
    // 충전대: 둥근 받침 + 바랜 경고 줄무늬 테 + 흐린 청록 표시등, 전원함과 케이블
    const pad = grid(16, 2, 16);
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const dd = Math.hypot(x - 7.5, z - 7.5), a = Math.atan2(z - 7.5, x - 7.5);
      if (dd > 7.8) continue;
      pad.set(x, 0, z, 0x2e2e2c);
      pad.set(x, 1, z, dd > 6.3 ? (Math.floor((a + 3.2) * 3) % 2 ? 0xa89040 : 0x262422) : dd > 5.6 ? (Math.floor((a + 3.2) * 5) % 3 === 0 ? 0x3a7a7a : 0x3a3a38) : 0x46443e);
    }
    add(pad, .1, BOT[0] - .8, 0, BOT[1] - .8);
    const pbox = grid(5, 12, 4); box(pbox, 0, 0, 0, 4, 11, 3, (x, y, z) => (z === 3 && y >= 8 && y <= 10 && x >= 1 && x <= 3 ? 0x1a2a22 : z === 3 && y === 6 ? 0xa89040 : 0x55595a)); add(pbox, .1, 6.75, 0, -1.75);
    const cab = grid(18, 2, 4); for (let x = 0; x < 18; x++) { cab.set(x, 0, (x >> 2) % 2 ? 1 : 2, 0x7a3a2e); cab.set(x, 0, (x >> 2) % 2 ? 2 : 3, 0x222220); } add(cab, .1, 5.2, .005, -1.7);
    // 충전 구역 바닥 표시 (바랜 황토 줄)
    const fl = grid(30, 1, 24); for (let x = 0; x < 30; x++) for (let z = 0; z < 24; z++) if ((x < 1 || x > 28 || z < 1 || z > 22) && h3(x, z, 4) > .12) fl.set(x, 0, z, 0x9a8240); add(fl, .1, 4.45, .004, -2.05);
  }

  // 메타 상태(본 적, 해금, 전리품)와 볼트 모델 반영
  setState(meta, botModel, unlockedBosses) {
    this.meta = meta;
    if (this.botKey !== botModel) { this.botKey = botModel; this.bot = new Actor({ r: this.r, time: 0 }, botModel, { hp: 1, team: 'hero' }); }
    this.known = new Set([...(meta.seen || []), ...Object.keys(meta.stats || {}).filter(k => k.startsWith('boss_')).map(k => k.slice(5))]);
    this.bossOk = new Set(unlockedBosses);
  }

  // 버튼을 붙일 월드 좌표 (전리품 선반 위 / 주인공 머리 위 / 현상수배 판 위 / 볼트 머리 위)
  anchors() {
    return {
      hero: [HERO[0] + 1.25, 1.05, HERO[1] + .5],
      bot: [BOT[0] + .1, 2.45, BOT[1]],
      wanted: [BOARD.x1 + .05, BOARD.y1 + .38, ROOM.back + .1],
      trophy: [SHELF_X + 1.05, 3.45, SHELF_Z],
    };
  }

  // 월드 → 화면(px)
  project(p, W, H) {
    const v = this.vp;
    const cx = v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12], cy = v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13], cw = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15];
    return [(cx / cw * 0.5 + 0.5) * W, (1 - (cy / cw * 0.5 + 0.5)) * H];
  }

  emit(x, y, z, vx, vy, vz, life, c, size) { if (this.parts.length < 400) this.parts.push([x, y, z, vx, vy, vz, life, (c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255, size]); }

  update(dt) {
    this.t += dt;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p[6] -= dt; if (p[6] <= 0) { this.parts.splice(i, 1); continue; }
      p[4] -= 9 * dt; p[0] += p[3] * dt; p[1] += p[4] * dt; p[2] += p[5] * dt;
      if (p[1] < 0.02) { p[1] = 0.02; p[3] *= .5; p[5] *= .5; p[4] = 0; }
    }
    // 용접 불꽃 (작업대 정비 팔 끝 → 볼트 어깨)
    if (Math.random() < dt * 14) for (let k = 0; k < 3; k++) this.emit(BOT[0] + .3, 1.6, BOT[1] - .15, (Math.random() - .5) * 2.5, Math.random() * 2.2, (Math.random() - .3) * 1.5, .35 + Math.random() * .3, Math.random() < .5 ? 0xfff3a0 : 0xffb03a, .04);
  }

  // 역기 들기: 한 번에 2.6초 (가슴 → 머리 위 → 잠깐 버팀 → 내림)
  heroPose() {
    const P = this.hero.parts, cyc = (this.t % 2.6) / 2.6;
    let u;
    if (cyc < 0.12) u = 0;                                   // 무릎 굽혀 준비
    else if (cyc < 0.34) u = (cyc - 0.12) / 0.22;            // 밀어올림
    else if (cyc < 0.55) u = 1;                              // 버팀
    else if (cyc < 0.85) u = 1 - (cyc - 0.55) / 0.3;         // 내림
    else u = 0;
    const e = u * u * (3 - 2 * u);
    const dip = cyc < 0.12 ? Math.sin(cyc / 0.12 * Math.PI) : 0;
    P.armF.rz = P.armB.rz = 0.3 + e * 2.75;
    P.handF.rz = P.handB.rz = 2.3 * (1 - e) + 0.05;
    P.legF.rz = P.legB.rz = 0.1 + dip * 0.45; P.shinF.rz = P.shinB.rz = -dip * 0.8;
    P.torso.rz = -0.06 * e; P.head.rz = 0.12 * e - 0.05;
    // 다 들어올린 순간 땀
    if (cyc > 0.34 && cyc < 0.36 && !this.sweated) {
      this.sweated = true;
      for (let k = 0; k < 6; k++) this.emit(HERO[0] + (Math.random() - .5) * .3, 1.95, HERO[1] + .05, (Math.random() - .5) * 2, 1.5 + Math.random() * 1.5, (Math.random() - .5) * 1.5, .9, 0xbfe6ff, .05);
      this.repPulse = 1;
    }
    if (cyc > 0.5) this.sweated = false;
  }

  botPose() {
    const P = this.bot.parts, s = Math.sin(this.t * 1.6);
    P.armF.rz = 0.05 + s * 0.02; P.armB.rz = 0.0 - s * 0.02; P.handF.rz = P.handB.rz = 0.25;
    P.torso.rz = -0.12; P.head.rz = -0.32 + s * 0.03;
    P.legF.rz = P.legB.rz = 0; P.shinF.rz = P.shinB.rz = 0;
  }

  drawActor(a, x, z, yaw, scale = 1, tint = null, y = 0) {
    mat4.identity(M); mat4.translate(M, x, y, z); mat4.rotateY(M, yaw); mat4.scale(M, scale, scale, scale);
    for (const k of PART_ORDER) { a.partMatrix(k, M, PM); this.r.drawMesh(a.model.parts[k].mesh, PM, tint); }
    return M;
  }

  put(mesh, x, y, z, yaw = 0, s = 1, tint = null) {
    mat4.identity(M); mat4.translate(M, x, y, z); if (yaw) mat4.rotateY(M, yaw); if (s !== 1) mat4.scale(M, s, s, s);
    this.r.drawMesh(mesh, M, tint);
  }

  render(aspect) {
    const r = this.r, m = this.m;
    mat4.perspective(this.proj, 38 * Math.PI / 180, aspect, 0.5, 80);
    mat4.lookAt(this.view, this.eye, this.look, [0, 1, 0]);
    mat4.multiply(this.vp, this.proj, this.view);
    r.begin(this.vp, this.eye, { sky: [0.07, 0.06, 0.06], fog: [0.6, 0.55, 0.52], fogNear: 18, fogFar: 46, light: HIDEOUT_LIGHT, lights: this.lights, near: 0.5, far: 80, focus: [0, 0, -1], shadowK: 0.55 });
    mat4.identity(M); r.drawMesh(m.static, M);
    // 바깥: 녹슨 폐차·바리케이드
    this.put(getModel(r, 'car2').mesh, this.outsideCar[0], 0, this.outsideCar[1], 0.35);
    this.put(getModel(r, 'barrier').mesh, this.outsideBarrier[0], 0, this.outsideBarrier[1], 1.4);
    // 간판: 셔터 위 페인트 간판, 코르크판 위 '현상수배'
    this.put(m.sign, (DOOR.x0 + DOOR.x1) / 2 - 1.8, 3.5, ROOM.back + .03);
    this.put(m.signP, (BOARD.x0 + BOARD.x1) / 2 - .95, BOARD.y1 + .08, ROOM.back + .03);
    // 전등 갓 (불빛이 깜빡이지 않게 고정)
    for (const lx of LAMP_X) { if (!m.lamp) m.lamp = getLamp(r); this.put(m.lamp, lx, LAMP_Y, LAMP_Z); }
    // 샌드백 (흔들림)
    mat4.identity(M); mat4.translate(M, -0.2, 3.15, -1.9); mat4.rotateZ(M, Math.sin(this.t * 1.3) * 0.06); mat4.rotateX(M, Math.sin(this.t * .9) * 0.03); r.drawMesh(m.bag, M);
    // 골든 드래곤(뱀돌이) + 역기
    this.heroPose();
    const yaw = -1.05;
    const root = this.drawActor(this.hero, HERO[0], HERO[1], yaw);
    const hm = this.hero.model;
    this.hero.partMatrix('handF', root, PM); mat4.point(TMP, PM, 0, -hm.handLen, 0);
    this.hero.partMatrix('handB', root, PM); mat4.point(TMP2, PM, 0, -hm.handLen, 0);
    mat4.identity(M); mat4.translate(M, (TMP[0] + TMP2[0]) / 2, (TMP[1] + TMP2[1]) / 2, (TMP[2] + TMP2[2]) / 2); mat4.rotateY(M, yaw);
    r.drawMesh(m.barbell, M);
    for (const dz of [-0.62, 0.62]) { mat4.copy(PM, M); mat4.translate(PM, 0, 0, dz); r.drawMesh(m.plate, PM); }
    // 볼트 충전 + 정비 팔 + 충전 표시
    this.botPose();
    if (this.bot) this.drawActor(this.bot, BOT[0], BOT[1], -1.75, 1, null, 0.2);
    mat4.identity(M); mat4.translate(M, 6.3, 1.0, -2.75); mat4.rotateY(M, -0.35); mat4.rotateX(M, -0.55 + Math.sin(this.t * 7) * .06); r.drawMesh(m.arm, M);
    const charge = 0.5 + 0.5 * Math.sin(this.t * 0.8);
    for (let i = 0; i < 6; i++) if (i / 6 < charge) this.put(m.bar, 6.82 + i * 0.06, 0.92, -1.34);
    // 현상수배 포스터 (5×2, 모르는 적은 검은 실루엣, 보스는 붉은 테두리)
    POSTERS.forEach((k, i) => {
      const col = i % 5, row = Math.floor(i / 5);
      const x = BOARD.x0 + .55 + col * .73, y = row ? BOARD.y0 + .12 : BOARD.y0 + 1.18, z = ROOM.back + .11;
      const boss = !!ENEMIES[k].boss;
      this.put(boss ? m.posterBoss : m.poster, x, y, z, 0, POSTER_S);
      const known = this.known?.has(k) && (!boss || this.bossOk?.has(k) || this.known.has(k));
      const head = getModel(r, ENEMIES[k].model).parts.head;
      mat4.identity(M); mat4.translate(M, x, y + 0.2, z + 0.08); mat4.rotateY(M, -Math.PI / 2 + 0.25); const s = boss ? 0.42 : 0.46; mat4.scale(M, s, s, s);
      r.drawMesh(head.mesh, M, known ? null : DARK);
    });
    // 전리품 (녹슨 선반 세 칸)
    const tr = this.meta?.trophies || {}, eq = this.meta?.equip || [];
    TROPHIES.forEach((t, i) => {
      const shelfY = SHELF_Y[Math.floor(i / 4)], x = SHELF_X + (i % 4) * SHELF_DX, z = SHELF_Z;
      const got = tr[t.id];
      this.put(m.stand, x, shelfY, z);
      const tint = got ? (eq.includes(t.id) && Math.floor(this.t * 3) % 2 ? GLOW : null) : DARK;
      let mesh = m[t.model];
      let s = 1, yaw = 0.3;
      if (!mesh) {
        if (t.model === 'hardhat') { mesh = getModel(r, 'boss').parts.head.mesh; s = 0.8; yaw = -1.2; }
        else { mesh = getModel(r, t.model).mesh; s = t.model === 'manhole' ? 0.8 : 0.55; yaw = 0; }
      }
      mat4.identity(M); mat4.translate(M, x, shelfY + 0.03, z); mat4.rotateY(M, yaw + Math.sin(this.t + i) * 0.15);
      if (t.model.startsWith('w_')) { mat4.translate(M, 0, 0.12, 0); mat4.rotateZ(M, 0.9); mat4.translate(M, -0.25, 0, 0); }
      mat4.scale(M, s, s, s);
      r.drawMesh(mesh, M, tint);
    });
    // 파티클
    const n = Math.min(this.parts.length, 400);
    for (let i = 0; i < n; i++) { const p = this.parts[i], o = i * 7; this.pbuf[o] = p[0]; this.pbuf[o + 1] = p[1]; this.pbuf[o + 2] = p[2]; this.pbuf[o + 3] = p[10] * Math.min(1, p[6] * 3); this.pbuf[o + 4] = p[7]; this.pbuf[o + 5] = p[8]; this.pbuf[o + 6] = p[9]; }
    r.drawInstances(this.pbuf, n);
  }
}

// 산업용 돔 전등 (어두운 쇠 갓 + 따뜻한 전구)
function getLamp(r) {
  const g = new VoxGrid(11, 6, 11), b = new MeshBuilder();
  for (let y = 0; y < 6; y++) for (let x = 0; x < 11; x++) for (let z = 0; z < 11; z++) {
    const d = Math.hypot(x - 5, z - 5), rad = y < 2 ? 5.3 : 5.3 - (y - 1) * 1.1;
    if (d > rad) continue;
    if (y === 0) g.set(x, y, z, d > 4.3 ? 0x2e2c28 : d < 2.2 ? 0xffe6a8 : -1);
    else if (d > rad - 1.3 || y === 5) g.set(x, y, z, y === 1 ? 0x3e3a34 : 0x4a4640);
  }
  g.set(5, 1, 5, 0xffe6a8); g.set(5, 0, 5, 0xfff0c0);
  emitGrid(b, g, 0.08, -5.5 * 0.08, 0, -5.5 * 0.08, { jitter: .05, cull: false });
  return b.build(r);
}
