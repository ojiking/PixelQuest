// [bikedive] 보너스 스테이지 '대공동으로' 끝 — 꼭대기에 뚫린 거대한 싱크홀과 그 안의 대공동 (판정 없음 — 그림만)
//  사용자 2026-12-06 "아무래도 구멍에 뛰어드는 모습이 안나오니 이상하네. 대공동에 뛰어드는 모습을 보여주되 개선해서 보여주자.
//   구멍에 뛰어드는 장면을 스샷을찍고 힉스필드에서 컨셉아트를 만들어서 다시 작업해 보자"
//  (예전 구멍은 네모 상자 — 사용자 "그냥 박스안으로 뛰어내리는 느낌이라 너무 별로야")
//  컨셉: docs/art/bikeclimb/dive_approach_r1.webp · dive_edge_r1.webp · dive_fall_r1.webp (generate_dive.sh)
//  ① 끊어진 도로 끝: 들쭉날쭉 부서진 상판 + 튀어나온 철근
//  ② 둘레가 울퉁불퉁한 둥근 싱크홀: 겉은 무너진 도시 땅, 벽은 지층 색 계단 — 아래로 갈수록 넓어져(처마) 밑면이 금빛을 받음
//  ③ 처마 밑에 거꾸로 매달린 마천루 · 끊어진 고가도로 · 바닥의 폐허 빌딩 · 녹은 황금 강과 보물 더미 · 가장자리에서 쏟아지는 빗물 폭포 · 층층 안개
//  빛 계산 없이 정점색에 미리 칠함 (폭풍 빛에 새까매지지 않게) — 수치 config.js BIKE_CLIMB.pit
import { mat4, clamp } from './math.js';
import { BIKE_CLIMB as B } from './config.js';
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { rgb, shadeC, mixC, vnoise } from './env.js';

const PX = FACES[0], NX = FACES[1], TOP = FACES[2], BOT = FACES[3], PZ = FACES[4], NZ = FACES[5];
const IDENT = mat4.create();
const P = () => B.pit;
const rnd = (i, s) => hash3(i, s, 4241);
const FSH = { top: 1, bot: .72, x: .86, z: .78 };   // 면마다 미리 칠한 밝기

// 구멍 모양: 중심·둘레 반지름(각도마다 울퉁불퉁) — 도로 쪽(각도 π) 가장자리가 정확히 도로 끝(holeX)에 오게 중심을 정함
export function pitShape(C) {
  const K = P(), R = K.r, zc = .75;
  const rr0 = th => R * (1 + K.rough * (vnoise(Math.cos(th) * 1.6 + 7, Math.sin(th) * 1.6 + 7, 51) - .5) * 2 + K.rough * .5 * (vnoise(Math.cos(th) * 5 + 3, Math.sin(th) * 5 + 3, 52) - .5));
  const cx = C.holeX + rr0(Math.PI);
  const rr = th => rr0(th);
  const yTop = C.topY, yBot = C.topY - K.depth;
  // 깊이 d(0~1)에서 넓어지는 배율: 처마(ceil m) 아래부터 widen만큼 넓어졌다가 바닥 쪽은 조금 좁아짐
  const wid = y => { const d = (yTop - y); if (d < K.ceil) return 1; const u = clamp((d - K.ceil) / (K.depth * .35), 0, 1), v = clamp((d - K.depth * .7) / (K.depth * .3), 0, 1); return 1 + K.widen * (u * u * (3 - 2 * u)) * (1 - .35 * v); };
  return { cx, zc, rr, wid, yTop, yBot, inHole: (x, z) => { const dx = x - cx, dz = z - zc; return Math.hypot(dx, dz) < rr(Math.atan2(dz, dx)); } };
}

// 미리 칠한 색: 면 밝기 × 바탕 + 아래서 올라오는 금빛 (깊을수록·밑면일수록 셈)
function lit(c, face, gold, H) {
  const s = face === TOP ? FSH.top : face === BOT ? FSH.bot : (face === PX || face === NX) ? FSH.x : FSH.z;
  const g = clamp(gold * (face === BOT ? 1.6 : face === TOP ? .5 : 1), 0, 1);
  const a = rgb(c), gc = H.goldLight;
  return [a[0] * s * (1 - g * .5) + gc[0] * g, a[1] * s * (1 - g * .5) + gc[1] * g, a[2] * s * (1 - g * .5) + gc[2] * g];
}
function box(mb, x, y, z, w, h, d, c, gold, H, skip = 0) {
  const f = [[PX, x + w, y, z, 0, h, d], [NX, x, y, z, 0, h, d], [TOP, x, y + h - 1, z, w, 1, d], [BOT, x, y, z, w, 1, d], [PZ, x, y, z + d, w, h, 0], [NZ, x, y, z, w, h, 0]];
  for (let i = 0; i < 6; i++) { if (skip & (1 << i)) continue; const q = f[i], col = lit(c, q[0], gold, H); mb.quad(q[0], q[1], q[2], q[3], q[4], q[5], q[6], col, col, 0, null); }
}

