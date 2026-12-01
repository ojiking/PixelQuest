// 철거반장 폭탄 드럼통 던지기 (2026-12-01 사용자: '큰 덩치 보스가 코딱지만한 벽돌을 던지는 건 안 어울린다')
// ① 드럼통을 머리 위로 들었다가 던짐 → 닿으면 폭발, 주인공 피해 ② 드는 동안 맞아서 끊기면 드럼통을 떨어뜨림(주워 되던질 수 있는 드럼통이 생김)
// ③ 철거반장 공격 목록에 벽돌(eThrow)이 없음. 스크린샷 out/boss_hurl.png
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
  const ev = (f, a) => page.evaluate(f, a);
  const cfg = await ev(async () => (await import('./js/config.js')).ENEMIES.boss.attacks);
  console.log('철거반장 공격:', cfg.join(', '));
  if (cfg.includes('eThrow') || !cfg.includes('eHurl')) fails.push('철거반장 공격 목록이 바뀌지 않음');
  const prep = () => ev(() => { const g = window.__game, p = g.player; g.lab.count = 0; g.lab.attack = true; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    p.x = 8; p.z = 0; p.hp = p.maxHp = 1000; const e = g.spawnEnemy('boss', 1); e.x = 13.5; e.z = 0; e.facing = -1; e.cool = 99; window.__b = e; });
  // ① 던지기
  await prep();
  const thr = await ev(async () => { const g = window.__game, p = g.player, e = window.__b; let held = false, flew = false, boomed = false, dmg = 0, land = null; const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === p) dmg += d; return od(v, d, h, b); };
    const ex = g.explode.bind(g); g.explode = (...a) => { boomed = true; land = +a[0].toFixed(1); return ex(...a); };
    e.doAttack('eHurl'); const t0 = g.time;
    while (g.time - t0 < 3) { p.hp = Math.max(p.hp, 1); if (e.carry?.kind === 'barrel') held = true; if (g.projectiles.some(q => q.kind === 'barrel')) flew = true; if (held && !window.__shot && e.attack?.t > .6) { window.__shot = 1; } await new Promise(r => setTimeout(r, 30)); }
    g.explode = ex; g.onDamage = od; return { held, flew, boomed, dmg: Math.round(dmg), land, hero: p.x }; });
  console.log('던지기:', JSON.stringify(thr));
  if (!thr.held || !thr.flew || !thr.boomed) fails.push('드럼통을 들고 던져 터뜨리지 않음');
  if (!(thr.dmg > 0 && thr.dmg <= 25)) fails.push('주인공 피해가 0이거나 너무 큼: ' + thr.dmg);
  // 들고 있는 모습 스크린샷
  await prep();
  await ev(async () => { const g = window.__game, e = window.__b; e.doAttack('eHurl'); const t0 = g.time; while (g.time - t0 < .6) await new Promise(r => setTimeout(r, 30)); g.paused = true; });
  await page.screenshot({ path: `${SP}/boss_hurl.png` });
  await ev(() => { window.__game.paused = false; });
  // ② 끊기면 떨어뜨림
  await prep();
  const drop = await ev(async () => { const g = window.__game, e = window.__b; const n0 = g.props.filter(q => q.kind === 'barrel').length; e.doAttack('eHurl'); const t0 = g.time; while (g.time - t0 < .3) await new Promise(r => setTimeout(r, 30));
    const { applyHit } = await import('./js/combat.js'); applyHit(g, e, { attacker: g.player, dmg: 30, knock: 6, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0, knockdown: true });
    await new Promise(r => setTimeout(r, 200)); return { carry: e.carry?.kind ?? null, barrels: g.props.filter(q => q.kind === 'barrel').length - n0, proj: g.projectiles.filter(q => q.kind === 'barrel').length }; });
  console.log('끊기면:', JSON.stringify(drop));
  if (drop.carry || drop.barrels !== 1 || drop.proj) fails.push('맞아서 끊겼는데 드럼통을 떨어뜨리지 않음');
  // ④ 졸개 휘말림 + 보충: 폭탄 드럼통 폭발·보스 내려찍기에 깡패가 죽으면 같은 종류가 대기열에 추가됨 (보스 자신은 안 다침)
  await prep();
  const ff = await ev(async () => { const g = window.__game, b = window.__b; for (let i = g.props.length - 1; i >= 0; i--) if (g.props[i].kind === 'barrel') g.props.splice(i, 1); const bhp = b.hp;
    g.lock = { cx: g.camX, zone: { waves: [[]] }, wave: 0, queue: [], spawnT: 0, nextT: 99, fake: true };
    const mk = (x) => { const e = g.spawnEnemy('grunt', 1); e.x = x; e.z = 0; e.hp = 5; e.cool = 99; return e; };
    const a = mk(b.x - 0.5); g.explode(b.x - 0.5, 0, 2.2, 18, null, null, b);
    const q1 = g.lock.queue.length;
    const c = mk(b.x - 1.4); b.facing = -1; b.doAttack('eSlam'); const t0 = g.time; while (!c.dead && g.time - t0 < 3) await new Promise(r => setTimeout(r, 30));
    const out = { blastKilled: a.dead, slamKilled: c.dead, queue: g.lock.queue.slice(), bossHurt: bhp - b.hp, afterBlast: q1 };
    g.lock = null; return out; });
  console.log('휘말림·보충:', JSON.stringify(ff));
  if (!ff.blastKilled || ff.afterBlast !== 1) fails.push('폭탄 드럼통 폭발에 졸개가 휘말려 보충되지 않음');
  if (!ff.slamKilled || ff.queue.length !== 2) fails.push('보스 내려찍기에 졸개가 휘말려 보충되지 않음');
  if (ff.bossHurt > 0) fails.push('보스가 자기 폭발에 다침');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
