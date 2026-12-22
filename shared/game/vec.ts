export interface Vec {
  x: number;
  y: number;
}

export const vec = (x = 0, y = 0): Vec => ({ x, y });

export const add = (a: Vec, b: Vec): Vec => vec(a.x + b.x, a.y + b.y);
export const scale = (a: Vec, s: number): Vec => vec(a.x * s, a.y * s);
export const length = (a: Vec): number => Math.hypot(a.x, a.y);

export const normalize = (a: Vec): Vec => {
  const len = length(a);
  return len === 0 ? vec(0, 0) : scale(a, 1 / len);
};

/** Rotate `a` by `radians` (clockwise in screen coordinates, y down). */
export const rotate = (a: Vec, radians: number): Vec => {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return vec(a.x * cos - a.y * sin, a.x * sin + a.y * cos);
};

/** Unit vector pointing along an angle in radians (0 = up, clockwise positive). */
export const fromAngle = (angle: number): Vec => vec(Math.sin(angle), -Math.cos(angle));

export const distance = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);