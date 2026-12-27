/** 3D-only tuning. Gameplay numbers live in shared/game/constants.ts. */

export const THREE3D = {
  CAMERA_Z: 100,
  MAX_PIXEL_RATIO: 2,
  BACKGROUND_Z: -20,
  BACKGROUND_LAYERS: [
    { texture: 'nebula', z: -20, alpha: 1 },
    { texture: 'starfield', z: -19, alpha: 0.55 },
    { texture: 'stars-mid', z: -18, alpha: 1 },
  ] as const,
  AMBIENT_INTENSITY: 0.9,
  DIRECTIONAL_INTENSITY: 1.6,
  SHIP_DEPTH: 10,
  SHIP_BEVEL: 1.5,
  ASTEROID_DEPTH_FACTOR: 0.5,
  ASTEROID_BEVEL: 1.5,
  ASTEROID_WOBBLE_AMPLITUDE: 0.12, // rad of x/y tilt while tumbling
  BULLET_Z: 2,
  BOMB_Z: 2,
  POWERUP_Z: 4,
  EXPLOSION_RING_Z: 3,
  POWERUP_BOB_AMPLITUDE: 3, // px
  UFO_BOB_AMPLITUDE: 4, // px
  UFO_TILT: 0.08, // rad, leaning into travel direction
  SHIP_TURN_TILT_MAX: 0.35, // rad of roll about the forward axis at full turn
  SHIP_TURN_TILT_RESPONSE: 8, // 1/s exponential rate toward the target roll
  SHIP_FLAME_Z: 0,
  PARTICLE_MAX: 3000,
  PARTICLE_SIZE: 6,
} as const;