// main.js — titik masuk aplikasi.
import { Game } from './game.js';

const game = new Game();
window.__game = game;           // akses debug/pengujian dari konsol
game.init().catch(err => {
  console.error(err);
  const t = document.getElementById('loadText');
  if (t) t.textContent = 'Gagal memulai: ' + (err && err.message ? err.message : err);
});
