import Phaser from 'phaser';
import { ASTEROID_DRAWING, COLOR, COW_DRAWING, FONT, GOOGLY, TEXTURE, UFO } from '../../../shared/game/constants.js';

import shipUrl from '../assets/ship.png?url';
import asteroidLarge0Url from '../assets/asteroid-large-0.png?url';
import asteroidLarge1Url from '../assets/asteroid-large-1.png?url';
import asteroidMedium0Url from '../assets/asteroid-medium-0.png?url';
import asteroidMedium1Url from '../assets/asteroid-medium-1.png?url';
import asteroidSmall0Url from '../assets/asteroid-small-0.png?url';
import asteroidSmall1Url from '../assets/asteroid-small-1.png?url';
import bulletUrl from '../assets/bullet.png?url';
import powerupShieldUrl from '../assets/powerup-shield.png?url';
import powerupLifeUrl from '../assets/powerup-life.png?url';
import powerupRapidFireUrl from '../assets/powerup-rapid-fire.png?url';
import ufoUrl from '../assets/ufo.png?url';
import nebulaUrl from '../../../shared/assets/nebula.png?url';
import starfieldUrl from '../../../shared/assets/starfield.png?url';
import starsMidUrl from '../../../shared/assets/stars-mid.png?url';
import fontUrl from '../assets/fonts/PocketCircuit.xml?url';
import fontImageUrl from '../assets/fonts/PocketCircuit.png?url';

// Sprite textures come from the free packs listed in ATTRIBUTION.md; only
// the cow, particle, flame and the googly-eyed asteroid
// variant are still drawn procedurally.
export default class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Boot' });
  }

  preload(): void {
    this.load.image('ship', shipUrl);
    this.load.image('asteroid-large-0', asteroidLarge0Url);
    this.load.image('asteroid-large-1', asteroidLarge1Url);
    this.load.image('asteroid-medium-0', asteroidMedium0Url);
    this.load.image('asteroid-medium-1', asteroidMedium1Url);
    this.load.image('asteroid-small-0', asteroidSmall0Url);
    this.load.image('asteroid-small-1', asteroidSmall1Url);
    this.load.image('bullet', bulletUrl);
    this.load.image('powerup-shield', powerupShieldUrl);
    this.load.image('powerup-life', powerupLifeUrl);
    this.load.image('powerup-rapid-fire', powerupRapidFireUrl);
    this.load.spritesheet('ufo', ufoUrl, { frameWidth: UFO.FRAME_SIZE, frameHeight: UFO.FRAME_SIZE });
    this.load.image('nebula', nebulaUrl);
    this.load.image('starfield', starfieldUrl);
    this.load.image('stars-mid', starsMidUrl);
    this.load.bitmapFont(FONT.KEY, fontImageUrl, fontUrl);
  }

  create(): void {
    this.drawCow();
    this.drawBombs();
    this.drawParticle();
    this.drawFlame();
    this.drawGooglyAsteroid();
    this.anims.create({
      key: 'ufo-hover',
      frames: this.anims.generateFrameNumbers('ufo', { start: 0, end: 29 }),
      frameRate: UFO.HOVER_RATE,
      repeat: -1,
    });
    this.scene.start('Title');
  }

  private drawCow(): void {
    const w = TEXTURE.COW_WIDTH;
    const h = TEXTURE.COW_HEIGHT;
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(2, 4, w - 14, COW_DRAWING.BODY_HEIGHT, 2);
    g.fillRoundedRect(w - 14, 2, COW_DRAWING.HEAD_WIDTH, 10, 2);
    g.fillStyle(0x111827, 1);
    g.fillRect(6, 4 + COW_DRAWING.BODY_HEIGHT, 3, COW_DRAWING.LEG_HEIGHT);
    g.fillRect(w - 16, 4 + COW_DRAWING.BODY_HEIGHT, 3, COW_DRAWING.LEG_HEIGHT);
    g.fillRect(6, 6, COW_DRAWING.SPOT_WIDTH, COW_DRAWING.SPOT_HEIGHT);
    g.fillRect(w - 10, 4, 3, 3); // eye
    g.generateTexture('cow', w, h);
    g.destroy();
  }

  private drawBombTexture(key: string): void {
    const size = TEXTURE.BOMB;
    const g = this.add.graphics();
    g.fillStyle(0x1f2937, 1);
    g.fillCircle(size / 2, size / 2 + 3, size / 2 - 4);
    g.fillStyle(COLOR.BOMB, 1);
    g.fillCircle(size / 2 - 6, size / 2 - 2, 4);
    g.lineStyle(2, 0xfbbf24, 1);
    g.beginPath();
    g.moveTo(size / 2 + 4, 4);
    g.lineTo(size / 2 + 9, size / 2 - 8);
    g.strokePath();
    g.fillStyle(0xfbbf24, 1);
    g.fillCircle(size / 2 + 9, size / 2 - 10, 2.5);
    g.generateTexture(key, size, size);
    g.destroy();
  }

  private drawBombs(): void {
    this.drawBombTexture('bomb');
    this.drawBombTexture('powerup-bomb');
  }

  private drawParticle(): void {
    const particle = this.add.graphics();
    particle.fillStyle(COLOR.PARTICLE, 1);
    particle.fillCircle(TEXTURE.PARTICLE / 2, TEXTURE.PARTICLE / 2, 4);
    particle.generateTexture('particle', TEXTURE.PARTICLE, TEXTURE.PARTICLE);
    particle.destroy();
  }

  private drawFlame(): void {
    const flame = this.add.graphics();
    flame.fillStyle(COLOR.FLAME, 1);
    flame.fillTriangle(
      TEXTURE.PARTICLE / 2, TEXTURE.PARTICLE / 2,
      TEXTURE.PARTICLE / 2 - 4, TEXTURE.PARTICLE / 2 - 8,
      TEXTURE.PARTICLE / 2 + 4, TEXTURE.PARTICLE / 2 - 8,
    );
    flame.generateTexture('flame', TEXTURE.PARTICLE, TEXTURE.PARTICLE);
    flame.destroy();
  }

  private drawGooglyAsteroid(): void {
    const size = TEXTURE.ASTEROID_LARGE;
    const canvas = this.textures.createCanvas('asteroid-googly', size, size);
    if (!canvas) return;
    const ctx = canvas.getContext();
    const source = this.textures.get('asteroid-large-0').getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    ctx.drawImage(source, 0, 0, size, size);
    const center = size / 2;
    const eyeRadius = GOOGLY.EYE_RADIUS + 2;
    for (const side of [-1, 1]) {
      const eyeX = center + side * ASTEROID_DRAWING.GOOGLY_EYE_X_OFFSET;
      const eyeY = center - ASTEROID_DRAWING.GOOGLY_EYE_Y_OFFSET;
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, eyeRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eyeX + side * ASTEROID_DRAWING.GOOGLY_PUPIL_OUTWARD_OFFSET, eyeY, GOOGLY.EYE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(
        eyeX + side * ASTEROID_DRAWING.GOOGLY_PUPIL_OUTWARD_OFFSET - ASTEROID_DRAWING.GOOGLY_HIGHLIGHT_OFFSET,
        eyeY - ASTEROID_DRAWING.GOOGLY_HIGHLIGHT_OFFSET,
        1, 0, Math.PI * 2,
      );
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    canvas.refresh();
  }
}