// 육포 공장 피날레 확인 (시험 플레이 G 키 배치의 마지막 파트): 바닥 붕괴 → 덜컹이며 단계 낙하 → 시체 구덩이 착지 → 보스
// 스크린샷 out/finale_{crack,jolt1,fall,landed,boss}.png ('hq' 인자 = 고품질 __forceHQ, 느림 — 몇 분)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const HQ = process.argv.includes('hq');
const SEED = +(process.argv.find(a => a.startsWith('seed=')) ?? 'seed=15').slice(5);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(300000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(seed => window.__game.labTrial(seed), SEED); await page.waitForTimeout(1000);
  // 앞 구역은 건너뜀 → 피날레 바닥 판 위로
  const info = await ev(async () => { const g = window.__game, p = g.player, fin = g.stage.factory.finale;
    g.zoneIdx = g.stage.zones.length - 1; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    p.x = fin.a + 1.5; p.z = .5; p.y = fin.yUp; p.groundY = p.y; g.bot.x = fin.a + .8; g.bot.y = fin.yUp; g.bot.groundY = fin.yUp; g.camX = p.x; g.camY = p.y;
    const t0 = g.time; while (g.time - t0 < .4) await new Promise(r => setTimeout(r, 50));
    p.x = fin.trigger + .4; return { a: fin.a, slab: fin.slab, floorY: fin.floorY, seq: g.stage.factory.seq.join(',') }; });
  console.log('피날레:', JSON.stringify(info));
  const waitPhase = (ph, n = 1, tmax = 40) => ev(async ([ph, n, tmax]) => { const g = window.__game, S = g.stage.factory.finale.st, t0 = g.time; let k = 0, prev = S.phase;
    while (g.time - t0 < tmax) { await new Promise(r => setTimeout(r, 30)); g.player.hp = Math.max(g.player.hp, 60); if (S.phase !== prev) { prev = S.phase; if (S.phase === ph) k++; } if (S.phase === ph && (k >= n || n === 0)) return true; } return false; }, [ph, n, tmax]);
  if (await waitPhase('crack', 0)) { await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < .6) await new Promise(r => setTimeout(r, 30)); }); await page.screenshot({ path: `${SP}/finale_crack.png` }); }
  else fails.push('바닥에 금이 가지 않음');
  if (await waitPhase('hang', 1)) await page.screenshot({ path: `${SP}/finale_jolt1.png` }); else fails.push('첫 걸림이 없음');
  if (await waitPhase('fall', 1)) { await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < .35) await new Promise(r => setTimeout(r, 30)); }); await page.screenshot({ path: `${SP}/finale_fall.png` }); }
  if (await waitPhase('hang', 1)) await page.screenshot({ path: `${SP}/finale_jolt2.png` });
  const land = await ev(async () => { const g = window.__game, S = g.stage.factory.finale.st, p = g.player, t0 = g.time;
    while (!S.landed && g.time - t0 < 40) { await new Promise(r => setTimeout(r, 40)); p.hp = Math.max(p.hp, 60); }
    const t1 = g.time; while (g.time - t1 < .5) await new Promise(r => setTimeout(r, 40));
    return { landed: S.landed, y: +p.y.toFixed(2), alive: p.alive, camY: +g.camY.toFixed(1), lock: !!g.lock, riders: g.enemies.filter(e => !e.dead).map(e => e.type) }; });
  console.log('착지:', JSON.stringify(land));
  if (!land.landed || !land.alive || Math.abs(land.y - info.floorY) > .3) fails.push('시체 구덩이에 살아서 착지하지 못함');
  await page.screenshot({ path: `${SP}/finale_landed.png` });
  // 보스가 나올 때까지 졸개 정리
  const boss = await ev(async () => { const g = window.__game, p = g.player, t0 = g.time; let b = null;
    while (g.time - t0 < 60) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp; b = g.enemies.find(e => e.isBoss && !e.dead); if (b) break; for (const e of g.enemies) if (!e.dead && !e.isBoss) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); } }
    if (b) { b.cool = 99; b.x = p.x + 3; b.z = p.z; } const t1 = g.time; while (g.time - t1 < 1.2) await new Promise(r => setTimeout(r, 60));
    return { boss: b?.type, y: b && +b.y.toFixed(1), dead: !!b?.dead }; });
  console.log('보스:', JSON.stringify(boss));
  if (boss.boss !== 'butcher') fails.push('시체 구덩이에서 보스가 안 나옴');
  else if (Math.abs(boss.y - info.floorY) > .5 || boss.dead) fails.push('보스가 구덩이 바닥에 서 있지 않음 (떨어져 죽음?)');
  await page.screenshot({ path: `${SP}/finale_boss.png` });
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
