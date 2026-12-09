// [bal2] '폭발 정리' 규칙 (docs/plans/balance_fun.md, 수치 config.js BAL2)
// 2026-12-09 본 게임 반영 — 사용자 "밸런스 시험 '폭발정리' 는 이미 적용했으니 메뉴엣 빼도 될거 같아" → "1번"(본 게임에 넣고 메뉴 뺌)
// 드럼통·오토바이·차: 적을 맞힌 공격·적의 공격으로는 안 다침 (일부러 친 것만 터짐 — 적 던지기·보스 들이받기·폭발 연쇄는 그대로)
// 도화선·예고 고리·주황 깜빡임은 본 게임 TRAPS·bomber.js [fuselong][fusewarn], 폭죽 꼬마는 bomber.js
import { BAL2, TRAPS } from './config.js';

try { localStorage.removeItem('pq_bal2'); } catch { /* 예전 스위치 저장 지움 */ }

// 도화선 시간 (본 게임 TRAPS — BAL2.fuse에 값을 넣으면 그 값)
export function fuseOf(kind) { return BAL2.fuse[kind] ?? TRAPS[kind].fuse; }

// 이 공격이 폭발물(드럼통·오토바이·차)을 다치게 하는지 — 적의 공격, 적을 이미 맞힌 공격은 안 다침
export function hitsExplosive(att, a) {
  if (!BAL2.cleanHit) return true;
  if (att.team !== 'hero') return false;
  for (const v of a.hit) if (v.team && v.team !== 'hero') return false;
  return true;
}
