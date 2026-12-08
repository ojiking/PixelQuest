// 전체 루프 검증: 전투(부위 파괴/처치) → 구역 진행 → 스테이지 클리어 → 특성 → 보스 → 결과 → 정비소 구매
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SP = path.join(__dirname, 'out'); require('fs').mkdirSync(SP, { recursive: true });
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message + '\n' + e.stack));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', route => {
    const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'nf' });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  await page.addInitScript(() => { window.__flat = true; window.__chapterCuts = true;   // [chcuts] 챕터 시작 컷신도 실제 흐름대로
    window.__plays = []; const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__plays.push(this.src.split('/').pop()); return pl.call(this); }; });   // 어떤 곡이 나왔는지 기록
  if (process.env.GFX2) await page.addInitScript(() => { localStorage.setItem('pq_gfx2', '1'); });   // [ps5vis] GFX2=1 → 그래픽 V2를 켠 채로 (가벼운 화면에선 그림은 같고 스위치만 켜짐 — HQ=1이면 고품질로)
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html');
  await page.waitForFunction(() => window.__game);
  await page.evaluate(() => { const g = window.__game; const orig = g.loadStage.bind(g); g.loadStage = i => { orig(i); g.stage.hmap.clear(); }; });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);

  // 결과 화면(STAGE CLEAR!! / BOSS DOWN!!)이 뜨면 내용을 찍고 Enter 두 번 (숫자 다 보이기 → 계속)
  const passTally = async (label, shot) => { for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!document.querySelector('.bonusres'))) break; await page.waitForTimeout(100); }
    const t = await page.evaluate(() => { const p = document.querySelector('.bonusres'); return p ? (p.querySelector('h1')?.textContent || '') + ' | ' + [...p.querySelectorAll('.brow')].map(r => r.textContent.replace(/\s+/g, ' ').trim()).join(' / ') : null; });
    if (!t) return false;
    await page.waitForTimeout(500); if (shot) await page.screenshot({ path: shot });
    await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    console.log(label + ' tally:', t); return true; };
  const state = () => page.evaluate(() => {
    const g = window.__game;
    return { stage: g.run.stage, zone: g.zoneIdx, lock: !!g.lock, px: +g.player.x.toFixed(1), hp: g.player.hp, pstate: g.player.state,
      enemies: g.enemies.map(e => `${e.type}:${e.hp}:${e.state}:${Object.entries(e.parts).filter(([k, p]) => !p.alive).map(([k]) => k).join('/')}`),
      kills: g.run.kills, severs: g.run.severs, scrap: +g.run.scrap.toFixed(1), bot: `${g.bot.state}:${g.bot.hp}`, running: g.running, debris: g.debris.n };
  });

  // 1) 실제 전투: 적에게 다가가서 공격 연타 (플레이어 무적 처리로 진행 보장)
  await page.evaluate(() => { const g = window.__game; g.player.maxHp = g.player.hp = 99999; });
  for (let step = 0; step < 160; step++) {
    await page.evaluate(() => {
      const g = window.__game, p = g.player;
      const t = g.enemies.filter(e => !e.dead).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      const keys = new Set();
      if (t) {
        const dx = t.x - p.x, dz = t.z - p.z;
        if (Math.abs(dx) > 1.0) keys.add(dx > 0 ? 'KeyD' : 'KeyA');
        else if (Math.abs(dx) < 0.5) keys.add(dx > 0 ? 'KeyA' : 'KeyD');
        if (Math.abs(dz) > 0.25) keys.add(dz > 0 ? 'KeyS' : 'KeyW');
        if (Math.abs(dx) < 1.4 && Math.abs(dz) < 0.4) { p.facing = dx > 0 ? 1 : -1; g.input.just.add('KeyJ'); }
      } else keys.add('KeyD');
      g.input.down = keys;
    });
    await page.waitForTimeout(100);
  }
  const s1 = await state();
  console.log('after combat:', JSON.stringify(s1));
  await page.screenshot({ path: SP + '/05_combat.png' });

  // 2) 남은 구역을 치트로 정리하며 스테이지 끝까지
  for (let i = 0; i < 400; i++) {
    const done = await page.evaluate(() => {
      const g = window.__game;
      if (!g.running) return true;
      for (const e of g.enemies) if (!e.dead) g.kill(e, { dir: 1, knock: 3 });
      if (g.lock) g.lock.queue.length = 0;
      g.player.x += 2.5;
      g.input.down = new Set(['KeyD']);
      return false;
    });
    await page.waitForTimeout(120);
    if (done) break;
  }
  await page.waitForTimeout(300);
  if (!(await passTally('stage 1', SP + '/06_tally.png'))) errs.push('no STAGE CLEAR tally after stage 1');
  if (!(await page.evaluate(() => window.__plays.includes('clear.mp3')))) errs.push('no victory music on STAGE CLEAR');   // 결과 화면 승리 곡
  await page.screenshot({ path: SP + '/06_perk.png' });
  console.log('screen after stage1:', await page.evaluate(() => document.querySelector('#screen h1')?.textContent));
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(1200);
  console.log('stage2:', JSON.stringify(await state()));
  await page.screenshot({ path: SP + '/07_stage2.png' });

  // 3) 보스 구역까지 이동
  for (let i = 0; i < 400; i++) {
    const r = await page.evaluate(() => {
      const g = window.__game;
      const z = g.stage.zones[g.zoneIdx];
      if (z && z.boss && g.lock && g.enemies.some(e => e.isBoss)) return 'boss';
      for (const e of g.enemies) if (!e.dead) g.kill(e, { dir: 1, knock: 3 });
      if (g.lock) g.lock.queue = g.lock.queue.filter(t => t === 'boss' || t === 'cyborg');
      g.player.x += 2.5;
      return 'go';
    });
    await page.waitForTimeout(150);
    if (r === 'boss') break;
  }
  await page.evaluate(() => { const g = window.__game; g.input.down = new Set(); });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: SP + '/08_boss.png' });
  console.log('boss fight:', JSON.stringify(await state()));

  // 4) 보스 처치 → 결과 → 정비소
  await page.evaluate(() => { const g = window.__game; for (const e of g.enemies) if (!e.dead) g.kill(e, { dir: 1, knock: 3 }); g.lock && (g.lock.queue.length = 0); });
  for (let i = 0; i < 400; i++) {
    const end = await page.evaluate(() => { const g = window.__game; if (!g.running) return true;
      for (const e of g.enemies) if (!e.dead) g.kill(e, { dir: 1, knock: 3 }); g.player.x += 2; return false; });
    await page.waitForTimeout(150);
    if (end) break;
  }
  await page.waitForTimeout(400);
  if (!(await passTally('boss', SP + '/09_tally.png'))) errs.push('no BOSS DOWN tally');
  await page.screenshot({ path: SP + '/09_result.png' });
  console.log('result:', await page.evaluate(() => document.querySelector('#screen h1')?.textContent));
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('hub go:', await page.evaluate(() => document.querySelector('.hgo')?.textContent.trim()));
  await page.evaluate(() => document.querySelector('[data-open="hero"]').click()); await page.waitForTimeout(200);
  const buy = await page.evaluate(() => { const b = document.querySelector('[data-buy]:not([disabled])'); if (!b) return 'none'; const id = b.dataset.buy; b.click(); return id; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: SP + '/10_hub.png' });
  console.log('bought:', buy, 'meta:', await page.evaluate(() => localStorage.getItem('pixelquest_meta_v1')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  // [chcuts] 아지트 → 챕터 2: 시작 컷신이 먼저 나오고 Esc로 건너뜀
  let cutSeen = false;
  for (let i = 0; i < 60 && !cutSeen; i++) { cutSeen = await page.evaluate(() => !!document.querySelector('.endscr .icut')); if (!cutSeen) await page.waitForTimeout(150); }
  await page.waitForTimeout(1500); await page.screenshot({ path: SP + '/10b_cut.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(900);
  console.log('chapter 2 cutscene:', cutSeen, 'closed:', await page.evaluate(() => !document.querySelector('.endscr')));
  if (!cutSeen) errs.push('no chapter 2 cutscene');
  // 챕터 2 시작 = 보너스 스테이지(캐딜락) 먼저 → 결승선으로 건너뜀 → 결과 화면(Enter 두 번: 숫자 다 보이기 → 계속) → 챕터 첫 스테이지
  let bonusSeen = false;   // 느린 환경에선 보너스 코스 생성이 1초를 넘길 수 있어 최대 8초까지 기다림
  for (let i = 0; i < 40 && !bonusSeen; i++) { bonusSeen = await page.evaluate(() => !!window.__game.bonus); if (!bonusSeen) await page.waitForTimeout(200); }
  for (let i = 0; i < 200; i++) {
    const st = await page.evaluate(() => { const g = window.__game; if (g.bonus && !g.bonus.done) { g.bonus.car.x = Math.max(g.bonus.car.x, g.bonus.finishX - 1); return 'drive'; } return document.querySelector('.bonusres') ? 'res' : 'off'; });
    if (st === 'res') { await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Enter'); await page.waitForTimeout(600); break; }
    if (st === 'off' && i > 3) break;
    await page.waitForTimeout(150);
  }
  console.log('bonus at chapter 2 start:', bonusSeen);
  if (!bonusSeen) errs.push('no bonus stage at chapter 2 start');
  console.log('chapter 2:', await page.evaluate(() => { const g = window.__game; return g.running + ' ch' + g.run.chapter + ' ' + document.getElementById('stage-info').textContent; }));
  // 장면별 곡: 지역 곡 → 보스 구역에서 보스 곡 → 결과 화면 → 아지트 → (챕터 2 시작) 보너스 곡
  const plays = await page.evaluate(() => window.__plays.filter((p, i, a) => p !== a[i - 1] && !p.startsWith('wav')));
  console.log('music:', plays.join(' → '));
  for (const [name, why] of [[/^(city|plains|desert|snow|stage1)\.mp3$/, 'region theme'], [/^boss_(demolition|cyborg)\.mp3$/, 'boss theme'], [/^clear\.mp3$/, 'victory'], [/^hideout\.mp3$/, 'hideout theme'], [/^bonus\.mp3$/, 'bonus theme']])
    if (!plays.some(p => name.test(p))) errs.push('no ' + why + ' music');
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  await browser.close();
})();
