// 게임 인트로 컷신: PRESS START 뒤 픽셀 아트 컷이 천천히 움직이며 넘어가고, 아래에 자막이 타자기처럼 찍힘.
// 컷 목록·자막·시간은 config.js INTRO. 아무 키·클릭·터치로 바로 건너뜀. 음악은 인트로 곡(MUSIC.tracks.intro, main.js가 틂 — 게임 시작 때 멈춤)
import { INTRO } from './config.js';

// screen: 오버레이 요소, done: 끝나거나 건너뛰면 한 번 부름. 반환값 = { skip } (밖에서 Enter 등으로 건너뛸 때)
export function playIntro(screen, done) {
  screen.className = 'overlay introscr';
  screen.classList.remove('hidden');
  screen.innerHTML = `<div class="istage"></div><div class="iembers"></div><div class="ibar top"></div><div class="ibar bot"></div>
    <div class="icap"><span class="itext"></span><span class="icur">▌</span></div><div class="iskip">건너뛰기 ▶</div><div class="iflash"></div><div class="crt"></div>`;
  const stage = screen.querySelector('.istage'), text = screen.querySelector('.itext'), embers = screen.querySelector('.iembers'), flash = screen.querySelector('.iflash');
  let ended = false, timers = [], idx = -1, typing = null;
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const finish = () => {
    if (ended) return; ended = true;
    timers.forEach(clearTimeout); clearInterval(typing);
    removeEventListener('keydown', onKey, true); screen.removeEventListener('pointerup', onTap);
    done();
  };
  const onKey = e => { if (e.repeat) return; e.preventDefault(); e.stopPropagation(); finish(); };
  const onTap = () => finish();
  // 시작 버튼을 누른 그 입력이 곧바로 건너뛰기로 잡히지 않게 조금 뒤부터 받음
  later(() => { addEventListener('keydown', onKey, true); screen.addEventListener('pointerup', onTap); }, 350);

  // 불티: 아래에서 위로 흩날리는 작은 주황 점 (embers 효과가 있는 컷에서만 보임)
  for (let i = 0; i < INTRO.embers; i++) {
    const s = document.createElement('i');
    s.style.left = (Math.random() * 100).toFixed(1) + '%';
    s.style.animationDelay = (-Math.random() * 6).toFixed(2) + 's';
    s.style.animationDuration = (3 + Math.random() * 4).toFixed(2) + 's';
    const k = Math.random() < .3 ? 2 : 1; s.style.width = s.style.height = (3 * k) + 'px';
    embers.appendChild(s);
  }

  const show = i => {
    if (ended) return;
    if (i >= INTRO.cuts.length) { finish(); return; }
    idx = i;
    const c = INTRO.cuts[i], old = stage.querySelector('.icut');
    const el = document.createElement('div');
    el.className = 'icut';
    el.style.backgroundImage = `url(${c.img})`;
    const f = c.from ?? [1, 0, 0], t = c.to ?? [1.08, 0, 0];   // [배율, 가로 %, 세로 %] 천천히 당기거나 흘러감
    el.animate([{ transform: `scale(${f[0]}) translate(${f[1]}%, ${f[2]}%)` }, { transform: `scale(${t[0]}) translate(${t[1]}%, ${t[2]}%)` }],
      { duration: c.dur * 1000 + INTRO.fade * 1000, easing: 'linear', fill: 'forwards' });
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: INTRO.fade * 1000, fill: 'forwards' });
    stage.appendChild(el);
    if (old) { old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: INTRO.fade * 1000, fill: 'forwards' }); later(() => old.remove(), INTRO.fade * 1000 + 50); }
    if (c.shake) { el.classList.add('ishake'); }
    embers.classList.toggle('on', !!c.embers);
    // 자막: 컷이 나타난 뒤 한 글자씩
    clearInterval(typing); text.textContent = '';
    const chars = [...(c.text ?? '')];
    let n = 0;
    later(() => { typing = setInterval(() => { if (n >= chars.length) { clearInterval(typing); return; } text.textContent += chars[n++]; }, INTRO.typeMs); }, INTRO.textDelay * 1000);
    if (c.flash) later(() => { flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }, (c.dur - .25) * 1000);   // 마지막 컷: 번쩍 → 게임 시작
    later(() => show(i + 1), c.dur * 1000);
  };
  show(0);
  return { skip: finish, get cut() { return idx; } };
}
