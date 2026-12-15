// WebGL2 렌더러: 정점색 메시 + 인스턴스 큐브(파편/그림자)
// 고품질 파이프라인 (config.js RENDER):
//   1) 한 프레임의 그리기 명령을 모아 두었다가(begin … end)
//   2) 해 방향에서 그림자 맵을 그리고 (실시간 그림자)
//   3) 원래 해상도(×기기 픽셀 비율)·다중 표본(MSAA)으로 장면을 그린 뒤
//   4) 후처리: 윤곽선(깊이 경계) · 빛 번짐(불·동전·눈빛) · 색 보정 · 가장자리 어둡게
import { surface, street } from './pc_art.js';
import { mat4 } from './math.js';
import { FACES } from './voxel.js';
import { RENDER, NIGHTCLUB } from './config.js';
const TL = NIGHTCLUB.tile, gf = v => (+v).toFixed(4), gv = a => `vec3(${a.map(gf).join(', ')})`;   // [torch] 바닥 돌 판 수치 → 셰이더 상수

// 휴대폰·태블릿: 그림자 맵·해상도를 조금 낮춘 설정 사용
const IS_MOBILE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
// [voxshade] 그림자 가장자리: 예전 PC 5×5(25번)·휴대폰 3×3(9번) 비교 → 비교 텍스처의 하드웨어 2×2 거르기를 이용한 엇갈린 4점(RGSS)으로 바꿈 (더 부드럽고 훨씬 값쌈)

// 메시·인스턴스 픽셀 셰이더가 함께 쓰는 값 + [ncread] 색 안개 함수
const SHARED = `
uniform highp vec3 uCam;
uniform highp vec4 uPL[8];             // 불빛: xyz 위치, w 반경
uniform highp vec4 uPLC[8];            // 불빛 색(세기 포함)
uniform highp int uPLN;
uniform highp float uDeepY;            // 기준 바닥 높이 (육포 공장 시체 구덩이처럼 아주 깊은 층: 그 층 기준으로 먼지 안개·낭떠러지 어둠을 셈)
// [clublight] 나이트클럽 전용 조명 (uClub.x = 1 고품질 · 2 가벼운 화면, 나이트클럽 스테이지만)
uniform highp vec4 uClub;              // x 켜짐, y 점광원 세기 배율, z 정반사(젖은 윤기) 세기, w 시간(초)
uniform highp vec4 uSpP[8];            // 스포트라이트: 렌즈 위치 xyz, w 도달 거리(m)
uniform highp vec4 uSpD[8];            //   방향 xyz(단위), w 바깥 cos (여기서 빛이 0)
uniform highp vec4 uSpC[8];            //   색(세기 포함) rgb, w 안쪽 cos (여기부터 최대)
uniform highp int uSpN;
// [ncread] 나이트클럽 캐릭터 읽힘 + 자욱한 색 안개 (uClub.x > 0.5일 때만 — 고품질·가벼운 화면 둘 다)
uniform highp vec4 uAct;                     // 그리기마다: x 캐릭터 채움 빛, y 카메라 쪽 키 라이트, z 적 윤곽(붉은 자홍), w 받은 빛 배율(관객은 어둡게) — 0이면 배경
uniform highp vec4 uCF;                      // 안개: x 공기 안개 밀도(1/m), y 바닥 안개 세기, z 빛 산란 세기, w 흐름 빠르기
uniform highp vec4 uCF2;                     //   x 안개 시작 거리(m), y 바닥 안개 높이(m), z 최대 안개, w 캐릭터에 끼는 안개 배율
uniform highp vec4 uCF3;                     //   x 지금 층 바닥 높이, y 산란에서 뺄 앞쪽 불빛 수(주인공 빛), z 캐릭터가 받는 빛 상한 (핀 조명 속에서 하얗게 날아가지 않게), w 산란에 쓰는 불빛 수 상한
// 빛이 안개에 퍼짐: 표면 점과 시선 위 한 점(카메라→표면 60%)에서 가까운 불빛·스포트라이트 축의 색을 모음
vec3 clubScatter(vec3 world) {
  vec3 acc = vec3(0.0), s1 = mix(uCam, world, 0.6);
  for (int i = 0; i < 8; i++) {
    if (i >= uPLN || float(i) >= uCF3.y + uCF3.w) break;
    if (float(i) < uCF3.y) continue;
    vec3 a = uPL[i].xyz - world, b = uPL[i].xyz - s1;
    float r2 = uPL[i].w * uPL[i].w, qa = dot(a, a) / r2, qb = dot(b, b) / r2;
    if (qa > 1.9 && qb > 1.6) continue;                                    // [clubopt] 두 점 모두 멀면 기여 1% 미만 → 건너뜀
    acc += uPLC[i].rgb * (exp(-qa * 2.5) * 0.5 + exp(-qb * 3.0));
  }
  for (int i = 0; i < 8; i++) {
    if (i >= uSpN) break;
    vec3 P = uSpP[i].xyz, D = uSpD[i].xyz; float R = uSpP[i].w;
    float t = clamp(dot(s1 - P, D), 0.0, R); vec3 q = s1 - P - D * t; float w = 0.4 + t * 0.45;
    acc += uSpC[i].rgb * exp(-dot(q, q) / (w * w)) * (1.0 - t / R) * 0.25;
  }
  return acc;
}
// [ncread] 색 안개: rgb = 더할 산란 빛, a = 안개 양 (거리만큼 짙어지고 바닥에 고이며 천천히 흐름, 캐릭터 앞은 옅게, 허공 아래는 없음)
//  가벼운 화면(uClub.x = 2)은 값싸게: 흐름(사인) 없이 직선 거리 안개, 산란은 끔(대신 빛 웅덩이 판·빛무리) — 정점에서 계산하는 쪽은 정점이 많아 더 느렸음
highp vec4 clubFog(highp vec3 world) {
  if (uCF.x <= 0.0) return vec4(0.0);
  float dist = length(world - uCam);
  float deep = clamp((world.y - uDeepY + 5.5) / 5.0, 0.0, 1.0);
  float ak = uAct.x + uAct.y > 0.0 ? uCF2.w : 1.0;
  float lo = 1.0 - clamp((world.y - uCF3.x) / uCF2.y, 0.0, 1.0);
  if (uClub.x > 1.5) {
    float fl = clamp((dist - uCF2.x) * uCF.x * 0.8, 0.0, 1.0);
    return vec4(0.0, 0.0, 0.0, min(fl + uCF.y * lo * lo, uCF2.z) * ak * deep);
  }
  float fd = 1.0 - exp(-max(dist - uCF2.x, 0.0) * uCF.x);
  float tw = uClub.w * uCF.w;
  float drift = 0.7 + 0.3 * sin(world.x * 0.45 + tw + sin(world.z * 0.6 - tw * 0.7) * 1.5) * sin(world.z * 0.9 - tw * 0.6 + world.y * 0.8);
  float fc = min((fd + uCF.y * lo * lo) * drift, uCF2.z) * ak * deep;
  vec3 sc = uCF.z > 0.0 ? clubScatter(world) * uCF.z * (0.35 + fd + lo * 0.4) * drift * ak * deep : vec3(0.0);
  return vec4(sc, fc);
}`;

const LIGHTING = `
uniform vec3 uLight;
uniform vec3 uFogColor;
uniform vec2 uFog;
uniform float uLightMode;              // 0 = 예전 조명, 1 = 새 조명
uniform vec3 uSky, uGround, uSun;      // 하늘·땅 환경광, 해
uniform float uRim;                    // 가장자리 빛 (캐릭터만)
uniform vec2 uHFog;                    // 바닥 먼지 안개: x 세기, y 높이(m)
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uLVP;                     // 해 시점 투영 (그림자 맵)
uniform vec3 uShadow;                  // x = 켜짐, y = 그림자 진하기(0~1), z = 그림자 맵 한 칸 크기(uv)
uniform float uShadowK;                // [voxshade] 그림자 가장자리 퍼짐 (칸, config.js RENDER.shadowSoft)
// [clublight] 나이트클럽 전용 조명 (uClub.x = 1일 때만 — 고품질 경로·나이트클럽 스테이지. 다른 스테이지·가벼운 화면은 예전 그대로)
uniform vec3 uRimC;                    // 윤곽 빛 색 (기본 따뜻한 흰색, 나이트클럽은 근처 조명 색)
float gGloss = 0.0;                    // [clublight] 이번 픽셀 표면 윤기 0~1 (나이트클럽 바닥 셰이더가 정함 — 그 밖엔 0)
vec3 gSpec = vec3(0.0);                // [clublight] 정반사 빛 합 (표면 색과 곱하지 않고 더함)
#ifdef MAT3
// [ps5vis-r] 그래픽 V2 '재질·가독성' (#define MAT3, 고품질 화면만 — 예전과 같은 감마 공간 빛 계산 위에 얹음). JS가 RENDER.v2로 채움, 꺼진 묶음은 0
uniform vec4 uMatG, uMatG2;            // 황금: x 금속 정도, y 거칠기, z 해 하이라이트, w 주변 반사 / 골라내기: x·y 색상 범위(도), z 최소 채도, w 최소 밝기
uniform vec4 uMatM, uMatM2;            // 맨 쇠: 위와 같음 / 골라내기: x 최대 채도, y·z 밝기 범위
uniform vec4 uMatP;                    // 칠 광택: x 정면 반사율, y 거칠기, z 해 하이라이트, w 주변 반사
uniform float uMatPm;                  //   칠: 이 밝기 아래는 무광 (타이어·고무)
uniform float uMatBg;                  //   배경(캐릭터 아닌 것)의 재질 반사 배율 — 배경이 캐릭터보다 번쩍이지 않게
uniform vec4 uMatE, uMatE2;            // 배경 쇠: x 금속 정도, y 거칠기, z 해, w 주변 / E2: x 최대 채도, y·z 밝기 범위, w 남기는 난반사
uniform vec4 uMatK;                    // x 황금 남기는 난반사, y 맨 쇠 남기는 난반사, z·w 반사가 사라지는 거리(m)
uniform vec4 uWet3, uWet3b;            // 젖은 바닥: x 세기(0 = 끔), y 얼룩 크기(1/m), z 덮는 비율, w 어두워짐 / x 하늘 반사, y 해·불빛 반짝임, z 거칠기, w 반사를 바닥 색으로 물들임
uniform vec4 uRim3;                    // 캐릭터 윤곽 빛: x 켜짐, y 모이는 정도(지수), z 표면 색 따르는 정도, w 장면 색 따르는 정도(밝기는 예전 그대로)
uniform vec3 uRimSky, uRimSun;         //   그늘 쪽(역광 하늘빛) 색 · 해 쪽 색
uniform vec4 uBl3;                     // 피 광택: x 반사 세기(0 = 끔), y 두께 법선 세기, z 가장자리 어둡게, w 피 입자 윤기
uniform vec3 uBl3T;                    //   반사 색 (빨갛게 묶음)
uniform vec4 uSh3;                     // 바닥 그림자: x 발밑 그림자 진하기, y (쓰지 않음), z 해 그림자 안에 남기는 환경광 비율(1 = 예전), w 발밑 그림자 개수
uniform vec4 uBlob[12];                //   발밑 그림자 자리: xyz 발(바닥) 위치, w 반경(m)
uniform float uBlobK[12];              //   발밑 그림자마다 진하기 배율 (뛰어오르면 옅어짐)
float gMet = 0.0, gRgh = 0.5, gSpk = 0.0, gEnv = 0.0, gKeep = 1.0, gF0 = 0.04; vec3 gEnvT = vec3(1.0);   // 이번 픽셀 재질 (FS main이 표면 색으로 골라 정함 — 0이면 예전과 같은 무광)
vec3 gPLS = vec3(0.0);                 // 불빛 하이라이트 합 (재질 반사율을 나중에 곱함)
float gPow() { return min(2.0 / max(gRgh * gRgh, 0.004) - 2.0, 400.0); }   // 거칠기 → 하이라이트 지수 (거칠수록 넓고 약함 — 4.5 cm 복셀 한 면이 통째로 번쩍여 지글거리지 않게)
// 금속·광택·젖은 면 반사 (감마 공간 — 예전 빛 계산과 같은 공간): 해 하이라이트(그림자 안은 없음) + 하늘·바닥 반사 + 불빛 하이라이트, 멀어지면 서서히 끔
vec3 matLight(vec3 alb, vec3 diff, vec3 n, vec3 world, vec3 vv, float d, float sh) {
  float fade = 1.0 - smoothstep(uMatK.z, uMatK.w, length(world - uCam));
  vec3 F0 = mix(vec3(gF0), alb, gMet);
  float nv = max(dot(n, vv), 0.0);
  vec3 F = F0 + (max(vec3(1.0 - gRgh), F0) - F0) * pow(1.0 - nv, 5.0);
  float p = gPow();
  float D = pow(max(dot(n, normalize(uLight + vv)), 0.0), p) * (p + 8.0) / 25.13;
  vec3 R = reflect(-vv, n);
  vec3 env = mix(uGround * 0.7 + uSun * 0.25, uSky * 1.25, smoothstep(-0.25, 0.65, R.y)) * gEnvT;   // 아래쪽 = 해 받은 바닥의 되비침 (어두운 땅빛만이면 앞·옆면 금속이 흙탕색)
  return diff * mix(1.0, gKeep, gMet) + ((uSun * (d * sh * D * gSpk) + env * gEnv) * F + gPLS * F) * fade;
}
#endif
// [clublight-lite] 가벼운 화면(후처리 없음)용 나이트클럽 색 보정 — uClub.x = 2일 때만 픽셀 셰이더 끝에서 (대비·채도·그늘 색·주인공 중심 비네트)
uniform vec4 uLGrade;                  // x 대비, y 채도, z 비네트 세기, w 밝기 배율
uniform vec4 uLVig;                    // 비네트: xy 중심(화면 픽셀), z 밝게 남는 반경(픽셀), w 완전히 어두워지는 반경(픽셀)
uniform vec3 uLLift;                   // 그늘 색
// [ncread] 나이트클럽 캐릭터 읽힘 + 자욱한 색 안개 (uClub.x > 0.5일 때만 — 고품질·가벼운 화면 둘 다)
// [ncread]
uniform vec3 uActAmb, uActKey, uActRim; // 캐릭터 채움 빛 색 · 키 라이트 색 · 적 윤곽 색
uniform vec3 uCAmb;                    // 배경 채움 빛 (차가운 보라 회색 — 어두운 곳에서도 돌·아치가 읽히게)
// [keylight] 방 가운데 주 조명: 전투 구역 한가운데 위의 크고 부드러운 빛 하나 — 바닥·벽·캐릭터를 똑같이 비춤 (세기 0이면 꺼짐)
uniform highp vec4 uKey;               // xyz 기구 위치, w 바닥 빛 웅덩이 x 반경(m)
uniform highp vec4 uKeyC;              //   rgb 색(세기 포함), w 웅덩이 z 반경(m)
uniform highp vec4 uKey2;              //   x 웅덩이 중심 z, y 감싸는 빛(등진 면도 받는 양), z 캐릭터 받는 배율(× uAct.w, 1까지), w 적 윤곽 중 붉은 자홍 비율
vec3 keyLight(vec3 world, vec3 n) {
  if (uKeyC.r + uKeyC.g + uKeyC.b <= 0.0) return vec3(0.0);
  float dx = (world.x - uKey.x) / uKey.w, dz = (world.z - uKey2.x) / uKeyC.w;
  float h = exp(-(dx * dx + dz * dz));
  if (h < 0.003) return vec3(0.0);
  vec3 L = normalize(uKey.xyz - world);
  return uKeyC.rgb * h * (max(dot(n, L), 0.0) * (1.0 - uKey2.y) + uKey2.y);
}
vec4 gFog = vec4(0.0);                 // [ncread] 이번 점의 색 안개 (rgb 산란 빛, a 안개 양) — 고품질은 픽셀마다, 가벼운 화면은 정점에서 계산해 넘겨받음
vec3 liteGrade(vec3 c) {
  if (uClub.x < 1.5) return c;
  c *= uLGrade.w;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uLGrade.y);
  c = (c - 0.5) * uLGrade.x + 0.5;
  c += uLLift * (1.0 - smoothstep(0.0, 0.45, l));
  c *= 1.0 - uLGrade.z * smoothstep(uLVig.z, uLVig.w, length(gl_FragCoord.xy - uLVig.xy));
  return max(c, 0.0);
}
// 해 그림자: 표면을 법선 방향으로 살짝 띄운 지점을 그림자 맵과 비교 (여러 칸 평균 → 부드러운 가장자리)
float sunShadow(vec3 world, vec3 n) {
  if (uShadow.x < 0.5) return 1.0;
  vec4 p = uLVP * vec4(world + n * 0.03, 1.0);
  vec3 s = p.xyz / p.w * 0.5 + 0.5;
  if (s.x <= 0.0 || s.y <= 0.0 || s.x >= 1.0 || s.y >= 1.0 || s.z >= 1.0) return 1.0;
  // [voxshade] 엇갈린 4점 × 하드웨어 2×2 비교 거르기 = 4×4 칸에 가까운 부드러운 가장자리 (uShadowK = 퍼짐, 그림자 맵 칸 단위)
  vec2 k = vec2(uShadow.z * uShadowK);
  float zr = s.z - 0.0006;
  float sh = (texture(uShadowMap, vec3(s.xy + vec2(-1.5, -0.5) * k, zr)) + texture(uShadowMap, vec3(s.xy + vec2(0.5, -1.5) * k, zr))
            + texture(uShadowMap, vec3(s.xy + vec2(1.5, 0.5) * k, zr)) + texture(uShadowMap, vec3(s.xy + vec2(-0.5, 1.5) * k, zr))) * 0.25;
  vec2 e = min(s.xy, 1.0 - s.xy);                         // 맵 가장자리에서는 서서히 그림자 없음
  sh = mix(1.0, sh, clamp(min(e.x, e.y) * 20.0, 0.0, 1.0));
  return mix(1.0, sh, uShadow.y);
}
vec3 shade(vec3 col, vec3 n, vec3 world) {
  float d = max(dot(n, uLight), 0.0);
  if (uLightMode < 0.5) {
    float side = abs(n.z) > 0.5 ? 0.92 : 1.0;   // 면마다 밝기 차이 → 블록 느낌
    col *= (0.52 + 0.55 * d) * side;
  } else {
    float side = abs(n.z) > 0.5 ? 0.94 : 1.0;
    float sh = d > 0.0 ? sunShadow(world, n) : 1.0;
    vec3 lit = (mix(uGround, uSky, n.y * 0.5 + 0.5) + uSun * d * sh) * side;   // 하늘·땅 환경광 + 따뜻한 해(그림자)
#ifdef MAT3
    vec3 alb0 = col;                                                       // [ps5vis-r] 표면 색 (재질 반사·윤곽 빛이 씀)
    if (uRim <= 0.0 && n.y > 0.6) {                                        // [ps5vis-r] 바닥 그림자 또렷하게 (배경의 위를 향한 면만)
      lit -= mix(uGround, uSky, n.y * 0.5 + 0.5) * side * (1.0 - uSh3.z) * (1.0 - sh) / max(uShadow.y, 0.01) * smoothstep(0.0, 0.15, d);   // 해 그림자 안: 하늘·땅 채움 빛을 조금 덜어 캐릭터 그림자가 진하게
      float bo = 0.0;                                                      // 발밑 그림자: 캐릭터 발 둘레 바닥을 부드럽게 어둡게 (어느 줄(깊이)에 서 있는지 바로 읽힘, 뛰면 옅어짐)
      for (int i = 0; i < 12; i++) {
        if (float(i) >= uSh3.w) break;
        vec3 q = world - uBlob[i].xyz;
        if (abs(q.y) > 0.6) continue;
        float r2 = (q.x * q.x + q.z * q.z * 2.2) / (uBlob[i].w * uBlob[i].w);
        bo = max(bo, exp(-r2 * 2.2) * uBlobK[i]);
      }
      lit *= 1.0 - uSh3.x * bo;
    }
#endif
    vec3 vv = normalize(uCam - world);
    for (int i = 0; i < 8; i++) {                                          // 불빛
      if (i >= uPLN) break;
      vec3 lv = uPL[i].xyz - world;
      float d2 = dot(lv, lv);
      if (d2 >= uPL[i].w * uPL[i].w) continue;                             // [clubopt] 빛 반경 밖이면 결과가 0 → 계산 건너뜀 (화면 대부분이 횃불·빛 웅덩이 반경 밖)
      float dist = max(sqrt(d2), 0.001);
      if (uClub.x > 0.5 && uClub.x < 1.5) {                               // [clublight] 역제곱 ([clublight-lite] 가벼운 화면은 이 계산이 비싸 예전 감쇠로)에 가까운 감쇠 + 반경에서 부드럽게 0 (가까울수록 확 밝음 → 대비)
        float q = dist / uPL[i].w, e = clamp(1.0 - q * q, 0.0, 1.0);
        float att = e * e / (1.0 + 2.0 * q * q) * uClub.y;
        vec3 L = lv / dist;
        lit += uPLC[i].rgb * att * (max(dot(n, L), 0.0) * 0.8 + 0.2);
        if (gGloss > 0.0) gSpec += uPLC[i].rgb * att * pow(max(dot(n, normalize(L + vv)), 0.0), 18.0 + 70.0 * gGloss) * gGloss * uClub.z;
      } else {
        float a = clamp(1.0 - dist / uPL[i].w, 0.0, 1.0);
        lit += uPLC[i].rgb * a * a * (max(dot(n, lv / dist), 0.0) * 0.75 + 0.25) * (uClub.x > 1.5 ? uClub.y : 1.0);   // [clublight-lite] 가벼운 화면 나이트클럽: 예전 감쇠(값쌈) × 세기 배율
#ifdef MAT3
        if (gSpk > 0.0) { float p = gPow(); gPLS += uPLC[i].rgb * a * a * pow(max(dot(n, normalize(lv / dist + vv)), 0.0), p) * (p + 8.0) / 25.13 * gSpk; }   // [ps5vis-r] 불빛 하이라이트 (황금·쇠·젖은 바닥)
#endif
      }
    }
    if (uClub.x > 0.5 && uSpN > 0) for (int i = 0; i < 8; i++) {           // [clublight] 무빙 라이트 = 진짜 스포트라이트 (픽셀마다 원뿔 안인지 — 바닥·벽·캐릭터를 같이 물들임)
      if (i >= uSpN) break;
      vec3 lv = uSpP[i].xyz - world;
      float dist = max(length(lv), 0.001);
      vec3 L = lv / dist;
      float cone = smoothstep(uSpD[i].w, uSpC[i].w, dot(-L, uSpD[i].xyz));
      if (cone <= 0.0) continue;
      float q = dist / uSpP[i].w, e = clamp(1.0 - q * q, 0.0, 1.0);
      float att = cone * e * e;
      lit += uSpC[i].rgb * att * (max(dot(n, L), 0.0) * 0.75 + 0.25);
      if (gGloss > 0.0) gSpec += uSpC[i].rgb * att * pow(max(dot(n, normalize(L + vv)), 0.0), 30.0 + 90.0 * gGloss) * gGloss * uClub.z * 0.45;
    }
    bool act = uAct.x + uAct.y > 0.0;
    if (uClub.x > 0.5) {                                                   // [ncread]
      vec3 kl = keyLight(world, n);                                        // [keylight] 방 가운데 주 조명 (배경·캐릭터 똑같이)
      lit += uCAmb;                                                        // 배경도 아주 까맣지 않게
      if (act) {                                                           // 캐릭터: 받은 빛 × 배율 + 주 조명 + 작은 채움 빛 + 카메라 쪽 키 라이트 (방 가장자리에서도 까맣지 않게)
        vec3 kd = normalize(vv + vec3(-0.3, 0.6, 0.0));
        lit = min(lit * uAct.w, vec3(uCF3.z)) + kl * min(1.0, uAct.w * uKey2.z) + uActAmb * uAct.x + uActKey * uAct.y * (max(dot(n, kd), 0.0) * 0.7 + 0.3);
        lit = uClub.x > 1.5 ? (1.0 - exp(-lit * 1.25)) * 1.1 : (1.0 - exp(-lit * 0.9)) * 1.45;                               // [keylight] 부드러운 무릎: 어두운·중간 밝기는 거의 그대로, 핀 조명·주 조명이 겹쳐도 가벼운 화면 1.1 · 고품질 1.45(뒤에 톤 매핑)에서 멈춤 (흰 살갗이 하얗게 날아가지 않게)
      } else lit += kl;
    }
    col *= lit;
    col += gSpec;
#ifdef MAT3
    if (gSpk + gEnv > 0.0) col = matLight(alb0, col, n, world, vv, d, sh);   // [ps5vis-r] 금속·광택·젖은 면 반사
    if (uRim > 0.0 && uRim3.x > 0.0) {                                     // [ps5vis-r] 캐릭터 윤곽 빛: 해 반대쪽(그늘 쪽) 가장자리는 장면 하늘(역광)빛, 해 쪽 옆면은 해 색 — 흙빛 배경에서 실루엣이 떨어져 보임
      float r = 1.0 - max(dot(n, vv), 0.0), fr = pow(r, uRim3.y);
      vec2 lh = normalize(uLight.xz + vec2(1e-4));
      float sd = dot(n.xz, lh);
      vec3 rc = uRimSky * (0.45 + 0.55 * max(-sd, 0.0) + 0.3 * max(n.y, 0.0)) + uRimSun * max(sd, 0.0);
      const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
      rc = mix(uRimC, rc / max(dot(rc, LW), 1e-3) * dot(uRimC, LW), uRim3.w) * (0.85 + 0.3 * max(-sd, 0.0));   // 색만 장면을 따르고 밝기는 예전 윤곽 빛과 같게 (캐릭터가 예전보다 어두워지지 않게)
      col += uRim * fr * rc * mix(vec3(1.0), alb0 * 2.5, uRim3.z);
    } else
#endif
    if (uRim > 0.0) {                                                      // 윤곽 빛
      float r = 1.0 - max(dot(n, vv), 0.0);
      col += uRim * r * r * r * uRimC;
    }
    if (uAct.z > 0.0 && uClub.x > 0.5) { float r = 1.0 - max(dot(n, vv), 0.0); col += uAct.z * r * r * r * mix(uRimC, uActRim, uKey2.w); }   // [ncread] 적만: 윤곽 ([keylight] 근처 조명 색에 붉은 자홍을 조금 섞음 — 스티커처럼 보이지 않게)
    if (uClub.x > 0.5 && uClub.x < 1.5) col = 1.0 - exp(-col * 1.3);   // ([clublight-lite] 가벼운 화면은 톤 매핑 대신 liteGrade)                       // [clublight] 밝은 곳을 부드럽게 눌러 (하얗게 뭉개지지 않게) 조명 색이 살아남게
  }
  float dist = length(world - uCam);
  float f = clamp((dist - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  if (uHFog.x > 0.0) {   // 바닥에 깔린 먼지 안개: 낮을수록·멀수록 짙게
    float low = 1.0 - clamp((world.y - uDeepY) / uHFog.y, 0.0, 1.0);
    f = max(f, uHFog.x * low * low * clamp((dist - 8.0) / 30.0, 0.0, 1.0));
  }
  // 낭떠러지: 아래로 내려갈수록 칠흑같이 어두워짐
  float deep = clamp((world.y - uDeepY + 5.5) / 5.0, 0.0, 1.0);
  col *= mix(0.04, 1.0, deep);
  f *= deep;
  if (uClub.x > 0.5) col = mix(col, uFogColor, gFog.a) + gFog.rgb;   // [ncread] 자욱한 색 안개 (clubFog)
  return mix(col, uFogColor, f);
}`;

const VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in vec3 aColor2;
layout(location=4) in float aStrip;
uniform mat4 uVP;
uniform mat4 uModel;
uniform float uMirror;   // 물웅덩이 반사(위아래 뒤집힌 모델): 법선의 위아래를 되돌려 원래처럼 밝게
#ifdef BEVEL
layout(location=7) in vec4 aEdge;   // [voxshade] 복셀 면 안 좌표 u·v(0~1) + 드러난 모서리 비트 (voxel.js MeshBuilder — 없으면 0)
uniform vec4 uBevel;     // [voxshade] (픽셀 셰이더와 같은 값) x > 0이면 모서리 깎임 켜짐
out vec3 vEdge; out vec3 vEU; out vec3 vEV;   // [voxshade] 면 안 좌표·모서리 비트, 면의 u·v 축(월드)
#endif
out vec3 vColor; out vec3 vColor2; out float vStrip; out vec3 vNormal; out vec3 vWorld; out vec3 vLocal;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vLocal = aPos;
  vWorld = w.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
#ifdef BEVEL
  vEdge = vec3(0.0); vEU = vec3(0.0); vEV = vec3(0.0);
  if (uBevel.x > 0.0 && aEdge.z > 0.5) {                    // [voxshade] 모서리 깎임이 켜진 고품질 화면에서만 (가벼운 화면은 정점 계산 그대로)
    vEdge = aEdge.xyz;
    vec3 an = abs(aNormal);                                 // voxel.js EDGE_AXES: x면 → (y, z), y면 → (z, x), z면 → (x, y)
    vEU = mat3(uModel) * (an.x > 0.5 ? vec3(0, 1, 0) : an.y > 0.5 ? vec3(0, 0, 1) : vec3(1, 0, 0));
    vEV = mat3(uModel) * (an.x > 0.5 ? vec3(0, 0, 1) : an.y > 0.5 ? vec3(1, 0, 0) : vec3(0, 1, 0));
    if (uMirror > 0.5) { vEU.y = -vEU.y; vEV.y = -vEV.y; }
  }
