// 육포 공장 바닥 장식 확인 (factory_floor.js): 미리 칠한 핏자국·피 웅덩이·뼈·살점·사슬·족쇄·꼬챙이 머리
// 고정 배치(무기방 F) + 무작위 배치(G, 시드) 각각: 장식이 구덩이·컨베이어·경사로·무너지는 판(판 장식 제외) 위에 없는지, 핏자국이 1층·경사로·2층·시체 구덩이에 칠해지는지
// 가벼운 화면 스크린샷(out/floor_lq_*.png) + 프레임 시간(장식 켬/끔) / 고품질 스크린샷(out/floor_hq_*.png, 느림). 사용: node factory_floor.js [lq|hqonly] [seed=N]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const ONLY = process.argv.includes('lq') ? 'lq' : process.argv.includes('hqonly') ? 'hq' : null;
const SEED = +((process.argv.find(a => a.startsWith('seed=')) ?? 'seed=12').slice(5));
const fails = [];
async function run(hq) {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(300000);
  const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (hq) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2000);
  await page.addStyleTag({ content: '#banner { display: none !important; }' });
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  for (let i = 0; ; i++) {
    if (i > 12) throw new Error('floor test room did not open ' + errs.join(' | '));
    await page.keyboard.press('KeyF');
    if (await page.waitForFunction(() => window.__game?.stage?.floorDecor, null, { timeout: 30000 }).then(() => true, () => false)) break;
  }
  await page.waitForTimeout(500);
  await page.keyboard.press('Backquote'); await page.waitForTimeout(300);
  const ev = (f, a) => page.evaluate(f, a);
  const tag = hq ? 'hq' : 'lq';
  // 카메라 고정 (프레임을 몇 장만 그려 찍음) + 그린 프레임 수
  await ev(() => { const g = window.__game, up = g.render; g.render = function () { if (this.__cam) { this.camX = this.__cam[0]; this.camY = this.__cam[1]; } return up.call(this); }; });
  await ev(() => { const r = window.__game.r, e = r.end; window.__ends = 0; r.end = function () { const o = e.call(this); window.__ends++; return o; }; });
  const frames = k => ev(async k => { const n0 = window.__ends; while (window.__ends - n0 < k) await new Promise(r => setTimeout(r, 50)); }, k);
  // 장식·핏자국 검사
  const check = async name => {
    const info = await ev(() => {
      const g = window.__game, st = g.stage, f = st.factory, fd = st.floorDecor, fin = f.finale, bad = [];
      const s1 = fin ? fin.a + fin.slab : Infinity;
      for (const [x, z, y] of fd.items) {
        if (f.pits.some(p => x > p.a - .2 && x < p.b + .2)) bad.push(`구덩이 위 장식 ${x},${z}`);
        if (f.belts.some(b => x > b.a - .1 && x < b.b + .1 && z > b.z0 - .1 && z < b.z1 + 1.1)) bad.push(`컨베이어 위 장식 ${x},${z}`);
        if (f.ramps.some(q => x > q.a && x < q.b)) bad.push(`경사로 위 장식 ${x},${z}`);
        if (fin && x > fin.a && x < s1 && Math.abs(y - fin.yUp) > .01) bad.push(`무너지는 판 자리 장식(판 밖) ${x},${z}`);
      }
      for (const h of fd.heads) if (f.pits.some(p => h.x > p.a - .3 && h.x < p.b + .3) || f.belts.some(b => h.x > b.a && h.x < b.b && h.z > b.z0 - .2 && h.z < b.z1 + 1.2)) bad.push(`머리 꼬챙이가 구덩이·컨베이어 위 ${h.x.toFixed(1)}`);
      // 핏자국 칸이 층마다 있는지 (1층·경사로·2층·구덩이 바닥)
      const fy = { f1: 0, ramp: 0, f2: 0, pit: 0 };
      // fd.paint에 쓰인 칸 수는 내부 — 대신 지금 맵에서 층별 칸 수를 셈 (1층·2층·경사로는 한 맵에 들어감)
      const S = g.stains, d = S.data; let n0 = 0, n3 = 0, nr = 0;
      const ramp = f.ramps[0];
      for (let iz = 0; iz < S.D; iz++) for (let iy = 0; iy < S.H; iy++) for (let ix = 0; ix < S.W; ix += 1) {
        const v = d[ix + S.W * (iy + S.H * iz)]; if (!v) continue;
        const x = S.o[0] + (ix + .5) / S.res, y = S.o[1] + (iy + .5) / S.res;
        if (ramp && x > ramp.a + .5 && x < ramp.b - .5) nr++; else if (Math.abs(y) < .3) n0++; else if (Math.abs(y - 3) < .3) n3++;
      }
      Object.assign(fy, { f1: n0, ramp: nr, f2: n3 });
      return { seq: f.seq.join(','), L: f.L, counts: fd.counts, faces: fd.faces, chunks: fd.chunks.length, fineTris: Math.round(fd.chunks.filter(c => c.fine).reduce((s, c) => s + c.mesh.count / 3, 0)), tris: Math.round(fd.chunks.reduce((s, c) => s + c.mesh.count / 3, 0)), puddles: fd.puddles.length, pudCells: fd.pudCells, stainCells: fd.stainCells, stainH: S.H, oy: S.o[1], fy, bad: bad.slice(0, 10), nbad: bad.length, finale: fin && [fin.a, s1, fin.b, fin.floorY, fin.yUp], ramps: f.ramps.map(q => [q.a, q.b, q.from, q.to]) };
    });
    console.log(name, tag, JSON.stringify(info));
    if (info.nbad) fails.push(`${name}: ${info.nbad} bad placements: ${info.bad.join(' | ')}`);
    if (!(info.fy.f1 > 1000)) fails.push(`${name}: 1층 핏자국이 거의 없음`);
    if (info.ramps.length && !(info.fy.ramp > 100)) fails.push(`${name}: 경사로 핏자국이 거의 없음`);
    if (info.ramps.length && !(info.fy.f2 > 1000)) fails.push(`${name}: 2층 핏자국이 거의 없음`);
    if (!(info.counts.heads >= 6)) fails.push(`${name}: 꼬챙이 머리가 적음 (${info.counts.heads})`);
    return info;
  };
  const at = async (x, camY, py, k = 3) => { await ev(([x, camY, py]) => { const g = window.__game, p = g.player; p.x = x; p.z = .5; p.y = py ?? g.floorAt(x, .5); p.groundY = p.y; p.vx = p.vz = p.vy = 0; p.hp = p.maxHp; g.__cam = [x, camY ?? g.stage.floorBase(x)]; }, [x, camY, py]); await frames(k); };
  const shot = async name => { const f = `${SP}/floor_${tag}_${name}.png`; await page.screenshot({ path: f }); console.log('shot', f); };
  const frameMs = async () => ev(async () => { const t0 = performance.now(); let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 > 3000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }); return +((performance.now() - t0) / n).toFixed(1); });
  // 시체 구덩이: 착지 상태로 만들고 주인공을 바닥에 (핏자국 맵이 구덩이 높이로 옮겨지며 다시 칠해지는지)
  const pitShot = async (info, name) => {
    const f = info.finale; if (!f) return;
    await ev(() => { const g = window.__game, st = g.stage, fin = st.factory.finale; fin.st.y = fin.floorY; st.landFinale(); });
    await at(f[1] + 6, f[3], f[3], 4);
    const pc = await ev(() => { const S = window.__game.stains; let n = 0; for (let i = 0; i < S.data.length; i++) if (S.data[i]) n++; return { oy: S.o[1], cells: n }; });
    console.log(name, 'pit stains', JSON.stringify(pc));
    if (!(pc.oy < -36 && pc.cells > 1000)) fails.push(`${name}: 시체 구덩이 핏자국이 안 칠해짐 ${JSON.stringify(pc)}`);
    await shot(name + '_pit');
  };
  await ev(() => { const g = window.__game; g.lab.count = 0; for (const e of g.enemies) { e.dead = true; e.remove = true; } });
  const info = await check('fixed');
  if (!hq && process.argv.includes('perf')) {   // 프레임 시간만: 장식 켬/끔을 번갈아 여러 번 재고 중앙값 (기계가 바쁘면 흔들림)
    const med = a => a.sort((p, q) => p - q)[a.length >> 1];
    for (const [x, name] of [[20, '1F'], [60, '2F'], [info.finale[1] + 6, 'pit']]) {
      if (name === 'pit') await ev(() => { const st = window.__game.stage, fin = st.factory.finale; fin.st.y = fin.floorY; st.landFinale(); });
      await at(x, name === 'pit' ? info.finale[3] : undefined, name === 'pit' ? info.finale[3] : undefined);
      const on = [], off = [];
      for (let i = 0; i < 4; i++) {
        await ev(() => { window.__game.stage.floorDecorOff = false; }); await frames(2); on.push(await frameMs());
        await ev(() => { window.__game.stage.floorDecorOff = true; }); await frames(2); off.push(await frameMs());
      }
      await ev(() => { window.__game.stage.floorDecorOff = false; });
      console.log(`LQ frame ms ${name}: with ${med(on)} (${on.join(',')}) without ${med(off)} (${off.join(',')})`);
    }
  } else if (!hq) {
    await at(20, 0); const w1 = await frameMs();
    await ev(() => { window.__game.stage.floorDecorOff = true; }); await frames(2); const wo1 = await frameMs();
    await ev(() => { window.__game.stage.floorDecorOff = false; });
    console.log('LQ frame ms 1F: with floor decor', w1, 'without', wo1);
    await at(60, 3); const w2 = await frameMs();
    await ev(() => { window.__game.stage.floorDecorOff = true; }); await frames(2); const wo2 = await frameMs();
    await ev(() => { window.__game.stage.floorDecorOff = false; });
    console.log('LQ frame ms 2F: with floor decor', w2, 'without', wo2);
    for (const [x, n] of [[8, '1f_a'], [20, '1f_b'], [36, 'ramp'], [47, '2f_gallery'], [60, '2f_b'], [86, '2f_slab']]) { await at(x); await shot(n); }
    await pitShot(info, 'fixed');
    // 무작위 배치
    await ev(s => window.__game.labTrial(s), SEED); await page.waitForTimeout(800);
    await ev(() => { const g = window.__game; g.lab.attack = false; for (const e of g.enemies) { e.dead = true; e.remove = true; } g.updateZones = () => {}; g.lock = null; });   // 구역 고정이 남아 있으면 순간이동한 주인공이 그 화면 안으로 되돌려짐 (clampHeroes)
    const ri = await check('seed' + SEED);
    const rp = ri.ramps[0];
    for (const [x, n] of [[10, '1f'], ...(rp ? [[(rp[0] + rp[1]) / 2, 'ramp'], [rp[1] + 6, 'after_ramp']] : []), [ri.finale[0] - 8, 'before_finale']]) { await at(x); await shot(`seed${SEED}_${n}`); }
    await pitShot(ri, 'seed' + SEED);
  } else {
    for (const [x, n] of [[20, '1f'], [36, 'ramp'], [60, '2f']]) { await at(x); await shot(n); }
    await pitShot(info, 'fixed');
  }
  console.log('errors', errs.length ? errs : 'none');
  if (errs.length) fails.push(...errs.map(e => tag + ' error: ' + e));
  await browser.close();
}
(async () => {
  if (ONLY !== 'hq') await run(false);
  if (ONLY !== 'lq') await run(true);
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
})();
