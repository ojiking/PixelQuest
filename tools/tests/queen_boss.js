// [queen] 지옥 나이트클럽 여왕 전용 AI (boss_queen.js, 수치 config.js QUEEN·QUEEN_ATTACKS) — 무기방에서 패턴마다 확인 + 나이트클럽 앱스 보스 층 + 본 게임 결과 화면
// ① 철구 휘두르기: 부채꼴 안 주인공 피해·넘어짐, 부채꼴 밖은 안 맞음 ② 내려찍기: 표시한 자리에 쾅 + 전기 바닥(감전 경직), 철구가 박힌 응징 틈(더 아프게 맞고 안 끊김)
// ③ 철구 돌리기: 고리 띠의 주인공은 여러 번 맞고, 몸 가까이 안쪽은 안전 ④ 엉덩이 찍기: 공중에서 따라와 깔아뭉갬(주인공 피해), 아래 인간돼지·관객은 납작 + 골드, 주저앉은 응징 틈
// ⑤ 사슬 감기: 감기면 끌려옴, J 연타로 풀림(여왕 휘청) / 안 풀면 끌려가 박치기 ⑥ 격노(체력 50%↓): 배너·공격 속도·졸개 호출·이어 쓰기 ⑦ AI가 스스로 여러 공격
// ⑧ 무기방 Q·R 키 ⑨ 나이트클럽 시험 플레이(O) 꼭대기 앱스 층: 여왕 등장 → 싸우는 동안 층 바닥 위(떨어짐·사라짐 없음) → 처치 → 시험 클리어
// ⑩ 본 게임 마지막 스테이지 보스를 여왕으로 → 등장 소개 → 처치(투구 유리·비명) → BOSS DOWN!! 결과 화면
// 스크린샷: out/queen_<공격>_tele.png · _hit.png · queen_rage.png · queen_apse.png · queen_intro.png · queen_death.png (HQ=1 이면 고품질 — 느림)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node queen_boss.js   (ONLY=lab|apse|run 으로 일부만)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : ['lab', 'apse', 'run'];
const PRE = process.env.HQ ? 'queen_hq_' : 'queen_';
(async () => {
  const browser = await chromium.launch();
  const errs = [], fails = [];
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
    page.setDefaultTimeout(300000);
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__wait = (sec) => new Promise(res => { const g = window.__game, t0 = g.time; const f = () => (g.time - t0 >= sec ? res() : setTimeout(f, 16)); f(); });
      const g0 = window.__game; window.__freeze = () => { g0.__u ??= g0.update; g0.update = () => true; }; window.__thaw = () => { if (g0.__u) g0.update = g0.__u; }; });
    return page;
  };
  // ================================================================ 무기방: 공격마다
  if (ONLY.includes('lab')) {
    const page = await open(), ev = (f, a) => page.evaluate(f, a);
    await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
    await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
    const cfg = await ev(async () => { const C = await import('./js/config.js'); return { ai: C.ENEMIES.queen.ai, Q: C.QUEEN, A: C.QUEEN_ATTACKS, wave: C.NIGHTCLUB_WAVES.boss, trial: C.NIGHTCLUB_TRIAL.boss }; });
    console.log('AI:', cfg.ai, '보스 웨이브:', JSON.stringify(cfg.wave), '시험 보스:', cfg.trial);
    if (cfg.ai !== 'queen' || !cfg.wave.flat().includes('queen') || cfg.trial !== 'queen') fails.push('여왕이 나이트클럽 보스로 연결되지 않음');
    // 준비: 적 정리, 주인공 x=8 z=0, 여왕을 dx 거리에 (cool 99 → 스스로 공격 안 함, 졸개 호출 끔)
    const prep = (o) => ev((o) => { const g = window.__game, p = g.player; g.lab.count = 0; g.lab.attack = true;
      for (const e of g.enemies) { e.dead = true; e.remove = true; } for (const a of g.actors) if (a.team === 'neutral') { a.dead = true; a.remove = true; }
      g.projectiles.length = 0; g.lock = null; if (g.stage.qnRelics) g.stage.qnRelics.length = 0;
      p.x = 8; p.z = o.pz ?? 0; p.vx = p.vz = 0; p.setState('idle'); p.invuln = 0; p.hp = p.maxHp; p.facing = 1; p.y = 0;
      const e = g.spawnEnemy('queen', 1); e.x = 8 + o.dx; e.z = 0; e.facing = o.dx > 0 ? -1 : 1; e.cool = 99; e.qInit = true; e.qSummonT = 999; e.qSwatT = 999; e.qTurnT = 0; e.onKilled = null;
      window.__q = e; window.__heroDmg = 0; window.__heroDown = false;
      if (!window.__hooked) { window.__hooked = 1; const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === g.player) { window.__heroDmg += d; if (h.knockdown) window.__heroDown = true; } return od(v, d, h, b); }; }
      return { hx: p.x, qx: e.x }; }, o);
    const startQ = (k) => ev(async (k) => { const Q = await import('./js/boss_queen.js'); const e = window.__q; e.target = window.__game.player; Q.queenStart(e, k); e.cool = 99; }, k);
    const shot = async (name) => { await ev(() => window.__freeze()); await page.screenshot({ path: `${SP}/${PRE}${name}.png` }); await ev(() => window.__thaw()); };
    // 공격을 시작하고 예고·맞는 순간 스크린샷
    const run = async (key, o) => {
      await prep(o);
      if (o.pre) await page.evaluate(o.pre);
      await startQ(key);
      const d = cfg.A[key];
      await ev((t) => window.__wait(t), d.startup * (o.teleAt ?? .6)); await shot(`${key}_tele`);
      await ev((t) => window.__wait(t), d.startup * (1 - (o.teleAt ?? .6)) + (o.hitAt ?? d.active * .6)); await shot(`${key}_hit`);
      return ev(async (o) => { const g = window.__game, p = g.player, e = window.__q; let down = false, t0 = g.time, shock = false;
        while (g.time - t0 < (o.after ?? 1.2)) { if (p.state === 'down') down = true; if (p.shockT > 0) shock = true; if (o.pin) { p.x = e.x + o.pin; p.z = e.z; p.vx = p.vz = 0; } await new Promise(r => setTimeout(r, 20)); }
        return { dmg: Math.round(window.__heroDmg), down: down || window.__heroDown, shock, qx: +e.x.toFixed(2), qy: +e.y.toFixed(2) }; }, o);
    };
    // ① 휘두르기: 부채꼴 안 / 밖
    const sw = await run('qnSwing', { dx: 3, after: .6 });
    console.log('휘두르기 (3 m):', JSON.stringify(sw));
    if (!(sw.dmg >= 12 && sw.down)) fails.push('철구 휘두르기가 부채꼴 안 주인공을 맞혀 넘어뜨리지 않음');
    await prep({ dx: cfg.Q.swing.reach * 1 + 1.4 }); await startQ('qnSwing');
    const swOut = await ev(async () => { await window.__wait(2.4); return Math.round(window.__heroDmg); });
    console.log('휘두르기 (부채꼴 밖):', swOut);
    if (swOut > 0) fails.push('부채꼴 밖인데 철구 휘두르기에 맞음');
    // ② 내려찍기: 전기 바닥·감전 경직·박힌 철구 응징 틈
    const sl = await run('qnSlam', { dx: 3.4, after: .25 });
    const slz = await ev(() => { const g = window.__game, f = g.traps.find(t => t.zones); return { zones: f ? f.zones.length : 0, owner: f?.zones[0]?.owner === window.__q }; });
    console.log('내려찍기:', JSON.stringify(sl), '전기 바닥:', JSON.stringify(slz));
    if (!(sl.dmg >= 15 && sl.down)) fails.push('내려찍기가 주인공을 맞혀 넘어뜨리지 않음');
    if (!slz.zones || !slz.owner) fails.push('내려찍은 자리에 전기 바닥이 안 생김');
    await prep({ dx: 3.4, pz: 2.2 });   // 비켜 서서 → 전기 바닥으로 걸어 들어가 감전 + 박힌 철구 응징
    const stuck = await ev(async () => { const g = window.__game, e = window.__q, p = g.player; const { applyHit } = await import('./js/combat.js'); const Q = await import('./js/boss_queen.js');
      e.target = p; Q.queenStart(e, 'qnSlam'); e.cool = 99;
      while (e.attack && e.attack.t < e.attack.def.startup * .88) await window.__wait(.02);   // 표시가 고정된 뒤 비켜 섬
      { const m = e.attack?.qMark; if (m) { p.x = e.x - e.facing * 2.6; p.z = m[2]; } p.vx = p.vz = 0; }   // 표시 고정 뒤 여왕 등 뒤로 (전기 바닥 반경 밖)
      while (!e.qStuck && e.attack) await window.__wait(.02);
      const mark = e.attack?.qMark; const out = { stuck: !!e.qStuck, mul: e.dmgTakenMul, dmgBefore: Math.round(window.__heroDmg) };
      const hp0 = e.hp; for (let i = 0; i < 4; i++) applyHit(g, e, { attacker: p, dmg: 12, knock: 2, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 });
      out.taken = hp0 - e.hp; out.state = e.state;
      p.x = mark[0]; p.z = mark[2]; p.vx = p.vz = 0; p.setState('idle'); p.invuln = 0; let stun = null; const t0 = g.time;
      while (g.time - t0 < 1.2) { await window.__wait(.03); if (p.state === 'hurt' && p.shockT > 0 && !stun) stun = +p.hitstun.toFixed(2); }
      out.stun = stun; return out; });
    console.log('박힌 철구 응징 · 전기 바닥 감전:', JSON.stringify(stuck));
    if (!stuck.stuck || stuck.state !== 'attack' || stuck.taken < 4 * 12 * 1.3) fails.push('내려찍기 뒤 철구가 박힌 응징 틈이 없음');
    if (stuck.dmgBefore > 0) fails.push('비켜 섰는데 내려찍기에 맞음 (표시 자리가 따라옴?)');
    if (!stuck.stun || stuck.stun < .8) fails.push('전기 바닥에서 주인공이 감전돼 굳지 않음');
    // ③ 돌리기: 고리 띠에 있으면 여러 번, 몸 가까이는 안전
    const sp = await run('qnSpin', { dx: 2.7, hitAt: .6, after: 2.4, pin: 2.6 });
    const spHits = await ev(() => window.__q && window.__heroDmg);
    console.log('철구 돌리기 (띠):', JSON.stringify(sp));
    if (!(sp.dmg >= 10 && sp.shock)) fails.push('철구 돌리기가 고리 띠의 주인공을 여러 번 맞히지(감전) 않음');
    await prep({ dx: .8 }); await startQ('qnSpin');
    const spIn = await ev(async () => { const g = window.__game, p = g.player, e = window.__q; const t0 = g.time; while (g.time - t0 < 3.6) { p.x = e.x + .75; p.z = e.z; p.vx = p.vz = 0; await new Promise(r => setTimeout(r, 16)); } return Math.round(window.__heroDmg); });
    console.log('철구 돌리기 (안쪽):', spIn);
    if (spIn > 0) fails.push('철구 돌리기 고리 안쪽(몸 가까이)인데 맞음');
    // ④ 엉덩이 찍기: 공중에서 따라와 주인공을 깔아뭉갬 + 아래 인간돼지·관객 납작 + 골드 + 주저앉음
    await prep({ dx: 4 });
    const bt = await ev(async () => { const g = window.__game, p = g.player, e = window.__q; const Q = await import('./js/boss_queen.js');
      const pig = g.spawnEnemy('humanpig', 1); pig.cool = 99; pig.x = 9.5; pig.z = 1.0; pig.mad = false;
      const C = await import('./js/config.js'); const { Dancer } = await import('./js/nightclub_crowd.js').catch(() => ({}));
      let dancer = null; if (Dancer) { try { dancer = new Dancer(g, 9.3, -1.0, 0, 'f', 7); g.actors.push(dancer); } catch (err) { dancer = null; } }
      window.__pig = pig; window.__dancer = dancer;
      const scrap0 = g.run.scrap; e.target = p; Q.queenStart(e, 'qnButt'); e.cool = 99;
      let maxY = e.y, followed = 0, x0 = e.x; const d = C.QUEEN_ATTACKS.qnButt;
      while (e.attack && e.attack.t < d.startup * .75) { maxY = Math.max(maxY, e.y); p.x = 9.4; p.z = 0; p.vx = p.vz = 0; pig.x = 9.5; pig.z = .9; if (dancer && !dancer.dead) { dancer.x = 9.3; dancer.z = -.9; } await new Promise(r => setTimeout(r, 16)); }
      followed = Math.abs(e.x - x0);
      while (e.attack && !e.attack.qImpact) { p.vx = p.vz = 0; await new Promise(r => setTimeout(r, 16)); }
      const sitY = e.y; await window.__wait(.2);
      return { maxY: +maxY.toFixed(2), followed: +followed.toFixed(2), sit: !!e.qSit, mul: e.dmgTakenMul, pigDead: pig.dead, dancer: dancer ? dancer.dead : 'none', gold: +(g.run.scrap - scrap0).toFixed(1), dmg: Math.round(window.__heroDmg), down: window.__heroDown || p.state === 'down', y: +e.y.toFixed(2), sitY: +sitY.toFixed(2), lowered: +(e.lowered ?? 0).toFixed(2) }; });
    await shot('qnButt_sit');
    console.log('엉덩이 찍기:', JSON.stringify(bt));
    if (bt.maxY < 2.5) fails.push('엉덩이 찍기에서 높이 안 뜀');
    if (bt.followed < .8) fails.push('엉덩이 찍기가 공중에서 주인공을 따라오지 않음');
    if (!(bt.dmg >= 15 && bt.down)) fails.push('엉덩이 찍기가 주인공을 깔아뭉개지 않음');
    if (!bt.pigDead) fails.push('엉덩이 아래 인간돼지가 납작해지지 않음');
    if (bt.dancer === false) fails.push('엉덩이 아래 관객이 납작해지지 않음');
    if (!(bt.gold >= 3)) fails.push('납작 골드 보너스 없음');
    if (!bt.sit || !(bt.mul > 1)) fails.push('엉덩이 찍기 뒤 주저앉은 응징 틈이 없음');
    if (Math.abs(bt.y) > .05) fails.push('엉덩이 찍기 뒤 바닥 높이가 아님 ' + bt.y);
    // 엉덩이 찍기 예고·착지 스크린샷
    await prep({ dx: 4 }); await startQ('qnButt');
    await ev(async () => { const g = window.__game, e = window.__q, p = g.player; while (e.attack && e.attack.t < 1.2) { p.x = 9.5; p.z = .4; await new Promise(r => setTimeout(r, 16)); } });
    await shot('qnButt_tele');
    await ev(async () => { const e = window.__q; while (e.attack && !e.attack.qImpact) await new Promise(r => setTimeout(r, 8)); await window.__wait(.04); });
    await shot('qnButt_hit');
    // ⑤ 사슬 감기: J 연타로 풀림 / 안 풀면 끌려가 박치기
    await prep({ dx: 6 });
    const gr = await ev(async () => { const g = window.__game, p = g.player, e = window.__q; const Q = await import('./js/boss_queen.js');
      e.target = p; Q.queenStart(e, 'qnGrab'); e.cool = 99; let wrapped = false, hitstun = 0; const t0 = g.time;
      while (g.time - t0 < 3 && !wrapped) { if (e.attack?.qThrow?.phase === 'pull') { wrapped = true; hitstun = p.hitstun; } await new Promise(r => setTimeout(r, 16)); }
      const x1 = p.x; await window.__wait(.3); const pulled = Math.abs(p.x - x1);
      let presses = 0, lastP = -9; const w0 = g.time;   // 사람 연타 속도: 게임 시간 초당 약 8번 (프레임마다 최대 한 번)
      while (e.attack?.qThrow?.phase === 'pull' && presses < 30) { if (g.time - lastP >= .12) { lastP = g.time; g.input.just.add('KeyJ'); presses++; } await new Promise(r => setTimeout(r, 8)); }
      const mashSec = +(g.time - w0).toFixed(2);
      await window.__wait(.05);
      return { wrapped, hitstun: +hitstun.toFixed(1), pulled: +pulled.toFixed(2), presses, mashSec, freed: p.state !== 'hurt' && p.state !== 'down', stagger: !!e.attack?.qStagger, mul: e.dmgTakenMul, state: p.state, dmg: Math.round(window.__heroDmg) }; });
    console.log('사슬 감기 (연타로 풀기):', JSON.stringify(gr));
    if (!gr.wrapped) fails.push('사슬 감기에 주인공이 안 감김');
    if (!(gr.pulled > .3)) fails.push('감긴 주인공이 끌려오지 않음');
    if (!gr.freed || gr.presses > 15) fails.push('J 연타로 사슬이 안 풀림');
    if (!gr.stagger) fails.push('사슬이 풀린 뒤 여왕이 휘청(응징 틈)하지 않음');
    const gr2 = await run('qnGrab', { dx: 6, teleAt: .7, hitAt: .4, after: 3 });
    console.log('사슬 감기 (안 풀면):', JSON.stringify(gr2));
    if (!(gr2.dmg >= 15 && gr2.down)) fails.push('사슬에 끌려간 주인공이 박치기에 안 맞음');
    // 가까이(3.2 m)서 감겨도 박치기까지 연타할 틈이 있는지 (게임 시간)
    await prep({ dx: 3.2 });
    const grWin = await ev(async () => { const g = window.__game, p = g.player, e = window.__q; const Q = await import('./js/boss_queen.js');
      e.target = p; Q.queenStart(e, 'qnGrab'); e.cool = 99; const t0 = g.time; let tw = null;
      while (g.time - t0 < 6 && e.attack) { const ph = e.attack?.qThrow?.phase; if (ph === 'pull' && tw == null) tw = g.time; if (tw != null && ph !== 'pull') break; await new Promise(r => setTimeout(r, 8)); }
      return { wrapped: tw != null, window: tw == null ? 0 : +(g.time - tw).toFixed(2) }; });
    console.log('사슬 감기 (가까이 — 연타 틈):', JSON.stringify(grWin));
    if (grWin.wrapped && grWin.window < 1.5) fails.push('가까이서 감기면 J 연타할 틈이 너무 짧음 ' + grWin.window + '초');
    // ⑥ 격노
    await prep({ dx: 4 });
    const rage = await ev(async () => { const g = window.__game, e = window.__q; const msgs = []; const ob = g.banner.bind(g); g.banner = (t, d) => { msgs.push(t); return ob(t, d); };
      e.qInit = false; e.cool = 99; e.hp = Math.floor(e.maxHp * .49); await window.__wait(.4);
      const minions = g.enemies.filter(m => !m.dead && !m.isBoss).map(m => m.type); g.banner = ob;
      return { rage: !!e.qRage, atkSpeed: e.atkSpeed, minions, msgs }; });
    console.log('격노:', JSON.stringify(rage));
    await shot('rage');
    if (!rage.rage || rage.atkSpeed <= 1 || rage.minions.length < 1) fails.push('체력 50% 아래에서 격노(공격 속도·졸개)가 없음');
    // ⑦ AI가 스스로 공격 고르기 (격노 전·후) + 격노 이어 쓰기·길 막는 관객 쳐내기
    const ai = await ev(async () => { const g = window.__game, p = g.player; for (const e of g.enemies) { e.dead = true; e.remove = true; }
      const e = g.spawnEnemy('queen', 1); e.x = p.x + 5; e.z = 0; e.cool = .3; window.__q = e; const used = {}, usedRage = {}; let last = null, chains = 0, lastEnd = -9;
      const t0 = g.time; let si = -1, hug = 9;
      while (g.time - t0 < 50) {
        p.hp = p.maxHp; const ph = Math.floor((g.time - t0) / 3.5);
        if (ph !== si && p.state !== 'down' && p.state !== 'hurt') { si = ph; hug = [2, 3.5, 6, 1.5, 4.5, 7][si % 6] * (si % 2 ? 1 : -1); p.x = Math.max(g.camX - 7, Math.min(g.camX + 7, e.x + hug)); p.z = [0, .5, -.6, 1.2, 0][si % 5]; }
        else if (Math.abs(hug) < 2.5 && p.state !== 'down' && p.state !== 'hurt' && !e.attack) { p.x = e.x + hug; p.z = e.z; }   // 바짝 붙는 주인공 (여왕이 물러나도 따라붙음)
        if (g.time - t0 > 22 && !e.qRage) e.hp = Math.floor(e.maxHp * .45);
        for (const m of g.enemies) if (!m.isBoss && !m.dead && g.time - t0 > 23) { m.hp = 0; g.kill(m, { dir: 1, knock: 2 }); }
        const k = e.attack?.key; if (k && k !== last) { (e.qRage ? usedRage : used)[k] = ((e.qRage ? usedRage : used)[k] || 0) + 1; if (e.qRage && e.attack.qChained) chains++; }
        if (!k && last) lastEnd = g.time; last = k;
        await new Promise(r => setTimeout(r, 16));
      }
      return { used, usedRage, chains, y: +e.y.toFixed(2) }; });
    console.log('AI 공격:', JSON.stringify(ai));
    const allUsed = { ...ai.used, ...ai.usedRage };
    for (const k of ['qnSwing', 'qnSlam', 'qnSpin', 'qnButt', 'qnGrab']) if (!allUsed[k]) fails.push('AI가 쓰지 않은 공격: ' + k);
    if (ai.chains < 1) fails.push('격노 뒤 이어 쓰기가 없음');
    // ⑧ 무기방 Q·R 키
    await ev(() => { const g = window.__game; for (const e of g.enemies) { e.dead = true; e.remove = true; } });
    await page.keyboard.press('KeyQ'); await page.waitForTimeout(300);
    for (let i = 0; i < 10 && await ev(() => !!document.querySelector('.bossintro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    await page.keyboard.press('KeyR'); await page.waitForTimeout(1500);
    for (let i = 0; i < 10 && await ev(() => !!document.querySelector('.bossintro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    await page.waitForTimeout(800);
    const keys = await ev(() => { const g = window.__game, e = g.enemies.find(q => q.type === 'queen' && !q.dead); return { spawned: !!e, rage: !!e?.qRage, hp: e && Math.round(e.hp / e.maxHp * 100), n: g.enemies.filter(q => q.type === 'queen').length, state: e?.state, mode: window.__mode }; });
    console.log('무기방 Q·R 키:', JSON.stringify(keys));
    if (!keys.spawned || !keys.rage) fails.push('무기방 Q(소환)·R(격노) 키가 동작하지 않음');
    await page.close();
  }
  // ================================================================ 나이트클럽 앱스(꼭대기 층) 보스: 바닥 위에서 싸우고, 처치하면 시험 클리어
  if (ONLY.includes('apse')) {
    const page = await open(), ev = (f, a) => page.evaluate(f, a);
    await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
    await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
    await ev(() => window.__game.labClub(5)); await page.waitForTimeout(800);
    const ap = await ev(async () => { const g = window.__game, p = g.player, zs = g.stage.zones, zi = zs.length - 1, z = zs[zi];
      g.zoneIdx = zi; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
      const floorY = g.floorAt(z.cx, 0); p.x = z.trigger + .5; p.z = 0; p.y = floorY; p.groundY = floorY; g.camX = p.x; g.bot.x = p.x - 1; g.bot.y = floorY; g.bot.groundY = floorY;
      let t0 = g.time, q = null;
      while (g.time - t0 < 25) { await new Promise(r => setTimeout(r, 40)); p.hp = p.maxHp; for (const e of g.enemies) if (!e.dead && !e.isBoss) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } q = g.enemies.find(e => e.type === 'queen' && !e.dead); if (q && Math.abs(q.x - g.lock.cx) < g.viewHalf - 1) break; }
      if (!q) return { ok: false };
      // 싸움: 주인공은 가끔 위치를 바꾸며 서 있음 (죽지 않게) — 여왕이 층 바닥을 벗어나거나 사라지는지
      let bad = [], minY = 1e9, maxDY = 0, atk = {}; t0 = g.time; let si = -1;
      while (g.time - t0 < 30) {
        await new Promise(r => setTimeout(r, 30)); p.hp = p.maxHp;
        const ph = Math.floor((g.time - t0) / 3); if (ph !== si && p.state !== 'hurt' && p.state !== 'down') { si = ph; p.x = Math.max(g.lock.cx - 7, Math.min(g.lock.cx + 7, q.x + [3, -4, 6, 2, -2.5][si % 5])); p.z = [0, .8, -.8, 1.5][si % 4]; }
        if (g.time - t0 > 14 && !q.qRage) q.hp = Math.floor(q.maxHp * .45);
        for (const e of g.enemies) if (!e.dead && !e.isBoss && g.time - t0 > 15) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); }
        const k = q.attack?.key; if (k) atk[k] = 1;
        const fy = g.floorAt(q.x, q.z), airOK = q.attack?.key === 'qnButt' && q.attack.qJump && !q.attack.qImpact;
        if (q.hidden || q.fellOut || q.remove) bad.push('사라짐');
        if (fy < -50) bad.push('허공 위 ' + q.x.toFixed(1));
        if (!airOK && Math.abs(q.y - floorY) > .3 && q.state !== 'down') bad.push(`바닥 높이가 아님 y=${q.y.toFixed(2)} (층 ${floorY.toFixed(2)})`);
        if (Math.abs(q.x - g.lock.cx) > g.viewHalf + .3) bad.push('잠긴 화면 밖');
        if (Math.abs(p.y - floorY) > 4) bad.push('주인공이 층을 벗어남');
        minY = Math.min(minY, q.y); maxDY = Math.max(maxDY, q.y - floorY);
        if (bad.length > 5) break;
      }
      window.__apseQ = q;
      return { ok: true, floorY: +floorY.toFixed(2), minY: +minY.toFixed(2), maxDY: +maxDY.toFixed(2), atk: Object.keys(atk), bad: [...new Set(bad)].slice(0, 6), mood: g.stage.nightclub.mood }; });
    console.log('앱스 보스 층:', JSON.stringify(ap));
    await page.screenshot({ path: `${SP}/${PRE}apse.png` });
    if (!ap.ok) fails.push('앱스 보스 층에 여왕이 안 나옴');
    else {
      if (ap.bad.length) fails.push('앱스: ' + ap.bad.join(', '));
      if (ap.mood !== 'boss') fails.push('앱스 보스 조명이 아님: ' + ap.mood);
    }
    // 처치 → 시험 클리어
    const end = await ev(async () => { const g = window.__game, q = window.__apseQ, p = g.player; const { applyHit } = await import('./js/combat.js');
      let screamed = false; const os = g.scream; g.scream = (k, a) => { if (k === 'boss' && a === q) screamed = true; return os?.call(g, k, a); };
      q.interrupt(); q.setState('idle');
      q.hp = 5; applyHit(g, q, { attacker: p, dmg: 50, knock: 3, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 });
      const relic = (g.stage.qnRelics || []).length; const t0 = performance.now(), gt0 = g.time; let cleared = false;
      while (performance.now() - t0 < 150000 && g.time - gt0 < 15) {   /* 게임 시간 기준 (고품질은 아주 느림) */ await new Promise(r => setTimeout(r, 100)); if (g.lab.trialEndT >= 0 || !g.lab.trial) { cleared = true; break; } }
      return { dead: q.dead, screamed, relic, cleared }; });
    await page.screenshot({ path: `${SP}/${PRE}apse_death.png` });
    console.log('앱스 처치:', JSON.stringify(end));
    if (!end.dead) fails.push('여왕이 죽지 않음');
    if (!end.relic) fails.push('죽은 뒤 철구가 남지 않음');
    if (!end.cleared) fails.push('여왕 처치 뒤 시험 클리어가 안 됨');
    await page.close();
  }
  // ================================================================ 본 게임: 마지막 스테이지 보스 = 여왕 → 등장 소개 → 처치 → BOSS DOWN!!
  if (ONLY.includes('run')) {
    const page = await open(), ev = (f, a) => page.evaluate(f, a);
    await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
    for (let i = 0; i < 20 && await ev(() => !!document.querySelector('.intro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    await ev(async () => { const g = window.__game; const { stageCount } = await import('./js/level.js'); g.run.boss = 'queen'; g.run.stage = stageCount(g.run) - 1; g.loadStage(g.run.stage); g.player.maxHp = g.player.hp = 99999; });
    await page.waitForTimeout(600);
    const r = await ev(async () => { const g = window.__game, p = g.player, zs = g.stage.zones, z = zs[zs.length - 1];
      g.zoneIdx = zs.length - 1; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
      p.x = z.trigger + .4; p.z = 0; let q = null; const t0 = performance.now();
      while (performance.now() - t0 < 30000) { await new Promise(r => setTimeout(r, 60)); for (const e of g.enemies) if (!e.dead && !e.isBoss) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } q = g.enemies.find(e => e.type === 'queen'); if (q || document.querySelector('.bossintro')) break; }
      return { boss: !!q || !!document.querySelector('.bossintro'), intro: !!document.querySelector('.bossintro'), text: document.querySelector('.bossintro')?.innerText.replace(/\s+/g, ' ') }; });
    console.log('본 게임 보스:', JSON.stringify(r));
    if (r.intro) { await page.waitForTimeout(900); await page.screenshot({ path: `${SP}/${PRE}intro.png` }); }
    if (!r.boss) fails.push('본 게임 보스 구역에 여왕이 안 나옴');
    if (!r.intro || !/지옥 나이트클럽 여왕/.test(r.text || '')) fails.push('여왕 등장 소개가 안 뜸');
    for (let i = 0; i < 10 && await ev(() => !!document.querySelector('.bossintro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    // 잠깐 싸움 → 처치 (죽는 순간 스크린샷)
    await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < 4) await new Promise(r => setTimeout(r, 40)); });
    await ev(async () => { const g = window.__game, q = g.enemies.find(e => e.type === 'queen'), p = g.player; const { applyHit } = await import('./js/combat.js'); q.interrupt(); q.hp = 5; p.x = q.x - 2; p.z = q.z; applyHit(g, q, { attacker: p, dmg: 50, knock: 3, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); });
    await page.waitForTimeout(350); await page.screenshot({ path: `${SP}/${PRE}death.png` });
    const fin = await ev(async () => { const g = window.__game, p = g.player, t0 = performance.now();
      while (performance.now() - t0 < 25000) { await new Promise(r => setTimeout(r, 100)); for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); } if (!g.lock && g.zoneIdx >= g.stage.zones.length) { p.x = Math.min(p.x + 1.2, g.stage.L - 2); } if (document.querySelector('.bonusres')) break; }
      const t = document.querySelector('.bonusres'); return { tally: t ? t.querySelector('h1')?.textContent : null }; });
    console.log('결과 화면:', JSON.stringify(fin));
    if (fin.tally !== 'BOSS DOWN!!') fails.push('여왕 처치 뒤 BOSS DOWN!! 결과 화면이 안 뜸');
    await page.close();
  }
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
