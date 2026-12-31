// 1) Deja la app guardada para abrirla sin internet. 2) Recibe comprobantes compartidos desde otras apps.
const CACHE = 'compartido-v1', APP = 'app-v1';
const BASE = ['./', 'config.js', 'vendor/supabase.js', 'vendor/591.supabase.js', 'manifest.webmanifest', 'icono.svg', 'icono-180.png', 'icono-192.png', 'icono-512.png'];
const LECTORES = ['vendor/pdf/pdf.min.js', 'vendor/pdf/pdf.worker.min.js', 'vendor/ocr/tesseract.min.js', 'vendor/ocr/worker.min.js', 'vendor/ocr/tesseract-core-simd-lstm.wasm.js', 'vendor/ocr/spa.traineddata'];
const LETRAS = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&family=Barlow:wght@400;500;600&display=swap';
const RAIZ = new URL('./', self.location).pathname;
const sirve = r => r && r.ok && !r.redirected;

async function guardarLetras(c) {
  const r = await fetch(LETRAS);
  if (!r.ok) return;
  const css = await r.clone().text();
  await c.put(LETRAS, r);
  const urls = [...css.matchAll(/\/\* latin \*\/[^}]*?url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m => m[1]);
  await Promise.allSettled([...new Set(urls)].map(u => c.add(u)));
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(APP);
  await c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })));
  await Promise.race([guardarLetras(c).catch(() => {}), new Promise(r => setTimeout(r, 8000))]);
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('app-') && k !== APP) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => {
  if (e.data !== 'lectores') return;
  e.waitUntil((async () => {
    const c = await caches.open(APP);
    for (const u of LECTORES) if (!(await c.match(u))) await c.add(u);
  })().catch(() => {}));
});

// La página se pide siempre fresca, para que las mejoras se vean al recargar.
// Sin conexión, o si tarda más de 4 segundos, se abre la última guardada.
async function pagina(e) {
  const c = await caches.open(APP);
  const red = fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(async r => {
    if (sirve(r)) await c.put('./', r.clone());
    return r;
  });
  e.waitUntil(red.catch(() => {}));
  const tarde = new Promise(r => setTimeout(r, 4000));
  const r = await Promise.race([red.catch(() => null), tarde]);
  if (r && r.status < 500) return r;
  return (await c.match('./')) || red;
}
// Lo demás sale de lo guardado y se renueva por detrás para la próxima vez.
async function archivo(e, renovar) {
  const c = await caches.open(APP), g = await c.match(e.request, { ignoreVary: true });
  if (g && !renovar) return g;
  const red = fetch(e.request).then(async r => {
    if (sirve(r)) await c.put(e.request, r.clone());
    return r;
  });
  if (!g) return red;
  e.waitUntil(red.catch(() => {}));
  return g;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET') {
    if (e.request.mode === 'navigate') {
      if (u.origin === self.location.origin && (u.pathname === RAIZ || u.pathname === RAIZ + 'index.html')) e.respondWith(pagina(e));
      return;
    }
    if (u.origin === self.location.origin) e.respondWith(archivo(e, !/\/vendor\/(ocr|pdf)\//.test(u.pathname)));
    else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(archivo(e, false));
    return; // la base de datos no pasa por acá
  }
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
