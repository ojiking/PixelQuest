// 육포 공장 적 개성 공격 (2026-12-01, js/factory_foes.js): 무기방에서 종류별로 세워 놓고 새 행동이 실제로 나오고 효과가 있는지 확인
//  인간돼지: 매달리기(붙음·물어뜯기·이동 느려짐) → J 연타로 털어내기 / L로 뜯어내 번쩍 들기 / 펄리수가 떼어냄 / 최대 2마리 / 무리 시차
//  도살꾼: 4연속 난도질(여러 번 맞음) · 도약 내려찍기(착지 판정)
//  해체꾼: 갈고리(맞으면 끌려옴 → 식칼 후속타) · 식칼 던지기(날아감, 빗나가면 다른 적을 벰)
//  조련사: 긴 사슬 휩쓸기(먼 거리에서 맞음) · 호루라기(인간돼지 광분 — 빨라짐) · 사슬 낚아채기
//  무기방 V 키 순환. 예고·동작 순간 스크린샷 out/foes_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const HQ = process.argv.includes('hq');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript((hq) => { try { localStorage.clear(); } catch {} if (hq) window.__forceHQ = true; }, HQ);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  // 도구: 적 정리·세우기·게임 시간 기다리기(조건이 맞으면 멈춤)
  await ev(async () => {
    const g = window.__game, C = await import('./js/config.js');
    window.__C = C; C.FACTORY_FOES.pig.eat.chance = 0;   // [foevar] 시체 먹기는 이 테스트의 움직임 측정을 흐림 — foe_variety.js에서 따로 봄
    window.__T = {
      clear() { for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); } g.foeShots = []; g.foeLog = {}; const p = g.player; p.latchers = []; if (p.state !== 'idle') p.setState('idle'); p.x = 14; p.z = .6; p.vx = p.vz = 0; p.facing = 1; p.weapon = null; p.grabbing = null; g.lab.count = 0; g.lab.attack = true; },
      spawn(type, dx, dz = 0, o = {}) { const p = g.player, e = g.spawnEnemy(type, dx > 0 ? 1 : -1); e.x = p.x + dx; e.z = p.z + dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = dx > 0 ? -1 : 1; Object.assign(e, o); return e; },
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
    };
    g.foeShow = false; g.bot.x = -60;
  });
  const shot = async (name, condSrc, sec = 10) => {   // 조건이 맞는 순간 멈추고 찍음
    const ok = await ev(async ({ src, sec }) => { const g = window.__game; const f = new Function('g', 'p', 'return (' + src + ')'); const r = await window.__T.wait(sec, () => f(g, g.player)); if (r) g.running = false; return r; }, { src: condSrc, sec });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SP}/foes_${name}.png` });
    await ev(() => { window.__game.running = true; });
    return ok;
  };

  // ============ 인간돼지 매달리기
  console.log('\n[인간돼지]');
  await ev(() => { window.__T.clear(); window.__C.FACTORY_FOES.pig.latch.chance = 1; window.__C.FACTORY_FOES.pig.lunge.chance = 0; window.__T.spawn('humanpig', 3.5); });
  check(await shot('pig_latch', "p.latchers?.length >= 1 && p.latchers[0].latchT > .25", 10), '덮치면 주인공에게 매달림');
  let r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T;
    await T.wait(1.6);
    return { st: p.state, n: p.latchers?.length, bites: g.foeLog.bite || 0, pigState: p.latchers?.[0]?.state };
  });
  console.log('  ', JSON.stringify(r));
  check(r.bites >= 2 && r.pigState === 'latch', `매달려서 계속 물어뜯음 (물기 ${r.bites}회)`);
  // 이동이 느려짐: 오른쪽으로 걸어 봄
  await page.keyboard.down('KeyD');
  r = await ev(async () => { const g = window.__game, p = g.player; await window.__T.wait(.3); await window.__T.wait(1, () => p.state === 'latched' && p.vx > 0); const out = { vx: p.vx, spd: p.spd, st: p.state }; return out; });
  await page.keyboard.up('KeyD');
  console.log('  ', JSON.stringify(r));
  check(r.st === 'latched' && r.vx > 0 && r.vx < r.spd * .6, `매달린 동안 이동이 느려짐 (vx ${r.vx?.toFixed(2)} / 보통 ${r.spd})`);
  // J 연타로 털어내기
  for (let i = 0; i < 9; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(90); if (await ev(() => (window.__game.foeLog.shake || 0) > 0)) break; }
  r = await ev(async () => { const g = window.__game, p = g.player; await window.__T.wait(.2); const e = g.enemies.find(e => e.type === 'humanpig'); return { shake: g.foeLog.shake || 0, n: p.latchers.length, pig: e?.state, dead: e?.dead }; });
  console.log('  ', JSON.stringify(r));
  check(r.shake >= 1 && r.n === 0 && (r.pig === 'down' || r.dead), 'J 연타로 털어냄 (돼지가 날아가 넘어짐)');
  // L 키: 뜯어내 번쩍 들기
  await ev(async () => { const g = window.__game, p = g.player; await window.__T.wait(1.2); });
  r = await ev(async () => { const g = window.__game, p = g.player; const ok = await window.__T.wait(10, () => p.latchers?.length >= 1 && p.state === 'latched'); return ok; });
  await page.keyboard.press('KeyL'); await page.waitForTimeout(150);
  r = await ev(async () => { const g = window.__game, p = g.player; await window.__T.wait(.2); return { st: p.state, grab: p.grabbing?.type, rip: g.foeLog.rip || 0, n: p.latchers.length }; });
  console.log('  ', JSON.stringify(r));
  check(r.rip >= 1 && r.st === 'grab' && r.grab === 'humanpig' && r.n === 0, 'L 키로 뜯어내 머리 위로 번쩍 들기');
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(600);
  // 펄리수가 떼어냄
  await ev(() => { const g = window.__game; window.__T.clear(); window.__T.spawn('humanpig', 3.5); });
  r = await ev(async () => { const g = window.__game, p = g.player, b = g.bot, T = window.__T;
    const ok = await T.wait(10, () => p.latchers?.length >= 1);
    Object.assign(b, { hidden: false, koT: 0, x: p.x - 2, z: p.z + .3, hp: b.maxHp }); b.setState('idle');
    const off = await T.wait(8, () => !p.latchers?.length);
    const e = g.enemies.find(e => e.type === 'humanpig');
    const out = { latched: ok, off, pig: e?.state, dead: !!e?.dead, by: g.foeLog.shake || 0 };
    Object.assign(b, { hidden: true, x: -60, koT: 1e9 }); b.setState('ko');
    return out; });
  console.log('  ', JSON.stringify(r));
  check(r.latched && r.off && r.by === 0, '펄리수가 매달린 돼지를 때려 떼어냄');
  // 최대 2마리 + 무리 시차
  await ev(() => { const T = window.__T; T.clear(); for (let i = 0; i < 4; i++) T.spawn('humanpig', (i % 2 ? -1 : 1) * (9 + i * .4), (i - 1.5) * .4); });
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, pigs = g.enemies.filter(e => e.type === 'humanpig'), go = new Map(); let max = 0;
    const t0 = g.time;
    await T.wait(9, () => { for (const e of pigs) if (!go.has(e) && e.state === 'walk' && Math.hypot(e.vx, e.vz) > 1.5) go.set(e, +(g.time - t0).toFixed(2)); max = Math.max(max, p.latchers?.length || 0); return false; });
    return { max, starts: [...go.values()].sort((a, b) => a - b) }; });
  console.log('  ', JSON.stringify(r));
  check(r.max === 2, `동시에 매달리는 수 최대 2 (관측 ${r.max})`);
  check(r.starts.length >= 3 && r.starts[r.starts.length - 1] - r.starts[0] > .15, `무리가 시차를 두고 출발 (${r.starts.join(', ')})`);
  await ev(() => { window.__C.FACTORY_FOES.pig.latch.chance = .55; window.__C.FACTORY_FOES.pig.lunge.chance = .55; });

  // ============ 인간돼지 난폭한 움직임 (2026-12-02): 지그재그 · 박치기 도약 · 뛰어넘기 · 광란 돌진 · 따로 쓰는 공격 차례 · 화면 끝에서 더 기어 나옴
  console.log('\n[인간돼지 난폭]');
  await ev(() => { window.__C.FACTORY_FOES.pig.lunge.chance = 0; });
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const p = g.player; const e = T.spawn('humanpig', 13, 0, { mad: true, madDelay: 0, cool: 99 }); let zMin = 9, zMax = -9, jinks = 0, lastVz = 0;
    await T.wait(2.5, () => Math.abs(e.x - p.x) < 2.6, () => { zMin = Math.min(zMin, e.z); zMax = Math.max(zMax, e.z); if (Math.sign(e.vz) !== Math.sign(lastVz) && Math.abs(e.vz) > .5) jinks++; lastVz = e.vz; });
    return { zSpan: +(zMax - zMin).toFixed(2), jinks, spasm: +(e.spasm ?? 0).toFixed(2) }; });
  console.log('  ', JSON.stringify(r));
  check(r.zSpan > .8 && r.jinks >= 2, `지그재그로 홱홱 꺾으며 달려듦 (라인 폭 ${r.zSpan} m, 방향 바꿈 ${r.jinks}번)`);
  check(r.spasm > .2, `달리며 경련 (세기 ${r.spasm})`);
  // 박치기 도약: 3~5 m에서 웅크렸다 날아들어 들이받음 (주인공이 밀려남)
  await ev(() => { const T = window.__T; T.clear(); window.__C.FACTORY_FOES.pig.lunge.chance = 1; T.spawn('humanpig', 4.2, 0, { mad: true, madDelay: 0, cool: 0, lungeCd: 0 }); });
  check(await shot('pig_lunge_tele', "g.enemies.some(e => e.attack?.key === 'eLunge' && e.attack.t > .2 && e.attack.t < e.attack.def.startup)", 6), '박치기 도약 예고(웅크려 부들부들)');
  check(await shot('pig_lunge_air', "g.enemies.some(e => e.attack?.key === 'eLunge' && e.attack.launched && e.y > e.groundY + .2)", 3), '박치기 도약 (공중)');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, x0 = p.x; await T.wait(2, () => (g.foeLog.lungeHit || 0) > 0); await T.wait(.25); return { lunge: g.foeLog.lunge || 0, hit: g.foeLog.lungeHit || 0, pushed: +Math.abs(p.x - x0).toFixed(2) }; });
  console.log('  ', JSON.stringify(r));
  check(r.lunge >= 1 && r.hit >= 1 && r.pushed > .4, `박치기가 맞고 주인공이 밀려남 (${r.pushed} m)`);
  await ev(() => { window.__C.FACTORY_FOES.pig.lunge.chance = 0; });
  // 뛰어넘기: 앞에 멈춘 돼지를 뒤 돼지가 넘어 감
  await ev(() => { const T = window.__T; T.clear(); T.spawn('humanpig', 5, 0, { mad: true, madDelay: 99, cool: 99 }); T.spawn('humanpig', 7.5, 0, { mad: true, madDelay: 0, cool: 99, zigPh: 0, jinkT: 99 }); window.__C.FACTORY_FOES.pig.zig.amp = 0; });
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(4, () => (g.foeLog.hopOver || 0) > 0); return { hopOver: g.foeLog.hopOver || 0, hop: g.foeLog.hop || 0 }; });
  await ev(() => { window.__C.FACTORY_FOES.pig.zig.amp = 1.5; });
  console.log('  ', JSON.stringify(r));
  check(r.hopOver >= 1, '앞을 막은 인간돼지를 뛰어넘음');
  // 떼거리: 10마리 — 공격 차례(동시에 덤비는 수)가 정해진 수를 넘지 않음, 광란 돌진이 나옴
  await ev(() => { const T = window.__T; T.clear(); window.__C.FACTORY_FOES.pig.lunge.chance = .55; for (let i = 0; i < 10; i++) T.spawn('humanpig', (i % 2 ? -1 : 1) * (6 + i * .5), (i % 5 - 2) * .8); });
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, P = window.__C.FACTORY_FOES.pig; let maxAtk = 0, t0 = performance.now(), frames = 0, g0 = g.time;
    await T.wait(6, null, () => { frames++; maxAtk = Math.max(maxAtk, g.enemies.filter(e => e.type === 'humanpig' && !e.dead && e.state === 'attack' && e.target === p).length); });
    return { maxAtk, limit: P.tokens + P.rageExtra, burst: g.foeLog.burst || 0, lunge: g.foeLog.lunge || 0, latch: g.foeLog.latch || 0, alive: g.enemies.filter(e => !e.dead).length }; });
  console.log('  ', JSON.stringify(r));
  check(r.maxAtk >= 2 && r.maxAtk <= r.limit, `떼거리 공격 차례: 동시에 덤비는 인간돼지 ${r.maxAtk} (최대 ${r.limit})`);
  check(r.burst >= 1, `광란 돌진 (${r.burst}번)`);
  await page.screenshot({ path: `${SP}/foes_pig_swarm.png` });
  // 화면 끝에서 더 기어 나옴 (전투 구역 흉내: 단계 3 웨이브)
  r = await ev(async () => { const g = window.__game, T = window.__T, { pigTrickle } = await import('./js/factory_foes.js'); T.clear(); g.player.latchers = [];
    const L = { zone: { tier: 3 }, wave: 0 }, n0 = g.enemies.length; let last = g.time; await T.wait(25, () => L.trLeft === 0, () => { pigTrickle(g, L, g.time - last, true); last = g.time; });   // 평범한 무기방 마당에서도 (any)
    const pigs = g.enemies.filter(e => e.trickle && !e.dead); return { n: pigs.length, edge: pigs.every(e => Math.abs(e.x - g.camX) > g.viewHalf - 1.5) || pigs.length === 0, log: g.foeLog.trickle || 0 }; });
  console.log('  ', JSON.stringify(r));
  check(r.log === 5, `싸우는 동안 화면 끝에서 인간돼지가 더 기어 나옴 (${r.log}마리)`);

  // ============ 도살꾼
  console.log('\n[도살꾼]');
  await ev(() => { const T = window.__T; T.clear(); T.spawn('cannibal', 1.9, 0, { leapCd: 99, cool: .3 }); });
  check(await shot('cannibal_flurry_tele', "g.enemies.some(e => e.attack?.key === 'eFlurry' && e.attack.t > .35 && e.attack.t < .55)", 10), '난도질 예고(치켜들고 부들부들)');
  r = await ev(async () => { const g = window.__game, T = window.__T, e = g.enemies.find(e => e.type === 'cannibal');
    const hits = []; const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === g.player && h.attacker === e) hits.push({ t: +g.time.toFixed(2), key: e.attack?.key }); return od(v, d, h, b); };
    const x0 = e.x; await T.wait(3, () => e.attack?.key === 'eFlurry' && e.attack.t > e.attack.def.startup + e.attack.def.active);
    g.onDamage = od;
    return { hits: hits.filter(h => h.key === 'eFlurry').length, moved: +Math.abs(e.x - x0).toFixed(2), swings: g.foeLog.flurryHit || 0 }; });
  console.log('  ', JSON.stringify(r));
  check(r.hits >= 3, `난도질이 여러 번 연속으로 맞음 (${r.hits}회)`);
  check(r.moved > .5, `난도질하며 밀고 들어옴 (${r.moved} m)`);
  await ev(() => { const T = window.__T; T.clear(); T.spawn('cannibal', 4.2, 0, { leapCd: 0, cool: .2 }); });
  check(await shot('cannibal_leap_air', "g.enemies.some(e => e.attack?.key === 'eLeap' && e.attack.launched && e.y > e.groundY + .9)", 10), '도약 (공중)');
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(2, () => (g.foeLog.leapHit || 0) > 0); return { leap: g.foeLog.leap || 0, hit: g.foeLog.leapHit || 0, st: g.player.state }; });
  console.log('  ', JSON.stringify(r));
  check(r.leap >= 1 && r.hit >= 1, '도약 내려찍기가 착지하며 맞음');
  await page.screenshot({ path: `${SP}/foes_cannibal_leap_land.png` });

  // ============ 해체꾼
  console.log('\n[해체꾼]');
  await ev(() => { const T = window.__T; T.clear(); window.__C.FACTORY_FOES.skinner.hook.chance = 1; T.spawn('skinner', 5.5, 0, { hookCd: 0, cool: .3 }); });
  check(await shot('skinner_hook_tele', "g.enemies.some(e => e.attack?.key === 'eHook' && e.attack.t > .3 && e.attack.t < .5)", 10), '갈고리 예고(머리 위로 빙빙)');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'skinner'); const d0 = Math.abs(e.x - p.x);
    await T.wait(3, () => (g.foeLog.hookHit || 0) > 0); await T.wait(.25); return { hit: g.foeLog.hookHit || 0, d0: +d0.toFixed(2), pulling: g.foeShots?.some(s => s.phase === 'pull') }; });
  check(r.hit >= 1, '갈고리가 날아가 걸림');
  await page.screenshot({ path: `${SP}/foes_skinner_hook_pull.png` });
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'skinner');
    await T.wait(2, () => (g.foeLog.hookPull || 0) > 0); const d1 = Math.abs(e.x - p.x);
    await T.wait(1.5, () => (g.foeLog.cleaveHit || 0) > 0);
    return { pull: g.foeLog.hookPull || 0, d1: +d1.toFixed(2), cleave: g.foeLog.cleaveHit || 0, st: p.state }; });
  console.log('  ', JSON.stringify(r));
  check(r.pull >= 1 && r.d1 < 1.6, `갈고리에 끌려옴 (거리 ${r.d1} m)`);
  check(r.cleave >= 1, '끌려온 뒤 식칼 내려찍기');
  await ev(() => { const T = window.__T; T.clear(); window.__C.FACTORY_FOES.skinner.hook.chance = 0; T.spawn('skinner', 6, 0, { hookCd: 99, cool: .3 }); });
  check(await shot('skinner_cleaver_fly', "g.foeShots?.some(s => s.kind === 'cleaver' && Math.abs(s.x - g.enemies.find(e => e.type === 'skinner').x) > 1.5)", 10), '식칼이 빙글빙글 날아감');
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(2, () => (g.foeLog.cleaverHit || 0) > 0); return { thrown: g.foeLog.cleaver || 0, hit: g.foeLog.cleaverHit || 0 }; });
  console.log('  ', JSON.stringify(r));
  check(r.thrown >= 1 && r.hit >= 1, '던진 식칼이 주인공을 맞힘');
  // 빗나간 식칼이 다른 적을 벰 (사이에 깡패)
  await ev(() => { const T = window.__T; T.clear(); T.spawn('skinner', 6.5, 0, { hookCd: 99, cool: .3 }); T.spawn('grunt', 2.6, 0, { cool: 99, weapon: null }); });
  r = await ev(async () => { const g = window.__game, T = window.__T; const gr = g.enemies.find(e => e.type === 'grunt'); await T.wait(8, () => (g.foeLog.cleaverFF || 0) > 0); return { ff: g.foeLog.cleaverFF || 0, gruntHp: gr.hp, max: gr.maxHp }; });
  console.log('  ', JSON.stringify(r));
  check(r.ff >= 1 && r.gruntHp < r.max, '날아가던 식칼이 사이에 있던 다른 적을 벰');
  await ev(() => { window.__C.FACTORY_FOES.skinner.hook.chance = .55; });

  // ============ 조련사
  console.log('\n[조련사]');
  await ev(() => { const T = window.__T; T.clear(); T.spawn('handler', 3.0, 0, { roarCd: 99, yankCd: 99, cool: .3 }); });
  check(await shot('handler_sweep_tele', "g.enemies.some(e => e.attack?.key === 'eSweep' && e.attack.t > .45 && e.attack.t < .65)", 10), '휩쓸기 예고(사슬을 머리 위로 빙빙)');
  check(await shot('handler_sweep', "g.enemies.some(e => e.attack?.key === 'eSweep' && e.attack.t > e.attack.def.startup + .1)", 3), '휩쓸기');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'handler'); let dx = null;
    const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === p && h.attacker === e && e.attack?.key === 'eSweep' && dx == null) dx = +Math.abs(e.x - p.x).toFixed(2); return od(v, d, h, b); };
    await T.wait(6, () => dx != null); g.onDamage = od; return { dx, hit: g.foeLog.sweepHit || 0 }; });
  console.log('  ', JSON.stringify(r));
  check(r.dx != null && r.dx > 2.2, `긴 사슬 휩쓸기가 먼 거리에서 맞음 (${r.dx} m)`);
  // 호루라기 → 인간돼지 광분
  await ev(() => { const T = window.__T; T.clear(); const h = T.spawn('handler', 6, 0, { roarCd: 0, yankCd: 99, cool: .2 }); for (let i = 0; i < 3; i++) T.spawn('humanpig', 8 + i * .7, (i - 1) * .6, { cool: 99 }); });
  check(await shot('handler_roar_tele', "g.enemies.some(e => e.attack?.key === 'eRoar' && e.attack.t > .4 && e.attack.t < .7)", 8), '호루라기 예고(고개를 젖힘)');
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(3, () => (g.foeLog.roar || 0) > 0); const pigs = g.enemies.filter(e => e.type === 'humanpig' && !e.dead);
    for (const e of pigs) e.cool = 0;
    let vmax = 0; await T.wait(1.2, () => { for (const e of pigs) if (e.state === 'walk' && !e.dead) vmax = Math.max(vmax, Math.abs(e.vx)); return false; });
    return { roar: g.foeLog.roar || 0, enraged: pigs.filter(e => e.enraged > 0).length, n: pigs.length, vmax: +vmax.toFixed(2), base: pigs[0]?.def.speed }; });
  console.log('  ', JSON.stringify(r));
  check(r.roar >= 1 && r.enraged >= 2, `호루라기에 인간돼지가 광분 (${r.enraged}/${r.n})`);
  check(r.vmax > r.base * 1.2, `광분한 돼지가 빨라짐 (최고 ${r.vmax} / 보통 ${r.base})`);
  await page.screenshot({ path: `${SP}/foes_handler_enraged.png` });
  // 사슬 낚아채기
  await ev(() => { const T = window.__T; T.clear(); T.spawn('handler', 4.2, 0, { roarCd: 99, yankCd: 0, cool: .2 }); });
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'handler'); const d0 = Math.abs(e.x - p.x);
    await T.wait(8, () => (g.foeLog.yankPull || 0) > 0); return { yank: g.foeLog.yank || 0, hit: g.foeLog.yankHit || 0, pull: g.foeLog.yankPull || 0, d0: +d0.toFixed(2), d1: +Math.abs(e.x - p.x).toFixed(2) }; });
  console.log('  ', JSON.stringify(r));
  check(r.pull >= 1 && r.d1 < r.d0 - 1, `사슬 낚아채기로 끌려옴 (${r.d0} → ${r.d1} m)`);

  // ============ 무기방 V 키 순환
  console.log('\n[무기방 V]');
  await ev(() => window.__T.clear());
  const sets = [];
  for (let i = 0; i < 5; i++) { await page.keyboard.press('KeyV'); await page.waitForTimeout(150); sets.push(await ev(() => window.__game.enemies.filter(e => !e.dead).map(e => e.type).sort().join('+'))); }
  console.log('  ', sets.join(' | '));
  check(sets[0] === 'humanpig+humanpig+humanpig+humanpig' && sets[1] === 'cannibal' && sets[2] === 'skinner' && sets[3].includes('handler') && sets[4].includes('skinner') && sets[4].includes('cannibal'), 'V 키가 공장 적 묶음을 순서대로 소환');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SP}/foes_mixed.png` });

  console.log('\nerrors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
