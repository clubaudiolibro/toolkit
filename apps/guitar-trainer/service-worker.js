/**
 * service-worker.js — RITIRATO: lo strumento è ora dentro Total Guitar (apps/total-guitar).
 * Questa versione si installa al posto della vecchia, cancella le sue copie in cache (prefisso "guitartrainer-app-")
 * e si disattiva, così la vecchia app salvata sul dispositivo porta subito a Total Guitar.
 * Non tocca le altre cache (es. le miniature della Libreria, usate da Total Guitar).
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('guitartrainer-app-')).map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const c of clients) c.navigate(c.url).catch(() => {});
  })());
});
