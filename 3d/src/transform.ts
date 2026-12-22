import { WORLD } from '../../shared/game/constants.js';
import { vec, type Vec } from '../../shared/game/vec.js';

/**
 * Map a 2D world position (x right, y down, 0..960 x 0..720) onto the
 * Three.js scene plane (x right, y up, centred on the origin, z = 0).
 * All gameplay stays in world coordinates; only rendering uses scene coords.
 */
export function worldToScene(position: Vec): Vec {
  return vec(position.x - WORLD.WIDTH / 2, 0 - (position.y - WORLD.HEIGHT / 2));
}

export function sceneToWorld(position: Vec): Vec {
  return vec(position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - position.y);
}