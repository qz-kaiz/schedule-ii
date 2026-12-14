import type { ProductDef } from './types';

/** Fictional, arcade-style products. Names and base values come from the design doc. */
export const PRODUCTS = [
  {
    id: 'backyard-blue',
    name: 'Backyard Blue',
    rarity: 'common',
    baseValue: 25,
    special: 'starter',
    specialDescription: 'Starter product',
    unlockLevel: 1,
    batchSeconds: 45,
    unitsPerBatch: 4,
    xpPerUnit: 5,
    heatPerUnit: 0.5,
    maxBaseQuality: 70,
  },
  {
    id: 'mango-moon',
    name: 'Mango Moon',
    rarity: 'uncommon',
    baseValue: 60,
    special: 'bonus-xp',
    specialDescription: 'Bonus XP',
    unlockLevel: 3,
    batchSeconds: 75,
    unitsPerBatch: 4,
    xpPerUnit: 14,
    heatPerUnit: 0.8,
    maxBaseQuality: 75,
  },
  {
    id: 'purple-planet',
    name: 'Purple Planet',
    rarity: 'rare',
    baseValue: 140,
    special: 'quality-potential',
    specialDescription: 'Higher quality potential',
    unlockLevel: 6,
    batchSeconds: 120,
    unitsPerBatch: 3,
    xpPerUnit: 20,
    heatPerUnit: 1.2,
    maxBaseQuality: 90,
  },
  {
    id: 'cosmic-kush',
    name: 'Cosmic Kush',
    rarity: 'epic',
    baseValue: 320,
    special: 'special-requests',
    specialDescription: 'Special customer requests',
    unlockLevel: 16,
    batchSeconds: 180,
    unitsPerBatch: 3,
    xpPerUnit: 38,
    heatPerUnit: 2,
    maxBaseQuality: 85,
  },
  {
    id: 'golden-galaxy',
    name: 'Golden Galaxy',
    rarity: 'legendary',
    baseValue: 750,
    special: 'prestige-bonus',
    specialDescription: 'Prestige bonuses',
    unlockLevel: 28,
    batchSeconds: 300,
    unitsPerBatch: 2,
    xpPerUnit: 75,
    heatPerUnit: 3.5,
    maxBaseQuality: 90,
  },
] as const satisfies readonly ProductDef[];

export type ProductId = (typeof PRODUCTS)[number]['id'];

/** The three products in the v0.1 vertical slice. */
export const VERTICAL_SLICE_PRODUCT_IDS = [
  'backyard-blue',
  'mango-moon',
  'purple-planet',
] as const satisfies readonly ProductId[];
