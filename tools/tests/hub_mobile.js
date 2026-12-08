// [hubmobile] 휴대폰 가로 화면 아지트: 아래 줄 버튼(스테이지 선택·튜토리얼 다시 하기·출동·기록 초기화)과 말풍선이 겹치지 않는지 (2026-12-08 사용자 휴대폰 스크린샷)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node hub_mobile.js
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const meta = { scrap: 5924, up: {}, runs: 55, wins: 3, bestChapter: 6, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true };
  const save = { v: 1, chapter: 3, loop: 1, perks: [], kills: 10, hp: 1 };
  const SIZES = [[780, 360], [667, 375], [915, 412]];
  for (const withSave of [false, true]) for (const dev of [true, false]) for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); page.setDefaultTimeout(60000);
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(([m, s, ws, dv]) => { localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); if (ws) localStorage.setItem('pq_arcade_save_v1', JSON.stringify(s)); localStorage.setItem('pq_dev', dv ? '1' : '0'); window.__flat = true; }, [meta, save, withSave, dev]);
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1000);
    await page.evaluate(() => { window.__game.running = false; window.__game.hooks.onRunEnd && 0; });
    // 타이틀 → 아지트 (쓰러짐 화면 거치지 않고 바로)
    await page.evaluate(() => { const b = [...document.querySelectorAll('[data-act]')].find(b => b.dataset.act === 'hub'); if (b) b.click(); });
    if (!(await page.$('#hubui .hgo'))) { await page.keyboard.press('Enter'); await page.waitForTimeout(800); await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(300); await page.click('.runend [data-act="hub"]'); }
    await page.waitForTimeout(3500);
    const r = await page.evaluate(() => {
      const st = document.getElementById('stage').getBoundingClientRect();
      const els = [...document.querySelectorAll('#hubui .hgo, #hubui .hside .btn, #hubui .hdevch .row .btn, #hubui .hbtn .hl, #aichat:not(.hidden)')].filter(e => e.offsetParent !== null || e.id === 'aichat');
      const R = els.map(e => { const b = e.getBoundingClientRect(); return { n: (e.id || e.dataset.act || e.parentElement.dataset.open || e.className).toString().slice(0, 14), l: b.left, r: b.right, t: b.top, b: b.bottom }; });
      const hit = [];
      for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], c = R[j]; if (els[i].contains(els[j]) || els[j].contains(els[i])) continue; if (a.l < c.r - 1 && c.l < a.r - 1 && a.t < c.b - 1 && c.t < a.b - 1) hit.push(a.n + '×' + c.n); }
      const out = R.filter(a => a.l < st.left - 1 || a.r > st.right + 1 || a.t < st.top - 1 || a.b > st.bottom + 1).map(a => a.n);
      return { hit, out, mobile: document.documentElement.classList.contains('mobile') };
    });
    const tag = `${withSave ? 'save' : 'new'}_${dev ? 'dev' : 'user'}_${w}x${h}`;
    check(r.mobile && !r.hit.length && !r.out.length, `${tag} 겹침·화면 밖 없음`, r);
    await page.screenshot({ path: `${SP}/hub_mobile_${tag}.png` });
    await ctx.close();
  }
  console.log('ERRORS:', errs.length ? [...new Set(errs)].join('\n') : 'none');
  console.log(fails.length ? 'FAIL ' + fails.length : 'PASS');
  await browser.close();
})();
