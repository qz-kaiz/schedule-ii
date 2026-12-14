import type { PaletteColor } from './types';

/** The UI and art-direction palette from the design doc. */
export const PALETTE = {
  skyBlue: { name: 'Sky blue', hex: '#A9D7EB', usage: 'Daytime sky' },
  emerald: { name: 'Emerald', hex: '#42B883', usage: 'Business progression' },
  goldenYellow: { name: 'Golden yellow', hex: '#F6C453', usage: 'Money and rewards' },
  sunsetOrange: { name: 'Sunset orange', hex: '#F58B54', usage: 'Sunlight and interactions' },
  mutedViolet: { name: 'Muted violet', hex: '#8368C5', usage: 'Nightlife and rare items' },
  midnightNavy: { name: 'Midnight navy', hex: '#172437', usage: 'Interface backgrounds' },
  warmIvory: { name: 'Warm ivory', hex: '#F4EBD8', usage: 'Text and highlights' },
  coralRed: { name: 'Coral red', hex: '#E65757', usage: 'Danger and penalties' },
} as const satisfies Record<string, PaletteColor>;

export type PaletteKey = keyof typeof PALETTE;
