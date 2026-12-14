import type { DistrictId, HeatTierId } from '@schedule-ii/game-data';
import type { Cents } from '@schedule-ii/shared';
import type { DayPhase } from './systems/clock';
import type { TransactionReason } from './state';

/** Everything the simulation announces. Renderers, UI and audio react to these. */
export type SimEvent =
  | { type: 'clock:new-day'; day: number }
  | { type: 'clock:phase-changed'; from: DayPhase; to: DayPhase }
  | { type: 'wallet:changed'; delta: Cents; cash: Cents; reason: TransactionReason }
  | { type: 'inventory:changed'; itemId: string; delta: number; total: number }
  | { type: 'xp:gained'; amount: number; totalXp: number }
  | { type: 'level:up'; level: number }
  | { type: 'district:unlocked'; districtId: DistrictId }
  | { type: 'heat:changed'; value: number }
  | { type: 'heat:tier-changed'; from: HeatTierId; to: HeatTierId }
  | { type: 'heat:busted'; cashLost: Cents; itemsLost: number; lockedUntil: number }
  | { type: 'business:resumed' };

export type SimEventType = SimEvent['type'];
export type SimEventListener = (event: SimEvent) => void;

/** Collects events emitted during a command or tick. */
export type Emit = (event: SimEvent) => void;
