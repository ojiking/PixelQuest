// 인간돼지(네 발로 기는 적) 모델·자세 확인 스크린샷 (고품질 __forceHQ) + 실루엣 확인용 검은 판
// 무기방 평지에 깡패(비교용)와 인간돼지를 여러 자세로 세워 놓고 찍음:
//  pig_idle(기본 시점) · pig_side(옆) · pig_run(질주 위상 3개) · pig_pounce(웅크림·도약·물고 흔들기) · pig_hurt_die(맞음·쓰러짐) · pig_front
//  pig_idle_black/white.png: 같은 장면에서 캐릭터만 검게/희게 칠한 두 판 → 두 판이 크게 다른 곳만 검게 하면 실루엣 판 (파이썬 PIL로 처리)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node humanpig_shots.js   (LQ=1 이면 가벼운 화면, ONLY=장면,… 이면 그 장면만)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const HQ = !process.env.LQ, ONLY = process.env.ONLY?.split(',');   // ONLY=pig_side,pig_run → 그 장면만
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }); page.setDefaultTimeout(240000);   // 고품질 화면은 느려서 스크린샷이 오래 걸릴 수 있음
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui,#banner,#hud,#texts,#labtags{display:none!important}' });
  // 장면 구성: o.list = [{ k: 모델, pose: {state, walkPhase, atk(공격 경과 초), st, hurtK} }]
  const setup = o => ev(async o => {
    const g = window.__game, C = await import('/js/config.js');
    g.lab.count = 0;
    for (const it of g.items) if (Math.abs(it.x - 36) < 15) it.remove = true;
    const Enemy = window.__EnemyCls ??= g.spawnEnemy('grunt', 1).constructor;
    g.actors = g.actors.filter(a => a.team === 'hero');
    const p = g.player; p.x = -80; p.hidden = true; p.update = function () {}; g.bot.x = -80; g.bot.update = function () {};
    let x = 30; const out = [];
    for (const it of o.list) {
      const a = new Enemy(g, it.k, x, 0.6); g.actors.push(a);
      if (it.model) { a.modelKey = it.model; a.model = (await import('/js/models.js')).getModel(g.r, it.model); }   // 같은 적에 다른 모델(뚱보 변종)
      x += o.gap ?? 1.6; a.z = 0.6; a.y = 0; a.weapon = null; a.facing = it.facing ?? 1; a.hp = 9999;
      const ps = it.pose || {};
      a.update = function (dt) {
        this.vx = this.vz = this.vy = 0; this.invuln = 0; this.flash = 0;
        this.state = ps.state ?? 'idle'; this.st = ps.st ?? 0; this.hurtK = ps.hurtK ?? 1;
        if (ps.walkPhase !== undefined) this.walkPhase = ps.walkPhase;
        this.attack = ps.atk !== undefined ? { def: C.ATTACKS.eBite, t: ps.atk, hit: new Set() } : null;
        this.pose(dt); this.twist = o.twist ?? 0;
        if (window.__silMode) { const c = window.__silMode === 'white' ? 1 : 0; this.tint = () => [c, c, c, 1]; } else delete this.tint;
      };
      out.push(a);
    }
    g.enemies = g.actors.filter(a => a.team === 'enemy');
    C.CAMERA.zoom = o.zoom ?? 1;
    window.__cam0 ??= { eye: [...C.CAMERA.eye], look: [...C.CAMERA.look] };
    C.CAMERA.eye = o.eye ?? [...window.__cam0.eye]; C.CAMERA.look = o.look ?? [...window.__cam0.look];
    window.__camHold = 30 + (x - 30 - (o.gap ?? 1.6)) / 2 + (o.camDx ?? 0);
    if (!g.__origUpdate) g.__origUpdate = g.update;
    const ou = g.__origUpdate.bind(g);
    g.update = function (dt) { ou(dt); this.camX = window.__camHold; };
    return out.map(a => a.modelKey + ' h=' + a.model.height.toFixed(2));
  }, o);
  const shot = async (name, o) => {
    if (ONLY && !ONLY.includes(name)) return;
    await ev(() => { window.__silMode = null; });
    const info = await setup(o);
    await page.waitForTimeout(HQ ? 2500 : 700);
    await page.screenshot({ path: `${SP}/${name}.png`, clip: o.clip });
    if (o.sil) {   // 실루엣: 캐릭터만 검게 / 희게 칠한 두 판 (그림자·배경은 같으므로 둘이 크게 다른 곳 = 캐릭터)
      for (const m of ['black', 'white']) {
        await ev(m => { window.__silMode = m; }, m); await page.waitForTimeout(HQ ? 1500 : 500);
        await page.screenshot({ path: `${SP}/${name}_${m}.png`, clip: o.clip });
      }
      await ev(() => { window.__silMode = null; });
    }
    console.log(name, info.join(' | '));
  };
  const CLOSE = { zoom: 1.9, eye: [3.2, 15.5], look: [1.15, -0.6] };
  const pig = (pose, f) => ({ k: 'humanpig', pose, facing: f });
  await shot('pig_idle', { list: [{ k: 'grunt' }, pig(), pig({ state: 'walk', walkPhase: 1.1 }), { k: 'grunt' }], gap: 2.1, ...CLOSE, sil: true });
  await shot('pig_side', { list: [{ k: 'grunt' }, pig(), pig({ state: 'walk', walkPhase: 1.1 })], gap: 1.8, ...CLOSE, twist: .42 });
  await shot('pig_run', { list: [pig({ state: 'walk', walkPhase: 0 }), pig({ state: 'walk', walkPhase: 1.1 }), pig({ state: 'walk', walkPhase: 2.2 }), pig({ state: 'walk', walkPhase: 3.3 })], gap: 1.6, ...CLOSE, twist: .42 });
  await shot('pig_pounce', { list: [pig({ state: 'attack', atk: .15 }), pig({ state: 'attack', atk: .36 }), pig({ state: 'attack', atk: .7 })], gap: 1.8, ...CLOSE });
  await shot('pig_hurt_die', { list: [pig({ state: 'hurt', hurtK: 1 }), pig({ state: 'down' }), pig({ state: 'dying', st: .1 }), pig({ state: 'jump' })], gap: 1.8, ...CLOSE });
  await shot('pig_front', { list: [{ k: 'grunt' }, pig(), pig({ state: 'walk', walkPhase: 1.1 })], gap: 1.8, ...CLOSE, twist: -1.15 });
  await shot('pig_fat', { list: [pig(), { k: 'humanpig', model: 'humanpig_fat' }, { k: 'humanpig', model: 'humanpig_fat', pose: { state: 'walk', walkPhase: 1.1 } }], gap: 2.0, ...CLOSE });
  await shot('pig_game', { list: [{ k: 'grunt' }, pig(), pig({ state: 'walk', walkPhase: 1.1 }), { k: 'grunt' }, pig({ state: 'attack', atk: .36 })], gap: 1.7 });
  // 실제 판정 확인: 낮게 기는 몸에도 주인공 주먹이 맞는지 / 인간돼지가 덮쳐 물면 주인공이 다치는지
  const fails = [];
  if (!ONLY || ONLY.includes('checks')) {
    const chk = await ev(async () => {
      const g = window.__game, C = await import('/js/config.js');
      g.update = g.__origUpdate || g.update; C.CAMERA.zoom = 1; if (window.__cam0) { C.CAMERA.eye = [...window.__cam0.eye]; C.CAMERA.look = [...window.__cam0.look]; }
      g.lab.count = 0;
      for (const a of g.actors) if (a.team === 'enemy') { a.dead = true; a.remove = true; }
      g.actors = g.actors.filter(a => a.team === 'hero'); g.enemies = [];
      const p = g.player; delete p.update; p.hidden = false; delete g.bot.update;
      p.x = g.camX; p.z = 0.5;   // 적은 화면 안으로 묶이므로 카메라 가운데에서
      p.y = 0; p.facing = 1; p.hp = p.maxHp; p.invuln = 0; p.weapon = null;
      const e = g.spawnEnemy('humanpig', 1); e.x = p.x + 1.0; e.z = p.z; e.y = 0; e.weapon = null; e.hp = e.maxHp = 400; e.cool = 99; e.mad = false; e.def = { ...e.def, sight: 0 };   // 가만히 있게 (주인공을 못 봄)
      await new Promise(r => setTimeout(r, 300));
      return { px: +p.x.toFixed(2), ex: +e.x.toFixed(2), cam: +g.camX.toFixed(1), st: p.state };
    });
    console.log('판정 시험 배치:', JSON.stringify(chk));
    for (let i = 0; i < 6; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(HQ ? 500 : 250); }
    const hit = await ev(() => { const e = window.__game.enemies.find(a => a.type === 'humanpig'); return { hp: e ? e.hp : null, max: e?.maxHp, dx: e ? +(e.x - window.__game.player.x).toFixed(2) : null }; });
    console.log('주인공 주먹 → 인간돼지:', JSON.stringify(hit));
    if (!(hit.hp < hit.max)) fails.push('주인공 주먹이 낮게 기는 인간돼지에게 안 맞음');
    const bite = await ev(async () => {
      const g = window.__game, p = g.player, e = g.enemies.find(a => a.type === 'humanpig');
      await new Promise(r => setTimeout(r, 1500));   // 주먹에 쓰러졌으면 일어날 때까지
      g.lab.attack = true;   // 무기방은 기본이 '적 공격 끔'
      p.hp = p.maxHp; p.invuln = 0; const hp0 = p.hp; e.def = { ...e.def, sight: 12 }; e.cool = 0; e.x = p.x + 1.3; e.z = p.z; e.facing = -1; e.setState('idle');
      let hurt = false; const t0 = g.time, log = []; while (g.time - t0 < 3 && p.hp >= hp0 && !hurt) { hurt = p.state === 'hurt';   // 무기방 주인공은 체력이 안 줄 수 있어 '맞은 자세'로도 확인
        await new Promise(r => setTimeout(r, 200)); log.push(e.state + ':' + (e.x - p.x).toFixed(1) + ':' + (e.z - p.z).toFixed(2) + ':c' + (+e.cool).toFixed(2) + ':' + (e.target === p) + ':' + (e.attack?.def.anim || '') + ':' + p.state + ':' + p.hp); }
      g.lab.attack = false;
      return { dmg: hp0 - p.hp, hurt, anim: e.attack?.def.anim ?? 'done', log: log.slice(0, 5).join(' ') };
    });
    console.log('인간돼지 덮쳐 물기 → 주인공:', JSON.stringify(bite));
    if (!(bite.dmg > 0 || bite.hurt)) fails.push('인간돼지 물기가 주인공에게 안 맞음');
  }
  console.log('errors', errs.length ? errs : 'none', 'fails', fails.length ? fails : 'none');
  if (fails.length) process.exitCode = 1;
  await browser.close();
  if (errs.length) process.exit(1);
})();