export function buildPit(r, C) {
  const K = P(), S = pitShape(C), H = { goldLight: K.goldLight.map(v => v) };
  const solid = new MeshBuilder(), glow = new MeshBuilder(), fall = new MeshBuilder(), D = B.deck, Z = D.z;
  const goldAt = y => clamp((K.goldFrom - (y - S.yBot)) / K.goldFrom, 0, 1) * K.goldMax;   // 바닥에서 goldFrom m 안쪽일수록 금빛
  // ① 둘레 땅: 무너진 도시 바닥 (도로 끝 둘레는 비움)
  const G = K.ground, cs = G.cell;
  for (let x = C.top0 - 10; x < S.cx + K.r * 2.2; x += cs) for (let z = -G.half; z < G.half; z += cs) {
    const mx = x + cs / 2, mz = z + cs / 2;
    if (S.inHole(mx, mz)) continue;
    if (mx < C.holeX + 1 && Math.abs(mz - .75) < 7) continue;   // 고가도로 자리
    const h = hash3(Math.floor(x), 3, Math.floor(z)), dr = Math.hypot(mx - S.cx, mz - S.zc) - S.rr(Math.atan2(mz - S.zc, mx - S.cx));
    const y = S.yTop - .5 + (h - .5) * .5 - (dr < 6 ? (6 - dr) * .12 : 0);   // 가장자리로 갈수록 살짝 꺼짐
    const c = dr < 4 ? (h < .5 ? K.col.dirt : K.col.crack) : h < .55 ? K.col.asphalt[Math.floor(h * 7) % 3] : h < .8 ? K.col.rubble : K.col.dirt;
    solid.quad(TOP, x, y - 1, z, cs, 1, cs, lit(c, TOP, 0, H), lit(c, TOP, 0, H), 0, null);
    if (h > .93 && dr > 8) box(solid, x + .4, y, z + .4, cs * .6, h * 4, cs * .5, K.col.rubble, 0, H);   // 잔해 덩어리
  }
  // ② 벽: 각도 N칸 × 깊이 띠, 지층 색 계단 (아래로 넓어짐)
  const N = K.wallN, bands = [];
  for (let y = S.yTop; y > S.yBot; ) { const h = (S.yTop - y) < K.ceil + 6 ? K.band[0] : K.band[1]; bands.push([y - h, h]); y -= h; }
  for (let i = 0; i < N; i++) {
    const th = (i + .5) / N * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th), rr = S.rr(th);
    for (const [y0, h] of bands) {
      const ym = y0 + h / 2, rad = rr * S.wid(ym) + (hash3(i, Math.floor(y0), 9) - .5) * K.jag + (vnoise(i * .12, ym * .07, 19) - .5) * K.lump;   // 큰 혹·움푹 (벽돌처럼 고르지 않게)
      const w = Math.max(2 * Math.PI * rad / N * 1.35, 2.2), x = S.cx + ct * (rad + w * .35) - w / 2, z = S.zc + st * (rad + w * .35) - w / 2;
      const d = (S.yTop - ym) / K.depth, hv = hash3(i, Math.floor(y0 * 3), 17);
      let c = d < .02 ? K.col.asphalt[0] : d < .06 ? K.col.conc : d < .18 ? (hv < .5 ? K.col.dirt : K.col.clay) : d < .55 ? (hv < .4 ? K.col.rock[0] : hv < .8 ? K.col.rock[1] : K.col.rust) : (hv < .5 ? K.col.rock[2] : K.col.rock[1]);
      if (hv > .965 && d > .1 && d < .6) c = K.col.pipe;   // 묻힌 배관·지하철 조각
      if (hv < .015 && d > .3) c = K.col.goldVein;   // 금맥
      box(solid, x, y0, z, w, h, w, c, goldAt(ym), H);
    }
  }
  // ③ 처마 밑에 거꾸로 매달린 마천루 (도로 반대쪽 반에)
  const T = K.towers;
  for (let i = 0; i < T.hang; i++) {
    const th = (rnd(i, 1) - .5) * Math.PI * 1.35, rad = S.rr(th) * (1 + K.widen * (.08 + rnd(i, 2) * .3));   // 처마 끝 가까이 (건너편에서 보이게)
    const x = S.cx + Math.cos(th) * rad, z = S.zc + Math.sin(th) * rad, len = T.len[0] + rnd(i, 3) * (T.len[1] - T.len[0]);
    let y = S.yTop - K.ceil - 1, w = T.w[0] + rnd(i, 4) * (T.w[1] - T.w[0]);
    const base = K.col.tower[i % K.col.tower.length], step = len / 4;
    for (let k = 0; k < 4; k++) {   // 위(뿌리)에서 아래(첨탑)로 가늘어짐
      const hh = step * (k === 3 ? .7 : 1);
      box(solid, x - w / 2, y - hh, z - w / 2, w, hh, w, base, goldAt(y - hh) + .12, H);
      for (let wy = y - hh + 1; wy < y - .8; wy += 2) for (const [f, ox, oz] of [[NX, -w / 2 - .02, 0], [NZ, 0, -w / 2 - .02], [PZ, 0, w / 2 + .02]]) {   // 창 줄 (일부는 금빛을 받아 빛남)
        const lc = hash3(i * 7 + k, Math.floor(wy), 5) < .18 ? K.col.winLit : K.col.win, cc = lit(lc, f, goldAt(wy) * .5, H);
        if (f === NX) glow.quad(f, x + ox, wy, z - w / 2 + .5, 0, .9, w - 1, cc, cc, 0, null); else glow.quad(f, x - w / 2 + .5, wy, z + oz, w - 1, .9, 0, cc, cc, 0, null);
      }
      y -= hh; w *= T.taper;
    }
    box(solid, x - .3, y - T.spire, z - .3, .6, T.spire, .6, K.col.rust, .3, H);   // 첨탑
  }
  // ④ 바닥: 폐허 빌딩 숲 · 보물 더미 · 녹은 황금 강
  const yb = S.yBot, bc = K.floorCell;
  for (let x = S.cx - K.r * 1.6; x < S.cx + K.r * 1.6; x += bc) for (let z = S.zc - K.r * 1.6; z < S.zc + K.r * 1.6; z += bc) {
    const mx = x + bc / 2, mz = z + bc / 2, dx = mx - S.cx, dz = mz - S.zc, dist = Math.hypot(dx, dz);
    if (dist > S.rr(Math.atan2(dz, dx)) * S.wid(yb + 2) + 4) continue;
    const river = Math.abs(dz - Math.sin(dx * .05) * 18 - dx * .15) < K.river;   // 구불구불한 금 강
    const pile = Math.max(0, 1 - Math.hypot(dx - K.hoard[0], dz - K.hoard[1]) / K.hoard[2]);
    if (river) { const c = rgb(hash3(Math.floor(x), 1, Math.floor(z)) < .5 ? K.col.molten[0] : K.col.molten[1]); glow.quad(TOP, x, yb - 1, z, bc, 1, bc, c, c, 0, null); continue; }
    const hp = pile * K.hoard[3] * (.8 + hash3(Math.floor(x), 2, Math.floor(z)) * .4);
    if (hp > .5) { box(glow, x, yb, z, bc, hp, bc, hash3(Math.floor(x), 4, Math.floor(z)) < .6 ? K.col.coin[0] : K.col.coin[1], 0, { goldLight: [0, 0, 0] }); continue; }
    const c = hash3(Math.floor(x), 5, Math.floor(z)) < .3 ? K.col.coin[1] : K.col.rubble;
    solid.quad(TOP, x, yb - 1, z, bc, 1, bc, lit(c, TOP, .55, H), lit(c, TOP, .55, H), 0, null);
  }
  for (let i = 0; i < T.floor; i++) {   // 바닥에서 솟은 무너진 빌딩 (윗부분 들쭉날쭉)
    const a = rnd(i, 11) * Math.PI * 2, rad = Math.sqrt(rnd(i, 12)) * K.r * 1.05, x = S.cx + Math.cos(a) * rad, z = S.zc + Math.sin(a) * rad;
    if (Math.hypot(x - S.cx - K.hoard[0], z - S.zc - K.hoard[1]) < K.hoard[2]) continue;
    const w = 5 + rnd(i, 13) * 8, d = 5 + rnd(i, 14) * 8, hgt = T.floorH[0] + rnd(i, 15) * (T.floorH[1] - T.floorH[0]);
    const base = K.col.tower[(i + 2) % K.col.tower.length];
    for (let k = 0; k < 3; k++) { const hh = hgt * (1 - rnd(i * 3 + k, 16) * .4); box(solid, x + k * w / 3, yb, z, w / 3, hh, d, base, goldAt(yb + hh * .3), H); }
  }
  // ⑤ 끊어진 고가도로 (벽에서 튀어나와 허공에서 끊김)
  for (let i = 0; i < K.bridges.n; i++) {
    const th = (rnd(i, 21) - .5) * Math.PI * 1.5, y = S.yTop - K.bridges.y[0] - rnd(i, 22) * (K.bridges.y[1] - K.bridges.y[0]);
    const rad0 = S.rr(th) * S.wid(y), len = K.bridges.len[0] + rnd(i, 23) * (K.bridges.len[1] - K.bridges.len[0]);
    for (let s = 0; s < len; s += 3) {
      const rad = rad0 - s, x = S.cx + Math.cos(th) * rad, z = S.zc + Math.sin(th) * rad, sag = (s / len) ** 2 * 3;
      box(solid, x - 1.6, y - sag - 1, z - 1.6, 3.2, 1, 3.2, K.col.conc, goldAt(y) + .15, H);
      if (s % 12 === 0 && s > 0) box(solid, x - .5, yb, z - .5, 1, y - sag - 1 - yb, 1, K.col.conc, goldAt(y - 20) + .1, H);   // 다리 기둥
    }
  }
  // ⑥ 빗물 폭포: 가장자리에서 아래로 (반투명 판, 도로 쪽은 비움)
  const W = K.falls, falls = [];
  for (let i = 0; i < W.n; i++) {
    const th = (rnd(i, 31) - .5) * Math.PI * 1.55, rad = S.rr(th) - .6, x = S.cx + Math.cos(th) * rad, z = S.zc + Math.sin(th) * rad;
    const len = W.len[0] + rnd(i, 32) * (W.len[1] - W.len[0]), w = W.w[0] + rnd(i, 33) * (W.w[1] - W.w[0]);
    const c0 = rgb(W.col[0]), c1 = rgb(W.col[1]);
    // 각도에 맞춰 x 또는 z면 판 두 장 (어느 쪽에서 봐도 보이게)
    fall.quad(NX, x, S.yTop - len, z - w / 2, 0, len, w, c1, c0, 0, null); fall.quad(NZ, x - w / 2, S.yTop - len, z, w, len, 0, c1, c0, 0, null);
    falls.push({ x, z, len, w });
  }
  // ⑦ 끊어진 도로 끝: z 반 m 띠마다 들쭉날쭉 튀어나온 상판 + 철근
  for (let z = Z[0] - D.rail; z < Z[1] + D.rail - 1e-6; z += .5) {
    const k = Math.floor(z * 2), ext = K.torn.ext * hash3(k, 41, 7) ** 1.5, y = C.topY;
    if (ext > .2) {
      const c = hash3(k, 42, 3) < .6 ? 0x3c3a38 : 0x726a62;
      box(solid, C.holeX, y - D.slab - hash3(k, 43, 1) * .6, z, ext, D.slab, .5, c, 0, H, 0);
    }
    if (hash3(k, 44, 5) < K.torn.rebar) { const rc = lit(0x6a3a26, PX, 0, H); solid.quad(TOP, C.holeX + ext, y - .5, z + .2, K.torn.rebarLen * (.5 + hash3(k, 45, 2)), .06, .06, rc, rc, 0, null); }
  }
  for (let i = 0; i < 5; i++) {   // 벽에 걸린 떨어진 상판 조각
    const z = Z[0] + rnd(i, 51) * (Z[1] - Z[0]), x = C.holeX + 1 + rnd(i, 52) * 3, y = C.topY - 4 - rnd(i, 53) * 14;
    box(solid, x, y, z - 1, 2.4, 1.2, 2, 0x5a554e, goldAt(y), H);
  }
  // ⑧ 층층 안개 큐브 (그릴 때 반투명 인스턴스) · 금빛 반짝이 자리
  const mist = [];
  for (let i = 0; i < K.mist.n; i++) {
    const a = rnd(i, 61) * Math.PI * 2, d = rnd(i, 62), y = S.yTop - K.mist.y[0] - d * (K.mist.y[1] - K.mist.y[0]);
    const rad = Math.sqrt(rnd(i, 63)) * S.rr(a) * S.wid(y) * .95;
    mist.push({ x: S.cx + Math.cos(a) * rad, y, z: S.zc + Math.sin(a) * rad, s: K.mist.size[0] + rnd(i, 64) * (K.mist.size[1] - K.mist.size[0]), g: goldAt(y) });
  }
  return { S, solid: solid.build(r), glow: glow.build(r), fall: fall.build(r), falls, mist };
}

