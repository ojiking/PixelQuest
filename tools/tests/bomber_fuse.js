// [bomberfuse] 폭죽 꼬마 규칙 확인 (본 게임, bomber.js · config.js BOMBER)
// ① 불붙기 전에 죽이면 불발 ② 불붙이는 중에 맞으면 취소(불 안 붙음) ③ 불붙으면 제자리에서 주황 깜빡임 + 고리, BOMBER.fuse초 뒤 터짐
// ④ 불붙은 뒤 죽이면 몸 자리에서 남은 시간 뒤 터짐 — 스크린샷 out/bomber_fuse.jpg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch(); const fails = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.mouse.click(400, 300);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  await page.keyboard.press('Backquote'); await page.waitForTimeout(300);   // 옵션 창 접기
  const step = sec => page.waitForTimeout(sec * 1000);
  const B = await page.evaluate(async () => (await import('./js/config.js')).BOMBER);
  // 폭죽 꼬마를 주인공 앞 dx에 세움 (무기방 '적 공격 켬' — 끄면 불붙이기가 바로 취소됨). 주인공은 무적이라 폭발 횟수로 셈
  const setup = dx => page.evaluate(dx => {
    const g = window.__game; g.__boom = 0; g.lab.attack = true;
    if (!g.__wrapped) { const e0 = g.explode.bind(g); g.explode = (...a) => { g.__boom++; g.__boomT = g.time; return e0(...a); }; g.__wrapped = true; }
    for (const e of g.actors) if (e.team === 'enemy') { e.dead = true; e.hp = 0; }
    for (const o of g.props) o.broken = true;
    g.bomberBooms = [];
    const p = g.player; p.facing = 1;
    const e = g.spawnEnemy('bomber', 1); e.x = p.x + dx; e.z = p.z; g.__e = e; return true;
  }, dx);
  const st = () => page.evaluate(() => { const g = window.__game, e = g.__e; return { key: e.attack?.key, fuseT: e.fuseT, x: e.x, dead: e.dead, boom: g.__boom, t: g.time, bt: g.__boomT }; });
  const until = async (f, max = 3) => { for (let i = 0; i < max * 20; i++) { const s = await st(); if (f(s)) return s; await step(.05); } return st(); };

  // ① 다가오는 중에 죽임 → 불발
  await setup(4);
  await page.evaluate(() => { const e = window.__game.__e; e.hp = 0; e.dead = true; window.__game.kill(e, { dir: 1, knock: 3 }); });
  await step(1.2);
  let s = await st(); ok(s.boom === 0, `불붙기 전에 죽이면 불발 (폭발 ${s.boom})`);

  // ② 불붙이는 중에 때림 → 취소, 불 안 붙음
  await setup(.8);
  s = await until(s => s.key === 'eFuse');
  ok(s.key === 'eFuse', '가까이 오면 불붙이기 시작');
  await page.evaluate(async () => { const g = window.__game, { applyHit } = await import('./js/combat.js'); applyHit(g, g.__e, { attacker: g.player, dmg: 2, knock: 2, dir: 1, zone: 'body' }); });
  await step(.1);
  s = await st(); ok(s.key !== 'eFuse' && s.fuseT == null && !s.dead, `불붙이는 중에 맞으면 취소 (공격 ${s.key}, 불 ${s.fuseT})`);

  // ③ 끝까지 불붙임 → 제자리 + 주황 깜빡임 + BOMBER.fuse초 뒤 폭발
  await page.evaluate(() => { const g = window.__game, e = g.__e; e.x = g.player.x + .8; e.z = g.player.z; e.cool = 0; });
  s = await until(s => s.fuseT != null, 4);
  ok(s.fuseT != null, `불이 붙음 (남은 ${s.fuseT?.toFixed(2)}초)`);
  await page.screenshot({ path: path.join(OUT, 'bomber_fuse_lit.png') });
  const lit = s;
  await page.evaluate(() => { const p = window.__game.player; p.x -= 3; });   // 주인공이 물러나도 쫓아오지 않아야 함
  await step(.3);
  const mid = await page.evaluate(() => { const g = window.__game, e = g.__e, tints = []; return { x: e.x, tint: e.tint(), fuseT: e.fuseT }; });
  ok(Math.abs(mid.x - lit.x) < .15, `불붙은 뒤 제자리에 있음 (움직인 거리 ${Math.abs(mid.x - lit.x).toFixed(2)} m)`);
  const blinks = await page.evaluate(async () => { const g = window.__game, e = g.__e, out = new Set(); for (let i = 0; i < 12; i++) { const t = e.tint(); out.add(t ? t.slice(0, 3).join(',') : 'none'); await new Promise(r => setTimeout(r, 25)); } return [...out]; });
  ok(blinks.includes('1,0.55,0.06') && blinks.length >= 2, `주황으로 깜빡임 (${blinks.join(' / ')})`);
  s = await until(s => s.boom > 0, 2);
  const dt = s.bt - lit.t;   // 터진 순간(게임 시간) 기준
  ok(s.boom === 1 && Math.abs(dt - B.fuse) < .35, `불붙고 약 ${B.fuse}초 뒤 터짐 (${dt.toFixed(2)}초, 폭발 ${s.boom})`);

  // ④ 불붙은 뒤 죽임 → 몸 자리에서 남은 시간 뒤 터짐
  await setup(.8);
  s = await until(s => s.fuseT != null, 4);
  await step(.2);
  const k = await page.evaluate(() => { const g = window.__game, e = g.__e, left = e.fuseT; e.hp = 0; e.dead = true; g.kill(e, { dir: 1, knock: 3 }); e.shatter?.(); return { left, t: g.time, boom: g.__boom }; });
  ok(k.boom === 0, '불붙은 뒤 죽여도 바로는 안 터짐');
  await step(.15); await page.screenshot({ path: path.join(OUT, 'bomber_fuse_dead.png') });
  s = await until(s => s.boom > 0, 2);
  ok(s.boom === 1 && Math.abs((s.bt - k.t) - Math.max(B.minBoom, k.left)) < .3, `남은 시간 뒤 터짐 (남은 ${k.left.toFixed(2)} → ${(s.bt - k.t).toFixed(2)}초 뒤, 폭발 ${s.boom})`);

  // ⑤ [fusewarn] 드럼통: 도화선 동안 주황 깜빡임 + 바닥 고리
  const bw = await page.evaluate(async () => {
    const g = window.__game, { Prop } = await import('./js/props.js'), { fillBombers } = await import('./js/bomber.js');
    for (const e of g.actors) if (e.team === 'enemy') { e.dead = true; e.hp = 0; }
    g.bomberBooms = []; const buf = new Float32Array(1200 * 7);
    const p = g.player; const pr = new Prop('barrel', p.x + 3, p.z + 1, g.floorAt(p.x + 3, p.z + 1)); pr.fuse = -1; g.props.push(pr);
    const n0 = fillBombers(g, buf, 0, 1200);
    pr.hit(g, 5, 1);
    const n1 = fillBombers(g, buf, 0, 1200);
    const tints = new Set(); const r0 = { drawMesh: (m, M, t) => tints.add(t ? t.slice(0, 3).join(',') : 'none') };
    for (let i = 0; i < 8; i++) { g.time += .03; pr.draw(r0, g); }
    return { n0, n1, tints: [...tints] };
  });
  ok(bw.n1 > bw.n0 + 20, `드럼통 도화선 동안 바닥 고리 (점 ${bw.n0} → ${bw.n1})`);
  ok(bw.tints.includes('1,0.55,0.06'), `드럼통이 주황으로 깜빡임 (${bw.tints.join(' / ')})`);
  await step(.15); await page.screenshot({ path: path.join(OUT, 'bomber_fuse_barrel.png') });
  await step(1);
  try {
    const { execSync } = require('child_process');
    execSync(`python3 -c "from PIL import Image; a=Image.open('${OUT}/bomber_fuse_lit.png'); b=Image.open('${OUT}/bomber_fuse_dead.png'); c=Image.open('${OUT}/bomber_fuse_barrel.png'); o=Image.new('RGB',(a.width,a.height*3)); o.paste(a,(0,0)); o.paste(b,(0,a.height)); o.paste(c,(0,a.height*2)); o.save('${OUT}/bomber_fuse.jpg',quality=85)"`);
    console.log('sheet', path.join(OUT, 'bomber_fuse.jpg'));
  } catch { }
  const banner = await page.evaluate(() => [...document.querySelectorAll('*')].some(n => n.childElementCount === 0 && /오류 기록됨/.test(n.textContent || '')));
  ok(!banner, '화면에 오류 띠 없음');
  console.log('errors', errs.length ? errs : 'none'); if (errs.length) fails.push('errors');
  console.log(fails.length ? `\nFAIL ${fails.length}: ${fails.join(' / ')}` : '\nALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
