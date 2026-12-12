/* TEMPORARY probe, not part of the product.
   GitHub Pages cannot send COOP/COEP, so this worker patches them onto navigation responses
   the same way lab/sw.js does. It exists to answer one question: with the app page isolated,
   what does the console say when a model load fails? Delete this file when the question is
   answered; it is registered only by hand from the console, never by the app. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const req = event.request;
  /* The worker script needs its own policy headers: a dedicated worker's policy container comes from
     its response, and a same-origin script with no CORP under a COEP-isolated document is the shape
     that fails to start with an empty error event. */
  if (req.url.endsWith('/chat-worker.js')) {
    event.respondWith((async () => {
      const res = await fetch(req);
      const h = new Headers(res.headers);
      h.set('Cross-Origin-Resource-Policy', 'same-origin');
      h.set('Cross-Origin-Embedder-Policy', 'credentialless');
      h.set('Cross-Origin-Opener-Policy', 'same-origin');
      return new Response(res.body, {status: res.status, statusText: res.statusText, headers: h});
    })());
    return;
  }
  if (req.mode !== 'navigate') return;
  event.respondWith((async () => {
    const res = await fetch(req);
    const headers = new Headers(res.headers);
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
    return new Response(res.body, {status: res.status, statusText: res.statusText, headers});
  })());
});
