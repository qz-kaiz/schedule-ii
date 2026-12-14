import { DISTRICTS, PROGRESSION_CONFIG } from '@schedule-ii/game-data';
import type { Emit } from '../events';
import type { GameState } from '../state';

/** XP required to go from `level` to `level + 1`. */
export function xpToNextLevel(level: number): number {
  const { base, exponent } = PROGRESSION_CONFIG.xpCurve;
  return Math.round(base * Math.pow(level, exponent));
}

/** Total XP needed to reach `level` from level 1. */
export function totalXpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpToNextLevel(l);
  return total;
}

/** Adds XP, levelling up as many times as it covers. Returns the number of levels gained. */
export function gainXp(state: GameState, amount: number, emit: Emit): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const xp = Math.floor(amount);
  if (xp === 0) return 0;
  const p = state.progression;
  p.totalXp += xp;
  emit({ type: 'xp:gained', amount: xp, totalXp: p.totalXp });

  const startLevel = p.level;
  if (p.level >= PROGRESSION_CONFIG.maxLevel) return 0;
  p.xpIntoLevel += xp;
  while (p.level < PROGRESSION_CONFIG.maxLevel && p.xpIntoLevel >= xpToNextLevel(p.level)) {
    p.xpIntoLevel -= xpToNextLevel(p.level);
    p.level += 1;
    emit({ type: 'level:up', level: p.level });
    for (const district of DISTRICTS) {
      if (district.unlockLevel === p.level) {
        emit({ type: 'district:unlocked', districtId: district.id });
      }
    }
  }
  if (p.level >= PROGRESSION_CONFIG.maxLevel) p.xpIntoLevel = 0;
  return p.level - startLevel;
}

/** 0–1 progress towards the next level, for the HUD bar. */
export function levelProgress(state: {
  readonly progression: { readonly level: number; readonly xpIntoLevel: number };
}): number {
  const p = state.progression;
  if (p.level >= PROGRESSION_CONFIG.maxLevel) return 1;
  return p.xpIntoLevel / xpToNextLevel(p.level);
}
