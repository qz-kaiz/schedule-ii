import type { BustedPenaltyDef, HeatTierDef } from './types';

export const HEAT_MIN = 0;
export const HEAT_MAX = 100;

/** Heat tiers from the design doc. Ranges are inclusive and cover 0–100 with no gaps. */
export const HEAT_TIERS = [
  {
    id: 'quiet',
    name: 'Quiet',
    min: 0,
    max: 19,
    effect: 'Normal gameplay',
    decayPerGameMinute: 0.25,
  },
  {
    id: 'attention',
    name: 'Attention',
    min: 20,
    max: 39,
    effect: 'Warning events',
    decayPerGameMinute: 0.2,
  },
  {
    id: 'suspicious',
    name: 'Suspicious',
    min: 40,
    max: 59,
    effect: 'Increased random challenges',
    decayPerGameMinute: 0.15,
  },
  {
    id: 'wanted',
    name: 'Wanted',
    min: 60,
    max: 79,
    effect: 'Arcade pursuit events',
    decayPerGameMinute: 0.1,
  },
  {
    id: 'critical',
    name: 'Critical',
    min: 80,
    max: 99,
    effect: 'Significant business interruptions',
    decayPerGameMinute: 0.05,
  },
  {
    id: 'busted',
    name: 'Busted',
    min: 100,
    max: 100,
    effect: 'Financial penalty and temporary setback',
    decayPerGameMinute: 0,
  },
] as const satisfies readonly HeatTierDef[];

/** Getting caught should hurt, but never erase hours of work. */
export const BUSTED_PENALTY = {
  cashLossFraction: 0.15,
  inventoryLossFraction: 0.25,
  heatAfterBust: 30,
  lockoutGameMinutes: 60,
} as const satisfies BustedPenaltyDef;
