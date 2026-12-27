// Prova nel browser contro il finto Supabase (vedi README.md in questa cartella).
//   MODULI=<cartella con node_modules> node prova-browser.mjs <cartella-brani> <cartella-screenshot>
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const moduli = process.env.MODULI || process.cwd();
const richiedi = createRequire(path.join(moduli, 'x.js'));
const { chromium } = createRequire(path.join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright');
const SUPA = path.join(path.dirname(richiedi.resolve('@supabase/supabase-js/package.json')), 'dist/umd/supabase.js');
const [brani, foto] = process.argv.slice(2);
fs.mkdirSync(foto, { recursive: true });
const URL0 = 'http://localhost:8765';
const esiti = [];
const controlla = (nome, ok, extra = '') => { esiti.push(ok); console.log(ok ? 'ok ' : 'NO ', nome, extra); };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errori = [];
async function nuovaPagina(opzioni) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...opzioni });
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: SUPA, contentType: 'text/javascript' }));
  const p = await ctx.newPage();
  p.on('pageerror', e => errori.push(e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errori.push(m.text().slice(0, 300)); });
  return p;
}
async function entra(p, email = 'uno@prova.test') {
  await p.goto(URL0 + '/index.html');
  await p.fill('#login-email', email);
  await p.fill('#login-password', 'x');
  await p.click('#login-submit');
  await p.waitForSelector('#app-grid a[data-app=guitarslice]');
}
const scatta = (p, nome) => p.screenshot({ path: `${foto}/${nome}.png` });
// la riga con quel titolo (non quelle che citano il nome nella seconda riga)
const riga = (p, testo) => p.locator('#elenco .riga', { has: p.locator('strong', { hasText: testo }) });
const azione = async (p, r, voce) => { await r.getByRole('button', { name: /^Azioni/ }).click(); await p.locator('.finestra .scelta', { hasText: voce }).click(); };
const attendiSpartito = p => p.waitForFunction(() => document.querySelector('#spartito .at-surface svg') && document.querySelector('#messaggio').hidden, null, { timeout: 30000 });
const attendiAudio = p => p.waitForFunction(() => !document.querySelector('#btn-play').disabled, null, { timeout: 60000 });

/* ---- senza accesso ---- */
{
  const p = await nuovaPagina({});
  await p.goto(URL0 + '/apps/guitarslice/index.html');
  await p.waitForURL(/index\.html\?next=apps%2Fguitarslice%2F/);
  controlla('senza login si torna alla home', true);
  const chiave = await p.evaluate(() => JSON.parse(localStorage.getItem('tabshelf.config')).key);
  for (const t of ['cartelle', 'tablature', 'parti', 'sync', 'impostazioni']) {
    const r = await fetch(`${URL0}/rest/v1/guitarslice_${t}?select=*`, { headers: { apikey: chiave, authorization: 'Bearer ' + chiave } });
    controlla('anonimo non legge ' + t, !r.ok, r.status);
  }
  await p.context().close();
}

/* ---- PC: libreria ---- */
const pc = await nuovaPagina({ viewport: { width: 1366, height: 768 } });
await entra(pc);
await scatta(pc, '00-home');
await pc.click('#app-grid a[data-app=guitarslice]');
await pc.waitForSelector('#elenco .vuoto');
await scatta(pc, '01-libreria-vuota');

const crea = async nome => { await pc.fill('.finestra input', nome); await pc.click('.finestra button[type=submit]'); };
await pc.click('#btn-cartella'); await crea('Rock');
await riga(pc, 'Rock').waitFor();
await azione(pc, riga(pc, 'Rock'), 'Nuova sottocartella'); await crea('Assoli');
await pc.click('#btn-cartella'); await crea('Blues');
await riga(pc, 'Blues').waitFor().catch(() => {});

const finti = path.join(foto, 'rotto.gp5'); fs.writeFileSync(finti, 'non sono una tablatura');
const pdf = path.join(foto, 'foglio.pdf'); fs.writeFileSync(pdf, '%PDF-1.4');
await pc.setInputFiles('#file', [...fs.readdirSync(brani).map(f => path.join(brani, f)), finti, pdf]);
await pc.waitForSelector('.finestra .errori', { timeout: 30000 });
const errs = await pc.locator('.finestra .errori li').allInnerTexts();
controlla('file non validi segnalati', errs.length === 2, errs.join(' | '));
await pc.click('.finestra button[type=submit]');
await pc.waitForTimeout(500);
controlla('cinque formati caricati', await pc.locator('#elenco a[href^="#/brano/"]').count() === 5);
const testi = await pc.locator('#elenco .righe').innerText();
controlla('accenti dei file gp5', testi.includes('Città cinque') && testi.includes('Più Prove'), JSON.stringify(testi));
await scatta(pc, '02-libreria');

