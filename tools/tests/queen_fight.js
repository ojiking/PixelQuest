// [queen] 지옥 나이트클럽 여왕 보스전 '실전' 시험 (butcher_fight.js와 같은 방식 — 기획자가 난이도를 판단할 숫자)
//  무기방 O(나이트클럽 시험 플레이) → 꼭대기 앱스 층 보스 구역 → 주인공이 '키보드 입력'으로 실제로 싸움(적 공격 켬, 주인공은 죽지만 않게 체력만 채움)
//  주인공 조작: 예고를 보면 대개 피함(가끔 늦음) — 휘두르기·돌리기는 물러남, 내려찍기·엉덩이는 라인을 비킴, 사슬에 감기면 J 연타, 그 밖엔 붙어서 J 연타
//  매 프레임 주인공·여왕 기록: 층 바닥 밖·허공·화면 밖·사라짐 → 이상 / 여왕 공격 빈도·종류, 주인공이 받은 피해(공격별), 감전·감김 횟수
//  여왕은 체력이 8% 아래로 안 내려가게 해서 끝까지 싸움(격노까지 감) — 여왕이 실제로 받은 피해(초당)도 셈
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node queen_fight.js [sec=90] [seed=5]
// 스크린샷: out/qfight_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const SEC = +(process.argv.find(a => a.startsWith('sec=')) ?? 'sec=90').slice(4);
const SEED = +(process.argv.find(a => a.startsWith('seed=')) ?? 'seed=5').slice(5);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(1200000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  await ev(seed => window.__game.labClub(seed), SEED); await page.waitForTimeout(800);
  const info = await ev(async () => { const g = window.__game, p = g.player, zs = g.stage.zones, z = zs[zs.length - 1];
    g.zoneIdx = zs.length - 1; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    const fy = g.floorAt(z.cx, 0); p.x = z.trigger + .5; p.z = 0; p.y = fy; p.groundY = fy; g.camX = p.x; g.bot.x = p.x - 1.2; g.bot.y = fy; g.bot.groundY = fy;
    let q = null; const t0 = g.time;
    while (g.time - t0 < 25) { await new Promise(r => setTimeout(r, 40)); p.hp = p.maxHp; for (const e of g.enemies) if (!e.dead && !e.isBoss) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } q = g.enemies.find(e => e.type === 'queen' && !e.dead); if (q && g.lock && Math.abs(q.x - g.lock.cx) < g.viewHalf - 1) break; }
    return { boss: !!q, floorY: fy, lock: g.lock && +g.lock.cx.toFixed(1), heroMax: p.maxHp }; });
  console.log('준비:', JSON.stringify(info));
  if (!info.boss) fails.push('보스전까지 못 감');
  await ev(({ SEC, floorY }) => {
    const g = window.__game, p = g.player, held = new Set(), tapQ = [];
    const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    const hold = (code, on) => { if (on && !held.has(code)) { held.add(code); send('keydown', code); } else if (!on && held.has(code)) { held.delete(code); send('keyup', code); } };
    const tap = code => { if (held.has(code)) hold(code, false); send('keydown', code); tapQ.push([code, 2]); };
    const L = window.__ql = { t0: g.time, done: false, bossT: 0, atk: {}, atkN: 0, heroDmg: {}, heroHits: 0, heroDown: 0, shocks: 0, wraps: 0, escapes: 0, anomalies: [], bossDmg: 0, rageAt: null, minions: 0 };
    const od = g.onDamage.bind(g);
    g.onDamage = (v, d, h, b) => { if (v === p) { const k = (h.attacker?.attack?.key ?? h.attacker?.type ?? h.kind ?? 'other'); L.heroDmg[k] = (L.heroDmg[k] || 0) + d; L.heroHits++; if (h.knockdown) L.heroDown++; if (h.shock) L.shocks++; } if (v.type === 'queen') L.bossDmg += d; return od(v, d, h, b); };
    let prevAtk = null, prevT = g.time, nextAtk = 0, wrapSeen = null;
    function frame() {
      if (L.done) { for (const c of [...held]) hold(c, false); return; }
      requestAnimationFrame(frame);
      for (let i = tapQ.length - 1; i >= 0; i--) if (--tapQ[i][1] <= 0) { send('keyup', tapQ[i][0]); tapQ.splice(i, 1); }
      const T = g.time, dt = Math.min(.1, T - prevT); prevT = T; if (dt <= 0) return;
      if (T - L.t0 > SEC) { L.done = true; return; }
      p.hp = p.maxHp;
      const q = g.enemies.find(e => e.type === 'queen');
      for (const e of g.enemies) if (!e.isBoss && !e.dead && !e.__counted) { e.__counted = true; L.minions++; }
      if (!q || q.dead) { L.bossGone = true; L.done = true; return; }
      q.hp = Math.max(q.hp, q.maxHp * .08);
      if (q.qRage && L.rageAt == null) L.rageAt = +(T - L.t0).toFixed(1);
      L.bossT += dt;
      // 이상 검사
      const airOK = q.attack?.key === 'qnButt' && q.attack.qJump && !q.attack.qImpact;
      const an = (who, why, a) => { if (L.anomalies.length < 40) L.anomalies.push({ t: +(T - L.t0).toFixed(2), who, why, x: +a.x.toFixed(2), y: +a.y.toFixed(2), z: +a.z.toFixed(2), st: a.state }); };
      for (const [a, who] of [[p, 'hero'], [q, 'boss']]) {
        if (a.hidden || a.fellOut || (a.remove && !a.dead)) an(who, 'gone', a);
        if (g.floorAt(a.x, a.z) < -50) an(who, 'over void', a);
        if (!(who === 'boss' && airOK) && a.state !== 'down' && a.state !== 'dying' && Math.abs(a.y - floorY) > .5 && a.grounded) an(who, 'off floor', a);
        if (g.lock && Math.abs(a.x - g.lock.cx) > g.viewHalf + .3) an(who, 'outside view', a);
      }
      const k = q.attack?.key ?? null;
      if (k && k !== prevAtk) { L.atk[k] = (L.atk[k] || 0) + 1; L.atkN++; }
      prevAtk = k;
      const wrapped = q.attack?.qThrow?.phase === 'pull' && q.attack.qThrow.victim === p;
      if (wrapped && wrapSeen !== q.attack) { wrapSeen = q.attack; L.wraps++; }
      if (wrapSeen && !wrapped && q.attack?.qStagger) { L.escapes++; wrapSeen = null; }
      // 조작
      if (p.state === 'ko' || p.state === 'dying') { for (const c of [...held]) hold(c, false); return; }
      if (wrapped) { for (const c of [...held]) hold(c, false); if (T > nextAtk) { nextAtk = T + .09; tap('KeyJ'); } return; }   // 감기면 J 연타
      const a = q.attack, ph = a ? q.attackPhase() : null, dx = q.x - p.x, dz = q.z - p.z, side = Math.sign(dx) || 1;
      let mx = 0, mz = 0;
      const danger = a && (ph === 'startup' || ph === 'active') && a.key !== 'qnSwat';
      if (danger && Math.random() < .85) {   // 예고를 보고 피함 (가끔 늦음)
        if (a.key === 'qnSwing' || a.key === 'qnSpin') mx = Math.abs(dx) < 5.5 ? -side : 0;
        else if (a.key === 'qnSlam' || a.key === 'qnButt') { const m = a.qMark; mz = m ? (p.z > m[2] ? 1 : -1) : (p.z > .6 ? -1 : 1); if (m && Math.abs(p.z - m[2]) > 2.2) mz = 0; }
        else if (a.key === 'qnGrab') mz = p.z > .6 ? -1 : 1;
      } else {
        const want = 2.0;
        if (Math.abs(dz) > .25) mz = Math.sign(dz);
        if (Math.abs(dx) > want) mx = side; else if (Math.abs(dx) < 1.0) mx = -side;
        if (Math.abs(dx) < want + .9 && Math.abs(dz) < .55 && T > nextAtk) { nextAtk = T + .18; if (p.facing !== side) mx = side; tap('KeyJ'); }
      }
      hold('KeyD', mx > 0); hold('KeyA', mx < 0); hold('KeyS', mz > 0); hold('KeyW', mz < 0);
    }
    requestAnimationFrame(frame);
  }, { SEC, floorY: info.floorY });
  let shots = 0;
  while (true) {
    await page.waitForTimeout(800);
    const s = await ev(() => { const L = window.__ql, g = window.__game; return { done: L.done, t: +(g.time - L.t0).toFixed(1) }; });
    if (s.t > (shots + 1) * SEC / 4 && shots < 3) { shots++; await page.screenshot({ path: `${SP}/qfight${shots}.png` }); }
    if (s.done) break;
  }
  const L = await ev(() => { const L = window.__ql, g = window.__game, q = g.enemies.find(e => e.type === 'queen'); return { ...L, q: q && { hp: Math.round(q.hp), max: q.maxHp, rage: !!q.qRage } }; });
  const min = L.bossT / 60, totalHero = Object.values(L.heroDmg).reduce((a, b) => a + b, 0);
  const sum = { gameSec: +L.bossT.toFixed(1), heroMaxHp: info.heroMax, heroDmgTotal: Math.round(totalHero), heroDmgPerMin: Math.round(totalHero / min), heroDmgBy: Object.fromEntries(Object.entries(L.heroDmg).map(([k, v]) => [k, Math.round(v)])),
    heroHits: L.heroHits, heroKnockdowns: L.heroDown, shocks: L.shocks, wraps: L.wraps, escapes: L.escapes, attacksPerMin: +(L.atkN / min).toFixed(1), attacks: L.atk,
    bossDmgTaken: Math.round(L.bossDmg), bossDmgPerSec: +(L.bossDmg / L.bossT).toFixed(1), rageAt: L.rageAt, minions: L.minions, boss: L.q };
  console.log('싸움 요약:', JSON.stringify(sum));
  const seen = {}; for (const a of L.anomalies) { const k = a.who + a.why; if ((seen[k] = (seen[k] || 0) + 1) <= 3) console.log(' 이상:', JSON.stringify(a)); }
  if (L.anomalies.length) fails.push(`이상 ${L.anomalies.length}건 (${[...new Set(L.anomalies.map(a => a.who + ':' + a.why))].join(', ')})`);
  if (L.bossGone) fails.push('싸우는 중 여왕이 사라짐');
  if (sum.attacksPerMin < 12) fails.push('여왕 공격이 너무 드묾: 분당 ' + sum.attacksPerMin);
  if (Object.keys(L.atk).length < 4) fails.push('쓰는 공격 종류가 적음: ' + Object.keys(L.atk).join(','));
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
