/**
 * service-worker.js — RITIRATO: FilmShelf è diventata un'app Android a sé e non fa più parte della Toolbox.
 * Questa versione si installa al posto della vecchia, cancella le sue copie in cache (prefisso "filmshelf-app-")
 * e si disattiva, così la vecchia icona sulla Home mostra l'avviso invece dell'app salvata.
 * Non tocca le cache delle altre app.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('filmshelf-app-')).map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const c of clients) c.navigate(c.url).catch(() => {});
  })());
});
