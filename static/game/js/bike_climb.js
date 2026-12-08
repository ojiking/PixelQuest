// [bikeclimb] 보너스 스테이지 '대공동으로' — 챕터 6(대공동) 시작 전 (2026-12-06 사용자 요청, 결정 모음은 config.js BIKE_CLIMB 주석)
//  샷건(무한)을 든 주인공이 오토바이로 무너진 고가도로 오르막을 끝까지 올라, 높은 지대에 뚫린 대공동 구멍으로 뛰어듦
//  뒤 시점(이 스테이지만): 좌우로 피하며 쏘는 슈팅 게임 감각 — A/D 좌우 · W 가속 · S 감속 · J 샷건 · K 점프 · L 도발
//  피해는 위에서 굴러 내려오는 빨간 드럼통뿐(오토바이 체력 칸). 폭주족은 때리지 않고 옆·앞에서 알짱거림 → 쏴서 날려 버리면 골드
//  캐딜락 돌진(bonus.js)과 같은 자리(game.bonus)에 들어감: update · enemyAI · draw · shadows · hud · camTarget · view · end · skip
import { mat4, clamp, rand, randi } from './math.js';
import { BIKE_CLIMB as B, BIKE_BIOME, HEAT, ATTACKS, TRAPS } from './config.js';
import { Enemy } from './enemy.js';
import { getModel } from './models.js';
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { rgb, shadeC, mixC } from './env.js';
import { applyHit, buildHit } from './combat.js';
import { IS_MOBILE } from './touch.js';
import { CavernWeather } from './cavern_weather.js';   // [bikerain] 꼭대기 비·번개
import { buildPit, BikePit } from './bike_hole.js';   // [bikedive] 꼭대기 싱크홀·대공동
import { buildClouds, addLandmarks, fireSpot, planRoadside, BikeScene } from './bike_scene.js';   // [bikescene] 복셀 구름·불타는 도시·길 꾸미기

const M = mat4.create(), M2 = mat4.create(), IDENT = mat4.create();
const TOP = FACES[2], PX = FACES[0], NX = FACES[1], PZ = FACES[4], NZ = FACES[5];
const STEP = .25;   // 높이 표 간격(m)
const CH = 16;      // 메시 토막 길이(m)
const COL = {
  asphalt: [0x3c3a38, 0x42403d, 0x383634, 0x45423e], patch: 0x2e2c2a, crack: 0x262422, line: 0x8a7a48, gravel: 0x5e5850, oil: 0x2a2826,
  conc: [0x7a746c, 0x6e6860, 0x847e74, 0x726a62], concD: 0x5a554e, rebar: 0x6a3a26, stripe: [0xb0902a, 0x2a2624],
  ground: [0x4e4840, 0x544c42, 0x48423a], tower: [0x6e5a4c, 0x5e4c40, 0x7a6a5a, 0x646058, 0x7e5c46], win: 0x26221e, winLit: 0x8a6a3a,
  rock: [0x4a4038, 0x3e362e, 0x544a40], pit: 0x0e0a08, gold: [0xd8a840, 0xf0c860, 0xb8862a],
};
const pick = (a, h) => a[Math.floor(h * a.length) % a.length];
const h2 = (x, z, s = 0) => hash3(Math.floor(x * 4) + s * 31, 7 + s, Math.floor(z * 4));

// ---------------------------------------------------------------- 높이: 오르막 표 (x → y)
function makeClimb() {
  const L = B.length, x0 = -30, x1 = L + 80, n = Math.ceil((x1 - x0) / STEP), G = B.grade;
  const top0 = L - B.top;   // 꼭대기 평지 시작
  const raw = new Float32Array(n + 1);
  const grade = x => {
    if (x < B.flat0 || x >= top0) return 0;
    const ease = Math.min(1, (x - B.flat0) / 10, (top0 - x) / 8);   // 시작·끝은 부드럽게
    return ease * (G.min + (G.max - G.min) * (.5 + .5 * Math.sin((x - B.flat0) / G.wave * Math.PI * 2 - 1.2)));
  };
  for (let i = 1; i <= n; i++) raw[i] = raw[i - 1] + grade(x0 + (i - .5) * STEP) * STEP;
  const k = B.rise / raw[Math.floor((top0 - x0) / STEP)];
  for (let i = 0; i <= n; i++) raw[i] *= k;
  const at = x => { const f = (clamp(x, x0, x1) - x0) / STEP, i = Math.min(n - 1, Math.floor(f)); return raw[i] + (raw[i + 1] - raw[i]) * (f - i); };
  return { at, top0, topY: B.rise, holeX: L };
}

