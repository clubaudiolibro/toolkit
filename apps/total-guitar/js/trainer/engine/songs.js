/**
 * songs.js — i 50 brani di «Suona il brano»: melodie popolari o di autori in pubblico dominio (solo dati, nessun DOM).
 *
 * Ogni melodia è scritta in GRADI dalla tonica, così si trasporta in qualsiasi tonalità con i nomi giusti:
 *   1 … 7        gradi della scala maggiore; b3, b6, b7, #4… con l'alterazione (nei brani in minore b3, b6, b7 sono scritti)
 *   ,  '         un'ottava sotto / sopra (5,  1')
 *   durata       niente = 1 tempo (semiminima) · / = mezzo · . = uno e mezzo · - = 2 · -. = 3 · -- = 4
 *   0            pausa          |  stanghetta
 * bar = tempi per battuta (in 6/8 sono 3 semiminime); se la prima battuta è più corta il brano parte in levare.
 * I test (test/trainer/melody.test.mjs) controllano che ogni battuta torni. Alcuni ritmi puntati sono semplificati.
 * L'id finisce nelle sessioni salvate (conteggio delle volte): non cambiarlo e non riusarlo.
 */
const R = (s, n = 2) => Array(n).fill(s).join(' | ');

const STELLA = '1 1 5 5 | 6 6 5- | 4 4 3 3 | 2 2 1-';
const GIOIA = '3 3 4 5 | 5 4 3 2 | 1 1 2 3';
const JINGLE = '3 3 3- | 3 3 3- | 3 5 1. 2/ | 3-- | 4 4 4. 4/ | 4 3 3 3/ 3/';
const MAC = '1 1 1 5, | 6, 6, 5,- | 3 3 2 2';
const CLAIR = '1 1 1 2 | 3- 2- | 1 3 2 2 | 1--';
const NOTTE = '6- 6 | 1\'. 7/ 6 | 5. 6/ 5 | 3-.';
const DECK = '5. 4/ 3 2 | 1 2 3 1 | 2/ 3/ 4/ 2/ 3. 2/ | 1 7, 1-';
const MINUET = '5 1/ 2/ 3/ 4/ | 5 1 1 | 6 4/ 5/ 6/ 7/ | 1\' 1 1 | 4 5/ 4/ 3/ 2/ | 3 4/ 3/ 2/ 1/';
const CANCAN = '1- 2/ 4/ 3/ 2/ | 5 5 5/ 6/ 3/ 4/ | 2 2 2/ 4/ 3/ 2/';
const SAILOR = '5 1 b3 5';
const AUGUSTIN = '5. 6/ 5/ 4/ | 3 1 1';

