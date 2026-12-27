// Crea piccoli brani ORIGINALI di prova in tutti i formati, in una cartella fuori dalla repo.
//   node genera-brani.mjs <cartella-uscita>     (poi: python genera_brani.py <cartella-uscita>)
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as alphaTab from '../vendor/alphatab/alphaTab.core.min.mjs';

const fuori = process.argv[2];
fs.mkdirSync(fuori, { recursive: true });

// due tracce (chitarra e basso), ritornello con due finali, cambi di tempo e di metrica
const tex = `\\title "Prova del ritornello" \\artist "Banco di prova" \\tempo 100
\\track "Chitarra" \\staff {tabs} \\tuning (e4 b3 g3 d3 a2 e2)
\\ts (4 4) \\ro :8 0.6 2.6 3.6 0.5 2.5 3.5 0.4 2.4 | :4 2.3 0.2 1.2 3.2 |
\\ae 1 \\rc 2 :4 0.1 1.1 3.1 1.1 | \\ae 2 :2 3.1 0.1 |
\\ts (3 4) \\tempo 140 :4 5.3 7.3 5.2 | :8 8.2 7.2 5.2 7.3 5.3 7.4 |
\\ts (6 8) :8 7.4 5.3 7.3 5.3 7.4 5.4 |
\\ts (4 4) \\tempo 80 :1 (0.6 2.5 2.4) | :16 0.2 1.2 3.2 1.2 0.2 1.2 3.2 1.2 :8 0.1 3.1 0.1 3.1 | :1 (3.6 2.5 0.4 0.3)
\\track "Basso" \\staff {tabs} \\tuning (g2 d2 a1 e1)
\\ts (4 4) :4 0.4 3.4 0.3 2.3 | :2 0.2 2.2 | :1 0.4 | :1 3.4 |
\\ts (3 4) :4 5.3 5.3 7.3 | :2 5.2{d} |
\\ts (6 8) :4 7.3{d} 5.3{d} |
\\ts (4 4) :1 0.4 | :1 1.3 | :1 3.4`;

const settings = new alphaTab.Settings();
const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex, settings);
const gp = new alphaTab.exporter.Gp7Exporter().export(score, settings);
fs.writeFileSync(`${fuori}/ritornello.gp`, gp);

// .gpx (Guitar Pro 6): lo stesso score.gpif dentro il contenitore BCFS a settori
function voceZip(zip, nome) {
  const b = Buffer.from(zip);
  for (let i = 0; i + 30 < b.length; i++) {
    if (b.readUInt32LE(i) !== 0x02014b50) continue;                  // indice centrale
    const metodo = b.readUInt16LE(i + 10), n = b.readUInt32LE(i + 20), ln = b.readUInt16LE(i + 28), dove = b.readUInt32LE(i + 42);
    if (b.toString('utf8', i + 46, i + 46 + ln) !== nome) continue;
    const inizio = dove + 30 + b.readUInt16LE(dove + 26) + b.readUInt16LE(dove + 28);
    const dati = b.subarray(inizio, inizio + n);
    return metodo === 8 ? zlib.inflateRawSync(dati) : dati;
  }
  throw new Error('manca ' + nome);
}
const gpif = voceZip(gp, 'Content/score.gpif');
const SETTORE = 0x1000, pezzi = Math.ceil(gpif.length / SETTORE);
const bcfs = Buffer.alloc(4 + SETTORE * (2 + pezzi));
bcfs.write('BCFS');
const corpo = bcfs.subarray(4), testa = SETTORE;   // la voce del file sta nel settore 1
corpo.writeInt32LE(2, testa);
corpo.write('score.gpif', testa + 4);
corpo.writeInt32LE(gpif.length, testa + 0x8c);
for (let i = 0; i < pezzi; i++) {
  corpo.writeInt32LE(2 + i, testa + 0x94 + 4 * i);
  gpif.copy(corpo, SETTORE * (2 + i), i * SETTORE, (i + 1) * SETTORE);
}
fs.writeFileSync(`${fuori}/sei.gpx`, bcfs);

// verifica: i file si rileggono con le stesse battute
for (const f of ['ritornello.gp', 'sei.gpx']) {
  const s = alphaTab.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(fs.readFileSync(`${fuori}/${f}`)), settings);
  console.log(f, s.title, s.masterBars.length, 'battute', s.tracks.length, 'tracce');
}
