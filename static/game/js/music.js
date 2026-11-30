// 배경 음악: config.js MUSIC.tracks의 곡을 HTMLAudio로 반복 재생
// 끄는 방법: M 키(소리 전체) 또는 음악만 끄기(타이틀 오른쪽 위 ♪ 버튼·일시정지 메뉴·N 키, 브라우저에 저장)
// 브라우저는 사용자가 한 번 누르기 전에는 소리를 막음 → 막히면 다음 입력(손을 뗄 때·클릭·키)마다 다시 시도. 휴대폰은 '누르는 순간'이 아니라 '손을 뗄 때'를 입력으로 침
import { MUSIC } from './config.js';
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

function fade(el, to, sec, done) {
  const from = el.volume, t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / (sec * 1000));
    el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k < 1) requestAnimationFrame(step); else done?.();
  };
  step();
}

export function playMusic(name) {
  const T = MUSIC.tracks[name];
  if (!T) { wanted = name; return; }
  if (cur?.name === name) { wanted = name; if (cur.el.paused && !silent()) cur.el.play().catch(() => {}); return; }
  stopMusic();
  wanted = name;   // stopMusic가 wanted를 지우므로 그 뒤에 기록 (예전엔 순서가 반대라, 첫 화면에서 막힌 곡을 다시 틀지 못했음)
  const el = new Audio(T.src);
  el.loop = T.loop !== false; el.preload = 'auto'; el.volume = 0;
  cur = { name, el, vol: T.vol ?? .6 };
  if (silent()) return;
  el.play().then(() => fade(el, cur?.el === el ? cur.vol : 0, MUSIC.fade)).catch(() => {});   // 막히면 첫 입력에서 retry()
}

export function stopMusic(sec = MUSIC.fade) {
  wanted = null;
  if (!cur) return;
  const el = cur.el; cur = null;
  fade(el, 0, sec, () => { el.pause(); el.src = ''; });
}

// M 키(소리 전체)·음악 끄기를 따라감
export function syncMusicMute() {
  if (!cur) { if (wanted && !silent()) playMusic(wanted); return; }
  if (silent()) cur.el.pause();
  else { cur.el.volume = cur.vol; cur.el.play().catch(() => {}); }
}
export function musicPlaying() { return !!cur && !cur.el.paused; }

function retry() {
  if (!wanted || silent()) return;
  if (cur && cur.el.paused) { const c = cur; c.el.play().then(() => fade(c.el, c.vol, MUSIC.fade)).catch(() => {}); }
  else if (!cur) playMusic(wanted);
}
// 손을 뗄 때(pointerup·touchend)·클릭·키 입력이 브라우저가 인정하는 '사용자 입력' — 재생될 때까지 매번 시도
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, retry, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) retry(); });