// ---------------------------------------------------------------- 메시
// 경사 윗면: quad(TOP)로 만든 뒤 앞쪽(x+) 두 꼭짓점의 높이를 바꿈
function slopeTop(mb, x0, x1, ya, yb, z0, z1, c) {
  mb.quad(TOP, x0, ya - 1, z0, x1 - x0, 1, z1 - z0, c, c, 0, null);
  const b = (mb.n - 4) * 3; mb.pos[b + 6 + 1] = yb; mb.pos[b + 9 + 1] = yb;
}
// 경사 옆면(z면): 아래 y0 고정, 위는 ya → yb
function slopeSide(mb, face, x0, x1, y0, ya, yb, z, c, c2 = c) {
  mb.quad(face, x0, y0, z, x1 - x0, Math.max(.01, ya - y0), 0, c, c2, 0, null);
  const b = (mb.n - 4) * 3, P = mb.pos;
  for (let i = 0; i < 4; i++) { const k = b + i * 3; if (P[k + 1] > y0 + 1e-4 && P[k] > x0 + 1e-4) P[k + 1] = yb + (P[k + 1] - ya); }
}
function deckColor(x, z, xi) {
  const h = h2(x, z), hh = h2(x * .25, z * .5, 3), Z = B.deck.z;
  if (z < Z[0] + .5 || z > Z[1] - .5) return h < .3 ? COL.gravel : pick(COL.conc, hh);   // 가장자리 띠
  for (const lz of [-.55, 2.05]) if (Math.abs(z + .25 - lz) < .26 && (xi & 6) < 4) return hh < .3 ? COL.patch : COL.line;   // 바랜 차선
  if (hh < .07) return COL.oil;
  if (h < .08) return COL.crack;
  if (hh > .9) return COL.patch;
  return pick(COL.asphalt, h);
}
function buildChunks(r, C, fires = []) {
  const map = new Map(), D = B.deck, Z = D.z;
  const at = x => { const k = Math.floor(x / CH); let c = map.get(k); if (!c) map.set(k, c = { x0: k * CH, mb: new MeshBuilder() }); return c.mb; };
  const holeX = C.holeX;
  // 상판·가드레일·상판 옆면·기둥
  for (let x = -24; x < holeX; x += .5) {
    const mb = at(x), xa = x, xb = Math.min(holeX, x + .5), ya = C.at(xa), yb = C.at(xb), xi = Math.floor(x * 2);
    for (let z = Z[0]; z < Z[1] - 1e-6; z += .5) { const v = rgb(deckColor(x, z, xi)); slopeTop(mb, xa, xb, ya, yb, z, z + .5, v); }
    // 가드레일 (좌우): 군데군데 부서져 철근만
    for (const [zr, face] of [[Z[0] - D.rail, PZ], [Z[1], NZ]]) {
      const seg = Math.floor(x / 2), broken = hash3(seg, zr > 0 ? 3 : 9, 41) < .12;
      const hh = broken ? .12 : D.railH, c = rgb(pick(COL.conc, h2(x, zr, 5))), cd = rgb(shadeC(pick(COL.conc, h2(x, zr, 6)), .82));
      slopeTop(mb, xa, xb, ya + hh, yb + hh, zr, zr + D.rail, c);
      slopeSide(mb, face, xa, xb, Math.min(ya, yb) - .05, ya + hh, yb + hh, face === PZ ? zr + D.rail : zr, cd, c);
      if (broken && (xi & 1)) mb.quad(TOP, xa + .1, ya, zr + .15, .06, .5, .06, rgb(COL.rebar));
      if (!broken && (xi % 8) === 0) mb.quad(face, xa, ya + hh * .45, face === PZ ? zr + D.rail + .002 : zr - .002, .5, .12, 0, rgb(COL.stripe[(xi >> 3) & 1]));   // 반사띠
    }
    // 상판 바깥 옆면 (두께) — 뒤 시점에선 가장자리 너머로 살짝 보임
    for (const [zz, face] of [[Z[0] - D.rail, NZ], [Z[1] + D.rail, PZ]]) {
      const c = rgb(COL.concD), c2 = rgb(pick(COL.conc, h2(x, zz, 8)));
      slopeSide(mb, face, xa, xb, Math.min(ya, yb) - D.slab, ya, yb, zz, c, c2);
    }
  }
  // 기둥: 땅(0)에서 상판 밑까지
  for (let x = 20; x < holeX - 6; x += 22) {
    const y = C.at(x) - D.slab, mb = at(x);
    if (y < 2) continue;
    for (const zc of [Z[0] + 1.2, Z[1] - 1.2]) {
      const c = rgb(pick(COL.conc, h2(x, zc, 2))), cd = rgb(shadeC(pick(COL.conc, h2(x, zc, 2)), .75));
      mb.quad(NX, x - .7, 0, zc - .7, 0, y, 1.4, cd); mb.quad(PZ, x - .7, 0, zc + .7, 1.4, y, 0, c); mb.quad(NZ, x - .7, 0, zc - .7, 1.4, y, 0, c);
    }
  }
  // 아래 땅(폐허 도시 바닥, y 0)
  for (let x = -24; x < (B.hole.dive ? C.top0 - 20 : holeX + 60); x += 4) for (let z = -60; z < 64; z += 4) {   // [bikedive] 싱크홀 아래는 비움
    const mb = at(x), c = rgb(pick(COL.ground, h2(x, z, 11)));
    mb.quad(TOP, x, -1, z, 4, 1, 4, c);
  }
  // 양옆 폐허 건물: 고가도로가 오를수록 지붕들이 발밑으로 (위쪽은 부서져 들쭉날쭉)
  for (let x = -20; x < holeX + 40; x += rand(7, 13)) for (const side of [-1, 1]) {
    if (Math.random() < .2) continue;
    if (B.hole.dive && x > C.top0 - 20) continue;   // [bikedive] 싱크홀 둘레는 비움
    const w = rand(6, 13), d = rand(6, 14), gap = rand(9, 28), z0 = side < 0 ? Z[0] - gap - d : Z[1] + gap;
    const yRoad = C.at(x + w / 2), H = Math.max(6, yRoad + rand(-14, 10) + (x > C.top0 - 30 ? -8 : 0));
    const mb = at(x), base = pick(COL.tower, Math.random());
    addTower(mb, x, z0, w, d, H, base);
    if (Math.abs(x - C.top0) > 30) fireSpot(fires, x, z0, H * .9, w, d);   // [bikescene] 불타는 건물
  }
  addLandmarks(at, C);   // [bikescene] 기울어진 마천루·끊어진 현수교
  if (!B.hole.show) return [...map.values()].map(c => ({ x0: c.x0, x1: c.x0 + CH, mesh: c.mb.build(r) }));   // 구멍·고원은 안 그림 (사용자 "박스안이 보여지기전에 끝내는게 나을거 같아") — 길은 꼭대기에서 안개 속으로 끝남
  // 꼭대기 고원: 구멍 둘레 높은 땅 (구멍 앞뒤로 넓게) + 구멍 안 벽·바닥(녹은 황금)
  const T = C.topY, hw = B.hole.w, hz0 = Z[0] - 8, hz1 = Z[1] + 8, deep = T - B.hole.depth;
  for (let x = C.top0 - 6; x < holeX + hw + 50; x += 2) for (let z = -70; z < 74; z += 2) {
    const inHole = x >= holeX && x < holeX + hw && z >= hz0 && z < hz1;
    const nearDeck = x < holeX && z > Z[0] - D.rail - 2 && z < Z[1] + D.rail + 2;
    if (inHole || nearDeck) continue;
    const ramp = x < C.top0 + 8 ? clamp((x - (C.top0 - 6)) / 14, 0, 1) : 1;   // 고원 가장자리는 낮게 시작해 오름
    const y = T - .05 - (1 - ramp) * 6 - (Math.abs(z) > 30 ? (Math.abs(z) - 30) * .25 : 0);
    const mb = at(x), c = rgb(h2(x, z, 13) < .1 ? pick(COL.gold, h2(x, z, 14)) : pick(COL.rock, h2(x, z, 12)));
    mb.quad(TOP, x, y - 1, z, 2, 1, 2, c);
    if (x === Math.floor(x) && x >= holeX - 2 && x < holeX && z >= hz0 && z < hz1) mb.quad(PX, x, deep, z, 2, y - deep, 2, rgb(COL.rock[1]));
  }
  { // 구멍 안: 네 벽(아래로 갈수록 어둡고 금빛) + 바닥
    const mb = at(holeX + 1);
    for (let y = deep; y < T; y += 2) {
      const k = (y - deep) / (T - deep), c = rgb(k < .35 ? mixC(COL.gold[1], COL.gold[2], k / .35) : mixC(COL.gold[2], COL.pit, Math.min(1, (k - .35) * 2.2))), cd = rgb(k < .35 ? COL.gold[2] : mixC(COL.rock[1], COL.pit, Math.min(1, (k - .35) * 2)));
      mb.quad(NX, holeX + hw, y, hz0, 0, 2, hz1 - hz0, c, cd);
      mb.quad(PZ, holeX, y, hz0, hw, 2, 0, c, cd);
      mb.quad(NZ, holeX, y, hz1, hw, 2, 0, c, cd);
      mb.quad(PX, holeX, y, hz0, 0, 2, hz1 - hz0, c, cd);
    }
    for (let x = holeX; x < holeX + hw; x += 2) for (let z = hz0; z < hz1; z += 2) mb.quad(TOP, x, deep - 1, z, 2, 1, 2, rgb(pick(COL.gold, h2(x, z, 15))));
  }
  return [...map.values()].map(c => ({ x0: c.x0, x1: c.x0 + CH, mesh: c.mb.build(r) }));
}
function addTower(mb, x, z0, w, d, H, base) {
  const c = rgb(base), cs = rgb(shadeC(base, .8)), ct = rgb(shadeC(base, .7)), win = rgb(COL.win);
  const steps = 3, sw = w / steps;
  for (let i = 0; i < steps; i++) {   // 부서진 윗부분: 칸마다 높이가 다름
    const h = H * (1 - Math.random() * .35 * (i === 1 ? 1 : .6)), xs = x + i * sw;
    mb.quad(NX, xs, 0, z0, 0, h, d, cs); mb.quad(PX, xs + sw, 0, z0, 0, h, d, cs);
    mb.quad(PZ, xs, 0, z0 + d, sw, h, 0, c); mb.quad(NZ, xs, 0, z0, sw, h, 0, c);
    mb.quad(TOP, xs, h - 1, z0, sw, 1, d, ct);
    for (let y = 2; y < h - 1.5; y += 2.2) for (let k = .6; k < d - .8; k += 1.6) {   // 창 줄 (도로 쪽 x 면)
      mb.quad(NX, xs - .002, y, z0 + k, 0, 1.1, .8, Math.random() < .04 ? rgb(COL.winLit) : win);
    }
    for (let y = 2; y < h - 1.5; y += 2.2) for (let k = .5; k < sw - .6; k += 1.6) {
      mb.quad(PZ, xs + k, y, z0 + d + .002, .8, 1.1, 0, win); mb.quad(NZ, xs + k, y, z0 - .002, .8, 1.1, 0, win);
    }
  }
}

