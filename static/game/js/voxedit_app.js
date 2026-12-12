// [voxedit] 복셀 캐릭터 편집기 (editor.html, 기획 docs/plans/voxel_editor.md)
//  게임 코드(models.js vxCapture)로 캐릭터를 만들어 부위 격자를 꺼내고, 서 있는 자세로 제자리에 놓고 고침.
//  보기는 게임과 같은 복셀 메시(meshGrid — 틈새 그늘·밝기 흔들림)를 단순 조명으로 그림. 조작은 MagicaVoxel 비슷하게.
//  저장: 자동 임시 저장 'pq_vx_draft:키' · 버전 'pq_vx_vers:키' · 게임 적용(내 브라우저) 'pq_vx_test' (voxedit.js가 게임에서 읽음)
import './factory_foes.js';   // 게임(main.js)과 같은 모듈 순서 — fx.js·gibs.js ↔ models.js가 서로 불러서, models.js를 먼저 열면 WOUND가 아직 없음
import * as CFG from './config.js';
import { vxCapture, modelKeys } from './models.js';
import { meshGrid, VoxGrid } from './voxel.js';
import { encodeGrid, decodeGrid, VX_TEST_KEY } from './voxedit.js';

const $ = id => document.getElementById(id);
const STUB = { createMesh: d => d, deleteMesh() {} };   // 메시 데이터만 받는 가짜 렌더러 (vxCapture·meshGrid용)
const PART_NAME = { head: '머리', torso: '몸통', armF: '앞팔', armB: '뒤팔', legF: '앞다리', legB: '뒤다리' };
const partLabel = p => p.pivot2 ? (p.name.startsWith('arm') ? '팔 (앞뒤 같이)' : '다리 (앞뒤 같이)') : PART_NAME[p.name] || p.name;
const LS = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('브라우저 저장 공간이 부족합니다 — 오래된 버전을 지워 주세요'); return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { } },
};
const hex = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const unhex = s => parseInt(s.slice(1), 16);
const shade = (c, k) => { const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); }

// ---------------------------------------------------------------- 이름
//  config.js 안의 { name, model } 쌍을 모두 모아 모델 키 → 화면 이름
const NAMES = { player: '슈퍼 맥스', bot: '펄리수', pearl_android: '인간형 펄리수', dancer_m: '춤추는 손님 (남)', dancer_f: '춤추는 손님 (여)', rp_boss_exo: '뮤턴트 두목 (외골격)', rp_boss_exo_empty: '빈 외골격' };
(function walk(o, depth) {
  if (!o || typeof o !== 'object' || depth > 4) return;
  if (typeof o.model === 'string' && typeof o.name === 'string' && !NAMES[o.model]) NAMES[o.model] = o.name;
  for (const k in o) { try { walk(o[k], depth + 1); } catch { } }
})(CFG, 0);

// ---------------------------------------------------------------- 저장 형식 (voxedit.js와 같음) + 줄 압축
function packParts(parts) { const out = {}; for (const p of parts) out[p.name] = encodeGrid(p.grid); return { v: 1, key: S.key, parts: out }; }
function unpackInto(parts, data) {   // 크기가 같은 부위만 덮어씀
  let n = 0;
  for (const p of parts) { const d = data?.parts?.[p.name]; if (d && d.w === p.grid.w && d.h === p.grid.h && d.d === p.grid.d) { p.grid.data.set(decodeGrid(d).data); n++; } }
  return n;
}

