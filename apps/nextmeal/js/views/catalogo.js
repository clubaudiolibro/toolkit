/**
 * catalogo.js — catalogo dei cibi e pasti tipo (#/catalogo), archivio (#/catalogo/archivio)
 * e i tre modi per aggiungere un cibo: tabella dei cibi comuni, prodotti di marca (ricerca o
 * codice a barre su Open Food Facts) e cibo creato a mano.
 */
import { el, icon, toast, norm, fmtNum, customSheet, sheetHead, actionMenu, confirmDialog, byName } from '../ui.js';
import { CATEGORIES, KEYS, categoryLabel } from '../config.js';
import { state, activeFoods, archivedFoods, templatesSorted, getFood } from '../store.js';
import { GENERIC_FOODS } from '../data/generic-foods.js';
import { foodSub, segmented } from '../components.js';
import { searchProducts, productByCode } from '../off.js';
import { scanBarcode } from '../scanner.js';
import { mealTotals } from '../engine/nutrition.js';
import { setFoodDraft } from './cibo.js';

function getView() { try { return localStorage.getItem(KEYS.catalogView) === 'tipo' ? 'tipo' : 'cibi'; } catch (e) { return 'cibi'; } }
function setView(v) { try { localStorage.setItem(KEYS.catalogView, v); } catch (e) { /* niente */ } }

let filterCat = null;
let query = '';

export function render(ctx) {
  if (ctx.path === 'catalogo/archivio') { renderArchive(ctx); return; }
  ctx.setTitle('Catalogo');
  const view = getView();
  ctx.setActions(el('button', { type: 'button', class: 'round-btn accent', 'aria-label': view === 'tipo' ? 'Nuovo pasto tipo' : 'Aggiungi un cibo',
    on: { click: () => (view === 'tipo' ? ctx.go('#/pasto-tipo/nuovo') : addFoodMenu(ctx)) } }, icon('plus')));
  ctx.view.appendChild(el('div', { class: 'seg-wrap' },
    segmented([{ key: 'cibi', label: 'Cibi' }, { key: 'tipo', label: 'Pasti tipo' }], view, v => { setView(v); ctx.rerender(); }, 'Elenco')));
  if (view === 'tipo') renderTemplates(ctx); else renderFoods(ctx);
}

/* ---------------------------------------------------------------------
   Cibi
   --------------------------------------------------------------------- */
function renderFoods(ctx) {
  const foods = activeFoods();
  const archived = archivedFoods().length;
  if (!foods.length) {
    ctx.view.appendChild(el('div', { class: 'placeholder' }, icon('book'),
      el('strong', { text: 'Catalogo vuoto' }),
      el('p', { text: 'Aggiungi i cibi che mangi di solito: dalla tabella dei cibi comuni, cercando un prodotto di marca o scansionandone il codice a barre.' }),
      el('button', { type: 'button', class: 'tk-btn tk-btn--primary', on: { click: () => addFoodMenu(ctx) } }, icon('plus'), 'Aggiungi un cibo')));
    return;
  }
  const search = el('input', { class: 'tk-input', type: 'search', placeholder: 'Cerca nel catalogo', value: query, autocomplete: 'off', 'aria-label': 'Cerca nel catalogo',
    on: { input: () => { query = search.value; drawList(); } } });
  const cats = CATEGORIES.filter(c => foods.some(f => f.category === c.key));
  if (filterCat && !cats.some(c => c.key === filterCat)) filterCat = null;
  const chips = el('div', { class: 'chips scroll' });
  const drawChips = () => {
    chips.textContent = '';
    chips.appendChild(el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(!filterCat), text: 'Tutti', on: { click: () => { filterCat = null; drawChips(); drawList(); } } }));
    for (const c of cats) chips.appendChild(el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(filterCat === c.key), text: c.label,
      on: { click: () => { filterCat = c.key; drawChips(); drawList(); } } }));
  };
  const box = el('div');
  const drawList = () => {
    const q = norm(query.trim());
    box.textContent = '';
    let any = false;
    for (const c of CATEGORIES) {
      if (filterCat && c.key !== filterCat) continue;
      const list = foods.filter(f => f.category === c.key && (!q || norm(f.name + ' ' + (f.brand || '')).includes(q)));
      if (!list.length) continue;
      any = true;
      box.append(el('h2', { class: 'section-title', text: c.label + ' (' + list.length + ')' }),
        el('ul', { class: 'list' }, list.map(f => el('li', {},
          el('a', { class: 'row', href: '#/cibo/' + f.id },
            el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: f.name }), el('div', { class: 'row-sub', text: foodSub(f) })),
            icon('chevron', 'ico chev'))))));
    }
    if (!any) box.appendChild(el('p', { class: 'empty', text: 'Nessun cibo trovato.' }));
  };
  drawChips();
  drawList();
  ctx.view.append(el('div', { class: 'stack' }, search, chips), box,
    archived ? el('a', { class: 'tk-btn btn-block top-gap', href: '#/catalogo/archivio' }, icon('archive'), 'Archivio (' + archived + ')') : null);
}

