// [loop][stagesel] 아케이드 모드·회차·스테이지 선택 모드 (2026-12-07 사용자 — 베어너클4 방식)
// ① 아케이드: 챕터 6 다음은 'CHAPTER 1 (2회차)' — 챕터 1 길(철거반장), 적은 더 셈
// ② 스테이지 선택(개발자 모드 꺼짐, 최고 챕터 2): 타이틀에 '스테이지 선택' 1·2 → 2를 고르면 그 챕터 하나로 끝(챕터 결과 뒤 아지트는 새 게임 상태, 다음 챕터로 안 이어짐)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node game_modes.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const open = async (meta, noDev) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(240000);
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(m => { window.__flat = true; if (m && !sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, meta);
    if (noDev) await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); window.__chapterCuts = false; try { localStorage.removeItem('pq_dev'); } catch {} });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    return page;
  };
  // ① 아케이드 회차
  const p1 = await open(null, false);
  await p1.click('[data-act="devch1"]'); await p1.waitForTimeout(1500);
  const a = await p1.evaluate(async () => {
    const g = window.__game;
    const e1 = g.spawnEnemy('grunt', 1); const h1 = e1.maxHp, w1 = e1.power; e1.dead = true;
    g.run.chapter = 6; g.continueRun(g.stats);
    await new Promise(r => setTimeout(r, 1500));
    const e2 = g.spawnEnemy('grunt', 1);
    return { ch: g.run.chapter, loop: g.run.loop, boss: g.run.boss, cavern: !!g.run.cavern, info: document.getElementById('stage-info').textContent, hp: +(e2.maxHp / h1).toFixed(2), pow: +(e2.power / w1).toFixed(2) };
  });
  check(a.ch === 1 && a.loop === 2 && a.boss === 'boss' && !a.cavern, '① 챕터 6 다음 = 챕터 1, 2회차, 철거반장', a);
  check(/CHAPTER 1 \(2회차\)/.test(a.info), '① 화면에 CHAPTER 1 (2회차)', a.info);
  check(a.hp > 1.5 && a.pow > 1.2, '① 2회차 적이 더 셈 (체력·공격력 배율)', a);
  await p1.screenshot({ path: `${SP}/modes_loop2.png` });
  await p1.close();
  // ② 스테이지 선택 모드
  const base = { scrap: 500, up: {}, runs: 5, wins: 2, bestChapter: 2, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null };
  const p2 = await open(base, true);
  const t0 = await p2.evaluate(() => ({ arcade: document.querySelector('[data-act="start"] b')?.textContent, sel: !document.querySelector('[data-act="stagesel"]')?.disabled }));
  await p2.screenshot({ path: `${SP}/modes_title.png` });
  await p2.click('[data-act="stagesel"]'); await p2.waitForTimeout(500);
  const t = await p2.evaluate(() => ({ pick: [...document.querySelectorAll('[data-act^="pickch"]:not([disabled])')].map(b => b.dataset.act), locked: document.querySelectorAll('.sscard.locked').length }));
  check(/아케이드 모드/.test(t0.arcade) && t0.sel && t.pick.join(',') === 'pickch1,pickch2' && t.locked === 4, '② 타이틀: 아케이드 모드 + 스테이지 선택(1·2 열림, 3~6 잠김)', { t0, t });
  await p2.screenshot({ path: `${SP}/modes_stagesel.png` });
  await p2.click('[data-act="pickch2"]'); await p2.waitForTimeout(1500);
  await p2.evaluate(() => { const g = window.__game; if (g.bonus) g.bonus.skip(); });
  for (let i = 0; i < 40 && await p2.evaluate(() => !!document.querySelector('.bonusres')) === false; i++) await p2.waitForTimeout(150);
  for (let i = 0; i < 4; i++) { await p2.keyboard.press('Enter'); await p2.waitForTimeout(300); }
  const s = await p2.evaluate(() => ({ ch: window.__game.run.chapter, picked: window.__game.run.picked, running: window.__game.running }));
  // 보스 처치처럼: 챕터 끝 결과로
  await p2.evaluate(() => window.__game.hooks.onStageClear(true));
  for (let i = 0; i < 40 && !(await p2.evaluate(() => !!document.querySelector('.bonusres'))); i++) await p2.waitForTimeout(150);
  await p2.keyboard.press('Enter'); await p2.waitForTimeout(200); await p2.keyboard.press('Enter'); await p2.waitForTimeout(700);
  const res = await p2.evaluate(() => document.querySelector('#screen h1')?.textContent);
  await p2.screenshot({ path: `${SP}/modes_stagesel_result.png` });
  await p2.keyboard.press('Enter'); await p2.waitForTimeout(800);
  const hub = await p2.evaluate(() => ({ go: document.querySelector('.hgo')?.textContent.trim(), cont: !!document.querySelector('.hcont') }));
  check(s.ch === 2 && s.picked === 2, '② 스테이지 선택 2 = 챕터 2', s);
  check(/스테이지 선택 — CHAPTER 2 클리어/.test(res || ''), '② 결과: 스테이지 선택 — CHAPTER 2 클리어', res);
  check(!hub.cont && /아케이드 모드 시작/.test(hub.go || ''), '② 아지트는 새 게임 상태 (다음 챕터로 안 이어짐)', hub);
  await p2.close();
  // ③ 처음(깬 챕터 없음): 스테이지 선택 비활성
  const p3 = await open({ scrap: 0, up: {}, runs: 0, wins: 0, bestChapter: 0 }, true);
  const d = await p3.evaluate(() => ({ dis: !!document.querySelector('[data-act="stagesel"]')?.disabled, note: document.querySelector('.tmode')?.textContent }));
  check(d.dis && /깨면 열림/.test(d.note), '③ 깬 챕터가 없으면 스테이지 선택 비활성', d);
  await p3.screenshot({ path: `${SP}/modes_title_locked.png` });
  await p3.close();
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  console.log(fails.length ? 'FAIL ' + fails.length : 'PASS');
  await browser.close();
})();
