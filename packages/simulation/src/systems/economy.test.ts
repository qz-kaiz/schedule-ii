import { ECONOMY_CONFIG } from '@schedule-ii/game-data';
import { describe, expect, it } from 'vitest';
import { eventsOfType, setup } from '../test-utils';
import { canAfford, deduct, earn, qualityMultiplier, spend, unitSalePrice } from './economy';

describe('wallet', () => {
  it('starts with the configured cash', () => {
    const { state } = setup();
    expect(state.wallet.cash).toBe(ECONOMY_CONFIG.startingCash * 100);
    expect(setup({ startingCash: 0 }).state.wallet.cash).toBe(0);
  });

  it('earns and spends, recording transactions', () => {
    const { state, events, emit } = setup({ startingCash: 100 });
    expect(earn(state, 5_000, 'reward', emit, 'Tutorial')).toEqual({ ok: true, value: 15_000 });
    expect(spend(state, 2_000, 'purchase', emit)).toEqual({ ok: true, value: 13_000 });
    expect(state.wallet.lifetimeEarned).toBe(5_000);
    expect(state.wallet.lifetimeSpent).toBe(2_000);
    expect(state.wallet.ledger.map((t) => [t.id, t.amount, t.reason])).toEqual([
      [1, 5_000, 'reward'],
      [2, -2_000, 'purchase'],
    ]);
    expect(state.wallet.ledger[0]?.note).toBe('Tutorial');
    expect(state.wallet.ledger[1]).not.toHaveProperty('note');
    expect(eventsOfType(events, 'wallet:changed').map((e) => e.delta)).toEqual([5_000, -2_000]);
  });

  it('rejects overspending and invalid amounts without changing anything', () => {
    const { state, events, emit } = setup({ startingCash: 10 });
    expect(canAfford(state, 1_000)).toBe(true);
    expect(canAfford(state, 1_001)).toBe(false);
    expect(spend(state, 1_001, 'purchase', emit)).toEqual({
      ok: false,
      error: 'insufficient-funds',
    });
    for (const bad of [0, -5, 1.5, Number.NaN]) {
      expect(earn(state, bad, 'other', emit)).toEqual({ ok: false, error: 'invalid-amount' });
      expect(spend(state, bad, 'other', emit)).toEqual({ ok: false, error: 'invalid-amount' });
    }
    expect(state.wallet.cash).toBe(1_000);
    expect(events).toEqual([]);
  });

  it('caps the ledger size', () => {
    const { state, emit } = setup();
    for (let i = 0; i < ECONOMY_CONFIG.ledgerSize + 5; i++) earn(state, 1, 'other', emit);
    expect(state.wallet.ledger).toHaveLength(ECONOMY_CONFIG.ledgerSize);
    expect(state.wallet.ledger[0]?.id).toBe(6);
  });

  it('deducts penalties without going negative', () => {
    const { state, emit } = setup({ startingCash: 10 });
    expect(deduct(state, 400, 'penalty', emit)).toBe(400);
    expect(deduct(state, 5_000, 'penalty', emit)).toBe(600);
    expect(state.wallet.cash).toBe(0);
    expect(deduct(state, 100, 'penalty', emit)).toBe(0);
    expect(state.wallet.ledger).toHaveLength(2);
    expect(() => deduct(state, -1, 'penalty', emit)).toThrow();
  });
});

describe('pricing', () => {
  it('scales with quality from 0.5× to 1.5×', () => {
    expect(qualityMultiplier(0)).toBe(0.5);
    expect(qualityMultiplier(50)).toBe(1);
    expect(qualityMultiplier(100)).toBe(1.5);
    expect(qualityMultiplier(150)).toBe(1.5);
    expect(qualityMultiplier(-10)).toBe(0.5);
  });

  it('prices units in cents from base value, quality and demand', () => {
    expect(unitSalePrice('backyard-blue', 50)).toBe(2_500);
    expect(unitSalePrice('backyard-blue', 100)).toBe(3_750);
    expect(unitSalePrice('golden-galaxy', 50, 1.2)).toBe(90_000);
    expect(unitSalePrice('mango-moon', 50, -1)).toBe(0);
    expect(() => unitSalePrice('nope', 50)).toThrow();
  });
});
