import { CLOCK_CONFIG } from '@schedule-ii/game-data';
import type { Emit } from '../events';
import type { GameState } from '../state';

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface ClockView {
  /** 1-based day number. */
  day: number;
  hour: number;
  minute: number;
  phase: DayPhase;
  /** 0–1 progress through the 24-hour day, for lighting. */
  dayProgress: number;
}

const SECONDS_PER_DAY = 24 * 60 * 60;

export function phaseForHour(hour: number): DayPhase {
  const { dawn, day, dusk, night } = CLOCK_CONFIG.phases;
  if (hour >= night || hour < dawn) return 'night';
  if (hour < day) return 'dawn';
  if (hour < dusk) return 'day';
  return 'dusk';
}

export function readClock(gameSeconds: number): ClockView {
  const day = Math.floor(gameSeconds / SECONDS_PER_DAY) + 1;
  const secondOfDay = gameSeconds - (day - 1) * SECONDS_PER_DAY;
  const hour = Math.floor(secondOfDay / 3600);
  const minute = Math.floor((secondOfDay % 3600) / 60);
  return {
    day,
    hour,
    minute,
    phase: phaseForHour(hour),
    dayProgress: secondOfDay / SECONDS_PER_DAY,
  };
}

/** "14:32" */
export function formatClock(view: Pick<ClockView, 'hour' | 'minute'>): string {
  return `${String(view.hour).padStart(2, '0')}:${String(view.minute).padStart(2, '0')}`;
}

/** Game seconds that pass per fixed tick at the given tick rate. */
export function gameSecondsPerTick(ticksPerSecond: number): number {
  return (CLOCK_CONFIG.gameMinutesPerRealSecond * 60) / ticksPerSecond;
}

/** Advances game time, emitting day and phase changes. */
export function advanceClock(state: GameState, gameSeconds: number, emit: Emit): void {
  const before = readClock(state.clock.gameSeconds);
  state.clock.gameSeconds += gameSeconds;
  const after = readClock(state.clock.gameSeconds);
  if (after.day !== before.day) emit({ type: 'clock:new-day', day: after.day });
  if (after.phase !== before.phase) {
    emit({ type: 'clock:phase-changed', from: before.phase, to: after.phase });
  }
}
