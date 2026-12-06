// [playtest] playtest_bot.js 결과(out/playtest_*.json, out/pt_pilot/*.json)를 마크다운 표로 요약
// 실행: cd tools/tests && node playtest_summary.js > out/playtest_tables.md
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'out');
const files = [...fs.readdirSync(OUT).filter(f => /^playtest_.*\.json$/.test(f)).map(f => path.join(OUT, f)),
  ...(fs.existsSync(path.join(OUT, 'pt_pilot')) ? fs.readdirSync(path.join(OUT, 'pt_pilot')).filter(f => f.endsWith('.json')).map(f => path.join(OUT, 'pt_pilot', f)) : [])];
const runs = [];
for (const f of files) for (const r of JSON.parse(fs.readFileSync(f))) { r.file = path.basename(path.dirname(f)) === 'pt_pilot' ? 'pilot/' + path.basename(f) : path.basename(f); if (r.opt?.speed == null) r.opt = { ...(r.opt || {}), speed: 1 }; runs.push(r); }
runs.sort((a, b) => a.ch - b.ch);
const R = Math.round;
const top = (o, n = 4) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${R(v)}`).join(', ');
console.log('## 판별 요약\n');
console.log('| 챕터 | 파일 | 결과 | 게임 시간(초) | 진행 | 체력 시작→끝 | 받은 피해 합 | 음식(회복) / 보급 음식 | 상자 | 처치 | 사망(첫 사망) | 최저 체력 | 막힘 보정 |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
const agg = {};
for (const r of runs) {
  const dmg = Object.values(r.dmgBy).reduce((a, b) => a + b, 0);
  const d0 = r.deaths[0];
  const zonesCleared = Object.values(r.zones).filter(z => z.hpLockEnd != null).length;
  console.log(`| ${r.ch} | ${r.file}${r.opt.speed > 1 ? ' ×' + r.opt.speed : ''} | ${r.end} | ${r.gameSec} | s${r.endStage} 구역 ${r.endZone}/${r.nZones} · x ${r.endX}/${r.L} | ${R(r.hpIn)}/${r.maxHpIn} → ${r.hpOut}/${r.maxHpOut} | ${R(dmg)} | ${r.food.n}(+${R(r.food.heal)}) / ${r.food.supply} | ${r.crates} | ${r.kills} | ${r.deaths.length}${d0 ? ` (s${d0.stage}z${d0.zone} ${d0.by}, ${d0.t}초)` : ''} | ${R(r.minHpRatio * 100)}% | ${r.nudges} |`);
  const A = agg[r.ch] ??= { n: 0, dmg: 0, heal: 0, sec: 0, deaths: 0, src: {}, zones: {} };
  A.n++; A.dmg += dmg; A.heal += r.food.heal + r.otherHeal; A.sec += r.gameSec; A.deaths += r.deaths.length;
  for (const [k, v] of Object.entries(r.dmgBy)) A.src[k] = (A.src[k] || 0) + v;
  for (const [k, z] of Object.entries(r.zones)) {
    const Z = A.zones[k] ??= { n: 0, dmg: 0, fsec: 0, fn: 0, food: 0, heal: 0, crates: 0, deaths: [], start: [], end: [], foes: {}, w: {} };
    Z.n++; Z.dmg += z.fightDmg + z.travelDmg; Z.food += z.food; Z.heal += z.foodHeal + z.otherHeal; Z.crates += z.crates; Z.deaths.push(...z.deaths);
    if (z.fightSec != null) { Z.fsec += z.fightSec; Z.fn++; }
    if (z.hpLockStart != null) Z.start.push(R(z.hpLockStart / z.max * 100));
    if (z.hpLockEnd != null) Z.end.push(R(z.hpLockEnd / z.max * 100));
    for (const f of Object.keys(z.foes)) Z.foes[f] = 1;
    for (const w of z.weapons) Z.w[w] = 1;
  }
}
console.log('\n## 챕터별 구역 표 (모든 판 합산, 피해 = 판 평균, 체력 % = 판별 값 나열)\n');
for (const [ch, A] of Object.entries(agg)) {
  console.log(`### 챕터 ${ch} — ${A.n}판, 판 평균 피해 ${R(A.dmg / A.n)}, 판 평균 회복 ${R(A.heal / A.n)}, 사망 합 ${A.deaths}, 피해 출처: ${top(A.src, 8)}\n`);
  console.log('| 구역 | 잠길 때 체력% | 풀릴 때 체력% | 평균 피해 | 전투 시간(초) | 음식(회복) | 상자 | 사망 | 등장 적 | 무기 |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, Z] of Object.entries(A.zones).sort()) {
    if (!Z.start.length && !Z.dmg && !Z.food) continue;
    console.log(`| ${k} | ${Z.start.join(' / ')} | ${Z.end.join(' / ')} | ${R(Z.dmg / Z.n)} | ${Z.fn ? R(Z.fsec / Z.fn) : '-'} | ${Z.food}(+${R(Z.heal)}) | ${Z.crates} | ${Z.deaths.join(', ') || '-'} | ${Object.keys(Z.foes).join(', ')} | ${Object.keys(Z.w).join(', ')} |`);
  }
  console.log('');
}
