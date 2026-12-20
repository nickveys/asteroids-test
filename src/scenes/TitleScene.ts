import Phaser from 'phaser';
import { FONT, TITLE, WORLD } from '../game/constants.js';
import { KonamiMatcher, RetroBuffer, normalizeGameKey } from '../eastereggs.js';
import { bestScore } from '../highscores.js';
import { createBackground, scrollBackground, type Background } from './background.js';
import { bitmapText } from './text.js';

export default class TitleScene extends Phaser.Scene {
  private background!: Background;
  private konami = new KonamiMatcher();
  private retro = new RetroBuffer();
  private goldenShip = false;
  private retroShip = false;

  constructor() {
    super({ key: 'Title' });
  }

  create(): void {
    this.background = createBackground(this);

    bitmapText(this, WORLD.WIDTH / 2, TITLE.TITLE_Y, 'ASTEROIDS', FONT.TITLE_SIZE, 0x22d3ee).setOrigin(0.5);
    bitmapText(this, WORLD.WIDTH / 2, TITLE.TITLE_Y + 50, 'ASTEROIDS', FONT.TITLE_SIZE, 0x22d3ee)
      .setOrigin(0.5).setAlpha(0.15);

    const instructions = [
      '<- -> / A D ........ rotate ship',
      'UP / W ............ thrust',
      'SPACE ............ fire',
      'P ................ pause',
      'M ................ mute',
    ];
    instructions.forEach((line, index) => {
      bitmapText(this, WORLD.WIDTH / 2, TITLE.INSTRUCTIONS_START_Y + index * TITLE.INSTRUCTIONS_LINE_SPACING,
        line, FONT.BODY_SIZE, 0xe5e7eb).setOrigin(0.5);
    });

    const best = bestScore();
    if (best > 0) {
      bitmapText(this, WORLD.WIDTH / 2, TITLE.PRESS_ENTER_Y - 40, `BEST  ${best.toLocaleString()}`, FONT.HEADING_SIZE, 0xfbbf24)
        .setOrigin(0.5);
    }

    const pressEnter = bitmapText(this, WORLD.WIDTH / 2, TITLE.PRESS_ENTER_Y, 'PRESS ENTER TO LAUNCH', FONT.HEADING_SIZE, 0xffffff)
      .setOrigin(0.5);
    this.tweens.add({ targets: pressEnter, alpha: 0.25, duration: 600, yoyo: true, repeat: -1 });

    bitmapText(this, WORLD.WIDTH / 2, TITLE.HINT_Y, 'the universe hides small secrets...', FONT.SMALL_SIZE, 0x6b7280)
      .setOrigin(0.5);
    bitmapText(this, WORLD.WIDTH / 2, TITLE.HINT_Y + 18, 'ART: FRAKASSETS + ALENIA STUDIOS (CC BY 4.0)', FONT.SMALL_SIZE, 0x4b5563)
      .setOrigin(0.5);

    this.input.keyboard?.on('keydown', this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if (key === 'enter') {
      this.scene.start('Game', { goldenShip: this.goldenShip, retroShip: this.retroShip });
      return;
    }
    if (this.konami.feed(normalizeGameKey(event.key))) {
      this.goldenShip = true;
      this.showToast('GOLDEN SHIP UNLOCKED!');
    }
    if (this.retro.feed(key)) {
      this.retroShip = true;
      this.showToast('RETRO MODE ENGAGED!');
    }
  }

  private showToast(message: string): void {
    const toast = bitmapText(this, WORLD.WIDTH / 2, TITLE.HINT_Y - 30, message, FONT.HEADING_SIZE, 0xfbbf24)
      .setOrigin(0.5);
    this.tweens.add({ targets: toast, alpha: 0, delay: 1600, duration: 400, onComplete: () => toast.destroy() });
  }

  update(_time: number, deltaMs: number): void {
    scrollBackground(this.background, deltaMs);
  }
}