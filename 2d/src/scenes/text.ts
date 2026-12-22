import Phaser from 'phaser';
import { FONT } from '../../../shared/game/constants.js';

/** Bitmap text in the Pocket Circuit font, tinted to fill (Phaser 4 has no color arg). */
export function bitmapText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  color: number,
  align: number = Phaser.GameObjects.BitmapText.ALIGN_CENTER,
): Phaser.GameObjects.BitmapText {
  return scene.add.bitmapText(x, y, FONT.KEY, text, size, align)
    .setTint(color).setTintMode(Phaser.TintModes.FILL);
}