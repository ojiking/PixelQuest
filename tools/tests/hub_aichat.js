// [aichat] 아지트 시스템 AI 말풍선 (2026-12-08 사용자)
// ① 쓰러진 뒤 아지트에 들어오면 잠깐 뒤 말풍선이 뜨고 글자가 찍힘 (화면 안, AI 머리 위)
// ② 말풍선을 누르면 다른 한마디 · ③ 창을 열면 숨음 · ④ 다시 들어오면 다른 한마디 · ⑤ 정해진 시간 뒤 사라짐
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node hub_aichat.js   (HQ=1 이면 고품질 스크린샷)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const meta = { scrap: 300, up: {}, runs: 3, wins: 1, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true };
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(120000);
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(m => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, meta);
  await page.addInitScript(process.env.HQ ? () => { window.__forceHQ = true; } : () => { window.__flat = true; });
  const toHub = async () => {
    await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(300);
    await page.click('.runend [data-act="hub"]');
  };
  const state = () => page.evaluate(() => { const b = document.getElementById('aichat'), r = b.getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect();
    return { show: !b.classList.contains('hidden') && getComputedStyle(b).display !== 'none', text: b.querySelector('.ac-text').textContent, inside: r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1, w: Math.round(r.width) }; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await toHub();
  const s0 = await state();
  check(!s0.show, '① 들어오자마자는 아직 안 뜸 (잠깐 뒤)', s0);
  await page.waitForTimeout(4500);
  const s1 = await state();
  check(s1.show && s1.text.length > 8 && s1.inside, '① 말풍선이 뜨고 글자가 찍힘, 화면 안', s1);
  await page.screenshot({ path: `${SP}/hub_aichat.png` });
  await page.click('#aichat'); await page.waitForTimeout(3500);
  const s2 = await state();
  check(s2.show && s2.text && s2.text !== s1.text, '② 누르면 다른 한마디', { a: s1.text, b: s2.text });
  await page.click('[data-open="hero"]'); await page.waitForTimeout(300);
  const s3 = await state();
  check(!s3.show, '③ 창을 열면 숨음', s3);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.waitForTimeout(8000);
  const s4 = await state();
  check(!s4.show, '⑤ 정해진 시간 뒤 사라짐', s4);
  const seen = new Set([s1.text, s2.text]);
  for (let i = 0; i < 3; i++) {
    await page.click('[data-act="start"]'); await page.waitForTimeout(800);
    await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(300);
    await page.click('.runend [data-act="hub"]'); await page.waitForTimeout(4500);
    seen.add((await state()).text);
  }
  check(seen.size >= 4, '④ 들어올 때마다 다른 한마디', [...seen]);
  const rec = await page.evaluate(() => JSON.parse(localStorage.getItem('pq_ai_recent') || '[]').length);
  check(rec >= 4, '④ 최근 한 말 기록 (반복 피함)', rec);
  await page.setViewportSize({ width: 740, height: 360 }); await page.click('#aichat'); await page.waitForTimeout(3500);
  const s5 = await state();
  check(s5.show && s5.inside, '작은 화면에서도 화면 안', s5);
  await page.screenshot({ path: `${SP}/hub_aichat_small.png` });
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  console.log(fails.length ? 'FAIL ' + fails.length : 'PASS');
  await browser.close();
})();
