// [ps5vis-r] 그래픽 V2 값 맞추기용: 한 장면을 멈추고 RENDER.v2 값을 바꿔 가며 같은 프레임을 찍음 (gfx2_shots.js 장면 그대로)
//  실행: VARS='[{"mat":{"gold":{"spec":2}}}, …]' NODE_PATH=$(npm root -g) node gfx2_tune.js nest   → out/gfx2_tune/nest_0.png … (0 = V1, 1… = 각 변형)
const path = require('path'), fs = require('fs');
process.env.MODES = 'v1';
const SP = process.env.OUT || path.join(__dirname, 'out', 'gfx2_tune'); fs.mkdirSync(SP, { recursive: true });
process.env.OUT = SP;
const VARS = JSON.parse(process.env.VARS || '[{}]');
const pw = require('playwright'), launch = pw.chromium.launch.bind(pw.chromium);
// gfx2_shots.js의 shots()를 바꿔치기: V1 한 장 + 변형마다 한 장
pw.chromium.launch = async (...a) => { const b = await launch(...a), np = b.newPage.bind(b);
  b.newPage = async (...x) => { const p = await np(...x), ss = p.screenshot.bind(p);
    p.screenshot = async o => { const name = path.basename(o.path).replace(/_v1\.png$/, '');
      await p.evaluate(() => { window.__game.r.v2 = false; }); await p.waitForTimeout(700); await ss({ path: `${SP}/${name}_0.png` });
      for (let i = 0; i < VARS.length; i++) {
        await p.evaluate(v => { const r = window.__game.r; r.v2 = true; r.__base ??= JSON.parse(JSON.stringify(r.cfg.v2));
          const C = JSON.parse(JSON.stringify(r.__base)), merge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k] ??= {}, b[k]); else a[k] = b[k]; } };
          merge(C, v); r.cfg.v2 = C; }, VARS[i]);
        await p.waitForTimeout(700); await ss({ path: `${SP}/${name}_${i + 1}.png` });
      } };
    return p; };
  return b; };
require('./gfx2_shots.js');
