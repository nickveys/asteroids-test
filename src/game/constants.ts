/**
 * All tuning values for the game, grouped hierarchically by subsystem.
 * Use the nested groups (e.g. `SHIP.THRUST`, `ASTEROID.SIZES.large`) rather
 * than bare literals — every magic number lives here under a clear name.
 */

export const WORLD = {
  WIDTH: 960,
  HEIGHT: 720,
} as const;

export const GAME = {
  FIRST_LEVEL: 1,
  STARTING_LIVES: 3,
  ASTEROID_BASE_COUNT: 3, // +1 asteroid per level past the first
  LEVEL_SPEED_GROWTH_PER_LEVEL: 0.08, // +8% asteroid speed per level past the first
  WAVE_CLEAR_BONUS: 250,
  GOOGLY_ASTEROID_CHANCE: 1 / 200,
  COW_SCORE_TRIGGER: 1337,
  GAME_OVER_DELAY_MS: 600,
  RESPAWN_DELAY_MS: 900,
  FULL_TURN_RADIANS: Math.PI * 2,
  CENTER_OFFSET: 0.5,
} as const;

export const SHIP = {
  RADIUS: 16,
  THRUST: 420, // px/s^2
  ROTATION_SPEED: 6.5, // rad/s
  FIRE_COOLDOWN_MS: 220,
  RAPID_FIRE_COOLDOWN_MS: 90,
  INVULNERABLE_MS: 2500,
  BODY_DAMPING: 0.15, // velocity fraction lost per second (gentle drag)
  BLINK_MS: 100, // invulnerability blink interval
} as const;

export const BULLET = {
  RADIUS: 4,
  SPEED: 520, // px/s
  LIFE_MS: 900,
  SPAWN_OFFSET: 20, // px from the ship nose
} as const;

export const UFO = {
  SPEED: 140, // px/s
  FIRST_LEVEL: 2,
  MIN_INTERVAL_MS: 14_000,
  MAX_INTERVAL_MS: 26_000,
  FIRE_INTERVAL_MS: 1100,
  FIRE_BULLET_SPEED: 380, // px/s toward the ship
  SCORE: 200,
  RADIUS: 28,
  MARGIN: 30, // px from the edge where the UFO enters/exits
  EXIT_MARGIN: 80,
} as const;

export const POWERUP = {
  LIFE_MS: 9000,
  DROP_CHANCE: 0.14,
  RADIUS: 14,
  SHIELD_DURATION_MS: 12_000,
  RAPID_FIRE_DURATION_MS: 12_000,
  BLINK_INTERVAL_MS: 150,
  BLINK_THRESHOLD_MS: 2000,
} as const;

export const ASTEROID = {
  SIZES: {
    large: { radius: 44, speed: 46, score: 20 },
    medium: { radius: 26, speed: 78, score: 50 },
    small: { radius: 13, speed: 118, score: 100 },
  },
  OUTLINE_POINTS: 11,
  OUTLINE_MIN_RADIUS: 0.78,
  OUTLINE_RADIUS_VARIANCE: 0.24,
  MIN_SEED: 1,
  LCG_MULTIPLIER: 1_664_525,
  LCG_INCREMENT: 1_013_904_223,
  LCG_DIVISOR: 0x1_0000_0000,
  ANGULAR_VELOCITY_RANGE: 1.6, // rad/s, centred on zero
  CHILD_COUNT: 2,
  CHILD_KICK_SPEED: 90, // px/s
  CHILD_DIRECTION_ANGLE: 0.9, // rad either side of parent velocity
  CHILD_DIRECTION_JITTER: 0.2, // rad of randomness either side
  CHILD_PARENT_VELOCITY_KEEP: 0.7,
  CHILD_SEED_MULTIPLIER: 7919,
  CHILD_SEED_STRIDE: 104729,
  SPAWN_CLEARANCE: 140, // px from the ship when a wave spawns
  TEXTURE_SEEDS: [101, 202] as const,
} as const;

export type AsteroidSize = keyof typeof ASTEROID.SIZES;