// ---------------------------------------------------------------- 스테이지 (level.js Stage가 opts.bike이면 부름)
export function initBikeStage(stage, game) {
  const C = makeClimb();
  stage.bike = C; stage.L = B.length + B.hole.w;
  stage.biome = { ...BIKE_BIOME, light: JSON.parse(JSON.stringify(BIKE_BIOME.light)) };
  stage.elev = x => (x >= C.holeX ? C.topY - B.hole.depth : C.at(x));
  stage.deepY = () => (B.hole.dive ? -400 : -80);   // 높은 데서 내려다보는 땅이 칠흑으로 안 보이게
  stage.solid = new Map(); stage.solids = [];
  const m = new MeshBuilder(), k0 = rgb(0); m.quad(TOP, -40, -30, 0, 1, 1, 1, k0, k0, 0, null);
  stage.terrain = m.build(game.r);
  stage.envNear = []; stage.envFar = []; stage.envGround = []; stage.obstacles = []; stage.pitEdges = [];
  stage.hazardN = 0; stage.puddles = null; stage.lamps = [];
  stage.addSeg?.('open', 0, stage.L);
  stage.bikeFires = [];
  stage.bikeChunks = buildChunks(game.r, C, stage.bikeFires);
  stage.bikeClouds = buildClouds(game.r, C);   // [bikescene]
  stage.bikeRoad = planRoadside(C);
  if (B.hole.dive) stage.bikePit = buildPit(game.r, C);   // [bikedive]
}

