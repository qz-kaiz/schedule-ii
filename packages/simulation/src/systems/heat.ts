import { BUSTED_PENALTY, HEAT_MAX, HEAT_MIN, getHeatTier } from '@schedule-ii/game-data';
import { clamp, snap } from '@schedule-ii/shared';
import type { Emit } from '../events';
import type { DeepReadonly, GameState } from '../state';
import { deduct } from './economy';
import { hasReached } from './clock';
import { loseFraction } from './inventory';

/**
 * Heat keeps full precision (rounding every tick would compound into real error), but float
 * noise within `HEAT_TOLERANCE_DECIMALS` of a bound snaps onto it: 10 + decay + 91 must reach
 * exactly 100 and bust, not stop at 99.99999999999999.
 */
const HEAT_TOLERANCE_DECIMALS = 9;

function normalizeHeat(value: number): number {
  const rounded = snap(value, HEAT_TOLERANCE_DECIMALS);
  if (rounded >= HEAT_MAX) return HEAT_MAX;
  if (rounded <= HEAT_MIN) return HEAT_MIN;
  return value;
}

/** Tier lookup with the same tolerance, so 19.9999999999 counts as the tier starting at 20. */
function tierFor(value: number) {
  return getHeatTier(clamp(snap(value, HEAT_TOLERANCE_DECIMALS), HEAT_MIN, HEAT_MAX));
}

/**
 * Stores a new heat value and its tier, then announces them. All state is committed before any
 * event goes out, because listeners may read state or dispatch commands re-entrantly.
 */
function commitHeat(state: GameState, value: number, emit: Emit, announceValue: boolean): void {
  const from = state.heat.tierId;
  const to = tierFor(value).id;
  state.heat.value = value;
  state.heat.tierId = to;
  if (announceValue) emit({ type: 'heat:changed', value });
  if (to !== from) emit({ type: 'heat:tier-changed', from, to });
}

function setHeat(state: GameState, value: number, emit: Emit): void {
  const next = normalizeHeat(value);
  if (next === state.heat.value) return;
  commitHeat(state, next, emit, true);
}

/** Raises heat. Reaching 100 busts the player immediately. */
export function addHeat(state: GameState, amount: number, emit: Emit): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  setHeat(state, state.heat.value + amount, emit);
  if (state.heat.value >= HEAT_MAX) bust(state, emit);
}

/** Lowers heat, e.g. from laying low or bribes. */
export function reduceHeat(state: GameState, amount: number, emit: Emit): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  setHeat(state, state.heat.value - amount, emit);
}

/**
 * Passive cool-down over `gameSeconds`. Decay is quiet (no heat:changed spam every tick) but
 * still announces tier changes.
 */
export function decayHeat(state: GameState, gameSeconds: number, emit: Emit): void {
  if (state.heat.value <= HEAT_MIN) return;
  const rate = tierFor(state.heat.value).decayPerGameMinute;
  commitHeat(state, normalizeHeat(state.heat.value - (rate * gameSeconds) / 60), emit, false);
}

/**
 * Being caught hurts but never erases hours of work: lose a slice of cash and inventory, sit out
 * business activity for a while, and come back with the meter partly cooled.
 */
export function bust(state: GameState, emit: Emit): void {
  const cashLost = deduct(
    state,
    Math.floor(Math.max(0, state.wallet.cash) * BUSTED_PENALTY.cashLossFraction),
    'penalty',
    emit,
    'Busted',
  );
  const itemsLost = loseFraction(state, BUSTED_PENALTY.inventoryLossFraction, emit);
  const lockedUntil = state.clock.gameSeconds + BUSTED_PENALTY.lockoutGameMinutes * 60;
  state.heat.timesBusted += 1;
  state.heat.businessLockedUntil = lockedUntil;
  emit({ type: 'heat:busted', cashLost, itemsLost, lockedUntil });
  setHeat(state, BUSTED_PENALTY.heatAfterBust, emit);
}

export function isBusinessLocked(state: DeepReadonly<GameState>): boolean {
  const until = state.heat.businessLockedUntil;
  return until !== null && !hasReached(state.clock.gameSeconds, until);
}

/** Lifts an expired business lockout. */
export function updateLockout(state: GameState, emit: Emit): void {
  const until = state.heat.businessLockedUntil;
  if (until !== null && hasReached(state.clock.gameSeconds, until)) {
    state.heat.businessLockedUntil = null;
    emit({ type: 'business:resumed' });
  }
}
