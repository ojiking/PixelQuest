// 물웅덩이 반사 확인: 무기방(평지)에서 뱀돌이·볼트·깡패가 서 있는 자리에 웅덩이를 하나 놓고 고품질 스크린샷 (out/puddle_reflect_<바이옴>.png)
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
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(4000);
  for (const b of (process.env.BIOMES || 'city,plains').split(',')) {
    await page.evaluate(async b => { const g = window.__game, st = g.stage, m = await import('./js/puddles.js'), cfg = (await import('./js/config.js')).BIOMES[b].puddles;
      if (st.puddles) g.r.deleteMesh(st.puddles.mesh);
      const p = g.player, x = p.x + 1.2, z = 0.6;
      st.puddles = m.buildPuddles(g.r, st, { ...cfg, fixed: [[x, z, 1.9]] });
      p.z = 0.1; p.facing = 1; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; }
      const e = g.spawnEnemy('grunt', 1); e.x = x + 1.1; e.z = 0.2; e.cool = 999; e.weapon = null; e.ai = () => {};
      if (g.bot) { g.bot.x = x - 0.6; g.bot.z = 0.5; }
      document.getElementById('banner')?.classList.add('hidden'); }, b);
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${SP}/puddle_reflect_${b}.png` });
    console.log(b, 'shot');
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
