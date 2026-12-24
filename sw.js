/* Service worker: permite abrir Hucha sin conexión.
   Estrategia "primero red": si hay internet siempre carga la última versión;
   si no, usa la copia guardada. */
const CACHE = 'hucha-v23';
const LIBS = 'hucha-lib-1';   // piezas de lib/: pesan mucho y llevan la versión en el nombre, así que se guardan aparte y no se vuelven a bajar
const LOCAL = 'hucha-local';   // nota que deja app.js en el móvil: el nombre de la meta, para el aviso del día de cobro
const ASSETS = [
  './', './index.html', './styles.css', './app.js', './manifest.webmanifest',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![CACHE, LIBS, LOCAL].includes(k)).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith(new URL('./lib/', self.registration.scope).pathname)) {
    e.respondWith(caches.open(LIBS).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) await c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  e.respondWith(
    // cache: 'no-cache' → comprueba siempre con el servidor (evita quedarse con una versión vieja)
    fetch(e.request, { cache: 'no-cache' })
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});

/* Avisos: los manda el proceso diario de GitHub (.github/workflows/avisos.yml).
   iOS exige enseñar SIEMPRE una notificación por cada aviso recibido. */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  const meta = d.tipo === 'cobro'
    ? caches.open(LOCAL).then(c => c.match('./aviso-local.json')).then(r => (r ? r.json() : {})).then(j => j.meta || '').catch(() => '')
    : Promise.resolve('');
  e.waitUntil(meta.then(m => self.registration.showNotification(d.title || 'Hucha', {
    body: (m && `Hoy es día de cobro 💶 ¿Pasas ya el ahorro para ${m}?`) || d.body || '¿Apuntamos lo de estos días? Con una captura basta 📸',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: 'hucha-aviso',
    data: { url: './' },
  })));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => 'focus' in c);
    return open ? open.focus() : self.clients.openWindow(new URL('./', self.registration.scope).href);
  }));
});
