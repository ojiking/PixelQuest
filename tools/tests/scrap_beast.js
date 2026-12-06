// [beast] 고철 짐승 (2026-12-05, js/scrap_beast.js): 무기방에서 세워 놓고 행동·난전 규칙 확인
//  쌍기관총(주인공 명중) · 유도 미사일 → 폭발 · 발 구르기 · 범퍼 돌진 · 슈퍼아머(넘어지지 않음) · 들 수 없음
//  난전: 짐승 공격이 다른 적도 맞힘 → 맞은 적이 짐승을 노리고 때림 · 등 연료통 폭발 · 쓰러지면 폭발 · 무기방 Insert / Shift+Insert · 스크린샷 out/beast_*.jpg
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
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(async () => {
    const g = window.__game;
    window.__T = {
      clear(attack = true) { for (const a of g.actors) if (a.team !== 'hero' || a.rpRidden) { a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); } const p = g.player; if (p.rpRide) { p.rpRide = null; p.seated = null; } if (p.state !== 'idle') p.setState('idle'); p.x = 14; p.z = .6; p.y = g.floorAt(14, .6); p.vx = p.vz = 0; p.facing = 1; p.weapon = null; p.grabbing = null; p.carry = null; p.hp = p.maxHp; p.invuln = 0; p.hitstun = 0; p.rpHeldBy = null; g.lab.count = 0; g.lab.attack = attack; g.rpLog = {}; g.bot.x = -60; },
      spawn(type, dx, dz = 0, o = {}) { const p = g.player, e = g.spawnEnemy(type, dx > 0 ? 1 : -1); e.x = p.x + dx; e.z = p.z + dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = dx > 0 ? -1 : 1; e.entered = true; if (e.def?.beast) { e.bsEntryDone = true; e.bsDecoyT = 1e9; } Object.assign(e, o); return e; },   // [beastdrop] 자리를 정해 세우는 시험은 천장 등장·미끼 적을 끔
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      redStains(x, z, r = 1.2) { const st = g.stains; if (!st?.sample) return 0; let s = 0; for (let dx = -r; dx <= r; dx += .2) for (let dz = -r * .6; dz <= r * .6; dz += .2) s += st.sample(x + dx, g.floorAt(x + dx, z + dz), z + dz) || 0; return s; },
    };
  });
  const shot = async (name, condSrc, sec = 10) => {   // 조건이 맞는 순간 멈추고 찍음
    const ok = await ev(async ({ src, sec }) => { const g = window.__game; const f = new Function('g', 'p', 'return (' + src + ')'); const r = await window.__T.wait(sec, () => f(g, g.player)); if (r) g.running = false; return r; }, { src: condSrc, sec });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SP}/beast_${name}.jpg`, type: 'jpeg', quality: 80 });
    await ev(() => { window.__game.running = true; });
    return ok;
  };
  const L = () => ev(() => window.__game.bsLog || {});
  let r;
  console.log('\n[beastdrop/beastdecoy] 화면 가운데 천장 등장 · 미끼 적 우선 공격');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); g.player.x = g.camX - 5;
    const e = T.spawn('scrap_beast', 6, 0, { bsEntryDone: false, bsDecoyT: undefined }); const out = { x0: null };
    await T.wait(.3); out.hidden = e.hidden; out.x0 = +(e.x - g.camX).toFixed(2);
    await T.wait(5, () => e.bsEntryDone); out.done = !!e.bsEntryDone; out.land = g.bsLog?.landing || 0;
    const tg = { hero: 0, decoy: 0 }; let maxOff = 0;
    await T.wait(18, null, () => { g.player.hp = g.player.maxHp; e.hp = e.maxHp; if (e.bsTarget && !e.attack) tg[e.bsTarget.team === 'hero' ? 'hero' : e.bsTarget.bsDecoy ? 'decoy' : 'x'] = (tg[e.bsTarget.team === 'hero' ? 'hero' : e.bsTarget.bsDecoy ? 'decoy' : 'x'] || 0) + 1; maxOff = Math.max(maxOff, Math.abs(e.x - g.camX)); });
    out.tg = tg; out.decoys = g.bsLog?.decoy || 0; out.ff = g.bsLog?.ff || 0; out.maxOff = +maxOff.toFixed(2); out.vh = +g.viewHalf.toFixed(2); return out; });
  console.log('   ', JSON.stringify(r));
  check(r.hidden && Math.abs(r.x0) < .5 && r.done && r.land === 1, '화면 가운데 천장에서 숨어 있다가 떨어져 착지');
  check(r.decoys >= 3 && r.ff > 0 && r.tg.decoy > r.tg.hero, `미끼 적이 계속 나오고 짐승이 먼저 노림 (${r.decoys}마리, 노림 ${JSON.stringify(r.tg)}, 미끼 맞힘 ${r.ff})`);
  check(r.maxOff < r.vh - 2.2, `가장자리에 붙지 않음 (가운데에서 최대 ${r.maxOff} m, 화면 반폭 ${r.vh})`);
  console.log('\n[공격이 실제로 나옴]');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('scrap_beast', 6, 0); const seen = new Set();
    await T.wait(25, () => ['bsGuns', 'bsMissile'].every(k => seen.has(k)) && (g.bsLog?.boom || 0) > 0 && (g.bsLog?.bulletHit || 0) > 0, () => { g.player.hp = g.player.maxHp; e.hp = e.maxHp; if (e.attack) seen.add(e.attack.key); }); return { seen: [...seen], log: g.bsLog }; });
  check(r.seen.includes('bsGuns') && r.seen.includes('bsMissile'), `기관총·미사일 (${r.seen.join(',')})`);
  check((r.log?.bulletHit || 0) > 0, `기관총 탄이 맞음 (${r.log?.bulletHit || 0}/${r.log?.bullet || 0})`);
  check((r.log?.boom || 0) > 0, `미사일 폭발 (${r.log?.boom || 0}/${r.log?.missile || 0})`);
  // [beastnerf] 챕터 6 힘(×1.6)으로 기관총 난사 한 번을 서서 맞아도 몇 대 뒤 넘어져 빠져나옴 (예전엔 난사 전체를 맞아 150 넘게 — 순식간에 죽음)
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const p = g.player; p.x = 0; p.z = 0; p.setState('idle');
    const e = T.spawn('scrap_beast', 5, 0, { bsGunCd: 0, bsMslCd: 99, cool: 0 }); e.power = 1.6; e.facing = -1;
    let hp = p.hp, lost = 0; Object.defineProperty(p, 'hp', { get: () => hp, set: v => { if (v < hp) lost += hp - v; hp = v; }, configurable: true });
    await T.wait(5, () => e.attack?.key === 'bsGuns', () => { e.bsMslCd = 99; p.x = 0; p.z = 0; }); lost = 0; let down = false;
    await T.wait(5, () => e.attack?.key !== 'bsGuns', () => { down ||= p.state === 'down'; });
    delete p.hp; p.hp = hp; return { lost, down }; });
  check(r.down && r.lost < 35, `기관총 난사 한 번 피해 ${Math.round(r.lost)} (챕터 6 힘, 넘어져 빠져나옴 ${r.down})`);
  await ev(async () => { const g = window.__game, T = window.__T; T.clear(); T.spawn('scrap_beast', 6, 0, { bsMslCd: 0, cool: 0 }); });
  await shot('missile', "g.bs?.missiles.length >= 3", 8);
  await ev(async () => { const g = window.__game, T = window.__T; T.clear(); T.spawn('scrap_beast', 6, 0, { bsGunCd: 0, bsMslCd: 99, cool: 0 }); });
  await shot('guns', "g.enemies.some(e => e.attack?.key === 'bsGuns' && e.attackPhase() === 'active' && e.attack.t > 1.2)", 8);
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('scrap_beast', 1.6, 0, { bsGunCd: 99, bsMslCd: 99, cool: 0 }); let st = false;
    await T.wait(8, () => st, () => { g.player.hp = g.player.maxHp; e.hp = e.maxHp; if (e.attack?.key === 'bsStomp') st = true; }); return st; });
  check(r, '붙으면 발 구르기');
  await ev(async () => { const g = window.__game, T = window.__T; T.clear(); T.spawn('scrap_beast', 1.6, 0, { bsGunCd: 99, bsMslCd: 99, cool: 0 }); });
  await shot('stomp', "g.enemies.some(e => e.attack?.key === 'bsStomp' && e.attackPhase() === 'startup' && e.attack.t > .5)", 8);
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('scrap_beast', 4.5, 0, { bsGunCd: 99, bsMslCd: 99, cool: 0 }); await T.wait(.2); g.player.x = e.x - 4; g.player.z = e.z; g.player.invuln = 0; g.player.state = 'idle'; e.facing = -1; e.doAttack('bsRam'); const h0 = g.bsLog?.ramHit || 0;
    await T.wait(3, () => (g.bsLog?.ramHit || 0) > h0); return { hit: (g.bsLog?.ramHit || 0) > h0, down: g.player.state, k: e.attack?.key, ex: e.x.toFixed(2), px: g.player.x.toFixed(2), log: JSON.stringify(g.bsLog), inv: g.player.invuln }; });
  console.log('ram', JSON.stringify(r));
  check(r.hit, `범퍼 돌진이 주인공을 들이받음 (${r.down})`);

  console.log('\n[중장갑]');
  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'); T.clear(); const e = T.spawn('scrap_beast', 1.2, 0, { bsGunCd: 99, bsMslCd: 99, cool: 99 }); await T.wait(.3);
    const p = g.player; p.facing = 1; C.applyHit(g, e, { attacker: p, dmg: 20, knock: 9, dir: 1, zone: 'mid', knockdown: true, launch: 5, sever: 0 }); await T.wait(.2);
    return { state: e.state, grab: g.grabbable(p) === e, hpK: e.maxHp }; });
  check(r.state !== 'down' && r.state !== 'hurt', `세게 맞아도 넘어지지 않음 (${r.state})`);
  check(!r.grab, '번쩍 들 수 없음');
  check(r.hpK >= 340, `체력 ${r.hpK} (기본 340, 챕터 6·무기방 Insert는 ×2)`);
  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'); T.clear(); const e = T.spawn('scrap_beast', 2, 0, { bsGunCd: 99, bsMslCd: 99, cool: 99 }); e.facing = -1; await T.wait(.3);
    const p = g.player; p.x = e.x + 1.2; p.facing = -1; const hp0 = e.hp; let n = 0;
    while (!e.bsTankGone && n < 80) { e.facing = -1; p.x = e.x + 1.2; C.applyHit(g, e, { attacker: p, dmg: 8, knock: 1, dir: -1, zone: 'mid', sever: 0 }); n++; await T.wait(.05); }
    await T.wait(.3); return { gone: !!e.bsTankGone, n, lost: hp0 - e.hp, max: e.maxHp }; });
  check(r.gone, `등 연료통 폭발 (뒤에서 ${r.n}대, 체력 -${Math.round(r.lost)}/${r.max})`);

  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'); T.clear(); const e = T.spawn('scrap_beast', 3, 0, { bsGunCd: 0, bsMslCd: 99, cool: 0 });
    await T.wait(4, () => e.attack?.key === 'bsGuns' && e.attackPhase() === 'active'); const was = e.attack?.key;
    e.bsTank = 999; C.applyHit(g, e, { attacker: g.player, dmg: 5, knock: 1, dir: e.facing, zone: 'mid', sever: 0 }); await T.wait(4, null, () => { g.player.hp = g.player.maxHp; });
    return { was, gone: !!e.bsTankGone, stuck: e.state === 'attack' && !e.attack, moved: e.state }; });
  check(r.gone && !r.stuck, `공격 도중 연료통이 터져도 멈추지 않음 (${r.was} → ${r.moved})`);

  r = await ev(async () => { const g = window.__game, T = window.__T, C = await import('/js/combat.js'); T.clear(); const e = T.spawn('scrap_beast', 1.4, 0, { bsGunCd: 99, bsMslCd: 99, cool: 99 }); await T.wait(.3);
    const s0 = g.bsLog.shrug || 0, hp0 = e.hp; let n = 0;
    while ((g.bsLog.shrug || 0) === s0 && n < 20) { C.applyHit(g, e, { attacker: g.player, dmg: 12, knock: 1, dir: 1, zone: 'mid', sever: 0 }); n++; await T.wait(.08); }
    return { shrug: (g.bsLog.shrug || 0) - s0, n, per: Math.round((hp0 - e.hp) / n * 10) / 10 }; });
  check(r.shrug === 1, `연타하면 떨쳐내기 발 구르기 (${r.n}대 만에, 한 대 ${r.per} ← 12)`);

  console.log('\n[난전]');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('scrap_beast', 7, 0, { bsGunCd: 0, bsMslCd: 99, cool: 0 }); const v = T.spawn('grunt', 4, 0); v.hp = v.maxHp = 999;
    e.bsTarget = v; e.bsTargetT = g.time + 99; const p = g.player; p.x = e.x - 14; const hp0 = v.hp, b0 = e.hp;
    await T.wait(20, () => v.hp < hp0 && e.hp < b0, () => { p.hp = p.maxHp; e.bsTarget = v; e.bsTargetT = g.time + 99; if (e.hp < e.maxHp * .3) e.hp = e.maxHp; if (v.hp < hp0) { e.bsGunCd = 99; e.bsMslCd = 99; e.cool = 99; } });   // 맞힌 뒤엔 짐승을 쉬게 해서 졸개가 다가올 틈
    return { enemyHurt: v.hp < hp0, grudge: v.bsGrudge === e, beastHurt: e.hp < b0, ff: g.bsLog.ff || 0 }; });
  check(r.enemyHurt, `짐승이 다른 적도 쏨 (적 피격 ${r.ff})`);
  check(r.grudge, '맞은 적이 짐승에게 화남');
  check(r.beastHurt, '화난 적이 짐승을 때림');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('scrap_beast', 3, 0, { bsGunCd: 99, bsMslCd: 99, cool: 99 }); e.hp = 5; const d0 = g.bsLog.death || 0;
    const C = await import('/js/combat.js'); C.applyHit(g, e, { attacker: g.player, dmg: 50, knock: 3, dir: 1, zone: 'mid', sever: 0 }); await T.wait(.5); return { dead: e.dead, boom: (g.bsLog.death || 0) - d0 }; });
  check(r.dead && r.boom === 1, `쓰러지면 폭발 (${r.boom})`);

  console.log('\n[무자비]');
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('scrap_beast', 7, 0, { bsGunCd: 99, bsMslCd: 99, cool: 0 }); const v = T.spawn('grunt', 4.2, 0); v.hp = v.maxHp = 999;
    g.player.x = e.x - 12; await T.wait(.2); v.state = 'down'; v.downT = 99; v.stateT = 0; const t0 = g.bsLog.trample || 0;
    await T.wait(8, () => (g.bsLog.trample || 0) > t0, () => { g.player.hp = g.player.maxHp; if (v.state !== 'down') { v.state = 'down'; v.downT = 99; } }); return (g.bsLog.trample || 0) - t0; });
  check(r > 0, `쓰러진 몸을 찾아가 짓밟음 (${r})`);
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); const e = T.spawn('scrap_beast', 6, 0); const r0 = g.bsLog.rage || 0, m0 = g.bsLog.missile || 0; e.hp = e.maxHp * .45; let mx = 0;
    await T.wait(8, () => false, () => { g.player.hp = g.player.maxHp; mx = Math.max(mx, g.bs?.missiles.length || 0); });
    mx = { live: mx, fired: (g.bsLog.missile || 0) - m0 };
    return { rage: (g.bsLog.rage || 0) - r0, mx, bar: !document.getElementById('boss').classList.contains('hidden'), name: document.getElementById('boss-name').textContent }; });
  check(r.rage === 1, '체력 절반 아래 과열');
  check(r.mx.fired >= 6, `과열 미사일 폭격 (8초에 ${r.mx.fired}발, 동시에 ${r.mx.live}발)`);
  check(r.bar && r.name === '고철 짐승', `보스 체력바 (${r.name})`);

  console.log('\n[무기방 Insert]');
  await page.keyboard.press('Shift+Insert'); await page.waitForTimeout(400);
  r = await ev(() => { const g = window.__game; return { hp: g.enemies.find(e => e.def.beast)?.maxHp, beast: g.enemies.filter(e => e.def.beast && !e.dead).length, n: g.enemies.filter(e => !e.dead).length }; });
  check(r.beast === 1 && r.n >= 4, `Shift+Insert: 짐승 + 졸개 무리 (${r.n})`);
  check(r.hp >= 680, `무기방 짐승도 챕터 6 체력 (${r.hp})`);
  await ev(async () => { await window.__T.wait(6, null, () => { const p = window.__game.player; p.hp = p.maxHp; }); });
  await shot('brawl', 'true', 1);
  console.log('\nlog', JSON.stringify(await L()));
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
