// [cvrain] 대공동 비와 번개 (판정 없음 — 그림·조명만)
//  사용자 2026-12-05 "그리고 비가 오는 효과를 줘." · "가끔 번개도 치고"
//  비: 카메라 둘레 상자 안에서 빗줄기(작은 큐브 마디)가 비스듬히 떨어지고, 바닥에 닿으면 물방울이 튐. 세기는 x마다 다름(CAVERN.rain.keys — 지하 상가는 천장 틈 물방울만)
//  번개: 가끔 먼 하늘(길 뒤 멀리)에 갈라지는 줄기 + 두세 번 깜빡이는 번쩍임(환경광·배경·안개를 잠깐 밝힘 — cavern.js applyMood가 섞음)
//  천둥소리는 아직 없음(새 소리는 사용자가 무기방에서 듣고 승인한 뒤에만 — CLAUDE.md)
import { CAVERN as C } from './config.js';
import { topRay } from './cavern_vista.js';

const R = C.rain, LT = R.lightning;
const rnd = (a, b) => a + Math.random() * (b - a);

// x 자리의 비 세기 (0~1)
export function rainAt(x) {
  const ks = R.keys; if (x <= ks[0][0]) return ks[0][1];
  for (let i = 0; i < ks.length - 1; i++) if (x < ks[i + 1][0]) { const [a, ka] = ks[i], [b, kb] = ks[i + 1], u = (x - a) / (b - a); return ka + (kb - ka) * u; }
  return ks[ks.length - 1][1];
}

