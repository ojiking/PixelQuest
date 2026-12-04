// [scorpride] 탄 전갈 — 고전 벨트스크롤 탈것 오마주 (2026-12-04): 꼬리로 상자·드럼통 부수기 · 대쉬 · 대쉬 공격 · 점프 · 세게 맞으면 낙마 · 뮤턴트가 빈 전갈을 되찾음 · 점프로 올라타기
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

  const mount = () => ev(async () => { const g = window.__game, T = window.__T; T.clear(); const p = g.player; const s = T.spawn('rb_scorpion', 1.5, 0); s.rpRiderInit = true; for (const e of g.enemies) if (e.rpSaddle === s) { e.dead = e.remove = true; } s.rpRider = null; s.rpEmpty = true; s.team = 'neutral'; p.x = s.x - .8; p.z = s.z; p.setState('idle'); g.input.just.add('KeyL'); await T.wait(.3); g.lab.attack = false; return p.rpRide === s; });
  console.log('\n[꼬리로 상자·드럼통]');
  check(await mount(), 'L로 올라탐');
  let r = await ev(async () => { const g = window.__game, T = window.__T, s = g.player.rpRide, { Prop } = await import('./js/props.js');
    const c = new Prop('crate', s.x + 1.4, s.z), b = new Prop('barrel', s.x - 1.5, s.z + .2); g.props.push(c, b);
    g.input.just.add('KeyJ'); await T.wait(1.4); return { crate: c.broken, barrel: b.broken || b.fuse >= 0, log: g.rpLog.tailProp || 0 }; });
  check(r.crate, '꼬리가 상자를 부숨'); check(r.barrel, '꼬리가 드럼통을 침 (터짐)');
  console.log('\n[대쉬 · 대쉬 공격]');
  check(await mount(), '다시 올라탐');
  r = await ev(async () => { const g = window.__game, T = window.__T, s = g.player.rpRide; const x0 = s.x; s.facing = 1;
    g.input.just.add('KeyI'); await T.wait(.2); const dashed = s.x - x0;
    const e = T.spawn('rp_brawler', 0, 0, { cool: 9 }); e.x = s.x + 1.3; e.z = s.z; const { Prop } = await import('./js/props.js'); const c = new Prop('crate', s.x + 1.6, s.z - .4); g.props.push(c);
    g.input.just.add('KeyJ'); await T.wait(.15); const atk = s.attack?.key; await T.wait(.9);
    return { dashed, atk, hit: e.state === 'down' || e.dead || e.state === 'launched' || e.hp < e.maxHp, crate: c.broken, log: g.rpLog }; });
  console.log('  ', JSON.stringify({ dashed: r.dashed, atk: r.atk, hit: r.hit, crate: r.crate }));
  check(r.dashed > 1.2, `대쉬로 빠르게 나감 (${r.dashed.toFixed(2)} m / 0.2초)`);
  check(r.atk === 'rpScDash', '대쉬 중 J = 집게 들이받기');
  check(r.hit, '대쉬 공격이 적을 침'); check(r.crate, '대쉬 공격이 상자도 부숨');
  console.log('\n[점프]');
  r = await ev(async () => { const g = window.__game, T = window.__T, s = g.player.rpRide; await T.wait(.6); const y0 = s.y; let top = y0; g.input.just.add('KeyK');
    await T.wait(1.2, null, () => { top = Math.max(top, s.y); }); return { up: top - y0, landed: s.grounded, ride: g.player.rpRide === s, seat: g.player.y > s.y + .4 }; });
  check(r.up > .8 && r.landed && r.ride && r.seat, `K = 점프 (높이 ${r.up.toFixed(2)} m, 착지·안장 그대로)`);
  console.log('\n[낙마 → 뮤턴트가 되찾음]');
  r = await ev(async () => { const g = window.__game, T = window.__T, p = g.player, s = p.rpRide, { applyHit } = await import('./js/combat.js');
    const e = T.spawn('rp_brawler', 0, 0, { cool: 9 }); e.x = s.x + 4; e.z = s.z;
    for (const o of g.enemies) if (o !== e && o !== s) { o.dead = o.remove = true; }
    applyHit(g, s, { attacker: e, dmg: 6, knock: 5, dir: -1, zone: 'mid', knockdown: true, hitstop: 0 }); const sts = new Set(); await T.wait(.5, null, () => sts.add(p.state));
    const off = !p.rpRide, fell = ['down', 'launched', 'knockdown', 'getup'].some(k => sts.has(k)), empty = !!s.rpEmpty;
    p.x = s.x - 8; p.invuln = 99;
    const stole = await T.wait(9, () => s.rpRider === e, () => { e.hp = e.maxHp; });
    return { off, fell, empty, st: [...sts].join(','), stole, team: s.team, log: g.rpLog.scorpStolen || 0 }; });
  console.log('  ', JSON.stringify(r));
  check(r.off && r.fell && r.empty, `세게 맞으면 굴러떨어지고 전갈은 빈 채로 (${r.st})`);
  check(r.stole && r.team === 'enemy', '뮤턴트가 달려가 빈 전갈에 다시 올라탐');
  console.log('\n[점프로 올라타기]');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const p = g.player; const s = T.spawn('rb_scorpion', 1.2, 0); s.rpRiderInit = true; for (const e of g.enemies) if (e.rpSaddle === s) { e.dead = e.remove = true; } s.rpRider = null; s.rpEmpty = true; s.team = 'neutral';
    p.x = s.x - .1; p.z = s.z; p.y = 2.2; p.vy = 0; p.grounded = false; p.setState('jump'); await T.wait(1.2, () => p.rpRide === s); return { ride: p.rpRide === s, log: g.rpLog.jumpMount || 0 }; });
  check(r.ride && r.log > 0, '점프해서 내려앉으면 올라탐');
  console.log('\n[동료 전갈은 적이 뺏어 타지 못함]');
  await page.keyboard.press('KeyZ'); await page.waitForTimeout(600);   // 무기방 Z = 동료 바꾸기 (앞에서 빈 전갈에 올라타 해금됨)
  r = await ev(async () => { const g = window.__game, T = window.__T, p = g.player, { applyHit } = await import('./js/combat.js');
    T.clear(); for (const o of g.enemies) { o.dead = o.remove = true; }
    if (!g.bot?.rpMate) return { skip: true };
    const b = g.bot; b.hp = b.maxHp; b.invuln = 0; b.interrupt?.(); b.setState('idle');
    p.x = b.x - .8; p.z = b.z; p.setState('idle'); await T.wait(.05); g.input.just.add('KeyL'); const rode = await T.wait(1, () => p.rpRide === b);
    const e = T.spawn('rp_brawler', 0, 0, { cool: 9 }); e.x = b.x + 3; e.z = b.z;
    applyHit(g, b, { attacker: e, dmg: 4, knock: 5, dir: -1, zone: 'mid', knockdown: true, hitstop: 0 }); await T.wait(.4);
    const off = !p.rpRide; p.x = b.x - 8; p.invuln = 99;
    await T.wait(4, () => b.rpRider, () => { e.hp = e.maxHp; });
    return { rode, off, stolen: !!b.rpRider, empty: !!b.rpEmpty, team: b.team }; });
  console.log('  ', JSON.stringify(r));
  check(!r.skip, '무기방 Z로 동료 전갈로 바꿈');
  if (!r.skip) { check(r.rode && r.off, '동료 전갈을 타다 낙마'); check(!r.stolen && !r.empty && r.team === 'hero', '동료 전갈은 빈 전갈이 되지 않고 적이 올라타지 못함'); }
  await page.screenshot({ path: `${SP}/scorpion_ride.jpg`, type: 'jpeg', quality: 80 });
  console.log('\nerrors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAILS: ' + fails.join(' / ') : 'ALL OK');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
