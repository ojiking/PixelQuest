// [qa] QA 플레이 봇 (2026-12-08) — 게임 코드는 건드리지 않고, 입력(g.input.down/just)만 바꿔 실제로 싸움.
//  tools/tests/playtest_bot.js(밸런스 기준선 봇)를 이어받아 '실력 단계(PROFILE)'와 측정 항목을 늘린 것.
//   PROFILE=novice  초심자: 가까운 적에게 가서 J 연타, 반응 느림·라인 맞추기 서툼, 적 예고를 거의 안 봄, 바닥 위험(전기·불) 모름,
//                    잡기 거의 안 함, 낭떠러지 점프를 가끔 놓침, 가끔 아무 때나 점프·대쉬. 용: 힌트대로 드럼통을 '땅에서' 던짐.
//   PROFILE=normal   보통: 적 공격 준비 동작에 물러남/라인 바꿈, 바닥 위험 피함, 잡기·던지기, 무기 적극, 보스 응징 틈(칼·철구·주먹 박힘)에 붙음,
//                    여왕 엉덩이 찍기 표시 밖으로, 용 하늘 단계는 점프 중 드럼통 던지기(기준선 봇의 용 공략).
//   PROFILE=expert   숙련: 보통 + 반응 빠름·예고를 늘 피함·대쉬 공격(숄더 태클)·잡기 더 자주·등 뒤 노리기.
//  측정: 구역별 피해·시간·체력, 피해 출처(적/공격/함정/보스 단계), 쓰러짐(REVIVE=1이면 기록 후 체력을 채워 계속), 음식, 처치 시간(TTK, 적 종류별),
//        처치 사이 공백(늘어짐), 골드 수입(챕터당), 보스전(시간·단계별 피해·막힌 단계), 특성 효과.
// 실행 (저장소 루트에서):
//   NODE_PATH=$(npm root -g) PROFILE=normal CH=1,2 RUNS=2 SPEED=3 MAXMIN=14 TAG=n1 node tools/qa/qa_bot.js
//   MODE=arcade(아케이드: PRESS START부터, 쓰러지면 '이어서 하기' + 아지트 업그레이드 구매, RETRIES번까지) — 아래 arcade 참고
//  결과: docs/qa/data/qa_<TAG>.json (OUT 환경 변수로 폴더 변경)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const OUT = path.resolve(process.env.OUT || path.join(__dirname, '../../docs/qa/data')); fs.mkdirSync(OUT, { recursive: true });
const SHOTS = path.join(__dirname, 'out'); fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/json' };
const CHS = (process.env.CH || '1').split(',').map(Number), RUNS = +(process.env.RUNS || 1), MAXMIN = +(process.env.MAXMIN || 12);
const REVIVE = process.env.REVIVE !== '0', SPEED = +(process.env.SPEED || 3), TAG = process.env.TAG || 'run', PROFILE = process.env.PROFILE || 'normal';
const MODE = process.env.MODE || 'chapter', RETRIES = +(process.env.RETRIES || 6);
const A3 = process.env.A3 !== '0', LOOPS = +(process.env.LOOPS || 1);   // [alpha3][a3official] 기본 = 공식 알파3 · A3=0 = 예전 게임 비교 (저장 pixelquest_meta_old) · LOOPS=2 = 2회차 챕터 6까지 계속
const TRUE = process.env.TRUE === '1';   // [trueend-qa] 진 엔딩 노리기 (빈 전갈 해금 → 1회차 엔딩 뒤 동료 바꿈 → 2회차 나이트클럽 손님 0)
const MKEY = A3 ? 'pixelquest_meta_v1' : 'pixelquest_meta_old';   // [a3official] 공식 알파3 = 원래 자리

