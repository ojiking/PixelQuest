// 물웅덩이 확인: 바이옴마다 웅덩이 하나 옆으로 뱀돌이를 데려가 고품질 스크린샷 (out/puddle_<바이옴>.png) + 개수 기록
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  for (const b of (process.env.BIOMES || 'city,plains,desert,snow').split(',')) {
    await page.evaluate(b => { const g = window.__game; g.run.biomes = [b, b]; g.loadStage(0); }, b);
    await page.waitForTimeout(2500);
    const info = await page.evaluate(() => { const g = window.__game, P = g.stage.puddles; if (!P) return null;
      const c = [...P.centers].filter(c => c[0] > 10 && c[0] < g.stage.L - 10).sort((a, b) => b[2] - a[2])[0] || P.centers[0];   // 가장 큰 웅덩이 const p = g.player; p.x = c[0] - 1.6; p.z = c[1] - 0.6; g.camX = c[0]; if (g.bot) g.bot.x = p.x - 1.5;
      for (const e of g.enemies) { e.remove = true; e.dead = true; } return { n: P.centers.length, cells: P.cells, at: c, L: g.stage.L }; });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${SP}/puddle_${b}.png` });
    console.log(b, JSON.stringify(info));
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
