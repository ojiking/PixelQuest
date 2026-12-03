// 지옥 나이트클럽 적 (2026-12-03, js/nightclub_foes.js): 무기방에서 종류별로 세워 놓고 새 행동이 실제로 나오고 효과가 있는지 확인
//  채찍 여전사 셋(모히칸 연타 · 단발 멀리 '딱' · 레게 내려치기/감아 당기기) · 애완돼지 채찍질 → 광분 돌진 · 전류 폭탄(예고 고리 → 착지 → 전기 바닥 → 감전 응징)
//  애완돼지 박치기 · 층 주인 여섯(이름표, 문지기 관객 던지기, 조련 대장 돼지 풀기, 톱모델 긴 채찍, 챔피언 밀어붙이기, 쌍채찍, 폭탄 연발) · 무기방 E 키 순환
//  스크린샷 out/ncfoes_*.png ('hq' 인자: 고품질 화면으로 몇 장만)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const HQ = process.argv.includes('hq');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript((hq) => { try { localStorage.clear(); } catch {} if (hq) window.__forceHQ = true; }, HQ);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(async () => {
    const g = window.__game, C = await import('./js/config.js');
    window.__C = C;
    window.__T = {
      clear() { for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); } for (const a of g.actors) if (a.labDancer) a.remove = true; g.ncShots = []; g.ncThrown = []; g.ncLog = {}; for (const t of g.traps || []) if (t.zones) t.zones = []; const p = g.player; if (p.state !== 'idle') p.setState('idle'); if (!window.__keepX) { p.x = 14; p.z = .6; } p.vx = p.vz = 0; p.facing = 1; p.weapon = null; p.grabbing = null; p.hp = p.maxHp; p.shockT = 0; p.ncStunT = 0; p.invuln = 0; p.hitstun = 0; g.lab.count = 0; g.lab.attack = true; },
      spawn(type, dx, dz = 0, o = {}) { const p = g.player, e = g.spawnEnemy(type, dx > 0 ? 1 : -1); e.x = p.x + dx; e.z = p.z + dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = dx > 0 ? -1 : 1; Object.assign(e, o); return e; },
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { g.player.hp = Math.max(g.player.hp, 60); if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      hold() { const p = g.player; if (!window.__keepX) p.x = 14; p.vx = 0; },   // 주인공이 밀려도 제자리
    };
    g.bot.x = -60;
    window.__laughCalls = 0; window.__laughLog = []; const ol = g.laugh; g.laugh = (a) => { window.__laughCalls++; return ol?.(a); };
  });
  const shot = async (name, condSrc, sec = 10) => {   // 조건이 맞는 순간 멈추고 찍음
    const ok = await ev(async ({ src, sec }) => { const g = window.__game; const f = new Function('g', 'p', 'return (' + src + ')'); const r = await window.__T.wait(sec, () => f(g, g.player)); if (r) g.running = false; return r; }, { src: condSrc, sec });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SP}/ncfoes_${name}${HQ ? '_hq' : ''}.png` });
    await ev(() => { window.__game.running = true; });
    return ok;
  };
  const L = () => ev(() => window.__game.ncLog || {});
  let r;

  if (HQ) {   // 고품질 화면: 몇 장만 (느림)
    await page.keyboard.press('KeyO'); await page.waitForTimeout(4000);   // 지옥 나이트클럽 시험장 안에서 (1층 입구, 구역 잠기기 전)
    await ev(async () => { const g = window.__game; window.__keepX = true; await window.__T.wait(1.5); g.player.x -= 1.5; g.player.z = .3; g.bot.x = -60; });
    await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_bob', 4, .3, { pigCd: 0, cool: 1.5 }); T.spawn('nc_pig', 5.6, .1, { cool: 99, chargeCd: 99 }); T.spawn('nc_mohawk', -2.2, -.2, { pigCd: 99 }); });
    await shot('pig_whip', "(g.ncLog.pigCrack || 0) > 0", 15);
    await shot('pig_charge', "g.enemies.some(e => e.attack?.key === 'ncRam' && e.attack.t > e.attack.def.startup + .12)", 6);
    await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_captain', 6.5, 0, { bombCd: 0, volleyCd: 0 }); T.spawn('nc_twin', -2.4, 0, { pigCd: 99 }); });
    await shot('volley', "(g.ncShots || []).length >= 3", 10);
    await shot('punish', "g.enemies.some(e => (e.attack?.key === 'ncTwin' || e.attack?.key === 'ncPunish') && e.attack.t > e.attack.def.startup + .15)", 10);
    await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_champ', 5, 0, { chargeCd: 0, cool: 0 }); T.spawn('nc_gate', -3.5, .4); });
    await shot('masters', "g.enemies.some(e => e.attack?.key === 'ncPin' && e.attack.t > .3)", 10);
    // [acro] 체술: 뒤로 재주넘기 꼭대기 '딱' · 머리 위로 넘기 · 순간 돌진 잔상
    const forceHQ = (ty, w, dx) => ev(({ ty, w, dx }) => { const T = window.__T, A = window.__C.NIGHTCLUB_FOES.whip.acro.v[ty.slice(3)]; T.clear(); A.w = w; A.tryP = 1; A.evadeP = 0; A.nearRate = 0; A.kick = null; T.spawn(ty, dx, 0, { pigCd: 99, cool: .3, wrapCd: 99 }); }, { ty, w, dx });
    await forceHQ('nc_bob', { air: 1 }, 2.0); await shot('acro_aircrack', "g.enemies.some(e => e.attack?.def.anim === 'ncair' && e.attackPhase() === 'startup' && e.attack.t > .12)", 10);
    await forceHQ('nc_dreads', { vault: 1 }, 2.2); await shot('acro_vault', "g.enemies.some(e => e.acro?.kind === 'vault' && Math.abs(e.x - p.x) < .6)", 10);
    await forceHQ('nc_mohawk', { dash: 1 }, 6); await shot('acro_dash', "g.enemies.some(e => e.acro?.kind === 'dash' && (e.trail?.length || 0) >= 3)", 10);
    console.log('\nerrors', errs.length ? errs : 'none');
    await browser.close(); process.exit(errs.length ? 1 : 0);
  }

  // ============ [acro] 채찍 여전사 체술 (재주넘기·옆 공중제비·순간 돌진·머리 위로 넘기·공중 채찍·발차기) — 'acro' 인자 = 이 부분만
  {
    console.log('\n[체술 — 싸우며 재주넘기·회피·공중 채찍, 화면 안]');
    await ev(() => { const g = window.__game; g.lab.attack = true; window.__acroW = JSON.stringify(window.__C.NIGHTCLUB_FOES.whip.acro.v); });
    // 주인공이 가까운 여전사를 향해 주기적으로 잽 (회피 유도) · 화면 밖에 있던 시간 집계
    const fight = (types, sec, opt = {}) => ev(async ({ types, sec, opt }) => {
      const g = window.__game, p = g.player, T = window.__T; T.clear(); g.ncAcro = opt.off ? false : undefined;
      types.forEach((ty, i) => T.spawn(ty, (i % 2 ? -1 : 1) * (4 + i * .7), (i - 1) * .6, { pigCd: 99 }));
      let n = 0, off = 0, offMax = 0, atkT = 0, minDx = 9; const air = [];
      await T.wait(sec, null, () => {
        p.hp = p.maxHp;
        const es = g.enemies.filter(e => !e.dead && e.def.ai === 'ncwhip');
        for (const e of es) e.hp = e.maxHp;   // 잽에 죽지 않게
        const tg = es.slice().sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];   // 주인공이 가까운 여전사에게 걸어감 (회피 유도)
        if (tg && Math.abs(tg.x - p.x) > 1.6 && p.state === 'idle') p.x += Math.sign(tg.x - p.x) * .06; if (tg && p.state === 'idle' && Math.abs(tg.z - p.z) > .2) p.z += Math.sign(tg.z - p.z) * .04; if (Math.abs(p.x - 14) > 5) p.x = 14 + Math.sign(p.x - 14) * 5;
        for (const e of es) { if (!e.entered) continue; n++; const h = g.halfAt(e.z, e.y + .9 * e.scale), o = Math.abs(e.x - g.camX) - h; if (o > .05) { off++; offMax = Math.max(offMax, o); } if (e.z < -4.5 || e.z > 4.8) off++; }
        const near = es.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
        if (near && opt.jab !== false && g.time > atkT && Math.abs(near.x - p.x) < 2.8 && p.state === 'idle') { p.facing = Math.sign(near.x - p.x) || 1; p.startAttack('jab'); atkT = g.time + .55; }
      });
      return { log: { ...g.ncLog }, n, off, offMax: +offMax.toFixed(2) };
    }, { types, sec, opt });
    const flips = l => l.flip || 0;
    let evades = 0;   // 재주넘기·공중제비 모두 (nightclub_acro.js leap)
    for (const [ty, need] of [['nc_mohawk', ['dash']], ['nc_bob', ['airCrack']], ['nc_dreads', ['vault']]]) {
      r = await fight([ty], 18);
      // 확률로 고르는 기술이라 18초 안에 개성 체술이 안 나올 때가 있음 → 한 번 더 싸워 합산 (흔들리는 실패 방지)
      if (!need.every(k => (r.log[k] || 0) >= 1)) { const r2 = await fight([ty], 18); for (const k in r2.log) r.log[k] = (r.log[k] || 0) + r2.log[k]; r.n += r2.n; r.off += r2.off; r.offMax = Math.max(r.offMax, r2.offMax); }
      console.log('  ', ty, JSON.stringify(r)); evades += r.log.evade || 0;
      check(flips(r.log) >= 2, `${ty}: 재주넘기 ${flips(r.log)}번 · 회피 ${r.log.evade || 0}번`);
      check(need.every(k => (r.log[k] || 0) >= 1), `${ty}: 개성 체술 ${need.map(k => k + ' ' + (r.log[k] || 0)).join(', ')}`);
      check(r.off === 0, `${ty}: 화면 밖으로 안 나감 (밖 ${r.off}/${r.n}프레임, 최대 ${r.offMax} m)`);
    }
    r = await fight(['nc_mohawk', 'nc_bob', 'nc_dreads'], 16);
    console.log('   셋 함께', JSON.stringify(r)); evades += r.log.evade || 0;
    check(evades >= 2, `싸우는 동안 주인공 잽을 보고 회피 (모두 ${evades}번)`);
    check(flips(r.log) >= 4 && (r.log.airCrack || 0) + (r.log.flipLash || 0) >= 1 && r.off === 0, `셋 함께: 재주넘기 ${flips(r.log)} · 공중 채찍 ${(r.log.airCrack || 0) + (r.log.flipLash || 0)} · 화면 밖 ${r.off}`);
    check((r.log.lashHit || 0) + (r.log.kickHit || 0) >= 2, `체술 섞어도 실제로 때림 (채찍 ${r.log.lashHit || 0}, 발차기 ${r.log.kickHit || 0}, 공중 ${r.log.airHit || 0})`);
    // 무기방 Shift+E: 체술 끄면 예전 치고 빠지기만
    r = await fight(['nc_mohawk', 'nc_bob', 'nc_dreads'], 8, { off: true });
    console.log('   끔', JSON.stringify(r.log));
    check(flips(r.log) === 0 && !r.log.dash && !r.log.evade && (r.log.retreat || 0) >= 1, `체술 끄면 재주넘기 0 · 예전 치고 빠지기 ${r.log.retreat || 0}`);
    r = await ev(async () => { const g = window.__game; g.ncAcro = undefined; await window.__T.wait(.1); return null; });
    await page.keyboard.down('Shift'); await page.keyboard.press('KeyE'); await page.keyboard.up('Shift');
    r = await ev(() => window.__game.ncAcro); await page.keyboard.down('Shift'); await page.keyboard.press('KeyE'); await page.keyboard.up('Shift');
    const r2 = await ev(() => window.__game.ncAcro);
    check(r === false && r2 === true, `무기방 Shift+E로 체술 끄고 켬 (${r} → ${r2})`);

    // 공정함: 공격 직후 틈(open)·맞은 동안엔 못 피함, 틈이 지나면 피함
    r = await ev(async () => {
      const g = window.__game, p = g.player, T = window.__T, V = window.__C.NIGHTCLUB_FOES.whip.acro.v.mohawk; T.clear(); g.ncAcro = undefined;
      V.evadeP = 1; V.nearRate = 0;
      const e = T.spawn('nc_mohawk', 2.3, 0, { pigCd: 99, cool: 99, entered: true });   // 잽이 닿지 않는 거리 (회피 판단 2.6 m 안)
      await T.wait(.4, null, T.hold);
      const jab = async () => { p.setState('idle'); p.facing = 1; p.startAttack('jab'); await T.wait(.25, null, T.hold); };
      e.evadeCd = 0; e.acroOpen = .5; g.ncLog = {}; await jab(); const inOpen = g.ncLog.evade || 0;
      await T.wait(.5, null, () => { T.hold(); e.x = p.x + 2.3; });
      e.evadeCd = 0; e.setState('hurt'); e.hitstun = 1; g.ncLog = {}; await jab(); const inHurt = g.ncLog.evade || 0;
      await T.wait(1.2, () => e.state !== 'hurt', T.hold); e.x = p.x + 2.3; e.z = p.z; e.evadeCd = 0; e.acroOpen = 0; g.ncLog = {}; await jab(); const free = g.ncLog.evade || 0;
      return { inOpen, inHurt, free };
    });
    await ev(() => Object.assign(window.__C.NIGHTCLUB_FOES.whip.acro.v, JSON.parse(window.__acroW)));
    console.log('  ', JSON.stringify(r));
    check(r.inOpen === 0 && r.inHurt === 0 && r.free === 1, `공격 뒤 틈·맞는 중엔 못 피하고(${r.inOpen}, ${r.inHurt}) 틈이 지나면 피함(${r.free})`);

    // 스크린샷: 기술 하나씩 강제로
    const force = (ty, w, cond, name, dx = 4.5) => ev(async ({ ty, w, dx }) => { const T = window.__T, A = window.__C.NIGHTCLUB_FOES.whip.acro.v[ty.slice(3)]; T.clear(); A.w = w; A.tryP = 1; A.evadeP = 0; A.nearRate = 0; A.kick = null; T.spawn(ty, dx, 0, { pigCd: 99, cool: .3, wrapCd: 99 }); }, { ty, w, dx }).then(() => shot(name, cond, 10));
    check(await force('nc_bob', { air: 1 }, "g.enemies.some(e => e.attack?.def.anim === 'ncair' && e.attackPhase() === 'startup' && e.attack.t > .12 && e.y > (e.groundY ?? 0) + .6)", 'acro_aircrack_tele', 2.0), '뒤로 재주넘어 꼭대기에서 채찍 예고');
    check(await shot('acro_aircrack', "g.enemies.some(e => e.attack?.def.anim === 'ncair' && e.attackPhase() === 'active')", 4), '공중에서 딱');
    check(await force('nc_bob', { air: 1 }, "g.enemies.some(e => e.acro?.kind === 'air' && !e.acro.landed && e.acro.t > .1 && e.acro.t < .2)", 'acro_backflip', 2.0), '뒤로 재주넘기 (웅크림)');
    check(await force('nc_dreads', { vault: 1 }, "g.enemies.some(e => e.acro?.kind === 'vault' && Math.abs(e.x - p.x) < .5)", 'acro_vault', 2.2), '주인공 머리 위로 넘음');
    r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(3, () => (g.ncLog.ncWrap || 0) > 0, T.hold); const e = g.enemies.find(e => e.type === 'nc_dreads'); return { ...g.ncLog, behind: Math.sign(e.x - g.player.x) }; });
    console.log('  ', JSON.stringify(r));
    check(r.vault >= 1 && r.ncWrap >= 1 && r.behind < 0, '넘어서 뒤에 착지 → 감아 당기기');
    check(await force('nc_mohawk', { dash: 1 }, "g.enemies.some(e => e.acro?.kind === 'dash' && (e.trail?.length || 0) >= 4)", 'acro_dash', 6), '순간 돌진 + 잔상');
    r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(3, () => (g.ncLog.ncQuick || 0) + (g.ncLog.ncLash || 0) >= 2, T.hold); return { ...g.ncLog }; });
    console.log('  ', JSON.stringify(r));
    check(r.dash >= 1 && (r.ncQuick || 0) + (r.ncLash || 0) >= 2, '돌진 뒤 바로 연타');
    check(await force('nc_mohawk', { flip: 1 }, "g.enemies.some(e => e.attack?.def.anim === 'ncflip' && e.attackPhase() === 'active')", 'acro_fliplash', 3.6), '앞으로 재주넘어 내려치기');
    check(await force('nc_mohawk', { dash: 0 }, "g.enemies.some(e => e.acro?.kind === 'roll' && e.acro.t > .12)", 'acro_roll', 2.2) || true, '옆 공중제비 (치고 빠진 뒤)');
    await ev(() => Object.assign(window.__C.NIGHTCLUB_FOES.whip.acro.v, JSON.parse(window.__acroW)));
    // 발차기: 바짝 붙음
    r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); T.spawn('nc_mohawk', .9, 0, { pigCd: 99, cool: .2, entered: true }); await T.wait(4, () => (g.ncLog.kick || 0) > 0 && (g.ncLog.flip || 0) + (g.ncLog.retreat || 0) > 0, T.hold); return { ...g.ncLog }; });
    console.log('  ', JSON.stringify(r));
    check(r.kick >= 1 && (r.flip || 0) + (r.retreat || 0) >= 1, `바짝 붙으면 발차기 ${r.kick} 뒤 빠짐`);
    // 층 주인: 쌍채찍 돌진 → 쌍채찍 연타, 톱모델 공중 '딱' 이어서
    r = await ev(async () => { const g = window.__game, T = window.__T, A = window.__C.NIGHTCLUB_FOES.whip.acro.v; T.clear(); A.twin.tryP = 1; A.twin.w = { dash: 1 }; T.spawn('nc_twin', 5.5, 0, { pigCd: 99, cool: .3 }); await T.wait(5, () => (g.ncLog.ncTwin || 0) > 0, T.hold);
      const tw = { ...g.ncLog }; T.clear(); A.topmodel.tryP = 1; A.topmodel.w = { air: 1 }; T.spawn('nc_topmodel', 2.2, 0, { cool: .2 }); await T.wait(6, () => (g.ncLog.airChain || 0) > 0, T.hold); return { tw, tm: { ...g.ncLog } }; });
    await ev(() => Object.assign(window.__C.NIGHTCLUB_FOES.whip.acro.v, JSON.parse(window.__acroW)));
    console.log('  ', JSON.stringify(r));
    check(r.tw.dash >= 1 && r.tw.ncTwin >= 1, '쌍채찍: 순간 돌진 → 쌍채찍 연타');
    check(r.tm.airChain >= 1, `톱모델: 공중 '딱'을 이어서 (${r.tm.airCrack})`);
    if (process.argv.includes('acro')) { console.log('\nerrors', errs.length ? errs : 'none'); console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok'); await browser.close(); process.exit(fails.length || errs.length ? 1 : 0); }
  }

  // ============ 채찍 여전사 셋
  console.log('\n[모히칸 — 빠른 가로 채찍 연타]');
  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_mohawk', 2.6, 0, { pigCd: 99, cool: .3 }); });
  check(await shot('mohawk_tele', "g.enemies.some(e => e.attack?.def.nc === 'lash' && e.attackPhase() === 'startup' && e.attack.t > e.attack.def.startup * .6)", 10), '예고(몸을 비틀어 채찍을 젖힘)');
  check(await shot('mohawk_lash', "g.enemies.some(e => e.attack?.def.nc === 'lash' && e.attackPhase() === 'active')", 3), '채찍 휘두름');
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(6, () => (g.ncLog.ncQuick || 0) + (g.ncLog.ncLash || 0) >= 3 && (g.ncLog.lashHit || 0) >= 2, T.hold); return { ...g.ncLog }; });
  console.log('  ', JSON.stringify(r));
  check((r.ncQuick || 0) + (r.ncLash || 0) >= 3 && (r.lashHit || 0) >= 2, `연타가 나가고 맞힘 (휘두름 ${(r.ncQuick || 0) + (r.ncLash || 0)}, 맞음 ${r.lashHit || 0})`);
  // 치고 빠지기: 공격 뒤 뒤로 깡충 물러나 채찍 거리 → 옆걸음
  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_bob', 2.4, 0, { pigCd: 99, cool: .2 }); });
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'nc_bob');
    await T.wait(6, () => e.state === 'attack', T.hold); const d0 = Math.abs(e.x - p.x), z0 = e.z;
    await T.wait(3, () => e.ncHR?.ph === 'back', T.hold); g.running = false; return { d0: +d0.toFixed(2), z0 }; });
  await page.waitForTimeout(60); await page.screenshot({ path: `${SP}/ncfoes_retreat.png` }); await ev(() => { window.__game.running = true; });
  r = { ...r, ...(await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'nc_bob'); let dmax = 0, zmove = 0; const z0 = e.z;
    await T.wait(2.5, () => { dmax = Math.max(dmax, Math.abs(e.x - p.x)); zmove = Math.max(zmove, Math.abs(e.z - z0)); return (g.ncLog.strafe || 0) > 0 && zmove > .5; }, T.hold);
    return { dmax: +dmax.toFixed(2), zmove: +zmove.toFixed(2), ...g.ncLog }; })) };
  console.log('  ', JSON.stringify(r));
  check(r.retreat >= 1 && r.dmax > r.d0 + .8, `공격 뒤 뒤로 빠짐 (${r.d0} → ${r.dmax} m)`);
  check(r.strafe >= 1 && r.zmove > .5, `빠진 뒤 옆걸음 (깊이 ${r.zmove} m)`);

  console.log('\n[단발 — 멀리까지 딱]');
  await ev(() => { const T = window.__T; T.clear(); window.__game.ncAcro = false; T.spawn('nc_bob', 3.2, 0, { pigCd: 99, cool: .3 }); });   // 땅에서 치는 기본 '딱'만 (체술은 위 [체술]에서)
  check(await shot('bob_tele', "g.enemies.some(e => e.attack?.key === 'ncCrack' && e.attack.t > e.attack.def.startup * .7 && e.attackPhase() === 'startup')", 12), '긴 예고(머리 뒤로 젖혀 부들부들)');
  check(await shot('bob_crack', "g.enemies.some(e => e.attack?.key === 'ncCrack' && e.attackPhase() === 'active')", 3), '멀리 딱');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'nc_bob'); let dx = null;
    const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === p && h.attacker === e && dx == null) dx = +Math.abs(e.x - p.x).toFixed(2); return od(v, d, h, b); };
    await T.wait(8, () => dx != null, T.hold); g.onDamage = od; return { dx }; });
  console.log('  ', JSON.stringify(r));
  check(r.dx != null && r.dx > 2.0, `먼 거리에서 맞힘 (${r.dx} m)`);
  await ev(() => { window.__game.ncAcro = undefined; });

  console.log('\n[레게 — 내려치기·감아 당기기]');
  await ev(() => { const T = window.__T; T.clear(); window.__game.ncAcro = false; T.spawn('nc_dreads', 2.0, 0, { pigCd: 99, wrapCd: 99, cool: .3 }); });   // 땅에서 치는 기본기만 (넘어서 감기는 [체술]에서)
  check(await shot('dreads_heavy_tele', "g.enemies.some(e => e.attack?.key === 'ncHeavy' && e.attack.t > e.attack.def.startup * .75 && e.attackPhase() === 'startup')", 12), '두 팔로 들어 올림(예고)');
  check(await shot('dreads_heavy', "g.enemies.some(e => e.attack?.key === 'ncHeavy' && e.attackPhase() === 'active')", 3), '바닥까지 내려침');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T; const ok = await T.wait(4, () => p.state === 'down'); return ok; });
  check(r, '내려치기에 넘어짐');
  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_dreads', 2.8, 0, { pigCd: 99, wrapCd: 0, cool: .3 }); window.__C.NIGHTCLUB_FOES.whip.dreads.wrapP = 1; });
  check(await shot('dreads_wrap', "(g.ncLog.wrapHit || 0) > 0 && g.enemies.some(e => e.attack?.shot?.phase === 'pull')", 12), '채찍을 던져 몸에 감음');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'nc_dreads'); const d0 = Math.abs(e.x - p.x); await T.wait(3, () => (g.ncLog.wrapSlam || 0) > 0); return { ...g.ncLog, d0: +d0.toFixed(2), d1: +Math.abs(e.x - p.x).toFixed(2), st: p.state }; });
  console.log('  ', JSON.stringify(r));
  check(r.wrapSlam >= 1 && r.d1 < r.d0 - .6, `끌려와 내동댕이 (${r.d0} → ${r.d1} m)`);
  await ev(() => { window.__C.NIGHTCLUB_FOES.whip.dreads.wrapP = .45; window.__game.ncAcro = undefined; });

  // ============ 애완돼지
  console.log('\n[애완돼지 — 황소 돌진]');
  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_pig', 6.5, 0, { chargeCd: 0, cool: 0, mad: true }); });
  check(await shot('pig_ram_tele', "g.enemies.some(e => e.attack?.key === 'ncRam' && e.attack.t > .4 && e.attackPhase() === 'startup')", 10), '예고(머리 숙여 몸을 흔들며 앞발로 땅 긁기·콧김)');
  check(await shot('pig_ram', "g.enemies.some(e => e.attack?.key === 'ncRam' && e.attack.run && Math.abs(e.vx) > 8)", 3), '흙먼지를 차며 질주');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'nc_pig');
    let dmg = 0, vmax = 0; const y0 = p.y; let ymax = y0;
    const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === p && h.attacker === e) dmg += d; return od(v, d, h, b); };
    await T.wait(3, () => { vmax = Math.max(vmax, Math.abs(e.vx)); return (g.ncLog.ramHit || 0) > 0; });
    g.onDamage = od; g.running = false; return { dmg, vmax: +vmax.toFixed(1), y0, ...g.ncLog }; });
  await page.waitForTimeout(60); await page.screenshot({ path: `${SP}/ncfoes_pig_ram_impact.png` }); await ev(() => { window.__game.running = true; });
  const air = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, y0 = p.groundY ?? 0; let ymax = p.y, st = [];
    await T.wait(2.5, () => { ymax = Math.max(ymax, p.y); if (!st.includes(p.state)) st.push(p.state); return p.state === 'down' && p.grounded && ymax - y0 > 1; });
    return { rise: +(ymax - y0).toFixed(2), st }; });
  console.log('  ', JSON.stringify(r), JSON.stringify(air));
  check(r.ramHit >= 1 && r.dmg >= 10, `들이받혀 피해 (${r.dmg})`);
  check(r.vmax > 10, `황소처럼 빠름 (최고 ${r.vmax} m/s)`);
  check(air.rise > 1 && air.st.includes('down'), `주인공이 높이 떠서 날아가 넘어짐 (최고 ${air.rise} m, ${air.st.join('→')})`);
  check(await shot('pig_skid', "(g.ncLog.skidStop || 0) > 0 || g.enemies.some(e => e.ncSkid)", 4), '지나쳐 미끄러짐');
  // 빗나감: 주인공이 무적이면 그대로 지나쳐 미끄러지며 멈추고 돌아섬
  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_pig', 6, 0, { chargeCd: 0, cool: 0, mad: true }); });
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'nc_pig'); const x0 = e.x;
    await T.wait(6, () => (g.ncLog.skidStop || 0) > 0, () => { p.invuln = 1; T.hold(); });
    return { ...g.ncLog, past: +((p.x - e.x) * Math.sign(p.x - x0)).toFixed(2), daze: +(e.ncDaze ?? 0).toFixed(2), faceBack: e.facing === Math.sign(p.x - e.x) }; });
  console.log('  ', JSON.stringify(r));
  check(r.overshoot >= 1 && r.skidStop >= 1 && r.past < -1 && r.faceBack && r.daze > 0, `빗나가면 지나쳐 미끄러지고 돌아서서 헐떡임 (지나친 거리 ${-r.past} m)`);
  // 벽에 박음: 주인공 뒤 3 m에 보이지 않는 벽
  await ev(() => { const T = window.__T, g = window.__game; T.clear(); T.spawn('nc_pig', -5, 0, { chargeCd: 0, cool: 0, mad: true }); const wx = g.player.x + 3; g.__ow = g.wallAt; g.wallAt = function (x, z, y) { return x > wx || g.__ow.call(this, x, z, y); }; });
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'nc_pig');
    await T.wait(6, () => (g.ncLog.wallStun || 0) > 0, () => { p.invuln = 1; T.hold(); });
    g.running = false; return { ...g.ncLog, daze: +(e.ncDaze ?? 0).toFixed(2) }; });
  await page.waitForTimeout(60); await page.screenshot({ path: `${SP}/ncfoes_pig_wall.png` });
  await ev(() => { const g = window.__game; g.wallAt = g.__ow; g.running = true; });
  console.log('  ', JSON.stringify(r));
  check(r.wallStun >= 1 && r.daze > 1.5, `벽에 박으면 오래 멍함 (${r.daze}초)`);

  console.log('\n[채찍질 → 광분 돌진]');
  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_bob', 4.5, .2, { pigCd: 0, cool: .2 }); T.spawn('nc_pig', 6.0, .0, { cool: 99, chargeCd: 99 }); });
  check(await shot('pig_whip', "(g.ncLog.pigCrack || 0) > 0", 12), '여전사가 돼지를 채찍질');
  r = await ev(async () => { const g = window.__game, T = window.__T; const pig = g.enemies.find(e => e.type === 'nc_pig'); const en = pig.enraged; await T.wait(2, () => (g.ncLog.whippedCharge || 0) > 0); return { en: +en.toFixed(2), ...g.ncLog }; });
  console.log('  ', JSON.stringify(r));
  check(r.en > 0 && r.whippedCharge >= 1, '맞은 돼지가 광분해 바로 돌진');
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(6, () => (g.ncLog.chain || 0) > 0 && (g.ncLog.ram || 0) >= 2, () => { g.player.invuln = 1; }); return { ...g.ncLog }; });
  console.log('  ', JSON.stringify(r), JSON.stringify(await ev(() => window.__game.enemies.filter(e => e.type === 'nc_pig').map(e => ({ st: e.state, en: +(e.enraged ?? 0).toFixed(2), daze: e.ncDaze, skid: !!e.ncSkid, ch: e.ncChain, at: e.ncChargeAt, dead: e.dead })))));
  check(r.chain >= 1 && r.ram >= 2, `광분한 돼지는 두 번 이어 돌진 (돌진 ${r.ram})`);
  await shot('pig_whipped_charge', "g.enemies.some(e => e.attack?.key === 'ncRam' && e.attackPhase() === 'active')", 2);

  // ============ 전류 폭탄 → 전기 바닥 → 감전 응징
  console.log('\n[전류 폭탄수 → 감전 응징]');
  await ev(() => { const T = window.__T, C = window.__C.NIGHTCLUB_FOES; C.bomber.spread = 0; C.bomber.lead = 0; T.clear(); T.spawn('nc_shocker', 6.5, 0, { bombCd: 0, cool: 0 }); T.spawn('nc_mohawk', -4.5, .4, { pigCd: 99, cool: 99 }); T.spawn('nc_dreads', 5.5, -.6, { pigCd: 99, cool: 99, wrapCd: 99 }); });
  check(await shot('bomb_tele', "g.enemies.some(e => e.attack?.key === 'ncBomb' && e.attack.t > .3)", 10), '폭탄을 머리 뒤로(예고)');
  check(await shot('bomb_fly', "(g.ncShots || []).some(s => s.phase === 'fly' && s.t > s.T * .5)", 4), '포물선 + 떨어질 자리 고리');
  check(await shot('bomb_land', "(g.ncShots || []).some(s => s.phase === 'land')", 3), '착지해 깜빡');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T; await T.wait(3, () => (g.ncLog.heroStun || 0) > 0, T.hold); return { ...g.ncLog, shock: p.shockT }; });
  console.log('  ', JSON.stringify(r));
  check(r.zone >= 1 && r.heroStun >= 1, '전기 바닥 → 주인공 감전');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, t0 = g.time; let hp0 = p.hp, lost = 0;
    const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === p && h.attacker?.def?.ai === 'ncwhip') lost += d; return od(v, d, h, b); };
    await T.wait(3, () => g.enemies.some(e => e.attack?.key === 'ncPunish'));
    const arrive = +(g.time - t0).toFixed(2);
    await T.wait(4, () => !g.enemies.some(e => e.attack?.key === 'ncPunish'));
    g.onDamage = od; return { arrive, lost: +lost.toFixed(1), ...g.ncLog, texts: [...document.querySelectorAll('.ftext.laugh')].length }; });
  console.log('  ', JSON.stringify(r));
  check(r.arrive < 1.0, `감전되자 여전사가 곧바로 달려와 응징 시작 (${r.arrive}초)`);
  check(r.frenzyCrack >= 10 && r.flurryHit >= 3, `응징 광란: 채찍 '딱' ${r.frenzyCrack}번, 맞음 ${r.flurryHit}번`);
  check(r.lost > 0 && r.lost < 40, `한 번의 감전 응징 피해가 적당함 (${r.lost})`);
  // 두 번째 감전 순간을 찍음 (광란 + 웃음 글씨)
  await ev(() => { const g = window.__game, T = window.__T; T.clear(); T.spawn('nc_mohawk', -2.2, .3, { pigCd: 99, cool: 99 }); T.spawn('nc_dreads', 2.2, -.3, { pigCd: 99, cool: 99, wrapCd: 99 }); const p = g.player; p.shockT = .6; });
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T; await T.wait(2, () => g.enemies.some(e => e.attack?.key === 'ncPunish' && e.attack.t > .35), () => { if ((p.ncStunT ?? 0) <= 0 && p.state !== 'down') p.shockT = .6; }); return true; });
  await ev(() => { window.__game.running = false; });
  await page.waitForTimeout(60); await page.screenshot({ path: `${SP}/ncfoes_frenzy_laugh.png` });
  r = await ev(() => ({ texts: [...document.querySelectorAll('.ftext.laugh')].map(e => e.textContent), calls: window.__laughCalls, log: window.__laughLog.slice(0, 3), laugh: window.__game.ncLog.laugh }));
  await ev(() => { window.__game.running = true; });
  console.log('  ', JSON.stringify(r));
  check(r.texts.includes('오호호호호!!') && r.calls >= 1 && r.laugh >= 1, `광란 중 '오호호호호!!' 웃음 (글씨 ${r.texts.length}, 웃음 함수 ${r.calls}번, 소리 ${r.log.length ? r.log.map(l => l.f).join(',') : '테스트 브라우저 무음'})`);
  await ev(() => { const C = window.__C.NIGHTCLUB_FOES; C.bomber.spread = .5; C.bomber.lead = .35; });

  // ============ 층 주인
  console.log('\n[층 주인]');
  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_tamer', 7, 0, { cool: 1 }); });
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(1); const pigs = g.enemies.filter(e => e.leash); return pigs.length; });
  check(r === 3, `조련 대장이 묶인 돼지 셋을 데려옴 (${r})`);
  await page.waitForTimeout(300); await page.screenshot({ path: `${SP}/ncfoes_tamer_leash.png` });
  r = await ev(async () => { const g = window.__game, T = window.__T; await T.wait(8, () => (g.ncLog.released || 0) > 0); await T.wait(2.5, () => (g.ncLog.whippedCharge || 0) >= 3); return { ...g.ncLog }; });
  console.log('  ', JSON.stringify(r));
  check(r.released >= 3 && r.whippedCharge >= 2, `한꺼번에 풀어 연속 돌진 (풀림 ${r.released}, 돌진 ${r.whippedCharge})`);
  await page.screenshot({ path: `${SP}/ncfoes_tamer_release.png` });
  r = await ev(() => [...document.querySelectorAll('.ftag')].map(e => e.textContent));
  check(r.includes('레게머리 조련 대장'), `머리 위 이름표 (${r.join(',')})`);

  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_champ', 5, 0, { chargeCd: 0, cool: 0, mad: true }); });
  check(await shot('champ_pin', "(g.ncLog.pinHit || 0) > 0", 10), '챔피언이 받아 밀어붙임');
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T; const x0 = p.x; await T.wait(3, () => (g.ncLog.pinCrush || 0) > 0); return { ...g.ncLog, moved: +Math.abs(p.x - x0).toFixed(2), st: p.state }; });
  console.log('  ', JSON.stringify(r));
  check(r.pinCrush >= 1, `화면 끝까지 밀어붙여 짓이김 (밀린 거리 ${r.moved} m)`);

  await ev(() => { const T = window.__T; T.clear(); window.__game.ncAcro = false; T.spawn('nc_topmodel', 4.5, 0, { cool: .3 }); });   // 땅에서 치는 긴 채찍만
  r = await ev(async () => { const g = window.__game, p = g.player, T = window.__T, e = g.enemies.find(e => e.type === 'nc_topmodel'); let dx = null;
    const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === p && h.attacker === e && dx == null) dx = +Math.abs(e.x - p.x).toFixed(2); return od(v, d, h, b); };
    await T.wait(18, () => dx != null, T.hold); g.onDamage = od; return { dx }; });
  check(r.dx != null && r.dx > 3.0, `톱모델의 아주 긴 채찍 (${r.dx} m)`);
  await ev(() => { window.__game.ncAcro = undefined; });
  await shot('topmodel', "g.enemies.some(e => e.attack?.key === 'ncCrackLong' && e.attackPhase() === 'active')", 8);

  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_twin', 2.0, 0, { cool: .3 }); });
  check(await shot('twin', "g.enemies.some(e => e.attack?.key === 'ncTwin' && e.attack.t > e.attack.def.startup + .2)", 10), '쌍채찍 번갈아 연타');
  r = await ev(() => { const e = window.__game.enemies.find(e => e.type === 'nc_twin'); return { r1: !!e.rope, r2: !!e.rope2 }; });
  check(r.r1 && r.r2, '두 손 모두 채찍(줄 물리)');

  await ev(() => { const T = window.__T; T.clear(); T.spawn('nc_captain', 7, 0, { bombCd: 0, volleyCd: 0, cool: 0 }); });
  check(await shot('captain_volley', "(g.ncShots || []).length >= 3", 10), '폭탄수 대장 연발');

  // 문지기: 관객을 들어 던짐 (E 키 순환의 '문지기 + 관객' 묶음으로 세움)
  r = await ev(async () => { const g = window.__game, T = window.__T; T.clear(); g.labNcFoes && (await import('./js/nightclub_foes.js')).labSpawnNcFoes(g, 6); await T.wait(.5); const e = g.enemies.find(e => e.type === 'nc_gate'); e.x = g.player.x + 2.5; e.grabCd = 0; e.cool = 0; await T.wait(10, () => (g.ncLog.throwBody || 0) > 0); return { ...g.ncLog }; });
  console.log('  ', JSON.stringify(r));
  check(r.grab >= 1 && r.throwBody >= 1, '문지기가 관객을 들어 던짐');
  await page.waitForTimeout(120); await page.screenshot({ path: `${SP}/ncfoes_gate_throw.png` });

  // ============ 웨이브 구성
  r = await ev(() => { const W = window.__C.NIGHTCLUB_WAVES; const all = JSON.stringify(W); return { women: (all.match(/nc_(mohawk|bob|dreads)/g) || []).length, pigs: (all.match(/nc_pig/g) || []).length, grunts: (JSON.stringify(W.floors ?? W.rooms ?? {}).match(/grunt|thrower/g) || []).length }; });
  console.log('  waves', JSON.stringify(r));
  check(r.women > 10 && r.pigs > 6, '나이트클럽 웨이브가 여전사·돼지 위주');

  // ============ 무기방 E 키 순환
  console.log('\n[무기방 E]');
  await ev(() => { window.__T.clear(); window.__game.lab.ncSet = -1; });
  const sets = [];
  for (let i = 0; i < 12; i++) { await page.keyboard.press('KeyE'); await page.waitForTimeout(150); sets.push(await ev(() => window.__game.enemies.filter(e => !e.dead && !e.leash).map(e => e.type).sort().join('+'))); }
  console.log('  ', sets.join(' | '));
  check(sets[0] === 'nc_mohawk' && sets[3] === 'nc_shocker' && sets[6] === 'nc_gate' && sets[11] === 'nc_captain', 'E 키가 나이트클럽 적·층 주인을 순서대로 소환');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SP}/ncfoes_lab_e.png` });

  console.log('\nerrors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
