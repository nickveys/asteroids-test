import Phaser from 'phaser';
import { COLOR, WORLD } from '../../shared/game/constants.js';
import BootScene from './scenes/BootScene.js';
import GameOverScene from './scenes/GameOverScene.js';
import GameScene from './scenes/GameScene.js';
import TitleScene from './scenes/TitleScene.js';

new Phaser.Game({
  type: Phaser.AUTO,
  pixelArt: true,
  parent: 'game',
  width: WORLD.WIDTH,
  height: WORLD.HEIGHT,
  backgroundColor: COLOR.BACKGROUND,
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 } } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, GameScene, GameOverScene],
});