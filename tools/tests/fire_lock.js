// [firelock] 용 브레스에 갇히지 않는지: 하늘 브레스·땅 브레스 안에서 ① 서 있을 때 움찔 비율 ② 아래(S)로 걸어 빠져나오는 시간·받은 피해
// fireLock 끔(예전)·켬(지금)을 같은 조건으로 비교. 무기방 무적 끔(실제 피해)
// 2026-12-11: 한 번 데일 때 깎이는 양 상한(TGD.fireLock.cap)도 — 본 게임 챕터 6 측정: 예전 체력 100 기준 180~230(못 빠져나감) → 지금 25
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node fire_lock.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.evaluate(async () => { window.__TGD = (await import('./js/config.js')).TGD; });
  const run = async (key, on, walk) => {
    if (walk) await page.evaluate(() => {});   // 키는 아래에서
    const setup = await page.evaluate(async ({ key, on }) => {
      const g = window.__game, p = g.player, B = window.__TGD; B.fireLock.on = on;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      g.lab.mortal = true; if (g.bot) g.bot.x = -60;
      g.labTgd(key === 'tgFan');
      const wait = (s, c) => new Promise(res => { const t0 = g.time; const f = () => (c() || g.time - t0 > s) ? res() : setTimeout(f, 25); f(); });
      const drg = () => g.enemies.find(e => e.def?.tgd && !e.dead);
      await wait(8, () => { const d = drg(); return d && (key === 'tgFan' ? d.tg.ph === 'ground' && d.grounded : d.tg.ph === 'sky' && d.tg.t > .5); });
      const d = drg(); if (!d) return { err: 'no dragon' };
      d.cool = 99; if (d.attack) d.endAttack();
      p.setState('idle'); p.vx = p.vz = 0; p.invuln = 0; p.burnT = 0; p.tgFireT = -99; p.tgFireSum = 0; p.tgFireLast = -99; p.tgFire0 = -99; for (const f of (g.tgd?.fires ?? [])) f.t = 0;
      if (key === 'tgFan') { p.x = d.x + d.facing * 4; p.z = d.z; } else { p.x = d.x + d.facing * 6; p.z = .2; }
      p.y = g.floorAt(p.x, p.z); p.hp = p.maxHp = 400; p.facing = -d.facing;
      d.doAttack(key);
      await wait(3, () => d.attackPhase?.() === 'active');
      window.__fl = { d, hp0: p.hp, t0: g.time, hurt: 0, n: 0, out: null };
      return { ok: true };
    }, { key, on });
    if (setup.err) return setup;
    if (walk) await page.keyboard.down('KeyS');
    const r = await page.evaluate(async ({ key }) => {
      const g = window.__game, p = g.player, F = window.__fl, d = F.d, B = window.__TGD;
      await new Promise(res => { const f = () => {
        const act = d.attack?.key === key && d.attackPhase() === 'active';
        if (!act) return res();
        F.n++; if (p.state === 'hurt') F.hurt++;
        const inFan = key === 'tgFan' ? Math.abs(p.z - d.z) > (Math.abs(p.x - d.x) * Math.tan(B.fan.ang) + .6) : Math.abs(p.z - (d.attack.aimZ ?? p.z)) > B.breath.w + .3;
        if (F.out == null && inFan) F.out = g.time - F.t0;
        setTimeout(f, 16); }; f(); });
      p.hp = Math.max(p.hp, 1);
      return { hurt: +(F.hurt / Math.max(1, F.n)).toFixed(2), dmg: Math.round(F.hp0 - p.hp), out: F.out == null ? null : +F.out.toFixed(2), samples: F.n };
    }, { key });
    if (walk) await page.keyboard.up('KeyS');
    await page.waitForTimeout(400);
    return r;
  };
  const res = {};
  for (const key of ['tgBreath', 'tgFan']) for (const on of [false, true]) for (const walk of [false, true]) {
    const r = await run(key, on, walk); res[`${key}_${on ? 'on' : 'off'}_${walk ? 'walk' : 'stand'}`] = r;
    console.log(key, on ? '지금' : '예전', walk ? '아래로 걸어 나감' : '서 있음', JSON.stringify(r));
  }
  const chk = (ok, m) => { if (!ok) fails.push(m); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + m); };
  for (const key of ['tgBreath', 'tgFan']) {
    const st = res[`${key}_on_stand`], w = res[`${key}_on_walk`];
    chk(st && st.hurt < .45, `${key} 서 있어도 움찔이 대부분이 아님 (${st?.hurt})`);
    chk(w && w.out != null, `${key} 아래로 걸어 빠져나옴 (${w?.out}초)`);
  }
  console.log(errs.length ? 'errors ' + errs.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