// ---------------------------------------------------------------- 브라우저 안: 측정 + 조작
function pageBot(opt) {
  const PR = {
    novice: { atk: [.17, .3], laneTol: .34, dodgeP: .12, hazard: false, grabP: 0, foodFrac: .5, weaponP: .55, jumpMiss: .15, randJump: .25, randDash: .2, dragonAir: false, bossKnow: false, punish: false, dashAtk: false, react: .3, backstab: false, fleeLow: false },
    normal: { atk: [.12, .16], laneTol: .24, dodgeP: .7, hazard: true, grabP: .06, foodFrac: .65, weaponP: 1, jumpMiss: 0, randJump: 0, randDash: 0, dragonAir: true, bossKnow: true, punish: true, dashAtk: false, react: .14, backstab: false, fleeLow: true },
    expert: { atk: [.1, .12], laneTol: .2, dodgeP: 1, hazard: true, grabP: .12, foodFrac: .75, weaponP: 1, jumpMiss: 0, randJump: 0, randDash: 0, dragonAir: true, bossKnow: true, punish: true, dashAtk: true, react: .08, backstab: true, fleeLow: true },
  }[opt.profile] || null;
  const PT = window.__pt = { opt, profile: opt.profile, zones: {}, deaths: [], dmgBy: {}, dmgByBoss: {}, events: [], perks: [], weapons: {}, food: { n: 0, heal: 0, supply: 0, supplyEaten: 0, other: 0 }, crates: 0, otherHeal: 0, healBy: {},
    perkFx: { corpsebomb: 0, corpsebombKills: 0, executioner: 0, secondwind: 0 }, offers: [], ttk: {}, killTimes: [], gold: { gore: 0, pickup: 0 }, goreBy: {},
    hpIn: null, maxHpIn: null, bossDead: false, stuck: 0, nudges: 0, minHpRatio: 1, t0: null, dodges: 0, throws: 0, grabs: 0, dashAtks: 0, hazardDodges: 0, punishes: 0, bossFight: null, chapterLog: [] };
  let g = null, p = null;
  const now = () => +(g.time - (PT.t0 ?? g.time)).toFixed(1);
  const ev = (type, o = {}) => PT.events.push({ t: now(), type, ...o });
  const zkey = () => `c${g.run.chapter}s${g.run.stage}z${g.zoneIdx}`;
  const zrec = () => {
    const k = zkey();
    return PT.zones[k] ??= { chapter: g.run.chapter, stage: g.run.stage, zone: g.zoneIdx, boss: !!g.stage.zones[g.zoneIdx]?.boss,
      travelDmg: 0, fightDmg: 0, hpLockStart: null, hpLockEnd: null, max: null, minHp: 1e9, tLock: null, fightSec: null, travelSec: 0, food: 0, foodHeal: 0, otherHeal: 0,
      crates: 0, weapons: [], kills: 0, deaths: [], src: {}, foes: {}, spawned: 0, waves: g.stage.zones[g.zoneIdx]?.waves?.length ?? 0, idleSec: 0, gaps: [] };
  };
  let step = { heal: 0, revive: 0, src: null };
  const trapNear = (g, P) => {
    let best = null, bd = 4;
    for (const t of g.stage?.traps || []) { const x = t.x ?? t.cx ?? t.x0; if (x == null) continue; const d = Math.abs(x - P.x); if (d < bd) { bd = d; best = t; } }
    return 'trap:' + (best?.constructor?.name || best?.kind || 'other');
  };
  const bossOf = () => g.enemies.find(e => e.isBoss && !e.dead && !e.remove && e.type === g.run?.boss) || g.enemies.find(e => e.isBoss && !e.dead && !e.remove);
  const bossPhase = e => e.tg?.ph ?? e.rpPhase ?? (e.btRage || e.qRage || e.rpRage ? 'rage' : 'base');
  function install() {
    g = window.__game; p = g.player;
    if (opt.trueEnd && !g.__qaCrowd) { g.__qaCrowd = true; const ok = g.kill; g.kill = function (v, h, ...r) { if (v?.neutral && v.type === 'dancer' && !v.counted) { const at = h?.attacker; (PT.crowdKills ||= []).push({ loop: g.run?.loop || 1, by: at ? (at === g.player ? 'player' : at === g.bot ? 'bot:' + (at.scorpMate ? 'scorp' : 'pearl') : at.type || at.team) : 'none', atk: h?.attack?.key || h?.kind || h?.attack?.def?.anim || (h?.explosion ? 'explosion' : h?.thrown ? 'thrown' : '?'), heroSide: !!at && (at.team === 'hero' || at === g.player || at === g.bot) }); } return ok.call(this, v, h, ...r); }; }
    const inp = g.input;
    const od = g.onDamage;
    g.onDamage = function (v, dmg, h, back) {
      if (v === g.player) {
        const a = h?.attacker;
        step.src = a ? (a.type || a.team) + (a.attack ? '/' + (a.attack.key || a.attack.def?.anim || '?') : '') : h?.explosion ? 'explosion:' + (PT.curBlast || '?') : (h?.kind || null);
      } else if (v.team === 'enemy' && h?.attacker && h.attacker.team === 'hero') { if (!v.qa1st) v.qa1st = g.time; PT.lastHit = g.time; }
      return od.call(this, v, dmg, h, back);
    };
    const ef = g.eatFood;
    g.eatFood = function (pl, it) {
      const before = pl.hp, r = ef.call(this, pl, it);
      if (pl === g.player) { const h = pl.hp - before; step.heal += h; PT.food.n++; PT.food.heal += h; if (it.ptSup) PT.food.supplyEaten++; else PT.food.other++; const z = zrec(); z.food++; z.foodHeal += h; ev('eat', { heal: Math.round(h) }); }
      return r;
    };
    const bp = g.breakProp;
    g.breakProp = function (pr, dir) { if (pr.kind !== 'jerkyRack') { PT.crates++; zrec().crates++; } return bp.call(this, pr, dir); };
    const sd = g.supplyDrop;
    g.supplyDrop = function (...a) { const n0 = this.items.length, r = sd.apply(this, a); const fs = this.items.slice(n0).filter(i => i.kind === 'food'); fs.forEach(i => { i.ptSup = 1; }); PT.food.supply += fs.length; if (a[0]) ev('bossFood', { n: fs.length }); return r; };
    const healWrap = (name, key) => { const f = g[name]; g[name] = function (...a) { const P = g.player, h0 = P?.hp; const r = f.apply(this, a); if (P && P.hp > h0 && P === g.player) { const d = P.hp - h0; PT.healBy[key] = (PT.healBy[key] || 0) + d; } return r; }; };
    healWrap('updateZones', 'bossRoom'); healWrap('kill', 'kill(식량)');
    // 골드: 고어 보너스 / 주운 동전
    const gb = g.goreBonus;
    g.goreBonus = function (v, key) { const s0 = this.run.scrap; const r = gb.call(this, v, key); const d = this.run.scrap - s0; if (d > 0) { PT.gold.gore += d; PT.goreBy[key] = (PT.goreBy[key] || 0) + d; } return r; };
    const cs = g.collectScrap;
    g.collectScrap = function (v) { const s0 = this.run.scrap; const r = cs.call(this, v); PT.gold.pickup += this.run.scrap - s0; return r; };
    const svp = g.severPart;
    g.severPart = function (v, k, dir, h = {}) {
      const P = g.player, h0 = P.hp, ex = k === 'head' && h.attacker === P && !v.dead && v.hp > v.maxHp * .4 && v.hp <= v.maxHp * .7 && this.run?.perks.has('executioner');
      const r = svp.call(this, v, k, dir, h);
      if (ex && v.dead) PT.perkFx.executioner++;
      if (P.hp > h0) PT.healBy['절단(피의 맛·식량)'] = (PT.healBy['절단(피의 맛·식량)'] || 0) + (P.hp - h0);
      return r;
    };
    const ex0 = g.explode; let inKill = 0;
    g.explode = function (...a) {   // 폭발 출처 이름: source의 종류, 없으면 부른 함수 이름 (드럼통·차·던진 것)
      const src = a[4]; let lb = src?.type || src?.kind || null;
      if (!lb) { const st = (new Error().stack || '').split('\n')[2] || ''; lb = (st.match(/at ([\w$.]+) /) || [])[1] || 'unknown'; }
      const prev = PT.curBlast; PT.curBlast = lb; const k0 = this.run.kills; let r; try { r = ex0.apply(this, a); } finally { PT.curBlast = prev; } if (inKill && a[5] === 'hero' && this.run.perks.has('corpsebomb')) { PT.perkFx.corpsebomb++; PT.perkFx.corpsebombKills += this.run.kills - k0; } return r; };
    const kl = g.kill; g.kill = function (...a) { inKill++; try { return kl.apply(this, a); } finally { inKill--; } };
    const hd = g.heroDown;
    g.heroDown = function (v, h) {
      if (v === g.player && this.run?.perks.has('secondwind') && !this.run.secondUsed) { PT.perkFx.secondwind++; ev('secondwind'); return hd.call(this, v, h); }
      if (v === g.player) {
        const by = h?.attacker ? (h.attacker.type || h.attacker.team) + (h.attacker.attack ? '/' + (h.attacker.attack.key || '?') : '') : h?.explosion ? 'explosion' : step.src || 'other';
        const B = bossOf();
        const d = { t: now(), by, chapter: this.run.chapter, stage: this.run.stage, zone: this.zoneIdx, boss: B ? `${B.type}:${bossPhase(B)}` : null, lock: !!this.lock, x: +v.x.toFixed(1) };
        PT.deaths.push(d); zrec().deaths.push(by); ev('death', d);
        if (opt.revive) { step.revive += v.maxHp - Math.max(0, v.hp); v.hp = v.maxHp; v.invuln = 2; return; }
        if (PT.bossFight && !(this.stats.bot.rescue && !this.run.rescueUsed)) { const bf = PT.bossFight; bf.t1 = now(); bf.sec = +(bf.t1 - bf.t0).toFixed(1); bf.downs = 1; bf.dead = false; (PT.bossFights ??= []).push(bf); PT.bossFight = null; }   // 아케이드: 보스전에서 쓰러져 판이 끝남
      }
      return hd.call(this, v, h);
    };
    const fo = g.fallOut;
    g.fallOut = function (a) {
      if (a === g.player && !this.god) {
        const d = { t: now(), by: 'FALL', chapter: this.run.chapter, stage: this.run.stage, zone: this.zoneIdx, lock: !!this.lock, x: +a.x.toFixed(1) };
        PT.deaths.push(d); zrec().deaths.push('FALL'); ev('fall', d);
        if ((PT.fallTraces ??= []).length < 16) PT.fallTraces.push({ d, rescue: !!(this.stats.bot.rescue && !this.run.rescueUsed && this.bot?.alive), tr: (PT._tr ?? []).slice(-150).filter((_, i, A) => i % 3 === 0 || i > A.length - 20) });   // [falltrace]
        // 같은 자리 반복 추락(되살린 '마지막 안전한 자리'에서 또 떨어짐) 진단 + 3번째부터 앞쪽 안전한 자리로 옮김
        const fl3 = PT.deaths.filter(q => q.by === 'FALL' && d.t - q.t < 10 && Math.abs(q.x - d.x) < 4).length;
        if (opt.revive && fl3 >= 3) {
          const s = this.lastSafe; (PT.fallLoops ??= []).length < 20 && PT.fallLoops.push({ t: d.t, ch: this.run.chapter, x: d.x, z: +a.z.toFixed(1), y: +a.y.toFixed(2), safe: s ? { x: +s.x.toFixed(1), y: +(s.y ?? 0).toFixed(2), z: +s.z.toFixed(1), floor: +this.floorAt(s.x, s.z).toFixed(2) } : null, lock: !!this.lock, zone: this.zoneIdx });
          const sp = this.stage.safeSpot?.(a.x + 3 * (Math.random() < .5 ? 1 : -1), 0) ?? { x: a.x + 3, z: 0 }; a.x = sp.x; a.z = sp.z; const f = this.floorAt(sp.x, sp.z); a.y = f > -95 ? f : 0; a.vy = 0; a.vx = a.vz = 0; a.fellOut = false; step.revive += a.maxHp - a.hp; a.hp = a.maxHp; a.invuln = 2; return;
        }
        if (opt.revive) { const s = this.lastSafe; a.x = s.x; a.z = s.z; a.y = s.y; a.vy = 0; a.vx = a.vz = 0; a.fellOut = false; step.revive += a.maxHp - a.hp; a.hp = a.maxHp; a.invuln = 2; return; }
      }
      return fo.call(this, a);
    };
    const up = g.update;
    g.update = function (dt) {
      let r;
      for (let k = 0; k < opt.speed; k++) {
        if (!this.running || this.bonus) { if (this.bonus && !this.bonus.done) { try { bonusPolicy(); } catch (e) { PT.policyErr = String(e); } } r = up.call(this, dt); if (k < opt.speed - 1) inp.just.clear(); if (!this.running) return r; continue; }
        const P = this.player;
        if (PT.t0 == null) { PT.t0 = this.time; PT.hpIn = P.hp; PT.maxHpIn = P.maxHp; PT.chapter = this.run.chapter; PT.startPerks = [...this.run.perks]; PT.startWeapon = P.weapon?.type ?? null; }
        if (PT.curCh !== this.run.chapter) { PT.curCh = this.run.chapter; PT.chapterLog.push({ chapter: this.run.chapter, loop: this.run.loop || 1, t: now(), hp: Math.round(P.hp), max: P.maxHp, perks: [...this.run.perks], scrap0: this.run.scrap }); }
        const lockedBefore = !!this.lock, hp0 = P.hp, kills0 = this.run.kills, w0 = P.weapon?.type;
        step = { heal: 0, revive: 0, src: null };
        try { policy(dt); } catch (e) { PT.policyErr = String(e) + ' ' + (e.stack || '').split('\n')[1]; }
        r = up.call(this, dt);
        if (k < opt.speed - 1) inp.just.clear();
        if (!this.player) break;
        { const q = this.player, ls = this.lastSafe; (PT._tr ??= []).push([+now().toFixed(2), +q.x.toFixed(2), +q.z.toFixed(2), +q.y.toFixed(2), +this.floorAt(q.x, q.z).toFixed(2), q.grounded ? 1 : 0, q.state, +(this.stage.beltAt?.(q.x, q.z) ?? 0).toFixed(1), ls ? [+ls.x.toFixed(1), +ls.z.toFixed(1), +ls.y.toFixed(2)] : null, this.rescuePending ? 1 : 0, +(q.groundY ?? 0).toFixed(2), +q.vx.toFixed(1), +q.vz.toFixed(1), +q.vy.toFixed(1), q.hitBy ?? null]); if (PT._tr.length > 240) PT._tr.splice(0, 60); }   // [falltrace] 추락 직전 기록
        for (const e of this.enemies) { const at = e.attack; if (at && at !== e._qaAt && !e.dead) { const k = e.type + '/' + (at.key || at.def?.anim || '?'); PT.atkCensus ??= {}; PT.atkCensus[k] = (PT.atkCensus[k] || 0) + 1; } e._qaAt = at; }   // [atkcensus] 적이 실제로 쓴 공격 종류
        const z = zrec();
        const dmg = Math.max(0, hp0 + step.heal + step.revive - P.hp), other = Math.max(0, P.hp - step.revive - step.heal - hp0);
        const B = bossOf();
        if (dmg > 0) {
          const src = step.src || (P.burning ? 'fire' : P.shockT > 0 ? 'shock' : trapNear(this, P));
          PT.dmgBy[src] = (PT.dmgBy[src] || 0) + dmg; z.src[src] = (z.src[src] || 0) + dmg; if (this.lock) z.fightDmg += dmg; else z.travelDmg += dmg;
          if (B && this.lock) { const bk = `${B.type}:${bossPhase(B)}`; const o = PT.dmgByBoss[bk] ??= {}; o[src] = (o[src] || 0) + dmg; }
        }
        if (other > 0) { PT.otherHeal += other; z.otherHeal += other; }
        z.max = P.maxHp; z.minHp = Math.min(z.minHp, P.hp); PT.minHpRatio = Math.min(PT.minHpRatio, P.hp / P.maxHp);
        if (!this.lock) z.travelSec += dt;
        // 보스전 기록: 처음 본 때 · 단계 바뀜 · 처치
        if (B && this.lock) {
          const bf = PT.bossFight ??= { type: B.type, chapter: this.run.chapter, t0: now(), hp0: Math.round(P.hp), phases: [], downs0: PT.deaths.length, dmg: 0 };
          const ph = bossPhase(B);
          if (bf.phases[bf.phases.length - 1]?.ph !== ph) bf.phases.push({ ph, t: now(), bossHp: +(B.hp / B.maxHp).toFixed(2) });
          bf.last = { ph, bossHp: +(B.hp / B.maxHp).toFixed(2), t: now() }; bf.dmg += dmg;
        }
        // 처치·TTK·공백
        const killed = this.run.kills - kills0;
        if (killed > 0) { z.kills += killed; for (let i = 0; i < killed; i++) PT.killTimes.push(now()); }
        if (this.lock) {
          z.lastAct ??= now();
          if (killed > 0 || dmg > 0) { const gap = now() - z.lastAct; if (gap > 4) z.gaps.push(+gap.toFixed(1)); z.lastAct = now(); }
          // 진짜 빈 시간: 주인공 편이 때리지도, 처치하지도, 맞지도 않은 시간 (4초 넘는 것만)
          z.lastAny ??= now();
          if (killed > 0 || dmg > 0 || (PT.lastHit && PT.lastHit > this.time - dt * 1.01)) { const gap = now() - z.lastAny; if (gap > 4) (z.idle ??= []).push(+gap.toFixed(1)); z.lastAny = now(); }
        }
        for (const e of this.enemies) {
          if (e.team !== 'enemy') continue;
          if (e.qaT0 == null) { e.qaT0 = this.time; if (this.lock) z.spawned++; }
          if (e.dead && !e.qaDone) {
            e.qaDone = true;
            const o = PT.ttk[e.type] ??= { n: 0, spawn: [], hit: [], hp: e.maxHp };
            o.n++; o.spawn.push(+(this.time - e.qaT0).toFixed(1)); if (e.qa1st) o.hit.push(+(this.time - e.qa1st).toFixed(1));
          }
        }
        const w1 = P.weapon?.type;
        if (w1 && w1 !== w0) { PT.weapons[w1] = (PT.weapons[w1] || 0) + 1; if (!z.weapons.includes(w1)) z.weapons.push(w1); }
        if (!lockedBefore && this.lock) { z.hpLockStart = Math.round(P.hp); z.tLock = this.time; z.lastAct = now(); z.lastAny = now(); ev('lock', { z: zkey(), hp: Math.round(P.hp) }); }
        if (this.lock) for (const e of this.enemies) if (!e.dead && e.team === 'enemy') z.foes[e.type] = 1;
        if (lockedBefore && !this.lock) {
          const k0 = `c${this.run.chapter}s${this.run.stage}z${this.zoneIdx - 1}`, zz = PT.zones[k0];
          if (zz) { zz.hpLockEnd = Math.round(P.hp); zz.fightSec = +(this.time - zz.tLock).toFixed(1); }
          ev('clear', { z: k0, hp: Math.round(P.hp) });
        }
        if (PT.bossFight && (!B || B.hp <= 0)) {   // 보스 쓰러뜨림 (죽으면 목록에서 바로 빠지거나 dead가 늦게 켜져서 체력·존재로 봄)
          const bf = PT.bossFight; PT.bossDead = true;
          bf.t1 = now(); bf.sec = +(bf.t1 - bf.t0).toFixed(1); bf.downs = PT.deaths.length - bf.downs0; bf.dead = true; bf.chapter = this.run.chapter; bf.loop = this.run.loop || 1;
          (PT.bossFights ??= []).push(bf); PT.bossFight = null; ev('bossDead', { type: bf.type });
        }
        if (r === false) break;
      }
      return r;
    };
  }

  // ------------------------------------------------ 보너스 스테이지 (캐딜락 · 오토바이)
  const BM = { steerT: 0, steer: 0 };
  function bonusPolicy() {
    const inp = g.input, b = g.bonus, T = g.time;
    for (const c of ['KeyD', 'KeyA', 'KeyW', 'KeyS', 'KeyJ', 'KeyK']) inp.down.delete(c);
    if (T > BM.steerT) { BM.steerT = T + .6 + Math.random(); BM.steer = Math.random() < .5 ? 0 : Math.random() < .5 ? 1 : -1; }
    if (b.car && b.drums) {   // 오토바이 (대공동으로): W 가속 · J 샷건 · 드럼통이 앞이면 K
      inp.down.add('KeyW'); inp.down.add('KeyJ');
      const c = b.car, d = b.drums.find(d => !d.dead && d.x > c.x + 2 && d.x < c.x + 7 && Math.abs(d.z - c.z) < 1.1);
      if (d && Math.random() < (PR.dragonAir ? .9 : .5)) { inp.just.add('KeyK'); inp.down.add('KeyK'); }
      if (BM.steer > 0) inp.down.add('KeyD'); else if (BM.steer < 0) inp.down.add('KeyA');
      return;
    }
    inp.down.add('KeyD');   // 캐딜락: 가속 + 가끔 차선 바꿈
    if (BM.steer > 0) inp.down.add('KeyS'); else if (BM.steer < 0) inp.down.add('KeyW');
  }

  // ------------------------------------------------ 조작 정책
  const held = new Set(), M = { atkT: 0, lT: 0, kT: 0, dashT: 0, grabStep: 0, prog: { x: -1, t: 0 }, laneTry: 1, dodgeUntil: 0, dodgeZ: 0, rndT: 0, pitSkip: new Map(), seeT: 0, seen: null };
  const rr = ([a, b]) => a + Math.random() * (b - a);
  function policy(dt) {
    const inp = g.input, P = g.player, T = g.time;
    for (const c of ['KeyJ', 'KeyK', 'KeyL', 'KeyI']) if (!held.has(c)) inp.down.delete(c);
    const tap = c => { inp.just.add(c); inp.down.add(c); };
    const move = (mx, mz) => {
      for (const c of ['KeyD', 'KeyA', 'KeyW', 'KeyS']) inp.down.delete(c);
      if (mx > 0) inp.down.add('KeyD'); else if (mx < 0) inp.down.add('KeyA');
      if (mz > 0) inp.down.add('KeyS'); else if (mz < 0) inp.down.add('KeyW');
    };
    const holdKey = (c, on) => { if (on) { held.add(c); inp.down.add(c); } else { held.delete(c); inp.down.delete(c); } };
    if (!P || P.state === 'ko' || P.state === 'dying') { move(0, 0); holdKey('KeyJ', false); return; }
    if (P.state === 'latched' || P.state === 'grabbed' || P.state === 'held' || P.latchers?.length || P.wrapped || P.snatched || P.lzHeld || P.drone) {
      move(Math.random() < .5 ? 1 : -1, 0); if (T > M.atkT) { M.atkT = T + (PR.react > .2 ? .11 : .07); tap('KeyJ'); } return;
    }
    if (P.state === 'grab') {
      move(0, 0); if (T > M.atkT) { M.atkT = T + .3; if (M.grabStep++ < 2) tap('KeyJ'); else { tap('KeyL'); M.grabStep = 0; PT.throws++; } } return;
    }
    const fl = (x, z) => g.floorAt(x, z);
    const okFloor = (x, z) => { const f = fl(x, z); return f > -95 && f < P.y + 0.6 && f > P.y - 1.5; };
    const vis = a => Math.abs(a.x - g.camX) < g.viewHalf + 1;
    const foes = g.enemies.filter(e => !e.dead && !e.remove && e.state !== 'dying' && e.team === 'enemy' && vis(e));
    const dist = e => Math.abs(e.x - P.x) + 2 * Math.abs(e.z - P.z);
    foes.sort((a, b) => dist(a) - dist(b));
    const w = P.weapon, reach = w ? 1.6 : 1.05;
    let mx = 0, mz = 0;
    const hpR = P.hp / P.maxHp;
    // 초심자: 가끔 아무 때나 점프·대쉬 (버튼을 눌러 보는 사람)
    if (PR.randJump && T > M.rndT) {
      M.rndT = T + 1 + Math.random() * 2;
      if (Math.random() < PR.randJump && P.grounded) tap('KeyK');
      else if (Math.random() < PR.randDash && P.dashCd <= 0 && foes[0]) { move(Math.sign(foes[0].x - P.x) || 1, 0); tap('KeyI'); if (Math.random() < .5) M.dashJ = T + .08; }
    }
    if (M.dashJ && T > M.dashJ) { M.dashJ = 0; tap('KeyJ'); }
    // 바닥 위험(전기 바닥·불바다·보스 표시 자리) — 보통·숙련만
    const hazards = [];
    if (PR.hazard) {
      for (const t of g.traps || []) if (t.zones) for (const zn of t.zones) if (!zn.done) hazards.push(zn.w ? { x: zn.x, z: zn.z, w: zn.w / 2 + .35, d: zn.d / 2 + .35 } : { x: zn.x, z: zn.z, r: zn.r + .45 });
      for (const f of g.tgd?.fires || []) hazards.push({ x: f.x, z: f.z, r: f.r + .35 });
      for (const f of g.lz?.fires || []) hazards.push({ x: f.x, z: f.z, r: f.r + .35 });
      // 터지기 직전인 것: 불붙은 드럼통·오토바이(fuse), 불붙은 차, 심지에 불 붙인 폭죽 꼬마
      for (const o of g.props || []) if (o.fuse >= 0 && !o.broken) hazards.push({ x: o.x, z: o.z, r: (o.kind === 'moto' ? 2.6 : 2.3) + .5 });
      for (const c of g.stage?.solids || []) if (c.car && c.fuse >= 0) hazards.push({ x: c.x + c.len / 2, z: c.z + c.dep / 2, r: 3.2 + .6 });
      for (const e of foes) if (e.attack?.def?.explode) hazards.push({ x: e.x, z: e.z, r: e.attack.def.explode.radius + .5 });
      for (const e of foes) { const m = e.attack?.qMark; if (m && e.attackPhase?.() !== 'recovery') hazards.push({ x: m[0], z: m[2], r: 2.3 * (e.scale || 1) * .55 + .8 }); }
    }
    const inHaz = (x, z) => hazards.some(hz => hz.r ? Math.hypot(x - hz.x, (z - hz.z) * 1.15) < hz.r : Math.abs(x - hz.x) < hz.w && Math.abs(z - hz.z) < hz.d);
    const tgd = g.enemies.find(e => e.def?.tgd && e.tg && !e.dead && !e.remove);
    if (tgd) { const r = dragonPlan(tgd); if (r) return; }
    function dragonPlan(D) {
      const ph = D.tg.ph, fly = ph === 'sky' || ph === 'sky2' || ph === 'intro';
      const fires = g.tgd?.fires || [];
      const inFire = (x, z) => fires.some(f => Math.hypot(f.x - x, (f.z - z) * 1.2) < f.r + .35);
      const sideZ = (az, w) => { const c = [az - w - 1.1, az + w + 1.1].filter(z => okFloor(P.x, z) && !inFire(P.x, z)); c.sort((a, b) => Math.abs(a - P.z) - Math.abs(b - P.z)); return c[0]; };
      const A = D.attack, k = A?.def?.tg || A?.key || '';
      if (PR.bossKnow && A && /breath|fan/i.test(String(k) + (A.key || '')) && A.aimZ != null && Math.abs(P.z - A.aimZ) < 1.6 && Math.random() < PR.dodgeP + .2) {
        const z = sideZ(A.aimZ, 1); if (z != null) { PT.tgDodge = (PT.tgDodge || 0) + 1; move(0, Math.sign(z - P.z)); return true; }
      }
      if (PR.hazard && !fly && inFire(P.x, P.z) && !(ph === 'down' || ph === 'collapse')) { PT.hazardDodges++; const z = sideZ(P.z, .6); move(0, z != null ? Math.sign(z - P.z) : 1); return true; }
      if (fly) {
        if (P.carry && (P.carry.kind === 'barrel' || P.carry.kind === 'moto')) {
          const s = Math.sign(D.x - P.x) || 1, dd = Math.abs(D.x - P.x);
          if (P.facing !== s) { move(s, 0); return true; }
          if (dd < 2.5) { move(-s, 0); return true; }
          if (dd > 13) { move(s, 0); return true; }
          if (!PR.dragonAir) { if (T > M.lT) { M.lT = T + .5; tap('KeyL'); PT.throws++; PT.tgGroundThrows = (PT.tgGroundThrows || 0) + 1; } move(0, 0); return true; }   // 초심자: 땅에서 던짐
          if (P.grounded && !M.tgJump && T > M.kT) { M.tgJump = T; M.kT = T + .6; tap('KeyK'); move(s, 0); return true; }
          if (!P.grounded && M.tgJump && T - M.tgJump > .12) { tap('KeyL'); M.tgJump = 0; PT.throws++; PT.tgAirThrows = (PT.tgAirThrows || 0) + 1; move(0, 0); return true; }
          if (P.grounded && M.tgJump && T - M.tgJump > .8) M.tgJump = 0;
          move(0, 0); return true;
        }
        if (P.carry) { tap('KeyL'); return true; }
        const b = g.props.filter(o => o.kind === 'barrel' && !o.broken && !(o.fuse >= 0) && g.floorAt(o.x, o.z) > -95).sort((a, c) => Math.abs(a.x - P.x) + Math.abs(a.z - P.z) - Math.abs(c.x - P.x) - Math.abs(c.z - P.z))[0];
        if (b && (PR.bossKnow || Math.abs(b.x - P.x) < 6)) {
          const dx = b.x - P.x, dz = b.z - P.z;
          if (Math.abs(dx) < 0.8 && Math.abs(dz) < 0.5) { if (T > M.lT) { M.lT = T + .3; tap('KeyL'); PT.tgPick = (PT.tgPick || 0) + 1; } move(0, 0); return true; }
          move(Math.abs(dx) > .3 ? Math.sign(dx) : 0, Math.abs(dz) > .25 ? Math.sign(dz) : 0); return true;
        }
        if (foes.some(e => e !== D && Math.abs(e.x - P.x) < 4)) return false;
        const tx = D.x - D.facing * 3; move(Math.abs(tx - P.x) > 1 ? Math.sign(tx - P.x) : 0, 0); return true;
      }
      if (P.carry && (P.carry.kind === 'barrel' || P.carry.kind === 'moto')) { const s = Math.sign(D.x - P.x) || 1; if (P.facing !== s) { move(s, 0); return true; } tap('KeyL'); PT.throws++; return true; }
      if (!PR.bossKnow) return false;   // 초심자: 땅의 용은 그냥 가까운 적처럼 때림 (일반 정책)
      const f = D.facing || 1, open = ph === 'down' || ph === 'collapse' || ph === 'stagger';
      const tx = D.x + f * (open ? 1.6 : 2.2), tz = D.z;
      const dx = tx - P.x, dz = tz - P.z;
      let mx = Math.abs(dx) > .35 ? Math.sign(dx) : 0, mz = Math.abs(dz) > .3 ? Math.sign(dz) : 0;
      if (!mx && !mz || (Math.abs(dx) < 1 && Math.abs(dz) < .5)) {
        if (P.facing !== -f) { move(-f, 0); return true; }
        if (T > M.atkT) { M.atkT = T + .12; tap('KeyJ'); }
        move(0, 0); return true;
      }
      if (mz && !okFloor(P.x, P.z + mz * .6)) mz = 0;
      move(mx, mz); return true;
    }
    // 1) 피하기
    if (T < M.dodgeUntil) { move(M.dodgeX || 0, M.dodgeZ); return; }
    if (PR.hazard && inHaz(P.x, P.z)) {
      const c = [[0, -1.2], [0, 1.2], [-1.5, 0], [1.5, 0], [-1.2, -1], [1.2, 1], [-1.2, 1], [1.2, -1]].filter(([ax, az]) => okFloor(P.x + ax, P.z + az) && !inHaz(P.x + ax, P.z + az));
      if (c.length) { const [ax, az] = c[0]; PT.hazardDodges++; M.dodgeUntil = T + .25; M.dodgeX = Math.sign(ax); M.dodgeZ = Math.sign(az); move(M.dodgeX, M.dodgeZ); return; }
      const hz = hazards.filter(h => h.r).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];   // 넓은 폭발 반경: 중심에서 곧장 멀어짐
      if (hz) { let ax = Math.sign(P.x - hz.x) || 1, az = Math.abs(P.z - hz.z) > .3 ? Math.sign(P.z - hz.z) : 0; if (!okFloor(P.x + ax * 1.5, P.z)) ax = -ax; if (az && !okFloor(P.x, P.z + az)) az = 0; PT.hazardDodges++; M.dodgeUntil = T + .25; M.dodgeX = ax; M.dodgeZ = az; move(ax, az); if (P.dashCd <= 0 && Math.random() < .3) tap('KeyI'); return; }
    }
    const threat = foes.find(e => {
      if (!e.attack || e.attackPhase?.() !== 'startup') return false;
      if (e.qaSeen !== e.attack) { e.qaSeen = e.attack; e.qaRoll = Math.random(); e.qaSeenT = T; }
      if (e.qaRoll > PR.dodgeP || T - e.qaSeenT < PR.react) return false;   // 반응 시간·놓침
      const d = e.attack.def, rng = (d.range ? d.range[1] : 1.2) * (e.scale || 1) + (d.dash ? 1.5 : .5) + (e.isBoss ? .8 : 0);
      const big = d.telegraph || e.isBoss || d.knockdown || (d.dmg || 0) >= 14 || (e.scale || 1) > 1.2;
      return big && Math.abs(e.x - P.x) < rng && Math.abs(e.z - P.z) < (d.depth || .6) + .5;
    });
    if (threat && T > M.dashT - 0.5) {
      const away = Math.sign(P.x - threat.x) || -1;
      let dz = P.z > 0.7 ? -1 : 1; if (!okFloor(P.x, P.z + dz * 1.2)) dz = -dz;
      PT.dodges++;
      if (P.dashCd <= 0 && Math.random() < .5 && okFloor(P.x + away * 2, P.z)) { move(away, 0); tap('KeyI'); M.dashT = T + .6; M.dodgeUntil = T + .25; M.dodgeX = away; M.dodgeZ = 0; }
      else { M.dodgeUntil = T + .35; M.dodgeX = 0; M.dodgeZ = dz; move(0, dz); M.dashT = T + .5; }
      return;
    }
    // 2) 들고 있는 것
    if (P.carry && !tgd) {
      const tgt = foes[0];
      if (tgt) { const s = Math.sign(tgt.x - P.x) || 1; if (P.facing !== s) { move(s, 0); return; } if (Math.abs(tgt.x - P.x) < 7 && T > M.lT) { M.lT = T + .5; tap('KeyL'); PT.throws++; move(0, 0); return; } move(s, Math.sign(tgt.z - P.z)); return; }
      if (T > M.lT) { M.lT = T + .5; tap('KeyL'); } return;
    }
    // 2.5) 보통·숙련: 드럼통이 가까이 있고 적이 몰려 있으면 들어서 던짐
    if (PR.grabP > 0 && !w && foes.length >= 3) {
      const b = g.props.find(o => o.kind === 'barrel' && !o.broken && !(o.fuse >= 0) && Math.abs(o.x - P.x) < 2.5 && Math.abs(o.z - P.z) < 1.2);
      if (b) { const dx = b.x - P.x, dz = b.z - P.z; if (Math.abs(dx) < .8 && Math.abs(dz) < .5) { if (T > M.lT) { M.lT = T + .4; tap('KeyL'); PT.barrelPicks = (PT.barrelPicks || 0) + 1; } move(0, 0); return; } return terrain(Math.sign(dx), Math.abs(dz) > .25 ? Math.sign(dz) : 0); }
    }
    // 3) 음식
    const food = g.items.filter(i => i.kind === 'food' && !i.remove && !i.ptGiveUp && Math.abs(i.x - P.x) < 9 && okFloor(i.x, i.z)).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x))[0];
    const near = foes.filter(e => Math.abs(e.x - P.x) < 1.6 && Math.abs(e.z - P.z) < .7).length;
    if (food && (P.maxHp - P.hp >= (food.heal ?? 30) * PR.foodFrac || hpR < .5) && (near === 0 || hpR < .4)) {
      if (food.ptChase == null) food.ptChase = T; else if (T - food.ptChase > 8) food.ptGiveUp = true;
      const dx = food.x - P.x, dz = food.z - P.z;
      mx = Math.abs(dx) > .2 ? Math.sign(dx) : 0; mz = Math.abs(dz) > .15 ? Math.sign(dz) : 0;
      return terrain(mx, mz);
    }
    // 4) 둘러싸이고 체력이 낮으면 대쉬로 빠져나감
    if (PR.fleeLow && hpR < .3 && near >= 2 && P.dashCd <= 0 && T > M.dashT) {
      const away = Math.sign(P.x - foes[0].x) || -1;
      if (okFloor(P.x + away * 2, P.z)) { move(away, 0); tap('KeyI'); M.dashT = T + 1.2; PT.dodges++; return; }
    }
    // 5) 맨손이면 근처 무기
    if (!w && (M.wDecide == null || T > M.wDecide)) { M.wDecide = T + 2; M.wWant = Math.random() < PR.weaponP; }
    if (!w && M.wWant && !(opt.trueEnd && g.run?.nightclub && (g.run.loop || 1) >= 2)) {
      const it = g.items.filter(i => i.kind === 'weapon' && !i.remove && !i.qaGiveUp && Math.abs(i.x - P.x) < 5 && Math.abs(i.z - P.z) < 3 && okFloor(i.x, i.z)).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x))[0];
      if (it && (!foes[0] || Math.abs(foes[0].x - P.x) > 2)) {
        if (it.qaChase == null) it.qaChase = T; else if (T - it.qaChase > 5) it.qaGiveUp = true;
        const dx = it.x - P.x, dz = it.z - P.z;
        if (Math.abs(dx) < .55 && Math.abs(dz) < .35) { if (T > M.lT) { M.lT = T + .35; tap('KeyL'); } move(0, 0); return; }
        return terrain(Math.abs(dx) > .25 ? Math.sign(dx) : 0, Math.abs(dz) > .2 ? Math.sign(dz) : 0);
      }
    }
    // [trueend-qa] TRUE=1: 진 엔딩 노리기 — ① 1회차 챕터 5에서 빈 전갈에 올라타 해금(바로 내림) ② 2회차 나이트클럽은 관객이 앞에 있으면 때리지 않음
    if (opt.trueEnd) {
      if (P.rpRide && !P.rpRide.rpMate) { PT.scorpMount = (PT.scorpMount || 0) + 1; if (T > M.lT) { M.lT = T + .6; tap('KeyL'); } move(0, 0); return; }
      const es = !PT.scorpMount && g.actors.find(a => a.rpEmpty && !a.dead && !a.remove && Math.abs(a.x - P.x) < 8);
      if (es && (!foes[0] || Math.abs(foes[0].x - P.x) > 1.6)) {
        const dx = es.x - P.x, dz = es.z - P.z;
        if (Math.abs(dx) < 1.2 && Math.abs(dz) < .5) { if (T > M.lT) { M.lT = T + .4; tap('KeyL'); } move(0, 0); return; }
        return terrain(Math.abs(dx) > .4 ? Math.sign(dx) : 0, Math.abs(dz) > .25 ? Math.sign(dz) : 0);
      }
    }
    const careful = opt.trueEnd && g.run?.nightclub && (g.run.loop || 1) >= 2;
    const crowdIn = (side, rng) => careful && g.actors.find(d => d.neutral && d.type === 'dancer' && !d.dead && !d.remove && (d.x - P.x) * side > -.6 && (d.x - P.x) * side < rng && Math.abs(d.z - P.z) < .8);
    // 6) 싸움
    let t = foes[0];
    if (PR.punish) { const st = foes.find(e => e.isBoss && (e.btStuck || e.qStuck || e.rpStuck)); if (st) { t = st; if (!M.pun || M.pun !== st.attack) { M.pun = st.attack; PT.punishes++; } } }
    if (t && (g.lock || Math.abs(t.x - P.x) < 7)) {
      const dx0 = t.x - P.x, side0 = Math.sign(dx0) || 1;
      // 숙련: 등 뒤 쪽 자리 (적이 반대를 보고 있으면 그대로, 아니면 그대로 정면)
      const dx = dx0, dz = t.z - P.z, side = side0, sc = t.scale || 1;
      const ideal = reach * .7 * Math.max(1, sc * .8);
      if (Math.abs(dz) > PR.laneTol) mz = Math.sign(dz);
      if (Math.abs(dx) > ideal + .35) mx = side; else if (Math.abs(dx) < ideal - .5) mx = -side;
      // 숙련: 거리 2.5~4 m에 라인이 맞으면 숄더 태클로 들어감
      if (PR.dashAtk && P.dashCd <= 0 && Math.abs(dz) < .3 && Math.abs(dx) > 2.2 && Math.abs(dx) < 4 && P.facing === side && !t.isBoss && T > M.dashT && (t.qaDashN = (t.qaDashN || 0)) < 2 && [1, 2, 3, 4].every(d => okFloor(P.x + side * d, P.z))) { move(side, 0); tap('KeyI'); M.dashT = T + .9; M.dashJ = T + .06; PT.dashAtks++; t.qaDashN++; return; }
      const air = t.y - fl(t.x, t.z) > 1.2 * sc;
      if (Math.abs(dz) < PR.laneTol + .11 && Math.abs(dx) < reach + .4 * sc) {
        if (P.facing !== side) mx = side;
        else {
          const hold = w && (w.type === 'chainsaw' || w.type === 'flamer');
          const dn = crowdIn(side, reach + 1.4);
          if (dn) { holdKey('KeyJ', false); PT.crowdHold = (PT.crowdHold || 0) + 1; mz = Math.sign(P.z - dn.z) || 1; mx = -side; return terrain(mx, mz); }
          if (hold) { holdKey('KeyJ', true); }
          else if (T > M.atkT) {
            M.atkT = T + rr(PR.atk);
            if (!careful && !w && !t.isBoss && sc <= 1.1 && Math.abs(dx) < .85 && Math.random() < PR.grabP) { tap('KeyL'); PT.grabs++; }
            else if (air && P.grounded && T > M.kT) { M.kT = T + .8; tap('KeyK'); }
            else tap('KeyJ');
          }
        }
      } else holdKey('KeyJ', false);
      return terrain(mx, mz);
    }
    holdKey('KeyJ', false);
    const crate = g.props.find(o => !o.broken && (o.kind === 'crate' || o.kind === 'jerkyRack') && o.x > P.x - .5 && o.x - P.x < 3 && Math.abs(o.z - P.z) < 2.5);
    if (crate) {
      const dx = crate.x - P.x, dz = crate.z - P.z;
      if (Math.abs(dz) > .25) mz = Math.sign(dz);
      if (Math.abs(dx) > 1.1) mx = Math.sign(dx);
      else if (P.facing !== (Math.sign(dx) || 1)) mx = Math.sign(dx) || 1;
      else if (Math.abs(dz) < .35 && T > M.atkT) { M.atkT = T + .2; tap('KeyJ'); }
      return terrain(mx, mz);
    }
    mx = 1;
    if (T - M.prog.t > 4) mz = M.laneTry;
    return terrain(mx, mz);

    function terrain(mx, mz) {
      if (mx && P.grounded) {
        const f1 = fl(P.x + mx * .7, P.z);
        const pit = f1 <= -95;
        let skip = false;
        if (pit && PR.jumpMiss) {   // 초심자: 낭떠러지 앞에서 점프를 가끔 놓침 (그 낭떠러지 자리마다 한 번 정함)
          const key = Math.round(P.x * 2) + ':' + Math.round(P.z);
          if (!M.pitSkip.has(key)) M.pitSkip.set(key, Math.random() < PR.jumpMiss);
          skip = M.pitSkip.get(key);
        }
        if (!skip && (pit || (f1 > P.y + .4 && f1 <= P.y + 1.3)) && T > M.kT) { M.kT = T + .5; tap('KeyK'); }
        else if (f1 > P.y + 1.3) mz = mz || M.laneTry;
      }
      if (mz && !okFloor(P.x, P.z + mz * .6) && fl(P.x, P.z + mz * .6) <= -95) mz = 0;
      if (PR.hazard && (mx || mz) && inHaz(P.x + mx * .6, P.z + mz * .5) && !inHaz(P.x, P.z)) { mx = 0; mz = 0; }   // 위험한 바닥으로 들어가지 않음
      move(mx, mz);
      if (Math.abs(P.x - M.prog.x) > 1.5 || g.lock) M.prog = { x: P.x, t: T };
      else if (T - M.prog.t > 6) { M.laneTry = -M.laneTry; M.prog.t = T - 2; if (T > M.kT) { M.kT = T + 1; tap('KeyK'); } PT.stuck++; }
    }
  }
  setInterval(() => {
    if (!g || !g.running || g.lock || g.bonus) { if (g?.player) M.far = { x: g.player.x, t: g.time }; return; }
    M.far ??= { x: g.player.x, t: g.time };
    if (Math.abs(g.player.x - M.far.x) > 3) { M.far = { x: g.player.x, t: g.time }; return; }
    if (g.time - M.far.t > 45) {
      const P = g.player, s = g.stage.safeSpot?.(P.x + 2.5, P.z) ?? { x: P.x + 2.5, z: P.z };
      P.x = s.x; P.z = s.z; const f = g.floorAt(s.x, s.z); if (f > -95) { P.y = f; P.vy = 0; }
      PT.nudges++; ev('nudge', { x: +P.x.toFixed(1) }); M.far = { x: P.x, t: g.time };
    }
  }, 1000);
  const wait = setInterval(() => { if (window.__game?.player && window.__game.update) { clearInterval(wait); install(); } }, 50);
}

