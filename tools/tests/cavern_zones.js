// [cvzones] 챕터 6 '대공동' 전투 구역 10개 (js/cavern.js cavernZones·cavernEnter, config.js CAVERN_ZONES) — 무기방 End 키
//  ① 구역 10개, 순서대로, 웨이브 적이 모두 있는 적 · 화물 엘리베이터가 구역 4
//  ② 구역마다 잠김 → 웨이브 적 등장(등장 방식: 경사로 위 왼쪽 / 천장에서 뛰어내림 / 물속에서 일어남) → 처치 → 다음 구역
//  ③ 모든 구역 뒤 끝까지 가면 시험 클리어 / 오류 없음
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(900000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };

  await page.keyboard.press('End'); await page.waitForTimeout(1500);
  const st = await ev(async () => { const g = window.__game, C = await import('./js/config.js');
    const zs = g.stage.zones; return { cavern: !!g.stage.cavern, n: zs.length, names: zs.map(z => z.name), trig: zs.map(z => z.trigger),
      unknown: [...new Set(zs.flatMap(z => z.waves.flat()).filter(t => !C.ENEMIES[t]))], liftIdx: zs.findIndex(z => z === g.stage.cvLifts.find(L => L.def.combat).zone) }; });
  console.log('구역:', JSON.stringify(st));
  check(st.cavern && st.n === 11, `대공동 구역 11개(⑪ 용의 둥지 보스 — [tgdragon]) (${st.n})`);
  check(st.trig.every((t, i) => !i || t > st.trig[i - 1]), '구역이 길 순서대로');
  check(st.unknown.length === 0, `웨이브 적이 모두 있는 적 (${st.unknown})`);
  check(st.liftIdx === 3, `화물 엘리베이터가 구역 4 (${st.liftIdx + 1})`);

  for (let zi = 0; zi < st.n; zi++) {
    await ev(zi => { const g = window.__game, z = g.stage.zones[zi]; g.cavernGo(z.trigger - 1.5); }, zi);
    await page.waitForTimeout(300);
    const shot = [1, 2, 6].includes(zi);
    const r = await ev(async ({ zi, shot }) => { const g = window.__game, p = g.player, z = g.stage.zones[zi], pool = g.stage.cvPool;
      p.x = z.trigger + .5; p.z = 0; p.y = p.groundY = g.floorAt(p.x, 0); p.vx = p.vz = 0; p.invuln = 1e9;
      const t0 = g.time, seen = new Map(), types = new Set(); let locked = false, shotT = null;
      while (g.time - t0 < 120) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp;
        if (g.lock) locked = true;
        for (const e of g.enemies) if (!e.dead) {
          if (!seen.has(e)) { const fy = g.floorAt(e.x, e.z); seen.set(e, { t: g.time, wave: g.lock?.wave ?? -1, air: e.y - fy > 1.5, water: pool.inPool(e.x), down: e.state === 'down', dx: +(e.x - (g.lock?.cx ?? e.x)).toFixed(1), farLow: e.y < fy - 1 }); types.add(e.type); if (shot && shotT == null) shotT = g.time; }
          const s = seen.get(e); if (g.time - s.t > (shot && s.wave === 0 ? 1.6 : .5)) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); }
        }
        if (shot && shotT != null && g.time - shotT > .45 && !window.__shotReq) { window.__shotReq = zi + 1; }
        if (g.zoneIdx > zi && !g.lock) break; }
      const w0 = [...seen.values()].filter(s => s.wave === 0);
      return { done: g.zoneIdx > zi, locked, name: z.name, n: seen.size, types: [...types], t: +(g.time - t0).toFixed(1), enter: z.enter?.[0] ?? null,
        w0: { n: w0.length, air: w0.filter(s => s.air).length, water: w0.filter(s => s.water && s.down).length, left: w0.filter(s => s.dx < 0).length, dx: w0.map(s => s.dx) } };
    }, { zi, shot });
    console.log(` 구역 ${zi + 1} ${r.name}:`, JSON.stringify(r));
    check(r.done && r.locked, `구역 ${zi + 1} ${r.name}: 잠김 → 끝남 (${r.n}마리, ${r.t}초)`);
    if (r.enter === 'drop') check(r.w0.air === r.w0.n && r.w0.n > 0, `구역 ${zi + 1}: 첫 웨이브가 위에서 뛰어내림 (${r.w0.air}/${r.w0.n})`);
    if (r.enter === 'water') check(r.w0.water === r.w0.n && r.w0.n > 0, `구역 ${zi + 1}: 첫 웨이브가 물속에서 일어남 (${r.w0.water}/${r.w0.n})`);
    if (r.enter === 'left') check(r.w0.left === r.w0.n && r.w0.n > 0, `구역 ${zi + 1}: 첫 웨이브가 왼쪽에서 (${r.w0.left}/${r.w0.n})`);
    if (r.enter === 'right') check(r.w0.left === 0 && r.w0.n > 0, `구역 ${zi + 1}: 첫 웨이브가 오른쪽에서 (${r.w0.dx})`);
  }
  // 엔딩 스크린샷용: 등장 순간 (구역 3 천장 · 7 물속) — 따로 다시 잠가서 찍음
  for (const zi of [2, 6]) {
    await ev(zi => { const g = window.__game, z = g.stage.zones[zi]; g.cavernGo(z.trigger - 1.5); const p = g.player; p.x = z.trigger + .5; p.y = p.groundY = g.floorAt(p.x, 0); p.invuln = 1e9; }, zi);
    await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < 6 && !g.enemies.some(e => !e.dead)) await new Promise(r => setTimeout(r, 50)); const t1 = g.time; while (g.time - t1 < .5) await new Promise(r => setTimeout(r, 30)); });
    await page.screenshot({ path: `${SP}/cavern_zones_z${zi + 1}.jpg`, quality: 80 });
  }
  const end = await ev(async () => { const g = window.__game; g.cavernGo(g.stage.zones.at(-1).trigger + 3); for (const e of g.enemies) { e.dead = true; e.remove = true; }
    g.lock = null; g.zoneIdx = g.stage.zones.length; const p = g.player; p.x = g.stage.L - 4; p.y = p.groundY = g.floorAt(p.x, 0); p.invuln = 1e9;
    const t0 = g.time; while (g.time - t0 < 8 && g.lab.trial && g.lab.trialEndT < 0) await new Promise(r => setTimeout(r, 100)); return { endT: g.lab.trialEndT, trial: g.lab.trial }; });
  check(end.endT >= 0 || !end.trial, '모든 구역 뒤 끝까지 가면 시험 클리어');
  console.log('\nerrors', errs.length ? errs : 'none');
  if (errs.length) fails.push(...errs.map(e => 'error: ' + e));
  console.log(fails.length ? 'FAIL\n - ' + fails.join('\n - ') : 'ALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
