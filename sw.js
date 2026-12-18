/* CardKit service worker (B2).
   - The app page: network first, cached copy when offline.
   - Libraries, fonts and their CSS: cache first.
   - Supabase (기기 연동) is never touched. */
const VERSION = 'ck-12.18-7';
const APP = 'cardkit-app-' + VERSION;
const LIBS = 'cardkit-libs-v1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];
const PRELOAD = [
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css',
  'https://hangeul.pstatic.net/hangeul_static/css/nanum-square-neo.css',
  'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=IBM+Plex+Sans+KR:wght@300;400;500;600;700&family=Noto+Serif+KR:wght@400;500;600;700;900&family=Black+Han+Sans&family=Nanum+Brush+Script&family=Nanum+Pen+Script&display=swap',
];
const LIB_HOSTS = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fastly.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'hangeul.pstatic.net'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const app = await caches.open(APP);
    await app.addAll(CORE).catch(() => {});
    const libs = await caches.open(LIBS);
    await Promise.all(PRELOAD.map(url => fetch(url, { mode: 'cors', credentials: 'omit' })
      .then(res => res.ok && libs.put(url, res)).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('cardkit-app-') && key !== APP) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('supabase')) return;           // never cache account traffic
  const sameOrigin = url.origin === self.location.origin;
  const isPage = req.mode === 'navigate' || (sameOrigin && (url.pathname.endsWith('/') || url.pathname.endsWith('.html')));
  if (isPage) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(APP)).put('./index.html', res.clone());
        return res;
      } catch {
        return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }
  if (LIB_HOSTS.includes(url.hostname) || sameOrigin) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') (await caches.open(sameOrigin ? APP : LIBS)).put(req, res.clone());
        return res;
      } catch {
        return Response.error();
      }
    })());
  }
});
