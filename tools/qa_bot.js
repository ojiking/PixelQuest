// QA용 자동 플레이 봇: '가장 가까운 적에게 다가가 공격(J)만 연타'하는 단순한 플레이로 여러 판을 돌려 재미 신호를 잼.
// (생각 없이 이기는지 / 어디서 막히는지 / 늘어지는 구간은 없는지 / 쓰는 기술이 한쪽으로 쏠리는지)
// 실행: NODE_PATH=$(npm root -g) node tools/qa_bot.js [판 수=3] [판당 최대 실제 초=360]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const RUNS = +(process.argv[2] || 3), LIMIT = +(process.argv[3] || 360);
(async () => {
  const browser = await chromium.launch();
  const all = [];
  for (let r = 0; r < RUNS; r++) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
    // 봇 + 기록 장치 (게임 안에서 매 프레임)
    await page.evaluate(() => {
      const g = window.__game, inp = g.input, log = window.__qa = { zones: [], attacks: {}, hurt: 0, downs: 0, kills0: 0, idleWalk: 0, stages: [], deaths: 0, taunts: 0, gore: 0, hpMin: 999, maxGap: 0, lastKillT: 0, bossT: null };
      let zone = null, zStart = 0, zHp = 0;
      const sa = g.player.startAttack.bind(g.player); g.player.startAttack = k => { log.attacks[k] = (log.attacks[k] || 0) + 1; return sa(k); };
      const gb = g.goreBonus.bind(g); g.goreBonus = (v, k) => { log.gore++; return gb(v, k); };
      const tn = g.tauntNear.bind(g); g.tauntNear = (p, f) => { const ok = tn(p, f); if (ok) log.taunts++; return ok; };
      let lastJ = 0, lastHp = g.player.hp, lastKills = 0;
      setInterval(() => {
        const p = g.player; if (!g.running || !p || p.state === 'ko') { inp.down.clear(); return; }
        if (p.hp < lastHp) log.hurt += lastHp - p.hp; lastHp = p.hp; log.hpMin = Math.min(log.hpMin, p.hp);
        if (p.state === 'down' && !p.__wasDown) log.downs++; p.__wasDown = p.state === 'down';
        if (g.run.kills > lastKills) { log.maxGap = Math.max(log.maxGap, g.time - log.lastKillT); log.lastKillT = g.time; lastKills = g.run.kills; }
        if (g.lock && g.lock !== zone) { zone = g.lock; zStart = g.time; zHp = p.hp; }
        if (!g.lock && zone) { log.zones.push({ t: +(g.time - zStart).toFixed(1), dmg: zHp - p.hp, boss: !!zone.zone.boss }); zone = null; }
        const foes = g.enemies.filter(e => !e.dead && !e.remove && !e.hidden && Math.abs(e.x - p.x) < 14);
        inp.down.clear();
        if (!foes.length) { inp.down.add('KeyD'); log.idleWalk += 1 / 60; return; }
        const e = foes.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
        const dx = e.x - p.x, dz = e.z - p.z;
        if (Math.abs(dx) > 1.1) inp.down.add(dx > 0 ? 'KeyD' : 'KeyA'); else if (Math.sign(dx) !== p.facing) inp.down.add(dx > 0 ? 'KeyD' : 'KeyA');
        if (Math.abs(dz) > .3) inp.down.add(dz > 0 ? 'KeyS' : 'KeyW');
        const now = performance.now();
        if (Math.abs(dx) < 1.6 && Math.abs(dz) < .5 && now - lastJ > 140) { inp.just.add('KeyJ'); lastJ = now; }
      }, 16);
    });
    // 결과 화면·특성 고르기·아지트는 넘김 (Enter / 1). 판이 끝나면(쓰러짐) 멈춤
    const t0 = Date.now(); let ended = 'time';
    while (Date.now() - t0 < LIMIT * 1000) {
      await page.waitForTimeout(700);
      const st = await page.evaluate(() => { const g = window.__game, sc = document.getElementById('screen'); return { txt: sc.textContent.slice(0, 40), cls: sc.className, ch: g.run?.chapter, stage: g.run?.stage, running: g.running, hp: g.player?.hp, ko: g.player?.state === 'ko' }; });
      if (/결과|런 종료|쓰러|GAME OVER|기록/.test(st.txt) && !st.running && st.ko) { ended = 'death'; break; }
      if (/perk|특성/.test(st.cls + st.txt)) await page.keyboard.press('Digit1');
      else if (st.cls.includes('bossintro')) {}
      else if (!st.cls.includes('hidden') && st.txt) await page.keyboard.press('Enter');
      if ((st.ch || 1) >= 3) { ended = 'chapter3'; break; }
    }
    const res = await page.evaluate(() => { const g = window.__game, q = window.__qa; return { ...q, kills: g.run.kills, gold: Math.floor(g.run.scrap), chapter: g.run.chapter, stage: g.run.stage, gameTime: +g.time.toFixed(0), hpNow: g.player.hp }; });
    res.ended = ended; res.errors = errs.slice(0, 3);
    all.push(res);
    console.log(`판 ${r + 1}: 끝 ${ended} · 챕터 ${res.chapter} 스테이지 ${res.stage + 1} · 처치 ${res.kills} · 받은 피해 ${res.hurt} · 최저 체력 ${res.hpMin} · 넘어짐 ${res.downs} · 구역 ${res.zones.length}개`);
    await page.close();
  }
  fs.writeFileSync(path.join(__dirname, 'tests/out/qa_bot_result.json'), JSON.stringify(all, null, 1));
  await browser.close();
})();
