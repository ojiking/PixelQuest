// 주인공 기합 확인: 본 게임·무기방 기본 Barrett, 공격하면 '얍!'(short)·마무리 '하앗!'(big), , 키로 목소리 순환
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage();
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = f => page.evaluate(f);
  if ((await ev(async () => (await import('./js/sfx.js')).kiaiVoice())) !== 'barrett') fails.push('본 게임 기본 목소리가 Barrett가 아님');
  await page.mouse.click(400, 300); await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2500);
  const label = () => ev(() => document.querySelector('[data-lab="kiai"]')?.textContent);
  console.log('무기방 시작:', await label()); if (!/Barrett/.test(await label())) fails.push('무기방이 Barrett로 시작하지 않음');
  await ev(() => { const g = window.__game; g.lab.count = 0; for (const e of g.enemies) { e.remove = true; e.dead = true; } window.__k = []; const k0 = g.kiai; g.kiai = (kind, v) => { const ok = k0(kind, v); window.__k.push(kind + ':' + ok); return ok; }; });
  for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(250); }
  await page.waitForTimeout(600);
  const k1 = await ev(() => window.__k.slice());
  console.log('콤보 3번:', k1.join(' '));
  if (!k1.includes('short:true')) fails.push('공격할 때 짧은 기합이 안 남');
  if (!k1.includes('big:true')) fails.push('마무리 공격에 큰 기합이 안 남');
  const more = await ev(async () => {   // 대쉬 공격 'Gold Rush!!!' · 맞을 때 '윽' · 광폭 포효
    const g = window.__game, p = g.player, { applyHit } = await import('./js/combat.js'), { KIAI } = await import('./js/config.js'); window.__k.length = 0;
    p.attack = null; p.setState('idle'); p.startAttack('dashAtk'); await new Promise(r => setTimeout(r, 500));
    KIAI.hurtChance = 1; p.attack = null; p.setState('idle'); p.invuln = 0; p.hp = 100; const e = g.spawnEnemy('grunt', 1); e.x = p.x + 1; e.z = p.z; e.cool = 99;
    applyHit(g, p, { attacker: e, dmg: 3, knock: 1, dir: -1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); await new Promise(r => setTimeout(r, 500));
    p.rageCd = 0; p.enterBerserk(); await new Promise(r => setTimeout(r, 300));
    return window.__k.slice(); });
  console.log('대쉬·맞음·광폭:', more.join(' '));
  for (const k of ['dash', 'hurt', 'rage']) if (!more.includes(k + ':true')) fails.push(k + ' 목소리가 안 남');
  await page.keyboard.press('Comma'); await page.waitForTimeout(150);
  const l2 = await label(); console.log(', 키 →', l2);
  if (!/Grady/.test(l2)) fails.push(', 키로 목소리가 안 바뀜 (Barrett → Grady)');
  await ev(() => localStorage.removeItem('pq_kiai2'));
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
