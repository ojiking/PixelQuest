// 타격음 측정 (소리를 들을 수 없으니 숫자·그림으로): sfx.js renderSfx()로 각 타격음을 실제와 같은 소리 길(마스터 압축기·일그러뜨림 포함)로
// 오프라인 렌더 → 피크·RMS·어택 시간·길이·대역별 에너지·휴대폰 스피커 흉내(300Hz 아래 깎음) 크기·연타 분리도·클리핑을 표로 출력,
// 파형·스펙트로그램 PNG를 tools/tests/out/sfx/ 에 저장. 세트: 1 = 강화(SOUNDS2), 2 = 강화2(SOUNDS3), 0 = 예전(SOUNDS, 참고)
//   NODE_PATH=$(npm root -g) node sfx_measure.js          (SETS=0,1,2 로 세트 지정, JSON=1 이면 결과 JSON도 출력, FAST=1 이면 그림 생략)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const OUT = path.join(__dirname, 'out', 'sfx'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const SETS = (process.env.SETS || '1,2').split(',').map(Number);
const NAMES = ['예전', '강화(SOUNDS2)', '강화2(SOUNDS3)'];

// combat.js가 실제로 넘기는 값 그대로: vm = clamp(.8 + 피해/40, .8, 1.3), opt = { fin: 마무리 공격, kd: 넘어뜨림 }
const vm = d => Math.max(.8, Math.min(1.3, .8 + d / 40));
const SINGLE = {
  '잽(콤보1)':         [{ name: 'hit', k: vm(6) }],
  '크로스(콤보2)':     [{ name: 'hit', k: vm(8) }],
  '발차기 마무리':     [{ name: 'heavy', k: vm(14), opt: { fin: 1, kd: 1 } }],
  '쇠파이프 휘두르기': [{ name: 'blunt', k: vm(15) }],
  '쇠파이프 마무리':   [{ name: 'blunt', k: vm(22), opt: { fin: 1, kd: 1 } }],
  '마체테 베기':       [{ name: 'cut', k: vm(11) }],
  '마체테 마무리':     [{ name: 'cut', k: vm(15), opt: { fin: 1, kd: 1 } }],
  '오함마(분쇄)':      [{ name: 'crush', k: vm(30), opt: { fin: 1, kd: 1 } }],
  '처치(부서짐)':      [{ name: 'kill', k: 1.2 }],
  '내동댕이':          [{ name: 'slam', k: 1.1 }],
  '마무리로 처치':     [{ name: 'heavy', k: vm(14), opt: { fin: 1, kd: 1 } }, { name: 'kill', k: 1.2 }],   // 같은 순간 타격음 + 처치음
};
// 연타: 실제 콤보 간격(공격 길이 + 히트스톱), 광역기로 여럿 동시에, 빠른 연속 베기
const COMBO = {
  '주먹 콤보 잽-크로스-발차기': { dur: 1.2, ev: [{ name: 'hit', t: 0, k: vm(6) }, { name: 'hit', t: .29, k: vm(8) }, { name: 'heavy', t: .62, k: vm(14), opt: { fin: 1, kd: 1 } }] },
  '광역기 4명 동시 + 2명 처치': { dur: 1, ev: [0, 0, 0, 0].map(() => ({ name: 'blunt', t: 0, k: vm(21), opt: { fin: 1, kd: 1 } })).concat([{ name: 'kill', t: 0, k: 1.2 }, { name: 'kill', t: .004, k: 1.2 }]) },
  '처치 직후 잽 (150ms 뒤)':     { dur: .8, ev: [{ name: 'kill', t: 0, k: 1.2 }, { name: 'hit', t: .15, k: vm(6) }] },   // 큰 소리 뒤 압축기가 다음 소리를 눌러 버리는지
  '처치 뒤 잽 (300ms, 히트스톱 뒤)': { dur: .9, ev: [{ name: 'kill', t: 0, k: 1.2 }, { name: 'hit', t: .3, k: vm(6) }] },   // 실제 게임: 처치 히트스톱(.14 + 공격 .10) 뒤 다음 공격
  '빠른 연속 베기 x6 (80ms)':   { dur: 1, ev: [0, 1, 2, 3, 4, 5].map(i => ({ name: 'cut', t: i * .08, k: vm(10) })) },
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel);
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' }); route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(f) }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(800);
  // 분석 도구를 페이지에 심음 (FFT·필터·그림)
  await page.evaluate(() => {
    const R = 48000;
    function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
      for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
        for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
          re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
    function hp(x, f0) { const w = 2 * Math.PI * f0 / R, al = Math.sin(w) / (2 * Math.SQRT1_2), c = Math.cos(w), a0 = 1 + al;   // 2차 고역 통과 (휴대폰 스피커 흉내)
      const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, b2 = b0, a1 = -2 * c / a0, a2 = (1 - al) / a0; const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
    const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < Math.min(b, x.length); i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, Math.min(b, x.length) - a)); };
    const db = v => Math.max(-90, 20 * Math.log10(Math.max(v, 1e-6)));
    function env(x, win = 240) { const e = []; for (let i = 0; i < x.length; i += win) e.push(rms(x, i, i + win)); return e; }   // 5ms 창 RMS
    window.__an = (x0) => {
      const o = Math.max(0, x0.findIndex(v => Math.abs(v) > 1e-3)), x = x0.subarray(o);   // 소리 시작점부터 (압축기 미리보기 등 소리 길의 지연 ~10ms를 빼고 잼)
      let peak = 0, pi = 0, clip = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > peak) { peak = a; pi = i; } if (a >= .98) clip++; }
      const e = env(x), ep = Math.max(...e); let last = 0; const e1 = env(x, 48), m1 = Math.max(...e1), atk6 = e1.findIndex(v => v >= m1 * .5); /* 1ms 창 크기가 최대의 -6dB에 닿는 시간(ms) */ for (let i = 0; i < e.length; i++) if (e[i] > ep * .01) last = i;   // 길이: 5ms RMS가 최대의 -40dB 아래로 떨어질 때까지
      const N = 32768, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < Math.min(N, x.length); i++) re[i] = x[i]; fft(re, im);
      const band = { sub60: 0, low: 0, mid: 0, high: 0, b150_400: 0 }; let tot = 0;
      for (let k = 1; k < N / 2; k++) { const f = k * R / N, p = re[k] * re[k] + im[k] * im[k]; tot += p;
        if (f < 60) band.sub60 += p; if (f < 150) band.low += p; else if (f < 2000) band.mid += p; else band.high += p; if (f >= 150 && f < 400) band.b150_400 += p; }
      for (const k in band) band[k] = +(100 * band[k] / tot).toFixed(1);
      const ph = hp(hp(x, 300), 300);   // 휴대폰 스피커: 300Hz 아래가 거의 안 나옴 (4차)
      const flat = x.slice(0, R * .1).filter(v => Math.abs(v) > peak * .9).length / R * 1000;   // 최대의 90% 넘는 시간(ms): 길면 파형 꼭대기가 잘려 '지지직' 일그러짐
      return { flat: +flat.toFixed(1), top: +db(ep).toFixed(1), atk6, peak: +peak.toFixed(3), attackMs: +(pi / R * 1000).toFixed(1), lenMs: last * 5, rms100: +db(rms(x, 0, R * .1)).toFixed(1), rms300: +db(rms(x, 0, R * .3)).toFixed(1),
        phone100: +db(rms(ph, 0, R * .1)).toFixed(1), clip, band, env: e.map(v => +db(v).toFixed(1)) };
    };
    // 파형(위) + 스펙트로그램(아래, 0~6kHz 로그 축 아님 → 0~1.5kHz 확대 줄 + 전체) 그림
    window.__draw = (rows, title) => {
      const W = 900, RH = 150, cv = document.createElement('canvas'); cv.width = W; cv.height = rows.length * (RH * 2 + 24) + 30; const g = cv.getContext('2d');
      g.fillStyle = '#111'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(title, 8, 20);
      rows.forEach(([label, x], ri) => { const y0 = 30 + ri * (RH * 2 + 24); g.fillStyle = '#ccc'; g.font = '13px sans-serif'; g.fillText(label, 8, y0 + 14);
        const n = x.length; g.strokeStyle = '#6cf'; g.beginPath();
        for (let px = 0; px < W; px++) { let mn = 0, mx = 0; for (let i = Math.floor(px * n / W); i < Math.floor((px + 1) * n / W); i++) { mn = Math.min(mn, x[i]); mx = Math.max(mx, x[i]); } g.moveTo(px, y0 + 20 + RH / 2 - mx * RH / 2); g.lineTo(px, y0 + 20 + RH / 2 - mn * RH / 2); }
        g.stroke(); g.strokeStyle = '#444'; g.strokeRect(0, y0 + 20, W, RH);
        const F = 2048, hop = n / W, sy = y0 + 22 + RH, fmax = 4000;
        for (let px = 0; px < W && px * hop < n; px++) { const re = new Float64Array(F), im = new Float64Array(F);
          for (let i = 0; i < F; i++) { const j = Math.floor(px * hop) + i - F / 2; re[i] = j >= 0 && j < n ? x[j] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / F)) : 0; } fft(re, im);
          for (let py = 0; py < RH; py++) { const f = 30 * Math.pow(fmax / 30, py / RH), k = Math.round(f * F / R), p = 10 * Math.log10(re[k] * re[k] + im[k] * im[k] + 1e-12), v = Math.max(0, Math.min(1, (p + 30) / 70));
            g.fillStyle = `rgb(${Math.round(255 * Math.min(1, v * 1.6))},${Math.round(255 * Math.max(0, v * 1.6 - .6))},${Math.round(120 * v)})`; g.fillRect(px, sy + RH - py, 1, 1); } }
        g.fillStyle = '#888'; for (const f of [60, 150, 400, 2000]) { const py = RH * Math.log(f / 30) / Math.log(fmax / 30); g.fillRect(0, sy + RH - py, 6, 1); g.fillText(f + 'Hz', 8, sy + RH - py + 4); } });
      return cv.toDataURL('image/png');
    };
  });
  // 앞에 LEAD초 빈 시간을 두고 렌더한 뒤 잘라냄 (압축기 등이 t=0에서 안정되지 않은 상태로 시작해 첫 소리를 작게 재는 문제 방지)
  const LEAD = .4;
  const render = (ev, set, dur) => page.evaluate(async ([ev, set, dur, L]) => { const m = await import('./js/sfx.js'); const y = await m.renderSfx(ev.map(e => ({ ...e, t: (e.t ?? 0) + L })), { set, dur: dur + L }); const x = y.slice(Math.round(L * 48000)); window.__last = x; return window.__an(x); }, [ev, set, dur, LEAD]);
  const res = {};
  for (const set of SETS) {
    res[set] = { single: {}, combo: {} };
    const rows = [];
    for (const [label, ev] of Object.entries(SINGLE)) {
      // 무작위 음 높이 흔들림이 있어 3번 렌더해 평균 (피크·RMS)
      const rs = []; for (let i = 0; i < 3; i++) rs.push(await render(ev, set, .7));
      const r = rs[0]; for (const key of ['peak', 'rms100', 'rms300', 'phone100', 'lenMs']) r[key] = +(rs.reduce((a, b) => a + b[key], 0) / 3).toFixed(key === 'peak' ? 3 : 1);
      res[set].single[label] = r;
      if (['잽(콤보1)', '발차기 마무리', '쇠파이프 마무리', '마체테 마무리', '처치(부서짐)', '내동댕이'].includes(label)) rows.push([label, await page.evaluate(() => Array.from(window.__last))]);
    }
    if (!process.env.FAST) { const png = await page.evaluate(([rows, t]) => window.__draw(rows, t), [rows, NAMES[set] + ' — 낱소리 (파형 / 스펙트로그램 30Hz~4kHz)']);
    fs.writeFileSync(path.join(OUT, `single_set${set}.png`), Buffer.from(png.split(',')[1], 'base64')); }
    const crow = [];
    for (const [label, c] of Object.entries(COMBO)) {
      const r = await render(c.ev, set, c.dur);
      // 연타 분리도: 다음 타격 직전(5ms 창) 크기가 그 타격의 최대보다 몇 dB 낮은지 — 클수록 또렷이 끊김
      const onsets = [...new Set(c.ev.map(e => e.t))].sort((a, b) => a - b);
      r.tops = onsets.map(t => { const i = Math.floor(t * 200); return +Math.max(...r.env.slice(i, i + 10)).toFixed(1); });   // 각 타격의 5ms 최대 크기(dB)
      r.dips = onsets.slice(1).map(t => { const i = Math.floor(t * 200) - 2, seg = r.env.slice(i + 1, i + 30); return +(Math.max(...seg) - r.env[i]).toFixed(1); });
      res[set].combo[label] = r;
      crow.push([label, await page.evaluate(() => Array.from(window.__last))]);
    }
    if (!process.env.FAST) { const png2 = await page.evaluate(([rows, t]) => window.__draw(rows, t), [crow, NAMES[set] + ' — 연타·동시 타격']);
    fs.writeFileSync(path.join(OUT, `combo_set${set}.png`), Buffer.from(png2.split(',')[1], 'base64')); }
  }
  // 표 출력
  for (const set of SETS) {
    console.log(`\n=== ${NAMES[set]} — 낱소리 (피크·어택·길이·RMS dBFS(0~100ms / 0~300ms)·휴대폰(300Hz↓ 깎음) 0~100ms·대역 %) ===`);
    console.log('소리'.padEnd(14), 'peak  atk(ms) -6dB len(ms) rms100 rms300 phone100 | <60  <150  150-2k  >2k  150-400 | clip flat(ms)');
    for (const [k, r] of Object.entries(res[set].single)) console.log(k.padEnd(14), String(r.peak).padEnd(6), String(r.attackMs).padStart(6), String(r.atk6).padStart(4), String(r.lenMs).padStart(7), String(r.rms100).padStart(7), String(r.rms300).padStart(6), String(r.phone100).padStart(8), '|',
      String(r.band.sub60).padStart(4), String(r.band.low).padStart(5), String(r.band.mid).padStart(7), String(r.band.high).padStart(5), String(r.band.b150_400).padStart(7), '|', r.clip, r.flat);
    const s = res[set].single, J = s['잽(콤보1)'], K = s['발차기 마무리'];
    console.log(`  대비(발차기 마무리 - 잽): rms100 ${(K.rms100 - J.rms100).toFixed(1)}dB · rms300 ${(K.rms300 - J.rms300).toFixed(1)}dB · 휴대폰 ${(K.phone100 - J.phone100).toFixed(1)}dB · 길이 ${J.lenMs}→${K.lenMs}ms`);
    console.log(`--- 연타 (분리도 = 다음 타격 직전에서 그 타격 최대까지 dB, 클수록 또렷) ---`);
    for (const [k, r] of Object.entries(res[set].combo)) console.log(k.padEnd(26), 'peak', r.peak, 'clip', r.clip, 'rms300', r.rms300, '타격별 크기', JSON.stringify(r.tops), '분리도', JSON.stringify(r.dips));
    const kj = res[set].combo['처치 직후 잽 (150ms 뒤)'];
    console.log(`  처치 직후 잽 크기 - 잽 단독: ${(kj.tops[1] - J.top).toFixed(1)}dB (0에 가까울수록 앞 소리에 안 눌림)`);
  }
  if (process.env.JSON) console.log(JSON.stringify(res, (k, v) => k === 'env' ? undefined : v));
  console.log('\nPNG:', OUT);
  console.log(errs.length ? 'ERRORS: ' + errs.join(' | ') : 'ERRORS: none');
  await browser.close();
})();
