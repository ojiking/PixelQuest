// [rpboss] 챕터 5 뮤턴트 두목 (boss_mutant.js, 수치 config.js RPBOSS·RPBOSS_ATTACKS) — 무기방에서 소환 → 1차전 패턴 → 외골격 전환 → 2차전 패턴 → 부위 떨어짐 → 무너짐 → 조종석 두목 마무리
// ① 1차전: 내려찍기(바로 앞 + 충격파, 점프하면 안 맞음, 주먹 박힘 응징 틈) · 돌진(벽·화면 끝에 박으면 멍함) · 잡아 던지기(안 빠져나오면 내리꽂힘 / J 연타로 빠져나옴) · 졸개 던지기
// ② 1차 체력바가 0 → 죽지 않고 빈 로봇에 올라탐(무적) → 외골격 2차전, 체력바가 다시 참
// ③ 2차전: 회전포 연사(예고 줄 위 주인공은 맞고, 비키면 안 맞음) · 집게(J 연타로 풀기) · 화염 분사 · 발 구르기(졸개 납작) · 피 대신 기름 — 체력 비율에 따라 별 간판·집게·회전포가 떨어짐
// ④ 2차 체력바가 0 → 외골격 무너짐(잔해) → 두목이 튕겨 나옴 → 마무리하면 죽음(보스 처치) ⑤ AI가 스스로 여러 공격 (짧게)
// 스크린샷: out/rpboss_*.jpg (HQ=1 이면 고품질 — 느림)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node rpboss_fight.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const PRE = process.env.HQ ? 'rpboss_hq_' : 'rpboss_';
(async () => {
  const browser = await chromium.launch();
  const errs = [], fails = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  page.setDefaultTimeout(600000);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { window.__wait = (sec) => new Promise(res => { const g = window.__game, t0 = g.time; const r0 = performance.now(); const f = () => (g.time - t0 >= sec || performance.now() - r0 > 60000 ? res() : setTimeout(f, 16)); f(); });
    const g0 = window.__game; window.__freeze = () => { g0.__u ??= g0.update; g0.update = () => true; }; window.__thaw = () => { if (g0.__u) g0.update = g0.__u; }; });
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const shot = async (name) => { await ev(() => window.__freeze()); await page.screenshot({ path: `${SP}/${PRE}${name}.jpg`, quality: 80 }); await ev(() => window.__thaw()); };
  // 무기방 Shift+Q: 소환 (등장 소개 → 넘김)
  await page.keyboard.down('Shift'); await page.keyboard.press('KeyQ'); await page.keyboard.up('Shift');
  await page.waitForTimeout(700); await page.screenshot({ path: `${SP}/${PRE}intro.jpg`, quality: 80 });
  const spawned = await ev(() => { const g = window.__game, e = g.enemies.find(b => b.type === 'rp_boss' && !b.dead); return e ? { phase: e.rpPhase, hp: e.hp, max: e.maxHp, robot: !!e.rpRobot, name: e.def.name } : null; });
  console.log('Shift+Q 소환:', JSON.stringify(spawned));
  if (!spawned || spawned.phase !== 1 || !spawned.robot) fails.push('Shift+Q로 두목(1차전·빈 로봇)이 안 나옴');
  await page.waitForTimeout(3400);   // 등장 소개가 스스로 끝날 때까지 (Esc는 일시 정지)
  if (await ev(() => window.__game.paused)) fails.push('일시 정지됨');
  // 준비: 적 정리, 주인공 x=8 z=0, 두목을 dx에 (cool 99 → 스스로 공격 안 함, 가만히 선 주인공 응징 끔)
  const prep = (o) => ev(async (o) => { const g = window.__game, p = g.player, C = await import('./js/config.js'), M = await import('./js/boss_mutant.js');
    C.RPBOSS.punish.still = 999; g.lab.count = 0; g.lab.attack = true;
    for (const e of g.enemies) { e.dead = true; e.remove = true; } g.projectiles.length = 0; g.lock = null;
    if (g.stage.rpb) { g.stage.rpb.dummies.length = 0; g.stage.rpb.waves.length = 0; g.stage.rpb.thrown.length = 0; }
    p.x = 8; p.z = o.pz ?? 0; p.vx = p.vz = 0; p.setState('idle'); p.invuln = 0; p.hp = p.maxHp; p.facing = 1; p.y = 0; g.camX = 10;
    g.bot.x = 2; g.bot.z = 3;
    const e = M.spawnRpBoss(g, 8 + o.dx, 0, { exo: o.exo }); e.facing = o.dx > 0 ? -1 : 1; e.cool = 99; e.rpSummonT = 999; e.target = p; e.onScreen = () => true;
    window.__e = e; window.__heroDmg = 0; window.__heroDown = false;
    if (!window.__hooked) { window.__hooked = 1; const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === g.player) { window.__heroDmg += d; if (h.knockdown) window.__heroDown = true; } return od(v, d, h, b); }; }
    return { hx: p.x, ex: e.x, robot: e.rpRobot && +e.rpRobot.x.toFixed(1) }; }, o);
  const start = (k) => ev(async (k) => { const M = await import('./js/boss_mutant.js'); const e = window.__e; e.target = window.__game.player; M.rpbossStart(e, k); e.cool = 99; }, k);
  const A = await ev(async () => (await import('./js/config.js')).RPBOSS_ATTACKS);
  // 공격 하나: 예고·맞는 순간 스크린샷 + 주인공 피해·넘어짐
  const run = async (key, o) => {
    await prep(o);
    await start(key);
    const d = A[key];
    await ev((t) => window.__wait(t), d.startup * (o.teleAt ?? .7)); if (o.shot !== false) await shot(`${key}_tele`);
    if (o.during) await ev(o.during);
    await ev((t) => window.__wait(t), d.startup * (1 - (o.teleAt ?? .7)) + (o.hitAt ?? d.active * .5)); if (o.shot !== false) await shot(`${key}_hit`);
    return ev(async (o) => { const g = window.__game, p = g.player, e = window.__e; let down = false; const t0 = g.time;
      while (g.time - t0 < (o.after ?? 1.2)) { if (p.state === 'down') down = true; if (o.jump && p.grounded && p.state !== 'down') { p.vy = 9; p.grounded = false; p.setState('jump'); } await new Promise(r => setTimeout(r, 20)); }
      return { dmg: Math.round(window.__heroDmg), down: down || window.__heroDown, ex: +e.x.toFixed(2), stuck: !!e.rpStuck || !!e.rpDizzy, mul: e.dmgTakenMul }; }, o);
  };
  // ================= 1차전
  const sl = await run('rpbSlam', { dx: 2.8, after: .4 });
  console.log('내려찍기 (가까이):', JSON.stringify(sl));
  if (!(sl.dmg >= 12 && sl.down)) fails.push('내려찍기가 앞 주인공을 맞혀 넘어뜨리지 않음');
  const stuck = await ev(async () => { const e = window.__e; await window.__wait(.1); return { stuck: !!e.rpStuck, mul: e.dmgTakenMul }; });
  console.log(' 주먹 박힘:', JSON.stringify(stuck));
  if (!stuck.stuck || !(stuck.mul > 1)) fails.push('내려찍은 뒤 응징 틈(주먹 박힘)이 없음');
  const wv = await run('rpbSlam', { dx: 6.2, after: 1.2, shot: false });
  console.log('충격파 (6 m, 서 있음):', JSON.stringify(wv));
  if (!(wv.dmg > 0)) fails.push('충격파가 서 있는 주인공을 안 맞힘');
  const wj = await run('rpbSlam', { dx: 6.2, after: 1.2, shot: false, jump: true, teleAt: .95 });
  console.log('충격파 (6 m, 점프):', JSON.stringify(wj));
  if (wj.dmg > 0) fails.push('점프했는데 충격파에 맞음');
  await page.waitForTimeout(100); await shot('wave');
  const ch = await run('rpbCharge', { dx: 6, after: 1.6, teleAt: .8, hitAt: .3 });
  const daze = await ev(async () => { const e = window.__e; return { daze: (e.attack?.rpDaze ?? 0) > 0 || !!e.attack?.rpBump, ex: +e.x.toFixed(1) }; });
  console.log('돌진:', JSON.stringify(ch), '머리 박음:', JSON.stringify(daze));
  if (!(ch.dmg >= 10 && ch.down)) fails.push('돌진이 라인 위 주인공을 맞히지 않음');
  const gr = await run('rpbGrab', { dx: 2.6, after: 2.4, teleAt: .8, hitAt: .4 });
  console.log('잡아 던지기 (연타 없음):', JSON.stringify(gr));
  if (!(gr.dmg >= 15 && gr.down)) fails.push('잡아 던지기가 주인공을 내리꽂지 않음');
  await prep({ dx: 2.6 }); await start('rpbGrab');
  const esc = await ev(async () => { const g = window.__game, e = window.__e, p = g.player; const send = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
    let held = false; const t0 = g.time;
    while (g.time - t0 < 3) { if (e.attack?.rpHold) held = true; if (held && e.attack?.rpHold) { send('keydown', 'KeyJ'); await window.__wait(.03); send('keyup', 'KeyJ'); await window.__wait(.05); } else await window.__wait(.03); if (held && !e.attack?.rpHold) break; }
    await window.__wait(.1);
    return { held, stagger: !!e.attack?.rpStagger, escapes: e.rpEscapes ?? 0, heroState: p.state, dmg: Math.round(window.__heroDmg) }; });
  console.log('잡아 던지기 (J 연타):', JSON.stringify(esc));
  if (!esc.held || !esc.escapes) fails.push('J 연타로 두목 손아귀에서 못 빠져나옴');
  await shot('grab_escape');
  const hu = await run('rpbHurl', { dx: 5.5, after: 1.4, teleAt: .75, hitAt: .05 });
  console.log('졸개 던지기:', JSON.stringify(hu));
  if (!(hu.dmg >= 8)) fails.push('던진 졸개가 주인공을 안 맞힘');
  // ================= 전환: 1차 체력바 0 → 올라탐
  await prep({ dx: 4 });
  const tr = await ev(async () => { const g = window.__game, e = window.__e, p = g.player; const { applyHit } = await import('./js/combat.js');
    const rb = e.rpRobot, max1 = e.maxHp, food0 = g.items.filter(i => i.kind === 'food').length;
    applyHit(g, e, { attacker: p, dmg: e.hp + 50, knock: 2, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 });
    const afterHit = { dead: e.dead, hp: e.hp };
    await window.__wait(.9);
    const mid = { key: e.attack?.key, invuln: e.invuln > 0 };
    await window.__wait(1.1);
    return { max1, max1Want: Math.round(350 * e.rpHpMul), food: g.items.filter(i => i.kind === 'food').length - food0, afterHit, mid, robotX: rb && +rb.x.toFixed(1), ex: +e.x.toFixed(1) }; });
  await shot('board_leap');
  const tr2 = await ev(async () => { const e = window.__e; await window.__wait(1.4); return { phase: e.rpPhase, hp: e.hp, max: e.maxHp, name: e.def.name, model: e.modelKey, dead: e.dead }; });
  console.log('전환:', JSON.stringify(tr), '→', JSON.stringify(tr2));
  if (tr.max1 !== tr.max1Want) fails.push(`1차전 체력이 절반(350)이 아님 (${tr.max1})`);   // [rpease]
  if (!(tr.food >= 2)) fails.push(`1차전을 깨도 회복 음식이 안 떨어짐 (${tr.food})`);   // [rpease]
  if (tr.afterHit.dead || tr.afterHit.hp < 1) fails.push('1차 체력바 0에서 두목이 죽어 버림');
  if (tr.mid.key !== 'rpbBoard' || !tr.mid.invuln) fails.push('올라타는 동안 무적 연출이 아님');
  if (tr2.phase !== 2 || tr2.model !== 'rp_boss_exo' || tr2.hp !== tr2.max) fails.push('외골격 2차전으로 안 바뀜 (체력바도 다시 차야 함)');
  await ev(() => window.__wait(.8)); await shot('exo');
  // ================= 2차전 (Shift+R 경로와 같은 spawnRpBoss exo)
  const gun = await run('rpxGun', { dx: 6, exo: true, after: 1.0, teleAt: .9, hitAt: .7 });
  console.log('회전포 (예고 줄 위):', JSON.stringify(gun));
  if (!(gun.dmg >= 8)) fails.push('회전포가 예고 줄 위 주인공을 안 맞힘');
  const gunOff = await run('rpxGun', { dx: 6, exo: true, after: 1.6, teleAt: .9, hitAt: .05, shot: false, during: 'window.__game.player.z = window.__e.attack.rpLineZ + 1.8' });
  console.log('회전포 (줄 밖으로 비킴):', JSON.stringify(gunOff));
  if (gunOff.dmg > 0) fails.push('예고 줄 밖인데 회전포에 맞음');
  await prep({ dx: 3.2, exo: true }); await start('rpxClaw');
  const claw = await ev(async () => { const g = window.__game, e = window.__e, p = g.player; const send = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
    let held = false, shotT = null; const t0 = g.time;
    while (g.time - t0 < 3.5) { if (e.attack?.rpHold) { if (!held) shotT = g.time; held = true; } if (held && g.time - shotT > .5 && e.attack?.rpHold) { send('keydown', 'KeyJ'); await window.__wait(.03); send('keyup', 'KeyJ'); await window.__wait(.05); } else await window.__wait(.03); if (held && !e.attack?.rpHold) break; }
    return { held, escapes: e.rpEscapes ?? 0, dmg: Math.round(window.__heroDmg) }; });
  console.log('집게 (J 연타):', JSON.stringify(claw));
  if (!claw.held || !claw.escapes) fails.push('집게에 잡혔다가 J 연타로 못 풀림');
  await prep({ dx: 3.2, exo: true }); await start('rpxClaw');
  await ev(async () => { const e = window.__e; while (!e.attack?.rpHold && e.attack) await window.__wait(.03); await window.__wait(.4); }); await shot('rpxClaw_hold');
  const fl = await run('rpxFlame', { dx: 3.2, exo: true, after: .8, teleAt: .8, hitAt: .8 });
  console.log('화염 분사:', JSON.stringify(fl));
  if (!(fl.dmg >= 5)) fails.push('화염 분사가 앞 주인공을 안 맞힘');
  const st = await run('rpxStomp', { dx: 1.8, exo: true, after: .8, teleAt: .8, hitAt: .05, pz: 0 });
  console.log('발 구르기:', JSON.stringify(st));
  if (!(st.dmg >= 10)) fails.push('발 구르기가 가까운 주인공을 안 맞힘');
  // 졸개가 발밑에 깔림 → 납작 (골드)
  await prep({ dx: 6, exo: true });
  const pan = await ev(async () => { const g = window.__game, e = window.__e; const M = await import('./js/boss_mutant.js');
    const m = g.spawnEnemy('grunt', 1); m.x = e.x + e.facing * .9; m.z = e.z + .3; m.cool = 99; const s0 = g.run.scrap;
    M.rpbossStart(e, 'rpxStomp'); e.cool = 99; const t0 = g.time; while (g.time - t0 < 1.7) { if (!m.dead) { m.x = e.x + e.facing * .9; m.z = e.z + .3; m.vx = m.vz = 0; } await window.__wait(.02); } return { dead: m.dead, gold: g.run.scrap - s0 }; });
  console.log('발밑 졸개:', JSON.stringify(pan));
  if (!pan.dead || !(pan.gold > 0)) fails.push('발밑 졸개가 납작해지지 않음 (골드도)');
  // 외골격 부위가 떨어짐 + 기름
  await prep({ dx: 4, exo: true });
  const br = await ev(async () => { const g = window.__game, e = window.__e, p = g.player; const { applyHit } = await import('./js/combat.js');
    const out = [];
    for (const f of [.65, .35, .1]) { applyHit(g, e, { attacker: p, dmg: e.hp - e.maxHp * f, knock: 1, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); await window.__wait(.5); out.push({ f, broken: [...e.rpBroken], parts: (g.stage.rpb?.parts.length ?? 0) }); }
    return { out, blood: !!e.destructible, gun: e.parts.armB.alive, claw: e.parts.armF.alive }; });
  console.log('부위 떨어짐:', JSON.stringify(br));
  if (br.out[0].broken[0] !== 'head' || br.out[2].broken.length !== 3 || br.gun || br.claw) fails.push('체력에 따라 외골격 부위가 안 떨어짐');
  await ev(() => window.__wait(.6)); await shot('exo_broken');
  // [rpease] 부위가 떨어지면 1.5초 멍함 (공격 끊김·새 공격 없음·받는 피해 늘어남)
  await prep({ dx: 3, exo: true });
  const stun = await ev(async () => { const g = window.__game, e = window.__e, p = g.player; const { applyHit } = await import('./js/combat.js'); const M = await import('./js/boss_mutant.js');
    e.cool = 0; M.rpbossStart(e, 'rpxStomp'); await window.__wait(.2); const during = e.attack?.key;
    applyHit(g, e, { attacker: p, dmg: e.hp - e.maxHp * .65, knock: 1, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 });
    const t0 = g.time, s0 = e.rpStunT ?? 0, mul = e.dmgTakenMul; let attacked = null;
    let mulIn = 1; while (g.time - t0 < 1.35) { if (e.attack && !attacked) attacked = e.attack.key; await window.__wait(.05); if (g.time - t0 < .5) mulIn = e.dmgTakenMul; }
    const still = e.rpStunT > 0; await window.__wait(.5);
    return { during, cut: !e.attack || attacked == null, stun0: +s0.toFixed(2), mul: mulIn, attacked, still, over: !(e.rpStunT > 0), mulAfter: e.dmgTakenMul }; });
  console.log('부위 떨어짐 → 멍함:', JSON.stringify(stun));
  if (!(stun.stun0 >= 1.4) || stun.attacked || !(stun.mul > 1) || !stun.over) fails.push('부위가 떨어져도 1.5초 멍함(응징 틈)이 없음');
  // ================= 끝: 2차 체력바 0 → 무너짐 → 조종석 두목 → 마무리
  const wr = await ev(async () => { const g = window.__game, e = window.__e, p = g.player; const { applyHit } = await import('./js/combat.js');
    applyHit(g, e, { attacker: p, dmg: e.hp + 99, knock: 1, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 });
    await window.__wait(.15); const a = { dead: e.dead, key: e.attack?.key };
    await window.__wait(1.05); return a; });
  await shot('wreck');
  const pl = await ev(async () => { const e = window.__e, g = window.__game; await window.__wait(2.0); return { phase: e.rpPhase, model: e.modelKey, hp: e.hp, max: e.maxHp, wreck: g.stage.rpb.dummies.some(d => d.rpKind === 'wreck'), dead: e.dead, state: e.state }; });
  console.log('무너짐:', JSON.stringify(wr), '→ 조종석 두목:', JSON.stringify(pl));
  if (wr.dead || wr.key !== 'rpxWreck') fails.push('2차 체력바 0에서 무너지는 연출이 아님');
  if (pl.phase !== 3 || pl.model !== 'rp_boss' || !pl.wreck) fails.push('두목이 조종석에서 안 나옴 (잔해도)');
  await ev(() => window.__wait(1.0)); await shot('pilot');
  const kill = await ev(async () => { const g = window.__game, e = window.__e, p = g.player; const { applyHit } = await import('./js/combat.js');
    p.x = e.x - 1.2; p.z = e.z; const s0 = g.run.scrap; let n = 0;
    while (!e.dead && n++ < 40) { applyHit(g, e, { attacker: p, dmg: 15, knock: 3, dir: 1, zone: 'mid', sever: .5, hitstop: 0, shake: 0 }); await window.__wait(.15); }
    return { dead: e.dead, hits: n, gold: g.run.scrap - s0 }; });
  await page.waitForTimeout(150); await shot('kill');
  console.log('마무리:', JSON.stringify(kill));
  if (!kill.dead) fails.push('조종석 두목을 마무리해도 안 죽음');
  // ================= AI가 스스로 (1차전 12초 + 2차전 12초)
  for (const exo of [false, true]) {
    await prep({ dx: 5, exo });
    const ai = await ev(async () => { const g = window.__game, e = window.__e, p = g.player; e.cool = .5; e.rpSummonT = 4; const seen = {}; const t0 = g.time; let prev = null;
      while (g.time - t0 < 12) { p.hp = p.maxHp; const k = e.attack?.key ?? null; if (k && k !== prev) seen[k] = (seen[k] || 0) + 1; prev = k; await window.__wait(.05); }
      return { seen, minions: g.enemies.filter(m => !m.isBoss && !m.dead).length }; });
    console.log(exo ? 'AI 2차전:' : 'AI 1차전:', JSON.stringify(ai));
    if (Object.keys(ai.seen).length < 2) fails.push(`AI ${exo ? '2' : '1'}차전이 공격을 거의 안 씀`);
    await shot(exo ? 'ai_exo' : 'ai_bare');
  }
  // Shift+R: 바로 2차전
  await prep({ dx: 5 });
  await page.keyboard.down('Shift'); await page.keyboard.press('KeyR'); await page.keyboard.up('Shift'); await page.waitForTimeout(300);
  const sr = await ev(() => { const g = window.__game, e = g.enemies.find(b => b.type === 'rp_boss' && !b.dead); return e && { phase: e.rpPhase, model: e.modelKey }; });
  console.log('Shift+R:', JSON.stringify(sr));
  if (!sr || sr.phase !== 2) fails.push('Shift+R로 바로 2차전이 안 됨');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
