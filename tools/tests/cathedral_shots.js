// [cathedral] 나이트클럽 '고딕 성당을 클럽으로 꾸민' 배경 비교 스크린샷 (기획 2026-12-03 "고딕성당을 나이트로 꾸몄다는 느낌은 잘 나지 않는다")
//  사용: node cathedral_shots.js [tag=after] [lite=1] [only=narthex,nave,...]  (CLUB_ROOT=다른 판 static/game 으로 예전 판 비교)
//  결과 out/cathedral_{tag}_{hq|lite}_{narthex|nave|bar|runway|kennel|cloister|vip|apse|stair}.png
//   방마다 주인공·펄리수 + 적 둘~셋 + 관객 몇 명 (싸우는 장면), apse = 보스 분위기 + 여왕
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.CLUB_ROOT ?? path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const TAG = arg('tag') ?? 'after', ONLY = arg('only')?.split(','), LITE = arg('lite') === '1';
const KEYS = ['narthex', 'nave', 'bar', 'runway', 'kennel', 'cloister', 'vip', 'stair', 'apse'];
const FOES = {
  narthex: [['nc_mohawk', 2.6, -.4], ['nc_pig', 4.2, 1.6]],
  nave: [['nc_mohawk', 2.0, -.6], ['nc_bob', 3.6, .9], ['nc_pig', 1.4, 1.9], ['nc_shocker', 5.6, .4]],
  bar: [['nc_tamer', 3.4, -.4], ['nc_mohawk', 5.4, 1.2]],
  runway: [['nc_topmodel', 3.2, -.2], ['nc_bob', 5.6, 1.4]],
  kennel: [['nc_pig', 2.2, -.8], ['nc_pigring', 3.8, 1.2], ['nc_dreads', 5.6, -1.2]],
  cloister: [['nc_mohawk', 2.4, .4], ['nc_bob', 4.2, 2.0]],
  vip: [['nc_dreads', 2.4, .6], ['nc_shocker', 4.4, -1.2]],
  stair: [],
  apse: [['queen', 4.4, .2], ['nc_mohawk', 2.2, -1.0]],
};
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript((hq) => { try { localStorage.clear(); } catch {} if (hq) window.__forceHQ = true; }, !LITE);
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  const want = KEYS.filter(k => !ONLY || ONLY.includes(k));
  // 배치 두 개로 모든 방을 덮음: A = 회랑·성가대석·사육장, B = 바·런웨이 (둘 다 나르텍스·신랑·계단·앱스는 있음)
  const seeds = await page.evaluate(async () => { const { assembleNightclub } = await import('./js/nightclub.js'); const find = rooms => { for (let s = 1; s < 3000; s++) { const q = assembleNightclub(s).seq; if (rooms.every(r => q.includes(r))) return s; } return 5; }; return [find(['cloister', 'vip', 'kennel']), find(['bar', 'runway'])]; });
  const plan = [[seeds[0], ['narthex', 'nave', 'stair', 'kennel', 'cloister', 'vip', 'apse']], [seeds[1], ['bar', 'runway']]];
  for (const [seed, keys] of plan) {
    const ks = keys.filter(k => want.includes(k)); if (!ks.length) continue;
    await page.evaluate(s => window.__game.labClub(s), seed); await page.waitForTimeout(800);
    const spots = await page.evaluate(() => {
      const c = window.__game.stage.club, o = {};
      for (const p of c.parts) { if (o[p.key] != null) continue; const z = c.zones.find(q => q.part === p.key); o[p.key] = z ? z.cx : (p.a + p.b) / 2; }
      o.narthex = c.parts[0].a + 6; const st = c.stairs[0]; if (st) o.stair = st.a + 4.2;
      return { o, seq: c.seq };
    });
    console.log('배치', seed, spots.seq.join(' → '));
    const order = ks.slice().sort((p, q) => (spots.o[p] ?? 0) - (spots.o[q] ?? 0));   // x 순서대로 (핏자국 맵 창 모드)
    for (const key of order) {
      const x = spots.o[key]; if (x == null) { console.log('no room', key); continue; }
      const r = await page.evaluate(async ({ key, x, foes, boss }) => {
        const g = window.__game, pl = g.player, { Dancer } = await import('./js/nightclub_crowd.js');
        for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
        const px = key === 'stair' ? x : x - 3.2, pz = key === 'stair' ? 1.5 : .4;
        pl.x = px; pl.z = pz; pl.y = g.floorAt(px, pz); pl.groundY = pl.y; pl.hp = pl.maxHp; pl.facing = 1; g.camX = key === 'stair' ? x - 1.5 : x - 1; g.camY = pl.y;
        const bx = key === 'stair' ? px - 1.2 : px - 1.6, bz = 1.5;
        Object.assign(g.bot, { x: bx, z: bz, y: g.floorAt(bx, bz) }); g.bot.groundY = g.bot.y;
        for (const e of g.enemies) { e.dead = true; e.remove = true; }
        for (const a of g.actors) if (a.labDancer) a.remove = true;
        if (key !== 'stair' && key !== 'apse') [[1.0, -2.2], [5.6, -2.4], [7.0, 1.0]].forEach(([dx, dz], k) => { const fy = g.floorAt(px + dx, dz); const d = new Dancer(g, px + dx, dz, fy > -50 ? fy : 0, k % 2 ? 'f' : 'm', 3000 + k); d.labDancer = true; g.actors.push(d); });
        for (const [t, dx, dz] of foes) { const e = g.spawnEnemy(t, 1); e.x = px + dx; e.z = dz; e.y = g.floorAt(e.x, dz); e.groundY = e.y; e.facing = -1; e.cool = 99; e.think = 99; e.pigCd = 99; e.bombCd = 99; e.chargeCd = 99; e.volleyCd = 99; e.wrapCd = 99; e.atkCd = 99; }
        g.stage.nightclub.setMood(boss ? 'boss' : 'party'); g.stage.nightclub.frenzy = .2;
        const t0 = g.time, w0 = performance.now(); while (g.time - t0 < (boss ? 1.2 : .6) && performance.now() - w0 < 8000) await new Promise(r => setTimeout(r, 30));
        for (const e of g.enemies) { e.vx = e.vz = 0; }
        if (boss) g.running = false;
        await new Promise(r => setTimeout(r, 300));
        return { x, room: g.stage.club.parts.find(q => x >= q.a && x < q.b)?.room, n: g.enemies.length };
      }, { key, x, foes: FOES[key], boss: key === 'apse' });
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${SP}/cathedral_${TAG}_${LITE ? 'lite' : 'hq'}_${key}.png` });
      await page.evaluate(() => { window.__game.running = true; });
      console.log(key, JSON.stringify(r));
    }
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
