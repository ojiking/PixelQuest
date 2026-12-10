// [firefx] 불·폭발 이펙트 (2026-12-10 기획 docs/plans/fire_explosion_fx.md — 지금은 무기방 시제품, F8로 켜고 끔)
// 사용자 "이 게임의 화재나 폭파 이펙트를 좀 보강해야 할거같다. 너무 폭파나 불같지가 않아" → "추천대로"
//  · 불 큐브: 더하기 혼합으로 빛남(그늘·그림자 없음) · 나이에 따라 흰노랑 → 노랑 → 주황 → 빨강 → 잉걸로 식음 · 작게 태어나 부풀었다 쪼그라듦 · 위로 뜨는 힘(부력)과 공기 저항
//  · 불씨: 포물선으로 튀고, 떨어지면 바닥에서 잠깐 붉게 남았다 꺼짐
//  · 연기: 반투명 검은 회색 큐브, 커지며 천천히 떠오르다 옅어짐 (반투명 단계별로 나눠 그림 — 큐브마다 투명도를 못 줘서)
//  · 그을음: 바닥에 납작한 검은 큐브, 몇 초에 걸쳐 옅어짐
//  · 폭발 = 섬광 → 불덩이 → 버섯 연기 → 불씨·검은 파편 → 바닥 흙먼지 고리 → 그을음 + 남은 불길 (boom)
// 판정·피해·범위는 손대지 않음 (game.explode가 그대로 계산하고 보이는 것만 이걸로)
import { rand, clamp } from './math.js';
import { FIREFX } from './config.js';

const RAMP = [[1, 1, .86], [1, .9, .45], [1, .62, .16], [.92, .3, .07], [.5, .11, .04], [.22, .05, .03]];   // 식는 색 (0 → 1)
function ramp(t, out) {
  const u = clamp(t, 0, .999) * (RAMP.length - 1), i = u | 0, f = u - i, a = RAMP[i], b = RAMP[i + 1];
  out[0] = a[0] + (b[0] - a[0]) * f; out[1] = a[1] + (b[1] - a[1]) * f; out[2] = a[2] + (b[2] - a[2]) * f;
}
const C = [0, 0, 0];

// 입자 묶음 하나 (불·연기 공용 자료 배열)
class Pool {
  constructor(cap) {
    this.cap = cap; this.n = 0;
    this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3); this.c = new Float32Array(cap * 3);
    this.s = new Float32Array(cap); this.age = new Float32Array(cap); this.life = new Float32Array(cap);
    this.a = new Float32Array(cap * 4);   // 종류별 값: [부력/중력, 공기 저항, 시작 열(색 시작점), 종류]
  }
  add() { let i; if (this.n < this.cap) i = this.n++; else { i = (Math.random() * this.cap) | 0; } return i; }
  kill(i) {
    const l = --this.n; if (i === l) return;
    for (let k = 0; k < 3; k++) { this.p[i * 3 + k] = this.p[l * 3 + k]; this.v[i * 3 + k] = this.v[l * 3 + k]; this.c[i * 3 + k] = this.c[l * 3 + k]; }
    for (let k = 0; k < 4; k++) this.a[i * 4 + k] = this.a[l * 4 + k];
    this.s[i] = this.s[l]; this.age[i] = this.age[l]; this.life[i] = this.life[l];
  }
}

const K_FIRE = 0, K_EMBER = 1;                 // 불 묶음 종류
const K_SMOKE = 0, K_DUST = 1, K_SCORCH = 2;   // 연기 묶음 종류

export class FireFx {
  constructor() {
    this.fireP = new Pool(FIREFX.cap.fire);
    this.smokeP = new Pool(FIREFX.cap.smoke);
    this.burners = [];   // 남은 불길 (자리 · 남은 시간 · 세기)
    this.fbuf = new Float32Array(FIREFX.cap.fire * 7);
    this.sbuf = [0, 1, 2, 3].map(() => new Float32Array(FIREFX.cap.smoke * 7));
    this.lite = false;   // 가벼운 화면: 개수 절반
  }
  clear() { this.fireP.n = 0; this.smokeP.n = 0; this.burners.length = 0; }
  cnt(n) { return Math.max(1, Math.round(n * (this.lite ? FIREFX.liteMul : 1))); }

