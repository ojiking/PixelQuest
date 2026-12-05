// [cvpuddle] 대공동 바닥의 넓은 빗물 웅덩이 (판정 없음 — 그림·반사만)
//  사용자 2026-12-05 "바닥에 더 넓은 물웅덩이들을 넣어줘" (비·번개를 넣은 뒤)
//  보통 스테이지의 puddles.js는 높이 0인 평지에만 깔아서 대공동(0 → −82 m)엔 꺼져 있었음 →
//  높이가 일정한 구간마다 그 바닥 높이에 웅덩이를 칠함. 비가 센 구간(cavern_weather.js rainAt)일수록 많이·크게.
//  엘리베이터 판·폭포 웅덩이·경사로·미끄럼·열린 바닥 끝(edgeZAt)은 피함. 근처 캐릭터는 웅덩이 높이를 기준으로 비침(game.drawReflections)
import { MeshBuilder } from './voxel.js';
import { LANE, CAVERN as C } from './config.js';
import { puddleBlob } from './puddles.js';
import { staticY } from './cavern.js';
import { isOpen, edgeZAt } from './cavern_dress.js';
import { rainAt } from './cavern_weather.js';

export function buildCavernPuddles(r, stage, path, liftAt, pool) {
  const P = C.puddles; if (!P) return null;
  let s = P.seed;
  const rnd = (a, b) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); };   // 정해진 배치 (매번 같은 자리)
  const kindAt = x => path.find(q => x >= q.a && x < q.b)?.kind;
  const ok0 = (x, z, y) => Math.abs(staticY(path, x) - y) < .01 && !liftAt(x) && !(x > pool.P.a - P.poolGap && x < pool.P.b + P.poolGap)
    && !(stage.beltAt?.(x) > 0) && !stage.solid?.has(Math.floor(x) + ',' + Math.floor(z)) && z > LANE.zMin + .15 && z < LANE.zMax - .1 && (!isOpen(kindAt(x), x) || z > edgeZAt(x) + .35);
  const mb = new MeshBuilder(), centers = [];
  let cells = 0;
  const n = Math.round(stage.L / 10 * P.per10m);
  for (let i = 0; i < n; i++) {
    const cx = rnd(2, stage.L - 2), cz = rnd(LANE.zMin + .8, LANE.zMax - .8), w = rainAt(cx);
    if (rnd(0, 1) > P.minK + (1 - P.minK) * w) continue;            // 비가 약한 곳(지하 상가·둥지)은 드물게
    const y = staticY(path, cx);
    const rx = rnd(P.size[0], P.size[1]) * (P.dryK + (1 - P.dryK) * w), rz = rx * rnd(P.zr[0], P.zr[1]);
    let flat = true;                                                // 웅덩이 둘레가 모두 같은 높이일 때만
    for (let x = cx - rx * 1.5; x <= cx + rx * 1.5; x += .5) if (Math.abs(staticY(path, x) - y) > .01 || liftAt(x)) { flat = false; break; }
    if (!flat || !ok0(cx, cz, y)) continue;
    const res = puddleBlob(mb, { cx, cz, rx, rz, i, seed: P.seed, ok: (px, pz) => ok0(px, pz, y), y, tint: P.tint, rim: P.rim, rnd });
    if (!res.cells) continue;
    cells += res.cells; centers.push([+cx.toFixed(1), +cz.toFixed(1), res.water, y]);
  }
  if (!cells) return null;
  const mesh = mb.build(r);
  mesh.water = { ripple: P.ripple, refl: P.refl }; mesh.noShadow = true;
  return { mesh, alpha: P.alpha, cells, centers, near: P.near };
}
