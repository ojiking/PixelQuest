// 폐허가 된 뉴욕 거리 (도심 바이옴) — 기준: docs/art/target_ingame.webp
// 1m 블록 덩어리 위에 0.2m 복셀 외벽(벽돌·창·비상계단·차양·셔터)을 덧붙여 디테일을 낸다.
import { VoxGrid, meshGrid, MeshBuilder, FACES, hexToRgb, hash3 } from './voxel.js';
import { rand, randi, pick, shuffle } from './math.js';
import { makeSign } from './city.js';
import { emitGrid, vnoise, mixC, shadeC } from './env.js';   // [nycvis]

export const FV = 0.2;                 // 외벽 복셀 크기(m)
export const FRONT_Z = -6;             // 건물 정면(벽 표면) 위치
const BRICKS = [[0x8a4a38, 0x7a4232, 0x94523c], [0x7a4434, 0x6a3a2c, 0x84483a], [0x9a5a42, 0x8a5038, 0xa4624a], [0x6e4032, 0x603628, 0x784636], [0x8e6a52, 0x7e5c46, 0x987458]];
const C = {
  mortar: 0x9a8676, stone: 0x8a7e70, stoneD: 0x6a5e52, cornice: 0x5e5248,
  glass: 0x1e242a, glassL: 0x3a4650, dark: 0x0e0f12, frame: 0x4a3e36,
  wood: 0x7a5a3a, woodD: 0x5a4028, rust: 0x5a3424, rustL: 0x7a4a2e, iron: 0x2e2622,
  ac: 0xa8a294, acD: 0x7a766c, shutter: 0x6e6c68, shutterD: 0x55534f,
  awn: [[0x7a5448, 0xa49c8c], [0x4c5a4a, 0xa49c8c], [0x706448, 0x3a3432]],   // 차양: 채도·밝기를 낮춰 배경에 묻히게
  graffiti: [0x8a5a7a, 0x5a7a7a, 0xb8b0a0, 0x7a6a3a, 0x6a4a5a],
};
const SIGN_TEXT = ['BODEGA', 'DELI', 'PAWN SHOP', 'LIQUOR', 'HOTEL', 'PIZZA', 'LAUNDRY', 'GROCERY', 'BAR', 'CHECKS CASHED', 'TATTOO', 'DINER', 'HARDWARE', 'PHARMACY', 'SHOES', 'CAFE'];
const SIGN_COL = [[0x8a3a2a, 0xd8c8a8], [0x2e4a36, 0xd8c8a8], [0xc8b898, 0x6a2a22], [0x2a2826, 0xc8a24a], [0x6a5a3a, 0xe0d4b8], [0x3a4250, 0xd0c4a8]];

// ---------------------------------------------------------------- 블록 덩어리 + 원경 (World 블록)
// ids: { build[], far, trim, rail }  반환: 외벽·간판·물탱크 명세
// period(보너스 스테이지): 0..period 구간만 채워서 이어 붙이면 끊김 없이 반복되게 (마지막 건물 폭을 맞추고 원경도 그 안에서만)
export function buildNYCBlocks(w, L, ids, period = 0) {
  const facades = [], signs = [], towers = [];
  const X0 = period ? 0 : -12, X1 = period ? period : L + 14;
  let bx = X0, k = 0;
  while (bx < X1) {
    let bw = randi(5, 9);
    if (period && X1 - bx - bw < 5) bw = X1 - bx;   // 반복 경계에 딱 맞게 마지막 건물 폭 조정
    const bd = randi(5, 8), bh = randi(8, 15);
    const zf = FRONT_Z - 1;                    // 블록 정면 = z -6
    const col = ids.build[randi(0, ids.build.length - 1)];
    for (let x = bx; x < bx + bw; x++) for (let z = zf - bd + 1; z <= zf; z++) for (let y = 0; y < bh; y++) w.set(x, y, z, col);
    const store = pick(['bodega', 'boarded', 'shutter', 'shutter', 'bodega', 'door', 'wall', 'wall']);   // [nycvis] 'wall' = 벽돌벽 1층(옆문·큰 낙서)
    facades.push({ x: bx, w: bw, h: bh, store, brick: k % BRICKS.length, fire: Math.random() < 0.55 && bw >= 6, seed: k * 13 + 7 });
    if (store === 'bodega' || Math.random() < 0.5) {
      const sw = Math.min(bw - 0.8, rand(2.6, 4.4));
      signs.push({ x: bx + (bw - sw) / 2, y: 2.35, z: FRONT_Z + 0.42, w: sw, h: 0.7, vertical: false, big: store === 'bodega' });
    }
    if (Math.random() < 0.3 && bh >= 10) signs.push({ x: bx + 0.25, y: rand(4, 6), z: FRONT_Z + 0.42, w: 0.7, h: rand(2.2, 3), vertical: true });
    if (Math.random() < 0.35) towers.push({ x: bx + bw / 2 + rand(-1, 1), y: bh, z: zf - bd / 2 });
    // [nycvis] 건물 사이 골목: 더 자주·조금 넓게 (뒤로 고가 철로·안개 속 스카이라인이 보여 깊이감) + 골목 안 벽돌 옆벽·철망·쓰레기
    let gap = 0;
    if (Math.random() < NYC_ALLEY.chance && (!period || X1 - bx - bw >= 10)) {
      gap = randi(NYC_ALLEY.w[0], NYC_ALLEY.w[1]);
      facades.push({ x: bx + bw, w: gap, alley: true, seed: k * 17 + 3, brick: (k + 2) % BRICKS.length });
    }
    bx += bw + gap;
    k++;
  }
  const R0 = period ? 0 : -14, R1 = period ? period : L + 16;
  // 고가 철로 (z -14..-12, 높이 6~7): 녹슨 상판 + 기둥
  for (let x = R0; x < R1; x++) for (let z = -14; z <= -12; z++) {
    w.set(x, 7, z, ids.rail); if (z === -14 || z === -12) w.set(x, 8, z, x % 2 ? ids.rail : ids.trim);
    if (x % 7 === 0 && z !== -13) for (let y = 0; y < 7; y++) w.set(x, y, z, ids.rail);
  }
  // 먼 스카이라인: 안개 속 고층 건물 + 첨탑 하나
  for (let x = R0; x < R1; x += randi(3, 6)) {
    const hgt = randi(12, 30), z0 = randi(-30, -20), ww = randi(3, 6);
    for (let xx = x; xx < x + ww; xx++) for (let zz = z0; zz < z0 + 3; zz++) for (let y = 0; y < hgt; y++) w.set(xx, y, zz, (y % 3 === 1 && (xx + zz) % 2 === 0) ? ids.trim : ids.far);
  }
  const sx = Math.floor((period || L) * 0.55);
  for (let y = 0; y < 34; y++) { const r = y < 26 ? 2 : y < 30 ? 1 : 0; for (let xx = sx - r; xx <= sx + r; xx++) for (let zz = -27 - r; zz <= -27 + r; zz++) w.set(xx, y, zz, ids.far); }
  for (let y = 34; y < 40; y++) w.set(sx, y, -27, ids.far);
  return { facades, signs, towers };
}

