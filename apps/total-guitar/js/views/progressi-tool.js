/**
 * progressi-tool.js — Progressi → «Esercizi del tool»: i progressi di Guitar Trainer (record e storico dei
 * drill), con in cima il passaggio al Riepilogo di Total Guitar.
 */
import * as progressi from '../../../guitar-trainer/js/views/progressi.js';
import { progressSwitch } from './statistiche.js';

export async function render(ctx) {
  await progressi.render(ctx);
  ctx.view.prepend(progressSwitch('tool'));
}