  // 불 큐브 하나: delay초 뒤에 나타남 (age를 음수로 시작)
  fire(x, y, z, vx, vy, vz, size, life, lift = 3, drag = 2, heat = 0, delay = 0, kind = K_FIRE) {
    const P = this.fireP, i = P.add(), i3 = i * 3, i4 = i * 4;
    P.p[i3] = x; P.p[i3 + 1] = y; P.p[i3 + 2] = z; P.v[i3] = vx; P.v[i3 + 1] = vy; P.v[i3 + 2] = vz;
    P.s[i] = size; P.age[i] = -delay; P.life[i] = life;
    P.a[i4] = lift; P.a[i4 + 1] = drag; P.a[i4 + 2] = heat; P.a[i4 + 3] = kind;
  }
  smoke(x, y, z, vx, vy, vz, size, life, col, kind = K_SMOKE, delay = 0, lift = .8, drag = 1.2) {
    const P = this.smokeP, i = P.add(), i3 = i * 3, i4 = i * 4;
    P.p[i3] = x; P.p[i3 + 1] = y; P.p[i3 + 2] = z; P.v[i3] = vx; P.v[i3 + 1] = vy; P.v[i3 + 2] = vz;
    P.c[i3] = col[0]; P.c[i3 + 1] = col[1]; P.c[i3 + 2] = col[2];
    P.s[i] = size; P.age[i] = -delay; P.life[i] = life;
    P.a[i4] = lift; P.a[i4 + 1] = drag; P.a[i4 + 2] = 0; P.a[i4 + 3] = kind;
  }