export class CavernWeather {
  // opt (다른 곳에서 빌려 쓸 때 — [bikeclimb] 보너스 '대공동으로' 뒤 시점): at(x) 비 세기 · box {x:[앞뒤], z:[좌우]} 카메라 기준 빗줄기 상자 · bolt(g) 번개 자리 {x, z, y0}
  constructor(opt = {}) {
    this.at = opt.at || rainAt; this.box = opt.box || { x: [-17, 17], z: [-9, 6.5] }; this.boltAt = opt.bolt || null; this.boltSize = opt.boltSize ?? 1; this.every = opt.every || LT.every;
    this.drops = Array.from({ length: R.n }, () => ({ x: 0, y: -1e9, z: 0, v: 0, on: false }));
    this.spl = []; this.buf = new Float32Array((R.n * R.len + R.splash.max * R.splash.n + LT.seg * 6 + 8) * 7);
    this.nextT = rnd(2, LT.every[0]); this.t = -1; this.bolt = null; this.flash = 0;
  }
  respawn(d, g, top) {
    d.x = g.camX + rnd(this.box.x[0], this.box.x[1]); d.z = rnd(this.box.z[0], this.box.z[1]); d.v = rnd(R.speed[0], R.speed[1]);
    d.on = Math.random() < this.at(d.x);
    d.y = (g.camY ?? 0) + (top ? rnd(-6, 9) : rnd(7, 10));
  }
  update(dt, g) {
    const cy = g.camY ?? 0;
    for (const d of this.drops) {
      if (d.y < -1e8 || d.x - g.camX < this.box.x[0] - 2 || d.x - g.camX > this.box.x[1] + 2) { this.respawn(d, g, true); continue; }
      d.y -= d.v * dt; d.x += R.wind * dt;
      if (!d.on) { if (d.y < cy - 10) this.respawn(d, g, false); continue; }
      const f = g.floorAt(d.x, d.z);
      if (f > -90 && d.y <= f) {   // 바닥에 닿음 → 물방울 튐
        if (this.spl.length < R.splash.max && d.x - g.camX > this.box.x[0] + 2 && d.x - g.camX < this.box.x[1] - 2) this.spl.push({ x: d.x, y: f, z: d.z, t: 0 });
        this.respawn(d, g, false);
      } else if (d.y < cy - 14) this.respawn(d, g, false);
    }
    for (const s of this.spl) s.t += dt;
    this.spl = this.spl.filter(s => s.t < R.splash.life);
    // 번개
    this.nextT -= dt;
    if (this.nextT <= 0) {
      this.nextT = rnd(this.every[0], this.every[1]); this.t = 0;
      const bp = this.boltAt?.(g), z = bp ? bp.z : rnd(LT.z[0], LT.z[1]), x = bp ? bp.x : g.camX + rnd(-22, 22), y0 = bp ? bp.y0 : cy + topRay(z) + 6, len = bp?.len ?? rnd(14, 24), pts = [[x, y0]];
      for (let i = 1; i <= LT.seg; i++) { const p = pts[i - 1]; pts.push([p[0] + rnd(-1.6, 1.6) * this.boltSize, y0 - len * i / LT.seg]); }
      const br = [], bi = 3 + Math.floor(Math.random() * 6);   // 곁가지 하나
      for (let i = 0, p = pts[bi]; i < 6; i++) { p = [p[0] + rnd(.3, 1.4) * (bi & 1 ? 1 : -1), p[1] - len / LT.seg * .8]; br.push(p); }
      this.bolt = { z, pts, br, bi };
    }
    let f = 0;
    if (this.t >= 0) {
      this.t += dt; const F = LT.flick;
      for (let i = 0; i < F.length - 1; i++) if (this.t >= F[i][0] && this.t < F[i + 1][0]) { const u = (this.t - F[i][0]) / (F[i + 1][0] - F[i][0]); f = F[i][1] + (F[i + 1][1] - F[i][1]) * u; }
      if (this.t >= F[F.length - 1][0]) this.t = -1;
    }
    this.flash = f * Math.max(LT.deep, this.at(g.camX));   // 깊은 곳(둥지)일수록 희미
  }
  draw(r, g) {
    const b = this.buf; let n = 0;
    const put = (x, y, z, s, c0, c1, c2) => { const o = n * 7; b[o] = x; b[o + 1] = y; b[o + 2] = z; b[o + 3] = s; b[o + 4] = c0; b[o + 5] = c1; b[o + 6] = c2; n++; };
    const lit = 1 + this.flash * 1.5, c = R.col, lite = r.software, len = lite ? R.liteLen : R.len;
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      if (!d.on || (lite && i % R.liteEvery)) continue;   // 가벼운 화면(그래픽카드 없음): 빗줄기 수·마디를 줄임
      for (let k = 0; k < len; k++) put(d.x - R.wind / d.v * R.gap * k, d.y + R.gap * k, d.z, R.size * (1 - k * .15), c[0] * lit, c[1] * lit, c[2] * lit);
    }
    for (const s of this.spl) {   // 튀는 물방울: 바깥으로 퍼지며 솟았다 떨어짐
      const u = s.t / R.splash.life, h = Math.sin(u * Math.PI) * .12;
      for (let k = 0; k < R.splash.n; k++) { const a = k * 2.1 + s.x * 7; put(s.x + Math.cos(a) * u * .22, s.y + h + .02, s.z + Math.sin(a) * u * .16, .03 * (1 - u * .5), .72, .76, .8); }
    }
    r.drawInstances(b, n, R.alpha, true);
    if (this.bolt && this.t >= 0 && this.t < LT.bolt) {   // 번개 줄기 (먼 하늘, 빛 계산 없이 하얗게)
      n = 0; const { z, pts, br, bi } = this.bolt, k = this.flash > .1 ? 1 : .5;
      const seg = (p, q, s) => { const m = 5; for (let i = 0; i < m; i++) { const u = i / m; put(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, z, s, 1.9 * k, 1.95 * k, 2.2 * k); } };
      for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i], .5 * this.boltSize);
      for (let i = 0; i < br.length; i++) seg(i ? br[i - 1] : pts[bi], br[i], .3 * this.boltSize);
      r.drawInstances(b, n, 1, true);
    }
  }
}
