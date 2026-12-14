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
