import {
  ASTEROID,
  BOMB,
  BULLET,
  GAME,
  POWERUP,
  SHIP,
  UFO,
  WORLD,
  type AsteroidSize,
} from './constants.js';
import type { Asteroid, Bomb, Bullet, GameState } from './types.js';
import { add, distance, normalize, rotate, scale, vec, type Vec } from './vec.js';

/** Wrap a position into the world rectangle (toroidal field). */
export function wrapPosition(position: Vec, radius = 0): Vec {
  const wrapAxis = (value: number, extent: number): number => {
    const span = extent + 2 * radius;
    return (((value + radius) % span) + span) % span - radius;
  };
  return vec(wrapAxis(position.x, WORLD.WIDTH), wrapAxis(position.y, WORLD.HEIGHT));
}

export function circlesCollide(a: { position: Vec; radius: number }, b: { position: Vec; radius: number }): boolean {
  return distance(a.position, b.position) <= a.radius + b.radius;
}

/** Consume one shield layer. Returns true if a layer absorbed the hit. */
export function consumeShieldLayer(state: GameState): boolean {
  if (state.shieldLayers <= 0) return false;
  state.shieldLayers--;
  return true;
}

/** Add one shield layer if below the cap; layers persist until hit. */
export function pickupShield(state: GameState): void {
  if (state.shieldLayers < POWERUP.MAX_SHIELD_LAYERS) state.shieldLayers++;
}

/** Drop expired rapid-fire stacks; return how many stacks are still active (0-3). */
export function rapidFireLevel(state: GameState, nowMs: number): number {
  state.rapidFireExpiresAtMs = state.rapidFireExpiresAtMs.filter((expiry) => expiry > nowMs);
  return Math.min(state.rapidFireExpiresAtMs.length, POWERUP.MAX_RAPID_FIRE_STACKS);
}

/** Add one rapid-fire stack if below the cap; each stack expires RAPID_FIRE_DURATION_MS after pickup. */
export function pickupRapidFire(state: GameState, nowMs: number): void {
  state.rapidFireExpiresAtMs = state.rapidFireExpiresAtMs.filter((expiry) => expiry > nowMs);
  if (state.rapidFireExpiresAtMs.length < POWERUP.MAX_RAPID_FIRE_STACKS) {
    state.rapidFireExpiresAtMs.push(nowMs + POWERUP.RAPID_FIRE_DURATION_MS);
  }
}

/** Add one bomb if below the cap. */
export function pickupBomb(state: GameState): void {
  if (state.bombs < POWERUP.MAX_BOMBS) state.bombs++;
}

/** Spend one bomb. Returns false when none are carried. */
export function consumeBomb(state: GameState): boolean {
  if (state.bombs <= 0) return false;
  state.bombs--;
  return true;
}

/** Deterministic irregular asteroid outline from a seed. */
export function makeAsteroidOutline(seed: number, points = ASTEROID.OUTLINE_POINTS): Vec[] {
  let state = seed >>> 0 || ASTEROID.MIN_SEED;
  const rand = (): number => {
    state = (state * ASTEROID.LCG_MULTIPLIER + ASTEROID.LCG_INCREMENT) >>> 0;
    return state / ASTEROID.LCG_DIVISOR;
  };
  const outline: Vec[] = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * GAME.FULL_TURN_RADIANS;
    const radius = ASTEROID.OUTLINE_MIN_RADIUS + rand() * ASTEROID.OUTLINE_RADIUS_VARIANCE;
    outline.push(vec(Math.cos(angle) * radius, Math.sin(angle) * radius));
  }
  return outline;
}

export function makeAsteroid(
  id: number,
  size: AsteroidSize,
  position: Vec,
  velocity: Vec,
  seed: number,
  googly = Math.random() < GAME.GOOGLY_ASTEROID_CHANCE,
): Asteroid {
  return {
    id,
    position: vec(position.x, position.y),
    velocity: vec(velocity.x, velocity.y),
    radius: ASTEROID.SIZES[size].radius,
    size,
    outline: makeAsteroidOutline(seed),
    rotation: Math.random() * GAME.FULL_TURN_RADIANS,
    angularVelocity: (Math.random() - GAME.CENTER_OFFSET) * ASTEROID.ANGULAR_VELOCITY_RANGE,
    googly: size === 'large' && googly,
  };
}