// ---------------------------------------------------------------- 외벽 메시 (0.2m 복셀)
// [nycvis] 2026-12-03 비주얼 개선: 벽돌 줄쌓기(벽돌 한 장 = 2칸) · 건물 모서리 돌 기둥(들쭉날쭉 귀돌) · 1층 상점 위 인방·간판띠·처마
//  · 창문 돌테(움푹 들어간 창) · 깨진 창의 유리 조각 · 커튼 · 창 아래 그을음 줄 · 벗겨진 회벽 · 금 · 빠진 벽돌
//  · 진짜 글자 모양 낙서(캔버스로 글자를 찍어 굵은 테두리) · 찢어진 전단지 · 벽돌벽 1층(옆문 + 큰 낙서)
const W_ = {   // 외벽 낡음 정도 (확률·길이)
  burnt: .06,          // 그을린(어두운) 벽돌 비율
  chip: .012,          // 빠진 벽돌(검은 구멍) 비율
  plaster: .34,        // 회벽이 벗겨지다 남은 건물 비율
  soot: .6,            // 창 아래 그을음 줄이 생길 확률 (창 칸마다)
  crack: .35,          // 창 모서리에서 금이 갈 확률
  tag2f: .15,          // 2층 벽에도 낙서가 있을 확률
  tagShutter: .6,      // 셔터에 큰 낙서가 있을 확률
  tagWall: .75,        // 벽돌벽 1층에 큰 낙서가 있을 확률
};
const WEAR = { plaster: [0x9a8e7e, 0x8c8172], plasterE: 0x5e554c, soot: 0x2a221e, hole: 0x241a16, quoin: [0x8a7e70, 0x766a5e], plinth: 0x4e4640,
  lintel: 0x3a302a, frieze: 0x6a5e52, bulk: 0x4a3a2e, curtain: [0x6a5e50, 0x5a5048, 0x705a48], door: 0x4a3426, doorD: 0x3a281e };
const TAG_WORDS = ['SHGS', 'NYC', 'BLOK', 'KRS', 'ZOO', 'DEAD', 'EAST', 'RIOT', 'GHOST', 'RAT', 'SK8', 'B4', 'TOXIC', 'LOST'];
const TAG_FILL = [0xb8b0a0, 0x7a8a88, 0x8a6a80, 0x9a8a5a, 0x6e7a5a, 0xa89a8a];   // 바랜 스프레이 색 (채도 낮게)
const TAG_LINE = [0x2a2624, 0x3a2a34, 0x22282a];
const PAPER = [0xb8ae98, 0xa49a86, 0x948a78, 0xa8a090], INK = [0x6a3a30, 0x3a3a3a, 0x4a4a5a, 0x5a4a3a];

// 낙서 글자 모양: 캔버스에 굵게 기울여 쓰고 → 채움(2)·테두리(1) 칸 표. 같은 글자·크기는 다시 씀
const TAGS = new Map();
function tagMask(text, px) {
  const key = text + px;
  if (TAGS.has(key)) return TAGS.get(key);
  let out = null;
  try {
    const cw = Math.ceil(text.length * px * 1.1 + px), ch = px + 6;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(1, 0, -0.28, 1, px * 0.3, 0);            // 오른쪽으로 기운 손글씨
    ctx.font = `900 ${px}px "Arial Black", Impact, "DejaVu Sans", sans-serif`;
    ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    ctx.fillText(text, 3, ch / 2 + 1);
    const img = ctx.getImageData(0, 0, cw, ch).data, m = new Uint8Array(cw * ch);
    for (let i = 0; i < cw * ch; i++) if (img[i * 4] > 100) m[i] = 2;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {   // 테두리: 채움 둘레 1칸
      if (m[y * cw + x]) continue;
      for (let dy = -1; dy <= 1 && !m[y * cw + x]; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < cw && yy < ch && m[yy * cw + xx] === 2) { m[y * cw + x] = 1; break; }
      }
    }
    let x0 = cw, x1 = -1, y0 = ch, y1 = -1;                     // 빈 둘레 잘라냄
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (m[y * cw + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 >= 0) out = { w: x1 - x0 + 1, h: y1 - y0 + 1, get: (x, y) => m[(y0 + y) * cw + x0 + x] };
  } catch (e) { out = null; }                                   // 캔버스가 없는 환경: 낙서 없이
  TAGS.set(key, out);
  return out;
}
// 겉면(앞쪽 maxD칸 안에서 가장 앞에 있는 칸)에 색을 칠함 — 판자 위·벽 위 어디든 붙음
function paintSurf(g, x, y, c, maxD = 1) {
  for (let d = maxD; d >= 0; d--) if (g.get(x, y, d) >= 0) { g.set(x, y, d, c); return true; }
  return false;
}
// 낙서 하나: (x0, y0)부터 오른쪽 위로, 영역 [xa, xb] 안만
function paintTag(g, x0, y0, px, xa, xb, word = pick(TAG_WORDS)) {
  const m = tagMask(word, px);
  if (!m) return;
  const fill = shadeC(pick(TAG_FILL), .84), hi = shadeC(fill, 1.1), line = pick(TAG_LINE), fade = Math.random() < .4;
  for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) {
    const v = m.get(i, j), x = x0 + i, y = y0 + (m.h - 1 - j);
    if (!v || x < xa || x > xb || y < 0) continue;
    if (fade && hash3(x, y, 77) < .18) continue;                // 바래서 군데군데 지워짐
    paintSurf(g, x, y, v === 1 ? line : (j < m.h * .42 ? hi : fill));
  }
}
// 찢어진 전단지
function paintPoster(g, x0, y0) {
  const w = randi(2, 3), h = randi(3, 4), paper = shadeC(pick(PAPER), .9), ink = pick(INK);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y === 0 && hash3(x0 + x, y0, 5) < .5) continue;                       // 찢겨 나간 아래쪽
    const c = y === h - 1 && hash3(x0 + x, y0 + y, 6) < .7 ? ink : (hash3(x0 + x, y0 + y, 7) < .25 ? shadeC(paper, .82) : paper);   // 맨 위 굵은 제목 줄 + 바랜 얼룩
    paintSurf(g, x0 + x, y0 + y, c);
  }
}

