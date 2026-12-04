// [scorpanim] 탄 전갈 꼬리 휘두르기 모션 확인 (2026-12-04 "전갈로봇을 탔을때 전갈의 공격 모션이 너무 엉망이야", "전갈 꼬리를 휙 휘둘러서 상대방 허리 아래를 박살내야해")
//  무기방에서 빈 전갈에 L로 올라타 J → 게임을 멈추고 1/60초씩 넘기며 공격 전체를 프레임으로 찍음 (전갈 둘레를 잘라 붙인 한 장)
//  앞·뒤에 세운 뮤턴트가 꼬리가 지나가는 순간에 맞는지(맞은 프레임) 기록 · 기수 전갈도 한 줄
//  ROOT=다른 static/game 경로 (전/후 비교), HQ=1 고품질, TAG=파일 이름 표식. 결과 out/scanim_<TAG>_*.jpg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../static/game'), SP = process.env.OUT || path.join(__dirname, 'out'), TAG = process.env.TAG || 'now'; fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(hq => { try { localStorage.clear(); } catch {} if (hq) window.__forceHQ = true; }, !!process.env.HQ);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #hud, #texts { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(() => {
    const g = window.__game;
    window.__T = {
      clear() { for (const a of g.actors) if (a.team !== 'hero' || a.rpRidden) { a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); } const p = g.player; if (p.rpRide) { p.rpRide = null; p.seated = null; } p.setState('idle'); p.x = 14; p.z = .6; p.y = g.floorAt(14, .6); p.vx = p.vz = 0; p.facing = 1; p.weapon = null; p.hp = p.maxHp; g.lab.count = 0; g.lab.attack = false; g.rpLog = {}; g.bot.x = -60; },
      spawn(type, dx, dz = 0, o = {}) { const p = g.player, e = g.spawnEnemy(type, dx > 0 ? 1 : -1); e.x = p.x + dx; e.z = p.z + dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = dx > 0 ? -1 : 1; e.entered = true; Object.assign(e, o); return e; },
      step(n = 1) { g.running = true; for (let i = 0; i < n; i++) { g.hitstopT = 0; g.update(1 / 60); g.input.endFrame(); } g.running = false; },
      scr(x, y, z) { const m = g.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * innerWidth, (1 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5 + .5)) * innerHeight]; },
    };
  });
  const raf = () => ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  // 한 줄 찍기: setup으로 전갈을 세우고 공격 시작 → 프레임마다 (spin, 단계, 맞은 것) 기록
  async function strip(name, setupSrc, frames) {
    const info = await ev(async src => { const g = window.__game, T = window.__T; g.running = true; T.clear(); await new Promise(r => setTimeout(r, 50)); const AF = Object.getPrototypeOf(async function () {}).constructor; const r = await new AF('g', 'T', 'sleep', src)(g, T, ms => new Promise(r => setTimeout(r, ms))); g.running = false; return r; }, setupSrc);
    const shots = [], rows = [], hitAt = [];
    let k = 0, c0 = null;
    for (let i = 0; i <= frames.at(-1); i++) {
      const st = await ev(() => { const g = window.__game, s = g.__scS, a = s.attack; return { c: window.__T.scr(s.x, s.y + .8, s.z), spin: +(s.spin || 0).toFixed(2), ph: a ? s.attackPhase() : s.state, t: a ? +a.t.toFixed(2) : -1, hit: (g.__scV || []).map(v => v.state === 'down' || v.rpCrawl || v.dead || v.state === 'hurt' ? 1 : 0).join('') }; });
      st.hit.split('').forEach((h, j) => { if (h === '1' && hitAt[j] == null) hitAt[j] = `${i}(${st.ph} spin ${st.spin})`; });
      if (frames.includes(i)) {
        await raf();
        c0 = st.c;   // 카메라가 따라 움직여도 전갈을 가운데에
        const f = `${SP}/scanim_${TAG}_${name}_${String(k).padStart(2, '0')}.png`;
        await page.screenshot({ path: f, clip: { x: Math.max(0, Math.min(1280 - 440, c0[0] - 220)), y: Math.max(0, Math.min(720 - 330, c0[1] - 200)), width: 440, height: 330 }, scale: 'css' });
        shots.push(f); rows.push(`${i}:${st.ph}/${st.t} spin ${st.spin}`); k++;
      }
      await ev(() => window.__T.step(1));
    }
    console.log(`  [${name}] ` + rows.join(' | '));
    console.log(`  [${name}] 맞은 프레임: ` + hitAt.join(', '));
    return { shots, info, hitAt };
  }
  const FR = [0, 4, 8, 12, 15, 18, 21, 24, 27, 30, 34, 40, 48, 60];
  // 주인공이 탄 전갈: 앞(오른쪽)·뒤(왼쪽)에 뮤턴트
  const hero = await strip('ride', `
    const p = g.player, s = T.spawn('rb_scorpion', .6, 0, { rpRiderInit: true }); s.facing = 1; s.interrupt(); s.rpEmpty = true; s.team = 'neutral'; g.releaseToken(s);
    p.x = s.x - .4; p.z = s.z; await sleep(300); g.input.just.add('KeyL'); await sleep(400);
    const a = T.spawn('rp_brawler', 2.1, -.45, { cool: 99 }), b = T.spawn('rp_brawler', -1.8, -.45, { cool: 99 });
    for (const e of [a, b]) { e.facing = e.x > s.x ? -1 : 1; e.hp = 999; }
    g.__scS = s; g.__scV = [a, b]; await sleep(300); g.running = false;
    g.input.just.add('KeyJ'); return { ride: p.rpRide === s };`, FR);
  check(hero.info.ride, '빈 전갈에 올라탐');
  // 상대 없이 모션만 (가리는 것 없이)
  const solo = await strip('solo', `
    g.player.x = 24; g.player.y = g.floorAt(24, .6); g.player.blood = {}; const p = g.player, s = T.spawn('rb_scorpion', .6, 0, { rpRiderInit: true }); s.facing = 1; s.interrupt(); s.rpEmpty = true; s.team = 'neutral'; g.releaseToken(s);
    p.x = s.x - .4; p.z = s.z; await sleep(300); g.input.just.add('KeyL'); await sleep(1500); g.debris.list?.splice?.(0);
    g.__scS = s; g.__scV = []; g.running = false; g.input.just.add('KeyJ'); return {};`, FR);
  check(hero.hitAt.filter(Boolean).length === 2, '앞·뒤 뮤턴트 둘 다 꼬리에 맞음');
  const foe = await strip('foe', `
    const s = T.spawn('rb_scorpion', 1.6, 0, {}); await sleep(600); g.running = false; s.facing = -1; s.cool = 99; s.rpTailCd = 99;
    g.lab.attack = true; g.__scS = s; g.__scV = [g.player]; g.player.hp = 999; s.interrupt(); s.setState('idle'); s.doAttack('rpTail'); return {};`, [0, 12, 24, 36, 44, 50, 54, 58, 62, 66, 72, 80, 90, 104]);
  for (const [n, list] of [['ride', hero.shots], ['solo', solo.shots], ['foe', foe.shots]]) {
    const out = `${SP}/scanim_${TAG}_${n}.jpg`;
    require('child_process').execFileSync('montage', [...list, '-tile', '5x', '-geometry', '+2+2', '-background', '#222', out]);
    for (const f of list) fs.unlinkSync(f);
    console.log('  →', out);
  }
  check(errs.length === 0, '오류 없음 ' + errs.join(' / '));
  await browser.close();
  if (fails.length) { console.log('FAIL', fails); process.exit(1); }
  console.log('PASS');
})();
