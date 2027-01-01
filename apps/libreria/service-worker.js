/**
 * service-worker.js — Libreria
 *
 * Serve a installare l'app sulla Home e a tenerne una copia dei file (HTML, CSS, JS, icone).
 * NON tocca mai i dati: libri e copertine li gestisce dati.js (IndexedDB), le richieste a Supabase
 * passano sempre dalla rete.
 *
 * Strategia diversa dalle altre app, perché qui conta aprirsi all'istante: prima la COPIA, e intanto
 * si scarica la versione nuova, che si vede all'apertura successiva.
 *
 * CACHE_VERSION: incrementala (libreria-app-v1 → v2) a ogni modifica dell'app: così la versione nuova
 * arriva tutta insieme. Se aggiungi, rinomini o togli file aggiorna anche l'elenco CORE.
 */
const CACHE_VERSION = 'libreria-app-v9';
const APP_CACHE_PREFIX = 'libreria-app-';

const CORE = [
  './',
  './andamento.js',
  './app.js',
  './dati.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/icon.svg',
  './index.html',
  './journal.css',
  './journal.js',
  './manifest.json',
  './styles.css',
  '../../assets/css/app-nav.css',
  '../../assets/css/toolkit.css',
  '../../assets/fonts/atkinson-next-latin.woff2',
  '../../assets/fonts/atkinson-next-latin-ext.woff2',
  '../../assets/js/toolkit-theme.js',
  '../../assets/js/toolbox-config.js',
  '../../assets/js/toolbox-auth.js',
  '../../assets/js/toolbox-guard.js',
];

/** Libreria di accesso caricata da toolbox-auth.js (versione bloccata nell'indirizzo: non cambia mai). */
const CDN_PREFIX = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.all(CORE.map(async u => {
      try {
        const res = await fetch(new Request(u, { cache: 'reload' }));
        if (res.ok) await cache.put(u, res);
      } catch (e) { /* verrà salvato al primo utilizzo */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(APP_CACHE_PREFIX) && k !== CACHE_VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Libreria con versione nell'indirizzo: prima la cache
  if (req.url.startsWith(CDN_PREFIX)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    })());
    return;
  }

  // Solo i file del sito (stessa origine); tutto il resto (Supabase compreso) va in rete senza passare di qui
  if (url.origin !== self.location.origin) return;

  const copia = caches.open(CACHE_VERSION).then(c => c.match(req, { ignoreSearch: true }));
  const rete = fetch(req).then(async res => {
    if (res.ok && res.type === 'basic') { const r = res.clone(); await (await caches.open(CACHE_VERSION)).put(req, r); }
    return res;
  });
  event.waitUntil(rete.catch(() => {}));
  event.respondWith((async () => {
    const hit = await copia;
    if (hit) return hit;
    try { return await rete; }
    catch (e) {
      const page = req.mode === 'navigate' && await (await caches.open(CACHE_VERSION)).match('./index.html');
      if (page) return page;
      throw e;
    }
  })());
});
