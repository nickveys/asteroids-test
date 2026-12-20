/** Pure trigger logic for the v1 easter eggs. All cosmetic; no gameplay effect. */

export const KONAMI_CODE = [
  'UP', 'UP', 'DOWN', 'DOWN', 'LEFT', 'RIGHT', 'LEFT', 'RIGHT', 'B', 'A',
] as const;

export const RETRO_CODE = 'RETRO';

/**
 * Normalise a raw `KeyboardEvent.key` (e.g. 'ArrowUp', 'b') into the
 * canonical form the matchers expect ('UP', 'B'). Without this, arrow
 * keys and lowercase letters never match the code.
 */
const ARROW_KEYS: Record<string, string> = {
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
};

export function normalizeGameKey(rawKey: string): string {
  return ARROW_KEYS[rawKey] ?? rawKey.toUpperCase();
}

/** Stateful matcher for the Konami code; feed it normalised key names. */
export class KonamiMatcher {
  private progress = 0;
  private isUnlocked = false;

  get unlocked(): boolean {
    return this.isUnlocked;
  }

  feed(key: string): boolean {
    if (this.unlocked) return true;
    const expected = KONAMI_CODE[this.progress];
    if (key === expected) {
      this.progress += 1;
      if (this.progress === KONAMI_CODE.length) {
        this.isUnlocked = true;
        return true;
      }
    } else {
      this.progress = key === KONAMI_CODE[0] ? 1 : 0;
    }
    return false;
  }

  reset(): void {
    this.progress = 0;
    this.isUnlocked = false;
  }
}

/** Rolling buffer that detects typing RETRO (case-insensitive). */
export class RetroBuffer {
  private buffer = '';
  private isActive = false;

  get active(): boolean {
    return this.isActive;
  }

  feed(key: string): boolean {
    if (key.length !== 1) return this.isActive;
    this.buffer = (this.buffer + key.toUpperCase()).slice(-RETRO_CODE.length);
    if (this.buffer === RETRO_CODE) this.isActive = true;
    return this.isActive;
  }

  reset(): void {
    this.buffer = '';
    this.isActive = false;
  }
}