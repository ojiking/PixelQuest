// [goldaxe] 황금 대도끼 (엔딩 뒤 이스터에그 무기) 검증
//  1) 해금 전 보통 판: 무기 목록·무기 뽑기·시작 무기에 절대 안 나옴
//  2) 해금(meta.unlocks.goldAxe) 뒤 보통 판: 무기 뽑기에 드물게 나옴 (GOLD_AXE.dropWeight)
//  3) 무기방: 진열대에 늘 있음 · 소방 도끼보다 긴 리치 · 깡패 한 방 · 부위 절단 · 보스는 한 방에 안 죽음 · PageUp 해금 켬/끔
//  4) 고품질 스크린샷: 적들 사이에서 든 모습, 소방 도끼와 크기 비교 (out/gold_axe_*.jpg)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node gold_axe.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const fails = [], errs = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };

async function open(browser, { meta, hq } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(([m, hq]) => {
    if (sessionStorage.getItem('__init')) return; sessionStorage.setItem('__init', '1');
    try { localStorage.clear(); if (m) localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } catch {}
    if (hq) window.__forceHQ = true;
  }, [meta || null, !!hq]);
  await page.goto('http://game.test/index.html'); await page.waitForFunction(() => window.__game); await page.waitForTimeout(1200);
  return page;
}
const startNormal = async page => {
  await page.keyboard.press('Enter'); await page.waitForTimeout(250); await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__game.run && !window.__game.run.lab && window.__game.player);
  await page.waitForTimeout(500);
};
const sample = page => page.evaluate(async () => {
  const G = await import('/js/game.js'), g = window.__game, n = 20000; let hit = 0;
  for (let i = 0; i < n; i++) if (G.rollWeapon() === 'goldaxe') hit++;
  return { hit, n, pool: g.stats.unlocked.weapons, start: g.player.weapon?.type ?? null, enemyArms: g.enemies.map(e => e.weapon?.type).filter(Boolean) };
});