#endif
  if (uMirror > 0.5) { vNormal.y = -vNormal.y; vWorld.y = -vWorld.y; }
  vColor = aColor; vColor2 = aColor2; vStrip = aStrip;
  gl_Position = uVP * w;
}`;

const FS = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec3 vColor; in vec3 vColor2; in float vStrip; in vec3 vNormal; in vec3 vWorld; in vec3 vLocal;
#ifdef BEVEL
in vec3 vEdge; in vec3 vEU; in vec3 vEV;   // [voxshade]
#endif
uniform vec4 uBevel;   // [voxshade] 복셀 모서리 깎임: x 법선 기울기(0 = 끔), y 폭(복셀 비율), z 모서리 밝힘, w 이보다 작게(픽셀) 보이는 복셀은 깎임 없음
uniform vec4 uTint;
uniform sampler3D uStain;  // 배경에 칠해진 핏자국 (월드 좌표 3D 맵)
uniform vec3 uStainO, uStainS;
uniform float uStainOn;
uniform vec4 uSplat;   // x = 묻은 양(0~1), yzw = 무늬 시드
uniform float uTex;
uniform float uAlpha;
uniform vec2 uWater;   // 물웅덩이 재질: x 물결 세기(0이면 물 아님), y 하늘 반사 세기
uniform float uWTime;  // 물결 시간
uniform vec3 uBlood;   // 피 강조 (config.js RENDER.blood × 바이옴 blood): x 밝기, y 그늘에서도 남기는 최소 밝기, z 젖은 윤기
uniform vec4 uBeam;    // [clublight] 빛 도형 모드: x 1 빛줄기 판 · 3 레이저 판 · 4 빛망울(스프라이트) · 5 연기 기둥, y 바닥 높이(여기서 빛줄기가 녹아 사라짐), z 끝 쪽 밝기(빛줄기)·흰 심(빛망울)·아래 불빛(연기), w 안개 결 세기
uniform float uFloorMat;   // [clublight] 나이트클럽 바닥 재질 셰이더 켜짐 (정점색2: r 재질 번호/10, g 젖음 덧붙임, b 밝기)
uniform vec4 uRS[16];  // [clublight] 젖은 바닥에 비칠 밝은 것: 위치 xyz, w 옆 폭(m, 네온 줄은 길이의 반)
uniform vec4 uRSC[16]; //   색(세기 포함)
uniform int uRSN;
uniform vec2 uCarpet;  // [carpet] 카페트: x 묵은 핏자국 세기 · y 무늬 대비
uniform vec2 uBeamW;   // [ncread] 빛줄기 판 옆 번짐: x 판을 넓힌 배율²(심 폭은 그대로), y 넓게 깔리는 옅은 치마 세기 (안개에 흩어진 빛)
#ifdef MAT3
uniform vec4 uM3;      // [ps5vis-r] 그리기마다: x 재질 비트(1 황금 · 2 맨 쇠 · 4 칠 광택 · 8 배경 쇠 — 표면 색으로 골라냄), y 표면 색 배율(시체·파편 < 1), z 잘린 단면 메시, w 캐릭터·시체·파편(젖은 바닥 제외)
uniform float uGore3;  //   잘린 단면 붉은 살 밝기 배율
#endif
out vec4 outColor;
${SHARED}
${LIGHTING}
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
// [clublight] 값 노이즈 (2D·3D)
float h2(vec2 p) { return hash(vec3(p, 1.7)); }
float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// [torch] 반듯한 돌 판 (재질 1 판석 · 5 사육장 · 6 납골당 — config.js NIGHTCLUB.tile, 기획 2026-12-03 "타일도 이런식으로 정리"):
//  정사각 판의 곧은 줄 · 판마다 밝기 차이(가끔 눈에 띄게 밝거나 어두운 판) · 깎인 모서리(법선 기울기) · 아주 드문 금 · 무채색 회색
//  hq: 결 노이즈·모서리 닳음·젖은 얼룩·사육장 흙 (가벼운 화면은 값싼 해시만 — 결·얼룩·흙은 정점색에 구움)
const float TS = ${gf(TL.size)}, TBOND = ${gf(TL.bond)}, TJ = ${gf(TL.joint)}, TBEV = ${gf(TL.bevel)}, TVARY = ${gf(TL.vary)};
const float THIP = ${gf(TL.hiP)}, THIK = ${gf(TL.hiK)}, TLOP = ${gf(TL.loP)}, TLOK = ${gf(TL.loK)}, TGRAIN = ${gf(TL.grain)}, TCHIP = ${gf(TL.chip)}, TCRACK = ${gf(TL.crackP)}, TWET = ${gf(TL.wet)};
const vec3 TDARK = ${gv(TL.dark)}, TLIGHT = ${gv(TL.light)};
vec3 clubSlab(vec2 p, float mat, float wetBias, bool hq, inout vec3 n, out float wet, out float joint) {
  float r = floor(p.y / TS), fy = p.y / TS - r;
  float x = p.x + r * TBOND * TS;
  float c = floor(x / TS), fx = x / TS - c;
  float ex = min(fx, 1.0 - fx) * TS, ez = min(fy, 1.0 - fy) * TS;
  float e = min(ex, ez) + (hq ? (vn2(p * 9.0) - 0.5) * TCHIP * 2.0 : 0.0);
  float jw = hq ? TJ : TJ * 1.4;                                         // 가벼운 화면은 화소가 거칠어 줄눈을 조금 굵게
  joint = 1.0 - smoothstep(jw * 0.5, jw, e);
  float bev = 1.0 - smoothstep(jw, jw + TBEV, e);
  vec2 g = ex < ez ? vec2(fx < 0.5 ? 1.0 : -1.0, 0.0) : vec2(0.0, fy < 0.5 ? 1.0 : -1.0);   // 모서리에서 판 가운데 쪽으로 기울어짐
  n = normalize(n + vec3(g.x, 0.0, g.y) * bev * 0.6);
  float id = h2(vec2(c, r)), id2 = h2(vec2(c + 17.0, r - 5.0));
  vec3 col = mix(TDARK, TLIGHT, 0.5 + (id - 0.5) * TVARY);
  if (id2 > 1.0 - THIP) col *= THIK; else if (id2 < TLOP) col *= TLOK;   // 눈에 띄게 밝은 판 · 어두운 판
  if (hq) col *= 1.0 - TGRAIN * 0.5 + TGRAIN * (vn2(p * 5.0) * 0.6 + vn2(p * 17.0) * 0.4);
  if (h2(vec2(c - 3.0, r + 9.0)) < TCRACK) {                             // 금 (아주 드물게: 판 안 비스듬한 흔들린 선)
    float a = id * 40.0, ck = abs(dot(vec2(fx, fy) * TS - TS * 0.5, vec2(cos(a), sin(a))) + 0.03 * sin((fx + fy) * 23.0 + id * 7.0));
    col *= 1.0 - 0.45 * (1.0 - smoothstep(0.004, 0.018, ck));
  }
  if (hq && mat > 4.5 && mat < 5.5) { col = mix(col, vec3(0.2, 0.15, 0.1), 0.4 * vn2(p * 1.3)); if (hash(vec3(floor(p * 18.0), 3.0)) > 0.985 && vn2(p * 0.7) > 0.5) col = vec3(0.3, 0.24, 0.12); }   // 사육장: 흙·짚
  if (mat > 5.5) col *= 0.8;                                             // 납골당: 어둡게
  col *= 1.0 - bev * 0.35;
  col = mix(col, vec3(0.012, 0.012, 0.014), joint);
  float base = mat > 4.5 && mat < 5.5 ? 0.0 : TWET;
  wet = clamp(base + (hq ? smoothstep(0.48, 0.74, vn2(p * vec2(0.32, 0.45) + 11.0)) * 0.85 : 0.0) + wetBias, 0.0, 1.0);
  col *= 1.0 - wet * 0.3;                                                // 젖은 돌은 더 어둡고 매끈
  return col;
}
// [clublight] 나이트클럽 바닥: 월드 좌표에서 돌 판 무늬를 계산 (판마다 색·밝기 차이, 깎인 모서리(법선 기울기), 금, 젖은 얼룩)
//  mat: 1 낡은 판석 · 2 윤나는 검은 대리석(바) · 3 검게 옻칠한 무대 판(런웨이) · 4 어두운 유리 판 · 5 지저분한 판석(사육장) · 6 오래된 판석(납골당)
vec3 clubFloor(vec2 p, float mat, float wetBias, inout vec3 n, out float wet, out float joint) {
  if (mat < 1.5 || mat > 4.5) return clubSlab(p, mat, wetBias, true, n, wet, joint);   // [torch] 돌 판은 반듯한 격자
  bool tile = mat > 1.5 && mat < 4.5;                                      // 반듯한 판 (대리석·무대·유리)
  float rowH = tile ? 1.2 : 0.86;
  float r = floor(p.y / rowH), fy = p.y / rowH - r;
  float len = tile ? (mat > 2.5 && mat < 3.5 ? 1.5 : 1.2) : 1.15 + h2(vec2(r, 3.0)) * 0.5;
  float x = p.x + (tile ? 0.0 : h2(vec2(r, 7.0)) * 3.7);                   // 판석만 줄마다 엇갈림
  float c = floor(x / len), fx = x / len - c;
  float sid = h2(vec2(c, r)), sp = 0.0;
  if (!tile && sid > 0.55) { float s = 0.3 + 0.4 * h2(vec2(c, r + 31.0)); if (fx > s) { fx = (fx - s) / (1.0 - s); sp = 1.0; } else fx = fx / s; }   // 반쯤은 두 조각
  float pl = tile ? len : len * (sp > 0.5 ? 0.6 : 0.4);
  float ex = min(fx, 1.0 - fx) * pl, ez = min(fy, 1.0 - fy) * rowH;
  float chip = tile ? 0.0 : (vn2(p * 9.0) - 0.5) * 0.05 + (vn2(p * 2.3 + sid * 7.0) - 0.5) * 0.06;   // 깎이고 닳은 모서리
  float e = min(ex, ez) + chip;
  float jw = mat > 2.5 && mat < 3.5 ? 0.008 : tile ? 0.012 : 0.028;
  joint = 1.0 - smoothstep(jw * 0.5, jw, e);
  float bev = 1.0 - smoothstep(jw, jw + (tile ? 0.02 : 0.09), e);
  vec2 g = ex < ez ? vec2(fx < 0.5 ? 1.0 : -1.0, 0.0) : vec2(0.0, fy < 0.5 ? 1.0 : -1.0);   // 모서리에서 판 가운데 쪽으로 기울어짐
  n = normalize(n + vec3(g.x, 0.0, g.y) * bev * 0.6);
  float id = h2(vec2(c + sp * 13.0, r));
  float grain = vn2(p * 6.0) * 0.5 + vn2(p * 17.0) * 0.5;
  vec3 col;
  if (mat > 1.5 && mat < 2.5) {           // 윤나는 검은 대리석 + 흰 결
    float v = abs(sin(p.x * 1.7 + p.y * 0.6 + vn2(p * 0.9) * 5.0 + id * 6.0));
    col = vec3(0.2, 0.18, 0.22) * (0.85 + id * 0.35);
    col = mix(col, vec3(0.32, 0.3, 0.35), (1.0 - smoothstep(0.0, 0.06, v)) * 0.55);
  } else if (mat > 2.5 && mat < 3.5) {    // 검게 옻칠한 무대 판 + 리벳
    col = vec3(0.075, 0.07, 0.085) * (0.9 + id * 0.2);
    col += step(ex, 0.07) * step(ez, 0.07) * 0.1;
  } else {                                // 어두운 유리 판 (돌 판 재질은 위 clubSlab)
    col = vec3(0.045, 0.045, 0.065) * (0.9 + grain * 0.2);
  }
  col *= 1.0 - bev * 0.4;
  col = mix(col, vec3(0.012, 0.01, 0.014), joint);
  // 젖은 정도: 재질 기본값 + 낮은 결 노이즈 얼룩 + 정점색2.g
  float base = mat > 2.5 && mat < 3.5 ? 0.85 : mat > 1.5 && mat < 2.5 ? 0.55 : mat > 3.5 && mat < 4.5 ? 0.7 : mat > 4.5 && mat < 5.5 ? 0.0 : 0.12;
  wet = clamp(base + smoothstep(0.48, 0.74, vn2(p * vec2(0.32, 0.45) + 11.0)) * 0.85 + wetBias, 0.0, 1.0);
  if (base < 0.5) col *= 1.0 - wet * 0.3;                                 // 젖은 돌은 더 어둡고 매끈
  return col;
}
// [clublight-lite] 가벼운 화면용 바닥: 판 모양(줄·엇갈림·두 조각·줄눈·깎인 모서리·금)만 값싼 해시로, 느린 노이즈(결·얼룩)는 정점색에 미리 구움
//  (nightclub.js가 가벼운 경로에서 정점색 = 결·젖은 얼룩·묵은 피·흙 색 배율, 정점색2.g = 젖음)
vec3 clubFloorLite(vec2 p, float mat, float wetBias, inout vec3 n, out float wet, out float joint) {
  if (mat < 1.5 || mat > 4.5) return clubSlab(p, mat, wetBias, false, n, wet, joint);   // [torch]
  bool tile = mat > 1.5 && mat < 4.5;
  float rowH = tile ? 1.2 : 0.86;
  float r = floor(p.y / rowH), fy = p.y / rowH - r;
  float len = tile ? (mat > 2.5 && mat < 3.5 ? 1.5 : 1.2) : 1.15 + h2(vec2(r, 3.0)) * 0.5;
  float x = p.x + (tile ? 0.0 : h2(vec2(r, 7.0)) * 3.7);
  float c = floor(x / len), fx = x / len - c;
  float sid = h2(vec2(c, r)), sp = 0.0;
  if (!tile && sid > 0.55) { float s = 0.3 + 0.4 * h2(vec2(c, r + 31.0)); if (fx > s) { fx = (fx - s) / (1.0 - s); sp = 1.0; } else fx = fx / s; }
  float pl = tile ? len : len * (sp > 0.5 ? 0.6 : 0.4);
  float ex = min(fx, 1.0 - fx) * pl, ez = min(fy, 1.0 - fy) * rowH;
  float chip = tile ? 0.0 : (h2(floor(p * 7.0)) - 0.5) * 0.07;            // 깎인 모서리 (칸 단위 해시)
  float e = min(ex, ez) + chip;
  float jw = mat > 2.5 && mat < 3.5 ? 0.012 : tile ? 0.018 : 0.035;        // 화면이 거칠어 줄눈을 조금 굵게
  joint = 1.0 - smoothstep(jw * 0.5, jw, e);
  float bev = 1.0 - smoothstep(jw, jw + (tile ? 0.03 : 0.1), e);
  vec2 g = ex < ez ? vec2(fx < 0.5 ? 1.0 : -1.0, 0.0) : vec2(0.0, fy < 0.5 ? 1.0 : -1.0);
  n = normalize(n + vec3(g.x, 0.0, g.y) * bev * 0.6);
  float id = h2(vec2(c + sp * 13.0, r));
  vec3 col;
  if (mat > 1.5 && mat < 2.5) {           // 윤나는 검은 대리석 + 흰 결 (노이즈 대신 겹친 사인)
    float v = abs(sin(p.x * 1.7 + p.y * 0.6 + sin(p.x * 0.8 + p.y * 1.3 + id * 9.0) * 2.2 + id * 6.0));
    col = vec3(0.2, 0.18, 0.22) * (0.85 + id * 0.35);
    col = mix(col, vec3(0.32, 0.3, 0.35), (1.0 - smoothstep(0.0, 0.08, v)) * 0.55);
  } else if (mat > 2.5 && mat < 3.5) {    // 검게 옻칠한 무대 판 + 리벳
    col = vec3(0.11, 0.1, 0.12) * (0.9 + id * 0.2);                      // (고품질보다 조금 밝게 — 정반사·반사가 없는 만큼)
    col += step(ex, 0.08) * step(ez, 0.08) * 0.12;
  } else {                                // 어두운 유리 판 (돌 판 재질은 위 clubSlab)
    col = vec3(0.045, 0.045, 0.065);
  }
  col *= 1.0 - bev * 0.4;
  col = mix(col, vec3(0.012, 0.01, 0.014), joint);
  float base = mat > 2.5 && mat < 3.5 ? 0.85 : mat > 1.5 && mat < 2.5 ? 0.55 : mat > 3.5 && mat < 4.5 ? 0.7 : mat > 4.5 && mat < 5.5 ? 0.0 : 0.12;
  wet = clamp(base + wetBias, 0.0, 1.0);
  if (base < 0.5) col *= 1.0 - wet * 0.3;
  return col;
}
// [carpet] 나이트클럽 붉은 벨벳 카페트 (바닥 재질 7, 고품질·가벼운 화면 공통): 정점색(바탕·띠·놋쇠 + 닳음·묵은 피)에 곱하는 무늬
//  uCarpet: x 묵은 핏자국 세기 · y 무늬 대비 (config.js NIGHTCLUB.carpet.oldBlood·pattern)
//  kind(정점색2.g): 1 바탕 = 다마스크(마름모 격자 + 네잎 메달리온, 무늬 쪽 털이 조금 밝음) · 0.5 가장자리 띠 = 잔 마름모 · 0 놋쇠 = 결만. 털 결은 잔 해시
vec3 clubCarpet(vec2 p, float kind) {
  float pile = 0.93 + 0.14 * h2(floor(p * 40.0));
  if (kind < 0.25) return vec3(0.9 + 0.2 * h2(floor(p * vec2(9.0, 60.0))));
  float ob = smoothstep(0.66, 0.8, vn2(p * 1.15 + 17.0)) * uCarpet.x;     // 묵은 핏자국 (검붉게 스민 얼룩, 픽셀마다 부드럽게)
  vec3 old = mix(vec3(1.0), vec3(0.42, 0.3, 0.3), ob);
  if (kind < 0.75) {
    vec2 f = abs(fract(p / 0.13) - 0.5);
    return old * pile * ((f.x + f.y) < 0.28 ? 1.0 + uCarpet.y : 1.0 - uCarpet.y);
  }
  vec2 f = fract(p / vec2(0.66, 0.6)) - 0.5;
  float lat = abs(abs(f.x) + abs(f.y) - 0.5);                              // 마름모 격자 줄
  float r = length(f * vec2(1.0, 1.1)), a = atan(f.y, f.x);
  float pet = 0.17 + 0.07 * cos(a * 4.0);                                  // 네잎 메달리온
  float k = uCarpet.y, m = 1.0;
  m *= mix(1.0 - k * 1.6, 1.0, smoothstep(0.012, 0.03, lat));
  m *= r < pet ? (r < 0.045 ? 1.0 - k * 1.2 : 1.0 + k) : mix(1.0 - k, 1.0, smoothstep(0.0, 0.02, abs(r - pet)));
  vec2 g = fract(p / vec2(0.66, 0.6)) - vec2(0.0, 0.5);                    // 격자 꼭짓점의 작은 꽃잎
  m *= length(vec2(g.x > 0.5 ? g.x - 1.0 : g.x, g.y) * vec2(1.0, 1.1)) < 0.06 ? 1.0 + k * .8 : 1.0;
  return old * pile * m;
}
#ifdef PC_ART
${surface}
#endif
void main() {
  if (uBeam.x > 0.5) {
    // [clublight] 빛 도형 (더하기 혼합): 정점색 xy = 판 안 좌표 (빛줄기·레이저·연기: x 옆 -1~1, y 시작에서 끝까지 0~1 / 빛망울: 가운데 기준 -1~1)
    vec3 c = uTint.rgb; float a = uAlpha, m = uBeam.x;
    if (m < 1.5) {                        // 빛줄기: 가운데가 진하고 옆으로 부드럽게, 렌즈 쪽이 가장 밝고 끝으로 옅게, 안개 결, 바닥 닿는 곳은 녹아 사라짐
      float u = vColor.x, t = vColor.y;
      float bw = max(uBeamW.x, 1.0);
      float lat = exp(-u * u * 2.4 * bw) * 0.7 + exp(-u * u * 12.0 * bw) * 0.45 + uBeamW.y * (1.0 - u * u);   // [ncread] 안개에 흩어진 넓은 번짐
      float lg = mix(1.0, uBeam.z, t) + exp(-t * 22.0) * 1.6;
      float fl = smoothstep(0.0, 0.9, vWorld.y - uBeam.y);
      float hz = uClub.x > 1.5 ? 0.45 + 1.1 * vn2(vWorld.xy * vec2(0.8, 0.45) + vWorld.z * 0.7 + uClub.w * vec2(0.17, 0.05)) : 0.45 + 1.1 * vn3(vWorld * vec3(0.8, 0.45, 0.8) + uClub.w * vec3(0.17, 0.05, 0.11));   // [clublight-lite] 2D 노이즈로 (절반 값)
      a *= lat * lg * fl * mix(1.0, hz, uBeam.w);
      c = mix(c, vec3(1.0), exp(-t * 14.0) * 0.5 * exp(-u * u * 6.0));
    } else if (m < 3.5) {                 // 레이저: 아주 가는 흰 심 + 색 번짐, 안개 결
      float u = vColor.x;
      float core = exp(-u * u * (uBeam.z > 0.0 ? uBeam.z : 90.0)), glow = exp(-u * u * 5.0);   // [clublight-lite] uBeam.z = 흰 심 날카로움 (0이면 90 — 가벼운 화면은 화소가 커서 덜 날카롭게)
      float hz = uClub.x > 1.5 ? 1.0 : 0.35 + 1.2 * vn3(vWorld * 1.3 + uClub.w * vec3(0.3, 0.1, 0.2));
      a *= (core * 1.4 + glow * 0.32 * hz) * smoothstep(0.0, 0.25, vWorld.y - uBeam.y);
      c = mix(c, vec3(1.0), core * 0.55);
    } else if (m < 4.5) {                 // 빛망울: 뜨거운 가운데 + 넓은 번짐
      float r2 = dot(vColor.xy, vColor.xy);
      a *= max(0.0, exp(-r2 * 5.0) * 0.75 + exp(-r2 * 40.0) * 0.9 - 0.007);
      c = mix(c, vec3(1.0), exp(-r2 * 30.0) * uBeam.z);
    } else if (m > 6.5) {                 // [clublight-lite] 바닥 빛 웅덩이 (바닥에 눕힌 판, xy -1~1): 넓고 부드럽게, 가운데만 조금 뜨겁게, 가장자리는 0으로
      float r2 = dot(vColor.xy, vColor.xy);
      a *= (exp(-r2 * 2.6) * 0.8 + exp(-r2 * 14.0) * 0.35) * (1.0 - smoothstep(0.6, 1.0, r2));
    } else if (m > 5.5) {                 // [clublight-lite] 젖은 바닥에 비친 빛 줄무늬 (바닥에 눕힌 판): x 옆 -1~1, y 0~1 (uBeam.y = 거울 점 위치 t)
      float u = vColor.x, t = vColor.y, d = t - uBeam.y;
      a *= exp(-u * u * 3.5) * exp(-abs(d) * (d < 0.0 ? 9.0 : 3.2)) * (0.55 + 0.6 * h2(vec2(floor(vWorld.z * 7.0), floor(vWorld.x * 2.0))));
    } else {                              // 연기 기둥: 옆으로 부드럽게, 위로 갈수록 옅게, 결이 위로 흐름, 아래는 불빛을 받아 밝음
      float u = vColor.x, t = vColor.y;
      float hz = uClub.x > 1.5 ? vn2(vec2(vWorld.x * 0.7 + vWorld.z * 0.3, vWorld.y * 0.5 - uClub.w * 0.35)) : vn3(vec3(vWorld.x * 0.7, vWorld.y * 0.5 - uClub.w * 0.35, vWorld.z * 0.3));   // [clublight-lite]
      a *= exp(-u * u * 2.5) * smoothstep(0.0, 0.15, t) * (1.0 - t) * (0.35 + 0.9 * hz);
      c *= mix(1.0 + uBeam.z, 1.0, smoothstep(0.0, 0.35, t));
    }
    outColor = vec4(c, max(a, 0.0));
    return;
  }
  vec3 n = normalize(vNormal);
  vec3 col = vColor;
#ifdef PC_ART
  if (vStrip < -0.5) col = texture(uCityAtlas,vColor2.xy).rgb;
#endif
  float edgeW = 0.0;                                 // [voxshade] 이 픽셀이 드러난 모서리에 얼마나 가까운지 (0~1)
#ifdef BEVEL
  if (uBevel.x > 0.0 && vEdge.z > 0.5) {
    // [voxshade] 복셀 모서리 깎임(베벨): 드러난 모서리 근처에서 법선을 바깥으로 기울여 해·하늘빛이 모서리를 따라 반짝이거나 그늘짐
    //  폭은 복셀 비율이지만 최소 약 1픽셀(fwidth) · 화면에서 너무 작은 복셀(캐릭터 원경 등)은 서서히 끔 → 계단·반짝임 없음
    vec2 fw = fwidth(vEdge.xy);
    float px = 1.0 / max(max(fw.x, fw.y), 1e-4);         // 복셀 한 변이 화면에서 몇 픽셀인지
    float fade = smoothstep(uBevel.w, uBevel.w * 2.2, px);
    if (fade > 0.0) {
      int fl = int(vEdge.z + 0.5);
      vec2 bw = max(vec2(uBevel.y), fw * 1.25);
      vec2 a = 1.0 - smoothstep(vec2(0.0), bw, vEdge.xy), b = 1.0 - smoothstep(vec2(0.0), bw, 1.0 - vEdge.xy);
      float u0 = (fl & 1) != 0 ? a.x : 0.0, u1 = (fl & 2) != 0 ? b.x : 0.0, v0 = (fl & 4) != 0 ? a.y : 0.0, v1 = (fl & 8) != 0 ? b.y : 0.0;
      n = normalize(n + (normalize(vEU) * (u1 - u0) + normalize(vEV) * (v1 - v0)) * uBevel.x * fade);
      edgeW = max(max(u0, u1), max(v0, v1)) * fade;
      col *= 1.0 + uBevel.z * edgeW;                     // 닳아서 밝아진 모서리
    }
  }
#endif
  gFog = uClub.x > 0.5 ? clubFog(vWorld) : vec4(0.0);   // [ncread]
  float cWet = 0.0, cJoint = 0.0;                    // [clublight] 나이트클럽 바닥 젖음·줄눈
  bool cFloor = uFloorMat > 0.5 && uClub.x > 0.5 && vColor2.r > 0.05 && n.y > 0.5;
  bool cCarpet = cFloor && vColor2.r > 0.65;         // [carpet] 붉은 벨벳 카페트 (재질 7): 무광 — 젖은 반사·정반사 없음 (놋쇠 줄만 살짝 윤기)
  if (cCarpet) {
    col = clubCarpet(vWorld.xz, vColor2.g) * vColor;
    gGloss = vColor2.g < 0.25 ? 0.3 : 0.0;
  } else if (cFloor) {
    if (uClub.x > 1.5) col = clubFloorLite(vWorld.xz, floor(vColor2.r * 10.0 + 0.5), vColor2.g, n, cWet, cJoint) * vColor2.b * vColor;   // [clublight-lite]
    else col = clubFloor(vWorld.xz, floor(vColor2.r * 10.0 + 0.5), vColor2.g, n, cWet, cJoint) * vColor2.b;
    gGloss = mix(0.25, 1.0, cWet) * (1.0 - cJoint);
  }
  float bloodAmt = 0.0; vec3 bloodCol = vec3(0.0);   // 이 픽셀의 핏자국 (그늘에서도 묻히지 않게 나중에 다시 끌어올림)
#ifdef MAT3
  vec3 bloodN = n;                                   // [ps5vis-r] 피 광택용 법선 (핏자국 두께로 기울임)
#endif
  if (uTex > 0.0 && !cFloor) {
    // 블록 표면에 픽셀 텍스처 느낌의 노이즈
    vec3 q = floor((vWorld - n * 0.01) * uTex);
    if (vStrip > 0.5 && abs(n.y) < 0.5) {
      float fy = fract(vWorld.y - 0.0001);
      float edge = 0.76 - floor(hash(vec3(q.x, 7.0, q.z)) * 3.0) / uTex;
      if (fy > edge) col = vColor2;
    }
    col *= 0.88 + 0.22 * hash(q);
  }
  if (uStainOn > 0.5) {
    // 표면 바로 안쪽 지점의 핏자국 양을 읽어 칠함 (픽셀 단위로 또렷하게)
    vec3 sp = (vWorld - n * 0.03 - uStainO) * uStainS;
    if (all(greaterThanEqual(sp, vec3(0.0))) && all(lessThan(sp, vec3(1.0)))) {
      float v = texture(uStain, sp).r;
      if (v > 0.06) {
        float h = hash(floor((vWorld - n * 0.03) * 20.0));
        // 아트 기준 팔레트: 막 튄 피 #E0182C · 기본 #C8102E → 많이 묻을수록 마른 피 #7A0A14 쪽으로
        vec3 fresh = vec3(0.70 + 0.14 * h, 0.025, 0.06), dried = vec3(0.38, 0.02, 0.04);
        float h3 = hash(floor((vWorld - n * 0.03) * 7.0));   // 큰 얼룩 단위로 진하기가 달라 고인 피처럼
        vec3 blood = mix(fresh, dried, clamp(v * 0.9 - 0.3 + h3 * 0.6, 0.0, 0.85)) * uBlood.x;   // 얼룩마다 짙은 마른 피가 섞여 깊이감 (페인트처럼 납작하지 않게)
#ifdef MAT3
        if (uBl3.x > 0.0) {   // [ps5vis-r] 액체 테: 얇은 가장자리는 어둡게 + 두께 차(이웃 칸)로 법선을 기울여 고인 피 가장자리가 빛을 받음
          blood *= 1.0 - uBl3.z * (1.0 - smoothstep(0.06, 0.4, v));
          vec3 t1 = abs(n.x) > 0.5 ? vec3(0, 0, 1) : vec3(1, 0, 0), t2 = abs(n.y) > 0.5 ? vec3(0, 0, 1) : vec3(0, 1, 0);
          vec3 w0 = vWorld - n * 0.03;
          float gx = texture(uStain, (w0 + t1 * 0.1 - uStainO) * uStainS).r - texture(uStain, (w0 - t1 * 0.1 - uStainO) * uStainS).r;
          float gz = texture(uStain, (w0 + t2 * 0.1 - uStainO) * uStainS).r - texture(uStain, (w0 - t2 * 0.1 - uStainO) * uStainS).r;
          bloodN = normalize(n - (t1 * gx + t2 * gz) * uBl3.y);
        }
#endif
        float a = min(0.97, 0.6 + v * 0.6);
        col = mix(col, blood, a);
        bloodAmt = a; bloodCol = blood;
      }
    }
  }
  if (uSplat.x > 0.0) {
    // 핏자국: 반 복셀 크기 칸마다 묻었는지 결정 → 양이 늘면 얼룩이 번지고, 줄면 듬성듬성 사라짐
    vec3 q = floor(vLocal * 22.2 + uSplat.yzw);
    float h = hash(q), h2 = hash(q + vec3(3.7, 1.3, 9.1));
    float big = hash(floor(vLocal * 7.4 + uSplat.zwy));   // 큰 덩어리 단위로 뭉치게
    if (h * 0.55 + big * 0.45 < uSplat.x) { vec3 b = vec3(0.62 + 0.25 * h2, 0.04, 0.08) * uBlood.x; col = mix(col, b, 0.92); bloodAmt = 0.92; bloodCol = b; }
  }
  if (bloodAmt > 0.0 && cFloor) gGloss = max(gGloss, 0.8 * bloodAmt);   // [clublight] 핏자국도 젖어 반짝임
#ifdef MAT3
  // [ps5vis-r] 잘린 단면 메시: 붉은 살 칸은 피처럼 (그늘에서도 가라앉지 않고 윤기) — 기름 색 로봇 단면은 그대로
  if (uM3.z > 0.5 && bloodAmt < 0.5 && col.r > 0.35 && col.g < col.r * 0.36 && col.b < col.r * 0.36 && col.b > col.g * 0.58) { bloodAmt = 0.9; bloodCol = col * uGore3; col = bloodCol; }
  // [ps5vis-r] 재질 고르기 (표면 색으로): 황금 = 금빛 색상·채도 높음 · 맨 쇠 = 회색 · 칠 = 밝은 칠 · 배경 쇠 = 어두운 회색 옆면 (녹·살갗·천·가죽·나무·콘크리트는 그대로 무광)
  if (uM3.x > 0.5 && bloodAmt < 0.5 && uTint.a > -0.5) {
    int mb = int(uM3.x + 0.5);
    float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b)), sat = (mx - mn) / max(mx, 1e-4), gk = 0.0, mk = 0.0;
    if ((mb & 1) != 0 && mx == col.r && mx > mn) {
      float hue = 60.0 * (col.g - col.b) / (mx - mn);
      gk = smoothstep(uMatG2.x - 5.0, uMatG2.x + 2.0, hue) * (1.0 - smoothstep(uMatG2.y - 2.0, uMatG2.y + 5.0, hue)) * smoothstep(uMatG2.z, uMatG2.z + 0.1, sat) * smoothstep(uMatG2.w, uMatG2.w + 0.08, mx);
      if (gk > 0.0) { gMet = uMatG.x * gk; gRgh = uMatG.y; gSpk = uMatG.z * gk; gEnv = uMatG.w * gk; gKeep = uMatK.x; }
    }
    bool bgUp = uRim <= 0.0 && n.y > 0.6;                                 // 배경의 위를 향한 넓은 면(바닥)은 칠·쇠 반사를 빼서 하늘빛으로 뿌옇게 뜨지 않게 (젖은 바닥은 따로)
    if ((mb & 2) != 0 && gk < 0.5 && !bgUp) {
      mk = (1.0 - smoothstep(uMatM2.x * 0.6, uMatM2.x, sat)) * smoothstep(uMatM2.y, uMatM2.y + 0.06, mx) * (1.0 - smoothstep(uMatM2.z - 0.06, uMatM2.z, mx));
      if (mk > 0.0) { gMet = uMatM.x * mk; gRgh = uMatM.y; gSpk = uMatM.z * mk; gEnv = uMatM.w * mk; gKeep = uMatK.y; }
    }
    if ((mb & 4) != 0 && gk < 0.5 && mk < 0.5 && !bgUp) {                  // 칠(코팅): 금속은 아니지만 매끈한 윗칠 — 하늘·해가 흰빛으로 얹힘 (밑색은 그대로)
      float pk = smoothstep(uMatPm, uMatPm + 0.06, mx);
      if (pk > 0.0) { gRgh = uMatP.y; gSpk = uMatP.z * pk; gEnv = uMatP.w * pk; gF0 = uMatP.x; }
    }
    if ((mb & 8) != 0 && gk < 0.5 && n.y < 0.6) {                          // 배경 쇠: 어두운 회색 옆면만 (밝은 콘크리트·위를 향한 길은 무광)
      float ek = (1.0 - smoothstep(uMatE2.x * 0.6, uMatE2.x, sat)) * smoothstep(uMatE2.y, uMatE2.y + 0.05, mx) * (1.0 - smoothstep(uMatE2.z - 0.05, uMatE2.z, mx));
      if (ek > 0.0) { gMet = uMatE.x * ek; gRgh = uMatE.y; gSpk = uMatE.z * ek; gEnv = uMatE.w * ek; gKeep = uMatE2.w; }
    }
    if (uM3.w < 0.5 && (mb & 16) == 0) { gMet *= uMatBg; gSpk *= uMatBg; gEnv *= uMatBg; }   // 배경·소품은 반사를 줄여 조용히 (캐릭터·무기·동전(비트 16)이 먼저 읽히게)
  }
  // [ps5vis-r] 젖은 바닥 (비 오는 장면, 위를 향한 배경 면만): 얼룩진 젖은 자리는 어둡고 하늘·불빛을 비춤
  if (uWet3.x > 0.0 && uM3.w < 0.5 && uRim <= 0.0 && n.y > 0.6 && uWater.y <= 0.0 && uTint.a > -0.5 && uAlpha >= 1.0 && bloodAmt < 0.5 && !cFloor) {
    float wk = uWet3.x * smoothstep(1.0 - uWet3.z - 0.12, 1.0 - uWet3.z + 0.12, vn2(vWorld.xz * uWet3.y + 7.0) * 0.7 + vn2(vWorld.xz * uWet3.y * 3.1) * 0.3) * smoothstep(0.6, 0.9, n.y);
    if (wk > 0.0) { col *= 1.0 - uWet3.w * wk; gRgh = uWet3b.z; gSpk = uWet3b.y * wk; gEnv = uWet3b.x * wk; gF0 = 0.2; gEnvT = mix(vec3(1.0), col / max(max(col.r, col.g), max(col.b, 0.05)), uWet3b.w); }
  }
  col = mix(col * uM3.y, col, bloodAmt);             // [ps5vis-r] 시체·파편: 한 톤 어둡게 (피는 그대로 선명 — '누가 살아 있나'가 읽히게)
#endif
  vec3 lit = shade(col, n, vWorld);
#ifdef PC_ART
  if (!cFloor && uWater.y <= 0.0 && uAlpha >= 1.0 && uTint.a >= 0.0 && bloodAmt < 0.5)
    lit = carvedSurface(lit, col, n, edgeW);
#endif
  if (cFloor && !cCarpet && uRSN > 0) {   // [clublight-lite] 반사 목록이 비면(가벼운 화면) 통째로 건너뜀 · [carpet] 카페트엔 비치지 않음
    // [clublight] 젖은 바닥에 비친 빛: 밝은 것(렌즈·네온·창·촛불)의 거울 위치에서 카메라 쪽으로 세로로 번진 줄무늬 (젖을수록 또렷, 결 노이즈로 끊김)
    vec3 refl = vec3(0.0);
    float hC = uCam.y - vWorld.y;
    for (int i = 0; i < 16; i++) {
      if (i >= uRSN) break;
      vec3 S = uRS[i].xyz; float hS = S.y - vWorld.y;
      if (hS < 0.05) continue;
      vec2 M = uCam.xz + (S.xz - uCam.xz) * (hC / (hC + hS));
      vec2 d = normalize(uCam.xz - M + vec2(0.0, 0.001)), rel = vWorld.xz - M;
      float al = dot(rel, d), la = max(abs(rel.x * d.y - rel.y * d.x) - uRS[i].w, 0.0);
      float wid = mix(0.3, 0.09, cWet) + 0.03 * abs(al);
      float ext = (al > 0.0 ? 0.9 : 1.7) * mix(1.5, 0.9, cWet) * (0.7 + hS * 0.2);
      refl += uRSC[i].rgb * exp(-la * la / (wid * wid)) * exp(-abs(al) / ext);
    }
    float brk = 0.45 + 0.75 * vn2(vWorld.xz * vec2(4.5, 0.9) + 3.0);
    float fres = 0.4 + 0.6 * pow(1.0 - max(dot(n, normalize(uCam - vWorld)), 0.0), 2.0);
    lit += refl * mix(0.1, 1.0, cWet) * brk * fres * (1.0 - cJoint) * (1.0 - bloodAmt * 0.5);
  }
  if (bloodAmt > 0.0) {
    // 어두운 바닥·그늘에서도 피가 가라앉지 않게 최소 밝기를 보장 + 위를 향한 면은 젖은 윤기 (안개는 그대로 적용)
    float fog = clamp((length(vWorld - uCam) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
    vec3 floorB = mix(bloodCol * uBlood.y, uFogColor, fog);
    lit = mix(lit, max(lit, floorB), bloodAmt);
    float r = 1.0 - max(dot(n, normalize(uCam - vWorld)), 0.0);
    lit += bloodAmt * uBlood.z * max(n.y, 0.0) * (0.35 + 0.65 * r * r) * vec3(1.0, 0.3, 0.3);
#ifdef MAT3
    if (uBl3.x > 0.0) {   // [ps5vis-r] 피 광택: 젖은 액체처럼 하늘·해·불빛을 비춤 — 반사 밝기만 쓰고 색은 빨강으로 묶음 (분홍·흰색으로 뜨지 않게)
      vec3 vv = normalize(uCam - vWorld), R = reflect(-vv, bloodN);
      float fr = 0.06 + 0.94 * pow(1.0 - max(dot(bloodN, vv), 0.0), 5.0);
      vec3 env = mix(uGround * 0.3, uSky * 1.4, smoothstep(0.05, 0.8, R.y));
      float D = pow(max(dot(bloodN, normalize(uLight + vv)), 0.0), 60.0) * 2.7 * (uLightMode > 0.5 ? sunShadow(vWorld, n) : 1.0);
      vec3 gl = env * fr + uSun * D;
      vec3 add = uBl3.x * dot(gl, vec3(0.2126, 0.7152, 0.0722)) * uBl3T * (1.0 - smoothstep(uMatK.z, uMatK.w, length(vWorld - uCam)));
      lit = mix(lit, min(lit + add, max(lit, vec3(1.0, 0.16, 0.14))), bloodAmt);   // 빨강이 1을 넘지 않게 (넘으면 하얗게 잘림)
    }
#endif
  }
  if (uWater.y > 0.0) {
    // 물웅덩이: 약한 물결(움직이는 법선) → 하늘빛 반사(비스듬할수록 강하게) + 해 반짝임 (그림자 속은 반짝이지 않음). 피가 섞이면 반사가 줄어듦
    vec2 p = vWorld.xz, t2 = vec2(uWTime * 1.6, uWTime * 1.2);
    vec2 rp = vec2(sin(p.x * 7.0 + t2.x) + sin((p.x + p.y) * 5.0 - t2.y), cos(p.y * 8.0 + t2.y) + sin((p.x - p.y) * 6.0 + t2.x)) * 0.04 * uWater.x;
    vec3 wn = normalize(vec3(rp.x, 1.0, rp.y)), vv = normalize(uCam - vWorld);
    float wamt = vColor2.g;                                                   // 1 = 물, 0 = 젖은 가장자리(반사 없음)
    float fres = 0.45 + 0.55 * pow(1.0 - max(dot(wn, vv), 0.0), 2.0);
    // 가짜 반사: 뒤쪽 건물(어두움) 사이로 하늘이 길게 비치는 줄무늬 (물결에 따라 일렁임)
    // 건물 윤곽처럼 화면 세로 방향의 부드러운 띠 (x로만 변함, 물결에 흔들림) + 앞쪽 가장자리일수록 하늘이 더 비침
    float rx = (vWorld.x + rp.x * 4.0) * 1.4, ri = floor(rx), rf = fract(rx);
    float band = mix(hash(vec3(ri, 3.0, 1.0)), hash(vec3(ri + 1.0, 3.0, 1.0)), smoothstep(0.0, 1.0, rf));
    float skyR = clamp(smoothstep(0.35, 0.8, band) + (vWorld.z - 2.0) * 0.08, 0.0, 1.0);
    vec3 refl = mix(uFogColor * 0.42, uFogColor * 1.55 + 0.1, skyR * 0.9 + 0.05);
    lit = mix(lit, refl, fres * uWater.y * wamt * (1.0 - bloodAmt * 0.6));
    float sp = pow(max(dot(wn, normalize(uLight + vv)), 0.0), 120.0) * (uLightMode > 0.5 ? sunShadow(vWorld, vec3(0.0, 1.0, 0.0)) : 1.0);
    lit += sp * uSun * 1.6 * wamt;
  }
  col = lit;
  if (uTint.a < -0.5) col = mix(vColor * uTint.rgb, col, bloodAmt);   // [nightclub] 빛나는 정점색(네온·유리창·병, tint.a = -1): 빛을 받지 않고 정점색 × 세기(tint.rgb), 핏자국은 그대로
  else col = mix(col, uTint.rgb, uTint.a);
  outColor = vec4(liteGrade(col), uAlpha);   // [clublight-lite]
}`;

