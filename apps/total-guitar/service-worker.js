/**
 * service-worker.js — Total Guitar
 *
 * Serve a installare l'app sulla Home e a tenerne una copia dei file (HTML, CSS, JS, icone).
 * NON tocca mai i dati: le richieste a Supabase (altro dominio) passano sempre dalla rete.
 *
 * Strategia: prima la rete (ogni modifica pubblicata si vede subito), la copia in cache serve solo
 * se la rete non risponde. I file in js/trainer e js/tabshelf (codice di Guitar Trainer e TabShelf):
 * vengono messi in cache man mano che si usano (stessa strategia), senza un elenco da tenere aggiornato.
 *
 * CACHE_VERSION: incrementala (totalguitar-app-v1 → v2) quando aggiungi, rinomini o togli file di questa
 * cartella, aggiornando anche l'elenco CORE. All'attivazione vengono cancellate le vecchie cache con prefisso
 * "totalguitar-app-".
 */
const CACHE_VERSION = 'totalguitar-app-v7';
const APP_CACHE_PREFIX = 'totalguitar-app-';

const CORE = [
  './',
  './index.html',
  './app.js',
  './manifest.json',
  './styles.css',
  './trainer.css',
  './libreria.css',
  './js/config.js',
  './js/data.js',
  './js/engine.js',
  './js/libreria.js',
  './js/outline.js',
  './js/presets.js',
  './js/progress.js',
  './js/session.js',
  './js/stats.js',
  './js/tg-charts.js',
  './js/tg-ui.js',
  './js/views/catalogo.js',
  './js/views/esercizi-home.js',
  './js/views/esercizio.js',
  './js/views/oggi.js',
  './js/views/path.js',
  './js/views/percorsi.js',
  './js/views/progressi-tool.js',
  './js/views/sessione.js',
  './js/views/sessione-ui.js',
  './js/views/setup.js',
  './js/views/statistiche.js',
  './js/views/testo.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE))
      .catch(() => { /* senza rete al primo avvio: la cache si riempie dopo */ })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k.startsWith(APP_CACHE_PREFIX) && k !== CACHE_VERSION)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;     // Supabase e librerie esterne: sempre dalla rete
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
        .then((hit) => hit || Response.error()))
  );
});