// ---------------------------------------------------------------- 바깥: 판 진행
const RESULT = () => {
  const g = window.__game, PT = window.__pt, P = g.player;
  return { ...PT, events: PT.events.slice(-300), killTimes: undefined, nKills: PT.killTimes.length, endChapter: g.run.chapter, endLoop: g.run.loop || 1, endStage: g.run.stage, endZone: g.zoneIdx, nZones: g.stage?.zones?.length, endX: +P.x.toFixed(1), L: g.stage?.L, hpOut: Math.round(P.hp), maxHpOut: P.maxHp,
    gameSec: +(g.time - (PT.t0 ?? g.time)).toFixed(0), kills: g.run.kills, scrap: Math.round(g.run.scrap), banked: g.run.banked || 0, perksEnd: [...g.run.perks], tgLog: g.tgLog ? { ...g.tgLog } : null, atkCensus: PT.atkCensus || null, foeLog: g.foeLog ? { ...g.foeLog } : null,
    bossNow: (() => { const d = g.enemies.find(e => e.isBoss && !e.dead); return d ? { type: d.type, hp: +(d.hp / d.maxHp).toFixed(2), ph: d.tg?.ph ?? d.rpPhase ?? null } : null; })(),
    meta: (() => { try { const m = JSON.parse(localStorage.getItem(window.__alpha3 === false ? 'pixelquest_meta_old' : 'pixelquest_meta_v1')); return { scrap: m.scrap, up: m.up || m.upgrades, bestChapter: m.bestChapter, runs: m.runs, wins: m.wins }; } catch { return null; } })() };
};
async function screenState(page) {
  return page.evaluate(() => {
    const g = window.__game, PT = window.__pt, q = s => document.querySelector(s);
    return { tally: q('.bonusres h1')?.textContent || null, perk: document.querySelectorAll('[data-perk]').length, hubBtn: !!q('[data-act="hub"]'), cont: !!q('#screen [data-act="cont"]'), hgo: q('.hgo')?.dataset.act || null,
      ending: !!q('.endscr'), lose: !!q('#screen h1.lose'), win: !!q('#screen h1.win'), running: g?.running, boss: PT?.bossDead, stage: g?.run?.stage, zone: g?.zoneIdx, nz: g?.stage?.zones?.length,
      x: g?.player?.x, L: g?.stage?.L, hp: g?.player?.hp, max: g?.player?.maxHp, deaths: PT?.deaths.length, chapter: g?.run?.chapter, loop: g?.run?.loop, bonus: !!g?.bonus };
  });
}
async function pickPerk(page) {
  return page.evaluate(() => { const b = [...document.querySelectorAll('[data-perk]')]; const T = x => x.classList.contains('t-l') ? 'l' : x.classList.contains('t-r') ? 'r' : 'c';
    const offer = b.map(x => ({ name: x.querySelector('.pn')?.textContent, tier: T(x), id: x.dataset.perk })); const i = Math.floor(Math.random() * b.length);
    const id = offer[i].name + '(' + offer[i].tier + ')'; window.__pt?.offers.push({ ch: window.__game.run.chapter, zone: window.__game.zoneIdx, offer, pick: id }); b[i].click(); window.__pt?.perks.push(id); return id; });
}
// 아지트에서 업그레이드 사기 (아케이드 모드): 사람이 흔히 고를 순서 — 체력·공격·무기 위력·구조 프로토콜·기술
const BUY_ORDER = ['p_hp', 'p_pow', 'p_wpow', 'b_rescue', 'p_hp', 'p_pow', 'p_regen', 'p_dash', 'p_wpow', 'p_hp', 'p_otg', 'p_combo', 'p_pow', 'p_hp', 'p_wspd', 'p_regen', 'p_hp', 'p_pow', 'p_wpow', 'p_hp', 'p_pow', 'p_wpow', 'p_back', 'p_speed',
  ...(A3 ? ['g_start', 'g_food', 'g_supply', 'g_gore', 'g_sever', 'g_gib', 'p_dur', 'p_throw', 'p_wspd', 'a_pow', 'p_speed', 'p_regen', 'p_scrap', 'a_speed'] : [])];   // [alpha3] 알파3 새 줄도 삼