await azione(pc, riga(pc, 'Città cinque'), 'Sposta in');
await pc.locator('.finestra .scelta', { hasText: 'Assoli' }).click();
await pc.waitForTimeout(500);
controlla('spostato con il menu', (await riga(pc, 'Città cinque').innerText()).includes('Rock / Assoli'));
await riga(pc, 'Scala di tre').dragTo(pc.locator('#lato a.voce', { hasText: 'Blues' }));
await pc.waitForTimeout(500);
controlla('spostato trascinando', (await riga(pc, 'Scala di tre').innerText()).includes('Blues'));

await pc.fill('#cerca', 'citta');
controlla('ricerca', await pc.locator('#elenco .riga').count() === 1);
await pc.fill('#cerca', '');
await riga(pc, 'Arpeggio').getByRole('button', { name: /preferiti/ }).click();
await pc.waitForTimeout(400);
await pc.click('#lato a[href="#/preferiti"]');
await pc.waitForTimeout(400);
controlla('preferiti', await pc.locator('#elenco .riga').count() === 1);

// ciclo di cartelle: rifiutato dal database
const ciclo = await pc.evaluate(async () => {
  const d = await import('./js/dati.js');
  const { cartelle } = await d.leggiLibreria();
  const rock = cartelle.find(c => c.nome === 'Rock'), assoli = cartelle.find(c => c.nome === 'Assoli');
  try { await d.modificaCartella(rock.id, { padre_id: assoli.id }); return 'accettato'; } catch (e) { return e.codice; }
});
controlla('ciclo di cartelle rifiutato', ciclo === 'ciclo', ciclo);

// eliminazione di una cartella non vuota, tenendo il contenuto
await pc.click('#lato a[href="#/"]');
await pc.waitForTimeout(300);
const rockLink = pc.locator('#lato a.voce', { hasText: 'Rock' });
await rockLink.click(); await pc.waitForTimeout(400);
await pc.locator('.elenco-testa button').click();
await pc.locator('.finestra .scelta', { hasText: 'Elimina' }).click();
await scatta(pc, '03-cartella-non-vuota');
await pc.locator('.finestra .scelta', { hasText: 'sposta il contenuto' }).click();
await pc.locator('.finestra-piede button', { hasText: 'Elimina' }).click();
await pc.waitForTimeout(800);
controlla('cartella eliminata, sottocartella salita', await pc.locator('#lato a.voce', { hasText: 'Rock' }).count() === 0 && await pc.locator('#lato a.voce', { hasText: 'Assoli' }).count() === 1);

/* ---- un altro utente non vede nulla ---- */
{
  const p = await nuovaPagina({});
  await entra(p, 'due@prova.test');
  await p.goto(URL0 + '/apps/guitarslice/index.html');
  await p.waitForSelector('#elenco .vuoto');
  const file = await (await fetch(URL0 + '/_file')).json();
  const r = await p.evaluate(async f => {
    const c = await window.Toolbox.getClient();
    const { data, error } = await c.storage.from('guitarslice').download(f);
    return { letto: !!data, errore: error?.message };
  }, file[0].replace('guitarslice/', ''));
  controlla('un altro utente non vede brani né file', !r.letto, r.errore);
  const anonimo = await fetch(`${URL0}/storage/v1/object/${file[0]}`);
  controlla('anonimo non scarica file', !anonimo.ok, anonimo.status);
  await p.context().close();
}

/* ---- PC: player ---- */
await pc.click('#lato a[href="#/"]');
await riga(pc, 'Prova del ritornello').first().locator('.riga-apri').click();
await attendiSpartito(pc); await attendiAudio(pc);
await pc.waitForTimeout(800);
await scatta(pc, '04-player-pc');
await pc.keyboard.press('Space');
await pc.waitForTimeout(3000);
const dopo = await pc.locator('#tempo').innerText();
controlla('la riproduzione avanza', !dopo.startsWith('0:00'), dopo);
await scatta(pc, '05-player-in-riproduzione');
await pc.keyboard.press('Space');
await pc.keyboard.press('-'); await pc.keyboard.press('-');
controlla('velocità da tastiera', await pc.locator('#vel-valore').innerText() === '90%');
for (let i = 0; i < 30; i++) await pc.locator('#vel-meno').click({ force: true, timeout: 500 }).catch(() => {});
controlla('velocità minima 25%', await pc.locator('#vel-valore').innerText() === '25%');
await pc.click('#vel-valore');
await pc.click('#btn-inizio');
await pc.waitForTimeout(300);
await pc.keyboard.press('ArrowRight'); await pc.keyboard.press('ArrowRight');
await pc.waitForTimeout(400);
controlla('frecce: battuta successiva', await pc.locator('#battuta').innerText() === 'Battuta 3', await pc.locator('#battuta').innerText());
// il ritornello: la sequenza suonata è più lunga delle battute scritte
await pc.keyboard.press('ArrowRight');
await pc.waitForTimeout(400);
controlla('ritornello: dopo il finale 1 si torna alla battuta 1', await pc.locator('#battuta').innerText() === 'Battuta 1', await pc.locator('#battuta').innerText());

