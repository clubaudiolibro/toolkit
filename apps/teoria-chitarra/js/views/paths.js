/**
 * Percorsi — i quattro percorsi con le lezioni (completate, disponibili, bloccate).
 */
import { el } from '../ui.js';
import { content } from '../content.js';
import * as store from '../store.js';
import { unlockedPaths, missingConditions } from '../progress.js';
import { UNLOCK } from '../config.js';
import { statuses, percent, lessonRow, lockText } from './common.js';

export function render(ctx) {
  ctx.setTitle('Percorsi');
  const st = statuses();
  const { unlocked } = unlockedPaths(content.manifest, store.getState(), UNLOCK);
  const wanted = ctx.params[0];
  let openedOne = false;

  for (const p of content.manifest.paths) {
    const pc = percent(p.id);
    const isOpen = unlocked.has(p.id);
    const empty = p.lessons.length === 0;
    const details = el('details', { class: 'tk-card path' + (isOpen ? '' : ' is-locked'), id: 'p-' + p.id });
    const shouldOpen = wanted ? wanted === p.id : (!openedOne && isOpen && !empty && pc.done < pc.total);
    if (shouldOpen) { details.open = true; openedOne = true; }
    const missing = missingConditions(content.manifest, store.getState(), p.id, UNLOCK);
    let status;
    if (empty) status = missing.length ? lockText({ status: 'locked', reason: { type: 'path', missing } }) : 'Lezioni in preparazione';
    else if (!isOpen) status = lockText({ status: 'locked', reason: { type: 'path', missing } });
    else status = `${pc.done} di ${pc.total} lezioni`;
    details.appendChild(el('summary', {},
      el('span', { class: 'path-head' },
        el('span', { class: 'path-title', text: p.title }),
        el('span', { class: 'path-sub', text: status })),
      !empty ? el('span', { class: 'tk-badge' + (isOpen ? '' : ' tk-badge--neutral'), text: Math.floor(pc.percent) + '%' }) : el('span', { class: 'tk-badge tk-badge--neutral', text: 'In arrivo' })));
    const body = el('div', { class: 'path-body' });
    if (p.description) body.appendChild(el('p', { class: 'muted', text: p.description }));
    if (empty) body.appendChild(el('p', { class: 'muted', text: 'Le lezioni di questo percorso sono in preparazione.' }));
    const rows = el('div', { class: 'rows' });
    p.lessons.forEach(id => rows.appendChild(lessonRow(id, st[id])));
    body.appendChild(rows);
    details.appendChild(body);
    ctx.view.appendChild(details);
  }
  if (wanted) {
    const target = document.getElementById('p-' + wanted);
    if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
  }
}
