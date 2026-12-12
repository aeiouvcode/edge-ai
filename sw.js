/* EDGE//AI service worker: network-first shell updates, offline fallback.
   Model files are cached separately by Transformers.js. */
const SHELL = 'edge-shell-v34';
const SHELL_URLS = ['./', './index.html', './chat-worker.js', './favicon.svg', './404.html', './vendor/transformers-4.3.0/transformers.min.js.gz'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_URLS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('edge-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === self.location.origin) {
    // Navigations/index are network-first so fixes are not trapped behind a stale shell.
    // Offline falls back to the last verified shell.
    if (e.request.mode === 'navigate' || /\/index\.html$/.test(url.pathname)) {
      /* GitHub Pages cannot send COOP/COEP, and without them the document is not cross-origin
         isolated, SharedArrayBuffer is unavailable, and onnxruntime-web runs one thread. Measured
         on this page: 2.7 tok/s single-threaded against 7.5-7.7 tok/s isolated on the same model,
         same prompt, same machine. lab/sw.js has patched these headers for months; the app now
         does too, because the difference is a 2.8x regression, not a nicety. */
      const withCOI = res => { try {
        const h = new Headers(res.headers);
        h.set('Cross-Origin-Opener-Policy', 'same-origin');
        h.set('Cross-Origin-Embedder-Policy', 'credentialless');
        return new Response(res.body, {status: res.status, statusText: res.statusText, headers: h});
      } catch(_) { return res; } };
      e.respondWith(fetch(e.request).then(res => {
        if (res.ok && (url.pathname.endsWith('/edge-ai/') || url.pathname.endsWith('/edge-ai/index.html'))) {const copy=res.clone(); caches.open(SHELL).then(c=>c.put('./index.html',copy));}
        return withCOI(res);
      }).catch(()=>{const path=url.pathname;return path.endsWith('/edge-ai/')||path.endsWith('/edge-ai/index.html')?caches.match('./index.html'):caches.match('./404.html');}));
    } else {
      e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(res=>{const copy=res.clone();caches.open(SHELL).then(c=>c.put(e.request,copy));return res;})));
    }
    return;
  }
  // Model downloads pass through; Transformers.js owns their browser cache.
});
