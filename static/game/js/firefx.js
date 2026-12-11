// [firefx] 불·폭발 이펙트 (2026-12-10 기획 docs/plans/fire_explosion_fx.md — 지금은 무기방 시제품, F8로 켜고 끔)
// 사용자 "이 게임의 화재나 폭파 이펙트를 좀 보강해야 할거같다. 너무 폭파나 불같지가 않아" → "추천대로"
//  · 불 큐브: 더하기 혼합으로 빛남(그늘·그림자 없음) · 나이에 따라 흰노랑 → 노랑 → 주황 → 빨강 → 잉걸로 식음 · 작게 태어나 부풀었다 쪼그라듦 · 위로 뜨는 힘(부력)과 공기 저항
//  · 불씨: 포물선으로 튀고, 떨어지면 바닥에서 잠깐 붉게 남았다 꺼짐
//  · 연기: 반투명 검은 회색 큐브, 커지며 천천히 떠오르다 옅어짐 (반투명 단계별로 나눠 그림 — 큐브마다 투명도를 못 줘서)
//  · 그을음: 바닥에 납작한 검은 큐브, 몇 초에 걸쳐 옅어짐
//  · 폭발 = 섬광 → 불덩이 → 버섯 연기 → 불씨·검은 파편 → 바닥 흙먼지 고리 → 그을음 + 남은 불길 (boom)
// 판정·피해·범위는 손대지 않음 (game.explode가 그대로 계산하고 보이는 것만 이걸로)
import { rand, clamp, mat4 } from './math.js';
import { FIREFX } from './config.js';

