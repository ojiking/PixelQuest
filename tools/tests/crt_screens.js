// [crt2] 브라운관 필터 켬: 결과 화면(승리 일러스트)·컷신 무늬 확인 (실제 CSS에 같은 구조의 화면을 띄워 찍음)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('pq_crt', '1'); });
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2000);
  await page.evaluate(() => { const s = document.getElementById('screen'); s.className = 'overlay wide clearscr';
    s.innerHTML = '<div class="panel bonusres win"><h1 class="goodjob">GOOD JOB!!</h1><div class="brows"><div class="brow show">골목 깡패 <b>26 마리</b></div></div><div class="row"><button class="btn primary">계속 (Enter)</button></div></div><div class="clearbg"></div>'; });
  await page.waitForTimeout(800); await page.screenshot({ path: SP + '/crt_result.png' });
  const covered = await page.evaluate(() => { const b = document.querySelector('.clearscr .btn').getBoundingClientRect(); const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return el.closest('.btn') ? 'button on top' : 'covered by ' + el.className; });
  console.log('result:', covered, 'body.crt-on', await page.evaluate(() => document.body.classList.contains('crt-on')), 'errors', errs.length ? errs : 'none');
  await browser.close();
})();
