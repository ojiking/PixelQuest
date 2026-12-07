// [godmode] 개발자 모드 전용 본 게임 무적 켬/끔 (2026-12-06 사용자 "개발자 모드에서만 보이는 무적켬 끔을 화면왼쪽 구석에 넣어줘")
// ① 개발자 모드: 본 게임 HUD 왼쪽 아래에 '무적 끔' 버튼 → 누르면 '무적 켬'(저장 pq_god) → 큰 피해·쓰러짐·낭떠러지 추락에도 안 죽음
// ② Shift+\ 로도 켬/끔, 끄면 다시 실제처럼 쓰러짐
// ③ 일반 모드(webdriver 숨김 + pq_dev 없음): 버튼 없음, 무적 꺼짐
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node god_mode.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const open = async (noDev, mobile) => {
    const page = await browser.newPage(mobile ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(() => { window.__flat = true; });
    if (noDev) await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); window.__chapterCuts = false; try { localStorage.removeItem('pq_dev'); } catch {} });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelector('[data-act="start"]')?.click());
    for (let i = 0; i < 60 && !(await page.evaluate(() => window.__game?.running && !!window.__game.run && !window.__game.run.lab)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
    await page.waitForTimeout(800);
    return page;
  };
  const btn = page => page.evaluate(() => { const b = document.getElementById('god-btn'); if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent, shown: getComputedStyle(b).display !== 'none' && r.width > 0, x: r.x, y: r.y, w: r.width, h: r.height, god: !!window.__game.god }; });
  // ① 개발자 모드
  const page = await open(false);
  const b0 = await btn(page); console.log('버튼:', JSON.stringify(b0));
  if (!b0?.shown || b0.text !== '무적 끔' || b0.god) fails.push('개발자 모드 버튼이 안 보이거나 처음부터 켜져 있음');
  if (b0 && (b0.x > 60 || b0.y < 600)) fails.push('버튼이 왼쪽 아래 구석이 아님');
  await page.mouse.click(b0.x + b0.w / 2, b0.y + b0.h / 2); await page.waitForTimeout(300);
  const b1 = await btn(page); console.log('누름:', JSON.stringify(b1));
  if (b1.text !== '무적 켬' || !b1.god) fails.push('누르면 무적이 켜지지 않음');
  await page.screenshot({ path: `${SP}/god_mode_on.png` });
  const r1 = await page.evaluate(async () => { const g = window.__game, p = g.player; const out = {};
    p.hp = 1; await new Promise(r => setTimeout(r, 200)); out.refill = p.hp === p.maxHp;
    g.heroDown(p, { dir: 1 }); out.koAfterDown = p.state === 'ko'; out.end1 = g.endTimer;
    g.fallOut(p); out.hidden = !!p.hidden; out.end2 = g.endTimer; out.hp = p.hp;
    await new Promise(r => setTimeout(r, 1500)); out.running = g.running; out.saved = localStorage.getItem('pq_god'); return out; });
  console.log('무적 켬:', JSON.stringify(r1));
  if (!r1.refill || r1.koAfterDown || r1.end1 >= 0 || r1.hidden || r1.end2 >= 0 || !r1.running || r1.saved !== '1') fails.push('무적 켬인데 체력이 안 차거나 쓰러짐·추락으로 끝남');
  // ② Shift+\ 로 끄기 → 실제처럼 쓰러짐
  await page.keyboard.press('Shift+Backslash'); await page.waitForTimeout(300);
  const b2 = await btn(page); console.log('Shift+\\:', JSON.stringify(b2));
  if (b2.text !== '무적 끔' || b2.god) fails.push('Shift+\\로 꺼지지 않음');
  const r2 = await page.evaluate(() => { const g = window.__game, p = g.player; g.stats.bot.rescue = 0; g.heroDown(p, { dir: 1 }); return { ko: p.state === 'ko', end: g.endTimer }; });
  console.log('무적 끔 쓰러짐:', JSON.stringify(r2));
  if (!r2.ko || !(r2.end > 0)) fails.push('무적을 끄면 실제처럼 쓰러지지 않음');
  // 무기방에선 버튼을 숨김
  await page.close();
  // 휴대폰(개발자 모드): 조이스틱을 피해 체력바 아래
  const mp = await open(false, true); const bm = await btn(mp); console.log('휴대폰 버튼:', JSON.stringify(bm));
  if (!bm?.shown || bm.y > 200) fails.push('휴대폰에서 버튼 자리가 이상함');
  await mp.screenshot({ path: `${SP}/god_mode_mobile.png` }); await mp.close();
  // ③ 일반 모드
  const np = await open(true); const bn = await btn(np); const gn = await np.evaluate(() => !!window.__game.god);
  console.log('일반 모드:', JSON.stringify({ btn: bn, god: gn }));
  if (bn || gn) fails.push('일반 모드에 무적 버튼이 보이거나 무적이 켜짐');
  await np.close();
  console.log(errs.length ? 'errors ' + errs.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
