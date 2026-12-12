/**
 * match.js — quali esercizi e tablature appartengono a un sottobiettivo (nessun DOM, testabile).
 *
 * Filtro di tag = { include: [tagId], exclude: [tagId] }, con le regole di TabShelf:
 *   - tag inclusi: OR dentro la stessa categoria, AND tra categorie diverse;
 *   - un elemento con almeno un tag escluso viene scartato.
 * Differenza voluta da TabShelf: un filtro SENZA tag inclusi non prende nulla (altrimenti un sottobiettivo
 * nuovo conterrebbe tutta la libreria). Gli elementi aggiunti a mano (extra) ci sono sempre.
 */

/**
 * Prepara il filtro: tagCat = Map(tagId → categoryId) dei tag esistenti (quelli eliminati vengono ignorati).
 * Restituisce una funzione (tagIds) → true/false.
 */
export function compileFilter(filtro, tagCat) {
  const f = filtro || {};
  const byCat = new Map();
  for (const id of f.include || []) {
    if (!tagCat.has(id)) continue;
    const c = tagCat.get(id);
    if (!byCat.has(c)) byCat.set(c, new Set());
    byCat.get(c).add(id);
  }
  const exclude = new Set((f.exclude || []).filter((id) => tagCat.has(id)));
  if (!byCat.size) return () => false;
  return (tagIds) => {
    const tags = (tagIds || []).filter((id) => tagCat.has(id));
    if (!tags.length) return false;
    if (exclude.size && tags.some((t) => exclude.has(t))) return false;
    for (const set of byCat.values()) if (!tags.some((t) => set.has(t))) return false;
    return true;
  };
}

/**
 * Elementi di un sottobiettivo.
 *   esercizi: [{ id, tag_ids, deleted_at }]
 *   tabs:     [{ id, tagIds, deleted_at }]   (documenti della Libreria con i loro tag)
 * Restituisce { esercizi: [id], tabs: [id] } senza doppioni.
 */
export function membersOf(sotto, { esercizi = [], tabs = [], tagCat }) {
  const test = compileFilter(sotto.filtro, tagCat);
  const extra = Array.isArray(sotto.extra) ? sotto.extra : [];
  const extraE = new Set(extra.filter((x) => x && x.tipo === 'esercizio').map((x) => x.id));
  const extraT = new Set(extra.filter((x) => x && x.tipo === 'tab').map((x) => x.id));
  return {
    esercizi: esercizi.filter((e) => !e.deleted_at && (extraE.has(e.id) || test(e.tag_ids))).map((e) => e.id),
    tabs: tabs.filter((d) => !d.deleted_at && (extraT.has(d.id) || test(d.tagIds))).map((d) => d.id),
  };
}

/** Prossimo stato di un chip di filtro: neutro → incluso → escluso → neutro (come in TabShelf). */
export function cycleTag(filtro, tagId) {
  const include = new Set(filtro.include || []);
  const exclude = new Set(filtro.exclude || []);
  if (include.has(tagId)) { include.delete(tagId); exclude.add(tagId); }
  else if (exclude.has(tagId)) exclude.delete(tagId);
  else include.add(tagId);
  return { include: [...include], exclude: [...exclude] };
}

export function tagState(filtro, tagId) {
  if ((filtro.include || []).includes(tagId)) return 'include';
  if ((filtro.exclude || []).includes(tagId)) return 'exclude';
  return 'none';
}
