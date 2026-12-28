import { POWERUP, STORAGE } from '../../shared/game/constants.js';
import { bestScore, loadHighScores, qualifiesForHighScore, saveHighScore, type HighScore } from '../../shared/highscores.js';

const KEY = STORAGE.HIGH_SCORE_KEY_3D;

/** DOM title / HUD / game-over overlays for the 3D version (no bitmap font). */
export class Hud {
  private readonly root: HTMLElement;
  private scoreEl!: HTMLElement;
  private levelEl!: HTMLElement;
  private shieldsEl!: HTMLElement;
  private gunsEl!: HTMLElement;
  private livesEl!: HTMLElement;
  private bombsEl!: HTMLElement;
  private pauseEl!: HTMLElement;
  private overlay: HTMLElement | null = null;
  private bannerEl: HTMLElement | null = null;
  private cowBubbleEl: HTMLElement | null = null;
  private bannerTimer = 0;
  private lastScores: HighScore[] = [];

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'hud-3d';
    const style = document.createElement('style');
    style.textContent = `
      #hud-3d { position: fixed; inset: 0; pointer-events: none; z-index: 10;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: #e5e7eb; }
      /* Fixed columns reserved for worst-case text, so the bar never shifts or wraps as values grow. */
      #hud-3d .hud-top { position: absolute; top: 16px; left: 16px; right: 16px;
        display: grid; grid-template-columns: 16ch 12ch 9ch 11ch 16ch 1fr auto auto;
        column-gap: 2rem; align-items: start; font-size: 24px; }
      #hud-3d .hud-top span { white-space: nowrap; overflow: hidden; }
      #hud-3d .hud-top .level { color: #fbbf24; justify-self: end; }
      #hud-3d .hud-top .shields { color: #60a5fa; }
      #hud-3d .hud-top .guns { color: #34d399; }
      #hud-3d .hud-top .lives { color: #fb7185; }
      #hud-3d .hud-top .bombs { color: #fb923c; }
      #hud-3d .hud-top .pause { font-size: 12px; color: #6b7280; }
      #hud-3d .overlay { position: absolute; inset: 0; display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 1rem; text-align: center;
        background: rgba(3,7,18,.55); pointer-events: auto; }
      #hud-3d h1 { margin: 0; font-size: 60px; color: #22d3ee; letter-spacing: .1em; }
      #hud-3d h1.over { color: #fb7185; }
      #hud-3d p { margin: 0; line-height: 1.6; }
      #hud-3d .best { color: #fbbf24; font-size: 36px; }
      #hud-3d .prompt { font-size: 36px; animation: hud-blink 1.2s steps(2) infinite; }
      #hud-3d .hint { color: #6b7280; font-size: 12px; }
      #hud-3d a { color: #22d3ee; }
      #hud-3d .banner { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%);
        font-size: 36px; color: #ffffff; }
      #hud-3d .cow-bubble { position: absolute; font-size: 12px; color: #ffffff; transform: translate(-50%,-100%); }
      #hud-3d .table { font-size: 24px; line-height: 1.5; text-align: left; white-space: pre; }
      @keyframes hud-blink { 50% { opacity: .25; } }`;
    this.root.appendChild(style);
    container.appendChild(this.root);
    this.renderHudTop();
  }

  private renderHudTop(): void {
    const top = document.createElement('div');
    top.className = 'hud-top';
    this.scoreEl = document.createElement('span');
    this.shieldsEl = document.createElement('span');
    this.shieldsEl.className = 'shields';
    this.gunsEl = document.createElement('span');
    this.gunsEl.className = 'guns';
    this.bombsEl = document.createElement('span');
    this.bombsEl.className = 'bombs';
    this.livesEl = document.createElement('span');
    this.livesEl.className = 'lives';
    this.levelEl = document.createElement('span');
    this.levelEl.className = 'level';
    this.pauseEl = document.createElement('span');
    this.pauseEl.className = 'pause';
    this.pauseEl.textContent = 'P pause - M mute';
    top.append(this.scoreEl, this.shieldsEl, this.gunsEl, this.bombsEl, this.livesEl, this.levelEl, this.pauseEl);
    this.root.appendChild(top);
  }

  setHud(score: number, level: number, lives: number, bombs: number, shields: number, guns: number): void {
    this.scoreEl.textContent = `SCORE ${score.toLocaleString()}`;
    this.shieldsEl.textContent = `SHIELDS ${pips(shields, POWERUP.MAX_SHIELD_LAYERS)}`;
    this.gunsEl.textContent = `GUNS ${pips(guns, POWERUP.MAX_RAPID_FIRE_STACKS)}`;
    this.bombsEl.textContent = `BOMBS ${'💣'.repeat(Math.max(0, bombs))}`;
    this.livesEl.textContent = `LIVES ${'♥'.repeat(Math.max(0, lives))}`;
    this.levelEl.textContent = `LEVEL ${level}`;
  }

  setPauseHint(text: string): void {
    this.pauseEl.textContent = text;
  }

  showBanner(text: string, durationMs: number): void {
    this.hideBanner();
    const banner = document.createElement('div');
    banner.className = 'banner';
    banner.textContent = text;
    this.root.appendChild(banner);
    this.bannerEl = banner;
    this.bannerTimer = window.setTimeout(() => this.hideBanner(), durationMs);
  }

  private hideBanner(): void {
    window.clearTimeout(this.bannerTimer);
    this.bannerEl?.remove();
    this.bannerEl = null;
  }

  private clearOverlay(): void {
    this.overlay?.remove();
    this.overlay = null;
  }

  private makeOverlay(): HTMLElement {
    this.clearOverlay();
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    this.root.appendChild(overlay);
    this.overlay = overlay;
    return overlay;
  }

  showTitle(golden: boolean): void {
    const overlay = this.makeOverlay();
    const title = document.createElement('h1');
    title.textContent = 'ASTEROIDS 3D';
    const instructions = document.createElement('p');
    instructions.textContent = '<- -> / A D ........ rotate ship\nUP / W ............ thrust\nSPACE ............ fire\nENTER ............ bomb\nP ................ pause\nM ................ mute';
    instructions.style.whiteSpace = 'pre';
    const best = bestScore(KEY);
    const prompt = document.createElement('p');
    prompt.className = 'prompt';
    prompt.textContent = 'PRESS ENTER TO LAUNCH';
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = golden ? 'GOLDEN SHIP UNLOCKED!' : 'the universe hides small secrets...';
    const back = document.createElement('p');
    const link = document.createElement('a');
    link.href = '../index.html';
    link.textContent = '← back to menu';
    back.appendChild(link);
    overlay.append(title, instructions, prompt, hint, back);
    if (best > 0) {
      const bestEl = document.createElement('p');
      bestEl.className = 'best';
      bestEl.textContent = `BEST  ${best.toLocaleString()}`;
      overlay.insertBefore(bestEl, prompt);
    }
  }

  hideOverlay(): void {
    this.clearOverlay();
  }

  showToast(message: string): void {
    const toast = document.createElement('p');
    toast.className = 'prompt';
    toast.textContent = message;
    toast.style.position = 'absolute';
    toast.style.top = '60%';
    this.root.appendChild(toast);
    window.setTimeout(() => toast.remove(), 2000);
  }

  /** Returns whether the score qualifies for the high-score table (name entry needed). */
  showGameOver(score: number, level: number): boolean {
    const overlay = this.makeOverlay();
    const heading = document.createElement('h1');
    heading.className = 'over';
    heading.textContent = 'GAME OVER';
    const scoreEl = document.createElement('p');
    scoreEl.style.fontSize = '36px';
    scoreEl.textContent = `SCORE  ${score.toLocaleString()}   -   LEVEL ${level}`;
    overlay.append(heading, scoreEl);
    this.lastScores = loadHighScores(KEY);
    const qualifies = qualifiesForHighScore(score, KEY);
    this.renderTable(overlay, this.lastScores, qualifies);
    return qualifies;
  }

  refreshGameOverTable(enteringName: boolean): void {
    if (this.overlay) this.renderTable(this.overlay, this.lastScores, enteringName);
  }

  private renderTable(overlay: HTMLElement, scores: HighScore[], enteringName: boolean): void {
    overlay.querySelector('.table, .name-entry, .prompt')?.remove();
    if (enteringName) {
      const entry = document.createElement('p');
      entry.className = 'name-entry';
      entry.style.fontSize = '24px';
      entry.style.color = '#fbbf24';
      entry.id = 'callsign';
      entry.textContent = 'NEW HIGH SCORE!  ENTER YOUR CALLSIGN: ACE_';
      overlay.appendChild(entry);
    } else {
      const prompt = document.createElement('p');
      prompt.className = 'prompt';
      prompt.textContent = 'ENTER - play again     Q - title screen';
      overlay.appendChild(prompt);
    }
    const table = document.createElement('div');
    table.className = 'table';
    table.textContent = scores
      .map((entry, i) => `${i + 1}. ${entry.name.padEnd(8)} ${String(entry.score).padStart(6)}  LV ${entry.level}`)
      .join('\n');
    overlay.appendChild(table);
  }

  setCallsign(callsign: string): void {
    const entry = document.getElementById('callsign');
    if (entry) entry.textContent = `NEW HIGH SCORE!  ENTER YOUR CALLSIGN: ${callsign}_`;
  }

  commitHighScore(name: string, score: number, level: number): HighScore[] {
    this.lastScores = saveHighScore(name, score, level, KEY);
    return this.lastScores;
  }

  hideCowBubble(): void {
    this.cowBubbleEl?.remove();
    this.cowBubbleEl = null;
  }

  showCowBubble(cssX: number, cssY: number): void {
    if (!this.cowBubbleEl) {
      const bubble = document.createElement('div');
      bubble.className = 'cow-bubble';
      bubble.textContent = 'moo...';
      this.root.appendChild(bubble);
      this.cowBubbleEl = bubble;
    }
    this.cowBubbleEl.style.left = `${cssX}px`;
    this.cowBubbleEl.style.top = `${cssY}px`;
  }
}

function pips(filled: number, max: number): string {
  const count = Math.max(0, Math.min(max, filled));
  return '★'.repeat(count) + '·'.repeat(max - count);
}

