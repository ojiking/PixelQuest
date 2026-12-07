// [fullscreen] 휴대폰 전체 화면: 타이틀 버튼 · 첫 터치에 전체 화면 · 일시정지 줄로 끄기(다시 저절로 안 켜짐) · PC엔 버튼 없음 · manifest
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const META = { scrap: 0, up: {}, runs: 1, wins: 0, bestChapter: 1, botClass: 'attack', seen: [], stats: {}, trophies: {}, equip: [], title: null, tutorial: true };
const fails = [], errs = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
async function open(b, opt) {
  const ctx = await b.newContext({ deviceScaleFactor: 1, ...opt }); const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await p.addInitScript(m => { window.__flat = true; window.__chapterCuts = false; localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); }, META);
  await p.goto('http://game.test/index.html'); await p.waitForTimeout(1500); return p;
}
(async () => {
  const b = await chromium.launch();
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  ok(m.display === 'fullscreen' && m.orientation === 'landscape' && m.icons.every(i => fs.existsSync(path.join(ROOT, i.src))), 'manifest: fullscreen·가로·아이콘 파일');
  // 휴대폰
  const p = await open(b, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  ok(await p.$eval('link[rel=manifest]', l => !!l.href), 'manifest 링크');
  ok((await p.textContent('.tfull').catch(() => '')).includes('전체 화면'), '타이틀 전체 화면 버튼');
  await p.touchscreen.tap(400, 200); await p.waitForTimeout(600);
  ok(await p.evaluate(() => !!document.fullscreenElement), '첫 터치에 전체 화면');
  ok((await p.textContent('.tfull').catch(() => '')).includes('끄기'), '버튼 글씨 = 전체 화면 끄기');
  await p.evaluate(() => document.querySelector('[data-act="start"]').click()); await p.waitForTimeout(3000);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  const row = await p.$('.pausemenu [data-act="fullscreen"]'); ok(!!row, '일시정지 메뉴 전체 화면 줄');
  if (row) { await row.click(); await p.waitForTimeout(600); }
  ok(await p.evaluate(() => !document.fullscreenElement), '일시정지 줄로 끔');
  ok((await p.textContent('.pausemenu [data-act="fullscreen"]').catch(() => '')).trim() === '전체 화면', '일시정지 글씨 다시 그림');
  await p.screenshot({ path: path.join(__dirname, 'out/fullscreen_pause.png') });
  await p.touchscreen.tap(60, 300); await p.waitForTimeout(500);
  ok(await p.evaluate(() => !document.fullscreenElement), '끈 뒤엔 터치해도 다시 안 켜짐');
  // PC
  const q = await open(b, { viewport: { width: 1280, height: 720 } });
  ok(!(await q.$('.tfull')), 'PC엔 버튼 없음');
  await q.mouse.click(600, 300); await q.waitForTimeout(400);
  ok(await q.evaluate(() => !document.fullscreenElement), 'PC는 저절로 전체 화면 안 됨');
  await b.close();
  console.log('ERRORS:', errs.length ? errs : 'none'); console.log(fails.length ? 'FAILS ' + fails.length : 'ALL OK');
})();
