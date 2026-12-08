// [bomberfuse] 폭죽 꼬마 규칙 (2026-12-08 사용자 "정확히는 불이 붙기전에 때리면 불을 못 붙이는걸로 하고. 일단 불이 붙으면 제자리에서 폭탄꼬마가 주황색으로 깜빡이고. 꼬마 주변에 깜빡이는 원형 ui로 경고를 주는게 좋을거 같다.")
// ① 다가와서 불붙이기(BOMBER.light초, 공격 'eFuse') — 이 동안 맞으면 취소돼 다시 다가옴, 죽으면 '불발'
// ② 불이 붙으면(e.fuseT) 제자리에 서서 주황으로 깜빡임 + 둘레에 깜빡이는 폭발 반경 고리, BOMBER.fuse초 뒤 터짐 (맞아도 안 꺼짐)
// ③ 불붙은 뒤 죽으면 몸이 있던 자리에서 남은 시간(최소 BOMBER.minBoom초) 뒤 터짐
// 수치 config.js BOMBER, 테스트 tools/tests/bomber_fuse.js
// [fusewarn] 드럼통·오토바이·주차된 차도 같은 예고: 도화선이 타는 동안 주황 깜빡임(props.js·game.js 차 그리기 FUSE_TINT) + 바닥 깜빡이는 폭발 반경 고리(fillBombers)
import { BOMBER, TRAPS } from './config.js';
import { fuseOf } from './bal2.js';
export const FUSE_TINT = [1, .55, .06, .6];   // 폭발 예정: 주황 (피 빨강·공격 예고 청록과 구별)

// 불붙이기가 끝까지 이어졌을 때 (enemy.js onAttackEnd)
export function lightFuse(e) { if (!e.dead && e.fuseT == null) { e.fuseT = BOMBER.fuse; e.fuseT0 = BOMBER.fuse; } }

// 폭죽 꼬마가 죽을 때 (game.kill·game.onShatter): 불붙었으면 늦게 터질 폭탄을 남기고, 아니면 불발
export function bomberDeath(g, v) {
  if (v.exploded) return;
  v.exploded = true;
  if (v.fuseT == null) {
    g.debris.puff(v.x, v.y + .8, v.z, [0x777777, 0x999999, 0x555555], 10, 1.2, .12, .7, -0.2);
    g.texts.add(v.x, v.y + 1.6, v.z, '불발', 'item');
    return;
  }
  const t = Math.max(BOMBER.minBoom, v.fuseT);
  (g.bomberBooms ||= []).push({ x: v.x, z: v.z, t, T: v.fuseT0 || BOMBER.fuse, stage: g.stage });
  v.fuseT = null;
}

// 매 프레임 (game.update): 불붙은 꼬마·남은 폭탄의 시간
export function updateBombers(g, dt) {
  for (const e of g.actors) {
    if (e.type !== 'bomber' || e.dead || e.fuseT == null) continue;
    e.fuseT -= dt;
    if (Math.random() < dt * 25) g.debris.sparks(e.x, e.y + 1.35 * e.scale, e.z, 0xffd24a, 2, 2);   // 머리 위 도화선 불꽃
    if (e.fuseT <= 0) { e.fuseT = null; e.exploded = true; g.explode(e.x, e.z, BOMBER.r, BOMBER.dmg, e); }
  }
  const L = g.bomberBooms; if (!L?.length) return;
  for (let i = L.length - 1; i >= 0; i--) {
    const b = L[i];
    if (b.stage !== g.stage) { L.splice(i, 1); continue; }
    b.t -= dt;
    if (Math.random() < dt * 30) g.debris.sparks(b.x, (g.floorAt?.(b.x, b.z) ?? 0) + .35, b.z, 0xffd24a, 2, 2);
    if (b.t <= 0) { L.splice(i, 1); g.explode(b.x, b.z, BOMBER.r, BOMBER.dmg, null); }
  }
}

// 깜빡임 켜짐? (남은 시간이 적을수록 빨리) — 몸 색(actor.tint)과 고리가 같이 깜빡임
export function fuseBlink(time, left, total) { const u = Math.max(0, Math.min(1, left / total)); return Math.floor(time * (BOMBER.blink[0] + (1 - u) * BOMBER.blink[1])) % 2 === 0; }

const RING = [1, .5, .06], HOT = [1, .92, .35];   // 주황·노랑 (피 빨강과 구별)
export function fillBombers(g, buf, n, cap) {
  const put = (x, y, z, size, c, m = 1) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0] * m; buf[o + 5] = c[1] * m; buf[o + 6] = c[2] * m; n++; };
  const ring = (x, z, left, total, r = BOMBER.r) => {
    const y = (g.floorAt?.(x, z) ?? 0) + .04, k = BOMBER.ring * (fuseBlink(g.time, left, total) ? 1 : .45);
    const m = Math.ceil(Math.PI * 2 * r / .22);
    for (let i = 0; i < m; i++) { const an = i / m * Math.PI * 2; put(x + Math.cos(an) * r, y, z + Math.sin(an) * r * .7, .08, i % 4 ? RING : HOT, k); }
  };
  for (const e of g.actors) if (e.type === 'bomber' && !e.dead && e.fuseT != null) ring(e.x, e.z, e.fuseT, e.fuseT0 || BOMBER.fuse);
  for (const p of g.props) if (!p.broken && p.fuse >= 0 && TRAPS[p.kind]?.radius) ring(p.x, p.z, p.fuse, fuseOf(p.kind), TRAPS[p.kind].radius);   // [fusewarn] 드럼통·오토바이
  for (const c of g.cars?.() || []) if (c.fuse >= 0) ring(c.x + c.len / 2, c.z + c.dep / 2, c.fuse, fuseOf('car'), TRAPS.car.radius);   // [fusewarn] 주차된 차
  for (const b of g.bomberBooms || []) if (b.stage === g.stage) { ring(b.x, b.z, b.t, b.T); put(b.x, (g.floorAt?.(b.x, b.z) ?? 0) + .25, b.z, .14, fuseBlink(g.time, b.t, b.T) ? HOT : RING, 1.5); }
  return n;
}
