// [foevar] 육포 공장 적 패턴 다양화 (2026-12-09, 기획 docs/plans/factory_foes_variety.md) — 무기방에서 새 행동이 실제로 나오는지 확인
//  A 테마 웨이브(표 검사: 테마 표시·돼지 비율·웨이브마다 돼지 4마리 이상)
//  B 매달리기 예고(물기보다 긴 예고) · 도살꾼 도약 + 착지 주황 고리
//  C ① 갈고리에 끌려오면 도살꾼이 달려듦 ② 돼지 사냥: 사슬에 묶임 → 호루라기 → 일렬 돌격 (조련사를 먼저 잡으면 흩어짐) ③ 매달린 주인공에게 도살꾼 도약
//  D 시체 뜯어먹는 돼지 — 죽은 몸이 흩어진 살덩이 조각(gibs)을 뜯어먹음 (때리면 '식사 방해' 골드)
//  스크린샷 out/foevar_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(async () => {
    const g = window.__game, C = await import('./js/config.js'), FF = await import('./js/factory_foes.js');
    window.__C = C; window.__FF = FF;
    window.__T = {
      clear() { for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); } g.foeShots = []; g.foeLog = {}; const p = g.player; p.latchers = []; if (p.state !== 'idle') p.setState('idle'); p.x = 14; p.z = .6; p.vx = p.vz = 0; p.facing = 1; p.weapon = null; p.grabbing = null; g.lab.count = 0; g.lab.attack = true; },
      set(name) { const L = g.lab, S = FF.LAB_FOE_SETS, i = S.findIndex(s => s.name.startsWith(name)); L.foeSet = i - 1; window.__T.clear(); return FF.labSpawnFoes(g); },
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
    };
    g.foeShow = false; g.bot.x = -60; g.bot.hidden = true; g.bot.koT = 1e9; g.bot.setState('ko');
  });
  const snap = async name => { await ev(() => { window.__game.running = false; }); await page.waitForTimeout(200); await page.screenshot({ path: `${SP}/foevar_${name}.png` }); await ev(() => { window.__game.running = true; }); };

  // ============ A 테마 웨이브 표
  console.log('\n[A 테마 웨이브]');
  let r = await ev(() => {
    const W = window.__C.FACTORY_WAVES; let pigs = 0, all = 0, bad = [], themes = {};
    W.forEach((tier, ti) => tier.forEach((v, vi) => v.forEach((w, wi) => {
      const m = w.filter(k => k[0] === '#'), list = w.filter(k => k[0] !== '#'), np = list.filter(k => k === 'humanpig').length;
      if (m.length !== 1) bad.push(`${ti}/${vi}/${wi} 표시 ${m.length}`);
      if (np < 4) bad.push(`${ti}/${vi}/${wi} 돼지 ${np}`);
      themes[m[0]] = (themes[m[0]] || 0) + 1; pigs += np; all += list.length;
    })));
    return { share: +(pigs / all).toFixed(2), bad, themes };
  });
  console.log('  ', JSON.stringify(r));
  check(!r.bad.length, '웨이브마다 테마 표시 하나 + 돼지 4마리 이상');
  check(r.share <= .8, `돼지 비율 ${r.share} (예전 약 0.8 — 웨이브 크기는 예전과 같게, 돼지 공격 비중은 행동(사슬·먹기)으로 줄임)`);
  check(Object.keys(r.themes).length === 5, '테마 다섯 가지가 모두 쓰임');

  // ============ B 매달리기 예고
  console.log('\n[B 매달리기 예고]');
  r = await ev(() => { const A = window.__C.ATTACKS; return { bite: A.eBite.startup, latch: A.eLatch.startup }; });
  check(r.latch - r.bite >= .15 - 1e-6, `매달리기 예고가 물기보다 김 (${r.bite} → ${r.latch})`);

  // ============ C② 돼지 사냥: 사슬 → 호루라기 → 일렬 돌격
  console.log('\n[C② 돼지 사냥]');
  await ev(() => { window.__C.FACTORY_FOES.pig.stampede.chance = 1; window.__T.set('돼지 사냥'); });
  r = await ev(async () => {
    const g = window.__game, p = g.player, T = window.__T, H = window.__C.FACTORY_FOES.handler.leash; let maxLeash = 0, attacksWhileLeashed = 0, far = 0;
    await T.wait(10, () => g.foeLog.roar >= 1, () => {
      const h = g.enemies.find(e => e.type === 'handler'), held = g.enemies.filter(e => e.leash && !e.dead);
      maxLeash = Math.max(maxLeash, held.length);
      for (const e of held) { if (e.state === 'attack') attacksWhileLeashed++; if (h && Math.hypot(e.x - h.x, e.z - h.z) > H.len + .5) far++; }
    });
    return { maxLeash, attacksWhileLeashed, far, roar: g.foeLog.roar || 0, leashLeft: g.enemies.filter(e => e.leash && !e.dead).length };
  });
  console.log('  ', JSON.stringify(r));
  check(r.maxLeash >= 3, `조련사가 돼지를 사슬에 묶음 (${r.maxLeash}마리)`);
  check(r.attacksWhileLeashed === 0, '묶인 돼지는 공격하지 않음');
  check(r.far === 0, '묶인 돼지는 사슬 길이 안에 있음');
  check(r.roar >= 1 && r.leashLeft === 0, '가까이 오면 호루라기로 풀어 줌');
  await ev(async () => { const g = window.__game; await window.__T.wait(3, () => (g.foeLog.stampPaw || 0) >= 1); });
  await snap('stampede_form');
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(5, () => (g.foeLog.stampRun || 0) >= 2); return { stampede: g.foeLog.stampede || 0, paw: g.foeLog.stampPaw || 0, run: g.foeLog.stampRun || 0 }; });
  console.log('  ', JSON.stringify(r));
  check(r.stampede >= 1 && r.paw >= 1 && r.run >= 2, '호루라기 뒤 일렬로 서서 땅 긁기 → 차례로 돌격');
  // 옆으로 비키면 빗나감: 땅 긁기 동안 주인공을 줄에서 1.6 m 옮김
  await ev(() => { window.__C.FACTORY_FOES.pig.stampede.chance = 1; window.__T.set('돼지 사냥'); });
  r = await ev(async () => {
    const g = window.__game, p = g.player, T = window.__T, S = window.__C.FACTORY_FOES.pig.stampede;
    const ok = await T.wait(18, () => g.foeLog.stampPaw >= 1);
    const ln = g.enemies.find(e => e.stamp)?.stamp.line; if (!ok || !ln) return { ok: false };
    const hp0 = p.hp; let maxHp = p.hp;
    await T.wait(S.paw + S.gap * 5 + S.run, null, () => { p.z = ln.z + (ln.z > 0 ? -1.6 : 1.6); p.vz = 0; p.x = p.x; p.hp = Math.max(p.hp, 1); maxHp = Math.min(maxHp, p.hp); });
    const lunge = (g.foeLog.lunge || 0), hit = g.foeLog.stampHit || 0;   // 일렬 돌격이 맞힌 것만 (돌격이 끝난 돼지의 보통 공격은 뺌)
    return { ok: true, lunge, hit, run: g.foeLog.stampRun || 0, lz: +ln.z.toFixed(2), pz: +p.z.toFixed(2), lat: g.foeLog.latch || 0 };
  });
  console.log('  ', JSON.stringify(r));
  check(r.ok && r.run >= 1 && r.hit === 0, '일렬 돌격은 옆으로 비키면 빗나감');
  // 조련사를 먼저 잡으면 흩어짐
  await ev(() => window.__T.set('돼지 사냥'));
  r = await ev(async () => {
    const g = window.__game, p = g.player, T = window.__T;
    await T.wait(4, () => g.enemies.filter(e => e.leash).length >= 3);
    await window.__game.running; await T.wait(.1);
    const h = g.enemies.find(e => e.type === 'handler');
    const { applyHit } = await import('./js/combat.js');
    applyHit(g, h, { attacker: p, dmg: 9999, knock: 1, dir: 1, zone: 'mid' });
    await T.wait(.5);
    return { scatter: g.foeLog.scatter || 0, left: g.enemies.filter(e => e.leash && !e.dead).length };
  });
  console.log('  ', JSON.stringify(r));
  check(r.scatter >= 3 && r.left === 0, '조련사를 먼저 잡으면 묶인 돼지가 흩어짐');

  // ============ B 도살꾼 도약 + 착지 고리
  console.log('\n[B 도살 반 — 도약]');
  await ev(() => window.__T.set('도살 반'));
  r = await ev(async () => { const g = window.__game, T = window.__T; let mark = 0; await T.wait(24, () => (g.foeLog.leap || 0) >= 2, () => { if (g.foeShots.some(s => s.kind === 'mark')) mark++; }); return { leap: g.foeLog.leap || 0, mark, left: g.foeShots.filter(s => s.kind === 'mark').length }; });
  console.log('  ', JSON.stringify(r));
  check(r.leap >= 1, `도살꾼이 도약 내려찍기를 씀 (24초 안에 ${r.leap}번)`);
  check(r.mark > 0, '도약 착지 자리에 주황 고리 예고');
  await ev(() => { const g = window.__game; window.__T.set('도살 반'); for (const e of g.enemies) if (e.type === 'humanpig') { e.dead = true; e.remove = true; } });   // 고리가 잘 보이게 돼지는 뺌
  await ev(async () => { const g = window.__game; await window.__T.wait(8, () => g.foeShots.some(s => s.kind === 'mark' && s.atk && s.atk.t > .25)); });
  await snap('leap_mark');

  // ============ C① 갈고리 → 도살꾼 달려듦
  console.log('\n[C① 갈고리 → 도살꾼]');
  await ev(() => { const g = window.__game; window.__C.FACTORY_FOES.skinner.hook.chance = 1; window.__C.FACTORY_FOES.cannibal.combo.radius = 30; window.__C.FACTORY_FOES.skinner.cleaver.enemyDmg0 = window.__C.FACTORY_FOES.skinner.cleaver.enemyDmg; window.__C.FACTORY_FOES.skinner.cleaver.enemyDmg = 0; window.__C.FACTORY_FOES.skinner.cleaver.sever0 = window.__C.FACTORY_FOES.skinner.cleaver.sever; window.__C.FACTORY_FOES.skinner.cleaver.sever = 0; window.__T.set('갈고리 매복'); for (const e of g.enemies) { if (e.type === 'humanpig') { e.dead = true; e.remove = true; } if (e.type === 'cannibal') e.hp = e.maxHp = 9999; } });   // 돼지는 빼고 해체꾼·도살꾼만 (도살꾼은 빗나간 식칼에 죽지 않게)
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T; const cw = g.enemies.filter(e => e.type === 'cannibal').map(e => [e, e.weapon]); await T.wait(30, () => (g.foeLog.comboRush || 0) >= 1 && (g.foeLog.comboFlurry || 0) >= 1, () => { if (p.hp < p.maxHp * .5) p.hp = p.maxHp; for (const [e, w] of cw) if (!e.weapon && w) e.weapon = w; });   // 넘어지며 칼을 떨어뜨려도 다시 쥐여 줌 (시험은 연계만 봄)
    return { hook: g.foeLog.hook || 0, hookHit: g.foeLog.hookHit || 0, hookPull: g.foeLog.hookPull || 0, rush: g.foeLog.comboRush || 0, none: g.foeLog.comboNone || 0, flurry: g.foeLog.comboFlurry || 0, can: g.enemies.filter(e => e.type === "cannibal" && !e.dead).map(e => [e.weapon?.type, e.state, +(e.x - p.x).toFixed(1)]) }; });
  console.log('  ', JSON.stringify(r));
  check(r.hookPull >= 1 && r.rush >= 1, '갈고리에 끌려오면 도살꾼이 달려듦');
  check(r.flurry >= 1, '달려든 도살꾼이 난도질');
  await ev(() => { window.__C.FACTORY_FOES.skinner.hook.chance = .8; window.__C.FACTORY_FOES.cannibal.combo.radius = 8; const K = window.__C.FACTORY_FOES.skinner.cleaver; K.enemyDmg = K.enemyDmg0; K.sever = K.sever0; });   // 시험 동안만 반경을 넓힘 (해체꾼이 도살꾼 반대쪽으로 끌면 8 m 밖)

  // ============ C③ 매달림 → 도살꾼 도약
  console.log('\n[C③ 매달림 → 도약]');
  await ev(() => { window.__C.FACTORY_FOES.pig.latch.chance = 1; window.__T.set('매달린 돼지'); });
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(30, () => (g.foeLog.latchLeap || 0) >= 1); return { latch: g.foeLog.latch || 0, latchLeap: g.foeLog.latchLeap || 0 }; });
  console.log('  ', JSON.stringify(r));
  check(r.latch >= 1 && r.latchLeap >= 1, '돼지가 매달려 있으면 도살꾼이 도약을 노림');
  await ev(() => { window.__C.FACTORY_FOES.pig.latch.chance = .55; });

  // ============ D 시체 뜯어먹기
  console.log('\n[D 시체 뜯어먹기]');
  await ev(() => { window.__C.FACTORY_FOES.pig.eat.chance = 1; window.__T.set('시체 뜯어먹는'); });
  r = await ev(async () => { const g = window.__game, T = window.__T; const ok = await T.wait(14, () => g.enemies.some(e => e.eating)); return { ok, eat: g.foeLog.eat || 0, corpses: g.gibs.list.filter(c => c.rest).length }; });
  console.log('  ', JSON.stringify(r));
  check(r.ok && r.eat >= 1, `돼지가 시체를 뜯어먹음 (시체 ${r.corpses})`);
  await snap('pig_eat');
  r = await ev(async () => {
    const g = window.__game, p = g.player, e = g.enemies.find(e => e.eating), s0 = g.run.scrap;
    const { applyHit } = await import('./js/combat.js');
    applyHit(g, e, { attacker: p, dmg: 2, knock: 1, dir: 1, zone: 'mid' });
    return { feast: g.foeLog.feastHit || 0, gold: g.run.scrap - s0, still: e.eating };
  });
  console.log('  ', JSON.stringify(r));
  check(r.feast === 1 && r.gold > 0 && !r.still, `먹는 돼지를 때리면 식사 방해 골드 (+${r.gold})`);
  r = await ev(async () => { const g = window.__game, T = window.__T; let maxE = 0; await T.wait(10, null, () => { maxE = Math.max(maxE, g.enemies.filter(e => e.eatOn).length); }); return { maxE }; });
  check(r.maxE <= 2, `동시에 먹는 돼지 최대 2 (${r.maxE})`);

  check(!errs.length, 'errors ' + (errs.join(' | ') || 'none'));
  console.log(fails.length ? `FAIL: ${fails.join(' / ')}` : 'PASS');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
