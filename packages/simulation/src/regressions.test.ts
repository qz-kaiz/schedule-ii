import { getHeatTier } from '@schedule-ii/game-data';
import { describe, expect, it } from 'vitest';
import type { SimEvent } from './events';
import { FixedTickLoop } from './loop';
import { Simulation } from './simulation';
import type { GameState } from './state';
import { readClock } from './systems/clock';
import { canAfford, unitSalePrice } from './systems/economy';
import { isBusinessLocked } from './systems/heat';
import { countItem, freeCapacity } from './systems/inventory';

/** Regression tests for issues found in the foundation code review. */
describe('review regressions', () => {
  it.each([6, 7, 9, 10, 30, 60])(
    'busts when accumulated heat reaches 100 despite float drift at %i Hz',
    (ticksPerSecond) => {
      const sim = new Simulation({ ticksPerSecond });
      sim.dispatch({ type: 'add-heat', amount: 10 });
      sim.advance(4_000);
      sim.dispatch({ type: 'add-heat', amount: 91 });
      expect(sim.state.heat.timesBusted).toBe(1);
    },
  );

  it.each([6, 7, 9, 10, 30])(
    'ends a bust lockout on the same tick with or without a reload at %i Hz',
    (ticksPerSecond) => {
      const unlockTick = (reloadAtTick: number | null): number => {
        const sim = new Simulation({ ticksPerSecond });
        sim.step();
        sim.dispatch({ type: 'add-heat', amount: 100 });
        expect(isBusinessLocked(sim.state)).toBe(true);
        for (let tick = 2; tick < 100_000; tick++) {
          if (tick === reloadAtTick) {
            // Round-trip through JSON like a real save would.
            sim.load(JSON.parse(JSON.stringify(sim.snapshot())) as GameState);
          }
          sim.step();
          if (!isBusinessLocked(sim.state)) return sim.state.tick;
        }
        throw new Error('lockout never ended');
      };
      const uninterrupted = unlockTick(null);
      expect(unlockTick(2)).toBe(uninterrupted);
      expect(unlockTick(Math.floor(uninterrupted / 2))).toBe(uninterrupted);
    },
  );

  it('commits the heat tier before announcing it', () => {
    const sim = new Simulation();
    sim.dispatch({ type: 'add-heat', amount: 20 });
    const seen: string[] = [];
    sim.subscribe((event: SimEvent) => {
      if (event.type !== 'heat:tier-changed') return;
      seen.push(`${event.to}:${sim.state.heat.tierId}`);
      // A re-entrant command from a listener must leave state consistent.
      if (event.to === 'quiet') sim.dispatch({ type: 'add-heat', amount: 2 });
    });
    sim.advance(1_000);
    expect(seen[0]).toBe('quiet:quiet');
    expect(sim.state.heat.tierId).toBe(getHeatTier(sim.state.heat.value).id);
  });

  it.each([Number.NaN, -1, Number.POSITIVE_INFINITY, 1e308])(
    'rejects a sale with demand %s without consuming goods',
    (demand) => {
      const sim = new Simulation();
      sim.dispatch({ type: 'add-item', itemId: 'backyard-blue', quantity: 3, quality: 50 });
      const before = sim.snapshot();
      const events: SimEvent[] = [];
      sim.subscribe((e) => events.push(e));
      const result = sim.dispatch({
        type: 'sell-product',
        productId: 'backyard-blue',
        quantity: 2,
        demand,
      });
      expect(result).toEqual({ ok: false, error: 'invalid-amount' });
      expect(sim.snapshot()).toEqual(before);
      expect(events).toEqual([]);
    },
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY])('rejects item quality %s', (quality) => {
    const sim = new Simulation();
    const before = sim.snapshot();
    expect(
      sim.dispatch({ type: 'add-item', itemId: 'backyard-blue', quantity: 1, quality }),
    ).toEqual({ ok: false, error: 'invalid-quality' });
    expect(sim.snapshot()).toEqual(before);
  });

  it('rounds half-cent sale prices away from zero', () => {
    expect(unitSalePrice('backyard-blue', 57, 1.1)).toBe(2_943);
  });

  it('drops capped catch-up ticks with the same tolerance it runs them', () => {
    let ticks = 0;
    const loop = new FixedTickLoop(() => ticks++, { ticksPerSecond: 30, maxTicksPerAdvance: 5 });
    const result = loop.advance(1_000);
    expect(result.ticks).toBe(5);
    expect(result.droppedMs).toBeCloseTo(1_000 - 5 * (1_000 / 30));
    expect(result.alpha).toBeCloseTo(0);
    expect(loop.advance(0).ticks).toBe(0);
    expect(ticks).toBe(5);
  });

  it('keeps fractional tick rates on clock boundaries', () => {
    const sim = new Simulation({ ticksPerSecond: 7 });
    const start = sim.state.clock.gameSeconds;
    for (let i = 0; i < 60; i++) sim.advance(1_000);
    expect(sim.state.clock.gameSeconds).toBe(start + 3_600);
    expect(readClock(sim.state.clock.gameSeconds)).toMatchObject({ hour: 9, minute: 0 });
  });

  it('counts game time from a loaded state', () => {
    const sim = new Simulation({ ticksPerSecond: 7 });
    sim.advance(5_000);
    const saved = sim.snapshot();
    saved.clock.gameSeconds = 12 * 3_600;
    sim.load(saved);
    for (let i = 0; i < 60; i++) sim.advance(1_000);
    expect(sim.state.clock.gameSeconds).toBe(13 * 3_600);
  });

  it('removes from duplicate stacks of the same quality without going negative', () => {
    const sim = new Simulation();
    const saved = sim.snapshot();
    saved.inventory.stacks = [
      { itemId: 'backyard-blue', quality: 50, quantity: 2 },
      { itemId: 'backyard-blue', quality: 50, quantity: 3 },
    ];
    sim.load(saved);
    expect(sim.dispatch({ type: 'remove-item', itemId: 'backyard-blue', quantity: 4 }).ok).toBe(
      true,
    );
    expect(sim.state.inventory.stacks).toEqual([
      { itemId: 'backyard-blue', quality: 50, quantity: 1 },
    ]);
  });

  it('lets query helpers read the readonly state view', () => {
    const sim = new Simulation();
    // These lines are the test: they must typecheck against DeepReadonly<GameState>.
    expect(countItem(sim.state, 'backyard-blue')).toBe(0);
    expect(freeCapacity(sim.state)).toBeGreaterThan(0);
    expect(canAfford(sim.state, 1)).toBe(true);
    expect(isBusinessLocked(sim.state)).toBe(false);
  });
});