// ---------------------------------------------------------------- 보너스 스테이지 본체
export class BikeClimb {
  constructor(game, from) {
    this.g = game; this.from = from; this.kind = 'bike';
    this.noLeash = true;
    const S = B.speed, C = game.stage.bike;
    this.C = C;
    this.car = { x: B.start, z: .75, y: C.at(B.start), v: S.base * .6, vz: 0, hop: 0, vy: 0, hp: B.bike.hp, wreck: false, flash: 0, fxT: 0, air: false, lastV: 0 };
    this.stat = { kills: 0, drums: 0, hits: 0, chain: 0, streak: 0, best: 0, taunts: 0, escaped: 0, types: {} };
    this.streakT = 0; this.gunCd = .3; this.recoil = 0; this.pumpT = -1; this.ammo = B.gun.mag; this.reloadT = 0; this.taunt = 0; this.tauntCd = 0;
    this.drums = []; this.drumT = 2; this.bikerT = 1.2; this.flyers = [];
    this.scrap0 = game.run.scrap; this.reason = null; this.endT = -1; this.done = false; this.launched = false;
    this.cz = .75; this.cy = this.car.y;
    this.log = { shots: 0, kills: 0, drumHit: 0, drumShot: 0, chain: 0, taunt: 0, jump: 0, overDrum: 0 };   // 테스트 확인용
    const p = game.player;
    p.mounted = true; p.weapon = { type: 'shotgun', dur: 999 }; p.revving = false;
    if (game.bot) game.bot.hidden = true;   // 뒤 시점에서 주인공을 가리지 않게 펄리수·전갈은 이번 스테이지만 쉼
    // [bikerain] 꼭대기에 가까워지면 비·번개 (챕터 6 대공동의 비와 이어짐) — 뒤 시점이라 빗줄기 상자는 카메라 앞쪽, 번개는 먼 앞 하늘
    this.weather = new CavernWeather({ at: x => this.rainK(x), box: { x: [-6, 26], z: [-9, 11] }, boltSize: 2.2, every: [3.5, 8], bolt: w => ({ x: w.camX + rand(60, 110), z: rand(-60, 60), y0: w.camY + rand(30, 40), len: rand(26, 40) }) });
    this.scene = new BikeScene(game, C, game.stage);   // [bikescene]
    this.pit = game.stage.bikePit ? new BikePit(game.stage.bikePit) : null;   // [bikedive]
    this.wg = { camX: 0, camY: 0, floorAt: (x, z) => (z > B.deck.z[0] && z < B.deck.z[1] && x < C.holeX ? C.at(x) : -100) };
    this.mood0 = JSON.parse(JSON.stringify(game.stage.biome)); game.stage.biome = JSON.parse(JSON.stringify(game.stage.biome));
  }
  rainK(x) { const R = B.rain, t0 = this.C.top0; return clamp((x - (t0 - R.from)) / (R.from - R.full), 0, 1); }
  // 비 세기만큼 하늘·안개·빛을 잿빛 비구름으로 + 번개 번쩍임
  rainTick(dt) {
    this.scene.update(dt); this.pit?.update(dt);
    const c = this.car, w = this.wg; w.camX = c.x; w.camY = c.y;
    this.weather.update(dt, w);
    const k = this.rainK(c.x), f = this.weather.flash, M0 = this.mood0, MR = B.rain.mood, bi = this.g.stage.biome;
    const mix = (a, b, out) => { for (let i = 0; i < 3; i++) out[i] = (a[i] + (b[i] - a[i]) * k) * (1 + f * .9); };
    mix(M0.sky, MR.sky, bi.sky); mix(M0.fog, MR.fog, bi.fog);
    const G = B.scene.glow, gk = clamp(1 - (this.C.top0 - c.x) / G.from, 0, 1) * G.k;   // [bikescene] 꼭대기 너머 대공동의 금빛이 하늘에 번짐
    for (let i = 0; i < 3; i++) bi.sky[i] += (G.sky[i] - bi.sky[i]) * gk;
    for (const key of ['sky', 'ground', 'sun']) mix(M0.light[key], MR.light[key], bi.light[key]);
    if (this.pit) {   // [bikedive] 싱크홀에 다가가면 안개가 금빛을 띠고 멀어짐 (깊은 바닥이 보이게) · 뛰어든 뒤 더
      const PF = B.pit.fog, pk = clamp(1 - (this.C.holeX - c.x) / PF.from, 0, 1) * (this.launched ? 1 : PF.pre);
      for (let i = 0; i < 3; i++) bi.fog[i] += (PF.col[i] - bi.fog[i]) * pk;
      bi.fogNear = BIKE_BIOME.fogNear + (PF.near - BIKE_BIOME.fogNear) * pk; bi.fogFar = BIKE_BIOME.fogFar + (PF.far - BIKE_BIOME.fogFar) * pk;
    }
  }
  get biker() { return null; }
  camTarget() { return this.car.x + 6; }
  // 뒤 시점 카메라 (game.render가 씀): 오토바이 뒤·위에서 앞 오르막을 봄
  view(dt) {
    const c = this.car, K = B.cam, g = this.g;
    this.cz += (c.z * K.follow + .75 * (1 - K.follow) - this.cz) * Math.min(1, (dt || .016) * K.resp);
    const fy = this.C.at(c.x);
    this.cy += (fy - this.cy) * Math.min(1, (dt || .016) * K.resp);
    if (this.launched && B.hole.dive) {   // [bikedive] 구멍 가장자리에서 뛰어들어 대공동을 내려다봄: 카메라가 오토바이를 따라 아래로 숙임
      this.launchT = (this.launchT || 0) + (dt || .016);
      this.diveK = Math.min(1, (this.diveK || 0) + (dt || .016) * B.hole.diveRate);
      this.fade = clamp((this.launchT - B.hole.diveFadeDelay) / B.hole.fade, 0, 1);
      const k = this.diveK, V = B.hole.cam, e = k * k * (3 - 2 * k);   // 오토바이 뒤·위에 붙어 따라 떨어지며 점점 발밑(대공동 바닥)을 내려다봄
      this.dofOn = true;   // [dofwide] 뛰어드는 동안 대공동 원경 흐림 (초점 = 오토바이)
      return { focus: [c.x, c.y, c.z], eye: [c.x - K.back + (K.back - V.back) * e, c.y + K.up + (V.up - K.up) * e, this.cz], look: [c.x + K.ahead + (V.ahead - K.ahead) * e, c.y + K.lookUp - V.down * e, this.cz] };
    }
    this.dofOn = false;
    if (this.launched) {   // 꼭대기 고개에서 하늘로 튀어 오름: 구멍 안은 보여 주지 않고 하늘을 올려다보며 암전 (사용자 "박스안이 보여지기전에 끝내는게 나을거 같아")
      this.launchT = (this.launchT || 0) + (dt || .016);
      this.fade = clamp((this.launchT - B.hole.fadeDelay) / B.hole.fade, 0, 1);
      const ey = Math.max(this.ly0 + K.up, c.y + K.up * .6);
      return { eye: [c.x - K.back, ey, this.cz], look: [c.x + K.ahead, ey + 2 + this.launchT * 4, this.cz] };
    }
    const ax = c.x + K.ahead, ay = this.C.at(Math.min(ax, this.C.holeX - 1));
    const TL = B.pit.tilt, tk = this.pit ? clamp(1 - (this.C.holeX - c.x) / TL.from, 0, 1) : 0;   // [bikedive] 구멍 앞에서 내려다봄
    this.dofOn = tk > B.pit.dofTilt;   // [dofwide] 구멍 앞에서 내려다볼 때부터 대공동 원경 흐림
    return { focus: [c.x, c.y, c.z], eye: [c.x - K.back, this.cy + K.up + TL.up * tk, this.cz], look: [ax, (ay + this.cy) / 2 + K.lookUp - TL.down * tk, this.cz * .9 + .75 * .1] };
  }

