// ============================================================
// SERVICE WORKER — Renuevo Music App
// Estrategia: network-first + auto-reload al actualizar
// ============================================================

const CACHE_NAME = 'renuevo-v4';
// Lo que llega por «Compartir», hasta que /recibir lo lee. Los mismos nombres están en src/lib/incoming.ts.
const SHARE_CACHE = 'renuevo-compartido';
// Las canciones con sus instrumentos separados. El nombre está también en src/lib/sing/video/video.worker.ts.
const STEMS_CACHE = 'renuevo-pistas';
const SHARE_KEY = '/recibir/compartido';
// «Tocar» abre sin internet. La copia es una sola: la canción y el servicio van en la dirección y los lee la página.
const PLAY_PAGE = '/tocar';
const PLAY_WAIT = 4000;

// Instalación: activar inmediatamente sin esperar tabs cerradas
self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(CACHE_NAME).then((cache) => cache.addAll(['/offline'])),
      savePlayPage().catch(() => {}), // si no se puede ahora, la pide la pantalla del servicio
    ]),
  );
  // Forzar activación inmediata del nuevo SW sin esperar
  self.skipWaiting();
});

// Activación: limpiar caches viejos y tomar control de todos los clientes
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME && k !== SHARE_CACHE && k !== STEMS_CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()) // tomar control inmediato
      .then(() => {
        // Avisar a todas las pestañas abiertas que hay una versión nueva → recargan
        return self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
      })
      .then((clients) => {
        clients.forEach((client) => client.postMessage({ type: 'SW_UPDATED' }));
      }),
  );
});

async function receiveShare(request) {
  const form = await request.formData();
  const field = (name) => String(form.get(name) || '');
  const shared = { text: field('text'), url: field('url') || null, title: field('title') || null };
  const cache = await caches.open(SHARE_CACHE);
  await cache.put(SHARE_KEY, new Response(JSON.stringify(shared)));
  return Response.redirect('/recibir', 303);
}

/** Guarda «Tocar» y los archivos que nombra. */
async function savePlayPage() {
  const cache = await caches.open(CACHE_NAME);
  const page = await fetch(PLAY_PAGE, { cache: 'no-cache' });
  if (!page.ok || page.redirected) return;
  const html = await page.clone().text();
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g));
  await Promise.all(
    [...files].map(async (file) => {
      if (await cache.match(file)) return;
      const response = await fetch(file);
      if (!response.ok) throw new Error(`No se pudo guardar ${file}`);
      await cache.put(file, response);
    }),
  );
  // Al final: si faltó algo, sigue valiendo la copia anterior, que está completa.
  await cache.put(PLAY_PAGE, page);
}

/** La de la red. Sin red, o si tarda, la copia. */
async function openPlayPage(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(PLAY_PAGE);
  if (!saved) return fetch(request);
  return Promise.race([
    fetch(request).then(
      (response) => (response.status >= 500 ? saved : response),
      () => saved,
    ),
    new Promise((resolve) => setTimeout(resolve, PLAY_WAIT, saved)),
  ]);
}

/** Los archivos de una versión no cambian nunca: el que ya está no se vuelve a pedir. */
async function openStatic(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request, { ignoreSearch: true });
  if (saved && (saved.headers.get('cache-control') || '').includes('immutable')) return saved;
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone()).catch(() => {});
    return response.ok || !saved ? response : saved;
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

/**
 * El programa de un hilo. Va en una respuesta nueva, sin dirección: la copia guardada trae la del primer hilo que la pidió, y lo que va
 * después del # dice qué programa abrir. Con la misma, todos los hilos abrirían el primero.
 */
async function openWorker(request) {
  const { body, status, headers } = await openStatic(request);
  return new Response(body, { status, headers });
}

/** Las notas del piano no cambian: la que ya está no se vuelve a pedir, y se puede cantar sin internet. */
async function openPiano(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'GUARDAR_TOCAR') event.waitUntil(savePlayPage().catch(() => {}));
});

// Fetch: network-first para el mismo origen, dejar pasar lo externo
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/recibir') {
    event.respondWith(receiveShare(event.request));
    return;
  }
  if (event.request.method !== 'GET') return;

  // Dejar pasar Supabase, YouTube, APIs externas sin tocar
  if (url.origin !== self.location.origin) return;

  // Las versiones de La Cuerda se eligen en el momento: no quedan guardadas en el teléfono.
  if (url.pathname === '/api/lacuerda') return;

  if (url.pathname === PLAY_PAGE) {
    // Los datos con los que Next pasa de una pantalla a otra no son la página. Van directo a la red, y si fallan Next
    // abre la página entera.
    if (url.searchParams.has('_rsc') || event.request.headers.get('RSC')) return;
    event.respondWith(openPlayPage(event.request));
    return;
  }
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(event.request.destination === 'worker' ? openWorker(event.request) : openStatic(event.request));
    return;
  }
  if (url.pathname.startsWith('/piano/')) {
    event.respondWith(openPiano(event.request));
    return;
  }

  // Para navegación (HTML), siempre red primero — offline muestra página vacante
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Guardar en caché solo respuestas válidas de mismo origen
        if (response.ok) {
          const clone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});

// ============================================================
// PUSH NOTIFICATIONS
// ============================================================
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data;
  try {
    data = event.data.json();
  } catch {
    data = { title: 'Renuevo', body: event.data.text() };
  }

  const options = {
    body: data.body || '',
    icon: data.icon || '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    vibrate: [200, 100, 200],
    tag: data.tag || 'renuevo-general',
    renotify: true,
    data: {
      url: data.url || '/',
    },
    actions: data.actions || [],
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Renuevo', options),
  );
});

// Click en notificación: abrir la app en la URL correcta
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url === url && 'focus' in client) return client.focus();
        }
        if (clients.openWindow) return clients.openWindow(url);
      }),
  );
});