// ---------------------------------------------------------------- 작은 WebGL2 보기
const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol;
uniform mat4 uVP; uniform vec3 uOff; out vec3 vN; out vec3 vC;
void main(){ vN = aNrm; vC = aCol; gl_Position = uVP * vec4(aPos + uOff, 1.0); }`;
const FS = `#version 300 es
precision mediump float; in vec3 vN; in vec3 vC; uniform float uDim; out vec4 o;
void main(){ vec3 L = normalize(vec3(.45,.85,.35)), L2 = normalize(vec3(-.6,.3,-.5));
  float d = .48 + .5*max(dot(vN,L),0.) + .16*max(dot(vN,L2),0.);
  vec3 c = vC * d; o = vec4(pow(c, vec3(.92)) * uDim, 1.); }`;
const LVS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; void main(){ gl_Position = uVP * vec4(aPos,1.); gl_Position.z -= .0015*gl_Position.w; }`;
const LFS = `#version 300 es
precision mediump float; uniform vec4 uC; out vec4 o; void main(){ o = uC; }`;

class View {
  constructor(canvas) {
    this.cv = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 없음');
    const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); } gl.linkProgram(p); return p; };
    this.p = prog(VS, FS); this.lp = prog(LVS, LFS);
    this.u = { vp: gl.getUniformLocation(this.p, 'uVP'), off: gl.getUniformLocation(this.p, 'uOff'), dim: gl.getUniformLocation(this.p, 'uDim') };
    this.lu = { vp: gl.getUniformLocation(this.lp, 'uVP'), c: gl.getUniformLocation(this.lp, 'uC') };
    this.lineBuf = gl.createBuffer(); this.lineVao = gl.createVertexArray();
    gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.cam = { yaw: -.65, pitch: .28, dist: 4, tgt: [0, 1, 0] };
  }
  upload(d) {   // meshGrid 결과 → GPU
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const bufs = [];
    for (const [loc, arr] of [[0, d.positions], [1, d.normals], [2, d.colors]]) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); bufs.push(b); }
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.indices, gl.STATIC_DRAW); bufs.push(ib);
    gl.bindVertexArray(null);
    return { vao, n: d.indices.length, bufs };
  }
  free(m) { if (!m) return; const gl = this.gl; gl.deleteVertexArray(m.vao); for (const b of m.bufs) gl.deleteBuffer(b); }
  matrices() {
    const c = this.cam, w = this.cv.width, h = this.cv.height;
    const eye = [c.tgt[0] + c.dist * Math.cos(c.pitch) * Math.cos(c.yaw), c.tgt[1] + c.dist * Math.sin(c.pitch), c.tgt[2] + c.dist * Math.cos(c.pitch) * Math.sin(c.yaw)];
    const f = norm(sub(c.tgt, eye)), s = norm(cross(f, [0, 1, 0])), u = cross(s, f);
    const view = [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1];
    const fov = .6, a = w / h, n = .05, fa = 100, t = 1 / Math.tan(fov / 2);
    const proj = [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0];
    return { eye, vp: mul4(proj, view), f, s, u, t, a };
  }
  ray(mx, my) {   // 화면 좌표(px, 캔버스 기준) → 세계 광선
    const m = this.matrices(), r = this.cv.getBoundingClientRect();
    const nx = (mx / r.width) * 2 - 1, ny = 1 - (my / r.height) * 2;
    const d = norm(add(m.f, add(scale(m.s, nx * m.a / m.t), scale(m.u, ny / m.t))));
    return { o: m.eye, d };
  }
  draw(items, lines = [], bg = [0.07, 0.055, 0.045]) {
    const gl = this.gl, cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(cv.clientWidth * dpr)), Hh = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
    const m = this.matrices();
    gl.useProgram(this.p); gl.uniformMatrix4fv(this.u.vp, false, m.vp);
    for (const it of items) { if (!it.mesh) continue; gl.uniform3fv(this.u.off, it.off); gl.uniform1f(this.u.dim, it.dim ?? 1); gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.n, gl.UNSIGNED_INT, 0); }
    gl.bindVertexArray(null);
    if (lines.length) {
      gl.useProgram(this.lp); gl.uniformMatrix4fv(this.lu.vp, false, m.vp);
      gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      for (const L of lines) {
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L.pts), gl.DYNAMIC_DRAW); gl.uniform4fv(this.lu.c, L.c);
        if (L.noDepth) gl.disable(gl.DEPTH_TEST); else gl.enable(gl.DEPTH_TEST);
        gl.drawArrays(gl.LINES, 0, L.pts.length / 3);
      }
      gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST);
    }
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function mul4(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
// 복셀 칸 하나의 테두리 선 (세계 좌표)
function cubeLines(p, P, x, y, z) {
  const s = p.size, o = [(x - p.origin[0]) * s + P[0], (y - p.origin[1]) * s + P[1], (z - p.origin[2]) * s + P[2]], e = .002;
  const a = [o[0] - e, o[1] - e, o[2] - e], b = [o[0] + s + e, o[1] + s + e, o[2] + s + e], out = [];
  const C = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) out.push(...C[i], ...C[j]);
  return out;
}
function boxLines(p, P) {   // 부위 격자 바깥 상자
  const s = p.size, g = p.grid, a = [(0 - p.origin[0]) * s + P[0], (0 - p.origin[1]) * s + P[1], (0 - p.origin[2]) * s + P[2]], b = [a[0] + g.w * s, a[1] + g.h * s, a[2] + g.d * s], out = [];
  const C = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) out.push(...C[i], ...C[j]);
  return out;
}

