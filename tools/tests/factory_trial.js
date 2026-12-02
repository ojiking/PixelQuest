// 육포 공장 시험 플레이(무기방 G 키): 파트를 무작위로 조립한 배치 여러 개(시드)를 끝까지 지나 '시험 클리어' 후 층 시험장으로 돌아가는지
//  배치 검사: 층이 이어짐(피날레 전 바닥 높이가 끊기지 않음), 전투 구역 고정 중심 ±5 m 안에 구덩이 없음·길 가운데가 컨베이어 아님, 피날레로 끝남
//  탈출 우리: 갇힌 인간돼지가 그려짐 → 구역 웨이브 때 우리 문이 터지고 그 우리 앞에서 인간돼지가 나옴 / 매복 우리: 가까이 가면 터짐
//  피날레: 무너지는 바닥 → 덜컹이며 단계 낙하 → 시체 구덩이 착지(살아 있음, 추락사 아님) → 보스 구역 시작, 시체 장식 있음
// 적은 테스트가 대신 처치(느린 테스트 브라우저). 주인공이 쓰러지면 같은 배치로 처음부터 다시 시작하는지도 확인. 스크린샷 out/trial_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const SEEDS = (process.argv.find(a => a.startsWith('seeds=')) ?? 'seeds=4,2,12').slice(6).split(',').map(Number);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const seenAll = new Set();
  for (const seed of SEEDS) {
    await ev(seed => window.__game.labTrial(seed), seed); await page.waitForTimeout(800);
    const st0 = await ev(() => { const g = window.__game, f = g.stage.factory, el = g.stage.elev;
      // 배치 검사
      const bad = [];
      for (let x = -3; x < (f.finale ? f.finale.a : f.L) - .3; x += .25) if (Math.abs(el(x + .25) - el(x)) > .2) bad.push('층 끊김 x=' + x);
      for (const z of f.zones) {
        if (f.pits.some(p => p.b > z.cx - 5 && p.a < z.cx + 5)) bad.push('구역 중심 근처 구덩이 ' + z.cx);
        if (f.belts.some(b => !b.rev && z.cx >= b.a && z.cx < b.b && 0.5 >= b.z0 && 0.5 < b.z1 + 1)) bad.push('구역 중심 길 가운데가 컨베이어 ' + z.cx);   // 역회전 컨베이어 파트는 길 전체가 컨베이어(일부러)
      }
      if (f.seq[f.seq.length - 1] !== 'finale' || f.seq[0] !== 'entrance') bad.push('입구·피날레 순서');
      if (!f.seq.some(k => k.startsWith('gallery'))) bad.push('전망 파트 없음');
      if (f.vista.length !== f.seq.length || f.vista.some(v => !v.theme)) bad.push('vista 구간');
      return { seed: window.__factorySeed, seq: f.seq.join(','), L: f.L, trial: g.lab.trial, zones: g.stage.zones.length, cages: g.stage.cages.length, bad }; });
    console.log(`\n=== 배치 #${seed}:`, JSON.stringify(st0));
    if (!st0.trial || st0.zones < 5 || st0.seed !== seed) fails.push(`#${seed}: 시험 플레이가 시작되지 않음`);
    st0.bad.forEach(b => fails.push(`#${seed}: ${b}`));
    // 우리 안 갇힌 인간돼지 (그리는 데 쓰는 진짜 모델)
    const cg = await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < .3) await new Promise(r => setTimeout(r, 50)); return g.stage.cages.map(c => ({ x: c.x, n: c.captives?.length ?? 0, model: c.captives?.[0]?.modelKey, zone: c.zone, ambush: c.ambush })); });
    if (cg.some(c => c.n < 1 || c.model !== 'humanpig')) fails.push(`#${seed}: 우리 안에 갇힌 인간돼지가 없음`);
    // 매복 우리: 가까이 가면 터짐 (그 앞 구역을 끝낸 뒤 시험 — 다음 구역 트리거를 넘지 않게)
    const ambushTested = new Set();
    const finA = await ev(() => window.__game.stage.factory.finale.a);
    const testAmbush = async (upto, from = -1e9) => { for (const c of cg.filter(c => c.ambush && c.x < upto && c.x >= from && !ambushTested.has(c.x))) {
      ambushTested.add(c.x);
      const r = await ev(async cx => { const g = window.__game, p = g.player, c = g.stage.cages.find(q => q.x === cx);
        const before = c.gateT;
        p.x = g.floorAt(cx - 1, 0) > -50 ? cx - 1 : cx + 1; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vx = 0; const t0 = g.time; let out = 0;
        while (g.time - t0 < 2 && !(c.captives.some(e => e.leap && e.leap.t > .2))) await new Promise(r => setTimeout(r, 30));   // 뛰쳐나오는 순간 (스크린샷)
        window.__burstShot = true; await new Promise(r => setTimeout(r, 1)); return { before, t0, cx };
      }, c.x);
      await page.screenshot({ path: `${SP}/trial_${seed}_burst_${c.x}.png` });
      const r2 = await ev(async ({ before, t0, cx }) => { const g = window.__game, p = g.player, c = g.stage.cages.find(q => q.x === cx); let out = 0;
        while (g.time - t0 < 3) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp; for (const e of g.enemies) if (!e.dead && e.fromCage && Math.abs(e.x - cx) < 3) { out++; e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } }
        return { before, gateT: +c.gateT.toFixed(2), fired: c.fired, out, left: c.left }; }, r);
      console.log(' 매복 우리', c.x, JSON.stringify(r2));
      if (!(r2.before < 0 && r2.fired && r2.gateT > 0 && r2.out >= 1)) fails.push(`#${seed}: 매복 우리(x ${c.x})가 가까이 가도 안 터짐`);
    } };
    const seen = new Set();
    for (let zi = 0; zi < st0.zones; zi++) {
      const zt = await ev(zi => { const z = window.__game.stage.zones[zi]; return { after: z.after, trigger: z.trigger }; }, zi);
      const boss = zt.after;
      await testAmbush(boss ? finA : zt.trigger - 1);   // 피날레 통로의 매복 우리는 착지 뒤에
      if (boss) {
        // 피날레: 무너지는 바닥 위로 → 금 감 → 단계 낙하 → 착지
        const fall = await ev(async () => { const g = window.__game, p = g.player, fin = g.stage.factory.finale;
          for (const e of g.enemies) { e.hp = 0; e.dead = true; e.remove = true; }
          p.x = fin.a + 1; p.z = 0; p.y = fin.yUp; p.groundY = p.y; p.vx = 0; await new Promise(r => setTimeout(r, 200));
          p.x = fin.trigger + .3; const t0 = g.time; const phases = []; let minHp = p.hp, jolts = 0, prev = '';
          while (g.time - t0 < 30 && !fin.st.landed) { await new Promise(r => setTimeout(r, 50)); p.hp = Math.max(p.hp, 50);
            const ph = fin.st.phase; if (ph !== prev) { phases.push(ph + '@' + fin.st.y.toFixed(1)); if (ph === 'hang') jolts++; prev = ph; }
            if (ph === 'hang' && jolts === 1 && !window.__jshot) window.__jshot = true;
            for (const e of g.enemies) if (!e.dead && g.time - t0 > 6) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } }
          await new Promise(r => setTimeout(r, 400));
          return { phases, jolts, landed: fin.st.landed, py: +p.y.toFixed(2), alive: p.alive, fellOut: !!p.fellOut, bot: +g.bot.y.toFixed(1), botKo: g.bot.state === 'ko', lock: !!g.lock?.zone.boss, decor: g.stage.factoryProps.pitDecor, t: +(g.time - t0).toFixed(1) }; });
        console.log(' 피날레 낙하:', JSON.stringify(fall));
        if (!fall.landed || Math.abs(fall.py - (-36)) > .3 || !fall.alive || fall.fellOut) fails.push(`#${seed}: 시체 구덩이에 살아서 착지하지 못함`);
        if (fall.jolts < 3) fails.push(`#${seed}: 낙하 중 걸림(덜컹)이 3번 미만`);
        if (fall.botKo || Math.abs(fall.bot - (-36)) > 1) fails.push(`#${seed}: 펄리수가 같이 떨어지지 않음`);
        if (fall.lock) fails.push(`#${seed}: 착지하자마자 보스 구역이 잠김 (갱도 바닥은 보스 방이 아님)`);
        if (!(fall.decor > 10)) fails.push(`#${seed}: 시체 장식이 없음`);
        await page.screenshot({ path: `${SP}/trial_${seed}_landed.png` });
        await testAmbush(1e9, finA);   // 통로 매복 우리
      }
      const r = await ev(async zi => { const g = window.__game, p = g.player, z = g.stage.zones[zi];
        p.x = z.trigger + .5; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vx = 0;   // 피날레도: 착지 뒤 시체 방 한가운데로 걸어와야 잠김
        const t0 = g.time; const types = new Set(), cageOut = []; let maxQ = 0;
        while (g.time - t0 < 90) { await new Promise(r => setTimeout(r, 80)); p.hp = p.maxHp; if (p.y < -50) break;
          for (const e of g.enemies) if (!e.dead) { types.add(e.type); if (e.fromCage && !e.logged) { e.logged = true; cageOut.push([+e.x.toFixed(1), +e.z.toFixed(1)]); } if (!e.isBoss || g.time - t0 > 1.5) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); } }
          if (g.zoneIdx > zi && !g.lock) break; }
        const cages = g.stage.cages.filter(c => c.zone === z.idx).map(c => ({ x: c.x, gate: c.gateT >= 0, left: c.left, n: c.n, inside: c.captives.length }));
        return { done: g.zoneIdx > zi, cx: g.lock?.cx ?? z.cx, types: [...types], cageOut, cages }; }, zi);
      r.types.forEach(t => { seen.add(t); seenAll.add(t); });
      console.log(` 구역 ${zi + 1}:`, JSON.stringify(r));
      if (!r.done) fails.push(`#${seed}: 구역 ${zi + 1}이 끝나지 않음`);
      for (const c of r.cages) {
        if (c.left >= c.n || !c.gate) fails.push(`#${seed}: 구역 ${zi + 1} 우리(x ${c.x}) 문이 안 터짐`);
        if (!r.cageOut.some(([x]) => Math.abs(x - c.x) < 2.6)) fails.push(`#${seed}: 우리(x ${c.x}) 앞에서 인간돼지가 안 나옴`);
        if (c.inside !== c.left) fails.push(`#${seed}: 우리 안 남은 수(${c.inside})가 맞지 않음(${c.left})`);
      }
      await page.screenshot({ path: `${SP}/trial_${seed}_z${zi + 1}.png` });
    }
    for (const t of ['humanpig', 'butcher']) if (!seen.has(t)) fails.push(`#${seed}: ${t} 가 안 나옴`);
    const end = await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < 6 && g.lab.trial) await new Promise(r => setTimeout(r, 100)); return { trial: g.lab.trial, floors: g.lab.floors, zones: g.stage.zones.length }; });
    console.log(' 끝:', JSON.stringify(end));
    if (end.trial || !end.floors || end.zones) fails.push(`#${seed}: 시험 클리어 뒤 층 시험장으로 돌아가지 않음`);
  }
  for (const t of ['cannibal', 'humanpig', 'handler', 'skinner', 'butcher']) if (!seenAll.has(t)) fails.push(t + ' 가 안 나옴');
  // 쓰러지면 같은 배치로 다시 시작
  await page.keyboard.press('KeyG'); await page.waitForTimeout(800);
  const dead = await ev(async () => { const g = window.__game, p = g.player, s0 = window.__factorySeed; p.x = 20; p.hp = 1; g.kill(p, { dir: 1, knock: 3, attacker: null }); const t0 = performance.now(); while (performance.now() - t0 < 4000) await new Promise(r => setTimeout(r, 100)); return { trial: g.lab.trial, hp: p.hp, x: +p.x.toFixed(1), zone: g.zoneIdx, same: window.__factorySeed === s0 }; });
  console.log('쓰러짐 뒤:', JSON.stringify(dead));
  if (!dead.trial || dead.hp !== 100 && dead.hp < 50 || dead.zone !== 0) fails.push('쓰러진 뒤 처음부터 다시 시작하지 않음');
  if (!dead.same) fails.push('쓰러진 뒤 다른 배치로 바뀜 (같은 배치여야 함)');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
