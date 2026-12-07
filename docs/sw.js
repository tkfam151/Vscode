// ClassCode's service worker: lets people install ClassCode on a phone, iPad
// or computer, and keeps working when school Wi-Fi drops.
//
// It never serves old copies while there is internet: every request goes to
// the network first, as usual. A copy of the site's own files (pages, code,
// the editor and Python) is kept as they load, and used only when the network
// can't be reached. Pages with no copy show a short "you're offline" message.

const CACHE = 'classcode-offline-v1';

const OFFLINE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline · ClassCode</title><body style="font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f4f6fb;color:#1c2333">
<div style="text-align:center;padding:24px"><div style="font-size:48px">📡</div><h1 style="font-size:22px">You're offline</h1>
<p style="color:#667089">ClassCode needs the internet. Check your connection, then try again.</p>
<button onclick="location.reload()" style="font:inherit;padding:10px 18px;border-radius:8px;border:0;background:#2563eb;color:#fff">Try again</button></div>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// the site's own files only: never other sites, the database, or anything but GET
const keep = (req) => {
  if (req.method !== 'GET') return false;
  const url = new URL(req.url);
  return url.origin === self.location.origin && !url.pathname.includes('/show/');
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (!keep(req)) return; // everything else: the browser as normal
  const page = req.mode === 'navigate';
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          // pages are kept once per address (without ?ws=...), so any workspace link opens offline
          const key = page ? new Request(new URL(req.url).pathname) : req;
          e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {}));
        }
        return res;
      })
      .catch(async () => {
        const c = await caches.open(CACHE);
        const hit = page ? await c.match(new URL(req.url).pathname) : (await c.match(req)) || (await c.match(req, { ignoreSearch: true }));
        if (hit) return hit;
        if (page) return new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        return Response.error();
      }),
  );
});