// ---------------------------------------------------------------- 상태
const S = {
  key: null, parts: null, tool: 'attach', mirror: true, color: 0x8a4a38,
  undo: [], redo: [], hover: null, dirty: false, applied: false,
};
const view = new View($('view'));
const thumb = new View($('thumb'));
const meshes = new Map();   // part → mesh
function remesh(p, v = view, store = meshes) { v.free(store.get(p)); store.set(p, v.upload(meshGrid(STUB, p.grid, p.size, p.origin, { ao: true }).mesh)); }
const instances = p => [p.pivot, ...(p.pivot2 ? [p.pivot2] : [])];
function fitCam(v, parts) {
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of parts) for (const P of instances(p)) {
    const a = [(0 - p.origin[0]) * p.size + P[0], (0 - p.origin[1]) * p.size + P[1], (0 - p.origin[2]) * p.size + P[2]];
    const b = [a[0] + p.grid.w * p.size, a[1] + p.grid.h * p.size, a[2] + p.grid.d * p.size];
    lo = lo.map((v0, i) => Math.min(v0, a[i])); hi = hi.map((v0, i) => Math.max(v0, b[i]));
  }
  v.cam.tgt = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  v.cam.dist = Math.max(hi[1] - lo[1], hi[0] - lo[0], hi[2] - lo[2]) * 2.1 + .3;
}

// ---------------------------------------------------------------- 목록
const LIST = [];   // { key, name, parts? }
async function buildList() {
  const keys = modelKeys().filter(k => !/^(w_|i_|it_)/.test(k));
  const edited = new Set(Object.keys(LS.get(VX_TEST_KEY, {}) || {}));
  const box = $('list');
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const parts = vxCapture(STUB, k, true);
    if (parts) LIST.push({ key: k, name: NAMES[k] || k, count: parts.reduce((s, p) => s + countVox(p.grid), 0), nparts: parts.length });
    if (i % 6 === 5) { box.innerHTML = `<div class="vx-dim" style="padding:8px">목록 만드는 중… ${i + 1}/${keys.length}</div>`; await new Promise(r => setTimeout(r, 0)); }
  }
  LIST.sort((a, b) => (a.key === 'player' ? -1 : b.key === 'player' ? 1 : 0) || a.name.localeCompare(b.name, 'ko'));
  renderList(edited);
  window.__vxList = LIST.map(x => x.key);   // 자동 테스트용
}
function countVox(g) { let n = 0; for (const c of g.data) if (c >= 0) n++; return n; }
let selKey = null;
function renderList(edited = new Set(Object.keys(LS.get(VX_TEST_KEY, {}) || {}))) {
  const q = $('search').value.trim().toLowerCase();
  $('list').innerHTML = LIST.filter(x => !q || x.name.toLowerCase().includes(q) || x.key.includes(q)).map(x =>
    `<div class="vx-item${x.key === selKey ? ' sel' : ''}${edited.has(x.key) || LS.get('pq_vx_draft:' + x.key) ? ' edited' : ''}" data-key="${x.key}"><b>${x.name}</b><small>${x.key}</small></div>`).join('') || '<div class="vx-dim" style="padding:8px">없음</div>';
}
$('search').addEventListener('input', () => renderList());
$('list').addEventListener('click', e => { const it = e.target.closest('.vx-item'); if (it) preview(it.dataset.key); });
$('list').addEventListener('dblclick', e => { const it = e.target.closest('.vx-item'); if (it) { preview(it.dataset.key); load(it.dataset.key); } });
$('loadBtn').addEventListener('click', () => selKey && load(selKey));

