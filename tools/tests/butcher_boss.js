// 강철 가면 도살자 전용 AI (boss_butcher.js, 수치 config.js BUTCHER) — 무기방에서 패턴마다 확인
// ① 쌍칼 내려찍기: 주인공 피해·넘어짐, 칼이 박힌 동안(응징 틈) 맞아도 안 끊기고 더 아프게 맞음, 위아래 라인으로 비키면 안 맞음
// ② 회전 베기: 등 뒤 주인공도 맞음, 끝난 뒤 휘청(맞으면 움찔) ③ 끌며 찌르기: 다가오며 돌진해 맞힘
// ④ 가위 자르기: 앞의 인간돼지는 두 동강 + 주인공 피해 ⑤ 시체 던지기: 시체를 들고 던져 맞힘
// ⑥ 졸개 휘말림(회전 베기에 도살꾼 피해) ⑦ 격노(체력 50%↓): 배너(철거반장 글자 없음)·공격 속도·인간돼지 호출 ⑧ AI가 스스로 여러 공격을 고름 ⑨ 무기방 Y 키
// 스크린샷: out/butcher_<패턴>_tele.png(예고) · _hit.png(맞는 순간) · butcher_rage.png
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node butcher_boss.js   (HQ=1 이면 고품질 화면 — 느림)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  page.setDefaultTimeout(240000);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui{display:none!important}' });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const g0 = window.__game; window.__freeze = () => { g0.__u ??= g0.update; g0.update = () => true; }; window.__thaw = () => { if (g0.__u) g0.update = g0.__u; }; window.__wait = (sec) => new Promise(res => { const g = window.__game, t0 = g.time; const f = () => (g.time - t0 >= sec ? res() : setTimeout(f, 16)); f(); }); });
  const cfg = await ev(async () => { const C = await import('./js/config.js'); return { ai: C.ENEMIES.butcher.ai, atk: C.ENEMIES.butcher.attacks, B: C.BUTCHER, A: Object.fromEntries(Object.entries(C.ATTACKS).filter(([k]) => k.startsWith('bt'))) }; });
  console.log('AI:', cfg.ai, '공격:', cfg.atk.join(', '));
  if (cfg.ai !== 'butcher') fails.push('도살자 AI가 전용이 아님');
  // 준비: 적 정리, 주인공 x=8 z=0, 도살자를 dx 거리에 (cool 99 → 스스로 공격 안 함)
  const prep = (o) => ev((o) => { const g = window.__game, p = g.player; g.lab.count = 0; g.lab.attack = true;
    for (const e of g.enemies) { e.dead = true; e.remove = true; } g.projectiles.length = 0; g.lock = null;
    p.x = 8; p.z = o.pz ?? 0; p.vx = p.vz = 0; p.setState('idle'); p.invuln = 0; p.hp = p.maxHp; p.facing = 1;
    const e = g.spawnEnemy('butcher', 1); e.x = 8 + o.dx; e.z = 0; e.facing = o.dx > 0 ? -1 : 1; e.cool = 99; e.btInit = true; e.btSummonT = 999; e.btTurnT = 0;
    window.__b = e; window.__heroDmg = 0; window.__heroDown = false;
    if (!window.__hooked) { window.__hooked = 1; const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === g.player) { window.__heroDmg += d; if (h.knockdown) window.__heroDown = true; } return od(v, d, h, b); }; }
    return { hx: p.x, bx: e.x }; }, o);
  // 공격을 시작하고 예고·맞는 순간 스크린샷
  const run = async (key, o) => {
    await prep(o);
    if (o.pre) await page.evaluate(o.pre);
    await ev((k) => { const e = window.__b; e.doAttack(k); }, key);
    const d = cfg.A[key];
    await ev((t) => window.__wait(t), d.startup * .6); await ev(() => { window.__freeze(); });
    await page.screenshot({ path: `${SP}/butcher_${key}_tele.png` }); await ev(() => { window.__thaw(); });
    await ev((t) => window.__wait(t), d.startup * .4 + (o.hitAt ?? d.active * .6)); await ev(() => { window.__freeze(); });
    await page.screenshot({ path: `${SP}/butcher_${key}_hit.png` }); await ev(() => { window.__thaw(); });
    const r = await ev(async (o) => { const g = window.__game, p = g.player, e = window.__b; let down = false, t0 = g.time;
      while (g.time - t0 < (o.after ?? 1.2)) { if (p.state === 'down') down = true; await new Promise(r => setTimeout(r, 20)); }
      return { dmg: Math.round(window.__heroDmg), down: down || window.__heroDown, bx: +e.x.toFixed(2) }; }, o);
    return r;
  };
  // ① 내려찍기
  const chop = await run('btChop', { dx: 3.4, after: .3 });
  console.log('내려찍기:', JSON.stringify(chop));
  if (!(chop.dmg > 15 && chop.down)) fails.push('내려찍기가 주인공을 맞혀 넘어뜨리지 않음');
  await prep({ dx: 3.4, pz: 1.1 });   // 비킨 뒤 응징: 칼이 박힌 동안 4대
  const stuck = await ev(async () => { const g = window.__game, e = window.__b; const { applyHit } = await import('./js/combat.js'); e.doAttack('btChop'); while (!e.btStuck && e.attack) await window.__wait(.02);
    const out = { stuck: !!e.btStuck, state: e.state, mul: e.dmgTakenMul }; const hp0 = e.hp;
    for (let i = 0; i < 4; i++) applyHit(g, e, { attacker: g.player, dmg: 12, knock: 2, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 });
    out.taken = hp0 - e.hp; out.stateAfter = e.state; out.stillStuck = !!e.btStuck; return out; });
  console.log('칼 박힘(응징 틈):', JSON.stringify(stuck));
  if (!stuck.stuck || stuck.stateAfter !== 'attack' || stuck.taken < 4 * 12 * 1.3) fails.push('내려찍기 뒤 칼이 박힌 응징 틈이 없음');
  // [bossfix] 예고 앞쪽(BUTCHER.track.until)까지는 도살자가 라인을 따라옴 → 가만히 서 있으면 맞고, 예고 끝 무렵에 비키면 피함
  await prep({ dx: 3.4 });
  const dodge = await ev(async () => { const g = window.__game, p = g.player, e = window.__b; e.target = p; e.doAttack('btChop'); const d = e.attack.def;
    await window.__wait(d.startup * .8); p.z = 1.1; p.vz = 0; await window.__wait(d.startup * .2 + .5);
    return { dmg: Math.round(window.__heroDmg), down: window.__heroDown, bz: +e.z.toFixed(2) }; });
  console.log('내려찍기 (라인 비킴):', JSON.stringify(dodge));
  if (dodge.dmg > 0) fails.push('위아래 라인으로 비켰는데 내려찍기에 맞음');
  // ② 회전 베기: 주인공이 등 뒤에
  const spin = await run('btSpin', { dx: -2.6, hitAt: .5, after: .4 });
  console.log('회전 베기 (등 뒤):', JSON.stringify(spin));
  if (!(spin.dmg > 8)) fails.push('회전 베기가 등 뒤 주인공을 맞히지 않음');
  // [bossfix] 회전 베기 판정 = 칼끝 둘레: 바닥 고리 반지름(칼끝 거리) 바깥은 안 맞고, 라인이 어긋나도 고리 안이면 맞음, 여러 번 벰
  const ring = await ev(async (cfgR) => { const g = window.__game, p = g.player, out = {};
    for (const [name, dx, dz] of [['outside', null, 0], ['insideZ', 1.2, 1.6]]) {
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      const b = g.spawnEnemy('butcher', 1); b.x = 12; b.z = 0; b.cool = 99; b.btInit = true; b.btSummonT = 999; window.__b = b;
      b.doAttack('btSpin'); await window.__wait(b.attack.def.startup + .3);
      const R = b.btSpinR, RR = cfgR * b.scale / 1.7; out.R = R && +R.toFixed(2); out.ring = +RR.toFixed(2);
      p.setState('idle'); p.hp = p.maxHp; p.invuln = 0; p.x = b.x + (dx ?? RR + .55); p.z = dz; p.vx = p.vz = 0; window.__heroDmg = 0;
      let hits = 0; const od = g.onDamage; g.onDamage = (v, d, h, bk) => { if (v === p) hits++; return od.call(g, v, d, h, bk); };
      while (b.attack && b.attackPhase() === 'active') { if (name === 'outside') { p.x = b.x + RR + .55; p.z = 0; p.vx = 0; } await window.__wait(.02); }
      g.onDamage = od; out[name] = { dmg: Math.round(window.__heroDmg), hits };
    }
    return out; }, cfg.B.spin.reach);
  console.log('회전 베기 고리:', JSON.stringify(ring));
  if (!(ring.R > ring.ring - 1 && ring.R <= ring.ring + .01)) fails.push(`회전 베기 칼끝 반지름(${ring.R})이 바닥 고리(${ring.ring})와 다름`);
  if (ring.outside.dmg > 0) fails.push('고리 밖(고리 + 0.55 m)에 있는데 회전 베기에 맞음');
  if (!(ring.insideZ.dmg > 0)) fails.push('고리 안(라인이 어긋남)인데 회전 베기에 안 맞음');
  const dizzy = await ev(async () => { const g = window.__game, e = window.__b; while (e.attack && e.attackPhase() !== 'recovery') await window.__wait(.05);
    const { applyHit } = await import('./js/combat.js'); const was = e.state; applyHit(g, e, { attacker: g.player, dmg: 8, knock: 2, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); return { was, after: e.state }; });
  console.log('회전 뒤 휘청:', JSON.stringify(dizzy));
  if (dizzy.was !== 'attack' || dizzy.after !== 'hurt') fails.push('회전 베기 뒤 휘청(맞으면 움찔)이 없음');
  // [bossfix] 연타에 갇히지 않음: 공격 중이 아닐 때 연달아 맞으면 움찔은 BUTCHER.armor.flinchGap에 한 번, 움찔한 뒤 곧 반격(flinchCool), burst만큼 맞으면 회전 베기로 털어냄
  await prep({ dx: 2 });
  const guard = await ev(async () => { const g = window.__game, e = window.__b, p = g.player; const { applyHit } = await import('./js/combat.js'); let flinch = 0, prev = e.state, counter = null;
    for (let i = 0; i < 8 && !counter; i++) { applyHit(g, e, { attacker: p, dmg: 7, knock: 1, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); if (e.state === 'hurt' && prev !== 'hurt') flinch++; prev = e.state; if (e.attack) counter = e.attack.key; await window.__wait(.12); }
    return { flinch, counter }; });
  console.log('연타 버팀·응징:', JSON.stringify(guard));
  if (guard.flinch > 1) fails.push('도살자가 연타에 매번 움찔함 (멈칫대며 맞기만)');
  if (!guard.counter?.startsWith('bt')) fails.push('연타 중에 반격(회전 베기로 털어내기·바로 공격)하지 않음');
  // ③ 끌며 찌르기
  const lunge = await run('btLunge', { dx: 6.5, hitAt: .2, after: 1 });
  console.log('끌며 찌르기:', JSON.stringify(lunge));
  if (!(lunge.dmg > 10 && lunge.down)) fails.push('끌며 찌르기가 맞히지 않음');
  if (!(14.5 - lunge.bx > 1.5)) fails.push('찌르기 때 앞으로 나오지 않음');
  // ④ 가위 자르기 + 낀 인간돼지
  const sc = await run('btScissor', { dx: 2.6, after: .6, pre: "(() => { const g = window.__game, h = g.spawnEnemy('humanpig', 1); h.x = 9.3; h.z = 0; h.cool = 99; h.mad = false; window.__pig = h; })()" });
  const pig = await ev(() => ({ dead: window.__pig.dead, hp: window.__pig.hp }));
  console.log('가위 자르기:', JSON.stringify(sc), '인간돼지:', JSON.stringify(pig));
  if (!(sc.dmg > 10)) fails.push('가위 자르기가 주인공을 맞히지 않음');
  if (!pig.dead) fails.push('가위에 낀 인간돼지가 두 동강 나지 않음');
  // ⑤ 시체 던지기
  await prep({ dx: 7.5 });
  const th = await ev(async () => { const g = window.__game, e = window.__b, p = g.player; let held = false, flew = false; e.doAttack('btHurl'); const t0 = g.time;
    while (g.time - t0 < 3.2) { if (e.carry?.kind === 'bt_corpse') held = true; if (g.projectiles.some(q => q.kind === 'bt_corpse')) { flew = true; } await new Promise(r => setTimeout(r, 20)); }
    return { held, flew, dmg: Math.round(window.__heroDmg) }; });
  console.log('시체 던지기:', JSON.stringify(th));
  if (!th.held || !th.flew || !(th.dmg > 5)) fails.push('시체를 들고 던져 맞히지 않음');
  // 들고 있는 순간 스크린샷
  await prep({ dx: 7.5 });
  await ev(async () => { const e = window.__b; e.doAttack('btHurl'); await window.__wait(1.0); window.__freeze(); });
  await page.screenshot({ path: `${SP}/butcher_btHurl_tele.png` }); await ev(() => { window.__thaw(); });
  await ev(async () => { const g = window.__game; while (!g.projectiles.some(q => q.kind === 'bt_corpse')) await window.__wait(.02); await window.__wait(.25); window.__freeze(); });
  await page.screenshot({ path: `${SP}/butcher_btHurl_hit.png` }); await ev(() => { window.__thaw(); });
  // ⑥ 졸개 휘말림: 회전 베기에 옆의 도살꾼이 다침 (보스 자신은 안 다침)
  await prep({ dx: 6 });
  const ff = await ev(async () => { const g = window.__game, b = window.__b; const c = g.spawnEnemy('cannibal', 1); c.x = b.x - 2; c.z = 0; c.cool = 99; const h0 = c.hp, b0 = b.hp;
    b.doAttack('btSpin'); await window.__wait(2.2); return { minionHurt: h0 - c.hp, minionDead: c.dead, bossHurt: b0 - b.hp }; });
  console.log('졸개 휘말림:', JSON.stringify(ff));
  if (!(ff.minionHurt > 0 || ff.minionDead)) fails.push('회전 베기에 같은 편 졸개가 휘말리지 않음');
  if (ff.bossHurt > 0) fails.push('도살자가 자기 공격에 다침');
  // ⑦ 격노
  await prep({ dx: 4 });
  const rage = await ev(async () => { const g = window.__game, e = window.__b; const msgs = []; const ob = g.banner.bind(g); g.banner = (t, d) => { msgs.push(t); return ob(t, d); };
    e.btInit = false; e.cool = 99; e.hp = Math.floor(e.maxHp * .49); await window.__wait(.3);
    const pigs = g.enemies.filter(m => m.type === 'humanpig' && !m.dead).length; g.banner = ob;
    return { rage: !!e.btRage, atkSpeed: e.atkSpeed, pigs, msgs }; });
  console.log('격노:', JSON.stringify(rage));
  await ev(() => { window.__freeze(); }); await page.screenshot({ path: `${SP}/butcher_rage.png` }); await ev(() => { window.__thaw(); });
  if (!rage.rage || rage.atkSpeed <= 1 || rage.pigs < 1) fails.push('체력 50% 아래에서 격노(공격 속도·인간돼지)가 없음');
  if (rage.msgs.some(m => m.includes('철거반장'))) fails.push('격노 알림에 철거반장 글자');
  // ⑧ AI가 스스로 공격 고르기 (격노 전·후) — 주인공은 가만히, 가끔 위치를 바꿈
  const ai = await ev(async () => { const g = window.__game, p = g.player; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    const e = g.spawnEnemy('butcher', 1); e.x = p.x + 5; e.z = 0; e.cool = .3; window.__b = e; const used = {}, usedRage = {}; let last = null, chains = 0, lastEnd = -9;
    const spots = [[8, 0], [8, 0], [4, .6], [12, -0.6], [8, 1.4]]; let si = 0;
    const t0 = g.time;
    while (g.time - t0 < 46) {
      p.hp = p.maxHp; if (p.state === 'down' || p.state === 'getup') {} else if (Math.floor((g.time - t0) / 4) !== si) { si = Math.floor((g.time - t0) / 4); const s = spots[si % spots.length]; p.x = e.x + (s[0] - 8 >= 0 ? 1 : -1) * Math.abs(s[0] - 8 + (si % 3) * 1.8) + (si % 2 ? 1.5 : -1.5) * (si % 4 > 1 ? 1 : 0); p.z = s[1]; }
      if (g.time - t0 > 18 && !e.btRage) e.hp = Math.floor(e.maxHp * .45);
      const k = e.attack?.key; if (k && k !== last) { (e.btRage ? usedRage : used)[k] = ((e.btRage ? usedRage : used)[k] || 0) + 1; if (e.btRage && (last || g.time - lastEnd < .3)) chains++; }
      if (!k && last) lastEnd = g.time; last = k;
      if (e.dead) break; await new Promise(r => setTimeout(r, 16)); }
    return { used, usedRage, chains, pigs: g.enemies.filter(m => m.type === 'humanpig').length }; });
  console.log('AI 공격 고르기:', JSON.stringify(ai));
  const all = new Set([...Object.keys(ai.used), ...Object.keys(ai.usedRage)]);
  if (!ai.chains) fails.push('격노 중 이어 쓰는 공격이 없음');
  if (all.size < 3) fails.push('AI가 고르는 공격이 너무 적음: ' + [...all].join(','));
  if ([...all].some(k => !k.startsWith('bt') && !['eKick', 'eCharge'].includes(k))) fails.push('철거반장 공격을 아직 씀');
  // ⑨ 무기방 Y 키: 도살자를 세우고 바로 격노
  await ev(() => { const g = window.__game; for (const e of g.enemies) { e.dead = true; e.remove = true; } });
  await page.keyboard.press('KeyY'); await ev(() => window.__wait(.3));
  const yk = await ev(() => { const e = window.__game.enemies.find(b => b.type === 'butcher' && !b.dead); return { has: !!e, rage: !!e?.btRage }; });
  console.log('무기방 Y:', JSON.stringify(yk));
  if (!yk.has || !yk.rage) fails.push('무기방 Y 키로 격노 도살자가 나오지 않음');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
