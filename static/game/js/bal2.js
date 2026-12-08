// [bal2] 밸런스 시험 스위치 '폭발 정리' (docs/plans/balance_fun.md, 수치 config.js BAL2)
// 폭죽 꼬마: 불붙기 전에 죽으면 안 터짐 · 불붙은 뒤 죽으면 잠깐 뒤 터짐 · 팔 들기 1.0초
// 드럼통·오토바이·차: 도화선 길게 · 적을 맞힌 공격·적의 공격으로는 안 다침 · 도화선 동안 바닥에 폭발 반경 고리
// 기본 꺼짐 — 개발자 모드에서 무기방 버튼·일시정지 메뉴·F10으로 켜고 끔 (저장 pq_bal2)
import { BAL2, TRAPS } from './config.js';

let on = false;
try { on = localStorage.getItem('pq_bal2') === '1'; } catch { on = false; }
export const bal2 = {
  get on() { return on; },
  set on(v) { on = !!v; try { v ? localStorage.setItem('pq_bal2', '1') : localStorage.removeItem('pq_bal2'); } catch { /* 저장 못 해도 이번 판은 바뀜 */ } },
};

// 도화선 시간: 스위치가 켜지면 BAL2.fuse, 아니면 예전 TRAPS
export function fuseOf(kind) { return on ? BAL2.fuse[kind] ?? TRAPS[kind].fuse : TRAPS[kind].fuse; }

// 이 공격이 폭발물(드럼통·오토바이·차)을 다치게 하는지 — 스위치가 켜지면 적의 공격, 적을 이미 맞힌 공격은 안 다침
export function hitsExplosive(att, a) {
  if (!on || !BAL2.cleanHit) return true;
  if (att.team !== 'hero') return false;
  for (const v of a.hit) if (v.team && v.team !== 'hero') return false;
  return true;
}

// 폭죽 꼬마가 죽을 때 (game.onShatter): 처리했으면 true
export function bomberDeath(g, v) {
  if (!on) return false;
  v.exploded = true;
  if (BAL2.bomber.dud && !v.bLit) {   // 불붙기 전: 피식 꺼짐
    g.debris.puff(v.x, v.y + .8, v.z, [0x777777, 0x999999, 0x555555], 10, 1.2, .12, .7, -0.2);
    g.texts.add(v.x, v.y + 1.6, v.z, '불발', 'item');
    return true;
  }
  (g.bal2Booms ||= []).push({ x: v.x, z: v.z, t: BAL2.bomber.delay, T: BAL2.bomber.delay, stage: g.stage });
  return true;
}

// 매 프레임: 늦게 터지는 폭탄
export function updateBal2(g, dt) {
  const L = g.bal2Booms; if (!L?.length) return;
  for (let i = L.length - 1; i >= 0; i--) {
    const b = L[i];
    if (b.stage !== g.stage) { L.splice(i, 1); continue; }
    b.t -= dt;
    if (Math.random() < dt * 30) g.debris.sparks(b.x, (g.floorAt?.(b.x, b.z) ?? 0) + .35, b.z, 0xffd24a, 2, 2);
    if (b.t <= 0) { L.splice(i, 1); g.explode(b.x, b.z, 1.9, 24, null); }
  }
}

// 바닥 폭발 반경 고리 (game.render의 ropeBuf에 채움)
const RED = [1, .5, .06], HOT = [1, .92, .35];   // 주황·노랑 (피 빨강과 구별)
export function fillBal2(g, buf, n, cap) {
  if (!on) return n;
  const k = BAL2.ring;
  const put = (x, y, z, size, c, m = 1) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0] * m; buf[o + 5] = c[1] * m; buf[o + 6] = c[2] * m; n++; };
  const ring = (x, z, r, u) => {   // u: 남은 시간 비율(1 → 0) — 끝에 가까울수록 빨리 깜빡임
    const y = (g.floorAt?.(x, z) ?? 0) + .04, blink = Math.floor(g.time * (8 + (1 - u) * 18)) % 2 ? 1 : .55;
    const m = Math.ceil(Math.PI * 2 * r / .22);
    for (let i = 0; i < m; i++) { const an = i / m * Math.PI * 2; put(x + Math.cos(an) * r, y, z + Math.sin(an) * r * .7, .08, i % 4 ? RED : HOT, k * blink); }
  };
  for (const p of g.props) if (!p.broken && p.fuse >= 0 && (p.kind === 'barrel' || p.kind === 'moto')) ring(p.x, p.z, TRAPS[p.kind].radius, p.fuse / fuseOf(p.kind));
  for (const c of g.cars?.() || []) if (c.fuse >= 0) ring(c.x + c.len / 2, c.z + c.dep / 2, TRAPS.car.radius, c.fuse / fuseOf('car'));
  for (const e of g.actors) {
    if (e.type !== 'bomber' || e.dead || !e.bLit) continue;
    const at = e.attack?.key === 'eFuse2' ? e.attack.t / BAL2.bomber.fuse : 0;
    ring(e.x, e.z, 1.9, 1 - Math.min(1, at));
    if (Math.floor(g.time * 16) % 2) put(e.x, e.y + 1.35 * e.scale + .25, e.z, .09, HOT, 1.4);   // 머리 위 도화선 불꽃
  }
  for (const b of g.bal2Booms || []) if (b.stage === g.stage) { ring(b.x, b.z, 1.9, b.t / b.T); put(b.x, (g.floorAt?.(b.x, b.z) ?? 0) + .25, b.z, .14, Math.floor(g.time * 20) % 2 ? HOT : RED, 1.5); }
  return n;
}
