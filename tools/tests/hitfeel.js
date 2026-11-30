// 타격감 예전/새 방식 비교 (무기방): 잽 1타 / 콤보 마무리(발차기) / 처치(마무리로 처치) 의
// 히트스톱 시간·맞은 적 떨림 폭·카메라 변위를 게임 내부값(window.__game)으로 재서 표로 출력하고, 새 방식이 대비가 커졌는지 확인.
// HQ=1 이면 새 방식 마무리 타격 순간(떨림 중) 고품질 스크린샷 out/hitfeel_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  const HQ = !!process.env.HQ;
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a), fails = [];
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const startMode = await ev(() => window.__game.hitfeel);
  console.log('무기방 시작 타격감:', startMode ? '새 방식' : '예전', '| 패널:', await ev(() => document.querySelector('[data-lab="hitfeel"]')?.textContent));
  if (startMode !== 1) fails.push('무기방이 새 방식으로 시작하지 않음');
  await ev(() => { const g = window.__game; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; } if (g.bot) { g.bot.koT = 9999; g.bot.setState('ko'); }
    for (const s of g.lab.slots) if (s.item) s.item.remove = true; g.items.length = 0;
    // 측정 장치: 타격마다 기록(정지 시간·떨림 폭·밀림), 매 프레임 실제로 그려진 떨림·카메라 변위의 최댓값
    window.__rec = []; const hf = g.hitFeel.bind(g), ks = g.killStop.bind(g);
    g.hitFeel = (v, h) => { hf(v, h); if (v.team !== 'enemy') return; window.__rec.push({ name: h.attacker?.attack?.def?.anim, fin: !!h.finisher, kill: false, stop: Math.max(0, g.hitstopT), v, shakeMax: 0, camMax: 0, rnd: 0, frames: 0 }); };
    g.killStop = h => { ks(h); const r = window.__rec[window.__rec.length - 1]; if (r) { r.kill = true; r.stop = Math.max(0, g.hitstopT); } };
    const loop = () => { const r = window.__rec[window.__rec.length - 1];
      if (r && (g.hitstopT > 0 || r.frames < 3)) {   // 정지 동안 (+ 풀린 뒤 몇 프레임)
        r.frames++;
        r.shakeMax = Math.max(r.shakeMax, Math.abs(r.v.hitShakeOffset?.() || 0));
        r.camMax = Math.max(r.camMax, Math.hypot(g.camK[0], g.camK[1]) + g.shakeMag * .5);   // 무작위 흔들림은 최대 ±shakeMag/2
        r.rnd = Math.max(r.rnd, g.shakeMag * .5);
      }
      requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  const waitGame = async sec => { const t0 = await ev(() => window.__game.time); for (let i = 0; i < 200; i++) { await page.waitForTimeout(40); if (await ev(() => window.__game.time) - t0 >= sec) return; } };
  const setup = hp => ev(hp => { const g = window.__game, p = g.player;
    p.weapon = null; p.carry = null; p.setState('idle'); p.attack = null; p.facing = 1; p.comboIdx = 0; p.comboWindow = 0; p.x = 14; p.z = 0.5;
    for (const e of g.enemies) { e.remove = true; e.dead = true; }
    const e = g.spawnEnemy('grunt', 1); e.weapon = null; e.x = p.x + 1.0; e.z = p.z; e.cool = 999; e.hp = e.maxHp = hp; window.__e = e; window.__rec.length = 0; }, hp);
  const press = () => ev(() => { const g = window.__game, e = window.__e, p = g.player; if (!e.dead && e.state !== 'down') { e.x = p.x + 1.0; e.z = p.z; } g.input.just.add('KeyJ'); });
  const shot = async name => { if (HQ) await page.screenshot({ path: `${SP}/${name}.png` }); };

  const results = {};
  for (const mode of [0, 1]) {
    await ev(m => { const g = window.__game; g.hitfeel = m; g.hitstopMode = 1; }, mode);
    // 1) 잽 1타
    await setup(999); await press(); await waitGame(0.6);
    const jab = await ev(() => window.__rec.filter(r => r.name === 'punchF')[0]);
    // 2) 잽-잽-발차기(마무리) 콤보: 1·2타와 마무리
    await setup(999);
    let shotTaken = false;
    for (let i = 0; i < 3; i++) {
      await press();
      for (let k = 0; k < 40; k++) {   // 이 타격이 맞을 때까지 (게임 시간 기준)
        await page.waitForTimeout(30);
        const n = await ev(() => window.__rec.length);
        if (n > i) break;
      }
      if (i === 2 && mode === 1 && !shotTaken) { shotTaken = true; await shot('hitfeel_finisher_a'); await page.waitForTimeout(40); await shot('hitfeel_finisher_b'); }
      await waitGame(0.12);
    }
    await waitGame(0.6);
    const combo = await ev(() => window.__rec.map(r => ({ name: r.name, fin: r.fin, stop: r.stop, shakeMax: r.shakeMax, camMax: r.camMax, rnd: r.rnd })));
    // 3) 처치: 잽-잽 뒤 마무리 발차기로 처치 (강한 일격 처치 → killStop)
    await setup(999);
    for (let i = 0; i < 3; i++) {
      if (i === 2) await ev(() => { window.__e.hp = 1; });
      await press();
      for (let k = 0; k < 40; k++) { await page.waitForTimeout(30); if (await ev(() => window.__rec.length) > i) break; }
      if (i === 2 && mode === 1) await shot('hitfeel_kill');
      await waitGame(0.12);
    }
    await waitGame(0.6);
    const kill = await ev(() => window.__rec.filter(r => r.kill).map(r => ({ name: r.name, stop: r.stop, shakeMax: r.shakeMax, camMax: r.camMax, rnd: r.rnd }))[0]);
    const pick = r => r && { stop: +r.stop.toFixed(3), shake: +(r.shakeMax || 0).toFixed(3), cam: +(r.camMax || 0).toFixed(3) };
    results[mode] = { jab: pick(jab), hit2: pick(combo[1]), finisher: pick(combo.find(r => r.fin)), kill: pick(kill) };
  }
  // 표
  const row = (k, lbl) => `${lbl.padEnd(10)} | ${['stop', 'shake', 'cam'].map(f => String(results[0][k]?.[f] ?? '-').padStart(6)).join(' ')} | ${['stop', 'shake', 'cam'].map(f => String(results[1][k]?.[f] ?? '-').padStart(6)).join(' ')}`;
  console.log('\n           |   예전: 정지  떨림  카메라 |  새 방식: 정지  떨림  카메라   (초 / m / m)');
  for (const [k, l] of [['jab', '잽 1타'], ['hit2', '콤보 2타'], ['finisher', '마무리'], ['kill', '처치']]) console.log(row(k, l));
  const O = results[0], N = results[1];
  for (const m of [O, N]) for (const k of ['jab', 'finisher', 'kill']) if (!m[k]) fails.push(`측정 실패: ${k}`);
  if (!fails.length) {
    const rO = O.finisher.stop / O.jab.stop, rN = N.finisher.stop / N.jab.stop, kO = O.kill.stop / O.jab.stop, kN = N.kill.stop / N.jab.stop;
    console.log(`\n정지 대비  마무리/잽: 예전 ${rO.toFixed(2)} → 새 ${rN.toFixed(2)} | 처치/잽: 예전 ${kO.toFixed(2)} → 새 ${kN.toFixed(2)}`);
    console.log(`카메라 대비 마무리/잽: 예전 ${(O.finisher.cam / O.jab.cam).toFixed(2)} → 새 ${(N.finisher.cam / N.jab.cam).toFixed(2)}`);
    if (!(rN > rO * 1.3)) fails.push('마무리/잽 정지 대비가 충분히 커지지 않음');
    if (!(kN > kO * 1.3)) fails.push('처치/잽 정지 대비가 충분히 커지지 않음');
    if (!(N.jab.stop < O.jab.stop)) fails.push('새 방식 잽 정지가 짧아지지 않음');
    if (!(N.jab.shake > 0 && N.finisher.shake > N.jab.shake)) fails.push('맞은 적 떨림이 없거나 세기 차이가 없음');
    if (O.jab.shake !== 0) fails.push('예전 방식에서 떨림이 생김');
    if (!(N.jab.cam > 0.01)) fails.push('새 방식 잽 카메라 밀림이 너무 작음');
  }
  // 떨림이 끝나면 오프셋 0, 물리 위치는 그대로
  const after = await ev(() => { const g = window.__game; return { off: g.actors.map(a => a.hitShakeOffset()).reduce((s, v) => s + Math.abs(v), 0), applied: g.actors.some(a => a.hfApplied), cam: Math.hypot(g.camK[0], g.camK[1]) }; });
  console.log('정지 끝난 뒤:', JSON.stringify(after));
  if (after.off > 1e-6 || after.applied || after.cam > 0.005) fails.push('정지가 끝난 뒤에도 떨림/밀림이 남음');
  // 토글: ] 키로 예전 ↔ 새 방식, 저장(pq_hitfeel2), 나가면 저장값으로
  await ev(() => { window.__game.hitfeel = 1; });
  await page.keyboard.press('BracketRight'); await page.waitForTimeout(200);
  const tg = await ev(() => ({ mode: window.__game.hitfeel, saved: localStorage.getItem('pq_hitfeel2'), label: document.querySelector('[data-lab="hitfeel"]')?.textContent }));
  console.log('] 키 →', JSON.stringify(tg));
  if (tg.mode !== 0 || tg.saved !== '0') fails.push('] 토글/저장 실패');
  // '-' 히트스톱 끔과 함께: 새 방식에서 정지 없이 떨림·밀림만
  await ev(() => { const g = window.__game; g.hitfeel = 1; g.hitstopMode = 0; });
  await setup(999); await press(); await waitGame(0.5);
  const off = await ev(() => { const r = window.__rec[0]; return r && { stop: r.stop, shake: r.shakeMax, cam: r.camMax }; });
  console.log('히트스톱 끔 + 새 방식 잽:', JSON.stringify(off));
  if (!off || off.stop !== 0 || !(off.shake > 0)) fails.push('히트스톱 끔에서 새 방식 동작 이상');
  await ev(() => { window.__game.hitstopMode = 1; localStorage.removeItem('pq_hitstop'); });
  await ev(() => document.querySelector('[data-lab="exit"]').click()); await page.waitForTimeout(500);
  const exitMode = await ev(() => window.__game.hitfeel);
  console.log('무기방 나간 뒤(저장값 0):', exitMode);
  if (exitMode !== 0) fails.push('나간 뒤 저장값으로 돌아가지 않음');
  await ev(() => localStorage.removeItem('pq_hitfeel2'));
  const def = await ev(() => window.__game.savedHitfeel());   // 저장값이 없으면 본 게임 기본 = 새 방식 (2026-11-30 승인)
  console.log('저장값 없을 때 본 게임 기본:', def);
  if (def !== 1) fails.push('본 게임 기본값이 새 방식이 아님');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'PASS');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
