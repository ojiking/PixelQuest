// 갱스터 도발 확인 (무기방): ' 키 → 가장 가까운 적이 멈춰 서서 비웃음(웃음 소리 + 자세, 그동안 공격 안 함)
// 적이 주인공을 넘어뜨리면 잠시 뒤 비웃음, 도발 간격(TAUNT.gap) 지킴. 스크린샷 out/taunt.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.mouse.click(640, 360);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await wait(1500);
  await page.keyboard.press('KeyX'); await wait(1200);   // 입력 한 번 → 소리 재료 불러오기
  await ev(() => { const g = window.__game; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; } window.__screamLog = []; });
  // 1) ' 키: 바로 비웃음
  await ev(() => { const g = window.__game, p = g.player, e = g.spawnEnemy('brute', 1); e.x = p.x + 2.6; e.z = p.z; e.cool = 0; window.__e = e; });
  await wait(300);
  await page.keyboard.press('Quote'); await wait(250);
  const a = await ev(() => { const e = window.__e; return { state: e.state, tauntT: e.tauntT, log: window.__screamLog.map(x => x.kind + ':' + x.f.split('/').pop() + ':' + x.len.toFixed(2)) }; });
  console.log("' 키 →", JSON.stringify(a));
  await page.screenshot({ path: `${SP}/taunt.png` });
  if (a.state !== 'taunt') fails.push('도발 자세로 안 바뀜');
  if (!a.log.some(s => s.startsWith('taunt:laugh_'))) fails.push('웃음 소리가 안 남');
  // 도발 중엔 공격 안 함 (적 공격 켜도)
  await ev(() => { window.__game.lab.attack = true; window.__atk = false; const e = window.__e, sa = e.startAttack.bind(e); e.startAttack = k => { if (e.state === 'taunt') window.__atk = true; return sa(k); }; });
  await wait(800);
  if (await ev(() => window.__atk)) fails.push('도발 중에 공격함');
  await wait(1200);
  const after = await ev(() => window.__e.state);
  console.log('도발 끝난 뒤 상태:', after);
  if (after === 'taunt') fails.push('도발이 끝나지 않음');
  // 2) 적이 주인공을 넘어뜨림 → 잠시 뒤 비웃음 (확률 1로 시험)
  await ev(async () => { const { TAUNT } = await import('./js/config.js'); TAUNT.knock.chance = 1; const g = window.__game; g.lab.attack = false; g.lastTaunt = -99; window.__screamLog.length = 0;
    const { applyHit } = await import('./js/combat.js'); const e = g.spawnEnemy('grunt', 1); e.x = g.player.x + 1.2; e.z = g.player.z; e.cool = 99;
    applyHit(g, g.player, { attacker: e, dmg: 1, knock: 3, dir: -1, zone: 'mid', knockdown: true, sever: 0, hitstop: 0, shake: 0 }); });
  await wait(2500);
  const b = await ev(() => ({ log: window.__screamLog.filter(x => x.kind === 'taunt').length, taunting: window.__game.enemies.filter(e => e.state === 'taunt').length, last: window.__game.lastTaunt }));
  console.log('넘어뜨린 뒤:', JSON.stringify(b));
  if (!(b.last > 0)) fails.push('주인공을 넘어뜨린 뒤 비웃지 않음');
  // 3) 간격: 곧바로 다시 넘어뜨려도 5초 안엔 또 안 웃음
  const t0 = await ev(() => window.__game.lastTaunt);
  await ev(async () => { const g = window.__game, { applyHit } = await import('./js/combat.js'); g.player.setState('idle'); g.player.invuln = 0; const e = g.enemies.find(o => !o.dead); applyHit(g, g.player, { attacker: e, dmg: 1, knock: 3, dir: -1, zone: 'mid', knockdown: true, sever: 0, hitstop: 0, shake: 0 }); });
  await wait(1500);
  if (await ev(() => window.__game.lastTaunt) !== t0) fails.push('도발 간격(5초)을 안 지킴');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
