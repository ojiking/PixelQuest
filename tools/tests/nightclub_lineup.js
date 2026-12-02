// 지옥 나이트클럽 캐릭터 모델(chars_nightclub.js) 확인: 주인공 옆에 줄 세운 고품질 스크린샷
//  nc_front(정면 3/4) · nc_game(게임 각도) · nc_side(옆) · nc_queen_swing(여왕 철구 휘두르기) · nc_pig_run(애완 인간돼지 질주) · nc_faces(여전사 얼굴)
// ENEMIES에 넣지 않은 모델이라 '골목 깡패'를 만든 뒤 모델만 바꿔 끼움. 채찍은 NC_FLEX.nc_whip을 FLEX에 잠깐 넣어 손에 듦.
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node nightclub_lineup.js   (ONLY=front,swing 처럼 일부만, LQ=1 가벼운 화면)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const SCALE = { queen: 1.6, bigpig: 1.5, bigpig_ring: 1.5 };   // 제안 배율 (config ENEMIES에서 정할 값)
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  if (!process.env.LQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  page.setDefaultTimeout(240000);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui,#banner,#hud,#texts,#labtags,#screen{display:none!important}' });
  const info0 = await page.evaluate(async () => {
    const M = await import('/js/models.js'), N = await import('/js/chars_nightclub.js'), C = await import('/js/config.js');
    Object.assign(C.FLEX, N.NC_FLEX);
    const out = [];
    for (const k of ['whip_mohawk', 'whip_bob', 'whip_dreads', 'shocker', 'shock_bomb', 'bigpig', 'bigpig_ring', 'queen', 'queen_ball', 'queen_chain_link', 'dancer_m', 'dancer_f', 'nc_whip_handle']) {
      const t0 = performance.now(), m = M.getModel(window.__game.r, k);
      out.push(`${k} ${Math.round(performance.now() - t0)}ms` + (m.height ? ` h${m.height.toFixed(2)}m` : '') + (m.parts ? ` parts:${Object.keys(m.parts).length}` : ''));
    }
    return out;
  });
  console.log(info0.join('\n'));
  // 줄 세우기. o.keys = 모델 키 ('hero' = 주인공 모델), o.pose(a, t) = 자세 덮어쓰기
  const setup = (o) => page.evaluate(async (o) => {
    const g = window.__game, C = await import('/js/config.js'), M = await import('/js/models.js'), N = await import('/js/chars_nightclub.js');
    g.lab.count = 0;
    for (const it of g.items) it.remove = true;
    for (const a of g.actors) if (a.team === 'enemy') a.remove = true;
    const Enemy = window.__EnemyCls ??= g.spawnEnemy('grunt', 1).constructor;
    g.actors = g.actors.filter(a => a.team === 'hero');
    const X0 = 30, list = []; let x = X0;
    for (const k0 of o.keys) {
      const k = k0 === 'hero' ? g.player.modelKey : k0;
      const a = new Enemy(g, 'grunt', x, 0.6); g.actors.push(a);
      a.modelKey = k; a.model = M.getModel(g.r, k); a.scale = o.scales[k0] ?? (C.ENEMIES[k0]?.scale) ?? 1; a.radius = .32 * a.scale;
      const w = (o.gap ?? 1.5) * Math.max(1, a.scale * (a.model.crawl ? 1.3 : a.scale > 1.5 ? 1.5 : .95));
      x += w / 2; a.x = x; a.z = 0.6; a.y = 0; x += w / 2;
      a.weapon = k.startsWith('whip_') ? { type: 'nc_whip', dur: 999 } : null; a.facing = 1; a.hp = 9999;
      const tw = o.twist ?? 0, mode = o.mode?.[k0] ?? 'idle';
      a.update = function (dt) {
        this.state = mode; this.attack = null; this.vx = this.vz = this.vy = 0; this.invuln = 0; this.flash = 0;
        if (mode === 'walk') this.walkPhase += dt * 9;
        this.pose(dt); this.twist = tw;
        if (o.swing && k === 'queen') { const P = this.parts; P.armF.rz = 2.75; P.handF.rz = .35; P.armB.rz = -.25; P.handB.rz = .9; P.torso.rz = -.08; P.legF.rz = .35; P.shinF.rz = -.3; P.legB.rz = -.3; }
        if (o.whipUp && k.startsWith('whip_')) { const P = this.parts; P.armF.rz = 2.5; P.handF.rz = .6; }
      };
      if (k === 'queen' && !o.noFlail) {
        const d0 = a.draw.bind(a);
        a.draw = function (r) {
          d0(r);
          const s = this.scale, gp = N.queenGrip(this);
          const ball = o.swing ? [gp[0] - 1.1 * s, gp[1] + .55 * s, gp[2] - .35] : [gp[0] + .22 * s, N.QUEEN_FLAIL.ballR * s * 1.2, gp[2] + .12];
          N.drawQueenFlail(r, this, ball, { sag: o.swing ? 0 : .02, spin: .4 });
        };
      }
      list.push(a);
    }
    for (const a of g.actors) if (!list.includes(a)) { a.x = -80; a.update = function () {}; }
    g.enemies = g.actors.filter(a => a.team === 'enemy');
    C.CAMERA.zoom = o.zoom ?? 1;
    window.__cam0 ??= { eye: [...C.CAMERA.eye], look: [...C.CAMERA.look] };
    C.CAMERA.eye = o.eye ?? [...window.__cam0.eye]; C.CAMERA.look = o.look ?? [...window.__cam0.look];
    window.__camHold = o.camX ?? (X0 + x) / 2;
    if (!g.__origUpdate) g.__origUpdate = g.update;
    const ou = g.__origUpdate.bind(g);
    g.update = function (dt) { ou(dt); this.camX = window.__camHold; };
    return list.map(a => a.modelKey + ' s' + a.scale + ' h' + (a.model.height * a.scale).toFixed(2));
  }, o);
  const shot = async (name, o) => {
    if (ONLY && !ONLY.includes(name.replace('nc_', ''))) return;
    const info = await setup({ scales: SCALE, noFlail: !!process.env.NOFLAIL, ...o }); await page.waitForTimeout(process.env.LQ ? 800 : 3000);
    await page.screenshot({ path: `${SP}/${name}.png` });
    console.log(name, info.join(' | '));
  };
  const ALL = process.env.KEYS ? process.env.KEYS.split(',') : ['hero', 'whip_mohawk', 'whip_bob', 'whip_dreads', 'shocker', 'dancer_m', 'dancer_f', 'bigpig', 'queen'];
  const Z = +(process.env.Z || .78);
  const low = { eye: [3.2, 15.5], look: [1.15, -0.6] };
  await shot('nc_front', { keys: ALL, zoom: Z, ...low, twist: -1.15 });
  await shot('nc_game', { keys: ALL, zoom: Z, twist: 0 });
  await shot('nc_side', { keys: ALL, zoom: Z, ...low, twist: .42 });
  await shot('nc_queen_swing', { keys: ['hero', 'queen', 'whip_mohawk'], zoom: 1.0, swing: true, whipUp: true, twist: -.5 });
  await shot('nc_pig_run', { keys: ['hero', 'bigpig', 'bigpig_ring', 'dancer_m', 'dancer_f'], zoom: 1.2, ...low, mode: { bigpig: 'walk', bigpig_ring: 'idle' }, twist: -.3 });
  await shot('nc_faces', { keys: ['whip_mohawk', 'whip_bob', 'whip_dreads', 'shocker'], zoom: 2.0, ...low, twist: -1.2, gap: 1.1 });
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
