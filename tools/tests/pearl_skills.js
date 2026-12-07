// [pearlskills] 인간형 펄리수 새 기술 (2026-12-06 사용자 "펄리수 공격스킬이 그냥 쌍채칙 휘두르는 정도로 끝나는건 좀 아쉬워")
//  무기방 X = 인간형 펄리수(새 기술 모두 켬): 하이힐 킥 · 목 조르기 처형 · 채찍 내동댕이 · 방전 — 각각 실제로 나오는지
//  + 업그레이드 표에 네 가지가 있고 엔딩을 봐야 보임 (meta.computeStats)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node pearl_skills.js  (스크린샷 out/pearl_skills_*.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); try { localStorage.clear(); } catch {} } });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  // 업그레이드 표
  const up = await ev(async () => { const C = await import('./js/config.js'); const M = await import('./js/meta.js'); const ids = ['q_heel', 'q_fling', 'q_neck', 'q_nova']; const m = M.loadMeta(); m.endings = { pearl: true }; for (const k of ids) m.up[k] = 1; const a = M.computeStats(m).bot.android; return { have: ids.filter(k => C.UPGRADES.find(u => u.id === k && u.need?.ending === 'pearl')).length, a: { heel: a.heel, fling: a.fling, neck: a.neck, nova: a.nova } }; });
  check(up.have === 4 && up.a.heel && up.a.fling && up.a.neck && up.a.nova, '업그레이드 네 가지 (펄리수 엔딩 필요) → computeStats', up);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyX'); await page.waitForTimeout(400);
  await ev(() => {
    const g = window.__game;
    window.__T = {
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      spawn(type, dx, dz = 0, o = {}) { const b = g.bot, e = g.spawnEnemy(type, dx > 0 ? 1 : -1); e.x = b.x + dx; e.z = b.z + dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = dx > 0 ? -1 : 1; e.entered = true; Object.assign(e, o); return e; },
      clear() { for (const a of g.actors) if (a.team === 'enemy') { a.dead = true; a.remove = true; g.releaseToken?.(a); } g.lock = null; },
      calm(...es) { for (const e of es) if (!e.dead) { if (e.state === 'attack') { e.interrupt(); e.setState('idle'); } e.cool = 9; if (e.state !== 'down') e.vx = 0; } },
      setup(o) { const b = g.bot, p = g.player; T.clear(); if (b.state === 'attack') b.interrupt(); b.setState("idle"); p.x = b.x - 3; p.z = b.z + 1.5; b.vx = b.vz = 0; b.cool = 0; b.heelCd = b.flingCd = b.neckCd = 0; b.novaCd = 99; b.flurryCd = o.flurry ? 0 : 99; const { flurry, ...oo } = o; void flurry; Object.assign(b.android, { heel: false, fling: false, neck: false, nova: false, spin: false }, oo); },
    };
    window.T = window.__T;
    g.lab.attack = false;
  });
  const r0 = await ev(() => ({ android: !!window.__game.bot.pearlAndroid, a: window.__game.bot.android }));
  check(r0.android && r0.a.heel && r0.a.fling && r0.a.neck && r0.a.nova, '무기방 X = 인간형 펄리수 (새 기술 모두 켬)', r0);
  // ① 하이힐 킥: 바짝 붙은 적
  let r = await ev(async () => { const g = window.__game, b = g.bot; T.setup({ heel: true }); const e = T.spawn('grunt', .6); await T.wait(3, () => b.skillLog.heel > 0 && e.state === 'down', () => T.calm(e)); return { heel: b.skillLog.heel, st: e.state, dx: +(e.x - b.x).toFixed(2) }; });
  check(r.heel > 0 && r.st === 'down', '① 하이힐 킥: 붙은 적을 걷어차 넘어뜨림', r);
  await page.screenshot({ path: `${SP}/pearl_skills_heel.png` });
  // ② 목 조르기 처형: 다 죽어 가는 적을 휘감아 당기면 머리가 떨어짐 + 골드
  r = await ev(async () => { const g = window.__game, b = g.bot; T.setup({ neck: true }); const e = T.spawn('grunt', 1.4); e.hp = e.maxHp * .3; const s0 = g.run?.scrap ?? 0; b.comboIdx = 2; await T.wait(4, () => e.dead, () => { T.calm(e); if (!e.dead) e.hp = Math.min(e.hp, e.maxHp * .3); }); return { neck: b.skillLog.neck, dead: e.dead, head: e.parts.head.alive, gold: (g.run?.scrap ?? 0) - s0 }; });
  check(r.neck > 0 && r.dead && !r.head, '② 목 조르기 처형: 머리를 뜯어냄', r);
  await ev(() => window.__T.wait(.4)); await page.screenshot({ path: `${SP}/pearl_skills_neck.png` });
  await page.keyboard.press('Backquote');   // 무기방 옵션 창 접기 (스크린샷이 가리지 않게)
  // ②-b [pqchoke] 무기방 처형 연출: 감기(발끝 들림·팽팽한 채찍) → 조이기 → 뜯기 — 단계마다 스크린샷 out/pearl_choke_1~3.png
  r = await ev(async () => { const g = window.__game, b = g.bot; T.setup({ neck: true }); g.player.x = b.x - 4; g.player.x = b.x - 2.5; g.player.z = b.z + 1.2; const e = T.spawn('grunt', 1.6); e.hp = e.maxHp * .3; b.comboIdx = 2; b.facing = 1;
    await T.wait(4, () => !!b.choke, () => { T.calm(e); if (!e.dead) e.hp = Math.min(e.hp, e.maxHp * .3); });
    window.__ck = { e, b }; return { staged: !!b.choke, log: b.stageLog || 0 }; });
  check(r.staged, '②-b [pqchoke] 무기방에선 처형 연출로 들어감', r);
  for (const [t, n] of [[.3, 1], [.75, 2], [1.08, 3]]) {
    await ev(t => window.__T.wait(9, () => !window.__ck.b.choke || window.__ck.b.choke.t >= t), t);
    if (n < 3) r = await ev(() => { const { e, b } = window.__ck, R = b.rope.p, L = R[R.length - 6]; const hm = e.partMatrix('head', e.rootMatrix(new Float32Array(16)), new Float32Array(16)); return { t: +(b.choke?.t ?? -1).toFixed(2), lift: +(e.y - window.__game.floorAt(e.x, e.z)).toFixed(2), gap: +Math.hypot(L[0] - hm[12], L[1] - hm[13], L[2] - hm[14]).toFixed(2), head: e.parts.head.alive, dist: +(e.x - b.x).toFixed(2) }; });
    await page.screenshot({ path: `${SP}/pearl_choke_${n}.png` });
    if (n === 1) check(r.lift > .1 && r.gap < .25 && r.head, '②-b 감기: 적 발끝이 들리고 채찍이 목까지 팽팽', r);
  }
  r = await ev(() => { const { e, b } = window.__ck; return { dead: e.dead, head: e.parts.head.alive, done: !b.choke, neck: b.skillLog.neck }; });
  check(r.dead && !r.head, '②-b 뜯기: 머리를 뽑음', r);
  await ev(() => window.__T.wait(1)); r = await ev(() => ({ done: !window.__game.bot.choke, st: window.__game.bot.state }));
  check(r.done, '②-b 연출이 끝나면 펄리수가 다시 움직임', r);
  if (process.env.HQ) {   // 고품질: 연타 도중 장면
    await ev(async () => { const g = window.__game, b = g.bot; T.setup({ flurry: true }); g.player.x = b.x - 2.5; g.player.z = b.z + 1.5; b.facing = 1; const e = T.spawn('brute', 1.6); e.hp = e.maxHp = 400; await T.wait(4, () => b.attack?.key === 'pqFlurry', () => T.calm(e)); await T.wait(.6, null, () => T.calm(e)); });
    await page.screenshot({ path: `${SP}/pearl_flurry_mid.png` });
  }
  // ⑤ [pqflurry] 오호호호호!! 채찍 난타 (무기방): 웃음 글씨 · 여러 번 맞음 · 끝에 넘어뜨림
  r = await ev(async () => { const g = window.__game, b = g.bot; T.setup({ flurry: true }); g.player.x = b.x - 2.5; g.player.z = b.z + 1.2; b.facing = 1; const e = T.spawn('brute', 1.6); e.hp = e.maxHp = 400; let hits = 0, last = e.hp, laugh = false, down = false;
    await T.wait(4, () => b.attack?.key === 'pqFlurry', () => T.calm(e));
    const started = b.attack?.key === 'pqFlurry';
    await T.wait(2.4, () => !b.attack || b.attack.key !== 'pqFlurry', () => { T.calm(e); if (e.hp < last) { hits++; last = e.hp; } if (document.querySelector('.laugh')) laugh = true; if (e.state === 'down') down = true; });
    await T.wait(.3, null, () => { if (e.state === 'down') down = true; });
    return { started, n: b.skillLog.flurry || 0, hits, laugh, down }; });
  check(r.started && r.hits >= 5 && r.laugh && r.down, '⑤ [pqflurry] 오호호호호!! 채찍 난타: 여러 번 맞히고 끝에 넘어뜨림', r);
  await page.screenshot({ path: `${SP}/pearl_flurry.png` });
  // ③ 채찍 내동댕이: 멀쩡한 적을 당겨 뒤로 넘김 → 뒤에 선 적을 덮침
  r = await ev(async () => { const g = window.__game, b = g.bot; T.setup({ fling: true }); b.facing = 1; const e = T.spawn('grunt', 1.4); const backs = [T.spawn('grunt', -1.3, .2), T.spawn('grunt', -2.3, -.2), T.spawn('grunt', -3.3, .1)], back = { hp: 0, maxHp: 1 }; b.comboIdx = 2; let maxY = 0, crossed = false;
    await T.wait(4, () => b.skillLog.fling > 0 && e.state === 'down' && e.grounded && crossed, () => { T.calm(e, ...backs); b.facing = 1; maxY = Math.max(maxY, e.y - e.groundY); if (e.x < b.x) crossed = true; });
    return { fling: b.skillLog.fling, maxY: +maxY.toFixed(2), crossed, ex: +(e.x - b.x).toFixed(2), backHit: backs.filter(o => o.hp < o.maxHp || o.state === 'down').length }; });
  check(r.fling > 0 && r.crossed && r.maxY > 1, '③ 채찍 내동댕이: 머리 위로 넘겨 뒤로 패대기', r);
  check(r.backHit > 0, '③ 패대기친 몸이 뒤의 적을 덮침', r);
  // ④ 방전: 셋 이상에 둘러싸이면 전기 바닥 (주인공은 안 맞음)
  r = await ev(async () => { const g = window.__game, b = g.bot, p = g.player; T.setup({ nova: true }); b.novaCd = 0; const es = [T.spawn('grunt', .9), T.spawn('grunt', -.9), T.spawn('grunt', 1.5, .3), T.spawn('grunt', -1.4, -.3)]; for (const e of es) e.hp = e.maxHp; const hp0 = es.reduce((s, e) => s + e.hp, 0);
    p.x = b.x + .3; p.z = b.z; const php = p.hp; let shocked = 0;
    await T.wait(3, null, () => { T.calm(...es); p.x = b.x + .3; p.z = b.z; if (es.some(e => e.shockT > 0)) shocked++; });
    return { nova: b.skillLog.nova, shocked, dmg: Math.round(hp0 - es.reduce((s, e) => s + Math.max(0, e.hp), 0)), heroHurt: p.hp < php }; });
  check(r.nova > 0 && r.shocked > 0 && r.dmg > 10, '④ 방전: 주변 적 감전', r);
  check(!r.heroHurt, '④ 방전은 주인공을 안 다치게 함', r);
  await page.screenshot({ path: `${SP}/pearl_skills_nova.png` });
  console.log(errs.length ? '오류: ' + errs.join(' | ') : '페이지 오류 없음');
  console.log(fails.length ? '실패:\n- ' + fails.join('\n- ') : '통과');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
