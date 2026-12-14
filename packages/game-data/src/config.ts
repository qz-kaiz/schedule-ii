/**
 * Global balance knobs for the simulation. Everything here is invented and meant to be tuned.
 */
export const SIMULATION_CONFIG = {
  /** Fixed simulation rate. Production runs at 1 Hz in the doc; 10 Hz leaves room for finer systems. */
  ticksPerSecond: 10,
  /** Upper bound on catch-up ticks per frame, so a background tab can't freeze the game. */
  maxTicksPerAdvance: 50,
} as const;

export const CLOCK_CONFIG = {
  /** One real second equals this many game minutes (1 → a 24-minute day). */
  gameMinutesPerRealSecond: 1,
  /** The game starts on day 1 at 08:00. */
  startDay: 1,
  startMinuteOfDay: 8 * 60,
  /** Hour boundaries used for lighting and music states. */
  phases: {
    dawn: 5,
    day: 7,
    dusk: 18,
    night: 20,
  },
} as const;

export const ECONOMY_CONFIG = {
  /** "Players start with limited resources." */
  startingCash: 250,
  /** Sale price multiplier at quality 0 and quality 100. */
  qualityPriceMultiplier: { atZero: 0.5, atMax: 1.5 },
  /** How many recent transactions the wallet keeps for the phone's Wallet app. */
  ledgerSize: 50,
} as const;

export const INVENTORY_CONFIG = {
  /** Units the player can carry before owning storage. */
  startingCapacity: 40,
} as const;

export const PROGRESSION_CONFIG = {
  maxLevel: 50,
  /** XP needed to go from level L to L+1 = round(base * L ^ exponent). */
  xpCurve: { base: 100, exponent: 1.5 },
} as const;