function facadeGrid(f) {
  const W = f.w * 5, H = f.h * 5, D = 6;            // 깊이 1.2m: 벽(0) · 창틀·문턱·기둥(1~2) · 비상계단·차양(2~5)
  const g = new VoxGrid(W, H + 2, D);
  const br = BRICKS[f.brick], hh = (x, y, s = 0) => hash3(x + f.seed, y + s, f.seed * 3);
  const plaster = hh(1, 2, 3) < W_.plaster;
  // 벽돌: 줄쌓기(한 줄씩 엇갈림, 벽돌 한 장 = 가로 2칸) + 그을린 벽돌 + 아래쪽 때 + 벗겨진 회벽 + 빠진 벽돌
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const b = (x + (y & 1)) >> 1, k = hh(b * 2, y, 11);
    let c = br[(hh(b * 2, y) * 3) | 0];
    if (k < W_.burnt) c = shadeC(c, .74); else if (k > .965) c = shadeC(c, 1.12);
    if (y < 5) c = mixC(c, 0x3a3430, (5 - y) * .07);
    if (y > H - 8) c = mixC(c, 0x2e2826, (y - H + 8) * .04);
    if (plaster && y > 16) {
      const p = vnoise(x * .09, y * .07, f.seed);
      if (p > .62) c = p > .65 ? WEAR.plaster[(hh(x, y, 3) * 2) | 0] : WEAR.plasterE;
    }
    if (hh(x, y, 13) < W_.chip) c = WEAR.hole;
    g.set(x, y, 0, c);
  }
  // 처마 장식 (맨 위 2줄 튀어나옴) + 옥상 난간
  for (let x = 0; x < W; x++) { g.set(x, H - 1, 1, C.cornice); g.set(x, H - 2, 1, C.cornice); g.set(x, H - 1, 2, C.stoneD); if (x % 4 === 0) g.set(x, H - 3, 1, C.stoneD); g.set(x, H, 0, C.cornice); if (hh(x, 1) < .5) g.set(x, H + 1, 0, C.cornice); }
  // 건물 모서리 돌 기둥: 긴 돌·짧은 돌이 번갈아 (짧은 줄은 안쪽 칸이 벽돌로 남아 들쭉날쭉) → 건물끼리 경계가 분명
  for (let y = 0; y < H - 2; y++) {
    const row = y >> 1, long = row % 2 === 0, col = WEAR.quoin[row % 2];
    for (const [xo, xi] of [[0, 1], [W - 1, W - 2]]) {
      g.set(xo, y, 1, y < 2 ? WEAR.plinth : col);
      if (long || y < 2) g.set(xi, y, 1, y < 2 ? WEAR.plinth : shadeC(col, .94));
    }
  }
  // 1층 상점 (높이 0~12칸 = 2.6m)
  const sx0 = 2, sx1 = W - 3;
  let store = f.store;
  if (store === 'shutter') {
    for (let y = 0; y <= 12; y++) for (let x = sx0; x <= sx1; x++) g.set(x, y, 0, y % 2 ? C.shutter : C.shutterD);
    for (let y = 0; y <= 12; y++) { g.set(sx0, y, 1, C.iron); g.set(sx1, y, 1, C.iron); }            // 셔터 레일
    for (let x = sx0; x <= sx1; x++) { g.set(x, 12, 1, C.shutterD); g.set(x, 13, 1, C.iron); }      // 셔터 통
    for (let x = sx0 + 1; x < sx1; x++) if (hh(x, 0, 31) < .35) g.set(x, 0, 0, C.dark);            // 아래가 들려 틈
    // 녹물 줄
    for (let x = sx0 + 1; x < sx1; x++) if (hh(x, 1, 33) < .12) for (let y = 11; y > 11 - randi(2, 7); y--) g.set(x, y, 0, C.rust);
  } else if (store === 'wall') {
    // 벽돌벽 1층: 옆문 하나 + 문턱 돌계단 (벽돌은 위에서 칠한 그대로)
    const dx0 = hh(5, 5) < .5 ? sx0 + 1 : sx1 - 5;
    for (let y = 0; y <= 10; y++) for (let x = dx0; x < dx0 + 5; x++) g.set(x, y, 0, (x === dx0 + 2 || y === 5) ? WEAR.doorD : WEAR.door);
    for (let y = 0; y <= 11; y++) { g.set(dx0 - 1, y, 1, C.frame); g.set(dx0 + 5, y, 1, C.frame); }
    for (let x = dx0 - 1; x <= dx0 + 5; x++) { g.set(x, 11, 1, C.frame); g.set(x, 0, 1, C.stoneD); g.set(x, 0, 2, C.stone); }
    g.set(dx0 + 4, 5, 1, 0x8a8478);                                                                // 손잡이
    f.tagZone = dx0 < W / 2 ? [dx0 + 7, sx1] : [sx0, dx0 - 2];
  } else {
    // 진열창 + 문 (판자 또는 유리), 아래 나무 굽틀
    for (let y = 0; y <= 12; y++) for (let x = sx0; x <= sx1; x++) {
      const frame = y === 0 || y === 12 || y === 3 || x === sx0 || x === sx1 || (x - sx0) % 8 === 0;
      g.set(x, y, 0, frame ? C.frame : y < 3 ? WEAR.bulk : (store === 'door' ? C.glass : C.dark));
    }
    for (let y = 0; y <= 12; y++) { g.set(sx0, y, 1, C.frame); g.set(sx1, y, 1, C.frame); }
    if (store === 'boarded' || store === 'bodega') {     // 판자: 가로·대각선 (가게마다 다르게)
      const rows = hh(2, 3) < .5 ? [4, 7, 10] : [5, 9];
      for (let x = sx0 + 1; x < sx1; x++) for (const y of rows) if (hh(x, y) < .85) g.set(x, y, 1, hh(x, y, 2) < .5 ? C.wood : C.woodD);
      if (hh(3, 4) < .6) for (let i = 0; i < 8; i++) { g.set(sx0 + 1 + i, 3 + i, 1, C.woodD); g.set(sx1 - 1 - i, 3 + i, 1, C.woodD); }
      else for (let x = sx0 + 1; x < sx1; x++) if ((x - sx0) % 8 > 1) for (let y = 4; y <= 11; y++) if (hh(x, y, 41) < .9) g.set(x, y, 1, (x >> 1) % 2 ? C.wood : C.woodD);   // 합판을 통째로 덧댐
    }
    if (store === 'door') for (let y = 4; y <= 11; y += 2) for (let x = sx0 + 1; x < sx1; x++) if (hh(x, y, 9) < .3) g.set(x, y, 0, C.glassL);
  }
  // 상점 위: 인방(어두운 쇠) · 간판띠(돌) · 처마 돌림띠(앞으로 튀어나와 그늘)
  for (let x = 0; x < W; x++) {
    if (x >= sx0 && x <= sx1 && store !== 'wall') g.set(x, 13, 1, store === 'shutter' ? C.iron : WEAR.lintel);
    g.set(x, 14, 1, WEAR.frieze); g.set(x, 15, 1, shadeC(WEAR.frieze, .9));
    g.set(x, 16, 1, C.cornice); g.set(x, 16, 2, x % 3 ? C.cornice : C.stoneD);
  }
  // 차양 (bodega): 줄무늬, 앞으로 기울어 튀어나옴, 찢어진 끝단
  if (store === 'bodega') {
    const [a, b] = pick(C.awn);
    for (let x = sx0 - 1; x <= sx1 + 1; x++) for (let d = 0; d < 4; d++) {
      const y = 15 - d, c = ((x >> 1) % 2) ? a : b;
      g.set(x, y, 1 + d, c);
      if (d === 3 && hh(x, 2, 51) < .8) g.set(x, y - 1, 1 + d, c);                                  // 늘어진 끝단 (군데군데 찢어짐)
    }
  }
  // 위층 창문: 층마다 13칸, 창 4×6칸 + 둘레 돌테(옆·위·아래 앞으로 튀어나와 창이 움푹해 보임)
  const cols = []; for (let x = 3; x + 4 <= W - 3; x += 7) cols.push(x);
  const keystone = hh(7, 7) < .5;
  for (let fy = 17; fy + 8 < H - 3; fy += 13) {
    for (const wx of cols) {
      const kind = hh(wx, fy, 4), curtainL = hh(wx, fy, 5) < .5, cc = pick(WEAR.curtain);
      for (let y = fy; y < fy + 6; y++) for (let x = wx; x < wx + 4; x++) {
        const ex = Math.min(x - wx, wx + 3 - x), ey = Math.min(y - fy, fy + 5 - y);
        let c = C.glass;
        if (kind < .28) {                                                        // 깨진 유리: 테두리에 조각만 남고 가운데는 시커먼 구멍
          const shard = ex === 0 || ey === 0 ? hh(x, y, 7) < .62 : ex + ey <= 2 && hh(x, y, 7) < .25;
          c = shard ? (hh(x, y, 6) < .35 ? C.glassL : C.glass) : C.dark;
        } else if (kind > .82) c = (y - fy) % 2 ? C.wood : C.woodD;              // 판자로 막음
        else {
          if (kind < .42 && (curtainL ? x - wx : wx + 3 - x) <= (y > fy + 3 ? 0 : 1)) c = cc;   // 바랜 커튼이 한쪽에 처짐
          else if (hh(x, y, 8) < .12) c = C.glassL;                              // 반사
          if (y === fy + 3) c = C.frame;                                         // 오르내리창 가운데 창살
        }
        g.set(x, y, 0, c);
      }
      for (let x = wx - 1; x <= wx + 4; x++) { g.set(x, fy + 6, 1, C.stone); g.set(x, fy - 1, 1, C.stoneD); }   // 인방돌·창턱
      for (let y = fy; y < fy + 6; y++) { g.set(wx - 1, y, 1, shadeC(br[0], .82)); g.set(wx + 4, y, 1, shadeC(br[0], .82)); }   // 옆 벽돌테 (창이 움푹해 보임)
      if (keystone) { g.set(wx + 1, fy + 6, 2, C.stone); g.set(wx + 2, fy + 6, 2, C.stone); g.set(wx + 1, fy + 7, 1, C.stone); g.set(wx + 2, fy + 7, 1, C.stone); }
      // 창 아래 그을음·빗물 줄 (아래로 갈수록 옅어짐)
      for (let x = wx; x < wx + 4; x++) if (hh(x, fy, 21) < W_.soot) {
        const L = 3 + ((hh(x, fy, 22) * 9) | 0);
        for (let t = 1; t <= L; t++) { const y = fy - 1 - t; if (y < 17) break; const c0 = g.get(x, y, 0); if (c0 >= 0) g.set(x, y, 0, mixC(c0, WEAR.soot, .5 * (1 - t / (L + 1)))); }
      }
      // 창 모서리에서 갈라진 금
      if (hh(wx, fy, 23) < W_.crack) {
        let x = hh(wx, fy, 24) < .5 ? wx - 2 : wx + 5, y = fy + 6;
        const dir = x < wx ? -1 : 1;
        for (let i = 0; i < 9; i++) { if (x < 2 || x >= W - 2 || y >= H - 3) break; g.set(x, y, 0, WEAR.hole); x += hh(i, fy, wx) < .5 ? dir : 0; y += 1; }
      }
      if (kind > .55 && kind <= .82 && !f.fire) {                               // 에어컨 실외기
        for (let x = wx; x < wx + 3; x++) for (let y = fy - 1; y < fy + 1; y++) for (let d = 1; d <= 3; d++) g.set(x, y, d, d === 3 && x === wx + 1 ? C.acD : C.ac);
        for (let y = fy - 2; y > fy - 6; y--) if (g.get(wx + 2, y, 0) >= 0) g.set(wx + 2, y, 0, mixC(g.get(wx + 2, y, 0), 0x3a3a34, .5));   // 물 흘러내린 자국
      }
    }
  }
  // 낙서·전단지 (1층 셔터·판자·벽돌벽, 가끔 2층 벽)
  if (store === 'shutter' && Math.random() < W_.tagShutter) {
    paintTag(g, randi(sx0 + 1, Math.max(sx0 + 1, sx1 - 18)), randi(2, 4), randi(6, 8), sx0 + 1, sx1 - 1);
    if (sx1 - sx0 > 26 && Math.random() < .6) paintTag(g, randi(sx0 + 14, sx1 - 10), randi(1, 3), 6, sx0 + 1, sx1 - 1);
  } else if (store === 'wall') {
    const [a, b] = f.tagZone;
    if (b - a > 6 && Math.random() < W_.tagWall) paintTag(g, a, randi(2, 3), b - a > 20 ? 9 : 7, a, b);
    for (let n = 0; n < 2; n++) if (b - a > 5) paintPoster(g, randi(a, b - 4), randi(1, 4));
  } else if ((store === 'boarded' || store === 'bodega') && Math.random() < .35) {
    paintTag(g, randi(sx0 + 1, Math.max(sx0 + 1, sx1 - 14)), randi(3, 5), 6, sx0 + 1, sx1 - 1);
  }
  if (store !== 'wall') for (let n = randi(0, 2); n > 0; n--) paintPoster(g, randi(sx0 + 1, sx1 - 4), randi(3, 7));
  if (Math.random() < W_.tag2f && cols.length > 1) paintTag(g, cols[0] + 4, 18, 5, cols[0] + 4, cols[1] - 2);
  // 비상계단: 층마다 발판(깊이 3칸) + 난간 + 사이 계단
  if (f.fire) {
    const x0 = Math.max(1, (W >> 1) - 9), x1 = Math.min(W - 2, x0 + 17);
    let fl = 0;
    for (let fy = 16; fy + 8 < H - 3; fy += 13) {
      for (let x = x0; x <= x1; x++) for (let d = 2; d <= 4; d++) g.set(x, fy, d, (x + d) % 2 ? C.rust : C.iron);
      for (let x = x0; x <= x1; x++) { g.set(x, fy + 5, 5, C.rustL); if ((x - x0) % 3 === 0) for (let y = fy + 1; y < fy + 5; y++) g.set(x, y, 5, C.iron); }
      for (const x of [x0, x1]) for (let y = fy + 1; y <= fy + 5; y++) for (let d = 2; d <= 5; d++) if (y === fy + 5 || d === 5) g.set(x, y, d, C.iron);
      // 위층으로 올라가는 계단 (지그재그)
      if (fy + 13 + 8 < H - 3) for (let i = 0; i < 12; i++) { const x = fl % 2 ? x1 - 2 - i : x0 + 2 + i; g.set(x, fy + 1 + i, 3, C.iron); g.set(x, fy + 1 + i, 2, C.rust); }
      // 녹물이 벽에 흘러내린 자국 (발판 아래)
      for (let x = x0; x <= x1; x += 2) if (hh(x, fy, 61) < .3) for (let y = fy - 1; y > fy - 5; y--) { const c0 = g.get(x, y, 0); if (c0 >= 0) g.set(x, y, 0, mixC(c0, C.rust, .45)); }
      fl++;
    }
    // 아래로 내려오는 사다리
    for (let y = 6; y < 16; y++) if (y % 2) g.set(x1 - 1, y, 3, C.iron);
  }
  return g;
}

