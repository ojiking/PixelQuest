// [rplevels] 뮤턴트 로봇 공장 높낮이 (js/robotpark_levels.js, config.js ROBOTPARK_LEVELS)
//  사용자 2026-12-04 "챕터5에 대한 다른 불만중 하나는 z 축의 변화가 없다는거야." · "지하 범버카 지역이라든지" · "범버카 주변에 뼈무더기들이 무더기로 있다든지"
//  ① 배치: 지하 구간 2곳(정비 터널·범퍼카장) + 경사로 4개 · 바닥 높이 함수 · 압착 프레스·레일 낙하·범퍼카가 지하 바닥에 있음
//  ② 주인공이 모든 경사로를 걸어서 내려가고 올라감 (오른쪽으로, 첫 경사로는 왼쪽으로 되돌아 올라가기도) — 발이 바닥에 붙어 있고 막히지 않음, 카메라 높이가 따라감
//  ③ 다른 층의 적이 경사로를 지나 주인공에게 옴 (지상 → 지하, 지하 → 지상) · 펄리수도 따라옴 · 탄 전갈로 경사로 오르내림
//  ④ 지하에서 죽인 적의 조각·떨어진 아이템이 지하 바닥에 놓임 · 어떤 캐릭터도 바닥 아래로 빠지지 않음
//  ⑤ (shots=1, 기본) 전환 자리마다 고품질 스크린샷 → out/rplevels_*.jpg + 한 장 모음 (SHEET 환경변수 또는 out/rp_levels_after.jpg)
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
  await page.evaluate(() => { const g = window.__game; g.labRobotPark(1); });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const g = window.__game;
    for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
    window.__T = {
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      clear() { for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; g.releaseToken?.(a); } g.lab.attack = false; },
      put(a, x, z) { a.x = x; a.z = z; a.y = a.groundY = g.floorAt(x, z); a.vx = a.vy = a.vz = 0; a.grounded = true; if (a.state !== 'idle' && a.setState) a.setState('idle'); },
      spawn(type, x, z) { const e = g.spawnEnemy(type, 1); e.x = x; e.z = z; e.y = e.groundY = g.floorAt(x, z); e.entered = true; e.cool = .5; return e; },
      under() { let n = 0, worst = 0; for (const a of g.actors) { if (a.remove || a.hidden || a.dead) continue; const f = g.floorAt(a.x, a.z); if (f > -50 && a.y < f - .08) { n++; worst = Math.min(worst, a.y - f); } } return { n, worst }; },
    };
  });
  return { browser, page, errs };
}
(async () => {
  const fails = [], check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  let { browser, page, errs } = await open(false);
  const ev = (f, a) => page.evaluate(f, a);

  // ① 배치
  const lay = await ev(async () => { const g = window.__game, s = g.stage, lv = s.rplv, C = await import('./js/config.js');
    const press = s.traps.find(t => t.kind === 'press'), drops = s.traps.filter(t => t.kind === 'drop');
    return { under: lv.under, ramps: lv.ramps, depth: lv.depth, f40: s.floorBase(38), f60: s.floorBase(60), f139: s.floorBase(139), f176: s.floorBase(176), f97: s.floorBase(97),
      pressY: press?.y, bumperA: C.ROBOTPARK_TRAPS.bumper.a, beltOk: s.beltAt(52, 0) > 0, lamps: s.lamps.length, stainY0: g.stains.o[1], stainH: g.stains.H / g.stains.res }; });
  console.log('배치:', JSON.stringify({ under: lay.under.map(u => [u.a, u.b, u.kind]), ramps: lay.ramps.map(r => [r.a, r.b]), depth: lay.depth, stain: [lay.stainY0, lay.stainH] }));
  check(lay.under.length === 2 && lay.ramps.length === 4, '지하 구간 2곳 + 경사로 4개');
  check(lay.f40 === 0 && lay.f97 === 0 && lay.f176 === 0, '정문 광장·청룡열차 건널목·천막 격납고는 지상(0)');
  check(lay.f60 < -2.5 && lay.f139 < -2.5, `정비 터널(${lay.f60})·범퍼카장(${lay.f139})은 지하`);
  check(lay.under.some(u => u.kind === 'bumper' && u.a <= lay.bumperA && u.b >= 149), '범퍼카 울타리가 지하 범퍼카장 안');
  check(Math.abs(lay.pressY - lay.f60) < .01, `압착 프레스가 지하 바닥에 (y ${lay.pressY})`);
  check(lay.stainY0 <= lay.depth * -1 && lay.stainY0 + lay.stainH >= 2.5, '핏자국 맵이 지상·지하를 한 번에 담음');

  // ② 걸어서 오르내리기: 경사로마다 앞 3 m에서 뒤 3 m까지 (막힘·뜸·빠짐·카메라 높이)
  const walk = (x0, x1, z = .4) => ev(async ({ x0, x1, z }) => {
    const g = window.__game, T = window.__T, p = g.player, dir = Math.sign(x1 - x0);
    T.clear(); T.put(p, x0, z); p.invuln = 1e9; p.hp = p.maxHp; g.camX = x0; T.put(g.bot, x0 - dir * 1.5, z + .8);
    const key = dir > 0 ? 'KeyD' : 'KeyA'; g.input.down.add(key);
    let maxGap = 0, air = 0, n = 0, worst = 0;
    const t0 = g.time;
    await T.wait(8, () => (x1 - p.x) * dir <= 0, () => { n++; const f = g.floorAt(p.x, p.z); if (p.grounded) maxGap = Math.max(maxGap, Math.abs(p.y - f)); else air++; worst = Math.min(worst, p.y - f); });
    g.input.down.delete(key);
    await T.wait(1.2);
    const f = g.floorAt(p.x, p.z);
    return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), f: +f.toFixed(2), reached: (x1 - p.x) * dir <= .05, t: +(g.time - t0).toFixed(2), maxGap: +maxGap.toFixed(3), air: +(air / Math.max(1, n)).toFixed(2), worst: +worst.toFixed(3), camY: +(g.camY ?? 0).toFixed(2), bot: { x: +g.bot.x.toFixed(1), y: +g.bot.y.toFixed(2), f: +g.floorAt(g.bot.x, g.bot.z).toFixed(2) } };
  }, { x0, x1, z });
  console.log('\n[걸어서 오르내리기]');
  for (const [x0, x1, name] of [[37, 51, '정문 → 정비 터널 (내려감)'], [51, 37, '정비 터널 → 정문 (되돌아 올라감)'], [81, 94, '정비 터널 → 관람차 광장 (올라감)'], [118, 132, '관람차 광장 → 범퍼카장 (내려감)'], [146, 160, '범퍼카장 → 경품 노점 (올라감)']]) {
    const r = await walk(x0, x1);
    console.log('  ', name, JSON.stringify(r));
    check(r.reached, `${name}: 끝까지 걸어감 (${r.t}초)`);
    check(r.maxGap < .3 && r.worst > -.08, `${name}: 발이 바닥에 붙어 있음 (틈 ${r.maxGap}, 최저 ${r.worst})`);
    check(r.air < .15, `${name}: 거의 공중에 뜨지 않음 (${r.air})`);
    check(Math.abs(r.camY - r.f) < .6, `${name}: 카메라 높이가 따라감 (cam ${r.camY}, 바닥 ${r.f})`);
    check(Math.abs(r.bot.y - r.bot.f) < .15 && Math.abs(r.bot.x - r.x) < 6, `${name}: 동료가 따라와 그 층 바닥에 (${JSON.stringify(r.bot)})`);
  }

  // ③ 다른 층의 적이 경사로를 지나 주인공에게 옴
  const chase = (px, ex, type) => ev(async ({ px, ex, type }) => {
    const g = window.__game, T = window.__T, p = g.player;
    T.clear(); T.put(p, px, .4); p.invuln = 1e9; g.camX = (px + ex) / 2; Object.assign(g.bot, { hidden: true, x: px - 40, koT: 1e9 }); g.bot.setState('ko');   // 펄리수는 잠시 빠짐 (대신 싸우지 않게)
    const traps = g.traps; g.traps = traps.filter(t => !t.kind);   // 함정은 잠시 끔 (레일 낙하·압착에 적이 죽으면 '오는지'를 못 봄)
    const e = T.spawn(type, ex, .4); g.lab.attack = true; e.cool = 0;
    let worst = 0;
    let shot = false;   // 총 쏘는 로봇(해골)은 거리를 두고 쏨 → 같은 층에서 가까이 와 공격하면 '옴'
    const ok = await T.wait(14, () => (Math.abs(e.x - p.x) < 2.2 && Math.abs(e.y - p.y) < .5) || (shot && Math.abs(e.x - p.x) < 9), () => { if (e.state === 'attack' && Math.abs(e.y - p.y) < 1.5) shot = true; const f = g.floorAt(e.x, e.z); if (!e.def?.fly && e.grounded) worst = Math.min(worst, e.y - f); });
    const r = { ok, ex: +e.x.toFixed(1), ey: +e.y.toFixed(2), py: +p.y.toFixed(2), worst: +worst.toFixed(3), state: e.state };
    g.traps = traps; Object.assign(g.bot, { hidden: false, koT: 0 }); g.bot.hp = g.bot.maxHp; g.bot.setState('idle'); T.put(g.bot, p.x - 1.4, 1.2); g.lab.attack = false; return r;
  }, { px, ex, type });
  console.log('\n[다른 층의 적]');
  for (const [px, ex, type, name] of [[38, 54, 'rp_brawler', '지하 터널 뮤턴트 → 지상의 주인공'], [56, 36, 'rp_welder', '지상 용접공 → 지하의 주인공'], [94, 80, 'rb_skull', '지하 해골 로봇 → 지상'], [133, 120, 'rb_drill', '지상 드릴 로봇 → 지하 범퍼카장'], [160, 144, 'rp_brute', '지하 거구 → 지상 노점'], [140, 157, 'rb_drone', '지상 드론 → 지하 (날아서)']]) {
    const r = await chase(px, ex, type);
    console.log('  ', name, JSON.stringify(r));
    check(r.ok, `${name}: 주인공 앞까지 옴`);
    check(r.worst > -.2, `${name}: 바닥 아래로 빠지지 않음 (${r.worst})`);   // 오르막에서 몸 밀어내기(game.separate)가 물리 뒤에 x를 옮겨 한 프레임 동안 최대 ~0.14 m 낮을 수 있음 (다음 프레임에 바로잡힘)
  }

  // 탄 전갈로 경사로 오르내리기
  console.log('\n[탄 전갈]');
  const ride = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player;
    T.clear(); T.put(p, 36, .4); p.invuln = 1e9; g.camX = 36;
    const s = T.spawn('rb_scorpion', 37.5, .4); s.rpRiderInit = true; await T.wait(.1);
    for (const e of g.enemies) if (e.rpSaddle === s || e.rpMount === s) { e.dead = e.remove = true; }
    s.rpRider = null; s.rpEmpty = true; s.team = 'neutral';
    for (let k = 0; k < 4 && p.rpRide !== s; k++) { p.x = s.x - .8; p.z = s.z; p.y = s.y; if (p.state !== 'idle') p.setState('idle'); g.input.just.add('KeyL'); await T.wait(.4); }
    const mounted = p.rpRide === s; let worst = 0;
    g.input.down.add('KeyD');
    const down = await T.wait(8, () => s.x > 52, () => { worst = Math.min(worst, s.y - g.floorAt(s.x, s.z)); });
    g.input.down.delete('KeyD'); await T.wait(.4); const yDown = s.y;
    g.input.down.add('KeyA');
    const up = await T.wait(8, () => s.x < 39, () => { worst = Math.min(worst, s.y - g.floorAt(s.x, s.z)); });
    g.input.down.delete('KeyA'); await T.wait(.4);
    return { mounted, down, up, yDown: +yDown.toFixed(2), yUp: +s.y.toFixed(2), worst: +worst.toFixed(3), still: p.rpRide === s };
  });
  console.log('  ', JSON.stringify(ride));
  check(ride.mounted && ride.down && ride.up, '탄 전갈로 정비 터널에 내려갔다가 다시 올라옴');
  check(ride.yDown < -2.5 && Math.abs(ride.yUp) < .1 && ride.worst > -.1, `전갈 높이가 바닥을 따라감 (지하 ${ride.yDown} · 지상 ${ride.yUp})`);
  await ev(() => { const g = window.__game, p = g.player; if (p.rpRide) { g.input.just.add('KeyL'); } });
  await page.waitForTimeout(400);

  // ④ 지하에서 죽인 적의 조각·아이템이 지하 바닥에
  console.log('\n[지하 조각·아이템]');
  const gore = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player;
    T.clear(); if (p.rpRide) { p.rpRide = null; p.seated = null; } T.put(p, 136, .4); p.invuln = 1e9; g.camX = 136;
    const { applyHit } = await import('./js/combat.js');
    const es = ['rp_brawler', 'rp_skinny', 'rb_skull'].map((t, i) => T.spawn(t, 138 + i, -.6 + i));
    for (const e of es) applyHit(g, e, { attacker: p, dmg: 999, knock: 4, dir: 1, zone: 'mid', knockdown: true, launch: 4, sever: 3 });
    const { Item } = await import('./js/props.js'); g.items.push(new Item('scrap', null, 137, 1, { y: 0, vy: 2 }));
    await T.wait(3.5);
    const f = g.floorAt(138, 0);
    const items = g.items.filter(i => Math.abs(i.x - 138) < 6).map(i => +(i.y - g.floorAt(i.x, i.z)).toFixed(2));
    const gibs = (g.gibs.list ?? g.gibs.items ?? []).filter(q => q.pos && Math.abs(q.pos[0] - 138) < 8).map(q => +(q.pos[1] - g.floorAt(q.pos[0], q.pos[2])).toFixed(2));
    return { f, items, gibs, bodies: es.map(e => +(e.y - g.floorAt(e.x, e.z)).toFixed(2)) };
  });
  console.log('  ', JSON.stringify(gore));
  check(gore.items.length > 0 && gore.items.every(d => Math.abs(d) < .4), `아이템이 지하 바닥에 놓임 (${gore.items.join(',')})`);
  check(gore.bodies.every(d => d > -.1 && d < .6), `시체가 지하 바닥에 (${gore.bodies.join(',')})`);
  check(gore.gibs.every(d => d > -.3), `조각이 바닥 아래로 빠지지 않음 (${gore.gibs.length}개)`);
  const und = await ev(() => window.__T.under());
  check(und.n === 0, `바닥 아래 캐릭터 없음 (${JSON.stringify(und)})`);

  // 레일 낙하·범퍼카가 지하 바닥에서 주인공을 침
  console.log('\n[지하 함정]');
  const traps = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player; T.clear(); g.trapLog = {};
    T.put(p, 76, .4); p.invuln = 0; p.hp = 1e6; p.maxHp = 1e6; g.camX = 76;
    await T.wait(9, () => (g.trapLog.dropHitHero || 0) > 0, () => { if (p.state === 'idle') { p.x = 76; } });
    const drop = g.trapLog.dropHitHero || 0;
    T.put(p, 139, .4); g.camX = 139;
    await T.wait(10, () => (g.trapLog.bumperHitHero || 0) > 0, () => { if (p.state === 'idle') p.x = 139; });
    return { drop, bumper: g.trapLog.bumperHitHero || 0, log: g.trapLog };
  });
  console.log('  ', JSON.stringify(traps));
  check(traps.drop > 0, '지하 정비 터널: 레일 낙하가 주인공을 침');
  check(traps.bumper > 0, '지하 범퍼카장: 범퍼카가 주인공을 침');
  console.log('errors', errs.length ? errs : 'none');
  const errN = errs.length;
  await browser.close();

  // ⑤ 고품질 스크린샷 (전환 자리마다)
  const shots = [];
  if (SHOTS) {
    ({ browser, page, errs } = await open(true));
    const AT = [[36, '정문 광장 → 계단 경사로'], [46, '경사로 아래 · 정비 터널 입구'], [60, '지하 정비 터널 (컨베이어·프레스)'], [86, '화물 경사로 ↑'], [96, '지상 · 청룡열차 건널목'], [124, '관람차 광장 → 범퍼카장 ↓'], [139, '지하 범퍼카장 · 뼈 무더기'], [152, '범퍼카장 → 경품 노점 ↑']];
    for (const [x, label] of AT) {
      await page.evaluate(async ({ x }) => {
        const g = window.__game, T = window.__T, p = g.player; T.clear();
        T.put(p, x - 2, .6); p.invuln = 0; p.hp = p.maxHp; g.camX = x - 2;   // 무적이면 깜빡여서 안 찍힐 수 있음 (적 공격은 꺼져 있음) g.camY = g.floorAt(x - 2, .6); T.put(g.bot, x - 3.4, 1.4);
        for (const [t, dx, dz] of [['rp_brawler', 2.2, -1.2], ['rp_brute', 3.8, 1.4], ['rb_skull', 1.0, 2.8]]) { const e = T.spawn(t, x + dx, dz); e.cool = 99; e.think = 99; }
        await T.wait(.6);
        for (const e of g.enemies) { e.vx = e.vz = 0; }
      }, { x });
      const f = `${SP}/rplevels_${x}.jpg`; await page.screenshot({ path: f, quality: 85 }); shots.push([f, label]);
      console.log('shot', x, label);
    }
    console.log('hq errors', errs.length ? errs : 'none');
    if (errs.length) fails.push('고품질 화면 오류');
    await browser.close();
    // 한 장 모음 (python PIL)
    const sheet = process.env.SHEET || `${SP}/rp_levels_after.jpg`;
    const py = `import sys,json\nfrom PIL import Image, ImageDraw, ImageFont\nL=json.loads(sys.argv[1]);W,H=640,360;cols=2;rows=(len(L)+1)//2\nS=Image.new('RGB',(W*cols,(H+28)*rows),(20,18,16));d=ImageDraw.Draw(S)\nF=None\nfor fp in ['/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','/usr/share/fonts/opentype/unifont/unifont.otf']:\n  try: F=ImageFont.truetype(fp,18); break\n  except Exception: pass\nF=F or ImageFont.load_default()\nfor i,(f,t) in enumerate(L):\n  im=Image.open(f).resize((W,H));x=(i%cols)*W;y=(i//cols)*(H+28);S.paste(im,(x,y+28));d.text((x+8,y+4),f'{i+1}. {t}',fill=(230,220,200),font=F)\nS.save(sys.argv[2],quality=85)\n`;
    fs.writeFileSync(path.join(SP, 'rplevels_sheet.py'), py);
    require('child_process').execFileSync('python3', ['-I', path.join(SP, 'rplevels_sheet.py'), JSON.stringify(shots), sheet]);
    console.log('sheet', sheet);
  }
  console.log(fails.length ? `\nFAIL ${fails.length}: ${fails.join(' / ')}` : '\n모두 통과');
  process.exit(fails.length || errN ? 1 : 0);
})();
