// 육포 공장 층 이동 기반 확인: 무기방 F 키 = 층 시험장 (고정 배치 v2: 경사로 30~42, 2층 42~, 구덩이 66~69, 바닥 컨베이어 58~66 뒤 줄·69~82 전체)
// ① 걸어서 경사 컨베이어를 올라 2층(높이 3) 도착 + 카메라 높이가 따라감(각도는 그대로) ② 경사 컨베이어에 가만히 서 있어도 위로 실려 감
// ③ 바닥 컨베이어가 왼쪽으로 밂(주인공·움직이지 않는 적) ④ 적이 꼬챙이 구덩이에 떨어지면 꿰뚫려 걸리고 죽음 + 꼬치 골드 ⑤ F 키로 원래 무기방 복귀
// 스크린샷 out/floors_*.png (고품질: __forceHQ)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const HQ = process.argv.includes('hq');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(800);
  const ev = (f, a) => page.evaluate(f, a);
  const gwait = s => ev(async s => { const g = window.__game, t0 = g.time; while (g.time - t0 < s) await new Promise(r => setTimeout(r, 50)); }, s);
  const st = await ev(() => { const g = window.__game; g.lab.count = 0; for (const e of g.enemies) { e.dead = true; e.remove = true; } return { factory: !!g.stage.factory, label: document.querySelector('[data-lab="floors"]')?.textContent }; });
  console.log('층 시험장:', JSON.stringify(st));
  if (!st.factory) fails.push('F 키로 층 시험장이 안 열림');
  await page.screenshot({ path: `${SP}/floors_1f.png` });
  // ① 걸어 올라가기
  await page.keyboard.down('KeyD');
  const walk = await ev(async () => { const g = window.__game, p = g.player, t0 = g.time; while (p.x < 46 && g.time - t0 < 30) await new Promise(r => setTimeout(r, 50)); return { x: +p.x.toFixed(1), y: +p.y.toFixed(2), t: +(g.time - t0).toFixed(1) }; });
  await page.keyboard.up('KeyD'); await gwait(1.5);
  const cam = await ev(() => ({ camY: +window.__game.camY.toFixed(2), gy: window.__game.player.groundY }));
  console.log('걸어 올라감:', JSON.stringify(walk), '카메라:', JSON.stringify(cam));
  if (!(walk.x >= 45 && Math.abs(walk.y - 3) < .05)) fails.push('경사 컨베이어로 2층(높이 3)에 못 올라감');
  if (!(Math.abs(cam.camY - 3) < .3)) fails.push('카메라가 층 높이를 따라가지 않음');
  await page.screenshot({ path: `${SP}/floors_2f.png` });
  // ② 경사 컨베이어에 가만히 서 있기
  const ride = await ev(async () => { const g = window.__game, p = g.player; g.camX = 35; p.x = 33; p.z = 0; p.y = g.floorAt(33, 0); p.vx = p.vy = 0; await new Promise(r => setTimeout(r, 50)); const x0 = p.x, t0 = g.time; while (g.time - t0 < 2) await new Promise(r => setTimeout(r, 50)); return { dx: +(p.x - x0).toFixed(2), y: +p.y.toFixed(2) }; });
  console.log('경사 컨베이어에 서 있기 2초:', JSON.stringify(ride));
  if (!(ride.dx > 1.5)) fails.push('경사 컨베이어가 위로 실어 나르지 않음');
  // ③ 바닥 컨베이어 (주인공 + 움직이지 않는 적)
  const belt = await ev(async () => { const g = window.__game, p = g.player; g.camX = 76; g.camMax = 76; p.x = 77; p.z = 0.5; p.y = g.floorAt(77, .5); const e = g.spawnEnemy('grunt', 1); e.x = 78; e.z = 1.5; e.y = g.floorAt(78, 1.5); e.cool = 99;
    const { applyHit } = await import('./js/combat.js'); e.setState('hurt'); e.hitstun = 99;   // 쓰러진 몸처럼 움직이지 않게 (AI 정지)
    p.x = 77; const x0 = p.x, e0 = e.x, t0 = g.time; while (g.time - t0 < 2) await new Promise(r => setTimeout(r, 50)); const out = { hero: +(p.x - x0).toFixed(2), corpse: +(e.x - e0).toFixed(2) }; e.remove = true; return out; });
  console.log('바닥 컨베이어 2초:', JSON.stringify(belt));
  if (!(belt.hero < -2.5)) fails.push('바닥 컨베이어가 주인공을 밀지 않음');
  if (!(belt.corpse < -2)) fails.push('바닥 컨베이어가 움직이지 않는 적을 싣고 가지 않음');
  // ③-2 죽은 적의 조각이 컨베이어에 실려 가다 왼쪽 끝 꼬챙이 구덩이로 떨어져 꽂힘
  const gib = await ev(async () => { const g = window.__game, p = g.player; g.camX = 70; g.camMax = 70; p.x = 62; p.z = 3; p.y = g.floorAt(62, 3);
    const e = g.spawnEnemy('grunt', 1); e.x = 74.5; e.z = 1; e.y = g.floorAt(74.5, 1); e.cool = 99; e.hp = 3;
    const { applyHit } = await import('./js/combat.js'); applyHit(g, e, { attacker: p, dmg: 6, knock: .2, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 });
    const t0 = g.time; let rested = null;
    while (g.time - t0 < 9) { await new Promise(r => setTimeout(r, 100)); if (!rested && g.gibs.list.some(q => q.rest && !q.impaled)) rested = Math.min(...g.gibs.list.filter(q => q.rest && !q.impaled).map(q => q.pos[0])); if (g.gibs.list.some(q => q.impaled)) break; }
    const L = g.gibs.list;
    return { pieces: L.length, impaled: L.filter(q => q.impaled).length, minX: +Math.min(...L.map(q => q.pos[0])).toFixed(1), firstRestX: rested && +rested.toFixed(1), t: +(g.time - t0).toFixed(1) }; });
  console.log('조각 → 컨베이어 → 꼬챙이:', JSON.stringify(gib));
  if (!(gib.pieces > 0 && gib.impaled > 0)) fails.push('시체 조각이 컨베이어에 실려 꼬챙이 구덩이로 떨어지지 않음');
  await page.screenshot({ path: `${SP}/floors_gibs.png` });
  // ④ 꼬챙이 구덩이
  const pit = await ev(async () => { const g = window.__game, p = g.player; g.camX = 67; p.x = 62; p.z = 0; p.y = 3; const gold0 = g.run.scrap, k0 = g.run.kills;
    const e = g.spawnEnemy('grunt', 1); e.x = 67.5; e.z = 0.5; e.y = 3.4; e.cool = 99; e.vy = 0; const t0 = g.time;
    while (!e.impaled && g.time - t0 < 4) await new Promise(r => setTimeout(r, 50));
    return { impaled: !!e.impaled, dead: e.dead, y: +e.y.toFixed(2), gold: g.run.scrap - gold0, kills: g.run.kills - k0, remove: !!e.remove }; });
  console.log('꼬챙이 구덩이:', JSON.stringify(pit));
  if (!pit.impaled || !pit.dead || pit.remove) fails.push('적이 꼬챙이에 꿰뚫려 걸리지 않음');
  if (!(pit.y > 0.5 && pit.y < 2)) fails.push('꿰뚫린 높이가 꼬챙이 끝이 아님');
  if (!(pit.gold >= 1 && pit.kills === 1)) fails.push('꼬치 골드·처치 수가 안 오름');
  await gwait(.6);
  await page.screenshot({ path: `${SP}/floors_pit.png` });
  // ⑥ 인간돼지: 구덩이 건너편 주인공을 보고 무작정 돌진 → 꼬챙이에 꽂힘 / 깡패는 구덩이 앞에서 멈춤(비교)
  const pig = await ev(async () => { const g = window.__game, p = g.player; g.lab.count = 0;
    for (const e of g.enemies) { e.dead = true; e.remove = true; }
    const run = async type => { g.camX = 67; g.camMax = 67; p.x = 62; p.z = -2.5; p.y = 3; p.vx = 0;
      const e = g.spawnEnemy(type, 1); e.x = 72; e.z = -2.5; e.y = g.floorAt(72, -2.5); e.weapon = null; const t0 = g.time;
      let jumped = false; const trail = []; while (!e.impaled && !e.remove && g.time - t0 < 6) { p.x = 62; if (e.vy > 4) jumped = true; trail.push([+e.x.toFixed(2), +e.y.toFixed(2), +e.vx.toFixed(1), +e.vy.toFixed(1), e.state, e.grounded ? 1 : 0]); if (trail.length > 12) trail.shift(); await new Promise(r => setTimeout(r, 50)); }
      const out = { impaled: !!e.impaled, jumped, x: +e.x.toFixed(1), t: +(g.time - t0).toFixed(1) }; if (e.impaled && type === 'grunt') out.trail = trail; e.dead = true; e.remove = true; return out; };
    const belts = g.stage.factory.belts; g.stage.factory.belts = [];   // 바닥 컨베이어가 기다리는 깡패를 구덩이로 밀어 넣는 건 의도된 함정 → 이 비교에선 끔
    const out = { pig: await run('humanpig'), grunt: await run('grunt') }; g.stage.factory.belts = belts; return out; });
  console.log('구덩이 건너편 주인공에게:', JSON.stringify(pig));
  if (!pig.pig.impaled) fails.push('인간돼지가 구덩이로 돌진해 빠지지 않음');
  if (pig.grunt.impaled && !pig.grunt.jumped) fails.push('깡패가 점프 없이 구덩이로 걸어 들어감 (인간돼지만 무모해야 함 — 깡패는 건너뛰다 못 미쳐 떨어지는 건 괜찮음)');
  if (pig.pig.jumped) fails.push('인간돼지가 구덩이를 건너뛰려 함 (무작정 달려들어야 함)');
  // ⑤ 원래 무기방으로
  await page.keyboard.press('KeyF'); await page.waitForTimeout(600);
  const back = await ev(() => ({ factory: !!window.__game.stage.factory, elev: !!window.__game.stage.elev }));
  if (back.factory || back.elev) fails.push('F 키로 원래 무기방에 안 돌아감');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
