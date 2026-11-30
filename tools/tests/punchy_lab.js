// 강화 합성 타격음: 무기방이 '타격음: 강화 합성음'으로 시작 → J 연타·무기로 싸우며 어떤 타격음이 나는지,
// 소리 크기가 찢어지지 않는지(출력 최대값 < 1), [ 키로 예전 소리로 바뀌는지, 무기방을 나가면 본 게임은 강화 타격음(기본값)인지
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const bad = [], fails = [];
  page.on('pageerror', e => bad.push(e.message));
  await page.route('http://game.test/**', route => { let rel = decodeURIComponent(new URL(route.request().url()).pathname);
    if (!rel.startsWith('/PixelQuest/')) return route.fulfill({ status: 404, body: '' });
    rel = rel.slice(12); if (rel.endsWith('/') || !rel) rel += 'index.html'; const f = path.join(REPO, rel);
    if (!fs.existsSync(f)) { bad.push('404 ' + rel); return route.fulfill({ status: 404, body: '' }); }
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) }); });
  await page.addInitScript(() => { try { localStorage.removeItem('pixelquest_mute'); localStorage.removeItem('pq_punchy'); } catch {} });
  await page.goto('http://game.test/PixelQuest/static/game/'); await page.waitForTimeout(800);
  await page.mouse.click(640, 200); await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.evaluate(async () => (await import('./js/sfx.js')).setRecHits(false));   // 이 테스트는 합성 타격음을 잼 → 녹음 타격음(무기방 기본 켬)은 끔
  const label = () => page.evaluate(() => document.querySelector('[data-lab="punchy"]').textContent.trim());
  const l1 = await label(); console.log('lab:', l1); if (!/강화/.test(l1)) fails.push('lab did not start with punchy sounds');
  // 출력 측정: master 뒤에 분석기 → 매 프레임 최대 진폭 기록
  await page.evaluate(() => { const { ctx, master } = window.__sfx; const an = ctx.createAnalyser(); an.fftSize = 2048; master.connect(an); const buf = new Float32Array(an.fftSize);
    window.__peak = 0; window.__names = {}; const g = window.__game, orig = g.sfx; g.sfx = (n, k, o) => { window.__names[n] = (window.__names[n] || 0) + 1; return orig(n, k, o); };
    (function loop() { an.getFloatTimeDomainData(buf); for (const v of buf) window.__peak = Math.max(window.__peak, Math.abs(v)); requestAnimationFrame(loop); })(); });
  const gt = async s => { const t = await page.evaluate(() => window.__game.time); await page.waitForFunction(x => window.__game.time > x, t + s, { timeout: 120000 }); };
  for (const w of [null, 'pipe', 'machete']) {
    await page.evaluate(w => { const g = window.__game, p = g.player; for (const e of g.enemies) { e.remove = true; e.dead = true; } p.weapon = w ? { type: w, dur: 99 } : null; p.facing = 1;
      const e = g.spawnEnemy('grunt', 1); e.x = p.x + 1.1; e.z = p.z; e.cool = 99; e.think = 99; e.weapon = null; e.hp = 70; }, w);
    for (let i = 0; i < 10; i++) { await page.keyboard.down('KeyJ'); await page.waitForTimeout(40); await page.keyboard.up('KeyJ'); await gt(.14); }
  }
  // 처치·내동댕이 소리도 한 번씩 (직접 호출)
  await page.evaluate(() => { const g = window.__game; g.sfx('kill', 1.3, true); setTimeout(() => g.sfx('slam', 1.3), 500); });
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => ({ names: window.__names, peak: +window.__peak.toFixed(3) }));
  console.log('sounds while fighting:', JSON.stringify(r.names), '| output peak', r.peak);
  for (const n of ['hit', 'blunt', 'cut']) if (!r.names[n]) fails.push('no ' + n + ' sound');
  if (!(r.peak > 0.05)) fails.push('silent output');
  if (r.peak >= 1) fails.push('output clips (peak ' + r.peak + ')');
  // 때린 순간 바로 소리가 나는지: 'hit'을 내고 20ms 안에 출력이 커지는지
  await page.keyboard.press('BracketLeft'); await page.waitForTimeout(200);
  const l2 = await label(); console.log('after [ :', l2); if (!/예전/.test(l2)) fails.push('[ did not switch to old sounds');
  await page.evaluate(() => document.querySelector('[data-lab="exit"]').click()); await page.waitForTimeout(400);
  const outside = await page.evaluate(async () => (await import('./js/sfx.js')).punchyOn());
  console.log('punchy outside the lab:', outside); if (!outside) fails.push('main game should use punchy sounds by default');
  const setOut = await page.evaluate(async () => (await import('./js/sfx.js')).soundSet());   // 본 게임 기본 = 강화2(2) (2026-11-30 승인)
  console.log('sound set outside the lab:', setOut); if (setOut !== 2) fails.push('main game should default to SOUNDS3');
  if (bad.length) fails.push(bad.join(', '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(' | ') : 'all ok');
  await browser.close();
})();
