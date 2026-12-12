// [voxedit] 복셀 캐릭터 편집기 ↔ 게임 연결 고리 (기획 docs/plans/voxel_editor.md)
//  캐릭터는 코드가 그린 부위 격자(머리·몸통·팔·다리)를 조립기(chars_hd.js assemble, hero_model.js buildHeroV2)가 붙여 만든다.
//  조립 직전에 vxHook을 불러 ① 편집기가 부위 격자를 꺼내 가고(capture) ② 고친 격자가 있으면 바꿔 끼운다(override).
//  구조(격자 크기·관절 자리)는 그대로 — 크기가 다른 고친 격자는 무시(코드가 구조를 바꾼 경우).
//  고친 데이터: 내 브라우저 시험 = localStorage 'pq_vx_test' ({ 모델키: 저장 데이터 }), 끄기 = 'pq_vx_off' '1'
import { VoxGrid } from './voxel.js';

export const VX = {
  key: null,        // 지금 만드는 모델 키 (models.js getModel이 정함)
  cap: null,        // 편집기가 꺼내 갈 때: {} 를 넣어 두면 { parts: [...] }가 채워짐
  noOver: false,    // true면 고친 격자를 쓰지 않음 (코드 원본 불러오기)
  over: {},         // 모델키 → 저장 데이터
};
export const VX_TEST_KEY = 'pq_vx_test', VX_OFF_KEY = 'pq_vx_off';
try { if (localStorage.getItem(VX_OFF_KEY) !== '1') VX.over = JSON.parse(localStorage.getItem(VX_TEST_KEY) || '{}') || {}; } catch { VX.over = {}; }
export const vxEdited = () => Object.keys(VX.over);

// ---------------------------------------------------------------- 저장 형식
//  { v: 1, key, parts: { 부위: { w, h, d, pal: [색...], rle: 1, idx: base64(Uint16 [값, 개수] 쌍 — 값 0 = 빈칸, i+1 = pal[i]) } } }
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
export function encodeGrid(g) {
  const pal = [], map = new Map(), idx = new Uint16Array(g.data.length);
  for (let i = 0; i < g.data.length; i++) {
    const c = g.data[i]; if (c < 0) continue;
    let k = map.get(c); if (k === undefined) { k = pal.length + 1; map.set(c, k); pal.push(c); }
    idx[i] = k;
  }
  // 같은 값이 이어지는 줄을 [값, 개수] 쌍으로 (빈칸이 대부분이라 크게 줆)
  const run = [];
  for (let i = 0; i < idx.length;) { let j = i; while (j < idx.length && idx[j] === idx[i] && j - i < 65535) j++; run.push(idx[i], j - i); i = j; }
  return { w: g.w, h: g.h, d: g.d, pal, rle: 1, idx: b64(new Uint8Array(Uint16Array.from(run).buffer)) };
}
export function decodeGrid(p) {
  const g = new VoxGrid(p.w, p.h, p.d), u8 = unb64(p.idx), raw = new Uint16Array(u8.buffer, 0, u8.length >> 1);
  let idx = raw;
  if (p.rle) { idx = new Uint16Array(g.data.length); let o = 0; for (let i = 0; i + 1 < raw.length; i += 2) { idx.fill(raw[i], o, Math.min(idx.length, o + raw[i + 1])); o += raw[i + 1]; } }
  for (let i = 0; i < idx.length; i++) g.data[i] = idx[i] ? p.pal[idx[i] - 1] : -1;
  return g;
}

// ---------------------------------------------------------------- 조립기에서 부름
//  parts: { 부위이름: VoxGrid } (같은 격자를 두 부위가 나눠 쓰면 한 번만 넣음 — 앞뒤 팔 공용 등)
//  place: { 부위이름: { origin: [복셀], pivot: [m], size } } — 편집기 화면에서 부위를 제자리에 놓는 정보 (서 있는 자세)
//  돌려줌: 바꿔 끼운 parts (바뀐 것만 새 격자)
export function vxHook(parts, place) {
  const key = VX.key, out = { ...parts };
  const ov = !VX.noOver && key && VX.over[key];
  if (ov && ov.parts) for (const n in parts) {
    const p = ov.parts[n], g = parts[n];
    if (p && g && p.w === g.w && p.h === g.h && p.d === g.d) { try { out[n] = decodeGrid(p); } catch { /* 깨진 데이터는 무시 */ } }
  }
  if (VX.cap && VX.cap.key === key && !VX.cap.parts) VX.cap.parts = Object.keys(out).filter(n => out[n]).map(n => ({ name: n, grid: out[n], ...place[n] }));
  return out;
}
