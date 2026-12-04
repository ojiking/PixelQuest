// [rpfoes] 뮤턴트 로봇 공장 캐릭터 모델(chars_robotpark.js) 확인: 주인공 옆에 줄 세운 고품질 스크린샷 (tools/tests/out/rpfoes_*.jpg)
//  rpfoes_front(정면 3/4) · rpfoes_game(게임 각도) · rpfoes_side(옆) · rpfoes_attack(공격 자세) · rpfoes_faces(얼굴)
// 배율은 config.js ENEMIES 그대로. '골목 깡패'를 만든 뒤 모델만 바꿔 끼움
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node robotpark_lineup.js   (ONLY=front,game 처럼 일부만, LQ=1 가벼운 화면)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const MODEL = { rp_brawler: 'mt_brawler', rp_welder: 'mt_welder', rp_brute: 'mt_brute', rp_skinny: 'mt_skinny', rp_wrench: 'mt_wrench', rp_remote: 'mt_remote', rp_riveter: 'mt_riveter', rb_skull: 'rb_skull', rb_drill: 'rb_drill', rb_drone: 'rb_drone', rb_horse: 'rb_horse', rb_scorpion: 'rb_scorpion' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  if (!process.env.LQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  page.setDefaultTimeout(240000);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui,#banner,#hud,#texts,#labtags,#screen{display:none!important}' });
    const info0 = await page.evaluate(async (MODEL) => {
    const M = await import('/js/models.js'), out = [];
    for (const k of Object.values(MODEL)) { const t0 = performance.now(), m = M.getModel(window.__game.r, k); out.push(`${k} ${Math.round(performance.now() - t0)}ms h${m.height.toFixed(2)}m`); }
    return out;
  }, MODEL);
  console.log(info0.join('\n'));
  // 줄 세우기. o.keys = 모델 키 ('hero' = 주인공 모델), o.pose(a, t) = 자세 덮어쓰기
  const setup = (o) => page.evaluate(async (o) => {
    const g = window.__game, C = await import('/js/config.js'), M = await import('/js/models.js'), N = null;
    g.lab.count = 0;
    for (const it of g.items) it.remove = true;
    for (const a of g.actors) if (a.team === 'enemy') a.remove = true;
    const Enemy = window.__EnemyCls ??= g.spawnEnemy('grunt', 1).constructor;
    g.actors = g.actors.filter(a => a.team === 'hero');
    const X0 = 30, list = []; let x = X0;
    for (const k0 of o.keys) {
      const k = k0 === 'hero' ? g.player.modelKey : (o.MODEL[k0] ?? k0);
      const a = new Enemy(g, 'grunt', x, 0.6); g.actors.push(a);
      a.modelKey = k; a.model = M.getModel(g.r, k); a.scale = (C.ENEMIES[k0]?.scale) ?? o.scales?.[k0] ?? 1; if (C.ENEMIES[k0]?.fly) a.y = .5; a.radius = .32 * a.scale;
      const w = (o.gap ?? 1.5) * Math.max(1, a.scale * (a.model.crawl ? 1.3 : a.scale > 1.5 ? 1.5 : .95));
      x += w / 2; a.x = x; a.z = 0.6; a.y = C.ENEMIES[k0]?.fly ? .45 : 0; x += w / 2;
      a.weapon = null;  a.facing = 1; a.hp = 9999;
      const tw = o.twist ?? 0, mode = o.mode?.[k0] ?? 'idle';
      a.update = function (dt) {
        this.state = mode; this.attack = null; this.vx = this.vz = this.vy = 0; if (C.ENEMIES[k0]?.fly) { this.y = .45; this.grounded = true; } this.invuln = 0; this.flash = 0;
        if (mode === 'walk') this.walkPhase += dt * 9;
        this.pose(dt); this.twist = tw;
        if (o.poses?.[k0]) { const P = this.parts; for (const [n, v] of Object.entries(o.poses[k0])) P[n].rz = v; }
        if (false) { const P = this.parts; P.armF.rz = 2.75; P.handF.rz = .35; P.armB.rz = -.25; P.handB.rz = .9; P.torso.rz = -.08; P.legF.rz = .35; P.shinF.rz = -.3; P.legB.rz = -.3; }
      };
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
    if (ONLY && !ONLY.includes(name.replace('rpfoes_', ''))) return;
    const info = await setup({ MODEL, ...o }); await page.waitForTimeout(process.env.LQ ? 800 : 3000);
    await page.screenshot({ path: `${SP}/${name}.jpg`, type: 'jpeg', quality: 88 });
    console.log(name, info.join(' | '));
  };
  const MUT = ['hero', 'rp_brawler', 'rp_welder', 'rp_brute', 'rp_skinny', 'rp_wrench', 'rp_remote', 'rp_riveter'];
  const ROB = ['hero', 'rb_skull', 'rb_drill', 'rb_drone', 'rb_horse', 'rb_scorpion', 'rp_brawler'];
  const Z = +(process.env.Z || .9);
  const low = { eye: [3.2, 15.5], look: [1.15, -0.6] };
  await shot('rpfoes_mutants', { keys: MUT, zoom: Z, ...low, twist: -1.0 });
  await shot('rpfoes_robots', { keys: ROB, zoom: Z, ...low, twist: -1.0, gap: 2.1 });
  await shot('rpfoes_game', { keys: [...MUT, 'rb_skull', 'rb_drill', 'rb_drone', 'rb_horse', 'rb_scorpion'], zoom: .72, twist: 0 });
  await shot('rpfoes_side', { keys: ROB, zoom: Z, ...low, twist: .42, gap: 2.1 });
  await shot('rpfoes_attack', { keys: ['hero', 'rb_skull', 'rb_drill', 'rb_drone', 'rb_horse', 'rp_welder', 'rp_riveter', 'rp_remote'], zoom: .85, twist: -.5, gap: 1.9,
    poses: { rb_skull: { armF: 1.55, handF: 0, armB: 1.2, handB: .4 }, rb_drill: { armF: 1.55, handF: 0, armB: 1.55, handB: 0 }, rb_drone: { shinF: .7, shinB: -.7 }, rb_horse: { armF: 1.5, handF: 0, armB: 1.3, handB: .3 },
             rp_welder: { armF: 1.5, handF: 0 }, rp_riveter: { armF: 1.5, handF: 0 }, rp_remote: { armF: .9, handF: 1.6 } } });
  await shot('rpfoes_faces', { keys: ['rp_brawler', 'rp_welder', 'rp_skinny', 'rp_remote', 'rb_skull'], zoom: 2.0, ...low, twist: -1.2, gap: 1.2 });
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
