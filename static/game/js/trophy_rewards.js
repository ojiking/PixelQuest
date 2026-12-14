// [trophy2] 전리품 보상 — 등급 골드 · 옷 색 · 재미 설정 · 모은 개수 이정표 · 진행률 (수치 config.js TROPHY_REWARD·OUTFITS·FUN, 기획 docs/plans/title_rewards.md)
//  알파3가 꺼져 있으면(?a3=0 예전 게임) 아무것도 하지 않음
//  저장 자리 meta.tr = { paid: {id: 1}, ms: 받은 이정표 비트, outfit: {부위: 옷 id}, fun: {id: true}, owed: 아직 알리지 않은 소급 골드 }
import { TROPHIES, TROPHY_REWARD as TR, OUTFITS, FUN, ALPHA3_ON } from './config.js';

export const TR_ON = ALPHA3_ON;
const BASE = { band: 0xf0441e, vest: 0x4a6b9e, jean: 0x4f72aa, shoe: 0xc0282e, wrap: 0xb8222a };   // hero_model.js C 기본값 (옷장 '기본' 칸 색)
export const outfitBase = p => BASE[p];

export function trDefault() { return { paid: {}, ms: 0, outfit: {}, fun: {}, owed: 0 }; }
export function trOf(m) { const d = trDefault(); m.tr ||= d; for (const k in d) m.tr[k] ??= d[k]; return m.tr; }

export const infoOf = id => TR.list[id] || { t: 1 };
export const tierOf = id => infoOf(id).t || 1;
export const goldOf = id => TR.gold[tierOf(id)] || 0;

// 진행률 [지금, 목표] (숨김이면 null)
export function progOf(t, s) {
  const I = infoOf(t.id);
  if (I.hide) return null;
  let r;
  if (typeof I.p === 'function') r = I.p(s);
  else if (I.p) r = [s[I.p[0]] || 0, I.p[1]];
  else r = [t.test(s) ? 1 : 0, 1];
  return [Math.min(r[0], r[1]), r[1]];
}

// 보상 설명 (카드 한 줄) — 골드 · 옷 · 재미
export function rewardText(id) {
  const I = infoOf(id), out = [`${goldOf(id)}골드`];
  if (I.look) out.push(`옷: ${lookName(I.look)}`);
  if (I.fun) out.push(`재미: ${FUN[I.fun].name}`);
  return out.join(' · ');
}
export function lookName(id) { const o = OUTFITS[id]; if (!o) return ''; const P = { band: '머리띠', vest: '조끼', jean: '청바지', shoe: '신발', wrap: '손 붕대', set: '' }; return `${P[o.part] ? P[o.part] + ' ' : ''}${o.name}`; }

// 모은 개수 (이정표 기준 — 진열대의 모든 전리품)
export const countOf = m => TROPHIES.filter(t => m.trophies?.[t.id]).length;
const msNeed = (ms) => ms.all ? TROPHIES.length : ms.n;

// 얻은 전리품의 골드를 주고(한 번만), 새로 넘은 이정표를 got 목록에 덧붙임. 지급한 골드 합계를 돌려줌
export function payTrophies(m, got) {
  if (!TR_ON) return 0;
  const T = trOf(m); let sum = 0;
  for (const t of got) if (t.id && m.trophies[t.id] && !T.paid[t.id]) { T.paid[t.id] = 1; const g = goldOf(t.id); m.scrap += g; sum += g; t.gold = g; }
  const n = countOf(m);
  TR.milestones.forEach((ms, i) => {
    if (n >= msNeed(ms) && !(T.ms & (1 << i))) {
      T.ms |= 1 << i; m.scrap += ms.gold; sum += ms.gold;
      const extra = [ms.look ? `옷: ${lookName(ms.look)}` : '', ms.fun ? `재미: ${FUN[ms.fun].name}` : ''].filter(Boolean).join(' · ');
      got.push({ name: `전리품 ${ms.all ? '전부' : ms.n + '개'} 모음 — 골드 +${ms.gold}${extra ? ' · ' + extra : ''}`, ms: true, gold: 0 });
    }
  });
  return sum;
}

