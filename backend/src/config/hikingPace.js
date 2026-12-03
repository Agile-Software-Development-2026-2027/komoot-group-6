// Pace multipliers by user level (0..5).
// Level 3 (1.00x) is the neutral reference used for catalogue trail estimates.
export const LEVEL_PACE_MULTIPLIERS = Object.freeze([0.88, 0.92, 0.96, 1.00, 1.04, 1.08]);

// Neutral reference level used when no user level is given.
export const DEFAULT_HIKER_LEVEL = 3;

// Base hiking speeds used by the point-by-point time estimator (at neutral level 3).
export const FLAT_SPEED_KMH = 4.0;
export const CLIMB_SPEED_MH = 300;
export const DESCEND_SPEED_MH = 500;

// Returns the speed multiplier for a user level.
// Throws on invalid values (< 0 or non-integer); caps levels above the max to the highest multiplier.
export function paceMultiplierForLevel(level = DEFAULT_HIKER_LEVEL) {
  if (!Number.isInteger(level) || level < 0) {
    throw new Error('Level must be a whole number from 0');
  }
  const index = Math.min(level, LEVEL_PACE_MULTIPLIERS.length - 1);
  return LEVEL_PACE_MULTIPLIERS[index];
}