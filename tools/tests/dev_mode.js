// 개발자 모드 확인: 테스터(일반 브라우저)에겐 타이틀에 무기방 버튼이 안 보이고, 주소에 ?dev=1을 붙여 한 번 열면 그 브라우저에 기억돼 보임, ?dev=0이면 다시 숨김
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); window.__chapterCuts = false; });   // 일반 사용자 브라우저처럼
  const check = async (url, want, label) => {
    await page.goto(url); await page.waitForTimeout(1200);
    const r = await page.evaluate(() => ({ btn: !!document.querySelector('[data-act="lab"]'), b: /적 소환/.test(document.querySelector('.tcontrols')?.textContent || ''), dev: window.__game?.dev }));
    console.log(label.padEnd(22), JSON.stringify(r));
    if (r.btn !== want || r.b !== want || !!r.dev !== want) fails.push(label);
  };
  await check('http://game.test/index.html', false, '처음(테스터)');
  await check('http://game.test/index.html?dev=1', true, '?dev=1');
  await check('http://game.test/index.html', true, '다시 열기(기억됨)');
  await check('http://game.test/index.html?dev=0', false, '?dev=0');
  await check('http://game.test/index.html', false, '다시 열기(숨김 유지)');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
