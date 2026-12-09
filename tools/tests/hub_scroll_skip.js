// [hubscroll] 아지트 업그레이드 창: 버튼을 눌러도 스크롤 자리가 그대로인지 (사용자 "업그레이드 버튼을 누르면 페이지가 자꾸 상단으로 올라가버려")
// [bonusskip] 한 번 깬 미니게임만 화면 위 '미니게임 넘기기' 버튼 → 누르면 바로 챕터 2로
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node hub_scroll_skip.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const open = async (meta, vp = { width: 1280, height: 600 }) => {
    const page = await browser.newPage({ viewport: vp }); page.setDefaultTimeout(60000);
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(m => { localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); window.__flat = true; }, meta);
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    return page;
  };
  const base = { scrap: 99999, up: {}, runs: 5, wins: 1, bestChapter: 2, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true };

  // ① 아지트 업그레이드 스크롤
  {
    const page = await open(base);
    await page.evaluate(() => { const b = [...document.querySelectorAll('[data-act]')].find(b => b.dataset.act === 'hub'); if (b) b.click(); });
    if (!(await page.$('#hubui .hgo'))) { await page.keyboard.press('Enter'); await page.waitForTimeout(800); await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(300); await page.click('.runend [data-act="hub"]'); }
    await page.waitForTimeout(1500);
    await page.click('#hubui [data-open="hero"]'); await page.waitForTimeout(400);
    const r = await page.evaluate(async () => {
      const sc = [...document.querySelectorAll('#screen .hbody, #screen .panel')].find(e => e.scrollHeight > e.clientHeight + 40);
      if (!sc) return { noScroll: true };
      sc.scrollTop = sc.scrollHeight - sc.clientHeight;   // 맨 아래로
      const before = sc.scrollTop, vis = (e, c = sc) => { const a = e.getBoundingClientRect(), b = c.getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; };
      const btn = [...document.querySelectorAll('#screen [data-buy]')].filter(b => !b.disabled && vis(b)).pop();
      if (!btn) return { noBtn: true, before };
      const top0 = btn.getBoundingClientRect().top, cls = sc.className; const id = btn.dataset.buy; btn.click(); await new Promise(r => setTimeout(r, 100));
      const sc2 = [...document.querySelectorAll('#screen .hbody, #screen .panel')].find(e => e.scrollHeight > e.clientHeight + 40);
      const btn2 = document.querySelector(`#screen [data-buy="${id}"]`);
      return { cls, cls2: sc2.className, top0, top1: btn2?.getBoundingClientRect().top, sh: sc2.scrollHeight, ch: sc2.clientHeight, before, after: sc2.scrollTop, id, stillVisible: !!btn2 && vis(btn2, sc2) };
    });
    check(!r.noScroll && !r.noBtn && Math.abs(r.top1 - r.top0) < 2 && r.stillVisible, '① 업그레이드 버튼을 눌러도 같은 버튼이 화면의 같은 자리에 그대로', r);
    await page.screenshot({ path: `${SP}/hub_scroll.png` });
    await page.close();
  }
  // ② 미니게임 넘기기 버튼 (안 깸 → 없음, 깸 → 있음 → 누르면 넘어감)
  for (const cleared of [false, true]) {
    const page = await open({ ...base, bonusClear: cleared ? { road: true } : undefined }, { width: 1280, height: 720 });
    await page.mouse.click(400, 300); await page.click('[data-act="devch2"]');
    await page.waitForFunction(() => window.__game?.bonus && !window.__game.bonus.done, null, { timeout: 30000 }); await page.waitForTimeout(1200);
    const vis = await page.evaluate(() => { const b = document.querySelector('.bonusskip'); return !!b && b.style.display !== 'none' && b.getBoundingClientRect().width > 0; });
    check(vis === cleared, `② 깬 적 ${cleared ? '있음 → 넘기기 버튼 보임' : '없음 → 버튼 없음'}`, { vis });
    if (cleared) {
      await page.screenshot({ path: `${SP}/bonus_skip.png` });
      await page.click('.bonusskip'); await page.waitForTimeout(2500);
      const r = await page.evaluate(() => ({ bonus: !!(window.__game.bonus && !window.__game.bonus.done), ch: window.__game.run.chapter, btn: document.querySelector('.bonusskip').style.display }));
      check(!r.bonus && r.ch === 2 && r.btn === 'none', '② 누르면 미니게임이 끝나고 챕터 2로', r);
    }
    await page.close();
  }
  // ③ 끝까지 간 미니게임은 기록됨
  {
    const page = await open(base, { width: 1280, height: 720 });
    await page.mouse.click(400, 300); await page.click('[data-act="devch2"]');
    await page.waitForFunction(() => window.__game?.bonus && !window.__game.bonus.done, null, { timeout: 30000 });
    await page.evaluate(() => window.__game.hooks.onBonusResult({ wreck: false, types: {}, crates: 0, barrels: 0, kills: 0, scrap: 0, biker: 'caught' }, () => {}));
    const m = await page.evaluate(() => JSON.parse(localStorage.getItem('pixelquest_meta_v1')).bonusClear);
    check(m?.road === true, '③ 캐딜락 돌진을 끝까지 가면 기록', m);
    await page.close();
  }
  console.log('FAILS:', fails.length ? fails : 'none'); console.log('ERRORS:', errs.length ? errs : 'none');
  await browser.close();
})();
