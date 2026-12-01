// 맨홀 방패병 가드 한도 확인 (2026-12-01 사용자: '대쉬 공격 외에는 방법이 거의 없다', config.js SHIELD_GUARD)
// 정면 잽(6)을 하나씩 넣어: 예전 = 몇 대를 맞아도 막기만 함 / 새 방식 = 막을 수 있는 양(26)을 넘으면 가드 브레이크(5번째 잽)
// + 막혔을 때 밀려나는 속도·반격 대기 + 2초 쉬면 가드가 다시 참 + 무기방 . 키와 같은 game.aggro로 전환
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  const trial = (aggro, rest) => page.evaluate(async ([aggro, rest]) => {
    const { applyHit } = await import('./js/combat.js');
    const g = window.__game, p = g.player; g.aggro = aggro; g.running = false;   // 시간을 멈추고 판정만
    const e = g.spawnEnemy('shield', 1); e.x = p.x + 1.2; e.z = p.z; e.facing = -1; e.hp = e.maxHp = 9999; p.facing = 1;
    const out = []; let push = 0, counter = 0;
    for (let i = 0; i < 7; i++) {
      if (rest && i === 3) g.time += 2.5;   // 3대 막은 뒤 2.5초 쉼 → 가드가 다시 꽉 참
      const hp = e.hp; e.cool = 9; p.vx = 0;
      applyHit(g, e, { attacker: p, dmg: 6, knock: 1.2, dir: 1, zone: 'high', sever: 0, hitstop: 0, shake: 0 });
      const broke = e.guardBroken > 0; out.push(broke ? 'B' : e.hp < hp ? 'H' : '-');
      if (i === 0) { push = +Math.abs(p.vx).toFixed(2); counter = +e.cool.toFixed(2); }
      if (broke) break;
      g.time += .3;
    }
    e.dead = true; e.remove = true; g.releaseToken(e); g.running = true;
    return { seq: out.join(''), push, counter };
  }, [aggro, rest]);
  const old = await trial(0, false), neu = await trial(1, false), rest = await trial(1, true);
  console.log('예전          :', JSON.stringify(old)); console.log('새 방식       :', JSON.stringify(neu)); console.log('새(중간에 쉼) :', JSON.stringify(rest));
  console.log('  (- = 막음, B = 가드 브레이크)');
  if (old.seq.includes('B')) fails.push('예전 방식이 잽으로 뚫림 (비교 기준이 바뀜)');
  if (neu.seq !== '----B') fails.push('새 방식: 5번째 잽에서 가드 브레이크가 나야 함');
  if (!(neu.push < old.push && neu.counter > old.counter)) fails.push('새 방식: 밀려남·반격이 줄지 않음');
  if (!(rest.seq.length > 5)) fails.push('쉬면 가드가 다시 차야 함');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
