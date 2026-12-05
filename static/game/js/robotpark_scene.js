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

// ================================================================ [rpdress] 놀이공원 + 공장 꾸미기 공용 (2026-12-04 사용자 "사실상 공장같지도 않고, 놀이 공원 같지도 않다는거야")
// 픽셀 글자 5×7 (간판용 — 실제 브랜드 아님: FUN PARK · ROBOTS · RIDES · PRIZES)
const FONT = {
  A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', D: '11110100011000110001100011000111110',
  E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', I: '11111001000010000100001000010011111',
  G: '01110100011000010111100011000101111', K: '10001100101010011000101001001010001', N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110',
  P: '11110100011000111110100001000010000', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110',
  T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110', Z: '11111000010001000100010001000011111',
};
// 글자를 그리드 x-y 면(깊이 z칸)에 칠함 — (x0, y0) = 첫 글자 왼쪽 아래. col(x, y, z)가 -1이면 그 칸은 비움(벗겨짐)
function drawText(g, str, x0, y0, z, col) {
  let x = x0;
  for (const ch of str) {
    const gl = FONT[ch];
    if (gl) for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (gl[r * 5 + q] === '1') { const xx = x + q, yy = y0 + 6 - r, v = typeof col === 'function' ? col(xx, yy, z) : col; if (v !== -1) g.set(xx, yy, z, v); }
    x += 6;
  }
}
// 전구 테두리 간판 (가운데 x, 아래 y, 앞면 z): 바랜 판 + 글자 + 테두리 전구(빛남)
function marquee(c, x, y, z, word, s = .1, bg = C.cream[0], fg = C.red[0]) {
  const W = (word.length * 6 - 1 + 6) * s, H = 13 * s, x0 = x - W / 2;
  V(c.near, s, x0, y, z - .2, W, H, .2, g => {
    box(g, 0, 0, 0, g.w - 1, g.h - 1, 0, (xx, yy, zz) => (xx === 0 || yy === 0 || xx === g.w - 1 || yy === g.h - 1 ? C.rust[0] : paint(bg, xx, yy, zz + 3, .14)));
    drawText(g, word, 3, 3, 1, (xx, yy) => (h3(xx, yy, 4) < .08 ? -1 : paint(fg, xx, yy, 1, .1)));
  });
  V(c.glow, s, x0, y, z, W, H, s, g => {
    for (let i = 2; i < g.w - 1; i += 5) { g.set(i, 0, 0, C.bulb); if (h3(i, 2, x) > .15) g.set(i, g.h - 1, 0, i % 15 === 7 ? C.beacon : C.bulb); }
    for (let j = 4; j < g.h - 1; j += 4) { g.set(0, j, 0, C.bulb); g.set(g.w - 1, j, 0, C.bulb); }
  });
}
// 빛 웅덩이 자리 (따뜻한 전구 불빛 — game.collectLights가 가까운 것부터 씀)
const lamp = (c, x, z, y = R.lampY) => c.lamps.push({ x, y, z });

