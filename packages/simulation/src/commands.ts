import { getProduct, isProductId } from '@schedule-ii/game-data';
import { err, ok, type Cents, type Result } from '@schedule-ii/shared';
import type { Emit } from './events';
import type { GameState, TransactionReason } from './state';
import { earn, spend, unitSalePrice } from './systems/economy';
import { addHeat, isBusinessLocked, reduceHeat } from './systems/heat';
import { addItem, removeItem } from './systems/inventory';
import { gainXp } from './systems/progression';

/**
 * Player and system intents, as plain data. Keeping them serializable means the same commands
 * can later be sent to an authoritative multiplayer server and validated there.
 */
export type Command =
  | { type: 'earn'; amount: Cents; reason: TransactionReason; note?: string }
  | { type: 'spend'; amount: Cents; reason: TransactionReason; note?: string }
  | { type: 'add-item'; itemId: string; quantity: number; quality: number }
  | { type: 'remove-item'; itemId: string; quantity: number; minQuality?: number }
  | {
      type: 'sell-product';
      productId: string;
      quantity: number;
      minQuality?: number;
      /** Market multiplier (1 = normal). */
      demand?: number;
    }
  | { type: 'gain-xp'; amount: number }
  | { type: 'add-heat'; amount: number }
  | { type: 'reduce-heat'; amount: number };

export type CommandError =
  | 'invalid-amount'
  | 'insufficient-funds'
  | 'invalid-quantity'
  | 'inventory-full'
  | 'insufficient-items'
  | 'unknown-product'
  | 'business-locked';

export interface SaleReceipt {
  revenue: Cents;
  xp: number;
  heat: number;
}

export type CommandResult = Result<unknown, CommandError>;

export function applyCommand(state: GameState, command: Command, emit: Emit): CommandResult {
  switch (command.type) {
    case 'earn':
      return earn(state, command.amount, command.reason, emit, command.note);
    case 'spend':
      return spend(state, command.amount, command.reason, emit, command.note);
    case 'add-item':
      return addItem(state, command.itemId, command.quantity, command.quality, emit);
    case 'remove-item':
      return removeItem(state, command.itemId, command.quantity, emit, command.minQuality);
    case 'sell-product':
      return sellProduct(state, command, emit);
    case 'gain-xp':
      if (!(command.amount > 0)) return err('invalid-amount');
      return ok(gainXp(state, command.amount, emit));
    case 'add-heat':
      if (!(command.amount > 0)) return err('invalid-amount');
      addHeat(state, command.amount, emit);
      return ok(state.heat.value);
    case 'reduce-heat':
      if (!(command.amount > 0)) return err('invalid-amount');
      reduceHeat(state, command.amount, emit);
      return ok(state.heat.value);
  }
}

/**
 * Sells units from inventory: removes them (best quality first), pays per-unit prices by
 * quality, grants XP and raises heat. The full order system (step 13) builds on this.
 */
function sellProduct(
  state: GameState,
  command: Extract<Command, { type: 'sell-product' }>,
  emit: Emit,
): Result<SaleReceipt, CommandError> {
  if (!isProductId(command.productId)) return err('unknown-product');
  if (isBusinessLocked(state)) return err('business-locked');
  const removed = removeItem(
    state,
    command.productId,
    command.quantity,
    emit,
    command.minQuality ?? 0,
  );
  if (!removed.ok) return removed;

  const product = getProduct(command.productId);
  const revenue = removed.value.reduce(
    (sum, part) =>
      sum + unitSalePrice(command.productId, part.quality, command.demand ?? 1) * part.quantity,
    0,
  );
  if (revenue > 0) earn(state, revenue, 'sale', emit, `${command.quantity}× ${product.name}`);
  const xp = product.xpPerUnit * command.quantity;
  gainXp(state, xp, emit);
  const heat = product.heatPerUnit * command.quantity;
  addHeat(state, heat, emit);
  return ok({ revenue, xp, heat });
}
