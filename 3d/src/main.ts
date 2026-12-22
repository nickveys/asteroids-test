import { Game3D } from './game.js';

const container = document.getElementById('game');
if (container) {
  new Game3D(container).start();
}