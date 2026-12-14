/**
 * Shapes for every data table. Money values are authored in whole in-game dollars; the
 * simulation converts them to integer cents. All values are invented for game balance.
 */

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type ProductSpecial =
  'starter' | 'bonus-xp' | 'quality-potential' | 'special-requests' | 'prestige-bonus';

export interface ProductDef {
  readonly id: string;
  readonly name: string;
  readonly rarity: Rarity;
  /** Base sale value per unit at 100% quality, in dollars. */
  readonly baseValue: number;
  readonly special: ProductSpecial;
  readonly specialDescription: string;
  /** Player level required to produce it. */
  readonly unlockLevel: number;
  /** Real-time seconds for one batch on a level-1 station. */
  readonly batchSeconds: number;
  /** Units produced per batch. */
  readonly unitsPerBatch: number;
  /** XP granted per unit sold. */
  readonly xpPerUnit: number;
  /** Heat added per unit sold. */
  readonly heatPerUnit: number;
  /** Best quality (0–100) a batch can reach without station bonuses. */
  readonly maxBaseQuality: number;
}

export type MinigameKind = 'timing' | 'matching' | 'meter' | 'memory' | 'repair' | 'quality';

export interface StationDef {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Purchase price in dollars. */
  readonly cost: number;
  readonly unlockLevel: number;
  /** Footprint in build-mode grid cells (0.5 m). */
  readonly footprint: { readonly width: number; readonly depth: number };
  readonly maxDurability: number;
  /** Durability lost per completed batch. */
  readonly wearPerBatch: number;
  /** Multiplier on batch speed at upgrade level 1. */
  readonly speedMultiplier: number;
  /** Flat quality points added to each batch. */
  readonly qualityBonus: number;
  readonly maxUpgradeLevel: number;
  /** Dollars per upgrade level: cost of level N+1 = upgradeBaseCost * N. */
  readonly upgradeBaseCost: number;
  /** Batches it can queue. */
  readonly queueSize: number;
  readonly minigame: MinigameKind;
}

export interface PropertyDef {
  readonly id: string;
  readonly name: string;
  readonly cost: number;
  readonly floorSpaceM2: number;
  readonly employeeCapacity: number;
  readonly stationSlots: number;
  /** Inventory units the property's storage holds. */
  readonly storageCapacity: number;
  readonly districtId: DistrictId;
  readonly unlockLevel: number;
}

export type EmployeeRoleId =
  | 'assistant'
  | 'production-worker'
  | 'inventory-clerk'
  | 'courier'
  | 'technician'
  | 'manager'
  | 'accountant'
  | 'designer';

export interface EmployeeRoleDef {
  readonly id: EmployeeRoleId;
  readonly name: string;
  readonly function: string;
  readonly unlockLevel: number;
  /** Daily salary range in dollars per game day at employee level 1. */
  readonly baseSalary: { readonly min: number; readonly max: number };
  /** Salary growth per employee level, as a fraction (0.05 = +5% per level). */
  readonly salaryGrowthPerLevel: number;
  /** Is this role available in the v0.1 vertical slice? */
  readonly inVerticalSlice: boolean;
}

export type HeatTierId = 'quiet' | 'attention' | 'suspicious' | 'wanted' | 'critical' | 'busted';

export interface HeatTierDef {
  readonly id: HeatTierId;
  readonly name: string;
  /** Inclusive lower bound on the 0–100 heat meter. */
  readonly min: number;
  /** Inclusive upper bound. */
  readonly max: number;
  readonly effect: string;
  /** Heat lost per game minute while in this tier (passive cool-down). */
  readonly decayPerGameMinute: number;
}

export interface BustedPenaltyDef {
  /** Fraction of cash lost when busted. */
  readonly cashLossFraction: number;
  /** Fraction of each inventory stack lost when busted. */
  readonly inventoryLossFraction: number;
  /** Heat the meter resets to after being busted. */
  readonly heatAfterBust: number;
  /** Game minutes during which business activities are disabled. */
  readonly lockoutGameMinutes: number;
}

export type DistrictId =
  'south-district' | 'westside' | 'downtown' | 'industrial-park' | 'port' | 'north-heights';

export interface Rect {
  /** West edge, meters. */
  readonly x: number;
  /** South edge, meters. */
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

export interface DistrictDef {
  readonly id: DistrictId;
  readonly name: string;
  readonly unlockLevel: number;
  readonly purpose: string;
  readonly highlights: readonly string[];
  /** Footprint on the 800 × 800 m city map; x grows east, z grows north. */
  readonly bounds: Rect;
  /** Signature colors for architecture, signage and UI accents. */
  readonly theme: { readonly primary: string; readonly accent: string };
}

export interface VehicleDef {
  readonly id: string;
  readonly name: string;
  readonly cost: number;
}

export interface PaletteColor {
  readonly name: string;
  readonly hex: `#${string}`;
  readonly usage: string;
}
