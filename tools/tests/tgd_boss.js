// [tgdragon] 최종 보스 트리플 골든 드래곤 (2026-12-05, js/boss_dragon.js): 무기방에서 단계별 확인
//  등장 → 하늘(브레스·불덩이·급강하, 몸은 거의 안 다침) → 떨어지는 폭탄 드럼통을 던져 날개 맞힘 → 추락·멍함(크게 다침)
//  → 땅 싸움(몸통 armor배, 아래 머리 고통 → 휘청·주저앉음) → 격노(포효·리자드맨·다시 날아오름·황금 폭포) → 죽음
//  스크린샷 out/tgd_*.jpg (HQ=1 이면 고품질 화면)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(async () => {
    const g = window.__game;
    window.__T = {
      clear() { const p = g.player; if (p.state !== 'idle') p.setState('idle'); p.x = 14; p.z = .6; p.y = g.floorAt(14, .6); p.vx = p.vz = 0; p.facing = 1; p.weapon = null; p.carry = null; p.hp = p.maxHp; p.invuln = 0; g.tgLog = {}; g.bot.x = -60; },
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      drg() { return g.enemies.find(e => e.def?.tgd && !e.dead); },
    };
  });
  const shot = async (name, condSrc, sec = 10) => {
    const ok = await ev(async ({ src, sec }) => { const g = window.__game; const f = new Function('g', 'p', 'd', 'return (' + src + ')'); const r = await window.__T.wait(sec, () => f(g, g.player, window.__T.drg()), () => { g.player.hp = g.player.maxHp; }); if (r) g.running = false; return r; }, { src: condSrc, sec });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SP}/tgd_${name}.jpg`, type: 'jpeg', quality: 80 });
    await ev(() => { window.__game.running = true; });
    return ok;
  };
  let r;
  console.log('\n[등장 · 하늘]');
  await ev(() => { window.__T.clear(); window.__game.labTgd(false); });
  check(await shot('intro', "d && d.tg.ph === 'intro' && d.tg.t > 1", 5), '등장: 위에서 내려옴');
  r = await ev(async () => { const g = window.__game, T = window.__T; const d = T.drg(); const seen = new Set();
    const L = { tgBreath: 'breath', tgFireball: 'fireball', tgSwoop: 'swoop' }, add = () => { for (const k in L) if (g.tgLog[L[k]]) seen.add(k); };   // 짧은 공격은 프레임 표본에서 빠질 수 있어 횟수 기록도 봄
    await T.wait(30, () => (add(), ['tgBreath', 'tgFireball', 'tgSwoop'].every(k => seen.has(k))) && (g.tgLog.drum || 0) > 0, () => { g.player.hp = g.player.maxHp; if (d.attack) seen.add(d.attack.key); });
    return { seen: [...seen], log: g.tgLog, ph: d.tg.ph, y: d.y - g.floorAt(d.x, .6), hp: d.hp, max: d.maxHp, boss: d.isBoss }; });
  console.log(JSON.stringify(r));
  check(r.ph === 'sky' && r.y > .6, `하늘에 떠 있음 (${r.ph}, 높이 ${r.y.toFixed(1)})`);
  check(['tgBreath', 'tgFireball', 'tgSwoop'].every(k => r.seen.includes(k)), `하늘 공격 셋 (${r.seen.join(',')})`);
  check((r.log.breath || 0) + (r.log.ballBoom || 0) + (r.log.swoopHit || 0) > 0, '하늘 공격이 맞거나 터짐');
  check((r.log.drum || 0) > 0, `폭탄 드럼통이 떨어짐 (${r.log.drum || 0})`);
  check(r.boss, '보스 표시(체력바)');
  await shot('breath', "d && d.attack?.key === 'tgBreath' && d.attackPhase() === 'active' && d.attack.t > d.attack.def.startup + .5", 25);
  await shot('fireball', "d && g.tgd.balls.length >= 2", 25);
  r = await ev(async () => { const g = window.__game, C = await import('/js/combat.js'), d = window.__T.drg(), h0 = d.hp; for (let i = 0; i < 5; i++) C.applyHit(g, d, { attacker: g.player, dmg: 20, knock: 3, dir: 1, zone: 'mid' }); return { lost: h0 - d.hp, ph: d.tg.ph }; });
  check(r.lost < 20, `하늘에서는 주먹이 거의 안 들어감 (100 → ${r.lost.toFixed(1)})`);

  console.log('\n[드럼통으로 떨어뜨림]');
  r = await ev(async () => { const g = window.__game, T = window.__T, d = T.drg(), G = await import('/js/game.js');
    // [airthrow] 진짜 던지기: 드럼통을 들고 점프 → 공중에서 공격(J) 또는 잡기(L) — 하늘의 용에게 겨눠 날아감
    const P = (await import('/js/config.js')).PLAYER, p = g.player, a0 = g.tgLog.aimThrow || 0;
    for (const [i, dist] of [[0, 4], [1, 8], [2, 12]]) {
      await T.wait(.6, () => !d.attack); d.cool = 99; if (d.attack) d.endAttack();
      p.setState('idle'); p.x = d.x - dist; p.z = d.z + (i - 1) * 1.5; p.y = g.floorAt(p.x, p.z); p.facing = 1; p.carry = { kind: 'barrel' };
      p.setState('jump'); p.vy = P.jump; p.grounded = false; p.airAttacked = false; p.airDashed = false; p.doubleJumped = false;
      await T.wait(.15);
      if (i === 1) { p.airAttacked = false; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL' })); await T.wait(.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyL' })); }
      else p.buffer = .2;
      await T.wait(2.2, () => (g.tgLog.wingHit || 0) > i);
    }
    g.tgLog.jumpThrow = (g.tgLog.aimThrow || 0) - a0;
    await T.wait(4, () => d.tg.ph === 'down');
    return { ph: d.tg.ph, log: g.tgLog, grounded: d.grounded };
  });
  console.log(JSON.stringify(r.log));
  check((r.log.jumpThrow || 0) >= 3, `점프 던지기(공격·잡기 버튼)로 용에게 겨눠 던짐 (${r.log.jumpThrow || 0})`);
  check((r.log.hint || 0) > 0, `하늘 단계 안내 글씨 (${r.log.hint || 0})`);
  check((r.log.wingHit || 0) >= 3, `드럼통이 날개에 맞음 (${r.log.wingHit || 0})`);
  check(r.ph === 'down', `추락해서 멍함 (${r.ph})`);
  await shot('down', "d && d.tg.ph === 'down'", 3);
  r = await ev(async () => { const g = window.__game, C = await import('/js/combat.js'), d = window.__T.drg(), h0 = d.hp; C.applyHit(g, d, { attacker: g.player, dmg: 20, knock: 3, dir: 1, zone: 'mid' }); return { lost: h0 - d.hp, state: d.state }; });
  check(r.lost > 25, `멍할 때는 크게 들어감 (20 → ${r.lost.toFixed(1)})`);

  console.log('\n[땅 싸움 · 아래 머리]');
  r = await ev(async () => { const g = window.__game, T = window.__T, d = T.drg(); await T.wait(8, () => d.tg.ph === 'ground', () => { g.player.hp = g.player.maxHp; }); return d.tg.ph; });
  check(r === 'ground', `일어나 땅 싸움 (${r})`);
  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'), d = T.drg(), p = g.player;
    d.cool = 99; if (d.attack) d.endAttack();
    p.x = d.x - d.facing * 6; p.z = d.z; p.y = g.floorAt(p.x, p.z); const h0 = d.hp; C.applyHit(g, d, { attacker: p, dmg: 20, knock: 3, dir: d.facing, zone: 'mid' }); const far = h0 - d.hp;
    p.x = d.x + d.facing * 2; const h1 = d.hp; C.applyHit(g, d, { attacker: p, dmg: 20, knock: 3, dir: -d.facing, zone: 'mid' }); const near = h1 - d.hp;
    const st = d.state; let pains = 0;
    for (let i = 0; i < 20 && d.tg.ph === 'ground'; i++) { C.applyHit(g, d, { attacker: p, dmg: 20, knock: 3, dir: -d.facing, zone: 'mid' }); }
    return { far, near, st, ph: d.tg.ph, log: g.tgLog };
  });
  console.log(JSON.stringify(r));
  check(r.far < 8, `뒤·멀리서는 비늘에 막힘 (20 → ${r.far.toFixed(1)})`);
  check(r.near >= 18, `아래 머리는 다 들어감 (20 → ${r.near.toFixed(1)})`);
  check(r.st !== 'hurt' && r.st !== 'ko', `슈퍼아머 (${r.st})`);
  check(r.ph === 'stagger' || r.ph === 'collapse', `고통이 쌓이면 휘청 (${r.ph})`);
  await shot('stagger', "d && (d.tg.ph === 'stagger' || d.tg.ph === 'collapse')", 2);
  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'), d = T.drg(), p = g.player;
    for (let n = 0; n < 6 && d.tg.ph !== 'collapse'; n++) { await T.wait(4, () => d.tg.ph === 'ground'); d.cool = 99; if (d.attack) d.endAttack(); p.x = d.x + d.facing * 2; p.z = d.z; for (let i = 0; i < 20 && d.tg.ph === 'ground'; i++) C.applyHit(g, d, { attacker: p, dmg: 15, knock: 1, dir: -d.facing, zone: 'mid' }); if (d.tg.raged) break; }
    return { ph: d.tg.ph, pains: d.tg.pains, raged: d.tg.raged }; });
  check(r.ph === 'collapse' || r.raged, `몇 번째 고통마다 주저앉음 (${r.ph}, 고통 ${r.pains})`);

  console.log('\n[땅 공격]');
  r = await ev(async () => { const g = window.__game, T = window.__T, d = T.drg(), p = g.player; d.hp = Math.max(d.hp, d.maxHp * .8); d.tg.raged = false; d.cool = 0;
    await T.wait(8, () => d.tg.ph === 'ground'); if (d.tg.ph !== 'ground') { d.tg.ph = 'ground'; d.tg.t = 0; }
    const seen = new Set(); let k = 0;
    await T.wait(40, () => ['tgBite', 'tgFan', 'tgSnap', 'tgTail', 'tgStomp'].filter(k => seen.has(k)).length >= 4, () => { p.hp = p.maxHp; d.hp = Math.max(d.hp, d.maxHp * .8); if (d.tg.ph !== 'ground' && d.tg.ph !== 'stagger') { d.tg.ph = 'ground'; } if (d.attack) seen.add(d.attack.key); if (!d.attack && ++k % 40 === 0) { const r = Math.random(); p.x = d.x + (r < .3 ? -d.facing * 2.5 : d.facing * (r < .6 ? 2 : 4.5)); p.z = d.z; } });
    return { seen: [...seen], log: g.tgLog }; });
  console.log(JSON.stringify(r));
  check(r.seen.length >= 4, `땅 공격 여럿 (${r.seen.join(',')})`);
  await shot('fan', "d && d.attack?.key === 'tgFan' && d.attackPhase() === 'active'", 15);

  console.log('\n[격노]');
  r = await ev(async () => { const g = window.__game, T = window.__T, d = T.drg(); g.tgLog = {}; T.clear(); d.x = 19; d.facing = -1; d.hp = d.maxHp * .52; if (d.tg.ph !== 'ground') { d.tg.ph = 'ground'; } d.cool = 0;
    const C = await import('/js/combat.js'); C.applyHit(g, d, { attacker: g.player, dmg: 200, knock: 1, dir: 1, zone: 'mid', explosion: true });
    await T.wait(10, () => d.tg.ph === 'sky2' && (g.tgLog.goldfall || 0) > 0, () => { g.player.hp = g.player.maxHp; });
    const lz = g.enemies.filter(e => e.def?.lz && !e.dead).length;
    return { raged: d.tg.raged, ph: d.tg.ph, log: g.tgLog, lz }; });
  console.log(JSON.stringify(r));
  check(r.raged && (r.log.roar || 0) > 0, '격노 포효');
  check(r.lz > 0, `리자드맨 호출 (${r.lz})`);
  check(r.ph === 'sky2', `다시 날아오름 (${r.ph})`);
  check((r.log.goldfall || 0) > 0, '녹은 황금 폭포');
  await shot('gold', "g.tgd.falls.some(f => f.t > 1.4)", 8);

  console.log('\n[죽음]');
  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'), d = T.drg(); d.tg.ph = 'down'; d.tg.t = 0; d.hp = 30;
    C.applyHit(g, d, { attacker: g.player, dmg: 60, knock: 3, dir: 1, zone: 'mid' }); await T.wait(2.5);
    return { dead: d.dead, coins: g.items.filter(i => i.kind === 'scrap' && !i.remove).length }; });
  check(r.dead, '쓰러짐');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SP}/tgd_death.jpg`, type: 'jpeg', quality: 80 });

  console.log('\n[무기방 키]');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Delete', key: 'Delete' })); await T.wait(.3); const a = !!T.drg(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Delete', key: 'Delete', shiftKey: true })); await T.wait(.3); const d = T.drg(); return { a, ph: d?.tg.ph, hp: d && d.hp / d.maxHp }; });
  check(r.a && r.ph === 'ground', `Delete 소환 · Shift+Delete 땅·격노 시험 (${r.ph})`);

  console.log(errs.length ? '\nERRORS:\n' + errs.slice(0, 8).join('\n') : '\n오류 없음');
  console.log(fails.length ? `\nFAIL ${fails.length}: ` + fails.join(' | ') : '\nALL OK');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
