/** backup.js — Impostazioni → Backup: esporta e ripristina il file JSON di NextMeal. */
import { el, icon, toast, confirmDialog, fmtDate } from '../ui.js';
import { BACKUP_MAX_DAYS } from '../config.js';
import {
  exportBackup, buildBackup, saveBackupFile, readBackupFile, restoreBackup, backupOverdue, backupStatusText,
} from '../backup.js';
import { notice } from '../components.js';

let busy = false;
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const summary = c => [plural(c.foods, 'cibo', 'cibi'), plural(c.templates, 'pasto tipo', 'pasti tipo'), plural(c.meals, 'pasto registrato', 'pasti registrati')].join(', ');

export function render(ctx) {
  ctx.setTitle('Backup');
  ctx.setBack('#/impostazioni');

  const buttons = [];
  const setBusy = on => { busy = on; buttons.forEach(b => { b.disabled = on; }); };
  const btn = (attrs, ...kids) => { const b = el('button', { type: 'button', ...attrs }, ...kids); buttons.push(b); return b; };

  const exportBtn = btn({ class: 'tk-btn tk-btn--primary btn-block', on: { click: async () => {
    if (busy) return;
    setBusy(true);
    exportBtn.lastChild.textContent = 'Preparo il file…';
    try {
      const b = await exportBackup();
      if (b) { toast('Backup salvato: ' + summary(b.counts) + '.', 'ok'); setBusy(false); ctx.rerender(); return; }
    } catch (e) { console.error(e); }
    exportBtn.lastChild.textContent = 'Esporta backup';
    setBusy(false);
  } } }, icon('backup'), el('span', { text: 'Esporta backup' }));

  const fileInput = el('input', { type: 'file', accept: '.json,application/json', hidden: true, on: { change: async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (file && !busy) await restoreFlow(file);
  } } });
  const restoreBtn = btn({ class: 'tk-btn btn-block', on: { click: () => { if (!busy) fileInput.click(); } } },
    icon('restore'), el('span', { text: 'Ripristina da un file…' }));

  async function restoreFlow(file) {
    let backup;
    try { backup = await readBackupFile(file); } catch (e) { toast(e.message, 'error'); return; }
    setBusy(true);
    restoreBtn.lastChild.textContent = 'Controllo i dati attuali…';
    let current;
    try { current = await buildBackup(); }
    catch (e) { console.error(e); restoreBtn.lastChild.textContent = 'Ripristina da un file…'; setBusy(false); return; }
    restoreBtn.lastChild.textContent = 'Ripristina da un file…';
    setBusy(false);

    const hasCurrent = current.counts.meals || current.counts.templates || current.counts.foods > 4;
    const ok = await confirmDialog({
      title: 'Sostituire tutti i dati?',
      text: 'Backup del ' + fmtDate(backup.created_at) + ': ' + summary(backup.counts) + '.\n\n'
        + 'I dati attuali (' + summary(current.counts) + ') verranno sostituiti da quelli del file, insieme a profilo, obiettivo e frequenze. '
        + (hasCurrent ? 'Prima scarico una copia di sicurezza dei dati attuali.' : ''),
      ok: 'Sostituisci tutto', danger: true,
    });
    if (!ok) return;

    setBusy(true);
    restoreBtn.lastChild.textContent = 'Ripristino in corso…';
    try {
      if (hasCurrent) {
        const saved = await saveBackupFile(current, 'nextmeal-prima-del-ripristino');
        if (!saved) { toast('Ripristino annullato: la copia di sicurezza non è stata salvata.', 'error'); throw new Error('annullato'); }
      }
      await restoreBackup(backup);
      toast('Dati ripristinati: ' + summary(backup.counts) + '.', 'ok');
      setBusy(false);
      ctx.go('#/oggi');
      return;
    } catch (e) {
      console.error(e);
      if (e.message !== 'annullato') {
        toast('Ripristino non riuscito: i tuoi dati non sono cambiati. ' + (navigator.onLine ? 'Il file potrebbe essere rovinato.' : 'Controlla la connessione e riprova.'), 'error');
      }
    }
    restoreBtn.lastChild.textContent = 'Ripristina da un file…';
    setBusy(false);
  }

  ctx.view.append(
    notice({ icon: 'backup', label: backupOverdue() ? 'Backup da fare' : 'Backup', title: backupStatusText(),
      text: backupOverdue() ? 'Ti consiglio di farne uno almeno ogni ' + BACKUP_MAX_DAYS + ' giorni.' : null, tone: backupOverdue() ? 'warn' : 'info' }),
    el('section', { class: 'card pad' },
      el('h2', { class: 'card-title' }, icon('backup'), 'Esporta'),
      el('p', { text: 'Scarica un file con catalogo, pasti tipo, pasti registrati, profilo e frequenze. Conservalo in un posto sicuro, per esempio Google Drive o iCloud. Il peso corporeo non è incluso: dopo un ripristino basta riscriverlo in Impostazioni.' }),
      exportBtn),
    el('section', { class: 'card pad' },
      el('h2', { class: 'card-title' }, icon('restore'), 'Ripristina'),
      el('p', { text: 'Scegli un file di backup (.json) creato da NextMeal: tutti i dati attuali verranno sostituiti. Prima ti chiedo conferma e scarico una copia di sicurezza.' }),
      el('p', { class: 'hint flush', text: 'Se il ripristino si interrompe non cambia niente. Il backup di tutta la Toolbox, dalla home, include anche NextMeal.' }),
      restoreBtn, fileInput));
}