(async () => {
  const browser = await chromium.launch();
  // ---- 1) 해금 전 보통 판
  {
    const page = await open(browser);
    await startNormal(page);
    const s = await sample(page);
    check(!s.pool.includes('goldaxe'), '해금 전: 이번 판 무기 목록에 없음');
    check(s.hit === 0, `해금 전: 무기 뽑기 ${s.n}번 중 0번 (${s.hit})`);
    check(s.start !== 'goldaxe' && !s.enemyArms.includes('goldaxe'), '해금 전: 시작 무기·적 무기 아님');
    await page.close();
  }
  // ---- 2) 해금 뒤 보통 판 (엔딩 훅 markEndingSeen과 같은 저장 상태)
  {
    const page = await open(browser, { meta: { unlocks: { goldAxe: true }, endingSeen: true } });
    const hook = await page.evaluate(async () => { const M = await import('/js/meta.js'); const m = { unlocks: {} }; const first = M.markEndingSeen(m), again = M.markEndingSeen(m); return { first, again, open: M.goldAxeOpen(m), lock: M.goldAxeOpen({ unlocks: {} }) }; });
    check(hook.first && !hook.again && hook.open && !hook.lock, `엔딩 훅 markEndingSeen: 처음만 true, 해금 켜짐 (${JSON.stringify(hook)})`);
    await startNormal(page);
    const s = await sample(page);
    check(s.pool.includes('goldaxe'), '해금 뒤: 이번 판 무기 목록에 있음');
    const r = s.hit / s.n;
    check(r > .005 && r < .06, `해금 뒤: 무기 뽑기에 드물게 나옴 ${(r * 100).toFixed(2)}%`);
    await page.close();
  }
  // ---- 3) 무기방 (고품질 화면)
  {
    const page = await open(browser, { hq: true });
    await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
    const rack = await page.evaluate(() => window.__game.lab.slots.find(s => s.type === 'goldaxe'));
    check(!!rack, `무기방 진열대에 있음 (묶음 '${rack?.group}')`);
    await page.keyboard.press('Backquote'); await page.waitForTimeout(200);   // 옵션 창 접기 (화면을 가리지 않게)
    // ---- 4) 스크린샷 (싸우기 전, 피 안 묻은 상태): 적들 사이에서 어깨에 멘 모습 · 소방 도끼와 크기 비교 · 내려찍기·회전 자세
    //  적은 멈춰 세우고(update 끔) 맞지 않게 함 — 자세만 보려는 것
    await page.evaluate(async () => {
      const g = window.__game, p = g.player, { Item } = await import('/js/props.js');
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      g.lab.count = 0; for (const t of ['brute', 'boss']) { g.run.seen.add(t); g.run.introduced.add(t); }   // '새로운 적' 안내 띠가 화면을 가리지 않게
      p.x = 22; p.z = .2; p.facing = 1; p.setState('idle'); p.weapon = { type: 'goldaxe', dur: 99 };
      await new Promise(r => setTimeout(r, 1800));
      const put = (t, dx, dz, f) => { const e = g.spawnEnemy(t, 1); e.x = p.x + dx; e.z = p.z + dz; e.facing = f; e.invuln = 1e9; e.setState('idle'); e.update = () => {}; return e; };
      put('grunt', 2.4, .5, -1); put('brute', 3.6, -.6, -1); put('grunt', -2.0, .6, 1);
      const b = put('brute', -2.4, -.7, 1); b.weapon = { type: 'axe', dur: 99 };
      g.items.push(new Item('weapon', 'axe', p.x - .9, 1.9, { y: 0, vy: 0, dur: 99 }));
      g.items.push(new Item('weapon', 'goldaxe', p.x + .6, 2.2, { y: 0, vy: 0, dur: 99 }));
    });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SP}/gold_axe_hold.jpg`, type: 'jpeg', quality: 88 });
    const freeze = (key, t) => page.evaluate(([key, t]) => {
      const p = window.__game.player;
      p.weapon = { type: 'goldaxe', dur: 99 }; p.startAttack(key); p.attack.t = t; p.attack.activated = true; p.atkSpeed = 0;
      for (let i = 0; i < 40; i++) p.pose(1 / 30);
    }, [key, t]);
    await freeze('gaxe', .2); await page.waitForTimeout(500);
    await page.screenshot({ path: `${SP}/gold_axe_windup.jpg`, type: 'jpeg', quality: 88 });
    await freeze('gaxe', .42); await page.waitForTimeout(500);
    await page.screenshot({ path: `${SP}/gold_axe_chop.jpg`, type: 'jpeg', quality: 88 });
    await freeze('gaxeF', .4); await page.waitForTimeout(500);
    await page.screenshot({ path: `${SP}/gold_axe_spin.jpg`, type: 'jpeg', quality: 88 });
    await page.evaluate(() => { const g = window.__game, p = g.player; p.atkSpeed = 1; p.endAttack(); for (const e of g.enemies) { e.dead = true; e.remove = true; } g.items = g.items.filter(i => !(i.kind === 'weapon' && i.y === 0 && i.dur === 99)); });
    await page.waitForTimeout(300);
    // 리치·위력 비교: 같은 거리(2.6 m)의 깡패를 소방 도끼 / 황금 대도끼로 한 번 내려찍기
    const swing = (type, dist, enemy = 'grunt') => page.evaluate(async ([type, dist, enemy]) => {
      const g = window.__game, p = g.player;
      g.lab.attack = false; g.lab.count = 0;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      await new Promise(r => setTimeout(r, 120));
      p.x = 30; p.z = .6; p.facing = 1; p.vx = p.vz = 0; p.setState('idle'); p.weapon = { type, dur: 99 }; p.attack = null;
      await new Promise(r => setTimeout(r, 1200));   // 카메라가 따라올 때까지 (화면 밖 적은 화면 안으로 밀려 들어옴)
      const e = g.spawnEnemy(enemy, 1), pin = () => { e.x = p.x + dist; e.z = p.z; e.vx = e.vz = 0; e.facing = -1; e.cool = 99; };
      pin(); const hp0 = e.hp, sev0 = g.run.severs;
      for (let i = 0; i < 5; i++) { await new Promise(r => setTimeout(r, 30)); pin(); }
      // 고품질 화면은 느려서(프레임 사이가 김) 공격이 시작될 때까지 J를 누르고 있음 → 끝날 때까지 기다림
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
      for (let i = 0; i < 100 && p.state !== 'attack'; i++) await new Promise(r => setTimeout(r, 20));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' }));
      for (let i = 0; i < 200 && p.state === 'attack'; i++) await new Promise(r => setTimeout(r, 20));
      await new Promise(r => setTimeout(r, 300));
      return { hp0, hp: e.hp, dead: e.dead, gone: !!e.remove, lost: Object.entries(e.parts).filter(([, q]) => !q.alive).map(([k]) => k), severs: g.run.severs - sev0, boss: e.isBoss, x: +(e.x - p.x).toFixed(2) };
    }, [type, dist, enemy]);
    const ax = await swing('axe', 2.6), ga = await swing('goldaxe', 2.6);
    console.log('  소방 도끼 @2.6m:', JSON.stringify(ax)); console.log('  황금 대도끼 @2.6m:', JSON.stringify(ga));
    check(ax.hp === ax.hp0, '소방 도끼는 2.6 m 앞 적에 안 닿음');
    check(ga.dead, '황금 대도끼는 2.6 m 앞 깡패를 한 방에 처치');
    check(ga.severs > 0 || ga.lost.length > 0 || ga.gone, `황금 대도끼로 절단·두 동강 (부위 ${ga.lost.join('/') || '-'}, severs ${ga.severs}, 두 동강 ${ga.gone})`);
    const br = await swing('goldaxe', 1.6, 'brute');
    check(br.dead, `철거 덩치도 한 방 (${br.hp0} → ${br.hp})`);
    const bs = await swing('goldaxe', 1.8, 'boss');
    console.log('  보스 한 방:', JSON.stringify(bs));
    check(!bs.dead && bs.hp < bs.hp0 - 30, `보스는 크게 다치지만 한 방에 안 죽음 (${bs.hp0} → ${bs.hp})`);
    // 마무리(두 번째 콤보) 회전 베기: 뒤쪽 적도 맞음
    const spin = await page.evaluate(async () => {
      const g = window.__game, p = g.player;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      await new Promise(r => setTimeout(r, 120));
      p.x = 30; p.z = .6; p.facing = 1; p.setState('idle'); p.weapon = { type: 'goldaxe', dur: 99 };
      await new Promise(r => setTimeout(r, 600));
      const front = g.spawnEnemy('grunt', 1); front.x = p.x + 1.8; front.z = p.z; front.cool = 99;
      const J = async (n) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })); for (let i = 0; i < 100 && !(p.attack && p.comboIdx === n); i++) await new Promise(r => setTimeout(r, 20)); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })); };
      await J(0);
      const back = g.spawnEnemy('grunt', 1); back.x = p.x - 1.8; back.z = p.z; back.cool = 99;
      for (let i = 0; i < 100 && p.attack && !p.attack.activated; i++) await new Promise(r => setTimeout(r, 20));
      await new Promise(r => setTimeout(r, 40));
      await J(1);   // 첫 타 판정 뒤 다시 J → 마무리 회전
      for (let i = 0; i < 200 && p.state === 'attack'; i++) { await new Promise(r => setTimeout(r, 20)); if (!back.dead && p.attack?.def.anim !== 'wspin') { back.x = p.x - 1.8; back.z = p.z; } }
      await new Promise(r => setTimeout(r, 300));
      return { front: front.dead, back: back.dead };
    });
    check(spin.front && spin.back, `마무리 회전 베기가 뒤쪽 적까지 벰 (${JSON.stringify(spin)})`);
    // PageUp: 본 게임 해금 켬/끔 (저장)
    const tog = async () => { await page.keyboard.press('PageUp'); await page.waitForTimeout(150); return page.evaluate(() => JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}').unlocks?.goldAxe ?? false); };
    const on = await tog(), off = await tog();
    check(on === true && off === false, `무기방 PageUp으로 해금 켬/끔 (${on} → ${off})`);
    await page.close();
  }
  check(errs.length === 0, '오류 없음 ' + errs.slice(0, 3).join(' | '));
  console.log(fails.length ? 'FAILS: ' + JSON.stringify(fails) : 'ALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
