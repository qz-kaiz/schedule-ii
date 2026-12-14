import { describe, expect, it } from 'vitest';
import {
  BUSTED_PENALTY,
  CHUNK_SIZE_METERS,
  CITY_SIZE_METERS,
  DISTRICTS,
  EMPLOYEE_ROLES,
  HEAT_MAX,
  HEAT_MIN,
  HEAT_TIERS,
  PALETTE,
  PRODUCTS,
  PROPERTIES,
  STATIONS,
  VEHICLES,
  VERTICAL_SLICE_PRODUCT_IDS,
  getDistrict,
  getEmployeeRole,
  getHeatTier,
  getProduct,
  getProperty,
  getStation,
  getUnlockedDistricts,
  isProductId,
} from './index';

const tables = { PRODUCTS, STATIONS, PROPERTIES, EMPLOYEE_ROLES, DISTRICTS, VEHICLES, HEAT_TIERS };

describe('every table', () => {
  it.each(Object.entries(tables))('%s has unique kebab-case ids', (_name, rows) => {
    const ids = rows.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe('products', () => {
  it('match the design doc', () => {
    expect(PRODUCTS.map((p) => [p.name, p.rarity, p.baseValue])).toEqual([
      ['Backyard Blue', 'common', 25],
      ['Mango Moon', 'uncommon', 60],
      ['Purple Planet', 'rare', 140],
      ['Cosmic Kush', 'epic', 320],
      ['Golden Galaxy', 'legendary', 750],
    ]);
  });

  it('get more valuable and later to unlock as rarity rises', () => {
    for (let i = 1; i < PRODUCTS.length; i++) {
      const prev = PRODUCTS[i - 1]!;
      const cur = PRODUCTS[i]!;
      expect(cur.baseValue).toBeGreaterThan(prev.baseValue);
      expect(cur.unlockLevel).toBeGreaterThan(prev.unlockLevel);
    }
  });

  it('have sane balance numbers', () => {
    for (const p of PRODUCTS) {
      expect(p.batchSeconds).toBeGreaterThan(0);
      expect(p.unitsPerBatch).toBeGreaterThan(0);
      expect(p.maxBaseQuality).toBeGreaterThan(0);
      expect(p.maxBaseQuality).toBeLessThanOrEqual(100);
      expect(p.heatPerUnit).toBeGreaterThanOrEqual(0);
    }
  });

  it('has the starter product available at level 1', () => {
    expect(getProduct('backyard-blue').unlockLevel).toBe(1);
  });

  it('lists three vertical-slice products that all exist', () => {
    expect(VERTICAL_SLICE_PRODUCT_IDS).toHaveLength(3);
    for (const id of VERTICAL_SLICE_PRODUCT_IDS) expect(isProductId(id)).toBe(true);
    expect(isProductId('not-a-product')).toBe(false);
  });
});

describe('stations', () => {
  it('has five stations with a free starter', () => {
    expect(STATIONS).toHaveLength(5);
    expect(STATIONS.some((s) => s.cost === 0 && s.unlockLevel === 1)).toBe(true);
  });

  it('wear out slower than they break', () => {
    for (const s of STATIONS) {
      expect(s.maxDurability / s.wearPerBatch).toBeGreaterThanOrEqual(10);
      expect(s.queueSize).toBeGreaterThanOrEqual(1);
      expect(s.maxUpgradeLevel).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('properties', () => {
  it('match the design doc tiers', () => {
    expect(PROPERTIES.map((p) => [p.cost, p.floorSpaceM2, p.employeeCapacity])).toEqual([
      [0, 35, 0],
      [5_000, 85, 2],
      [20_000, 160, 4],
      [75_000, 300, 8],
      [250_000, 700, 15],
      [1_000_000, 1_500, 30],
      [5_000_000, 3_000, 50],
    ]);
  });

  it('sit in a district the player can reach at their unlock level', () => {
    for (const p of PROPERTIES) {
      expect(getDistrict(p.districtId).unlockLevel).toBeLessThanOrEqual(p.unlockLevel);
    }
  });
});

describe('employee roles', () => {
  it('has the eight roles from the doc, with only the Assistant in v0.1', () => {
    expect(EMPLOYEE_ROLES).toHaveLength(8);
    expect(EMPLOYEE_ROLES.filter((r) => r.inVerticalSlice).map((r) => r.id)).toEqual(['assistant']);
    expect(getEmployeeRole('assistant').name).toBe('Assistant');
  });

  it('has valid salary ranges', () => {
    for (const r of EMPLOYEE_ROLES) {
      expect(r.baseSalary.min).toBeGreaterThan(0);
      expect(r.baseSalary.max).toBeGreaterThanOrEqual(r.baseSalary.min);
    }
  });
});

describe('heat tiers', () => {
  it('cover 0–100 contiguously with no overlap', () => {
    expect(HEAT_TIERS[0]?.min).toBe(HEAT_MIN);
    expect(HEAT_TIERS[HEAT_TIERS.length - 1]?.max).toBe(HEAT_MAX);
    for (let i = 1; i < HEAT_TIERS.length; i++) {
      expect(HEAT_TIERS[i]!.min).toBe(HEAT_TIERS[i - 1]!.max + 1);
    }
  });

  it('resolve heat values to tiers', () => {
    expect(getHeatTier(-5).id).toBe('quiet');
    expect(getHeatTier(0).id).toBe('quiet');
    expect(getHeatTier(19.9).id).toBe('quiet');
    expect(getHeatTier(20).id).toBe('attention');
    expect(getHeatTier(59).id).toBe('suspicious');
    expect(getHeatTier(60).id).toBe('wanted');
    expect(getHeatTier(99.99).id).toBe('critical');
    expect(getHeatTier(100).id).toBe('busted');
    expect(getHeatTier(250).id).toBe('busted');
  });

  it('has a recoverable busted penalty', () => {
    expect(BUSTED_PENALTY.cashLossFraction).toBeGreaterThan(0);
    expect(BUSTED_PENALTY.cashLossFraction).toBeLessThan(0.5);
    expect(BUSTED_PENALTY.inventoryLossFraction).toBeLessThan(0.5);
    expect(getHeatTier(BUSTED_PENALTY.heatAfterBust).id).not.toBe('busted');
  });
});

describe('districts', () => {
  it('unlock at the levels in the doc', () => {
    expect(DISTRICTS.map((d) => [d.name, d.unlockLevel])).toEqual([
      ['South District', 1],
      ['Westside', 5],
      ['Downtown', 10],
      ['Industrial Park', 15],
      ['Port', 22],
      ['North Heights', 30],
    ]);
  });

  it('tile the city map exactly, without overlaps', () => {
    const area = DISTRICTS.reduce((sum, d) => sum + d.bounds.width * d.bounds.depth, 0);
    expect(area).toBe(CITY_SIZE_METERS * CITY_SIZE_METERS);
    for (const a of DISTRICTS) {
      expect(a.bounds.x + a.bounds.width).toBeLessThanOrEqual(CITY_SIZE_METERS);
      expect(a.bounds.z + a.bounds.depth).toBeLessThanOrEqual(CITY_SIZE_METERS);
      for (const b of DISTRICTS) {
        if (a === b) continue;
        const overlapX =
          a.bounds.x < b.bounds.x + b.bounds.width && b.bounds.x < a.bounds.x + a.bounds.width;
        const overlapZ =
          a.bounds.z < b.bounds.z + b.bounds.depth && b.bounds.z < a.bounds.z + a.bounds.depth;
        expect(overlapX && overlapZ, `${a.id} overlaps ${b.id}`).toBe(false);
      }
    }
    expect(CHUNK_SIZE_METERS).toBe(64);
  });

  it('lists unlocked districts by level', () => {
    expect(getUnlockedDistricts(1).map((d) => d.id)).toEqual(['south-district']);
    expect(getUnlockedDistricts(10).map((d) => d.id)).toEqual([
      'south-district',
      'westside',
      'downtown',
    ]);
    expect(getUnlockedDistricts(99)).toHaveLength(6);
  });
});

describe('palette', () => {
  it('has the seven design colors and a daytime sky in six-digit hex', () => {
    expect(Object.keys(PALETTE)).toHaveLength(8);
    expect(PALETTE.skyBlue.hex).toBe('#A9D7EB');
    for (const c of Object.values(PALETTE)) expect(c.hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(PALETTE.midnightNavy.hex).toBe('#172437');
  });
});

describe('vehicles', () => {
  it('get more expensive down the list', () => {
    for (let i = 1; i < VEHICLES.length; i++) {
      expect(VEHICLES[i]!.cost).toBeGreaterThan(VEHICLES[i - 1]!.cost);
    }
  });
});

describe('lookups', () => {
  it('throw on unknown ids', () => {
    expect(() => getProduct('nope')).toThrow(/Unknown product/);
    expect(() => getStation('nope')).toThrow(/Unknown station/);
    expect(() => getProperty('nope')).toThrow(/Unknown property/);
    expect(getStation('glow-tent').name).toBe('Glow Tent');
    expect(getProperty('duplex').cost).toBe(20_000);
  });
});
