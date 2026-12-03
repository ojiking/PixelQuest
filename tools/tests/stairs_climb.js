// [stairs] 나이트클럽 계단탑 오르내리기 검사: 좁은 계단(N.stairs)에서 주인공·펄리수·적이 떨어지거나 끼지 않는지
//  사용: node stairs_climb.js [seeds=5,2,11] [only=0,3]
//  계단마다: 아래 층 뒤 끝(z -4.2)·앞 끝(z 4.5)에서 오른쪽으로 걸어 올라감(적 둘이 뒤따라옴) → 위 층 도착·높이 확인 → 왼쪽으로 걸어 내려옴
//  + 계단 위 적을 옆으로 세게 날려도(넉백·던지기) 계단 폭 안에 남는지 · 내내 아무도 낭떠러지로 떨어지지(fellOut) 않는지
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const SEEDS = (arg('seeds') ?? '5,2,11').split(',').map(Number), ONLY = arg('only')?.split(',').map(Number);   // only=계단 번호들
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(600000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const fails = [];
  const bad = s => { fails.push(s); console.log('FAIL', s); };
  for (const seed of SEEDS) {
    await page.evaluate(s => window.__game.labClub(s), seed); await page.waitForTimeout(500);
    const stairs = await page.evaluate(() => window.__game.stage.club.stairs.map(s => ({ a: s.a, b: s.b, y0: s.y0, y1: s.y1, zone: s.zone, view: s.view })));
    for (const [si, st] of stairs.entries()) for (const z0 of [-4.2, 4.5]) {
      if (ONLY && !ONLY.includes(si)) continue;
      // 준비: 철문 열림 · 주인공(무적)·펄리수·적 둘을 아래 층에 놓음
      await page.evaluate(({ st, z0 }) => { const g = window.__game, p = g.player, b = g.bot;
        for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null; g.zoneIdx = Math.min(g.stage.zones.length - 1, st.zone + 1);
        for (const e of g.enemies) { e.dead = true; e.remove = true; }
        const put = (a, x, z) => { a.x = x; a.z = z; a.y = g.floorAt(x, z); a.groundY = a.y; a.vx = a.vy = a.vz = 0; a.fellOut = false; a.grounded = true; if (a.state !== 'idle') a.setState?.('idle'); };
        put(p, st.a - 3.2, z0); p.hp = p.maxHp; p.invuln = 1e9; g.camX = p.x; g.camY = p.y;
        put(b, st.a - 4.6, Math.max(-4, Math.min(4.5, -z0 * .5)));
        g.lab.attack = false;
        window.__st = { fell: [], minZ: 9, maxZ: -9, stuck: 0, lastX: p.x };
        for (const [k, dz] of [[0, -1.5], [1, 1.5]]) { const e = g.spawnEnemy('grunt', 1); put(e, st.a - 6 - k, dz); e.__climb = true; }
      }, { st, z0 });
      await page.keyboard.down('ArrowRight');
      const up = await page.evaluate(async st => { const g = window.__game, p = g.player, S = window.__st, t0 = g.time;
        let lastT = g.time;
        while (g.time - t0 < 9 && p.x < st.b + 2.5) {
          await new Promise(r => setTimeout(r, 40));
          for (const a of [p, g.bot, ...g.enemies.filter(e => e.__climb)]) {
            if (a.fellOut) S.fell.push(a === p ? 'hero' : a === g.bot ? 'bot' : 'enemy');
            if (a.x > st.a + 1 && a.x < st.b - 1) { S.minZ = Math.min(S.minZ, a.z); S.maxZ = Math.max(S.maxZ, a.z); if (a.z < .1 || a.z > 2.9) S.out = (S.out ?? []).concat(`${a === p ? 'hero' : a === g.bot ? 'bot' : a.type}:${a.state} x${a.x.toFixed(2)} z${a.z.toFixed(2)}`).slice(-4); const fb = g.stage.floorBase(a.x); if (a.y < fb - .6) S.fell.push('below ' + (a === p ? 'hero' : a.type ?? 'bot') + ' y' + (a.y - fb).toFixed(2)); }
          }
          if (g.time - lastT > 1.2) { if (p.x - S.lastX < .3) S.stuck++; S.lastX = p.x; lastT = g.time; }
        }
        return { x: p.x, y: p.y, fb: g.stage.floorBase(p.x), out: S.out, z: p.z, t: g.time - t0, fell: [...new Set(S.fell)], minZ: S.minZ, maxZ: S.maxZ, stuck: S.stuck };
      }, st);
      await page.keyboard.up('ArrowRight');
      // 펄리수·적이 따라 올라오는지 (2.5초 더 기다림, 주인공은 위 층에 서 있음)
      const follow = await page.evaluate(async st => { const g = window.__game, t0 = g.time; while (g.time - t0 < 2.5) await new Promise(r => setTimeout(r, 40));
        const es = g.enemies.filter(e => e.__climb && !e.dead);
        return { bot: { x: g.bot.x, y: g.bot.y, fell: g.bot.fellOut }, enemies: es.map(e => ({ x: e.x, y: e.y, z: e.z, fell: e.fellOut })) }; }, st);
      const tag = `seed ${seed} stair#${si}${st.view ? '(view)' : ''} z0=${z0}`;
      console.log(tag, 'up', JSON.stringify(up), 'follow', JSON.stringify(follow));
      if (up.x < st.b + 2) bad(`${tag}: 주인공이 위 층에 못 닿음 x=${up.x.toFixed(2)} (계단 끝 ${st.b})`);
      if (Math.abs(up.y - up.fb) > .05 || up.y < st.y1 - .05) bad(`${tag}: 위 층 바닥에 서 있지 않음 y=${up.y.toFixed(2)} (바닥 ${up.fb.toFixed(2)}, 층 ${st.y1})`);
      if (up.fell.length) bad(`${tag}: 떨어짐 ${up.fell.join(',')}`);
      if (up.stuck) bad(`${tag}: 주인공이 계단에서 멈춤 (${up.stuck}회)`);
      if (up.minZ < 0.1 || up.maxZ > 2.9) bad(`${tag}: 계단 폭 밖 z ${up.minZ.toFixed(2)}~${up.maxZ.toFixed(2)}`);
      if (follow.bot.fell || follow.bot.x < st.a + (st.b - st.a) * .5) bad(`${tag}: 펄리수가 못 따라옴 x=${follow.bot.x.toFixed(2)}`);
      if (follow.enemies.some(e => e.fell)) bad(`${tag}: 적이 떨어짐`);
      if (follow.enemies.length && Math.max(...follow.enemies.map(e => e.x)) < st.a + 3) bad(`${tag}: 적이 계단을 못 오름 x=${follow.enemies.map(e => e.x.toFixed(1)).join(',')}`);
      if (z0 > 0) continue;
      // 내려가기
      await page.keyboard.down('ArrowLeft');
      const down = await page.evaluate(async st => { const g = window.__game, p = g.player, t0 = g.time; let fell = false, minY = 99;
        for (const e of g.enemies) { e.dead = true; e.remove = true; }
        while (g.time - t0 < 9 && p.x > st.a - 2) { await new Promise(r => setTimeout(r, 40)); if (p.fellOut) fell = true; if (p.x > st.a + 1 && p.x < st.b - 1) minY = Math.min(minY, p.y - g.stage.floorBase(p.x)); }
        return { x: p.x, y: p.y, fb: g.stage.floorBase(p.x), fell, minY }; }, st);
      await page.keyboard.up('ArrowLeft');
      console.log(tag, 'down', JSON.stringify(down));
      if (down.x > st.a - 1.5 || Math.abs(down.y - down.fb) > .05 || down.y > st.y0 + 1 || down.fell || down.minY < -.6) bad(`${tag}: 내려오기 실패 ${JSON.stringify(down)}`);
      // 넉백·던지기: 계단 가운데의 적을 앞뒤로 세게 날림
      const kb = await page.evaluate(async st => { const g = window.__game, out = [];
        for (const [vz, vx] of [[-16, 3], [16, -2], [-9, 12]]) {
          const e = g.spawnEnemy('grunt', 1), x = (st.a + st.b) / 2; e.x = x; e.z = 1.5; e.y = g.floorAt(x, 1.5) + .01; e.groundY = e.y; e.cool = 99;
          e.setState('down'); e.downT = 0; e.vx = vx; e.vz = vz; e.vy = 6; e.flung = { owner: g.player, hit: new Set() }; e.liftOff();
          const t0 = g.time, r0 = performance.now(); while (g.time - t0 < 1.2 && performance.now() - r0 < 30000) await new Promise(r => setTimeout(r, 40));
          out.push({ z: e.z, dy: e.y - g.stage.floorBase(e.x), fell: !!e.fellOut, x: e.x, gt: +(g.time - t0).toFixed(2), paused: !!g.paused, st: g.state ?? null }); e.dead = true; e.remove = true;
        }
        return out; }, st);
      console.log(tag, 'knock', JSON.stringify(kb));
      for (const k of kb) if (k.fell || k.dy < -.6 || ((k.x > st.a + 1 && k.x < st.b - 1) && (k.z < .1 || k.z > 2.9))) bad(`${tag}: 날아간 적이 계단 밖 ${JSON.stringify(k)}`);
    }
  }
  await page.screenshot({ path: `${SP}/stairs_climb_last.png` });
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? `FAIL (${fails.length})` : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