async function shop(page) {
  const bought = [];
  for (let pass = 0; pass < 40; pass++) {
    let any = false;
    for (const panel of ['hero', 'bot']) {
      await page.evaluate(p => document.querySelector(`[data-open="${p}"]`)?.click(), panel); await page.waitForTimeout(150);
      for (const id of BUY_ORDER) {
        const ok = await page.evaluate(id => { const b = document.querySelector(`[data-buy="${id}"]:not([disabled])`); if (!b) return false; b.click(); return true; }, id);
        if (ok) { bought.push(id); any = true; await page.waitForTimeout(80); break; }
      }
      await page.keyboard.press('Escape'); await page.waitForTimeout(120);
      if (any) break;
    }
    if (!any) break;
  }
  return bought;
}

(async () => {
  const browser = await chromium.launch();
  const all = [];
  const file = `${OUT}/qa_${TAG}.json`;
  const plan = MODE === 'arcade' ? Array.from({ length: RUNS }, (_, i) => ({ ch: 'arc', run: i })) : CHS.flatMap(ch => Array.from({ length: RUNS }, (_, i) => ({ ch, run: i })));
  for (const { ch, run } of plan) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); const ok = f.startsWith(ROOT) && fs.existsSync(f) && fs.statSync(f).isFile(); r.fulfill({ status: ok ? 200 : 404, contentType: TYPES[path.extname(f)], body: ok ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(() => { window.__flat = true; try { localStorage.setItem('pq_god', '0'); localStorage.removeItem('pq_god'); } catch {} });
    await page.addInitScript(a3 => { window.__alpha3 = a3; }, A3);
    if (process.env.INIT) await page.addInitScript(d => { if (!sessionStorage.getItem('qaInit')) { sessionStorage.setItem('qaInit', 1); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); } }, JSON.parse(fs.readFileSync(process.env.INIT, 'utf8')));   // [trueend-qa] 이전 판 저장에서 이어 하기   // [alpha3] 기본 켬 · A3=0이면 끔
    await page.addInitScript(pageBot, { revive: MODE === 'arcade' ? false : REVIVE, speed: SPEED, profile: PROFILE, trueEnd: TRUE });
    await page.goto(`http://game.test/index.html${MODE === 'arcade' ? '' : '?dev=1'}`); await page.waitForTimeout(1500);
    await page.evaluate(() => { if (window.__game) window.__game.god = false; });
    const w0 = Date.now(); let end = 'timeout', lastLog = 0; const tallies = [], attempts = [], shopLog = [], trueLog = []; let endShot = 0;
    if (MODE === 'arcade') { await page.click(process.env.INIT ? '[data-act="cont"]' : '[data-act="start"]'); }
    else { await page.click(`[data-act="devch${ch}"]`); }
    await page.waitForTimeout(800);
    let tries = 0, stuckN = 0, lastX = null;
    while (Date.now() - w0 < MAXMIN * 60000) {
      await page.waitForTimeout(400);
      const st = await screenState(page);
      if (Date.now() - lastLog > 30000) { lastLog = Date.now(); console.log(`[${PROFILE} ch${ch}#${run}] ${((Date.now() - w0) / 60000).toFixed(1)}분 c${st.chapter}${st.loop > 1 ? 'L' + st.loop : ''} s${st.stage} z${st.zone}/${st.nz} x${st.x?.toFixed(0)}/${st.L} hp${Math.round(st.hp)}/${st.max} 쓰러짐${st.deaths}${st.bonus ? ' 보너스' : ''}`); }
      if (Date.now() - lastLog < 500 && st.x != null) {   // 진행 막힘 진단: 30초 기록 세 번 동안 제자리면 상태를 찍어 둠
        stuckN = Math.abs(st.x - (lastX ?? -99)) < 1.5 && !st.bonus ? stuckN + 1 : 0; lastX = st.x;
        if (stuckN === 3) { const snap = await page.evaluate(() => { const g = window.__game, P = g.player; return { lock: !!g.lock, q: g.lock?.queue?.length, P: { x: +P.x.toFixed(1), y: +P.y.toFixed(1), z: +P.z.toFixed(1), st: P.state, carry: P.carry?.kind, w: P.weapon?.type }, keys: [...g.input.down], foes: g.enemies.filter(e => !e.dead && !e.remove).map(e => `${e.type}@${e.x.toFixed(1)},${e.y.toFixed(1)},${e.z.toFixed(1)} ${e.state} hp${Math.round(e.hp)} ${e.team}`).slice(0, 12), traps: (g.traps || []).filter(t => t.zones?.length).length }; }); console.log('  [막힘] ' + JSON.stringify(snap)); await page.evaluate(s => window.__pt.stuckSnaps = [...(window.__pt.stuckSnaps || []), s], snap); }
      }
      if (st.ending) {   // [trueend-qa] 엔딩: Esc만 (Enter는 결과 화면을 넘겨 버림) · 카드 글씨·스크린샷 기록
        await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
        const card = await page.evaluate(() => { const e = document.querySelector('.endscr'); return e && /HAPPY|해피|엔딩/i.test(e.innerText) ? e.innerText.replace(/\s+/g, ' ').slice(0, 160) : null; });
        if (card && Date.now() - endShot > 20000) { endShot = Date.now(); const loop = await page.evaluate(() => window.__game?.run?.loop || 1); trueLog.push({ at: 'ending', loop, card }); console.log(`[${PROFILE} arc#${run}] 엔딩 카드 (${loop}회차): ${card}`); await page.screenshot({ path: `${SHOTS}/qa_${TAG}_ending_L${loop}.png` }).catch(() => {}); }
        continue;
      }
      if (st.tally) {
        tallies.push(st.tally);
        const boss = /BOSS/i.test(st.tally);
        await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.keyboard.press('Enter');
        if (boss && MODE !== 'arcade') { end = 'clear'; break; }
        continue;
      }
      if (st.perk) { const pk = await pickPerk(page); console.log(`[${PROFILE} ch${ch}#${run}] 특성: ${pk}`); continue; }
      if (MODE !== 'arcade') {
        if (st.boss && st.chapter === 6) { await page.waitForTimeout(2500); end = 'clear'; break; }
        if (st.hubBtn || st.lose) { end = st.boss ? 'clear' : 'dead'; break; }
        continue;
      }
      // ---- 아케이드: 챕터 결과 → 아지트 → 쇼핑 → 다음 챕터 / 쓰러짐 → 아지트 → 쇼핑 → 이어서
      if (st.win || st.lose) {
        const c = await page.evaluate(() => { const g = window.__game; return { ch: g.run.chapter, loop: g.run.loop || 1, t: +(g.time - window.__pt.t0).toFixed(0), scrap: window.__game.run.banked }; });
        attempts.push({ result: st.win ? 'clear' : 'dead', ...c, wallMin: +((Date.now() - w0) / 60000).toFixed(1), death: st.lose ? (await page.evaluate(() => window.__pt.deaths.slice(-1)[0] || null)) : null });
        console.log(`[${PROFILE} arc#${run}] ${st.win ? '클리어' : '쓰러짐'} c${c.ch} (시도 ${attempts.length})`);
        if (st.lose) { tries++; if (tries > RETRIES) { end = 'dead'; break; } }
        if (st.win && c.ch === 6 && c.loop >= LOOPS) { end = 'ending'; break; }   // [alpha3] LOOPS=2면 2회차 챕터 6까지
        await page.evaluate(() => document.querySelector('#screen [data-act="hub"]')?.click()); await page.waitForTimeout(700);
        if (TRUE && st.win && c.ch === 6 && c.loop === 1) {   // [trueend-qa] 1회차 엔딩과 다른 동료로
          const sw = await page.evaluate(async k => {
            const m = JSON.parse(localStorage.getItem(k) || '{}'); const first = m.a3?.endLoop?.[1];
            document.querySelector('[data-open="bot"]')?.click(); await new Promise(r => setTimeout(r, 400));
            const want = first === 'scorpion' ? 'pearl' : 'scorpion';
            document.querySelector(`[data-mate="${want}"]`)?.click(); await new Promise(r => setTimeout(r, 300));
            const m2 = JSON.parse(localStorage.getItem(k) || '{}');
            return { first, want, mate: m2.mate, unlock: !!m2.unlocks?.scorpionMate };
          }, MKEY);
          await page.keyboard.press('Escape'); await page.waitForTimeout(200);
          console.log(`[${PROFILE} arc#${run}] 1회차 엔딩 ${sw.first} → 2회차 동료 ${sw.mate} (전갈 해금 ${sw.unlock})`);
          trueLog.push({ at: 'loop1end', ...sw });
        }
        if (c.ch === 4) { const nc = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}').a3?.nc, MKEY); trueLog.push({ at: 'nc', loop: c.loop, nc }); console.log(`[${PROFILE} arc#${run}] 나이트클럽 손님 기록 ${JSON.stringify(nc)}`); }
        const b = await shop(page); shopLog.push({ after: attempts.length, ch: c.ch, loop: c.loop, result: st.win ? 'clear' : 'dead', bought: b, meta: await page.evaluate(k => JSON.parse(localStorage.getItem(k))?.scrap, MKEY) });
        console.log(`[${PROFILE} arc#${run}] 구매: ${b.join(',') || '-'}`);
        await page.waitForTimeout(300);
        await page.evaluate(() => document.querySelector('.hgo')?.click()); await page.waitForTimeout(1500);
        await page.evaluate(() => { window.__pt.bossDead = false; });
        continue;
      }
      // '이어서 하기' 뒤 아지트는 다시 '다음 스테이지로' 단추를 보여 줌 → 한 번 더 누름
      if (st.hgo && !st.running) { await page.evaluate(() => document.querySelector('.hgo')?.click()); await page.waitForTimeout(1500); continue; }
    }
    const res = await page.evaluate(RESULT);
    res.end = end; res.wallMin = +((Date.now() - w0) / 60000).toFixed(1); res.tallies = tallies; res.errs = errs.slice(0, 5); res.ch = ch; res.run = run; res.mode = MODE; res.attempts = attempts; res.shop = shopLog; res.trueLog = trueLog; res.crowdKills = await page.evaluate(() => window.__pt.crowdKills || []); res.finalA3 = await page.evaluate(k => { const m = JSON.parse(localStorage.getItem(k) || '{}'); return { endLoop: m.a3?.endLoop, nc: m.a3?.nc, trueEnd: m.a3?.trueEnd, dual: m.unlocks?.dualMate, mate: m.mate }; }, MKEY);
    await page.screenshot({ path: `${SHOTS}/qa_${TAG}_${ch}_${run}.png` }).catch(() => {});
    if (TRUE) { const dump = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))); fs.writeFileSync(`${OUT}/qa_${TAG}_storage.json`, JSON.stringify(dump)); }
    all.push(res);
    const dm = Object.entries(res.dmgBy).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}:${Math.round(v)}`).join(' ');
    console.log(`== [${PROFILE}] ch${ch}#${run} ${end} | ${res.wallMin}분 게임 ${res.gameSec}초 | 진행 c${res.endChapter} s${res.endStage} z${res.endZone}/${res.nZones} x${res.endX}/${res.L} | 쓰러짐 ${res.deaths.length} | 음식 ${res.food.n}(+${Math.round(res.food.heal)}) | 처치 ${res.kills} | 골드 ${res.scrap}+${res.banked} | ${dm}${res.policyErr ? ' | ERR ' + res.policyErr : ''}`);
    fs.writeFileSync(file, JSON.stringify(all, null, 1));
    await page.close();
  }
  await browser.close();
})();
