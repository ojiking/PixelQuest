// [gibcatch] 통통 튀는 중인 머리·팔을 L로 낚아채 줍기 — 멈추기 전에 잡히는지, 손 닿지 않는 높이·던져 날아가는 조각은 안 잡히는지
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], fails = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
  p.on('pageerror', e => errs.push(e.message));
  await p.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await p.addInitScript(() => { window.__flat = true; });
  await p.goto('http://game.test/index.html'); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(2000);
  const ev = (f, a) => p.evaluate(f, a);
  // 머리를 잘라 튀게 하고, 주인공을 그 머리 쪽으로 옮겨 L
  const tryCatch = async (part, wait) => {
    await ev(([part]) => { const g = window.__game, pl = g.player; for (const e of g.enemies) e.dead = e.remove = true; g.gibs.clear(); pl.carry = null; pl.weapon = null; for (const it of g.items) if (it.kind === 'weapon') it.remove = true;   // [weaponpick] 바닥 무기가 근처면 L은 무기부터 — 조각 잡기만 보려고 치움
      const e = g.spawnEnemy('grunt', 1); e.x = pl.x + 1.2; e.z = pl.z; e.cool = 99; e.severPart(part, 1, { mode: 'cut' }); window.__gb = g.gibs.list.find(o => o.part === part); }, [part]);
    await p.waitForTimeout(wait);
    const st = await ev(() => { const g = window.__game, pl = g.player, o = window.__gb; if (!o) return null; pl.x = o.pos[0] - .3; pl.z = o.pos[2]; pl.facing = 1; return { act: g.lAction(pl)?.type + ':' + (g.lAction(pl)?.label ?? ''), rest: o.rest, y: +o.pos[1].toFixed(2), vy: +o.vel[1].toFixed(1) }; });
    await p.keyboard.press('l'); await p.waitForTimeout(150);
    const r = await ev(() => { const pl = window.__game.player; return { carry: pl.carry?.part ?? null, catches: window.__game.gibCatch || 0 }; });
    return { st, ...r };
  };
  const h = await tryCatch('head', 350); console.log('머리:', JSON.stringify(h));
  ok(h.st && !h.st.rest && h.carry === 'head', '튀는 중인 머리를 잡음');
  const a = await tryCatch('armF', 250); console.log('팔:', JSON.stringify(a));
  ok(a.st && !a.st.rest && a.carry === 'armF', '튀는 중인 팔을 잡음');
  // 들고 휘두르기·던지기 그대로 되는지
  await p.keyboard.press('j'); await p.waitForTimeout(500);
  ok(await ev(() => !!window.__game.player.carry), '잡은 팔 휘두르기 (들고 있음)');
  // 손이 닿지 않는 높이 / 던져 날아가는 조각은 못 잡음
  const r2 = await ev(() => { const g = window.__game, pl = g.player; g.gibs.clear(); pl.carry = null;
    g.spawnEnemy('grunt', 1).severPart('head', 1, { mode: 'cut' }); const o = g.gibs.list.find(x => x.part === 'head');
    o.rest = false; o.pos = [pl.x + .2, pl.y + 3.5, pl.z]; const hi = g.gibs.nearest(pl.x, pl.z, pl.y) === o;
    o.pos = [pl.x + .2, pl.y + .5, pl.z]; o.thrown = { owner: g.enemies[0], team: 'enemy' }; const th = g.gibs.nearest(pl.x, pl.z, pl.y) === o;
    o.thrown = null; const lo = g.gibs.nearest(pl.x, pl.z, pl.y) === o; return { hi, th, lo }; });
  ok(!r2.hi, '머리 위 3.5 m는 못 잡음'); ok(!r2.th, '던져 날아가는 조각은 못 잡음'); ok(r2.lo, '손 높이 튀는 조각은 잡힘');
  console.log('ERRORS:', errs.length ? errs : 'none'); console.log(fails.length ? 'FAILS ' + fails.length : 'ALL OK');
  await b.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
