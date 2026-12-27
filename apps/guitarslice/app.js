/* GuitarSlice — avvio e passaggio tra libreria e player (indirizzi con #). */
import * as libreria from './js/libreria.js';
import * as player from './js/player.js';

const libreriaEl = document.getElementById('libreria'), playerEl = document.getElementById('player');
let ultimaLibreria = '#/';

function vista(hash) {
  const [, tipo, id, sotto, parte] = hash.replace(/^#/, '').split('/');
  if (tipo === 'brano' && id) return { brano: id, parte: sotto === 'parte' && parte ? parte : null };
  if (tipo === 'cartella' && id) return { tipo: 'cartella', id };
  if (tipo === 'preferiti' || tipo === 'recenti' || tipo === 'parti') return { tipo };
  return { tipo: 'tutti' };
}

function instrada() {
  const v = vista(location.hash);
  const suona = !!v.brano;
  libreriaEl.hidden = suona;
  playerEl.hidden = !suona;
  document.body.classList.toggle('in-player', suona);
  if (suona) {
    document.getElementById('btn-indietro').href = ultimaLibreria;
    player.apri(v.brano, v.parte);
  } else {
    player.chiudi();
    document.title = 'GuitarSlice';
    ultimaLibreria = location.hash || '#/';
    libreria.mostra(v);
  }
}

// un file lasciato fuori dalla zona giusta non deve far uscire dall'app
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => e.preventDefault());

libreria.avvia();
player.avvia();
window.addEventListener('hashchange', instrada);
instrada();
