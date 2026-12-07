// 모바일 터치 조작: 휴대폰/태블릿(마우스 호버가 없고 손가락이 주 입력인 기기)에서만 표시
// 버튼은 키보드 이벤트를 흉내 내서 기존 입력 처리(Input, 메뉴 단축키)를 그대로 사용
// [uipulp] 2026-12-07 느와르 펄프 개편:
//  - 조작부(#touch)는 16:9 게임 화면(#stage) 밖, 화면 전체(body)에 붙임 → 넓은 휴대폰의 양옆 검은 띠까지 써서 게임을 덜 가림
//    (게임 화면 비율·카메라는 그대로 — 화면 비율을 넓히면 viewHalf·전투 구역·등장 자리·배경 배치가 모두 바뀌므로 하지 않음)
//  - 떠다니는 조이스틱: 화면 왼쪽 약 40% 어디를 눌러도 그 자리가 중심 (애플 HIG), 떼면 제자리. 조이스틱은 화면을 덮지 않고
//    창(window)의 pointerdown을 받아서 시작하므로 무기방 옵션·무적 버튼 같은 다른 버튼을 가리지 않음
//  - 버튼은 공격(가장 큼) 둘레의 엄지 호(점프·대쉬·줍기, 바깥 줄 전술) — 크기·자리는 ui_mobile.css

export const IS_MOBILE = matchMedia('(hover: none) and (pointer: coarse)').matches;

// 조이스틱 수치
const STICK = {
  zoneW: 0.40,      // 화면 왼쪽 이 비율 안에서 누르면 조이스틱 시작
  zoneTop: 0.20,    // 화면 위쪽 이 비율은 빼둠 (체력바·무적 버튼·무기방 옵션 자리)
  reach: 0.42,      // 손잡이가 움직이는 반지름 = 바탕 지름 × 이 값
  dead: 0.14,       // 가운데 무시 구간 (반지름 비율)
};
// 누르면 떨림(지원하는 기기만, ms) — 일시정지는 없음
const BUZZ = { KeyJ: 8, KeyK: 6, KeyL: 6, KeyI: 6, KeyT: 5 };
// 다른 화면 요소(버튼·창) 위에서 누르면 조이스틱을 시작하지 않음
const NOT_STICK = 'button, a, input, select, textarea, label, .btn, .tb, #labui, #hubui, .overlay, [data-act], [data-lab], [data-open]';

function sendKey(type, code) {
  window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
}

