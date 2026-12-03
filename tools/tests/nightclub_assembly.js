// [nightclub] 지옥 나이트클럽 무작위 조립 규칙 검사 (브라우저 없이 node만): 시드 여러 개(기본 2000)로 assembleNightclub을 돌려 규칙 위반을 셈
//  사용: node nightclub_assembly.js [n=2000]
//  규칙('사망유희'식 탑): 나르텍스 → 신랑(1층) → [계단 → 가운데 층] × 3~4(겹치지 않음) → 계단 → 앱스(꼭대기 보스) · 층 바닥이 계단마다 floorH씩 오름 ·
//   구역 = 층마다 하나(앞에서부터 층 번호 순서) + 마지막이 보스 · 층 주인(masters)이 마지막 웨이브 · 난이도 단계가 줄지 않음 · 계단 철문은 바로 아래 층 구역이 엶 ·
//   잠긴 화면(±7.8 m)이 그 층의 평평한 바닥(런웨이는 무대 위) · 다음 계단 철문이 잠긴 화면 오른쪽 끝에 걸쳐 보임 · 바닥 높이가 끊기지 않음 · 쇠창살 최대 수·전투 층 안
const fs = require('fs'), path = require('path'), os = require('os');
const SRC = path.resolve(__dirname, '../../static/game/js');
const N = +(process.argv[2] ?? 2000);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pq_club_'));
for (const f of fs.readdirSync(SRC)) if (f.endsWith('.js')) fs.copyFileSync(path.join(SRC, f), path.join(TMP, f));
fs.writeFileSync(path.join(TMP, 'package.json'), '{"type":"module"}');
(async () => {
  const { assembleNightclub, makeElev, makeZRange, makeVoid } = await import(path.join(TMP, 'nightclub.js'));
    const { NIGHTCLUB_PARTS: P, NIGHTCLUB_ASSEMBLY: A, NIGHTCLUB: NC } = await import(path.join(TMP, 'config.js'));
  const { LANE } = await import(path.join(TMP, 'config.js')); LANE.zMin = NC.laneZMin;   // [stairs] 나이트클럽 스테이지 동안의 걷는 길
  const viol = {}, bad = (k, s) => { (viol[k] ??= []).push(s); };
  const lens = [], arenaN = {}, use = {}, grates = {};
  const HALF = 8.8;
  const { NIGHTCLUB_WAVES: W } = await import(path.join(TMP, 'config.js'));
  for (let seed = 0; seed < N; seed++) {
    const L = assembleNightclub(seed), seq = L.seq, el = makeElev(L);
    lens.push(L.L);
    if (seq[0] !== 'narthex' || seq[1] !== 'nave') bad('1층(나르텍스·신랑)으로 시작하지 않음', seed);
    if (seq[seq.length - 1] !== 'apse' || seq[seq.length - 2] !== 'stair') bad('계단 → 앱스로 끝나지 않음', seed);
    for (let i = 2; i < seq.length; i++) if ((i % 2 === 0) !== (seq[i] === 'stair')) { bad('계단·층이 번갈아 오지 않음', seed); break; }
    const mids = seq.slice(2, -1).filter(k => k !== 'stair');
    arenaN[mids.length] = (arenaN[mids.length] ?? 0) + 1;
    if (mids.length < A.mid[0] || mids.length > A.mid[A.mid.length - 1]) bad('가운데 층 수', seed);
    if (new Set(mids).size !== mids.length || mids.some(k => !A.side.includes(k))) bad('가운데 층이 겹치거나 목록 밖', seed);
    for (const k of seq) use[k] = (use[k] ?? 0) + 1;
    // 층 높이
    let fy = 0;
    for (const p of L.parts) { if (Math.abs(p.y - fy) > 1e-6) bad('층 바닥 높이', seed); if (p.key === 'stair') { if (Math.abs(p.y1 - p.y - NC.floorH) > 1e-6) bad('계단이 한 층을 안 오름', seed); fy = p.y1; } }
    if (L.zones.length !== mids.length + 2) bad('구역 수', seed);
    if (!L.zones[L.zones.length - 1].boss || L.zones.filter(z => z.boss).length !== 1) bad('보스 구역이 마지막 하나가 아님', seed);
    L.zones.forEach((z, i) => {
      if (i && z.cx <= L.zones[i - 1].cx) bad('구역 순서', seed);
      if (z.floor !== i) bad('구역 층 번호', seed);
      const p = L.parts.find(q => z.cx >= q.a && z.cx < q.b);
      if (!p || p.key !== z.part) bad('구역 중심이 방 밖', seed);
      if (z.trigger >= z.cx || z.trigger < p.a) bad('트리거 위치', seed);
      const want = p.room === 'runway' ? p.y + NC.runH : p.y;
      for (let x = z.cx - HALF + 1; x <= z.cx + HALF - 1; x += .5) if (Math.abs(el(x) - want) > .01) { bad(p.room === 'runway' ? '런웨이 구역 화면이 무대 밖' : '잠긴 화면 바닥이 평평하지 않음', seed); break; }
      if (!z.waves.length || z.waves.some(w => !w.length)) bad('빈 웨이브', seed);
      const M = W.masters[p.room];
      if (!z.boss && M && (z.master !== M.type || z.waves[z.waves.length - 1].join() !== M.type)) bad('층 주인이 마지막 웨이브가 아님', seed);
      if (!z.boss) { const st = L.stairs.find(s => s.zone === i); if (!st) bad('층 위 계단 없음', seed); else if (st.a + NC.stairs.gateX - z.cx > 10.9) bad('잠긴 화면에서 계단 철문이 안 보임 ' + (st.a - z.cx).toFixed(1), seed); }
    });
    const tiers = L.zones.filter(z => !z.boss).map(z => z.tier);
    for (let i = 1; i < tiers.length; i++) if (tiers[i] < tiers[i - 1]) bad('난이도 단계가 줄어듦', seed);
    for (let x = -10; x < L.L + 10; x += .1) if (Math.abs(el(x + .1) - el(x)) > .12) { bad('바닥 높이 끊김 x=' + x.toFixed(1), seed); break; }
    if (L.grates.length > A.maxGrates) bad('쇠창살 너무 많음', seed);
    grates[L.grates.length] = (grates[L.grates.length] ?? 0) + 1;
    for (const g of L.grates) if (!L.zones.some(z => !z.boss && Math.abs(z.cx - g.x) < 12)) bad('쇠창살이 전투 층 밖', seed);
    if (L.portals.length !== seq.length - 1) bad('아치 수', seed);
    // [stairs] 좁은 계단: 걷는 폭이 끊기지 않고(한 걸음에 확 밀리지 않음) · 걷는 폭 안에 허공이 없고 · 계단 위(층계참 사이)는 좁은 폭 그대로
    const zr = makeZRange(L), vd = makeVoid(L), S = NC.stairs;
    let prev = null;
    for (let x = -5; x < L.L + 5; x += .05) {
      const r = zr(x), lo = r ? r[0] : LANE.zMin, hi = r ? r[1] : LANE.zMax;
      if (prev && (Math.abs(lo - prev[0]) > .2 || Math.abs(hi - prev[1]) > .2)) { bad('걷는 폭이 갑자기 바뀜 x=' + x.toFixed(2), seed); break; }
      prev = [lo, hi];
      if ([lo, (lo + hi) / 2, hi].some(z => vd(x, z))) { bad('걷는 폭 안에 허공 x=' + x.toFixed(2), seed); break; }
    }
    for (const st of L.stairs) {
      for (let x = st.a + 1; x < st.b - 1; x += .5) { const r = zr(x); if (!r || r[0] < S.z0 || r[1] > S.z1) { bad('계단 위 걷는 폭이 계단보다 넓음', seed); break; } }
      if (!vd((st.a + st.b) / 2, S.z0 - .5) || !vd((st.a + st.b) / 2, S.z1 + .5)) bad('계단 옆이 허공이 아님', seed);
    }
  }
  lens.sort((a, b) => a - b);
  console.log(`시드 ${N}개: 길이 ${lens[0]}~${lens[lens.length - 1]} m (중간 ${lens[lens.length >> 1]}), 가운데 층 수 ${JSON.stringify(arenaN)}, 쇠창살 수 ${JSON.stringify(grates)}`);
  console.log('방 쓰임:', JSON.stringify(use));
  const ks = Object.keys(viol);
  for (const k of ks) console.log(`위반: ${k} — ${viol[k].length}회 (예: 시드 ${viol[k].slice(0, 5).join(', ')})`);
  console.log(ks.length ? 'FAIL' : 'checks: all ok');
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(ks.length ? 1 : 0);
})();
