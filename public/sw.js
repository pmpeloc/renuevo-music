// ============================================================
// SERVICE WORKER — Renuevo Music App
// Estrategia: network-first + auto-reload al actualizar
// ============================================================

const CACHE_NAME = 'renuevo-v3';
// Lo que llega por «Compartir», hasta que /recibir lo lee. Los mismos nombres están en src/lib/incoming.ts.
const SHARE_CACHE = 'renuevo-compartido';
const SHARE_KEY = '/recibir/compartido';

// Instalación: activar inmediatamente sin esperar tabs cerradas
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['/offline'])),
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
          keys.filter((k) => k !== CACHE_NAME && k !== SHARE_CACHE).map((k) => caches.delete(k)),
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
