// [nightclub] 지옥 나이트클럽 시험 플레이(무기방 O 키): 무작위 방 조립 배치 여러 개(시드)를 끝까지 지나 '시험 클리어' 후 무기방 마당으로 돌아가는지
//  '사망유희'식 탑: 1층부터 층마다 구역(러시 + 층 주인) → 깨면 계단 철문이 열림(싸우는 중엔 닫힘) → 계단을 직접 걸어 올라 다음 층 높이에 도착 → 꼭대기 = 앱스 보스 방
//  걷는 길이 뒤로 넓어짐(LANE -4.4) → 무기방으로 돌아가면 원래대로(-3.2) / 잠기면 조명 '경보', 보스 층은 '보스'(흰 역광), 풀리면 '파티' / 런웨이 층은 무대 위 / 층 주인 등장 때 조명이 모임 / 바깥 풍경 계단 1개 이상
//  관객: 길 가장자리에 춤추는 관객(팀 neutral)이 있고 적 목록에 없음, 살아 있어도 구역이 끝남 / 주인공이 죽이면 골드 + 숨은 집계(run.stat.innocents) — 처치 수·화면엔 안 나옴,
//   적이 죽이면 집계 없음 / 맞으면 경련하고 다시 춤 / 머리가 날아가면 몇 박자 더 춤
//  전기 바닥: 주인공이 감전돼 경직(hurt) / 쓰러지면 같은 배치로 처음부터 / 페이지 오류 없음. 스크린샷 out/club_trial_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const SEEDS = (process.argv.find(a => a.startsWith('seeds=')) ?? 'seeds=2,5,7').slice(6).split(',').map(Number);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(300000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const wait = s => ev(async s => { const g = window.__game, t0 = g.time; while (g.time - t0 < s) await new Promise(r => setTimeout(r, 40)); }, s);
  // 걷는 길 뒤 끝 재기: 뒤로 걸어가 멈춘 z
  const backZ = () => ev(async () => { const g = window.__game, p = g.player; p.z = -2.5; const t0 = g.time; while (g.time - t0 < 1.2) { p.vz = -4; p.vx = 0; await new Promise(r => setTimeout(r, 30)); } return +p.z.toFixed(2); });
  // 무기방 O 키로 시작되는지
  await page.keyboard.press('KeyO'); await page.waitForTimeout(1200);
  const k0 = await ev(() => ({ trial: window.__game.lab.trial, club: !!window.__game.stage.club, seed: window.__clubSeed }));
  console.log('O 키:', JSON.stringify(k0));
  if (!k0.trial || !k0.club || k0.seed == null) fails.push('O 키로 나이트클럽 시험 플레이가 시작되지 않음');
  for (const seed of SEEDS) {
    await ev(seed => window.__game.labClub(seed), seed); await page.waitForTimeout(800);
    const st0 = await ev(() => { const g = window.__game, c = g.stage.club, el = g.stage.elev, bad = [];
      if (c.seq[0] !== 'narthex' || c.seq[1] !== 'nave' || c.seq[c.seq.length - 1] !== 'apse') bad.push('1층·꼭대기 순서');
      if (c.stairs.length !== g.stage.zones.length - 1) bad.push('계단 수 ≠ 층 수 - 1');
      for (let x = -3; x < c.L; x += .1) if (Math.abs(el(x + .1) - el(x)) > .12) { bad.push('바닥 끊김 ' + x.toFixed(1)); break; }
      return { seed: window.__clubSeed, seq: c.seq.join(','), L: c.L, zones: g.stage.zones.length, grates: c.grates.length, views: c.stairs.filter(s => s.view).length, trial: g.lab.trial, bad, mood: g.stage.nightclub.mood }; });
    console.log(`\n=== 배치 #${seed}:`, JSON.stringify(st0));
    if (!st0.trial || st0.seed !== seed || st0.zones < 5) fails.push(`#${seed}: 시험 플레이가 시작되지 않음`);
    st0.bad.forEach(b => fails.push(`#${seed}: ${b}`));
    if (st0.mood !== 'party') fails.push(`#${seed}: 처음 조명이 파티가 아님`);
    if (st0.views < 1) fails.push(`#${seed}: 바깥 풍경 계단이 없음`);
    const bz = await backZ();
    if (bz > -4.2) fails.push(`#${seed}: 걷는 길이 뒤로 넓어지지 않음 (${bz})`);
    for (let zi = 0; zi < st0.zones; zi++) {
      // 위층: 아래 층을 깼으면 철문이 열려 있고, 계단을 직접 걸어 올라가면 그 층 높이에 도착
      if (zi > 0) {
        const st = await ev(zi => { const g = window.__game, s = g.stage.club.stairs[zi - 1], gt = g.stage.nightclub.gates[zi - 1], p = g.player; p.x = s.a - .6; p.z = .3; p.y = g.floorAt(p.x, .3); p.groundY = p.y; p.vx = 0; return { a: s.a, b: s.b, y0: s.y0, y1: s.y1, open: +gt.open.toFixed(2) }; }, zi);
        await page.keyboard.down('KeyD');
        const cl = await ev(async st => { const g = window.__game, p = g.player, t0 = g.time; let maxY = p.y; while (g.time - t0 < 12 && p.x < st.b + 1.5) { await new Promise(r => setTimeout(r, 40)); p.hp = p.maxHp; maxY = Math.max(maxY, p.y); for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } } return { x: +p.x.toFixed(1), y: +p.y.toFixed(2), camY: +(g.camY ?? 0).toFixed(1), t: +(g.time - t0).toFixed(1) }; }, st);
        await page.keyboard.up('KeyD');
        console.log(` 계단 ${zi}:`, JSON.stringify({ ...st, ...cl }));
        if (st.open < .99) fails.push(`#${seed}: 층 ${zi}을 깼는데 계단 철문이 안 열림`);
        if (cl.x < st.b + 1 || Math.abs(cl.y - st.y1) > .1) fails.push(`#${seed}: 계단을 걸어 올라 층 ${zi + 1}에 도착하지 못함 (${cl.x}, ${cl.y})`);
      }
      const r = await ev(async zi => { const g = window.__game, p = g.player, z = g.stage.zones[zi], gt = g.stage.nightclub.gates[zi];
        if (p.x < z.trigger + .5) { p.x = z.trigger + .5; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vx = 0; p.vz = 0; }
        const t0 = g.time; let moodLock = null, types = new Set(), heroY = null, dancers = 0, inEnemies = 0, gateLocked = null, focus = false;
        while (g.time - t0 < 90) { await new Promise(r => setTimeout(r, 70)); p.hp = p.maxHp;
          if (g.lock && moodLock == null && g.time - t0 > .8) { moodLock = g.stage.nightclub.mood; heroY = +p.y.toFixed(2); dancers = g.actors.filter(a => a.neutral && !a.dead).length; inEnemies = g.enemies.filter(e => e.neutral).length; gateLocked = gt ? +gt.open.toFixed(2) : null; }
          if (g.stage.nightclub.focus) focus = true;
          for (const e of g.enemies) if (!e.dead) { types.add(e.type); if (!e.isBoss || g.time - t0 > 2) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); } }
          if (g.zoneIdx > zi && !g.lock) break; }
        const t1 = g.time; while (g.time - t1 < 2.2) await new Promise(r => setTimeout(r, 50));
        return { done: g.zoneIdx > zi, boss: z.boss, room: z.room, floor: z.floor, master: z.master, moodLock, moodAfter: g.stage.nightclub?.mood, heroY, floorY: g.stage.club.parts.find(q => z.cx >= q.a && z.cx < q.b)?.y, types: [...types], dancers, inEnemies, gateLocked, gateAfter: gt ? +gt.open.toFixed(2) : null, focus }; }, zi);
      console.log(` 층 ${zi + 1}:`, JSON.stringify(r));
      if (!r.done) fails.push(`#${seed}: 층 ${zi + 1} 구역이 끝나지 않음`);
      if (r.floor !== zi) fails.push(`#${seed}: 층 번호가 순서대로가 아님`);
      if (r.moodLock !== (r.boss ? 'boss' : 'alarm')) fails.push(`#${seed}: 층 ${zi + 1} 잠김 조명이 ${r.moodLock}`);
      if (r.done && !r.boss && r.moodAfter !== 'party') fails.push(`#${seed}: 층 ${zi + 1} 끝난 뒤 조명이 파티로 안 돌아감`);
      if (r.room === 'runway' && Math.abs(r.heroY - r.floorY - .9) > .05) fails.push(`#${seed}: 런웨이 층인데 무대 위가 아님 (${r.heroY})`);
      else if (r.room !== 'runway' && Math.abs(r.heroY - r.floorY) > .05) fails.push(`#${seed}: 층 ${zi + 1} 높이가 아님 (${r.heroY} / ${r.floorY})`);
      if (r.inEnemies) fails.push(`#${seed}: 관객이 적 목록에 들어감`);
      if (!r.boss && r.gateLocked !== 0) fails.push(`#${seed}: 층 ${zi + 1} 싸우는 중에 계단 철문이 열려 있음`);
      if (!r.boss && r.gateAfter < .99) fails.push(`#${seed}: 층 ${zi + 1}을 깬 뒤 철문이 안 열림`);
      if (r.master && (!r.types.includes(r.master) || !r.focus)) fails.push(`#${seed}: 층 ${zi + 1} 층 주인(${r.master}) 등장·조명 모임 없음`);
      if (r.boss !== (zi === st0.zones - 1) || (r.boss && r.room !== 'apse')) fails.push(`#${seed}: 꼭대기 층이 보스 방이 아님`);
      if (r.boss && !r.types.includes('queen')) fails.push(`#${seed}: 보스 층에 보스(여왕)가 안 나옴`);   // [queen]
      if (zi === 0 && r.dancers < 1) fails.push(`#${seed}: 1층에 관객이 없음`);
      if (zi === 0) await page.screenshot({ path: `${SP}/club_trial_${seed}_f1.png` });
    }
    const end = await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < 6 && g.lab.trial) await new Promise(r => setTimeout(r, 100)); return { trial: g.lab.trial, club: !!g.stage.club, floors: g.lab.floors, zones: g.stage.zones.length }; });
    console.log(' 끝:', JSON.stringify(end));
    if (end.trial || end.club || end.floors || end.zones) fails.push(`#${seed}: 시험 클리어 뒤 무기방 마당으로 돌아가지 않음`);
    const bz2 = await backZ();
    if (Math.abs(bz2 + 3.2) > .05) fails.push(`#${seed}: 무기방으로 돌아간 뒤 걷는 길 뒤 끝이 원래대로 아님 (${bz2})`);
  }
  // 관객: 주인공이 죽이면 골드·숨은 집계, 적이 죽이면 집계 없음, 처치 수엔 안 셈 / 맞으면 경련 뒤 다시 춤 / 머리 없는 몸이 더 춤
  await ev(seed => window.__game.labClub(seed), SEEDS[0]); await page.waitForTimeout(600);
  const cr = await ev(async () => { const g = window.__game, p = g.player; for (const z of g.stage.zones) z.trigger = 1e9;
    p.x = 22; p.z = 0; p.y = g.floorAt(22, 0); p.groundY = p.y; g.camX = 22;
    let t0 = g.time; while (g.time - t0 < 1) await new Promise(r => setTimeout(r, 40));
    const ds = g.actors.filter(a => a.neutral && !a.dead);
    if (ds.length < 3) return { n: ds.length };
    const kills0 = g.run.kills, scrap0 = g.run.scrap, inn0 = g.run.stat.innocents ?? 0;
    // 맞음 → 경련 → 다시 춤
    const d0 = ds[0]; const { applyHit } = await import('./js/combat.js');
    applyHit(g, d0, { attacker: p, dmg: 1, knock: 1, dir: 1, zone: 'mid', knockdown: false, sever: 0, hitstop: 0, shake: 0 });
    const hurt = d0.state, wr = d0.writheT > 0;
    t0 = g.time; while (g.time - t0 < 1.2) await new Promise(r => setTimeout(r, 40));
    const back = d0.state;
    // 주인공이 죽임
    ds[1].hp = 0; g.kill(ds[1], { attacker: p, dir: 1, knock: 3 });
    const inn1 = g.run.stat.innocents ?? 0, scrap1 = g.run.scrap, kills1 = g.run.kills;
    // 적이 죽임
    ds[2].hp = 0; g.kill(ds[2], { attacker: { team: 'enemy' }, dir: 1, knock: 3 });
    const inn2 = g.run.stat.innocents ?? 0;
    // 머리가 날아간 몸 (있으면)
    let hl = null; const d3 = ds[3];
    if (d3) { d3.hp = 0; g.kill(d3, { attacker: null, dir: 1, knock: 2, headless: true }); const s = d3.state; t0 = g.time; while (g.time - t0 < .6) await new Promise(r => setTimeout(r, 40)); hl = { s, after: d3.state }; }
    const text = document.body.innerText;
    return { n: ds.length, hurt, wr, back, inn: [inn0, inn1, inn2], scrap: [scrap0, scrap1], kills: [kills0, kills1], hl, leak: /innocent|무고|민간/.test(text), frenzy: +g.stage.nightclub.frenzy.toFixed(2) }; });
  console.log('관객:', JSON.stringify(cr));
  if (cr.n < 3) fails.push('관객이 너무 적음');
  else {
    if (cr.hurt !== 'hurt' || !cr.wr) fails.push('관객이 맞아도 경련하지 않음');
    if (cr.back !== 'dance') fails.push('맞은 관객이 다시 춤추지 않음');
    if (cr.inn[1] !== cr.inn[0] + 1) fails.push('주인공이 죽인 관객이 숨은 집계에 안 들어감');
    if (!(cr.scrap[1] > cr.scrap[0])) fails.push('관객 골드 보너스 없음');
    if (cr.kills[1] !== cr.kills[0]) fails.push('관객이 처치 수에 들어감');
    if (cr.inn[2] !== cr.inn[1]) fails.push('적이 죽인 관객이 집계에 들어감');
    if (cr.hl && cr.hl.s !== 'headless') fails.push('머리 없는 관객이 더 춤추지 않음');
    if (cr.leak) fails.push('숨은 집계가 화면 글씨에 보임');
    if (!(cr.frenzy > 0)) fails.push('관객이 죽어도 광기가 안 오름');
  }
  // 전기 바닥: 주인공 경직
  const sh = await ev(async () => { const g = window.__game, p = g.player; p.hp = p.maxHp; p.invuln = 0; p.setState('idle');
    const { spawnElectricZone } = await import('./js/nightclub_lights.js');
    const zn = spawnElectricZone(g, p.x, p.z, { r: 1.4, warn: .3, dur: 1.5 });
    let st = null, hp0 = p.hp; const t0 = g.time; while (g.time - t0 < 1.2) { await new Promise(r => setTimeout(r, 30)); if (p.state === 'hurt' && !st) st = { hitstun: +p.hitstun.toFixed(2), hp: p.hp }; }
    return { st, hp0, hp: p.hp, alive: p.alive }; });
  console.log('전기 바닥:', JSON.stringify(sh));
  if (!sh.st || sh.st.hitstun < .8) fails.push('전기 바닥에서 주인공이 경직되지 않음');
  await page.screenshot({ path: `${SP}/club_trial_shock.png` });
  // 쓰러지면 같은 배치로 다시
  const dead = await ev(async () => { const g = window.__game, p = g.player, s0 = window.__clubSeed; p.x = 30; p.hp = 1; p.invuln = 0; g.kill(p, { dir: 1, knock: 3, attacker: null }); const t0 = performance.now(); while (performance.now() - t0 < 4000) await new Promise(r => setTimeout(r, 100)); return { trial: g.lab.trial, club: !!g.stage.club, hp: p.hp, zone: g.zoneIdx, same: window.__clubSeed === s0 }; });
  console.log('쓰러짐 뒤:', JSON.stringify(dead));
  if (!dead.trial || !dead.club || dead.zone !== 0 || dead.hp < 50) fails.push('쓰러진 뒤 처음부터 다시 시작하지 않음');
  if (!dead.same) fails.push('쓰러진 뒤 다른 배치로 바뀜');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
