// Hält die Dateien der App bereit, damit sie schnell und auch ohne Netz startet. Antworten des Kerns werden nie zwischengespeichert.
// Fremde Speicher auf derselben Adresse (Push-Test) bleiben unberührt: Aufgeräumt wird nur, was mit "lp-app-" beginnt.
const VERSION = '4a1e90f29c2b', DATEIEN = ["","app.css","app.js","bilder/apple-touch-icon.png","bilder/icon-192.png","bilder/icon-512.png","config.js","datenschutz.js","fremd/auth.js","index.html","kalender.js","kern.js","lesen.js","manifest.webmanifest","tage.js","termine.js"]; // werden beim Veröffentlichen eingetragen
const SPEICHER = 'lp-app-' + VERSION, BASIS = new URL('./', self.location).href;
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(SPEICHER);
  await Promise.all(DATEIEN.map(async f => { const r = await fetch(BASIS + f, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(BASIS + f, r); }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('lp-app-') && n !== SPEICHER) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); u.search = ''; u.hash = '';
  if (e.request.method !== 'GET' || !u.href.startsWith(BASIS)) return;
  e.respondWith((async () => (await (await caches.open(SPEICHER)).match(u.href)) || fetch(e.request))());
});
