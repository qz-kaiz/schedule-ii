import { describe, expect, it } from 'vitest';
import { FixedTickLoop } from './loop';

function makeLoop(ticksPerSecond = 10, maxTicksPerAdvance = 5) {
  let ticks = 0;
  const loop = new FixedTickLoop(() => ticks++, { ticksPerSecond, maxTicksPerAdvance });
  return { loop, count: () => ticks };
}

describe('FixedTickLoop', () => {
  it('runs one tick per tick interval', () => {
    const { loop, count } = makeLoop();
    expect(loop.tickMs).toBe(100);
    expect(loop.advance(100).ticks).toBe(1);
    expect(count()).toBe(1);
  });

  it('accumulates partial frames and reports interpolation alpha', () => {
    const { loop, count } = makeLoop();
    const first = loop.advance(60);
    expect(first.ticks).toBe(0);
    expect(first.alpha).toBeCloseTo(0.6);
    const second = loop.advance(60);
    expect(second.ticks).toBe(1);
    expect(second.alpha).toBeCloseTo(0.2);
    expect(count()).toBe(1);
  });

  it('is frame-rate independent', () => {
    const a = makeLoop();
    const b = makeLoop();
    for (let i = 0; i < 60; i++) a.loop.advance(1000 / 60);
    for (let i = 0; i < 144; i++) b.loop.advance(1000 / 144);
    expect(a.count()).toBe(10);
    expect(b.count()).toBe(10);
  });

  it('caps catch-up ticks and drops the excess', () => {
    const { loop, count } = makeLoop(10, 5);
    const result = loop.advance(10_000);
    expect(result.ticks).toBe(5);
    expect(result.droppedMs).toBeCloseTo(9_500);
    expect(count()).toBe(5);
    expect(loop.advance(0).ticks).toBe(0);
  });

  it('ignores negative and non-finite deltas', () => {
    const { loop, count } = makeLoop();
    loop.advance(-500);
    loop.advance(Number.NaN);
    loop.advance(Number.POSITIVE_INFINITY);
    expect(count()).toBe(0);
  });

  it('can be reset', () => {
    const { loop } = makeLoop();
    loop.advance(90);
    loop.reset();
    expect(loop.advance(20).ticks).toBe(0);
  });

  it('validates options', () => {
    expect(
      () => new FixedTickLoop(() => {}, { ticksPerSecond: 0, maxTicksPerAdvance: 1 }),
    ).toThrow();
    expect(
      () => new FixedTickLoop(() => {}, { ticksPerSecond: 10, maxTicksPerAdvance: 0 }),
    ).toThrow();
  });
});
