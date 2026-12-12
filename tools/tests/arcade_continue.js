// [continue] 아케이드 이어서 하기 (2026-12-08 사용자)
// ① 아케이드 판이 챕터 2를 깨면 '챕터 3 시작 직전' 저장 (특성 유지)
// ② 페이지를 다시 열면 타이틀에 '이어서 하기 (CHAPTER 3)' + '처음부터 하기' → Enter = 아지트(이어서 상태) → Enter = 챕터 3 출발, 특성 유지
// ③ 챕터 3에서 쓰러지면 'CHAPTER 3부터 이어서' (+ '처음부터 하기'는 맨 아래 가장 작게 — [freshlow]) → Enter = 다시 챕터 3 앞 아지트
// ④ '처음부터 하기' = 저장 지움 + 챕터 1
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node arcade_continue.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(240000);
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  const wait = async (fn, n = 80) => { for (let i = 0; i < n && !(await page.evaluate(fn)); i++) await page.waitForTimeout(150); };
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  // ① 새 아케이드 → 챕터 2라고 치고 보스 처치
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  await page.evaluate(() => { const g = window.__game; g.run.chapter = 2; g.run.perks.add('tough'); g.run.kills = 77; g.player.hp = g.player.maxHp * .5; g.hooks.onStageClear(true); });
  for (let i = 0; i < 8 && !(await page.evaluate(() => /클리어/.test(document.querySelector('#screen h1')?.textContent || ''))); i++) { await page.waitForTimeout(500); await page.keyboard.press('Enter'); }
  const sv = await page.evaluate(() => JSON.parse(localStorage.getItem('pq_arcade_save_v1') || 'null'));
  check(sv && sv.chapter === 3 && sv.loop === 1 && sv.perks.includes('tough') && sv.kills === 77 && Math.abs(sv.hp - .5) < .02, '① 챕터 2 클리어 → 챕터 3 앞 저장 (특성·기록·체력 비율)', sv);
  // ② 다시 열기
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  const t = await page.evaluate(() => ({ plates: [...document.querySelectorAll('.tplate')].map(b => b.dataset.act + ':' + b.textContent.trim()) }));
  check(/^cont:이어서 하기.*CHAPTER 3/.test(t.plates[0] || '') && t.plates.some(p => p.startsWith('fresh:처음부터 하기')), '② 타이틀: 이어서 하기 (CHAPTER 3) + 처음부터 하기', t);
  await page.screenshot({ path: `${SP}/continue_title.png` });
  await page.setViewportSize({ width: 740, height: 360 }); await page.waitForTimeout(300); await page.screenshot({ path: `${SP}/continue_title_small.png` });
  const ov = await page.evaluate(() => [...document.querySelectorAll('.tplate')].some(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }));
  check(!ov, '② 작은 화면에서도 판 셋이 화면 안', ov);
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(300);
  await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  const h = await page.evaluate(() => ({ cont: document.querySelector('.hcont')?.textContent, go: document.querySelector('.hgo')?.textContent.trim() }));
  check(/이어서 하기 — CHAPTER 3부터/.test(h.cont || '') && /다음 스테이지로 ▶ CHAPTER 3/.test(h.go || ''), '② Enter = 아지트 (이어서 상태)', h);
  await page.screenshot({ path: `${SP}/continue_hub.png` });
  await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  const r3 = await page.evaluate(() => { const g = window.__game; return { ch: g.run.chapter, loop: g.run.loop, tough: g.run.perks.has('tough'), kills: g.run.kills, factory: !!g.run.factory, maxHp: g.player.maxHp, resumed: !!g.run.resumed }; });
  check(r3.ch === 3 && r3.tough && r3.kills === 77 && !r3.resumed, '② 챕터 3 출발, 특성·기록 유지', r3);
  // ③ 쓰러짐(포기)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('[data-act="giveup"]'); await page.waitForTimeout(800);
  const go = await page.evaluate(() => { const f = document.querySelector('.runend .rfresh [data-act="fresh"]'), c = document.querySelector('.runend .rbtns [data-act="cont"]');
    return { btns: [...document.querySelectorAll('.runend .rbtns button')].map(b => b.dataset.act + ':' + b.textContent.trim()), fresh: !!f, below: f && c ? f.getBoundingClientRect().top > c.getBoundingClientRect().bottom + 30 : false, small: f && c ? f.getBoundingClientRect().height < c.getBoundingClientRect().height * .6 : false }; });
  check(/^cont:CHAPTER 3부터 이어서/.test(go.btns[0] || '') && !go.btns.some(b => b.startsWith('fresh:')) && go.fresh && go.below && go.small, '③ 쓰러짐 화면: CHAPTER 3부터 이어서 + 처음부터 하기는 맨 아래 작게 [freshlow]', go);
  await page.screenshot({ path: `${SP}/continue_gameover.png` });
  await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  const h2 = await page.evaluate(() => ({ cont: document.querySelector('.hcont')?.textContent, ch: window.__game.run.chapter }));
  check(/CHAPTER 3부터/.test(h2.cont || ''), '③ Enter = 다시 챕터 3 앞 아지트', h2);
  // ④ 처음부터 하기 (쓰러짐 화면에서)
  await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('[data-act="giveup"]'); await page.waitForTimeout(800);
  await page.click('.runend [data-act="fresh"]'); await page.waitForTimeout(1500);
  const f = await page.evaluate(() => ({ ch: window.__game.run.chapter, perks: window.__game.run.perks.size, save: localStorage.getItem('pq_arcade_save_v1') }));
  check(f.ch === 1 && f.perks === 0 && !f.save, '④ 처음부터 하기 = 챕터 1, 저장 지움', f);
  // ⑤ 저장 없으면 타이틀은 예전 그대로
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1000);
  const t2 = await page.evaluate(() => [...document.querySelectorAll('.tplate')].map(b => b.dataset.act));
  check(t2.join(',') === 'start,stagesel', '⑤ 저장 없음 = 아케이드 모드 + 스테이지 선택', t2);
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  console.log(fails.length ? 'FAIL ' + fails.length : 'PASS');
  await browser.close();
})();
