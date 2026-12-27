/* GuitarSlice — azioni usate sia dalla libreria sia dal player: nuova tablatura da un pezzo,
   menu di una parte, sostituzione del file. */
import * as dati from './dati.js';
import * as B from './brani.js';
import { ritaglia } from './ritaglio.js';
import { alphaTab, leggiSpartito } from './spartito.js';
import { h, avviso, conferma, modulo, menu, finestra } from './ui.js';

const lavorando = new Set();           // evita di rifare la stessa cosa se si tocca due volte

/** «Crea nuova tablatura»: le battute da..a (da 1, comprese) diventano un brano indipendente. */
export async function nuovaTablatura(tablatura, da, a, nomeProposto) {
  const lib = await dati.leggiLibreria().catch(e => (avviso(e.message, true), null));
  if (!lib) return;
  const scelta = await chiediDove(lib.cartelle, da, a, nomeProposto, tablatura.cartella_id);
  if (!scelta) return;
  if (lavorando.has('nuova')) return;
  lavorando.add('nuova');
  try {
    avviso('Creo la nuova tablatura…');
    const originale = leggiSpartito(await dati.scaricaFile(tablatura));
    if (a > originale.masterBars.length) throw new Error('Il brano non ha più quelle battute.');
    let r;
    try { r = ritaglia(alphaTab, originale, da - 1, a - 1, scelta.nome); }
    catch (e) { console.warn(e); throw new Error('Non riesco a ricavare un file valido da queste battute.'); }
    if (r.avvisi.length && !await avvisiRitaglio(r.avvisi)) return;
    const creata = await dati.creaTablatura({
      bytes: r.bytes, estensione: 'gp', titolo: scelta.nome, artista: tablatura.artista,
      cartellaId: scelta.cartella, battute: r.score.masterBars.length,
    });
    if (await conferma('Tablatura creata', `«${creata.titolo}» è nella libreria.`, 'Aprila', false)) location.hash = '#/brano/' + creata.id;
    return creata;
  } catch (e) {
    avviso(e.message, true);
  } finally {
    lavorando.delete('nuova');
  }
}

function chiediDove(cartelle, da, a, nomeProposto, cartellaId) {
  return finestra('Crea nuova tablatura', (c, chiudi) => {
    const nome = h('input', { class: 'tk-input', id: 'n-nome', value: nomeProposto || '', autocomplete: 'off', maxlength: 200 });
    const dove = h('select', { class: 'tk-input', id: 'n-cartella' }, h('option', { value: '' }, 'Libreria (nessuna cartella)'),
      B.albero(cartelle).map(v => h('option', { value: v.cartella.id, selected: v.cartella.id === cartellaId }, '\u00a0\u00a0'.repeat(v.livello) + v.cartella.nome)));
    c.append(h('p', {}, da === a ? `Copio la battuta ${da} in un brano a sé.` : `Copio le battute ${da}–${a} in un brano a sé.`),
      h('div', { class: 'tk-field' }, h('label', { for: 'n-nome' }, 'Nome'), nome),
      h('div', { class: 'tk-field' }, h('label', { for: 'n-cartella' }, 'Cartella'), dove),
      h('div', { class: 'finestra-piede' },
        h('button', { type: 'button', class: 'tk-btn', onclick: () => chiudi(null) }, 'Annulla'),
        h('button', { type: 'submit', class: 'tk-btn tk-btn--primary', onclick: () => {
          if (!nome.value.trim()) return nome.focus();
          chiudi({ nome: nome.value.trim(), cartella: dove.value || null });
        } }, 'Crea')));
  });
}

const avvisiRitaglio = avvisi => finestra('Qualcosa cambia nella copia', (c, chiudi) => {
  c.append(h('ul', { class: 'errori' }, avvisi.map(x => h('li', {}, x))),
    h('div', { class: 'finestra-piede' },
      h('button', { type: 'button', class: 'tk-btn', onclick: () => chiudi(false) }, 'Annulla'),
      h('button', { type: 'submit', class: 'tk-btn tk-btn--primary', onclick: () => chiudi(true) }, 'Salva comunque')));
});

