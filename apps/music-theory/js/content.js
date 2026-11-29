/**
 * content.js — legge i contenuti (lezioni/manifest.json e i file delle lezioni).
 * Le lezioni sono dati, non codice: per aggiungerne una basta creare il file e citarlo nel manifest
 * (vedi docs/music-theory-formato-lezioni.md).
 */
const BASE = './lezioni/';

export const content = { manifest: null, lessons: {}, order: [], pathOf: {} };

export async function loadContent() {
  const res = await fetch(BASE + 'manifest.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Manifest delle lezioni non trovato');
  const manifest = await res.json();
  const files = [];
  for (const p of manifest.paths) for (const f of p.lessons) files.push([p.id, f]);
  const loaded = await Promise.all(files.map(async ([pathId, file]) => {
    const r = await fetch(BASE + file, { cache: 'no-cache' });
    if (!r.ok) throw new Error('Lezione non trovata: ' + file);
    const lesson = await r.json();
    return [pathId, file, lesson];
  }));
  content.manifest = {
    paths: manifest.paths.map(p => ({ ...p, lessons: [] })),
  };
  const byPath = Object.fromEntries(content.manifest.paths.map(p => [p.id, p]));
  for (const [pathId, , lesson] of loaded) {
    content.lessons[lesson.id] = lesson;
    content.pathOf[lesson.id] = pathId;
    byPath[pathId].lessons.push(lesson.id);
    content.order.push(lesson.id);
  }
  return content;
}

export function pathById(id) { return content.manifest.paths.find(p => p.id === id); }
export function lessonNumber(id) {
  const p = pathById(content.pathOf[id]);
  return p ? p.lessons.indexOf(id) + 1 : 0;
}
