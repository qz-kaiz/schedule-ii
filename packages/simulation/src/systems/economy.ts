import { ECONOMY_CONFIG, getProduct } from '@schedule-ii/game-data';
import {
  assertNonNegativeInteger,
  clamp,
  dollarsToCents,
  err,
  lerp,
  ok,
  type Cents,
  type Result,
} from '@schedule-ii/shared';
import type { Emit } from '../events';
import type { DeepReadonly, GameState, TransactionReason } from '../state';

export type WalletError = 'invalid-amount' | 'insufficient-funds';

function isValidAmount(amount: number): boolean {
  return Number.isInteger(amount) && amount > 0;
}

function record(
  state: GameState,
  amount: Cents,
  reason: TransactionReason,
  note: string | undefined,
  emit: Emit,
): void {
  const { wallet } = state;
  wallet.cash += amount;
  if (amount > 0) wallet.lifetimeEarned += amount;
  else wallet.lifetimeSpent += -amount;
  wallet.ledger.push({
    id: wallet.nextTransactionId++,
    gameSeconds: state.clock.gameSeconds,
    amount,
    reason,
    ...(note === undefined ? {} : { note }),
  });
  const overflow = wallet.ledger.length - ECONOMY_CONFIG.ledgerSize;
  if (overflow > 0) wallet.ledger.splice(0, overflow);
  emit({ type: 'wallet:changed', delta: amount, cash: wallet.cash, reason });
}

export function canAfford(state: DeepReadonly<GameState>, amount: Cents): boolean {
  return state.wallet.cash >= amount;
}

/** Adds `amount` cents to the wallet. */
export function earn(
  state: GameState,
  amount: Cents,
  reason: TransactionReason,
  emit: Emit,
  note?: string,
): Result<Cents, WalletError> {
  if (!isValidAmount(amount)) return err('invalid-amount');
  record(state, amount, reason, note, emit);
  return ok(state.wallet.cash);
}

/** Removes `amount` cents from the wallet; rejected if the player can't afford it. */
export function spend(
  state: GameState,
  amount: Cents,
  reason: TransactionReason,
  emit: Emit,
  note?: string,
): Result<Cents, WalletError> {
  if (!isValidAmount(amount)) return err('invalid-amount');
  if (!canAfford(state, amount)) return err('insufficient-funds');
  record(state, -amount, reason, note, emit);
  return ok(state.wallet.cash);
}

/**
 * Takes up to `amount` cents without failing, for penalties. Never drives cash negative.
 * Returns the cents actually taken.
 */
export function deduct(
  state: GameState,
  amount: Cents,
  reason: TransactionReason,
  emit: Emit,
  note?: string,
): Cents {
  assertNonNegativeInteger(amount, 'deduct amount');
  const taken = Math.min(amount, Math.max(0, state.wallet.cash));
  if (taken > 0) record(state, -taken, reason, note, emit);
  return taken;
}

/** Price multiplier for a 0–100 quality rating. */
export function qualityMultiplier(quality: number): number {
  const { atZero, atMax } = ECONOMY_CONFIG.qualityPriceMultiplier;
  return lerp(atZero, atMax, clamp(quality, 0, 100) / 100);
}

/**
 * Sale price per unit in cents. `demand` is a market multiplier (1 = normal) that the dynamic
 * economy will drive later.
 */
export function unitSalePrice(productId: string, quality: number, demand = 1): Cents {
  const product = getProduct(productId);
  return dollarsToCents(product.baseValue * qualityMultiplier(quality) * Math.max(0, demand));
}
