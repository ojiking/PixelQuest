// 배경 음악: config.js MUSIC.tracks의 곡을 HTMLAudio로 반복 재생
// 끄는 방법: M 키(소리 전체) 또는 음악만 끄기(타이틀 오른쪽 위 ♪ 버튼·일시정지 메뉴·N 키, 브라우저에 저장)
// 브라우저는 사용자가 한 번 누르기 전에는 소리를 막음 → 막히면 다음 입력(손을 뗄 때·클릭·키)마다 다시 시도. 휴대폰은 '누르는 순간'이 아니라 '손을 뗄 때'를 입력으로 침
import { MUSIC, SFX_LOAD } from './config.js';
import { isMuted } from './sfx.js';

let cur = null;            // { name, el, vol }
let musicOff = false;      // 음악만 끄기 (효과음은 그대로)
try { musicOff = localStorage.getItem('pq_music_off') === '1'; } catch { /* 저장 불가 */ }
const silent = () => isMuted() || musicOff;
export function musicOn() { return !musicOff; }
export function setMusicOn(on) {
  musicOff = !on;
  try { localStorage.setItem('pq_music_off', on ? '0' : '1'); } catch { /* 저장 불가 */ }
  syncMusicMute();
}
let wanted = null;         // 재생하려던 곡 이름 (자동재생이 막혔을 때 첫 입력에서 다시 시도)

// 재생기 두 개를 계속 돌려 씀 (곡이 바뀔 때 하나는 줄어들고 하나는 커짐).
// 사파리·아이폰은 '누른 순간 시작한 재생기'만 나중에 스스로 소리를 낼 수 있음 → 매번 new Audio()를 만들면
// 인트로·결과 화면처럼 게임이 스스로 트는 곡이 막힘. 그래서 첫 입력 때 두 재생기를 무음으로 한 번 틀어 '허락'을 받아 둠
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
const pool = [new Audio(), new Audio()];
for (const el of pool) el.preload = 'auto';
let unlocked = false;
function unlock() {
  if (unlocked) return;
  unlocked = true;
  for (const el of pool) {
    if (el.src && !el.src.startsWith('data:')) continue;   // 이미 곡을 틀고 있는 재생기는 그대로
    el.src = SILENCE; el.play().then(() => { if (el.src === SILENCE) el.pause(); }).catch(() => { unlocked = false; });
  }
}
// 지금 곡에 쓰지 않는 재생기 (줄어드는 중인 것도 피함)
const freeEl = () => pool.find(el => el !== cur?.el && !el.__fading) ?? pool.find(el => el !== cur?.el);

function fade(el, to, sec, done) {
  const from = el.volume, t0 = performance.now(), id = el.__fid = (el.__fid || 0) + 1;   // 같은 재생기에 새 페이드가 걸리면 앞의 것은 멈춤
  const step = () => {
    if (el.__fid !== id) return;
    const k = Math.min(1, (performance.now() - t0) / (sec * 1000));
    el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k < 1) requestAnimationFrame(step); else done?.();
  };
  step();
}

export function playMusic(name) {
  window.__musicLast = name;   // 테스트용: 마지막으로 틀라고 한 곡
  const T = MUSIC.tracks[name];
  if (!T) { wanted = name; return; }
  if (cur?.name === name) { wanted = name; if (cur.el.paused && !silent()) cur.el.play().catch(() => {}); return; }
  stopMusic(T.cut ?? MUSIC.fade);   // cut: 이 곡이 시작될 때 앞 곡을 빨리 끊음 (결과 화면 '빰빰빰')
  wanted = name;   // stopMusic가 wanted를 지우므로 그 뒤에 기록 (예전엔 순서가 반대라, 첫 화면에서 막힌 곡을 다시 틀지 못했음)
  const el = freeEl();
  el.__fading = false; el.pause();
  el.src = T.src; el.currentTime = 0;
  const fin = T.fadeIn ?? MUSIC.fade;   // fadeIn 0 = 처음부터 제 크기로 (결과 화면 곡)
  el.loop = T.loop !== false; el.volume = fin > 0 ? 0 : (T.vol ?? .6);
  cur = { name, el, vol: T.vol ?? .6 };
  if (silent()) return;
  el.play().then(() => { if (fin > 0) fade(el, cur?.el === el ? cur.vol : 0, fin); }).catch(() => {});   // 막히면 첫 입력에서 retry()
}

export function stopMusic(sec = MUSIC.fade) {
  wanted = null;
  if (!cur) return;
  const el = cur.el; cur = null;
  el.__fading = true;
  fade(el, 0, sec, () => { if (!el.__fading) return; el.__fading = false; el.pause(); });   // 재생기는 버리지 않고 다음 곡에 다시 씀 (도중에 다시 쓰이면 그대로 둠)
}

// M 키(소리 전체)·음악 끄기를 따라감
export function syncMusicMute() {
  if (!cur) { if (wanted && !silent()) playMusic(wanted); return; }
  if (silent()) cur.el.pause();
  else { cur.el.volume = cur.vol; cur.el.play().catch(() => {}); }
}
export function musicPlaying() { return !!cur && !cur.el.paused; }

function retry() {
  unlock();
  if (!wanted || silent()) return;
  if (cur && cur.el.paused) { const c = cur; c.el.play().then(() => fade(c.el, c.vol, MUSIC.fade)).catch(() => {}); }
  else if (!cur) playMusic(wanted);
}
// 손을 뗄 때(pointerup·touchend)·클릭·키 입력이 브라우저가 인정하는 '사용자 입력' — 재생될 때까지 매번 시도
//  capture: 컷신(ending.js)이 키 입력을 가로채도(stopPropagation) 다시 시도는 먼저 받음 — 막혔던 컷신 곡이 다음 키에 나오게
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, retry, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) retry(); });

// preload: 갑자기 시작하는 곡(결과 화면)은 미리 받아 둠 → 틀 때 내려받느라 늦지 않게 (브라우저 캐시에 넣어 둠)
// [webpolish] 타이틀 로딩을 가볍게: 첫 입력 뒤 SFX_LOAD.musicDelay초에 받음 (첫 스테이지 클리어보다 한참 앞)
const preloadMusic = () => setTimeout(() => { for (const T of Object.values(MUSIC.tracks)) if (T.preload) fetch(T.src).catch(() => {}); }, SFX_LOAD.musicDelay * 1000);
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, preloadMusic, { once: true, passive: true });
