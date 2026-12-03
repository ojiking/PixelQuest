// [onscreen] 화면 안에서 싸우기 (2026-12-03 기획 "적들이 화면 바깥에서 노는 느낌 · 돌진에 맞았는데 그냥 밀려남 · 날려지면 보이지 않는 벽에 튕겨 들어오게 · 펄리수도 화면 밖에서 싸우지 않게")
//  1) 나이트클럽 시험 플레이(무기방 O 키)에서 약 60초 싸우며, 화면에 한 번 들어온 살아 있는 적·펄리수가 화면 밖(몸 가운데가 화면 끝 너머)에 있던 시간 비율을 잼
//     (실제 카메라 행렬 g.vp로 투영 — 원근이라 앞쪽일수록 보이는 폭이 좁음)
//  2) 화면 끝에서 날려진 주인공(돼지 박치기·직접 날림)이 보이지 않는 벽에 튕겨 화면 안에 착지
//  3) 애완돼지 박치기: 여러 각도·거리·속도·주인공 상태로 12번 이상 → 닿으면 모두 날아감(넘어짐 + 위로 뜸), 그냥 밀리기만 하는 경우 0
//  스크린샷 out/onscreen_*.png · 인자 'secs=60' (싸움 시간), 'only=ram|bounce|fight'
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const SECS = +((process.argv.find(a => a.startsWith('secs=')) ?? 'secs=60').slice(5));
const ONLY = (process.argv.find(a => a.startsWith('only=')) ?? '').slice(5);
const run = k => !ONLY || ONLY.split(',').includes(k);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(600000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(() => {
    const g = window.__game;
    window.__S = {
      // 화면 가로 위치 (-1 왼쪽 끝 … 1 오른쪽 끝, 몸 가운데 기준)
      ndc(a) { const v = g.vp, x = a.x, y = (a.y || 0) + .9 * (a.scale || 1), z = a.z; const cx = v[0] * x + v[4] * y + v[8] * z + v[12], cw = v[3] * x + v[7] * y + v[11] * z + v[15]; return cx / cw; },
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 20)); } return cond ? !!cond() : true; },
    };
  });

  // ================================================================ 1) 나이트클럽 싸움 — 화면 밖 시간
  if (run('fight')) {
    console.log(`\n[나이트클럽 ${SECS}초 싸움 — 화면 밖에 있던 시간]`);
    await page.keyboard.press('KeyO'); await page.waitForTimeout(800);
    await ev(() => window.__game.labClub(5)); await page.waitForTimeout(800);
    const r = await ev(async (SECS) => {
      const g = window.__game, S = window.__S, p = g.player, inp = g.input;
      const st = { foe: { n: 0, off: 0, edge: 0 }, bot: { n: 0, off: 0, edge: 0, fight: 0, fightOff: 0 }, byType: {}, maxOff: 0, worst: null, zones: 0, types: new Set() };
      let goal = null, goalT = 0, zi = -1;
      const keys = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];
      const t0 = g.time; let last = g.time;
      while (g.time - t0 < SECS) {
        await new Promise(r => setTimeout(r, 30));
        if (g.time === last) continue; last = g.time;
        p.hp = p.maxHp; if (g.bot) g.bot.hp = Math.max(g.bot.hp, g.bot.maxHp * .6);
        // 다음 층으로: 구역이 끝나면 다음 구역 시작점에 세움
        if (!g.lock && g.zoneIdx !== zi && g.zoneIdx < g.stage.zones.length) {
          zi = g.zoneIdx; const z = g.stage.zones[zi]; st.zones++;
          p.x = z.trigger + .5; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vx = p.vz = 0; p.setState('idle');
          g.bot.x = p.x - 1; g.bot.z = .8; g.bot.y = p.y;
        }
        // 주인공 흉내: 가끔 목표 자리를 바꿔 걸어가며(화면 끝 쪽도) 주먹질
        goalT -= 1 / 60;
        if (goalT <= 0 || !goal) { const cx = g.lock?.cx ?? g.camX; goal = { x: cx + (Math.random() * 2 - 1) * (g.viewHalf - 1.2), z: -2.5 + Math.random() * 6.5 }; goalT = 1.2 + Math.random() * 1.6; }
        for (const k of keys) inp.down.delete(k);
        if (['idle', 'walk'].includes(p.state)) {
          if (p.x < goal.x - .3) inp.down.add('KeyD'); else if (p.x > goal.x + .3) inp.down.add('KeyA');
          if (p.z < goal.z - .2) inp.down.add('KeyS'); else if (p.z > goal.z + .2) inp.down.add('KeyW');
          if (Math.random() < .12 && g.enemies.some(e => e.alive && !e.dead && Math.abs(e.x - p.x) < 1.8 && Math.abs(e.z - p.z) < .5)) inp.just.add('KeyJ');
        }
        // 오래 산 적은 정리 (웨이브가 계속 바뀌게 — 보스는 체력만 깎음)
        for (const e of g.enemies) {
          if (e.dead || e.remove) continue;
          e.__age = (e.__age ?? 0) + 1 / 60; st.types.add(e.type);
          const x = S.ndc(e), on = Math.abs(x) < .93;
          if (on) e.__seen = true;   // 화면에 들어왔음 (걸어 들어오기 끝)
          if (e.__seen) {
            const off = Math.abs(x) > 1, bt = st.byType[e.type] ??= { n: 0, off: 0 };
            st.foe.n++; bt.n++; if (off) { st.foe.off++; bt.off++; } if (Math.abs(x) > .93) st.foe.edge++;
            if (Math.abs(x) > st.maxOff) { st.maxOff = Math.abs(x); st.worst = { type: e.type, state: e.state, x: +x.toFixed(2), ex: +e.x.toFixed(1), ez: +e.z.toFixed(1), cam: +g.camX.toFixed(1), atk: e.attack?.key ?? null }; }
          } else e.__unseenT = (e.__unseenT ?? 0) + 1 / 60;
          if (e.__age > (e.isBoss ? 40 : 14)) { if (e.isBoss) e.hp = Math.min(e.hp, 1); e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); }
        }
        // 펄리수
        const b = g.bot;
        if (b && !b.hidden && b.state !== 'ko') {
          const x = S.ndc(b), off = Math.abs(x) > 1;
          st.bot.n++; if (off) st.bot.off++; if (Math.abs(x) > .93) st.bot.edge++;
          if (b.state === 'attack' || (b.target && !b.target.dead)) { st.bot.fight++; if (off) st.bot.fightOff++; }
        }
      }
      for (const k of keys) inp.down.delete(k);
      const walkIn = g.enemies.filter(e => !e.dead && e.__unseenT).map(e => e.__unseenT);
      return { foeOff: +(st.foe.off / Math.max(1, st.foe.n) * 100).toFixed(2), foeEdge: +(st.foe.edge / Math.max(1, st.foe.n) * 100).toFixed(1), botOff: +(st.bot.off / Math.max(1, st.bot.n) * 100).toFixed(2), botFightOff: +(st.bot.fightOff / Math.max(1, st.bot.fight) * 100).toFixed(2),
        samples: st.foe.n, botSamples: st.bot.n, byType: Object.fromEntries(Object.entries(st.byType).map(([k, v]) => [k, +(v.off / Math.max(1, v.n) * 100).toFixed(1)])), worst: st.worst, zones: st.zones, types: [...st.types] };
    }, SECS);
    console.log('  ', JSON.stringify(r));
    await page.screenshot({ path: `${SP}/onscreen_fight.png` });
    check(r.samples > 500, `적 표본이 충분함 (${r.samples})`);
    check(r.foeOff < 2, `화면에 들어온 뒤 적이 화면 밖에 있던 시간 ${r.foeOff}% (목표 거의 0)`);
    check(r.botOff < 2 && r.botFightOff < 2, `펄리수가 화면 밖에 있던 시간 ${r.botOff}% (싸우는 중 ${r.botFightOff}%)`);
  }

  // ================================================================ 3) 애완돼지 박치기 — 닿으면 항상 날아감
  if (run('ram')) {
    console.log('\n[애완돼지 박치기 — 여러 각도·거리·속도·상태]');
    await ev(() => { const g = window.__game; if (g.lab.trial) { g.lab.trial = false; g.lab.club = false; g.labFloors?.(); } });
    await page.waitForTimeout(600);
    await ev(() => { const g = window.__game; if (g.lab.floors) g.labFloors(); });
    await page.waitForTimeout(600);
    const cases = [];
    const sts = ['idle', 'walkTo', 'walkAway', 'attack', 'hurt', 'walkZ', 'dashInto', 'getup'];
    let i = 0;
    for (const rep of [0, 1]) for (const dist of [3.4, 5, 7]) for (const dz of [-.45, 0, .4]) { cases.push({ dist, dz, st: sts[i % sts.length], rage: i % 3 === 1, side: i % 2 ? -1 : 1 }); i++; }
    const res = [];
    for (const c of cases) {
      const r = await ev(async (c) => {
        const g = window.__game, S = window.__S, p = g.player;
        for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); }
        g.ncLog = {}; g.bot.x = -60;
        p.setState('idle'); p.x = 14; p.z = .4; p.y = g.floorAt(14, .4); p.vx = p.vz = p.vy = 0; p.invuln = 0; p.hitstun = 0; p.hp = p.maxHp; p.facing = c.side; p.weapon = null; g.camX = 14;
        g.lab.attack = true; g.lab.count = 0;
        await S.wait(.3);
        const { applyHit } = await import('./js/combat.js');
        const e = g.spawnEnemy('nc_pig', c.side); e.x = p.x + c.side * c.dist; e.z = p.z + c.dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = -c.side; e.entered = true;
        e.mad = true; e.cool = 0; e.chargeCd = 0; if (c.rage) e.enraged = 4;
        // 돌진을 바로 시작
        e.doAttack('ncRam'); e.target = p;
        const inp = g.input; const keys = ['KeyA', 'KeyD', 'KeyW', 'KeyS']; for (const k of keys) inp.down.delete(k);
        const out = { hit: false, launched: false, pushed: 0, vy: 0, rise: 0, states: [] };
        const y0 = p.y; let prevX = p.x, px0 = null, done = false, armed = false, tHit = null;
        const t0 = g.time;
        while (g.time - t0 < 4 && !done) {
          await new Promise(r => setTimeout(r, 16));
          p.hp = Math.max(p.hp, 60);
          const run = e.attack?.run, d = Math.abs(e.x - p.x);
          for (const k of keys) inp.down.delete(k);
          if ((g.ncLog.ramHit || 0) > 0 && !out.hit) { out.hit = true; out.vy = +p.vy.toFixed(1); tHit = g.time; }
          // 상태 만들기 (돼지가 닿기 조금 전 — 빠를수록 일찍)
          if (run && !armed && !out.hit && d < 2.0 + run.v * .1) {
            armed = true; px0 = p.x;
            if (c.st === 'walkTo') inp.down.add(c.side > 0 ? 'KeyD' : 'KeyA');
            if (c.st === 'walkAway') inp.down.add(c.side > 0 ? 'KeyA' : 'KeyD');
            if (c.st === 'walkZ') inp.down.add('KeyS');
            if (c.st === 'attack') inp.just.add('KeyJ');
            if (c.st === 'hurt') applyHit(g, p, { attacker: null, dmg: 1, knock: .5, dir: -c.side, zone: 'mid', sever: 0, hitstun: .4, hitstop: 0, shake: 0 });
            if (c.st === 'dashInto') { p.facing = c.side; p.invuln = .16; p.vx = c.side * 9; }
            if (c.st === 'getup') { p.setState('getup'); }
          }
          if (armed && c.st === 'walkTo') inp.down.add(c.side > 0 ? 'KeyD' : 'KeyA');
          if (armed && c.st === 'walkAway') inp.down.add(c.side > 0 ? 'KeyA' : 'KeyD');
          if (armed && c.st === 'walkZ') inp.down.add('KeyS');
          if (!out.states.includes(p.state)) out.states.push(p.state);
          if ((g.ncLog.ramHit || 0) > 0 && !out.hit) { out.hit = true; out.vy = +p.vy.toFixed(1); tHit = g.time; }
          if (p.state === 'down') { out.rise = Math.max(out.rise, p.y - y0); if (p.vy > 4 || out.rise > .8) out.launched = true; }
          // 맞지 않았는데 돼지에게 밀려난 거리 (돼지가 지나가는 방향으로)
          if (armed && !out.hit && p.state !== 'down' && Math.abs(e.x - p.x) < 1.1 && Math.abs(e.z - p.z) < .45 && c.st !== 'walkAway') out.pushed += Math.max(0, (p.x - prevX) * -c.side);   // 돼지에 붙어 같은 방향으로 끌려감
          prevX = p.x;
          if (!e.attack && (out.hit || g.time - t0 > 1.2)) done = true;
        }
        // 밀림: 돼지 진행 방향(-side)으로 주인공이 움직인 거리 (맞지 않은 동안)
        for (const k of keys) inp.down.delete(k);
        out.contact = out.hit || out.pushed > .4;
        out.passed = !out.hit && (e.x - p.x) * c.side < 0;
        e.dead = true; e.remove = true;
        return out;
      }, c);
      res.push({ ...c, ...r });
      console.log('  ', JSON.stringify({ ...c, hit: r.hit, launched: r.launched, vy: r.vy, rise: +r.rise.toFixed(2), pushed: +r.pushed.toFixed(2), passed: r.passed, states: r.states.join('→') }));
      if (c === cases[4] && r.launched) { /* 찍기는 따로 */ }
    }
    const normal = res.filter(r => !['dashInto', 'getup'].includes(r.st));
    const launched = normal.filter(r => r.hit && r.launched).length;
    const pushedOnly = res.filter(r => !r.hit && r.pushed > .4);
    check(res.length >= 10, `박치기 ${res.length}번`);
    check(launched === normal.length, `보통 상태에서 닿으면 모두 날아감 (${launched}/${normal.length})`);
    check(pushedOnly.length === 0, `맞지 않고 밀리기만 한 경우 ${pushedOnly.length}번 (${pushedOnly.map(r => r.st).join(',')})`);
    // 스크린샷: 날아가는 순간
    await ev(async () => { const g = window.__game, S = window.__S, p = g.player; for (const e of g.enemies) { e.dead = true; e.remove = true; } g.ncLog = {}; p.setState('idle'); p.x = 14; p.z = .3; p.vx = 0; p.invuln = 0; g.camX = 14;
      const e = g.spawnEnemy('nc_pig', 1); e.x = 19; e.z = .3; e.y = g.floorAt(19, .3); e.groundY = e.y; e.facing = -1; e.mad = true; e.entered = true; e.doAttack('ncRam'); e.target = p;
      await S.wait(3, () => p.state === 'down' && p.vy < 4 && p.y > (p.groundY ?? 0) + .6); g.running = false; });
    await page.waitForTimeout(80); await page.screenshot({ path: `${SP}/onscreen_ram_launch.png` }); await ev(() => { window.__game.running = true; });
  }

  // ================================================================ 2) 화면 끝 보이지 않는 벽
  if (run('bounce')) {
    console.log('\n[화면 끝에서 날려짐 → 보이지 않는 벽에 튕겨 들어옴]');
    await page.keyboard.press('KeyO'); await page.waitForTimeout(600);
    await ev(() => window.__game.labClub(5)); await page.waitForTimeout(800);
    // 1층 구역이 잠길 때까지
    await ev(async () => { const g = window.__game, S = window.__S, p = g.player, z = g.stage.zones[0]; p.x = z.trigger + .5; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; await S.wait(4, () => !!g.lock); await S.wait(1.2); });
    const cases = [{ how: 'hit', dir: 1, z: 0 }, { how: 'hit', dir: -1, z: 3.6 }, { how: 'hit', dir: 1, z: 4.4 }, { how: 'ram', dir: 1, z: .5 }, { how: 'ram', dir: -1, z: 2.5 }];
    const res = [];
    for (const c of cases) {
      const r = await ev(async (c) => {
        const g = window.__game, S = window.__S, p = g.player, { applyHit } = await import('./js/combat.js');
        for (const e of g.enemies) { e.hp = 1e6; e.cool = 99; e.think = 99; if (e.state === 'attack') e.interrupt?.(); }   // 구역 적은 멀리서 가만히
        for (const e of g.enemies) { e.x = g.lock.cx - c.dir * 4; }
        g.bot.cool = 99; g.bot.x = g.lock.cx - c.dir * 5; g.bot.think = 99; g.bot.target = null;   // 펄리수가 돼지를 치지 않게
        const cx = g.lock.cx, h = g.viewHalf;
        p.setState('idle'); p.invuln = 0; p.hp = p.maxHp; p.z = c.z; p.x = cx + c.dir * (c.how === 'ram' ? h - 3.2 : h - 2.2); p.y = g.floorAt(p.x, p.z); p.groundY = p.y; p.vx = p.vz = 0;
        await S.wait(.25);
        let pig = null;
        if (c.how === 'hit') applyHit(g, p, { attacker: null, dmg: 1, knock: 13, dir: c.dir, zone: 'mid', knockdown: true, launch: 7, sever: 0, hitstop: 0, shake: 0 });
        else { g.ncLog = {}; pig = g.spawnEnemy('nc_pig', -c.dir); pig.x = p.x - c.dir * 4.5; pig.z = p.z; pig.y = g.floorAt(pig.x, pig.z); pig.groundY = pig.y; pig.facing = c.dir; pig.mad = true; pig.entered = true; pig.doAttack('ncRam'); pig.target = p; }
        let maxNdc = 0, flipped = false, shotT = null, hit = c.how === 'hit';
        const t0 = g.time;
        while (g.time - t0 < 3.5) {
          await new Promise(r => setTimeout(r, 16));
          if (!hit && (g.ncLog.ramHit || 0) > 0) hit = true;
          const n = S.ndc(p); maxNdc = Math.max(maxNdc, n * c.dir);
          if (hit && p.vx * c.dir < -.5 && p.state === 'down') flipped = true;
          if (hit && p.state === 'down' && p.grounded && g.time - t0 > .6) break;
        }
        if (pig) { pig.dead = true; pig.remove = true; }
        const n = S.ndc(p);
        return { log: JSON.stringify(g.ncLog), hit, maxNdc: +maxNdc.toFixed(3), endNdc: +n.toFixed(3), flipped, x: +p.x.toFixed(2), cx: +cx.toFixed(2), bounce: g.onscreenLog?.bounce ?? 0 };
      }, c);
      res.push({ ...c, ...r });
      console.log('  ', JSON.stringify({ ...c, ...r }));
    }
    for (const r of res) check(r.hit && r.maxNdc < 1 && Math.abs(r.endNdc) < 1 && r.flipped, `${r.how} dir ${r.dir} z ${r.z}: 화면 끝을 넘지 않고(최대 ${r.maxNdc}) 튕겨 들어옴(${r.flipped ? '튕김' : '안 튕김'}) → 화면 안 착지 (${r.endNdc})`);
    // 스크린샷: 벽에 튕긴 순간
    await ev(async () => { const g = window.__game, S = window.__S, p = g.player, { applyHit } = await import('./js/combat.js'); const cx = g.lock.cx, h = g.viewHalf;
      p.setState('idle'); p.invuln = 0; p.z = 1; p.x = cx + h - 2.4; p.y = g.floorAt(p.x, p.z); p.vx = 0; await S.wait(.3);
      const b0 = g.onscreenLog?.bounce ?? 0;
      applyHit(g, p, { attacker: null, dmg: 1, knock: 13, dir: 1, zone: 'mid', knockdown: true, launch: 7, sever: 0, hitstop: 0, shake: 0 });
      await S.wait(2, () => (g.onscreenLog?.bounce ?? 0) > b0); await S.wait(.06); g.running = false; });
    await page.waitForTimeout(80); await page.screenshot({ path: `${SP}/onscreen_bounce.png` }); await ev(() => { window.__game.running = true; });
  }

  console.log('\nerrors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