// [nycvis] 골목 (건물 사이 빈칸): 양옆 벽돌 옆벽(창·배수관·사다리) · 가로지른 빨랫줄·전선 · 반쯤 무너진 철망 울타리 · 바닥 쓰레기·물웅덩이
// 그리드 z 0 = 골목 안쪽(정면에서 5m 뒤), 메시는 z -5m만큼 뒤로 밀어 놓음
const NYC_ALLEY = { chance: .2, w: [2, 3], depth: 25, h: 30, fenceZ: 9 };   // 골목 확률·폭(m)·깊이(칸)·옆벽 높이(칸)·철망 위치(칸)
function alleyGrid(f) {
  const W = f.w * 5, D = NYC_ALLEY.depth, H = NYC_ALLEY.h, g = new VoxGrid(W, H, D);
  const br = BRICKS[f.brick], hh = (x, y, s = 0) => hash3(x + f.seed, y + s, f.seed * 5);
  for (const x of [0, W - 1]) for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) {   // 옆벽 (그늘이라 어둡게)
    let c = shadeC(br[(hh((z + (y & 1)) >> 1, y, x) * 3) | 0], .72);
    if (y < 4) c = mixC(c, 0x2a2622, .3);
    if ((y % 13 >= 4 && y % 13 <= 9) && (z % 9 >= 3 && z % 9 <= 6) && y > 12) c = hh(z, y, 9) < .6 ? C.dark : C.glass;   // 옆벽 창
    g.set(x, y, z, c);
  }
  const px = hh(1, 1) < .5 ? 1 : W - 2;                                                 // 배수관
  for (let y = 0; y < H; y++) g.set(px, y, D - 2, y % 6 ? C.rust : C.iron);
  for (let y = 2; y < 18; y += 2) g.set(W - 1 - (px === 1 ? 1 : W - 2), y, 6, C.iron);  // 옆벽 사다리
  for (const [yy, zz] of [[22, 12], [26, 5]]) for (let x = 1; x < W - 1; x++) {          // 빨랫줄·전선 (가운데가 처짐)
    const sag = Math.round(Math.sin(x / (W - 1) * Math.PI) * 2);
    g.set(x, yy - sag, zz, 0x1e1c1a);
    if (yy === 22 && x % 4 === 1 && hh(x, 5) < .7) for (let k = 1; k <= 3; k++) g.set(x, yy - sag - k, zz, pick([0x8a7e6a, 0x5a6a6a, 0x7a5a4a]));   // 빨래
  }
  const fz = NYC_ALLEY.fenceZ;                                                           // 철망 울타리 (한쪽이 무너져 기울어짐)
  for (let x = 1; x < W - 1; x++) {
    const top = x < W / 2 ? 11 : 11 - Math.round((x - W / 2) * .9);
    for (let y = 0; y <= top; y++) if ((x + y) % 2 === 0 || y === top || x % 5 === 0) g.set(x, y, fz, x % 5 === 0 ? C.iron : 0x5a5650);
  }
  for (let x = 1; x < W - 1; x++) for (let z = 1; z < D - 1; z++) {                      // 바닥: 쓰레기·잔해·물웅덩이
    const n = vnoise(x * .3, z * .3, f.seed);
    if (n > .72) for (let y = 0; y < (n - .72) * 12; y++) g.set(x, y, z, pick([0x1c1c1e, 0x2a2e26, 0x6a6058, 0x8a4a38]));
    else if (n < .2) g.set(x, 0, z, 0x26282a);
  }
  return g;
}
// 카메라 반대쪽(뒤)·눈높이 아래 아랫면은 빼고 메시로 (env.js emitGrid) → 디테일을 늘려도 면 수는 예전보다 적음
// Each rectangular patch is an architectural material cut from clear areas of
// the NY painting, excluding figures and UI. The second colour stores UVs.
function panel(mb,x,y,z,w,h,u,v,sw,sh) {
  const face=FACES[4];
  mb.quad(face,x,y,z,w,h,0,[.43,.37,.32],[0,0,0],-1);
  for (let i=0;i<4;i++) {
    const j=(mb.n-4+i)*3;
    mb.col2[j]=(u+face.c[i][0]*sw)/1280;
    mb.col2[j+1]=(v+(1-face.c[i][1])*sh)/716;
  }
}
function buildViaduct(mb, f) {
  const steel = 0x484346, oxide = 0x734d3d, rail = 0x363134;
  const span = f.w;
  const box = (x,y,z,w,h,d,color) => {
    const rgb = hexToRgb(color);
    for (const face of FACES) mb.quad(face,x,y,z,w,h,d,rgb,rgb,0,null,15);
  };
  box(0,-.22,-12,span,.2,12,0x56504f);
  for (const x of [.3,span-.75]) {
    box(x,0,-6,.46,5.1,.55,steel);
    box(x-.12,0,-6.12,.7,.7,.79,0x756457);
    for (let i=0;i<9;i++) {
      const offset = (x<1?1:-1)*i*.14;
      box(x+offset,3.67+i*.145,-5.97,.43,.19,.49,oxide);
    }
    for (let y=.8;y<4.9;y+=.45) box(x-.04,y,-6.02,.54,.06,.64,oxide);
  }
  box(-.2,4.97,-7.2,span+.4,.82,1.96,steel);
  for (const y of [4.95,5.74,6.28]) box(-.2,y,-5.27,span+.4,.1,.15,oxide);
  for (let x=.1;x<span;x+=.54) {
    box(x,5,-5.26,.08,1.36,.12,rail);
    for (let i=0;i<3;i++) box(x,5.11+.26*i,-5.12,.065,.065,.05,0xaa7c59);
  }
  // Abandoned subway carriage with boarded windows and a rooftop conduit.
  box(0,5.95,-7.4,span,1.95,1.78,0x776e63);
  box(0,7.9,-7.41,span,.16,1.85,steel);
  for (let x=.16;x<span-.75;x+=.93) {
    box(x,6.59,-5.6,.74,.92,.05,0x322f31);
    box(x+.05,6.65,-5.54,.62,.78,.04,0x485158);
    box(x+.35,6.6,-5.49,.045,.88,.04,steel);
  }
  panel(mb,0,5.97,-5.43,span,1.9,1000,48,271,54);
  panel(mb,0,5.03,-5.22,span,.68,956,164,160,33);
  panel(mb,-1,0,-9.9,span+2,9.6,728,0,182,140);
  for (let i=0;i<5;i++) {
    const x=span*i/5, h=2+hash3(i,2,f.seed)*6;
    box(x,0,-12,span/5,h,1.5,0x73676a);
    for (let y=.5;y<h-.4;y+=.68) box(x+.22,y,-10.48,.34,.36,.1,0x443f43);
  }
}

