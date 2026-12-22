import { describe, expect, it } from 'vitest';
import { KonamiMatcher, normalizeGameKey } from './eastereggs.js';

describe('KonamiMatcher', () => {
  it('unlocks only on the full sequence', () => {
    const matcher = new KonamiMatcher();
    for (const key of ['UP', 'UP', 'DOWN', 'DOWN', 'LEFT', 'RIGHT', 'LEFT', 'RIGHT', 'B']) {
      expect(matcher.feed(key)).toBe(false);
    }
    expect(matcher.feed('A')).toBe(true);
    expect(matcher.unlocked).toBe(true);
  });

  it('recovers when a wrong key restarts the sequence', () => {
    const matcher = new KonamiMatcher();
    matcher.feed('UP');
    matcher.feed('UP');
    expect(matcher.feed('UP')).toBe(false);
    expect(matcher.feed('DOWN')).toBe(false);
    expect(matcher.unlocked).toBe(false);
  });
});

describe('normalizeGameKey', () => {
  it('maps raw KeyboardEvent.key values to matcher form', () => {
    expect(normalizeGameKey('ArrowUp')).toBe('UP');
    expect(normalizeGameKey('ArrowDown')).toBe('DOWN');
    expect(normalizeGameKey('ArrowLeft')).toBe('LEFT');
    expect(normalizeGameKey('ArrowRight')).toBe('RIGHT');
    expect(normalizeGameKey('b')).toBe('B');
    expect(normalizeGameKey('a')).toBe('A');
  });

  it('unlocks the Konami code when fed raw key values', () => {
    const matcher = new KonamiMatcher();
    const raw = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    expect(raw.map((key) => matcher.feed(normalizeGameKey(key))).at(-1)).toBe(true);
    expect(matcher.unlocked).toBe(true);
  });
});
