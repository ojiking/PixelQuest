// [crt2] 무기방 9번 브라운관 필터가 켜져 있을 때 타이틀 (끔/켬 비교)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch();
  for (const on of [0, 1]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(on => { localStorage.setItem('pq_crt', on ? '1' : '0'); }, on);
    await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(f) }); });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(2500);
    const cls = await page.evaluate(() => document.body.classList.contains('crt-on'));
    await page.screenshot({ path: SP + `/crt_title_${on ? 'on' : 'off'}.png` });
    console.log('crt', on, 'body.crt-on', cls, 'errors', errs.length ? errs : 'none');
    await page.close();
  }
  await browser.close();
})();
