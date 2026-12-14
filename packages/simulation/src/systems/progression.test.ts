import { DISTRICTS, PROGRESSION_CONFIG } from '@schedule-ii/game-data';
import { describe, expect, it } from 'vitest';
import { eventsOfType, setup } from '../test-utils';
import { gainXp, levelProgress, totalXpForLevel, xpToNextLevel } from './progression';

describe('progression', () => {
  it('uses a rising XP curve', () => {
    expect(xpToNextLevel(1)).toBe(100);
    expect(xpToNextLevel(2)).toBe(283);
    for (let l = 2; l < PROGRESSION_CONFIG.maxLevel; l++) {
      expect(xpToNextLevel(l)).toBeGreaterThan(xpToNextLevel(l - 1));
    }
    expect(totalXpForLevel(1)).toBe(0);
    expect(totalXpForLevel(3)).toBe(383);
  });

  it('levels up, carrying leftover XP', () => {
    const { state, events, emit } = setup();
    expect(gainXp(state, 150, emit)).toBe(1);
    expect(state.progression).toEqual({ level: 2, xpIntoLevel: 50, totalXp: 150 });
    expect(levelProgress(state)).toBeCloseTo(50 / 283);
    expect(eventsOfType(events, 'level:up')).toEqual([{ type: 'level:up', level: 2 }]);
  });

  it('handles several levels at once and announces district unlocks', () => {
    const { state, events, emit } = setup();
    const levels = gainXp(state, totalXpForLevel(10), emit);
    expect(levels).toBe(9);
    expect(state.progression.level).toBe(10);
    expect(state.progression.xpIntoLevel).toBe(0);
    expect(eventsOfType(events, 'district:unlocked').map((e) => e.districtId)).toEqual(
      DISTRICTS.filter((d) => d.unlockLevel > 1 && d.unlockLevel <= 10).map((d) => d.id),
    );
  });

  it('ignores non-positive or fractional-only XP and floors fractions', () => {
    const { state, events, emit } = setup();
    expect(gainXp(state, 0, emit)).toBe(0);
    expect(gainXp(state, -10, emit)).toBe(0);
    expect(gainXp(state, Number.NaN, emit)).toBe(0);
    expect(gainXp(state, 0.5, emit)).toBe(0);
    expect(events).toEqual([]);
    gainXp(state, 10.9, emit);
    expect(state.progression.totalXp).toBe(10);
  });

  it('stops at the level cap but keeps counting total XP', () => {
    const { state, emit } = setup();
    gainXp(state, totalXpForLevel(PROGRESSION_CONFIG.maxLevel) + 5_000, emit);
    expect(state.progression.level).toBe(PROGRESSION_CONFIG.maxLevel);
    expect(state.progression.xpIntoLevel).toBe(0);
    expect(levelProgress(state)).toBe(1);
    const before = state.progression.totalXp;
    expect(gainXp(state, 100, emit)).toBe(0);
    expect(state.progression.totalXp).toBe(before + 100);
  });
});
