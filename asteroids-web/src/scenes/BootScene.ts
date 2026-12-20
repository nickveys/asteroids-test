import Phaser from 'phaser';
import {
  ASTEROID,
  ASTEROID_DRAWING,
  COLOR,
  COW_DRAWING,
  POWERUP_DRAWING,
  RETRO,
  SHIP_DRAWING,
  TEXTURE,
  UFO_DRAWING,
  type AsteroidSize,
} from '../game/constants.js';
import { makeAsteroidOutline } from '../game/rules.js';
import { vec, type Vec } from '../game/vec.js';

/** Generates every sprite procedurally with Graphics, then moves to the title screen. */
export default class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Boot' });
  }

  create(): void {
    const size = TEXTURE.SHIP;
    const half = size / 2;
    const g = this.add.graphics();
    // Dart silhouette with concave wing notches, so the ship reads as a
    // ship (not a rock) against the grey filled asteroid textures.
    const outline: Phaser.Math.Vector2[] = [
      vec(-SHIP_DRAWING.WING_OFFSET, SHIP_DRAWING.WING_Y_OFFSET),
      vec(-SHIP_DRAWING.WING_NOTCH_X, SHIP_DRAWING.WING_NOTCH_Y),
      vec(-SHIP_DRAWING.TAIL_OFFSET, SHIP_DRAWING.TAIL_OFFSET),
      vec(SHIP_DRAWING.TAIL_OFFSET, SHIP_DRAWING.TAIL_OFFSET),
      vec(SHIP_DRAWING.WING_NOTCH_X, SHIP_DRAWING.WING_NOTCH_Y),
      vec(SHIP_DRAWING.WING_OFFSET, SHIP_DRAWING.WING_Y_OFFSET),
      vec(0, -SHIP_DRAWING.NOSE_OFFSET),
    ].map((point) => new Phaser.Math.Vector2(point.x + half, point.y + half));
    const drawShip = (key: string, line: number, hull: number, cockpit: number): void => {
      g.fillStyle(hull, 1);
      g.fillPoints(outline, true);
      g.lineStyle(SHIP_DRAWING.LINE_WIDTH, line, 1);
      g.strokePoints(outline, true);
      g.fillStyle(cockpit, 1);
      g.fillCircle(half, half + SHIP_DRAWING.COCKPIT_Y_OFFSET, SHIP_DRAWING.COCKPIT_RADIUS);
      g.generateTexture(key, size, size);
      g.clear();
    };
    drawShip('ship', COLOR.SHIP, COLOR.SHIP_HULL, COLOR.SHIP_COCKPIT);

    // Golden variant (Konami code easter egg).
    drawShip('ship-golden', COLOR.SHIP_GOLDEN, COLOR.SHIP_GOLDEN_HULL, COLOR.SHIP_GOLDEN_COCKPIT);

    // Retro pixel ship (RETRO easter egg): blocky 32px version.
    const retro = this.add.graphics();
    const px = RETRO.PIXEL_SIZE;
    const block = (x: number, y: number, w: number, h: number): void => {
      retro.fillRect((x - 1) * px, (y - 1) * px, w * px, h * px);
    };
    retro.fillStyle(COLOR.SHIP, 1);
    block(2, 8, 1, 1); block(3, 6, 1, 1); block(4, 4, 1, 1); block(5, 2, 1, 1);
    block(6, 1, 1, 1); block(7, 2, 1, 1); block(8, 4, 1, 1); block(9, 6, 1, 1);
    block(10, 8, 1, 1); block(4, 9, 5, 1); block(5, 10, 3, 1); block(5, 11, 3, 1);
    retro.generateTexture('ship-retro', TEXTURE.SHIP_RETRO, TEXTURE.SHIP_RETRO);
    retro.destroy();

    // Asteroid variants: two seeds per size, plus the googly large asteroid.
    for (const [sizeKey, textureSize] of [
      ['large', TEXTURE.ASTEROID_LARGE],
      ['medium', TEXTURE.ASTEROID_MEDIUM],
      ['small', TEXTURE.ASTEROID_SMALL],
    ] as const) {
      ASTEROID.TEXTURE_SEEDS.forEach((seed, seedIndex) => {
        this.drawAsteroidTexture(sizeKey, textureSize, seed, `asteroid-${sizeKey}-${seedIndex}`);
      });
    }
    this.drawAsteroidTexture('large', TEXTURE.ASTEROID_LARGE, ASTEROID.TEXTURE_SEEDS[0]!, 'asteroid-googly');

    const bullet = this.add.graphics();
    bullet.fillStyle(COLOR.BULLET, 1);
    bullet.fillCircle(TEXTURE.BULLET / 2, TEXTURE.BULLET / 2, 3);
    bullet.generateTexture('bullet', TEXTURE.BULLET, TEXTURE.BULLET);
    bullet.destroy();

    this.drawUfoTexture();

    // Power-ups: a ring with a symbol.
    for (const kind of ['shield', 'life', 'rapid-fire'] as const) {
      this.drawPowerUpTexture(kind);
    }

    const particle = this.add.graphics();
    particle.fillStyle(COLOR.PARTICLE, 1);
    particle.fillCircle(TEXTURE.PARTICLE / 2, TEXTURE.PARTICLE / 2, 4);
    particle.generateTexture('particle', TEXTURE.PARTICLE, TEXTURE.PARTICLE);
    particle.destroy();

    const star = this.add.graphics();
    star.fillStyle(COLOR.STAR, 1);
    star.fillCircle(TEXTURE.STAR / 2, TEXTURE.STAR / 2, 2);
    star.generateTexture('star', TEXTURE.STAR, TEXTURE.STAR);
    star.destroy();

    const heart = this.add.graphics();
    heart.fillStyle(COLOR.HEART, 1);
    heart.fillCircle(TEXTURE.HEART / 2 - POWERUP_DRAWING.HEART_CIRCLE_OFFSET, TEXTURE.HEART / 2 - 2, POWERUP_DRAWING.HEART_CIRCLE_RADIUS);
    heart.fillCircle(TEXTURE.HEART / 2 + POWERUP_DRAWING.HEART_CIRCLE_OFFSET, TEXTURE.HEART / 2 - 2, POWERUP_DRAWING.HEART_CIRCLE_RADIUS);
    heart.fillTriangle(TEXTURE.HEART / 2 - 8, TEXTURE.HEART / 2 - 1, TEXTURE.HEART / 2 + 8, TEXTURE.HEART / 2 - 1, TEXTURE.HEART / 2, TEXTURE.HEART / 2 + 10);
    heart.generateTexture('heart', TEXTURE.HEART, TEXTURE.HEART);
    heart.destroy();

    this.drawCowTexture();

    const flame = this.add.graphics();
    flame.fillStyle(COLOR.FLAME, 1);
    flame.fillTriangle(TEXTURE.PARTICLE / 2, TEXTURE.PARTICLE / 2, TEXTURE.PARTICLE / 2 - 4, TEXTURE.PARTICLE / 2 - 8, TEXTURE.PARTICLE / 2 + 4, TEXTURE.PARTICLE / 2 - 8);
    flame.generateTexture('flame', TEXTURE.PARTICLE, TEXTURE.PARTICLE);
    flame.destroy();

    this.scene.start('Title');
  }

  private drawAsteroidTexture(sizeKey: AsteroidSize, textureSize: number, seed: number, key: string): void {
    const radius = textureSize / 2 - ASTEROID_DRAWING.EDGE_MARGIN;
    const outline = makeAsteroidOutline(seed).map(
      (point) => new Phaser.Math.Vector2(point.x * radius + textureSize / 2, point.y * radius + textureSize / 2),
    );
    const g = this.add.graphics();
    g.fillStyle(COLOR.ASTEROID, 1);
    g.fillPoints(outline, true);
    g.lineStyle(ASTEROID_DRAWING.LINE_WIDTH, COLOR.ASTEROID_DARK, 1);
    g.strokePoints(outline, true);
    if (key === 'asteroid-googly') {
      // Googly eyes: two white circles with pupils offset sideways.
      const eyeX = ASTEROID_DRAWING.GOOGLY_EYE_X_OFFSET;
      const eyeY = textureSize / 2 - ASTEROID_DRAWING.GOOGLY_EYE_Y_OFFSET;
      const pupilShift = ASTEROID_DRAWING.GOOGLY_PUPIL_OUTWARD_OFFSET;
      const highlight = ASTEROID_DRAWING.GOOGLY_HIGHLIGHT_OFFSET;
      g.fillStyle(0xffffff, 1);
      g.fillCircle(textureSize / 2 - eyeX, eyeY, RETRO.GOOGLY_EYE_RADIUS + 2);
      g.fillCircle(textureSize / 2 + eyeX, eyeY, RETRO.GOOGLY_EYE_RADIUS + 2);
      g.fillStyle(0x000000, 1);
      g.fillCircle(textureSize / 2 - eyeX + pupilShift, eyeY, RETRO.GOOGLY_EYE_RADIUS);
      g.fillCircle(textureSize / 2 + eyeX + pupilShift, eyeY, RETRO.GOOGLY_EYE_RADIUS);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(textureSize / 2 - eyeX + pupilShift - highlight, eyeY - highlight, highlight);
      g.fillCircle(textureSize / 2 + eyeX + pupilShift - highlight, eyeY - highlight, highlight);
    }
    g.generateTexture(key, textureSize, textureSize);
    g.destroy();
  }

  private drawUfoTexture(): void {
    const w = TEXTURE.UFO_WIDTH;
    const h = TEXTURE.UFO_HEIGHT;
    const g = this.add.graphics();
    g.fillStyle(COLOR.UFO, 0.9);
    g.fillEllipse(w / 2, h - UFO_DRAWING.SAUCER_HEIGHT, w - 4, UFO_DRAWING.SAUCER_HEIGHT);
    g.fillEllipse(w / 2, UFO_DRAWING.DOME_HEIGHT, w / 2, UFO_DRAWING.DOME_HEIGHT);
    g.lineStyle(UFO_DRAWING.LINE_WIDTH, COLOR.UFO, 1);
    g.strokeEllipse(w / 2, h - UFO_DRAWING.SAUCER_HEIGHT, w - 4, UFO_DRAWING.SAUCER_HEIGHT);
    g.fillStyle(0xfde68a, 1);
    for (let i = -1; i <= 1; i++) {
      g.fillCircle(w / 2 + i * UFO_DRAWING.LIGHT_SPACING, h - UFO_DRAWING.SAUCER_HEIGHT, 3);
    }
    g.generateTexture('ufo', w, h);
    g.destroy();
  }

  private drawPowerUpTexture(kind: 'shield' | 'life' | 'rapid-fire'): void {
    const size = TEXTURE.POWERUP;
    const centre = size / 2;
    const colour = kind === 'shield' ? COLOR.SHIELD : kind === 'life' ? COLOR.LIFE : COLOR.RAPID_FIRE;
    const g = this.add.graphics();
    g.lineStyle(POWERUP_DRAWING.LINE_WIDTH, colour, 1);
    g.strokeCircle(centre, centre, POWERUP_DRAWING.RING_RADIUS);
    g.fillStyle(colour, 1);
    if (kind === 'shield') {
      g.fillCircle(centre, centre, POWERUP_DRAWING.CORE_RADIUS);
    } else if (kind === 'life') {
      g.fillCircle(centre - POWERUP_DRAWING.HEART_CIRCLE_OFFSET, centre - 1, POWERUP_DRAWING.HEART_CIRCLE_RADIUS);
      g.fillCircle(centre + POWERUP_DRAWING.HEART_CIRCLE_OFFSET, centre - 1, POWERUP_DRAWING.HEART_CIRCLE_RADIUS);
      g.fillTriangle(centre - 8, centre, centre + 8, centre, centre, centre + 8);
    } else {
      g.fillTriangle(centre - 7, centre - 7, centre - 7, centre + 7, centre + 7, centre);
    }
    g.generateTexture(`powerup-${kind}`, size, size);
    g.destroy();
  }

  private drawCowTexture(): void {
    const w = TEXTURE.COW_WIDTH;
    const h = TEXTURE.COW_HEIGHT;
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(2, 4, w - 14, COW_DRAWING.BODY_HEIGHT, 2);
    g.fillRoundedRect(w - 14, 2, COW_DRAWING.HEAD_WIDTH, 10, 2);
    g.fillStyle(0x111827, 1);
    g.fillRect(6, 4 + COW_DRAWING.BODY_HEIGHT, 3, COW_DRAWING.LEG_HEIGHT);
    g.fillRect(w - 16, 4 + COW_DRAWING.BODY_HEIGHT, 3, COW_DRAWING.LEG_HEIGHT);
    g.fillStyle(0x111827, 1);
    g.fillRect(6, 6, COW_DRAWING.SPOT_WIDTH, COW_DRAWING.SPOT_HEIGHT);
    g.fillStyle(0x111827, 1);
    g.fillRect(w - 10, 4, 3, 3); // eye
    g.generateTexture('cow', w, h);
    g.destroy();
  }
}

