// 타이틀 화면 확인 — GitHub Pages와 같은 주소 구조(/PixelQuest/static/game/)로 열어서 그림 경로 실수(404)를 잡음
// PC(1280×720)·세로가 긴 창(1200×860)·휴대폰 가로(iPhone 13)에서 스크린샷(out/title_pc.png, out/title_phone.png) + 깨진 요청·시작 버튼 확인
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png' };
(async () => {
  const browser = await chromium.launch(); const fails = [];
  for (const [name, opt] of [['pc', { viewport: { width: 1280, height: 720 } }], ['tall', { viewport: { width: 1200, height: 860 } }], ['phone', { ...devices['iPhone 13 landscape'] }]]) {
    const page = await browser.newPage(opt); const bad = [];
    page.on('pageerror', e => bad.push(e.message));
    await page.route('http://game.test/**', route => {
      let rel = decodeURIComponent(new URL(route.request().url()).pathname);
      if (!rel.startsWith('/PixelQuest/')) { bad.push('outside site: ' + rel); return route.fulfill({ status: 404, body: '' }); }
      rel = rel.slice('/PixelQuest/'.length); if (rel.endsWith('/') || rel === '') rel += 'index.html';
      const f = path.join(REPO, rel);
      if (!f.startsWith(REPO) || !fs.existsSync(f)) { bad.push('404 ' + rel); return route.fulfill({ status: 404, body: '' }); }
      route.fulfill({ status: 200, contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) });
    });
    await page.goto('http://game.test/PixelQuest/static/game/'); await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SP}/title_${name}.png` });
    const vis = await page.evaluate(() => { const r = document.querySelector('[data-act="start"]').getBoundingClientRect(); const bg = getComputedStyle(document.querySelector('.tbg')).backgroundImage, hero = getComputedStyle(document.querySelector('.thero')).backgroundImage;
      return { start: r.bottom <= innerHeight && r.width > 0, bg, hero }; });
    console.log(name, JSON.stringify(vis), bad.length ? bad : 'no broken requests');
    if (bad.length) fails.push(name + ': ' + bad.join(', '));
    if (!vis.start) fails.push(name + ': start button hidden');
    if (!/title_bg/.test(vis.bg) || !/title_hero/.test(vis.hero)) fails.push(name + ': background layers missing');
    await page.close();
  }
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(' | ') : 'all ok');
  await browser.close();
})();
