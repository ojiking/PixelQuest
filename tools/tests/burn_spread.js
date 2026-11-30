// 불 번짐 시험 (무기방 \ 키와 같은 상황): 깡패 5 + 덩치 1을 뭉쳐 세우고 한 명에 불 →
// 패닉(뛰어다님)·번짐(화끈하게)·피해 상한(멀쩡한 적은 불만으로 안 죽음)·주인공/펄리수 면역·덩치는 패닉 없음·연쇄 화형 보너스를 확인.
// HQ=1 이면 패닉 중 고품질 스크린샷 out/burn_*.png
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
  const waitGame = async sec => { const t0 = await ev(() => window.__game.time); for (let i = 0; i < 400; i++) { await page.waitForTimeout(40); if (await ev(() => window.__game.time) - t0 >= sec) return; } };
  await ev(() => { const g = window.__game; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; }
    const p = g.player; p.x = 14; p.z = 0.5; p.facing = 1; window.__scrap0 = g.run.scrap; window.__bonus = 0;
    const gb = g.goreBonus.bind(g); g.goreBonus = (v, k) => { if (k === 'burn') window.__bonus++; gb(v, k); };
    // 기록: 불붙은 적 수, 패닉 상태였던 적, 주인공·펄리수 불붙음 여부, 이동 거리
    window.__log = { burned: new Set(), panicked: new Set(), heroBurn: false, maxGen: 0, startX: new Map() };
    const loop = () => { const L = window.__log;
      for (const a of g.actors) {
        if (a.burnT > 0) { if (a.team === 'enemy') { L.burned.add(a); L.maxGen = Math.max(L.maxGen, a.burnGen ?? 0); } else L.heroBurn = true; }
        if (a.state === 'panic') { L.panicked.add(a); if (!L.startX.has(a)) L.startX.set(a, { x: a.x, z: a.z, d: 0 }); else { const s = L.startX.get(a); s.d = Math.max(s.d, Math.hypot(a.x - s.x, a.z - s.z)); } }
      }
      requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  await page.keyboard.press('Backslash'); await page.waitForTimeout(100);
  const init = await ev(() => window.__game.enemies.filter(e => !e.dead).map(e => ({ t: e.type, hp: e.hp, max: e.maxHp })));
  console.log('세운 적:', init.length, init.map(e => e.t).join(','));
  // 주인공·펄리수를 무리 한가운데 붙여 두어도 옮지 않아야 함
  await ev(() => { const g = window.__game, p = g.player; window.__heroPin = setInterval(() => { const f = g.enemies.find(e => e.burnT > 0 && !e.dead); if (f) { p.x = f.x - .4; p.z = f.z; if (g.bot && !g.bot.dead) { g.bot.x = f.x + .4; g.bot.z = f.z; } } }, 30); });
  await waitGame(0.6); await page.screenshot({ path: `${SP}/burn_a.png` });
  await waitGame(0.8); await page.screenshot({ path: `${SP}/burn_b.png` });
  await waitGame(5.5);
  await ev(() => clearInterval(window.__heroPin));
  const r = await ev(() => { const g = window.__game, L = window.__log;
    const all = [...L.burned];
    return {
      burned: all.length, brute: all.some(a => a.type === 'brute'), panicked: [...L.panicked].map(a => a.type), heroBurn: L.heroBurn, maxGen: L.maxGen,
      run: [...L.startX.values()].map(s => +s.d.toFixed(1)),
      hpLeft: all.map(a => ({ t: a.type, dead: a.dead, frac: +(Math.max(0, a.hp) / a.maxHp).toFixed(2), dealt: +(a.burnDealt ?? 0).toFixed(1) })),
      bonus: window.__bonus, scrap: g.run.scrap - window.__scrap0, still: g.actors.filter(a => a.state === 'panic').length,
    }; });
  console.log('불붙은 적:', r.burned, '| 최대 단계:', r.maxGen, '| 패닉:', r.panicked.join(','), '| 패닉 중 최대 이동(m):', r.run.join(','));
  console.log('남은 체력(최대 대비):', JSON.stringify(r.hpLeft));
  console.log('주인공·펄리수 불붙음:', r.heroBurn, '| 연쇄 화형 보너스:', r.bonus, '회, 골드 +', r.scrap, '| 아직 패닉 중:', r.still);
  if (r.burned < 5) fails.push(`번짐이 약함 (불붙은 적 ${r.burned}/6)`);
  if (r.heroBurn) fails.push('주인공·펄리수에게 불이 옮음');
  if (r.panicked.includes('brute')) fails.push('덩치가 패닉에 빠짐');
  if (r.panicked.filter(t => t === 'grunt').length < 4) fails.push('깡패들이 패닉에 빠지지 않음');
  if (!r.run.length || Math.max(...r.run) < 1.5) fails.push('패닉 중 뛰어다니지 않음');
  if (r.hpLeft.some(h => h.dead)) fails.push('멀쩡한 적이 불만으로 죽음 (피해 상한 실패)');
  if (r.hpLeft.some(h => h.t === 'grunt' && h.frac < .65)) fails.push('불 피해가 너무 큼');
  if (r.bonus < 1) fails.push('연쇄 화형 보너스 없음');
  if (r.still) fails.push('불이 꺼진 뒤에도 패닉이 남음');
  // 이미 다친 적은 불로 숯덩이가 될 수 있음
  const charred = await ev(async () => { const g = window.__game, p = g.player; const e = g.spawnEnemy('grunt', 1); e.x = p.x + 3; e.z = p.z; e.hp = 4; g.ignite(e, 3, p, 0); return new Promise(res => setTimeout(() => res({ dead: e.dead, charred: !!e.charred }), 2500)); });
  console.log('다친 적(체력 4)에 불:', JSON.stringify(charred));
  if (!charred.dead || !charred.charred) fails.push('다친 적이 불에 타 죽지 않음');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'PASS');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
