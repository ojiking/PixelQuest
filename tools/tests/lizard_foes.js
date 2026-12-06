// [lizard] 황금 리자드맨 (2026-12-05, js/lizard_foes.js): 무기방에서 종류별로 세워 놓고 행동이 실제로 나오는지 확인
//  발톱 전사 할퀴기·꼬리 휩쓸기(등 뒤 상대) · 창잡이 찌르기·투창 명중 · 불침쟁이 불침 → 불바다 → 주인공 불붙음, 적도 탐
//  비늘 방패 수호병: 정면 막음 · 등을 돌려 꼬리 철퇴 → 충격파, 점프하면 충격파를 피함 · 무기방 PageDown 순환 · 스크린샷 out/lizard_*.jpg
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
    await page.screenshot({ path: `${SP}/lizard_${name}.jpg`, type: 'jpeg', quality: 80 });
    await ev(() => { window.__game.running = true; });
    return ok;
  };
  const L = () => ev(() => window.__game.lzLog || {});
  let r;
  console.log('\n[공격이 실제로 나옴]');
  for (const [type, keys, dx] of [['lz_warrior', ['lzClaw', 'lzClaw2', 'lzTail'], 3], ['lz_spear', ['lzThrust', 'lzJavelin'], 6], ['lz_spitter', ['lzSpit'], 5], ['lz_guard', ['lzBash', 'lzMace'], 3]]) {
    r = await ev(async ({ type, keys, dx }) => {
      const g = window.__game, T = window.__T; T.clear(); const e = T.spawn(type, dx, 0);
      const seen = new Set();
      await T.wait(14, () => keys.every(k => seen.has(k)), () => { g.player.hp = g.player.maxHp; if (e.attack) seen.add(e.attack.key); e.hp = e.maxHp; });
      return [...seen];
    }, { type, keys, dx });
    check(keys.every(k => r.includes(k)), `${type}: 공격 ${r.join(',') || '없음'} (기대 ${keys.join(',')})`);
  }
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('lz_warrior', -1.0, 0); e.facing = -1;
    const p = g.player; let tail = false; await T.wait(8, () => tail, () => { p.hp = p.maxHp; e.hp = e.maxHp; e.facing = -1; if (e.attack?.key === 'lzTail') tail = true; }); return tail; });
  check(r, '발톱 전사: 등 뒤에 붙으면 꼬리 휩쓸기');
  await shot('tail', "g.enemies.some(e => e.attack?.key === 'lzTail' && e.attackPhase() === 'active')", 1);

  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('lz_spear', 6.5, 0, { lzJavCd: 0 }); const h0 = g.lzLog?.javHit || 0;
    await T.wait(12, () => (g.lzLog?.javHit || 0) > h0, () => { g.player.hp = g.player.maxHp; e.hp = e.maxHp; if (Math.abs(e.x - g.player.x) < 4) e.x = g.player.x + 6.5; }); return (g.lzLog?.javHit || 0) - h0; });
  check(r > 0, `창잡이 투창이 주인공에게 맞음 (${r})`);

  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('lz_spitter', 5, 0, { lzSpitCd: 0 }); let burn = false, shot = false;
    await T.wait(12, () => burn, () => { const p = g.player; p.hp = p.maxHp; e.hp = e.maxHp; if (g.lz?.shots.some(s => s.kind === 'spit')) shot = true; if (p.burnT > 0) burn = true; }); return { burn, shot, fire: g.lzLog?.fire || 0 }; });
  check(r.shot && r.fire > 0, `불침 → 불바다 (${r.fire})`);
  check(r.burn, '불바다 → 주인공 불붙음');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const s = T.spawn('lz_spitter', 6, 0, { lzSpitCd: 0 }); const v = T.spawn('grunt', 3, 0); v.update = function () { this.pose(1 / 60); };
    g.lz.fires.push({ x: v.x, y: v.floor ?? v.y, z: v.z, r: 1, t: 2, T: 2, next: new Map(), owner: s, lt: 0 });
    await T.wait(3, () => v.burnT > 0, () => { g.player.hp = g.player.maxHp; }); return v.burnT > 0; });
  check(r, '불바다는 다른 적도 태움');
  await ev(async () => { const g = window.__game, T = window.__T; T.clear(); T.spawn('lz_spitter', 5, 0, { lzSpitCd: 0 }); });
  await shot('spit', "g.lz?.shots.some(s => s.kind === 'spit' && s.t > s.T * .5)", 8);
  await shot('fire', "g.lz?.fires.some(f => f.t < f.T - .3)", 6);

  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'); T.clear(); if (g.lz) { g.lz.fires = []; g.lz.shots = []; } const e = T.spawn('lz_guard', 1.1, 0); e.burnT = 0; e.cool = 99; e.update = function (dt) { this.facing = -1; this.pose(dt); };
    const p = g.player; p.facing = 1; p.x = e.x - 1.0; const hp0 = e.hp;
    C.applyHit(g, e, { attacker: p, dmg: 6, knock: 1, dir: 1, zone: 'high', sever: 0, hitstop: .02 }); await T.wait(.3);
    const front = hp0 - e.hp; p.x = e.x + 1.0; p.facing = -1;
    C.applyHit(g, e, { attacker: p, dmg: 6, knock: 1, dir: -1, zone: 'high', sever: 0, hitstop: .02 });
    return { blocked: front < .5, dmg: front, back: hp0 - front - e.hp }; });
  check(r.blocked && r.back > 0, `수호병: 정면 주먹은 방패로 막음 (정면 ${r.dmg.toFixed(1)} · 등 뒤 ${r.back.toFixed(1)})`);
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('lz_guard', 2.4, 0); const p = g.player; const m0 = g.lzLog?.mace || 0, s0 = g.lzLog?.shock || 0; let down = false;
    await T.wait(14, () => (g.lzLog?.mace || 0) > m0 && down, () => { p.hp = p.maxHp; e.hp = e.maxHp; if (p.state === 'down') down = true; if (e.attack?.key === 'lzBash') { e.endAttack(); e.cool = 0; } }); return { mace: (g.lzLog?.mace || 0) - m0, shock: (g.lzLog?.shock || 0) - s0, down }; });
  check(r.mace > 0, `수호병 꼬리 철퇴 (${r.mace}번, 맞음 ${r.shock})`);
  await ev(async () => { const g = window.__game, T = window.__T; T.clear(); T.spawn('lz_guard', 2.2, 0); });
  await shot('mace', "g.enemies.some(e => e.attack?.key === 'lzMace' && e.attackPhase() === 'startup' && e.attack.t > .6)", 14);
  // 점프하면 충격파를 피함
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('lz_guard', 3.4, 0); const p = g.player; e.facing = 1; e.x = p.x + 3.4; e.doAttack('lzMace'); const hp0 = p.hp;
    await T.wait(e.attack.def.startup - .05); p.vy = 6; p.grounded = false; p.y += .6; p.state = 'jump';
    await T.wait(.5); return { hit: p.hp < hp0, dhp: hp0 - p.hp }; });
  check(!r.hit, `점프하면 꼬리 철퇴 충격파를 피함 (피해 ${r.dhp})`);

  console.log('\n[lzscale 황금 비늘 갑옷]');
  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'); T.clear(); const e = T.spawn('lz_warrior', 1.0, 0); e.hp = 999; e.lzScMax = null; e.update = function (dt) { this.facing = -1; this.pose(dt); };
    const p = g.player; p.facing = 1; const s0 = g.run.scrap, L0 = { ...(g.lzLog || {}) }; const per = [];
    for (let i = 0; i < 14; i++) { const h0 = e.hp; e.state = 'idle'; e.invuln = 0; C.applyHit(g, e, { attacker: p, dmg: 6, knock: 0, dir: 1, zone: 'mid', sever: 0, hitstop: 0 }); per.push(h0 - e.hp); await T.wait(.15); }
    await T.wait(.3);
    return { per, gold: g.run.scrap - s0, sg: (g.lzLog.scaleGold || 0) - (L0.scaleGold || 0), strip: (g.lzLog.strip || 0) - (L0.strip || 0), tint: (e.flash = 0, e.tint()?.[3] ?? 0), red: (e.tint()?.[0] ?? 0) > .6, sc: e.lzSc }; });
  check(r.per[0] <= 3 && r.per[r.per.length - 1] >= 9, `비늘이 있으면 단단하고 벗기면 아픔 (한 대 ${r.per.join(',')})`);
  check(r.strip === 1 && r.sg >= 2 && r.gold > 0, `맞을 때마다 비늘 골드 (비늘 골드 ${r.sg}번 · 벗김 ${r.strip} · 골드 +${r.gold})`);
  check(r.tint > .3 && r.red, `다 벗기면 붉은 살 (물든 정도 ${r.tint.toFixed(2)})`);

  console.log('\n[lzform 친위대 진형]');
  const formUp = async () => ev(async () => { const g = window.__game, T = window.__T; T.clear(); if (g.lz) { g.lz.fm = null; g.lz.fmBroken = 0; }
    const gs = [T.spawn('lz_guard', 4.2, -.4), T.spawn('lz_guard', 4.2, .4)], ss = [T.spawn('lz_spear', 5.4, -.6), T.spawn('lz_spear', 5.8, 0), T.spawn('lz_spear', 5.4, .6)], ws = [T.spawn('lz_warrior', 5, -1), T.spawn('lz_warrior', 5, 1)];
    const j0 = g.lzLog?.fmJav || 0, p = g.player; let far = 0, ring = 0, wingUp = 0, wingDn = 0, gap = [], early = 0, phases = [], spread = 0;
    const ok = await T.wait(16, () => g.lz?.fm && (g.lzLog?.fmJav || 0) > j0 + 1 && far > 0 && wingUp > 0 && wingDn > 0, () => { p.hp = p.maxHp; p.x = 14; p.z = .6; for (const e of [...gs, ...ss, ...ws]) e.hp = e.maxHp;
      const f = g.lz?.fm; if (!f) return;
      if (phases[phases.length - 1] !== f.ph) phases.push(f.ph);
      if (f.ph !== 'advance') for (const e of [...gs, ...ss, ...ws]) if (['lzBash', 'lzJavelin', 'lzClaw'].includes(e.attack?.key)) early++;   // 진을 치는 동안엔 공격 안 함
      if (f.ph === 'hold') spread = Math.max(spread, Math.max(...[...gs, ...ss, ...ws].map(e => e.z)) - Math.min(...[...gs, ...ss, ...ws].map(e => e.z)));   // 멈췄을 때 앞뒤로 벌려 선 폭
      for (const s of ss) if (s !== f.back && s.lzFm && (s.x - p.x) * f.dir > 1.5) far = 1;   // 날개 끝 창잡이가 주인공 반대편으로 돌아감
      for (const w of ws) if (w.lzFm && Math.abs(w.x - p.x) < 2.2) { if (w.z > p.z + .35) wingUp = 1; if (w.z < p.z - .35) wingDn = 1; }   // 전사가 위아래를 감쌈
      });
    const f = g.lz?.fm; for (let i = 0; i < 20; i++) { await T.wait(.1, null, () => { p.hp = p.maxHp; p.x = 14; p.z = .6; }); for (const s of ss) if (f && s !== f.back && s.lzFm && !s.attack) gap.push(Math.abs(s.x - p.x)); } gap.sort((a, b) => a - b);   // 자리를 잡은 뒤 2초 동안 날개 창잡이 간격
    return { ok, phases: phases.join('>'), early, spread: +spread.toFixed(2), jav: (g.lzLog?.fmJav || 0) - j0, far, wingUp, wingDn, gap: gap.length ? +gap[gap.length >> 1].toFixed(2) : 0, front: !!f && gs.every(e => e.facing === f.dir), back: !!f?.back, dir: f?.dir }; });
  r = await formUp();
  check(r.ok && r.front && r.back, `학익진: 방패 벽 + 방패 뒤 창잡이 + 창잡이 날개 끝이 반대편으로 + 전사가 위아래로 감쌈 ${JSON.stringify(r)}`);
  check(r.phases.startsWith('deploy>hold>advance') && r.early === 0 && r.spread > 2, `진을 침: 벌려 서기 → 멈춤 → 발맞춰 전진 (${r.phases}, 그동안 공격 ${r.early}, 앞뒤 폭 ${r.spread} m)`);
  check((await L()).fmTurn > 0, '덤벼드는 차례: 한 번에 하나씩 (fmTurn)');
  check(r.jav > 0 && r.gap >= 2.8, `날개 창잡이는 간격(중간값 ${r.gap} m)을 지키며 투창 (${r.jav}번)`);
  await shot('formation', "g.enemies.some(e => e.attack?.key === 'lzJavelin' && e.lzFm)", 8);
  r = await ev(async () => { const g = window.__game, T = window.__T, p = g.player, b0 = g.lzLog?.fmBreak_jump || 0; p.state = 'jump'; p.vy = 7; p.grounded = false; p.y += .7; await T.wait(.2);
    return { broke: (g.lzLog?.fmBreak_jump || 0) - b0, fm: !!g.lz.fm, daze: g.enemies.some(e => e.def.lz === 'spear' && e.lzDaze > 0) }; });
  check(r.broke === 1 && !r.fm && r.daze, `벽 앞에서 점프 → 진형 붕괴, 창잡이 어리둥절 ${JSON.stringify(r)}`);
  r = await formUp();
  r = await ev(async () => { const g = window.__game, T = window.__T, p = g.player, f = g.lz.fm, b0 = g.lzLog?.fmBreak_rear || 0; p.x = f.x - f.dir * 1.6; await T.wait(.2); return { broke: (g.lzLog?.fmBreak_rear || 0) - b0 }; });
  check(r.broke === 1, `벽 뒤로 돌아가면 진형 붕괴`);
  r = await formUp();
  r = await ev(async () => { const g = window.__game, T = window.__T, p = g.player, f = g.lz.fm, gd = f.guards[0], b0 = g.lzLog?.fmBreak_grab || 0;
    p.state = 'idle'; p.attack = null; p.z = gd.z; p.x = gd.x + f.dir * .6; p.facing = -f.dir; p.y = g.floorAt(p.x, p.z); p.grounded = true;
    gd.state = 'idle'; gd.attack = null; gd.vx = 0; gd.x = p.x - f.dir * .6;
    const pre = { fm: !!g.lz.fm, gfm: !!gd.lzFm, grab: g.grabbable(p) === gd }; g.interact(p); await T.wait(.1); return { pre, broke: (g.lzLog?.fmBreak_grab || 0) - b0, held: p.grabbing === gd, ps: p.state, act: g.lAction(p)?.type, gs: gd.state, fm: !!gd.lzFm }; });
  check(r.broke === 1, `방패를 붙잡으면 진형 붕괴 (들어 올림 ${r.held}) ${JSON.stringify(r)}`);

  console.log('\n[무기방 PageDown]');
  r = await ev(async () => { const g = window.__game, out = []; for (let i = 0; i < 6; i++) { out.push(g.labLzFoes()); await window.__T.wait(1.2); } return { out, n: g.enemies.filter(e => e.def.lz).length }; });
  check(r.out.length === 6 && r.out.every(Boolean), `소환 순환: ${r.out.join(' / ')}`);
  await page.keyboard.press('PageDown'); await page.waitForTimeout(300);
  r = await ev(() => window.__game.lab.lzSet);
  check(r === 0, `PageDown 키로 다음 묶음 (${r})`);
  await ev(async () => { await window.__T.wait(5, null, () => { const p = window.__game.player; p.hp = p.maxHp; }); });
  await shot('squad', 'true', 1);
  console.log('\nlog', JSON.stringify(await L()));
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
