// [robotpark] 뮤턴트 로봇 공장 (버려진 놀이공원을 개조한 공장 — 보통 판 챕터 5, 무기방 Home 키 = 시험 플레이)
//  레벨 기획 docs/level/robotpark/index.html: 순서 고정 4구간 9구역(약 190 m) — 정문 광장 → 롤러코스터 조립 라인 → 관람차 광장 → 서커스 천막 격납고(보스)
//  assembleRobotPark(seed) → 배치(구역·웨이브 — 아직 없는 적은 기존 적으로 바꿈) · initRobotParkStage: level.js Stage가 opts.robotpark이면 부름
//   바닥(평평, 1 m 칸 색) · 배경(robotpark_scene.js) · 함정(robotpark_traps.js) · 소품·무기 · 전투 구역 · 바닥 컨베이어(stage.beltAt)
//  수치 config.js ROBOTPARK·ROBOTPARK_TRAPS·ROBOTPARK_WAVES·ROBOTPARK_CHAPTER
import { ROBOTPARK as R, ROBOTPARK_WAVES as W, ROBOTPARK_CHAPTER, ROBOTPARK_BIOME, ENEMIES } from './config.js';
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { rgb, shadeC } from './env.js';
import { Prop, Item } from './props.js';
import { rollWeapon } from './game.js';
import { buildParkScenery, ParkScene } from './robotpark_scene.js';
import { makeParkTraps } from './robotpark_traps.js';
import { parkLevels, makeParkElev, buildParkTerrain, buildParkLevels, liftBuild, liftDraw, parkSceneLift, makeVisY, ParkLevelsFx } from './robotpark_levels.js';   // [rplevels] 지하 정비 터널·지하 범퍼카장 높낮이

// 적 이름 → 지금 쓸 수 있는 적 (캐릭터 담당의 새 적이 아직 ENEMIES에 없으면 기존 적으로)
export const rpEnemy = id => (id === '@boss' ? ROBOTPARK_CHAPTER.boss : ENEMIES[id] ? id : (W.fallback[id] ?? 'grunt'));

// 배치 (순서 고정 — seed는 자잘한 흔들림·재현용 기록)
export function assembleRobotPark(seed = (Math.random() * 1e9) | 0) {
  return {
    seed, L: R.L, sections: R.sections, seq: R.sections.map(s => s.key),
    zones: R.zones.map(z => ({ id: z.id, a: z.a, b: z.b, trigger: z.trigger, cx: z.cx, boss: !!z.boss, name: z.name, waves: W[z.waves].map(w => w.map(rpEnemy)) })),
  };
}

