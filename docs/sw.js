// ClassCode's service worker: lets people install ClassCode on a phone, iPad
// or computer. It never serves old copies of the site: everything comes from
// the network as usual, and only when there is no internet at all does a page
// show a short "you're offline" message instead of the browser's error.

const OFFLINE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline · ClassCode</title><body style="font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f4f6fb;color:#1c2333">
<div style="text-align:center;padding:24px"><div style="font-size:48px">📡</div><h1 style="font-size:22px">You're offline</h1>
<p style="color:#667089">ClassCode needs the internet. Check your connection, then try again.</p>
<button onclick="location.reload()" style="font:inherit;padding:10px 18px;border-radius:8px;border:0;background:#2563eb;color:#fff">Try again</button></div>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return; // everything else: the browser as normal
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
