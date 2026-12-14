import { BUSTED_PENALTY, HEAT_MAX, HEAT_MIN, getHeatTier } from '@schedule-ii/game-data';
import type { Emit } from '../events';
import type { DeepReadonly, GameState } from '../state';
import { hasReached } from './clock';
import { deduct } from './economy';
import { loseFraction } from './inventory';

/**
 * Heat is fixed-point. True heat is `value + decayCarry / 1e6`, where `value` is always a whole
 * number of millionths and `decayCarry` is the fraction of a millionth above it, in [0, 1).
 *
 * - `value` is true heat rounded down, so `value` reaches 100 exactly when true heat does: busts
 *   need no tolerance, and the HUD and the tier lookup (which both floor) agree with true heat.
 * - Gains and losses are exact integer arithmetic, so float error can't build up over a session.
 * - Decay per tick is rarely a whole number of millionths (0.25/min at 6 Hz is 41,666.67), so the
 *   remainder lives in the carry: N ticks remove exactly rate × time at any tick rate.
 */
const HEAT_SCALE = 1_000_000;
const MAX_UNITS = HEAT_MAX * HEAT_SCALE;
const MIN_UNITS = HEAT_MIN * HEAT_SCALE;
/** Absorbs float noise in the carry, which is many orders of magnitude below one unit. */
const CARRY_EPSILON = 1e-6;

/** Heat value to integer millionths. Exact for any value this module stored. */
function toUnits(heat: number): number {
  return Math.round(heat * HEAT_SCALE);
}

/**
 * Normalizes heat given as whole `units` plus a small fractional part `frac` (any sign, in
 * millionths) into whole units and a carry in [0, 1), clamped to the meter's range. The two are
 * kept apart so the fraction never mixes with a large number and loses precision.
 */
function split(units: number, frac: number): { units: number; carry: number } {
  let whole = Math.floor(frac + CARRY_EPSILON);
  // The tolerance only absorbs float noise; it must never carry heat across the bust threshold.
  // A fraction just under the next unit at 99.999999 is true heat below 100.
  if (units < MAX_UNITS && units + whole >= MAX_UNITS) whole = Math.floor(frac);
  const total = units + whole;
  const carry = frac - whole;
  if (total < MIN_UNITS || (total === MIN_UNITS && carry <= CARRY_EPSILON)) {
    return { units: MIN_UNITS, carry: 0 };
  }
  if (total >= MAX_UNITS) return { units: MAX_UNITS, carry: 0 };
  return { units: total, carry: carry > CARRY_EPSILON ? Math.min(carry, 1 - CARRY_EPSILON) : 0 };
}

/**
 * Stores a new heat value, carry and tier, then announces them. All state is committed before any
 * event goes out, because listeners may read state or dispatch commands re-entrantly.
 */
function commitHeat(
  state: GameState,
  next: { units: number; carry: number },
  emit: Emit,
  announceValue: boolean,
): void {
  const value = next.units / HEAT_SCALE;
  const changed = value !== state.heat.value;
  const from = state.heat.tierId;
  const to = getHeatTier(value).id;
  state.heat.value = value;
  state.heat.decayCarry = next.carry;
  state.heat.tierId = to;
  if (announceValue && changed) emit({ type: 'heat:changed', value });
  if (to !== from) emit({ type: 'heat:tier-changed', from, to });
}

/** Raises heat. Reaching 100 busts the player immediately. */
export function addHeat(state: GameState, amount: number, emit: Emit): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  commitHeat(
    state,
    split(toUnits(state.heat.value) + toUnits(amount), state.heat.decayCarry),
    emit,
    true,
  );
  if (toUnits(state.heat.value) >= MAX_UNITS) bust(state, emit);
}

/** Lowers heat, e.g. from laying low or bribes. */
export function reduceHeat(state: GameState, amount: number, emit: Emit): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  commitHeat(
    state,
    split(toUnits(state.heat.value) - toUnits(amount), state.heat.decayCarry),
    emit,
    true,
  );
}

function validCarry(carry: unknown): number {
  return typeof carry === 'number' && carry >= 0 && carry < 1 ? carry : 0;
}

/**
 * Stores loaded heat given in exact (possibly fractional) millionths. Float noise just below a
 * whole unit snaps up to it, except across the bust threshold: loading may never bust the player
 * or leave them in the busted tier without the penalty, so 99.99999999999999 stays critical.
 */
function setLoadedHeat(heat: GameState['heat'], exact: number): void {
  const safe = Number.isFinite(exact) ? exact : 0;
  const nearest = Math.round(safe);
  const snapUp = Math.abs(safe - nearest) < CARRY_EPSILON && nearest < MAX_UNITS;
  const units = Math.min(snapUp ? nearest : Math.floor(safe), MAX_UNITS - 1);
  // Keep a fraction that was refused a snap below split's own tolerance, or split would snap it.
  const frac = snapUp ? 0 : Math.min(safe - units, 1 - 2 * CARRY_EPSILON);
  const next = split(units, frac);
  heat.value = next.units / HEAT_SCALE;
  heat.decayCarry = next.carry;
  heat.tierId = getHeatTier(heat.value).id;
}

/**
 * Converts version-1 heat. Released version 1 had no carry and may hold values between
 * millionths; those keep their exact heat. Development builds also wrote a version-1 `decayCarry`
 * with two opposite meanings (decay owed below the value, or heat above it) that the data can't
 * distinguish, so it is dropped. That costs under a millionth of heat, and because gains are whole
 * millionths it never changes when a bust happens for the "above" meaning.
 */
export function migrateHeatFromV1(heat: { value: number; decayCarry?: number }): GameState['heat'] {
  const migrated = heat as GameState['heat'];
  setLoadedHeat(migrated, heat.value * HEAT_SCALE);
  return migrated;
}

/** Repairs invalid heat fields in a current-version state, e.g. from a hand-edited save. */
export function normalizeHeatState(state: GameState): void {
  const { heat } = state;
  const units = toUnits(Number.isFinite(heat.value) ? heat.value : 0);
  const onGrid = Math.abs(heat.value * HEAT_SCALE - units) < CARRY_EPSILON;
  if (onGrid && units < MAX_UNITS) {
    const next = split(units, validCarry(heat.decayCarry));
    heat.value = next.units / HEAT_SCALE;
    heat.decayCarry = next.carry;
    heat.tierId = getHeatTier(heat.value).id;
  } else {
    setLoadedHeat(heat, heat.value * HEAT_SCALE);
  }
}

/**
 * Passive cool-down over `gameSeconds`. Decay is quiet (no heat:changed spam every tick) but
 * still announces tier changes.
 */
export function decayHeat(state: GameState, gameSeconds: number, emit: Emit): void {
  const cold = state.heat.value <= HEAT_MIN && state.heat.decayCarry === 0;
  if (cold || !(gameSeconds > 0)) return;
  const rate = getHeatTier(state.heat.value).decayPerGameMinute;
  const decay = (rate * HEAT_SCALE * gameSeconds) / 60;
  commitHeat(state, split(toUnits(state.heat.value), state.heat.decayCarry - decay), emit, false);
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
  commitHeat(state, { units: toUnits(BUSTED_PENALTY.heatAfterBust), carry: 0 }, emit, true);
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