const RAMP = [[1, 1, .86], [1, .9, .45], [1, .62, .16], [.92, .3, .07], [.5, .11, .04], [.22, .05, .03]];   // 식는 색 (0 → 1)
function ramp(t, out) {
  const u = clamp(t, 0, .999) * (RAMP.length - 1), i = u | 0, f = u - i, a = RAMP[i], b = RAMP[i + 1];
  out[0] = a[0] + (b[0] - a[0]) * f; out[1] = a[1] + (b[1] - a[1]) * f; out[2] = a[2] + (b[2] - a[2]) * f;
}
const C = [0, 0, 0];
// 불붙은 몸: 부위 관절에서 살 쪽으로 옮긴 자리 (모델 단위 — 관절은 위 끝이라 팔다리는 아래로, 머리·몸통은 위로)
const PART_OFF = { head: .2, torso: .32, armF: -.18, armB: -.18, handF: -.14, handB: -.14, legF: -.2, legB: -.2, shinF: -.18, shinB: -.18 };
const RM = mat4.create(), PM = mat4.create(), PT = [0, 0, 0];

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
    this.charTime = FIREFX.char.time;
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

  // ---------------------------------------------------------------- [firefx C] 불: 몸 · 숯 시체 · 불바다 · 화염방사기 · 브레스 불줄기
  // n개를 dt에 맞게 (소수 부분은 확률로)
  many(rate, dt) { const v = rate * dt * (this.lite ? FIREFX.liteMul : 1); return (v | 0) + (Math.random() < v % 1 ? 1 : 0); }
  partPoint(a, out) {   // 살아 있는 부위 하나를 골라 그 살 가운데 월드 자리
    const ks = a._fxParts ??= Object.keys(a.parts).filter(k => k in PART_OFF);
    for (let tries = 3; tries--;) {
      const k = ks[(Math.random() * ks.length) | 0];
      if (!k || !a.parts[k]?.alive) continue;
      a.partMatrix(k, a.rootMatrix(RM), PM);
      return mat4.point(out, PM, rand(-.06, .06), PART_OFF[k] * rand(.5, 1.4), rand(-.06, .06));
    }
    out[0] = a.x; out[1] = a.y + rand(.3, 1.5) * a.scale; out[2] = a.z; return out;
  }
  // 불붙은 몸: 부위마다 불 혀(뛰면 뒤에 남아 꼬리가 됨 · 몸 속에 묻히지 않게 카메라 쪽 +z로 조금 내놓음) · 머리 위 검은 연기 기둥 · 불씨
  body(a, dt, panic) {
    const B = FIREFX.body, sc = a.scale ?? 1, hk = a.team === 'hero' ? B.hero : 1;   // [firefxread] 주인공 편은 불을 적게 (자기 자리가 보이게)
    for (let i = this.many((panic ? B.panic : B.rate) * hk, dt); i--;) {
      const p = this.partPoint(a, PT);
      this.fire(p[0] + rand(-.12, .12) * sc, p[1], p[2] + rand(.12, .3) * sc, rand(-.3, .3) - (a.vx ?? 0) * .15, rand(...B.up), rand(-.2, .2), B.size * sc * rand(.7, 1.3), rand(...B.life), B.lift, 1.6, rand(.16, .36));
    }
    for (let i = this.many((panic ? B.smoke * 1.8 : B.smoke) * hk, dt); i--;) {
      const g = rand(.1, .18), hy = a.dead ? .5 : 1.75;
      this.smoke(a.x + rand(-.15, .15), a.y + hy * sc, a.z + rand(-.1, .1), rand(-.2, .2), rand(...B.smokeUp), rand(-.1, .1), B.smokeSize * sc * rand(.8, 1.2), rand(...B.smokeLife), [g, g * .94, g * .88]);
    }
    for (let i = this.many(B.ember, dt); i--;) { const p = this.partPoint(a, PT); this.fire(p[0], p[1], p[2], rand(-1.5, 1.5), rand(2, 4.5), rand(-.8, .8), .06, rand(.6, 1.1), -1, .3, rand(.2, .35), 0, K_EMBER); }
  }
  // 숯이 된 시체: 몇 초 동안 연기 줄기 + 가끔 불씨 + 잦아드는 잉걸 (k = 남은 세기 0~1)
  smolder(a, dt, k) {
    const S = FIREFX.char, sc = a.scale ?? 1;
    for (let i = this.many(S.smoke * k, dt); i--;) { const g = rand(.16, .26); this.smoke(a.x + rand(-.5, .5) * sc, a.y + .3, a.z + rand(-.15, .15), rand(-.15, .15), rand(.6, 1.2), rand(-.08, .08), S.size * sc * rand(.7, 1.2) * (.5 + k * .5), rand(1.2, 2), [g, g * .95, g * .9]); }
    for (let i = this.many(S.glow * k, dt); i--;) this.fire(a.x + rand(-.5, .5) * sc, a.y + .25, a.z + rand(-.15, .15), rand(-.1, .1), rand(.3, .8), rand(-.1, .1), .07 * sc * rand(.8, 1.4), rand(.3, .6), 1.5, 2, rand(.3, .45));
    for (let i = this.many(S.ember * k, dt); i--;) this.fire(a.x + rand(-.4, .4) * sc, a.y + .3, a.z, rand(-1, 1), rand(1.5, 3.5), rand(-.5, .5), .05, rand(.6, 1), -1, .3, rand(.25, .4), 0, K_EMBER);
  }
  // 불바다(바닥 불): 둥근 판 안에서 불 혀가 너울너울 + 가는 연기 (z는 .7배로 눌린 원 — 판정과 같은 모양). gold = 녹은 황금(불꽃만 노랗게)
  pool(x, y, z, r, k, dt, gold = false) {
    const P = FIREFX.pool;
    for (let i = this.many(P.rate * r * r * k, dt); i--;) {
      const an = rand(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * r, edge = rr / r;
      this.fire(x + Math.cos(an) * rr, y + .05, z + Math.sin(an) * rr * .7, rand(-.2, .2), rand(...P.up) * (1.2 - edge * .5), rand(-.15, .15), P.size * rand(.7, 1.3) * (1.15 - edge * .4) * (.6 + k * .4), rand(...P.life), P.lift, 1.8, gold ? rand(.04, .12) : rand(...P.heat));
    }
    if (!gold) for (let i = this.many(P.smoke * r * k, dt); i--;) { const g = rand(.14, .22); this.smoke(x + rand(-r, r) * .6, y + .9, z + rand(-r, r) * .4, rand(-.2, .2), rand(.8, 1.4), rand(-.1, .1), P.smokeSize * rand(.8, 1.2), rand(1.2, 2), [g, g * .94, g * .88]); }
  }
  // 화염방사기: 노즐에서 앞으로 뻗는 불줄기 — 나갈수록 굵어지고 식으며 위로 말려 올라감, 끝에서 검은 연기
  spray(tip, dir, dt) {
    const F = FIREFX.spray, [x, y, z] = tip;
    for (let i = this.many(F.rate, dt); i--;) {
      const sp = rand(...F.speed);
      this.fire(x, y, z, dir * sp, rand(-.4, .9), rand(-1.2, 1.2), F.size * rand(.6, 1.3), rand(...F.life), F.lift, F.drag, rand(.1, .26));
    }
    for (let i = this.many(F.smoke, dt); i--;) { const g = rand(.12, .2); this.smoke(x + dir * rand(2.2, 3.2), y + rand(.2, .6), z + rand(-.3, .3), dir * rand(.5, 1.5), rand(.8, 1.6), rand(-.2, .2), F.smokeSize * rand(.8, 1.2), rand(.9, 1.5), [g, g * .94, g * .88]); }
  }
  // 브레스 불줄기: 입(x0..)에서 바닥 앞끝(..x1)까지 굵어지는 줄기 + 바닥에 닿은 자리 불 튐
  stream(x0, y0, z0, x1, y1, z1, dt) {
    const F = FIREFX.stream;
    for (let i = this.many(F.rate, dt); i--;) {
      const s = Math.pow(Math.random(), .8), w = (.08 + s * .3);
      this.fire(x0 + (x1 - x0) * s + rand(-w, w), y0 + (y1 - y0) * s + rand(-w, w), z0 + (z1 - z0) * s + rand(-w, w) * .7, (x1 - x0) * .6 + rand(-1, 1), (y1 - y0) * .3 + rand(.3, 1.5), (z1 - z0) * .6 + rand(-.5, .5), F.size * (.5 + s * 1.2) * rand(.7, 1.2), rand(...F.life), 3, 3, .1 + s * .2);
    }
    for (let i = this.many(F.splash, dt); i--;) this.fire(x1 + rand(-.3, .3), y1 + .1, z1 + rand(-.3, .3), rand(-2.5, 2.5), rand(1.5, 3.5), rand(-1.5, 1.5), F.size * rand(.8, 1.4), rand(.3, .55), 3, 2.5, rand(.1, .25));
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
