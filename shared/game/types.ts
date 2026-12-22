import type { AsteroidSize } from './constants.js';
import type { Vec } from './vec.js';

export interface Entity {
  id: number;
  position: Vec;
  velocity: Vec;
  radius: number;
}

export interface Asteroid extends Entity {
  size: AsteroidSize;
  /** Irregular outline, unit-circle-ish points (x, y in [-1, 1]) scaled by radius. */
  outline: Vec[];
  rotation: number;
  angularVelocity: number;
  googly: boolean;
}

export interface Bullet extends Entity {
  lifeMs: number;
  friendly: boolean;
}

export interface Bomb extends Entity {
  lifeMs: number;
}

export type PowerUpKind = 'shield' | 'life' | 'rapid-fire' | 'bomb';

export interface PowerUp extends Entity {
  kind: PowerUpKind;
  lifeMs: number;
}

export interface GameState {
  level: number;
  score: number;
  lives: number;
  // One expiry timestamp per shield layer, each set when that layer was picked up.
  shieldExpiresAtMs: number[];
  // One expiry timestamp per rapid-fire stack, each set when that stack was picked up.
  rapidFireExpiresAtMs: number[];
  bombs: number;
  asteroidsDestroyedThisLevel: number;
  ufoSeenThisLevel: boolean;
  nextUfoAtMs: number;
}