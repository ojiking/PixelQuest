// 얕은 물웅덩이: 걸어 다니는 바닥 위에 0.1m 칸으로 된 불규칙한 웅덩이를 흩뿌림 (적은 비용으로 생동감·생활감)
// 반투명(바닥이 비침) + 하늘빛 반사 + 해 반짝임 + 약한 물결은 gl.js 물 재질(mesh.water)에서 그림. 핏자국도 묻음(피 섞인 물)
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { LANE } from './config.js';
import { rand } from './math.js';

const CELL = 0.1, Y = 0.016;   // 웅덩이 칸 크기(m), 바닥 위 높이 (도로 표시보다 살짝 위)

export function buildPuddles(r, stage, cfg) {
  if (!cfg || !(cfg.per10m > 0)) return null;
  const mb = new MeshBuilder(), top = FACES[2];
  const traps = stage.traps ?? [], solids = stage.solids ?? [];
  const nearTrap = (x, z) => traps.some(t => Math.abs(x - t.x) < 1.2 && Math.abs(z - t.z) < 1.2);
  const flat = (x, z) => stage.heightAt(x, z) === 0 && !nearTrap(x, z);
  const count = cfg.fixed ? cfg.fixed.length : Math.round(stage.L / 10 * cfg.per10m);   // fixed: [[x, z, 크기]] 정해진 자리 (확인용)
  const seed = Math.floor(Math.random() * 9999);
  let cells = 0; const centers = [];
  for (let i = 0; i < count; i++) {
    const F = cfg.fixed?.[i], cx = F ? F[0] : rand(3, stage.L - 3), cz = F ? F[1] : rand(LANE.zMin + 0.4, LANE.zMax - 0.4);
    if (!flat(cx, cz)) continue;
    const ctr = [+cx.toFixed(1), +cz.toFixed(1), 0]; centers.push(ctr);
    const rx = F ? F[2] : rand(cfg.size[0], cfg.size[1]), rz = rx * (F ? 0.6 : rand(0.4, 0.75));
    // 가장자리가 울퉁불퉁하게: 큰 덩어리 몇 개를 겹친 모양 + 칸마다 조금씩 흔들림
    const lobes = [[0, 0, 1]];
    for (let k = 0; k < 2 + (i % 3); k++) lobes.push([rand(-.6, .6) * rx, rand(-.5, .5) * rz, rand(.45, .8)]);
    const x0 = Math.floor((cx - rx * 1.9) / CELL), x1 = Math.ceil((cx + rx * 1.9) / CELL);
    const z0 = Math.floor((cz - rz * 1.9) / CELL), z1 = Math.ceil((cz + rz * 1.9) / CELL);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const px = gx * CELL, pz = gz * CELL;
      let d = 9;
      for (const [ox, oz, s] of lobes) d = Math.min(d, ((px + CELL / 2 - cx - ox) / (rx * s)) ** 2 + ((pz + CELL / 2 - cz - oz) / (rz * s)) ** 2);
      d += (hash3(gx, gz, seed + i) - 0.5) * 0.3;
      if (d > 1.45 || !flat(px + CELL / 2, pz + CELL / 2)) continue;   // 1~1.45 = 물 둘레의 젖은 바닥
      if (solids.some(s => s.car && px > s.x - .2 && px < s.x + s.len + .2 && pz > s.z - .2 && pz < s.z + s.dep + .2)) continue;
      const water = d <= 1, k = water ? 0.82 + 0.18 * d + (hash3(gx, gz, seed) - 0.5) * 0.06 : 1;   // 가운데가 깊어 조금 더 어둡게
      if (!water && hash3(gx, gz, seed + 7) < (d - 1) / 0.45) continue;                                   // 젖은 가장자리는 바깥으로 갈수록 듬성듬성
      const c = water ? cfg.tint.map(v => v * k) : (cfg.rim ?? [.12, .11, .1]);
      const a = water ? 1 : 0;                                                                              // colors2.g = 물 정도 (셰이더에서 반사 여부)
      mb.quad(top, px, Y - 1, pz, CELL, 1, CELL, c, [a, a, a]);
      cells++; if (water) ctr[2]++;
    }
  }
  if (!cells) return null;
  const mesh = mb.build(r);
  mesh.water = { ripple: cfg.ripple ?? 1, refl: cfg.refl ?? 0.75 };   // gl.js 물 재질
  mesh.noShadow = true;
  return { mesh, alpha: cfg.alpha ?? 0.82, cells, centers };
}
