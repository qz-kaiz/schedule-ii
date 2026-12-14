import { assertNonNegativeInteger, clamp, err, ok, type Result } from '@schedule-ii/shared';
import type { Emit } from '../events';
import type { GameState, InventoryStack } from '../state';

export type InventoryError = 'invalid-quantity' | 'inventory-full' | 'insufficient-items';

export function usedCapacity(state: GameState): number {
  return state.inventory.stacks.reduce((sum, s) => sum + s.quantity, 0);
}

export function freeCapacity(state: GameState): number {
  return state.inventory.capacity - usedCapacity(state);
}

/** Total units of `itemId` at or above `minQuality`. */
export function countItem(state: GameState, itemId: string, minQuality = 0): number {
  return state.inventory.stacks
    .filter((s) => s.itemId === itemId && s.quality >= minQuality)
    .reduce((sum, s) => sum + s.quantity, 0);
}

function normalizeQuality(quality: number): number {
  return Math.round(clamp(quality, 0, 100));
}

export function addItem(
  state: GameState,
  itemId: string,
  quantity: number,
  quality: number,
  emit: Emit,
): Result<number, InventoryError> {
  if (!Number.isInteger(quantity) || quantity <= 0) return err('invalid-quantity');
  if (quantity > freeCapacity(state)) return err('inventory-full');
  const q = normalizeQuality(quality);
  const existing = state.inventory.stacks.find((s) => s.itemId === itemId && s.quality === q);
  if (existing) existing.quantity += quantity;
  else state.inventory.stacks.push({ itemId, quality: q, quantity });
  const total = countItem(state, itemId);
  emit({ type: 'inventory:changed', itemId, delta: quantity, total });
  return ok(total);
}

/** A slice of a stack that was removed. */
export interface RemovedUnits {
  quality: number;
  quantity: number;
}

/**
 * Removes `quantity` units at or above `minQuality`, taking the highest quality first so orders
 * with quality requirements get the best goods. Returns what was removed, grouped by quality.
 */
export function removeItem(
  state: GameState,
  itemId: string,
  quantity: number,
  emit: Emit,
  minQuality = 0,
): Result<RemovedUnits[], InventoryError> {
  if (!Number.isInteger(quantity) || quantity <= 0) return err('invalid-quantity');
  if (countItem(state, itemId, minQuality) < quantity) return err('insufficient-items');

  const candidates = state.inventory.stacks
    .filter((s) => s.itemId === itemId && s.quality >= minQuality)
    .sort((a, b) => b.quality - a.quality);
  const removed: RemovedUnits[] = [];
  let remaining = quantity;
  for (const stack of candidates) {
    if (remaining === 0) break;
    const take = Math.min(stack.quantity, remaining);
    stack.quantity -= take;
    remaining -= take;
    removed.push({ quality: stack.quality, quantity: take });
  }
  pruneEmptyStacks(state);
  emit({ type: 'inventory:changed', itemId, delta: -quantity, total: countItem(state, itemId) });
  return ok(removed);
}

/** Removes a fraction of every stack (rounded), for penalties. Returns units removed. */
export function loseFraction(state: GameState, fraction: number, emit: Emit): number {
  const deltas = new Map<string, number>();
  for (const stack of state.inventory.stacks) {
    const lost = Math.min(stack.quantity, Math.round(stack.quantity * clamp(fraction, 0, 1)));
    if (lost === 0) continue;
    stack.quantity -= lost;
    deltas.set(stack.itemId, (deltas.get(stack.itemId) ?? 0) + lost);
  }
  pruneEmptyStacks(state);
  let total = 0;
  for (const [itemId, lost] of deltas) {
    total += lost;
    emit({ type: 'inventory:changed', itemId, delta: -lost, total: countItem(state, itemId) });
  }
  return total;
}

export function setCapacity(state: GameState, capacity: number): void {
  assertNonNegativeInteger(capacity, 'capacity');
  state.inventory.capacity = capacity;
}

function pruneEmptyStacks(state: GameState): void {
  state.inventory.stacks = state.inventory.stacks.filter((s: InventoryStack) => s.quantity > 0);
}