// ---- 뒤 배경 띠 (z -13 ~ -20): 화면 위쪽 띠(지금은 빈 흙바닥이 보였음)를 채움 → c.back (따로 청크, 가벼운 화면에서도 그림)
// 공장 창고 줄: 골함석 벽(바랜 빨강·크림 띠, 녹), 톱니 지붕, 창문 몇 개는 안에서 불빛(빛남), 큰 문 안 어둠 — skip(x0, x1)이면 건너뜀
function sheds(c, a, b, skip, z0 = -20) {
  const D = R.dress.shed;
  for (let x = a; x < b;) {
    const w = D.w[0] + Math.floor(h3(x, 1, 41) * (D.w[1] - D.w[0])), H = D.h[0] + h3(x, 3, 41) * (D.h[1] - D.h[0]), z = z0 + h3(x, 2, 41) * 1.5;
    if (!skip(x, x + w)) {
      const s = D.s, top = Math.round(H / s), band = h3(x, 5, 41) < .5;
      V(c.back, s, x, 0, z, w, H + 1.0, .75, g => {   // 성능: 얕게 (앞면·지붕만 보임)
        const Dz = g.d - 1;
        box(g, 0, 0, 0, g.w - 1, top, Dz, (xx, yy, zz) => {
          if (band && yy >= top - 3 && yy <= top - 2) return stripeRC(xx >> 1, xx, yy, zz);   // 바랜 놀이공원 띠
          if (h3(xx >> 1, yy >> 1, x) < .14) return pk(C.rust, xx, yy, zz);
          return xx % 2 ? shadeC(pk(C.steel, xx, yy, zz), .86) : pk(C.steel, xx, yy, zz);   // 골함석 (세로 골)
        });
        for (let xx = 0; xx < g.w; xx++) { const t = xx % 8; box(g, xx, top + 1, 0, xx, top + 1 + Math.round(t * .45), Dz - 1, t === 7 ? C.dark : (h3(xx, 3, x) < .3 ? C.rust[3] : C.rust[1])); }   // 톱니 지붕
        for (let xx = 2; xx < g.w - 2; xx += 4) box(g, xx, top - 7, Dz, xx + 1, top - 5, Dz, C.dark);   // 창문
        const dx = 2 + Math.floor(h3(x, 6, 41) * Math.max(1, g.w - 10)); box(g, dx, 0, Dz, dx + 5, 8, Dz, 0x241f1c);   // 큰 문 (안쪽 어둠)
        box(g, dx - 1, 9, Dz, dx + 6, 9, Dz, (xx) => hazC(xx));
      });
      V(c.glow, D.s, x, 0, z + .75, w, H, D.s, g => { for (let xx = 2; xx < g.w - 2; xx += 4) if (h3(xx, 7, x) < D.lit) box(g, xx, top - 7, 0, xx + 1, top - 5, 0, D.window); });   // 불 켜진 창
    }
    x += w;   // 틈 없이 (뒤 바닥은 만들지 않으므로)
  }
}
// 뒤를 가로지르는 롤러코스터 (z 고정, 언덕 높이 yAt — 녹슨 격자 받침 + 바랜 빨강·크림 레일 등뼈) + loops: 세로 고리 x 자리
const coasterY = x => 2.9 + Math.sin(x * .21) * 1.0 + Math.sin(x * .083 + 1.3) * .55;
function coasterBack(c, a, b, z, loops = []) {   // 성능: 뒤 띠는 넓게 보여 자주 그려지므로 복셀 .2 · 앞쪽 기둥만 · 버팀 하나
  const s = .2, H = 4.8;
  for (let x0 = a; x0 < b - .01; x0 += 8) {
    const w = Math.min(8, b - x0);
    V(c.back, s, x0, 0, z, w, H, .6, g => {
      for (let i = 0; i < g.w; i++) {
        const x = x0 + i * s, y = Math.round(coasterY(x) / s);
        g.set(i, y, 0, C.rust[2]); g.set(i, y, 2, C.rust[2]);                                   // 레일 두 줄
        box(g, i, y - 1, 1, i, y, 1, paint(Math.floor(x * 1.5) % 2 ? C.red[0] : C.cream[1], i, y, 1, .2));   // 등뼈 (바랜 빨강·크림)
        if (i % 3 === 0) box(g, i, y - 1, 0, i, y - 1, 2, C.rust[3]);                              // 침목
      }
      for (let px = Math.ceil(x0 / 2) * 2; px < x0 + w; px += 2) {                                // 받침 기둥 + 버팀
        const i = Math.round((px - x0) / s), y = Math.round(coasterY(px) / s) - 2, j = Math.min(g.w - 1, i + 10);
        box(g, i, 0, 0, i, y, 0, rustC);
        if (y > 6) line(g, i, 1, 0, j, Math.min(y, Math.round(coasterY(x0 + j * s) / s) - 2), 0, C.rust[1]);
      }
    });
  }
  for (const lx of loops) V(c.back, s, lx - 2.2, 0, z - .1, 4.4, H, .8, g => {   // 세로 고리 (코스터 상징)
    const cx = g.w / 2, cy = 13, Rr = 10;
    for (let t = 0; t < 360; t += 2) { const an = t * Math.PI / 180, k = Math.round(t / 360 * 1.4), i = Math.round(cx + Math.cos(an) * Rr), y = Math.round(cy + Math.sin(an) * Rr), i2 = Math.round(cx + Math.cos(an) * (Rr - 1)), y2 = Math.round(cy + Math.sin(an) * (Rr - 1)); g.set(i, y, k, C.rust[2]); g.set(i2, y2, k + 1, paint(Math.floor(t / 20) % 2 ? C.red[0] : C.cream[1], i2, y2, 1, .2)); g.set(i, y, k + 2, C.rust[2]); }
    for (const sx of [-6, 6]) line(g, Math.round(cx + sx * 1.2), 0, 1, Math.round(cx + sx * .4), cy - 7, 1, C.rust[0], 0);
  });
}
// 돌아가는 부품 컨베이어 틀 (a~b, z, 높이 y): 다리·옆 난간·경고 줄·고무 벨트 — 위를 흐르는 부품은 ParkScene (c.belts)
function partsBelt(c, a, b, z, y, kinds, v = R.dress.beltV) {
  for (let x = a; x < b - .01; x += 6) {
    const w = Math.min(6, b - x);
    V(c.near, .1, x, 0, z - .45, w, y + .1, .9, g => {
      const top = Math.round(y / .1);
      box(g, 0, top - 1, 1, g.w - 1, top, 7, (xx) => (xx % 3 ? 0x2a2624 : 0x34302c));       // 벨트
      box(g, 0, top - 2, 0, g.w - 1, top - 1, 0, (xx) => hazC(xx >> 1)); box(g, 0, top - 2, 8, g.w - 1, top - 1, 8, (xx) => hazC(xx >> 1));   // 옆 난간 (경고 줄)
      for (let p = 1; p < g.w; p += 15) for (const k of [1, 7]) box(g, p, 0, k, p + 1, top - 3, k, C.steel[1]);   // 다리
      for (let p = 4; p < g.w; p += 8) box(g, p, top - 4, 2, p, top - 3, 6, C.steel[0]);        // 롤러
    });
  }
  c.belts.push({ a, b, z, y: y + .05, v, kinds });
}
// 노란 산업용 로봇 팔 (dir +1이면 오른쪽으로 뻗음): 받침 → 위팔 → 팔꿈치 → 아래로 꺾인 아래팔 → 토치(용접 불꽃 자리)
function robotArm(c, x, z, dir = 1, weld = true) {
  const s = .1, bx = dir > 0 ? 3 : 13, ex = bx + dir * 5, ey = 23, tx = ex + dir * 5, ty = 13;
  V(c.near, s, x - .8, 0, z - .3, 1.7, 2.8, .6, g => {
    box(g, bx - 2, 0, 1, bx + 2, 2, 4, (xx, yy) => (yy === 2 ? hazC(xx) : C.steel[1]));   // 받침
    box(g, bx - 1, 3, 1, bx + 1, 5, 4, C.yellow[1]);
    line(g, bx, 5, 2, ex, ey, 2, C.yellow[0], 1);
    box(g, ex - 1, ey - 1, 1, ex + 1, ey + 1, 4, C.dark);                                  // 팔꿈치
    line(g, ex, ey, 2, tx, ty, 2, C.yellow[1], 1);
    box(g, tx - 1, ty - 4, 2, tx, ty - 1, 3, C.dark);                                      // 토치
    for (let yy = 6; yy < ey - 2; yy += 5) g.set(bx + Math.round((yy - 5) / (ey - 5) * (ex - bx)), yy, 4, C.dark);   // 호스
  });
  if (weld) c.welds.push({ x: x - .8 + (tx + .5) * s, y: (ty - 4) * s, z: z + .05 });
}
// 부품 통 (kind 'heads' 로봇 머리 · 'arms' 팔 · 'gears' 톱니): 녹슨 철 상자 위로 부품이 삐죽
function partsBin(c, x, z, kind = 'heads') {
  V(c.near, .1, x - .55, 0, z - .35, 1.1, 1.05, .7, g => {
    box(g, 0, 0, 0, 10, 5, 6, (xx, yy, zz) => (yy === 5 || xx === 0 || xx === 10 ? C.rust[0] : yy === 2 ? hazC(xx >> 1) : pk(C.steel, xx, yy, zz)));
    if (kind === 'heads') for (let i = 0; i < 3; i++) { const hx = 1 + i * 3, hy = 6 + (i % 2); box(g, hx, hy, 1 + (i % 2) * 2, hx + 2, hy + 2, 3 + (i % 2) * 2, (xx, yy, zz) => steelC(xx + i, yy, zz)); g.set(hx, hy + 1, 3 + (i % 2) * 2, C.eye); g.set(hx + 2, hy + 1, 3 + (i % 2) * 2, C.eye); }
    else if (kind === 'arms') for (let i = 0; i < 4; i++) line(g, 1 + i * 2, 6, 1 + (i % 3), 3 + i * 2, 9 + (i % 2), 4 + (i % 2), i % 2 ? C.yellow[1] : C.steel[2], 0);
    else for (let i = 0; i < 3; i++) cyl(g, 'z', 2 + i * 3, 7, 1.6, 2 + i, 3 + i, (xx, yy) => ((xx + yy) % 2 ? C.steel[0] : C.steel[2]));
  });
}
// 반쯤 조립된 로봇 (작업대 위): 다리·골반·텅 빈 가슴 틀·늘어진 전선, 머리는 옆에 놓임
function robotStand(c, x, z) {
  V(c.near, .1, x - .8, 0, z - .5, 1.6, 2.9, 1.0, g => {
    box(g, 0, 0, 0, 15, 2, 9, (xx, yy, zz) => (yy === 2 ? hazC((xx + zz) >> 1) : C.steel[1]));   // 작업대
    const pan = (xx, yy, zz) => ((xx + yy * 2) % 9 < 4 ? paint(C.red[0], xx, yy, zz, .2) : paint(C.cream[1], xx, yy, zz, .2));
    for (const lx of [4, 11]) { box(g, lx - 1, 3, 3, lx + 1, 4, 6, C.steel[0]); box(g, lx - 1, 5, 3, lx + 1, 11, 6, pan); }   // 다리
    box(g, 3, 12, 2, 12, 14, 7, C.steel[2]);                                              // 골반
    for (let yy = 15; yy < 24; yy++) { box(g, 3, yy, 2, 3, yy, 7, rustC); box(g, 12, yy, 2, 12, yy, 7, rustC); box(g, 3, yy, 2, 12, yy, 2, rustC); }   // 텅 빈 가슴 틀
    box(g, 3, 24, 2, 12, 25, 7, pan); box(g, 6, 16, 4, 9, 22, 5, (xx, yy) => (yy % 3 ? C.steel[0] : C.dark));   // 어깨 · 속 장치
    for (let k = 0; k < 4; k++) for (let yy = 13 + k; yy < 22; yy++) g.set(5 + k * 2, yy, 7, k % 2 ? C.red[1] : C.dark);   // 늘어진 전선
    box(g, 13, 3, 2, 15, 5, 5, steelC); g.set(14, 4, 6, C.eye);                              // 옆에 놓인 머리
  });
  V(c.glow, .1, x - .8 + 1.4, .4, z + .15, .1, .1, .1, g => g.set(0, 0, 0, C.eye));
}
// 힘 겨루기 망치 탑 (스트렝스 테스터): 받침 → 눈금 기둥(빨강·크림·노랑) → 꼭대기 종 + 기둥을 따라 전구(빛남) · 기댄 큰 망치
function highStriker(c, x, z) {
  V(c.near, .1, x - .5, 0, z - .3, 1.0, 5.2, .6, g => {
    box(g, 0, 0, 0, 9, 2, 5, (xx, yy, zz) => (yy === 2 ? stripeRC(xx >> 1, xx, yy, zz) : C.red[1]));
    box(g, 4, 3, 2, 5, 46, 3, (xx, yy) => paint([C.red[0], C.cream[0], C.yellow[1]][Math.floor(yy / 6) % 3], xx, yy, 2, .15));
    box(g, 3, 3, 1, 3, 46, 1, C.rust[1]); box(g, 6, 3, 1, 6, 46, 1, C.rust[1]);           // 레일
    box(g, 3, 47, 1, 6, 49, 4, C.yellow[0]); box(g, 4, 50, 2, 5, 51, 3, C.dark);           // 종
    box(g, 3, 9, 2, 6, 10, 4, C.steel[2]);                                                 // 추
    line(g, 8, 0, 4, 9, 9, 4, C.rust[0], 0); box(g, 8, 9, 3, 9, 11, 5, C.steel[0]);       // 기댄 망치
  });
  V(c.glow, .1, x - .25, .6, z + .05, .5, 4.4, .1, g => { for (let y = 0; y < g.h; y += 5) { g.set(0, y, 0, C.bulb); g.set(4, y + 2, 0, y % 15 === 0 ? C.beacon : C.bulb); } });
}
// 줄 서는 난간 (놀이기구 대기 줄: 앞뒤 두 줄 + 끝을 잇는 꺾임)
function queueRail(c, x, z, w) {
  railing(c, x, z, w); railing(c, x + .8, z - .9, w - .8);
  V(c.near, .1, x + w - .1, 0, z - .9, .1, .8, 1.0, g => { box(g, 0, 7, 0, 0, 7, 9, rustC); box(g, 0, 3, 0, 0, 3, 9, rustC); });
}
// 앞쪽 가장자리 소품 (낮게 — 캐릭터 발을 가리지 않게 0.9 m 이하)
function tireStack(c, x, z) {
  V(c.near, .1, x - .35, 0, z - .35, .7, .8, .7, g => { for (let t = 0; t < 3; t++) { const ox = 3.5 + (t === 1 ? .5 : 0); cyl(g, 'y', ox, 3.5, 3.3, t * 2 + (t ? 1 : 0), t * 2 + 1 + (t ? 1 : 0), (xx, yy, zz) => (Math.hypot(xx - ox, zz - 3.5) < 1.6 && yy === 7 ? 0x141210 : (xx + zz) % 3 ? 0x24211f : 0x302c29)); } });   // 가운데 구멍은 맨 위만 어둡게 (면 수 줄이기)
}
function cableSpool(c, x, z) {
  V(c.near, .1, x - .45, 0, z - .3, .9, .9, .6, g => { cyl(g, 'z', 4.5, 4.5, 4.4, 0, 0, C.brick[0]); cyl(g, 'z', 4.5, 4.5, 4.4, 5, 5, C.brick[0]); cyl(g, 'z', 4.5, 4.5, 3.2, 1, 4, (xx, yy) => (yy % 2 ? C.dark : C.red[1])); });
}
function stake(c, x, z) {   // 천막 말뚝 + 밧줄
  V(c.near, .1, x - .2, 0, z - .1, .8, .6, .2, g => { box(g, 0, 0, 1, 1, 4, 1, C.brick[1]); line(g, 1, 4, 1, 7, 0, 0, 0x8a7a5e, 0); });
}

