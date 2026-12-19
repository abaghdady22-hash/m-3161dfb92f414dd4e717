/* Expense Tracking — offline shell.
   The app itself lives in index.html, so caching the shell is what makes it open with
   no network at all. Two rules keep it from getting stuck on an old build:
   the page is fetched from the network first whenever there is one, and the page also
   asks the server for its own file on every visit to notice a newer build. */
const CACHE = 'expense-tracking-v126';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-512-maskable.png', './doodles.png', './money.png'];

self.addEventListener('install', e => {
    e.waitUntil((async () => {
        const c = await caches.open(CACHE);
        // Each file on its own: a missing picture must not stop the app being cached.
        await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => undefined)));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', e => {
    e.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET') return;
    let url;
    try { url = new URL(req.url); } catch { return; }
    if (url.origin !== self.location.origin) return;

    // The page: the network when there is one, so a new build always shows up; the cached
    // shell when there is not.
    if (req.mode === 'navigate') {
        e.respondWith((async () => {
            const c = await caches.open(CACHE);
            try {
                const fresh = await fetch(req, { cache: 'no-store' });
                if (fresh && fresh.ok) c.put('./index.html', fresh.clone()).catch(() => undefined);
                return fresh;
            } catch {
                const hit = (await c.match(req)) || (await c.match('./index.html')) || (await c.match('./'));
                if (hit) return hit;
                return new Response('<!doctype html><meta charset="utf-8"><title>Expense Tracking</title><p style="font:16px system-ui;padding:24px;text-align:center">مفيش نت ومفيش نسخة محفوظة. افتح التطبيق مرة والنت شغال.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
            }
        })());
        return;
    }

    // A request marked ?net=1 is the app asking the server a question (is there a newer build?),
    // so it must never be answered from the saved copy: offline it has to fail, not lie.
    if (url.searchParams.has('net')) return;

    // Everything else: the saved copy straight away, refreshed quietly in the background.
    e.respondWith((async () => {
        const c = await caches.open(CACHE);
        const cached = await c.match(req);
        const net = fetch(req).then(r => {
            if (r && r.ok) c.put(req, r.clone()).catch(() => undefined);
            return r;
        }).catch(() => undefined);
        return cached || (await net) || new Response('', { status: 504 });
    })());
});
