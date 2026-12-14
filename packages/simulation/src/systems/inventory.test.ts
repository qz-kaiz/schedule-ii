import { describe, expect, it } from 'vitest';
import { eventsOfType, setup } from '../test-utils';
import {
  addItem,
  countItem,
  freeCapacity,
  loseFraction,
  removeItem,
  setCapacity,
  usedCapacity,
} from './inventory';

describe('inventory', () => {
  it('adds items and merges stacks of the same quality', () => {
    const { state, events, emit } = setup();
    expect(addItem(state, 'backyard-blue', 3, 60, emit)).toEqual({ ok: true, value: 3 });
    addItem(state, 'backyard-blue', 2, 60.4, emit);
    addItem(state, 'backyard-blue', 1, 80, emit);
    expect(state.inventory.stacks).toEqual([
      { itemId: 'backyard-blue', quality: 60, quantity: 5 },
      { itemId: 'backyard-blue', quality: 80, quantity: 1 },
    ]);
    expect(countItem(state, 'backyard-blue')).toBe(6);
    expect(countItem(state, 'backyard-blue', 70)).toBe(1);
    expect(eventsOfType(events, 'inventory:changed').at(-1)).toEqual({
      type: 'inventory:changed',
      itemId: 'backyard-blue',
      delta: 1,
      total: 6,
    });
  });

  it('clamps quality to 0–100', () => {
    const { state, emit } = setup();
    addItem(state, 'x', 1, 140, emit);
    addItem(state, 'y', 1, -3, emit);
    expect(state.inventory.stacks.map((s) => s.quality)).toEqual([100, 0]);
  });

  it('enforces capacity', () => {
    const { state, emit } = setup();
    setCapacity(state, 5);
    expect(addItem(state, 'x', 4, 50, emit).ok).toBe(true);
    expect(freeCapacity(state)).toBe(1);
    expect(addItem(state, 'x', 2, 50, emit)).toEqual({ ok: false, error: 'inventory-full' });
    expect(usedCapacity(state)).toBe(4);
    expect(() => setCapacity(state, -1)).toThrow();
  });

  it('rejects invalid quantities', () => {
    const { state, emit } = setup();
    for (const q of [0, -1, 1.5]) {
      expect(addItem(state, 'x', q, 50, emit)).toEqual({ ok: false, error: 'invalid-quantity' });
      expect(removeItem(state, 'x', q, emit)).toEqual({ ok: false, error: 'invalid-quantity' });
    }
  });

  it('removes the best quality first and respects minimum quality', () => {
    const { state, emit } = setup();
    addItem(state, 'x', 3, 40, emit);
    addItem(state, 'x', 2, 90, emit);
    addItem(state, 'x', 2, 70, emit);
    expect(removeItem(state, 'x', 3, emit)).toEqual({
      ok: true,
      value: [
        { quality: 90, quantity: 2 },
        { quality: 70, quantity: 1 },
      ],
    });
    expect(removeItem(state, 'x', 2, emit, 60)).toEqual({ ok: false, error: 'insufficient-items' });
    expect(countItem(state, 'x')).toBe(4);
    removeItem(state, 'x', 1, emit, 60);
    expect(state.inventory.stacks).toEqual([{ itemId: 'x', quality: 40, quantity: 3 }]);
  });

  it('loses a rounded fraction of each stack', () => {
    const { state, events, emit } = setup();
    addItem(state, 'a', 8, 50, emit);
    addItem(state, 'b', 1, 50, emit);
    addItem(state, 'b', 2, 70, emit);
    events.length = 0;
    expect(loseFraction(state, 0.25, emit)).toBe(3); // 2 of a, 0 of b@50, 1 of b@70 (0.5 rounds up)
    expect(countItem(state, 'a')).toBe(6);
    expect(countItem(state, 'b')).toBe(2);
    expect(eventsOfType(events, 'inventory:changed').map((e) => [e.itemId, e.delta])).toEqual([
      ['a', -2],
      ['b', -1],
    ]);
    expect(loseFraction(state, 1, emit)).toBe(8);
    expect(state.inventory.stacks).toEqual([]);
  });
});