function renderArchive(ctx) {
  ctx.setTitle('Archivio');
  ctx.setBack('#/catalogo');
  const list = archivedFoods();
  ctx.view.appendChild(el('p', { class: 'hint', text: 'I cibi in archivio non compaiono nei suggerimenti né tra quelli da registrare, ma restano nei pasti già salvati. Tocca un cibo per ripristinarlo o eliminarlo.' }));
  if (!list.length) { ctx.view.appendChild(el('p', { class: 'empty', text: 'L\'archivio è vuoto.' })); return; }
  ctx.view.appendChild(el('ul', { class: 'list' }, list.map(f => el('li', {},
    el('a', { class: 'row', href: '#/cibo/' + f.id },
      el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: f.name }), el('div', { class: 'row-sub', text: categoryLabel(f.category) + ' · ' + foodSub(f) })),
      icon('chevron', 'ico chev'))))));
}

/* ---------------------------------------------------------------------
   Pasti tipo
   --------------------------------------------------------------------- */
function renderTemplates(ctx) {
  const list = templatesSorted();
  ctx.view.appendChild(el('p', { class: 'hint', text: 'Un pasto tipo è un gruppo di cibi che mangi spesso insieme (es. pasta, verdura e frutta): quando registri un pasto lo aggiungi con un tocco.' }));
  if (!list.length) {
    ctx.view.appendChild(el('div', { class: 'placeholder' }, icon('layers'), el('strong', { text: 'Nessun pasto tipo' }),
      el('a', { class: 'tk-btn tk-btn--primary', href: '#/pasto-tipo/nuovo' }, icon('plus'), 'Crea un pasto tipo')));
    return;
  }
  ctx.view.appendChild(el('ul', { class: 'list' }, list.map(t => {
    const items = (t.items || []).map(i => { const f = getFood(i.food_id); return f ? { ...f, food_id: f.id, size: i.size } : null; }).filter(Boolean);
    return el('li', {}, el('a', { class: 'row', href: '#/pasto-tipo/' + t.id },
      el('span', { class: 'row-icon' }, icon('layers')),
      el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: t.name }),
        el('div', { class: 'row-sub', text: (items.map(i => i.name).join(', ') || 'Nessun cibo') + (items.length ? ' · ' + fmtNum(mealTotals({ items }).kcal, 0) + ' kcal' : '') })),
      icon('chevron', 'ico chev')));
  })));
}

/* ---------------------------------------------------------------------
   Aggiunta di un cibo
   opts.returnTo: dove tornare dopo il salvataggio (es. la registrazione di un pasto)
   opts.onCancel: chiamata se si chiude senza scegliere
   --------------------------------------------------------------------- */
