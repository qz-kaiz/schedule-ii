/** Clamps `value` into the inclusive range [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  if (min > max) throw new RangeError(`clamp: min (${min}) is greater than max (${max})`);
  return Math.min(max, Math.max(min, value));
}

/** Linear interpolation between `a` and `b`. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Throws if `value` is not a finite number. Use at system boundaries. */
export function assertFinite(value: number, label = 'value'): void {
  if (!Number.isFinite(value))
    throw new RangeError(`${label} must be a finite number, got ${value}`);
}

/** Throws if `value` is not a non-negative integer. */
export function assertNonNegativeInteger(value: number, label = 'value'): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer, got ${value}`);
  }
}

/**
 * Rounds away binary floating-point noise, e.g. 99.99999999999999 -> 100, so threshold checks
 * (heat tiers, clock boundaries) see the value a person would expect. Keeps `decimals` places.
 */
export function snap(value: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Frame-rate independent exponential smoothing: moves `current` towards `target`, covering the
 * same fraction of the gap per second whatever the frame time. `sharpness` is in 1/seconds.
 */
export function damp(
  current: number,
  target: number,
  sharpness: number,
  dtSeconds: number,
): number {
  if (!(dtSeconds > 0) || !(sharpness > 0)) return current;
  return lerp(target, current, Math.exp(-sharpness * dtSeconds));
}

/** Wraps an angle in radians into (-π, π]. */
export function wrapAngle(radians: number): number {
  const tau = Math.PI * 2;
  const wrapped = radians - tau * Math.floor((radians + Math.PI) / tau);
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

/** Turns `current` towards `target` (radians) by at most `maxStep`, the short way round. */
export function turnTowards(current: number, target: number, maxStep: number): number {
  const delta = wrapAngle(target - current);
  if (Math.abs(delta) <= maxStep) return wrapAngle(target);
  return wrapAngle(current + Math.sign(delta) * maxStep);
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
