import type { VehicleDef } from './types';

/** Vehicle progression from the design doc (illustrative in-game prices). */
export const VEHICLES = [
  { id: 'bicycle', name: 'Bicycle', cost: 350 },
  { id: 'scooter', name: 'Scooter', cost: 1_500 },
  { id: 'old-sedan', name: 'Old sedan', cost: 7_500 },
  { id: 'pickup-truck', name: 'Pickup truck', cost: 24_000 },
  { id: 'van', name: 'Van', cost: 45_000 },
  { id: 'sports-car', name: 'Sports car', cost: 150_000 },
  { id: 'luxury-suv', name: 'Luxury SUV', cost: 300_000 },
  { id: 'exotic-car', name: 'Exotic car', cost: 1_000_000 },
] as const satisfies readonly VehicleDef[];

export type VehicleId = (typeof VEHICLES)[number]['id'];