export const battute = p => p.battuta_inizio === p.battuta_fine ? 'battuta ' + p.battuta_inizio : `battute ${p.battuta_inizio}–${p.battuta_fine}`;

/**
 * Menu «⋯» di una parte.
 * ctx: { tablatura, daControllare, loop: {da, a} | null, cambiata(parte), eliminata(parte), controllata(parte) }
 */
export function menuParte(parte, ctx) {
  const prova = f => async () => { try { await f(); } catch (e) { avviso(e.message, true); } };
  return menu([
    { etichetta: parte.preferito ? 'Togli dai preferiti' : 'Aggiungi ai preferiti', icona: 'stella',
      azione: prova(async () => ctx.cambiata(await dati.modificaParte(parte.id, { preferito: !parte.preferito }))) },
    { etichetta: 'Rinomina', icona: 'brano', azione: prova(async () => {
      const v = await modulo('Rinomina parte', [{ nome: 'nome', etichetta: 'Nome', valore: parte.nome, obbligatorio: true }]);
      if (v) ctx.cambiata(await dati.modificaParte(parte.id, v));
    }) },
    ctx.loop && { etichetta: `Spostala sul loop (${battute({ battuta_inizio: ctx.loop.da, battuta_fine: ctx.loop.a })})`, icona: 'loop', azione: prova(async () => {
      const nuova = await dati.modificaParte(parte.id, { battuta_inizio: ctx.loop.da, battuta_fine: ctx.loop.a });
      if (ctx.daControllare) await ctx.controllata(parte);
      ctx.cambiata(nuova);
    }) },
    ctx.daControllare && { etichetta: 'Ho controllato: va bene così', icona: 'parte', azione: prova(() => ctx.controllata(parte)) },
    { etichetta: 'Crea nuova tablatura', icona: 'carica', azione: () => nuovaTablatura(ctx.tablatura, parte.battuta_inizio, parte.battuta_fine, parte.nome) },
    { etichetta: 'Elimina', icona: 'chiudi', pericolo: true, azione: prova(async () => {
      if (!await conferma('Eliminare la parte?', `«${parte.nome}» verrà eliminata. Il brano non cambia.`)) return;
      await dati.eliminaParte(parte.id);
      ctx.eliminata(parte);
    }) },
  ].filter(Boolean), parte.nome);
}

/** «Sostituisci file»: parti, note e impostazioni restano. → true se è stato sostituito. */
export async function sostituisciFile(tablatura, file, parti) {
  const estensione = B.estensione(file.name);
  if (!estensione) throw new Error('Non è un file Guitar Pro (.gp, .gpx, .gp3, .gp4, .gp5).');
  if (file.size > B.PESO_MASSIMO) throw new Error('Il file supera i 20 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let score;
  try { score = leggiSpartito(bytes); } catch (e) { console.warn(e); throw new Error('Il file non si riesce a leggere.'); }
  const quante = score.masterBars.length, cambiate = quante !== tablatura.battute;
  const sync = cambiate ? await dati.leggiSync(tablatura.id) : null;
  const daSync = !!sync?.punti?.length;
  if (cambiate) {
    const nota = (parti.length ? ` ${parti.length === 1 ? 'La parte salvata verrà segnata' : `Le ${parti.length} parti salvate verranno segnate`} «da controllare».` : '')
      + (daSync ? ' Anche la sincronizzazione con il video andrà ricontrollata.' : '');
    if (!await conferma('Il numero di battute è diverso', `Il file attuale ne ha ${tablatura.battute}, quello nuovo ${quante}: le battute potrebbero essersi spostate.${nota}`, 'Sostituisci', false)) return false;
  }
  await dati.sostituisciFile(tablatura, { bytes, estensione, battute: quante });
  if (cambiate && (parti.length || daSync)) await dati.segnaDaControllare(tablatura.id, parti.map(p => p.id), daSync);
  return true;
}
