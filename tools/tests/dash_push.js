// [dashpush] 대쉬 중인 주인공은 몸 밀어내기로 밀리지 않음 (2026-12-03 사용자 "대쉬중에는 안밀려야해")
//  적 3명을 대쉬 길에 세워 두고 대쉬 → 주인공이 간 거리가 빈 길 대쉬와 거의 같아야 함 (상대만 옆으로 밀려남)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const g = window.__game, p = g.player, sleep = ms => new Promise(r => setTimeout(r, ms));
    const dash = async (foes) => {
      for (const e of g.actors) if (e.team === 'enemy') { e.dead = true; e.remove = true; }
      await sleep(200);
      p.x = g.camX - 4; p.z = 0; p.vx = 0; p.setState('idle'); p.dashCd = 0; await sleep(150);
      const es = [];
      for (let i = 0; i < foes; i++) { const e = g.spawnEnemy('grunt', 1); e.x = p.x + .7 + i * .55; e.z = 0; e.y = p.y; e.vx = 0; e.aiFreeze = 9; es.push(e); }
      const x0 = p.x; p.startDash(1); let maxX = x0;
      const t0 = g.time; while (g.time - t0 < .5) { await sleep(16); if (p.state === 'dash') maxX = Math.max(maxX, p.x); }
      return { dist: +(maxX - x0).toFixed(2), foes: es.map(e => +e.x.toFixed(2)) };
    };
    return { empty: await dash(0), crowd: await dash(3) };
  });
  console.log(JSON.stringify(r));
  const ok = r.crowd.dist >= r.empty.dist * .9;
  console.log(ok ? 'checks: all ok' : `FAIL 대쉬가 밀림: 빈 길 ${r.empty.dist} m, 적 사이 ${r.crowd.dist} m`);
  if (errs.length) console.log('errors', errs.slice(0, 3));
  await browser.close(); process.exit(ok && !errs.length ? 0 : 1);
})();