const thumbMeshes = new Map();
function preview(key) {
  selKey = key; renderList();
  const info = LIST.find(x => x.key === key);
  const parts = startParts(key);
  for (const m of thumbMeshes.values()) thumb.free(m); thumbMeshes.clear();
  for (const p of parts) remesh(p, thumb, thumbMeshes);
  fitCam(thumb, parts); thumb.cam.yaw = -.9; thumb.cam.pitch = .18; thumb.cam.dist *= .62;
  thumb.draw(parts.flatMap(p => instances(p).map(P => ({ mesh: thumbMeshes.get(p), off: P }))), [], [0.105, 0.08, 0.06]);
  $('pname').textContent = info?.name || key;
  const src = LS.get('pq_vx_draft:' + key) ? '임시 저장본' : (LS.get(VX_TEST_KEY, {}) || {})[key] ? '게임 적용본' : '코드 원본';
  $('pinfo').textContent = `${key} · 부위 ${info?.nparts ?? parts.length}개 · 복셀 ${info?.count ?? '?'}개 · ${src}`;
  $('loadBtn').disabled = false;
}
// 불러올 부위: 임시 저장본 > 게임 적용본 > 코드 원본
function startParts(key, original = false) {
  const parts = vxCapture(STUB, key, true) || [];
  for (const p of parts) { const g = new VoxGrid(p.grid.w, p.grid.h, p.grid.d); g.data.set(p.grid.data); p.grid = g; }   // 게임 쪽과 분리
  if (!original) { const d = LS.get('pq_vx_draft:' + key) || (LS.get(VX_TEST_KEY, {}) || {})[key]; if (d) unpackInto(parts, d); }
  return parts;
}

// ---------------------------------------------------------------- 불러오기
function load(key, original = false) {
  for (const m of meshes.values()) view.free(m); meshes.clear();
  S.key = key; S.parts = startParts(key, original); S.undo = []; S.redo = []; S.hover = null;
  for (const p of S.parts) { p.visible = true; remesh(p); }
  fitCam(view, S.parts);
  renderParts(); renderPalette(); renderVersions(); updateSaveState();
  $('top').textContent = `${NAMES[key] || key}  ·  ${key}`;
  window.__vx = { S, apply, packParts, stroke: testStroke };   // 자동 테스트용
  redraw();
}

// ---------------------------------------------------------------- 부위 목록
function renderParts() {
  $('parts').innerHTML = S.parts.map((p, i) => `<div class="vx-part${p.visible ? '' : ' off'}" data-i="${i}"><span>${partLabel(p)}</span><button data-act="solo" title="이 부위만">만</button><button data-act="vis" class="${p.visible ? 'on' : ''}">${p.visible ? '보임' : '숨김'}</button></div>`).join('')
    + `<button class="vx-link" id="allParts" style="margin-top:4px">모두 보이기</button>`;
}
$('parts').addEventListener('click', e => {
  if (e.target.id === 'allParts') { S.parts.forEach(p => p.visible = true); renderParts(); return redraw(); }
  const row = e.target.closest('.vx-part'); if (!row) return;
  const p = S.parts[+row.dataset.i], act = e.target.dataset.act;
  if (act === 'solo') S.parts.forEach(q => q.visible = q === p);
  else if (act === 'vis') p.visible = !p.visible;
  renderParts(); redraw();
});

