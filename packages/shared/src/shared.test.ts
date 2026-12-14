import { describe, expect, it } from 'vitest';
import {
  SeededRng,
  snap,
  damp,
  wrapAngle,
  turnTowards,
  degToRad,
  assertFinite,
  assertNonNegativeInteger,
  centsToDollars,
  clamp,
  dollarsToCents,
  err,
  formatMoney,
  lerp,
  ok,
} from './index';

describe('math', () => {
  it('clamps into range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(() => clamp(1, 2, 0)).toThrow(RangeError);
  });

  it('snaps away float noise', () => {
    expect(snap(99.99999999999999)).toBe(100);
    expect(snap(0.1 + 0.2)).toBe(0.3);
    expect(snap(1.23456789, 2)).toBe(1.23);
  });

  it('damps frame-rate independently', () => {
    expect(damp(0, 10, 5, 0)).toBe(0);
    const once = damp(0, 10, 5, 0.1);
    let twice = damp(0, 10, 5, 0.05);
    twice = damp(twice, 10, 5, 0.05);
    expect(twice).toBeCloseTo(once, 12);
    expect(damp(0, 10, 5, 100)).toBeCloseTo(10);
  });

  it('wraps and turns angles the short way round', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI)).toBe(Math.PI);
    expect(wrapAngle((-3 * Math.PI) / 2)).toBeCloseTo(Math.PI / 2);
    // From 170° to -170° is 20° clockwise past 180, not 340° the other way.
    const from = degToRad(170);
    const to = degToRad(-170);
    expect(turnTowards(from, to, degToRad(5))).toBeCloseTo(degToRad(175));
    expect(turnTowards(from, to, degToRad(90))).toBeCloseTo(to);
    expect(turnTowards(0, 1, 0)).toBe(0);
  });

  it('lerps', () => {
    expect(lerp(0, 10, 0.25)).toBe(2.5);
  });

  it('asserts numbers', () => {
    expect(() => assertFinite(Number.NaN)).toThrow(/finite/);
    expect(() => assertFinite(1)).not.toThrow();
    expect(() => assertNonNegativeInteger(1.5)).toThrow(/non-negative integer/);
    expect(() => assertNonNegativeInteger(-1)).toThrow();
    expect(() => assertNonNegativeInteger(0)).not.toThrow();
  });
});

describe('money', () => {
  it('converts dollars and cents', () => {
    expect(dollarsToCents(25)).toBe(2500);
    expect(dollarsToCents(0.105)).toBe(11);
    expect(dollarsToCents(-1.5)).toBe(-150);
    // Binary floats store 1.005 as 1.00499999…; half-cents must still round away from zero.
    expect(dollarsToCents(1.005)).toBe(101);
    expect(dollarsToCents(-1.005)).toBe(-101);
    expect(dollarsToCents(1.0049)).toBe(100);
    expect(centsToDollars(2550)).toBe(25.5);
  });

  it('formats like the HUD', () => {
    expect(formatMoney(4_258_000)).toBe('$42,580');
    expect(formatMoney(4_258_099)).toBe('$42,580');
    expect(formatMoney(-12_345, { showCents: true })).toBe('-$123.45');
  });
});

describe('result', () => {
  it('builds ok and err values', () => {
    expect(ok(3)).toEqual({ ok: true, value: 3 });
    expect(err('nope')).toEqual({ ok: false, error: 'nope' });
  });
});

describe('SeededRng', () => {
  it('is deterministic for a seed', () => {
    const a = new SeededRng(42);
    const b = new SeededRng(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(new SeededRng(43).next()).not.toBe(seqA[0]);
  });

  it('resumes from its saved state', () => {
    const a = new SeededRng(7);
    a.next();
    const resumed = new SeededRng(a.seed);
    expect(resumed.next()).toBe(a.next());
  });

  it('stays in range', () => {
    const rng = new SeededRng(1);
    for (let i = 0; i < 1000; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.int(3, 6);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(6);
      const r = rng.range(-2, 2);
      expect(r).toBeGreaterThanOrEqual(-2);
      expect(r).toBeLessThan(2);
    }
    expect(typeof rng.chance(0.5)).toBe('boolean');
    expect(rng.chance(0)).toBe(false);
    expect(['a', 'b']).toContain(rng.pick(['a', 'b']));
    expect(() => rng.pick([])).toThrow(RangeError);
    expect(() => rng.int(5, 1)).toThrow(RangeError);
  });
});
