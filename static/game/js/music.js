// 배경 음악: config.js MUSIC.tracks의 곡을 HTMLAudio로 반복 재생 (효과음 음소거 M 키와 같은 설정을 따름)
// 브라우저는 사용자가 한 번 누르기 전에는 소리를 막으므로, 막히면 첫 입력 때 다시 재생
import { MUSIC } from './config.js';
import { isMuted } from './sfx.js';

let cur = null;            // { name, el, vol }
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
  wanted = name;
  const T = MUSIC.tracks[name];
  if (!T) return;
  if (cur?.name === name) { if (cur.el.paused && !isMuted()) cur.el.play().catch(() => {}); return; }
  stopMusic();
  const el = new Audio(T.src);
  el.loop = T.loop !== false; el.preload = 'auto'; el.volume = 0;
  cur = { name, el, vol: T.vol ?? .6 };
  if (isMuted()) return;
  el.play().then(() => fade(el, cur?.el === el ? cur.vol : 0, MUSIC.fade)).catch(() => {});   // 막히면 첫 입력에서 retry()
}

export function stopMusic(sec = MUSIC.fade) {
  wanted = null;
  if (!cur) return;
  const el = cur.el; cur = null;
  fade(el, 0, sec, () => { el.pause(); el.src = ''; });
}

// M 키(소리 끄기/켜기)를 따라감
export function syncMusicMute() {
  if (!cur) return;
  if (isMuted()) cur.el.pause();
  else { cur.el.volume = cur.vol; cur.el.play().catch(() => {}); }
}

function retry() {
  if (!wanted || isMuted()) return;
  if (cur && cur.el.paused) cur.el.play().then(() => fade(cur.el, cur.vol, MUSIC.fade)).catch(() => {});
  else if (!cur) playMusic(wanted);
}
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, retry, { passive: true });