export const PARTICLE = {
  BURST: 18,
  THRUST_RATE: 40, // particles per second while thrusting
  EXPLOSION_SPEED_MIN: 40, // px/s
  EXPLOSION_SPEED_MAX: 260, // px/s
  LIFETIME_MS: 500,
  SCALE_MIN: 0.3,
  SCALE_MAX: 1,
} as const;

export const AUDIO = {
  MS_PER_SECOND: 1000,
  MIN_FREQUENCY_HZ: 1,
  FADE_FLOOR: 0.001,
  OSC_STOP_SLACK_MS: 20,
  DEFAULT_TONE_VOLUME: 0.12,
  DEFAULT_NOISE_VOLUME: 0.18,
  NOISE_CHANNELS: 1,
  NOISE_FALLBACK_LENGTH: 1,
  SFX: {
    LASER: { fromHz: 880, toHz: 220, durationMs: 110, volume: 0.08 },
    EXPLOSION: { durationMs: 320, volume: 0.2 },
    BIG_EXPLOSION: { durationMs: 500, volume: 0.26 },
    BIG_EXPLOSION_TONE: { fromHz: 160, toHz: 40, durationMs: 420, volume: 0.12 },
    HIT: { fromHz: 300, toHz: 60, durationMs: 240, volume: 0.16 },
    POWERUP_NOTES: [
      { fromHz: 523, toHz: 523, durationMs: 90, volume: 0.1, delayMs: 0 },
      { fromHz: 784, toHz: 784, durationMs: 90, volume: 0.1, delayMs: 90 },
      { fromHz: 1046, toHz: 1046, durationMs: 140, volume: 0.1, delayMs: 180 },
    ],
    WAVE_CLEAR_NOTES: [
      { fromHz: 392, toHz: 392, durationMs: 110, volume: 0.1, delayMs: 0 },
      { fromHz: 523, toHz: 523, durationMs: 110, volume: 0.1, delayMs: 110 },
      { fromHz: 659, toHz: 659, durationMs: 220, volume: 0.1, delayMs: 220 },
    ],
    SAD_TROMBONE_NOTES: [
      { fromHz: 392, toHz: 392, durationMs: 140, volume: 0.1, delayMs: 0 },
      { fromHz: 370, toHz: 370, durationMs: 140, volume: 0.1, delayMs: 150 },
      { fromHz: 349, toHz: 349, durationMs: 140, volume: 0.1, delayMs: 300 },
      { fromHz: 311, toHz: 311, durationMs: 320, volume: 0.11, delayMs: 450 },
    ],
    MOO: { fromHz: 220, toHz: 140, durationMs: 420, volume: 0.14 },
    THRUSTER: { bufferSeconds: 1, volume: 0.09, filterCutoffHz: 800, fadeMs: 60 },
  },
} as const;

export const TEXTURE = {
  SHIP: 48,
  SHIP_RETRO: 32,
  ASTEROID_LARGE: 96,
  ASTEROID_MEDIUM: 60,
  ASTEROID_SMALL: 32,
  BULLET: 10,
  UFO_WIDTH: 64,
  UFO_HEIGHT: 32,
  POWERUP: 36,
  PARTICLE: 16,
  STAR: 6,
  HEART: 28,
  COW_WIDTH: 40,
  COW_HEIGHT: 28,
} as const;

export const COLOR = {
  BACKGROUND: 0x030712,
  SHIP: 0x22d3ee,
  SHIP_HULL: 0x0e7490,
  SHIP_COCKPIT: 0xa5f3fc,
  SHIP_GOLDEN: 0xfbbf24,
  SHIP_GOLDEN_HULL: 0x92400e,
  SHIP_GOLDEN_COCKPIT: 0xfde68a,
  FLAME: 0xf97316,
  ASTEROID: 0x9ca3af,
  ASTEROID_DARK: 0x4b5563,
  BULLET: 0xfde68a,
  UFO: 0xc084fc,
  PARTICLE: 0xfbbf24,
  SHIELD: 0x34d399,
  LIFE: 0xf87171,
  RAPID_FIRE: 0x60a5fa,
  HEART: 0xfb7185,
  STAR: 0xe5e7eb,
} as const;

