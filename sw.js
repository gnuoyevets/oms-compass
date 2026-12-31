// OMS Compass offline cache.
// To publish an update: edit index.html, bump VERSION, push. Phones pick it up on next open.
const VERSION = 'compass-2026-12-30-v3.91.0';
const CORE = ['./', './index.html', './styles.css', './manifest.webmanifest',
  './apple-touch-icon.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  './handouts/', './handouts/v2.js', './handouts/data.js', './diagrams.js', './preop-scan.js'];

self.addEventListener('install', e => {
  // Let an existing encounter finish under its current worker. Activate after old tabs close.
  // Bust the HTTP disk cache so clean installs and updates always store fresh matching files.
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(CORE.map(u =>
    fetch(new Request(u, {cache: 'reload'})).then(r => {
      if (!r.ok) throw new Error('Precache failed: ' + u);
      return c.put(u, r);
    })
  ))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Read this worker's own versioned cache first so HTML and JS stay in lockstep while an update waits.
function fromOwnCache(key) {
  return caches.open(VERSION).then(c => c.match(key)).then(r => r || caches.match(key));
}

// Network first with a bounded timeout when a cached copy exists (prevents hanging on weak/stalled cellular).
// Cache writes stay wrapped in e.waitUntil so iOS WebKit finishes storing them.
// After a timeout, dependent scripts/styles immediately serve from the same versioned cache until a fetch succeeds.
let netSlowUntil = 0;
function netFirst(e, req, cacheKey, timeoutMs) {
  const net = fetch(req, {cache: 'no-cache'}).then(r => {
    if (!r.ok) throw new Error('Response not usable');
    netSlowUntil = 0;
    const copy = r.clone();
    e.waitUntil(caches.open(VERSION).then(c => c.put(cacheKey, copy)));
    return r;
  });
  return fromOwnCache(cacheKey).then(hit => {
    if (!hit) return net;
    if (Date.now() < netSlowUntil) {
      e.waitUntil(net.catch(() => {}));
      return hit;
    }
    return new Promise(resolve => {
      let done = false;
      const finish = r => { if (!done) { done = true; clearTimeout(t); resolve(r); } };
      const t = setTimeout(() => { netSlowUntil = Date.now() + 8000; e.waitUntil(net.catch(() => {})); finish(hit); }, timeoutMs);
      net.then(finish, () => finish(hit));
    });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App page: network first (fresh content when online), cache fallback offline.
  // Only the Compass page itself; /handouts/ is a separate page and must not overwrite it.
  // Paths come from the worker's own scope, so any host or folder works (not only /oms-compass/).
  const base = new URL(self.registration.scope).pathname;
  if (req.mode === 'navigate' && url.origin === self.location.origin && url.pathname === base + 'handouts') {
    e.respondWith(Response.redirect(new URL(base + 'handouts/' + url.search, self.location.origin).href, 302));
    return;
  }
  const isApp = url.origin === self.location.origin && (url.pathname === base || url.pathname === base + 'index.html');
  // Patient page: network first, its own cached copy offline (never the app's).
  const isHandouts = url.origin === self.location.origin && (url.pathname === base + 'handouts/' || url.pathname === base + 'handouts/index.html');
  if (req.mode === 'navigate' && isHandouts) {
    e.respondWith(netFirst(e, req, './handouts/', 2500));
    return;
  }
  if (req.mode === 'navigate' && !isApp) return; // other pages: plain network, browser cache rules
  if (req.mode === 'navigate') {
    e.respondWith(netFirst(e, req, './index.html', 2500));
    return;
  }

  // Own JS/CSS files (e.g. handouts/v2.js): network first so scripts stay in
  // lockstep with network-first HTML during updates; fall back to cache offline.
  const isCode = url.origin === self.location.origin && /\.(js|css)$/.test(url.pathname) && !url.pathname.endsWith('/sw.js');
  if (isCode) {
    e.respondWith(netFirst(e, req, req, 2500));
    return;
  }

  // Other own static files (icons, manifest): cache first, fill on first use.
  // No third-party requests: the app uses the phone's own fonts.
  if (url.origin === self.location.origin) {
    e.respondWith(fromOwnCache(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok) {
        const copy = r.clone();
        e.waitUntil(caches.open(VERSION).then(c => c.put(req, copy)));
      }
      return r;
    }).catch(() => new Response('', {status: 504, statusText: 'Offline'}))));
  }
  // Source links (PubMed, ADA, etc.) open normally and need a connection.
});
