// [qa] qa_bot.js 결과(docs/qa/data/qa_*.json)를 표(마크다운)로 묶음
// 실행: node tools/qa/qa_summary.js [파일 접두사 필터…]  → 표준 출력 + docs/qa/data/summary.json
const fs = require('fs'), path = require('path');
const DIR = path.resolve(process.env.OUT || path.join(__dirname, '../../docs/qa/data'));
const filt = process.argv.slice(2);
const files = fs.readdirSync(DIR).filter(f => /^qa_.*\.json$/.test(f) && f !== 'summary.json' && (!filt.length || filt.some(x => f.includes(x))));
const runs = [];
// 같은 자리 낭떠러지 반복 추락(REVIVE의 '마지막 안전한 자리'로 돌아와 또 떨어짐)은 한 번으로 셈 — 실제 판은 첫 추락에서 끝남
const dedupe = r => { const out = []; let last = null, loops = 0; for (const d of r.deaths) { if (d.by === 'FALL' && last && last.by === 'FALL' && d.t - last.t < 8 && Math.abs(d.x - last.x) < 4) { loops++; last = d; continue; } out.push(d); last = d; } r.fallLoops = loops; for (const z of Object.values(r.zones)) { let n = 0; z.deaths = z.deaths.filter(b => b !== 'FALL' || n++ < 1 || false); } r.deaths = out; return r; };
for (const f of files) for (const r of JSON.parse(fs.readFileSync(path.join(DIR, f)))) if (r.mode !== 'arcade') runs.push(dedupe({ ...r, file: f }));
const R = v => Math.round(v), F1 = v => (Math.round(v * 10) / 10), med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const PROFS = ['novice', 'normal', 'expert'], PN = { novice: '초심자', normal: '보통', expert: '숙련' };
const out = [];
const P = s => out.push(s);
const by = (k, f) => { const m = {}; for (const r of runs) (m[k(r)] ??= []).push(r); return m; };
const zoneDmg = z => z.fightDmg + z.travelDmg;

// 1) 챕터 × 실력
P('## 챕터 × 실력 결과\n');
P('| 챕터 | 실력 | 판 | 챕터 끝까지 감 | 쓰러짐 0회 판 | 쓰러짐/판 (일반 / 보스) | 첫 쓰러짐 (판별) | 게임 시간(초) | 받은 피해/판 | 음식 회복/판 | 음식 아닌 회복/판 | 처치/판 | 골드/판 |');
P('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
const summ = {};
for (const ch of [1, 2, 3, 4, 5, 6]) for (const pf of PROFS) {
  const rs = runs.filter(r => r.ch === ch && r.profile === pf); if (!rs.length) continue;
  const clr = rs.filter(r => r.end === 'clear').length, zero = rs.filter(r => r.end === 'clear' && r.deaths.length === 0).length;
  const bossD = rs.map(r => r.deaths.filter(d => d.boss && !d.boss.startsWith('scrap_beast')).length);
  const allD = rs.map(r => r.deaths.length);
  const first = rs.map(r => { const d = r.deaths[0]; return d ? `${R(d.t)}초 s${d.stage + 1}z${d.zone + 1} ${d.by}` : '없음'; });
  const dmg = rs.map(r => sum(r.dmgBy)), heal = rs.map(r => r.food.heal), oh = rs.map(r => r.otherHeal), k = rs.map(r => r.kills), gold = rs.map(r => r.banked || r.scrap);
  const t = rs.map(r => r.gameSec);
  summ[`${ch}:${pf}`] = { n: rs.length, clr, zero, downs: avg(allD), bossDowns: avg(bossD), dmg: avg(dmg), sec: avg(t), gold: avg(gold) };
  P(`| ${ch} | ${PN[pf]} | ${rs.length} | ${clr}/${rs.length} | ${zero}/${rs.length} | ${F1(avg(allD))} (${F1(avg(allD) - avg(bossD))} / ${F1(avg(bossD))}) | ${first.join(' · ')} | ${R(avg(t))} | ${R(avg(dmg))} | ${R(avg(heal))} | ${R(avg(oh))} | ${R(avg(k))} | ${R(avg(gold))} |`);
}

// 2) 피해 출처 상위 (챕터별, 모든 실력 합 → 판 평균)
P('\n## 피해 출처 상위 (챕터별, 판 평균 — 모든 실력)\n');
for (const ch of [1, 2, 3, 4, 5, 6]) {
  const rs = runs.filter(r => r.ch === ch); if (!rs.length) continue;
  const m = {}; for (const r of rs) for (const [k, v] of Object.entries(r.dmgBy)) m[k] = (m[k] || 0) + v;
  const tot = sum(m);
  const top = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${R(v / rs.length)} (${R(v / tot * 100)}%)`);
  P(`- **챕터 ${ch}** (${rs.length}판, 판당 ${R(tot / rs.length)}): ${top.join(' · ')}`);
}
// 쓰러뜨린 것
P('\n## 쓰러짐 원인 (모든 판)\n');
for (const ch of [1, 2, 3, 4, 5, 6]) {
  const rs = runs.filter(r => r.ch === ch); if (!rs.length) continue;
  const m = {}; for (const r of rs) for (const d of r.deaths) { const k = d.by.split('/')[0] + (d.by.includes('/') ? '/' + d.by.split('/')[1] : ''); m[k] = (m[k] || 0) + 1; }
  P(`- 챕터 ${ch}: ${Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ×${v}`).join(' · ') || '-'}`);
}

// 3) 보스
P('\n## 보스전\n');
P('| 챕터 | 실력 | 보스 | 판 | 잡음 | 보스전 시간(초, 중앙) | 보스전 쓰러짐/판 | 보스전 피해/판 | 입장 체력 | 마지막 단계(못 잡은 판) | 큰 피해 패턴 (판 평균) |');
P('|---|---|---|---|---|---|---|---|---|---|---|');
for (const ch of [1, 2, 3, 4, 5, 6]) for (const pf of PROFS) {
  const rs = runs.filter(r => r.ch === ch && r.profile === pf); if (!rs.length) continue;
  const fights = rs.map(r => (r.bossFights || []).find(b => b.type !== 'scrap_beast') || (r.bossFight && r.bossFight.type !== 'scrap_beast' ? { ...r.bossFight, open: true } : null));
  const got = fights.filter(f => f && f.dead);
  const type = fights.find(Boolean)?.type ?? '-';
  const pat = {}; for (const r of rs) for (const [bk, o] of Object.entries(r.dmgByBoss || {})) if (!bk.startsWith('scrap_beast')) for (const [k, v] of Object.entries(o)) pat[k] = (pat[k] || 0) + v;
  const bdowns = rs.map(r => r.deaths.filter(d => d.boss && !d.boss.startsWith('scrap_beast')).length);
  const stuck = fights.filter(f => f && !f.dead).map(f => `${f.last?.ph ?? '?'} 보스 ${R((f.last?.bossHp ?? 1) * 100)}%`);
  P(`| ${ch} | ${PN[pf]} | ${type} | ${rs.length} | ${got.length}/${fights.filter(Boolean).length} | ${got.length ? R(med(got.map(f => f.sec))) : '-'} | ${F1(avg(bdowns))} | ${R(avg(fights.map(f => f?.dmg ?? 0)))} | ${fights.filter(Boolean).map(f => f.hp0).join('/')} | ${stuck.join(', ') || '-'} | ${Object.entries(pat).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${R(v / rs.length)}`).join(' · ')} |`);
}
// 보스 단계별 피해
P('\n### 보스 단계별 피해 (판 평균, 모든 실력)\n');
for (const ch of [1, 2, 3, 4, 5, 6]) {
  const rs = runs.filter(r => r.ch === ch); if (!rs.length) continue;
  const m = {}; for (const r of rs) for (const [bk, o] of Object.entries(r.dmgByBoss || {})) m[bk] = (m[bk] || 0) + sum(o);
  if (Object.keys(m).length) P(`- 챕터 ${ch}: ${Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${R(v / rs.length)}`).join(' · ')}`);
}