export const SONGS = [
  { id: 'fra-martino', title: 'Fra Martino', bar: 4, m: [R('1 2 3 1'), R('3 4 5-'), R('5/ 6/ 5/ 4/ 3 1'), R('1 5, 1-')].join(' | ') },
  { id: 'tanti-auguri', title: 'Tanti auguri a te', bar: 3, m: '5,/ 5,/ | 6, 5, 1 | 7,- 5,/ 5,/ | 6, 5, 2 | 1- 5,/ 5,/ | 5 3 1 | 7, 6, 4/ 4/ | 3 1 2 | 1-' },
  { id: 'brilla-stellina', title: 'Brilla brilla la stellina', bar: 4, m: `${STELLA} | ${R('5 5 4 4 | 3 3 2-')} | ${STELLA}` },
  { id: 'inno-gioia', title: 'Inno alla gioia (Beethoven)', bar: 4, m: `${GIOIA} | 3. 2/ 2- | ${GIOIA} | 2. 1/ 1- | 2 2 3 1 | 2 3/ 4/ 3 1 | 2 3/ 4/ 3 2 | 1 2 5,- | ${GIOIA} | 2. 1/ 1-` },
  { id: 'jingle-bells', title: 'Jingle Bells', bar: 4, m: `${JINGLE} | 3 2 2 3 | 2- 5- | ${JINGLE} | 5 5 4 2 | 1--` },
  { id: 'mary-lamb', title: 'Mary Had a Little Lamb', bar: 4, m: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1--' },
  { id: 'london-bridge', title: 'London Bridge', bar: 4, m: '5. 6/ 5 4 | 3 4 5- | 2 3 4- | 3 4 5- | 5. 6/ 5 4 | 3 4 5- | 2- 5- | 3 1-.' },
  { id: 'row-boat', title: 'Row, Row, Row Your Boat', bar: 3, meter: '6/8', m: "1. 1. | 1 2/ 3. | 3 2/ 3 4/ | 5-. | 1'/ 1'/ 1'/ 5/ 5/ 5/ | 3/ 3/ 3/ 1/ 1/ 1/ | 5 4/ 3 2/ | 1-." },
  { id: 'vecchia-fattoria', title: 'Nella vecchia fattoria', bar: 4, m: `${MAC} | 1-. 5, | ${MAC} | 1-. 5,/ 5,/ | 1 1 1 5,/ 5,/ | 1 1 1 0 | 1/ 1/ 1 1/ 1/ 1 | 1/ 1/ 1/ 1/ 1 1 | ${MAC} | 1--` },
  { id: 'clair-lune', title: 'Au clair de la lune', bar: 4, m: `${R(CLAIR)} | 2 2 2 2 | 6,- 6,- | 2 1 7, 6, | 5,-- | ${CLAIR}` },
  { id: 'pont-avignon', title: "Sur le pont d'Avignon", bar: 4, m: '1 1 1- | 2 2 2- | 3 4 5 1 | 7, 1 2 5, | 1 1 1- | 2 2 2- | 3 4 5 1 | 2 7, 1-' },
  { id: 'alouette', title: 'Alouette', bar: 4, m: R('1. 2/ 3 3 | 2/ 1/ 2/ 3/ 1 5, | 1. 2/ 3 3 | 2/ 1/ 2/ 3/ 1-') },
  { id: 'yankee-doodle', title: 'Yankee Doodle', bar: 4, m: '1 1 2 3 | 1 3 2 5, | 1 1 2 3 | 1- 7,- | 1 1 2 3 | 4 3 2 1 | 7, 5, 6, 7, | 1- 1- | 6,. 7,/ 6, 5, | 6, 7, 1- | 5,. 6,/ 5, 4, | 3,- 5,- | 6,. 7,/ 6, 5, | 6, 7, 1 6, | 5, 1 7, 2 | 1- 1-' },
  { id: 'oh-susanna', title: 'Oh! Susanna', bar: 4, m: '1/ 2/ | 3 5 5. 6/ | 5 3 1. 2/ | 3 3 2 1 | 2-. 1/ 2/ | 3 5 5. 6/ | 5 3 1. 2/ | 3 3 2 2 | 1-- | 4- 4- | 6 6- 6 | 5 5 3 1 | 2-. 1/ 2/ | 3 5 5. 6/ | 5 3 1. 2/ | 3 3 2 2 | 1-.' },
  { id: 'saints', title: 'When the Saints Go Marching In', bar: 4, m: '1 3 4 | 5-- | 0 1 3 4 | 5-- | 0 1 3 4 | 5- 3- | 1- 3- | 2-- | 0 3 3 2 | 1-. 1 | 3- 5 5 | 4-- | 0- 3 4 | 5- 3- | 1- 2- | 1-.' },
  { id: 'amazing-grace', title: 'Amazing Grace', bar: 3, m: '5, | 1- 3/ 1/ | 3- 2 | 1- 6, | 5,- 5, | 1- 3/ 1/ | 3- 2 | 5-. | 5- 3 | 5- 3/ 1/ | 3- 2 | 1- 6, | 5,- 5, | 1- 3/ 1/ | 3- 2 | 1-.' },
  { id: 'auld-lang-syne', title: 'Valzer delle candele (Auld Lang Syne)', bar: 4, m: '5, | 1. 1/ 1 3 | 2. 1/ 2 3 | 1. 1/ 3 5 | 6-. 6 | 5. 3/ 3 1 | 2. 1/ 2 3 | 1. 6,/ 6, 5, | 1-. 6 | 5. 3/ 3 1 | 2. 1/ 2 6 | 5. 3/ 3 5 | 6-. 6 | 5. 3/ 3 1 | 2. 1/ 2 3 | 1. 6,/ 6, 5, | 1-.' },
  { id: 'astro-del-ciel', title: 'Astro del ciel', bar: 3, m: `${R('5. 6/ 5 | 3-.')} | 2'- 2' | 7-. | 1'- 1' | 5-. | ${R(NOTTE)} | 2'- 2' | 4'. 2'/ 7 | 1'-. | 3'-. | 1' 5 3 | 5. 4/ 2 | 1-.` },
  { id: 'joy-world', title: 'Joy to the World', bar: 4, m: "1'- 7. 6/ | 5-. 4 | 3- 2- | 1-. 5 | 6-. 6 | 7-. 7 | 1'-. 1' | 1' 7 6 5 | 5. 4/ 3 1' | 1' 7 6 5 | 5. 4/ 3 3 | 3 3 3 3/ 4/ | 5-. 4/ 3/ | 2 2 2 2/ 3/ | 4-. 3/ 2/ | 1 1'- 6 | 5. 4/ 3 4 | 3- 2- | 1--" },
  { id: 'merry-christmas', title: 'We Wish You a Merry Christmas', bar: 3, m: '5, | 1 1/ 2/ 1/ 7,/ | 6, 6, 6, | 2 2/ 3/ 2/ 1/ | 7, 5, 5, | 3 3/ 4/ 3/ 2/ | 1 6, 5,/ 5,/ | 6, 2 7, | 1- 5, | 1 1 1 | 7,- 7, | 1 7, 6, | 5,- 2 | 3 2 1 | 5 5, 5,/ 5,/ | 6, 2 7, | 1-' },
  { id: 'tannenbaum', title: "O Tannenbaum (L'albero)", bar: 3, m: '5,/ | 1/ 1/ 1. 2/ | 3/ 3/ 3. 3/ | 2/ 3/ 4 7, | 2 1 0/ 5/ | 5/ 3/ 6. 5/ | 5/ 4/ 4. 4/ | 4/ 2/ 5. 4/ | 4/ 3/ 3 0/ 5,/ | 1/ 1/ 1. 2/ | 3/ 3/ 3. 3/ | 2/ 3/ 4 7, | 2 1' },
  { id: 'deck-halls', title: 'Deck the Halls', bar: 4, m: `${R(DECK)} | 2. 3/ 4 2 | 3. 4/ 5 2 | 3/ #4/ 5 6/ 7/ 1' | 7 6 5- | 5. 4/ 3 2 | 1 2 3 1 | 6/ 6/ 6/ 6/ 5. 4/ | 3 2 1-` },
  { id: 'wenceslas', title: 'Good King Wenceslas', bar: 4, m: `${R('1 1 1 2 | 1 1 5,- | 6, 5, 6, 7, | 1- 1-')} | 5 4 3 2 | 3 2 1- | 6, 5, 6, 7, | 1- 1- | 5, 5, 6, 7, | 1 1 2- | 5 4 3 2 | 1- 4- | 1--` },
  { id: 'god-rest', title: 'God Rest Ye Merry, Gentlemen', bar: 4, minor: true, m: "1 | 1 5 5 4 | b3 2 1 b7, | 1 2 b3 4 | 5-. 1 | 1 5 5 4 | b3 2 1 b7, | 1 2 b3 4 | 5-. 5 | b6 4 5 b6 | b7 1' 5 4 | b3 1 2 b3 | 4- b3 4 | 5- b6 5 | 5 4 b3 2 | 1- b3/ 2/ 1 | 4- b3 4 | 5 b6 b7 1' | 5 4 b3 2 | 1-." },
  { id: 'greensleeves', title: 'Greensleeves', bar: 3, meter: '6/8', minor: true, m: '1/ | b3 4/ 5/ 6/ 5/ | 4 2/ b7,/ 1/ 2/ | b3 1/ 1/ 7,/ 1/ | 2 7,/ 5, 1/ | b3 4/ 5/ 6/ 5/ | 4 2/ b7,/ 1/ 2/ | b3/ 2/ 1/ 7,/ 6,/ 7,/ | 1. 1. | b7. b7/ 6/ 5/ | 4 2/ b7,/ 1/ 2/ | b3 1/ 1/ 7,/ 1/ | 2 7,/ 5,. | b7. b7/ 6/ 5/ | 4 2/ b7,/ 1/ 2/ | b3/ 2/ 1/ 7,/ 6,/ 7,/ | 1-.' },
  { id: 'drunken-sailor', title: 'Drunken Sailor', bar: 4, minor: true, m: [['5 5/ 5/ 5 5/ 5/', '4 4/ 4/ 4 4/ 4/'], ['5- 5. 5/', '4- 4. 4/']].map(([a, b]) => `${a} | ${SAILOR} | ${b} | 4 b7, 2 4 | ${a} | 5 6 b7 1' | b7 5 4 2 | 1- 1-`).join(' | ') },
  { id: 'my-bonnie', title: 'My Bonnie Lies over the Ocean', bar: 3, m: '5, | 3 2 1 | 2 1 6, | 5, 3,- | 3,- 5, | 3 2 1 | 1 7, 1 | 2-. | 2- 5, | 3 2 1 | 2 1 6, | 5, 3,- | 3,- 5, | 6, 2 1 | 7, 6, 7, | 1-.' },
  { id: 'clementine', title: 'Oh My Darling, Clementine', bar: 3, m: '1/ 1/ | 1 5, 3/ 3/ | 3 1 1/ 3/ | 5. 5/ 4/ 3/ | 2- 2/ 3/ | 4 4 3/ 2/ | 3 1 1/ 3/ | 2. 5,/ 7,/ 2/ | 1-' },
  { id: 'skip-lou', title: 'Skip to My Lou', bar: 4, m: '3 3 1 1 | 3 3/ 3/ 5- | 2 2 7, 7, | 2 2/ 2/ 4- | 3 3 1 1 | 3 3/ 3/ 5- | 2 3/ 4/ 3 2 | 1- 1-' },
  { id: 'this-old-man', title: 'This Old Man', bar: 4, m: '5 3 5- | 5 3 5- | 6 5 4 3 | 2 3 4 3/ 4/ | 5 1 1/ 1/ 1 | 1/ 2/ 3/ 4/ 5- | 5 2 2 4 | 3 2 1-' },
  { id: 'bingo', title: 'B-I-N-G-O', bar: 4, m: '5, | 1 1 5, 5, | 6, 6, 5, 5, | 1 1 2 2 | 3- 1- | 3- 3- | 4 4 4- | 2- 2- | 3 3 3- | 1- 1- | 2 2 2 1 | 7, 5, 6, 7, | 1- 1' },
  { id: 'pop-weasel', title: 'Pop Goes the Weasel', bar: 3, meter: '6/8', m: '1 1/ 2 2/ | 3/ 5/ 3/ 1 5,/ | 1 1/ 2 2/ | 3. 1 5,/ | 1 1/ 2 2/ | 3/ 5/ 3/ 1. | 6. 2 4/ | 3. 1.' },
  { id: 'itsy-spider', title: 'Itsy Bitsy Spider', bar: 3, meter: '6/8', m: '5,/ | 1 1/ 1 2/ | 3. 3 3/ | 2 1/ 2 3/ | 1-. | 3. 3 4/ | 5. 5. | 4 3/ 4 5/ | 3-. | 1. 1 2/ | 3. 3. | 2 1/ 2 3/ | 1. 5, 5,/ | 1 1/ 1 2/ | 3. 3 3/ | 2 1/ 2 3/ | 1-' },
  { id: 'swanee-river', title: 'Swanee River', bar: 4, m: "3- 2/ 1/ 3/ 2/ | 1 1' 6/ 1'. | 5- 3/ 1. | 2-. 0 | 3- 2/ 1/ 3/ 2/ | 1 1' 6/ 1'. | 5 3/ 1/ 2 2 | 1--" },
  { id: 'brahms', title: 'Ninna nanna (Brahms)', bar: 3, m: "3/ 3/ | 5. 3/ 3 | 5- 3/ 5/ | 1' 7. 6/ | 6 5 2/ 3/ | 4 2 2/ 3/ | 4- 2/ 4/ | 7/ 6/ 5 7 | 1'- 1/ 1/ | 1'- 6/ 4/ | 5- 3/ 1/ | 4 5 6 | 5- 1/ 1/ | 1'- 6/ 4/ | 5- 3/ 1/ | 4 3 2 | 1-" },
  { id: 'dvorak-largo', title: 'Dal nuovo mondo, Largo (Dvořák)', bar: 4, m: '3. 5/ 5- | 3. 2/ 1- | 2. 3/ 5. 3/ | 2-- | 3. 5/ 5- | 3. 2/ 1- | 2. 3/ 2. 1/ | 1--' },
  { id: 'can-can', title: 'Can-can (Offenbach)', bar: 4, m: `${CANCAN} | 1/ 1'/ 7/ 6/ 5/ 4/ 3/ 2/ | ${CANCAN} | 1 5 1-` },
  { id: 'michael-row', title: 'Michael, Row the Boat Ashore', bar: 4, m: '1 3 | 5. 3/ 5 6 | 5- 3 5 | 6- 5- | 0- 3 5 | 5. 3/ 4 3 | 2- 1 2 | 3- 2- | 1-' },
  { id: 'minuetto', title: 'Minuetto in sol (Petzold)', bar: 3, m: `${MINUET} | 7, 1/ 2/ 3/ 1/ | 2-. | ${MINUET} | 2 3/ 2/ 1/ 7,/ | 1-.` },
  { id: 'lightly-row', title: 'Lightly Row (Hänschen klein)', bar: 4, m: '5 3 3- | 4 2 2- | 1 2 3 4 | 5 5 5- | 5 3 3- | 4 2 2- | 1 3 5 5 | 3-- | 2 2 2 2 | 2 3 4- | 3 3 3 3 | 3 4 5- | 5 3 3- | 4 2 2- | 1 3 5 5 | 1--' },
  { id: 'kuckuck', title: 'Cucù (Kuckuck)', bar: 3, m: '5 3 0 | 5 3 0 | 2 1 2 | 1-. | 2 2 3 | 4- 2 | 3 3 4 | 5- 3 | 5 3 0 | 5 3 0 | 4 3 2 | 1-.' },
  { id: 'aura-lee', title: 'Aura Lee', bar: 4, m: `${R('5, 1 7, 1 | 2 6, 2- | 1 7, 6, 7, | 1--')} | 3 3 3- | 3 3 3- | 3 2 1 2 | 3-- | 3 3 4 3 | 2 6, 2- | 1 7, 6, 7, | 1--` },
  { id: 'battle-hymn', title: 'Glory, Glory, Hallelujah (Battle Hymn)', bar: 4, m: "5. 5/ 5. 4/ | 3. 5/ 1'. 2'/ | 3'. 3'/ 3'. 2'/ | 1'-. 7/ 7/ | 6. 6/ 6. 7/ | 1'. 7/ 1'. 6/ | 5. 6/ 5. 3/ | 5-- | 5. 5/ 5. 4/ | 3. 5/ 1'. 2'/ | 3'. 3'/ 3'. 2'/ | 1'-- | 2'- 2'- | 1'- 7- | 1'--" },
  { id: 'god-save', title: 'God Save the King', bar: 3, m: '1 1 2 | 7,. 1/ 2 | 3 3 4 | 3. 2/ 1 | 2 1 7, | 1-. | 5 5 5 | 5. 4/ 3 | 4 4 4 | 4. 3/ 2 | 3 4/ 3/ 2/ 1/ | 3. 4/ 5 | 6/ 4/ 3 2 | 1-.' },
  { id: 'augustin', title: 'O du lieber Augustin', bar: 3, m: `${AUGUSTIN} | 2 5, 5, | 3 1 1 | ${AUGUSTIN} | 2 5,- | 1-. | ${R('2 5, 5, | 3 1 1')} | ${AUGUSTIN} | 2 5,- | 1-.` },
  { id: 'korobeiniki', title: 'Korobeiniki (la melodia di Tetris)', bar: 4, minor: true, m: "5 2/ b3/ 4 b3/ 2/ | 1 1/ b3/ 5 4/ b3/ | 2. b3/ 4 5 | b3 1 1- | 0/ 4 b6/ 1' b7/ b6/ | 5. b3/ 5 4/ b3/ | 2 2/ b3/ 4 5 | b3 1 1-" },
  { id: 'cucaracha', title: 'La cucaracha', bar: 4, m: '5,/ 5,/ 5,/ | 1. 3 5,/ 5,/ 5,/ | 1. 3- 0/ | 1. 1/ 7,/ 7,/ 6,/ 6,/ | 5,- 0/ 5,/ 5,/ 5,/ | 7,. 2 5,/ 5,/ 5,/ | 7,. 2- 0/ | 5/ 6/ 5/ 4/ 3. 2/ | 1-' },
  { id: 'londonderry', title: 'Londonderry Air (Danny Boy)', bar: 4, m: '7,/ 1/ 2/ | 3. 2/ 3/ 6/ 5/ 3/ | 2/ 1/ 6,. 1/ 3/ 4/ | 5. 6/ 5/ 3/ 1/ 3/ | 2- 0/ 7,/ 1/ 2/ | 3. 2/ 3/ 6/ 5/ 3/ | 2/ 1/ 6,. 7,/ 1/ 2/ | 3. 4/ 3/ 2/ 1/ 2/ | 1-' },
  { id: 'eine-kleine', title: 'Piccola serenata notturna (Mozart)', bar: 4, m: '1 0/ 5,/ 1 0/ 5,/ | 1/ 5,/ 1/ 3/ 5 0 | 4 0/ 2/ 4 0/ 2/ | 4/ 2/ 7,/ 2/ 5, 0' },
  { id: 'bella-ciao', title: 'Bella ciao', bar: 4, minor: true, m: '5,/ 1/ 2/ | b3 1. 5,/ 1/ 2/ | b3 1. 5,/ 1/ 2/ | b3 2/ 1/ b3 2/ 1/ | 5 5 5/ 5/ 4/ 5/ | b6 b6. b6/ 5/ 4/ | b6 5. 5/ 4/ b3/ | 2 5 b3 2 | 1--' },
];
export const song = id => SONGS.find(s => s.id === id) || null;
