// [tutorial] 첫 스테이지 튜토리얼 (2026-12-06 사용자 "첫 스테이지 시작시 조작과 기본적인 룰에 대한 튜터리얼이 있어야 할거같아")
// ① 처음 판: 챕터 1 첫 스테이지에 튜토리얼 상자 · 실제 키로 이동 → 공격 → 점프 → 대쉬 → 줍기 단계가 넘어감 · 규칙 한 줄(화면 잠김 등)
// ② 첫 스테이지를 깨면 meta.tutorial 저장 → 다음 판엔 없음 · 타이틀 '튜토리얼 다시 보기'로 다시 켬
// ③ 조작법 띠는 늘 보임 · H = 띠 켜기/끄기 · 무기방에는 튜토리얼 없음
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node tutorial.js  (스크린샷 out/tutorial_*.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.removeItem('pixelquest_meta_v1'); } });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  const key = async (code, ms = 120) => { await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); await page.waitForTimeout(250); };
  const st = () => page.evaluate(() => { const t = window.__tutor, b = document.getElementById('tutor'); return { on: !!t && !b.classList.contains('hidden'), i: t?.i, log: t?.log, text: b.textContent }; });

  // ① 처음 판
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  let s = await st();
  check(s.on && s.i === 0 && /이동/.test(s.text), '① 첫 판 첫 스테이지에 튜토리얼 (1단계 이동)', s);
  await page.evaluate(() => { const g = window.__game; g.player.maxHp = g.player.hp = 9999; for (const e of g.enemies) { e.dead = true; e.remove = true; } });
  await page.screenshot({ path: `${SP}/tutorial_1.png` });
  await key('KeyD', 900); await page.waitForTimeout(1000);
  for (let k = 0; k < 4; k++) await key('KeyJ', 60);
  await page.waitForTimeout(1000);
  await key('KeyK', 100); await page.waitForTimeout(1200);
  await key('ShiftLeft', 80); await page.waitForTimeout(1200);
  s = await st();
  check(['move', 'attack', 'jump', 'dash'].every(id => s.log.includes(id)) && s.i === 4, '① 이동·공격·점프·대쉬 단계가 차례로 넘어감', s);
  await page.evaluate(() => { window.__game.player.carry = { kind: 'barrel' }; }); await page.waitForTimeout(1300);
  await page.evaluate(() => { window.__game.player.carry = null; });
  s = await st();
  check(s.log.includes('grab') && s.i === 5, '① 줍기 단계 → 조작 단계 끝', s);
  // 규칙: 화면 잠김 (첫 구역까지 걸어감)
  await page.evaluate(async () => { const g = window.__game, p = g.player; for (let k = 0; k < 300 && !g.lock; k++) { p.x += .5; await new Promise(r => setTimeout(r, 30)); } });
  await page.waitForTimeout(800);
  s = await st();
  check(s.log.some(x => x === 'tip:lock'), '① 규칙 한 줄: 화면이 잠김 → 적을 모두 쓰러뜨려야', s);
  await page.screenshot({ path: `${SP}/tutorial_2.png` });

  // ② 첫 스테이지 깸 → 저장, 다음 스테이지엔 없음
  await page.evaluate(async () => {
    const g = window.__game, p = g.player;
    for (let k = 0; k < 1500 && g.run.stage === 0; k++) {
      for (const e of g.enemies) if (!e.dead && e.team === 'enemy') g.kill(e, { dir: 1, knock: 3 });
      if (g.lock) g.lock.queue.length = 0; else { p.x += 1.2; }
      await new Promise(r => setTimeout(r, 30));
      if (!g.running) break;
    }
  });
  for (let k = 0; k < 6; k++) { await page.keyboard.press('Enter'); await page.waitForTimeout(700); }
  await page.evaluate(() => document.querySelector('[data-perk]')?.click()); await page.waitForTimeout(1500);
  s = await st();
  const saved = await page.evaluate(() => ({ stage: window.__game.run.stage, tut: JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}').tutorial }));
  check(saved.stage >= 1 && saved.tut === true && !s.on, '② 첫 스테이지를 깨면 끝 (저장 · 상자 사라짐)', { saved, s });

  // 다음 판엔 없음 → 타이틀에서 다시 보기
  await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(600);
  await page.click('[data-act="hub"]'); await page.waitForTimeout(1000);
  await page.evaluate(() => document.querySelector('[data-act="start"],[data-act="run"]')?.click()); await page.waitForTimeout(1500);
  s = await st();
  check(!s.on, '② 다음 판엔 튜토리얼 없음', s);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  const btn = await page.evaluate(() => { const d = document.querySelector('.tcontrols'); if (d) d.open = true; const b = document.querySelector('[data-act="tutorial"]'); b?.click(); return !!b; });
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  s = await st();
  check(btn && s.on && s.i === 0, '② 타이틀 "튜토리얼 다시 보기" → 다시 나옴', s);
  // ③ 화면 아래 조작법 띠는 튜토리얼 중에도 늘 보임 · H = 띠 켜기/끄기(저장) — 튜토리얼은 그대로
  const hb = () => page.evaluate(() => { const h = document.getElementById('helpbar'); return { show: !h.classList.contains('hidden'), text: h.textContent.slice(0, 40), saved: localStorage.getItem('pq_help_off') }; });
  let h = await hb();
  check(h.show && /공격/.test(h.text), '③ 튜토리얼 중에도 조작법 띠가 보임', h);
  await page.keyboard.press('KeyH'); await page.waitForTimeout(400);
  h = await hb(); s = await st();
  check(!h.show && h.saved === '1' && s.on, '③ H = 조작법 띠 끄기 (저장, 튜토리얼은 그대로)', { h, on: s.on });
  await page.keyboard.press('KeyH'); await page.waitForTimeout(400);
  h = await hb();
  check(h.show && h.saved === '0', '③ H 다시 = 켜기', h);

  check(!errs.length, '오류 없음', errs);
  await browser.close();
  console.log(fails.length ? `\nFAIL ${fails.length}` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
