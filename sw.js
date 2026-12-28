/* Dietz Motorbaukasten: haelt das Tool offline bereit */
const LAGER = 'motorbaukasten-1';
const SEITE = new URL('Dietz_Motorbaukasten.html', self.registration.scope).href;
const SYMBOL = new URL('symbol.png', self.registration.scope).href;

const marke = r => r && (r.headers.get('etag') || r.headers.get('last-modified'));

async function holen() {
  const r = await fetch(SEITE, { cache: 'no-cache' });
  if (!r.ok) throw new Error('Status ' + r.status);
  const c = await caches.open(LAGER);
  await c.put(SEITE, r.clone());
  return r;
}

async function auffrischen() {
  const c = await caches.open(LAGER);
  const alt = marke(await c.match(SEITE));
  const kopf = await fetch(SEITE, { method: 'HEAD', cache: 'no-store' });
  if (!kopf.ok || (alt && marke(kopf) === alt)) return;
  await holen();
  for (const k of await self.clients.matchAll({ type: 'window' })) k.postMessage('neue-version');
}

self.addEventListener('install', e => e.waitUntil((async () => {
  await holen();
  const c = await caches.open(LAGER);
  await c.add(SYMBOL).catch(() => {});
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('motorbaukasten-') && k !== LAGER) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.searchParams.has('pruef')) return;
  const adresse = u.origin + u.pathname;
  if (adresse === SYMBOL) {
    e.respondWith(caches.match(SYMBOL).then(r => r || fetch(e.request)));
    return;
  }
  if (adresse !== SEITE || e.request.mode !== 'navigate') return;
  e.respondWith((async () => {
    const lager = await (await caches.open(LAGER)).match(SEITE);
    /* Adresse mit Zusatz (?v=...): bewusst die neueste Version holen */
    if (u.search || !lager) {
      try { return await holen(); } catch (f) { if (lager) return lager; throw f; }
    }
    return lager;
  })());
});

/* Die Seite fragt nach, sobald sie geladen ist */
self.addEventListener('message', e => {
  if (e.data === 'pruefen') e.waitUntil(auffrischen().catch(() => {}));
});
