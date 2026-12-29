// Recibe comprobantes compartidos desde otras apps (Mercado Pago, el banco, la galería).
const CACHE = 'compartido-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  // La página siempre se pide fresca, para que las mejoras se vean al recargar.
  if (e.request.mode === 'navigate' && e.request.method === 'GET') {
    e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => fetch(e.request)));
    return;
  }
  const u = new URL(e.request.url);
  if (e.request.method !== 'POST' || !u.pathname.endsWith('/compartir-comprobante')) return;
  e.respondWith((async () => {
    try {
      const fd = await e.request.formData();
      const f = fd.get('foto');
      if (f && f.size) {
        const c = await caches.open(CACHE);
        await c.put('./foto', new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg', 'X-Nombre': encodeURIComponent(f.name || 'comprobante.jpg') } }));
      }
    } catch (_) {}
    return Response.redirect('./?compartido=1', 303);
  })());
});
