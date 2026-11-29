// 주차 차량 크기 확인: 도심 스테이지에서 주인공을 뒤쪽·앞쪽 갓길 차 옆에 세우고 스크린샷 (out/car_scale_*.png, 고품질)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => { const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  await page.evaluate(() => { const g = window.__game; g.run.biomes = ['city', 'city']; g.loadStage(0); });
  await page.waitForTimeout(2500);
  for (const side of ['back', 'front']) {
    const c = await page.evaluate(side => { const g = window.__game, p = g.player; const c = g.stage.solids.find(s => s.car && (side === 'back' ? s.z < 0 : s.z > 0)); if (!c) return null;
      for (const e of g.enemies) { e.remove = true; e.dead = true; } g.lock = null;
      p.x = c.x - 0.6; p.z = side === 'back' ? c.z + c.dep + 0.3 : c.z - 0.3; p.y = 0; g.camX = p.x; return { x: c.x, z: c.z, len: c.len }; }, side);
    if (!c) { console.log('no', side, 'car'); continue; }
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SP}/car_scale_${side}.png` });
    console.log(side, JSON.stringify(c));
  }
  console.log('errors', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
})();
