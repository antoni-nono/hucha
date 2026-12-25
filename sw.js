/* Service worker: permite abrir Hucha sin conexión.
   Estrategia "primero red": si hay internet siempre carga la última versión;
   si no, usa la copia guardada. */
const CACHE = 'hucha-v26';
const LIBS = 'hucha-lib-1';   // piezas de lib/: pesan mucho y llevan la versión en el nombre, así que se guardan aparte y no se vuelven a bajar
const LOCAL = 'hucha-local';   // nota que deja app.js en el móvil: los nombres de la meta y de los antojos, para los avisos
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
  const nota = d.tipo === 'cobro' || d.tipo === 'antojo'
    ? caches.open(LOCAL).then(c => c.match('./aviso-local.json')).then(r => (r ? r.json() : {})).catch(() => ({}))
    : Promise.resolve({});
  const texto = n => {
    if (d.tipo === 'cobro') return n.meta && `Hoy es día de cobro. ¿Pasas ya el ahorro para ${n.meta}?`;
    const a = (d.tipo === 'antojo' && n.antojos && n.antojos[d.dia]) || [];
    return a.length === 1 ? `Ya puedes decidir: ${a[0]}. ¿Todavía lo quieres?` : a.length ? `Ya puedes decidir sobre ${a.length} antojos. ¿Todavía los quieres?` : '';
  };
  const sinEmojis = s => String(s).replace(/\p{Extended_Pictographic}[\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}\p{Extended_Pictographic}]*/gu, '').replace(/ +/g, ' ').trim() || String(s);   // como en la app: los datos no cambian, solo lo que se enseña
  e.waitUntil(nota.then(n => self.registration.showNotification(d.title || 'Hucha', {
    body: sinEmojis(texto(n) || d.body || '¿Apuntamos lo de estos días? Con una captura basta'),
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: d.tipo === 'antojo' ? 'hucha-antojo' : 'hucha-aviso',   // si coinciden cobro y antojo, uno no tapa al otro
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