// 매 프레임 그리기 (BikeClimb.draw가 부름) — 도로 끝이 가까워지면만
// [bikedrop] 같이 떨어지는 잔해 모델: 원점이 가운데인 상판 조각(아스팔트 윗면·차선·콘크리트 옆면·철근)과 바위 덩어리
const DEB = new Map();
function debrisMesh(r, kind) {
  if (DEB.has(kind)) return DEB.get(kind);
  const mb = new MeshBuilder(), H = { goldLight: [0, 0, 0] }, K = P().drop;
  if (kind === 'slab') {
    const [w, h, d] = K.slab;
    box(mb, -w / 2, -h / 2, -d / 2, w, h, d, 0x6e6860, 0, H, 1 << 2);   // 콘크리트 몸통 (윗면 빼고)
    for (let x = -w / 2; x < w / 2 - 1e-6; x += .5) for (let z = -d / 2; z < d / 2 - 1e-6; z += .5) {   // 아스팔트 윗면 + 바랜 차선
      const c = Math.abs(z) < .26 && ((x * 2 + 9) & 2) ? 0x8a7a48 : hash3(Math.floor(x * 2), 3, Math.floor(z * 2)) < .5 ? 0x3c3a38 : 0x45423e;
      const cc = lit(c, TOP, 0, H); mb.quad(TOP, x, h / 2 - 1, z, .5, 1, .5, cc, cc, 0, null);
    }
    const rc = lit(0x6a3a26, PX, 0, H);
    for (let i = 0; i < 4; i++) mb.quad(TOP, w / 2, -.1 + (i & 1) * .15, -d / 2 + .3 + i * d / 4.5, .5 + (i % 3) * .35, .06, .06, rc, rc, 0, null);   // 끊긴 쪽 철근
  } else {
    const n = kind === 'rockL' ? 5 : 3, s = kind === 'rockL' ? K.rock[1] : K.rock[0];
    for (let i = 0; i < n; i++) { const a = s * (.5 + hash3(i, 7, kind.length) * .5); box(mb, -a / 2 + (hash3(i, 1, 3) - .5) * s * .5, -a / 2 + (hash3(i, 2, 3) - .5) * s * .4, -a / 2 + (hash3(i, 4, 3) - .5) * s * .5, a, a, a, i & 1 ? 0x4a4038 : 0x5a4a3a, 0, H); }
  }
  const m = mb.build(r); DEB.set(kind, m); return m;
}
const MD = mat4.create();

