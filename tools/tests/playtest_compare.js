// [playtest] 기준선(out/baseline/*.json)과 새 측정(out/playtest_<접두>*.json)을 챕터별로 비교하는 마크다운 표
// 실행: cd tools/tests && node playtest_compare.js A > out/playtest_compare.md   (A = 새 측정 TAG 접두)
//  기준선에서 빼는 판: SPEED=1 시험판 중 시간 초과(앞 구역만 있음) · 승강로 무한 추락 판(추락 50회 넘음)
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'out'), PRE = process.argv[2] || 'A', EXCL = (process.env.EXCLUDE || '').split(',').filter(Boolean);   // EXCLUDE=A1:6,A2:6 → 그 파일의 그 챕터 판은 뺌
const load = (dir, re) => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => re.test(f)).flatMap(f => JSON.parse(fs.readFileSync(path.join(dir, f))).map(r => ({ ...r, file: f }))) : [];
const base = [...load(path.join(OUT, 'baseline'), /^playtest_P\d\.json$/), ...load(path.join(OUT, 'baseline', 'pt_pilot'), /\.json$/).filter(r => r.end === 'clear')];
const after = load(OUT, new RegExp(`^playtest_(${PRE.split(',').join('|')})\\d*\\.json$`)).filter(r => !EXCL.includes(r.file.replace(/^playtest_|\.json$/g, '') + ':' + r.ch));
const BOSS = ['boss', 'butcher', 'queen', 'rp_boss', 'tg_dragon'];
const falls = r => r.deaths.filter(d => d.by === 'FALL').length;
const valid = r => falls(r) < 50;
function stat(r) {
  const s = { dmg: 0, heal: r.food.heal + r.otherHeal, nbD: 0, nbH: 0, nbN: 0, nbDeaths: 0, bD: 0, bDeaths: 0, bSec: 0, deaths: r.deaths.length, falls: falls(r) };
  for (const z of Object.values(r.zones)) {
    const d = z.fightDmg + z.travelDmg, h = z.foodHeal + z.otherHeal, boss = Object.keys(z.foes).some(f => BOSS.includes(f));
    s.dmg += d;
    if (boss) { s.bD += d; s.bDeaths += z.deaths.length; s.bSec += z.fightSec ?? (r.end === 'clear' ? 0 : r.gameSec - ((z.tLock ?? 0) - (r.t0 ?? 0))); }
    else { s.nbD += d; s.nbH += h; s.nbN++; s.nbDeaths += z.deaths.length; }
  }
  return s;
}
const R = Math.round, avg = (a, f) => a.length ? a.reduce((x, r) => x + f(r), 0) / a.length : NaN;
const f1 = v => Number.isNaN(v) ? '-' : R(v), f2 = v => Number.isNaN(v) ? '-' : v.toFixed(2);
console.log('| 챕터 | 판 (기준→후) | 클리어 | 받은 피해/판 | 일반 구역 회복/피해 | 쓰러짐/판 (일반 / 보스) | 보스전 피해/판 | 보스전 시간(초) | 시작 최대 체력 |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const ch of [1, 3, 4, 5, 6]) {
  const B = base.filter(r => r.ch === ch && valid(r)), A = after.filter(r => r.ch === ch && valid(r));
  const col = (fn, fmt = f1) => `${fmt(avg(B, r => fn(stat(r), r)))} → ${fmt(avg(A, r => fn(stat(r), r)))}`;
  console.log(`| ${ch} | ${B.length} → ${A.length} | ${B.filter(r => r.end === 'clear').length}/${B.length} → ${A.filter(r => r.end === 'clear').length}/${A.length} | ${col(s => s.dmg)} | ${col(s => s.nbH / Math.max(1, s.nbD), f2)} | ${col(s => s.nbDeaths)} / ${col(s => s.bDeaths)} | ${col(s => s.bD)} | ${col(s => s.bSec)} | ${col((s, r) => r.maxHpIn)} |`);
}
console.log('\n### 보급 음식 (떨어진 수 → 먹은 수)\n');
console.log('| 챕터 | 기준선: 먹은 음식 전체 / 떨어진 보급 | 후: 먹은 보급 / 떨어진 보급 (비율) · 그 밖의 음식 |');
console.log('|---|---|---|');
for (const ch of [3, 4, 5, 6]) {
  const B = base.filter(r => r.ch === ch && valid(r)), A = after.filter(r => r.ch === ch && valid(r));
  const bs = B.map(r => `${r.food.n}/${r.food.supply}`).join(', ');
  const as = A.map(r => `${r.food.supplyEaten ?? '?'}/${r.food.supply} (${r.food.supply ? R((r.food.supplyEaten ?? 0) / r.food.supply * 100) : 0}%) · ${r.food.other ?? '?'}`).join(', ');
  console.log(`| ${ch} | ${bs} | ${as} |`);
}
console.log('\n### 추락 (FALL) 횟수 — 판별\n');
for (const ch of [3, 5, 6]) console.log(`- 챕터 ${ch}: 기준선 ${base.filter(r => r.ch === ch).map(falls).join(', ')} → 후 ${after.filter(r => r.ch === ch).map(falls).join(', ')}`);
console.log('\n### 고른 특성 (후) — 판별\n');
let L = 0, Lp = 0, offers = 0;
for (const r of after.sort((a, b) => a.ch - b.ch)) {
  const lo = (r.offers || []).reduce((n, o) => n + o.offer.filter(x => x.tier === 'l').length, 0); L += lo; offers += (r.offers || []).length;
  const lp = (r.offers || []).filter(o => /\(l\)$/.test(o.pick)).length; Lp += lp;
  console.log(`- 챕터 ${r.ch} (${r.file}): 시작 ${r.startPerks.length}개 [${r.startPerks.join(', ')}] · 판 안에서 고름 ${(r.offers || []).length}번: ${(r.offers || []).map(o => o.pick).join(', ') || '-'} · 전설 제시 ${lo}장 / 고름 ${lp} · 효과: 시체 폭탄 ${r.perkFx?.corpsebomb ?? 0}번(${r.perkFx?.corpsebombKills ?? 0}명) · 처형 ${r.perkFx?.executioner ?? 0} · 오뚝이 ${r.perkFx?.secondwind ?? 0} · 음식 아닌 회복(식량·피의 맛·보스방 정비) ${R(r.otherHeal)} · 보스방 입장 체력 ${(() => { const z = Object.values(r.zones).find(z => z.boss); return z?.hpLockStart != null ? z.hpLockStart + '/' + z.max : '-'; })()} · 보스 절반 음식 ${r.events.filter(e => e.type === 'bossFood').length}번${r.tgLog ? ' · tgLog ' + JSON.stringify(r.tgLog) + ` · 끝 단계 ${r.tgPh} 체력 ${r.tgHp}` : ''}`);
}
console.log(`\n판 안 특성 고르기 ${offers}번, 제시된 카드 ${offers * 3}장 중 전설 ${L}장 (${offers ? R(L / offers / 3 * 100) : 0}%), 전설을 고른 횟수 ${Lp}`);
