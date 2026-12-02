// 육포 공장 무작위 조립 규칙 검사 (브라우저 없이 node만): 시드 여러 개(기본 2000)로 assembleFactory를 돌려 규칙 위반을 셈 + 길이·전투 수 분포
//  사용: node factory_assembly.js [n=2000]
//  규칙: 입구로 시작·피날레로 끝, 고정 배치로 떨어지지 않음, 길이 범위, 전투 수 범위, 구덩이 끝 → 구덩이 시작 금지, 경사로 바로 뒤 구덩이 금지,
//   컨베이어 통로 앞은 구덩이, 바닥 높이가 끊기지 않음(층이 다르면 경사로), 피날레 앞은 2층, 전망 1개 이상, 경사로 3개 이상(내리막 1개 이상),
//   전투 사이엔 쉬어 가는 파트, 같은 전투 파트가 연달아 오지 않음, 구역 중심 ±5 m 구덩이 없음, 구역 중심 길 가운데가 (역회전이 아닌) 컨베이어 아님,
//   난이도 단계가 늘어남(첫 전투 1단계·마지막 4단계), 건조대 = 전투 두 개에 하나, 우리마다 문이 한 번은 터짐, 먼 배경 구간 = 파트 수
//   [traps] 화면 폭(17.6 m) 창마다 위험 요소(구덩이·컨베이어·경사로·도축 레일·함정·피날레) 하나 이상, 함정이 구덩이·우리·건조대·레일·경사로·다른 함정과 안 겹침
const fs = require('fs'), path = require('path'), os = require('os');
const SRC = path.resolve(__dirname, '../../static/game/js');
const N = +(process.argv[2] ?? 2000);
// 게임 js는 ES 모듈(.js) → 임시 폴더에 복사 + package.json type: module 로 불러옴
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pq_asm_'));
for (const f of fs.readdirSync(SRC)) if (f.endsWith('.js')) fs.copyFileSync(path.join(SRC, f), path.join(TMP, f));
fs.writeFileSync(path.join(TMP, 'package.json'), '{"type":"module"}');
(async () => {
  const { assembleFactory, makeElev, rackOk } = await import(path.join(TMP, 'factory.js'));
  const { FACTORY_PARTS: P, FACTORY_ASSEMBLY: A } = await import(path.join(TMP, 'config.js'));
  const { hazardGaps, trapOk } = await import(path.join(TMP, 'factory_traps.js'));
  const WIN = 17.6;   // 화면 폭 (viewHalf 8.8 × 2)
  const gapMax = [], trapN = [], kinds = {}, autoN = [];
  const viol = {}, bad = (k, s) => { (viol[k] ??= []).push(s); };
  const lens = [], arenaN = {}, ramps = {}, partUse = {}, floorSeq = {};
  for (let seed = 0; seed < N; seed++) {
    const L = assembleFactory(seed), seq = L.seq;
    if (!L.tries) bad('고정 배치로 떨어짐', seed);
    lens.push(L.L);
    if (L.L < A.len[0] || L.L > A.len[1]) bad('길이 범위 밖', seed + ':' + L.L);
    if (seq[0] !== 'entrance' || seq[seq.length - 1] !== 'finale') bad('입구·피날레', seed);
    const arenas = seq.filter(k => P[k].zone && !P[k].zone.boss);
    arenaN[arenas.length] = (arenaN[arenas.length] ?? 0) + 1;
    if (arenas.length < A.arenas[0] || arenas.length > A.arenas[1]) bad('전투 수', seed);
    arenas.forEach(k => partUse[k] = (partUse[k] ?? 0) + 1);
    for (let i = 1; i < seq.length; i++) {
      const p = P[seq[i]], q = P[seq[i - 1]];
      if (q.pitEnd && p.pitStart) bad('구덩이 끝 → 구덩이 시작', seed);
      if (q.ramp && p.pitStart) bad('경사로 바로 뒤 구덩이', seed);
      if (p.needPitBefore && !q.pitEnd) bad('컨베이어 통로 앞이 구덩이 아님', seed);
      if (p.zone && !p.zone.boss && q.zone && !q.zone.boss) bad('전투 사이 쉬어 가는 파트 없음', seed);
    }
    for (let i = 1; i < arenas.length; i++) if (arenas[i] === arenas[i - 1]) bad('같은 전투 파트 연달아', seed);
    const el = makeElev(L), fin = L.finale;
    for (let x = -3; x < fin.a - .3; x += .25) if (Math.abs(el(x + .25) - el(x)) > .2) { bad('바닥 높이 끊김', seed + ':' + x); break; }
    if (Math.abs(el(fin.a - .01) - 3) > .05) bad('피날레 앞이 2층 아님', seed);   // 경사로가 피날레에 바로 닿아도 됨(예전 규칙)
    if (!seq.some(k => P[k].gallery)) bad('전망 없음', seed);
    const nr = L.ramps.length, downs = L.ramps.filter(r => r.to < r.from).length;
    ramps[nr] = (ramps[nr] ?? 0) + 1;
    if (nr < A.minMoves || downs < 1) bad('층 이동 부족', seed + ':' + nr + '/' + downs);
    // 층 흐름 (1층/2층 문자열)
    const fs_ = L.parts.filter(p => P[p.key].zone && !P[p.key].zone.boss).map(p => p.y > .01 ? '2' : '1').join('');
    floorSeq[fs_] = (floorSeq[fs_] ?? 0) + 1;
    const zs = L.zones.filter(z => !z.boss);
    for (const z of L.zones) {
      if (L.pits.some(p => p.b > z.cx - 5 && p.a < z.cx + 5) && !z.after) bad('구역 중심 근처 구덩이', seed);
      if (L.belts.some(b => !b.rev && z.cx >= b.a && z.cx < b.b && .5 >= b.z0 && .5 < b.z1 + 1)) bad('구역 중심 길 가운데 컨베이어', seed);
    }
    if (zs[0].tier !== 0 || zs[zs.length - 1].tier !== 3 || zs.some((z, i) => i && z.tier < zs[i - 1].tier)) bad('난이도 단계', seed);
    if (zs.some(z => z.tier >= 2 && z.waves.length < 3)) bad('뒤쪽 전투가 3웨이브 아님', seed);
    const wantRacks = Math.floor(arenas.length / A.rackEvery);
    if (L.racks.length !== wantRacks) bad('건조대 수', seed + ':' + L.racks.length + '/' + wantRacks);
    if (L.racks.some(r => !rackOk(L, r.x))) bad('건조대 자리', seed);
    // 우리: 웨이브마다 인간돼지를 우리 순서대로 빼 감 (game.cageWave와 같은 순서) → 문이 한 번도 안 터지는 우리
    L.zones.forEach((z, zi) => {
      const cs = L.cages.filter(c => c.zone === zi).map(c => ({ ...c, left: c.n, opened: false }));
      z.waves.forEach((w, wi) => { let pigs = w.filter(t => t === 'humanpig').length; for (const c of cs) { const t = Math.min(c.release[wi] ?? 0, c.left, pigs); if (t > 0) { c.left -= t; pigs -= t; c.opened = true; } } });
      if (cs.some(c => !c.opened)) bad('문이 안 터지는 우리', seed + ':' + z.part);
    });
    if (L.vista.length !== seq.length || L.vista.some(v => !v.theme)) bad('먼 배경 구간', seed);
    // [traps] 화면마다 함정 기믹: 위험 요소 없는 구간이 화면 폭보다 길면 위반
    const gaps = hazardGaps(L, 0, L.finale.a), gm = Math.max(0, ...gaps.map(([a, b]) => b - a));
    gapMax.push(gm);
    if (gm >= WIN) bad('위험 요소 없는 화면', seed + ':' + gaps.filter(([a, b]) => b - a >= WIN).map(([a, b]) => a.toFixed(1) + '~' + b.toFixed(1)).join('/'));
    trapN.push(L.traps.length); autoN.push(L.traps.filter(t => t.auto).length);
    for (const t of L.traps) kinds[t.kind] = (kinds[t.kind] ?? 0) + 1;
    for (const t of L.traps) { const rest = L.traps.filter(o => o !== t), all = L.traps; L.traps = rest; if (!trapOk(L, t)) bad('함정 자리 겹침', seed + ':' + t.kind + '@' + t.x); L.traps = all; }
  }
  lens.sort((a, b) => a - b);
  const q = f => lens[Math.min(lens.length - 1, Math.floor(f * lens.length))];
  const hist = {}; for (const l of lens) { const b = Math.floor(l / 10) * 10; hist[b] = (hist[b] ?? 0) + 1; }
  console.log(`시드 ${N}개 — 길이 m: 최소 ${lens[0]} / 10% ${q(.1)} / 중앙 ${q(.5)} / 90% ${q(.9)} / 최대 ${lens[lens.length - 1]}`);
  console.log('길이 분포(10 m):', JSON.stringify(hist));
  console.log('전투 수(보스 제외):', JSON.stringify(arenaN), ' 경사로 수:', JSON.stringify(ramps));
  console.log('전투 파트 사용:', JSON.stringify(partUse));
  console.log('전투 층 흐름 상위:', JSON.stringify(Object.entries(floorSeq).sort((a, b) => b[1] - a[1]).slice(0, 8)));
  gapMax.sort((a, b) => a - b); trapN.sort((a, b) => a - b);
  console.log(`[traps] 위험 요소 없는 가장 긴 구간(m): 중앙 ${gapMax[gapMax.length >> 1].toFixed(1)} / 최대 ${gapMax[gapMax.length - 1].toFixed(1)} (화면 폭 ${WIN}) · 함정 수: 최소 ${trapN[0]} / 중앙 ${trapN[trapN.length >> 1]} / 최대 ${trapN[trapN.length - 1]} (자동 평균 ${(autoN.reduce((s, v) => s + v, 0) / autoN.length).toFixed(1)}) · 종류 ${JSON.stringify(kinds)}`);
  console.log('예시 #4:', assembleFactory(4).seq.join(' → '), assembleFactory(4).L + ' m');
  const nv = Object.values(viol).reduce((s, v) => s + v.length, 0);
  for (const [k, v] of Object.entries(viol)) console.log(`위반 ${k}: ${v.length}개 (예: ${v.slice(0, 5).join(', ')})`);
  console.log(nv ? `FAIL: 위반 ${nv}개` : 'checks: all ok (위반 0)');
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(nv ? 1 : 0);
})();