export class BikePit {
  constructor(pit) { this.p = pit; this.t = 0; this.buf = new Float32Array(4000 * 7); this.drops = []; this.trickle = -1; }
  // 뛰어드는 순간: 오토바이 둘레에 상판 조각·돌이 함께 떨어짐 (조금 앞·옆·위에서 시작, 비슷한 중력 — 화면 안에서 같이 떨어지는 게 보이게)
  burst(c, g0) {
    const K = P().drop;
    for (let i = 0; i < K.n; i++) {
      const slab = i < K.slabs;
      this.drops.push({ kind: slab ? 'slab' : Math.random() < .35 ? 'rockL' : 'rock', x: c.x + K.ahead[0] + Math.random() * (K.ahead[1] - K.ahead[0]), y: c.y + K.up[0] + Math.random() * (K.up[1] - K.up[0]), z: c.z + (i & 1 ? 1 : -1) * (K.side[0] + Math.random() * (K.side[1] - K.side[0])),
        vx: c.v * (.7 + Math.random() * .4), vy: K.vy[0] + Math.random() * (K.vy[1] - K.vy[0]), vz: (Math.random() - .5) * 2, g: g0 * (K.g[0] + Math.random() * (K.g[1] - K.g[0])),
        rx: Math.random() * 6, rz: Math.random() * 6, wx: (Math.random() - .5) * K.spin, wz: (Math.random() - .5) * K.spin });
    }
    this.trickle = 0; this.c = c; this.g0 = g0;
  }
  update(dt) {
    this.t += dt;
    const K = P().drop, c = this.c;
    if (this.trickle >= 0 && c && (this.trickle += dt) < K.trickleT && Math.random() < dt * K.trickle) {   // 이어서 위(가장자리)에서 돌이 우수수 떨어져 내려옴
      this.drops.push({ kind: Math.random() < .3 ? 'rockL' : 'rock', x: c.x + 5 + Math.random() * 12, y: c.y + 2 + Math.random() * 5, z: c.z + (Math.random() < .5 ? 1 : -1) * (3 + Math.random() * 8), vx: c.v * .8, vy: -4 - Math.random() * 6, vz: 0, g: this.g0,
        rx: 0, rz: 0, wx: (Math.random() - .5) * K.spin, wz: (Math.random() - .5) * K.spin });
    }
    for (const d of this.drops) { d.vy -= d.g * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wx * dt; d.rz += d.wz * dt; }
    if (this.drops.length && this.drops[0].y < this.p.S.yBot) this.drops = this.drops.filter(d => d.y > this.p.S.yBot);
  }
  draw(r, c, flash) {
    const p = this.p, K = P();
    if (c.x < p.S.cx - K.view) return;
    const k = 1 + flash * .6;
    r.noShadowDraw = true;
    r.drawMesh(p.solid, IDENT, [k, k, k, -1]);
    r.drawMesh(p.glow, IDENT, [K.glowK * k, K.glowK * k, K.glowK * k, -1]);
    r.drawMesh(p.fall, IDENT, [k, k, k, -1], 0, K.falls.alpha);
    for (const d of this.drops) {   // [bikedrop] 같이 떨어지는 상판 조각·돌 (빗속이라 조금 어둡게)
      mat4.identity(MD); mat4.translate(MD, d.x, d.y, d.z); mat4.rotateX(MD, d.rx); mat4.rotateZ(MD, d.rz);
      r.drawMesh(debrisMesh(r, d.kind), MD, [K.drop.tone * k, K.drop.tone * k, K.drop.tone * k, -1]);
    }
    const b = this.buf, t = this.t; let n = 0;
    const put = (x, y, z, s, c0, c1, c2) => { if (n >= 4000) return; const o = n * 7; b[o] = x; b[o + 1] = y; b[o + 2] = z; b[o + 3] = s; b[o + 4] = c0; b[o + 5] = c1; b[o + 6] = c2; n++; };
    // 폭포 물보라: 물줄기를 따라 떨어지는 밝은 큐브
    const W = K.falls;
    for (let i = 0; i < p.falls.length; i++) {
      const f = p.falls[i];
      for (let j = 0; j < W.drops; j++) { const u = (t * W.speed / f.len + j / W.drops + i * .37) % 1; put(f.x + (hash3(i, j, 1) - .5) * f.w, p.S.yTop - u * f.len, f.z + (hash3(i, j, 2) - .5) * f.w, .35 + u * .5, .62, .64, .66); }
    }
    // 금빛 불티: 바닥에서 피어오름
    const G = K.sparks;
    for (let i = 0; i < G.n; i++) {
      const u = (t * G.rise + i / G.n) % 1, a = hash3(i, 7, 3) * Math.PI * 2, rad = Math.sqrt(hash3(i, 8, 3)) * K.r * .9;
      put(p.S.cx + K.hoard[0] * .5 + Math.cos(a) * rad, p.S.yBot + 2 + u * G.h, p.S.zc + Math.sin(a) * rad, .3 * (1 - u * .6), 1.6, 1.05, .35);
    }
    r.drawInstances(b, n, 1, true);
    // 층층 안개 (깊을수록 금빛)
    n = 0; const M = K.mist, mc = M.col, gc = M.gold;
    for (const m of p.mist) put(m.x + Math.sin(t * .1 + m.y) * 2, m.y, m.z, m.s, mc[0] + (gc[0] - mc[0]) * m.g, mc[1] + (gc[1] - mc[1]) * m.g, mc[2] + (gc[2] - mc[2]) * m.g);
    r.drawInstances(b, n, M.alpha, true);
    r.noShadowDraw = false;
  }
}
