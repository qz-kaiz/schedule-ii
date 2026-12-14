import { BUSTED_PENALTY, HEAT_MAX, HEAT_MIN, getHeatTier } from '@schedule-ii/game-data';
import type { Emit } from '../events';
import type { DeepReadonly, GameState } from '../state';
import { hasReached } from './clock';
import { deduct } from './economy';
import { loseFraction } from './inventory';

/**
 * Heat is fixed-point: `state.heat.value` is always a whole number of millionths, so adding and
 * removing heat is exact integer arithmetic and float error can't build up over a long session.
 * 70 heat, a thousand rounds of decay and +1, then +30 must land on exactly 100 and bust; the
 * HUD and the tier lookup both read that same exact value.
 */
const HEAT_SCALE = 1_000_000;
const MAX_UNITS = HEAT_MAX * HEAT_SCALE;
const MIN_UNITS = HEAT_MIN * HEAT_SCALE;

/** Heat value to integer millionths. Exact for any value this module stored. */
function toUnits(heat: number): number {
  return Math.round(heat * HEAT_SCALE);
}

function clampUnits(units: number): number {
  return Math.min(MAX_UNITS, Math.max(MIN_UNITS, units));
}

/**
 * Stores a new heat value and its tier, then announces them. All state is committed before any
 * event goes out, because listeners may read state or dispatch commands re-entrantly.
 */
function commitHeat(state: GameState, units: number, emit: Emit, announceValue: boolean): void {
  const value = units / HEAT_SCALE;
  const from = state.heat.tierId;
  const to = getHeatTier(value).id;
  state.heat.value = value;
  state.heat.tierId = to;
  if (units === MIN_UNITS) state.heat.decayCarry = 0;
  if (announceValue) emit({ type: 'heat:changed', value });
  if (to !== from) emit({ type: 'heat:tier-changed', from, to });
}

function setHeatUnits(state: GameState, units: number, emit: Emit): void {
  const next = clampUnits(units);
  if (next === toUnits(state.heat.value)) return;
  commitHeat(state, next, emit, true);
}

/**
 * Raises heat. Reaching 100 busts the player immediately.
 *
 * The stored value runs up to one unit high while decay is owed (see `decayHeat`), so the bust
 * check subtracts the carry: heat that is truly just under 100 must not bust, and stops one unit
 * short of 100 rather than showing the busted tier.
 */
export function addHeat(state: GameState, amount: number, emit: Emit): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  const raw = toUnits(state.heat.value) + toUnits(amount);
  // The epsilon absorbs float noise in the carry, which is far below one unit.
  if (raw - state.heat.decayCarry >= MAX_UNITS - 1e-6) {
    setHeatUnits(state, MAX_UNITS, emit);
    bust(state, emit);
    return;
  }
  if (raw >= MAX_UNITS) state.heat.decayCarry = 0;
  setHeatUnits(state, Math.min(raw, MAX_UNITS - 1), emit);
}

/** Lowers heat, e.g. from laying low or bribes. */
export function reduceHeat(state: GameState, amount: number, emit: Emit): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  setHeatUnits(state, toUnits(state.heat.value) - toUnits(amount), emit);
}

/**
 * Repairs heat fields in a loaded state: snapshots from before fixed-point heat have no carry
 * (which would make decay NaN) and may hold values between millionths.
 */
export function normalizeHeatState(state: GameState): void {
  const { heat } = state;
  const carry: unknown = heat.decayCarry;
  heat.decayCarry = typeof carry === 'number' && carry >= 0 && carry < 1 ? carry : 0;
  heat.value = clampUnits(toUnits(Number.isFinite(heat.value) ? heat.value : 0)) / HEAT_SCALE;
  heat.tierId = getHeatTier(heat.value).id;
}

/**
 * Passive cool-down over `gameSeconds`. Decay is quiet (no heat:changed spam every tick) but
 * still announces tier changes.
 *
 * Each tick's decay is rarely a whole number of millionths (0.25/min at 6 Hz is 41,666.67), and
 * rounding it every tick would add up. Instead the fractional part carries over to the next tick,
 * so over N ticks heat falls by exactly the rate times the elapsed time.
 */
export function decayHeat(state: GameState, gameSeconds: number, emit: Emit): void {
  const units = toUnits(state.heat.value);
  if (units <= MIN_UNITS || !(gameSeconds > 0)) return;
  const rate = getHeatTier(state.heat.value).decayPerGameMinute;
  const exact = (rate * HEAT_SCALE * gameSeconds) / 60 + state.heat.decayCarry;
  // The tiny epsilon absorbs float error in `exact`, which is far below one unit.
  const whole = Math.floor(exact + 1e-6);
  state.heat.decayCarry = Math.max(0, exact - whole);
  if (whole > 0) commitHeat(state, clampUnits(units - whole), emit, false);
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
  state.heat.decayCarry = 0;
  setHeatUnits(state, toUnits(BUSTED_PENALTY.heatAfterBust), emit);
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
