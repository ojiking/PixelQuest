// [tutlevel] 무기방 튜토리얼 레벨 시험판 (H 키): 단계가 차례로 넘어가는지 — 걷기 → 갱 때리기 → 낭떠러지(떨어지면 제자리) → 점프 → 무기 → 무기로 박살 → 골대 던지기 → 끝 → 무기방
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
const MOBILE = process.argv.includes('--mobile');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage(MOBILE ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } });
  const errs = [], fails = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
  p.on('pageerror', e => errs.push(e.message));
  await p.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await p.addInitScript(() => { window.__flat = true; });
  await p.goto('http://game.test/index.html'); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(1500);
  const ev = (f, a) => p.evaluate(f, a);
  const st = () => ev(() => { const t = window.__game.tut; return t ? { step: t.step, falls: t.falls, goals: t.goals, alive: t.alive().length, x: +window.__game.player.x.toFixed(2), text: t.view()?.full } : null; });
  const waitStep = async (s, ms = 8000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await st(); if (v?.step === s) return v; await p.waitForTimeout(100); } return v; };
  const shot = n => p.screenshot({ path: path.join(OUT, `tut_level_${n}${MOBILE ? '_m' : ''}.png`) });

  ok(await ev(() => { const s = window.__game.stage; return s.segments.length === 1 && s.segments[0].type === 'open' && ![...s.hmap.values()].some(v => v <= -100); }), '[labpit] 무기방 마당은 평평 (낭떠러지 없음)');
  await p.keyboard.press('h'); await p.waitForTimeout(300);   // 무기방 H 키
  let v = await st(); ok(v?.step === 'intro', `시작 = 인사 (${v?.step})`);
  ok(await ev(() => !document.getElementById('aibox').classList.contains('hidden')), '대사 상자 보임');
  ok(await ev(() => window.__game.bot.hidden), '펄리수 안 나옴');
  await p.waitForTimeout(1200); await shot('1_intro');
  v = await waitStep('move', 9000); ok(v?.step === 'move', '인사 뒤 걷기 단계');
  await p.keyboard.down('d'); await p.waitForTimeout(1200); await p.keyboard.up('d');
  v = await waitStep('gangs', 3000); ok(['gangs', 'attack'].includes(v?.step), `걸으면 갱 등장 (${v?.step})`);
  v = await waitStep('attack', 5000); ok(v?.step === 'attack' && v.alive === 3, `공격 단계, 갱 ${v?.alive}`);
  // [tutstrict] 공격 단계에서 대쉬 공격으로 쓰러뜨리면 칭찬 대신 안내, 그 갱은 안 쳐 줌
  for (let k = 0; k < 6 && !(await ev(() => window.__game.tut.log.includes('wrong:attack'))); k++) {
    await ev(() => { const g = window.__game, pl = g.player, e = g.tut.alive()[0]; if (!e) return; e.hp = 1; pl.x = Math.max(1.5, e.x - 3.5); pl.z = e.z; pl.facing = 1; e.cool = 3; e.vx = 0; });
    await p.keyboard.down('d'); await p.keyboard.press('Shift'); await p.waitForTimeout(120); await p.keyboard.press('j'); await p.waitForTimeout(600); await p.keyboard.up('d');
  }
  ok(await ev(() => window.__game.tut.log.includes('wrong:attack') && window.__game.tut.normalKills === 0 && !window.__game.tut.log.includes('praise')), '공격 단계: 대쉬로 쓰러뜨리면 칭찬 없이 안내');
  // 갱을 실제로 때려 잡음 (가장 가까운 갱 옆으로 옮겨 J 연타)
  for (let i = 0; i < 60; i++) {
    const left = await ev(() => { const g = window.__game, pl = g.player, e = g.tut.alive().sort((a, b) => Math.abs(a.x - pl.x) - Math.abs(b.x - pl.x))[0]; if (!e) return 0; if (Math.abs(e.x - pl.x) > 1.3 || Math.abs(e.z - pl.z) > .4) { pl.x = e.x - 1; pl.z = e.z; pl.facing = 1; } return g.tut.alive().length; });
    if (!left) { if ((await st()).step !== 'attack') break; await p.waitForTimeout(300); continue; } await p.keyboard.press('j'); await p.waitForTimeout(140);
    if (i === 8) await shot('2_attack');
  }
  ok(await ev(() => window.__game.tut.log.filter(l => l === 'praise').length >= 1), '갱이 죽을 때 칭찬');
  await waitStep('dash', 9000); ok(await ev(() => window.__game.tut.normalKills >= 3), `일반 공격으로 3명 (${await ev(() => window.__game.tut.normalKills)})`); await p.waitForTimeout(1500); v = await st(); ok(v?.step === 'dash' && v.alive === 2, `다 잡으면 대쉬 공격 단계 (갱 ${v?.alive})`);
  ok(await ev(() => window.__game.tut.base?.text.includes('대쉬')), '대쉬 공격 대사');
  if (process.env.TRACE) console.log(JSON.stringify(await ev(() => { const g = window.__game; return { p: g.player.x, gs: g.tut.gangs.slice(-2).map(e => [+e.x.toFixed(2), e.z, e.dead, e.hp, e.state]) }; })));
  await p.waitForTimeout(500); await shot('2b_dash');
  // 실제 대쉬 공격: 갱 3.5 m 뒤에서 Shift 대쉬 → J
  // [tutstrict] 대쉬 단계에서 일반 공격으로 쓰러뜨리면 칭찬 없이 안내 + 갱을 새로 데려옴
  {
    const before = await ev(() => window.__game.tut.log.filter(l => l === 'praise').length);
    for (let i = 0; i < 40; i++) {
      const left = await ev(() => { const g = window.__game, pl = g.player, e = g.tut.alive()[0]; if (!e) return 0; if (g.tut.dashHits) return -1; pl.x = e.x - 1; pl.z = e.z; pl.facing = 1; return 1; });
      if (left <= 0 || (await ev(() => window.__game.tut.log.includes('wrong:dash')))) break; await p.keyboard.press('j'); await p.waitForTimeout(140);
    }
    const w = await ev(() => ({ wrong: window.__game.tut.log.includes('wrong:dash'), praise: window.__game.tut.log.filter(l => l === 'praise').length, step: window.__game.tut.step }));
    ok(w.wrong && w.praise === before && w.step === 'dash', `대쉬 단계에서 일반 공격 처치 = 칭찬 없이 안내, 단계 그대로 (${JSON.stringify(w)})`);
    await ev(() => { for (const e of window.__game.tut.alive()) { e.hp = 0; e.dead = true; e.remove = true; e.tutCounted = true; } });
    await p.waitForTimeout(2800);
    ok(await ev(() => window.__game.tut.step === 'dash' && window.__game.tut.alive().length > 0), '다 쓰러져도 대쉬를 안 맞혔으면 갱을 다시 데려옴');
  }
  for (let k = 0; k < 10 && !(await ev(() => window.__game.tut.dashHits >= 2)); k++) {
    await ev(() => { const g = window.__game, pl = g.player, e = g.tut.alive().find(q => !q.tutDashed); if (!e) return; pl.x = e.x - 3.5; pl.z = e.z; pl.facing = 1; e.cool = 3; e.vx = 0; });
    await p.keyboard.down('d'); await p.keyboard.press('Shift'); await p.waitForTimeout(120); await p.keyboard.press('j'); await p.waitForTimeout(500); await p.keyboard.up('d');
  }
  ok(await ev(() => window.__game.tut.dashHits >= 2), '대쉬 공격이 갱 둘에게 맞음');
  for (let i = 0; i < 60; i++) {
    const left = await ev(() => { const g = window.__game, pl = g.player, e = g.tut.alive().sort((a, b) => Math.abs(a.x - pl.x) - Math.abs(b.x - pl.x))[0]; if (!e) return 0; if (Math.abs(e.x - pl.x) > 1.3 || Math.abs(e.z - pl.z) > .4) { pl.x = e.x - 1; pl.z = e.z; pl.facing = 1; } return g.tut.alive().length; });
    if (!left) break; await p.keyboard.press('j'); await p.waitForTimeout(140);
  }
  v = await waitStep('jump', 4000); ok(v?.step === 'jump', '대쉬 공격 뒤 다 잡으면 점프 단계');
  // 낭떠러지에 떨어지기 → 핀잔 + 제자리
  await ev(() => { const pl = window.__game.player; pl.x = 22.8; pl.z = 0.4; });
  await p.waitForTimeout(2500); v = await st();
  ok(v.falls === 1 && v.step === 'jump' && v.x < 22, `떨어지면 낭떠러지 앞으로 (falls ${v.falls}, x ${v.x})`);
  ok(await ev(() => window.__game.tut.view()?.full.includes('운동신경')), '떨어지면 핀잔 대사');
  await shot('3_fall');
  // 달려서 점프
  await ev(() => { const pl = window.__game.player; pl.x = 20.2; pl.z = 0.4; pl.facing = 1; });
  await ev(() => { window.__tr = []; const f = () => { const q = window.__game.player; window.__tr.push([+q.x.toFixed(2), +q.y.toFixed(2), q.grounded, q.state]); if (window.__tr.length < 120) requestAnimationFrame(f); }; f(); });
  await p.keyboard.down('d'); await p.waitForTimeout(250); await p.keyboard.press('k'); await p.waitForTimeout(900); await p.keyboard.up('d');
  if (process.env.TRACE) console.log(JSON.stringify(await ev(() => window.__tr)));
  v = await waitStep('weapon', 3000); ok(v?.step === 'weapon', `점프로 건너면 무기 단계 (x ${v?.x}, falls ${v?.falls})`);
  // 무기 줍기
  await p.waitForTimeout(800);
  await ev(() => { const g = window.__game, pl = g.player, it = g.items.find(i => i.kind === 'weapon' && i.type === 'pipe'); pl.x = it.x - .2; pl.z = it.z; });
  if (process.env.TRACE) console.log(JSON.stringify(await ev(() => { const g = window.__game, pl = g.player; return { st: pl.state, x: pl.x, z: pl.z, items: g.items.map(i => [i.kind, i.type, +i.x.toFixed(2), +i.z.toFixed(2), +i.y.toFixed(2)]) }; })));
  for (let k = 0; k < 4 && !(await ev(() => !!window.__game.player.weapon)); k++) { await ev(() => { const g = window.__game, pl = g.player, it = g.items.find(i => i.kind === 'weapon' && i.type === 'pipe'); if (it) { pl.x = it.x - .2; pl.z = it.z; } }); await p.keyboard.press('l'); await p.waitForTimeout(300); }   // 착지 순간엔 L이 안 먹으니 다시
  if (process.env.TRACE) console.log('after', JSON.stringify(await ev(() => { const g = window.__game, pl = g.player; return { st: pl.state, x: pl.x, w: pl.weapon?.type, step: g.tut.step }; })));
  v = await waitStep('play', 2000); ok(v?.step === 'play', '무기를 들면 연주 단계 (갱 풀려남)');
  await p.waitForTimeout(600); await shot('4_play');
  for (let i = 0; i < 80; i++) {
    const left = await ev(() => { const g = window.__game, pl = g.player, e = g.tut.alive().sort((a, b) => Math.abs(a.x - pl.x) - Math.abs(b.x - pl.x))[0]; if (!e) return 0; if (Math.abs(e.x - pl.x) > 1.4 || Math.abs(e.z - pl.z) > .4) { pl.x = e.x - 1.1; pl.z = e.z; pl.facing = 1; } return g.tut.alive().length; });
    if (!left) break; await p.keyboard.press('j'); await p.waitForTimeout(140);
  }
  v = await waitStep('throw', 6000); ok(v?.step === 'throw', `다 박살 내면 던지기 단계 (${v?.step})`);
  ok(await ev(() => !window.__game.player.weapon), '던지기 단계엔 맨손');
  await p.waitForTimeout(1500); await shot('5_throw');
  // [tutthrow] 단계 시작에 바닥 조각·무기가 치워졌는지
  ok(await ev(() => window.__game.gibs.list.length === 0 && !window.__game.items.some(i => i.kind === 'weapon')), '던지기 단계 시작에 바닥 조각·무기를 치움');
  // 어려운 조건: 발밑에 새로 떨어진 팔 조각 + 갱이 살짝 떨어져 있음 + 골대에서 6 m, 깊이 1.4 m 어긋남 — 한 번에 들어가야 함
  await ev(() => { const g = window.__game, pl = g.player, T = g.tut, e = T.alive()[0]; const hx = 52; pl.x = hx - 6; pl.z = 1.8; pl.facing = 1; e.x = pl.x + 1.15; e.z = pl.z + .6; e.vx = e.vz = 0; e.cool = 5; e.state === 'down' || e.setState('idle');
    const d = g.spawnEnemy('grunt', 1); d.x = pl.x + .3; d.z = pl.z; d.severPart('armF', 1, { mode: 'cut' }); d.dead = d.remove = true; const o = g.gibs.list[g.gibs.list.length - 1]; if (o) { o.pos = [pl.x + .2, 0.1, pl.z]; o.rest = true; o.vel = [0, 0, 0]; } });
  ok(await ev(() => window.__game.gibs.list.length > 0), '발밑에 팔 조각 있음');
  await p.keyboard.press('l'); await p.waitForTimeout(400);
  const held = await ev(() => !!window.__game.player.grabbing && !window.__game.player.carry);
  ok(held, 'L = 시체 조각이 아니라 갱을 듦');
  await p.keyboard.press('l'); await p.waitForTimeout(1400);
  v = await st(); let goal = v.goals > 0;
  ok(await ev(() => window.__game.tut.log.includes('aim')), '골대 쪽으로 던지면 조준됨');
  ok(goal, '던진 갱이 골대에 들어감');
  await shot('6_goal');
  v = await waitStep('done', 2000); ok(v?.step === 'done', '골 뒤 끝 대사');
  const t0 = Date.now(); while (Date.now() - t0 < 12000 && await ev(() => !!window.__game.tut)) await p.waitForTimeout(200);
  ok(await ev(() => !window.__game.tut && window.__game.run.lab && !window.__game.lab.trial), '끝나면 무기방 마당으로');
  ok(await ev(() => document.getElementById('aibox').classList.contains('hidden')), '대사 상자 사라짐');
  // [tutskip] 건너뛰기: 다시 시작 → 갱이 나온 뒤 한 번 누르면 확인 안내(아직 진행), 한 번 더 = 끝 → 무기방, 남은 갱은 치움
  await p.keyboard.press('h'); await p.waitForTimeout(300);
  ok(await ev(() => window.__game.tut?.step === 'intro' && !!document.querySelector('#aibox .ai-skip')), '다시 시작 · 건너뛰기 버튼 있음');
  await ev(() => window.__game.tut.go('attack')); await ev(() => window.__game.tut.spawnGangs(2, 10)); await p.waitForTimeout(300);
  const tap = () => MOBILE ? p.tap('#aibox .ai-skip') : p.keyboard.press('Tab');
  await tap(); await p.waitForTimeout(300);
  ok(await ev(() => !!window.__game.tut && document.querySelector('#aibox .ai-skip').classList.contains('armed')), '한 번 누르면 확인 안내만 (아직 진행)');
  await shot('7_skip');
  await p.waitForTimeout(3000);
  ok(await ev(() => !!window.__game.tut && !(window.__game.tut.skipArm > 0)), '시간이 지나면 확인 안내가 풀림');
  await tap(); await p.waitForTimeout(200); await tap(); await p.waitForTimeout(600);
  ok(await ev(() => !window.__game.tut && window.__game.run.lab && !window.__game.lab.trial && !window.__game.enemies.some(e => !e.dead && !e.remove && e.tutGang)), '두 번 누르면 건너뜀 → 무기방, 갱 치움');
  ok(await ev(() => document.getElementById('aibox').classList.contains('hidden')), '건너뛴 뒤 대사 상자 사라짐');
  console.log('ERRORS:', errs.length ? errs : 'none'); console.log(fails.length ? 'FAILS ' + fails.length : 'ALL OK');
  await b.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
