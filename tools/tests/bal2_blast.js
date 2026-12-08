// [bal2] 밸런스 시험 스위치 '폭발 정리' 확인 (config.js BAL2, bal2.js)
// 켬: 폭죽 꼬마가 불붙기 전에 죽으면 불발 · 불붙은 뒤 죽으면 0.5초 뒤 터짐 · 팔 들기 1.0초 · 드럼통 도화선 .9초 · 적을 맞힌 주먹은 옆 드럼통을 안 건드림 · 바닥 고리
// 끔: 예전 그대로 (죽으면 바로 터짐, 드럼통 도화선 .45초, 적을 맞힌 주먹이 옆 드럼통도 침)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch(); const fails = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
  const run = async on => {
    console.log(`\n[스위치 ${on ? '켬' : '끔'}]`);
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(on => { window.__flat = true; try { on ? localStorage.setItem('pq_bal2', '1') : localStorage.removeItem('pq_bal2'); } catch { } }, on);
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
    await page.mouse.click(400, 300);
    await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
    await page.keyboard.press('Backquote'); await page.waitForTimeout(300);   // 옵션 창 접기 (스크린샷이 가리지 않게)
    const step = (sec) => page.waitForTimeout(sec * 1000);
    // 폭죽 꼬마를 주인공 앞에 세움 (멈춰 있게 — 주인공은 무적이라 체력 대신 폭발 횟수로 셈)
    const setup = () => page.evaluate(() => {
      const g = window.__game; g.__boom = 0;
      if (!g.__wrapped) { const e0 = g.explode.bind(g); g.explode = (...a) => { g.__boom++; g.__boomT = g.time; return e0(...a); }; g.__wrapped = true; }
      for (const e of g.actors) if (e.team === 'enemy') { e.dead = true; e.hp = 0; }
      for (const o of g.props) o.broken = true;
      g.bal2Booms = []; g.lab.attack = true;   // 무기방 '적 공격 켬' (끄면 팔 들기가 바로 취소됨)
      const p = g.player; p.facing = 1;
      const e = g.spawnEnemy('bomber', 1); e.x = p.x + 3.5; e.z = p.z; g.__e = e; return true;
    });
    // ① 다가오는 중(불붙기 전)에 죽임
    await setup();
    const a = await page.evaluate(() => { const g = window.__game, e = g.__e; const lit = !!e.bLit; e.hp = 0; e.dead = true; e.shatter(); return { lit, boom: g.__boom }; });
    await step(1);
    const a2 = await page.evaluate(() => window.__game.__boom);
    if (on) ok(!a.lit && a2 === 0, `불붙기 전에 죽이면 불발 (폭발 ${a2})`);
    else ok(a2 === 1, `예전: 죽이면 바로 터짐 (폭발 ${a2})`);
    // ② 불붙은 뒤 죽임 → 늦게 터짐
    await setup();
    await page.evaluate(() => { const g = window.__game, e = g.__e; e.x = g.player.x + .8; });
    let lit = false;
    for (let i = 0; i < 40 && !lit; i++) { await step(.05); lit = await page.evaluate(() => window.__game.__e.attack?.key?.startsWith('eFuse')); }
    const key = await page.evaluate(() => window.__game.__e.attack?.key);
    ok(lit, `폭죽 꼬마가 팔을 듦 (${key})`);
    ok(on ? key === 'eFuse2' : key === 'eFuse', on ? '켬: 팔 들기 1.0초 공격(eFuse2)' : '끔: 예전 공격(eFuse)');
    await step(.2);
    if (on) ok(await page.evaluate(() => !!window.__game.__e.bLit), '팔 들기가 이어지면 불붙음 표시');
    if (on) { await page.screenshot({ path: path.join(OUT, 'bal2_bomber_lit.png') }); }
    const b = await page.evaluate(() => { const g = window.__game, e = g.__e; e.hp = 0; e.dead = true; e.shatter(); return { boom: g.__boom, t: g.time }; });
    if (on) {
      ok(b.boom === 0, '불붙은 뒤 죽여도 바로는 안 터짐');
      await step(.25); await page.screenshot({ path: path.join(OUT, 'bal2_bomber_delay.png') });
      await step(.9);
      const b2 = await page.evaluate(() => ({ n: window.__game.__boom, dt: window.__game.__boomT }));
      ok(b2.n === 1, `조금 뒤 터짐 (폭발 ${b2.n}, ${(b2.dt - b.t).toFixed(2)}초 뒤)`);
    } else ok(b.boom === 1, '예전: 바로 터짐');
    // ③ 드럼통 도화선 시간
    const fuse = await page.evaluate(async () => {
      const g = window.__game, { Prop } = await import('./js/props.js');
      for (const e of g.actors) if (e.team === 'enemy') { e.dead = true; e.hp = 0; }
      const p = g.player; const pr = new Prop('barrel', p.x - 3, p.z + 1, g.floorAt(p.x - 3, p.z + 1)); pr.fuse = -1; g.props.push(pr);
      pr.hit(g, 5, 1); return pr.fuse;
    });
    ok(Math.abs(fuse - (on ? .9 : .45)) < .02, `드럼통 도화선 ${fuse.toFixed(2)}초 (${on ? '켬 .9' : '끔 .45'})`);
    if (on) { await step(.3); await page.screenshot({ path: path.join(OUT, 'bal2_barrel_ring.png') }); }
    await step(1.2);
    // ④ 적을 때린 주먹이 옆 드럼통을 건드리는지 (드럼통은 적 바로 뒤)
    const near = await page.evaluate(async () => {
      const g = window.__game, { Prop } = await import('./js/props.js');
      for (const e of g.actors) if (e.team === 'enemy') { e.dead = true; e.hp = 0; }
      for (const o of g.props) o.broken = true;
      const p = g.player; p.facing = 1; p.state = 'idle';
      const e = g.spawnEnemy('grunt', 1); e.x = p.x + .8; e.z = p.z; e.hp = 999; e.maxHp = 999; e.ai = () => { }; e.think = () => { };
      const pr = new Prop('barrel', p.x + 1.0, p.z + .1, g.floorAt(p.x + 1, p.z)); pr.fuse = -1; g.props.push(pr); g.__pr = pr; g.__g = e;
      return true;
    });
    await page.keyboard.press('j'); await step(.35);
    const nr = await page.evaluate(() => ({ fuse: window.__game.__pr.fuse, enemyHit: window.__game.__g.hp < 999 }));
    console.log('   적 맞음', nr.enemyHit, '드럼통 도화선', nr.fuse);
    if (nr.enemyHit) ok(on ? nr.fuse < 0 : nr.fuse >= 0, on ? '켬: 적을 맞힌 주먹은 옆 드럼통에 불을 안 붙임' : '끔: 적을 맞힌 주먹이 옆 드럼통에도 불을 붙임');
    else ok(false, '주먹이 적을 맞히지 못함 (시험 배치 확인)');
    console.log('   errors', errs.length ? errs : 'none'); if (errs.length) fails.push('errors');
    await page.close();
  };
  await run(true); await run(false);
  console.log(fails.length ? `\nFAIL ${fails.length}: ${fails.join(' / ')}` : '\nALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
