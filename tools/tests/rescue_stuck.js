// [rescuefix] 구조 프로토콜이 끝나지 않던 버그 확인 (QA 2차 초심자 아케이드: 체력 0으로 30분 넘게 멈춤)
// ① 보통: 쓰러지면 펄리수가 달려와 부활시킴
// ② 펄리수가 다가올 수 없을 때(막힘·엉뚱한 상태): 일정 시간 뒤 부스터로 곁에 와서 부활시킴 — 판이 멈추지 않음
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node rescue_stuck.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const fails = [], errs = [];
  const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; window.__chapterCuts = false; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.mouse.click(400, 300);
  await page.click('[data-act="devch1"]'); await page.waitForTimeout(2500);
  const wait = sec => page.evaluate(sec => new Promise(res => { const g = window.__game, t0 = g.time, r0 = performance.now(); const f = () => (g.time - t0 >= sec || performance.now() - r0 > 30000 ? res() : setTimeout(f, 16)); f(); }), sec);
  // 적을 치우고 쓰러뜨림
  const down = blocked => page.evaluate(blocked => {
    const g = window.__game, p = g.player, b = g.bot;
    g.god = false; g.stats.bot.rescue = 1; g.run.rescueUsed = false; g.endTimer = -1;
    for (const e of g.enemies) { e.dead = true; e.remove = true; }
    if (g.spawnQueue) g.spawnQueue.length = 0;
    p.invuln = 0; p.setState('idle'); p.hp = 1;
    b.setState('idle'); b.x = p.x - (blocked ? 6 : 2); b.z = p.z;
    if (blocked) { b.__mt = b.moveToward; b.moveToward = () => false; }   // 막혀서 다가올 수 없음
    g.heroDown(p, { dir: 1, knock: 3 });
    return { pending: g.rescuePending, st: p.state };
  }, blocked);
  const after = () => page.evaluate(() => { const g = window.__game, p = g.player, b = g.bot; if (b.__mt) { b.moveToward = b.__mt; delete b.__mt; } return { pending: g.rescuePending, hp: p.hp, st: p.state, end: g.endTimer, botDx: +(b.x - p.x).toFixed(2) }; });

  let s = await down(false); ok(s.pending, `쓰러지면 구조 대기 (${JSON.stringify(s)})`);
  await wait(4); let a = await after();
  ok(!a.pending && a.hp > 0, `① 펄리수가 와서 부활시킴 (${JSON.stringify(a)})`);
  await wait(1);
  s = await down(true); ok(s.pending, '② 구조 대기 (펄리수 막힘)');
  await wait(8); a = await after();
  ok(!a.pending && a.hp > 0, `② 막혀도 몇 초 뒤 부활 — 판이 멈추지 않음 (${JSON.stringify(a)})`);
  console.log('errors', errs.length ? errs : 'none'); if (errs.length) fails.push('errors');
  console.log(fails.length ? `\nFAIL ${fails.length}: ${fails.join(' / ')}` : '\nALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
