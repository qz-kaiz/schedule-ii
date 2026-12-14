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

  it('floors heat so the display never shows a threshold not yet reached', () => {
    const sim = new Simulation();
    const state = sim.snapshot();
    state.heat.value = 99.5;
    sim.load(state);
    expect(readHud(sim.state).heat).toBe(99);
    state.heat.value = 19.98;
    sim.load(state);
    expect(readHud(sim.state).heat).toBe(19);
  });

  it('agrees with the simulation tier after decay', () => {
    const sim = new Simulation();
    sim.dispatch({ type: 'add-heat', amount: 40.3 });
    for (let tick = 0; tick < 20; tick++) sim.step();
    expect(readHud(sim.state)).toMatchObject({ heat: 40, heatTier: 'suspicious' });
  });

  it('formats fps', () => {
    expect(formatFps(59.6)).toBe('60');
    expect(formatFps(Number.POSITIVE_INFINITY)).toBe('–');
  });
});
