// 강철 가면 도살자(butcher) 모델 확인: 철거 덩치·철거반장·사이보그 옆에 세운 크기 비교 + 정면 가까이 + 무기방에서 공격 중 (마체테 휘두르기)
// 고품질 렌더(__forceHQ)라 느림. 결과: out/butcher_lineup.png, butcher_front.png, butcher_close.png, butcher_atk_*.png
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node butcher_model.js   (LQ=1 이면 가벼운 화면)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const HQ = !process.env.LQ;
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  const ev = (f, a) => page.evaluate(f, a); page.setDefaultTimeout(180000);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui,#banner,#hud,#texts,#labtags,#screen{display:none!important}' });
  const ms = await ev(async () => { const M = await import('/js/models.js'); const t0 = performance.now(); const m = M.getModel(window.__game.r, 'butcher'); return [Math.round(performance.now() - t0), m.height.toFixed(2)]; });
  console.log('butcher model build ms / height(m, scale 1):', ms);
  // 줄 세우기: 대기 자세로 고정
  const setup = (o) => ev(async (o) => {
    const g = window.__game, C = await import('/js/config.js');
    g.lab.count = 0;
    for (const it of g.items) if (Math.abs(it.x - 36) < 20) it.remove = true;
    for (const a of g.actors) if (a.team === 'enemy') a.remove = true;
    const Enemy = window.__EnemyCls ??= g.spawnEnemy('grunt', 1).constructor;
    g.actors = g.actors.filter(a => a.team === 'hero');
    const list = []; let x = 30;
    for (const k of o.keys) {
      const a = new Enemy(g, k, x, 0.6); g.actors.push(a);
      const w = o.gap * Math.max(1, a.scale * .85) * (k === 'butcher' ? 1.5 : 1);
      x += w / 2; a.x = x; a.z = 0.6; a.y = 0; x += w / 2;
      if (k !== 'cyborg') a.weapon = null;
      a.facing = o.facing ?? 1; a.hp = 9999;
      const tw = o.twist ?? 0;
      a.update = function (dt) { this.state = 'idle'; this.attack = null; this.vx = this.vz = this.vy = 0; this.invuln = 0; this.flash = 0; this.pose(dt); this.twist = tw; };
      list.push(a);
    }
    for (const a of g.actors) if (!list.includes(a)) { a.x = -80; a.update = function () {}; }
    g.enemies = g.actors.filter(a => a.team === 'enemy');
    C.CAMERA.zoom = o.zoom ?? 1;
    window.__cam0 ??= { eye: [...C.CAMERA.eye], look: [...C.CAMERA.look] };
    C.CAMERA.eye = o.eye ?? [...window.__cam0.eye]; C.CAMERA.look = o.look ?? [...window.__cam0.look];
    window.__camHold = (o.camX ?? (30 + x) / 2);
    if (!g.__origUpdate) g.__origUpdate = g.update;
    const ou = g.__origUpdate.bind(g);
    g.update = function (dt) { ou(dt); this.camX = window.__camHold; };
    return list.map(a => a.modelKey + '@' + a.x.toFixed(1) + ' s' + a.scale);
  }, o);
  const shot = async (name, o) => { const info = await setup(o); await page.waitForTimeout(HQ ? 2500 : 700); await page.screenshot({ path: `${SP}/${name}.png`, timeout: 180000 }); console.log(name, info.join(' ')); };
  await shot('butcher_lineup', { keys: ['brute', 'boss', 'cyborg', 'butcher'], gap: 2.0, zoom: .8, eye: [3.2, 15.5], look: [1.15, -0.6] });
  await shot('butcher_front', { keys: ['butcher'], gap: 2, zoom: 1.0, twist: -1.15, eye: [3.2, 15.5], look: [1.15, -0.6] });
  await shot('butcher_close', { keys: ['butcher'], gap: 2, zoom: 1.15, eye: [3.2, 15.5], look: [1.15, -0.6] });
  // 공격 중: 보스 AI 그대로 두고 주인공 앞에서 내려찍기·돌진 (팔과 함께 칼이 움직이는지)
  await ev(async () => {
    const g = window.__game, C = await import('/js/config.js');
    if (g.__origUpdate) g.update = g.__origUpdate;
    for (const a of g.actors) if (a.team === 'enemy') a.remove = true;
    C.CAMERA.zoom = .95; C.CAMERA.eye = [...window.__cam0.eye]; C.CAMERA.look = [...window.__cam0.look];
    for (const a of g.actors) delete a.update;   // 줄 세우기에서 멈춰 둔 주인공·펄리수를 원래대로
    const p = g.player; p.hp = p.maxHp = 99999; p.x = 34; p.z = 0.6; p.facing = 1; g.bot.x = 31;
    g.lab.attack = true;   // 무기방 '적 공격' 켬 (꺼져 있으면 준비 동작에서 끊김)
    const e = g.spawnEnemy('butcher', 1); e.x = p.x + 3.2; e.z = p.z; window.__bt = e;
  });
  await page.waitForTimeout(600);
  // 느린 고품질 화면은 게임 시간이 천천히 흐르므로 실제 시간 대신 공격 진행 시간(attack.t)을 기다렸다 찍음
  for (const [i, key, at] of [[1, 'eSlam', .3], [2, 'eSlam', .7], [3, 'eCharge', .9]]) {
    console.log('attack', i, await ev((k) => { const e = window.__bt, p = window.__game.player; e.hp = 9999; e.x = p.x + 3.0; e.z = p.z; e.cool = 99; e.face?.(p); e.doAttack(k); return e.state + ' ' + e.attack?.key; }, key));
    for (let n = 0; n < 200; n++) { const tt = await ev(() => { const e = window.__bt; e.cool = 99; return e.attack ? e.attack.t : 99; }); if (tt >= at) break; await page.waitForTimeout(100); }
    await page.waitForTimeout(50);
    await page.screenshot({ path: `${SP}/butcher_atk_${i}.png`, timeout: 180000 });
    for (let n = 0; n < 200; n++) { if (await ev(() => window.__bt.state !== 'attack')) break; await page.waitForTimeout(100); }
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