// clic su una nota
await pc.click('#btn-inizio'); await pc.waitForTimeout(300);
const punto = await pc.evaluate(() => {
  const t = [...document.querySelectorAll('#spartito .at-surface text')].filter(t => /^\d+$/.test(t.textContent.trim()) && getComputedStyle(t).fontSize === '14px' || false);
  const r = (t[12] || t[t.length - 1])?.getBoundingClientRect();
  return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
});
if (punto) await pc.mouse.click(punto.x, punto.y);
else { const r = await pc.locator('#spartito .at-surface').boundingBox(); await pc.mouse.click(r.x + r.width * 0.7, r.y + 90); }
await pc.waitForTimeout(400);
controlla('clic su una nota sposta la posizione', (await pc.locator('#battuta').innerText()) !== 'Battuta 1', await pc.locator('#battuta').innerText());

await pc.click('#btn-impostazioni');
await pc.waitForTimeout(600);
await scatta(pc, '06-impostazioni-pc');
await pc.locator('#tracce button', { hasText: 'Basso' }).click();
await pc.waitForTimeout(1500);
await pc.locator('#seg-pentagramma [data-v=si]').click();
await pc.waitForTimeout(1500);
await scatta(pc, '07-basso-con-pentagramma');
await pc.locator('#seg-vista [data-v=riga]').click();
await pc.waitForTimeout(1500);
await scatta(pc, '08-riga-continua');
await pc.locator('#seg-vista [data-v=pagina]').click();
await pc.locator('#seg-pentagramma [data-v=no]').click();
await pc.locator('#tracce button', { hasText: 'Chitarra' }).click();
await pc.click('#chiudi-pannello');
await pc.click('#player [data-tk-theme]');
await pc.waitForTimeout(2000);
await scatta(pc, '09-player-scuro');
await pc.click('#btn-indietro');
await pc.waitForSelector('#elenco .riga');
await pc.waitForTimeout(400);
await scatta(pc, '10-libreria-scura');
await pc.click('#lato a[href="#/recenti"]');
await pc.waitForTimeout(400);
controlla('recenti', await pc.locator('#elenco .riga').count() === 1);
await pc.click('#libreria [data-tk-theme]');

/* ---- ogni formato si apre ---- */
await pc.click('#lato a[href="#/"]'); await pc.waitForTimeout(400);
const indirizzi = await pc.locator('#elenco a[href^="#/brano/"]').evaluateAll(a => a.map(x => [x.getAttribute('href'), x.innerText.split('\n')[0]]));
for (const [h, nome] of indirizzi) {
  await pc.evaluate(h => { location.hash = h; }, h);
  await pc.waitForFunction(n => document.querySelector('#brano-titolo').textContent && document.querySelector('#spartito .at-surface svg') && document.querySelector('#messaggio').hidden, nome, { timeout: 30000 });
  await attendiAudio(pc);
  controlla('si apre: ' + nome, true);
  if (nome.startsWith('Arpeggio')) { await pc.waitForTimeout(800); await scatta(pc, '11-dodici-battute'); }
  await pc.evaluate(() => { location.hash = '#/'; });
  await pc.waitForSelector('#libreria:not([hidden])');
}

