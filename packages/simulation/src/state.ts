import {
  CLOCK_CONFIG,
  ECONOMY_CONFIG,
  INVENTORY_CONFIG,
  getHeatTier,
  type HeatTierId,
} from '@schedule-ii/game-data';
import { dollarsToCents, type Cents } from '@schedule-ii/shared';

/**
 * Bump when the meaning or shape of saved state changes, and add a migration in simulation.ts.
 * 2: heat.value is true heat rounded down and heat.decayCarry the fraction above it
 *    (version 1 had no carry, or used it for decay still owed).
 */
export const STATE_VERSION = 2;

export type TransactionReason =
  'sale' | 'purchase' | 'salary' | 'reward' | 'penalty' | 'refund' | 'other';

export interface Transaction {
  readonly id: number;
  /** Game time of the transaction, in game seconds since day 1 00:00. */
  readonly gameSeconds: number;
  /** Signed amount in cents: positive for income, negative for spending. */
  readonly amount: Cents;
  readonly reason: TransactionReason;
  readonly note?: string;
}

export interface InventoryStack {
  readonly itemId: string;
  /** 0–100 quality rating. Stacks with the same item and quality merge. */
  readonly quality: number;
  quantity: number;
}

/**
 * The complete, JSON-serializable game state. Everything the game needs to recreate the world
 * lives here; rendered objects are rebuilt from it, never saved.
 */
export interface GameState {
  version: typeof STATE_VERSION;
  /** Fixed ticks simulated so far. */
  tick: number;
  /** Seed for the deterministic RNG, advanced as the simulation draws numbers. */
  rngSeed: number;
  clock: {
    /** Game seconds since day 1 00:00. */
    gameSeconds: number;
  };
  wallet: {
    cash: Cents;
    lifetimeEarned: Cents;
    lifetimeSpent: Cents;
    nextTransactionId: number;
    /** Most recent transactions, newest last, capped at ECONOMY_CONFIG.ledgerSize. */
    ledger: Transaction[];
  };
  inventory: {
    /** Maximum total units held across all stacks. */
    capacity: number;
    stacks: InventoryStack[];
  };
  progression: {
    level: number;
    /** XP earned towards the next level. */
    xpIntoLevel: number;
    totalXp: number;
  };
  heat: {
    /** 0–100 heat meter, always a whole number of millionths (fixed-point, see systems/heat). */
    value: number;
    /** Fraction of a millionth of decay carried to the next tick so rounding never adds up. */
    decayCarry: number;
    tierId: HeatTierId;
    timesBusted: number;
    /** While set, business actions are blocked until this game second. */
    businessLockedUntil: number | null;
  };
}

/** A version-1 snapshot, which loading migrates to the current version. */
export type GameStateV1 = Omit<GameState, 'version' | 'heat'> & {
  version: 1;
  heat: Omit<GameState['heat'], 'decayCarry'> & { decayCarry?: number };
};

/** Any snapshot the simulation can load. */
export type LoadableState = GameState | GameStateV1;

export interface InitialStateOptions {
  seed?: number;
  /** Starting cash in dollars. */
  startingCash?: number;
}

export function createInitialState(options: InitialStateOptions = {}): GameState {
  const { seed = 0x5c11, startingCash = ECONOMY_CONFIG.startingCash } = options;
  const startSeconds = ((CLOCK_CONFIG.startDay - 1) * 24 * 60 + CLOCK_CONFIG.startMinuteOfDay) * 60;
  return {
    version: STATE_VERSION,
    tick: 0,
    rngSeed: seed >>> 0,
    clock: { gameSeconds: startSeconds },
    wallet: {
      cash: dollarsToCents(startingCash),
      lifetimeEarned: 0,
      lifetimeSpent: 0,
      nextTransactionId: 1,
      ledger: [],
    },
    inventory: { capacity: INVENTORY_CONFIG.startingCapacity, stacks: [] },
    progression: { level: 1, xpIntoLevel: 0, totalXp: 0 },
    heat: {
      value: 0,
      decayCarry: 0,
      tierId: getHeatTier(0).id,
      timesBusted: 0,
      businessLockedUntil: null,
    },
  };
}

/** Deep-readonly view handed to renderers and UI so they can't mutate the simulation. */
export type DeepReadonly<T> = T extends (infer U)[]
  ? readonly DeepReadonly<U>[]
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;
