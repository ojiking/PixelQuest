// [bal2] 밸런스 시험 스위치 '폭발 정리' (docs/plans/balance_fun.md, 수치 config.js BAL2)
// (폭죽 꼬마는 2026-12-08 본 게임 규칙으로 옮김 — bomber.js)
// 드럼통·오토바이·차: 도화선 길게 · 적을 맞힌 공격·적의 공격으로는 안 다침 (예고 고리·주황 깜빡임은 본 게임 — bomber.js [fusewarn])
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
