import { BUSTED_PENALTY } from '@schedule-ii/game-data';
import { describe, expect, it } from 'vitest';
import { eventsOfType, setup } from '../test-utils';
import { advanceClock } from './clock';
import { addHeat, bust, decayHeat, isBusinessLocked, reduceHeat, updateLockout } from './heat';
import { addItem, countItem } from './inventory';

describe('heat', () => {
  it('starts quiet', () => {
    const { state } = setup();
    expect(state.heat).toEqual({
      value: 0,
      decayCarry: 0,
      tierId: 'quiet',
      timesBusted: 0,
      businessLockedUntil: null,
    });
  });

  it('rises, falls and announces tier changes', () => {
    const { state, events, emit } = setup();
    addHeat(state, 25, emit);
    expect(state.heat.value).toBe(25);
    expect(state.heat.tierId).toBe('attention');
    addHeat(state, 40, emit);
    expect(state.heat.tierId).toBe('wanted');
    reduceHeat(state, 500, emit);
    expect(state.heat.value).toBe(0);
    expect(eventsOfType(events, 'heat:tier-changed').map((e) => `${e.from}>${e.to}`)).toEqual([
      'quiet>attention',
      'attention>wanted',
      'wanted>quiet',
    ]);
    expect(eventsOfType(events, 'heat:changed').map((e) => e.value)).toEqual([25, 65, 0]);
  });

  it('ignores invalid amounts', () => {
    const { state, events, emit } = setup();
    addHeat(state, -5, emit);
    addHeat(state, Number.NaN, emit);
    reduceHeat(state, 0, emit);
    expect(state.heat.value).toBe(0);
    expect(events).toEqual([]);
  });

  it('decays passively at the tier rate', () => {
    const { state, emit, events } = setup();
    addHeat(state, 21, emit);
    events.length = 0;
    decayHeat(state, 60, emit); // attention tier decays 0.2 per game minute
    expect(state.heat.value).toBeCloseTo(20.8);
    expect(state.heat.tierId).toBe('attention');
    decayHeat(state, 60 * 10, emit);
    expect(state.heat.tierId).toBe('quiet');
    expect(eventsOfType(events, 'heat:changed')).toEqual([]);
    expect(eventsOfType(events, 'heat:tier-changed')).toHaveLength(1);
    decayHeat(state, 60 * 60 * 24, emit);
    expect(state.heat.value).toBe(0);
    decayHeat(state, 60, emit);
    expect(state.heat.value).toBe(0);
  });

  it('busts at 100 with a recoverable penalty', () => {
    const { state, events, emit } = setup({ startingCash: 1_000 });
    addItem(state, 'backyard-blue', 8, 50, emit);
    events.length = 0;
    addHeat(state, 150, emit);

    expect(state.wallet.cash).toBe(100_000 * (1 - BUSTED_PENALTY.cashLossFraction));
    expect(countItem(state, 'backyard-blue')).toBe(6);
    expect(state.heat.value).toBe(BUSTED_PENALTY.heatAfterBust);
    expect(state.heat.timesBusted).toBe(1);
    expect(isBusinessLocked(state)).toBe(true);
    const busted = eventsOfType(events, 'heat:busted');
    expect(busted).toEqual([
      {
        type: 'heat:busted',
        cashLost: 15_000,
        itemsLost: 2,
        lockedUntil: state.clock.gameSeconds + BUSTED_PENALTY.lockoutGameMinutes * 60,
      },
    ]);
    expect(eventsOfType(events, 'heat:tier-changed').map((e) => e.to)).toEqual([
      'busted',
      'attention',
    ]);
  });

  it('lifts the business lockout once it expires', () => {
    const { state, events, emit } = setup();
    bust(state, emit);
    updateLockout(state, emit);
    expect(isBusinessLocked(state)).toBe(true);
    advanceClock(state, BUSTED_PENALTY.lockoutGameMinutes * 60, emit);
    expect(isBusinessLocked(state)).toBe(false);
    updateLockout(state, emit);
    expect(state.heat.businessLockedUntil).toBeNull();
    expect(eventsOfType(events, 'business:resumed')).toHaveLength(1);
  });

  it('busting with no cash or items costs nothing extra', () => {
    const { state, emit } = setup({ startingCash: 0 });
    bust(state, emit);
    expect(state.wallet.cash).toBe(0);
    expect(state.wallet.ledger).toEqual([]);
  });
});
