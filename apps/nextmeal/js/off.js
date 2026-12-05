/**
 * off.js — prodotti di marca da Open Food Facts (database libero, licenza ODbL; nessuna chiave).
 *
 * - Ricerca per nome: prima search.openfoodfacts.org (motore di ricerca nuovo), se non risponde
 *   l'interfaccia classica cgi/search.pl. Limite del servizio: 10 ricerche al minuto, quindi si cerca
 *   solo quando si preme «Cerca», mai mentre si scrive.
 * - Codice a barre: /api/v2/product/<codice>.json (limite 15 al minuto).
 * I valori arrivano per 100 g; la porzione la calcola l'app.
 */
const FIELDS = 'code,product_name,product_name_it,generic_name_it,brands,nutriments,serving_quantity,serving_size,product_quantity,quantity';
const TIMEOUT = 12000;

async function getJson(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (res.status === 429 || res.status === 503) throw new OffError('Open Food Facts è sovraccarico: aspetta un minuto e riprova.');
    if (!res.ok) throw new OffError('Open Food Facts non risponde (errore ' + res.status + ').');
    return await res.json();
  } catch (e) {
    if (e instanceof OffError) throw e;
    if (!navigator.onLine) throw new OffError('Nessuna connessione: attiva la rete e riprova.');
    throw new OffError(e && e.name === 'AbortError' ? 'Open Food Facts non ha risposto in tempo: riprova.' : 'Open Food Facts non è raggiungibile in questo momento.');
  } finally { clearTimeout(t); }
}

export class OffError extends Error {}

const num = v => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v));
const r1 = n => (n == null ? null : Math.round(n * 10) / 10);
const brandOf = b => (Array.isArray(b) ? b[0] : String(b || '').split(',')[0]).trim() || null;

/** Prodotto di Open Food Facts → { code, name, brand, per100, servingGrams, packageGrams, complete }. */
export function normalize(p) {
  if (!p) return null;
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal == null && num(n.energy_100g) != null) kcal = num(n.energy_100g) / 4.184;       // kJ → kcal
  const per100 = { kcal: kcal == null ? null : Math.round(kcal), protein: r1(num(n.proteins_100g)), carbs: r1(num(n.carbohydrates_100g)), fat: r1(num(n.fat_100g)) };
  const name = String(p.product_name_it || p.product_name || p.generic_name_it || '').trim();
  return {
    code: String(p.code || ''),
    name: name || 'Prodotto senza nome',
    brand: brandOf(p.brands),
    per100,
    servingGrams: num(p.serving_quantity) && num(p.serving_quantity) > 0 && num(p.serving_quantity) < 2000 ? num(p.serving_quantity) : null,
    servingLabel: p.serving_size ? String(p.serving_size).slice(0, 40) : null,
    packageGrams: num(p.product_quantity),
    complete: Object.values(per100).every(v => v != null),
  };
}

/** Ricerca per nome. Restituisce un elenco di prodotti normalizzati (al massimo 20). */
export async function searchProducts(q) {
  const query = q.trim();
  if (!query) return [];
  let list = null;
  try {
    const d = await getJson('https://search.openfoodfacts.org/search?q=' + encodeURIComponent(query)
      + '&langs=it,en&page_size=20&fields=' + FIELDS);
    if (Array.isArray(d.hits)) list = d.hits;
  } catch (e) { /* si prova l'interfaccia classica */ }
  if (!list) {
    const d = await getJson('https://world.openfoodfacts.org/cgi/search.pl?search_terms=' + encodeURIComponent(query)
      + '&search_simple=1&action=process&json=1&page_size=20&lc=it&fields=' + FIELDS);
    list = Array.isArray(d.products) ? d.products : [];
  }
  return list.map(normalize).filter(p => p && p.code);
}

/** Prodotto dal codice a barre; null se non esiste nel database. */
export async function productByCode(code) {
  const c = String(code || '').replace(/\D/g, '');
  if (c.length < 6) throw new OffError('Il codice a barre deve avere almeno 6 cifre.');
  const d = await getJson('https://world.openfoodfacts.org/api/v2/product/' + c + '.json?fields=' + FIELDS);
  if (!d || d.status !== 1 || !d.product) return null;
  return normalize({ code: c, ...d.product });
}
