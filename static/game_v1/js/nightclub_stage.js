// [nightclub] 지옥 나이트클럽 스테이지 붙이기 (level.js Stage가 opts.nightclub이면 부름)
//  배치(assembleNightclub) → 바닥 높이 함수 · 구조물 메시 · 조명(stage.nightclub) · 관객 · 전기 쇠창살 · 전투 구역
//  이 스테이지 동안 걷는 길이 뒤로 넓어짐 (LANE.zMin = NIGHTCLUB.laneZMin) — 스테이지를 떠나면(dispose) 되돌림
import { NIGHTCLUB as N, LANE } from './config.js';
import { makeElev, makeZRange, makeVoid, buildNightclubMesh, disposeNightclubMesh } from './nightclub.js';
import { ClubLights, ShockGrate } from './nightclub_lights.js';
import { ClubCrowd } from './nightclub_crowd.js';

let LANE0 = null;   // 원래 뒤 끝 (되돌릴 값)
export function initNightclubStage(stage, game, lay) {
  const t0 = performance.now();
  stage.club = lay;
  stage.L = lay.L;
  stage.elev = makeElev(lay);
  stage.zRange = makeZRange(lay);   // [stairs] 계단탑에선 좁은 계단 폭만 걸음 (actor.js가 z를 이 안으로)
  stage.voidAt = makeVoid(lay);     // [stairs] 계단 옆 허공 (level.js heightAt → 낭떠러지)
  stage.solid = new Map(); stage.solids = [];
  stage.biome = { ...stage.biome, ...N.env, light: JSON.parse(JSON.stringify(N.env.light)) };   // 아주 어두운 성당 (조명이 분위기마다 환경광을 바꿈)
  const m = buildNightclubMesh(game.r, lay, stage.elev);
  stage.terrain = m.terrain; stage.clubMesh = m;
  stage.hazardN = 0; stage.puddles = null;
  // 핏자국 맵: 한 층(런웨이 무대 +0.9 m 포함)을 담는 높이 (game.loadStage가 floorDecor.stainH·stainY0을 읽음 — 공장 바닥 장식 그리기는 끔)
  stage.floorDecor = { chunks: [], puddles: [], slabChunks: [], heads: [], stainH: 4.8, stainY0: -.6 };   // 층을 오르면 Stains.setFloor가 범위를 그 층으로 옮김
  stage.floorDecorOff = true;
  stage.zones = lay.zones.map((z, i) => ({ trigger: z.trigger, cx: z.cx, boss: z.boss, after: null, idx: i, waves: z.waves.map(w => [...w]), room: z.room, floor: z.floor, master: z.master, masterWalk: z.masterWalk }));   // master: 층 주인 종류 (마지막 웨이브) — 적 AI 작업이 lock.zone.master로 알아봄
  const nc = stage.nightclub = new ClubLights(game, stage, lay, m);
  nc.crowd = new ClubCrowd(game, lay, m, lay.seed);
  stage.traps.push(nc);                                   // 조명·관객 갱신·그리기 (game.update/render가 traps를 돌 때)
  for (const g of m.grates) stage.traps.push(new ShockGrate(g));
  if (LANE0 == null) LANE0 = LANE.zMin;
  LANE.zMin = N.laneZMin;
  stage.buildMs = { terrain: Math.round(performance.now() - t0), obstacles: 0, env: m.buildMs };
}
export function disposeNightclubStage(r, stage) {
  if (!stage.club) return;
  disposeNightclubMesh(r, stage.clubMesh);
  if (LANE0 != null) LANE.zMin = LANE0;
}
