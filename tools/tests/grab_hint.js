// 번쩍 들기 → 내동댕이(J)·던지기(L) / 예고 / L 라벨  (checks 줄로 판정)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const SP = path.join(__dirname, 'out'); require('fs').mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + '\n' + e.stack));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  const ev = (f, a) => page.evaluate(f, a);
  const gw = async sec => { const t0 = await ev(() => window.__game.time); for (let i = 0; i < 300; i++) { await page.waitForTimeout(30); if ((await ev(() => window.__game.time)) - t0 >= sec) break; } };   // 게임 시간 기준 대기
  const key = async k => { await page.keyboard.down(k); await page.waitForTimeout(40); await page.keyboard.up(k); };
  const reset = () => ev(() => { const g = window.__game, p = g.player; for (const e of g.enemies) { e.remove = true; e.dead = true; } g.zoneIdx = g.stage.zones.length; g.lock = null;
    g.items.length = 0; g.props.length = 0; g.gibs.list.length = 0; p.maxHp = p.hp = 9999; p.x = 10; p.z = 0.5; p.y = 0; p.facing = 1; p.weapon = null; p.carry = null; p.setState('idle'); p.attack = null; g.camX = 12;
    g.stage.hmap.clear(); g.bot.koT = 999; g.bot.setState('ko'); g.bot.x = -5; });
  await reset();
  const fails = [];
  // 1) 번쩍 들기 → 머리 위에 가로로 누움 → 들고 걷기 → J 내동댕이 (옆의 적도 충격파로 넘어짐)
  await ev(() => { const g = window.__game; const e = g.spawnEnemy('grunt', 1); e.x = 10.6; e.z = 0.5; e.cool = 99; e.think = 99; window.__e = e; window.__h0 = e.hp; });
  await page.waitForTimeout(100);
  console.log('hint:', await ev(() => document.getElementById('lhint')?.textContent));
  await key('KeyL'); await gw(.4);
  const lift = await ev(() => { const p = window.__game.player, e = window.__e; return { ps: p.state, held: !!e.grabbedBy, ey: +(e.y - p.y).toFixed(2), fall: +e.fall.toFixed(2), dx: +(e.x - p.x).toFixed(2) }; });
  console.log('1 lifted:', JSON.stringify(lift));
  if (lift.ps !== 'grab' || !lift.held || lift.ey < 1.1 || lift.fall < 1.4) fails.push('not lifted overhead');
  await page.screenshot({ path: SP + '/75_grab.png' });
  await page.keyboard.down('KeyD'); await gw(.4); await page.keyboard.up('KeyD');
  const walked = await ev(() => +(window.__game.player.x - 10).toFixed(2));
  console.log('  walked while holding', walked, 'm');
  if (walked < 0.3) fails.push('cannot walk while holding');
  await ev(() => { const g = window.__game, p = g.player; const o = g.spawnEnemy('grunt', 1); o.x = p.x + 1.3; o.z = p.z; o.cool = 99; o.think = 99; window.__o = o; });
  await key('KeyJ'); await gw(.3);
  await page.screenshot({ path: SP + '/76_slam.png' });
  const slam = await ev(() => ({ hp: `${window.__h0} → ${Math.round(window.__e.hp)}`, es: window.__e.state, dead: window.__e.dead, os: window.__o.state, held: !!window.__e.grabbedBy }));
  console.log('  slam:', JSON.stringify(slam));
  if (slam.held || (!slam.dead && slam.es !== 'down')) fails.push('slam did not floor the enemy');
  if (slam.os !== 'down') fails.push('slam shockwave missed nearby enemy');
  // 1b) 든 채로 점프 → 공중에서 J = 점프 내동댕이 (일반 내동댕이보다 큰 피해)
  await reset();
  await ev(() => { const g = window.__game; const e = g.spawnEnemy('grunt', 1); e.x = 10.6; e.z = 0.5; e.cool = 99; e.think = 99; e.hp = e.maxHp = 200; window.__e = e; });
  await page.waitForTimeout(80);
  await key('KeyL'); await gw(.35); await key('KeyK'); await gw(.14);
  const air = await ev(() => ({ py: +window.__game.player.y.toFixed(2), held: !!window.__e.grabbedBy, ps: window.__game.player.state }));
  await key('KeyJ'); await gw(.5);
  const js = await ev(() => ({ dmg: Math.round(200 - window.__e.hp), es: window.__e.state, ps: window.__game.player.state, py: +window.__game.player.y.toFixed(2) }));
  console.log('1b jump while holding:', JSON.stringify(air), '→ jump slam', JSON.stringify(js));
  if (!(air.py > 0.4 && air.held)) fails.push('cannot jump while holding');
  if (js.dmg < 28) fails.push('jump slam not stronger (dmg ' + js.dmg + ')');
  // 2) 잡아서 던지기 → 다른 적과 충돌
  await reset();
  await ev(() => { const g = window.__game; const e = g.spawnEnemy('grunt', 1); e.x = 10.6; e.z = 0.5; e.cool = 99; e.think = 99; window.__e = e;
    const o = g.spawnEnemy('thrower', 1); o.x = 13.5; o.z = 0.5; o.cool = 99; o.think = 99; window.__o = o; window.__oh = o.hp; });
  await page.waitForTimeout(80);
  await key('KeyL'); await gw(.35); await key('KeyL'); await gw(.25);
  await page.screenshot({ path: SP + '/77_throw.png' });
  await gw(.6);
  const thr = await ev(() => ({ st: window.__e.state, x: +window.__e.x.toFixed(1), other: window.__o.hp < window.__oh }));
  console.log('2 throw:', JSON.stringify(thr));
  if (thr.x < 11.8) fails.push('throw did not fly forward');
  if (!thr.other) fails.push('thrown body did not hit the other enemy');
  // 3) 뒤로 던지기
  await reset();
  await ev(() => { const g = window.__game; const e = g.spawnEnemy('grunt', 1); e.x = 10.6; e.z = 0.5; e.cool = 99; e.think = 99; window.__e = e; });
  await page.waitForTimeout(80);
  await key('KeyL'); await gw(.35);
  await page.keyboard.down('KeyA'); await gw(.12); await key('KeyL'); await page.keyboard.up('KeyA'); await gw(.7);
  const bx = await ev(() => +(window.__e.x - window.__game.player.x).toFixed(1));
  console.log('3 turn and throw back: enemy dx', bx);
  if (bx > -1) fails.push('turn-and-throw did not go backwards');
  // 4) 덩치는 금방 뿌리침
  await reset();
  await ev(() => { const g = window.__game; const e = g.spawnEnemy('brute', 1); e.x = 10.7; e.z = 0.5; e.cool = 99; e.think = 99; window.__e = e; });
  await page.waitForTimeout(80); await key('KeyL'); for (let i = 0; i < 8; i++) { await gw(.22); console.log('   brute', await ev(() => { const p = window.__game.player, e = window.__e; return JSON.stringify({ ps: p.state, pg: !!p.grabbing, eg: !!e.grabbedBy, es: e.state, gt: (p.grabT || 0).toFixed(2), esc: e.grabEscape }); })); }
  const br = await ev(() => !!window.__e.grabbedBy);
  console.log('4 brute after 1.3s grabbed', br, 'player', await ev(() => window.__game.player.state));
  if (br) fails.push('brute did not break free');
  // 5) 방패병 정면은 막힘, 보스 불가
  await reset();
  await ev(() => { const g = window.__game; const e = g.spawnEnemy('shield', 1); e.x = 10.6; e.z = 0.5; e.facing = -1; e.cool = 99; e.think = 99; window.__e = e; });
  await page.waitForTimeout(80);
  console.log('5 shield hint:', await ev(() => document.getElementById('lhint')?.textContent)); await key('KeyL'); await page.waitForTimeout(100);
  console.log('  grabbed?', await ev(() => !!window.__e.grabbedBy));
  // 6) 우선순위: 무기와 적이 같이 있으면 무기
  await reset();
  await ev(() => { const g = window.__game; const e = g.spawnEnemy('grunt', 1); e.x = 10.6; e.z = 0.5; e.cool = 99; e.think = 99; g.dropWeapon ? null : null; const it = new (g.items.constructor)(); });
  await ev(() => { const g = window.__game, p = g.player; p.weapon = { type: 'bat', dur: 5 }; g.dropWeapon(p); });
  await page.waitForTimeout(700);
  console.log('6 priority hint:', await ev(() => document.getElementById('lhint')?.textContent));
  // 7) 예고 '!'
  await reset();
  await ev(() => { const g = window.__game; const e = g.spawnEnemy('brute', 1); e.x = 11.2; e.z = 0.5; e.doAttack('eSlam'); });
  await page.waitForTimeout(250);
  console.log('7 warn marks', await ev(() => [...document.querySelectorAll('.ftext.warn')].length));
  await page.screenshot({ path: SP + '/78_warn.png' });
  if (errs.length) fails.push('errors');
  console.log('errors', errs.length ? errs : 'none');
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(', ') : 'all ok');
  await browser.close();
})();
