// [rpfoes] 뮤턴트 로봇 공장 적 (2026-12-04, js/robotpark_foes.js): 무기방에서 종류별로 세워 놓고 행동·고어가 실제로 나오는지 확인
//  뮤턴트 7종 공격 · 리벳 3연사 · 해골 기관총 → 톱날 · 드릴 돌진 → 벽에 박혀 멈춤 · 드론 낚아채기 → J 연타 탈출 · 말머리 연료통 폭발 '폭발 +3'
//  조종기 명령 → 쓰러지면 로봇 3초 정지 · 로봇은 피 대신 기름(빨간 핏자국 없음, 기름 웅덩이)·부위 '부품 +1'·던진 뮤턴트 '고철 +2' · 떨어진 머리 눈 깜빡임
//  전갈: 기수 → 때려 떨어뜨림 → 빈 전갈 → L로 탑승 '탈취 +3' → J 꼬리 → 뮤턴트 하반신 파괴(기어다님) · 해골 로봇 주저앉음 → L 내리기 · 무기방 T / Shift+T
//  스크린샷 out/rpfoes_*.jpg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(async () => {
    const g = window.__game;
    window.__T = {
      clear(attack = true) { for (const a of g.actors) if (a.team !== 'hero' || a.rpRidden) { a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); } const p = g.player; if (p.rpRide) { p.rpRide = null; p.seated = null; } if (p.state !== 'idle') p.setState('idle'); p.x = 14; p.z = .6; p.y = g.floorAt(14, .6); p.vx = p.vz = 0; p.facing = 1; p.weapon = null; p.grabbing = null; p.carry = null; p.hp = p.maxHp; p.invuln = 0; p.hitstun = 0; p.rpHeldBy = null; g.lab.count = 0; g.lab.attack = attack; g.rpLog = {}; g.bot.x = -60; },
      spawn(type, dx, dz = 0, o = {}) { const p = g.player, e = g.spawnEnemy(type, dx > 0 ? 1 : -1); e.x = p.x + dx; e.z = p.z + dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = dx > 0 ? -1 : 1; e.entered = true; Object.assign(e, o); return e; },
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      redStains(x, z, r = 1.2) { const st = g.stains; if (!st?.sample) return 0; let s = 0; for (let dx = -r; dx <= r; dx += .2) for (let dz = -r * .6; dz <= r * .6; dz += .2) s += st.sample(x + dx, g.floorAt(x + dx, z + dz), z + dz) || 0; return s; },
    };
  });
  const shot = async (name, condSrc, sec = 10) => {   // 조건이 맞는 순간 멈추고 찍음
    const ok = await ev(async ({ src, sec }) => { const g = window.__game; const f = new Function('g', 'p', 'return (' + src + ')'); const r = await window.__T.wait(sec, () => f(g, g.player)); if (r) g.running = false; return r; }, { src: condSrc, sec });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SP}/rpfoes_${name}.jpg`, type: 'jpeg', quality: 80 });
    await ev(() => { window.__game.running = true; });
    return ok;
  };
  const L = () => ev(() => window.__game.rpLog || {});
  const hold = 'g.player.hp = Math.max(g.player.hp, 60)';
  let r;

  console.log('\n[뮤턴트 — 공격이 실제로 나옴]');
  for (const [type, keys] of [['rp_brawler', ['rpJab', 'rpHook', 'rpPound']], ['rp_welder', ['rpTorch']], ['rp_brute', ['rpClub', 'rpSweep']], ['rp_skinny', ['rpClaw', 'rpLeap']], ['rp_wrench', ['rpWrench', 'rpWrenchH']]]) {
    r = await ev(async ({ type, keys }) => {
      const g = window.__game, T = window.__T; T.clear(); const e = T.spawn(type, 3.5, 0);
      const seen = new Set();
      await T.wait(9, () => keys.every(k => seen.has(k)), () => { g.player.hp = g.player.maxHp; if (e.attack) seen.add(e.attack.key); e.hp = e.maxHp; });
      return [...seen];
    }, { type, keys });
    check(keys.some(k => r.includes(k)), `${type}: 공격 ${r.join(',') || '없음'}`);
  }
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('rp_welder', 1.6, 0, { cool: 0 }); let burn = false; await T.wait(8, () => burn, () => { e.hp = e.maxHp; if (g.player.burnT > 0) burn = true; g.player.hp = g.player.maxHp; }); return burn; });
  check(r, '용접공 토치 → 주인공에게 불');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); T.spawn('rp_riveter', 5.5, 0, { rpGunCd: 0 }); await T.wait(8, () => (g.rpLog.rivet || 0) >= 3, () => { g.player.hp = g.player.maxHp; }); return g.rpLog; });
  check((r.rivet || 0) >= 3, `리벳총 3연사 (${r.rivet || 0}발, 명중 ${r.shotHit || 0})`);
  check((r.shotHit || 0) >= 1, '리벳이 주인공에게 맞음');

  console.log('\n[로봇]');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('rb_skull', 4.5, 0, { rpGunCd: 0 }); await T.wait(8, () => (g.rpLog.gatling || 0) > 6, () => { g.player.hp = g.player.maxHp; e.hp = e.maxHp; }); const gat = g.rpLog.gatling || 0, hit = g.rpLog.shotHit || 0; e.x = g.player.x + 1.2; e.z = g.player.z; e.rpGunCd = 9; e.cool = 0; if (e.state === "attack") e.setState?.("idle"); let saw = false; await T.wait(6, () => saw, () => { g.player.hp = g.player.maxHp; e.hp = e.maxHp; if (e.attack?.key === 'rpSaw') saw = true; }); return { gat, hit, saw }; });
  check(r.gat > 6 && r.hit > 0, `해골 로봇 회전 기관총 (${r.gat}발, 명중 ${r.hit})`);
  check(r.saw, '해골 로봇: 가까우면 톱날 팔');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const p = g.player; p.x = 10; const e = T.spawn('rb_drill', 5, 0, { rpRamCd: 0, cool: 0 }); p.z = e.z; await T.wait(10, () => g.rpLog.drillWall, () => { p.hp = p.maxHp; e.hp = e.maxHp; if (p.state === 'down' || p.state === 'hurt') p.x = e.x - 4 * e.facing; }); return { wall: g.rpLog.drillWall || 0, stun: e.rpStunT }; });
  check(r.wall > 0, `드릴 전차 돌진 → 벽·화면 끝에 박혀 멈춤 (stun ${r.stun?.toFixed?.(2)})`);
  await shot('drill_stun', 'g.enemies.some(e => e.rpStunT > 1)', 3);
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('rb_drone', 2.5, 0, { rpSnCd: 0, cool: 0 }); const ok = await T.wait(10, () => g.rpLog.snatch, () => { g.player.hp = g.player.maxHp; e.hp = e.maxHp; }); return { ok, y: e.y }; });
  check(r.ok, '집게 드론: 낚아채기');
  await shot('drone_carry', 'g.enemies.some(e => e.rpHolding && e.attack?.ct > .5)', 4);
  r = await ev(async () => { const g = window.__game, T = window.__T; let n = 0; await T.wait(3, () => g.rpLog.mashEscape || g.rpLog.drop, () => { if (n++ % 3 === 0) { g.input.just.add('KeyJ'); } }); return g.rpLog; });
  check(r.mashEscape > 0, `J 연타로 빠져나옴 (탈출 ${r.mashEscape || 0}, 떨어짐 ${r.drop || 0})`);
  r = await ev(async () => {
    const g = window.__game, T = window.__T; T.clear(false); const p = g.player; const e = T.spawn('rb_horse', 1.0, 0); e.facing = 1; const mut = T.spawn('rp_brawler', 2.8, 0); const s0 = g.run.scrap;
    const { applyHit } = await import('./js/combat.js');
    for (let i = 0; i < 12 && !e.rpTankGone; i++) { e.facing = 1; e.state = 'idle'; e.invuln = 0; applyHit(g, e, { attacker: p, dmg: 8, knock: 0, dir: 1, zone: 'mid', hitstop: 0 }); await T.wait(.05); }   // 뒤(등 연료통)에서 때림
    await T.wait(.6);
    return { tank: g.rpLog.tank || 0, gold: g.rpLog.gold_tank || 0, mutHurt: mut.hp < mut.maxHp || mut.dead, scrap: g.run.scrap - s0 };
  });
  check(r.tank > 0 && r.gold > 0, `말머리 거구: 등 연료통 폭발 '폭발 +3' (골드 +${r.scrap})`);
  check(r.mutHurt, '연료통 폭발에 뮤턴트도 휘말림');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('rb_horse', 2.2, 0, { rpFlCd: 0, cool: 0 }); let fl = false; await T.wait(8, () => fl && g.player.burnT > 0, () => { g.player.hp = g.player.maxHp; e.hp = e.maxHp; if (e.attack?.key === 'rpFlame') fl = true; }); return { fl, burn: g.player.burnT > 0 }; });
  check(r.fl && r.burn, '말머리 거구 화염방사 → 불');
  await shot('horse_flame', 'g.enemies.some(e => e.attack?.key === "rpFlame" && e.attackPhase() === "active")', 6);

  console.log('\n[조종기 — 명령·강화 → 쓰러지면 로봇 정지]');
  r = await ev(async () => {
    const g = window.__game, T = window.__T; T.clear(); const rm = T.spawn('rp_remote', 6, .5, { rpCmdCd: 0, cool: 0 }); const a = T.spawn('rb_skull', 4, -.5), b = T.spawn('rb_drill', -4, 0);
    await T.wait(8, () => g.rpLog.order >= 1, () => { g.player.hp = g.player.maxHp; for (const e of [a, b]) e.hp = e.maxHp; });
    const order = g.rpLog.order || 0, linked = [a, b].filter(e => e.rpLink === rm).length;
    g.kill(rm, { dir: 1, knock: 3, attacker: g.player });
    await T.wait(.2);
    const halted = [a, b].filter(e => e.rpHaltT > 2).length;
    await T.wait(3.2);
    return { order, linked, halted, after: [a, b].filter(e => e.rpHaltT > 0).length };
  });
  check(r.order > 0 && r.linked > 0, `조종기 명령 (연결된 로봇 ${r.linked})`);
  check(r.halted === r.linked && r.after === 0, `조종기가 쓰러지면 연결된 로봇이 3초 정지 (${r.halted} → 3초 뒤 ${r.after})`);

  console.log('\n[로봇 고어 — 피 대신 기름·나사, 부품 +1, 고철 +2, 떨어진 머리 눈]');
  r = await ev(async () => {
    const g = window.__game, T = window.__T; T.clear(false); const p = g.player; await T.wait(1.2); g.debris.clear?.(); g.stains?.clear?.();   /* [scorpanim] 앞 장면에서 남아 떨어지는 피 입자·핏자국을 지우고 잼 (로봇 절단만 보려고) */ const e = T.spawn('rb_skull', 1.4, 0); await T.wait(.2);
    const red0 = T.redStains(e.x, e.z), s0 = g.run.scrap;
    g.severPart(e, 'armF', 1, { attacker: p, mode: 'cut', dir: 1 });
    await T.wait(.3);
    e.hp = 1; g.severPart(e, 'head', 1, { attacker: p, mode: 'cut', dir: 1 });
    await T.wait(1.8);
    const red1 = T.redStains(e.x, e.z);
    const eyes = (g.rp?.eyes || []).length, oil = (g.rp?.oil || []).length;
    // 던진 뮤턴트로 로봇을 부숨
    const bot = T.spawn('rb_drone', 3, 0), m = T.spawn('rp_brawler', 1, 0);
    bot.hp = 3; m.x = bot.x - 1.2; m.z = bot.z; m.y = bot.y; m.vx = 9; m.flung = { owner: p, hit: new Set() }; m.state = 'down'; m.grounded = false; m.vy = 1;
    await T.wait(1, () => bot.dead);
    return { red0, red1, eyes, oil, part: g.rpLog.gold_arm || 0, head: g.rpLog.gold_head || 0, thrown: g.rpLog.gold_thrown || 0, robotPart: g.rpLog.robotPart || 0, scrap: g.run.scrap - s0, botDead: bot.dead };
  });
  check(r.red1 - r.red0 < 0.5, `로봇 절단: 빨간 핏자국 없음 (${r.red0.toFixed(2)} → ${r.red1.toFixed(2)})`);
  check(r.oil > 0, `기름 웅덩이 ${r.oil}개`);
  check(r.part > 0, "로봇 팔 절단 '부품 +1'");
  check(r.eyes > 0, '떨어진 로봇 머리: 붉은 눈 깜빡임');
  check(r.thrown > 0, `던진 뮤턴트로 로봇 파괴 '고철 +2' (드론 죽음 ${r.botDead})`);
  await shot('oil', 'true', 1);
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(false); const e = T.spawn('rp_brawler', 1.4, 0); const red0 = T.redStains(e.x, e.z); g.severPart(e, 'armF', 1, { attacker: g.player, mode: 'cut', dir: 1 }); await T.wait(1.5); return T.redStains(e.x, e.z) - red0; });
  check(r > 0.5, `뮤턴트 절단은 빨간 피 (${r.toFixed(2)})`);

  console.log('\n[전갈 로봇 — 기수 → 빈 전갈 → 탑승 → 꼬리 → 하반신 파괴]');
  r = await ev(async () => {
    const g = window.__game, T = window.__T; T.clear(); const s = T.spawn('rb_scorpion', 4, 0, { rpTailCd: 0, cool: 0 });
    let tail = false, ring = false;
    await T.wait(8, () => tail && g.rpLog.tailHit, () => { g.player.hp = g.player.maxHp; s.hp = s.maxHp; if (s.attack?.key === 'rpTail') tail = true; });
    return { rider: !!s.rpRider, riderSeat: s.rpRider ? Math.abs(s.rpRider.x - s.x) < .3 && s.rpRider.y > s.y + .4 : false, tail, hit: g.rpLog.tailHit || 0, heroLegs: g.player.legCount() };
  });
  check(r.rider && r.riderSeat, '전갈 등 안장에 기수 뮤턴트');
  check(r.tail && r.hit > 0, '전갈 꼬리 휘두르기 (몸통 회전) → 주인공 맞음');
  check(r.heroLegs === 2, '주인공은 하반신 파괴 없음');
  await ev(async () => { const g = window.__game, T = window.__T; T.clear(); T.spawn('rb_scorpion', 3.2, 0, { rpTailCd: 0, cool: 0 }); });
  await shot('scorp_tell', 'g.enemies.some(e => e.attack?.key === "rpTail" && e.attackPhase() === "startup" && e.attack.t > .45)', 8);
  await shot('scorp_spin', 'g.enemies.some(e => e.attack?.key === "rpTail" && e.attackPhase() === "active" && e.attack.t - e.attack.def.startup > .18)', 4);
  r = await ev(async () => {
    const g = window.__game, T = window.__T; T.clear(false); const p = g.player; const s = T.spawn('rb_scorpion', 1.6, 0); await T.wait(.3);
    const rider = s.rpRider; const { applyHit } = await import('./js/combat.js');
    applyHit(g, rider, { attacker: p, dmg: 12, knock: 4, dir: 1, zone: 'high', knockdown: true, hitstop: 0 });
    await T.wait(.4);
    return { off: !rider.rpSaddle, empty: !!s.rpEmpty, team: s.team };
  });
  check(r.off && r.empty, `기수를 때려 떨어뜨림 → 빈 전갈 (${r.team})`);
  r = await ev(async () => {
    const g = window.__game, T = window.__T; const p = g.player; for (const e of g.enemies) if (e.type === 'rp_rider') { e.dead = true; e.remove = true; }
    const s = g.actors.find(a => a.rpEmpty); p.x = s.x - .8; p.z = s.z; p.setState('idle'); const s0 = g.run.scrap;
    g.input.just.add('KeyL'); await T.wait(.3);
    return { ride: p.rpRide === s, team: s.team, steal: g.rpLog.gold_steal || 0, scrap: g.run.scrap - s0 };
  });
  check(r.ride && r.team === 'hero' && r.steal > 0, `L로 올라탐 '탈취 +3' (골드 +${r.scrap})`);
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, s = p.rpRide;
    const x0 = s.x;
    // 이동: 입력 축을 잠시 흉내
    const ax = g.input.axisX; g.input.axisX = () => 1; await T.wait(.5); g.input.axisX = ax;
    const moved = s.x - x0, onSeat = Math.abs(p.x - s.x) < .3 && p.y > s.y + .4;
    const m1 = T.spawn('rp_brawler', 1.5, 0, { cool: 9 }), m2 = T.spawn('rp_welder', -1.4, .3, { cool: 9 }), k = T.spawn('rb_skull', 1.6, -.4, { cool: 9, rpGunCd: 9 });
    for (const e of [m1, m2, k]) { e.x = s.x + (e === m2 ? -1.5 : 1.5); e.z = s.z + (e === k ? -.45 : e === m2 ? .3 : 0); }
    g.lab.attack = false; const s0 = g.run.scrap;
    g.input.just.add('KeyJ'); await T.wait(1.2);
    return { moved, onSeat, spinHit: g.rpLog.tailHitHero || 0, crawlers: [m1, m2].filter(e => e.rpCrawl && !e.dead).length, legs: [m1, m2].map(e => e.legCount()), sat: k.rpSat && k.legCount() === 0, lower: g.rpLog.gold_lower || 0, scrap: g.run.scrap - s0 };
  });
  check(r.moved > .5 && r.onSeat, `타는 중 이동 = 전갈 (${r.moved.toFixed(2)} m), 주인공은 안장 위`);
  check(r.spinHit >= 2, `J = 꼬리 휘두르기 (맞힘 ${r.spinHit})`);
  check(r.crawlers === 2, `뮤턴트 하반신 파괴 → 상반신만 기어다님 (${r.crawlers}, 다리 ${r.legs})`);
  check(r.sat, '다리 달린 로봇(해골) 주저앉음');
  check(r.lower > 0, `하반신 파괴 '두 동강 +2' (골드 +${r.scrap})`);
  await shot('scorp_ride', 'true', 1);
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player; const c = g.enemies.find(e => e.rpCrawl && !e.dead);
    c.x = p.x + 3.2; c.z = p.z; const x0 = c.x; const mx = (c.x + p.x) / 2, red0 = T.redStains(mx, c.z, 1.6); g.lab.attack = true;
    const dir = Math.sign(p.x - c.x);
    await T.wait(2.5, null, () => { p.hp = p.maxHp; if (p.rpRide) p.rpRide.hp = p.rpRide.maxHp; });
    return { moved: Math.abs(c.x - x0), toward: Math.sign(c.x - x0) === dir || Math.abs(c.x - p.x) < 1.2, trail: T.redStains(mx, p.z, 1.6) - red0, alive: !c.dead, sat: g.enemies.filter(e => e.rpSat && !e.dead).map(e => [e.state, e.vx.toFixed(2)]) };
  });
  check(r.moved > .2 && r.toward, `기어다님: 주인공 쪽으로 ${r.moved.toFixed(2)} m`);
  check(r.trail > 0, '기어간 자리에 핏자국');
  await shot('crawl', 'g.enemies.some(e => e.rpCrawl && !e.dead && e.state === "walk")', 3);
  r = await ev(async () => { const g = window.__game, T = window.__T, p = g.player; const c = g.enemies.find(e => e.rpCrawl && !e.dead); const { applyHit } = await import('./js/combat.js'); c.state = 'walk'; c.invuln = 0; applyHit(g, c, { attacker: p, dmg: 3, knock: 1, dir: 1, zone: 'high', hitstop: 0 }); await T.wait(.2); return c.dead; });
  check(r, '기어다니는 몸은 다시 맞으면 죽음');
  r = await ev(async () => { const g = window.__game, T = window.__T, p = g.player; const s = p.rpRide; g.input.just.add('KeyL'); await T.wait(.6); return { off: !p.rpRide, empty: !!s.rpEmpty }; });
  check(r.off && r.empty, 'L로 내림 → 다시 빈 전갈');
  r = await ev(async () => { const g = window.__game, T = window.__T, p = g.player; const s = g.actors.find(a => a.rpEmpty && !a.dead); p.x = s.x - .7; p.z = s.z; p.setState('idle'); g.input.just.add('KeyL'); await T.wait(.3); const ok = p.rpRide === s; g.kill(s, { dir: 1, knock: 3, attacker: g.enemies[0] }); await T.wait(.5); return { ok, off: !p.rpRide, hp: p.hp > 0 }; });
  check(r.ok && r.off, '전갈 체력이 다 되면 부서지며 주인공 떨어짐');

  console.log('\n[무기방 T · Shift+T]');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const names = []; for (let i = 0; i < 12; i++) names.push(g.labRpFoes()); await T.wait(.5); const n1 = g.labRpScorp(); await T.wait(.3); return { names: new Set(names).size, empty: g.actors.some(a => a.rpEmpty), n1 }; });
  check(r.names === 12 && r.empty, `무기방 소환 순환 ${r.names}종 · 빈 전갈`);
  // 로봇 떼 전투 장면
  await ev(async () => { const g = window.__game, T = window.__T; T.clear(); g.lab.rpSet = 10; g.labRpFoes(); for (const e of g.enemies) e.hp = e.maxHp * 4; });
  await shot('robots_fight', 'g.enemies.some(e => e.attack?.key === "rpGatling" && e.attackPhase() === "active")', 10);
  await ev(async () => { const g = window.__game, T = window.__T; T.clear(); for (const [t, dx, dz] of [['rp_brawler', 2, 0], ['rp_skinny', -2, .4], ['rp_skinny', -2.8, -.4], ['rp_welder', 3, .5], ['rp_brute', 4, -.5], ['rp_riveter', -5, 0]]) T.spawn(t, dx, dz); });
  await shot('mutants_fight', 'g.enemies.some(e => e.attack?.key === "rpTorch" && e.attackPhase() === "active") || g.time > 0 && g.enemies.filter(e => e.state === "attack").length >= 2', 8);

  console.log('\nerrors', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? `\nFAILED ${fails.length}:\n - ` + fails.join('\n - ') : '\nALL OK');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
