// 타격음 녹음 확인: 무기방에서 녹음이 나고, / 키로 끄면 합성음, 본 게임 기본은 녹음(2026-12-01 승인)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage();
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = f => page.evaluate(f);
  if (!(await ev(async () => (await import('./js/sfx.js')).recHitsOn()))) fails.push('본 게임 기본이 녹음이 아님 (2026-12-01 승인: 기본 = 녹음)');
  await page.mouse.click(400, 300);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  const hit = () => ev(async () => {
    const g = window.__game, { applyHit } = await import('./js/combat.js');
    const rec = []; const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer) rec.push(+this.buffer.duration.toFixed(2)); return st.apply(this, a); };
    for (const e of g.enemies) { e.remove = true; e.dead = true; }
    const e = g.spawnEnemy('grunt', 1); e.x = g.player.x + 1; e.z = g.player.z; e.cool = 99; e.hp = 999;
    for (let i = 0; i < 4; i++) { applyHit(g, e, { attacker: g.player, dmg: 4, knock: 1, dir: 1, zone: 'high', sever: 0, hitstop: .03, shake: .02 }); await new Promise(r => setTimeout(r, 120)); }
    AudioBufferSourceNode.prototype.start = st;
    return rec.filter(d => d >= .11 && d <= .31 && d !== .74);   // 녹음 주먹 길이(0.12~0.3초)
  });
  const heavy = await ev(async () => {   // 묵직한 타격(넘어뜨림) → 묵직한 주먹 녹음 (0.19~0.33초)
    const g = window.__game, { applyHit } = await import('./js/combat.js'); const rec = []; const st = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer) rec.push(+this.buffer.duration.toFixed(2)); return st.apply(this, a); };
    for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('grunt', 1); e.x = g.player.x + 1; e.z = g.player.z; e.cool = 99; e.hp = 999;
      applyHit(g, e, { attacker: g.player, dmg: 16, knock: 5, dir: 1, zone: 'mid', knockdown: true, sever: 0, hitstop: .1, shake: .1 }); await new Promise(r => setTimeout(r, 150)); }
    AudioBufferSourceNode.prototype.start = st; return rec.filter(d => d >= .18 && d <= .33);
  });
  console.log('묵직한 타격: 재생된 녹음 길이', heavy.join(', '));
  if (heavy.length < 2) fails.push('묵직한 타격에 녹음이 안 남');
  const blunt = await ev(async () => {   // 무기 둔기 타격 → 둔기 녹음 (0.25~0.34초)
    const g = window.__game, { applyHit } = await import('./js/combat.js'); const rec = []; const st = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer) rec.push(+this.buffer.duration.toFixed(2)); return st.apply(this, a); };
    for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('grunt', 1); e.x = g.player.x + 1; e.z = g.player.z; e.cool = 99; e.hp = 999;
      applyHit(g, e, { attacker: g.player, dmg: 8, knock: 2, dir: 1, zone: 'mid', weaponHit: true, mode: 'knock', sever: 0, hitstop: .07, shake: .05 }); await new Promise(r => setTimeout(r, 150)); }
    AudioBufferSourceNode.prototype.start = st; return rec.filter(d => d >= .25 && d <= .35);
  });
  console.log('둔기 타격: 재생된 녹음 길이', blunt.join(', '));
  if (blunt.length < 2) fails.push('둔기 타격에 녹음이 안 남');
  const blade = await ev(async () => {   // 칼날 베기 → 칼날 녹음 (recHit 이름으로 확인)
    const g = window.__game, { applyHit } = await import('./js/combat.js'); const log = []; const rh = g.recHit; g.recHit = (n, k) => { const ok = rh(n, k); log.push(n + ':' + ok); return ok; };
    for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('grunt', 1); e.x = g.player.x + 1; e.z = g.player.z; e.cool = 99; e.hp = 999;
      applyHit(g, e, { attacker: g.player, dmg: 8, knock: 1, dir: 1, zone: 'arms', weaponHit: true, mode: 'cut', sever: 0, hitstop: .05, shake: .03 }); await new Promise(r => setTimeout(r, 150)); }
    g.recHit = rh; return log;
  });
  console.log('칼날 베기:', blade.join(' '));
  if (blade.filter(x => x === 'blade:true').length < 2) fails.push('칼날 베기에 녹음이 안 남');
  const kills = await ev(async () => {   // 강한 일격 처치 → 처치 녹음
    const g = window.__game, { applyHit } = await import('./js/combat.js'); const log = []; const rh = g.recHit; g.recHit = (n, k) => { const ok = rh(n, k); log.push(n + ':' + ok); return ok; };
    for (let i = 0; i < 2; i++) { const e = g.spawnEnemy('grunt', 1); e.x = g.player.x + 1; e.z = g.player.z; e.cool = 99;
      applyHit(g, e, { attacker: g.player, dmg: 999, knock: 6, dir: 1, zone: 'mid', weaponHit: true, mode: 'knock', strong: true, sever: 0, hitstop: .1, shake: .1 }); await new Promise(r => setTimeout(r, 200)); }
    g.recHit = rh; return log.filter(x => x.startsWith('kill'));
  });
  console.log('처치:', kills.join(' '));
  if (!kills.includes('kill:true')) fails.push('처치에 녹음이 안 남');
  const slam = await ev(async () => { const g = window.__game, e = g.spawnEnemy('grunt', 1); e.x = g.player.x + .8; e.z = g.player.z; e.cool = 99;   // 번쩍 들어 내동댕이 → 내동댕이 녹음
    const log = []; const rh = g.recHit; g.recHit = (n, k) => { const ok = rh(n, k); log.push(n + ':' + ok); return ok; };
    const p = g.player; p.grabbing = e; e.grabbedBy = p; p.grabT = 9; try { g.grabSlam(p); } catch (err) { log.push('err:' + err.message); }
    await new Promise(r => setTimeout(r, 300)); g.recHit = rh; return log; });
  console.log('내동댕이:', slam.join(' '));
  if (!slam.includes('slam:true')) fails.push('내동댕이에 녹음이 안 남');
  const shot = await ev(async () => { const g = window.__game, log = []; const rh = g.recHit; g.recHit = (n, k) => { const ok = rh(n, k); log.push(n + ':' + ok); return ok; };   // 샷건 발사 → 샷건 녹음
    g.muzzleFlash([g.player.x + .8, 1.2, g.player.z], 1); await new Promise(r => setTimeout(r, 200)); g.recHit = rh; return log; });
  const pump = await ev(async () => { const g = window.__game, log = []; const rh = g.recHit; g.recHit = (n, k) => { const ok = rh(n, k); log.push(n + ':' + ok); return ok; };
    g.shellEject(g.player); await new Promise(r => setTimeout(r, 150)); g.recHit = rh; return log; });
  console.log('샷건 장전:', pump.join(' '));
  if (!pump.includes('pump:true')) fails.push('샷건 장전에 녹음이 안 남');
  console.log('샷건:', shot.join(' '));
  if (!shot.includes('shotgun:true')) fails.push('샷건 발사에 녹음이 안 남');
  const pellets = await ev(async () => { const g = window.__game, { applyHit } = await import('./js/combat.js'), log = []; const rh = g.recHit; g.recHit = (n, k) => { log.push(n); return rh(n, k); };   // 샷건 산탄 명중 → 맞는 녹음 없음 (발사음이 맡음)
    const e = g.spawnEnemy('grunt', 1); e.x = g.player.x + 2; e.z = g.player.z; e.hp = 999; e.cool = 99;
    applyHit(g, e, { attacker: g.player, dmg: 20, knock: 5, dir: 1, zone: 'all', weaponHit: true, mode: 'blast', knockdown: true, sever: 0, hitstop: .1, shake: .1 });
    g.recHit = rh; return log; });
  if (pellets.length) fails.push('샷건 산탄 명중에 타격 녹음이 남: ' + pellets.join(','));
  const on = await hit();
  console.log('녹음 켬: 재생된 주먹 녹음 길이', on.join(', '));
  if (on.length < 3) fails.push('가벼운 주먹에 녹음이 안 남');
  await page.keyboard.press('Slash'); await page.waitForTimeout(200);
  const label = await ev(() => document.querySelector('[data-lab="rechits"]')?.textContent);
  const off = await hit();
  console.log('/ 키 →', label, '| 녹음 재생', off.length);
  if (!/끔/.test(label) || off.length) fails.push('/ 키로 끄면 합성음이어야 함');
  await ev(() => localStorage.removeItem('pq_rechits2'));
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