// ---------------------------------------------------------------- 팔레트
function renderPalette() {
  const cnt = new Map();
  for (const p of S.parts) for (const c of p.grid.data) if (c >= 0) cnt.set(c, (cnt.get(c) || 0) + 1);
  const cols = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 64).map(e => e[0]);
  $('pal').innerHTML = cols.map(c => `<i style="background:${hex(c)}" data-c="${c}" class="${c === S.color ? 'on' : ''}" title="${hex(c)}"></i>`).join('');
}
function setColor(c) { S.color = c; $('color').value = hex(c); $('colorHex').textContent = hex(c); document.querySelectorAll('.vx-pal i').forEach(i => i.classList.toggle('on', +i.dataset.c === c)); }
$('pal').addEventListener('click', e => { if (e.target.dataset.c) setColor(+e.target.dataset.c); });
$('color').addEventListener('input', e => setColor(unhex(e.target.value)));
$('darker').addEventListener('click', () => setColor(shade(S.color, .88)));
$('lighter').addEventListener('click', () => setColor(shade(S.color, 1.12)));

// ---------------------------------------------------------------- 도구
function setTool(t) { S.tool = t; document.querySelectorAll('.vx-tool').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); }
document.querySelectorAll('.vx-tool').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
$('mirror').addEventListener('change', e => { S.mirror = e.target.checked; });

// 광선 → 부위 격자 (DDA). 맞은 칸과 들어온 면 법선
function pick(mx, my) {
  if (!S.parts) return null;
  const { o, d } = view.ray(mx, my);
  let best = null;
  for (const p of S.parts) {
    if (!p.visible) continue;
    for (const P of instances(p)) {
      const g = p.grid, s = p.size;
      const lo = [(o[0] - P[0]) / s + p.origin[0], (o[1] - P[1]) / s + p.origin[1], (o[2] - P[2]) / s + p.origin[2]];   // 격자 칸 좌표의 광선
      const hit = dda(g, lo, d);
      if (hit) { const t = hit.t * s; if (!best || t < best.t) best = { t, p, P, ...hit }; }
    }
  }
  return best;
}
function dda(g, o, d) {
  // 격자 상자와 만나는 구간
  let t0 = 0, t1 = 1e9; const dims = [g.w, g.h, g.d];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < 0 || o[i] > dims[i]) return null; continue; }
    let a = (0 - o[i]) / d[i], b = (dims[i] - o[i]) / d[i]; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (t0 > t1) return null;
  const p = [o[0] + d[0] * (t0 + 1e-6), o[1] + d[1] * (t0 + 1e-6), o[2] + d[2] * (t0 + 1e-6)];
  const c = p.map((v, i) => Math.min(dims[i] - 1, Math.max(0, Math.floor(v))));
  const step = d.map(v => v > 0 ? 1 : -1), tD = d.map(v => Math.abs(1 / (v || 1e-9)));
  const tM = c.map((v, i) => t0 + ((d[i] > 0 ? v + 1 - p[i] : p[i] - v) * tD[i]));
  let n = [0, 0, 0];
  // 들어온 면: 상자 입구 축
  { let ax = 0, best = -1; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) continue; const a = ((d[i] > 0 ? 0 : dims[i]) - o[i]) / d[i]; if (a > best) { best = a; ax = i; } } n[ax] = -step[ax]; }
  let t = t0;
  for (let k = 0; k < 400; k++) {
    if (c[0] < 0 || c[1] < 0 || c[2] < 0 || c[0] >= dims[0] || c[1] >= dims[1] || c[2] >= dims[2]) return null;
    if (g.get(c[0], c[1], c[2]) >= 0) return { cell: c.slice(), n: n.slice(), t };
    const ax = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : (tM[1] < tM[2] ? 1 : 2);
    t = tM[ax]; c[ax] += step[ax]; tM[ax] += tD[ax]; n = [0, 0, 0]; n[ax] = -step[ax];
  }
  return null;
}
// 도구가 바꿀 칸 (부위, x, y, z) 목록 — 대칭이면 깊이(z) 반대쪽도
function targets(h) {
  if (!h) return [];
  const g = h.p.grid; let c = h.cell;
  if (S.tool === 'attach') { c = [c[0] + h.n[0], c[1] + h.n[1], c[2] + h.n[2]]; if (!g.inside(c[0], c[1], c[2]) || g.get(c[0], c[1], c[2]) >= 0) return []; }
  const out = [[h.p, c[0], c[1], c[2]]];
  if (S.mirror) { const z2 = g.d - 1 - c[2]; if (z2 !== c[2]) out.push([h.p, c[0], c[1], z2]); }
  return out;
}