// Fine metalwork shares the existing facade mesh and its culling/disposal.
function dressTenement(mb, f) {
  const iron = 0x28262a, copper = 0x88533b;
  function block(x, y, z, w, h, d, color) {
    const rgb = hexToRgb(color);
    for (const face of FACES) {
      if (face.n[2] === -1) continue;
      mb.quad(face, x, y, z, w, h, d, rgb, rgb, 0, null, 15);
    }
  }
  if (f.pcShop || f.store==='shutter') {
    const width=f.w-1.06;
    for(let i=0;i<16;i++) {
      panel(mb,.53,.05+i*.134,.63,width,.131,36,281+(15-i)*9,311,9);
    }
    if(f.pcShop) panel(mb,.44,2.2,.68,width+.18,.87,461,254,267,65);
  }
  const pipe = f.w - .26;
  block(pipe, .14, .48, .115, f.h - .24, .13, copper);
  for (let y = .34; y < f.h; y += 1.18) {
    block(pipe - .043, y, .43, .2, .075, .23, iron);
    block(pipe + .02, y, .66, .055, .05, .025, 0xa99b87);
  }
  for (let y = 3.4; y + 1.6 < f.h; y += 2.6) {
    for (let x = .6; x + .8 <= f.w - .59; x += 1.4) {
      const pane = hash3(x*10, y*10, f.seed);
      if (pane < .22) continue;
      panel(mb,x,y,.295,.8,1.2,658,154,37,75);
      block(x, y, .23, .8, 1.2, .028, pane > .76 ? 0xffad53 : 0x334350);
      block(x+.37, y, .26, .055, 1.2, .06, iron);
      for (let row = 1; row <= 2; row++) block(x, y+row*.39, .27, .8, .046, .055, iron);
      block(x-.1, y-.09, .25, 1, .09, .29, 0x857369);
    }
    const unitX = y % 5.2 > 2.5 ? 1.04 : f.w - 1.99;
    block(unitX,y+.04,.31,.72,.43,.41,0x999083);
    block(unitX+.04,y+.08,.72,.57,.34,.02,iron);
    for (let i=0;i<6;i++) block(unitX+.05,y+.1+.053*i,.742,.55,.017,.02,0x918a7d);
    if (!f.fire) continue;
    if (y+3.9<f.h) for (let i=0;i<17;i++) {
      const dx = .6 + i*.15, dy = y-.24+i*2.6/17;
      block(dx,dy,1.43,.21,.05,.46,iron);
      block(dx,dy,1.87,.037,.54,.04,copper);
      block(dx,dy+.54,1.87,.165,.06,.055,iron);
    }
    block(.5, y-.25, .8, f.w-1, .09, .64, iron);
    block(.5, y+.49, 1.4, f.w-1, .06, .055, copper);
    for (let x = .5; x < f.w-.45; x += .18) block(x, y-.16, 1.4, .036, .65, .04, iron);
  }
  // Caged tungsten fixtures over the storefront.
  for (const x of [.48, f.w-.76]) {
    block(x, 2.72, .43, .27, .07, .49, iron);
    block(x+.04, 2.53, .68, .19, .19, .17, 0xffb55a);
    block(x, 2.5, .65, .27, .04, .23, iron);
  }
  if (f.store === 'shutter') {
    for (let y = .12; y < 2.35; y += .115)
      block(.6, y, .215, f.w-1.2, .033, .044, 0x44454a);
  }
}