  update(dt) {
    this.rainTick(dt);   // [bikerain]
    const g = this.g, c = this.car, S = B.speed, inp = g.input, live = !this.done && !this.reason && !c.wreck;
    // ---- 운전: W 가속 · S 감속 · A/D 좌우 (뒤 시점: 화면 오른쪽 = +z)
    const thr = live ? -inp.axisZ() : 0, steer = live ? inp.axisX() : 0;
    let target = c.wreck ? 0 : S.base;
    if (thr > .2) target = S.base + (S.boost - S.base) * Math.min(1, thr);
    else if (thr < -.2) target = S.base - (S.base - S.brake) * Math.min(1, -thr);
    if (this.launched) target = c.v;
    c.v += clamp(target - c.v, -(target > c.v ? S.accel : S.decel) * dt, (target > c.v ? S.accel : S.decel) * dt);
    c.vz += (steer * S.steer - c.vz) * Math.min(1, dt * S.steerResp);
    c.x += c.v * dt;
    c.z = clamp(c.z + c.vz * dt, B.bike.z[0], B.bike.z[1]);
    g.camX = this.camTarget();   // 화면 판정(그리기 제외 범위)이 오토바이를 늦게 따라가 주인공이 빠지지 않게 바로 붙임
    // ---- 점프 (K) · 구멍으로 뛰어듦
    const fy = this.launched ? -1e9 : this.C.at(Math.min(c.x, this.C.holeX - .01));
    if (live && inp.pressed('KeyK') && (!c.air || (c.bounceN > 0 && c.hop < .35))) { c.air = true; c.vy = B.hop.vy; c.bounceN = 0; this.log.jump++; g.sfx?.('jump'); g.debris.puff(c.x - .6, fy + .1, c.z, [0x8a7c66, 0x6e6452], 6, 1.2, .14, .4, -0.1); }
    if (!this.launched && !this.reason && c.x >= (B.hole.dive ? this.C.holeX - .3 : this.C.top0 + B.hole.at)) this.launch();
    if (c.air || this.launched) {
      c.vy -= B.hop.g * (this.launched ? (B.hole.dive ? B.hole.diveG : B.hole.lift) : 1) * dt; c.y += c.vy * dt;   // 고개에서 튀어 오를 땐 하늘로 길게 날아오름
      if (!this.launched && c.y <= fy && c.vy < 0) { c.y = fy; if (-c.vy > B.hop.bounceMin) { c.vy = -c.vy * B.hop.bounce; c.bounceN = (c.bounceN || 0) + 1; } else { c.air = false; c.vy = 0; c.bounceN = 0; } g.shake?.(.12); g.debris.puff(c.x, fy + .1, c.z, [0x8a7c66, 0x6e6452], 8, 1.6, .14, .4, -0.1); }
    } else c.y = fy;
    c.hop = this.launched ? 0 : Math.max(0, c.y - fy);
    if (c.flash > 0) c.flash -= dt;
    if (this.streakT > 0 && (this.streakT -= dt) <= 0) this.stat.streak = 0;
    // ---- 샷건 (J, 무한) · 도발 (L)
    this.gunCd -= dt; this.tauntCd -= dt; this.recoil = Math.max(0, this.recoil - dt); this.taunt = Math.max(0, this.taunt - dt);
    if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) { this.reloadT = 0; this.ammo = B.gun.mag; this.log.reloads = (this.log.reloads || 0) + 1; }   // [bikereload] 재장전 끝
    if (live && inp.held('KeyJ') && this.gunCd <= 0 && this.taunt <= 0 && this.reloadT <= 0) this.fire();
    if (this.pumpT >= 0 && (this.pumpT -= dt) < 0) g.shellEject(g.player);
    if (live && inp.pressed('KeyL') && this.tauntCd <= 0) this.doTaunt();
    this.seat(dt);
    this.exhaust(dt);
    // ---- 드럼통·폭주족
    if (live && !this.launched) { this.spawnDrums(dt); this.spawnBikers(dt); }
    this.updateDrums(dt);
    this.updateFlyers(dt);
    for (const it of g.items) if (!it.remove && it.kind === 'scrap' && Math.abs(it.x - c.x) < 2.5 && Math.abs(it.z - c.z) < 2.5) { it.remove = true; g.collectScrap(it.value); }
    for (const e of g.enemies) if (!e.remove && (e.x < c.x - 12 || e.x > c.x + 70)) { if (!e.dead && e.x > c.x) this.stat.escaped++; e.dead = true; e.remove = true; }
    if (this.endT >= 0 && (this.endT -= dt) < 0) this.end();
  }

  // 주인공: 오토바이 위 (actor.js 오토바이 탑승 자세 + 샷건 든 팔)
  seat(dt) {
    const p = this.g.player, c = this.car;
    p.x = c.x; p.z = c.z; p.y = c.y; p.groundY = this.launched ? this.C.topY : c.y - c.hop; p.floor = p.groundY;
    p.vx = c.v; p.vy = p.vz = 0; p.grounded = !c.air; p.facing = 1; p.hidden = false; p.invuln = 1; p.mounted = !c.wreck;
    p.fall = 0; p.lowered = 0; p.hopLift = 0; p.flip = 0; p.spin = 0;
    p.revving = c.v > B.speed.base + 1.5;
    p.lean = -c.vz * .05;
    if (p.state !== 'idle') p.setState('idle');
    p.pose(dt);
    const P = p.parts, k = this.recoil / B.gun.recoil;
    if (this.taunt > 0) {   // 도발: 샷건을 하늘로 치켜듦
      const u = Math.sin(Math.min(1, this.taunt / B.taunt.dur) * Math.PI);
      P.armF.rz = 1.2 + 1.9 * u; P.handF.rz = .2; p.grip = -1.2; P.head.rz = .25 * u; P.torso.rz = .1 * u;
    } else if (this.reloadT > 0) {   // [bikereload] 재장전: 총을 몸 앞으로 당겨 세우고 탄을 밀어 넣듯 까딱임
      const u = Math.sin(Math.min(1, (B.gun.reload - this.reloadT) / .2) * Math.PI / 2) * Math.sin(Math.min(1, this.reloadT / .2) * Math.PI / 2);
      P.armF.rz = 1.62 - .9 * u + .12 * Math.sin(this.reloadT * 22) * u; P.handF.rz = .05; p.grip = -1.75 + 1.1 * u; P.armF.rx = 0; P.handF.rx = 0; P.head.rz = -.15 * u;
    } else {   // 앞으로 겨눔 (한 손 사격, 다른 손은 핸들) — 쏘면 총구가 튐
      P.armF.rz = 1.62 + .45 * k; P.handF.rz = .05; p.grip = -1.75 + .25 * k;
      P.armF.rx = 0; P.handF.rx = 0;   // [bikeaim] 총구가 정면(길 앞)을 보게 — 몸 바깥으로 벌린 팔(rx)을 펴서 오른쪽 위로 비껴 보이지 않게 (사용자 "총구의 위치를 정면을 가르치도록")
    }
  }

  fire() {
    const g = this.g, c = this.car, p = g.player, G = B.gun;
    this.gunCd = G.cd; this.recoil = G.recoil; this.pumpT = .2; this.log.shots++;
    if (--this.ammo <= 0) this.reloadT = G.reload;   // [bikereload] 다 쏘면 재장전
    const tip = p.weaponTip ? p.weaponTip(1.1) : [c.x + 1, c.y + 1.3, c.z];
    g.muzzleFlash(tip, 1);
    const inCone = (x, z) => { const dx = x - c.x; return dx > G.near && dx < G.range && Math.abs(z - c.z) < G.w0 + (G.w1 - G.w0) * dx / G.range; };
    // 드럼통이 먼저 (가까운 것)
    for (const d of this.drums) if (!d.dead && inCone(d.x, d.z)) { this.drumBoom(d, 'shot'); }
    const foes = g.enemies.filter(e => !e.dead && !e.remove && inCone(e.x, e.z)).sort((a, b) => a.x - b.x).slice(0, G.max);
    for (const e of foes) this.blast(e);
    if (!foes.length) for (let i = 0; i < 6; i++) g.debris.spawn(c.x + rand(6, 13), this.C.at(c.x + 9) + .05, c.z + rand(-1.5, 1.5), 0, rand(1, 3), 0, .5, .46, .4, .06, .5, 1);   // 빗나간 산탄: 길에 흙먼지
  }
  // 폭주족을 쏨: 오토바이는 빙글빙글 날아가 떨어지며 폭발, 몸은 산탄에 부서짐 (일반 전투와 같은 피해 처리 — 부위 절단·피)
  blast(e, label = B.bikers.label, v = B.bikers.scrap) {
    const g = this.g, p = g.player;
    if (e.mounted) { e.mounted = false; this.flyers.push({ model: 'moto', x: e.x + .2, y: e.y + .35, z: e.z, vx: Math.max(4, e.vx * .7), vy: rand(5, 8), vz: rand(-2.5, 2.5), a: 0, wa: rand(8, 13), b: 0, wb: rand(-5, 5) }); }
    const h = buildHit(p, ATTACKS.shotgun, e);
    applyHit(g, e, { ...h, dmg: Math.max(h.dmg, e.hp + 20), dir: 1, knock: 13, launch: 5 });
    e.vx += this.car.v * .6;
    this.stat.kills++; this.log.kills++; this.stat.types[e.type] = (this.stat.types[e.type] || 0) + 1;
    this.stat.streak = this.streakT > 0 ? this.stat.streak + 1 : 1; this.streakT = B.bikers.streakTime; this.stat.best = Math.max(this.stat.best, this.stat.streak);
    this.award(e.x, e.y + 2.2, e.z, label, v, this.stat.streak);
  }
  award(x, y, z, label, v, streak = 0) {
    const g = this.g, n = Math.max(1, Math.round(v * g.stats.player.scrapMul * (1 + HEAT.scrap * g.heat)));
    g.run.scrap += n;
    g.texts.add(x, y, z, `${label} +${n}${streak >= 3 ? ` · ${streak}연속` : ''}`, 'coin');
    for (let i = 0; i < 3 + n; i++) g.debris.spawn(x, y - .4, z, rand(-1.2, 1.2) + this.car.v * .5, rand(3, 5.5), rand(-.6, .6), 1, .84, 0, .09, .7, .8);
    g.sfx?.('coin');
  }

  // 도발 (L): 샷건을 하늘로 치켜들고 고함 → 근처 폭주족이 화나서 바로 앞으로 몰려옴 + 뒤에서 더 옴
  doTaunt() {
    const g = this.g, c = this.car, T = B.taunt, p = g.player;
    this.taunt = T.dur; this.tauntCd = T.cd; this.stat.taunts++; this.log.taunt++;
    g.texts.add(c.x, c.y + 2.6, c.z, pick(['덤벼!', '따라와 봐!', '느림보들!', '이리 와!'], Math.random()), 'item');
    const tip = p.weaponTip ? p.weaponTip(1.1) : [c.x, c.y + 2, c.z];
    g.debris.sparks(tip[0], tip[1] + .3, tip[2], 0xfff3a0, 10, 4); g.flashLight(tip[0], tip[1] + .5, tip[2], { r: 4, k: 1.2, life: .08 });
    if (!g.recHit?.('shotgun')) g.sfx?.('shot');
    for (const e of g.enemies) if (!e.dead && e.road && Math.abs(e.x - c.x) < T.r) { e.road.angry = T.angry; e.road.life = Math.max(e.road.life, T.angry + 1); }
    for (let i = 0; i < T.call; i++) this.spawnBiker(true);
  }

  // ---------------- 폭주족 (때리지 않음 — 보너스 점수)
  spawnBikers(dt) {
    if ((this.bikerT -= dt) > 0) return;
    this.bikerT = rand(...B.bikers.every);
    if (this.g.enemies.filter(e => !e.dead && e.road).length >= B.bikers.max) return;
    this.spawnBiker(Math.random() < B.bikers.behind);
  }
  spawnBiker(behind) {
    const g = this.g, c = this.car, K = B.bikers;
    const x = behind ? c.x - rand(8, 10) : c.x + rand(26, 34), z = rand(B.bike.z[0], B.bike.z[1]);
    const e = new Enemy(g, 'biker', x, z);
    e.facing = 1; e.weapon = null; e.y = this.C.at(x);
    e.road = { slot: rand(...K.slot), tz: z, t: 0, life: rand(...K.life), angry: 0, leave: false };
    e.vx = behind ? c.v + 6 : c.v * .55;
    g.actors.push(e); g.enemies.push(e);
    return e;
  }
  enemyAI(e, dt) {
    const c = this.car, K = B.bikers, R = e.road;
    if (!R) { e.vx = 0; e.vz = 0; return; }
    R.t -= dt; R.life -= dt; R.angry = Math.max(0, R.angry - dt);
    if (R.life <= 0 && !R.angry) R.leave = true;
    if (R.t <= 0) { R.t = rand(.8, 1.8); R.tz = R.angry ? clamp(c.z + rand(-.9, .9), B.bike.z[0], B.bike.z[1]) : clamp(rand(B.bike.z[0], B.bike.z[1]), B.bike.z[0], B.bike.z[1]); }
    const want = c.x + (R.angry ? 4.5 + Math.sin(this.g.time * 2 + e.x) * 1 : R.slot);
    e.vx = R.leave ? c.v + 7 : c.v + clamp((want - e.x) * 1.4, -5, 7);
    e.vz = clamp((R.tz + Math.sin(this.g.time * 1.7 + R.slot) * K.weave * .3 - e.z) * 2.2, -3.5, 3.5);
    e.state = 'walk'; e.facing = 1; e.revving = e.vx > c.v + 2;
    if (Math.random() < dt * 20) this.g.debris.puff(e.x - .9, e.y + .3, e.z, [0x6a6662, 0x8a8682], 1, 1.2, .12, .5, -0.1);
  }

  // ---------------- 굴러 내려오는 빨간 드럼통 (유일한 피해)
  spawnDrums(dt) {
    if ((this.drumT -= dt) > 0) return;
    const D = B.drums, c = this.car;
    this.drumT = rand(...D.every) * (c.x < 40 ? 1.5 : 1);
    if (this.drums.filter(d => !d.dead).length >= D.max) return;
    const lanes = [-2.1, .75, 3.6], x = Math.min(this.C.holeX - 4, c.x + D.ahead);
    if (x < c.x + 20) return;
    const li = randi(0, 2), two = Math.random() < D.pair;
    for (const k of two ? [li, (li + randi(1, 2)) % 3] : [li]) {
      const z = clamp(lanes[k] + rand(-.5, .5), B.bike.z[0], B.bike.z[1]);
      const hop = Math.random() < D.hopper.p;   // [bikehop] 통통 높이 튀며 오는 드럼통
      this.drums.push({ x: x + rand(-2, 2), z, y: this.C.at(x) + D.r, vx: -rand(...(hop ? D.hopper.speed : D.speed)), vy: hop ? rand(...D.hopper.vy) : 0, spin: rand(0, 6), dead: false, hop });
    }
  }
  updateDrums(dt) {
    const g = this.g, c = this.car, D = B.drums;
    for (const d of this.drums) {
      if (d.dead) continue;
      d.x += d.vx * dt; d.spin += -d.vx / D.r * dt;
      const fy = this.C.at(d.x) + D.r;
      if (d.y > fy + .01 || d.vy > 0) { d.vy -= 20 * dt; d.y += d.vy * dt; if (d.y <= fy) { const fast = d.vy < -5; d.y = fy; d.vy = d.hop ? rand(...D.hopper.vy) : Math.random() < D.bounce ? rand(...D.bounceVy) : 0; d.squash = fast ? .35 : .15; if (fast) g.debris.puff(d.x, fy - D.r + .05, d.z, [0x8a7a64, 0x6e604e, 0x9c8c74], D.hopper.dust, .9, .16, .5, -1); } }
      if (d.squash) d.squash = Math.max(0, d.squash - dt * 2.2);
      if (d.hop) d.tumble = (d.tumble || 0) + (d.y > fy + .05 ? D.hopper.tumble * dt : 0);   // 공중제비
      else { d.y = fy; if (Math.random() < dt * D.bounce * 2) d.vy = rand(...D.bounceVy); }
      // 오토바이와 부딪힘 (점프로 높이 뜨면 밑으로 지나감)
      const rel = d.x - c.x, crossed = d.rel > 0 && rel < 0; d.rel = rel;   // 프레임이 길어도 지나쳐 버리지 않게 (앞 → 뒤로 넘어간 것도 부딪힘)
      if (!c.wreck && !this.launched && (Math.abs(rel) < B.bike.len / 2 + D.r || crossed) && Math.abs(d.z - c.z) < B.bike.wid / 2 + D.r) {
        // 너그럽게: 넘기 시작할 때 이미 뛰어올라 있거나(오르는 중) 충분히 높으면 이 드럼통은 끝까지 밑으로 지나감
        if (d.over || c.hop > B.hop.clear || (c.air && c.vy > 0 && !c.bounceN) || (d.y - D.r - this.C.at(d.x)) - c.hop > .9) {   /* 드럼통이 크게 튀어 오토바이 위로 넘어간 때만 (오르막이라 앞 바닥이 높은 건 빼고 제 바닥 기준) */ if (!d.over) { d.over = true; this.log.overDrum++; } continue; }
        this.drumBoom(d, 'hit');
        continue;
      }
      // 폭주족과 부딪힘 → 휘말려 터짐
      for (const e of g.enemies) if (!e.dead && e.road && Math.abs(d.x - e.x) < 1 && Math.abs(d.z - e.z) < .75) { this.drumBoom(d, 'chain'); break; }
      if (d.x < c.x - 10) d.dead = true;
    }
    this.drums = this.drums.filter(d => !d.dead);
  }
  drumBoom(d, why) {
    const g = this.g, c = this.car;
    this.log.lastBoom = why;
    d.dead = true;
    mat4.identity(M); mat4.translate(M, d.x, d.y - B.drums.r, d.z);
    g.debris.burst(getModel(g.r, 'barrel').voxels, M, { frac: .6, size: .12, spread: 5 });
    // 폭발: 주인공 편은 안 다침 → 휘말린 폭주족은 산탄과 같은 방식으로 날아감
    const near = g.enemies.filter(e => !e.dead && e.road && Math.hypot(e.x - d.x, (e.z - d.z) * 1.2) < TRAPS.barrel.radius);
    g.explode(d.x, d.z, TRAPS.barrel.radius, 0, null, 'hero');
    for (const e of near) { this.blast(e, '드럼통에 휘말림', B.drums.scrapChain); this.stat.chain++; this.log.chain++; }
    if (why === 'shot') { this.stat.drums++; this.log.drumShot++; this.award(d.x, d.y + 1.4, d.z, '드럼통 명중', B.drums.scrapShot); }
    if (why === 'hit') {
      this.log.drumHit++; this.stat.hits++; this.log.hitAt = { air: c.air, hop: +c.hop.toFixed(2), vy: +c.vy.toFixed(2), dx: +(d.x - c.x).toFixed(2) };
      c.hp--; c.v *= B.drums.slow; c.flash = .2; g.shake(.7);
      g.texts.add(c.x + 1.2, c.y + 2.4, c.z, `드럼통 · 오토바이 ${Math.max(0, c.hp)}/${B.bike.hp}`, 'hurt');
      if (c.hp <= 0) this.wreck();
    }
  }
  wreck() {
    const g = this.g, c = this.car;
    c.wreck = true; c.hp = 0;
    g.player.mounted = false;
    this.flyers.push({ model: 'moto', x: c.x, y: c.y + .4, z: c.z, vx: c.v * .5, vy: 6, vz: rand(-1, 1), a: 0, wa: 9, b: 0, wb: 2 });
    g.texts.add(c.x, c.y + 2.8, c.z, '오토바이 대파', 'hurt');
    this.finish('wreck', B.wreckDelay);
  }
  // 꼭대기 끝: 구멍 가장자리에서 튀어 올라 대공동으로 뛰어듦
  launch() {
    const g = this.g, c = this.car;
    this.launched = true; this.ly0 = c.y; this.launchT = 0; this.diveK = 0; this.fade = 0; c.air = true; c.vy = B.hole.dive ? B.hole.diveVy : B.hole.launch; c.v = Math.max(c.v, B.speed.base);
    for (const e of g.enemies) if (!e.dead) { e.dead = true; e.remove = true; }
    this.drums.length = 0;
    g.slowmo(1.2, .45);
    g.banner('대공동으로!', 1.6);
    if (B.hole.dive) this.pit?.burst(c, B.hop.g * B.hole.diveG);   // [bikedrop] 상판 조각·돌이 같이 떨어짐
    this.finish('finish', B.hole.dive ? B.hole.diveEndT : B.hole.endT);
  }
  finish(reason, delay) {
    if (this.reason) return;
    this.reason = reason; this.endT = delay;
    if (reason === 'finish') { const c = this.car; this.award(c.x, c.y + 2.6, c.z, '대공동 도착', B.scrap.finish); }
  }
  end() {
    if (this.done) return;
    const g = this.g;
    this.done = true; g.running = false;
    const p = g.player; p.mounted = false; p.weapon = null; p.invuln = 0; p.revving = false;
    if (g.bot) g.bot.hidden = false;
    const r = { kind: 'bike', kills: this.stat.kills, drums: this.stat.drums, hits: this.stat.hits, chain: this.stat.chain, best: this.stat.best, taunts: this.stat.taunts,
      types: { ...this.stat.types }, wreck: this.reason === 'wreck', scrap: Math.max(0, Math.round(g.run.scrap - this.scrap0)), reason: this.reason, crates: 0, barrels: this.stat.hits };
    g.run.bonusResult = r;
    const next = () => { if (this.from === 'lab') g.hooks.onBonusEnd?.(r); else g.hooks.onBonusDone?.(r); };
    if (this.reason !== 'skip' && g.hooks.onBonusResult) g.hooks.onBonusResult(r, next); else next();
  }
  skip() { if (!this.done) { this.reason ??= 'skip'; this.end(); } }

  exhaust(dt) {
    const g = this.g, c = this.car;
    if ((c.fxT -= dt) > 0) return;
    c.fxT = .05;
    if (!c.air && c.v > 3) g.debris.puff(c.x - .9, c.y + .1, c.z, [0x8a7c66, 0x6e6452], 1, .8 + c.v * .05, .12, .4, -0.15);
    if (Math.random() < .5) g.debris.puff(c.x - 1.0, c.y + .35, c.z - .15, [0x5a5856, 0x7a7672], 1, .5, .1, .6, -0.3);
    if (c.hp < B.bike.hp || c.wreck) g.debris.puff(c.x + .4, c.y + .7, c.z, c.wreck ? [0x2a2826, 0x3a3836, 0xff8a1f] : [0x6a6662, 0x8a8682], 1, 1, .14, .8, -0.6);
    if (c.x > this.C.holeX - 90 && Math.random() < .5) g.debris.spawn(this.C.holeX + rand(0, B.hole.w), this.C.topY + rand(-2, 1), rand(-6, 8), 0, rand(2, 4), 0, 1, .82, .35, .07, 1.6, -0.1);   // 구멍에서 피어오르는 금빛 (멀리서도 목적지가 보이게)
    if ((B.hole.show || B.hole.dive) && this.launched && Math.random() < .6) g.debris.spawn(this.C.holeX + rand(0, B.hole.w), this.C.topY - rand(4, 30), rand(-3, 6), 0, rand(3, 6), 0, 1, .8, .3, .06, 1.2, -0.2);   // 구멍 안 금빛 반짝임
  }
  updateFlyers(dt) {
    const g = this.g;
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.vy -= 22 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.a += f.wa * dt; f.b += f.wb * dt;
      if (Math.random() < dt * 40) g.debris.puff(f.x, f.y, f.z, [0x3a3836, 0x555350, 0xff8a1f], 1, .6, .14, .6, -0.3);
      const fy = g.floorAt(f.x, f.z);
      if (f.y <= fy + .35 && f.vy < 0) {
        mat4.identity(M); mat4.translate(M, f.x, fy + .4, f.z);
        g.debris.burst(getModel(g.r, f.model).voxels, M, { frac: .7, size: .12, spread: 5 });
        const near = g.enemies.filter(e => !e.dead && e.road && Math.hypot(e.x - f.x, (e.z - f.z) * 1.2) < TRAPS.moto.radius);
        g.explode(f.x, f.z, TRAPS.moto.radius, 0, null, 'hero');
        for (const e of near) { this.blast(e, '연쇄 폭발', B.drums.scrapChain); this.stat.chain++; this.log.chain++; }
        this.flyers.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------- 그리기
  draw(r) {
    const c = this.car, x0 = c.x - 14, x1 = c.x + 230;
    for (const ch of this.g.stage.bikeChunks) if (ch.x1 > x0 && ch.x0 < x1) r.drawMesh(ch.mesh, IDENT, null, 8, 1, null, true);   // 핏자국이 묻는 바닥 (game.render의 지형과 같은 방식)
    const bm = getModel(r, 'barrel');
    for (const d of this.drums) {
      const q = d.squash || 0;   // [bikehop] 땅에 닿으면 납작 찌그러졌다 펴짐 + 공중제비 (보기 좋으라고)
      mat4.identity(M); mat4.translate(M, d.x, d.y - q * B.drums.r, d.z); if (q) mat4.scale(M, 1 + q * .6, 1 - q, 1 + q * .6);
      mat4.rotateX(M, d.tumble || 0); mat4.rotateZ(M, d.spin); mat4.rotateX(M, Math.PI / 2); mat4.translate(M, 0, -.45, 0);
      r.drawMesh(bm.mesh, M);
    }
    if (c.wreck) { mat4.identity(M); mat4.translate(M, c.x, c.y, c.z); r.drawMesh(getModel(r, 'moto').mesh, M, [.1, .08, .06, .5]); }
    for (const f of this.flyers) {
      mat4.identity(M2); mat4.translate(M2, f.x, f.y, f.z); mat4.rotateZ(M2, -f.a); mat4.rotateX(M2, f.b);
      r.drawMesh(getModel(r, f.model).mesh, M2);
    }
    this.pit?.draw(r, c, this.weather.flash);   // [bikedive] 싱크홀·대공동
    this.scene.draw(r, c, this.weather.flash);   // [bikescene] 구름·불꽃·연기·가로등·금빛
    this.weather.draw(r, this.wg);   // [bikerain] 비·번개 (반투명이라 맨 끝)
  }
  shadows(add) {
    const c = this.car;
    if (!c.wreck) add(c.x, c.z, .6, c.y - c.hop);
    for (const d of this.drums) add(d.x, d.z, .45, d.y - B.drums.r);
  }
  followHp() { const c = this.car; return this.done || c.wreck ? null : { x: c.x, y: c.y, z: c.z + .9, hp: Math.max(0, c.hp), max: B.bike.hp }; }
  hud() {
    const c = this.car;
    return { hp: Math.max(0, c.hp), max: B.bike.hp, kills: this.stat.kills, crates: 0, barrels: this.stat.hits, streak: this.stat.streak,
      prog: clamp((c.x - B.start) / (this.C.holeX - B.start), 0, 1), biker: null, scrap: Math.max(0, Math.floor(this.g.run.scrap - this.scrap0)), speed: c.v,
      title: `보너스 스테이지 · 대공동으로 · 높이 ${Math.round(c.y)} m`,
      line: `${this.reloadT > 0 ? '재장전…' : '탄 ' + '●'.repeat(this.ammo) + '○'.repeat(B.gun.mag - this.ammo)} · 폭주족 ${this.stat.kills} · 드럼통 명중 ${this.stat.drums}${this.stat.streak >= 3 ? ` · ${this.stat.streak}연속` : ''}`,
      sub: `정상까지 ${Math.max(0, Math.round(this.C.holeX - c.x))}m`, name: '오토바이',
      hint: IS_MOBILE ? '공격 = 샷건 · 점프 · 도발' : 'A/D 좌우 · W 가속 · S 감속 · J 샷건 · K 점프 · L 도발' };
  }
}
