// 육포 공장 피날레 확인 (시험 플레이 G 키 배치의 마지막 파트) — 2026-12-02 구조: 바닥 붕괴 → 덜컹이며 단계 낙하 → 갱도 바닥 착지(보스 잠금 없음)
//  → 통로(꼬챙이 구덩이 + 매복 우리) → 시체 방 입구 → 방 한가운데에서 보스 구역 잠김(잠긴 화면에 갱도·통로 없음) → 도살자 보스전 → 격노 인간돼지는 방 뒤 시체 더미에서
// 스크린샷 out/finale_{crack,jolt1,fall,jolt2,landed,passage,entrance,intro,fight,rage}.png ('hq' 인자 = 고품질 __forceHQ, 느림 — 'hq'면 착지·통로·입구·보스만 찍음)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const HQ = process.argv.includes('hq');
const SEED = +(process.argv.find(a => a.startsWith('seed=')) ?? 'seed=15').slice(5);
const PRE = HQ ? 'finale_hq_' : 'finale_';
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(600000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const shot = async name => { if (!HQ || ['landed', 'passage', 'entrance', 'intro', 'fight'].includes(name)) await page.screenshot({ path: `${SP}/${PRE}${name}.png` }); };
  const wait = s => ev(async s => { const g = window.__game, t0 = g.time; while (g.time - t0 < s) { await new Promise(r => setTimeout(r, 40)); g.player.hp = Math.max(g.player.hp, 60); } }, s);
  await ev(seed => window.__game.labTrial(seed), SEED); await page.waitForTimeout(1000);
  // 앞 구역은 건너뜀 → 피날레 바닥 판 위로
  const info = await ev(async () => { const g = window.__game, p = g.player, fin = g.stage.factory.finale, z = g.stage.zones[g.stage.zones.length - 1];
    g.zoneIdx = g.stage.zones.length - 1; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    p.x = fin.a + 1.5; p.z = .5; p.y = fin.yUp; p.groundY = p.y; g.bot.x = fin.a + .8; g.bot.y = fin.yUp; g.bot.groundY = fin.yUp; g.camX = p.x; g.camY = p.y;
    const t0 = g.time; while (g.time - t0 < .4) await new Promise(r => setTimeout(r, 50));
    p.x = fin.trigger + .4;
    return { a: fin.a, b: fin.b, pass: fin.pass, room: fin.room, floorY: fin.floorY, trigger: z.trigger, cx: z.cx, after: z.after, pits: g.stage.factory.pits.filter(q => q.a >= fin.a), ambush: g.stage.cages.filter(c => c.x >= fin.a).map(c => [c.x, c.y]), seq: g.stage.factory.seq.join(',') }; });
  console.log('피날레:', JSON.stringify(info));
  if (!(info.pass === info.a + 10 && info.room > info.pass + 8 && info.b - info.room >= 28)) fails.push('갱도 바닥·통로·시체 방 구간이 이상함');
  if (!(info.trigger > info.room + 10 && Math.abs(info.cx - (info.room + info.b) / 2) < 1)) fails.push('보스 구역 중심이 시체 방 한가운데가 아님');
  if (!info.pits.some(q => q.a >= info.pass && q.b <= info.room)) fails.push('통로에 꼬챙이 구덩이(함정)가 없음');
  if (!info.ambush.some(([x, y]) => x > info.pass && x < info.room && Math.abs(y - info.floorY) < .01)) fails.push('통로에 매복 우리가 없음');
  const waitPhase = (ph, n = 1, tmax = 40) => ev(async ([ph, n, tmax]) => { const g = window.__game, S = g.stage.factory.finale.st, t0 = g.time; let k = 0, prev = S.phase;
    while (g.time - t0 < tmax) { await new Promise(r => setTimeout(r, 30)); g.player.hp = Math.max(g.player.hp, 60); if (S.phase !== prev) { prev = S.phase; if (S.phase === ph) k++; } if (S.phase === ph && (k >= n || n === 0)) return true; } return false; }, [ph, n, tmax]);
  if (await waitPhase('crack', 0)) { await wait(.6); await shot('crack'); } else fails.push('바닥에 금이 가지 않음');
  if (await waitPhase('hang', 1)) await shot('jolt1'); else fails.push('첫 걸림이 없음');
  if (await waitPhase('fall', 1)) { await wait(.35); await shot('fall'); }
  if (await waitPhase('hang', 1)) await shot('jolt2');
  // ① 갱도 바닥 착지: 살아서 바닥에, 보스 구역은 아직 안 잠김
  const land = await ev(async () => { const g = window.__game, S = g.stage.factory.finale.st, p = g.player, t0 = g.time;
    while (!S.landed && g.time - t0 < 40) { await new Promise(r => setTimeout(r, 40)); p.hp = Math.max(p.hp, 60); }
    const t1 = g.time; while (g.time - t1 < .8) { await new Promise(r => setTimeout(r, 40)); p.hp = Math.max(p.hp, 60); }
    return { landed: S.landed, y: +p.y.toFixed(2), x: +p.x.toFixed(1), alive: p.alive, camY: +g.camY.toFixed(1), camX: +g.camX.toFixed(1), lock: !!g.lock, riders: g.enemies.filter(e => !e.dead).map(e => e.type) }; });
  console.log('착지:', JSON.stringify(land));
  if (!land.landed || !land.alive || Math.abs(land.y - info.floorY) > .3) fails.push('갱도 바닥에 살아서 착지하지 못함');
  if (land.lock) fails.push('착지하자마자 보스 구역이 잠김 (갱도 바닥은 보스 방이 아님)');
  if (!(land.x < info.pass)) fails.push('착지 자리가 갱도 바닥이 아님');
  await shot('landed');
  // 같이 떨어진 인간돼지 정리 → 통로로 걸어감 (카메라 자유 이동, 잠금 없음)
  const pass = await ev(async info => { const g = window.__game, p = g.player, fin = g.stage.factory.finale;
    for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); }
    let lockSeen = false;
    for (let x = p.x; x < info.pass + 2.5; x += .25) { p.x = x; p.vx = 0; await new Promise(r => setTimeout(r, 25)); p.hp = p.maxHp; if (g.lock) lockSeen = true; }
    const t0 = g.time; while (g.time - t0 < 1.2) { await new Promise(r => setTimeout(r, 40)); p.hp = p.maxHp; if (g.lock) lockSeen = true; }
    // 꼬챙이 구덩이: 인간돼지 하나를 구덩이 위에 떨어뜨려 꿰뚫리는지
    const pit = info.pits.find(q => q.a >= info.pass), e = g.spawnEnemy('humanpig', 1);
    e.x = (pit.a + pit.b) / 2; e.z = .5; e.y = fin.floorY + .4; e.groundY = fin.floorY; e.vy = 0; e.cool = 9;
    const t1 = g.time; while (g.time - t1 < 2.5 && !e.impaled) { await new Promise(r => setTimeout(r, 40)); p.hp = p.maxHp; }
    return { lockSeen, camX: +g.camX.toFixed(1), impaled: !!e.impaled, ey: +e.y.toFixed(2) }; }, info);
  console.log('통로:', JSON.stringify(pass));
  if (pass.lockSeen) fails.push('통로에서 보스 구역이 잠김');
  if (!pass.impaled) fails.push('통로 꼬챙이 구덩이에 떨어진 적이 꿰뚫리지 않음');
  await shot('passage');
  // 구덩이를 건너 매복 우리 앞으로 → 우리가 터짐 → 정리
  const amb = await ev(async info => { const g = window.__game, p = g.player, [cx] = info.ambush.find(([x]) => x > info.pass && x < info.room), c = g.stage.cages.find(q => q.x === cx);
    const pit = info.pits.find(q => q.a >= info.pass);
    p.x = pit.b + .6; p.z = 0; p.y = info.floorY; p.groundY = p.y;
    for (let x = p.x; x < cx; x += .2) { p.x = x; await new Promise(r => setTimeout(r, 25)); p.hp = p.maxHp; if (c.fired) break; }
    const t0 = g.time; let out = 0;
    while (g.time - t0 < 3) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp; for (const e of g.enemies) if (!e.dead && e.fromCage) { out++; e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } }
    return { fired: c.fired, out, lock: !!g.lock }; }, info);
  console.log('매복 우리:', JSON.stringify(amb));
  if (!amb.fired || amb.out < 1) fails.push('통로 매복 우리가 안 터짐');
  // 시체 방 입구: 아직 잠김 없음
  const ent = await ev(async info => { const g = window.__game, p = g.player;
    for (let x = p.x; x < info.room + 3; x += .25) { p.x = x; p.z = .5; p.vx = 0; await new Promise(r => setTimeout(r, 25)); p.hp = p.maxHp; }
    const t0 = g.time; while (g.time - t0 < 1.5) { await new Promise(r => setTimeout(r, 40)); p.hp = p.maxHp; }
    return { lock: !!g.lock, camX: +g.camX.toFixed(1), y: +p.y.toFixed(2) }; }, info);
  console.log('방 입구:', JSON.stringify(ent));
  if (ent.lock) fails.push('시체 방 입구에서 벌써 보스 구역이 잠김');
  if (Math.abs(ent.y - info.floorY) > .3) fails.push('시체 방 바닥 높이가 이상함');
  await shot('entrance');
  // 방 한가운데: 트리거 바로 앞까지는 안 잠기고, 넘으면 잠김 → 잠긴 화면이 방 안에만 / 보스는 방 안에서 나옴
  const lk = await ev(async info => { const g = window.__game, p = g.player;
    for (let x = p.x; x < info.trigger - .4; x += .25) { p.x = x; p.vx = 0; await new Promise(r => setTimeout(r, 25)); p.hp = p.maxHp; }
    const before = !!g.lock;
    p.x = info.trigger + .3;
    const t0 = g.time; let b = null;
    while (g.time - t0 < 12) { await new Promise(r => setTimeout(r, 50)); p.hp = p.maxHp; b = g.enemies.find(e => e.isBoss && !e.dead); if (b && Math.abs(b.x - g.lock.cx) < g.viewHalf) break; }
    const L = g.lock;
    // 잠긴 화면의 보이는 x 범위 (카메라가 잠긴 중심에 자리 잡은 뒤): 걷는 바닥 뒤 끝(z -6.6)에서 보이는 반폭 ≈ viewHalf × 1.55
    const t1 = g.time; while (g.time - t1 < 1.2) { await new Promise(r => setTimeout(r, 50)); p.hp = p.maxHp; }
    const halfBack = g.viewHalf * 1.55;
    return { before, lock: !!L, boss: !!L?.zone.boss, cx: L && +L.cx.toFixed(1), camX: +g.camX.toFixed(1), view: [+(g.camX - halfBack).toFixed(1), +(g.camX + halfBack).toFixed(1)], viewHalf: +g.viewHalf.toFixed(2),
      bossType: b?.type, bx: b && +b.x.toFixed(1), by: b && +b.y.toFixed(1) }; }, info);
  console.log('보스 구역:', JSON.stringify(lk));
  if (lk.before) fails.push('트리거 전에 잠김');
  if (!lk.lock || !lk.boss) fails.push('방 한가운데에서 보스 구역이 잠기지 않음');
  if (lk.view[0] < info.room - .01 || lk.view[1] > info.b + 1.01) fails.push('잠긴 화면에 시체 방 밖(갱도·통로)이 보임');
  if (lk.bossType !== 'butcher') fails.push('시체 방에서 도살자가 안 나옴');
  else if (lk.bx < info.room || lk.bx > info.b || Math.abs(lk.by - info.floorY) > .5) fails.push('보스가 시체 방 바닥에 있지 않음');
  await shot('intro');
  // 보스전: 도살자 AI가 공격을 씀 (주인공은 죽지 않게)
  const fight = await ev(async () => { const g = window.__game, p = g.player, b = g.enemies.find(e => e.isBoss && !e.dead), keys = new Set(); let shot = false;
    for (const e of g.enemies) if (!e.isBoss && !e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); }
    p.x = b.x - 2.2; p.z = b.z; b.cool = 0;
    const t0 = g.time; while (g.time - t0 < 14 && keys.size < 3) { await new Promise(r => setTimeout(r, 50)); p.hp = p.maxHp; if (b.attack?.key) keys.add(b.attack.key); if (b.attack && !shot && b.attack.t > .3) { shot = true; window.__fightShot = true; } }
    return { keys: [...keys], hp: b.hp, alive: !b.dead }; });
  console.log('보스전:', JSON.stringify(fight));
  if (!fight.keys.some(k => k.startsWith('bt'))) fails.push('도살자 전용 공격이 안 나옴');
  await shot('fight');
  // 격노: 체력 50% 아래 → 인간돼지가 방 뒤 시체 더미에서 튀어나옴 (방 안, 뒤 가장자리)
  const rage = await ev(async info => { const g = window.__game, p = g.player, b = g.enemies.find(e => e.isBoss && !e.dead);
    b.hp = b.maxHp * .45; const t0 = g.time; let mins = [];
    while (g.time - t0 < 4) { await new Promise(r => setTimeout(r, 50)); p.hp = p.maxHp; mins = g.enemies.filter(e => e.fromPile && !e.dead); if (mins.length >= 2 && g.time - t0 > 1) break; }
    const r = { rage: !!b.btRage, mins: mins.map(m => [+m.x.toFixed(1), +m.z.toFixed(1), +m.y.toFixed(1)]) };
    return r; }, info);
  console.log('격노:', JSON.stringify(rage));
  if (!rage.rage) fails.push('도살자가 격노하지 않음');
  if (!rage.mins.length || rage.mins.some(([x, z, y]) => x < info.room || x > info.b || z > -1.5 || Math.abs(y - info.floorY) > 1.5)) fails.push('격노 인간돼지가 방 뒤 시체 더미에서 나오지 않음');
  await shot('rage');
  // 보스 처치 → 구역 끝
  const end = await ev(async () => { const g = window.__game, p = g.player, t0 = g.time;
    while (g.time - t0 < 20 && (g.lock || g.enemies.some(e => !e.dead && !e.remove))) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp; for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); } }
    return { lock: !!g.lock, zoneIdx: g.zoneIdx, zones: g.stage.zones.length }; });
  console.log('끝:', JSON.stringify(end));
  if (end.lock || end.zoneIdx < end.zones) fails.push('보스를 쓰러뜨려도 구역이 끝나지 않음');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