// 예전 저장: 이미 얻은 전리품·이정표 골드를 한 번에 소급 지급 (owed에 적어 두면 아지트 AI가 알림)
export function retroPay(m) {
  if (!TR_ON) return 0;
  const T = trOf(m), got = TROPHIES.filter(t => m.trophies?.[t.id] && !T.paid[t.id]);
  const sum = payTrophies(m, got.map(t => ({ id: t.id })));
  if (sum > 0) T.owed = (T.owed || 0) + sum;
  return sum;
}

// 해금 확인
export function lookOpen(m, id) {
  if (!TR_ON) return false;
  for (const t of TROPHIES) if (infoOf(t.id).look === id && m.trophies?.[t.id]) return true;
  return TR.milestones.some((ms, i) => ms.look === id && (trOf(m).ms & (1 << i)));
}
export function funOpen(m, id) {
  if (!TR_ON) return false;
  for (const t of TROPHIES) if (infoOf(t.id).fun === id && m.trophies?.[t.id]) return true;
  return TR.milestones.some((ms, i) => ms.fun === id && (trOf(m).ms & (1 << i)));
}
// 그 옷·재미를 주는 곳 (잠긴 칸에 보여 줄 조건 글)
export function sourceOf(kind, id) {
  const t = TROPHIES.find(t => infoOf(t.id)[kind] === id);
  if (t) return t.cond;
  const ms = TR.milestones.find(ms => ms[kind] === id);
  return ms ? `전리품 ${ms.all ? '전부' : ms.n + '개'} 모으기` : '';
}

// 지금 입은 옷 → 색 이름 바꿔 끼우기 표 { band: 색, vest: 색, … } (기본이면 빈 표). 해금 안 된 건 무시
export function outfitColors(m) {
  if (!TR_ON) return {};
  const T = trOf(m), o = {};
  if (T.outfit.set && lookOpen(m, T.outfit.set)) Object.assign(o, OUTFITS[T.outfit.set].set);
  for (const p of ['band', 'vest', 'jean', 'shoe', 'wrap']) { const id = T.outfit[p]; if (id && OUTFITS[id] && lookOpen(m, id)) o[p] = OUTFITS[id].c; }
  return o;
}
export function setOutfit(m, part, id) {
  const T = trOf(m);
  if (!id) delete T.outfit[part];
  else if (lookOpen(m, id) && OUTFITS[id]?.part === part) {
    T.outfit[part] = id;
    if (part === 'set') for (const p of Object.keys(OUTFITS[id].set)) delete T.outfit[p];   // 전신 세트를 입으면 그 부위 낱개는 벗음
    else if (T.outfit.set && OUTFITS[T.outfit.set].set[part] != null) delete T.outfit.set;
  }
}

// 켜 둔 재미 설정 (해금된 것만) — computeStats가 stats.fun으로 넘김
export function funSet(m) {
  if (!TR_ON) return new Set();
  const T = trOf(m);
  return new Set(Object.keys(FUN).filter(k => T.fun[k] && funOpen(m, k)));
}
export function toggleFun(m, id) { const T = trOf(m); if (funOpen(m, id)) T.fun[id] = !T.fun[id]; }

// 결과 화면 '곧 얻을 전리품': 못 얻은 것 중 목표의 TR.soon을 넘고 가장 가까운 하나 → { t, cur, n } | null
export function soonOf(m) {
  if (!TR_ON) return null;
  const s = { ...(m.stats || {}), bestCh: m.bestChapter || 0 };
  let best = null;
  for (const t of TROPHIES) {
    if (m.trophies?.[t.id]) continue;
    const p = progOf(t, s);
    if (!p || p[1] <= 1) continue;
    const f = p[0] / p[1];
    if (f >= TR.soon && f < 1 && (!best || f > best.f)) best = { t, cur: p[0], n: p[1], f };
  }
  return best;
}
