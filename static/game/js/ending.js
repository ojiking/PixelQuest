// [ending] 엔딩 컷신 (2026-12-06 사용자 설정): 트리플 골든 드래곤을 쓰러뜨린 뒤 — 공통 3컷 → 데려온 동료에 따라 갈림 → 큰 영어 글씨 카드 → 짧은 스텝롤
//  컷·자막·스텝롤은 config.js ENDING, 그림 img/ending/ (docs/art/ending/generate.sh). 모양은 인트로(intro.js·style.css .introscr)를 그대로 빌림
//  조작: 아무 키·클릭 = 자막을 바로 다 보이기 → 다음 자막 → 다음 컷 (안 눌러도 시간이 되면 넘어감), Esc = 큰 글씨 카드로 건너뜀
//   카드: minCard초 뒤 아무 키 = 스텝롤 / 스텝롤: 다 올라가거나 아무 키 = 끝 (done 한 번)
import { ENDING as E } from './config.js';

// branch: 'pearl' | 'scorpion' — 반환값 { skip, get step } (테스트가 어디쯤인지 봄)
export function playEnding(screen, branch, done) {
  const B = E[branch] ?? E.pearl;
  return playCore(screen, [...E.common, ...B.cuts], B, done);
}
// [chcuts] 챕터 시작 컷신: 엔딩과 같은 재생기에서 큰 글씨 카드·스텝롤만 뺌 (마지막 컷 뒤·Esc = 끝)
export function playCuts(screen, cuts, done) { return playCore(screen, cuts, null, done); }
function playCore(screen, cuts, B, done) {
  screen.className = 'overlay introscr endscr';
  screen.classList.remove('hidden');
  screen.innerHTML = `<div class="istage"></div><div class="iembers"></div><div class="ibar top"></div><div class="ibar bot"></div>
    <div class="icap"><span class="iwho"></span><span class="itext"></span><span class="icur">▌</span></div><div class="iskip">Esc 건너뛰기 · 아무 키 다음 ▶</div>
    <div class="endcard hidden"><h1 class="happy ${B?.card.cls ?? ''}"></h1><p class="endmore dim hidden">아무 키나 누르세요 ▶</p></div>
    <div class="staffroll hidden"><div class="sr"></div></div><div class="iflash"></div><div class="crt"></div>`;
  const $ = q => screen.querySelector(q);
  const stage = $('.istage'), text = $('.itext'), who = $('.iwho'), embers = $('.iembers'), flash = $('.iflash'), cap = $('.icap');
  let ended = false, timers = [], typing = null, step = 'cut', ci = -1, li = -1, cardReady = false, lineDone = true;
  const later = (f, ms) => { const id = setTimeout(f, ms); timers.push(id); return id; };
  const clearAll = () => { timers.forEach(clearTimeout); timers = []; clearInterval(typing); };
  const finish = () => {
    if (ended) return; ended = true; clearAll();
    removeEventListener('keydown', onKey, true); screen.removeEventListener('pointerup', onTap);
    done();
  };
  // 불티 (인트로와 같음)
  for (let i = 0; i < 40; i++) {
    const s = document.createElement('i');
    s.style.left = (Math.random() * 100).toFixed(1) + '%';
    s.style.animationDelay = (-Math.random() * 6).toFixed(2) + 's';
    s.style.animationDuration = (3 + Math.random() * 4).toFixed(2) + 's';
    s.style.width = s.style.height = (Math.random() < .3 ? 6 : 3) + 'px';
    embers.appendChild(s);
  }
  const showImg = (img, c = {}) => {
    const old = stage.querySelector('.icut'), el = document.createElement('div');
    el.className = 'icut'; el.style.backgroundImage = `url(${img})`;
    if (c.lift) { el.style.top = `-${c.lift}vh`; el.style.bottom = `${c.lift}vh`; }   // [trueend] 그림 상자를 위로 올림 — 아래 자막 띠에 그림 아래쪽이 가리지 않게 (위로는 빈 하늘이 잘림)
    const f = c.from ?? [1, 0, 0], t = c.to ?? [1.06, 0, 0], ms = (c.dur ?? 8) * 1000 + E.fade * 1000 + 6000;
    el.animate([{ transform: `scale(${f[0]}) translate(${f[1]}%, ${f[2]}%)` }, { transform: `scale(${t[0]}) translate(${t[1]}%, ${t[2]}%)` }], { duration: ms, easing: 'linear', fill: 'forwards' });
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: E.fade * 1000, fill: 'forwards' });
    stage.appendChild(el);
    if (old) { old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: E.fade * 1000, fill: 'forwards' }); setTimeout(() => old.remove(), E.fade * 1000 + 50); }
  };
  // 자막 한 줄: [말한 사람, 글] — 사람 이름이 있으면 따옴표
  const typeLine = (line, then) => {
    clearInterval(typing);
    const [w, t] = line, chars = [...(w ? `“${t}”` : t)];
    who.textContent = w ? w : ''; who.classList.toggle('on', !!w);
    cap.classList.toggle('talk', !!w);
    text.textContent = ''; lineDone = false;
    let n = 0;
    typing = setInterval(() => {
      if (n >= chars.length) { clearInterval(typing); lineDone = true; then?.(); return; }
      text.textContent += chars[n++];
    }, E.typeMs);
    typeLine.full = () => { clearInterval(typing); text.textContent = chars.join(''); lineDone = true; then?.(); };
  };
  let autoT = null;
  const nextLine = () => {
    clearTimeout(autoT);
    const c = cuts[ci];
    li++;
    if (li >= c.lines.length) { nextCut(); return; }
    // 한 줄을 다 찍으면 lineGap 뒤(마지막 줄이면 남은 컷 시간 뒤) 저절로 다음
    typeLine(c.lines[li], () => { const last = li >= c.lines.length - 1; autoT = later(nextLine, (last ? Math.max(E.lineGap, c.restT ?? 1.6) : E.lineGap) * 1000 + 600); });
  };
  const nextCut = () => {
    clearTimeout(autoT);
    ci++;
    if (ci >= cuts.length) { B ? showCard() : finish(); return; }
    const c = cuts[ci];
    // 컷에 머무는 시간 = 정해 둔 dur에서 글자 찍는 시간을 뺀 나머지 (마지막 줄 뒤 쉼)
    const chars = c.lines.reduce((s, [w, t]) => s + [...t].length + (w ? 2 : 0), 0);
    c.restT = Math.max(1.2, c.dur - E.textDelay - chars * E.typeMs / 1000 - (c.lines.length - 1) * E.lineGap);
    showImg(c.img, c);
    embers.classList.toggle('on', !!c.embers);
    if (c.flash) { flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }   // [chcuts] 번쩍 나타나는 컷
    text.textContent = ''; who.textContent = ''; who.classList.remove('on');
    li = -1; lineDone = true;
    autoT = later(nextLine, E.textDelay * 1000);
  };
  const showCard = () => {
    clearAll(); step = 'card';
    cap.classList.add('hidden'); embers.classList.add('on');
    showImg(B.card.img, { from: B.card.from ?? [1.12, 0, 2], to: B.card.to ?? [1.0, 0, 0], dur: 10 });   // [trueend] 갈래마다 카드 확대·이동을 바꿀 수 있음
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    const card = $('.endcard'), h = card.querySelector('h1');
    later(() => { card.classList.remove('hidden'); h.textContent = B.card.title; h.classList.add('go'); }, 500);
    later(() => { cardReady = true; card.querySelector('.endmore').classList.remove('hidden'); }, E.minCard * 1000 + 500);
  };
  const showRoll = () => {
    clearAll(); step = 'roll';
    $('.endcard').classList.add('hidden');
    const sr = $('.staffroll'), box = sr.querySelector('.sr');
    box.innerHTML = E.staff.map(([a, b]) => b ? `<div class="srow"><span>${a}</span><b>${b}</b></div>` : `<div class="stitle">${a || '&nbsp;'}</div>`).join('');
    sr.classList.remove('hidden');
    box.animate([{ transform: 'translateY(100vh)' }, { transform: 'translateY(-100%)' }], { duration: E.roll * 1000, easing: 'linear', fill: 'forwards' });
    later(finish, E.roll * 1000 + 300);
  };
  const advance = () => {
    if (step === 'cut') {
      if (ci < 0) return;
      if (!lineDone && typeLine.full) { typeLine.full(); return; }   // 찍는 중 → 바로 다 보이기
      clearTimeout(autoT); nextLine();
    } else if (step === 'card') { if (cardReady) showRoll(); }
    else if (step === 'roll') finish();
  };
  const onKey = e => {
    if (e.repeat) return; e.preventDefault(); e.stopPropagation();
    if (e.code === 'Escape' && step === 'cut') { B ? showCard() : finish(); return; }
    advance();
  };
  const onTap = () => advance();
  later(() => { addEventListener('keydown', onKey, true); screen.addEventListener('pointerup', onTap); }, 400);   // 결과 화면을 넘긴 그 키가 바로 건너뛰기로 잡히지 않게
  nextCut();
  return { skip: finish, advance, get step() { return step; }, get cut() { return ci; } };
}

// 그림을 미리 받아 둠 (main.js — 용을 쓰러뜨린 순간). 다 받았으면 true
export function preloadEnding(branch) {
  const B = E[branch] ?? E.pearl;
  return preloadImgs([...E.common, ...B.cuts].map(c => c.img).concat(B.card.img));
}
export function preloadImgs(list) {
  return Promise.all(list.map(src => new Promise(res => { const im = new Image(); im.onload = () => res(true); im.onerror = () => res(false); im.src = src; })));
}
