import { Simulation } from '@schedule-ii/simulation';
import { describe, expect, it } from 'vitest';
import { formatFps, readHud } from './hud';

describe('readHud', () => {
  it('formats the starting state', () => {
    const sim = new Simulation();
    expect(readHud(sim.state)).toEqual({
      clock: '08:00',
      day: 1,
      cash: '$250',
      level: 1,
      levelProgress: 0,
      heat: 0,
      heatTier: 'quiet',
    });
  });

  it('formats fps', () => {
    expect(formatFps(59.6)).toBe('60');
    expect(formatFps(Number.POSITIVE_INFINITY)).toBe('–');
  });
});
