// [ch2ease][carblast] 1회차 챕터 2 완화·차 폭발 피해 확인
// ① 챕터 2 졸개 = 챕터 강화 없음(체력 배율 1), 보스 사이보그 = 체력 ×0.75·공격력 ×0.85
// ② 차 폭발 한가운데 주인공 피해 ≈ 42 × .55 × .5 ≈ 12 (예전 ≈ 23), 적은 그대로 42
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node ch2_ease.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage(); const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.mouse.click(400, 300); await page.click('[data-act="devch2"]');
  await page.waitForFunction(() => window.__game?.bonus && !window.__game.bonus.done, null, { timeout: 30000 });
  await page.evaluate(() => window.__game.bonus.skip()); await page.waitForTimeout(3000);
  const r = await page.evaluate(async () => {
    const g = window.__game, C = await import('./js/config.js');
    const gr = g.spawnEnemy('grunt', 1), cy = g.spawnEnemy('cyborg', 1);
    const out = { ch: g.run.chapter, stage: g.run.stage, heat: g.heat, grunt: +(gr.maxHp / C.ENEMIES.grunt.hp).toFixed(3), cyborg: +(cy.maxHp / C.ENEMIES.cyborg.hp).toFixed(3), cyPow: +cy.power.toFixed(3), grPow: +gr.power.toFixed(3) };
    for (const e of [gr, cy]) { e.dead = true; e.remove = true; }
    // 차 폭발: 주인공을 폭발 한가운데에
    const p = g.player; p.hp = p.maxHp; p.invuln = 0; p.setState('idle');
    const car = { x: p.x - 2.5, z: p.z - 1, len: 5, dep: 2, model: 'car', hp: 70, fuse: -1, wreck: false };
    const hp0 = p.hp; g.explode(p.x, p.z, C.TRAPS.car.radius, C.TRAPS.car.dmg, null, null, null, C.TRAPS.car.heroMul);
    out.carHero = +(hp0 - p.hp).toFixed(1);
    p.hp = p.maxHp; p.invuln = 0; p.setState('idle'); const h1 = p.hp; g.explode(p.x, p.z, C.TRAPS.barrel.radius, C.TRAPS.barrel.dmg, null);
    out.barrelHero = +(h1 - p.hp).toFixed(1);
    out.carCall = /TRAPS\.car\.heroMul/.test(g.explodeCar.toString());
    return out;
  });
  console.log(JSON.stringify(r));
  const k = 1 + .15 * r.stage;   // 스테이지 배율
  if (Math.abs(r.grunt - k) > .01) fails.push('① 졸개 체력 배율 ' + r.grunt);
  if (Math.abs(r.cyborg - k * .75) > .01) fails.push('① 사이보그 체력 배율 ' + r.cyborg);
  if (!(r.cyPow < r.grPow * .9)) fails.push('① 사이보그 공격력 배율');
  if (!(r.carHero > 8 && r.carHero < 14)) fails.push('② 차 폭발 주인공 피해 ' + r.carHero);
  if (!r.carCall) fails.push('② explodeCar가 heroMul을 안 씀');
  console.log('FAILS:', fails.length ? fails : 'none'); console.log('ERRORS:', errs.length ? errs : 'none');
  await browser.close();
})();
