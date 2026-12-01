// 육포 공장 시험 플레이(무기방 G 키): 구역 3개(1층 → 2층 → 보스 도살자)를 차례로 지나 '시험 클리어' 후 층 시험장으로 돌아가는지
// 적은 테스트가 대신 처치(느린 테스트 브라우저). 주인공이 쓰러지면 처음부터 다시 시작하는지도 확인. 스크린샷 out/trial_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyG'); await page.waitForTimeout(1200);
  const ev = (f, a) => page.evaluate(f, a);
  const st0 = await ev(() => { const g = window.__game; return { trial: g.lab.trial, zones: g.stage.zones.length, factory: !!g.stage.factory, bot: !g.bot.hidden }; });
  console.log('시작:', JSON.stringify(st0));
  if (!st0.trial || st0.zones !== 3 || !st0.factory) fails.push('G 키로 시험 플레이가 시작되지 않음');
  const seen = new Set(); let shot = 0;
  for (let zi = 0; zi < 3; zi++) {
    const r = await ev(async zi => { const g = window.__game, p = g.player, z = g.stage.zones[zi];
      p.x = z.trigger + .5; p.z = -2.5; p.y = g.floorAt(p.x, -2.5); p.vx = 0; const t0 = g.time; const types = new Set();
      while (g.time - t0 < 90) { await new Promise(r => setTimeout(r, 80)); p.hp = p.maxHp;
        for (const e of g.enemies) if (!e.dead) { types.add(e.type); if (!e.isBoss || g.time - t0 > 1.5) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); } }
        if (g.zoneIdx > zi && !g.lock) break; }
      return { done: g.zoneIdx > zi, types: [...types] }; }, zi);
    r.types.forEach(t => seen.add(t));
    console.log(`구역 ${zi + 1}:`, JSON.stringify(r));
    if (!r.done) fails.push(`구역 ${zi + 1}이 끝나지 않음`);
    await page.screenshot({ path: `${SP}/trial_z${zi + 1}.png` });
  }
  for (const t of ['cannibal', 'humanpig', 'handler', 'skinner', 'butcher']) if (!seen.has(t)) fails.push(t + ' 가 안 나옴');
  const end = await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < 6 && g.lab.trial) await new Promise(r => setTimeout(r, 100)); return { trial: g.lab.trial, floors: g.lab.floors, zones: g.stage.zones.length }; });
  console.log('끝:', JSON.stringify(end));
  if (end.trial || !end.floors || end.zones) fails.push('시험 클리어 뒤 층 시험장으로 돌아가지 않음');
  // 쓰러지면 다시 시작
  await page.keyboard.press('KeyG'); await page.waitForTimeout(800);
  const dead = await ev(async () => { const g = window.__game, p = g.player; p.x = 20; p.hp = 1; g.kill(p, { dir: 1, knock: 3, attacker: null }); const t0 = performance.now(); while (performance.now() - t0 < 4000) await new Promise(r => setTimeout(r, 100)); return { trial: g.lab.trial, hp: p.hp, x: +p.x.toFixed(1), zone: g.zoneIdx, mode: document.getElementById('screen').className }; });
  console.log('쓰러짐 뒤:', JSON.stringify(dead));
  if (!dead.trial || dead.hp !== 100 && dead.hp < 50 || dead.zone !== 0) fails.push('쓰러진 뒤 처음부터 다시 시작하지 않음');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
