// [dashhit] 대형 적 돌진 공격 명중률 (2026-12-03 기획 "대형 적들이 대쉬 공격을 할때 맞을만한 위치에 있는데도 공격이 안먹히고 그냥 뚫고 지나가는 경향이 있다")
//  무기방에서 메인 루프를 멈추고 g.update(dt)를 직접 돌려(1/60 · 1/30 · 1/20초 프레임) 돌진하는 적마다
//  주인공을 길 위 여러 거리·깊이 차(dz)·상태(가만히 / 주먹질 / 달아남)에 세워 놓고 돌진을 시킨 뒤 맞았는지 셈.
//   - '길 위'(dz가 두 몸 반폭 합의 0.8배 안쪽): 가만히 서 있으면, 덩치 큰 적(DASH_HIT.armorScale 이상)은 주먹질 중이어도 거의 다 맞아야 함 (목표 ≥ 97%)
//     돌진이 시작된 뒤 등 돌려 달아나는 경우·작은 인간돼지에게 주먹질하는 경우는 참고 수치
//   - '길 밖'(dz가 몸 폭보다 확실히 큼) · 대쉬 무적 중: 맞으면 안 됨 (불공정 금지)
//  인자: 'only=charger,boss' (종류) · 'verbose' (빗나간 경우 하나하나) · GAME_ROOT=<다른 static/game> (예전 코드와 비교)
//  무기방 시험: 숫자 4 = 적 공격 켜기, B 키 = 무작위 적, V 키 = 공장 적(인간돼지 박치기), E 키 = 나이트클럽 적(애완돼지 돌진) — 보스는 챕터 선택
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const ONLY = (process.argv.find(a => a.startsWith('only=')) ?? '').slice(5);
const VERBOSE = process.argv.includes('verbose');
// 돌진하는 적과 공격 (mount = 오토바이 돌진)
const FOES = [
  { type: 'charger', atk: 'eCharge', dists: [2.6, 4.2, 6.5] },
  { type: 'boss',    atk: 'eCharge', dists: [3.2, 5, 7] },
  { type: 'cyborg',  atk: 'eCharge', dists: [3.2, 5, 7] },
  { type: 'cyborg',  atk: 'eSawRush', dists: [1.8, 2.6, 3.4] },
  { type: 'cyborg',  atk: 'bike', dists: [3.2, 5, 7] },
  { type: 'biker',   atk: 'bike', dists: [3, 5, 7] },
  { type: 'butcher', atk: 'btLunge', dists: [2.8, 4, 5.2] },
  { type: 'shield',  atk: 'eBash', dists: [1.2, 1.8, 2.4] },
  { type: 'humanpig', atk: 'eLunge', dists: [2.8, 3.6, 4.4] },
  { type: 'nc_pig',  atk: 'ncRam', dists: [3.4, 5, 7] },
  { type: 'nc_champ', atk: 'ncRam', dists: [3.4, 5, 7] },
].filter(f => !ONLY || ONLY.split(',').includes(f.type));
const DTS = [1 / 60, 1 / 30, 1 / 20];
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(900000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };

  // 한 경우: 주인공을 세우고 돌진을 시켜 맞았는지
  await ev(() => {
    const g = window.__game, p = g.player;
    g.running = false;                     // 메인 루프 멈춤 — 아래에서 직접 진행
    let hurtBy = 0;
    let hp = p.hp;
    Object.defineProperty(p, 'hp', { get: () => hp, set: v => { if (v < hp - 1e-6) hurtBy++; hp = v; }, configurable: true });
    const step = dt => { g.running = true; g.update(dt); g.running = false; };
    window.__case = (c) => {
      for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); }
      g.actors = g.actors.filter(a => a.team === 'hero'); g.enemies = []; g.projectiles = [];
      g.lab.attack = true; g.lab.count = 0; g.hitstopT = 0; g.hsEaseT = 0; g.slowT = 0;
      g.bot.x = -80; g.bot.z = 0;
      p.interrupt(); p.setState('idle'); p.invuln = 0; p.hitstun = 0; p.vx = p.vy = p.vz = 0; p.weapon = null; p.latchers = [];
      p.x = 20; p.z = .6; p.y = g.floorAt(p.x, p.z); p.groundY = p.y; p.grounded = true; p.facing = c.side; g.camX = p.x + c.side * 1.5;
      for (let i = 0; i < 3; i++) step(1 / 60);
      p.x = 20; p.z = .6; p.vx = p.vz = 0;
      const e = g.spawnEnemy(c.type, c.side);
      e.mounted = c.atk === 'bike'; if (!e.mounted) { e.revving = false; e.bikePhase = null; }
      if (c.type === 'cyborg' && c.atk === 'eSawRush') e.weapon = { type: 'chainsaw', dur: 999 };
      e.x = p.x + c.side * c.dist; e.z = p.z + c.dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = -c.side; e.entered = true; e.target = p; e.cool = 0; e.think = 9;
      if (c.type === 'nc_pig' || c.type === 'nc_champ') { e.mad = true; e.chargeCd = 0; }
      if (c.type === 'butcher') e.btTurnT = 0;
      e.hp = e.maxHp = 1e6;
      if (c.atk === 'bike') { e.bikePhase = 'rev'; e.bikeT = 0; e.chargeHit = new Set(); e.cool = 0; }
      else e.doAttack(c.atk);
      const inp = g.input;
      const keys = ['KeyA', 'KeyD', 'KeyW', 'KeyS']; for (const k of keys) inp.down.delete(k);
      hurtBy = 0;
      let t = 0, minDx = 99, started = false, dashed = false, passed = false, active = false;
      while (t < 4) {
        // 주인공 상태 흉내 (적이 다가오는 동안)
        for (const k of keys) inp.down.delete(k);
        const d = Math.abs(e.x - p.x);
        if (c.st === 'punch' && ['idle', 'walk', 'attack'].includes(p.state) && Math.random() < .5) inp.just.add('KeyJ');
        if (c.st === 'flee' && ['idle', 'walk'].includes(p.state) && (e.attackPhase?.() === 'active' || e.bikePhase === 'charge')) inp.down.add(c.side > 0 ? 'KeyA' : 'KeyD');   // 돌진이 시작되면 등 돌려 달아남 (멀면 따라잡히지 않는 게 맞음 — 참고 수치)
        if (c.st === 'dodge' && !dashed && e.state === 'attack' && e.attackPhase?.() !== 'startup' && d < 1.2 + 1.2 * e.scale) { dashed = true; p.startDash(c.side); }   // 바로 앞에서 적 쪽으로 대쉬 (무적 시간에 몸을 뚫고 지나감) — 참고 수치
        step(c.dt); t += c.dt;
        inp.just.clear();
        const run = e.state === 'attack' || e.bikePhase === 'charge' || e.bikePhase === 'rev';
        if (run) started = true;
        if (e.attackPhase?.() === 'active' || e.bikePhase === 'charge') active = true;
        if (Math.abs(e.z - p.z) < .7) minDx = Math.min(minDx, Math.abs(e.x - p.x));
        if ((e.x - p.x) * c.side < -.2) passed = true;
        if (hurtBy) break;
        if (started && (c.atk === 'bike' ? e.bikePhase === 'turn' || e.bikePhase === 'line' && t > 1.5 : !e.attack)) break;
      }
      for (const k of keys) inp.down.delete(k);
      const out = { hit: hurtBy > 0, passed, countered: !active && !hurtBy, minDx: +minDx.toFixed(2), st: p.state, dz: +(e.z - p.z).toFixed(2), scale: e.scale, r: +e.radius.toFixed(2) };
      e.dead = true; e.remove = true; g.releaseToken(e);
      return out;
    };
  });

  const T0 = Date.now();
  const pc = a => a[1] ? Math.round(a[0] / a[1] * 1000) / 10 : 0;
  for (const f of FOES) {
    const rows = { inPath: [0, 0], edge: [0, 0], out: [0, 0], dodge: [0, 0], byDt: {}, bySt: {}, miss: [] };
    const { scale, armorScale } = await ev(async (type) => { const C = await import('./js/config.js'); return { scale: C.ENEMIES[type].scale, armorScale: C.DASH_HIT?.armorScale ?? 1.05 }; }, f.type);
    const punchCounts = scale >= armorScale;   // 작은 몸(인간돼지)은 주먹으로 쳐서 떨어뜨리는 게 맞음 — 주먹질 경우는 참고만
    const half = .32 + .32 * scale;   // 두 몸 반폭 합 (주인공 0.32 + 적 0.32×scale)
    // dz = 반폭 합 비율: 0 · .45 · .8 = 길 위(맞아야 함) / 'edge' 1.0배 = 스치는 경계(참고) / 'out' 2.2배 = 확실히 길 밖(맞으면 안 됨)
    const cases = []; let i = 0;
    for (const dt of DTS) for (const dist of f.dists) for (const k of [0, .45, .8, 'edge', 'out']) for (const st of ['idle', 'punch', 'flee']) {
      const side = i++ % 2 ? -1 : 1, kk = k === 'edge' ? 1 : k === 'out' ? 2.2 : k;
      cases.push({ type: f.type, atk: f.atk, dist, dt, st, side, k, dz: +(kk * half * (i % 4 < 2 ? 1 : -1)).toFixed(3) });
    }
    const res = await ev(cs => cs.map(c => window.__case(c)), cases);
    cases.forEach((c, j) => {
      const r = res[j], bucket = c.k === 'out' ? 'out' : c.k === 'edge' ? 'edge' : 'inPath';
      if (r.countered) { rows.countered = (rows.countered || 0) + 1; return; }   // 예고(startup) 중에 주인공이 먼저 때려 돌진이 시작도 못 함 = 응징 성공 (맞고 안 맞고와 별개)
      rows[bucket][1]++; if (r.hit) rows[bucket][0]++;
      if (bucket === 'inPath') {
        if (c.st !== 'flee' && (c.st !== 'punch' || punchCounts)) { const Q = rows.strict ??= [0, 0]; Q[1]++; if (r.hit) Q[0]++; }
        const D = rows.byDt['1/' + Math.round(1 / c.dt)] ??= [0, 0]; D[1]++; if (r.hit) D[0]++;
        const S = rows.bySt[c.st] ??= [0, 0]; S[1]++; if (r.hit) S[0]++;
        if (!r.hit && c.st !== 'flee' && (c.st !== 'punch' || punchCounts)) rows.miss.push(`dt=1/${Math.round(1 / c.dt)} d=${c.dist} dz=${c.dz} ${c.st} side=${c.side} → minDx ${r.minDx} passed=${r.passed} st=${r.st}`);
      }
    });
    // 참고: 바로 앞에서 적 쪽으로 대쉬(무적 시간에 몸을 뚫고 지나감)
    const dcs = []; for (const dt of [1 / 60, 1 / 30]) for (const dist of f.dists.slice(0, 2)) dcs.push({ type: f.type, atk: f.atk, dist, dt, st: 'dodge', side: 1, dz: 0 });
    for (const r of await ev(cs => cs.map(c => window.__case(c)), dcs)) { rows.dodge[1]++; if (r.hit) rows.dodge[0]++; }
    const fmt = o => Object.entries(o).map(([k, v]) => `${k} ${pc(v)}%`).join(' · ');
    console.log(`  ${(f.type + '/' + f.atk).padEnd(18)} ×${scale}  길 위 ${rows.inPath[0]}/${rows.inPath[1]} (${pc(rows.inPath)}%, 판정 대상 ${pc(rows.strict)}%)  [${fmt(rows.byDt)}]  [${fmt(rows.bySt)}]  예고 중 끊음 ${rows.countered || 0}  경계 ${pc(rows.edge)}%  길 밖 ${rows.out[0]}/${rows.out[1]}  대쉬로 뚫기 ${rows.dodge[0]}/${rows.dodge[1]}`);
    if (VERBOSE) for (const m of rows.miss.slice(0, 20)) console.log('      miss', m);
    f.rows = rows;
  }
  console.log(`  (${((Date.now() - T0) / 1000).toFixed(0)}초)`);
  console.log('\n[결과]');
  for (const f of FOES) {
    const r = f.rows;
    check(pc(r.strict) >= 97, `${f.type}/${f.atk}: 길 위에 서 있으면(덩치는 주먹질 중에도) 맞음 ${pc(r.strict)}% (목표 ≥ 97%)`);
    if (f.atk === 'ncRam') continue;   // 황소 돌진은 예고 동안 라인을 맞추고 처음 0.2초 휘어 들어오는 게 설계 (NIGHTCLUB_FOES.bull.home) — 길 밖 검사 제외
    check(r.out[0] === 0, `${f.type}/${f.atk}: 확실히 길 밖(반폭 합 2.2배)이면 안 맞음 (${r.out[0]}/${r.out[1]})`);
  }
  check(errs.length === 0, `페이지 오류 없음 ${errs.slice(0, 3).join(' | ')}`);
  await browser.close();
  console.log(fails.length ? `\n실패 ${fails.length}개` : '\n모두 통과');
  process.exit(fails.length ? 1 : 0);
})();
