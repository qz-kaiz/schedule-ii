import { describe, expect, it } from 'vitest';
import {
  SeededRng,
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
