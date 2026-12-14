import { BUSTED_PENALTY, SIMULATION_CONFIG } from '@schedule-ii/game-data';
import { describe, expect, it } from 'vitest';
import type { SimEvent } from './events';
import { Simulation } from './simulation';
import { createInitialState, STATE_VERSION, type GameState } from './state';
import { readClock } from './systems/clock';
import { eventsOfType } from './test-utils';

function record(sim: Simulation): SimEvent[] {
  const events: SimEvent[] = [];
  sim.subscribe((e) => events.push(e));
  return events;
}

describe('Simulation', () => {
  it('runs at the configured fixed tick rate', () => {
    const sim = new Simulation();
    expect(sim.ticksPerSecond).toBe(SIMULATION_CONFIG.ticksPerSecond);
    const result = sim.advance(1000);
    expect(result.ticks).toBe(SIMULATION_CONFIG.ticksPerSecond);
    expect(sim.state.tick).toBe(SIMULATION_CONFIG.ticksPerSecond);
  });

  it('advances one game minute per real second', () => {
    const sim = new Simulation();
    for (let i = 0; i < 60; i++) sim.advance(1000);
    expect(readClock(sim.state.clock.gameSeconds)).toMatchObject({ hour: 9, minute: 0 });
  });

  it('applies commands and publishes their events', () => {
    const sim = new Simulation({ startingCash: 100 });
    const events = record(sim);
    expect(sim.dispatch({ type: 'earn', amount: 500, reason: 'reward' }).ok).toBe(true);
    expect(sim.dispatch({ type: 'spend', amount: 200, reason: 'purchase' }).ok).toBe(true);
    expect(sim.dispatch({ type: 'gain-xp', amount: 120 }).ok).toBe(true);
    expect(sim.dispatch({ type: 'add-heat', amount: 10 }).ok).toBe(true);
    expect(sim.dispatch({ type: 'reduce-heat', amount: 4 }).ok).toBe(true);
    expect(
      sim.dispatch({ type: 'add-item', itemId: 'mango-moon', quantity: 2, quality: 50 }).ok,
    ).toBe(true);
    expect(sim.dispatch({ type: 'remove-item', itemId: 'mango-moon', quantity: 1 }).ok).toBe(true);
    expect(sim.state.wallet.cash).toBe(10_300);
    expect(sim.state.progression.level).toBe(2);
    expect(sim.state.heat.value).toBe(6);
    expect(events.map((e) => e.type)).toEqual([
      'wallet:changed',
      'wallet:changed',
      'xp:gained',
      'level:up',
      'heat:changed',
      'heat:changed',
      'inventory:changed',
      'inventory:changed',
    ]);
  });

  it('rejects bad commands without side effects or events', () => {
    const sim = new Simulation({ startingCash: 1 });
    const events = record(sim);
    const before = sim.snapshot();
    expect(sim.dispatch({ type: 'spend', amount: 1_000, reason: 'purchase' })).toEqual({
      ok: false,
      error: 'insufficient-funds',
    });
    expect(sim.dispatch({ type: 'gain-xp', amount: 0 })).toEqual({
      ok: false,
      error: 'invalid-amount',
    });
    expect(sim.dispatch({ type: 'add-heat', amount: -1 }).ok).toBe(false);
    expect(sim.dispatch({ type: 'reduce-heat', amount: 0 }).ok).toBe(false);
    expect(sim.dispatch({ type: 'sell-product', productId: 'nope', quantity: 1 })).toEqual({
      ok: false,
      error: 'unknown-product',
    });
    expect(sim.dispatch({ type: 'sell-product', productId: 'backyard-blue', quantity: 1 })).toEqual(
      { ok: false, error: 'insufficient-items' },
    );
    expect(sim.snapshot()).toEqual(before);
    expect(events).toEqual([]);
  });

  it('sells products for money, XP and heat', () => {
    const sim = new Simulation({ startingCash: 0 });
    sim.dispatch({ type: 'add-item', itemId: 'backyard-blue', quantity: 4, quality: 100 });
    sim.dispatch({ type: 'add-item', itemId: 'backyard-blue', quantity: 2, quality: 0 });
    const result = sim.dispatch({ type: 'sell-product', productId: 'backyard-blue', quantity: 5 });
    // 4 units at 1.5x ($37.50) + 1 unit at 0.5x ($12.50)
    expect(result).toEqual({ ok: true, value: { revenue: 16_250, xp: 25, heat: 2.5 } });
    expect(sim.state.wallet.cash).toBe(16_250);
    expect(sim.state.wallet.ledger.at(-1)).toMatchObject({
      reason: 'sale',
      note: '5× Backyard Blue',
    });
    expect(sim.state.progression.totalXp).toBe(25);
    expect(sim.state.heat.value).toBe(2.5);
  });

  it('honours demand and minimum quality when selling', () => {
    const sim = new Simulation({ startingCash: 0 });
    sim.dispatch({ type: 'add-item', itemId: 'mango-moon', quantity: 2, quality: 50 });
    expect(
      sim.dispatch({ type: 'sell-product', productId: 'mango-moon', quantity: 1, minQuality: 80 }),
    ).toEqual({ ok: false, error: 'insufficient-items' });
    sim.dispatch({ type: 'sell-product', productId: 'mango-moon', quantity: 1, demand: 2 });
    expect(sim.state.wallet.cash).toBe(12_000);
    sim.dispatch({ type: 'sell-product', productId: 'mango-moon', quantity: 1, demand: 0 });
    expect(sim.state.wallet.cash).toBe(12_000);
  });

  it('blocks sales while busted, then resumes after the lockout', () => {
    const sim = new Simulation({ startingCash: 0 });
    const events = record(sim);
    sim.dispatch({ type: 'add-item', itemId: 'backyard-blue', quantity: 8, quality: 50 });
    sim.dispatch({ type: 'add-heat', amount: 100 });
    expect(sim.state.heat.timesBusted).toBe(1);
    expect(sim.dispatch({ type: 'sell-product', productId: 'backyard-blue', quantity: 1 })).toEqual(
      { ok: false, error: 'business-locked' },
    );
    // Lockout is in game minutes; one game minute passes per real second.
    for (let i = 0; i < BUSTED_PENALTY.lockoutGameMinutes; i++) sim.advance(1000);
    expect(eventsOfType(events, 'business:resumed')).toHaveLength(1);
    expect(sim.dispatch({ type: 'sell-product', productId: 'backyard-blue', quantity: 1 }).ok).toBe(
      true,
    );
  });

  it('cools heat over time during ticks', () => {
    const sim = new Simulation();
    sim.dispatch({ type: 'add-heat', amount: 10 });
    for (let i = 0; i < 4; i++) sim.advance(1000); // 4 game minutes at 0.25/min
    expect(sim.state.heat.value).toBeCloseTo(9);
  });

  it('emits clock events from ticks', () => {
    const sim = new Simulation();
    const events = record(sim);
    for (let i = 0; i < 16 * 60; i++) sim.advance(1000); // 08:00 -> 00:00
    expect(eventsOfType(events, 'clock:phase-changed').map((e) => e.to)).toEqual(['dusk', 'night']);
    expect(eventsOfType(events, 'clock:new-day')).toEqual([{ type: 'clock:new-day', day: 2 }]);
  });

  it('unsubscribes listeners', () => {
    const sim = new Simulation();
    const events: SimEvent[] = [];
    const off = sim.subscribe((e) => events.push(e));
    off();
    sim.dispatch({ type: 'earn', amount: 1, reason: 'other' });
    expect(events).toEqual([]);
  });

  it('is deterministic: same inputs give identical state', () => {
    const run = () => {
      const sim = new Simulation({ seed: 99 });
      for (let i = 0; i < 300; i++) {
        sim.advance(1000 / 60);
        if (i % 50 === 0) {
          sim.dispatch({
            type: 'add-item',
            itemId: 'backyard-blue',
            quantity: 2,
            quality: i % 100,
          });
          sim.dispatch({ type: 'sell-product', productId: 'backyard-blue', quantity: 1 });
        }
      }
      return sim.snapshot();
    };
    expect(run()).toEqual(run());
  });

  it('snapshots are deep copies that survive a JSON round trip', () => {
    const sim = new Simulation();
    sim.dispatch({ type: 'add-item', itemId: 'x', quantity: 1, quality: 50 });
    sim.dispatch({ type: 'earn', amount: 100, reason: 'reward', note: 'hi' });
    const snap = sim.snapshot();
    const restored = new Simulation({ state: JSON.parse(JSON.stringify(snap)) as GameState });
    expect(restored.snapshot()).toEqual(snap);
    snap.wallet.cash = -1;
    expect(sim.state.wallet.cash).not.toBe(-1);
  });

  it('loads a state and rejects unknown versions', () => {
    const sim = new Simulation();
    const other = createInitialState({ startingCash: 9 });
    sim.advance(50);
    sim.load(other);
    expect(sim.state.wallet.cash).toBe(900);
    expect(sim.advance(50).ticks).toBe(0); // accumulator was reset
    const bad = { ...other, version: (STATE_VERSION + 1) as typeof STATE_VERSION };
    expect(() => sim.load(bad)).toThrow(/Unsupported game state version/);
    expect(() => new Simulation({ state: bad })).toThrow();
  });
});