// ================================================================ A 정문 광장
// [rpdress] 고정 카메라는 화면 위 끝이 길 뒤(z -6 ~ -10)에서 높이 약 5~5.7 m — 그보다 높은 건 잘림. 그래서 정문·마스코트·놀이기구를 모두 그 아래로 낮춤
// 녹슨 아치 정문 (기둥 4.4 m, 아치 꼭대기 약 4.7 m) + 'FUN PARK' 전구 간판 위에 대충 볼트로 박은 'ROBOTS' 철판 (놀이공원 → 로봇 공장)
function gateArch(c, x, z) {
  const s = .2;
  for (const px of [x - 5.2, x + 4.0]) V(c.near, s, px, 0, z, 1.2, 4.4, 1.2, g => {   // 기둥 (바랜 크림 벽돌 + 빨간 띠, 녹물)
    box(g, 0, 0, 0, 5, 21, 5, (xx, yy, zz) => (yy % 6 === 5 ? pk(C.red, xx, yy, zz) : (xx + zz + (yy >> 1)) % 7 === 0 ? shadeC(C.cream[0], .8) : paint(pk(C.cream, xx, yy, zz), xx, yy, zz + px, .12)));
    box(g, 0, 20, 0, 5, 21, 5, pk(C.brick, 1, 2, 3));
  });
  for (const px of [x - 4.6, x + 4.6]) beacon(c, px, 4.4, z + .6);
  // 아치 띠 (반원, 빨강·크림 줄무늬)
  V(c.near, s, x - 4.0, 2.4, z + .1, 8.0, 2.4, 1.0, g => {
    const cx = g.w / 2, R0 = 14.5, R1 = 19.5;
    for (let i = 0; i < g.w; i++) for (let y = 0; y < g.h; y++) { const d = Math.hypot(i + .5 - cx, y + 9); if (d < R0 || d > R1) continue; const k = Math.floor(Math.atan2(y + 9, i + .5 - cx) * 9); box(g, i, y, 0, i, y, 4, stripeRC(k, i, y, 0)); }
  });
  // 아치를 따라 전구 (빛남)
  for (let k = 0; k <= 14; k++) { const a = Math.PI * (.12 + .76 * k / 14), px = x + Math.cos(a) * 3.9, py = 2.4 - 1.8 + Math.sin(a) * 3.9; V(c.glow, .1, px - .05, py, z + 1.1, .1, .1, .1, g => g.set(0, 0, 0, k % 4 === 2 ? C.beacon : C.bulb)); }
  // 부서진 철문 두 짝 (안쪽으로 열림)
  for (const [gx, sgn] of [[x - 4.0, 1], [x + 4.0, -1]]) V(c.near, .1, Math.min(gx, gx + sgn * 2.6), 0, z - 1.4, 2.6, 3.0, 1.6, g => {
    for (let i = 0; i < 26; i++) { const xx = sgn > 0 ? i : 25 - i, zz = Math.round(i * .5); if (i % 3 === 0) box(g, xx, 0, zz, xx, 27 - (h3(i, 1, gx) < .3 ? 6 : 0), zz, rustC); g.set(xx, 25, zz, C.rust[2]); g.set(xx, 7, zz, C.rust[2]); }
  });
  marquee(c, x - .6, 3.35, z + 1.15, 'FUN PARK', .1, C.cream[2], C.red[0]);
  // 'ROBOTS' 철판: 녹슨 철판에 거칠게 칠한 글씨, 비뚤게 볼트로 박음 (간판 왼쪽 위를 덮음)
  V(c.near, .1, x - 4.3, 3.9, z + 1.35, 3.8, 1.1, .2, g => {
    for (let i = 0; i < g.w; i++) { const sk = Math.round(i * .08); box(g, i, sk, 0, i, Math.min(g.h - 1, sk + 8), 0, (xx, yy, zz) => (h3(xx, yy, 5) < .3 ? C.rust[3] : pk(C.steel, xx, yy, zz))); }
    drawText(g, 'ROBOTS', 2, 1, 1, (xx, yy) => (h3(xx, yy, 9) < .12 ? -1 : 0x8c2a20));
    for (const bx of [1, g.w - 2]) g.set(bx, 4, 1, C.dark);
  });
}
// 광대 로봇 마스코트 머리 (우리만의 원본: 원뿔 모자·빨간 둥근 코·찢어진 웃음·한쪽 눈은 붉은 로봇 눈) — (mx, my) = 머리 그리드 왼쪽 아래
function mascotHead(c, mx, my, z) {
  const ms = .12;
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
}
// [rpdress] 광대 로봇 마스코트 동상 (정문 옆, 화면 안에 다 들어오게 모자 꼭대기 약 5.5 m): 받침 → 줄무늬 몸통(리벳) → 머리 + 손 흔드는 팔
function mascotStatue(c, x, z) {
  V(c.near, .15, x - 1.35, 0, z - .6, 2.7, .6, 1.5, g => box(g, 0, 0, 0, g.w - 1, 3, g.d - 1, (xx, yy, zz) => (yy === 3 ? hazC((xx + zz) >> 1) : paint(C.brick[1], xx, yy, zz, .3))));   // 받침 (부품 상자를 쌓은 대)
  V(c.near, .12, x - 1.0, .6, z - .45, 2.0, 1.3, 1.2, g => {   // 몸통 (빨강·크림 줄무늬 철판 + 리벳 + 가슴 계기판)
    for (let y = 0; y < g.h; y++) { const ins = y < 3 ? 2 - y : 0; box(g, ins, y, 1, g.w - 1 - ins, y, g.d - 1, (xx, yy, zz) => (zz === g.d - 1 && xx % 4 === 1 && yy % 4 === 2 ? C.dark : stripeRC(xx >> 2, xx, yy, zz))); }
    box(g, 6, 4, g.d - 1, 10, 7, g.d - 1, C.steel[0]); box(g, 7, 5, g.d - 1, 9, 6, g.d - 1, C.dark);
  });
  V(c.glow, .12, x - .16, .6 + 5.5 * .12, z + .76, .12, .12, .12, g => g.set(0, 0, 0, C.beacon));   // 가슴 계기판 불빛
  mascotHead(c, x - 1.4, 1.75, z);
  V(c.near, .1, x + 1.0, 1.4, z - .2, 1.0, 2.6, .6, g => {   // 손 흔드는 팔 (어깨 → 위로)
    line(g, 0, 0, 3, 5, 14, 3, C.steel[1], 1);
    box(g, 3, 15, 1, 8, 21, 5, (xx, yy, zz) => paint(C.cream[2], xx, yy, zz, .25));   // 장갑 손
    for (let f = 0; f < 3; f++) box(g, 3 + f * 2, 22, 2, 3 + f * 2, 24, 4, C.cream[1]);
  });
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
    for (let k = 0; k < 3; k++) box(g, Math.round(cx) - 3 + k, 0, g.d - 1 - k, Math.round(cx) + 3 - k, 2 - k, g.d - 1 - k, C.cream[1]);   // 오르는 계단
  });
  // [rpdress] 가운데 기둥: 지붕(roofY)까지 — 거울판·전구 띠를 두른 기둥 통 (지붕은 화면 안으로 낮춤)
  V(c.near, .15, K.x - .6, 0, K.z - .6, 1.2, K.roofY, 1.2, g => { const n = Math.round(K.roofY / .15); cyl(g, 'y', 3.5, 3.5, 3.6, 0, n, (xx, yy, zz) => (yy % 6 === 0 ? C.yellow[0] : (Math.floor(Math.atan2(zz - 3.5, xx - 3.5) * 2) + (yy >> 2)) % 2 ? paint(C.cream[2], xx, yy, zz, .2) : rustC(xx, yy, zz))); });
  for (let y = .6; y < K.roofY - .2; y += .6) V(c.glow, .1, K.x - .05, y, K.z + .55, .1, .1, .1, g => g.set(0, 0, 0, C.bulb));
  lamp(c, K.x, -1.5, 3.6);
}
function floodTower(c, x, z) {
  const H = R.dress.floodH;   // [rpdress] 화면 위 끝 아래로 (예전 6.6 m — 등이 잘려 안 보였음)
  lattice(c.near, x, z, .6, H);
  V(c.near, .1, x - .7, H, z - .2, 1.4, .2, .4, g => box(g, 0, 0, 0, 13, 1, 3, rustC));
  for (const dx of [-.45, .45]) lampHead(c, x + dx, H + .2, z);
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
// [rpdress] 관람차 받침: 화면 안으로 당긴 바퀴(R.ferris)에 맞춘 A자 다리 앞뒤 (가벼운 화면에서도 보이게 near) + 승강장 + 옆 크레인 팔 (곤돌라에 로봇 부품을 싣는 공장 설비)
function ferrisLegs(c) {
  const F = R.ferris, s = .2, W = F.r * 1.7, n = Math.round(W / s), hy = Math.round(F.y / s);
  for (const [dz, col, front] of [[-.75, C.rust[0], false], [1.55, C.rust[1], true]]) if (!front || R.dress.ferrisFrontLegs) V(c.near, s, F.x - W / 2, 0, F.z + dz, W, F.y + .4, .2, g => {
    const cx = Math.round(n / 2);
    for (const sgn of [-1, 1]) line(g, cx + sgn * (cx - 1), 0, 0, cx, hy, 0, col, 0);   // 가는 A자 다리 (바퀴를 가리지 않게)
    if (!front) for (let y = 5; y < hy - 4; y += 8) { const half = (1 - y / hy) * (cx - 1); box(g, Math.round(cx - half), y, 0, Math.round(cx + half), y, 0, C.rust[1]); }
  });
  V(c.near, s, F.x - .3, F.y - .3, F.z - .7, .6, .6, 2.4, g => box(g, 0, 0, 0, 2, 2, 11, C.steel[0]));   // 축
  V(c.near, .1, F.x - 2.2, 0, F.z + .1, 4.4, .5, 1.6, g => { box(g, 0, 0, 0, g.w - 1, 3, g.d - 1, (xx, yy, zz) => (yy === 3 ? hazC((xx + zz) >> 1) : paint(C.cream[1], xx, yy, zz, .3))); for (let k = 0; k < 3; k++) box(g, 18, 0, g.d - 1 - k, 25, 2 - k, g.d - 1 - k, C.steel[1]); });   // 승강장
  // 크레인 팔: 관람차 옆, 부품을 매단 집게 (정적) — 화면 위 끝 아래로
  V(c.near, .2, F.x - F.r - 3.2, 0, F.z + 2.2, 3.4, 4.8, .4, g => { box(g, 1, 0, 0, 2, 22, 1, C.yellow[1]); line(g, 1, 22, 1, 16, 22, 1, C.yellow[0], 0); line(g, 2, 18, 1, 9, 22, 1, C.yellow[1], 0); for (let y = 11; y < 22; y++) g.set(14, y, 1, C.dark); box(g, 12, 7, 0, 16, 10, 1, steelC); for (const d of [-1, 1]) line(g, 14 + d * 2, 7, 1, 14 + d * 3, 3, 1, C.steel[0]); });
  lamp(c, F.x, -2, 3.6);
}
function pressTower(c, x, z) {   // [rpdress] 복셀 .16으로 낮춤 (높이 약 5.3 m — 예전 6.6 m는 꼭대기가 잘림)
  const s = .16;
  V(c.near, s, x, 0, z, 22 * s, 33 * s, 12 * s, g => {
    for (const p of [0, 18]) box(g, p, 0, 2, p + 3, 31, 9, (xx, yy, zz) => paint(C.red[1], xx, yy, zz, .35));
    box(g, 0, 26, 1, 21, 32, 10, (xx, yy, zz) => paint(C.brick[0], xx, yy, zz, .4));
    box(g, 4, 15, 2, 17, 19, 9, (xx) => hazC(xx >> 1));
    box(g, 8, 20, 4, 13, 25, 7, C.steel[2]);
    box(g, 2, 0, 0, 19, 3, 11, steelC);
    for (let y = 0; y < 30; y += 2) g.set(22, y, 5, C.dark);
  });
  beacon(c, x + .5, 33 * s, z + 1); beacon(c, x + 3.0, 33 * s, z + 1);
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
  for (const px of [a + 2.2, b - 2.6]) { lattice(c.near, px, -7, 1.2, 4.6, .1); V(c.near, .1, px - .9, 4.6, -7.8, 1.8, .2, 1.6, g => box(g, 0, 0, 0, 17, 1, 15, C.rust[1])); lampHead(c, px, 4.8, -6.8); c.lamps.push({ x: px + 1.5, y: 4.4, z: -2 }); }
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
  bunting(c, a + 4, cx - 2, 4.9, -8.4); bunting(c, cx + 2, b - 4, 4.9, -8.4);   // [rpdress] 화면 안 높이로 (예전 6.4 m는 잘림)
  bulbs(c, a + 3, cx - 1.5, 4.4, -6.9, .7); bulbs(c, cx + 1.5, b - 3, 4.4, -6.9, .7);
  { const Rg = R.dress.ring, n = Math.ceil((Rg.r + .3) * 2 / .2);   // 바닥에 칠한 서커스 링 테두리 (바랜 빨강·크림 칸, 납작 — 가벼운 화면에서도 보이게 near)
    V(c.near, .2, Rg.x - n * .1, -.08, Rg.z - n * .1, n * .2, .1, n * .2, g => { for (let i = 0; i < g.w; i++) for (let k = 0; k < g.d; k++) { const d = Math.hypot(i + .5 - n / 2, k + .5 - n / 2) * .2; if (Math.abs(d - Rg.r) < Rg.w / 2 && h3(i, k, 3) > .08) g.set(i, 0, k, paint(Math.floor((Math.atan2(k - n / 2, i - n / 2) + 4) * 5) % 2 ? C.red[0] : C.cream[1], i, 0, k, .1)); } }, { bottom: false }); }
  for (const px of [cx - 4.5, cx + 4.5]) lamp(c, px, -1.5, 3.8);
  partsBin(c, a + 9, -6.0, 'heads'); partsBin(c, a + 10.3, -6.3, 'arms'); partsBin(c, b - 10, -6.1, 'gears');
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

// ================================================================ 바닥 무늬 (envGround — 고품질에서만): 균열·잡초·배수구 + [rpdress] 놀이공원 바닥 페인트·기름 얼룩·박힌 레일·바닥 전선·흩어진 볼트
const flat = (c, x, z, w, d, fill, s = .1) => V(c.ground, s, x, -.09, z, w, .1, d, fill, { bottom: false });
// 정문 광장 바닥의 커다란 바랜 피에로 얼굴 그림 (손님 환영 그림이 오래돼 벗겨짐). 카메라에서 바로 보이게 얼굴 위쪽 = 뒤(z 작은 쪽)
function clownMural(c) {
  const M = R.dress.ground.clown, s = .1, W = Math.round(M.w / s), D = Math.round(M.d / s), cx = W / 2, cz = D * .58;
  V(c.ground, s, M.x - M.w / 2, -.085, M.z - M.d / 2, M.w, .1, M.d, g => {
    const put = (i, k, col) => { if (i < 0 || k < 0 || i >= W || k >= D) return; const n = h3(i >> 1, k >> 1, 77) * .7 + h3(i, k, 78) * .3; if (n > M.fade + (k < 6 || k > D - 6 ? .25 : 0)) g.set(i, 0, k, col); };
    for (let i = 0; i < W; i++) for (let k = 0; k < D; k++) {
      const x = (i - cx) / (W * .34), z = (k - cz) / (D * .38), r = Math.hypot(x, z * 1.05);
      // 고깔모자 (뒤쪽 위): 세모 + 줄무늬 + 끝 방울
      const hz = (k - 2) / (cz - D * .36 - 2);
      if (hz >= 0 && hz <= 1 && Math.abs(i - cx) < hz * W * .17) { put(i, k, M.hat[((k >> 3) + (i - cx > 0 ? 1 : 0)) & 1]); continue; }
      if (Math.hypot(i - cx, k - 4) < 4) { put(i, k, M.face); continue; }
      // 머리털 뭉치 (양옆 구불구불)
      const hx = Math.abs(x) - 1.05 - .18 * Math.sin(z * 9);
      if (hx > 0 && hx < .42 && Math.abs(z) < .75) { put(i, k, M.hair); continue; }
      if (r > 1) continue;
      let col = M.face;
      const ex = Math.abs(x) - .38, ez = z + .28;   // 눈: 세로 마름모 + 어두운 X
      if (Math.abs(ex) * 1.3 + Math.abs(ez) * .7 < .2) col = M.eyeB;
      if ((Math.abs(Math.abs(ex) - Math.abs(ez * .7)) < .035) && Math.abs(ex) < .13) col = M.eye;
      if (Math.hypot(Math.abs(x) - .62, z - .12) < .13) col = M.red;   // 볼
      if (Math.hypot(x, z - .05) < .17) col = M.red;   // 코
      const mz = .38 - x * x * .55, mw = .16 + (1 - Math.abs(x) / .7) * .06;   // 입: 크게 웃는 호 + 이빨
      if (Math.abs(x) < .72 && z > mz - mw && z < mz + mw) col = Math.abs(z - mz) < mw * .45 && Math.abs(x) < .6 ? (Math.floor((x + 1) * 9) % 2 ? M.face : 0x6a5a48) : M.red;
      if (r > .96) col = shadeC(M.face, .8);   // 테두리
      put(i, k, col);
    }
    // 아래 'WELCOME' 띠 글자 대신 바랜 점선 테두리 (글자는 넣지 않음)
    for (let i = 4; i < W - 4; i += 3) { put(i, D - 3, M.text); put(i + 1, D - 3, M.text); }
  });
}
function groundDecor(c, L, belt) {
  const G = R.dress.ground, inRail = x => x > 93 && x < 101, inBelt = x => belt && x > belt.a - 1 && x < belt.b + 1;
  for (let x = -6; x < L + 6; x += 1.7 + h3(x * 3, 1, 9) * 2.5) {   // 균열 (구불구불한 어두운 선)
    const z = -4 + h3(x, 2, 9) * 9.5, len = 1 + h3(x, 3, 9) * 2.2;
    if (inBelt(x)) continue;
    flat(c, x, z, len, .6, g => { let k = 3; for (let i = 0; i < g.w; i++) { k = Math.max(0, Math.min(5, k + (h3(i, 4, x) < .3 ? -1 : h3(i, 5, x) < .3 ? 1 : 0))); g.set(i, 0, k, C.crack); } });
  }
  for (let x = -6; x < L + 6; x += 3 + h3(x, 7, 7) * 5) {   // 마른 잡초 (뒤 가장자리·앞 가장자리)
    const z = h3(x, 8, 8) < .5 ? -4.1 + h3(x, 9, 9) * .5 : 5 + h3(x, 9, 1) * 2;
    V(c.ground, .06, x, 0, z, .36, .36, .24, g => { for (let i = 0; i < 6; i++) { const hh = 2 + Math.floor(h3(i, x, 3) * 4); for (let y = 0; y < hh; y++) g.set(i, y, (i * 2 + y) % 4, pk(C.weed, i, y, x)); } });
  }
  for (let x = 12; x < L; x += 19) flat(c, x, 5.2, 1.0, .5, g => box(g, 0, 0, 0, 9, 0, 4, (xx, yy, zz) => (xx % 2 && zz > 0 && zz < 4 ? 0x141210 : C.steel[1])));   // 배수구
  // 기름 얼룩 (공장 구간일수록 많이): 불규칙한 검은 웅덩이
  for (let x = -4; x < L + 4; x += G.oilGap[0] + h3(x, 11, 3) * (G.oilGap[1] - G.oilGap[0]) * (x < 42 ? 1.6 : 1)) {
    if (inBelt(x) || inRail(x)) continue;
    const z = -3.8 + h3(x, 12, 3) * 8.4, rr = .3 + h3(x, 13, 3) * .45, n = Math.ceil(rr * 2 / .1) + 2;
    flat(c, x - rr, z - rr, n * .1, n * .1, g => { for (let i = 0; i < g.w; i++) for (let k = 0; k < g.d; k++) { const d = Math.hypot(i - g.w / 2, (k - g.d / 2) * 1.3) / (g.w / 2) + (h3(i >> 1, k >> 1, x) - .5) * .5; if (d < 1) g.set(i, 0, k, d < .55 ? G.oil[0] : G.oil[1]); } });
  }
  // 흩어진 볼트·너트·작은 부품
  for (let x = -2; x < L; x += .9 + h3(x, 21, 3) * 2.2) { if (inBelt(x) || inRail(x)) continue; const z = -4 + h3(x, 22, 3) * 9; V(c.ground, .05, x, 0, z, .15, .05, .15, g => { g.set(0, 0, 0, C.steel[2]); if (h3(x, 23, 3) < .5) g.set(2, 0, 1, h3(x, 24, 3) < .3 ? C.yellow[1] : C.steel[0]); }); }
  // 정문 광장: 바랜 대기 줄 페인트(노란 지그재그 칸)와 별
  for (let x = 2; x < 40; x += 2.4) { if (x > 8 && x < 11) continue; flat(c, x, 3.6, 2.0, .9, g => { for (let i = 0; i < g.w; i++) { const k = Math.round(Math.abs((i % 10) - 5) * 1.6); if (h3(i, k, x) > .25) g.set(i, 0, k, G.paintY); } }); }
  for (const [x, z] of G.stars) if (Math.abs(x - G.clown.x) > G.clown.w / 2 + .6) flat(c, x - .6, z - .6, 1.2, 1.2, g => { for (let i = 0; i < 12; i++) for (let k = 0; k < 12; k++) { const a = Math.atan2(k - 5.5, i - 5.5), d = Math.hypot(i - 5.5, k - 5.5), rr = 3 + 2.6 * Math.max(0, Math.cos(a * 5 + 1.57)); if (d < rr && h3(i, k, x) > .22) g.set(i, 0, k, d < 2 ? G.paintR : G.paintC); } });
  // 조립 라인·관람차 광장: 노란 통로선 (뒤 가장자리, 점선) + 박힌 수레 레일(구역 4)
  for (let x = 42; x < 160; x += 1.2) { if (inBelt(x) || inRail(x) || (x > 128 && x < 150)) continue; flat(c, x, -3.95, .7, .1, g => box(g, 0, 0, 0, g.w - 1, 0, 0, (xx) => (h3(xx, 3, x) < .2 ? -1 : G.paintY))); }
  for (let x = 64; x < 92; x += 4) flat(c, x, G.railZ, 4, .9, g => { for (let i = 0; i < g.w; i++) { g.set(i, 0, 0, C.steel[2]); g.set(i, 0, 8, C.steel[2]); if (i % 6 === 0) box(g, i, 0, 1, i, 0, 7, C.rust[3]); } });
  // 바닥을 가로지르는 전선 (뒤 기계에서 앞으로)
  for (const x of G.cables) flat(c, x, -4.4, .6, 9, g => { for (let k = 0; k < g.d; k++) { const i = Math.round(2.5 + Math.sin(k * .21 + x) * 2); g.set(i, 0, k, C.dark); g.set(i + 1, 0, k, k % 9 ? C.dark : C.red[1]); } });
  // 관람차 앞: 바랜 원형 승강 표시 · 천막 안: 빨강·크림 링 테두리
  flat(c, R.ferris.x - 1.8, -3.9, 3.6, 3.6, g => { for (let i = 0; i < g.w; i++) for (let k = 0; k < g.d; k++) { const d = Math.hypot(i - 17.5, k - 17.5); if (d > 15.5 && d < 17.5 && h3(i, k, 7) > .25) g.set(i, 0, k, Math.floor(Math.atan2(k - 17.5, i - 17.5) * 4) % 2 ? G.paintR : G.paintC); } });
}

// ================================================================ 앞쪽 가장자리 (z 6.3~7.4, 0.9 m 이하 — 캐릭터 발을 가리지 않게): [rpdress] 구간마다 어울리는 소품
function frontEdge(c, L, sec) {
  const SETS = { entrance: ['jersey', 'queue', 'barrel', 'tires', 'jersey'], coaster: ['bin', 'spool', 'barrel', 'jersey', 'rubble', 'bin'], ferris: ['jersey', 'tires', 'bin', 'railing', 'tires'], tent: ['stake', 'crate', 'barrel', 'stake', 'bin'] };
  for (let x = -10; x < L + 12; x += 3.6 + h3(x, 1, 5) * 4) {
    const s = sec(x), set = SETS[s?.key ?? 'entrance'], kind = set[Math.floor(h3(x, 2, 5) * set.length)], z = 6.4 + h3(x, 3, 5) * .9;
    if (kind === 'jersey') { jersey(c, x, z, 1); if (h3(x, 4, 6) < .5) jersey(c, x + 1.45, z + .1, 2); }
    else if (kind === 'queue' || kind === 'railing') railing(c, x, z, 2 + h3(x, 4, 5) * 2);
    else if (kind === 'barrel') { barrel(c, x, z + .2, h3(x, 5, 5) < .4 ? C.olive[0] : C.rust[0]); if (h3(x, 6, 5) < .5) barrel(c, x + .7, z + .35, C.red[1]); }
    else if (kind === 'tires') { tireStack(c, x, z + .2); if (h3(x, 6, 5) < .6) tireStack(c, x + .75, z + .45); }
    else if (kind === 'bin') partsBin(c, x, z + .35, ['heads', 'arms', 'gears'][Math.floor(h3(x, 7, 5) * 3)]);
    else if (kind === 'spool') cableSpool(c, x, z + .2);
    else if (kind === 'stake') { stake(c, x, z + .2); stake(c, x + 1.6, z + .4); }
    else if (kind === 'crate') V(c.near, .1, x, 0, z, .8, .7, .7, g => box(g, 0, 0, 0, 7, 6, 6, (xx, yy, zz) => (xx === 0 || xx === 7 || yy === 0 || yy === 6 || xx === yy ? C.brick[1] : C.brick[0])));
    else V(c.near, .15, x, 0, z, 1.5, .6, .9, g => { for (let i = 0; i < g.w; i++) for (let kk = 0; kk < g.d; kk++) { const hh = Math.floor(h3(i, kk, x) * 4 * (1 - Math.abs(i - 5) / 6)); for (let y = 0; y < hh; y++) g.set(i, y, kk, h3(i, y, kk) < .3 ? pk(C.brick, i, y, kk) : 0x6e6a64); } });
  }
}

// ================================================================ 조립: 정적 청크
// 돌려줌: near(길 뒤 + 뒤 배경 띠)·far·ground·glow 청크 목록, lamps(불빛 자리), welds(용접 불꽃 자리), belts(부품이 흐르는 컨베이어)
export function buildParkScenery(r, lay) {
  const c = { near: new Chunks(8), back: new Chunks(12), far: new Chunks(16), ground: new Chunks(12), glow: new Chunks(16), lamps: [], welds: [], belts: [] };
  const L = lay.L, sec = k => lay.sections.find(s => s.key === k), secAt = x => lay.sections.find(s => x >= s.a && x < s.b) ?? (x < 0 ? lay.sections[0] : lay.sections[lay.sections.length - 1]);
  const D = R.dress, gap = D.railGap, inGap = (x0, x1) => x1 > gap[0] && x0 < gap[1];
  // ---- 뒤 배경 띠 (전 구간): 공장 창고 줄 + 그 앞을 가로지르는 롤러코스터 (청룡열차 레일 자리 gap은 비우고, 그 뒤 멀리에만 창고)
  sheds(c, -14, L + 16, (x0, x1) => inGap(x0, x1) || x0 > D.tentFrom);
  sheds(c, gap[0] - 4, gap[1] + 4, (x0, x1) => !inGap(x0, x1), D.gapShedZ);
  for (const [a, b] of D.coaster) coasterBack(c, a, b, D.coasterZ, D.loops.filter(x => x > a && x < b));
  // ---- A 정문 광장
  const A = sec('entrance');
  fence(c, A.a - 14, A.a + 2.4, -4.8);
  gateArch(c, A.a + 9.2, -6.8);
  clownMural(c);
  booth(c, A.a + 2.2, -7.4); booth(c, A.a + 13.8, -7.4);
  jersey(c, A.a + 4.0, -5.1); jersey(c, A.a + 12.2, -5.1, 2);
  partsBelt(c, A.a + 4.5, A.a + 14, -10.4, .9, ['pHead', 'pArm', 'pHead', 'pGear']);   // 정문 너머: 로봇 머리가 흐르는 컨베이어 + 용접 팔
  robotArm(c, A.a + 7, -11.6, 1); robotArm(c, A.a + 11.6, -11.6, -1);
  mascotStatue(c, A.a + 19, -7.8);
  queueRail(c, A.a + 16.8, -5.0, 8.5);
  fence(c, A.a + 37, A.b, -4.8);
  carouselBase(c);
  robotArm(c, A.a + 25.2, -7.6, 1);
  partsBin(c, A.a + 36.6, -6.4, 'heads'); partsBin(c, A.a + 37.8, -6.1, 'arms');
  floodTower(c, A.a + 22.4, -6.8); floodTower(c, A.a + 40.5, -6.4);
  barrel(c, A.a + 25.9, -5.5); barrel(c, A.a + 26.6, -5.7, C.olive[0]); sandbags(c, A.a + 38.5, -5.3, 2);
  bulbs(c, A.a + 26.5, A.a + 35.5, 3.4, -5.6, .6); bulbs(c, A.a + 16.2, A.a + 22.2, 3.6, -6.5, .6); bulbs(c, A.a - 8, A.a + 2.2, 3.0, -5.2, .5);
  bunting(c, A.a - 10, A.a + 2, 4.4, -7.5);
  lamp(c, A.a + 19, -1.2, 3.8);
  // ---- B 롤러코스터 조립 라인
  const B = sec('coaster');
  coasterLine(c, B.a, B.b);
  headShelf(c, B.a + 1, -6.2); rideKiosk(c, B.a + 4, -8.6); marquee(c, B.a + 6.1, 3.3, -6.0, 'RIDES', .1, C.cream[2], C.red[0]);
  cabinet(c, B.a + 9.5, -5.4); cables(c, B.a + 8, B.a + 18, -4.6);
  partsBelt(c, 50.5, 63, -8.8, .9, ['pHead', 'pTorso', 'pArm', 'pHead', 'pGear']);   // 부품 조립 라인 (프레스 뒤)
  robotArm(c, 54, -10.1, 1); robotArm(c, 59.6, -10.1, -1);
  partsBin(c, 62.8, -6.0, 'arms'); partsBin(c, 64.2, -6.3, 'heads');
  for (const x of [66.5, 72.5, 79.5, 86]) weldStation(c, x, -5.2);
  for (const x of [69.5, 76.2, 82.8]) robotStand(c, x, -8.4);
  partsBin(c, 88.4, -6.2, 'gears'); partsBin(c, 91.6, -6.0, 'heads');
  cabinet(c, 89.5, -5.3);
  crossingPost(c, 95.2, -4.5); crossingPost(c, 98.8, -4.5);
  derailedCar(c, 101, -7.2);
  jersey(c, 91, -5.0); jersey(c, 103.5, -5.0, 1);
  for (let x = B.a + 15; x < B.b - 14; x += 12) if (!inGap(x, x + 6)) bunting(c, x, x + 6, 4.9, -9.6);   // [rpdress] 화면 안 높이로 (예전 6.4 m는 잘림)
  bulbs(c, B.a + 3.6, B.a + 8.6, 3.0, -5.9, .3);
  for (const x of [54, 70, 82, 103]) lamp(c, x, -1.5);
  // ---- C 관람차 광장
  const Cc = sec('ferris');
  ferrisLegs(c);
  pressTower(c, Cc.a + 2, -8.2);
  queueRail(c, Cc.a + 6.6, -5.0, 8.6);
  highStriker(c, Cc.a + 19.4, -6.6);
  bumperArena(c, R.zones[6].a + .6, R.zones[6].b - .6);
  partsBelt(c, 131, 147, -6.6, .8, ['pCar', 'pTorso', 'pCar', 'pHead']);   // 범퍼카를 드릴 전차로 개조하는 라인
  robotArm(c, 136, -7.9, 1); robotArm(c, 142.5, -7.9, -1);
  bulbs(c, 130.6, 147.4, 4.25, -5.0, .4);
  for (let k = 0; k < 4; k++) stall(c, 150.4 + k * 2.9, -6.2, k % 2 === 0);
  marquee(c, 156.2, 3.4, -4.3, 'PRIZES', .1, C.cream[2], C.red[0]);
  for (const [x, z, rr, h] of D.tents) circusTent(c.near, x, z, rr, h, .25);
  bunting(c, 126, 138, 4.8, -9.4); bunting(c, 139, 150, 4.8, -9.4);
  lamp(c, Cc.a + 19.4, -1.5, 3.6); lamp(c, 156, -1.5, 3.6);
  // ---- D 서커스 천막 격납고
  const Dd = sec('tent');
  tentHall(c, Dd.a, Dd.b);
  // ---- 전 구간
  groundDecor(c, L, R.belt);
  frontEdge(c, L, secAt);
  const near = [...c.near.build(r), ...c.back.build(r).map(k => ({ ...k, back: true }))];   // back: 뒤 배경 띠 표시 (robotpark_perf.js EXP로 빼고 재 볼 때)
  return { near, far: c.far.build(r), ground: c.ground.build(r), glow: c.glow.build(r), lamps: c.lamps, welds: c.welds, belts: c.belts, faces: c.near.faces + c.back.faces + c.far.faces + c.ground.faces + c.glow.faces };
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
  // [rpdress] 관람차 바퀴 (복셀 .15로 또렷하게): 굵은 바깥 테(바랜 빨강·크림 칸) · 안쪽 테 · 두 테 사이 지그재그 트러스 · 가는 바큇살 · 노란 축
  wheel: r => { const F = R.ferris, rr = F.r + .3, s = .15; return vox(r, rr * 2, rr * 2, .6, [rr, rr, .3], g => {
    const cx = g.w / 2, R1 = cx - .8, R2 = R1 * .78, NS = F.cars * 2;
    for (let i = 0; i < g.w; i++) for (let y = 0; y < g.h; y++) {
      const d = Math.hypot(i + .5 - cx, y + .5 - cx), a = Math.atan2(y + .5 - cx, i + .5 - cx), seg = Math.floor((a + Math.PI) / (Math.PI * 2) * NS);
      if (d <= R1 + .5 && d > R1 - 1.6) for (let k = 0; k < 4; k++) g.set(i, y, k, paint(seg % 2 ? C.red[0] : C.cream[1], i, y, k, .2));   // 바깥 테
      else if (Math.abs(d - R2) < .6) { g.set(i, y, 0, rustC(i, y, 0)); g.set(i, y, 3, rustC(i, y, 3)); }                                  // 안쪽 테
      else if (d < 2.4) for (let k = 0; k < 4; k++) g.set(i, y, k, d < 1.3 ? C.yellow[0] : C.steel[0]);                                       // 축
    }
    for (let q = 0; q < NS; q++) {
      const a0 = q / NS * Math.PI * 2, a1 = (q + .5) / NS * Math.PI * 2, P = (rad, an) => [Math.round(cx - .5 + Math.cos(an) * rad), Math.round(cx - .5 + Math.sin(an) * rad)];
      const [hx, hy] = P(2.2, a0), [ox, oy] = P(R1 - 1.2, a0), [ix, iy] = P(R2, a0), [tx, ty] = P(R1 - 1.2, a1);
      line(g, hx, hy, 1, ox, oy, 1, q % 2 ? C.rust[1] : C.rust[0]); line(g, hx, hy, 2, ox, oy, 2, C.rust[2]);                     // 바큇살
      line(g, ix, iy, 0, tx, ty, 0, C.rust[1]); line(g, ix, iy, 3, tx, ty, 3, C.rust[1]);                                         // 트러스
    }
  }, .15); },
  wheelBulbs: r => { const F = R.ferris, rr = F.r + .3; return vox(r, rr * 2, rr * 2, .2, [rr, rr, -.32], g => { const cx = g.w / 2, R1 = cx - .5; for (let i = 0; i < F.cars * 3; i++) { const a = i / (F.cars * 3) * Math.PI * 2; g.set(Math.floor(cx + Math.cos(a) * R1), Math.floor(cx + Math.sin(a) * R1), 0, i % 3 ? C.bulb : C.beacon); } }, .2); },   // [rpdress] 바퀴 테 전구 (빛남, 바퀴와 같이 돎)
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
  // [rpdress] 회전목마 말 (바랜 크림·밤색 몸, 빨간 안장, 금색 장식 — 원점 = 기둥 가운데) · 기둥(1 m, 늘려 그림)
  horse: r => vox(r, 1.3, 1.1, .4, [.65, .5, .2], g => {
    const body = (x, y, z) => paint(h3(x >> 2, 1, z) < .5 ? C.cream[2] : C.cream[0], x, y, z, .18);
    box(g, 3, 4, 1, 11, 7, 3, body);                                    // 몸통
    box(g, 6, 7, 1, 8, 8, 3, C.red[0]); box(g, 6, 6, 0, 8, 6, 4, C.yellow[0]);   // 안장 · 띠
    for (const [lx, d] of [[3, 0], [4, 0], [10, 1], [11, 1]]) box(g, lx, d ? 1 : 2, d ? 1 : 2, lx, 3, d ? 1 : 2, body);   // 다리 (앞다리 듦)
    box(g, 11, 2, 1, 12, 3, 3, body); box(g, 2, 1, 1, 3, 2, 3, body);
    box(g, 11, 7, 1, 13, 11, 3, body); box(g, 13, 10, 1, 15, 12, 3, body);   // 목 · 머리
    box(g, 11, 11, 2, 12, 12, 2, C.rust[1]); g.set(15, 10, 1, C.dark); g.set(14, 11, 0, C.dark); g.set(14, 11, 4, C.dark);   // 갈기 · 코 · 눈
    box(g, 1, 6, 2, 2, 8, 2, C.rust[0]);                                // 꼬리
  }, .08),
  cpole: r => vox(r, .1, 1, .1, [.05, 0, .05], g => { for (let y = 0; y < 10; y++) g.set(0, y, 0, y % 3 ? C.yellow[0] : C.yellow[1]); }),
  // 컨베이어 위 부품 (원점 = 바닥 가운데): 로봇 머리 · 팔 · 톱니 · 범퍼카 몸통 · 작은 몸통
  pHead: r => vox(r, .48, .42, .42, [.24, 0, .21], g => { box(g, 0, 0, 0, 7, 6, 6, steelC); box(g, 1, 1, 6, 6, 1, 6, C.dark); box(g, 1, 4, 6, 2, 4, 6, C.eye); box(g, 5, 4, 6, 6, 4, 6, C.eye); }, .06),
  pArm: r => vox(r, .8, .24, .3, [.4, 0, .15], g => { box(g, 0, 0, 0, 3, 2, 2, C.steel[1]); box(g, 3, 0, 1, 7, 1, 1, C.yellow[1]); box(g, 7, 0, 0, 9, 2, 2, C.dark); box(g, 10, 1, 0, 12, 1, 2, C.steel[2]); }, .06),
  pGear: r => vox(r, .5, .5, .12, [.25, 0, .06], g => cyl(g, 'z', 4, 4, 4, 0, 1, (x, y) => (Math.hypot(x - 4, y - 4) < 1.2 ? -1 : (Math.floor(Math.atan2(y - 4, x - 4) * 2.6) % 2 && Math.hypot(x - 4, y - 4) > 3.3 ? -1 : C.steel[2]))), .06),
  pCar: r => vox(r, 1.0, .6, .8, [.5, 0, .4], g => { box(g, 0, 0, 0, 9, 1, 7, C.dark); box(g, 1, 2, 1, 8, 4, 6, (x, y, z) => paint(C.red[0], x, y, z, .3)); box(g, 2, 3, 2, 6, 4, 5, -1); box(g, 7, 5, 3, 8, 5, 4, C.steel[1]); box(g, 0, 1, 0, 9, 1, 0, C.steel[2]); }),
  pTorso: r => vox(r, .7, .6, .5, [.35, 0, .25], g => { box(g, 1, 1, 0, 5, 5, 4, (x, y, z) => ((x + y) % 5 < 3 ? paint(C.red[0], x, y, z, .2) : paint(C.cream[1], x, y, z, .2))); box(g, 0, 3, 1, 0, 5, 3, C.steel[1]); box(g, 6, 3, 1, 6, 5, 3, C.steel[1]); box(g, 2, 0, 1, 4, 0, 3, C.dark); box(g, 2, 3, 4, 4, 4, 4, C.dark); }),
  // 바닥 컨베이어 살 (벨트 전체 한 덩어리, 0.5 m 간격 — 시간만큼 밀어 그림)
  belt: r => { const Bt = R.belt, W = Bt.b - Bt.a - .5, z0 = -3.6, z1 = 4.6; return vox(r, W, .1, z1 - z0, [0, .08, -z0], g => { for (let x = 0; x < g.w; x += 5) box(g, x, 0, 0, x + 1, 0, g.d - 1, (xx, yy, zz) => (zz % 10 === 0 ? C.dark : C.steel[2])); }, .1); },
};

// ================================================================ ParkScene: 돌아가는 놀이기구·흐르는 몸통·컨베이어 살·용접 불꽃 + 빛나는 청크 (stage.traps에 들어감)
const GLOW = [1, 1, 1, -1];
export class ParkScene {
  constructor(game, stage, lay, scenery) {
    this.lay = lay; this.sc = scenery; this.stage = stage; this.t = 0; this.weldT = 0;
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
    for (const c of this.stage.rparkFloor ?? []) { const hw = (15.5 - c.zMin) * .58 + 1.5; if (c.x1 > cam - hw && c.x0 < cam + hw) r.drawMesh(c.mesh, IDENT, null, 8, 1, null, true); }   // [rpdress] 바닥 토막 (화면 근처만)
    const k = R.glow.eye;
    for (const c of this.sc.glow) if (c.x1 > cam - 22 && c.x0 < cam + 22) r.drawMesh(c.mesh, IDENT, [k, k, k, -1], 0, 1, null, false);
    // 회전목마 지붕 + 기둥에 꽂힌 말과 매달린 로봇 몸통이 번갈아 (천천히 돎) — [rpdress] 지붕을 roofY로 낮춰 화면 안에 통째로
    const K = R.carousel, a = this.t * K.spin, ry = K.roofY;
    if (vis(K.x, 12)) {
      mat4.identity(M); mat4.translate(M, K.x, ry, K.z); mat4.rotateY(M, a); r.drawMesh(model(r, 'carTop'), M);
      const sw = g.carouselWarn ? (Math.floor(g.time * 8) % 2 ? 1.6 : .4) : .9;
      mat4.identity(M); mat4.translate(M, K.x, ry - .08, K.z); mat4.rotateY(M, a); r.drawMesh(model(r, 'carBulbs'), M, [sw, sw, sw, -1]);
      for (let i = 0; i < K.slots; i++) {
        const an = a + i / K.slots * Math.PI * 2, rr = K.r - (i % 2 ? .9 : 1.1), px = K.x + Math.cos(an) * rr, pz = K.z - Math.sin(an) * rr, bob = Math.sin(this.t * 1.7 + i) * .15;
        if (i % 2 === 0) {   // 말 + 금색 기둥
          mat4.identity(M); mat4.translate(M, px, .6, pz); mat4.scale(M, 1, ry - .6, 1); r.drawMesh(model(r, 'cpole'), M);
          mat4.identity(M); mat4.translate(M, px, 1.35 + bob, pz); mat4.rotateY(M, an - Math.PI / 2); mat4.scale(M, K.horse, K.horse, K.horse); r.drawMesh(model(r, 'horse'), M);
        } else {             // 조립 중인 로봇 몸통 (사슬)
          mat4.identity(M); mat4.translate(M, px, ry, pz); mat4.scale(M, 1, .9, 1); r.drawMesh(model(r, 'chain'), M);
          mat4.identity(M); mat4.translate(M, px, ry - .9 + bob * .5, pz); mat4.rotateY(M, an); r.drawMesh(model(r, 'torso'), M);
        }
      }
    }
    // 관람차 (바퀴가 천천히 돌고 곤돌라는 똑바로 매달림)
    const F = R.ferris, fa = this.t * F.spin;
    if (vis(F.x, 26)) {
      mat4.identity(M); mat4.translate(M, F.x, F.y, F.z); mat4.rotateZ(M, fa); r.drawMesh(model(r, 'wheel'), M);
      { const kb = R.glow.bulb * .9; mat4.identity(M); mat4.translate(M, F.x, F.y, F.z); mat4.rotateZ(M, fa); r.drawMesh(model(r, 'wheelBulbs'), M, [kb, kb, kb, -1]); }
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
    // [rpdress] 부품 컨베이어: 로봇 머리·팔·톱니·범퍼카 몸통이 흘러가 기계 속으로 사라짐
    for (const b of this.sc.belts) {
      const span = b.b - b.a - .4;
      if (!vis((b.a + b.b) / 2, span / 2 + 2)) continue;
      for (let k = 0, n = Math.floor(span / R.dress.beltGap); k < n; k++) {
        const x = b.a + .2 + (((k * R.dress.beltGap + this.t * b.v) % span) + span) % span, key = b.kinds[k % b.kinds.length];
        mat4.identity(M); mat4.translate(M, x, b.y, b.z); mat4.rotateY(M, (k * 1.7) % 1 - .5); r.drawMesh(model(r, key), M);
      }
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