export async function addFoodMenu(ctx, opts = {}) {
  let chosen = false;
  const go = draft => { chosen = true; setFoodDraft({ ...draft, returnTo: opts.returnTo || null }); ctx.go('#/cibo/nuovo'); };
  await actionMenu('Aggiungi un cibo', [
    { label: 'Cibi comuni', sub: 'Tabella con circa 200 cibi e valori già pronti', icon: 'book', run: async () => {
      const g = await genericSheet();
      if (g) go(fromGeneric(g));
    } },
    { label: 'Prodotto di marca', sub: 'Cerca per nome su Open Food Facts', icon: 'search', run: async () => {
      const p = await offSheet();
      if (p) go(fromOff(p));
    } },
    { label: 'Codice a barre', sub: 'Inquadra il codice con la fotocamera', icon: 'barcode', run: async () => {
      const code = await scanBarcode();
      if (!code) return;
      let p = null;
      toast('Cerco il prodotto ' + code + '…');
      try { p = await productByCode(code); }
      catch (e) { toast(e.message, 'error'); return; }
      if (p) { go(fromOff(p)); return; }
      const manual = await confirmDialog({ title: 'Prodotto non trovato', text: 'Il codice ' + code + ' non è nel database di Open Food Facts. Vuoi inserirlo a mano copiando i valori dall\'etichetta?', ok: 'Inserisci a mano' });
      if (manual) go({ name: '', category: 'altro', source: 'manuale', source_ref: code, portion_label: '1 porzione' });
    } },
    { label: 'Crea a mano', sub: 'Nome, categoria e valori della porzione', icon: 'edit', run: () => go({ name: '', category: 'altro', source: 'manuale', portion_label: '1 porzione' }) },
  ], 'Il catalogo contiene solo i cibi che mangi davvero');
  if (!chosen && opts.onCancel) opts.onCancel();
}

const fromGeneric = g => ({
  name: g.name, category: g.category, portion_label: g.portion_label, portion_grams: g.portion_grams,
  kcal: g.kcal, protein: g.protein, carbs: g.carbs, fat: g.fat, per100: g.per100, source: 'generico', source_ref: g.id,
});

/** Categoria probabile di un prodotto di marca, dal nome (si può sempre cambiare). */
export function guessCategory(name) {
  const n = norm(name);
  const RULES = [
    ['colazione', ['yogurt', 'skyr', 'latte', 'biscott', 'fette biscott', 'cereal', 'muesli', 'granola', 'avena', 'cornett', 'brioche', 'merend', 'marmellat', 'confettur', 'miele', 'crema spalm', 'cioccolat', 'barrett', 'protein', 'frutta secca', 'mandorl', 'noci', 'nocciol', 'gallett', 'succo', 'gelato']],
    ['pesce', ['tonno', 'salmone', 'sgombr', 'merluzz', 'sardin', 'alic', 'acciugh', 'gamber', 'pesce', 'baccal', 'surimi']],
    ['salumi', ['prosciutto', 'bresaola', 'speck', 'salame', 'mortadella', 'wurstel', 'würstel', 'fesa', 'salsicc', 'pancett', 'coppa']],
    ['formaggi', ['mozzarell', 'ricotta', 'parmigian', 'grana', 'formagg', 'stracchin', 'scamorz', 'feta', 'pecorin', 'emmental', 'provol', 'philadelphia', 'fiocchi di latte', 'burrata', 'asiago', 'gorgonzol']],
    ['legumi', ['ceci', 'lenticch', 'fagiol', 'pisell', 'hummus', 'tofu', 'edamame', 'fave', 'legum']],
    ['carne_bianca', ['pollo', 'tacchino', 'conigli']],
    ['carne_rossa', ['manzo', 'vitello', 'maiale', 'bovino', 'hamburger', 'agnello', 'macinat']],
    ['uova', ['uova', 'uovo', 'album']],
    ['carboidrati', ['pasta', 'spaghett', 'penne', 'fusill', 'riso', 'gnocchi', 'pane', 'piadin', 'cracker', 'grissin', 'farro', 'orzo', 'quinoa', 'cous', 'polenta', 'tortellin', 'raviol', 'lasagn', 'patat']],
    ['verdura', ['spinac', 'insalat', 'zucchin', 'verdur', 'minestron', 'broccol', 'carot', 'fagiolin', 'pomodor', 'rucola', 'carciof', 'funghi']],
    ['frutta', ['mela', 'mele', 'banan', 'aranc', 'pera', 'pere', 'kiwi', 'frutta']],
    ['altro', ['sugo', 'pesto', 'ragu', 'ragù', 'olio', 'maionese', 'ketchup', 'birra', 'vino', 'bibita', 'panna']],
  ];
  for (const [cat, words] of RULES) if (words.some(w => n.includes(w))) return cat;
  return 'altro';
}

