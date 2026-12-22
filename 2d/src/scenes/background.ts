import Phaser from 'phaser';
import { BACKGROUND, WORLD } from '../../../shared/game/constants';

export interface Background {
  nebula: Phaser.GameObjects.TileSprite;
  starfield: Phaser.GameObjects.TileSprite;
  starsMid: Phaser.GameObjects.TileSprite;
}

/** Layered Northleaf tileable backgrounds, scrolling at different rates. */
export function createBackground(scene: Phaser.Scene): Background {
  const nebula = scene.add.tileSprite(0, 0, WORLD.WIDTH, WORLD.HEIGHT, 'nebula').setOrigin(0).setDepth(-10);
  const starfield = scene.add.tileSprite(0, 0, WORLD.WIDTH, WORLD.HEIGHT, 'starfield')
    .setOrigin(0).setAlpha(BACKGROUND.STARFIELD_ALPHA).setDepth(-9);
  const starsMid = scene.add.tileSprite(0, 0, WORLD.WIDTH, WORLD.HEIGHT, 'stars-mid').setOrigin(0).setDepth(-8);
  return { nebula, starfield, starsMid };
}

export function scrollBackground(background: Background, deltaMs: number): void {
  const seconds = deltaMs / 1000;
  background.nebula.tilePositionX += BACKGROUND.SCROLL_NEBULA * seconds;
  background.starfield.tilePositionX += BACKGROUND.SCROLL_STARFIELD * seconds;
  background.starsMid.tilePositionX += BACKGROUND.SCROLL_STARS_MID * seconds;
}