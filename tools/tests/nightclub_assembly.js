// [nightclub] 지옥 나이트클럽 무작위 조립 규칙 검사 (브라우저 없이 node만): 시드 여러 개(기본 2000)로 assembleNightclub을 돌려 규칙 위반을 셈
//  사용: node nightclub_assembly.js [n=2000]
//  규칙: 나르텍스로 시작 · 바로 다음 신랑(첫 전투 방) · 앱스(보스)로 끝 · 앱스 바로 앞은 쉬어 가는 회랑 · 길이 범위 · 전투 방 3~4개(겹치지 않음) ·
//   쉬어 가는 회랑이 연달아 오지 않음 · 전투 방이 연달아 같은 것 아님 · 구역 = 전투 방 수 + 보스 1 · 구역 중심이 그 방 안 · 보스 구역이 마지막 ·
//   바닥 높이가 끊기지 않음(계단은 경사) · 런웨이 구역 화면(±8.8 m)이 무대 위 · 납골당 구역 화면이 낮은 바닥 · 쇠창살 최대 수·구역 밖 아님 ·
//   난이도 단계가 줄지 않음 · 방 사이 아치 = 방 수 - 1
const fs = require('fs'), path = require('path'), os = require('os');
const SRC = path.resolve(__dirname, '../../static/game/js');
const N = +(process.argv[2] ?? 2000);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pq_club_'));
for (const f of fs.readdirSync(SRC)) if (f.endsWith('.js')) fs.copyFileSync(path.join(SRC, f), path.join(TMP, f));
fs.writeFileSync(path.join(TMP, 'package.json'), '{"type":"module"}');
(async () => {
  const { assembleNightclub, makeElev } = await import(path.join(TMP, 'nightclub.js'));
  const { NIGHTCLUB_PARTS: P, NIGHTCLUB_ASSEMBLY: A, NIGHTCLUB: NC } = await import(path.join(TMP, 'config.js'));
  const viol = {}, bad = (k, s) => { (viol[k] ??= []).push(s); };
  const lens = [], arenaN = {}, use = {}, grates = {};
  const HALF = 8.8;
  for (let seed = 0; seed < N; seed++) {
    const L = assembleNightclub(seed), seq = L.seq, el = makeElev(L);
    lens.push(L.L);
    if (seq[0] !== 'narthex') bad('나르텍스로 시작하지 않음', seed);
    if (seq[1] !== 'nave') bad('신랑이 첫 전투 방이 아님', seed);
    if (seq[seq.length - 1] !== 'apse') bad('앱스로 끝나지 않음', seed);
    if (!A.rest.includes(seq[seq.length - 2])) bad('앱스 앞이 회랑이 아님', seed);
    if (L.L < A.len[0] || L.L > A.len[1]) bad('길이 범위 밖 ' + L.L, seed);
    const arenas = seq.filter(k => P[k].zone && !P[k].zone.boss);
    arenaN[arenas.length] = (arenaN[arenas.length] ?? 0) + 1;
    if (arenas.length < A.arenas[0] || arenas.length > A.arenas[A.arenas.length - 1]) bad('전투 방 수', seed);
    if (new Set(arenas).size !== arenas.length) bad('같은 전투 방이 두 번', seed);
    for (let i = 1; i < seq.length; i++) { if (A.rest.includes(seq[i]) && A.rest.includes(seq[i - 1])) bad('회랑 연달아', seed); if (seq[i] === seq[i - 1]) bad('같은 방 연달아', seed); }
    for (const k of seq) use[k] = (use[k] ?? 0) + 1;
    if (L.zones.length !== arenas.length + 1) bad('구역 수', seed);
    if (!L.zones[L.zones.length - 1].boss || L.zones.filter(z => z.boss).length !== 1) bad('보스 구역이 마지막 하나가 아님', seed);
    for (const z of L.zones) {
      const p = L.parts.find(q => z.cx >= q.a && z.cx < q.b);
      if (!p || p.key !== z.part) bad('구역 중심이 방 밖', seed);
      if (z.trigger >= z.cx || z.trigger < p.a) bad('트리거 위치', seed);
      if (p.room === 'runway') for (let x = z.cx - HALF + 1; x <= z.cx + HALF - 1; x += .5) if (Math.abs(el(x) - NC.runH) > .01) { bad('런웨이 구역 화면이 무대 밖', seed); break; }
      if (p.room === 'crypt') for (let x = z.cx - HALF + 1; x <= z.cx + HALF - 1; x += .5) if (Math.abs(el(x) - NC.cryptY) > .01) { bad('납골당 구역 화면이 낮은 바닥 밖', seed); break; }
      if (!z.waves.length || z.waves.some(w => !w.length)) bad('빈 웨이브', seed);
    }
    const tiers = L.zones.filter(z => !z.boss).map(z => z.tier);
    for (let i = 1; i < tiers.length; i++) if (tiers[i] < tiers[i - 1]) bad('난이도 단계가 줄어듦', seed);
    for (let x = -10; x < L.L + 10; x += .1) if (Math.abs(el(x + .1) - el(x)) > .12) { bad('바닥 높이 끊김 x=' + x.toFixed(1), seed); break; }
    if (L.grates.length > A.maxGrates) bad('쇠창살 너무 많음', seed);
    grates[L.grates.length] = (grates[L.grates.length] ?? 0) + 1;
    for (const g of L.grates) if (!L.zones.some(z => Math.abs(z.cx - g.x) < 12)) bad('쇠창살이 전투 방 밖', seed);
    if (L.portals.length !== seq.length - 1) bad('아치 수', seed);
  }
  lens.sort((a, b) => a - b);
  console.log(`시드 ${N}개: 길이 ${lens[0]}~${lens[lens.length - 1]} m (중간 ${lens[lens.length >> 1]}), 전투 방 수 ${JSON.stringify(arenaN)}, 쇠창살 수 ${JSON.stringify(grates)}`);
  console.log('방 쓰임:', JSON.stringify(use));
  const ks = Object.keys(viol);
  for (const k of ks) console.log(`위반: ${k} — ${viol[k].length}회 (예: 시드 ${viol[k].slice(0, 5).join(', ')})`);
  console.log(ks.length ? 'FAIL' : 'checks: all ok');
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(ks.length ? 1 : 0);
})();
