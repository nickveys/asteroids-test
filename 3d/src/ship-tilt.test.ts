import { describe, expect, it } from 'vitest';
import { THREE3D } from './constants.js';
import { nextTurnTilt } from './ship-tilt.js';

const MAX = THREE3D.SHIP_TURN_TILT_MAX;

describe('nextTurnTilt', () => {
  it('rolls negative for a left turn and positive for a right turn', () => {
    expect(nextTurnTilt(0, -1, 1)).toBeCloseTo(-MAX);
    expect(nextTurnTilt(0, 1, 1)).toBeCloseTo(MAX);
  });

  it('levels the ship when input is released', () => {
    expect(nextTurnTilt(MAX, 0, 1)).toBeCloseTo(0);
    expect(nextTurnTilt(-MAX, 0, 1)).toBeCloseTo(0);
  });

  it('moves partway toward the target on a short frame', () => {
    const tilt = nextTurnTilt(0, 1, 0.016);
    expect(tilt).toBeGreaterThan(0);
    expect(tilt).toBeLessThan(MAX);
  });

  it('converges the same regardless of frame size for the same elapsed time', () => {
    const manySmall = Array.from({ length: 60 }, () => 1 / 60)
      .reduce((tilt, delta) => nextTurnTilt(tilt, 1, delta), 0);
    const fewLarge = Array.from({ length: 6 }, () => 1 / 6)
      .reduce((tilt, delta) => nextTurnTilt(tilt, 1, delta), 0);
    expect(manySmall).toBeCloseTo(fewLarge);
    expect(manySmall).toBeCloseTo(MAX, 2);
  });

  it('levels from a full tilt without overshooting', () => {
    let tilt: number = MAX;
    for (let i = 0; i < 120; i++) {
      tilt = nextTurnTilt(tilt, 0, 1 / 60);
      expect(tilt).toBeGreaterThanOrEqual(0);
    }
    expect(tilt).toBeCloseTo(0, 2);
  });
});