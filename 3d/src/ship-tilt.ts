import { THREE3D } from './constants.js';

/**
 * Roll (rotation about the ship's forward, local +y, axis) for a turn.
 * `turnInput` is -1 for left, +1 for right, and 0 for neither or both keys.
 * The inner wing dips away from the camera, so left turns roll negative
 * (matching shipAngle decreasing) and right turns roll positive. The
 * exponential approach is frame-rate independent and levels the ship
 * when input stops.
 */
export function nextTurnTilt(current: number, turnInput: number, delta: number): number {
  const target = turnInput * THREE3D.SHIP_TURN_TILT_MAX;
  const factor = 1 - Math.exp(-THREE3D.SHIP_TURN_TILT_RESPONSE * delta);
  return current + (target - current) * factor;
}