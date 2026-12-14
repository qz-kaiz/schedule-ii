import { BUSTED_PENALTY, HEAT_MAX, HEAT_MIN, getHeatTier } from '@schedule-ii/game-data';
import { clamp } from '@schedule-ii/shared';
import type { Emit } from '../events';
import type { GameState } from '../state';
import { deduct } from './economy';
import { loseFraction } from './inventory';

function syncTier(state: GameState, emit: Emit): void {
  const next = getHeatTier(state.heat.value).id;
  if (next !== state.heat.tierId) {
    emit({ type: 'heat:tier-changed', from: state.heat.tierId, to: next });
    state.heat.tierId = next;
  }
}

function setHeat(state: GameState, value: number, emit: Emit): void {
  const next = clamp(value, HEAT_MIN, HEAT_MAX);
  if (next === state.heat.value) return;
  state.heat.value = next;
  emit({ type: 'heat:changed', value: next });
  syncTier(state, emit);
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
  const rate = getHeatTier(state.heat.value).decayPerGameMinute;
  state.heat.value = Math.max(HEAT_MIN, state.heat.value - (rate * gameSeconds) / 60);
  syncTier(state, emit);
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

export function isBusinessLocked(state: GameState): boolean {
  const until = state.heat.businessLockedUntil;
  return until !== null && state.clock.gameSeconds < until;
}

/** Lifts an expired business lockout. */
export function updateLockout(state: GameState, emit: Emit): void {
  const until = state.heat.businessLockedUntil;
  if (until !== null && state.clock.gameSeconds >= until) {
    state.heat.businessLockedUntil = null;
    emit({ type: 'business:resumed' });
  }
}