export const FONT = {
  MONOSPACE: '"Courier New", monospace',
  HUD_SIZE: 20,
  TITLE_SIZE: 64,
  HEADING_SIZE: 40,
  BODY_SIZE: 22,
  SMALL_SIZE: 16,
} as const;

export const HUD = {
  MARGIN: 16,
  LIVES_START_X: 420,
  LIVES_SPACING: 28,
  LEVEL_X: 620,
  PAUSE_HINT_X: 760,
  LIVES_PREFIX: 'LIVES ',
  SCORE_DIGITS: 6,
} as const;

export const STARFIELD = {
  COUNT: 90,
  MIN_SPEED: 4, // px/s drift
  MAX_SPEED: 22,
} as const;

export const WAVE = {
  BANNER_MS: 1600,
  BANNER_FONT_SIZE: 32,
} as const;

export const TIME = {
  MS_PER_SECOND: 1000,
} as const;

export const STORAGE = {
  HIGH_SCORE_KEY: 'asteroids-web-highscores-v1',
  DEFAULT_NAME: 'ACE',
  MAX_HIGH_SCORES: 5,
} as const;

export const COW = {
  DRIFT_SPEED: 60, // px/s
  LIFETIME_MS: 6000,
  BUBBLE_OFFSET_Y: 18,
  BUBBLE_FONT_SIZE: 16,
  EDGE_MARGIN: 20,
} as const;

export const RETRO = {
  PIXEL_SIZE: 4,
  GOOGLY_EYE_RADIUS: 3,
} as const;

export const SHIP_DRAWING = {
  LINE_WIDTH: 2,
  NOSE_OFFSET: 22,
  WING_OFFSET: 20,
  WING_Y_OFFSET: -2,
  WING_NOTCH_X: 9,
  WING_NOTCH_Y: 8,
  TAIL_OFFSET: 14,
  COCKPIT_RADIUS: 4,
  COCKPIT_Y_OFFSET: -4,
  FLAME_OFFSET: 6, // px beyond the ship radius
  LIVES_ICON_SCALE: 0.7,
} as const;

export const UFO_DRAWING = {
  LINE_WIDTH: 2,
  DOME_HEIGHT: 18,
  SAUCER_HEIGHT: 12,
  LIGHT_SPACING: 14,
} as const;

export const ASTEROID_DRAWING = {
  EDGE_MARGIN: 4, // inset from the texture edge when scaling the outline
  LINE_WIDTH: 2,
  GOOGLY_EYE_X_OFFSET: 12,
  GOOGLY_EYE_Y_OFFSET: 6,
  GOOGLY_PUPIL_OUTWARD_OFFSET: 2,
  GOOGLY_HIGHLIGHT_OFFSET: 1,
} as const;

export const POWERUP_DRAWING = {
  LINE_WIDTH: 2,
  RING_RADIUS: 14,
  CORE_RADIUS: 9,
  HEART_CIRCLE_RADIUS: 7,
  HEART_CIRCLE_OFFSET: 6,
} as const;

export const COW_DRAWING = {
  BODY_HEIGHT: 14,
  HEAD_WIDTH: 12,
  LEG_HEIGHT: 8,
  SPOT_WIDTH: 10,
  SPOT_HEIGHT: 7,
} as const;

export const TITLE = {
  TITLE_Y: 180,
  INSTRUCTIONS_START_Y: 360,
  INSTRUCTIONS_LINE_SPACING: 34,
  PRESS_ENTER_Y: 620,
  HINT_Y: 680,
} as const;

export const GAME_OVER = {
  HEADING_Y: 160,
  SCORE_Y: 260,
  PROMPT_Y: 360,
  TABLE_START_Y: 440,
  TABLE_LINE_SPACING: 32,
} as const;

/** Asteroids to spawn for a 1-based level, before difficulty scaling. */
export function asteroidCountForLevel(level: number): number {
  return GAME.ASTEROID_BASE_COUNT + Math.max(0, level - GAME.FIRST_LEVEL);
}

/** Extra speed multiplier for asteroids, growing per level past the first. */
export function asteroidSpeedFactorForLevel(level: number): number {
  return 1 + Math.max(0, level - GAME.FIRST_LEVEL) * GAME.LEVEL_SPEED_GROWTH_PER_LEVEL;
}