import { formatMoney } from '@schedule-ii/shared';
import {
  formatClock,
  levelProgress,
  readClock,
  type DeepReadonly,
  type GameState,
} from '@schedule-ii/simulation';

export interface HudSnapshot {
  clock: string;
  day: number;
  cash: string;
  level: number;
  levelProgress: number;
  heat: number;
  heatTier: string;
}

/** Turns simulation state into display strings. Pure, so it's unit-tested without a browser. */
export function readHud(state: DeepReadonly<GameState>): HudSnapshot {
  const clock = readClock(state.clock.gameSeconds);
  return {
    clock: formatClock(clock),
    day: clock.day,
    cash: formatMoney(state.wallet.cash),
    level: state.progression.level,
    levelProgress: levelProgress(state),
    // Floor like getHeatTier does, so 99.5 never reads as the 100 that busts the player.
    heat: Math.floor(state.heat.value),
    heatTier: state.heat.tierId,
  };
}

/** Rounds FPS for display and guards against Infinity on the first frame. */
export function formatFps(fps: number): string {
  return Number.isFinite(fps) ? String(Math.round(fps)) : '–';
}
