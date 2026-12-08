// 얕은 물웅덩이: 걸어 다니는 바닥 위에 0.1m 칸으로 된 불규칙한 웅덩이를 흩뿌림 (적은 비용으로 생동감·생활감)
// 반투명(바닥이 비침) + 하늘빛 반사 + 해 반짝임 + 약한 물결은 gl.js 물 재질(mesh.water)에서 그림. 핏자국도 묻음(피 섞인 물)
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { LANE } from './config.js';
import { rand } from './math.js';

const CELL = 0.1, Y = 0.016;   // 웅덩이 칸 크기(m), 바닥 위 높이 (도로 표시보다 살짝 위)

// 웅덩이 하나를 메시 빌더에 칠함 (물웅덩이·육포 공장 피 웅덩이 factory_floor.js 공용)
//  o: cx, cz 중심 · rx, rz 반지름 · i 번호 · seed · ok(x, z) 칠해도 되는 칸인지 · y 바닥 높이 · tint 물 색 · rim 젖은 가장자리 색
//     rnd(a, b) 모양 난수(없으면 Math.random) · onCell(x, z, water) 칠한 칸마다 (바닥 핏자국을 같이 칠할 때)
//  돌려줌: { cells 칠한 칸 수, water 물 칸 수 }
export function puddleBlob(mb, o) {
  const top = FACES[2], rnd = o.rnd ?? rand, { cx, cz, rx, rz, i, seed } = o, y = o.y ?? 0;
  // 가장자리가 울퉁불퉁하게: 큰 덩어리 몇 개를 겹친 모양 + 칸마다 조금씩 흔들림
  const lobes = [[0, 0, 1]];
  for (let k = 0; k < 2 + (i % 3); k++) lobes.push([rnd(-.6, .6) * rx, rnd(-.5, .5) * rz, rnd(.45, .8)]);
  const x0 = Math.floor((cx - rx * 1.9) / CELL), x1 = Math.ceil((cx + rx * 1.9) / CELL);
  const z0 = Math.floor((cz - rz * 1.9) / CELL), z1 = Math.ceil((cz + rz * 1.9) / CELL);
  let cells = 0, nw = 0;
  for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
    const px = gx * CELL, pz = gz * CELL;
    let d = 9;
    for (const [ox, oz, s] of lobes) d = Math.min(d, ((px + CELL / 2 - cx - ox) / (rx * s)) ** 2 + ((pz + CELL / 2 - cz - oz) / (rz * s)) ** 2);
    d += (hash3(gx, gz, seed + i) - 0.5) * 0.3;
    if (d > 1.45 || !o.ok(px + CELL / 2, pz + CELL / 2)) continue;   // 1~1.45 = 물 둘레의 젖은 바닥
    const water = d <= 1, k = water ? 0.82 + 0.18 * d + (hash3(gx, gz, seed) - 0.5) * 0.06 : 1;   // 가운데가 깊어 조금 더 어둡게
    if (!water && hash3(gx, gz, seed + 7) < (d - 1) / 0.45) continue;                                   // 젖은 가장자리는 바깥으로 갈수록 듬성듬성
    const c = water ? o.tint.map(v => v * k) : (o.rim ?? [.12, .11, .1]);
    const a = water ? 1 : 0;                                                                              // colors2.g = 물 정도 (셰이더에서 반사 여부)
    mb.quad(top, px, y + Y - 1, pz, CELL, 1, CELL, c, [a, a, a]);
    o.onCell?.(px + CELL / 2, pz + CELL / 2, water);
    cells++; if (water) nw++;
  }
  return { cells, water: nw };
}

export function buildPuddles(r, stage, cfg) {
  if (!cfg || !(cfg.per10m > 0)) return null;
  const mb = new MeshBuilder();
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
    const ok = (px, pz) => flat(px, pz) && !solids.some(s => s.car && px > s.x - .2 && px < s.x + s.len + .2 && pz > s.z - .2 && pz < s.z + s.dep + .2);
    const n = puddleBlob(mb, { cx, cz, rx, rz, i, seed, ok, y: 0, tint: cfg.tint, rim: cfg.rim });
    cells += n.cells; ctr[2] += n.water;
  }
  if (!cells) return null;
  const mesh = mb.build(r);
  mesh.water = { ripple: cfg.ripple ?? 1, refl: cfg.refl ?? 0.75 };   // gl.js 물 재질
  mesh.noShadow = true;
  return { mesh, alpha: cfg.alpha ?? 0.82, cells, centers };
}
