// 챕터 3 = 육포 공장 (본 게임): (2026-12-04부터 해금 없이) 챕터 2를 넘긴 뒤 육포 공장 긴 스테이지 1개(무작위 조립) → 구역들 → 바닥 붕괴·낙하 → 시체 방 강철 가면 도살자 → BOSS DOWN!! → 챕터 3 클리어
//  스테이지 정보 'STAGE 1/1 · 육포 공장', 곡 factory → boss_butcher, 보스 등장 소개. 그다음 챕터 4는 지옥 나이트클럽. 적은 테스트가 대신 처치 (느린 테스트 브라우저)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(300000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; window.__plays = []; const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__plays.push(this.src.split('/').pop()); return pl.call(this); }; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  for (let i = 0; i < 20 && await page.evaluate(() => !!document.querySelector('#screen .panel, .intro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
  const ev = (f, a) => page.evaluate(f, a);
  // 챕터 2를 끝낸 셈 치고 다음 챕터로 (아지트 '다음 챕터' 버튼과 같은 continueRun)
  // 해금 전: 챕터 3은 평범한 지역 (아지트 '지역 해금'에서 육포 공장을 사야 나옴)
  const pre = await ev(() => { const g = window.__game; g.run.chapter = 2; g.continueRun(g.stats); return { ch: g.run.chapter, factory: !!g.run.factory }; });
  console.log('해금 전 챕터 3:', JSON.stringify(pre));
  if (pre.ch !== 3 || !pre.factory) fails.push('[nounlock] 해금 없이도 챕터 3이 육포 공장이어야 함');
  const s0 = await ev(() => { const g = window.__game; g.stats.unlocked.factory = true; g.run.chapter = 2; g.continueRun(g.stats); return { ch: g.run.chapter, factory: !!g.run.factory, boss: g.run.boss, seq: g.stage.factory?.seq.join(','), L: g.stage.L, zones: g.stage.zones.length, info: document.getElementById('stage-info')?.textContent }; });
  await page.waitForTimeout(800);
  s0.info = await ev(() => document.getElementById('stage-info').textContent);
  console.log('챕터 3 시작:', JSON.stringify(s0));
  if (s0.ch !== 3 || !s0.factory || s0.boss !== 'butcher' || !s0.seq || s0.zones < 5) fails.push('챕터 3이 육포 공장으로 시작되지 않음');
  if (!/STAGE 1\/1/.test(s0.info) || !/육포 공장/.test(s0.info)) fails.push('스테이지 정보가 STAGE 1/1 · 육포 공장이 아님: ' + s0.info);
  await page.screenshot({ path: `${SP}/ch3_start.png` });
  for (let zi = 0; zi < s0.zones; zi++) {
    const boss = await ev(zi => !!window.__game.stage.zones[zi].after, zi);
    if (boss) {
      const fall = await ev(async () => { const g = window.__game, p = g.player, fin = g.stage.factory.finale;
        for (const e of g.enemies) { e.hp = 0; e.dead = true; e.remove = true; }
        p.x = fin.a + 1; p.z = 0; p.y = fin.yUp; p.groundY = p.y; p.vx = 0; g.lock = null; await new Promise(r => setTimeout(r, 200));
        p.x = fin.trigger + .3; const t0 = g.time;
        while (g.time - t0 < 30 && !fin.st.landed) { await new Promise(r => setTimeout(r, 50)); p.hp = p.maxHp; for (const e of g.enemies) if (!e.dead && g.time - t0 > 6) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } }
        await new Promise(r => setTimeout(r, 400));
        return { landed: fin.st.landed, py: +p.y.toFixed(1), alive: p.alive }; });
      console.log(' 낙하:', JSON.stringify(fall));
      if (!fall.landed || !fall.alive || Math.abs(fall.py + 36) > .5) fails.push('시체 구덩이에 살아서 착지하지 못함');
    }
    const r = await ev(async zi => { const g = window.__game, p = g.player, z = g.stage.zones[zi];
      p.x = z.trigger + .5; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vx = 0;
      const t0 = g.time, types = new Set(); let intro = false;
      while (g.time - t0 < 90) { await new Promise(r => setTimeout(r, 80)); p.hp = p.maxHp; if (document.querySelector('.bossintro')) intro = true;
        for (const e of g.enemies) if (!e.dead) { types.add(e.type); if (!e.isBoss || g.time - t0 > 2) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); } }
        if (g.zoneIdx > zi && !g.lock) break; }
      return { done: g.zoneIdx > zi, types: [...types], intro: intro || !!document.querySelector('.bossintro') }; }, zi);
    console.log(` 구역 ${zi + 1}:`, JSON.stringify(r));
    if (!r.done) fails.push(`구역 ${zi + 1}이 끝나지 않음`);
    if (boss) { if (!r.types.includes('butcher')) fails.push('도살자가 안 나옴'); if (!r.intro) fails.push('도살자 등장 소개가 안 나옴'); await page.screenshot({ path: `${SP}/ch3_boss_done.png` }); }
  }
  // 보스 뒤 스테이지 끝까지 → BOSS DOWN!! 결과 → 챕터 클리어
  await page.waitForTimeout(2500);
  const endR = await ev(async () => { const g = window.__game, p = g.player; const t0 = performance.now();
    while (performance.now() - t0 < 20000 && !document.querySelector('.bonusres')) { if (g.running) { p.x = Math.min(g.stage.L - 3, p.x + .6); p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.hp = p.maxHp; } await new Promise(r => setTimeout(r, 100)); }
    return { tally: document.querySelector('.bonusres h1')?.textContent, sub: document.querySelector('.bonusres .dim')?.textContent }; });
  console.log('결과:', JSON.stringify(endR));
  if (!/BOSS DOWN/.test(endR.tally || '')) fails.push('BOSS DOWN!! 결과 화면이 안 나옴');
  await page.screenshot({ path: `${SP}/ch3_tally.png` });
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
  const ch = await ev(() => document.querySelector('#screen h1')?.textContent);
  console.log('챕터 결과:', ch);
  if (!/CHAPTER 3 클리어/.test(ch || '')) fails.push('챕터 3 클리어 화면이 안 나옴: ' + ch);
  // 챕터 4는 다시 평범한 지역
  const c4 = await ev(() => { const g = window.__game; g.continueRun(g.stats); return { ch: g.run.chapter, factory: !!g.run.factory, biome: g.run.biomes[0], boss: g.run.boss, hasFactory: !!g.stage.factory }; });
  console.log('챕터 4:', JSON.stringify(c4));
  if (c4.ch !== 4 || c4.factory || c4.hasFactory || c4.boss !== 'queen' || c4.biome !== 'nightclub') fails.push('챕터 4가 지옥 나이트클럽이 아님');
  const plays = await ev(() => window.__plays);
  console.log('곡:', plays.join(' → '));
  if (!plays.includes('factory.mp3') || !plays.includes('boss_butcher.mp3')) fails.push('육포 공장 곡·도살자 곡이 안 나옴');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
