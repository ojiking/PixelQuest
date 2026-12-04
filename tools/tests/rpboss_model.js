// [rpboss] 뮤턴트 두목 모델 고품질 확인: 1차전(맨몸 두목 + 뒤쪽 빈 로봇, 거구 brute·주인공과 크기 비교) · 2차전 외골격(조종석 두목) · 회전포 겨눔 · 부위가 떨어진 외골격
// 고품질 렌더(__forceHQ)라 느림 — 짧게. 결과: out/rpboss_model_*.jpg (LQ=1 이면 가벼운 화면)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node rpboss_model.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const HQ = !process.env.LQ;
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  page.setDefaultTimeout(300000);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ms = await ev(async () => { const M = await import('./js/models.js'), g = window.__game, o = {}; for (const k of ['rp_boss', 'rp_boss_exo', 'rp_boss_exo_empty']) { const t0 = performance.now(); const m = M.getModel(g.r, k); o[k] = [Math.round(performance.now() - t0) + 'ms', m.height.toFixed(2) + 'm']; } return o; });
  console.log('모델 만들기:', JSON.stringify(ms));
  const setup = (o) => ev(async (o) => { const g = window.__game, p = g.player, M = await import('./js/boss_mutant.js');
    g.lab.count = 0; g.lab.attack = false;
    for (const e of g.enemies) { e.dead = true; e.remove = true; } if (g.stage.rpb) g.stage.rpb.dummies.length = 0;
    p.x = 8; p.z = .8; p.facing = 1; p.hp = p.maxHp; g.bot.x = 6.5; g.bot.z = 2;
    const e = M.spawnRpBoss(g, 12.5, .2, { exo: o.exo }); e.facing = -1; e.cool = 999; e.rpSummonT = 999;
    if (o.brute) { const b = g.spawnEnemy('brute', 1); b.x = 15.5; b.z = 1.2; b.facing = -1; b.cool = 999; }
    g.camX = 11; window.__e = e;
    if (o.atk) { M.rpbossStart(e, o.atk); e.cool = 999; }
    if (o.break) { const { applyHit } = await import('./js/combat.js'); applyHit(g, e, { attacker: p, dmg: e.hp - e.maxHp * .3, knock: 0, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); }
    return { ex: e.x }; }, o);
  const shot = async (name, o, wait) => { await setup(o); await page.waitForTimeout(wait ?? (HQ ? 1800 : 600)); await page.screenshot({ path: `${SP}/rpboss_model_${name}.jpg`, quality: 85 }); console.log('shot', name); };
  await shot('bare', { brute: true });
  await shot('exo', { exo: true });
  await shot('gun', { exo: true, atk: 'rpxGun' }, HQ ? 1200 : 900);
  await shot('broken', { exo: true, break: true }, HQ ? 2600 : 1600);
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
