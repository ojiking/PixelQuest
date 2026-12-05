// [cavern] 챕터 6 '대공동' 길 연출 장치 시험장 (js/cavern.js · js/cavern_devices.js, config.js CAVERN) — 무기방 End 키
//  사용자 2026-12-05 "무조건 아래로 내려가기만 하지말고… 엘레베이트 등도 이용하고, 잠깐 올라가는 구간도" · "짧은 낭떠러지로 뛰어내리게 하는것도 좋다. 아래쪽에 물이 고여있고"
//  ① 배치·높이 ② 고속도로 경사로 ↓ ③ 화물 엘리베이터(잠김·하강·뛰어드는 적·난간 밖 추락·철문) ④ 에스컬레이터 ↑ + 드럼통(맞음·부숨)
//  ⑤ 낭떠러지 → 웅덩이(추락사 아님·물보라·느린 걸음) ⑥ 웅덩이 전체 감전(물속 적만) ⑦ 지붕 ↑ ⑧ 미끄럼(저절로 밀림) ⑨ 둥지 리프트 → −26
//  ⑩ (shots=1, 기본) 장치마다 고품질 스크린샷 → out/cavern_*.jpg + 한 장 모음 out/cavern_sheet.jpg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const SHOTS = arg('shots') !== '0';
async function open(hq) {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(600000);
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  if (hq) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  await page.keyboard.press('End');   // 무기방 End 키 = 대공동 시험장
  await page.waitForTimeout(800);
  // [cvzones] 이 테스트는 길 장치만 봄 — 전투 구역은 화물 엘리베이터 하나만 남김 (구역 10개는 cavern_zones.js)
  await page.evaluate(() => { const s = window.__game.stage, L = s.cvLifts.find(l => l.def.combat); s.zones = [L.zone]; L.zone.idx = 0; });
  await page.evaluate(() => {
    const g = window.__game;
    window.__T = {
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      clear() { for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; g.releaseToken?.(a); } for (const p of g.props) if (p.kind === 'cvdrum') p.broken = true; },
      put(a, x, z) { a.x = x; a.z = z; a.y = a.groundY = g.floorAt(x, z); a.vx = a.vy = a.vz = 0; a.grounded = true; if (a.state !== 'idle' && a.setState) a.setState('idle'); },
      spawn(type, x, z) { const e = g.spawnEnemy(type, 1); e.x = x; e.z = z; e.y = e.groundY = g.floorAt(x, z); e.vy = 0; e.grounded = true; e.entered = true; e.cool = .5; return e; },
      under() { let n = 0, worst = 0; for (const a of g.actors) { if (a.remove || a.hidden || a.dead || !a.grounded) continue; const f = g.floorAt(a.x, a.z); if (f > -50 && a.y < f - .08) { n++; worst = Math.min(worst, a.y - f); } } return { n, worst }; },
      lift(id) { return g.stage.cvLifts.find(L => L.id === id); },
    };
  });
  return { browser, page, errs };
}
(async () => {
  const fails = [], check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  let { browser, page, errs } = await open(false);
  const ev = (f, a) => page.evaluate(f, a);

  // ① 배치·높이
  const lay = await ev(() => { const g = window.__game, s = g.stage; const at = {}; for (const x of [20, 47.5, 70, 99, 115, 130, 150, 170, 200, 220, 230, 246, 253, 280]) at[x] = +s.floorBase(x).toFixed(2);
    return { cavern: !!s.cavern, lab: !!g.lab?.trial, at, lifts: s.cvLifts.map(L => [L.id, L.a, L.b, L.y]), zones: s.zones.length, build: s.buildMs, lamps: s.lamps.length }; });
  console.log('배치:', JSON.stringify(lay));
  check(lay.cavern && lay.lab, 'End 키로 대공동 시험장이 열림');
  const A = lay.at;
  check(A[20] === 0 && A[47.5] === -3 && A[70] === -6 && A[99] === -6 && A[115] === -46 && A[130] === -44 && A[150] === -42 && A[170] === -49 && A[230] === -45 && A[280] === -82, '높이: 0 → 경사로 → −6 → 엘리베이터 → −46 → 에스컬레이터 ↑ −42 → 웅덩이 −49 → 지붕 ↑ −45 → … → −82');
  check(A[220] > -48.4 && A[220] < -45 && A[246] < -45 && A[246] > -52, `지붕 오르막(${A[220]})·미끄럼(${A[246]})은 비탈`);

  const walk = (x0, x1, z = .4, sec = 10) => ev(async ({ x0, x1, z, sec }) => {
    const g = window.__game, T = window.__T, p = g.player, dir = Math.sign(x1 - x0);
    T.clear(); g.lab.attack = false; T.put(p, x0, z); p.invuln = 1e9; p.hp = p.maxHp; g.camX = x0; T.put(g.bot, x0 - dir * 1.5, z + .8);
    const key = dir > 0 ? 'KeyD' : 'KeyA'; g.input.down.add(key);
    let maxGap = 0, worst = 0, minY = 99, maxY = -99;
    const t0 = g.time;
    await T.wait(sec, () => (x1 - p.x) * dir <= 0, () => { const f = g.floorAt(p.x, p.z); if (p.grounded) maxGap = Math.max(maxGap, Math.abs(p.y - f)); worst = Math.min(worst, p.y - f); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
    g.input.down.delete(key);
    await T.wait(1.2);
    return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), reached: (x1 - p.x) * dir <= .05, t: +(g.time - t0).toFixed(2), maxGap: +maxGap.toFixed(3), worst: +worst.toFixed(3), minY: +minY.toFixed(2), maxY: +maxY.toFixed(2), camY: +(g.camY ?? 0).toFixed(2), state: p.state, hp: p.hp, ko: p.state === 'ko', bot: { x: +g.bot.x.toFixed(1), y: +g.bot.y.toFixed(2), f: +g.floorAt(g.bot.x, g.bot.z).toFixed(2), st: g.bot.state } };
  }, { x0, x1, z, sec });

  // ② 고속도로 경사로
  console.log('\n[① 고속도로 경사로 ↓]');
  { const r = await walk(36, 60); console.log('  ', JSON.stringify(r));
    check(r.reached && Math.abs(r.y + 6) < .05 && r.maxGap < .3 && r.worst > -.08, `걸어 내려감 0 → ${r.y} (틈 ${r.maxGap})`);
    check(Math.abs(r.camY - r.y) < .7, `카메라 높이가 따라감 (${r.camY})`);
    check(Math.abs(r.bot.y - r.bot.f) < .15, `펄리수도 그 바닥에 (${JSON.stringify(r.bot)})`); }

  // ③ 화물 엘리베이터 (전투 구역 · 하강 · 뛰어드는 적 · 난간 밖 추락 · 철문)
  console.log('\n[② 화물 엘리베이터]');
  const lift = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, L = T.lift('cargo');
    g.cavernGo(86); g.cavLog = {}; g.lab.attack = true; p.invuln = 0; p.hp = p.maxHp = 1e6;
    T.put(p, 86, .4); g.input.down.add('KeyD');
    await T.wait(6, () => p.x > 97); g.input.down.delete('KeyD');
    const locked = !!g.lock, started = await T.wait(3, () => L.state === 'move');
    L.speedMul = 1.5;   // 시험: 40초 → 약 27초
    const y0 = L.y; let maxStep = 0, last = L.y, onPlat = 0, dropped = 0, gateHeld = true, offBand = 0;
    const seen = new Set();
    // 내려가는 중: 오른쪽 출구로 걸어 나가 보기 (철문에 막혀야 함)
    g.input.down.add('KeyD');
    await T.wait(2.5, null, () => { if (p.x > L.b + .1) gateHeld = false; });
    g.input.down.delete('KeyD');
    // 판 위에 선 적 하나를 난간 밖(앞쪽 z)으로 날려 보냄
    let flung = null;
    for (let tries = 0; tries < 3 && !(flung && (flung._cvFell || flung.remove)); tries++) {   // 가끔 판 위로 되돌아옴(펄리수에게 맞아 방향이 바뀜 등) → 다른 적으로 다시
      flung = null;
      await T.wait(6, () => { flung = g.enemies.find(e => !e.dead && !e._cvFell && e.grounded && Math.abs(e.y - L.y) < .3 && e.x > L.a + 1 && e.x < L.b - 1); return !!flung; });
      if (!flung) break;
      const { applyHit } = await import('./js/combat.js'); applyHit(g, flung, { attacker: p, dmg: 1, knock: 1, dir: 1, zone: 'mid', knockdown: true, launch: 3, sever: 0 }); flung.vz = 9; flung.vx = .5; flung.hp = flung.maxHp = 1e4;   // 날아가기 전에 펄리수·주인공 공격에 죽으면 판 위에서 쓰러져 버림
      await T.wait(1.5, () => flung.z > L.def.band[1] + .3 || flung.y < L.y - .5, () => { if (flung.z <= L.def.band[1] + .3 && flung.y > L.y - .5) { flung.vz = 9; if (flung.grounded) { flung.vy = 5; flung.grounded = false; } if (flung.state !== 'down') flung.setState?.('down'); } });
      await T.wait(1.2, () => flung._cvFell || flung.remove);
    }
    last = L.y;
    const arrived = await T.wait(50, () => L.state === "arrived", () => {
      maxStep = Math.max(maxStep, Math.abs(L.y - last)); last = L.y;
      if (p.grounded && p.x > L.a && p.x < L.b && Math.abs(p.y - L.y) < .05) onPlat++;
      if (p.x > L.b + .1) gateHeld = false;
      for (const e of g.enemies) { if (!seen.has(e) && e._cvDrop) { seen.add(e); dropped++; } if (!e.dead && e.grounded && e.x > L.a && e.x < L.b && !L.inBand(e.z) && e.y > L.y - .3) offBand++; }
    });
    const flungGone = flung ? (flung.remove || flung.y < L.y - 2) : false;
    // 도착: 철문 열림 → 남은 적 정리 → 구역 끝 → 오른쪽으로 나감
    await T.wait(2);
    await T.wait(25, () => !g.lock, () => T.clear());
    const zoneDone = !g.lock;
    g.lab.attack = false; g.input.down.add('KeyD'); await T.wait(5, () => p.x > 110); g.input.down.delete('KeyD');
    return { locked, started, y0, yEnd: L.y, arrived, maxStep: +maxStep.toFixed(3), onPlat, dropped, gateHeld, offBand, flung: !!flung, flungGone, liftFall: g.cavLog.liftFall || 0, zoneDone, px: +p.x.toFixed(1), py: +p.y.toFixed(2), openK: L.openK };
  });
  console.log('  ', JSON.stringify(lift));
  check(lift.locked && lift.started, '올라서면 전투 구역이 잠기고 엘리베이터가 출발');
  check(lift.arrived && Math.abs(lift.y0 + 6) < .01 && lift.yEnd === -46, `−6 → −46 하강 (${lift.yEnd})`);
  check(lift.maxStep < .2 && lift.onPlat > 30, `천천히 내려가고 주인공이 판 위에 붙어 있음 (프레임당 최대 ${lift.maxStep} m)`);
  check(lift.dropped >= 2, `내려가는 동안 적이 위에서 뛰어듦 (${lift.dropped})`);
  check(lift.gateHeld, '도착 전엔 아래 출구 철문에 막힘');
  check(lift.offBand === 0, '서 있는 적은 난간 안에만');
  check(lift.flung && lift.flungGone && lift.liftFall >= 1, `난간 밖으로 날린 적은 승강로로 떨어져 죽음 + 고어 보너스 (${lift.liftFall})`);
  check(lift.zoneDone && lift.px >= 109.9 && Math.abs(lift.py + 46) < .05, `도착 뒤 구역이 끝나고 철문을 지나 걸어 나감 (x ${lift.px}, y ${lift.py})`);

  // ④ 에스컬레이터 ↑ + 드럼통
  console.log('\n[③ 멈춘 에스컬레이터 ↑ + 드럼통]');
  const esc = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player;
    g.cavernGo(118); g.cavLog = {}; p.invuln = 0; p.hp = p.maxHp = 1e6; g.lab.attack = false;
    // 드럼통 맞음: 비탈 아래에 서서 기다림
    T.put(p, 124, .4); let drums = 0;
    const hit = await T.wait(14, () => (g.cavLog.drumHitHero || 0) > 0, () => { p.z = .4; drums = Math.max(drums, g.props.filter(d => d.kind === 'cvdrum' && !d.broken).length); const d = g.props.find(q => q.kind === 'cvdrum' && !q.broken); if (d) p.z = d.z; });
    // 드럼통 부숨: 다가오는 드럼통 앞에서 J로 침
    T.put(p, 124, .4); p.facing = 1; await T.wait(1.5);
    const smash = await T.wait(14, () => (g.cavLog.drumStruck || 0) > 0, () => {
      const d = g.props.find(q => q.kind === 'cvdrum' && !q.broken && q.x > p.x);
      if (d) { p.z = d.z; p.facing = 1; if (d.x - p.x < 1.6 && (p.state === 'idle' || p.state === 'walk')) g.input.just.add('KeyJ'); }
    });
    // 걸어서 오름 (드럼통은 잠시 멈춤)
    const chute = g.traps.find(t => t.constructor.name === 'DrumChute'); chute.on = false; T.clear();
    return { hit, drums, smash, smashN: g.cavLog.drumStruck || 0, hp: p.hp };
  });
  console.log('  ', JSON.stringify(esc));
  check(esc.drums >= 1 && esc.hit, '꼭대기에서 드럼통이 굴러 내려와 주인공을 침');
  check(esc.smash, `달려오는 드럼통을 쳐서 부숨 (${esc.smashN})`);
  { const r = await walk(120, 138); console.log('  ', JSON.stringify(r));
    check(r.reached && Math.abs(r.y + 42) < .05 && r.maxGap < .3 && r.worst > -.08 && r.minY < -45.9, `에스컬레이터를 걸어 올라감 −46 → ${r.y}`);
    await ev(() => { window.__game.traps.find(t => t.constructor.name === 'DrumChute').on = true; }); }

  // ⑤ 낭떠러지 → 웅덩이
  console.log('\n[④ 짧은 낭떠러지 → 폭포 웅덩이]');
  const cliff = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player;
    g.cavernGo(154); g.cavLog = {}; p.invuln = 0; p.hp = p.maxHp = 500; g.lab.attack = false;
    T.put(p, 156, .4); T.put(g.bot, 154.5, 1.2); const hp0 = p.hp;
    g.input.down.add('KeyD'); let air = false;
    const landed = await T.wait(6, () => { if (!p.grounded) air = true; return air && p.grounded && p.x > 160; });
    g.input.down.delete('KeyD');
    const y = p.y, fell = p.fellOut, ko = p.state === 'ko', hpLost = hp0 - p.hp;
    await T.wait(2.5);
    // 걸음 빠르기: 물속 vs 마른 바닥(−10 중이층)
    const speed = async (x0) => { T.put(p, x0, .4); await T.wait(.3); g.input.down.add('KeyD'); const a = p.x, t0 = g.time; await T.wait(1.2); g.input.down.delete('KeyD'); const v = (p.x - a) / (g.time - t0); await T.wait(.4); return v; };
    const vWater = await speed(170), vDry = await speed(198);
    return { landed, air, y: +y.toFixed(2), fell, ko, hpLost, splash: g.cavLog.heroSplash || 0, vWater: +vWater.toFixed(2), vDry: +vDry.toFixed(2), bot: { x: +g.bot.x.toFixed(1), y: +g.bot.y.toFixed(2), st: g.bot.state } };
  });
  console.log('  ', JSON.stringify(cliff));
  check(cliff.landed && cliff.air && Math.abs(cliff.y + 49) < .05, `걸어서 뛰어내려 웅덩이 바닥 −49에 착지 (${cliff.y})`);
  check(!cliff.fell && !cliff.ko && cliff.hpLost === 0, '정해진 짧은 낙하: 추락사 아님 · 피해 없음');
  check(cliff.splash >= 1, '물에 떨어지면 물보라');
  check(cliff.vWater > 0 && cliff.vWater < cliff.vDry * .7, `물속은 느림 (${cliff.vWater} m/s vs 마른 바닥 ${cliff.vDry})`);
  check(cliff.bot.st !== 'ko', `펄리수도 따라 내려옴 (${JSON.stringify(cliff.bot)})`);

  // ⑥ 웅덩이 전체 감전
  console.log('\n[웅덩이 전체 감전]');
  const shock = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, { spawnElectricZone } = await import('./js/nightclub_lights.js');
    g.cavernGo(166); g.cavLog = {}; p.invuln = 0; p.hp = p.maxHp = 1e6; g.lab.attack = false;
    T.put(p, 166, .4);
    const wet = T.spawn('grunt', 186, 2.5), dry = T.spawn('grunt', 196, 0); wet.cool = dry.cool = 99; wet.hp = wet.maxHp = dry.hp = dry.maxHp = 1e5;
    const zone = spawnElectricZone(g, 161.5, -2.5, { r: 1.2, warn: .4, dur: 3 });   // 웅덩이 한쪽 끝에 떨어진 전기 바닥 (전류 폭탄과 같은 함수)
    let wetHit = false, dryHit = false, heroHit = false;
    await T.wait(3, null, () => { wet.x = 186; wet.z = 2.5; dry.x = 196; dry.z = 0; if (wet.shockT > 0) wetHit = true; if (dry.shockT > 0) dryHit = true; if (p.shockT > 0) heroHit = true; });
    const r = { wetHit, dryHit, heroHit, poolShock: g.cavLog.poolShock || 0, wetHp: wet.hp, dryHp: dry.hp, dist: 186 - 161.5 };
    // 무기방 Shift+End: 웅덩이에 적 셋 + 전기 바닥
    T.clear(); await T.wait(6, () => !g.traps.some(t => t.zones?.length)); g.cavLog = {};
    g.labCavernShock(); const foes = g.enemies.filter(e => !e.dead).slice(); for (const e of foes) { e.cool = 99; e.hp = e.maxHp = 1e5; }
    await T.wait(3, () => foes.every(e => e._cvShockSeen || e.shockT > 0));
    r.lab = { foes: foes.length, shocked: foes.filter(e => e._cvShockSeen || e.shockT > 0).length, pool: g.cavLog.poolShock || 0 };
    T.clear(); return r;
  });
  console.log('  ', JSON.stringify(shock));
  check(shock.poolShock >= 1 && shock.wetHit, `전기 바닥이 웅덩이에 닿자 ${shock.dist} m 떨어진 물속 적도 감전`);
  check(shock.heroHit, '물속의 주인공도 감전');
  check(!shock.dryHit, '둑(마른 바닥)의 적은 감전 안 됨');
  check(shock.lab.foes === 3 && shock.lab.shocked === 3 && shock.lab.pool >= 1, `무기방 Shift+End 시험: 물속 적 ${shock.lab.shocked}/${shock.lab.foes} 감전`);

  // ⑦ 지붕 오르막
  console.log('\n[⑤ 기울어진 지붕 ↑]');
  { const r = await walk(210, 230); console.log('  ', JSON.stringify(r));
    check(r.reached && Math.abs(r.y + 45) < .05 && r.maxGap < .3 && r.worst > -.08 && r.minY < -48.3, `걸어 올라감 −48.4 → ${r.y}`); }

  // ⑧ 미끄럼
  console.log('\n[⑥ 무너지는 지붕 미끄럼]');
  const slide = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player;
    g.cavernGo(238); p.invuln = 1e9; T.put(p, 241, .4); T.put(g.bot, 239, 1.2);
    const { applyHit } = await import('./js/combat.js');
    for (let i = 0; i < 4 && !g.gibs.list.some(q => q.pos[0] > 238 && q.pos[0] < 262); i++) {   // 절단은 확률이라 가끔 조각이 안 나옴 → 나올 때까지 다시
      const e = T.spawn('grunt', 243, -1.5); e.cool = 99; applyHit(g, e, { attacker: p, dmg: 999, knock: .5, dir: 1, zone: 'mid', knockdown: true, launch: 1, sever: 3 }); await T.wait(.05); }
    const x0 = p.x; let worst = 0;
    const done = await T.wait(6, () => p.x > 251.8, () => { worst = Math.min(worst, p.y - g.floorAt(p.x, p.z)); });   // 아무 키도 안 누름
    await T.wait(2);
    const gibs = g.gibs.list.filter(q => q.pos[0] > 238 && q.pos[0] < 262).map(q => +q.pos[0].toFixed(1));
    return { done, x0, x: +p.x.toFixed(1), y: +p.y.toFixed(2), worst: +worst.toFixed(3), gibs, gibMax: Math.max(0, ...gibs) };
  });
  console.log('  ', JSON.stringify(slide));
  check(slide.done && Math.abs(slide.y + 52) < .05 && slide.worst > -.1, `가만히 있어도 미끄러져 내려감 x ${slide.x0} → ${slide.x}, y ${slide.y}`);
  check(slide.gibs.length > 0 && slide.gibMax > 249, `조각도 같이 미끄러짐 (가장 먼 조각 x ${slide.gibMax})`);

  // ⑨ 둥지 리프트
  console.log('\n[⑦ 둥지 리프트]');
  const nest = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, L = T.lift('nest');
    g.cavernGo(253); p.invuln = 1e9; T.put(p, 253, .4);
    g.input.down.add('KeyD'); await T.wait(3, () => p.x > 259); g.input.down.delete('KeyD');
    const started = await T.wait(3, () => L.state === "move"); L.speedMul = 2;
    const locked = !!g.lock;
    const arrived = await T.wait(30, () => L.state === 'arrived');
    await T.wait(1.5);
    g.input.down.add('KeyD'); await T.wait(5, () => p.x > 272); g.input.down.delete('KeyD');
    await T.wait(4, () => !g.lab.trial || g.lab.trialEndT >= 0, () => { g.input.down.add('KeyD'); });
    g.input.down.delete('KeyD');
    return { started, locked, arrived, y: L.y, px: +p.x.toFixed(1), py: +p.y.toFixed(2), camY: +(g.camY ?? 0).toFixed(2), clear: g.lab.trialEndT >= 0 || !g.lab.trial };
  });
  console.log('  ', JSON.stringify(nest));
  check(nest.started && !nest.locked && nest.arrived && nest.y === -82, '둥지 리프트: 전투 없이 −52 → −82');
  check(nest.px > 272 && Math.abs(nest.py + 82) < .05, `둥지 앞 평지 −82으로 걸어 나감 (${nest.px}, ${nest.py})`);
  check(nest.clear, '끝까지 가면 시험 클리어');
  const und = await ev(() => window.__T.under());
  check(und.n === 0, `바닥 아래 캐릭터 없음 (${JSON.stringify(und)})`);
  const perf = await ev(async () => { const g = window.__game; g.cavernGo(99); await window.__T.wait(.2); const t0 = performance.now(), f0 = g.frame ?? 0; let n = 0; const a = performance.now(); await new Promise(r => { const tick = () => { n++; if (performance.now() - a > 3000) r(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); return { fps: +(n / 3).toFixed(1), build: g.stage.buildMs }; });
  console.log('perf (가벼운 화면):', JSON.stringify(perf));
  console.log('errors', errs.length ? errs : 'none');
  const errN = errs.length;
  await browser.close();

  // ⑩ 고품질 스크린샷
  const shots = [];
  if (SHOTS) {
    ({ browser, page, errs } = await open(true));
    const AT = [[46, 0, '① 고속도로 경사로 ↓'], [99, 1, '② 화물 엘리베이터 — 내려가며 싸움'], [128, 2, '③ 멈춘 에스컬레이터 ↑ · 굴러오는 드럼통'], [158, 0, '④ 낭떠러지 끝 → 아래 폭포 웅덩이'], [170, 0, '④ 폭포 웅덩이 (물속은 느림)'], [178, 3, '④ 웅덩이 전체 감전'], [220, 0, '⑤ 기울어진 지붕 ↑'], [246, 0, '⑥ 무너지는 지붕 미끄럼'], [262, 4, '⑦ 둥지 리프트 (내려가는 중)'], [276, 0, '둥지 앞 (−26, 보스 자리)']];
    for (const [x, mode, label] of AT) {
      await page.evaluate(async ({ x, mode }) => {
        const g = window.__game, T = window.__T, p = g.player;
        T.clear(); g.lab.attack = false; p.invuln = 0; p.hp = p.maxHp;
        if (mode === 1) {   // 엘리베이터를 반쯤 내려 놓고 적이 뛰어드는 모습
          g.cavernGo(97); const L = T.lift('cargo'); L.state = 'move'; L.t = L.def.dur * .45; L.speedMul = 0; await T.wait(.1); g.lock = null;
          T.put(p, 98, .4); T.put(g.bot, 96.5, 1.6);
          for (const [t, dx, dz] of [['grunt', 2.4, -1.2], ['humanpig', 3.6, 2.2], ['brute', -2.6, 2.8]]) { const e = T.spawn(t, 98 + dx, dz); e.y = e.groundY = L.y; e.cool = 99; e.think = 99; }
          const e = T.spawn('grunt', 101.5, 0); e.y = L.y + 2.6; e.grounded = false; e.cool = 99;
        } else if (mode === 4) { g.cavernGo(259); const L = T.lift('nest'); L.state = 'move'; L.t = L.def.dur * .5; L.speedMul = 0; await T.wait(.1); T.put(p, 260, .4); T.put(g.bot, 258.5, 1.4); }
        else {
          g.cavernGo(x - 2); T.put(p, x - 2, .6); T.put(g.bot, x - 3.4, 1.4);
          if (mode === 2) { g.traps.find(t => t.constructor.name === 'DrumChute').t = 0; await T.wait(1.1); }
          if (mode === 3) { for (const [t, dx, dz] of [['grunt', 3, -1.2], ['humanpig', 4.5, 1.8]]) { const e = T.spawn(t, x + dx, dz); e.cool = 99; e.think = 99; } const { spawnElectricZone } = await import('./js/nightclub_lights.js'); spawnElectricZone(g, x + 6, 0, { r: 1.2, warn: .05, dur: 4 }); await T.wait(.6); }
          if (mode === 0) for (const [t, dx, dz] of [['grunt', 2.4, -1.2], ['brute', 4, 1.6]]) { const e = T.spawn(t, x + dx, dz); e.cool = 99; e.think = 99; }
        }
        await T.wait(.7);
        g.camY = g.player.groundY;
        for (const e of g.enemies) { e.vx = e.vz = 0; }
      }, { x, mode });
      const f = `${SP}/cavern_${x}.jpg`; await page.screenshot({ path: f, quality: 85 }); shots.push([f, label]);
      console.log('shot', x, label);
    }
    console.log('hq errors', errs.length ? errs : 'none');
    if (errs.length) fails.push('고품질 화면 오류');
    await browser.close();
    const sheet = process.env.SHEET || `${SP}/cavern_sheet.jpg`;
    const py = `import sys,json\nfrom PIL import Image, ImageDraw, ImageFont\nL=json.loads(sys.argv[1]);W,H=640,360;cols=2;rows=(len(L)+1)//2\nS=Image.new('RGB',(W*cols,(H+28)*rows),(20,18,16));d=ImageDraw.Draw(S)\nF=None\nfor fp in ['/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','/usr/share/fonts/opentype/unifont/unifont.otf']:\n  try: F=ImageFont.truetype(fp,18); break\n  except Exception: pass\nF=F or ImageFont.load_default()\nfor i,(f,t) in enumerate(L):\n  im=Image.open(f).resize((W,H));x=(i%cols)*W;y=(i//cols)*(H+28);S.paste(im,(x,y+28));d.text((x+8,y+4),f'{i+1}. {t}',fill=(230,220,200),font=F)\nS.save(sys.argv[2],quality=85)\n`;
    fs.writeFileSync(path.join(SP, 'cavern_sheet.py'), py);
    try { require('child_process').execFileSync('python3', ['-I', path.join(SP, 'cavern_sheet.py'), JSON.stringify(shots), sheet]); console.log('sheet', sheet); } catch (e) { console.log('sheet 실패', e.message); }
  }
  console.log(fails.length ? `\nFAIL ${fails.length}: ${fails.join(' / ')}` : '\n모두 통과');
  process.exit(fails.length || errN ? 1 : 0);
})();