// 바닥: 1 m 칸 윗면 (구간마다 색 — 정문 광장 바랜 타일, 조립 라인 아스팔트·경고 줄, 범퍼카장 철판, 천막 안 다진 흙) + 앞 끝 옆면
const TOP = FACES.find(f => f.n[1] === 1), FRONT = FACES.find(f => f.n[2] === 1);
function floorColor(x, z) {
  const Cc = R.color, h = hash3(x, 5, z), Bt = R.belt;
  const asph = Cc.asphalt[Math.floor(h * 4)];
  if (z < -5) return z < -12 ? shadeC(Cc.sand[Math.floor(h * 2)], .82 + h * .1) : shadeC(asph, .92 + h * .1);   // 길 뒤: 흙먼지 · 아스팔트
  if (x >= Bt.a - 1 && x < Bt.b + 1 && z >= -4 && z <= 4) return z === -4 || z === 4 || x === Bt.a - 1 || x === Math.ceil(Bt.b) ? (((x + z) & 1) ? 0x9e8648 : 0x2e2a26) : 0x2a2826;   // 컨베이어 (테두리 경고 줄)
  if (x < 42) return (x + z) % 2 === 0 && h > .3 ? Cc.tile[Math.floor(h * 3)] : h < .12 ? Cc.tileRed : shadeC(Cc.tile[1], .86 + h * .1);   // 정문 광장: 바랜 포장 타일
  if (x >= 95.5 && x < 98.5) return Cc.asphalt[3];   // 코스터 열차 레일 자리 (레일은 함정이 그림)
  if (x >= 128 && x < 150 && z >= -4 && z <= 5) return Cc.plate[((x >> 1) + (z >> 1)) & 1];   // 범퍼카장 철판
  if (x >= 162) return shadeC(Cc.sand[Math.floor(h * 2)], .72 + h * .08);   // 천막 안 다진 흙 (서커스 링 테두리는 robotpark_scene.js tentHall)
  return h < .08 ? Cc.crack : asph;
}
// [rpdress] 바닥은 x 16 m 토막(청크)으로 — 예전엔 스테이지 전체가 한 메시라 매 프레임 220 m를 다 그렸음 (가벼운 화면에서 프레임의 큰 몫)
//  stage.terrain은 보이지 않는 작은 판만 두고, 토막은 ParkScene.draw가 화면 근처만 그림 (tex 8 = 바닥 잔무늬, 핏자국 묻음)
//  [rplevels] 지금은 robotpark_levels.js buildParkTerrain이 같은 토막·같은 생략 규칙으로 높낮이 바닥을 만듦 — 이 평평한 바닥은 비교용으로 남김
function buildFloor(r, L) {
  const D = R.dress, gap = D.railGap, CH = D.floorChunk, map = new Map();
  for (let x = -14; x < L + 16; x++) for (let z = -34; z < 8; z++) {
    // 뒤 공장 창고 줄(z ≈ -20)·천막 뒤 벽(z -10.5)에 가려 안 보이는 바닥은 만들지 않음 (겹쳐 그리는 픽셀 줄이기) — 청룡열차 레일 자리만 끝까지
    if (z < D.floorBackZ && !(x > gap[0] - 6 && x < gap[1] + 6)) continue;
    if (z < -11 && x > D.tentFrom + 3 && x < L - 1) continue;
    const k = Math.floor(x / CH);
    let c = map.get(k); if (!c) map.set(k, c = { mb: new MeshBuilder(), x0: k * CH, x1: k * CH + CH, zMin: 0 });
    c.zMin = Math.min(c.zMin, z);
    const col = rgb(floorColor(x, z));
    c.mb.quad(TOP, x, -1, z, 1, 1, 1, col, col, 0, null);
    if (z === 7) c.mb.quad(FRONT, x, -1, z, 1, 1, 1, col, col, 0, null);
  }
  const hidden = new MeshBuilder(); const k0 = rgb(0x000000); hidden.quad(TOP, -20, -3, 0, 1, 1, 1, k0, k0, 0, null);   // stage.terrain 자리 (화면 밖 아래, 그리기만 함)
  return { chunks: [...map.values()].map(c => ({ x0: c.x0, x1: c.x1, zMin: c.zMin, mesh: c.mb.build(r) })), stub: hidden.build(r) };
}
// stage.terrain 자리 (화면 밖 아래 작은 판, 그리기만 함)
function floorStub(r) { const m = new MeshBuilder(), k0 = rgb(0x000000); m.quad(TOP, -20, -3, 0, 1, 1, 1, k0, k0, 0, null); return m.build(r); }
// 스테이지 붙이기 (level.js Stage가 opts.robotpark이면 부름)
export function initRobotParkStage(stage, game, lay) {
  const t0 = performance.now();
  stage.rpark = lay;
  stage.L = lay.L;
  stage.biome = ROBOTPARK_BIOME;
  stage.solid = new Map(); stage.solids = [];
  // [rplevels] 높낮이: 지하 구간 + 계단 경사로 (stage.elev — 카메라·적 생성·조각·폭발이 그 층을 씀). 바닥·배경 소품·불빛을 그 자리 높이로
  const lv = stage.rplv = parkLevels(), elev = stage.elev = makeParkElev(lv), visY = makeVisY(elev);
  stage.terrain = floorStub(game.r); stage.rparkFloor = buildParkTerrain(game.r, lay.L, floorColor, lv, elev);   // [rpdress] 바닥 토막 (ParkScene.draw) — [rplevels] 높낮이 바닥
  const sc = liftBuild(elev, () => buildParkScenery(game.r, lay), lv);
  for (const p of [...sc.lamps, ...sc.welds]) p.y += visY(p.x, p.z);
  const shell = buildParkLevels(game.r, lay, lv, elev);   // 지하 뒤 벽·기둥·천장·배관·작업등·옹벽·뼈 무더기
  sc.glow.push(...shell.glow);
  stage.envNear = sc.near.concat(shell.near.map(c => ({ ...c, rpl: true }))); stage.envFar = sc.far; stage.envGround = sc.ground.concat(shell.ground); stage.rparkGlow = sc.glow;
  stage.lamps = sc.lamps.concat(shell.lamps);   // 작업등·투광등 불빛 (game.collectLights)
  // 핏자국 맵: 지상·지하를 한 맵에 (game.loadStage가 floorDecor.stainH·stainY0을 읽음 — 공장 바닥 장식 그리기는 끔)
  stage.floorDecor = { chunks: [], puddles: [], slabChunks: [], heads: [], stainH: lv.depth + 3.8, stainY0: -lv.depth - .5 }; stage.floorDecorOff = true;
  stage.hazardN = 0;        // 낭떠러지 줄무늬 없음 (물웅덩이는 drawScenery가 처음 그릴 때 biome.puddles로 만듦)
  const Bt = R.belt;        // 바닥 컨베이어: 위에 선 모두(주인공·적·조각)를 압착 프레스 쪽으로 밂 (actor.js·gibs.js가 stage.beltAt을 읽음)
  stage.beltAt = (x, z) => (x >= Bt.a && x < Bt.b && z >= -3.6 && z <= 4.6 ? Bt.v : 0);
  stage.zones = lay.zones.map((z, i) => ({ trigger: z.trigger, cx: z.cx, boss: z.boss, after: null, idx: i, name: z.name, waves: z.waves.map(w => [...w]) }));
  stage.traps.push(liftDraw(new ParkScene(game, stage, lay, sc), parkSceneLift(elev)));   // 놀이기구·흐르는 몸통·컨베이어 살·용접 불꽃 (판정 없음) — [rplevels] 그 자리 높이로 그림
  stage.traps.push(new ParkLevelsFx(stage));   // [rplevels] 지하에선 해·하늘빛을 줄임
  for (const t of makeParkTraps(lay, elev)) stage.traps.push(t);   // [rplevels] elev
  for (const x of R.barrels) stage.props.push(new Prop('barrel', x, -2.6 + hash3(x | 0, 1, 7) * 5.5, elev(x)));   // [rplevels] 그 자리 바닥 높이
  for (const x of R.crates) stage.props.push(new Prop('crate', x, x > 150 && x < 160 ? -2.4 : -2.4 + hash3(x | 0, 2, 7) * 5.5, elev(x)));
  // 무기: 시작(시험 플레이는 game.labRobotPark가 따로 줌) + 구간마다 하나
  if (!game.run?.lab) stage.items.push(new Item('weapon', 'pipe', 6.5, -1));
  const got = ['pipe'];
  for (const x of [44, 90, 108, 160]) { const w = rollWeapon(got); got.push(w); stage.items.push(new Item('weapon', w, x, 1.5, { y: elev(x) })); }   // [rplevels] y: 그 자리 바닥
  stage.buildMs = { terrain: Math.round(performance.now() - t0), obstacles: 0, env: sc.faces + shell.faces };
}
export function disposeRobotParkStage(r, stage) {
  if (!stage.rpark) return;
  for (const c of stage.rparkGlow ?? []) r.deleteMesh(c.mesh);
  for (const c of stage.rparkFloor ?? []) r.deleteMesh(c.mesh);
}