/** Children produced when an asteroid is destroyed; small yields none. */
export function splitAsteroid(asteroid: Asteroid, nextId: () => number): Asteroid[] {
  const order: AsteroidSize[] = ['large', 'medium', 'small'];
  const index = order.indexOf(asteroid.size);
  if (index === order.length - 1) return [];
  const childSize = order[index + 1] as AsteroidSize;
  const children: Asteroid[] = [];
  for (let i = 0; i < ASTEROID.CHILD_COUNT; i++) {
    const side = i === 0 ? 1 : -1;
    const jitter = Math.random() * 2 * ASTEROID.CHILD_DIRECTION_JITTER - ASTEROID.CHILD_DIRECTION_JITTER;
    const direction = rotate(normalize(asteroid.velocity), side * ASTEROID.CHILD_DIRECTION_ANGLE + jitter);
    const velocity = add(scale(asteroid.velocity, ASTEROID.CHILD_PARENT_VELOCITY_KEEP), scale(direction, ASTEROID.CHILD_KICK_SPEED));
    const childSeed = (asteroid.id * ASTEROID.CHILD_SEED_MULTIPLIER + i * ASTEROID.CHILD_SEED_STRIDE) >>> 0;
    children.push(makeAsteroid(nextId(), childSize, asteroid.position, velocity, childSeed, false));
  }
  return children;
}

export function scoreForAsteroid(size: AsteroidSize): number {
  return ASTEROID.SIZES[size].score;
}

export function fireCooldownMs(rapidFireLevel: number): number {
  return rapidFireLevel > 0 ? SHIP.RAPID_FIRE_COOLDOWN_MS : SHIP.FIRE_COOLDOWN_MS;
}

/** Bullet lifetime at a rapid-fire stack level: +300 ms per stack. */
export function bulletLifeMs(rapidFireLevel: number): number {
  return BULLET.LIFE_MS + Math.max(0, rapidFireLevel) * BULLET.RAPID_FIRE_LIFE_BONUS_MS;
}

/** Bullet spread angles (degrees off the ship heading) at a rapid-fire stack level. */
export function bulletAnglesDeg(rapidFireLevel: number): readonly number[] {
  const level = Math.max(0, Math.min(rapidFireLevel, SHIP.RAPID_FIRE_SPREAD_DEG.length - 1));
  return SHIP.RAPID_FIRE_SPREAD_DEG[level]!;
}

export function makeBullet(id: number, from: Vec, angle: number, friendly: boolean, lifeMs = bulletLifeMs(0)): Bullet {
  const direction = vec(Math.sin(angle), -Math.cos(angle));
  return {
    id,
    position: add(from, scale(direction, BULLET.SPAWN_OFFSET)),
    velocity: scale(direction, BULLET.SPEED),
    radius: BULLET.RADIUS,
    lifeMs,
    friendly,
  };
}

export function makeBomb(id: number, from: Vec, angle: number): Bomb {
  const direction = vec(Math.sin(angle), -Math.cos(angle));
  return {
    id,
    position: add(from, scale(direction, BOMB.SPAWN_OFFSET)),
    velocity: scale(direction, BOMB.SPEED),
    radius: BOMB.RADIUS,
    lifeMs: BOMB.LIFE_MS,
  };
}

/** Asteroids whose circle touches the blast (centre distance <= blast radius + asteroid radius). */
export function asteroidsInBlastRadius(asteroids: readonly Asteroid[], center: Vec, radius: number): Asteroid[] {
  return asteroids.filter((asteroid) => distance(center, asteroid.position) <= radius + asteroid.radius);
}

export function initialGameState(nowMs: number): GameState {
  return {
    level: GAME.FIRST_LEVEL,
    score: 0,
    lives: GAME.STARTING_LIVES,
    shieldLayers: 0,
    rapidFireExpiresAtMs: [],
    bombs: 0,
    asteroidsDestroyedThisLevel: 0,
    ufoSeenThisLevel: false,
    nextUfoAtMs: nowMs + nextUfoDelayMs(),
  };
}

export function nextUfoDelayMs(): number {
  return UFO.MIN_INTERVAL_MS + Math.random() * (UFO.MAX_INTERVAL_MS - UFO.MIN_INTERVAL_MS);
}

export function ufoAllowed(level: number): boolean {
  return level >= UFO.FIRST_LEVEL;
}

/** Score earned for clearing a wave (called once when no asteroids remain). */
export function waveClearBonus(): number {
  return GAME.WAVE_CLEAR_BONUS;
}

export function ufoScore(): number {
  return UFO.SCORE;
}

/** Whether crossing this score should trigger the 1337-point cow easter egg. */
export function crossedCowTrigger(previousScore: number, newScore: number): boolean {
  return previousScore < GAME.COW_SCORE_TRIGGER && newScore >= GAME.COW_SCORE_TRIGGER;
}