/* ---- tablet ---- */
for (const [nome, vw, vh] of [['orizzontale', 1280, 800], ['verticale', 800, 1280]]) {
  for (const tema of ['chiaro', 'scuro']) {
    const p = await nuovaPagina({ viewport: { width: vw, height: vh }, hasTouch: true, isMobile: true });
    await p.addInitScript(t => localStorage.setItem('toolbox.theme', t), tema === 'scuro' ? 'dark' : 'light');
    await entra(p);
    await p.goto(URL0 + '/apps/guitarslice/index.html');
    await p.waitForSelector('#elenco .riga');
    await scatta(p, `t-${nome}-${tema}-libreria`);
    await riga(p, 'Prova del ritornello').first().locator('.riga-apri').tap();
    await attendiSpartito(p); await attendiAudio(p);
    await p.waitForTimeout(800);
    await scatta(p, `t-${nome}-${tema}-player`);
    await p.locator('#btn-impostazioni').tap(); await p.waitForTimeout(700);
    await scatta(p, `t-${nome}-${tema}-impostazioni`);
    const piccoli = await p.evaluate(() => [...document.querySelectorAll('#player button, #player a.tondo')]
      .filter(b => b.offsetParent).map(b => [b.id || b.textContent, b.getBoundingClientRect()]).filter(([, r]) => r.width < 43.5 || r.height < 43.5).map(([n, r]) => `${n} ${r.width}x${r.height}`));
    controlla(`tablet ${nome} ${tema}: pulsanti ≥ 44 px`, !piccoli.length, piccoli.join(', '));
    await p.context().close();
  }
}

/* ---- eliminazione ---- */
await azione(pc, riga(pc, 'Arpeggio'), 'Elimina');
await pc.locator('.finestra-piede button', { hasText: 'Elimina' }).click();
await pc.waitForTimeout(800);
const rimasti = await (await fetch(URL0 + '/_file')).json();
controlla('eliminando il brano si elimina il file', rimasti.length === 4, rimasti.length);

/* ---- rinomina, trascinamento di file, uscita durante il caricamento, elimina tutto ---- */
await azione(pc, riga(pc, 'Scala di tre'), 'Titolo e artista');
await pc.fill('.finestra #f-titolo', 'Scala rinominata'); await pc.click('.finestra button[type=submit]');
await riga(pc, 'Scala rinominata').waitFor();
controlla('rinomina brano', true);
await azione(pc, riga(pc, /^Blues$/), 'Rinomina');
await pc.fill('.finestra input', 'Blues lento'); await pc.click('.finestra button[type=submit]');
await riga(pc, 'Blues lento').waitFor();
controlla('rinomina cartella', true);

const contenuto = fs.readFileSync(path.join(brani, 'scala.gp3')).toString('base64');
await riga(pc, 'Blues lento').locator('.riga-apri').click(); await pc.waitForTimeout(500);
await pc.evaluate(b => {
  const dt = new DataTransfer();
  dt.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], 'trascinato.gp3'));
  const z = document.querySelector('#elenco');
  for (const tipo of ['dragenter', 'dragover', 'drop']) z.dispatchEvent(new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer: dt }));
}, contenuto);
await pc.waitForTimeout(1500);
controlla('file trascinato nella cartella aperta', await pc.locator('#elenco a[href^="#/brano/"]').count() === 2);

const prima = errori.length;
const uno = await pc.locator('#elenco a[href^="#/brano/"]').first().getAttribute('href');
for (const attesa of [0, 30, 120, 300]) {
  await pc.evaluate(h => { location.hash = h; }, uno); await pc.waitForTimeout(attesa);
  await pc.evaluate(() => history.back()); await pc.waitForTimeout(200);
}
await pc.evaluate(h => { location.hash = h; }, uno);
await attendiSpartito(pc); await attendiAudio(pc);
controlla('entrare e uscire in fretta non rompe il player', errori.length === prima, errori.slice(prima).join(' | '));
await pc.click('#btn-indietro'); await pc.waitForSelector('#libreria:not([hidden])');

await pc.click('#lato a[href="#/"]'); await pc.waitForTimeout(500);
const quanti = (await (await fetch(URL0 + '/_file')).json()).length;
await azione(pc, riga(pc, 'Blues lento'), 'Elimina');
await pc.locator('.finestra .scelta', { hasText: 'con tutto il contenuto' }).click();
await pc.locator('.finestra-piede button', { hasText: 'Elimina' }).click();
await pc.waitForTimeout(1500);
const poi = (await (await fetch(URL0 + '/_file')).json()).length;
controlla('elimina cartella con tutto: spariscono cartella e file', quanti - poi === 2 && await riga(pc, 'Blues lento').count() === 0, `${quanti} → ${poi}`);

console.log('\nerrori in console:', errori.length ? '\n' + [...new Set(errori)].join('\n') : 'nessuno');
console.log(`${esiti.filter(Boolean).length}/${esiti.length} controlli superati`);
await browser.close();
process.exit(esiti.every(Boolean) ? 0 : 1);