// ---------------------------------------------------------------- 그리기
function redraw() {
  if (!S.parts) return view.draw([]);
  const items = [], lines = [];
  for (const p of S.parts) for (const P of instances(p)) items.push({ mesh: meshes.get(p), off: P, dim: p.visible ? 1 : .0 });
  const vis = items.filter(it => it.dim > 0);
  if (S.hover) {
    for (const [p, x, y, z] of targets(S.hover)) for (const P of instances(p)) lines.push({ pts: cubeLines(p, P, x, y, z), c: S.tool === 'erase' ? [1, .3, .25, 1] : [1, .85, .35, 1], noDepth: false });
    lines.push({ pts: boxLines(S.hover.p, S.hover.P), c: [.91, .71, .19, .35], noDepth: true });
  }
  // 바닥 격자
  const gpts = []; for (let i = -10; i <= 10; i++) { const v = i * .1; gpts.push(v, 0, -1, v, 0, 1, -1, 0, v, 1, 0, v); }
  lines.unshift({ pts: gpts, c: [.29, .235, .17, 1] });
  view.draw(vis, lines);
}

// ---------------------------------------------------------------- 고치기·되돌리기
let strokeSnap = null, strokeDone = null;
function beginStroke() { strokeSnap = new Map(); strokeDone = new Set(); }
function touch(p) { if (strokeSnap && !strokeSnap.has(p)) strokeSnap.set(p, p.grid.data.slice()); }
function applyAt(h) {
  const ts = targets(h); if (!ts.length) return false;
  const changed = new Set();
  for (const [p, x, y, z] of ts) {
    const id = p.name + ':' + x + ',' + y + ',' + z;
    if (strokeDone && strokeDone.has(id)) continue;
    const cur = p.grid.get(x, y, z);
    touch(p);
    if (S.tool === 'attach') p.grid.set(x, y, z, S.color);
    else if (S.tool === 'erase') { if (cur >= 0) p.grid.set(x, y, z, -1); else continue; }
    else if (S.tool === 'paint') { if (cur >= 0 && cur !== S.color) p.grid.set(x, y, z, S.color); else continue; }
    strokeDone?.add(id); changed.add(p);
  }
  for (const p of changed) remesh(p);
  return changed.size > 0;
}
function endStroke() {
  if (strokeSnap && strokeSnap.size) {
    const rec = [...strokeSnap.entries()].filter(([p, before]) => before.some((v, i) => v !== p.grid.data[i])).map(([p, before]) => ({ p, before, after: p.grid.data.slice() }));
    if (rec.length) { S.undo.push(rec); if (S.undo.length > 200) S.undo.shift(); S.redo = []; changed(); }
  }
  strokeSnap = null; strokeDone = null;
}
function undoRedo(from, to, key) {
  const rec = from.pop(); if (!rec) return;
  for (const r of rec) { r.p.grid.data.set(r[key]); remesh(r.p); }
  to.push(rec); changed(); redraw();
}
const undo = () => undoRedo(S.undo, S.redo, 'before'), redo = () => undoRedo(S.redo, S.undo, 'after');
$('undo').addEventListener('click', undo); $('redo').addEventListener('click', redo);
let draftT = 0;
function changed() {
  S.dirty = true; updateSaveState('고치는 중 — 자동 임시 저장');
  clearTimeout(draftT); draftT = setTimeout(saveDraft, 400);
}
function saveDraft() { if (!S.key) return; if (LS.set('pq_vx_draft:' + S.key, packParts(S.parts))) { updateSaveState(); renderList(); } }
function updateSaveState(msg) {
  if (!S.key) return;
  const draft = !!LS.get('pq_vx_draft:' + S.key), applied = !!(LS.get(VX_TEST_KEY, {}) || {})[S.key];
  $('saveState').textContent = msg || [draft ? '임시 저장됨' : '고친 것 없음', applied ? '게임에 적용됨' : ''].filter(Boolean).join(' · ');
}
// 자동 테스트용: 부위 이름·칸·도구로 한 번 고침
function testStroke(part, x, y, z, tool = 'attach', color = 0xffd700) {
  const p = S.parts.find(q => q.name === part); if (!p) return false;
  const t0 = S.tool, c0 = S.color, m0 = S.mirror; S.tool = tool; S.color = color; S.mirror = false;
  beginStroke(); touch(p);
  if (tool === 'erase') p.grid.set(x, y, z, -1); else p.grid.set(x, y, z, color);
  remesh(p); endStroke(); S.tool = t0; S.color = c0; S.mirror = m0; redraw(); return true;
}