// 4) 구역별
P('\n## 구역별 (판 평균, 모든 실력 — 전투 시간·피해·등장 적·처치 사이 4초 넘는 공백)\n');
for (const ch of [1, 2, 3, 4, 5, 6]) {
  const rs = runs.filter(r => r.ch === ch); if (!rs.length) continue;
  const zs = {}; for (const r of rs) for (const [k, z] of Object.entries(r.zones)) { if (z.chapter !== ch) continue; (zs[`s${z.stage + 1}z${z.zone + 1}`] ??= []).push({ ...z, prof: r.profile }); }
  P(`\n**챕터 ${ch}**\n`);
  P('| 구역 | 보스 | 전투(초) | 이동(초) | 피해 (초심/보통/숙련) | 쓰러짐 합 | 등장 적 수 | 처치·피격 없는 4초+ 합(초) | 비율 | 아무 타격 없는 4초+ 합(초) | 음식 | 주된 적 |');
  P('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, list] of Object.entries(zs).sort((a, b) => { const p = s => s.match(/s(\d+)z(\d+)/).slice(1).map(Number); const [a1, a2] = p(a[0]), [b1, b2] = p(b[0]); return a1 - b1 || a2 - b2; })) {
    const f = list.filter(z => z.fightSec != null);
    const dmgP = PROFS.map(pf => { const l = list.filter(z => z.prof === pf); return l.length ? R(avg(l.map(zoneDmg))) : '-'; }).join('/');
    const gap = avg(list.map(z => (z.gaps || []).reduce((a, b) => a + b, 0)));
    const fs_ = avg(f.map(z => z.fightSec));
    const foes = {}; for (const z of list) for (const t of Object.keys(z.foes)) foes[t] = (foes[t] || 0) + 1;
    P(`| ${k} | ${list.some(z => z.boss) ? '보스' : ''} | ${f.length ? R(fs_) : '-'} | ${R(avg(list.map(z => z.travelSec)))} | ${dmgP} | ${list.reduce((a, z) => a + z.deaths.length, 0)} | ${F1(avg(list.map(z => z.spawned)))} | ${F1(gap)} | ${fs_ ? R(gap / fs_ * 100) + '%' : '-'} | ${F1(avg(list.map(z => (z.idle || []).reduce((a, b) => a + b, 0))))} | ${F1(avg(list.map(z => z.food)))} | ${Object.entries(foes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t]) => t).join(', ')} |`);
  }
}

