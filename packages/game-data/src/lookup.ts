import { DISTRICTS } from './districts';
import { EMPLOYEE_ROLES } from './employees';
import { HEAT_TIERS } from './heat';
import { PRODUCTS, type ProductId } from './products';
import { PROPERTIES } from './properties';
import { STATIONS } from './stations';
import type {
  DistrictDef,
  DistrictId,
  EmployeeRoleDef,
  EmployeeRoleId,
  HeatTierDef,
  ProductDef,
  PropertyDef,
  StationDef,
} from './types';

function indexById<T extends { readonly id: string }>(rows: readonly T[]): ReadonlyMap<string, T> {
  const map = new Map<string, T>();
  for (const row of rows) {
    if (map.has(row.id)) throw new Error(`Duplicate id "${row.id}" in game data`);
    map.set(row.id, row);
  }
  return map;
}

const productsById = indexById<ProductDef>(PRODUCTS);
const stationsById = indexById<StationDef>(STATIONS);
const propertiesById = indexById<PropertyDef>(PROPERTIES);
const rolesById = indexById<EmployeeRoleDef>(EMPLOYEE_ROLES);
const districtsById = indexById<DistrictDef>(DISTRICTS);

function mustGet<T>(map: ReadonlyMap<string, T>, id: string, kind: string): T {
  const row = map.get(id);
  if (!row) throw new Error(`Unknown ${kind} id "${id}"`);
  return row;
}

export const isProductId = (id: string): id is ProductId => productsById.has(id);
export const getProduct = (id: string): ProductDef => mustGet(productsById, id, 'product');
export const getStation = (id: string): StationDef => mustGet(stationsById, id, 'station');
export const getProperty = (id: string): PropertyDef => mustGet(propertiesById, id, 'property');
export const getEmployeeRole = (id: EmployeeRoleId): EmployeeRoleDef =>
  mustGet(rolesById, id, 'employee role');
export const getDistrict = (id: DistrictId): DistrictDef => mustGet(districtsById, id, 'district');

/** Returns the heat tier containing `heat`, clamping out-of-range values to the ends. */
export function getHeatTier(heat: number): HeatTierDef {
  const first = HEAT_TIERS[0];
  const last = HEAT_TIERS[HEAT_TIERS.length - 1] ?? first;
  if (heat <= first.min) return first;
  if (heat >= last.min) return last;
  // Tier bounds are integers; fractional heat belongs to the tier of its floor.
  const floored = Math.floor(heat);
  return HEAT_TIERS.find((t) => floored >= t.min && floored <= t.max) ?? last;
}

/** Districts unlocked at `level`, in unlock order. */
export function getUnlockedDistricts(level: number): readonly DistrictDef[] {
  return [...DISTRICTS]
    .filter((d) => d.unlockLevel <= level)
    .sort((a, b) => a.unlockLevel - b.unlockLevel);
}
