/**
 * service-worker.js — Guitar Trainer
 *
 * Serve a installare l'app sulla Home e a tenerne una copia dei file (HTML, CSS, JS, icone).
 * NON tocca mai i dati: le richieste a Supabase passano sempre dalla rete.
 *
 * Strategia: prima la rete (ogni modifica pubblicata si vede subito), la copia in cache
 * serve solo se la rete non risponde.
 *
 * CACHE_VERSION: incrementala (guitartrainer-app-v2 → v3) quando aggiungi, rinomini o togli file
 * dell'app, aggiornando anche l'elenco CORE. All'attivazione vengono cancellate solo le vecchie
 * cache con prefisso "guitartrainer-app-" e quelle della vecchia Music Theory ("musictheory-app-").
 */
const CACHE_VERSION = 'guitartrainer-app-v4';
const APP_CACHE_PREFIX = 'guitartrainer-app-';
const OLD_PREFIX = 'musictheory-app-';          // vecchia Music Theory

const CORE = [
  './',
  './app.js',
  './index.html',
  './manifest.json',
  './styles.css',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/icon.svg',
  './js/audio.js',
  './js/chart.js',
  './js/config.js',
  './js/engine/degrees.js',
  './js/engine/leitner.js',
  './js/engine/neck.js',
  './js/engine/pitch.js',
  './js/engine/quiz.js',
  './js/engine/stats.js',
  './js/engine/theory.js',
  './js/engine/weak.js',
  './js/feedback.js',
  './js/fretboard.js',
  './js/metronome.js',
  './js/mic.js',
  './js/store.js',
  './js/ui.js',
  './js/views/accordi-orecchio.js',
  './js/views/che-nota.js',
  './js/views/common.js',
  './js/views/costruisci.js',
  './js/views/database.js',
  './js/views/gradi.js',
  './js/views/home.js',
  './js/views/impostazioni.js',
  './js/views/intervalli.js',
  './js/views/microfono.js',
  './js/views/neck-common.js',
  './js/views/progressi.js',
  './js/views/records.js',
  './js/views/scale-maggiori.js',
  './js/views/scale.js',
  './js/views/trova-gradi.js',
  './js/views/trova-nota.js',
  './js/wakelock.js',
  '../../assets/css/app-nav.css',
  '../../assets/css/toolkit.css',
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
    await Promise.all(keys.filter(k => (k.startsWith(APP_CACHE_PREFIX) && k !== CACHE_VERSION) || k.startsWith(OLD_PREFIX)).map(k => caches.delete(k)));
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

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (e) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const page = await cache.match('./index.html');
        if (page) return page;
      }
      throw e;
    }
  })());
});
