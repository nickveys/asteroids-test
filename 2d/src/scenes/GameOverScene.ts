import Phaser from 'phaser';
import { FONT, GAME_OVER, STORAGE, WORLD } from '../../../shared/game/constants.js';
import { loadHighScores, qualifiesForHighScore, saveHighScore, type HighScore } from '../../../shared/highscores.js';
import { createBackground, scrollBackground, type Background } from './background.js';
import { bitmapText } from './text.js';

export default class GameOverScene extends Phaser.Scene {
  private background!: Background;
  private score = 0;
  private level = 1;
  private enteringName = false;
  private nameEntry: Phaser.GameObjects.BitmapText | null = null;
  private callsign: string = STORAGE.DEFAULT_NAME;
  private tableText: Phaser.GameObjects.BitmapText | null = null;

  constructor() {
    super({ key: 'GameOver' });
  }

  init(data: { score?: number; level?: number }): void {
    this.score = data.score ?? 0;
    this.level = data.level ?? 1;
    this.enteringName = false;
    this.nameEntry = null;
    this.callsign = STORAGE.DEFAULT_NAME;
  }

  create(): void {
    this.background = createBackground(this);

    bitmapText(this, WORLD.WIDTH / 2, GAME_OVER.HEADING_Y, 'GAME OVER', FONT.TITLE_SIZE, 0xfb7185).setOrigin(0.5);

    bitmapText(this, WORLD.WIDTH / 2, GAME_OVER.SCORE_Y, `SCORE  ${this.score.toLocaleString()}   -   LEVEL ${this.level}`, FONT.HEADING_SIZE, 0xffffff)
      .setOrigin(0.5);

    const qualifies = qualifiesForHighScore(this.score);
    if (qualifies) {
      this.enteringName = true;
      this.nameEntry = bitmapText(this, WORLD.WIDTH / 2, GAME_OVER.PROMPT_Y, '', FONT.BODY_SIZE, 0xfbbf24).setOrigin(0.5);
      this.renderNameEntry();
    } else {
      bitmapText(this, WORLD.WIDTH / 2, GAME_OVER.PROMPT_Y, 'ENTER - play again     Q - title screen', FONT.BODY_SIZE, 0xe5e7eb)
        .setOrigin(0.5);
    }
    this.renderTable(loadHighScores());

    this.input.keyboard?.on('keydown', this.handleKey, this);
  }

  update(_time: number, deltaMs: number): void {
    scrollBackground(this.background, deltaMs);
  }

  private handleKey(event: KeyboardEvent): void {
    if (this.enteringName && this.nameEntry) {
      if (event.key === 'Enter') {
        const name = this.callsign || STORAGE.DEFAULT_NAME;
        this.enteringName = false;
        this.renderTable(saveHighScore(name, this.score, this.level));
        bitmapText(this, WORLD.WIDTH / 2, GAME_OVER.PROMPT_Y, 'ENTER - play again     Q - title screen', FONT.BODY_SIZE, 0xe5e7eb)
          .setOrigin(0.5);
        return;
      }
      if (event.key === 'Backspace') {
        this.callsign = this.callsign.slice(0, -1);
        this.renderNameEntry();
        return;
      }
      if (/^[a-zA-Z0-9 ]$/.test(event.key) && this.callsign.length < 8) {
        this.callsign += event.key.toUpperCase();
        this.renderNameEntry();
      }
      return;
    }
    if (event.key === 'Enter') this.scene.start('Game');
    else if (event.key.toLowerCase() === 'q') this.scene.start('Title');
  }

  private renderNameEntry(): void {
    this.nameEntry?.setText(`NEW HIGH SCORE!  ENTER YOUR CALLSIGN: ${this.callsign}_`);
  }

  private renderTable(scores: HighScore[]): void {
    this.tableText?.destroy();
    const lines = scores.map((entry, index) => `${index + 1}. ${entry.name.padEnd(8)} ${String(entry.score).padStart(6)}  LV ${entry.level}`);
    this.tableText = bitmapText(this, WORLD.WIDTH / 2, GAME_OVER.TABLE_START_Y, lines.join('\n'), FONT.BODY_SIZE, 0xe5e7eb, Phaser.GameObjects.BitmapText.ALIGN_LEFT)
      .setOrigin(0.5, 0);
  }
}