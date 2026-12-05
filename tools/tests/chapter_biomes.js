// 챕터별 지역 배정 (2026-12-05 사용자: 챕터 1은 얼어붙은 항구·폐허 초원, 뉴욕 거리는 초보자용이 아님)
// 새 게임을 여러 번 시작해 챕터 1 지역이 늘 plains·snow, 다음 챕터(2)가 city·desert인지 확인
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node chapter_biomes.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);   // 새 게임 → g.stats 생김
  const { res, ch2 } = await page.evaluate(() => {
    const g = window.__game, st = g.stats, out = [], ch2 = [];
    for (let i = 0; i < 12; i++) {
      g.startRun(st); out.push(g.run.biomes.join(','));
      g.continueRun(st, {}); ch2.push(g.run.chapter + ':' + g.run.biomes.join(','));
    }
    return { res: out, ch2 };
  });
  console.log('챕터 2 지역:', [...new Set(ch2)].join(' | '));
  const bad2 = ch2.filter(b => !b.startsWith('2:') || !b.slice(2).split(',').every(x => ['city', 'desert'].includes(x)));
  if (bad2.length) errs.push('챕터 2 실패 ' + bad2.join(' '));
  const bad = res.filter(b => !b.split(',').every(x => ['plains', 'snow'].includes(x)) || b.split(',').length !== 2);
  console.log('챕터 1 지역:', [...new Set(res)].join(' | '));
  console.log(bad.length || errs.length ? `실패 ${bad.length} ${errs.join(' / ')}` : '통과');
  await browser.close(); process.exit(bad.length || errs.length ? 1 : 0);
})();
