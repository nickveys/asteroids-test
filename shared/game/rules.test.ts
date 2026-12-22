import { describe, expect, it } from 'vitest';
import {
  circlesCollide,
  consumeShieldLayer,
  crossedCowTrigger,
  fireCooldownMs,
  initialGameState,
  makeAsteroid,
  makeBullet,
  splitAsteroid,
  scoreForAsteroid,
  ufoAllowed,
  wrapPosition,
} from './rules.js';
import { ASTEROID, WORLD, asteroidCountForLevel, asteroidSpeedFactorForLevel } from './constants.js';
import { vec } from './vec.js';

describe('wrapPosition', () => {
  it('keeps in-bounds positions unchanged', () => {
    expect(wrapPosition(vec(100, 200))).toEqual({ x: 100, y: 200 });
  });
  it('wraps past the right and bottom edges', () => {
    expect(wrapPosition(vec(WORLD.WIDTH + 10, WORLD.HEIGHT + 5))).toEqual({ x: 10, y: 5 });
  });
  it('wraps past the left and top edges', () => {
    expect(wrapPosition(vec(-10, -5))).toEqual({ x: WORLD.WIDTH - 10, y: WORLD.HEIGHT - 5 });
  });
});

describe('circlesCollide', () => {
  it('detects overlap and separation', () => {
    expect(circlesCollide({ position: vec(0, 0), radius: 10 }, { position: vec(15, 0), radius: 10 })).toBe(true);
    expect(circlesCollide({ position: vec(0, 0), radius: 10 }, { position: vec(25, 0), radius: 10 })).toBe(false);
  });
});

describe('asteroid splitting and scoring', () => {
  it('splits large into two mediums and medium into two smalls', () => {
    const large = makeAsteroid(1, 'large', vec(100, 100), vec(20, 0), 42, false);
    const mediums = splitAsteroid(large, (() => { let n = 10; return () => n++; })());
    expect(mediums).toHaveLength(2);
    expect(mediums.every((a) => a.size === 'medium' && a.radius === ASTEROID.SIZES.medium.radius)).toBe(true);
    const smalls = splitAsteroid(mediums[0]!, (() => { let n = 20; return () => n++; })());
    expect(smalls).toHaveLength(2);
    expect(smalls.every((a) => a.size === 'small')).toBe(true);
  });
  it('children originate at the parent position', () => {
    const parent = makeAsteroid(1, 'large', vec(321, 123), vec(20, 0), 42, false);
    const children = splitAsteroid(parent, (() => { let n = 10; return () => n++; })());
    expect(children.every((c) => c.position.x === parent.position.x && c.position.y === parent.position.y)).toBe(true);
  });

  it('small asteroids do not split', () => {
    const small = makeAsteroid(1, 'small', vec(0, 0), vec(0, 0), 7, false);
    expect(splitAsteroid(small, () => 99)).toEqual([]);
  });
  it('scores increase as asteroids shrink', () => {
    expect(scoreForAsteroid('large')).toBeLessThan(scoreForAsteroid('medium'));
    expect(scoreForAsteroid('medium')).toBeLessThan(scoreForAsteroid('small'));
  });
  it('googly eyes only apply to large asteroids', () => {
    expect(makeAsteroid(1, 'small', vec(0, 0), vec(0, 0), 1, true).googly).toBe(false);
    expect(makeAsteroid(1, 'large', vec(0, 0), vec(0, 0), 1, true).googly).toBe(true);
  });
});

describe('levels, UFO gating, and cooldowns', () => {
  it('increases asteroid count and speed with level', () => {
    expect(asteroidCountForLevel(1)).toBe(3);
    expect(asteroidCountForLevel(4)).toBe(6);
    expect(asteroidSpeedFactorForLevel(3)).toBeGreaterThan(asteroidSpeedFactorForLevel(1));
  });
  it('UFOs only appear from level 2', () => {
    expect(ufoAllowed(1)).toBe(false);
    expect(ufoAllowed(2)).toBe(true);
  });
  it('rapid fire shortens the fire cooldown', () => {
    expect(fireCooldownMs(true)).toBeLessThan(fireCooldownMs(false));
  });
});

describe('bullets and easter-egg trigger', () => {
  it('fires bullets forward from the ship angle (0 = up)', () => {
    const bullet = makeBullet(1, vec(100, 100), 0, true);
    expect(bullet.position.y).toBeLessThan(100);
    expect(bullet.velocity.x).toBeCloseTo(0);
    expect(bullet.velocity.y).toBeLessThan(0);
  });
  it('detects crossing the 1337 cow trigger exactly once', () => {
    expect(crossedCowTrigger(1300, 1337)).toBe(true);
    expect(crossedCowTrigger(1337, 1400)).toBe(false);
    expect(crossedCowTrigger(100, 200)).toBe(false);
  });
});

describe('consumeShieldLayer', () => {
  const withShields = (expiries: number[]) => {
    const state = initialGameState(0);
    state.shieldExpiresAtMs = expiries;
    return state;
  };

  it('absorbs a hit and consumes the oldest active layer', () => {
    const state = withShields([1_000, 5_000]);
    expect(consumeShieldLayer(state, 500)).toBe(true);
    expect(state.shieldExpiresAtMs).toEqual([5_000]);
  });

  it('does not absorb when every layer has expired', () => {
    const state = withShields([500, 900]);
    expect(consumeShieldLayer(state, 1_000)).toBe(false);
    expect(state.shieldExpiresAtMs).toEqual([]);
  });

  it('treats a layer expiring exactly now as expired', () => {
    const state = withShields([1_000]);
    expect(consumeShieldLayer(state, 1_000)).toBe(false);
  });

  it('does not absorb when no shield is active', () => {
    expect(consumeShieldLayer(withShields([]), 0)).toBe(false);
  });
});