export function makeFacades(r, specs) {
  return specs.map(f => {
    const mb = new MeshBuilder();
    if (f.alley) emitGrid(mb, alleyGrid(f), FV, 0, 0, -NYC_ALLEY.depth * FV, { jitter: 0.14, seed: f.seed });
    else if (f.crossing) {
      facadeGrid(f);
      buildViaduct(mb, f);
    } else emitGrid(mb, facadeGrid(f), FV, 0, 0, 0, { jitter: 0.12, seed: f.seed });
    if (r.pcGraphics && !f.alley && !f.crossing) dressTenement(mb, f);
    return { x: f.x, mesh: mb.build(r), w: f.w, alley: !!f.alley };
  });
}

export function makeNYCSigns(r, specs) {
  const names = shuffle([...SIGN_TEXT]);
  const signs = specs.map((s, i) => {
    const [bg, fg] = s.big ? [0x8a3a2a, 0xe0d0b0] : pick(SIGN_COL);
    const text = s.big ? 'BODEGA' : names[i % names.length];
    if (s.crossing) return null;
    return { ...s, mesh: makeSign(r, text, s.w, s.h, bg, fg, s.vertical) };
  }).filter(Boolean);
  return signs;
}

// [nycvis] 인도 (z 구간 m): 뒤 인도(건물 벽 ~ 연석) / 앞 인도(화면 아래). 보도블록 한 판 크기, 깨진·바랜·금 간 판 비율, 유리 조각 무리(1m당)
const NYC_WALK = { back: [-5.8, -2.25], front: [5.0, 7.4], curbZ: -2.25, slab: 1.2, broken: .05, tinted: .3, cracked: .2, glass: .12,
  base: 0x857c70, joint: 0x5a524a, curb: 0x9a9286, curbD: 0x3a3634, dirt: 0x4e4438, grime: 0x5e564c };