export function setupTouch(stage, input) {
  if (!IS_MOBILE) return null;
  document.documentElement.classList.add('mobile');

  const root = document.createElement('div');
  root.id = 'touch';
  root.className = 'hidden';
  root.innerHTML = `
    <div id="stick-zone"></div>
    <div id="stick-base"><div id="stick-knob"></div><div id="stick-cap"></div></div>
    <div id="tbtns">
      <button class="tb tb-atk" data-key="KeyJ">공격</button>
      <button class="tb tb-jump" data-key="KeyK">점프</button>
      <button class="tb tb-grab" data-key="KeyL" id="tb-grab">줍기</button>
      <button class="tb tb-dash" data-key="KeyI">대쉬</button>
      <button class="tb tb-tac" data-key="KeyT">전술</button>
    </div>
    <button class="tb tb-pause" data-key="Escape" aria-label="일시정지"><i></i><i></i></button>`;
  document.body.appendChild(root);   // 게임 화면(#stage) 밖 — 양옆·위아래 검은 띠까지 씀

  const rotate = document.createElement('div');
  rotate.id = 'rotate';
  rotate.innerHTML = '<div class="rot-ico"><i></i></div><p class="rot-t">화면을 가로로 돌려주세요</p><p class="rot-s">트리플 골든 드래곤 · 가로 화면 전용</p>';
  document.body.appendChild(rotate);

  // ---------------- 버튼 (여러 손가락 동시 입력 지원)
  for (const b of root.querySelectorAll('[data-key]')) {
    const code = b.dataset.key;
    let pid = null;
    const release = () => {
      if (pid === null) return;
      pid = null;
      b.classList.remove('on');
      sendKey('keyup', code);
    };
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (pid !== null) return;
      pid = e.pointerId;
      try { b.setPointerCapture(e.pointerId); } catch { /* 캡처 미지원 */ }
      b.classList.add('on');
      sendKey('keydown', code);
      if (BUZZ[code] && typeof navigator.vibrate === 'function') { try { navigator.vibrate(BUZZ[code]); } catch { /* 떨림 미지원 */ } }
    });
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
  }

  // ---------------- 떠다니는 조이스틱 (엄지를 댄 곳이 중심, 떼면 왼쪽 아래 제자리)
  const base = root.querySelector('#stick-base');
  const knob = root.querySelector('#stick-knob');
  const cap = root.querySelector('#stick-cap');
  let sid = null, cx = 0, cy = 0;
  const radius = () => base.offsetWidth * STICK.reach;
  const setKnob = (dx, dy) => { knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; };
  const resetStick = () => {
    sid = null;
    input.touchX = 0; input.touchZ = 0;
    base.classList.remove('active');
    base.style.left = ''; base.style.top = '';
    setKnob(0, 0);
  };
  const inZone = e => e.clientX < innerWidth * STICK.zoneW && e.clientY > innerHeight * STICK.zoneTop;
  addEventListener('pointerdown', e => {
    if (sid !== null || root.classList.contains('hidden') || e.button > 0) return;
    if (!inZone(e) || (e.target instanceof Element && e.target.closest(NOT_STICK))) return;
    e.preventDefault();
    sid = e.pointerId;
    cx = e.clientX; cy = e.clientY;
    base.style.left = cx + 'px';
    base.style.top = cy + 'px';
    base.classList.add('active');
    setKnob(0, 0);
  });
  addEventListener('pointermove', e => {
    if (e.pointerId !== sid) return;
    e.preventDefault();
    const R = radius();
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = dx / len * R; dy = dy / len * R; }
    setKnob(dx, dy);
    const n = Math.min(1, len / R);
    const mag = n < STICK.dead ? 0 : (n - STICK.dead) / (1 - STICK.dead);
    input.touchX = len ? dx / Math.hypot(dx, dy) * mag : 0;
    input.touchZ = len ? dy / Math.hypot(dx, dy) * mag : 0;
  }, { passive: false });
  const up = e => { if (e.pointerId === sid) resetStick(); };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  addEventListener('blur', () => { if (sid !== null) resetStick(); });

  // 길게 눌러서 뜨는 메뉴·확대 방지
  stage.addEventListener('contextmenu', e => e.preventDefault());
  root.addEventListener('contextmenu', e => e.preventDefault());

  // 보너스 스테이지에서 조이스틱이 하는 일 (작은 안내 글씨)
  const CAPS = { car: '↕ 차선 · ▶ 가속 · ◀ 감속', bike: '◀▶ 좌우 · ▲ 가속 · ▼ 감속' };

  return {
    show(on) { root.classList.toggle('hidden', !on); if (!on) resetStick(); },
    // 보너스 스테이지(운전): 버튼 숨김, 조이스틱 = 핸들·가속·감속 / [bikeclimb] 오토바이: 공격 = 샷건 · 점프 · 줍기 자리 = 도발 (대쉬·전술 숨김)
    setDriving(on, kind) {
      const car = !!on && kind !== 'bike', bike = !!on && kind === 'bike';
      root.classList.toggle('driving', car); root.classList.toggle('riding', bike);
      const t = car ? CAPS.car : bike ? CAPS.bike : '';
      if (cap.textContent !== t) cap.textContent = t;
      const g = root.querySelector('#tb-grab'); if (bike && g.textContent !== '도발') g.textContent = '도발';
    },
    setGrabLabel(text) { if (root.classList.contains('riding')) return; const g = root.querySelector('#tb-grab'); if (g.textContent !== text) g.textContent = text; },
  };
}
