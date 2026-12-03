// [carpet] 나이트클럽 붉은 카페트 비교 스크린샷 (기획 2026-12-03 "이런 스테이지에서는 바닥에 빨간 카페트라도 깔아줘")
//  사용: node carpet_shots.js [tag=after] [lite=1] [only=narthex,nave,...] [blood=0] [grate=1]  (CLUB_ROOT=다른 판 static/game 으로 예전 판 비교)
//  결과 out/carpet_{tag}_{hq|lite}_{narthex|nave|vip|cloister|apse|stair}.png
//   방마다 주인공·펄리수 + 적 둘 + 관객 몇 명, blood=1이면 주인공 앞 카페트 위에 핏자국을 칠함 (핏자국 맵이 카페트 위에 보이는지)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.CLUB_ROOT ?? path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const TAG = arg('tag') ?? 'after', ONLY = arg('only')?.split(','), LITE = arg('lite') === '1', BLOOD = arg('blood') !== '0', GRATE = arg('grate') === '1';
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript((hq) => { try { localStorage.clear(); } catch {} if (hq) window.__forceHQ = true; }, !LITE);
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  console.log('start'); await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500); console.log('loaded');
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  // 회랑·성가대석이 둘 다 들어간 배치 찾기
  const seed = await page.evaluate(async (grate) => { const { assembleNightclub } = await import('./js/nightclub.js'); for (let s = 1; s < 2000; s++) { const L = assembleNightclub(s), q = L.seq; if (q.includes('cloister') && q.includes('vip') && (!grate || L.grates.some(g => { const p = L.parts.find(p => g.x >= p.a && g.x < p.b); return p && p.room === 'vip'; }))) return s; } return 5; }, GRATE);   // grate=1: 성가대석에 쇠창살이 있는 배치 (카페트 구멍 확인)
  await page.evaluate(s => window.__game.labClub(s), seed); await page.waitForTimeout(800);
  const spots = await page.evaluate(() => {
    const c = window.__game.stage.club, o = {};
    for (const p of c.parts) { if (o[p.key]) continue; const z = c.zones.find(q => q.part === p.key); o[p.key] = z ? z.cx : (p.a + p.b) / 2; }
    o.narthex = c.parts[0].a + 6;
    const st = c.stairs[0]; if (st) o.stair = st.a + 4.2;   // 계단 발치 층계참 + 계단 아래쪽
    return { o, seq: c.seq };
  });
  console.log('배치', seed, spots.seq.join(' → '));
  const FOES = { narthex: [['nc_mohawk', 2.6, -.4], ['nc_pig', 4.2, 1.6]], nave: [['nc_bob', 2.2, -.6], ['nc_pig', 3.8, 1.6]], vip: [['nc_dreads', 2.4, .6], ['nc_shocker', 4.4, -1.2]],
    cloister: [['nc_mohawk', 2.4, .4], ['nc_bob', 4.2, 2.0]], apse: [['queen', 4.4, .2], ['nc_mohawk', 2.2, -1.0]], stair: [] };
  for (const key of ['narthex', 'nave', 'stair', 'vip', 'cloister', 'apse']) {   // x 순서대로 (긴 탑은 핏자국 맵이 창 모드라 앞으로만 밂)
    if (ONLY && !ONLY.includes(key)) continue;
    const x = spots.o[key]; if (x == null) { console.log('no room', key); continue; }
    const r = await page.evaluate(async ({ key, x, foes, boss, blood }) => {
      const g = window.__game, pl = g.player, { Dancer } = await import('./js/nightclub_crowd.js');
      for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
      const px = key === 'stair' ? x : x - 3.2, pz = key === 'stair' ? 1.5 : .4;
      pl.x = px; pl.z = pz; pl.y = g.floorAt(px, pz); pl.groundY = pl.y; pl.hp = pl.maxHp; pl.facing = 1; g.camX = key === 'stair' ? x - 1.5 : x - 1; g.camY = pl.y;
      const bx = key === 'stair' ? px - 1.2 : px - 1.6, bz = key === 'stair' ? 1.5 : 1.5;
      Object.assign(g.bot, { x: bx, z: bz, y: g.floorAt(bx, bz) }); g.bot.groundY = g.bot.y;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      for (const a of g.actors) if (a.labDancer) a.remove = true;
      if (key !== 'stair' && key !== 'apse') [[1.0, -2.2], [5.6, -2.4], [7.0, 1.0]].forEach(([dx, dz], k) => { const fy = g.floorAt(px + dx, dz); const d = new Dancer(g, px + dx, dz, fy > -50 ? fy : 0, k % 2 ? 'f' : 'm', 3000 + k); d.labDancer = true; g.actors.push(d); });
      for (const [t, dx, dz] of foes) { const e = g.spawnEnemy(t, 1); e.x = px + dx; e.z = dz; e.y = g.floorAt(e.x, dz); e.groundY = e.y; e.facing = -1; e.cool = 99; e.think = 99; e.pigCd = 99; e.bombCd = 99; e.chargeCd = 99; e.volleyCd = 99; e.wrapCd = 99; e.atkCd = 99; }
      g.stage.nightclub.setMood(boss ? 'boss' : 'party'); g.stage.nightclub.frenzy = .2;
      const t0 = g.time, w0 = performance.now(); while (g.time - t0 < (boss ? 1.2 : .6) && performance.now() - w0 < 8000) await new Promise(r => setTimeout(r, 30));
      const adv = g.time - t0;
      if (blood && g.stains) {   // (층이 바뀌면 핏자국 맵이 옮겨지며 지워지므로 기다린 뒤에)   // 핏자국 맵에 칠하기 (카페트 위에 보이는지)
        const st = g.stains, bx0 = px + .9, bz0 = key === "stair" ? 1.5 : 1.25, y = g.floorAt(bx0, bz0);
        for (let i = 0; i < 14; i++) { const a = i * 2.399, rr = Math.sqrt(i / 14) * .8; st.add(bx0 + Math.cos(a) * rr, y, bz0 + Math.sin(a) * rr * .5, 1, 1, .4); }
      }
      await new Promise(r => setTimeout(r, 300));
      for (const e of g.enemies) { e.vx = e.vz = 0; }
      if (boss) g.running = false;
      return { x, room: g.stage.club.parts.find(q => x >= q.a && x < q.b)?.room, n: g.enemies.length, stains: g.stains?.n };
    }, { key, x, foes: FOES[key], boss: key === 'apse', blood: BLOOD && key !== 'apse' });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${SP}/carpet_${TAG}_${LITE ? 'lite' : 'hq'}_${key}.png` });
    await page.evaluate(() => { window.__game.running = true; });
    console.log(key, JSON.stringify(r));
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
