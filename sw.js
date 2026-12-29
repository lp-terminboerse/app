// Hält die Dateien der App bereit, damit sie schnell und auch ohne Netz startet. Antworten des Kerns werden nie zwischengespeichert.
// Fremde Speicher auf derselben Adresse (Push-Test) bleiben unberührt: Aufgeräumt wird nur, was mit "lp-app-" beginnt.
const VERSION = '334bce0147e9', DATEIEN = ["","app.css","app.js","bilder/apple-touch-icon.png","bilder/badge.png","bilder/icon-192.png","bilder/icon-512.png","config.js","datenschutz.js","fremd/auth.js","index.html","kalender.js","kern.js","lesen.js","manifest.webmanifest","push.js","tage.js","termine.js"]; // werden beim Veröffentlichen eingetragen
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

/* ---------- Mitteilungen ---------- */
const KERN = 'https://eulpdacwqtpszhwmtajf.supabase.co', SCHLUESSEL = 'sb_publishable_Tuem0T8lbQh4VNpVjzeSPg_rWZKLNqk'; // werden beim Veröffentlichen aus config.js eingetragen
const lager = (art, f) => new Promise((gut, schlecht) => {
  const o = indexedDB.open('lp-app-push', 1); o.onupgradeneeded = () => o.result.createObjectStore('quittung', { keyPath: 'id' }); o.onerror = () => schlecht(o.error);
  o.onsuccess = () => { const t = o.result.transaction('quittung', art), r = f(t.objectStore('quittung')); t.oncomplete = () => { o.result.close(); gut(r.result); }; t.onerror = () => { o.result.close(); schlecht(t.error); }; };
});
const melde = async q => {
  const r = await fetch(`${KERN}/rest/v1/rpc/push_quittung`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000), headers: { apikey: SCHLUESSEL, 'Content-Type': 'application/json' }, body: JSON.stringify({ kennung: q.kennung, art: q.art, vor_sekunden: Math.max(0, Math.round((Date.now() - q.zeit) / 1000)) }) });
  if (r.status >= 500 || r.status === 429) throw new Error(String(r.status)); // sonst angekommen oder endgültig abgelehnt
};
/** Zuerst merken, dann melden: Ohne Netz geht die Quittung beim nächsten Mal mit. */
async function quittung(kennung, art) {
  if (!kennung) return; const q = { id: kennung + art, kennung, art, zeit: Date.now() };
  try { await lager('readwrite', s => s.put(q)); } catch { return melde(q); }
  for (const w of [0, 2000, 6000]) { if (w) await new Promise(f => { setTimeout(f, w); }); try { await nachreichen(); return; } catch { /* nochmals */ } }
}
async function nachreichen() {
  for (const q of await lager('readonly', s => s.getAll())) { if (Date.now() - q.zeit < 7 * 86400000) await melde(q); await lager('readwrite', s => s.delete(q.id)); }
}
self.addEventListener('push', e => {
  const selbst = !!e.notification; // Neuere iPhones zeigen die Mitteilung selbst an, hier bleibt nur die Quittung
  let d = {}; try { d = selbst ? e.notification.data || {} : e.data.json(); } catch { /* ohne Inhalt trotzdem anzeigen, das verlangen Apple und Google */ }
  e.waitUntil(Promise.all([
    selbst || self.registration.showNotification(d.titel || 'LP Terminbörse', { body: d.text || 'Es gibt etwas Neues in der App.', tag: d.marke || 'neu', renotify: !d.leise, silent: !!d.leise, icon: BASIS + 'bilder/icon-192.png', badge: BASIS + 'bilder/badge.png', lang: 'de', data: { kennung: d.kennung, ziel: d.ziel } }),
    quittung(d.kennung, 'angekommen').catch(() => { /* kein Netz */ })
  ]));
});
// Hat das iPhone die App selbst geöffnet, meldet sie das Antippen hierher.
self.addEventListener('message', e => { if (typeof e.data?.geoeffnet === 'string') e.waitUntil(quittung(e.data.geoeffnet, 'geoeffnet').catch(() => { /* kein Netz */ })); });
self.addEventListener('notificationclick', e => {
  e.notification.close(); const { kennung, ziel } = e.notification.data || {};
  const oeffnen = async () => {
    const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(x => x.url.startsWith(BASIS));
    if (!c) return self.clients.openWindow(BASIS + '#m=' + (ziel || ''));
    c.postMessage({ ziel: ziel || 'start' }); try { await c.focus(); } catch { /* schon vorne */ }
  };
  e.waitUntil(Promise.all([oeffnen(), quittung(kennung, 'geoeffnet').catch(() => { /* kein Netz */ })]));
});
