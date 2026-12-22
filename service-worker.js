/**
 * service-worker.js — home della Toolbox
 *
 * Tiene una copia dei file della home, così si apre anche senza rete o con una rete che non risponde.
 * Gestisce SOLO i file dell'elenco CORE (e la libreria di accesso): gli strumenti hanno il loro service worker
 * oppure vanno direttamente in rete. NON tocca mai i dati: le richieste a Supabase non passano di qui.
 *
 * Strategia: prima la rete (ogni modifica pubblicata si vede subito); dopo ATTESA millisecondi senza risposta, la copia.
 * Se si aggiungono, rinominano o tolgono file della home: aggiornare CORE e aumentare CACHE_VERSION.
 */
const CACHE_VERSION = 'toolbox-home-v1';
const CACHE_PREFIX = 'toolbox-home-';
const ATTESA = 2500;

const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/backup.css',
  './assets/css/home.css',
  './assets/css/toolkit.css',
  './assets/fonts/atkinson-next-latin-ext.woff2',
  './assets/fonts/atkinson-next-latin.woff2',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png',
  './assets/icons/favicon.svg',
  './assets/icons/icon-192.png',
  './assets/js/apps.js',
  './assets/js/backup/adapters/citazioni.js',
  './assets/js/backup/adapters/guitar-trainer.js',
  './assets/js/backup/adapters/index.js',
  './assets/js/backup/adapters/libreria.js',
  './assets/js/backup/adapters/local-apps.js',
  './assets/js/backup/adapters/nextmeal.js',
  './assets/js/backup/adapters/tabshelf.js',
  './assets/js/backup/adapters/total-guitar.js',
  './assets/js/backup/core.js',
  './assets/js/backup/home-backup.js',
  './assets/js/backup/util.js',
  './assets/js/home-login.js',
  './assets/js/home.js',
  './assets/js/toolbox-auth.js',
  './assets/js/toolbox-config.js',
  './assets/js/toolkit-theme.js',
  './apps/nextmeal/js/config.js',
  './apps/total-guitar/js/config.js',
  './apps/total-guitar/js/tabshelf/config.js',
  './apps/total-guitar/js/trainer/config.js',
];
const PATHS = new Set(CORE.map(u => new URL(u, self.location).pathname));
const CDN_PREFIX = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@';   // versione bloccata nell'indirizzo: non cambia mai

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
    await Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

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
  if (url.origin !== self.location.origin || !PATHS.has(url.pathname)) return;

  const key = url.origin + url.pathname;   // senza parametri (?next=…, ?v=2): una sola copia per file
  const rete = fetch(req).then(async res => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); await (await caches.open(CACHE_VERSION)).put(key, copy); }
    return res;
  });
  event.waitUntil(rete.catch(() => {}));
  event.respondWith((async () => {
    const copia = async () => (await caches.open(CACHE_VERSION)).match(key);
    const lenta = new Promise(r => setTimeout(r, ATTESA)).then(copia);
    try { return await Promise.race([rete, lenta.then(hit => hit || rete)]); }
    catch (e) { const hit = await copia(); if (hit) return hit; throw e; }
  })());
});