// 5) TTK
P('\n## 적 종류별 처치 시간 (등장→죽음 / 처음 맞음→죽음, 중앙값 초, 모든 챕터)\n');
const tt = {};
for (const r of runs) for (const [t, o] of Object.entries(r.ttk || {})) { const x = tt[t] ??= { n: 0, spawn: [], hit: [], hp: [], ch: new Set() }; x.n += o.n; x.spawn.push(...o.spawn); x.hit.push(...o.hit); x.hp.push(o.hp); x.ch.add(r.ch); }
P('| 적 | 처치 수 | 등장→죽음 | 맞음→죽음 | 맞음→죽음 90% | 체력(챕터 배율 포함) | 챕터 |');
P('|---|---|---|---|---|---|---|');
const q90 = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * .9)]; };
for (const [t, x] of Object.entries(tt).sort((a, b) => b[1].n - a[1].n)) P(`| ${t} | ${x.n} | ${F1(med(x.spawn))} | ${F1(med(x.hit) ?? 0)} | ${F1(q90(x.hit) ?? 0)} | ${R(Math.min(...x.hp))}~${R(Math.max(...x.hp))} | ${[...x.ch].sort().join(',')} |`);

// 6) 골드
P('\n## 골드 수입 (챕터 1판, 보스 보너스 포함)\n');
P('| 챕터 | 실력 | 판 | 골드/판 | 고어 보너스 | 주운 동전 | 고어 상위 |');
P('|---|---|---|---|---|---|---|');
for (const ch of [1, 2, 3, 4, 5, 6]) for (const pf of PROFS) {
  const rs = runs.filter(r => r.ch === ch && r.profile === pf && r.end === 'clear'); if (!rs.length) continue;
  const gb = {}; for (const r of rs) for (const [k, v] of Object.entries(r.goreBy || {})) gb[k] = (gb[k] || 0) + v;
  P(`| ${ch} | ${PN[pf]} | ${rs.length} | ${R(avg(rs.map(r => r.banked || r.scrap)))} | ${R(avg(rs.map(r => r.gold?.gore || 0)))} | ${R(avg(rs.map(r => r.gold?.pickup || 0)))} | ${Object.entries(gb).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${R(v / rs.length)}`).join(' · ')} |`);
}

// 7) 특성
P('\n## 특성 — 제시·고름·효과\n');
const off = {}, pick = {};
for (const r of runs) for (const o of r.offers || []) { for (const c of o.offer) off[c.name] = (off[c.name] || 0) + 1; pick[o.pick] = (pick[o.pick] || 0) + 1; }
P(`- 판 안 특성 고르기 ${runs.reduce((a, r) => a + (r.offers?.length || 0), 0)}번 (봇은 무작위로 고름). 제시 횟수: ${Object.entries(off).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
const pfx = { corpsebomb: 0, corpsebombKills: 0, executioner: 0, secondwind: 0 }; for (const r of runs) for (const k in pfx) pfx[k] += r.perkFx?.[k] || 0;
const hb = {}; for (const r of runs) for (const [k, v] of Object.entries(r.healBy || {})) hb[k] = (hb[k] || 0) + v;
P(`- 효과 합: 시체 폭탄 ${pfx.corpsebomb}번(죽인 적 ${pfx.corpsebombKills}) · 처형자 즉사 ${pfx.executioner} · 오뚝이 ${pfx.secondwind} · 음식 아닌 회복 ${Object.entries(hb).map(([k, v]) => `${k} ${R(v)}`).join(' · ')}`);

// 8) 봇 행동
P('\n## 봇 행동 (판 평균)\n');
P('| 실력 | 판 | 피하기 | 바닥 위험 비킴 | 잡기 | 던지기 | 숄더 태클 | 보스 응징 틈 | 막힘 보정 | 시간 초과 판 |');
P('|---|---|---|---|---|---|---|---|---|---|');
for (const pf of PROFS) { const rs = runs.filter(r => r.profile === pf); if (!rs.length) continue;
  P(`| ${PN[pf]} | ${rs.length} | ${R(avg(rs.map(r => r.dodges)))} | ${R(avg(rs.map(r => r.hazardDodges || 0)))} | ${F1(avg(rs.map(r => r.grabs)))} | ${F1(avg(rs.map(r => r.throws)))} | ${F1(avg(rs.map(r => r.dashAtks || 0)))} | ${F1(avg(rs.map(r => r.punishes || 0)))} | ${F1(avg(rs.map(r => r.nudges)))} | ${rs.filter(r => r.end === 'timeout').length} |`); }
P('\n원자료 파일: ' + files.join(', '));
console.log(out.join('\n'));
fs.writeFileSync(path.join(DIR, 'summary.json'), JSON.stringify(summ, null, 1));
