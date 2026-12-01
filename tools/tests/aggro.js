// 적 공격성 확인 (2026-12-01 QA 후속): 가만히 서 있는 주인공을 골목 깡패 3명이 얼마나 빨리·자주 때리는지 예전/새 방식 비교
// 새 방식은 첫 타격이 빠르고 맞는 횟수가 늘어야 함 + 원투(연속 두 대)가 나와야 함 + 무기방 . 키 토글/저장
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  const trial = (aggro) => page.evaluate(async (aggro) => {
    const g = window.__game, p = g.player; g.aggro = aggro;
    for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); }
    await new Promise(r => setTimeout(r, 300));
    p.hp = p.maxHp = 99999; g.bot.x = p.x - 60;
    const t0 = g.time, hits = [];
    const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === p) hits.push(+(g.time - t0).toFixed(2)); return od(v, d, h, b); };
    for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('grunt', i % 2 ? 1 : -1); e.weapon = null; e.x = p.x + (i % 2 ? 1 : -1) * (3 + i); e.z = p.z; }
    while (g.time - t0 < 15) { p.hp = 99999; g.bot.x = p.x - 60; await new Promise(r => setTimeout(r, 100)); }
    g.onDamage = od;
    let pairs = 0; for (let i = 1; i < hits.length; i++) if (hits[i] - hits[i - 1] < .75) pairs++;
    return { first: hits[0] ?? null, n: hits.length, pairs };
  }, aggro);
  const old = await trial(0), neu = await trial(1);
  console.log('예전:', JSON.stringify(old)); console.log('새  :', JSON.stringify(neu));
  if (!(neu.n > old.n * 1.4)) fails.push('새 방식에서 맞는 횟수가 충분히 늘지 않음');
  if (!(neu.first != null && (old.first == null || neu.first <= old.first + .3))) fails.push('새 방식 첫 타격이 빠르지 않음');
  if (!(neu.pairs > 0)) fails.push('원투(연속 타격)가 안 나옴');
  // 무기방 . 키 토글
  await page.evaluate(() => { window.__game.running = false; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.mouse.click(480, 270);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const a = await page.evaluate(() => document.querySelector('[data-lab="aggro"]')?.textContent);
  await page.keyboard.press('Period'); await page.waitForTimeout(200);
  const b = await page.evaluate(() => ({ t: document.querySelector('[data-lab="aggro"]')?.textContent, s: localStorage.getItem('pq_aggro'), v: window.__game.aggro }));
  console.log('무기방:', a, '→', JSON.stringify(b));
  if (!/새 방식/.test(a || '') || !/예전/.test(b.t || '') || b.s !== '0' || b.v !== 0) fails.push('무기방 . 토글/저장 실패');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
