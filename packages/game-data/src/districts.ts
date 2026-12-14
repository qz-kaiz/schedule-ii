import type { DistrictDef } from './types';

export const CITY_SIZE_METERS = 800;
export const CHUNK_SIZE_METERS = 64;

/**
 * The six districts and their footprints on the 800 × 800 m map, matching the layout sketch in
 * the design doc: North Heights and Industrial Park on top, Westside / Downtown / Port in the
 * middle, South District along the bottom.
 */
export const DISTRICTS = [
  {
    id: 'south-district',
    name: 'South District',
    unlockLevel: 1,
    purpose: 'Tutorial and starter properties',
    highlights: ['Starter area', 'Small businesses'],
    bounds: { x: 0, z: 0, width: 800, depth: 260 },
    theme: { primary: '#F58B54', accent: '#F6C453' },
  },
  {
    id: 'westside',
    name: 'Westside',
    unlockLevel: 5,
    purpose: 'Larger residential properties',
    highlights: ['Suburban', 'Properties'],
    bounds: { x: 0, z: 260, width: 260, depth: 280 },
    theme: { primary: '#42B883', accent: '#F4EBD8' },
  },
  {
    id: 'downtown',
    name: 'Downtown',
    unlockLevel: 10,
    purpose: 'Shops, characters, and missions',
    highlights: ['Shops', 'Apartments'],
    bounds: { x: 260, z: 260, width: 360, depth: 280 },
    theme: { primary: '#8368C5', accent: '#F6C453' },
  },
  {
    id: 'industrial-park',
    name: 'Industrial Park',
    unlockLevel: 15,
    purpose: 'Large-scale tycoon management',
    highlights: ['Warehouses', 'Factories'],
    bounds: { x: 400, z: 540, width: 400, depth: 260 },
    theme: { primary: '#7A8291', accent: '#F58B54' },
  },
  {
    id: 'port',
    name: 'Port',
    unlockLevel: 22,
    purpose: 'Advanced contracts and events',
    highlights: ['Docks', 'Events'],
    bounds: { x: 620, z: 260, width: 180, depth: 280 },
    theme: { primary: '#2E6F9E', accent: '#E65757' },
  },
  {
    id: 'north-heights',
    name: 'North Heights',
    unlockLevel: 30,
    purpose: 'Luxury properties and endgame',
    highlights: ['Luxury homes', 'Late-game HQ'],
    bounds: { x: 0, z: 540, width: 400, depth: 260 },
    theme: { primary: '#F4EBD8', accent: '#8368C5' },
  },
] as const satisfies readonly DistrictDef[];
