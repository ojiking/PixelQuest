// 도살자 회전 베기 예고 고리·칼끝 궤적 스크린샷 (시체 방, 시험 플레이 G 배치) — 2026-12-02 '회전 공격 판정을 모르겠다' 확인용
// 스크린샷 out/bspin_tele.png(예고: 바닥 고리) · bspin_active.png(도는 중: 불꽃빛 고리 + 칼끝 궤적). 'hq' 인자 = 고품질(__forceHQ, 느림) → bspin_hq_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const HQ = process.argv.includes('hq'), PRE = HQ ? 'bspin_hq_' : 'bspin_';
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(900000);
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => window.__game.labTrial(15)); await page.waitForTimeout(1000);
  // 피날레로 건너뜀: 착지 상태로 만들고 방 한가운데에서 보스 구역
  await ev(async () => { const g = window.__game, p = g.player, fin = g.stage.factory.finale, z = g.stage.zones[g.stage.zones.length - 1];
    g.zoneIdx = g.stage.zones.length - 1; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    fin.st.phase = 'landed'; fin.st.y = fin.floorY; g.stage.landFinale();
    p.x = z.trigger + .4; p.z = 0; p.y = fin.floorY; p.groundY = p.y; g.bot.x = p.x - 1.5; g.bot.y = p.y; g.bot.groundY = p.y; g.camX = p.x; g.camY = p.y;
    const t0 = g.time; let b; while (g.time - t0 < 20) { await new Promise(r => setTimeout(r, 50)); p.hp = p.maxHp; b = g.enemies.find(e => e.isBoss && !e.dead); if (b && Math.abs(b.x - g.lock.cx) < 4) break; }
    for (const e of g.enemies) if (!e.isBoss) { e.dead = true; e.remove = true; }
    b.x = g.lock.cx + 1.5; b.z = 0; b.cool = 99; b.btInit = true; b.btSummonT = 999; p.x = b.x - 4.2; p.z = .8; window.__b = b;
    const t1 = g.time; while (g.time - t1 < 1.2) await new Promise(r => setTimeout(r, 50));
    b.doAttack('btSpin'); window.__freeze = () => { g.__u ??= g.update; g.update = () => true; }; window.__thaw = () => { if (g.__u) g.update = g.__u; }; });
  const waitT = t => ev(async t => { const g = window.__game, b = window.__b; while (b.attack && b.attack.t < t) { await new Promise(r => setTimeout(r, 15)); g.player.hp = g.player.maxHp; } }, t);
  await waitT(.6); await ev(() => window.__freeze()); await page.screenshot({ path: `${SP}/${PRE}tele.png` }); await ev(() => window.__thaw());
  await waitT(1.45); await ev(() => window.__freeze()); await page.screenshot({ path: `${SP}/${PRE}active.png` }); await ev(() => window.__thaw());
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
