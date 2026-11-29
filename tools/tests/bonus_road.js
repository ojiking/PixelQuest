// 보너스 스테이지 '캐딜락 돌진' 검증:
//  1) 무기방 = 키로 시작 → D 가속하며 적 쪽으로 핸들 → 적이 깔아뭉개짐(부위 조각), 상자 → 부품, 드럼통 → 차 체력 감소
//  2) 결승 직전 폭주족 등장 → 따라잡아 들이받음(오토바이 날아감·슬로우 모션) → 끝나면 무기방으로 돌아옴
//  3) 본 게임: 보스 처치 → 보너스 스테이지 → 끝나면 'CHAPTER 1 클리어!' 결과 화면 (보너스 결과 줄)
// 스크린샷: out/bonus_*.png  (HQ=1 이면 고품질 화면 — 느림)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const HQ = !!process.env.HQ;
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + '\n' + e.stack)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(f) }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForFunction(() => window.__game); await page.waitForTimeout(800);
  const ev = (f, a) => page.evaluate(f, a);
  // 게임 시간으로 기다림 (소프트웨어 렌더러는 느려서 실제 시간과 다름)
  const gt = async s => { const t = await ev(() => window.__game.time); await page.waitForFunction(x => window.__game.time > x || !window.__game.running, t + s, { timeout: 600000 }); };
  const hideBanner = () => ev(() => document.getElementById('banner').classList.add('hidden'));

  // ---------------- 1) 무기방 → = 키
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(600);
  await page.keyboard.press('Equal'); await page.waitForTimeout(200);
  const st0 = await ev(() => { const g = window.__game; return { bonus: !!g.bonus, from: g.bonus?.from, L: g.stage.L, period: g.stage.period, hud: !document.getElementById('bonus-hud').classList.contains('hidden'), info: document.getElementById('stage-info').textContent, build: g.stage.buildMs, stainW: g.stains.W }; });
  console.log('start:', JSON.stringify(st0));
  check(st0.bonus && st0.from === 'lab' && st0.hud, 'lab = key starts bonus stage with bonus HUD');
  await gt(1.3); await hideBanner();
  await page.screenshot({ path: SP + '/bonus_1_start.png' });
  check(await ev(() => { const g = window.__game, p = g.player, c = g.bonus.car; return p.seated === 'driver' && Math.abs(p.x - c.x) < 1 && Math.abs(p.z - (c.z - .47)) < .3; }), 'hero sits in the driver seat');

  // 자동 운전: D를 누르고, 앞쪽 가장 가까운 적·상자 쪽으로 핸들 (드럼통은 피함)
  await page.evaluate(() => {
    const g = window.__game;
    window.__drive = setInterval(() => {
      const b = g.bonus; if (!b || b.done) return;
      const c = b.car, keys = new Set(['KeyD']);
      const ahead = o => o.x > c.x + 1 && o.x < c.x + 18;
      const tgt = [...g.enemies.filter(e => !e.dead && ahead(e)), ...g.props.filter(p => p.kind === 'crate' && !p.broken && ahead(p))].sort((a, b) => a.x - b.x)[0];
      const bar = g.props.find(p => p.kind === 'barrel' && !p.broken && p.x > c.x && p.x < c.x + 9 && Math.abs(p.z - c.z) < 1.6);
      let tz = tgt ? tgt.z : c.z;
      if (window.__avoid && bar) tz = bar.z > c.z ? bar.z - 2.2 : bar.z + 2.2;
      if (tz > c.z + .25) keys.add('KeyS'); else if (tz < c.z - .25) keys.add('KeyW');
      g.input.down = keys;
    }, 30);
  });
  await page.evaluate(() => { window.__avoid = true; window.__game.bonus.car.hp = 50; });   // 자동 운전이 드럼통에 부딪혀 일찍 끝나지 않게
  let shot2 = false;
  for (let i = 0; i < 60; i++) {
    await gt(.5);
    const s = await ev(() => { const g = window.__game, b = g.bonus; return b ? { k: b.stat.kills, c: b.stat.crates, br: b.stat.barrels, gibs: g.gibs.list.length, x: b.car.x, v: b.car.v, scrap: g.run.scrap - b.scrap0 } : null; });
    if (!s) break;
    if (!shot2 && s.k >= 2 && s.gibs > 6) {
      // 치는 순간 장면: 바로 앞에 적 무리를 세워 두고 들이받는 찰나를 찍음
      await ev(() => { const g = window.__game, b = g.bonus, c = b.car; for (let i = 0; i < 4; i++) b.spawn({ kind: 'enemy', type: i === 3 ? 'thrower' : 'grunt', x: c.x + 4.6 + i * .6, z: c.z + (i % 2 ? .4 : -.4), panic: false }); });
      await gt(.12); await hideBanner();
      await page.screenshot({ path: SP + '/bonus_2_ram.png' });
      shot2 = true;
    }
    if (s.k >= 8 && s.c >= 2) break;
  }
  const mid = await ev(() => { const g = window.__game, b = g.bonus; return { kills: b.stat.kills, crates: b.stat.crates, barrels: b.stat.barrels, hp: b.car.hp, gibs: g.gibs.list.length, stains: g.stains.n, scrap: Math.round(g.run.scrap - b.scrap0), x: Math.round(b.car.x), alive: g.enemies.filter(e => !e.dead).length }; });
  console.log('mid:', JSON.stringify(mid));
  check(mid.kills >= 5, 'enemies get flattened by the car (' + mid.kills + ')');
  check(mid.gibs > 10 && mid.stains > 20, 'roadkill spawns flying parts and paints blood on the road');
  check(mid.crates >= 1 && mid.scrap > 0, 'crates smashed and scrap earned');
  // 드럼통 일부러 들이받기 → 차 체력 감소
  const [hpBefore, brBefore] = await ev(() => [window.__game.bonus.car.hp, window.__game.bonus.stat.barrels]);
  await ev(() => { const g = window.__game, b = g.bonus, c = b.car; b.spawn({ kind: 'barrel', x: c.x + 4, z: c.z }); window.__avoid = false; });
  await gt(.6);
  const [hpAfter, brAfter] = await ev(() => [window.__game.bonus.car.hp, window.__game.bonus.stat.barrels]);
  check(brAfter > brBefore && hpBefore - hpAfter === brAfter - brBefore, `barrel hit reduces car HP by 1 per barrel (${hpBefore} → ${hpAfter}, barrels ${brBefore} → ${brAfter})`);
  await ev(() => { window.__avoid = true; window.__game.bonus.car.hp = 3; });

  // ---------------- 2) 폭주족: 결승 근처로 이동 → 등장 → 따라잡아 들이받음
  await ev(() => { const g = window.__game, b = g.bonus; b.car.x = g.stage.L - 155; b.pi = b.plan.findIndex(s => s.x > b.car.x + 30); if (b.pi < 0) b.pi = b.plan.length; for (const e of g.enemies) if (!e.dead) { e.dead = true; e.remove = true; } });
  await page.waitForFunction(() => window.__game.bonus?.chase.state !== 'wait', null, { timeout: 120000 });
  check(await ev(() => window.__game.bonus.chase.state === 'flee' && window.__game.bonus.biker?.mounted), 'fleeing biker appears near the end');
  await ev(() => { const g = window.__game; g.bonus.car.z = g.bonus.biker.z; });
  let shot3 = false;
  for (let i = 0; i < 80; i++) {
    await ev(() => { const g = window.__game, b = g.bonus; if (b && b.chase.state === 'flee') { const k = new Set(['KeyD']); const tz = b.biker.z; if (tz > b.car.z + .2) k.add('KeyS'); else if (tz < b.car.z - .2) k.add('KeyW'); g.input.down = k; } });
    await gt(.1);
    const st = await ev(() => window.__game.bonus?.chase.state);
    if (st === 'caught' && !shot3) { await gt(.08); await hideBanner(); await page.screenshot({ path: SP + '/bonus_3_biker.png' }); shot3 = true; }
    if (st !== 'flee') break;
  }
  const ch = await ev(() => { const g = window.__game, b = g.bonus; return b ? { state: b.chase.state, flyers: b.flyers.length, slow: g.slowT > 0, reason: b.reason } : null; });
  console.log('chase:', JSON.stringify(ch));
  check(ch && ch.state === 'caught' && ch.reason === 'caught', 'biker caught and rammed → ending triggered');
  check(ch && (ch.flyers > 0 || ch.slow), 'bike flies / slow motion on the biker ram');
  await page.waitForFunction(() => !window.__game.bonus, null, { timeout: 600000 });
  await page.waitForTimeout(300);
  const back = await ev(() => ({ lab: !!window.__game.run?.lab, labui: !document.getElementById('labui').classList.contains('hidden'), banner: document.getElementById('banner').textContent }));
  console.log('back to lab:', JSON.stringify(back));
  check(back.lab && back.labui && /보너스 결과/.test(back.banner), 'bonus from lab returns to the lab with a tally banner');
  await page.evaluate(() => clearInterval(window.__drive));

  // ---------------- 3) 본 게임: 보스를 잡은 척 → 보너스 → 챕터 결과
  await ev(() => document.querySelector('[data-lab="exit"]').click()); await page.waitForTimeout(500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  await ev(() => { const g = window.__game; g.loadStage(1); g.zoneIdx = g.stage.zones.length; g.lock = null; g.player.x = g.stage.L - 4; });
  await page.waitForFunction(() => !!window.__game.bonus, null, { timeout: 60000 });
  check(await ev(() => window.__game.bonus.from === 'chapter' && document.querySelector('#screen').classList.contains('hidden')), 'final stage clear → bonus stage (before the chapter result)');
  await gt(1);
  // 빨리 끝내기: 결승선 바로 앞으로
  await ev(() => { const g = window.__game, b = g.bonus; b.car.x = b.finishX - 2; });
  await page.waitForFunction(() => /클리어/.test(document.querySelector('#screen h1')?.textContent || ''), null, { timeout: 600000 });
  const res = await ev(() => ({ h1: document.querySelector('#screen h1').textContent, stats: document.querySelector('#screen .stats').textContent.replace(/\s+/g, ' ') }));
  console.log('result:', JSON.stringify(res));
  check(/CHAPTER 1 클리어/.test(res.h1) && /보너스 스테이지/.test(res.stats), 'bonus end → chapter result with the bonus tally');
  await page.screenshot({ path: SP + '/bonus_4_result.png' });
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  check(await ev(() => !!document.querySelector('.hgo')), 'result → hideout');

  console.log('errors', errs.length ? errs.join('\n') : 'none');
  console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
  await browser.close();
  process.exit(fails || errs.length ? 1 : 0);
})();