function fromOff(p) {
  let grams = p.servingGrams;
  let label = p.servingLabel ? '1 porzione (' + p.servingLabel + ')' : '1 porzione';
  if (!grams && p.packageGrams && p.packageGrams <= 250) { grams = p.packageGrams; label = '1 confezione'; }
  if (!grams) { grams = 100; label = '100 g'; }
  const k = grams / 100;
  const v = x => (x == null ? null : Math.round(x * k * 10) / 10);
  return {
    name: p.name, brand: p.brand, category: guessCategory(p.name), portion_label: label, portion_grams: grams,
    kcal: p.per100.kcal == null ? null : Math.round(p.per100.kcal * k), protein: v(p.per100.protein), carbs: v(p.per100.carbs), fat: v(p.per100.fat),
    per100: p.complete ? p.per100 : null, source: 'off', source_ref: p.code, incomplete: !p.complete,
  };
}

/** Foglio di ricerca nella tabella dei cibi comuni (ricerca immediata, i dati sono nell'app). */
export function genericSheet({ title = 'Cibi comuni', sub = 'Valori indicativi da tabelle di composizione degli alimenti' } = {}) {
  return customSheet((sheet, close) => {
    const have = new Set(state.foods.map(f => f.source_ref).filter(Boolean));
    const input = el('input', { class: 'tk-input', type: 'search', placeholder: 'Es. merluzzo, zucchine, yogurt', autocomplete: 'off', autofocus: true, 'aria-label': 'Cerca un cibo', on: { input: () => draw() } });
    const list = el('ul', { class: 'list pick-list' });
    const draw = () => {
      const q = norm(input.value.trim());
      list.textContent = '';
      const shown = GENERIC_FOODS.filter(g => !q || norm(g.name + ' ' + categoryLabel(g.category)).includes(q)).slice().sort(byName).slice(0, q ? 60 : 40);
      if (!shown.length) { list.appendChild(el('li', {}, el('p', { class: 'empty', text: 'Nessun cibo trovato: prova con un prodotto di marca o crealo a mano.' }))); return; }
      for (const g of shown) {
        list.appendChild(el('li', {}, el('button', { type: 'button', class: 'row', on: { click: () => close(g) } },
          el('div', { class: 'row-main' },
            el('div', { class: 'row-title', text: g.name }),
            el('div', { class: 'row-sub', text: categoryLabel(g.category) + ' · ' + g.portion_label + ' · ' + g.portion_grams + ' g · ' + fmtNum(g.kcal, 0) + ' kcal' })),
          have.has(g.id) ? el('span', { class: 'tk-badge tk-badge--neutral', text: 'Già nel catalogo' }) : null)));
      }
    };
    sheet.add(sheetHead(title, close, sub), input, list);
    draw();
  }, { tall: true }).then(v => v || null);
}

/** Foglio di ricerca su Open Food Facts (si cerca solo premendo «Cerca»). */
function offSheet() {
  return customSheet((sheet, close) => {
    const input = el('input', { class: 'tk-input', type: 'search', placeholder: 'Es. yogurt greco Fage', autocomplete: 'off', autofocus: true, enterkeyhint: 'search', 'aria-label': 'Nome del prodotto' });
    const btn = el('button', { type: 'submit', class: 'tk-btn tk-btn--primary' }, icon('search'), 'Cerca');
    const status = el('p', { class: 'hint', text: 'Scrivi nome e marca, poi premi Cerca.' });
    const list = el('ul', { class: 'list pick-list' });
    let busy = false;
    const form = el('form', { class: 'inline', on: { submit: async e => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q || busy) return;
      busy = true; btn.disabled = true; status.textContent = 'Cerco su Open Food Facts…'; list.textContent = '';
      try {
        const res = await searchProducts(q);
        status.textContent = res.length ? res.length + ' risultati. Controlla sempre i valori con l\'etichetta.' : 'Nessun prodotto trovato: prova con meno parole o con il codice a barre.';
        for (const p of res) {
          list.appendChild(el('li', {}, el('button', { type: 'button', class: 'row', on: { click: () => close(p) } },
            el('div', { class: 'row-main' },
              el('div', { class: 'row-title', text: p.name }),
              el('div', { class: 'row-sub', text: [p.brand, p.per100.kcal != null ? fmtNum(p.per100.kcal, 0) + ' kcal per 100 g' : 'valori nutrizionali mancanti'].filter(Boolean).join(' · ') })))));
        }
      } catch (err) { status.textContent = err.message; }
      busy = false; btn.disabled = false;
    } } }, input, btn);
    sheet.add(sheetHead('Prodotto di marca', close, 'Dati da Open Food Facts, database libero (licenza ODbL)'), form, status, list);
  }, { tall: true }).then(v => v || null);
}

