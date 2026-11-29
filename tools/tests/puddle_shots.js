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
      const c = [...P.centers].filter(c => c[0] > 10 && c[0] < g.stage.L - 10).sort((a, b) => b[2] - a[2])[0] || P.centers[0];   // 가장 큰 웅덩이 const p = g.player; p.x = c[0] - 0.2; p.z = c[1] - 0.35; p.facing = 1; g.camX = c[0]; if (g.bot) { g.bot.x = c[0] + 1.1; g.bot.z = c[1] - 0.2; }   // 웅덩이 뒤쪽 가장자리에 서서 물에 비치게
      for (const e of g.enemies) { e.remove = true; e.dead = true; } return { n: P.centers.length, cells: P.cells, at: c, L: g.stage.L }; });
    // 스테이지 시작 연출이 위치를 되돌리므로 몇 번 다시 세움
    for (let k = 0; k < 8; k++) { await page.waitForTimeout(1200); await page.evaluate(c => { const g = window.__game, p = g.player; p.x = c[0] - 0.2; p.z = c[1] - 0.35; p.vx = p.vz = 0; p.facing = 1; g.camX = c[0]; if (g.bot) { g.bot.x = c[0] + 1.1; g.bot.z = c[1] - 0.2; } document.getElementById('banner')?.classList.add('hidden'); }, info.at); }
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SP}/puddle_${b}.png` });
    console.log(b, JSON.stringify(info));
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
