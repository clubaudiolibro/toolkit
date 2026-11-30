/**
 * D) Scale maggiori a memoria — flashcard con ripetizione dilazionata (Leitner a 5 livelli, a sessioni).
 */
import { el, ctl, chips, pct, countControl } from '../ui.js';
import { majorDeck, majorCard, openKeys, cardKey } from '../engine/quiz.js';
import { pickCards, answer as leitnerAnswer, mastered, LEVELS } from '../engine/leitner.js';
import { runQuiz, setupScreen, fmtNote, kpi } from './common.js';
import { cardStates } from './records.js';
import * as store from '../store.js';

const EX = 'scale-maggiori';

export function render(ctx) {
  ctx.setTitle('Scale maggiori a memoria');
  ctx.setBack('#/');
  const s = store.getLast(EX, { count: 25, keys: 'gradual' });
  const save = () => store.setLast(EX, s);
  const states = cardStates();
  const deck = majorDeck();
  const open = openKeys(states, s.keys === 'all');
  const levels = [1, 2, 3, 4, 5].map(l => deck.filter(id => states[id] && states[id].level === l).length);
  const info = el('div', { class: 'kpis' },
    kpi('Padroneggiate', pct(mastered(deck, states)), `${levels[4]} carte su ${deck.length} al livello 5`),
    kpi('Tonalità aperte', String(open.length), open.map(fmtNote).join(' ')));
  setupScreen(ctx, {
    title: 'Scale maggiori a memoria',
    intro: 'Flashcard sulle 12 tonalità maggiori: gradi, alterazioni, note in ordine. Le carte sbagliate tornano a ogni sessione, quelle giuste sempre più di rado (5 livelli).',
    controls: [
      info,
      ctl('Tonalità', chips('Tonalità', [['gradual', 'Un po\' alla volta'], ['all', 'Tutte subito']], s.keys, v => { s.keys = v; save(); }),
        'Un po\' alla volta: si parte da C G D A E F e se ne aggiunge una quando le altre vanno bene.'),
      ctl('Carte per sessione', countControl('Carte', s, save, 'carte')),
    ],
    start: () => start(ctx, s),
  });
}

function start(ctx, s) {
  const states = cardStates();
  const session = (store.getStato('fc-sessione') || 0) + 1;
  store.setStato('fc-sessione', session, true);
  const keys = openKeys(states, s.keys === 'all');
  const ids = majorDeck().filter(id => keys.includes(cardKey(id)));
  const picked = pickCards(ids, states, session, Math.min(s.count, ids.length));
  runQuiz(ctx, {
    ex: EX, total: picked.length, impostazioni: s,
    pcAnswers: true,                                   // si risponde con i 12 box A … G#/Ab
    restart: () => start(ctx, s),
    next: i => majorCard(picked[i]),
    detail: q => ({ card: q.id, kind: q.kind }),
    onAnswered(q, res) {
      const next = leitnerAnswer(states[q.id], res.ok, session);
      states[q.id] = next;
      store.setStato('fc:' + q.id, next, true);           // subito: vale anche se la sessione si interrompe
    },
    extraMetrics: () => ({ mastered: mastered(majorDeck(), cardStates()) }),
    summaryExtra(card) {
      const all = cardStates();
      card.appendChild(el('p', { class: 'done-note', text: `Carte padroneggiate (livello ${LEVELS}): ${pct(mastered(majorDeck(), all))}.` }));
    },
  });
}