// ---------------------------------------------------------------- 마우스·키
const cv = $('view');
let drag = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('mousedown', e => {
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (e.button === 0 && !e.shiftKey) {
    const h = pick(mx, my);
    if (e.altKey) { if (h) setColor(h.p.grid.get(...h.cell)); return; }
    beginStroke(); if (h) applyAt(h); drag = { kind: 'tool' }; S.hover = pick(mx, my); redraw();
  } else drag = { kind: e.button === 1 || e.shiftKey ? 'pan' : 'orbit', x: e.clientX, y: e.clientY };
});
window.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (drag && drag.kind !== 'tool') {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    const c = view.cam;
    if (drag.kind === 'orbit') { c.yaw += dx * .008; c.pitch = Math.max(-1.45, Math.min(1.45, c.pitch + dy * .008)); }
    else { const m = view.matrices(), k = c.dist * .0016; c.tgt = add(c.tgt, add(scale(m.s, -dx * k), scale(m.u, dy * k))); }
    redraw(); return;
  }
  if (e.target !== cv && !drag) return;
  const h = pick(mx, my);
  if (drag && drag.kind === 'tool' && h) applyAt(h);
  S.hover = h; redraw();
});
window.addEventListener('mouseup', () => { if (drag?.kind === 'tool') endStroke(); drag = null; redraw(); });
cv.addEventListener('mouseleave', () => { if (!drag) { S.hover = null; redraw(); } });
cv.addEventListener('wheel', e => { e.preventDefault(); view.cam.dist = Math.max(.3, Math.min(30, view.cam.dist * (e.deltaY > 0 ? 1.1 : 1 / 1.1))); redraw(); }, { passive: false });
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
  if (k === '1') setTool('attach'); else if (k === '2') setTool('erase'); else if (k === '3') setTool('paint');
  else if (k === 'm') { S.mirror = !S.mirror; $('mirror').checked = S.mirror; toast(S.mirror ? '좌우 대칭 켬' : '좌우 대칭 끔'); }
  else if (k === '[') setColor(shade(S.color, .88)); else if (k === ']') setColor(shade(S.color, 1.12));
  else if (k === 'f' && S.parts) { fitCam(view, S.parts); redraw(); }
});
window.addEventListener('resize', redraw);

