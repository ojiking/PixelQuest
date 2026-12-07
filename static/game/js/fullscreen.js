// [fullscreen] 휴대폰 전체 화면 (2026-12-07 사용자 "꼭 위에 주소창 같은게 떠서 제대로된 전체창으로 못봐")
//  - 안드로이드 크롬: 화면을 처음 손가락으로 누를 때 전체 화면 + 가로 고정 (브라우저는 '누름' 안에서만 허락함)
//    일시정지 메뉴·타이틀 버튼으로 끄고 켬 (저장 pq_fs_off — 끄면 저절로 다시 켜지 않음)
//  - 아이폰: 브라우저가 전체 화면을 막아 둠 → '공유 → 홈 화면에 추가'로 연 아이콘만 전체 화면 (manifest.webmanifest·apple 메타)
//  - 홈 화면 아이콘으로 열었으면(standalone/fullscreen) 이미 전체 화면이라 아무것도 안 함
const root = document.documentElement;
const req = root.requestFullscreen || root.webkitRequestFullscreen;
export const FS_OK = !!req;                                   // 이 브라우저가 전체 화면을 허락하는지 (아이폰은 false)
export const IS_IOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// 홈 화면 아이콘으로 열었는지 — 처음 읽을 때 한 번만 봄 (크롬은 브라우저 전체 화면 중에도 display-mode: fullscreen이 맞다고 함)
const APP = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
export function isApp() { return APP; }
export function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement) || isApp(); }
function off() { try { return localStorage.getItem('pq_fs_off') === '1'; } catch { return false; } }
function setOff(v) { try { v ? localStorage.setItem('pq_fs_off', '1') : localStorage.removeItem('pq_fs_off'); } catch {} }

export function enterFull() {
  if (!FS_OK || isFull()) return;
  try {
    const p = req.call(root, { navigationUI: 'hide' });
    const lock = () => { try { screen.orientation?.lock?.('landscape')?.catch(() => {}); } catch {} };
    if (p && p.then) p.then(lock, () => {}); else lock();
  } catch {}
}
export function exitFull() {
  try { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {}); } catch {}
}
// 메뉴 버튼: 켜져 있으면 끄고(다시 저절로 켜지지 않게 기억), 꺼져 있으면 켬
export function toggleFull() {
  if (isFull()) { setOff(true); exitFull(); } else { setOff(false); enterFull(); }
}
// 메뉴 글씨 ('' = 이 기기에선 버튼을 안 보임)
export function fullLabel() {
  if (isApp()) return '';
  if (!FS_OK) return IS_IOS ? '전체 화면: 공유 → 홈 화면에 추가' : '';
  return isFull() ? '전체 화면 끄기' : '전체 화면';
}

// 휴대폰: 첫 터치(손을 뗄 때)마다 전체 화면 시도 — 사용자가 메뉴로 끈 뒤엔 하지 않음
export function setupFullscreen(isMobile) {
  if (!isMobile || !FS_OK) return;
  const tryIt = () => { if (!off() && !isFull()) enterFull(); };
  addEventListener('touchend', tryIt, { passive: true, capture: true });
  addEventListener('click', tryIt, { passive: true, capture: true });
  // 전체 화면에서 바뀌면 메뉴 글씨를 다시 그리도록 알림
  const ch = () => dispatchEvent(new Event('pqfullscreen'));
  document.addEventListener('fullscreenchange', ch); document.addEventListener('webkitfullscreenchange', ch);
}
