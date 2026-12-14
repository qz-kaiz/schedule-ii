import { describe, expect, it } from 'vitest';
import { eventsOfType, setup } from '../test-utils';
import { advanceClock, formatClock, gameSecondsPerTick, phaseForHour, readClock } from './clock';

describe('clock', () => {
  it('starts on day 1 at 08:00', () => {
    const { state } = setup();
    const view = readClock(state.clock.gameSeconds);
    expect(view).toMatchObject({ day: 1, hour: 8, minute: 0, phase: 'day' });
    expect(formatClock(view)).toBe('08:00');
  });

  it('maps hours to day phases', () => {
    expect(phaseForHour(0)).toBe('night');
    expect(phaseForHour(5)).toBe('dawn');
    expect(phaseForHour(7)).toBe('day');
    expect(phaseForHour(18)).toBe('dusk');
    expect(phaseForHour(20)).toBe('night');
    expect(phaseForHour(23)).toBe('night');
  });

  it('runs one game minute per real second by default', () => {
    expect(gameSecondsPerTick(10)).toBe(6);
    expect(gameSecondsPerTick(1)).toBe(60);
  });

  it('emits phase and day changes', () => {
    const { state, events, emit } = setup();
    advanceClock(state, 10 * 3600, emit); // 08:00 -> 18:00
    expect(eventsOfType(events, 'clock:phase-changed')).toEqual([
      { type: 'clock:phase-changed', from: 'day', to: 'dusk' },
    ]);
    advanceClock(state, 7 * 3600, emit); // 18:00 -> 01:00 next day
    expect(eventsOfType(events, 'clock:new-day')).toEqual([{ type: 'clock:new-day', day: 2 }]);
    const view = readClock(state.clock.gameSeconds);
    expect(view).toMatchObject({ day: 2, hour: 1, phase: 'night' });
    expect(view.dayProgress).toBeCloseTo(1 / 24);
    expect(formatClock({ hour: 14, minute: 32 })).toBe('14:32');
  });
});
