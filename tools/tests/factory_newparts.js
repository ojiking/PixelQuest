// 육포 공장 새 전투 파트 확인 (2026-12-01 긴 스테이지): 우리 줄 광장 penRow1F · 역회전 컨베이어 revBelt · 도축 라인 hookLine
//  층 시험장(F)에 이 파트들을 넣은 배치를 직접 불러와 확인:
//   역회전 컨베이어: 속도가 +/− 둘 다 나옴(멈췄다 뒤집힘), 위에 선 주인공이 양쪽으로 실려 감, 경광등 깜빡임
//   도축 라인: 흘러오는 고깃덩이가 길 위에 선 적을 넘어뜨림 + 주인공도 밀쳐 넘어뜨림, 고깃덩이가 길을 가로지름
//   우리 줄: 우리 4개 + 갇힌 인간돼지
//  스크린샷 out/newparts_*.png (인자 hq = 고품질 스크린샷만 — 동작 검사는 건너뜀, 아주 느림)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const HQ = process.argv.includes('hq');
const SEQ = ['entrance', 'penRow1F', 'rampUp', 'gallery', 'revBelt', 'rampDown', 'hookLine', 'rampUp', 'finale'];
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(300000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2000);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(1200);
  await page.keyboard.press('Backquote'); await page.waitForTimeout(300);   // 무기방 옵션 창 접기
  const ev = (f, a) => page.evaluate(f, a);
  const gwait = s => ev(async s => { const g = window.__game, t0 = g.time; while (g.time - t0 < s) await new Promise(r => setTimeout(r, 50)); }, s);
  const parts = await ev(async seq => { const m = await import('/js/factory.js'); const g = window.__game;
    const lay = m.buildLayout(seq, 7);
    g.loadStage(0, { factory: lay });
    Object.assign(g.bot, { hidden: true, x: -40, koT: 1e9 }); g.bot.setState('ko'); g.lab.count = 0;
    for (const e of g.enemies) { e.dead = true; e.remove = true; }
    return Object.fromEntries(lay.parts.map(p => [p.key, [p.a, p.b, p.y]])); }, SEQ);
  console.log('parts', JSON.stringify(parts));
  const go = async (x, z, w = 2.2) => { await ev(([x, z]) => { const g = window.__game, p = g.player; p.x = x; p.z = z; p.y = g.floorAt(x, z); p.groundY = p.y; p.vx = p.vz = 0; }, [x, z]); await gwait(w); };
  const shot = async name => { const f = `${SP}/newparts_${HQ ? 'hq_' : ''}${name}.png`; await page.screenshot({ path: f }); console.log('shot', f); };

  if (HQ) {   // 고품질: 스크린샷만 (동작 검사는 가벼운 화면에서)
    for (const [k, z, n] of [['hookLine', 2.6, 'hookline'], ['revBelt', 1.5, 'revbelt'], ['penRow1F', .5, 'penrow']]) { await go(parts[k][0] + 11.5, z, 2.5); await shot(n); }
    console.log('errors', errs.length ? errs : 'none'); await browser.close(); process.exit(errs.length ? 1 : 0);
  }
  // ① 우리 줄 광장
  const pr = parts.penRow1F;
  await go(pr[0] + 12, .5, 1.5);
  const cages = await ev(([a, b]) => window.__game.stage.cages.filter(c => c.x > a && c.x < b).map(c => ({ x: c.x, n: c.captives?.length ?? 0 })), [pr[0], pr[1]]);
  console.log('우리 줄', JSON.stringify(cages));
  if (cages.length !== 4 || cages.some(c => c.n < 1)) fails.push('우리 줄 광장: 우리 4개·갇힌 인간돼지');
  await shot('penrow');

  // ② 역회전 컨베이어: 주인공을 컨베이어 위에 세워 두고 속도·위치 기록 (가만히 서 있게 입력 없음)
  const rb = parts.revBelt;
  await go(rb[0] + 12, 0, .5);
  const rev = await ev(async ([a, b]) => { const g = window.__game, p = g.player, t0 = g.time, vs = new Set(), xs = []; let flash = 0, minX = 1e9, maxX = -1e9;
    const tr = g.stage.traps.find(t => t.list);
    while (g.time - t0 < 19) { await new Promise(r => setTimeout(r, 40));
      if (p.x < a + 6 || p.x > b - 8) { p.x = (a + b) / 2 - 1; p.vx = 0; }   // 끝까지 실려 가면 가운데로 되돌림
      const v = g.stage.beltAt(p.x, p.z); vs.add(Math.sign(Math.round(v * 10)));
      if (tr?.list[0].flash > 0) flash++;
      xs.push(p.x); }
    let dirs = new Set(); for (let i = 5; i < xs.length; i++) { const d = xs[i] - xs[i - 5]; if (Math.abs(d) > .15 && Math.abs(d) < 2) dirs.add(Math.sign(d)); }
    return { signs: [...vs], moved: [...dirs], flash, trap: !!tr }; }, [rb[0] + 3, rb[0] + 20]);
  console.log('역회전 컨베이어', JSON.stringify(rev));
  if (!rev.trap || !rev.signs.includes(1) || !rev.signs.includes(-1) || !rev.signs.includes(0)) fails.push('역회전 컨베이어: 속도가 뒤집히지 않음');
  if (!rev.moved.includes(1) || !rev.moved.includes(-1)) fails.push('역회전 컨베이어: 주인공이 양쪽으로 실려 가지 않음');
  if (!(rev.flash > 3)) fails.push('역회전 컨베이어: 경광등이 깜빡이지 않음');
  await go(rb[0] + 12, 1.5, 1); await shot('revbelt');

  // ③ 도축 라인: 길 가운데 레일 아래 적을 세워 둠 → 흘러온 고깃덩이에 넘어짐 / 주인공도
  const hl = parts.hookLine;
  await go(hl[0] + 11, 2.6, 1.5);
  const line = await ev(async ([a, z]) => { const g = window.__game, tr = g.stage.traps.find(t => t.hooks);
    const e = g.spawnEnemy('cannibal', 1); e.x = a + 9; e.z = z; e.y = g.floorAt(e.x, z); e.cool = 99; e.aiOff = true;
    const t0 = g.time, hp0 = e.hp; let down = false, inLane = 0, minX = 1e9;
    while (g.time - t0 < 9 && !down) { await new Promise(r => setTimeout(r, 40)); if (!down) { e.x = a + 9; e.z = z; e.cool = 99; } down = e.state === 'down' || e.dead;
      inLane = Math.max(inLane, tr.hooks.filter(h => h.z > -3 && Math.abs(h.z - z) < .05).length); }
    const res = { trap: !!tr, hooks: tr?.hooks.length, down, hp0, hp: e.hp, inLane };
    e.hp = 0; g.kill(e, { dir: 1, knock: 1 });
    // 주인공
    const p = g.player; let pDown = false; const t1 = g.time;
    while (g.time - t1 < 9 && !pDown) { await new Promise(r => setTimeout(r, 40)); if (p.state !== 'down') { p.x = a + 7; p.z = z; p.vx = 0; } pDown = p.state === 'down'; }
    res.heroDown = pDown;
    return res; }, [hl[0], .4]);
  console.log('도축 라인', JSON.stringify(line));
  if (!line.trap || !line.down || !(line.hp < line.hp0)) fails.push('도축 라인: 고깃덩이가 적을 넘어뜨리지 않음');
  if (!line.heroDown) fails.push('도축 라인: 주인공이 밀쳐지지 않음');
  if (!(line.inLane >= 3)) fails.push('도축 라인: 고깃덩이가 길을 가로지르지 않음');
  await go(hl[0] + 11, 2.6, 2); await shot('hookline');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