const IVS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=5) in vec4 aInst;
layout(location=6) in vec3 aIColor;
uniform mat4 uVP;
out vec3 vColor; out vec3 vNormal; out vec3 vWorld;
void main() {
  vec3 w = aInst.xyz + aPos * aInst.w;
  vWorld = w; vNormal = aNormal; vColor = aIColor;
  gl_Position = uVP * vec4(w, 1.0);
}`;

const IFS = `#version 300 es
precision highp float;
in vec3 vColor; in vec3 vNormal; in vec3 vWorld;
uniform float uAlpha;
uniform float uFlat;
out vec4 outColor;
${SHARED}
${LIGHTING}
void main() {
  gFog = uClub.x > 0.5 ? clubFog(vWorld) : vec4(0.0);   // [ncread]
  vec3 col = uFlat > 0.5 ? vColor : shade(vColor, normalize(vNormal), vWorld);
#ifdef MAT3
  if (uBl3.w > 0.0 && uFlat < 0.5 && vColor.r > 0.2 && vColor.r > vColor.g * 4.0 && vColor.r > vColor.b * 4.0) {   // [ps5vis-r] 피 입자 윗면 윤기 (빨갛게 묶은 하늘 반사)
    vec3 nn = normalize(vNormal), vv = normalize(uCam - vWorld);
    col = min(col + dot(uSky, vec3(0.2126, 0.7152, 0.0722)) * 1.4 * (0.1 + 0.9 * pow(1.0 - max(dot(nn, vv), 0.0), 5.0)) * max(nn.y, 0.0) * uBl3.w * uBl3T, max(col, vec3(1.0, 0.16, 0.14)));
  }
#endif
  outColor = vec4(liteGrade(col), uAlpha);   // [clublight-lite]
}`;

// ---------------- 그림자 맵 (깊이만)
const SVS = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uLVP, uModel;
void main() { gl_Position = uLVP * uModel * vec4(aPos, 1.0); }`;
const SIVS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=5) in vec4 aInst;
uniform mat4 uLVP;
void main() { gl_Position = uLVP * vec4(aInst.xyz + aPos * aInst.w, 1.0); }`;
const SFS = `#version 300 es
precision mediump float;
void main() {}`;

// ---------------- 후처리 (화면 전체 삼각형)
const PVS = `#version 300 es
out vec2 vUV;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUV = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
// 밝은 부분 추출 (불·동전·광폭 눈빛만 번지게: 아주 밝은 곳만)
const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uPx; uniform float uThr;
out vec4 o;
vec3 b(vec2 uv) { vec3 c = texture(uTex, uv).rgb; float m = max(c.r, max(c.g, c.b)); return c * smoothstep(uThr, uThr + 0.18, m); }
void main() { o = vec4((b(vUV + uPx * vec2(-1, -1)) + b(vUV + uPx * vec2(1, -1)) + b(vUV + uPx * vec2(-1, 1)) + b(vUV + uPx * vec2(1, 1))) * 0.25, 1.0); }`;
const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir;
out vec4 o;
void main() {
  vec3 c = texture(uTex, vUV).rgb * 0.227;
  c += (texture(uTex, vUV + uDir * 1.385).rgb + texture(uTex, vUV - uDir * 1.385).rgb) * 0.316;
  c += (texture(uTex, vUV + uDir * 3.231).rgb + texture(uTex, vUV - uDir * 3.231).rgb) * 0.070;
  o = vec4(c, 1.0);
}`;
// [voxshade] 화면 공간 틈새 그늘(SSAO, 절반 해상도): 깊이만으로 오목한 곳(벽과 바닥이 만나는 곳, 캐릭터·물건이 바닥에 닿는 곳, 메시끼리 겹친 틈)을 찾아 어둡게
//  평면 위에서는 1/깊이가 화면에서 직선으로 변하므로, 마주 보는 두 점의 1/깊이 평균보다 가운데가 더 멀면 '오목' (경사진 바닥은 오목으로 잡히지 않음)
//  두 반경 × 네 방향 = 깊이 16번 읽기, 절반 해상도라 전체 해상도 4번 읽기 값. 너무 깊은 차(물체 뒤 먼 배경)는 무시 → 실루엣 둘레 후광 없음
const AO_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform highp sampler2D uDepth;
uniform vec2 uPx;          // 전체 해상도 한 픽셀(uv)
uniform vec2 uNF;          // 카메라 near·far
uniform vec4 uAO;          // x 세기, y 반경(픽셀), z 무시할 깊은 차(m), w 오목으로 볼 최소 차(m)
uniform int uAORings;      // 반경 고리 수 (2 = 가까운·먼 고리, 1 = 먼 고리만 — 휴대폰)
out vec4 o;
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
float iz(vec2 uv) { return 1.0 / lin(texture(uDepth, uv).r); }
void main() {
  float z0 = lin(texture(uDepth, vUV).r);
  if (z0 > uNF.y * 0.8) { o = vec4(1.0); return; }      // 하늘
  float occ = 0.0;
  for (int k = 0; k < 3; k++) {
    if (k >= uAORings) break;
    float r = k == 0 && uAORings > 1 ? uAO.y * 0.38 : uAO.y * (uAORings > 1 ? 1.0 : 0.7);
    // PC: 두 고리 사이를 22.5도 회전한 추가 표본으로 채운다.
    if (k == 2) r = uAO.y * 0.67;
    for (int i = 0; i < 4; i++) {
      vec2 d = (i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(0.0, 1.0) : i == 2 ? vec2(0.7071, 0.7071) : vec2(0.7071, -0.7071)) * r * uPx;
      if (k == 2) d = (mat2(0.92388, 0.38268, -0.38268, 0.92388) * (d / uPx)) * uPx;
      float gap = z0 - 2.0 / (iz(vUV + d) + iz(vUV - d));   // 가운데가 두 점이 이루는 평면보다 얼마나 뒤에 있는지(m)
      occ += smoothstep(uAO.w, uAO.w * 5.0, gap) * (1.0 - smoothstep(uAO.z * 0.5, uAO.z, gap));
    }
  }
  o = vec4(vec3(1.0 - uAO.x * occ / (4.0 * float(uAORings))), 1.0);
}`;
// [ps5vis-r] 살아 있는 캐릭터 자리: 스텐실 비트 2가 선 픽셀만 1 (윤곽선 위계용 — 합성 COMP_FS uCMask)
const MASK_FS = `#version 300 es
precision mediump float;
out vec4 o;
void main() { o = vec4(1.0); }`;
// [ps5vis-r] 원경 흐림 (사용자 "대신 원경의 물체는 블러처리를 해줘" · "마지막 스테이지의 원경 같은건 블러가 들어가는게 어울려")
//  1) 절반 해상도로 내려받기: 2×2 칸을 '먼 정도'(coc, 깊이로 정함)로 가중 평균 → 가까운 것(걷는 길·캐릭터)이 먼 배경 색에 섞이지 않음. 알파 = 먼 정도
//  2) 가로 → 세로 흐리기: 가운데 칸의 먼 정도만큼 반경, 표본마다 그 표본의 먼 정도를 곱해서 → 캐릭터 둘레에 후광이 번지지 않음
//  3) 합성(COMP_FS)에서 전체 해상도 깊이로 먼 정도를 다시 계산해 섞음 → 걷는 길 위 모든 것은 그대로 또렷
const DOFDOWN_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex; uniform highp sampler2D uDepth;
uniform vec2 uPx;          // 전체 해상도 한 픽셀(uv)
uniform vec2 uNF;          // 카메라 near·far
uniform vec3 uDof;         // x 흐림 시작 시선 깊이(m), y 가장 흐린 깊이(m), z 곡선 지수
out vec4 o;
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
float coc(vec2 uv) { return pow(smoothstep(uDof.x, uDof.y, lin(texture(uDepth, uv).r)), uDof.z); }
void main() {
  vec3 acc = vec3(0.0); float ws = 0.0, ks = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 uv = vUV + vec2(i == 0 || i == 2 ? -0.5 : 0.5, i < 2 ? -0.5 : 0.5) * uPx;
    float k = coc(uv), w = k + 0.002;
    acc += texture(uTex, uv).rgb * w; ws += w; ks += k;
  }
  o = vec4(acc / ws, ks * 0.25);
}`;
const DOFBLUR_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uDir;         // 흐리는 방향 × 절반 해상도 한 칸(uv)
uniform float uR;          // 가장 먼 곳의 반경 (절반 해상도 칸)
out vec4 o;
void main() {
  vec4 c0 = texture(uTex, vUV);
  float R = c0.a * uR;
  vec3 acc = c0.rgb; float ws = 1.0;
  if (R > 0.3) for (int i = 1; i <= 6; i++) {
    float t = float(i) / 6.0, g = exp(-t * t * 2.5);
    vec4 a = texture(uTex, vUV + uDir * R * t), b = texture(uTex, vUV - uDir * R * t);
    float wa = g * a.a, wb = g * b.a;                                   // 가까운(또렷해야 할) 표본은 빼서 실루엣이 번지지 않게
    acc += a.rgb * wa + b.rgb * wb; ws += wa + wb;
  }
  o = vec4(acc / ws, c0.a);
}`;
const COMP_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene, uBloom, uDepth, uAOTex;
uniform float uAOOn;       // [voxshade] 틈새 그늘(SSAO) 켜짐
uniform vec2 uPx;          // 화면 한 픽셀(uv)
uniform vec2 uNF;          // 카메라 near·far
uniform vec4 uOutline;     // x 세기, y 두께(px), z 상대 깊이 차, w 사라지는 거리(m)
uniform vec4 uGrade;       // x 대비, y 채도, z 비네트, w 빛 번짐 세기
uniform vec4 uVig;         // 주인공 중심 비네트: xy 중심(화면 uv), z 밝게 남는 반경, w 완전히 어두워지는 반경 (화면 높이 기준)
uniform vec3 uLift;        // 그늘 색 (아주 살짝 따뜻하게)
uniform float uKnee;       // [voxshade] 이 밝기부터 부드럽게 눌러 1에 다가가게 (1 = 끔)
uniform float uOn;
uniform vec4 uCRT;         // 레트로 브라운관: x 켜짐, y 주사선 세기, z 화면 휨, w 색 번짐
uniform vec3 uCRT2;        // x 주사선 수(화면 높이당), y RGB 격자 세기, z 깜빡임 세기
uniform vec4 uCRT3;        // [crt2] x 둥근 비네트 세기, y 가로 번짐(뿌옇게), z 밝은 곳 빛 번짐, w 색 번짐 바탕(가장자리에서 더 어긋나는 양, px — 가운데는 0)
uniform float uTime;
#ifdef MAT3
uniform sampler2D uCMask;  // [ps5vis-r] 살아 있는 캐릭터 자리 (스텐실에서 옮김, 1 = 캐릭터)
uniform vec4 uL3;          //   윤곽선 위계: x 캐릭터 둘레 세기(0 = 끔 → 예전 윤곽선), y 바깥 고리 굵기 배수, z 캐릭터 안쪽 경계 세기, w 안쪽 경계 상대 깊이 차
uniform vec4 uL3b;         //   x 배경 윤곽선 세기, y 먼 배경에 남기는 비율, z·w 옅어지는 시선 거리(m)
uniform vec3 uL3c;         //   캐릭터 윤곽선 색
uniform sampler2D uDofTex; // [ps5vis-r] 원경 흐림 (절반 해상도, 알파 = 먼 정도)
uniform vec4 uDof;         //   x 시작 시선 깊이(m), y 가장 흐린 깊이(m), z 곡선 지수, w 섞는 양(0 = 끔)
uniform vec2 uDofPx;       //   절반 해상도 한 칸(uv)
#endif
out vec4 o;
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
#ifdef PC_ART
${street}
#endif
void main() {
  vec2 uv = vUV, cc = vUV * 2.0 - 1.0;
  if (uCRT.x > 0.5) {
    // 브라운관 화면 휨: 가장자리로 갈수록 바깥으로 부풀어 둥근 화면처럼, 휜 바깥은 검게
    cc += cc * (cc.yx * cc.yx) * uCRT.z;
    uv = cc * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  }
  vec3 c = texture(uScene, uv).rgb;
  vec3 crtGlow = vec3(0.0);
  if (uCRT.x > 0.5 && (uCRT.w > 0.0 || uCRT3.y > 0.0)) {
    // 색 번짐: 빨강·파랑이 살짝 어긋남 (가장자리일수록 더) + [crt2] 가로로 살짝 번져 뿌연 브라운관 느낌
    vec2 off = (uv - 0.5) * uCRT.w * 0.012 + vec2(uPx.x * uCRT3.w * smoothstep(0.35, 1.0, length(cc)), 0.0);   // [crt2] 바탕 어긋남도 가장자리에만 (가운데는 깨끗하게)
    vec2 h = vec2(uPx.x * 1.5, 0.0);
    vec3 cl = texture(uScene, uv - h).rgb, cr = texture(uScene, uv + h).rgb;
    vec3 soft = mix(c, (c * 2.0 + cl + cr) * 0.25, uCRT3.y);
    float r = mix(texture(uScene, uv + off).r, (texture(uScene, uv + off - h).r + texture(uScene, uv + off + h).r) * 0.5, uCRT3.y * 0.5);
    float b = mix(texture(uScene, uv - off).b, (texture(uScene, uv - off - h).b + texture(uScene, uv - off + h).b) * 0.5, uCRT3.y * 0.5);
    c = vec3(r, soft.g, b);
    crtGlow = max((cl + cr) * 0.5 - 0.55, 0.0) * uCRT3.z;      // 밝은 곳이 옆으로 살짝 번져 빛남
  }
  if (uOn > 0.5) {
    // 윤곽선: 이웃 픽셀이 훨씬 가까우면(물체 경계 바깥쪽) 어둡게 → 실루엣이 또렷하게
    float d0 = lin(texture(uDepth, uv).r), edge = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 off = (i == 0 ? vec2(1, 0) : i == 1 ? vec2(-1, 0) : i == 2 ? vec2(0, 1) : vec2(0, -1)) * uPx * uOutline.y;
      float dn = lin(texture(uDepth, uv + off).r);
      float gap = d0 - dn;
      if (gap > max(0.25, d0 * uOutline.z)) edge = max(edge, clamp(1.0 - dn / uOutline.w, 0.0, 1.0));
    }
#ifdef MAT3
#ifdef PC_ART
    c = streetLight(c, uv);
#endif
    float kd = 0.0;
    if (uDof.w > 0.0) {                                               // [ps5vis-r] 원경 흐림: 이 픽셀의 깊이로 먼 정도 → 흐린 그림과 섞음 (걷는 길 위는 0 = 그대로)
      kd = pow(smoothstep(uDof.x, uDof.y, d0), uDof.z) * uDof.w;
      if (kd > 0.002) {                                               // 절반 해상도 네 칸을 먼 정도로 가중 (가까운 칸 색이 먼 배경 가장자리에 번지지 않게)
        vec2 hp = uv / uDofPx - 0.5, f = fract(hp), b0 = (floor(hp) + 0.5) * uDofPx;
        vec4 s0 = texture(uDofTex, b0), s1 = texture(uDofTex, b0 + vec2(uDofPx.x, 0.0)), s2 = texture(uDofTex, b0 + vec2(0.0, uDofPx.y)), s3 = texture(uDofTex, b0 + uDofPx);
        float w0 = (1.0 - f.x) * (1.0 - f.y) * (s0.a + 0.01), w1 = f.x * (1.0 - f.y) * (s1.a + 0.01), w2 = (1.0 - f.x) * f.y * (s2.a + 0.01), w3 = f.x * f.y * (s3.a + 0.01);
        c = mix(c, (s0.rgb * w0 + s1.rgb * w1 + s2.rgb * w2 + s3.rgb * w3) / (w0 + w1 + w2 + w3), kd);
      }
    }
    if (uAOOn > 0.5) c *= texture(uAOTex, uv).r;                    // [voxshade] 틈새 그늘
    if (uL3.x > 0.0) {
      // [ps5vis-r] 윤곽선 위계: 살아 있는 캐릭터 둘레는 진하고 굵게(아주 어두운 흙빛), 캐릭터 안쪽 겹침(팔·다리 앞뒤)도 옅게, 배경 경계는 멀수록·흐릴수록 옅게 (시체·파편은 배경 취급 → 살아 있는 쪽이 먼저 읽힘)
      float m0 = texture(uCMask, uv).r, eb = 0.0, ec = 0.0;
      for (int i = 0; i < 8; i++) {
        vec2 dir = i == 0 ? vec2(1, 0) : i == 1 ? vec2(-1, 0) : i == 2 ? vec2(0, 1) : i == 3 ? vec2(0, -1) : i == 4 ? vec2(.7071, .7071) : i == 5 ? vec2(-.7071, .7071) : i == 6 ? vec2(.7071, -.7071) : vec2(-.7071, -.7071);
        float rr = i < 4 ? 1.0 : uL3.y;                                   // 대각선 넷은 바깥 고리 (캐릭터 둘레만 굵게)
        vec2 off = dir * uPx * uOutline.y * rr;
        float dn = lin(texture(uDepth, uv + off).r), mn = texture(uCMask, uv + off).r, gap = d0 - dn;
        if (mn > 0.5 && m0 < 0.5) { if (gap > max(0.25, d0 * uOutline.z)) ec = max(ec, i < 4 ? 1.0 : 0.75); }
        else if (i < 4 && mn > 0.5 && m0 > 0.5) { if (gap > max(0.05, d0 * uL3.w)) ec = max(ec, uL3.z / max(uL3.x, 1e-3)); }
        else if (i < 4 && gap > max(0.25, d0 * uOutline.z)) eb = max(eb, clamp(1.0 - dn / uOutline.w, 0.0, 1.0) * mix(1.0, uL3b.y, smoothstep(uL3b.z, uL3b.w, dn)));
      }
      c *= 1.0 - uL3b.x * eb * (1.0 - kd);
      c = mix(c, uL3c, uL3.x * ec);
    } else
    c *= 1.0 - uOutline.x * edge * (1.0 - kd);
#else
    if (uAOOn > 0.5) c *= texture(uAOTex, uv).r;                    // [voxshade] 틈새 그늘
    c *= 1.0 - uOutline.x * edge;
#endif
    c += texture(uBloom, uv).rgb * uGrade.w;
    if (uKnee < 1.0) { vec3 hi = uKnee + (1.0 - uKnee) * (1.0 - exp(-(c - uKnee) / (1.0 - uKnee))); c = mix(c, hi, step(uKnee, c)); }   // [voxshade] 밝은 곳 부드러운 어깨 (불·하늘·흰 옷이 딱 잘려 하얗게 뭉개지지 않게)
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(vec3(l), c, uGrade.y);                                    // 채도
    c = (c - 0.5) * uGrade.x + 0.5;                                   // 대비
    c += uLift * (1.0 - smoothstep(0.0, 0.45, l));                    // 그늘을 살짝 따뜻하게
    // 비네트: 주인공 중심에서 멀수록 어둡게 (시선이 주인공에게 모이게). 화면 높이 기준 거리
    vec2 dq = (uv - uVig.xy) * vec2(uPx.y / uPx.x, 1.0);
    c *= 1.0 - uGrade.z * smoothstep(uVig.z, uVig.w, length(dq));
  }
  if (uCRT.x > 0.5) {
    float sl = 0.5 + 0.5 * cos(uv.y * uCRT2.x * 6.2831853);              // 주사선 (가로줄)
    c *= mix(1.0, 0.5 + 0.5 * sl, uCRT.y) * (1.0 + uCRT.y * 0.3);         // 어두워진 만큼 밝기 보정
    float m = mod(floor(gl_FragCoord.x), 3.0);                            // RGB 형광 점 격자
    c *= mix(vec3(1.0), m < 1.0 ? vec3(1.12, 0.94, 0.94) : m < 2.0 ? vec3(0.94, 1.12, 0.94) : vec3(0.94, 0.94, 1.12), uCRT2.y);
    vec2 e = smoothstep(vec2(0.0), vec2(0.08), 1.0 - abs(cc));            // 둥근 모서리 쪽 어둡게
    c *= e.x * e.y;
    c += crtGlow;
    c *= 1.0 - uCRT3.x * smoothstep(0.35, 1.45, length(cc * vec2(1.0, 0.85)));   // [crt2] 둥근 비네트 (가장자리 어둡게)
    c *= 1.0 - uCRT2.z * (0.5 + 0.5 * sin(uTime * 55.0));                 // 미세한 깜빡임
  }
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;                         // 띠 무늬 방지
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function link(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const NO_TINT = new Float32Array([0, 0, 0, 0]);
const NO_SPLAT = new Float32Array([0, 0, 0, 0]);
const MIRROR_Y = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);   // 바닥(y=0) 기준 위아래 뒤집기
const REFL_TINT = new Float32Array([0.08, 0.09, 0.1, 0.18]);                               // 물에 비친 모습: 살짝 어둡고 차갑게
const REFL_ALPHA = 0.9;

// 4×4 행렬 (열 우선)
function mul(o, a, b) {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
    o[i * 4 + j] = s;
  }
  return o;
}
function lookAt(o, e, c, up) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  o.set([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  return o;
}
function ortho(o, l, r, b, t, n, f) {
  o.fill(0);
  o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
  o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
  return o;
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, stencil: true });   // [herovis] 가벼운 화면(후처리 없음)도 주인공 비쳐 보이기에 스텐실을 씀
    if (!gl) throw new Error('이 브라우저는 WebGL2를 지원하지 않습니다.');
    this.gl = gl;
    this.max3D = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) || 2048;   // [carpet] 3D 텍스처 한 변 최대 (핏자국 맵이 이보다 길면 창 모드 — fx.js Stains.init)
    this.canvas = canvas;
    // [nofreeze] 그래픽 메모리 부족 등으로 WebGL 화면을 잃으면 화면이 그대로 굳음 → 기록해 두고(pq_last_errors) 알림 (원인 구분용)
    canvas.addEventListener('webglcontextlost', ev => {
      ev.preventDefault(); this.lost = true;
      console.error('[nofreeze] WebGL 화면 잃음');
      try { const L = JSON.parse(localStorage.getItem('pq_last_errors') || '[]'); L.push({ t: new Date().toISOString(), msg: 'webglcontextlost' }); localStorage.setItem('pq_last_errors', JSON.stringify(L.slice(-5))); } catch {}
      window.dispatchEvent(new CustomEvent('pq-context-lost'));
    });
    this.cfg = { ...RENDER, ...(IS_MOBILE ? RENDER.mobile : {}) };
    // [voxshade] 셰이더 갈래: 그래픽카드가 있으면 모서리 깎임(BEVEL)이 든 판, 소프트웨어(가벼운 화면)는 예전 그대로의 판 (정점 출력 9개를 덜 보간 → 느려지지 않게)
    const bevelOK = !this._isSoftware(gl), def = src => bevelOK ? src.replace('#version 300 es', '#version 300 es\n#define BEVEL 1') : src;
    this.mesh = link(gl, def(VS), def(FS));
    this.inst = link(gl, IVS, IFS);
    this.smesh = link(gl, SVS, SFS);
    this.sinst = link(gl, SIVS, SFS);
    this.pBright = link(gl, PVS, BRIGHT_FS);
    this.pBlur = link(gl, PVS, BLUR_FS);
    this.pComp = link(gl, PVS, COMP_FS);
    this.pAO = link(gl, PVS, AO_FS);   // [voxshade]
    // [ps5vis-r] 그래픽 V2 '재질·가독성': 예전 셰이더(v1P)는 그대로 두고, 켜면 MAT3 셰이더(v2P)를 처음 한 번 만들어 프레임마다 골라 씀 (끄면 예전과 픽셀까지 같음)
    this.v1P = { mesh: this.mesh, inst: this.inst, comp: this.pComp };
    this._def = def; this.v2P = null; this.v2Fail = false;
    try { this._v2 = localStorage.getItem('pq_gfx2') === '1'; } catch { this._v2 = false; }
    this.mat = 0; this.dead = false; this.live = false; this.hv = 0; this.xray = null; this.xrayW = null; this.seeThru = 0;   // [herovis] hv: 다음에 그리는 것이 주인공(비쳐 보이기 대상) · xray: [r, g, b, 알파] 이번 장면의 비쳐 보이기 색 (null = 끔)   // [ps5vis-r] 다음에 그리는 것의 재질 비트(1 황금 · 2 맨 쇠 · 4 칠 광택 · 8 배경 쇠 · 16 앞에 읽혀야 할 것 = 무기·동전 — 배경 배율 bg 안 받음) · 시체·파편 · 살아 있는 캐릭터 (그래픽 V2에서만 쓰임)
    this.emptyVao = gl.createVertexArray();
    this.lightMode = 1;    // 1 = 새 조명(환경광·불빛·윤곽 빛·그림자), 0 = 예전 조명
    this.hq ??= 1;
    try { this.crt = localStorage.getItem('pq_crt') === '1' ? 1 : 0; } catch { this.crt = 0; }   // 레트로 브라운관 효과 (무기방 9번, 브라우저에 저장)          // 1 = 고품질 파이프라인(그림자·후처리), 0 = 끔 (무기방 비교용)
    this.rim = 0;          // 다음에 그리는 메시의 윤곽 빛 세기 (캐릭터를 그릴 때만 켬)
    this.plBuf = new Float32Array(32); this.plcBuf = new Float32Array(32);
    this.blend = null; this.beam = null;   // [clublight] 다음에 그리는 것의 혼합('add' = 더하기) · 빛 도형 모드 [모드, 바닥 높이, 끝 밝기, 안개 결]
    this.spBuf = [new Float32Array(32), new Float32Array(32), new Float32Array(32)]; this.rsBuf = [new Float32Array(64), new Float32Array(64)];
    this.pixelScale = 1;   // 기본값 (config.js CAMERA.pixelScale로 덮어씀)
    this.instCap = 20000;
    this.cmds = []; this.arena = new Float32Array(1 << 16); this.arenaN = 0; this.recording = false;
    this.lvp = new Float32Array(16); this.lview = new Float32Array(16); this.lproj = new Float32Array(16);
    this.samples = Math.min(this.cfg.msaa | 0, gl.getParameter(gl.MAX_SAMPLES) | 0);
    // 그래픽카드 없이 CPU로 그리는 환경(소프트웨어 렌더러)은 고품질이 너무 느림 → 가벼운 설정으로
    // (자동 테스트 환경 포함. 스크린샷 확인용으로는 window.__forceHQ = true 로 강제)
    let gpu = '';
    try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch {}
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(gpu) && !(typeof window !== 'undefined' && window.__forceHQ);
    if (this.software) this.hq = 0;
    this.mobile = IS_MOBILE || !!(typeof window !== 'undefined' && window.__forceMobile);   // [mobperf] 휴대폰·태블릿 (나이트클럽이 가벼운 설정을 씀, 시험: window.__forceMobile)
    // PC 전용 실행 주소에서만 고해상도 조명 적용. 기존 그래픽 설정은 저장하지 않는다.
    this.pcGraphics = !this.mobile && !this.software &&
      new URLSearchParams(window.location.search).get('graphics') === 'pc';
    if (this.pcGraphics) {
      this.inverseVP = new Float32Array(16);
      this._v2 = true;
      this.cfg.shadowSize = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
      this.cfg.ssao = { ...this.cfg.ssao, rings: 3 };
    }
    this._buildCube();
    this._initShadow();
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.vertexAttrib4f(7, 0, 0, 0, 0);   // [voxshade] 모서리 정보 없는 메시
  }

  // ---------------------------------------------------------------- [ps5vis-r] 그래픽 V2 스위치 (저장 pq_gfx2, F9 키 · 무기방 · 일시정지 메뉴)
  get v2() { return this._v2; }
  set v2(on) { this._v2 = !!on; try { localStorage.setItem('pq_gfx2', on ? '1' : '0'); } catch {} }
  // 실제로 V2로 그리는지: 가벼운 화면(소프트웨어)·고품질 끔·예전 조명이면 예전 그대로
  get v2Active() { return !!(this._v2 && !this.software && this.hq && this.lightMode && !this.v2Fail); }
  _meshProgs() { return this.v2P ? [this.v1P.mesh, this.v2P.mesh] : [this.v1P.mesh]; }
  installCityAtlas(image) {
    const gl=this.gl;
    this.cityAtlas=gl.createTexture();
    gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D,this.cityAtlas);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
  }
  _v2Progs() {
    if (this.v2P || this.v2Fail) return this.v2P;
    const gl = this.gl;
    const flags = this.pcGraphics ? '#define MAT3 1\n#define PC_ART 1' : '#define MAT3 1';
    const m3 = src => src.replace('#version 300 es', '#version 300 es\n' + flags);
    try {
      const P = { mesh: link(gl, m3(this._def(VS)), m3(this._def(FS))), inst: link(gl, m3(IVS), m3(IFS)), comp: link(gl, PVS, m3(COMP_FS)),
        mask: link(gl, PVS, MASK_FS), dofDown: link(gl, PVS, DOFDOWN_FS), dofBlur: link(gl, PVS, DOFBLUR_FS) };
      for (const pr of [P.mesh, P.inst]) { gl.useProgram(pr.p); gl.uniform1i(pr.u.uShadowMap, 2); }
      gl.useProgram(P.mesh.p); gl.uniform1i(P.mesh.u.uStain, 1);
      if(this.pcGraphics) gl.uniform1i(P.mesh.u.uCityAtlas,8);
      if (this.stainU) { gl.uniform3fv(P.mesh.u.uStainO, this.stainU[0]); gl.uniform3fv(P.mesh.u.uStainS, this.stainU[1]); }
      this.current = null;
      this.v2P = P;
    } catch (e) { console.error('[ps5vis-r] 그래픽 V2 셰이더를 만들지 못해 예전 그래픽으로', e); this.v2Fail = true; }
    return this.v2P;
  }
  // [ps5vis-r] 지금 장면의 V2 설정: RENDER.v2 기본값 + 장면별(env.look — 바이옴 이름·'cavern'·'nightclub'·'hideout' 등) 덮어쓰기 (묶음마다 한 단계 깊게 합침)
  //  비교용(테스트) this.v2Off = { mat: 1, dof: 1, … }이면 그 묶음만 끔
  _look(env) {
    const V = this.cfg.v2, o = (env.look && V.looks[env.look]) || {}, out = {}, off = this.v2Off || {};
    for (const g of V.groups) out[g] = { ...V[g], ...(o[g] ?? {}), on: !off[g] && (o[g]?.on ?? V[g].on ?? 1) > 0 };
    return out;
  }
  // [ps5vis-r] 원경 흐림 범위: 카메라에서 바라보는 점(걷는 길 가운데, env.focus)까지 거리 + 장면별 start·full (m) → [시작, 가장 흐림, 지수, 섞는 양, 반경 px] 또는 null
  //  바라보는 점 기준이라 보스전 줌 아웃([tgdzoom])에서도 걷는 길 뒤 끝보다 늘 뒤에서 시작
  _dof(env) {
    const D = this.look.dof;
    if (!D.on || !(D.k > 0) || !(D.px > 0)) return null;
    const f = env.focus ?? [this.cam[0], 0, -2], fd = Math.hypot(f[0] - this.cam[0], f[1] - this.cam[1], f[2] - this.cam[2]);
    return [fd + D.start, fd + D.full, D.pow, D.k, D.px];
  }
  // [ps5vis-r] 재질·가독성 프레임 uniform (메시·입자 셰이더) — 꺼진 묶음은 0
  _p3Uniforms(u, env) {
    const gl = this.gl, L = this.look, M = L.mat, G = M.gold, T = M.metal, P = M.paint, E = M.envMetal, on = M.on, W = L.wet, B = L.blood3, R = L.rim3, S = L.shadow3;
    if (u.uMatG) {
      gl.uniform4f(u.uMatG, G.metal, G.rough, on ? G.spec : 0, on ? G.env : 0); gl.uniform4f(u.uMatG2, G.hue[0], G.hue[1], G.sat, G.val);
      gl.uniform4f(u.uMatM, T.metal, T.rough, on ? T.spec : 0, on ? T.env : 0); gl.uniform4f(u.uMatM2, T.sat, T.val[0], T.val[1], 0);
      gl.uniform4f(u.uMatK, G.keep, T.keep, M.fade[0], M.fade[1]);
      gl.uniform4f(u.uMatP, P.f0, P.rough, on ? P.spec : 0, on ? P.env : 0); gl.uniform1f(u.uMatPm, P.min); gl.uniform1f(u.uMatBg, M.bg ?? 1);
      gl.uniform4f(u.uMatE, E.metal, E.rough, on ? E.spec : 0, on ? E.env : 0); gl.uniform4f(u.uMatE2, E.sat, E.val[0], E.val[1], E.keep);
    }
    if (u.uWet3) { gl.uniform4f(u.uWet3, W.on ? W.k * (env.wet ?? 0) : 0, W.patch, W.cover, W.dark); gl.uniform4f(u.uWet3b, W.refl, W.spec, W.rough, W.warm); }
    gl.uniform4f(u.uBl3, B.on ? B.gloss : 0, B.bump, B.rim, B.on ? B.drop : 0); gl.uniform3fv(u.uBl3T, B.tint);
    if (u.uRim3) {
      gl.uniform4f(u.uRim3, R.on ? 1 : 0, R.pow, R.alb, R.hue);
      const sk = env.light?.sky ?? [.45, .45, .48], sn = env.light?.sun ?? [.6, .55, .5];   // 윤곽 빛 색: 장면의 하늘빛(역광) · 해 색 — 장면마다 바뀜
      gl.uniform3f(u.uRimSky, sk[0] * R.sky, sk[1] * R.sky, sk[2] * R.sky); gl.uniform3f(u.uRimSun, sn[0] * R.sun, sn[1] * R.sun, sn[2] * R.sun);
    }
    if (u.uSh3) {   // 바닥 그림자: 발밑 그림자 자리 (game.js가 env.blobs로 줌 — 살아 있는 캐릭터, 가까운 순)
      const bl = S.on ? (env.blobs ?? []) : [], n = Math.min(12, bl.length), buf = this.blobBuf ??= new Float32Array(48), kb = this.blobKBuf ??= new Float32Array(12);
      for (let i = 0; i < n; i++) { const b = bl[i], h = Math.max(0, b[4] ?? 0); buf.set([b[0], b[1], b[2], b[3] * S.r * (1 + h * S.grow)], i * 4); kb[i] = 1 / (1 + h * S.lift); }   // b = [x, 바닥 y, z, 몸 크기, 공중 높이]
      gl.uniform4f(u.uSh3, S.on ? S.blob : 0, 0, S.on ? S.amb : 1, n);
      if (n) { gl.uniform4fv(u['uBlob[0]'], buf); gl.uniform1fv(u['uBlobK[0]'], kb); }
    }
    if (u.uGore3) gl.uniform1f(u.uGore3, L.gore3.k);
  }

  _isSoftware(gl) {   // [voxshade] (아래 this.software와 같은 판정 — 셰이더 갈래를 먼저 고르려고)
    let gpu = '';
    try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch {}
    return /swiftshader|llvmpipe|software|basic render/i.test(gpu) && !(typeof window !== 'undefined' && window.__forceHQ);
  }

  _buildCube() {
    const gl = this.gl;
    const pos = [], nrm = [], idx = [];
    let n = 0;
    for (const f of FACES) {
      for (const c of f.c) { pos.push(c[0] - .5, c[1] - .5, c[2] - .5); nrm.push(...f.n); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    this._attr(0, new Float32Array(pos), 3);
    this._attr(1, new Float32Array(nrm), 3);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    this.instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.instCap * 7 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 28, 0);
    gl.vertexAttribDivisor(5, 1);
    gl.enableVertexAttribArray(6);
    gl.vertexAttribPointer(6, 3, gl.FLOAT, false, 28, 16);
    gl.vertexAttribDivisor(6, 1);
    gl.bindVertexArray(null);
    this.cubeVao = vao;
  }

  _attr(loc, data, size) {
    const gl = this.gl;
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return b;
  }

  // ---------------------------------------------------------------- 그림자 맵·화면 버퍼
  _initShadow() {
    const gl = this.gl, S = this.cfg.shadowSize;
    const t = this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    this.shadowOK = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // 그림자 맵은 텍스처 2번 칸에 계속 묶어 둠
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE0);
    for (const pr of [this.mesh, this.inst]) { gl.useProgram(pr.p); gl.uniform1i(pr.u.uShadowMap, 2); }
  }

  _tex(w, h, ifmt, fmt, type, filter) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  _fb(color, depth) {
    const gl = this.gl, fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    return fb;
  }
  _freeTargets() {
    const gl = this.gl, T = this.tg;
    if (!T) return;
    for (const t of [T.color, T.depth, T.b1, T.b2, T.ao, T.cmask, T.d1, T.d2]) if (t) gl.deleteTexture(t);   // [voxshade] ao · [ps5vis-r] 캐릭터 자리·원경 흐림
    for (const f of [T.fb, T.fbB1, T.fbB2, T.msFB, T.fbAO, T.fbMask, T.fbD1, T.fbD2]) if (f) gl.deleteFramebuffer(f);
    for (const r of [T.msC, T.msD]) if (r) gl.deleteRenderbuffer(r);
    this.tg = null;
  }
  _targets(w, h, v2 = false) {
    if (this.tg && this.tg.w === w && this.tg.h === h && !!this.tg.v2 === v2) return this.tg;
    this._freeTargets();
    const gl = this.gl, T = { w, h, v2 };
    T.color = this._tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    T.depth = this._tex(w, h, gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL, gl.UNSIGNED_INT_24_8, gl.NEAREST);   // 깊이 + 스텐실(물웅덩이 반사 영역)
    T.fb = this._fb(T.color, T.depth);
    T.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (this.samples > 1) {   // 다중 표본(계단 현상 제거) → 끝나면 위 텍스처로 풀어 옮김
      T.msFB = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.msFB);
      T.msC = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.msC);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T.msC);
      T.msD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.msD);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH24_STENCIL8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, T.msD);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.deleteFramebuffer(T.msFB); T.msFB = null; }
    }
    const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);   // 빛 번짐은 1/4 해상도
    T.bw = bw; T.bh = bh;
    T.b1 = this._tex(bw, bh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fbB1 = this._fb(T.b1, null);
    T.b2 = this._tex(bw, bh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fbB2 = this._fb(T.b2, null);
    T.aw = Math.max(1, w >> 1); T.ah = Math.max(1, h >> 1);   // [voxshade] 틈새 그늘은 절반 해상도
    // 원경 흐림의 절반 해상도와 독립적으로 접촉부의 깊이를 표본화한다.
    T.aoWidth = this.pcGraphics ? w : T.aw;
    T.aoHeight = this.pcGraphics ? h : T.ah;
    T.ao = this._tex(T.aoWidth, T.aoHeight, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fbAO = this._fb(T.ao, null);
    if (v2) {   // [ps5vis-r] 살아 있는 캐릭터 자리(장면 깊이·스텐실을 같이 붙여 스텐실 시험으로 칠함) · 원경 흐림 절반 해상도 두 장
      T.cmask = this._tex(w, h, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.NEAREST); T.fbMask = this._fb(T.cmask, T.depth);
      T.d1 = this._tex(T.aw, T.ah, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fbD1 = this._fb(T.d1, null);
      T.d2 = this._tex(T.aw, T.ah, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fbD2 = this._fb(T.d2, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return (this.tg = T);
  }

  resize() {
    // 캔버스는 CSS로 16:9 고정된 #stage를 채움. 기기 픽셀 비율만큼 선명하게 (상한 RENDER.dprMax)
    const dpr = Math.min(window.devicePixelRatio || 1, this.cfg.dprMax);
    const w = Math.max(1, Math.floor((this.canvas.clientWidth || window.innerWidth) * dpr / this.pixelScale));
    const h = Math.max(1, Math.floor((this.canvas.clientHeight || window.innerHeight) * dpr / this.pixelScale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    return w / h;
  }

  createMesh(d) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bufs = [
      this._attr(0, d.positions, 3),
      this._attr(1, d.normals, 3),
      this._attr(2, d.colors, 3),
      this._attr(3, d.colors2, 3),
      this._attr(4, d.strip, 1),
    ];
    if (d.edge) {   // [voxshade] 복셀 면 안 좌표·드러난 모서리 비트 (바이트 4개) — 없는 메시는 고정값 0 (모서리 깎임 없음)
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.edge, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(7); gl.vertexAttribPointer(7, 4, gl.UNSIGNED_BYTE, false, 0, 0);
      bufs.push(b);
    }
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.indices, gl.STATIC_DRAW);
    bufs.push(ib);
    gl.bindVertexArray(null);
    return { vao, count: d.indices.length, bufs };
  }

  deleteMesh(m) {
    if (!m) return;
    const gl = this.gl;
    m.bufs.forEach(b => gl.deleteBuffer(b));
    gl.deleteVertexArray(m.vao);
    m.dead = true;
  }

  // ---------------------------------------------------------------- 프레임 시작: 명령 기록 시작
  // env: sky, fog, fogNear, fogFar, hfog, light, lights, near/far(카메라), focus(그림자 중심)
  begin(vp, cam, env) {
    if (this.recording) this.end();
    this.vp = vp; this.cam = cam; this.env = env;
    this.cmds.length = 0; this.arenaN = 0; this.recording = true;
  }

  // 물웅덩이 반사가 가능한지 (고품질 경로에서만: 스텐실 버퍼가 있는 화면 버퍼)
  get canReflect() { return !!(this.hq && this.lightMode && !this.software); }

  drawMesh(mesh, model = IDENTITY, tint = NO_TINT, tex = 0, alpha = 1, splat = NO_SPLAT, stained = false) {
    if (!this.recording) return;
    let mm = Float32Array.from(model);
    if (this.mirror) { const MY = this.mirrorY0 ? Float32Array.from(MIRROR_Y) : MIRROR_Y; if (this.mirrorY0) MY[13] = 2 * this.mirrorY0; mm = mul(new Float32Array(16), MY, mm); }   // 반사: 바닥(y=0, [cvpuddle] 대공동은 웅덩이 높이 mirrorY0)을 기준으로 위아래 뒤집음
    this.cmds.push({ k: 0, mesh, model: mm, tint: tint ? Float32Array.from(tint) : NO_TINT, tex, alpha, splat: splat ? Float32Array.from(splat) : NO_SPLAT, stained, rim: this.rim, mat: this.mat | 0, dead: !!this.dead, live: !!this.live, hv: this.hv | 0, act: this.act || null, ns: !!this.noShadowDraw, pass: this.pass || null, blend: this.blend, beam: this.beam ? Float32Array.from(this.beam) : null });   // [clublight] blend·beam
  }

  // data: [x,y,z,size,r,g,b] * count
  drawInstances(data, count, alpha = 1, flat = false) {
    if (!this.recording || count <= 0 || this.pass) return;   // 반사·마스크 중엔 입자는 그리지 않음
    count = Math.min(count, this.instCap);
    const n = count * 7;
    if (this.arenaN + n > this.arena.length) {
      const a = new Float32Array(Math.max(this.arena.length * 2, this.arenaN + n));
      a.set(this.arena.subarray(0, this.arenaN)); this.arena = a;   // 명령은 위치(off)만 기억하므로 그대로 유효
    }
    this.arena.set(data.subarray ? data.subarray(0, n) : data.slice(0, n), this.arenaN);
    this.cmds.push({ k: 1, off: this.arenaN, count, alpha, flat, blend: this.blend, see: this.seeThru || 0 });   // [wpsee] see: 가려진 부분도 이 알파로 비쳐 보임   // [clublight] blend
    this.arenaN += n;
  }

  // 해 시점 투영: 그림자 중심(focus) 주변 상자, 그림자 맵 한 칸 단위로 맞춰 떨림 방지
  _lightMatrix(focus) {
    const L = this.sunDir, R = this.cfg.shadowRange, D = 90;
    lookAt(this.lview, [focus[0] + L[0] * D, focus[1] + L[1] * D, focus[2] + L[2] * D], focus, [0, 1, 0]);
    ortho(this.lproj, -R, R, -R, R, 1, D * 2);
    mul(this.lvp, this.lproj, this.lview);
    const S = this.cfg.shadowSize, m = this.lvp;
    const ox = m[12] * S / 2, oy = m[13] * S / 2;
    m[12] += (Math.round(ox) - ox) * 2 / S; m[13] += (Math.round(oy) - oy) * 2 / S;
  }

  _frameUniforms(prog, shadowOn) {
    const gl = this.gl, env = this.env, u = prog.u;
    gl.useProgram(prog.p);
    gl.uniformMatrix4fv(u.uVP, false, this.vp);
    gl.uniform3fv(u.uLight, this.sunDir);
    gl.uniform3fv(u.uFogColor, env.fog);
    gl.uniform2f(u.uFog, env.fogNear, env.fogFar);
    gl.uniform3fv(u.uCam, this.cam);
    gl.uniform1f(u.uLightMode, this.lightMode);
    if (env.light) { gl.uniform3fv(u.uSky, env.light.sky); gl.uniform3fv(u.uGround, env.light.ground); gl.uniform3fv(u.uSun, env.light.sun); }
    if (u.uDistrict) gl.uniform1i(u.uDistrict, this.district);
    if (this.district === 1) {
      gl.uniform3f(u.uSky, .52, .59, .76);
      gl.uniform3f(u.uGround, .35, .25, .24);
      gl.uniform3f(u.uSun, 1.18, .76, .46);
    }
    const ls = this.lightMode ? (env.lights || []) : [], n = Math.min(8, ls.length);
    for (let i = 0; i < n; i++) { const l = ls[i]; this.plBuf.set([l.x, l.y, l.z, l.r], i * 4); this.plcBuf.set([l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k, 0], i * 4); }
    gl.uniform1i(u.uPLN, n);
    if (n) { gl.uniform4fv(u['uPL[0]'], this.plBuf); gl.uniform4fv(u['uPLC[0]'], this.plcBuf); }
    gl.uniform1f(u.uRim, 0);
    gl.uniform2fv(u.uHFog, this.lightMode && env.hfog ? env.hfog : [0, 1]);
    gl.uniform1f(u.uDeepY, env.deepY ?? 0);
    gl.uniformMatrix4fv(u.uLVP, false, this.lvp);
    if (u.uWTime) gl.uniform1f(u.uWTime, performance.now() / 1000);
    gl.uniform3f(u.uShadow, shadowOn ? 1 : 0, env.shadowK ?? this.cfg.shadowStrength, 1 / this.cfg.shadowSize);
    gl.uniform1f(u.uShadowK, this.cfg.shadowSoft ?? 1);   // [voxshade]
    if (u.uBevel) { const V = this.cfg.bevel, on = V && this.hq && this.lightMode && !this.software; gl.uniform4f(u.uBevel, on ? V.k : 0, V?.w ?? .1, V?.wear ?? 0, V?.minPx ?? 3); }   // [voxshade] 고품질에서만
    if (u.uBlood) { const B = this.cfg.blood, b = env.blood || {}; gl.uniform3f(u.uBlood, B.k * (b.k ?? 1), B.floor * (b.floor ?? 1), this.lightMode ? B.wet * (b.wet ?? 1) : 0); }
    // [clublight] 나이트클럽 조명 (고품질 경로에서만): 스포트라이트·젖은 바닥 반사 목록·윤곽 빛 색
    //  [clublight-lite] 가벼운 화면도 env.club.lite면 켬 (uClub.x = 2: 셰이더 안 색 보정, 목록은 nightclub_lights.js가 줄여서 줌)
    const cl = this.lightMode && env.club && ((this.hq && !this.software) || env.club.lite) ? env.club : null, cLite = !!(cl?.lite && !(this.hq && !this.software));
    gl.uniform4f(u.uClub, cl ? (cLite ? 2 : 1) : 0, cl?.k ?? 1, cl?.spec ?? 0, performance.now() / 1000);
    if (cLite && u.uLGrade) {   // [clublight-lite]
      const G = cl.grade, W = this.canvas.width, H = this.canvas.height, vc = env.vigCenter ?? [.5, .5];
      gl.uniform4f(u.uLGrade, G.contrast, G.saturation, G.vignette, G.k ?? 1);
      gl.uniform4f(u.uLVig, vc[0] * W, vc[1] * H, G.vigInner * H, G.vigOuter * H);
      gl.uniform3fv(u.uLLift, G.lift);
    }
    gl.uniform3fv(u.uRimC, cl?.rimC ?? [1, .94, .84]);
    if (u.uBeamW) gl.uniform2f(u.uBeamW, cl?.beamW?.[0] ?? 1, cl?.beamW?.[1] ?? 0);   // [ncread]
    if (u.uCarpet) gl.uniform2f(u.uCarpet, cl?.carpet?.[0] ?? 0, cl?.carpet?.[1] ?? 0);   // [carpet]
    if (u.uCF) {   // [ncread] 캐릭터 조명 색 · 배경 채움 빛 · 색 안개 (없으면 0 → 꺼짐)
      const A = cl?.act;
      gl.uniform3fv(u.uActAmb, A?.amb ?? [0, 0, 0]); gl.uniform3fv(u.uActKey, A?.key ?? [0, 0, 0]); gl.uniform3fv(u.uActRim, A?.rim ?? [0, 0, 0]);
      gl.uniform3fv(u.uCAmb, cl?.fill ?? [0, 0, 0]);
      const F = cl?.haze;
      gl.uniform4f(u.uCF, F ? F.density : 0, F?.ground ?? 0, F?.scatter ?? 0, F?.drift ?? 0);
      gl.uniform4f(u.uCF2, F?.near ?? 0, F?.groundH ?? 1, F?.max ?? 0, F?.onActor ?? 1);
      gl.uniform4f(u.uCF3, cl?.floorY ?? 0, (env.lights?.[0]?.hero && this.lightMode) ? 1 : 0, A?.cap ?? 9, F?.lights ?? 8);
    }
    if (u.uKeyC) {   // [keylight] 방 가운데 주 조명 (없으면 세기 0 → 꺼짐)
      const Q = cl?.key;
      if (Q) { gl.uniform4f(u.uKey, Q.x, Q.y, Q.z, Q.rx); gl.uniform4f(u.uKeyC, Q.c[0], Q.c[1], Q.c[2], Q.rz); gl.uniform4f(u.uKey2, Q.pz, Q.wrap, Q.actor, Q.hostile); }
      else { gl.uniform4f(u.uKeyC, 0, 0, 0, 1); gl.uniform4f(u.uKey2, 0, 0, 0, 1); }
    }
    const sp = cl?.spots ?? [], sn = Math.min(8, sp.length), [P, D, Cc] = this.spBuf;
    for (let i = 0; i < sn; i++) { const q = sp[i]; P.set([q.p[0], q.p[1], q.p[2], q.range], i * 4); D.set([q.d[0], q.d[1], q.d[2], q.cosO], i * 4); Cc.set([q.c[0], q.c[1], q.c[2], q.cosI], i * 4); }
    gl.uniform1i(u.uSpN, sn);
    if (sn) { gl.uniform4fv(u['uSpP[0]'], P); gl.uniform4fv(u['uSpD[0]'], D); gl.uniform4fv(u['uSpC[0]'], Cc); }
    if (u.uRSN) {
      const rs = cl?.refl ?? [], rn = Math.min(16, rs.length), [RP, RC] = this.rsBuf;
      for (let i = 0; i < rn; i++) { const q = rs[i]; RP.set([q.x, q.y, q.z, q.w ?? 0], i * 4); RC.set([q.c[0], q.c[1], q.c[2], 0], i * 4); }
      gl.uniform1i(u.uRSN, rn);
      if (rn) { gl.uniform4fv(u['uRS[0]'], RP); gl.uniform4fv(u['uRSC[0]'], RC); }
    }
  }

  // ---------------------------------------------------------------- 프레임 끝: 그림자 → 장면 → 후처리
  end() {
    if (!this.recording) return;
    this.recording = false;
    const gl = this.gl, env = this.env, cfg = this.cfg, W = this.canvas.width, H = this.canvas.height;
    this.district = this.pcGraphics ? ({city: 1, snow: 2, desert: 3, plains: 3}[env.look] || 0) : 0;
    const L = this.district === 1 ? [-0.85, 0.72, 0.38] : [-0.42, 0.85, 0.55];
    const ll = Math.hypot(...L);
    this.sunDir = [L[0] / ll, L[1] / ll, L[2] / ll];
    const hq = this.hq && this.lightMode;
    // [ps5vis-r] 그래픽 V2: 켜져 있고 고품질이면 MAT3 셰이더 세트로 (아니면 예전 세트 — 픽셀까지 같음)
    const v2 = this.v2Active && !!this._v2Progs(), PS = v2 ? this.v2P : this.v1P;
    if (this.mesh !== PS.mesh) { this.mesh = PS.mesh; this.inst = PS.inst; this.current = null; }
    this.look = v2 ? this._look(env) : null;
    const wantPost = hq || this.crt;                 // 브라운관 효과는 그림자·후처리를 꺼도 따로 동작
    const T = wantPost ? this._targets(W, H, v2) : null;
    const post = wantPost && T.ok;
    const shadowOn = hq && this.shadowOK && cfg.shadowSize > 0;
    const l3 = !!(v2 && post && this.look.line3.on);   // [ps5vis-r] 윤곽선 위계 (살아 있는 캐릭터를 스텐실에 표시)
    this.p3live = l3;

    // 1) 그림자 맵: 불투명한 메시·입체 파편만 (반투명 안개막·평면 표시는 제외)
    if (shadowOn) {
      const focus = env.focus ?? [this.cam[0], 0, -2];
      this._lightMatrix(focus);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
      gl.viewport(0, 0, cfg.shadowSize, cfg.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      const sm = this.smesh, si = this.sinst;
      gl.useProgram(sm.p); gl.uniformMatrix4fv(sm.u.uLVP, false, this.lvp);
      for (const c of this.cmds) {
        if (c.k !== 0 || c.alpha < 1 || c.mesh.dead || c.mesh.noShadow || c.ns || c.pass || c.blend || c.beam) continue;   // [clublight] 빛 도형은 그림자 없음
        gl.uniformMatrix4fv(sm.u.uModel, false, c.model);
        gl.bindVertexArray(c.mesh.vao);
        gl.drawElements(gl.TRIANGLES, c.mesh.count, gl.UNSIGNED_INT, 0);
      }
      gl.useProgram(si.p); gl.uniformMatrix4fv(si.u.uLVP, false, this.lvp);
      gl.bindVertexArray(this.cubeVao);
      for (const c of this.cmds) {
        if (c.k !== 1 || c.flat || c.alpha < 1 || c.blend) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.arena, c.off, c.count * 7);
        gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, c.count);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    // 2) 장면
    gl.bindFramebuffer(gl.FRAMEBUFFER, post ? (T.msFB || T.fb) : null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(env.sky[0], env.sky[1], env.sky[2], 1);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);   // [herovis] 가벼운 화면도 스텐실을 씀
    this._frameUniforms(this.mesh, shadowOn);
    this._frameUniforms(this.inst, shadowOn);
    if (v2) { gl.useProgram(this.mesh.p); this._p3Uniforms(this.mesh.u, env); gl.useProgram(this.inst.p); this._p3Uniforms(this.inst.u, env); }   // [ps5vis-r]
    this.current = null;
    for (const c of this.cmds) {
      if (c.k === 0) this._drawMesh(c); else this._drawInst(c);
    }
    // [herovis] B. 주인공이 다른 것에 가려진 부분만 금빛 실루엣으로 (깊이가 뒤인 곳 · 주인공이 보인 자리(스텐실 4)는 빼고 · 한 픽셀에 한 번)
    // [wpsee] 바닥 무기(hv 2)도 같은 방법으로 크림빛 실루엣 — 시체 더미에 묻혀도 보이게
    for (const [hvK, XR] of [[1, this.xray], [2, this.xrayW]]) {
      if (!XR) continue;
      const xt = Float32Array.of(XR[0], XR[1], XR[2], 1);
      const hc = this.cmds.filter(c => c.k === 0 && c.hv === hvK && c.alpha >= 1 && !c.pass && !c.blend && !c.beam).map(c => ({ ...c, tint: xt, alpha: XR[3], rim: 0, splat: NO_SPLAT, stained: false, mat: 0, dead: false, live: false, hv: 0, act: null, xr: true }));
      if (!hc.length) continue;
      gl.enable(gl.STENCIL_TEST); gl.stencilMask(4); gl.depthMask(false);
      // ① 장면이 다 그려진 뒤 실제로 보이는 자리(깊이가 같음)만 비트 4 — 색은 안 씀
      gl.stencilFunc(gl.ALWAYS, 4, 4); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); gl.colorMask(false, false, false, false); gl.depthFunc(gl.LEQUAL);
      for (const c of hc) this._drawMesh(c);
      gl.colorMask(true, true, true, true);
      // ② 깊이가 뒤인 자리(가려짐) 중 비트 4가 아닌 곳에 색 — 칠한 곳도 비트 4로 막아 한 번만
      gl.stencilFunc(gl.NOTEQUAL, 4, 4); gl.enable(gl.BLEND); gl.depthFunc(gl.GREATER);
      for (const c of hc) this._drawMesh(c);
      gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.stencilMask(0xff); gl.disable(gl.STENCIL_TEST);
    }
    // [wpsee] 가려진 고리(바닥 무기 고리)도 비쳐 보이게: 깊이가 뒤인 곳만 반투명으로 한 번 더
    for (const c of this.cmds) {
      if (c.k !== 1 || !c.see) continue;
      gl.depthFunc(gl.GREATER);
      this._drawInst({ ...c, alpha: c.alpha * c.see, blend: null });
      gl.depthFunc(gl.LESS);
    }

    // 3) 후처리
    if (post) {
      if (T.msFB) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.msFB);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fb);
        gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT | (l3 ? gl.STENCIL_BUFFER_BIT : 0), gl.NEAREST);   // [ps5vis-r] 윤곽선 위계: 캐릭터 스텐실도 옮김
      }
      if (l3) {   // [ps5vis-r] 스텐실 비트 2(살아 있는 캐릭터) → 캐릭터 자리 텍스처
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.fbMask); gl.viewport(0, 0, W, H);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 2, 2); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
        gl.useProgram(this.v2P.mask.p); gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(this.emptyVao);
      const full = (prog, fb, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.useProgram(prog.p); return prog.u; };
      // 빛 번짐: 밝은 곳 추출(1/4) → 가로·세로 흐리기 2번
      let u = full(this.pBright, T.fbB1, T.bw, T.bh);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.color);
      const PO = env.post ?? {};   // [clublight] 스테이지별 후처리 덮어쓰기 (나이트클럽: 빛 번짐 문턱·세기, 색 보정)
      gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uPx, 1 / W, 1 / H); gl.uniform1f(u.uThr, PO.bloomThreshold ?? cfg.bloomThreshold);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (let i = 0; i < 2; i++) {
        u = full(this.pBlur, T.fbB2, T.bw, T.bh); gl.bindTexture(gl.TEXTURE_2D, T.b1); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uDir, (1 + i) / T.bw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        u = full(this.pBlur, T.fbB1, T.bw, T.bh); gl.bindTexture(gl.TEXTURE_2D, T.b2); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uDir, 0, (1 + i) / T.bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // [voxshade] 틈새 그늘 (절반 해상도, 깊이만 읽음)
      const AO = cfg.ssao, aoOn = !!(hq && AO && AO.k > 0 && (PO.ssao ?? 1) > 0);
      if (aoOn) {
        u = full(this.pAO, T.fbAO, T.aoWidth, T.aoHeight);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, T.depth); gl.uniform1i(u.uDepth, 4); gl.activeTexture(gl.TEXTURE0);
        gl.uniform2f(u.uPx, 1 / W, 1 / H); gl.uniform2f(u.uNF, env.near ?? 0.3, env.far ?? 140);
        gl.uniform4f(u.uAO, AO.k * (PO.ssao ?? 1), AO.r * H / 720, AO.range, AO.min); gl.uniform1i(u.uAORings, AO.rings ?? 2);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // [ps5vis-r] 원경 흐림 (절반 해상도: 먼 정도 가중 내려받기 → 가로 → 세로)
      const DF = v2 ? this._dof(env) : null;
      if (DF) {
        u = full(this.v2P.dofDown, T.fbD1, T.aw, T.ah);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, T.depth); gl.uniform1i(u.uDepth, 4);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.color); gl.uniform1i(u.uTex, 0);
        gl.uniform2f(u.uPx, 1 / W, 1 / H); gl.uniform2f(u.uNF, env.near ?? 0.3, env.far ?? 140); gl.uniform3f(u.uDof, DF[0], DF[1], DF[2]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const rad = DF[4] * T.ah / 360;   // 반경은 720p 화면 기준 픽셀 → 절반 해상도 칸
        u = full(this.v2P.dofBlur, T.fbD2, T.aw, T.ah); gl.bindTexture(gl.TEXTURE_2D, T.d1); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uDir, 1 / T.aw, 0); gl.uniform1f(u.uR, rad); gl.drawArrays(gl.TRIANGLES, 0, 3);
        u = full(this.v2P.dofBlur, T.fbD1, T.aw, T.ah); gl.bindTexture(gl.TEXTURE_2D, T.d2); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uDir, 0, 1 / T.ah); gl.uniform1f(u.uR, rad); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // 합성: 윤곽선 + 빛 번짐 + 색 보정 + 비네트
      u = full(v2 ? this.v2P.comp : this.pComp, null, W, H);
      if (v2) {   // [ps5vis-r] 윤곽선 위계 · 원경 흐림
        if (u.uDistrict) {
          gl.uniform1i(u.uDistrict, this.district);
          mat4.invert(this.inverseVP, this.vp);
          gl.uniformMatrix4fv(u.uWorldFromClip, false, this.inverseVP);
          gl.uniformMatrix4fv(u.uClipFromWorld, false, this.vp);
          gl.uniform3fv(u.uEye, this.cam);
        }
        const L3 = this.look.line3;
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, T.cmask); gl.uniform1i(u.uCMask, 6);
        gl.uniform4f(u.uL3, l3 ? L3.char : 0, L3.charPx, L3.inner, L3.innerRel); gl.uniform4f(u.uL3b, L3.bg ?? cfg.outline.k, L3.bgFar, L3.bgNear, L3.bgFarD); gl.uniform3fv(u.uL3c, L3.charCol);
        gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, T.d1); gl.uniform1i(u.uDofTex, 7);
        gl.uniform4f(u.uDof, DF ? DF[0] : 0, DF ? DF[1] : 1, DF ? DF[2] : 1, DF ? DF[3] : 0); gl.uniform2f(u.uDofPx, 1 / T.aw, 1 / T.ah);
      }
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, T.ao); gl.uniform1i(u.uAOTex, 5); gl.uniform1f(u.uAOOn, aoOn ? 1 : 0);   // [voxshade]
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.color); gl.uniform1i(u.uScene, 0);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, T.b1); gl.uniform1i(u.uBloom, 3);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, T.depth); gl.uniform1i(u.uDepth, 4);
      gl.activeTexture(gl.TEXTURE0);
      const dpr = W / Math.max(1, this.canvas.clientWidth || W);
      gl.uniform2f(u.uPx, 1 / W, 1 / H);
      gl.uniform2f(u.uNF, env.near ?? 0.3, env.far ?? 140);
      const o = cfg.outline, g = { ...cfg.grade, ...(PO.grade ?? {}) };   // [clublight]
      gl.uniform4f(u.uOutline, o.k, Math.max(1, o.px * dpr), o.rel, o.fade);
      gl.uniform4f(u.uGrade, g.contrast, g.saturation, g.vignette, PO.bloom ?? cfg.bloom);
      const vc = env.vigCenter ?? [0.5, 0.5];
      gl.uniform4f(u.uVig, vc[0], vc[1], g.vigInner, g.vigOuter);
      gl.uniform3fv(u.uLift, g.lift);
      gl.uniform1f(u.uKnee, PO.grade?.knee ?? (env.club ? 1 : g.knee ?? 1));   // [voxshade] 나이트클럽은 셰이더 안 톤 매핑이 있어 따로 정하지 않으면 끔
      gl.uniform1f(u.uOn, hq ? 1 : 0);
      const C = cfg.crt, ln = Math.max(120, Math.min(C.lines, H / 2.2));   // 줄이 너무 가늘면 물결무늬가 생겨 화면 높이에 맞춰 줄 수 제한
      gl.uniform4f(u.uCRT, this.crt ? 1 : 0, C.scan, C.curve, C.aberr);
      gl.uniform3f(u.uCRT2, ln, C.mask, C.flicker);
      if (u.uCRT3) gl.uniform4f(u.uCRT3, C.vig ?? 0, C.soft ?? 0, C.glow ?? 0, C.aberr0 ?? 0);   // [crt2]
      gl.uniform1f(u.uTime, performance.now() / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_2D, null);
      if (v2) { for (const k of [6, 7]) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, null); } gl.activeTexture(gl.TEXTURE0); }
      gl.enable(gl.DEPTH_TEST);
    }
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _drawMesh(c) {
    const gl = this.gl, pr = this.mesh;
    if (c.mesh.dead) return;
    if (this.current !== pr) { gl.useProgram(pr.p); this.current = pr; }
    gl.uniformMatrix4fv(pr.u.uModel, false, c.model);
    gl.uniform4fv(pr.u.uTint, c.tint);
    if (pr.u.uRim) gl.uniform1f(pr.u.uRim, this.lightMode ? (this.look?.rim3.on && c.rim > 0 ? this.look.rim3.k * (c.dead ? this.look.rim3.dead : 1) : c.rim) : 0);   // [ps5vis-r] V2: 장면 역광 색 윤곽 빛 (시체는 약하게)
    if (pr.u.uM3) { const L = this.look; gl.uniform4f(pr.u.uM3, L.mat.on ? c.mat : 0, L.dead3.on && c.dead ? L.dead3.dim : 1, L.gore3.on && c.mesh.gore ? 1 : 0, c.rim > 0 || c.dead ? 1 : 0); }   // [ps5vis-r] 재질 비트 · 시체 어둡게 · 잘린 단면 · 캐릭터
    if (pr.u.uAct) gl.uniform4fv(pr.u.uAct, c.act ?? NO_TINT);   // [ncread] 캐릭터 조명 (나이트클럽에서만 값이 있음)
    gl.uniform1f(pr.u.uTex, c.tex);
    gl.uniform1f(pr.u.uAlpha, c.alpha);
    gl.uniform4fv(pr.u.uSplat, c.splat);
    gl.uniform1f(pr.u.uStainOn, c.stained && this.stainTex ? 1 : 0);
    const W = c.mesh.water;
    gl.uniform2f(pr.u.uWater, W ? W.ripple : 0, W ? W.refl : 0);
    if (c.beam) gl.uniform4fv(pr.u.uBeam, c.beam); else gl.uniform4f(pr.u.uBeam, 0, 0, 0, 0);   // [clublight]
    gl.uniform1f(pr.u.uFloorMat, c.mesh.clubFloor ? 1 : 0);
    gl.bindVertexArray(c.mesh.vao);
    if (c.pass === 'mask') {            // 물웅덩이 자리만 스텐실에 표시 (색·깊이는 안 씀)
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.colorMask(false, false, false, false); gl.depthMask(false);
      gl.drawElements(gl.TRIANGLES, c.mesh.count, gl.UNSIGNED_INT, 0);
      gl.colorMask(true, true, true, true); gl.depthMask(true); gl.disable(gl.STENCIL_TEST);
      return;
    }
    if (c.pass === 'reflect') {         // 뒤집힌 캐릭터를 웅덩이 자리에만, 어둡고 반투명하게 (바닥 아래라 깊이 비교는 하지 않음)
      gl.uniform4fv(pr.u.uTint, REFL_TINT); gl.uniform1f(pr.u.uAlpha, REFL_ALPHA); gl.uniform1f(pr.u.uRim, 0); gl.uniform1f(pr.u.uMirror, 1);
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 1, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      gl.enable(gl.BLEND); gl.depthMask(false); gl.depthFunc(gl.ALWAYS);
      gl.drawElements(gl.TRIANGLES, c.mesh.count, gl.UNSIGNED_INT, 0);
      gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.uniform1f(pr.u.uMirror, 0);
      return;
    }
    if (c.blend === 'add') {            // [clublight] 더하기 혼합 (빛줄기·레이저·빛망울): 뒤를 밝히기만 함, 깊이는 안 씀
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
      gl.drawElements(gl.TRIANGLES, c.mesh.count, gl.UNSIGNED_INT, 0);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.BLEND); gl.depthMask(true);
      return;
    }
    if (c.xr) { gl.drawElements(gl.TRIANGLES, c.mesh.count, gl.UNSIGNED_INT, 0); return; }   // [herovis] 비쳐 보이기 (상태는 end()가 맞춰 둠)
    if (c.alpha < 1) { gl.enable(gl.BLEND); gl.depthMask(false); }   // 반투명(알파 포그 등): 뒤가 비치게, 깊이는 안 씀
    const sb = this.p3live && c.live && c.alpha >= 1 ? 2 : 0;   // [ps5vis-r] 살아 있는 캐릭터: 스텐실 비트 2 (윤곽선 위계)
    if (sb) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, sb, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); gl.stencilMask(sb); }
    gl.drawElements(gl.TRIANGLES, c.mesh.count, gl.UNSIGNED_INT, 0);
    if (sb) { gl.stencilMask(0xff); gl.disable(gl.STENCIL_TEST); }
    if (c.alpha < 1) { gl.disable(gl.BLEND); gl.depthMask(true); }
  }

  _drawInst(c) {
    const gl = this.gl, pr = this.inst;
    if (this.current !== pr) { gl.useProgram(pr.p); this.current = pr; }
    gl.uniform1f(pr.u.uAlpha, c.alpha);
    gl.uniform1f(pr.u.uFlat, c.flat ? 1 : 0);
    gl.bindVertexArray(this.cubeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.arena, c.off, c.count * 7);
    const add = c.blend === 'add';     // [clublight] 빛 입자 (먼지·불꽃): 더하기 혼합
    if (add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    if (c.alpha < 1 || add) { gl.enable(gl.BLEND); gl.depthMask(false); }
    gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, c.count);
    if (c.alpha < 1 || add) { gl.disable(gl.BLEND); gl.depthMask(true); }
    if (add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  // 배경 핏자국 3D 맵 (R8, 한 칸 = 1/res m). origin/size는 월드 좌표
  setStainVolume(data, W, H, D, origin, res) {
    const gl = this.gl;
    if (this.stainTex) gl.deleteTexture(this.stainTex);
    const t = this.stainTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, W, H, D, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.activeTexture(gl.TEXTURE0);
    this.stainDims = [W, H, D];
    this.stainU = [[origin[0], origin[1], origin[2]], [res / W, res / H, res / D]];   // [ps5vis-r] 나중에 만드는 V2 셰이더에도 넣으려고 기억
    for (const pr of this._meshProgs()) {
      gl.useProgram(pr.p); this.current = pr;
      gl.uniform1i(pr.u.uStain, 1);
      gl.uniform3f(pr.u.uStainO, origin[0], origin[1], origin[2]);
      gl.uniform3f(pr.u.uStainS, res / W, res / H, res / D);
    }
  }
  // 핏자국 맵의 월드 원점만 바꿈 (창 모드: 차를 따라 앞으로 밀 때)
  setStainOrigin(origin) {
    const gl = this.gl;
    if (this.stainU) this.stainU[0] = [origin[0], origin[1], origin[2]];   // [ps5vis-r]
    for (const pr of this._meshProgs()) { gl.useProgram(pr.p); this.current = pr; gl.uniform3f(pr.u.uStainO, origin[0], origin[1], origin[2]); }
  }
  // 바뀐 상자 영역만 올림 (x0..x1, y0..y1, z0..z1 칸, 끝 포함)
  updateStainVolume(data, b) {
    const gl = this.gl, [W, H] = this.stainDims;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.stainTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, W);
    gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, H);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, b[0]);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, b[2]);
    gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, b[4]);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, b[0], b[2], b[4], b[1] - b[0] + 1, b[3] - b[2] + 1, b[5] - b[4] + 1, gl.RED, gl.UNSIGNED_BYTE, data);
    for (const p of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES]) gl.pixelStorei(p, 0);
    gl.activeTexture(gl.TEXTURE0);
  }
}