  // ---------------------------------------------------------------- 폭발: radius(판정 반경)에 맞춰 크기가 정해짐
  boom(x, y0, z, radius, floorAt) {
    const F = FIREFX.boom, S = clamp(radius / F.ref, F.min, F.max), R = rand;
    const fy = floorAt ? floorAt(x, z) : y0, y = (fy > -90 ? fy : y0);
    // 1) 섬광: 가운데 흰노란 큐브 덩어리 (아주 짧게)
    for (let i = this.cnt(F.flash.n * S); i--;) this.fire(x + R(-.3, .3) * S, y + .7 * S + R(-.3, .3) * S, z + R(-.25, .25) * S, R(-1, 1), R(0, 1.5), R(-1, 1) * .6, F.flash.size * S * R(.7, 1.2), R(...F.flash.life), 1, 6, 0);
    // 2) 불덩이: 촘촘한 공이 부풀며 솟음 — 바깥일수록 빨리 식음
    for (let i = this.cnt(F.ball.n * S); i--;) {
      const th = R(0, Math.PI * 2), ph = Math.acos(R(-.2, 1)), sp = R(.35, 1) * F.ball.speed * S;
      const dx = Math.cos(th) * Math.sin(ph), dy = Math.cos(ph), dz = Math.sin(th) * Math.sin(ph);
      this.fire(x + dx * .3 * S, y + .5 * S + dy * .3 * S, z + dz * .25 * S, dx * sp, dy * sp * .8 + F.ball.up * S, dz * sp * .6, F.ball.size * S * R(.7, 1.25), R(...F.ball.life), F.ball.lift, F.ball.drag, R(.18, .34) + (sp / (F.ball.speed * S)) * .16, R(0, .06));
    }
    // 3) 버섯 연기: 불덩이 자리에서 굵게 피어올라 천천히 흩어짐
    for (let i = this.cnt(F.smoke.n * S); i--;) {
      const g = R(.13, .25);
      this.smoke(x + R(-.6, .6) * S, y + R(.4, 1.4) * S, z + R(-.4, .4) * S, R(-1, 1) * S, R(...F.smoke.up) * S, R(-.6, .6), F.smoke.size * S * R(.7, 1.3), R(...F.smoke.life), [g, g * .93, g * .86], K_SMOKE, R(...F.smoke.delay));
    }
    // 4) 불씨: 포물선으로 튐 (떨어지면 바닥에 잠깐 남음)
    for (let i = this.cnt(F.ember.n * S); i--;) {
      const th = R(0, Math.PI * 2), sp = R(.4, 1) * F.ember.speed * Math.sqrt(S);
      this.fire(x, y + .6 * S, z, Math.cos(th) * sp, R(2.5, 7) * Math.sqrt(S), Math.sin(th) * sp * .6, F.ember.size * R(.7, 1.3), R(...F.ember.life), -1, .3, R(.2, .35), 0, K_EMBER);
    }
    // 5) 바닥 흙먼지 고리: 판정 반경까지 빠르게 퍼짐 (어디까지 맞는지도 읽힘)
    const dn = this.cnt(F.dust.n * S);
    for (let i = 0; i < dn; i++) {
      const th = i / dn * Math.PI * 2 + R(-.05, .05), sp = radius / F.dust.life[0] * R(.85, 1.1), d = R(.42, .52);
      this.smoke(x + Math.cos(th) * .4, y + .15, z + Math.sin(th) * .3, Math.cos(th) * sp, R(.2, .8), Math.sin(th) * sp * .75, F.dust.size * R(.8, 1.2) * Math.sqrt(S), R(...F.dust.life), [d, d * .9, d * .76], K_DUST, 0, .2, 3.2);
    }
    // 6) 그을음 + 남은 불길
    for (let i = this.cnt(F.scorch.n * S); i--;) {
      const a = R(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * F.scorch.r * S, sz = F.scorch.size * R(.7, 1.3);
      const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr * .8, pf = floorAt ? floorAt(px, pz) : y;
      if (pf < -90 || Math.abs(pf - y) > .6) continue;
      const k = R(.03, .08);
      this.smoke(px, pf - sz * .49, pz, 0, 0, 0, sz, R(...F.scorch.life), [k, k * .9, k * .8], K_SCORCH);
    }
    for (let i = 0; i < F.linger.n; i++) { const a = R(0, Math.PI * 2), rr = R(.2, .8) * S; this.burners.push({ x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr * .7, y, t: R(...F.linger.time), k: R(.6, 1) }); }
  }

  // ---------------------------------------------------------------- 갱신
  update(dt, floorAt) {
    const P = this.fireP, L = FIREFX.linger;
    for (let i = this.burners.length - 1; i >= 0; i--) {   // 남은 불길: 작은 불 혀 + 가는 연기
      const b = this.burners[i]; b.t -= dt; if (b.t <= 0) { this.burners.splice(i, 1); continue; }
      const k = Math.min(1, b.t / .6) * b.k;
      if (Math.random() < dt * L.rate * (this.lite ? .5 : 1)) this.fire(b.x + rand(-.15, .15), b.y + .05, b.z + rand(-.1, .1), rand(-.3, .3), rand(.8, 1.8), rand(-.2, .2), L.size * k * rand(.7, 1.2), rand(.35, .6), 3, 2, rand(.12, .25));
      if (Math.random() < dt * L.smoke) { const g = rand(.2, .3); this.smoke(b.x, b.y + .6, b.z, rand(-.2, .2), rand(.8, 1.4), rand(-.1, .1), .22 * k + .1, rand(1, 1.6), [g, g, g * .95]); }
    }
    for (let i = 0; i < P.n; i++) {
      if ((P.age[i] += dt) >= P.life[i]) { P.kill(i); i--; continue; }
      if (P.age[i] < 0) continue;
      const i3 = i * 3, i4 = i * 4, lift = P.a[i4], dr = Math.exp(-P.a[i4 + 1] * dt);
      if (P.a[i4 + 3] === K_EMBER) {   // 불씨: 중력 · 바닥에 닿으면 멈춤
        P.v[i3 + 1] -= 18 * dt;
        const ny = P.p[i3 + 1] + P.v[i3 + 1] * dt, f = floorAt ? floorAt(P.p[i3], P.p[i3 + 2]) : -99;
        if (f > -90 && ny < f + .04 && P.v[i3 + 1] < 0) { P.p[i3 + 1] = f + .04; P.v[i3] = P.v[i3 + 1] = P.v[i3 + 2] = 0; continue; }
      } else P.v[i3 + 1] += lift * dt;
      P.v[i3] *= dr; P.v[i3 + 1] *= dr; P.v[i3 + 2] *= dr;
      P.p[i3] += P.v[i3] * dt; P.p[i3 + 1] += P.v[i3 + 1] * dt; P.p[i3 + 2] += P.v[i3 + 2] * dt;
    }
    const Q = this.smokeP;
    for (let i = 0; i < Q.n; i++) {
      if ((Q.age[i] += dt) >= Q.life[i]) { Q.kill(i); i--; continue; }
      if (Q.age[i] < 0 || Q.a[i * 4 + 3] === K_SCORCH) continue;
      const i3 = i * 3, i4 = i * 4, dr = Math.exp(-Q.a[i4 + 1] * dt);
      Q.v[i3 + 1] += Q.a[i4] * dt; Q.v[i3] *= dr; Q.v[i3 + 1] *= dr; Q.v[i3 + 2] *= dr;
      Q.p[i3] += Q.v[i3] * dt; Q.p[i3 + 1] += Q.v[i3 + 1] * dt; Q.p[i3 + 2] += Q.v[i3 + 2] * dt;
    }
  }

  // ---------------------------------------------------------------- 그리기: 연기(반투명 4단계) → 불(더하기)
  draw(r) {
    const Q = this.smokeP, SB = this.sbuf, sn = [0, 0, 0, 0], A = FIREFX.smokeAlpha;
    for (let i = 0; i < Q.n; i++) {
      if (Q.age[i] < 0) continue;
      const t = Q.age[i] / Q.life[i], kind = Q.a[i * 4 + 3], i3 = i * 3;
      let size = Q.s[i], b;
      if (kind === K_SCORCH) b = t < .6 ? 0 : t < .85 ? 1 : 2;   // 그을음은 끝에서만 옅어짐
      else { size *= kind === K_DUST ? .7 + t * 1.2 : .55 + t * 1.6; b = t < .12 ? 1 : t < .45 ? 0 : t < .75 ? 1 : t < .92 ? 2 : 3; }   // 연기: 막 생길 땐 조금 옅게 → 짙게 → 옅어짐
      const o = sn[b]++ * 7, d = SB[b];
      d[o] = Q.p[i3]; d[o + 1] = Q.p[i3 + 1]; d[o + 2] = Q.p[i3 + 2]; d[o + 3] = size;
      d[o + 4] = Q.c[i3]; d[o + 5] = Q.c[i3 + 1]; d[o + 6] = Q.c[i3 + 2];
    }
    for (let b = 0; b < 4; b++) if (sn[b]) r.drawInstances(SB[b], sn[b], A[b], true);
    const P = this.fireP, fb = this.fbuf, G = FIREFX.glow; let n = 0;
    for (let i = 0; i < P.n; i++) {
      if (P.age[i] < 0) continue;
      const t = P.age[i] / P.life[i], i3 = i * 3, i4 = i * 4, ember = P.a[i4 + 3] === K_EMBER;
      ramp(P.a[i4 + 2] + t * (ember ? .5 : 1 - P.a[i4 + 2]), C);
      const grow = ember ? 1 - t * t : t < .18 ? .45 + t / .18 * .55 : 1 - Math.pow((t - .18) / .82, 2) * .9;   // 작게 → 부풀었다 → 쪼그라듦
      const fl = ember ? .75 + .25 * Math.sin(P.age[i] * 40 + i) : 1, k = G * fl * (1 - t * .45);
      const o = n++ * 7;
      fb[o] = P.p[i3]; fb[o + 1] = P.p[i3 + 1]; fb[o + 2] = P.p[i3 + 2]; fb[o + 3] = P.s[i] * grow;
      fb[o + 4] = C[0] * k; fb[o + 5] = C[1] * k; fb[o + 6] = C[2] * k;
    }
    if (n) { r.blend = 'add'; r.drawInstances(fb, n, 1, true); r.blend = null; }
  }
}
