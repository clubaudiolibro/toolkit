/**
 * esercizi-home.js — scheda Esercizi: la home di Guitar Trainer con, in cima, il passaggio al catalogo.
 */
import * as home from '../../../guitar-trainer/js/views/home.js';
import { exerciseSwitch } from '../tg-ui.js';

export async function render(ctx) {
  await home.render(ctx);
  ctx.view.prepend(exerciseSwitch('drill'));
}
