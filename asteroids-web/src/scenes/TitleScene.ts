import Phaser from 'phaser';
import { FONT, STARFIELD, TITLE, WORLD } from '../game/constants.js';
import { KonamiMatcher, RetroBuffer, normalizeGameKey } from '../eastereggs.js';
import { bestScore } from '../highscores.js';

export default class TitleScene extends Phaser.Scene {
  private stars: Phaser.GameObjects.Image[] = [];
  private konami = new KonamiMatcher();
  private retro = new RetroBuffer();
  private goldenShip = false;
  private retroShip = false;

  constructor() {
    super({ key: 'Title' });
  }

  create(): void {
    this.stars = [];
    for (let i = 0; i < STARFIELD.COUNT; i++) {
      const star = this.add.image(
        Phaser.Math.Between(0, WORLD.WIDTH),
        Phaser.Math.Between(0, WORLD.HEIGHT),
        'star',
      );
      star.setAlpha(Phaser.Math.FloatBetween(0.4, 1));
      star.setData('speed', Phaser.Math.FloatBetween(STARFIELD.MIN_SPEED, STARFIELD.MAX_SPEED));
      this.stars.push(star);
    }

    this.add.text(WORLD.WIDTH / 2, TITLE.TITLE_Y, 'ASTEROIDS', {
      fontFamily: FONT.MONOSPACE,
      fontSize: `${FONT.TITLE_SIZE}px`,
      color: '#22d3ee',
    }).setOrigin(0.5);
    this.add.text(WORLD.WIDTH / 2, TITLE.TITLE_Y + 50, 'ASTEROIDS', {
      fontFamily: FONT.MONOSPACE,
      fontSize: `${FONT.TITLE_SIZE}px`,
      color: '#22d3ee',
    }).setOrigin(0.5).setAlpha(0.15);

    const instructions = [
      '← → / A D ........ rotate ship',
      '↑ / W ............ thrust',
      'SPACE ............ fire',
      'P ................ pause',
      'M ................ mute',
    ];
    instructions.forEach((line, index) => {
      this.add.text(WORLD.WIDTH / 2, TITLE.INSTRUCTIONS_START_Y + index * TITLE.INSTRUCTIONS_LINE_SPACING, line, {
        fontFamily: FONT.MONOSPACE,
        fontSize: `${FONT.BODY_SIZE}px`,
        color: '#e5e7eb',
      }).setOrigin(0.5);
    });

    const best = bestScore();
    if (best > 0) {
      this.add.text(WORLD.WIDTH / 2, TITLE.PRESS_ENTER_Y - 40, `BEST  ${best.toLocaleString()}`, {
        fontFamily: FONT.MONOSPACE,
        fontSize: `${FONT.HEADING_SIZE}px`,
        color: '#fbbf24',
      }).setOrigin(0.5);
    }

    const pressEnter = this.add.text(WORLD.WIDTH / 2, TITLE.PRESS_ENTER_Y, 'PRESS ENTER TO LAUNCH', {
      fontFamily: FONT.MONOSPACE,
      fontSize: `${FONT.HEADING_SIZE}px`,
      color: '#ffffff',
    }).setOrigin(0.5);
    this.tweens.add({ targets: pressEnter, alpha: 0.25, duration: 600, yoyo: true, repeat: -1 });

    this.add.text(WORLD.WIDTH / 2, TITLE.HINT_Y, 'the universe hides small secrets…', {
      fontFamily: FONT.MONOSPACE,
      fontSize: `${FONT.SMALL_SIZE}px`,
      color: '#6b7280',
    }).setOrigin(0.5);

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
    const toast = this.add.text(WORLD.WIDTH / 2, TITLE.HINT_Y - 30, message, {
      fontFamily: FONT.MONOSPACE,
      fontSize: `${FONT.HEADING_SIZE}px`,
      color: '#fbbf24',
    }).setOrigin(0.5);
    this.tweens.add({ targets: toast, alpha: 0, delay: 1600, duration: 400, onComplete: () => toast.destroy() });
  }

  update(_time: number, deltaMs: number): void {
    const delta = deltaMs / 1000;
    for (const star of this.stars) {
      star.y += (star.getData('speed') as number) * delta;
      if (star.y > WORLD.HEIGHT + 4) star.y = -4;
    }
  }
}

