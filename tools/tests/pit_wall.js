// [pitwall] 육포 공장 추락 고치기 확인 (QA 2026-12-09 추락 기록 → 원인 셋)
// ① 잠긴 구역 끝 보이지 않는 벽이 구덩이 위에 걸리면 → 벽이 구덩이 앞 가장자리로 당겨짐, 그쪽으로 뛰어도 안 떨어짐
// ② 구조를 기다리며 쓰러진(ko) 주인공은 컨베이어에 안 실려 감
// ③ '마지막 안전한 자리'는 컨베이어 위로 기억되지 않음
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node pit_wall.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage(); const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.mouse.click(400, 300); await page.click('[data-act="devch3"]'); await page.waitForTimeout(4000);
  await page.waitForFunction(() => window.__game?.running && window.__game.stage?.factory && !window.__game.bonus, null, { timeout: 60000 }); await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__st0 = window.__game.stage; });
  const run = (fn, arg) => page.evaluate(fn, arg);
  const wait = sec => run(sec => new Promise(res => { const g = window.__game, t0 = g.time, r0 = performance.now(); const f = () => (g.time - t0 >= sec || performance.now() - r0 > 30000 ? res() : setTimeout(f, 16)); f(); }), sec);
  // 구덩이 하나 고르기 (위층이든 아래층이든 첫 번째)
  const info = await run(() => {
    const g = window.__game, st = g.stage, pits = st.factory.pits.map(p => ({ a: p.a, b: p.b }));
    let pit = null; for (let x = 20; x < st.L - 20 && !pit; x += .1) if (st.heightAt(x, 0) <= -90) pit = { a: +x.toFixed(1) };
    g.enemies.forEach(e => { e.dead = true; e.remove = true; }); g.lock = null; g.god = false;
    return { pit, pits, belts: st.factory.belts.map(b => [b.a, b.b, b.z0, b.z1, b.v]) };
  });
  console.log('pit', JSON.stringify(info));
  if (!info.pit) fails.push('구덩이 없음');
  else {
    // ① 벽이 구덩이 0.6 m 안쪽에 걸리게 잠금
    const r1 = await run(pa => {
      const g = window.__game, p = g.player, st = g.stage;
      p.x = pa - 2; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vx = p.vy = 0; p.setState('idle'); p.hp = p.maxHp; p.fellOut = false;
      const h0 = g.screenBounds(p); g.lock = null;
      const hRaw = (() => { g.lock = { cx: 0, zone: { waves: [] }, wave: 0, queue: [], spawnT: 99, nextT: 99 }; const b = g.screenBounds(p); return b[1] - 0; })();
      g.lock.cx = pa + .6 - hRaw; g.lock.pitMemo = null;
      g.camX = g.lock.cx;
      const b = g.screenBounds(p);
      return { hi: +b[1].toFixed(2), raw: +(g.lock.cx + hRaw).toFixed(2) };
    }, info.pit.a);
    console.log('①', JSON.stringify(r1));
    if (!(r1.hi <= info.pit.a - .4)) fails.push(`① 벽이 구덩이 위 (hi ${r1.hi}, 구덩이 ${info.pit.a})`);
    // 벽 앞에서 구덩이 쪽으로 뛰기 (1.6초 동안 오른쪽으로 밀기)
    const r2 = await run(() => new Promise(res => {
      const g = window.__game, p = g.player, b = g.screenBounds(p);
      p.x = b[1] - .3; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vy = 8.7; p.grounded = false; p.setState('jump');
      const t0 = g.time, falls0 = g.run.stat?.fall ?? 0; let fellOut = false;
      const f = () => { p.vx = 5.8; p.facing = 1; if (p.fellOut || p.state === 'ko') fellOut = true; if (g.time - t0 < 1.6) setTimeout(f, 8); else res({ x: +p.x.toFixed(2), y: +p.y.toFixed(2), fell: fellOut, st: p.state }); };
      f();
    }));
    console.log('① 뛰기', JSON.stringify(r2));
    if (r2.fell) fails.push('① 벽 쪽으로 뛰었다가 떨어짐');
  }
  // ②③ 컨베이어
  const belt = info.belts.find(b => b[4]);
  if (!belt) fails.push('컨베이어 없음');
  else {
    const r3 = await run(async b => {
      const g = window.__game, p = g.player; g.lock = null; b = g.stage.factory.belts.find(q => q.v); b = [b.a, b.b, b.z0, b.z1, b.v];
      const x = (b[0] + b[1]) / 2, z = (b[2] + b[3]) / 2 + .3;
      p.x = x; p.z = z; p.y = g.floorAt(x, z); p.groundY = p.y; p.vx = p.vy = p.vz = 0; p.grounded = true; p.setState('idle'); p.hp = p.maxHp;
      const safe0 = { ...g.lastSafe };
      await new Promise(r => { const t0 = g.time; const f = () => (g.time - t0 > .5 ? r() : setTimeout(f, 16)); f(); });
      const safeMoved = Math.abs(g.lastSafe.x - x) < 1.5 && Math.abs(g.lastSafe.z - z) < .6;
      // 게임 루프를 멈추고 주인공 물리만 직접 돌림 (구역 시작 등 다른 진행이 끼지 않게)
      const up = g.update; g.update = () => {};
      p.hp = 1; p.interrupt(); p.setState('ko'); p.koT = 99; p.x = x; p.z = z; p.y = g.floorAt(x, z); p.groundY = p.y; p.grounded = true; p.vx = p.vy = p.vz = 0;
      const x0 = p.x, tr = [];
      for (let k = 0; k < 60; k++) { p.update(1 / 60); tr.push(+p.x.toFixed(2)); }
      // 견줌: 서 있는 몸은 그대로 실려 감
      p.setState('idle'); p.x = x; p.vx = 0; for (let k = 0; k < 60; k++) p.update(1 / 60); const standMoved = +(p.x - x).toFixed(2);
      p.setState('ko'); p.x = x0 + (tr[59] - x0);
      g.update = up;
      return { standMoved, tr: tr.filter((_, i) => i % 15 === 0), belt: g.stage.beltAt(x, z), safeOnBelt: safeMoved, moved: +(tr[59] - x0).toFixed(2), st: p.state };
    }, belt);
    console.log('②③', JSON.stringify(r3));
    if (r3.safeOnBelt) fails.push('③ 안전한 자리가 컨베이어 위로 기억됨');
    if (Math.abs(r3.standMoved) < .5) fails.push('견줌: 서 있는 몸도 안 실려 감(시험이 틀림)');
    if (Math.abs(r3.moved) > .05) fails.push('② 쓰러진 주인공이 컨베이어에 실려 감 ' + r3.moved);
  }
  const same = await run(() => window.__st0 === window.__game.stage); if (!same) fails.push('도중에 스테이지가 바뀜');
  console.log('FAILS:', fails.length ? fails : 'none'); console.log('ERRORS:', errs.length ? errs : 'none');
  await browser.close();
})();