// ---------------------------------------------------------------- 저장·적용
function apply() {
  if (!S.key) return;
  const all = LS.get(VX_TEST_KEY, {}) || {}; all[S.key] = packParts(S.parts);
  if (LS.set(VX_TEST_KEY, all)) { toast('게임에 적용했습니다 — 게임 탭을 새로고침하면 보입니다'); updateSaveState(); renderList(); }
}
$('apply').addEventListener('click', apply);
$('unapply').addEventListener('click', () => {
  if (!S.key) return; const all = LS.get(VX_TEST_KEY, {}) || {};
  if (!all[S.key]) return toast('이 캐릭터는 게임에 적용된 것이 없습니다');
  if (!confirm('게임 적용을 해제할까요? (게임은 코드 원본 모습으로 돌아갑니다. 임시 저장본은 남습니다)')) return;
  delete all[S.key]; LS.set(VX_TEST_KEY, all); toast('게임 적용을 해제했습니다'); updateSaveState(); renderList();
});
$('revert').addEventListener('click', () => {
  if (!S.key || !confirm('코드 원본으로 되돌릴까요? 임시 저장본이 지워집니다 (버전으로 저장한 것은 남음, 게임 적용은 그대로)')) return;
  LS.del('pq_vx_draft:' + S.key); load(S.key, true); toast('코드 원본을 불러왔습니다');
});
function renderVersions() {
  const vs = LS.get('pq_vx_vers:' + S.key, []) || [];
  $('vers').innerHTML = `<option value="">저장한 버전… (${vs.length})</option>` + vs.map((v, i) => `<option value="${i}">${v.name} — ${new Date(v.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</option>`).join('');
}
$('saveVer').addEventListener('click', () => {
  if (!S.key) return;
  const name = prompt('버전 이름', `버전 ${(LS.get('pq_vx_vers:' + S.key, []) || []).length + 1}`); if (!name) return;
  const vs = LS.get('pq_vx_vers:' + S.key, []) || []; vs.push({ name, t: Date.now(), data: packParts(S.parts) });
  if (LS.set('pq_vx_vers:' + S.key, vs)) { renderVersions(); toast(`'${name}' 저장`); }
});
$('vers').addEventListener('change', e => {
  const i = e.target.value; if (i === '') return;
  const v = (LS.get('pq_vx_vers:' + S.key, []) || [])[+i]; e.target.value = '';
  if (!v || !confirm(`'${v.name}' 버전을 불러올까요? (지금 모습은 되돌리기로 돌아올 수 있음)`)) return;
  beginStroke(); for (const p of S.parts) touch(p);
  unpackInto(S.parts, v.data); for (const p of S.parts) remesh(p); endStroke(); renderPalette(); redraw(); toast(`'${v.name}'을 불러왔습니다`);
});
$('export').addEventListener('click', () => {
  if (!S.key) return;
  const blob = new Blob([JSON.stringify(packParts(S.parts))], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${S.key}.vox.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('import').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let data; try { data = JSON.parse(await f.text()); } catch { return toast('파일을 읽지 못했습니다'); }
  if (!data?.key || !data.parts) return toast('편집기 파일이 아닙니다');
  if (data.key !== S.key) { if (!LIST.find(x => x.key === data.key)) return toast(`이 게임에 없는 캐릭터입니다: ${data.key}`); preview(data.key); load(data.key); }
  beginStroke(); for (const p of S.parts) touch(p);
  const n = unpackInto(S.parts, data); for (const p of S.parts) remesh(p); endStroke(); renderPalette(); redraw();
  toast(n ? `파일을 불러왔습니다 (부위 ${n}개)` : '부위 크기가 지금 캐릭터와 달라 불러오지 못했습니다');
});

// ---------------------------------------------------------------- 시작
redraw();
buildList().then(() => { const k = new URLSearchParams(location.search).get('key'); if (k && LIST.find(x => x.key === k)) { preview(k); load(k); } });