// ---------------------------------------------------------------- 도로: 바랜 차선 + 균열·땜질 자국
// period: 0..period 구간만 (이어 붙여 반복). 점선 간격 4m라 period는 4의 배수
export function buildNYCRoad(r, L, isPit, period = 0) {
  const mb = new MeshBuilder(), top = FACES[2], y = 0.012;
  const X0 = period ? 0 : -12, X1 = period ? period : L + 14, A = period ? 1 : -10, B = period ? period - 2 : L + 12;   // 무늬 구간 / 무작위 자국이 놓이는 구간
  const Y = hexToRgb(0xa88a3a), WH = hexToRgb(0xa8a296), CR = hexToRgb(0x302d2a), PT = hexToRgb(0x3a3633);
  const strip = (x0, x1, z0, z1, c, keep = 1) => {
    for (let x = x0; x < x1; x += 1) {
      const xe = Math.min(x1, x + 1);
      if (isPit(x + 0.5, (z0 + z1) / 2) || Math.random() > keep) continue;
      mb.quad(top, x, y - 1, z0, xe - x, 1, z1 - z0, c);
    }
  };
  strip(X0, X1, 1.38, 1.5, Y, .8);  strip(X0, X1, 1.6, 1.72, Y, .8);   // 바래고 끊긴 중앙선
  strip(X0, X1, 4.75, 4.85, WH, .7);
  for (let x = X0; x < X1; x += 4) strip(x, x + 2, -0.3, -0.2, WH, .6);
  // 균열: 지그재그 가는 선
  const crack = (x, z, ang, steps, depth, zl = -1.9, zh = 4.7) => {   // 제멋대로 꺾이고 갈라지는 균열
    for (let i = 0; i < steps; i++) {
      ang += rand(-.55, .55);
      const st = rand(.1, .25), nx = x + Math.cos(ang) * st, nz = Math.max(zl, Math.min(zh, z + Math.sin(ang) * st));
      if (!isPit(x, z)) mb.quad(top, Math.min(x, nx), y - 0.998, Math.min(z, nz), Math.abs(nx - x) + .045, 1, Math.abs(nz - z) + .045, CR);
      if (depth < 2 && Math.random() < .12) crack(nx, nz, ang + rand(-1.4, 1.4), (steps - i) >> 1, depth + 1, zl, zh);
      x = nx; z = nz;
    }
  };
  for (let n = 0; n < (period || L) * 0.4; n++) crack(rand(A, B), rand(-1.8, 4.6), rand(0, 6.28), randi(6, 18), 0);
  // 땜질한 아스팔트 조각
  for (let n = 0; n < (period || L) * 0.05; n++) { const x = rand(A, B), z = rand(-1.5, 4.2); if (!isPit(x, z)) mb.quad(top, x, y - 0.999, z, rand(0.8, 2), 1, rand(0.6, 1.4), PT); }
  // 노이즈 덩어리 (0.1m 격자): 패인 구멍·물웅덩이
  const blob = (cx, cz, rad, col, rim, yy) => {
    for (let gx = -rad; gx <= rad; gx += 0.1) for (let gz = -rad; gz <= rad; gz += 0.1) {
      const d = Math.hypot(gx, gz * 1.3) / rad + (hash3((cx + gx) * 10, 3, (cz + gz) * 10) - .5) * .25;
      if (d > 1 || isPit(cx + gx, cz + gz)) continue;
      mb.quad(top, cx + gx, yy - 1, cz + gz, 0.1, 1, 0.1, rim && d > .72 ? rim : col);
    }
  };
  for (let n = 0; n < (period || L) * 0.06; n++) blob(rand(A, B), rand(-1.4, 4.3), rand(.25, .55), hexToRgb(0x242220), hexToRgb(0x56524c), y + .0015);   // 패인 구멍
  for (let n = 0; n < (period || L) * 0.05; n++) blob(rand(A, B), rand(-1.8, -0.8) + (Math.random() < .4 ? 5.2 : 0), rand(.35, .8), hexToRgb(0x2e3236), hexToRgb(0x3a3e40), y + .002);   // 물웅덩이 (길가)
  // 맨홀 뚜껑 (둥근 쇠, 격자 무늬)
  for (let x = rand(4, 12); x < B; x += rand(14, 22)) {
    const cz = rand(0.2, 3.2); if (isPit(x, cz)) continue;
    for (let gx = -.35; gx <= .35; gx += .05) for (let gz = -.35; gz <= .35; gz += .05) {
      const d = Math.hypot(gx, gz); if (d > .35) continue;
      const c = d > .3 ? 0x2a2826 : (Math.round(gx * 20) + Math.round(gz * 20)) % 3 === 0 ? 0x3e3a36 : 0x4e4842;
      mb.quad(top, x + gx, y + .002 - 1, cz + gz, .05, 1, .05, hexToRgb(c));
    }
  }
  // 빗물받이 (인도 경계석 앞)
  for (let x = rand(2, 9); x < B; x += rand(9, 15)) {
    if (isPit(x, -1.85)) continue;
    mb.quad(top, x, y + .002 - 1, -1.95, 0.9, 1, 0.3, hexToRgb(0x2a2826));
    for (let k = 0; k < 7; k++) mb.quad(top, x + 0.06 + k * 0.12, y + .003 - 1, -1.9, 0.05, 1, 0.2, hexToRgb(0x101010));
  }
  // 흩어진 벽돌 조각 (작은 상자)
  const BRK = [0x8a4a38, 0x7a4232, 0x6e6a64];
  for (let n = 0; n < (period || L) * 0.5; n++) {
    const x = rand(A, B), z = Math.random() < .6 ? rand(-1.9, -1.2) : rand(-1, 4.6); if (isPit(x, z)) continue;
    const w = rand(.12, .22), d = rand(.06, .12), c = hexToRgb(BRK[n % 3]).map(v => v * (0.85 + Math.random() * .2));
    for (const f of FACES) if (f.n[1] !== -1 && f.n[2] !== -1) mb.quad(f, x, 0, z, w, .07, d, c);
  }
  // [nycvis] 인도: 보도블록 줄눈(1.2m 판) · 판마다 다른 바램 · 금 간 판 · 깨져 흙이 드러난 판 · 벽 밑 때 · 연석(밝은 돌 + 앞 그늘) · 깨진 유리 조각
  const SW = NYC_WALK, JN = hexToRgb(SW.joint), CU = hexToRgb(SW.curb), CUD = hexToRgb(SW.curbD), DIRT = hexToRgb(SW.dirt), GRM = hexToRgb(SW.grime);
  const walks = [[SW.back[0], SW.back[1], SW.broken], [SW.front[0], SW.front[1], 0]];   // 앞 인도는 깨진 판 없음 (화면 앞이라 크게 보여 무늬처럼 보임)
  for (const [z0, z1, broken] of walks) {
    for (let x = Math.ceil(X0 / SW.slab) * SW.slab; x < X1; x += SW.slab) for (let z = z0; z < z1 - .05; z += SW.slab) {
      const ze = Math.min(z1, z + SW.slab), k = hash3(Math.round(x * 10), 7, Math.round(z * 10));
      if (isPit(x + .6, (z + ze) / 2)) continue;
      if (k < broken) {                                                     // 깨져 나간 판: 흙 + 부서진 조각
        mb.quad(top, x + .08, y + .001 - 1, z + .08, SW.slab - .16, 1, ze - z - .16, DIRT);
        for (let n = 0; n < 4; n++) { const px = x + .1 + hash3(n, k * 99 | 0, 3) * (SW.slab - .4), pz = z + .1 + hash3(n, 5, k * 77 | 0) * (ze - z - .4), c = hexToRgb(SW.base).map(v => v * .92);
          for (const f of FACES) if (f.n[1] !== -1 && f.n[2] !== -1) mb.quad(f, px, 0, pz, .22, .05, .16, c); }
      } else if (k < broken + SW.tinted) {                                  // 판마다 다른 바램
        const t = .9 + hash3(Math.round(x * 10), 9, Math.round(z * 10)) * .16;
        mb.quad(top, x + .04, y + .0005 - 1, z + .04, SW.slab - .08, 1, ze - z - .08, hexToRgb(SW.base).map(v => v * t));
      }
      if (k > 1 - SW.cracked) crack(x + .2 + k * .6, z + .3, rand(0, 6.28), randi(4, 9), 1, z + .05, ze - .1);   // 금 간 판
      mb.quad(top, x, y + .0012 - 1, z, .045, 1, ze - z, JN);                 // 세로 줄눈
      mb.quad(top, x, y + .0012 - 1, z, SW.slab, 1, .045, JN);                // 가로 줄눈
    }
  }
  for (let x = X0; x < X1; x++) {                                             // 벽 밑 때 (아래로 짙게)
    if (isPit(x + .5, -5.6)) continue;
    mb.quad(top, x, y + .0018 - 1, -5.8, 1, 1, .22, GRM);
    if (hash3(x, 3, 1) < .6) mb.quad(top, x + hash3(x, 4, 1) * .4, y + .0019 - 1, -5.58, rand(.3, .7), 1, rand(.08, .25), GRM);
  }
  for (let x = X0; x < X1; x++) {                                             // 연석: 밝은 돌 윗면 + 차도 쪽 어두운 턱
    if (isPit(x + .5, -2.1)) continue;
    const c = CU.map(v => v * (.92 + hash3(x, 11, 2) * .14));
    mb.quad(top, x + .02, y + .0015 - 1, SW.curbZ, .96, 1, .22, c);
    mb.quad(top, x, y + .0015 - 1, SW.curbZ + .22, 1, 1, .05, CUD);
    if (hash3(x, 12, 2) < .2) mb.quad(top, x + rand(.1, .6), y + .0016 - 1, SW.curbZ, rand(.12, .3), 1, .22, CUD);   // 깨진 연석
  }
  for (let n = 0; n < (period || L) * SW.glass; n++) {                        // 깨진 유리 조각 (인도 위, 반짝이는 회청색)
    const cx = rand(A, B), cz = rand(-5.6, -3.6);
    if (isPit(cx, cz)) continue;
    for (let i = 0; i < 9; i++) mb.quad(top, cx + rand(-.4, .4), y + .0022 - 1, cz + rand(-.25, .25), rand(.03, .07), 1, rand(.03, .06), hexToRgb(i % 3 ? 0x6a767a : 0x9aa4a6));
  }
  if (r.pcGraphics) {
    // Local hashes keep debris placement independent of the stage RNG.
    const chip = (x,y,z,w,h,d,c) => {
      const rgb=hexToRgb(c);
      for (const face of FACES) if (face.n[1]>=0) mb.quad(face,x,y,z,w,h,d,rgb,rgb,0,null,15);
    };
    for(let i=X0;i<X1-1;i++) {
      const z=4.79+hash3(i,12,3)*.44;
      if (isPit(i,z) || isPit(i+1,z)) continue;
      for(let j=0;j<8;j++) {
        const u=hash3(i,j,3), v=hash3(i,j,9);
        chip(i+u,.021,z+v*.55-.3,.045+.12*v,.025+.054*u,.08,v>.5?0x875247:0x635953);
      }
      if (i%4===0) {
        chip(i,.033,z-.4,.58,.009,.4,0xc6b6a0);
        chip(i+.03,.043,z-.38,.51,.005,.065,0x524540);
        for(let j=0;j<3;j++) for(let k=0;k<6;k++)
          chip(i+.035+j*.18,.043,z-.29+k*.04,.14,.004,.017,0x736a61);
      }
      if (i%3===1) for(let j=0;j<7;j++)
        chip(i+j*.032,.025,z,.024,.06+.16*hash3(i,j,5),.03,0x746338);
    }
    // Recessed iron drains and chipped curb seams. No physics bodies.
    for (let x = X0 + 1; x < X1 - 1; x += 5.4) {
      for (const z of [4.45, -2.17]) {
        if (isPit(x, z) || isPit(x+.85, z+.32)) continue;
        mb.quad(top, x, -.976, z, .85, 1, .32, hexToRgb(0x19191b));
        for (let i = 0; i < 12; i++)
          mb.quad(top, x+.025+i*.069, -.972, z+.02, .032, 1, .28, hexToRgb(0x666162));
      }
    }
  }
  return mb.build(r);
}

