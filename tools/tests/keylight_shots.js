// [keylight] 나이트클럽 방 가운데 주 조명 비교 스크린샷 (기획 2026-12-03 "클럽내부에 한가운데 주 조명 · 캐릭이 너무 안보이고 · 배경과 동떨어진 느낌")
//  사용: node keylight_shots.js [tag=after] [lite=1] [only=nave,bar,...]  (CLUB_ROOT=다른 판 static/game 으로 예전 판 비교)
//  결과 out/keylight_{tag}_{hq|lite}_{nave|naveFight|bar|runway|kennel|apse}.png — apse = 앱스 보스 분위기 + 여왕
//   nave = 1층 댄스 플로어: 관객 + 채찍 여전사 셋 + 애완돼지 + 폭탄수 · naveFight = 같은 자리에서 맞는 순간(맞음 번쩍)
//   portal = 방 사이 아치 (앞 기둥·아치 띠 앞쪽이 흐려짐) · bar = 긴 바 + 조련 대장(층 주인) · runway = 런웨이 + 톱모델 · kennel = 사육장 + 애완돼지 셋
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.CLUB_ROOT ?? path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const TAG = arg('tag') ?? 'after', ONLY = arg('only')?.split(','), LITE = arg('lite') === '1';
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript((hq) => { try { localStorage.clear(); } catch {} if (hq) window.__forceHQ = true; }, !LITE);
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  await page.evaluate(() => window.__game.labClub(5)); await page.waitForTimeout(600);   // 배치 #5: 신랑 → 사육장 → 성가대석 → 런웨이 → 바 → 계단 → 앱스
  const zones = await page.evaluate(() => { const c = window.__game.stage.club, o = Object.fromEntries(c.zones.map(z => [z.room, z.cx])); const px = c.portals.find(x => !c.stairs.some(t => x > t.a - 1 && x < t.b + 1)); if (px != null) o.portal = px + 1.2; return o; });   // portal: 방 사이 아치 (앞 기둥이 흐려지는지)
  // [종류, 주인공 기준 dx, z]
  const FOES = {
    nave: [['nc_mohawk', 2.0, -.6], ['nc_bob', 3.6, .9], ['nc_dreads', 5.2, -1.0], ['nc_pig', 1.4, 1.9], ['nc_shocker', 6.4, .4]],
    bar: [['nc_tamer', 3.4, -.4], ['nc_mohawk', 5.4, 1.2]],
    runway: [['nc_topmodel', 3.2, -.2], ['nc_bob', 5.6, 1.4]],
    portal: [['nc_mohawk', 2.2, .2], ['nc_pig', 3.6, 1.4], ['nc_bob', 5.0, -.6]],
    kennel: [['nc_pig', 2.2, -.8], ['nc_pigring', 3.8, 1.2], ['nc_pig', 5.4, .2], ['nc_dreads', 6.6, -1.2]],
    apse: [['queen', 4.4, .2], ['nc_mohawk', 2.2, -1.0]],
  };
  const scenes = [['nave', 'nave'], ['naveFight', 'nave'], ['bar', 'bar'], ['runway', 'runway'], ['kennel', 'kennel'], ['apse', 'apse']];
  for (const [key, room] of scenes) {
    if (ONLY && !ONLY.includes(key)) continue;
    if (zones[room] == null) { console.log('no room', room); continue; }
    const r = await page.evaluate(async ({ x, foes, fight, boss }) => {
      const g = window.__game, pl = g.player, { Dancer } = await import('./js/nightclub_crowd.js');
      for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
      const px = x - 3.2;
      pl.x = px; pl.z = .4; pl.y = g.floorAt(px, .4); pl.groundY = pl.y; pl.hp = pl.maxHp; pl.facing = 1; g.camX = x - 1; g.camY = pl.y;
      Object.assign(g.bot, { x: px - 1.6, z: 1.5, y: g.floorAt(px - 1.6, 1.5) }); g.bot.groundY = g.bot.y;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      for (const a of g.actors) if (a.labDancer) a.remove = true;
      // 적 사이사이 관객 (길 안쪽 — 적과 섞여 보이는지)
      [[1.0, -1.6], [2.8, -2.0], [4.4, -.2], [6.0, -1.9], [7.4, 1.0], [-.6, -1.8]].forEach(([dx, dz], k) => { const fy = g.floorAt(px + dx, dz); const d = new Dancer(g, px + dx, dz, fy > -50 ? fy : 0, k % 2 ? 'f' : 'm', 2000 + k); d.labDancer = true; g.actors.push(d); });
      for (const [t, dx, dz] of foes) { const e = g.spawnEnemy(t, 1); e.x = px + dx; e.z = dz; e.y = g.floorAt(e.x, dz); e.groundY = e.y; e.facing = -1; e.cool = 99; e.think = 99; e.pigCd = 99; e.bombCd = 99; e.chargeCd = 99; e.volleyCd = 99; e.wrapCd = 99; e.atkCd = 99; }
      g.stage.nightclub.setMood(boss ? 'boss' : 'party'); g.stage.nightclub.frenzy = .2;
      const t0 = g.time; while (g.time - t0 < (boss ? 1.2 : .5)) await new Promise(r => setTimeout(r, 30));
      for (const e of g.enemies) { e.vx = e.vz = 0; }
      if (boss) g.running = false;   // 여왕이 움직이지 않게 그 순간 멈춤
      if (fight) {   // 가까운 적을 때려 맞음 번쩍 순간
        const e = g.enemies.slice().sort((a, b) => Math.abs(a.x - pl.x) - Math.abs(b.x - pl.x))[0];
        if (e) { e.flash = .1; e.hp = Math.max(e.hp, 50); if (e.setState) e.setState('hurt'); e.hitstun = .3; }
        g.running = false;
      }
      return { x, n: g.enemies.length, dancers: g.actors.filter(a => a.neutral).length, foes: g.enemies.map(e => [e.type, e.state, e.flash > 0 ? 1 : 0, JSON.stringify(e.tint())]) };
    }, { x: zones[room], foes: FOES[room], fight: key === 'naveFight', boss: key === 'apse' });
    await page.waitForTimeout(key === 'naveFight' ? 400 : 100);
    await page.screenshot({ path: `${SP}/keylight_${TAG}_${LITE ? 'lite' : 'hq'}_${key}.png` });
    await page.evaluate(() => { window.__game.running = true; });
    console.log(key, JSON.stringify(r));
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
