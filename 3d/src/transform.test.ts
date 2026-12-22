import { describe, expect, it } from 'vitest';
import { WORLD } from '../../shared/game/constants.js';
import { vec } from '../../shared/game/vec.js';
import { sceneToWorld, worldToScene } from './transform.js';

describe('worldToScene', () => {
  it('maps the world centre to the scene origin', () => {
    expect(worldToScene(vec(WORLD.WIDTH / 2, WORLD.HEIGHT / 2))).toEqual({ x: 0, y: 0 });
  });
  it('flips y: world top is scene +y, world right stays +x', () => {
    expect(worldToScene(vec(WORLD.WIDTH, 0))).toEqual({ x: WORLD.WIDTH / 2, y: WORLD.HEIGHT / 2 });
    expect(worldToScene(vec(0, WORLD.HEIGHT))).toEqual({ x: -WORLD.WIDTH / 2, y: -WORLD.HEIGHT / 2 });
  });
  it('round-trips through sceneToWorld', () => {
    for (const p of [vec(0, 0), vec(123, 456), vec(WORLD.WIDTH, WORLD.HEIGHT)]) {
      expect(sceneToWorld(worldToScene(p))).toEqual(p);
    }
  });
});