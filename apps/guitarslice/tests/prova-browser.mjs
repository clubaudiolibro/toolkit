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
controlla('cartella eliminata, sottocartella salita', await pc.locator('#lato a.voce', { hasText: 'Rock' }).count() === 0 && await pc.locator('#lato a.voce', { hasText: /^Assoli$/ }).count() === 1);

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

/* ================= fase 2: pratica ================= */
{
  const p = await nuovaPagina({ viewport: { width: 1366, height: 768 } });
  await entra(p);
  await p.goto(URL0 + '/apps/guitarslice/index.html');
  await p.waitForSelector('#elenco .riga');
  await p.setInputFiles('#file', [path.join(brani, 'ritornello.gp'), path.join(brani, 'arpeggio.gp4')]);
  await p.waitForTimeout(1500);
  const lib = await p.evaluate(async () => (await (await import('./js/dati.js')).leggiLibreria()).tablature);
  const lungo = lib.filter(t => t.titolo.startsWith('Arpeggio')).at(-1).id, corto = lib.filter(t => t.titolo.startsWith('Prova')).at(-1).id;
  const apri = async id => { await p.evaluate(i => { location.hash = '#/brano/' + i; }, id); await attendiSpartito(p); await attendiAudio(p); await p.waitForTimeout(600); };
  const premuto = async sel => await p.getAttribute(sel, 'aria-pressed') === 'true';
  const battutaOra = () => p.locator('#battuta').innerText();
  // il centro di ogni numero di tasto, in ordine di lettura
  const note = () => p.evaluate(() => [...document.querySelectorAll('#spartito .at-surface text')]
    .filter(t => /^\d+$/.test(t.textContent.trim()) && parseFloat(getComputedStyle(t).fontSize) > 12)
    .map(t => t.getBoundingClientRect()).map(r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }))
    .sort((a, b) => a.x - b.x));
  const riga1 = async () => { const n = await note(), y = Math.min(...n.map(q => q.y)); return n.filter(q => q.y < y + 100); };

  await apri(lungo);
  const attrib = async () => p.locator('#spartito .at-surface').screenshot({ clip: undefined }).then(() => null);
  const firma = { x: 1250, y: 78, width: 110, height: 24 };          // dove alphaTab scrive la sua firma (vedi screenshot 11)
  const senzaLoop = await p.screenshot({ clip: firma });

  // pulsante: loop sulla battuta corrente
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
  await p.click('#btn-loop'); await p.waitForTimeout(500);
  controlla('loop dal pulsante', await premuto('#btn-loop') && await p.locator('.maniglia').count() === 2 && await p.locator('.velo').count() > 2);
  controlla('la firma di alphaTab non è coperta dai veli', senzaLoop.equals(await p.screenshot({ clip: firma })));
  await scatta(p, '20-loop-pulsante');
  await p.keyboard.press('Space'); await p.waitForTimeout(5500);
  controlla('il loop di una battuta si ripete', await battutaOra() === 'Battuta 2', await battutaOra());
  await p.keyboard.press('Space');

  // maniglia di destra trascinata fino alla quarta battuta
  const h = await p.locator('.maniglia-a i').boundingBox();
  const n = await riga1();
  await p.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await p.mouse.down();
  await p.mouse.move(n[13].x, n[13].y, { steps: 12 }); await p.mouse.up();
  await p.waitForTimeout(400);
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  controlla('maniglia: il loop si allunga', await battutaOra() === 'Battuta 4', await battutaOra());
  await scatta(p, '21-loop-allungato');
  await p.keyboard.press('l'); await p.waitForTimeout(300);
  controlla('tasto L toglie il loop', !await premuto('#btn-loop') && await p.locator('.velo').count() === 0);

  // trascinamento con il mouse sullo spartito
  const m = await riga1();
  await p.mouse.move(m[2].x, m[2].y); await p.mouse.down(); await p.mouse.move(m[6].x, m[6].y, { steps: 10 }); await p.mouse.up();
  await p.waitForTimeout(500);
  controlla('trascinando si crea un loop', await premuto('#btn-loop') && await p.locator('.maniglia').count() === 2);
  await scatta(p, '22-loop-trascinato');
  await p.mouse.click(m[14].x, m[14].y); await p.waitForTimeout(300);
  controlla('tocco fuori dal loop: resta dov’è', /fuori dal loop/.test(await p.locator('#avviso').innerText()));

  // velocità progressiva sul loop
  await p.click('#btn-loop'); await p.click('#btn-inizio'); await p.waitForTimeout(300);
  await p.click('#btn-loop'); await p.waitForTimeout(300);
  await p.click('#btn-progressiva');
  for (let i = 0; i < 16; i++) await p.click('[data-d="+da"]');       // 60 → 140
  for (let i = 0; i < 30; i++) await p.click('[data-d="+a"]');        // 100 → 200
  for (let i = 0; i < 2; i++) await p.click('[data-d="-ripetizioni"]');
  for (let i = 0; i < 25; i++) await p.click('[data-d="+passo"]');    // 5 → 30
  await scatta(p, '23-progressiva');
  await p.click('.finestra button[type=submit]');
  await p.waitForTimeout(200);
  controlla('progressiva: parte dalla velocità iniziale', await p.locator('#vel-valore').innerText() === '140%');
  await p.keyboard.press('Space');
  await p.waitForFunction(() => document.querySelector('#vel-valore').textContent === '200%', null, { timeout: 15000 }).catch(() => {});
  controlla('progressiva: sale a ogni giro fino alla finale', await p.locator('#vel-valore').innerText() === '200%', await p.locator('#stato-audio').innerText());
  await p.keyboard.press('Space');
  await p.click('#btn-progressiva');
  controlla('progressiva: si ferma', !await premuto('#btn-progressiva'));

  // metronomo, conto, velocità, mixer, note
  await p.click('#vel-valore'); await p.keyboard.press('-');
  await p.keyboard.press('m'); await p.click('#btn-conto');
  controlla('metronomo e conto attivi', await premuto('#btn-metronomo') && await premuto('#btn-conto'));
  // conto alla rovescia: per una battuta (circa 2,3 s) il brano resta fermo
  await p.click('#btn-loop'); await p.click('#btn-inizio'); await p.waitForTimeout(300);
  const tempo = () => p.locator('#tempo').innerText();
  await p.keyboard.press('Space'); await p.waitForTimeout(1500);
  const durante = await tempo(); await p.waitForTimeout(3000);
  const poi = await tempo(); await p.keyboard.press('Space');
  controlla('conto alla rovescia: prima una battuta, poi parte', durante.startsWith('0:00') && !poi.startsWith('0:00'), durante + ' → ' + poi);
  await p.click('#btn-inizio'); await p.click('#btn-loop'); await p.waitForTimeout(300);
  await apri(corto);
  controlla('ogni brano ha le sue impostazioni', await p.locator('#vel-valore').innerText() === '100%' && !await premuto('#btn-metronomo') && !await premuto('#btn-loop'));
  await p.click('#btn-mixer'); await p.waitForTimeout(400);
  const canali = p.locator('.canale');
  controlla('mixer: una riga per traccia', await canali.count() === 2);
  await canali.nth(1).locator('.ms').first().click();
  await canali.nth(0).locator('.ms').nth(1).click();
  await canali.nth(0).locator('input').fill('60');
  await p.locator('#volume').fill('80');
  await scatta(p, '24-mixer');
  await p.click('#btn-impostazioni');
  await p.fill('#note', 'Attenzione al ritornello');
  await p.locator('#note').press('Space'); await p.waitForTimeout(200);
  controlla('nelle note lo spazio non avvia il brano', await p.getAttribute('#btn-play', 'aria-label') === 'Riproduci');
  await p.click('#zoom-meno');
  await p.locator('#tracce button', { hasText: 'Basso' }).click();
  await scatta(p, '25-note');
  await p.waitForTimeout(1500);
  await p.context().close();

  // un altro dispositivo: ritrova tutto
  const t = await nuovaPagina({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  await entra(t);
  await t.goto(URL0 + '/apps/guitarslice/index.html#/brano/' + lungo);
  await attendiSpartito(t); await attendiAudio(t); await t.waitForTimeout(800);
  controlla('altro dispositivo: velocità, metronomo, conto e loop', await t.locator('#vel-valore').innerText() === '95%'
    && await t.getAttribute('#btn-metronomo', 'aria-pressed') === 'true' && await t.getAttribute('#btn-conto', 'aria-pressed') === 'true'
    && await t.getAttribute('#btn-loop', 'aria-pressed') === 'true' && await t.locator('.maniglia').count() === 2);
  await scatta(t, '26-tablet-loop');

  // con il dito: la pagina scorre, le maniglie si trascinano
  const cdp = await t.context().newCDPSession(t);
  const dito = async (da, a) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [da] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: da.x + (a.x - da.x) * i / 8, y: da.y + (a.y - da.y) * i / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await t.waitForTimeout(700);
  };
  await t.locator('#btn-loop').tap(); await t.waitForTimeout(300);
  await dito({ x: 600, y: 500 }, { x: 600, y: 200 });
  const sceso = await t.evaluate(() => document.querySelector('#scorre').scrollTop);
  controlla('un dito scorre la pagina (e non crea loop)', sceso > 50 && await t.locator('.maniglia').count() === 0, sceso);
  await t.evaluate(() => document.querySelector('#scorre').scrollTo(0, 0));
  await t.locator('#btn-loop').tap(); await t.waitForTimeout(500);
  const fine = await t.locator('.maniglia-a i').boundingBox(), prima = await t.locator('.maniglia-a').boundingBox();
  await dito({ x: fine.x + 9, y: fine.y + 9 }, { x: fine.x + 280, y: fine.y - 40 });
  const dopo = await t.locator('.maniglia-a').boundingBox();
  controlla('con il dito si trascina la maniglia', dopo.x > prima.x + 100 && await t.evaluate(() => document.querySelector('#scorre').scrollTop) === 0, `${prima.x} → ${dopo.x}`);
  await t.evaluate(i => { location.hash = '#/brano/' + i; }, corto); await attendiSpartito(t); await attendiAudio(t); await t.waitForTimeout(600);
  await t.locator('#btn-mixer').tap(); await t.waitForTimeout(500);
  const c = t.locator('.canale');
  controlla('altro dispositivo: mixer e traccia', await c.nth(1).locator('.ms').first().getAttribute('aria-pressed') === 'true'
    && await c.nth(0).locator('.ms').nth(1).getAttribute('aria-pressed') === 'true' && await c.nth(0).locator('input').inputValue() === '60'
    && await t.locator('#volume').inputValue() === '80' && await t.locator('#tracce button[aria-pressed=true]').textContent() === 'Basso');
  controlla('altro dispositivo: note', (await t.locator('#note').inputValue()).startsWith('Attenzione al ritornello'));
  await t.context().close();

  for (const [nome, vw, vh] of [['orizzontale', 1280, 800], ['verticale', 800, 1280]]) for (const tema of ['chiaro', 'scuro']) {
    const q = await nuovaPagina({ viewport: { width: vw, height: vh }, hasTouch: true, isMobile: true });
    await q.addInitScript(x => localStorage.setItem('toolbox.theme', x), tema === 'scuro' ? 'dark' : 'light');
    await entra(q);
    await q.goto(URL0 + '/apps/guitarslice/index.html#/brano/' + lungo);
    await attendiSpartito(q); await attendiAudio(q); await q.waitForTimeout(800);
    await scatta(q, `p2-${nome}-${tema}`);
    await q.locator('#btn-mixer').tap(); await q.waitForTimeout(500);
    await scatta(q, `p2-${nome}-${tema}-mixer`);
    const guai = await q.evaluate(() => {
      const b = [...document.querySelectorAll('#player button, #player a.tondo')].filter(x => x.offsetParent);
      const piccoli = b.filter(x => { const r = x.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map(x => x.id || x.textContent);
      const fuori = b.filter(x => x.getBoundingClientRect().right > innerWidth + 1).map(x => x.id);
      return [...piccoli, ...fuori];
    });
    controlla(`fase 2, tablet ${nome} ${tema}: pulsanti grandi e tutti dentro lo schermo`, !guai.length, guai.join(', '));
    await q.context().close();
  }
}

/* ================= fase 3: parti, nuova tablatura, sostituzione ================= */
{
  const p = await nuovaPagina({ viewport: { width: 1366, height: 768 } });
  await entra(p);
  await p.goto(URL0 + '/apps/guitarslice/index.html');
  await p.waitForSelector('#elenco .riga');
  await p.setInputFiles('#file', path.join(brani, 'arpeggio.gp4'));
  await p.waitForTimeout(1500);
  const leggiLib = () => p.evaluate(async () => { const l = await (await import('./js/dati.js')).leggiLibreria(); return { ...l, daControllare: [...l.daControllare] }; });
  const id = (await leggiLib()).tablature.filter(t => t.titolo.startsWith('Arpeggio')).sort((a, b) => a.creata_il.localeCompare(b.creata_il)).at(-1).id;
  const vai = async hash => { await p.evaluate(h => { location.hash = h; }, hash); await p.waitForTimeout(300); };
  await vai('#/brano/' + id); await attendiSpartito(p); await attendiAudio(p); await p.waitForTimeout(600);
  const durata = async () => (await p.locator('#tempo').innerText()).split(' / ').at(-1);
  const numeri = () => p.evaluate(() => [...document.querySelectorAll('#spartito .at-surface text')]
    .filter(t => /^\d+$/.test(t.textContent.trim()) && parseFloat(getComputedStyle(t).fontSize) > 15).length);   // i numeri di tasto, non quelli di battuta
  const tutte = await numeri();

  // loop sulla battuta 2, salvato come parte
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
  await p.click('#btn-loop'); await p.waitForTimeout(400);
  controlla('con un loop compaiono «Salva come parte» e «Crea nuova tablatura»', await p.locator('#azioni-loop').isVisible());
  await scatta(p, '30-azioni-loop');
  await p.click('#salva-parte'); await p.fill('#f-nome', 'Assolo di prova'); await p.click('.finestra button[type=submit]');
  await p.waitForTimeout(600);
  await p.click('#btn-parti'); await p.waitForTimeout(400);
  controlla('la parte compare nel menu Parti', /Assolo di prova[\s\S]*battuta 2/.test(await p.locator('#lista-parti').innerText()));
  await scatta(p, '31-menu-parti');

  // Focus
  await p.locator('#lista-parti a').first().click(); await p.waitForTimeout(1500);
  controlla('Focus: si vedono solo le battute della parte', await numeri() === 4, `${await numeri()} note su ${tutte}`);
  controlla('Focus: fascia con nome e ritorno', await p.locator('#fascia').isVisible() && await p.locator('#fascia-nome').innerText() === 'Assolo di prova');
  controlla('Focus: il tempo è quello della sola parte', await durata() === '0:02' && await p.locator('#battuta').innerText() === 'Battuta 2', await p.locator('#tempo').innerText());
  await p.click('#chiudi-pannello').catch(() => {});
  await scatta(p, '32-focus');
  await p.keyboard.press('Space'); await p.waitForTimeout(4000);
  controlla('Focus: finita la parte si ferma (senza loop)', await p.getAttribute('#btn-play', 'aria-label') === 'Riproduci' && await p.locator('#battuta').innerText() === 'Battuta 2');
  await p.click('#btn-loop'); await p.waitForTimeout(400);
  await p.keyboard.press('Space'); await p.waitForTimeout(5000);
  controlla('Focus: con il loop si ripete', await p.getAttribute('#btn-play', 'aria-label') === 'Pausa' && await p.locator('#battuta').innerText() === 'Battuta 2');
  await p.keyboard.press('Space'); await p.click('#btn-loop');
  await p.click('#fascia-esci'); await p.waitForTimeout(1500);
  controlla('«Brano intero» torna a tutto il brano con il loop di prima', await p.locator('#fascia').isHidden() && await numeri() === tutte && await p.getAttribute('#btn-loop', 'aria-pressed') === 'true');
  await p.click('#btn-loop');

  // sezione «Assoli e parti», preferiti, ricerca
  await vai('#/parti'); await p.waitForSelector('#elenco .riga');
  controlla('«Assoli e parti» elenca le parti', await p.locator('#elenco .riga').count() === 1 && /Assolo di prova/.test(await p.locator('#elenco').innerText()));
  await scatta(p, '33-assoli');
  await p.locator('#elenco .riga [aria-label="Aggiungi ai preferiti"]').click(); await p.waitForTimeout(600);
  await vai('#/preferiti'); await p.waitForTimeout(600);
  controlla('la parte preferita è anche fra i Preferiti', /Assolo di prova/.test(await p.locator('#elenco').innerText()));
  await vai('#/parti'); await p.fill('#cerca', 'zzz'); await p.waitForTimeout(200);
  controlla('ricerca fra le parti: nessun risultato', await p.locator('#elenco .riga').count() === 0);
  await p.fill('#cerca', 'arpeggio assolo'); await p.waitForTimeout(200);
  controlla('ricerca fra le parti per nome e brano', await p.locator('#elenco .riga').count() === 1);
  await p.fill('#cerca', '');

  // nuova tablatura dalla parte
  await p.locator('#elenco .riga [aria-label^="Azioni su"]').click();
  await p.locator('.finestra .scelta', { hasText: 'Crea nuova tablatura' }).click();
  await p.fill('#n-nome', 'Estratto di prova'); await scatta(p, '34-nuova');
  await p.click('.finestra button[type=submit]');
  await p.waitForSelector('.finestra h2:text("Tablatura creata")', { timeout: 20000 });
  await p.locator('.finestra button', { hasText: 'Aprila' }).click();
  await attendiSpartito(p); await attendiAudio(p); await p.waitForTimeout(800);
  const nuova = (await leggiLib()).tablature.find(t => t.titolo === 'Estratto di prova');
  controlla('nuova tablatura: file .gp indipendente di una battuta', nuova?.battute === 1 && nuova.file_path.endsWith('.gp') && await numeri() === 4, `${nuova?.battute} battute, ${await numeri()} note`);
  await scatta(p, '35-estratto');

  // sostituzione del file
  await vai('#/'); await p.waitForSelector('#elenco .riga');
  const menuBrano = async () => { const l = (await leggiLib()).tablature.find(t => t.id === id);
    await p.locator(`#elenco .riga:has(a[href="#/brano/${id}"]) [aria-label^="Azioni su"]`).click(); return l; };
  let prima = await menuBrano();
  controlla('il menu del brano mostra le parti', await p.locator('.finestra .scelta', { hasText: 'Parti (1)' }).count() === 1);
  let scegli = p.waitForEvent('filechooser');
  await p.locator('.finestra .scelta', { hasText: 'Sostituisci file' }).click();
  await (await scegli).setFiles({ name: 'rotto.gp', mimeType: 'application/octet-stream', buffer: Buffer.from('non è un brano') });
  await p.waitForTimeout(800);
  controlla('file non valido: il brano resta com’era', (await leggiLib()).tablature.find(t => t.id === id).file_path === prima.file_path && /non si riesce/.test(await p.locator('#avviso').innerText()));
  prima = await menuBrano();
  scegli = p.waitForEvent('filechooser');
  await p.locator('.finestra .scelta', { hasText: 'Sostituisci file' }).click();
  await (await scegli).setFiles(path.join(brani, 'ritornello.gp'));
  await p.waitForSelector('.finestra h2:text("Il numero di battute è diverso")');
  controlla('avviso prima di cambiare il numero di battute', /12[\s\S]*10[\s\S]*da controllare/.test(await p.locator('.finestra').innerText()));
  await scatta(p, '36-sostituisci');
  await p.locator('.finestra button', { hasText: 'Annulla' }).click(); await p.waitForTimeout(400);
  controlla('annullando non cambia niente', (await leggiLib()).tablature.find(t => t.id === id).file_path === prima.file_path);
  await menuBrano();
  scegli = p.waitForEvent('filechooser');
  await p.locator('.finestra .scelta', { hasText: 'Sostituisci file' }).click();
  await (await scegli).setFiles(path.join(brani, 'ritornello.gp'));
  await p.locator('.finestra button', { hasText: 'Sostituisci' }).click(); await p.waitForTimeout(1500);
  const dopo = await leggiLib(), t = dopo.tablature.find(x => x.id === id);
  const parte = dopo.parti.find(x => x.tablatura_id === id);
  controlla('file sostituito: stesso brano, parti conservate e segnate', t.battute === 10 && t.file_path !== prima.file_path && t.titolo === prima.titolo && !!parte && dopo.daControllare.includes(parte.id));
  const vecchio = await p.evaluate(async f => { try { await (await import('./js/dati.js')).scaricaFile({ file_path: f }); return 'ancora lì'; } catch (e) { return 'tolto'; } }, prima.file_path);
  controlla('il file vecchio è stato tolto', vecchio === 'tolto');
  await vai('#/parti'); await p.waitForTimeout(600);
  controlla('la parte è segnata «da controllare»', /da controllare/.test(await p.locator('#elenco').innerText()));
  await scatta(p, '37-da-controllare');
  await p.locator('#elenco .riga [aria-label^="Azioni su"]').click();
  await p.locator('.finestra .scelta', { hasText: 'Ho controllato' }).click(); await p.waitForTimeout(800);
  controlla('«Ho controllato» toglie il segno', !/da controllare/.test(await p.locator('#elenco').innerText()));
  await p.context().close();

  for (const [nome, vw, vh] of [['orizzontale', 1280, 800], ['verticale', 800, 1280]]) for (const tema of ['chiaro', 'scuro']) {
    const q = await nuovaPagina({ viewport: { width: vw, height: vh }, hasTouch: true, isMobile: true });
    await q.addInitScript(x => localStorage.setItem('toolbox.theme', x), tema === 'scuro' ? 'dark' : 'light');
    await entra(q);
    await q.goto(`${URL0}/apps/guitarslice/index.html#/brano/${id}/parte/${parte.id}`);
    await attendiSpartito(q); await attendiAudio(q); await q.waitForTimeout(800);
    await q.locator('#btn-loop').tap(); await q.waitForTimeout(400);
    await scatta(q, `p3-${nome}-${tema}`);
    await q.locator('#btn-parti').tap(); await q.waitForTimeout(400);
    await scatta(q, `p3-${nome}-${tema}-parti`);
    const guai = await q.evaluate(() => [...document.querySelectorAll('#player button, #player a.tondo, #player a.tk-btn, #player a.traccia')].filter(x => x.offsetParent)
      .filter(x => { const r = x.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 || r.right > innerWidth + 1; }).map(x => x.id || x.textContent));
    controlla(`fase 3, tablet ${nome} ${tema}: Focus, pulsanti grandi e dentro lo schermo`, await q.locator('#fascia').isVisible() && !guai.length, guai.join(', '));
    await q.context().close();
  }
}

console.log('\nerrori in console:', errori.length ? '\n' + [...new Set(errori)].join('\n') : 'nessuno');
console.log(`${esiti.filter(Boolean).length}/${esiti.length} controlli superati`);
await browser.close();
process.exit(esiti.every(Boolean) ? 0 : 1);