// ---------------------------------------------------------------- 거리 장식 (밟고 지나가는 소품, 판정 없음)
export function buildNYCDecor(L, free) {
  const decor = [], busy = [];   // [nycvis] busy: 큰 이야기 소품이 차지한 x 구간 (다른 장식이 겹치지 않게)
  const clear = (x, pad = 0) => !busy.some(([a, b]) => x > a - pad && x < b + pad);
  // [nycvis] 이야기 소품: 버린 매트리스·폐타이어·종이 상자·대형 쓰레기통 (목표 화면의 길가 모습)
  for (let x = rand(6, 12); x < L - 4; x += rand(13, 20)) {
    const m = pick(NYC_STORY.props), hw = NYC_STORY.halfW[m];
    if (m === 'dumpster') decor.push({ model: m, x: x - 1, z: -5.75, rot: 0 });
    else if (m === 'mattress') decor.push({ model: m, x, z: rand(-5.0, -4.7), rot: rand(-0.35, 0.35) });
    else decor.push({ model: m, x, z: rand(-5.5, -5.1), rot: rand(-0.5, 0.5) });
    busy.push([x - hw, x + hw]);
  }
  for (let x = 6 + rand(0, 4); x < L + 6; x += rand(10, 14)) if (clear(x, .3)) decor.push({ model: 'streetlamp', x, z: -5.3, rot: rand(-0.08, 0.12) });
  for (let x = rand(2, 6); x < L + 8; x += rand(3, 7)) {
    const z = rand(-5.7, -4.8);
    if (clear(x, .5)) decor.push({ model: pick(['trashbags', 'rubble', 'trashbags', 'rubble', 'newspaper']), x, z, rot: rand(-0.4, 0.4) });
  }
  for (let x = rand(8, 20); x < L; x += rand(18, 30)) if (clear(x, 1.2)) decor.push({ model: 'barrier', x, z: rand(-5.6, -5.0), rot: rand(-0.15, 0.15) });
  for (let x = rand(5, 12); x < L + 4; x += rand(16, 24)) if (clear(x, .4)) decor.push({ model: 'hydrant', x, z: -4.9, rot: 0 });
  // [nycvis] 마른 잡초: 벽 밑·연석 틈
  for (let x = rand(0, 2); x < L + 6; x += rand(1.6, 4.2)) if (clear(x)) decor.push({ model: 'weeds', x, z: rand(-5.75, -5.55), rot: rand(0, 6.28) });
  for (let x = rand(0, 5); x < L + 6; x += rand(4, 9)) decor.push({ model: 'weeds', x, z: rand(-2.4, -2.25), rot: rand(0, 6.28) });
  return decor;
}
// [nycvis] 이야기 소품 고르기 (같은 이름이 여러 번 = 더 자주) / 차지하는 반폭(m)
const NYC_STORY = {
  props: ['mattress', 'tires', 'cardboard', 'dumpster', 'cardboard', 'tires', 'dumpster'],
  halfW: { mattress: 1.2, tires: .8, cardboard: .8, dumpster: 1.2 },
};

// 반투명 안개막: 건물 뒤·철로 앞·스카이라인 앞에 아래가 짙은 띠를 겹쳐 깊이감
export function buildFogCards(r, L) {
  const cards = [];
  const mk = (z, h) => {
    const mb = new MeshBuilder(), f = FACES[4];
    mb.quad(f, -14, 0, z, L + 30, h, 0.001, [1, 1, 1]);
    return mb.build(r);
  };
  // 맨 앞(-5.4): 건물 바로 앞을 흐리게 덮는 먼지막 → 거리와 건물 사이 깊이감 (화면에 보이는 층)
  for (const [z, layers] of [[-24, [[0, 14, .34], [14, 10, .2], [24, 10, .1]]], [-17, [[0, 9, .3], [9, 7, .16]]], [-10, [[0, 6, .22], [6, 6, .1]]], [-5.45, [[0, 1.4, .26], [1.4, 1.6, .17], [3, 3, .1], [6, 6, .06]]]]) {
    for (const [y0, h, a] of layers) cards.push({ mesh: mk(z, h), y: y0, a });
  }
  return cards;
}
