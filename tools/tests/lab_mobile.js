// 휴대폰(가로)에서 무기방 옵션 패널: 접힌 상태 → 펼침 → 옵션 누르기 → 접기, 조이스틱·공격 버튼과 겹치지 않는지
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const rect = sel => ev(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }, sel);
  const overlap = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  console.log('collapsed panel', await rect('#labui'), 'text:', await ev(() => document.getElementById('labui').textContent.trim()));
  await page.screenshot({ path: SP + '/lab_mobile_closed.png' });
  await page.tap('[data-lab="toggle"]'); await page.waitForTimeout(400);
  const open = await rect('#labui'), btns = await rect('#tbtns'), pad = await rect('#stick') ?? await rect('#joy');
  console.log('open panel', open, 'buttons', btns, 'overlap buttons:', overlap(open, btns), 'options:', await ev(() => document.querySelectorAll('#labui [data-lab]').length));
  await page.screenshot({ path: SP + '/lab_mobile_open.png' });
  // 창 안에서 스크롤해 닿는 버튼은 괜찮음 — 스크롤 창 자체가 화면 밖으로 나가거나, 스크롤로도 못 닿는 버튼만 실패
  const outside = () => ev(() => [...document.querySelectorAll('#labui button')].filter(b => { const box = b.closest('.labopts'); const sc = box && box.scrollHeight > box.clientHeight + 1; const r = (sc ? box : b).getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(b => b.textContent.trim()));
  console.log('tabs', await ev(() => [...document.querySelectorAll('#labui .labtab')].map(b => b.textContent)), 'outside screen:', await outside());
  if ((await outside()).length) errs.push('lab buttons outside the screen');
  for (const t of [1, 2, 3, 4, 5]) { await page.tap(`[data-lab="tab${t}"]`); await page.waitForTimeout(250); const o = await outside(); if (o.length) errs.push('tab' + t + ' outside: ' + o.join(',')); await page.screenshot({ path: SP + `/lab_mobile_tab${t}.png` }); }
  await page.tap('[data-lab="tab0"]'); await page.waitForTimeout(250);
  await page.tap('[data-lab="attack"]'); await page.waitForTimeout(300);
  console.log('after tapping attack: still open', await ev(() => document.getElementById('labui').classList.contains('open')), 'attack', await ev(() => window.__game.lab.attack));
  await page.tap('[data-lab="toggle"]'); await page.waitForTimeout(300);
  console.log('closed again', !(await ev(() => document.getElementById('labui').classList.contains('open'))));
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
