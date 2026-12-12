// [webpolish] 서비스 워커 — 한 번 받은 파일을 기기에 저장해 두고 다시 올 때 바로 씀 (2026-12-12 사용자 "로딩 개선 … 네 말대로 적용해")
//  · 프로그램(js·css·html·webmanifest) = 인터넷 먼저 → 늘 최신, 인터넷이 없으면 저장본 (새 버전을 올리면 바로 반영)
//  · 소리·그림·글꼴 = 저장본 먼저 → 바로 뜸. 6시간마다 한 번 서버에 '바뀌었나?'만 물어(If-None-Match → 304면 그대로) 바뀐 파일만 다시 받음
//  · 음악은 브라우저가 조각(Range)으로 달라고 함 → 저장본에서 그 조각을 잘라 줌(206). 저장본이 없으면 통째로 받아 저장한 뒤 조각을 줌
//  등록은 main.js(github.io 같은 https 사이트에서만 — 내 컴퓨터 localhost·자동 테스트는 안 함, ?sw=0이면 끄고 지움)
const CACHE = 'tgd-v1';                 // 저장 방식을 바꿀 때만 올림 (파일이 바뀐 건 6시간 확인이 알아서 받음)
const CHECK = 6 * 3600 * 1000;          // 저장본이 바뀌었는지 서버에 묻는 간격
const CODE = /\.(js|mjs|css|html|webmanifest)$|\/$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);   // 예전 방식 저장본 지움
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (CODE.test(url.pathname)) e.respondWith(networkFirst(req));
  else e.respondWith(cacheFirst(req, e));
});

const keyOf = req => new Request(req.url, { method: 'GET' });   // 조각 요청도 같은 저장본을 찾게 (헤더 없이)

async function networkFirst(req) {
  const c = await caches.open(CACHE);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(keyOf(req), r.clone());
    return r;
  } catch (err) {
    const hit = await c.match(keyOf(req), { ignoreSearch: false }) ?? await c.match(keyOf(req), { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

// 저장본에 '저장한 시각'을 붙여 둠
async function store(c, key, r) {
  const body = await r.blob(), h = new Headers(r.headers);
  h.set('x-sw-at', String(Date.now()));
  h.delete('content-encoding'); h.set('content-length', String(body.size));
  const keep = new Response(body, { status: 200, statusText: 'OK', headers: h });
  await c.put(key, keep.clone());
  return keep;
}

async function cacheFirst(req, ev) {
  const c = await caches.open(CACHE), key = keyOf(req);
  let hit = await c.match(key);
  if (!hit) {
    const r = await fetch(key);            // 조각 요청이라도 통째로 받음 (한 번만)
    if (!r.ok || r.status !== 200) return r;
    hit = await store(c, key, r);
  } else if (Date.now() - +(hit.headers.get('x-sw-at') || 0) > CHECK) {
    ev.waitUntil(recheck(c, key, hit.clone()));
  }
  return req.headers.has('range') ? slice(hit, req.headers.get('range')) : hit;
}

// 바뀌었으면 새로 받아 저장, 아니면 확인 시각만 고침
async function recheck(c, key, hit) {
  try {
    const tag = hit.headers.get('etag'), mod = hit.headers.get('last-modified'), h = {};
    if (tag) h['If-None-Match'] = tag; else if (mod) h['If-Modified-Since'] = mod;
    const r = await fetch(key.url, { headers: h, cache: 'no-store' });
    if (r.status === 304) await store(c, key, new Response(await hit.blob(), { headers: hit.headers }));
    else if (r.ok) await store(c, key, r);
  } catch { /* 인터넷 없음 — 저장본 그대로 */ }
}

// 음악 조각: "bytes=시작-끝"만큼 잘라 206으로
async function slice(resp, range) {
  const blob = await resp.blob(), n = blob.size, m = /bytes=(\d*)-(\d*)/.exec(range || '');
  let a = m && m[1] !== '' ? +m[1] : 0, b = m && m[2] !== '' ? +m[2] : n - 1;
  if (m && m[1] === '' && m[2] !== '') { a = Math.max(0, n - +m[2]); b = n - 1; }   // "bytes=-500" = 끝에서 500
  b = Math.min(b, n - 1);
  if (a >= n || a > b) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  const h = new Headers(resp.headers);
  h.set('Content-Range', `bytes ${a}-${b}/${n}`); h.set('Content-Length', String(b - a + 1)); h.set('Accept-Ranges', 'bytes');
  return new Response(blob.slice(a, b + 1), { status: 206, statusText: 'Partial Content', headers: h });
}
