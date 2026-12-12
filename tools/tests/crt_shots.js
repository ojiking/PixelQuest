// [crt2] 브라운관 효과(무기방 9번) 세기 확인: 같은 장면을 끔/켬으로 찍음 (고품질 화면)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { window.__forceHQ = true; });
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(4000);
  for (const on of [0, 1]) {
    await ev(on => { window.__game.r.crt = on; }, on); await page.waitForTimeout(1500);
    await page.screenshot({ path: SP + `/crt_${on ? 'on' : 'off'}.png` });
  }
  console.log('crt', await ev(() => window.__game.r.crt), 'errors', errs.length ? errs : 'none');
  await browser.close();
})();
