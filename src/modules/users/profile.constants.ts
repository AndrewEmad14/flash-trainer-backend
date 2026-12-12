/**
 * The single source for every profile limit (constitution §VI, data-model.md "Validation rules
 * summary"). DTO rules, Swagger `minimum`/`maximum`/`maxLength` and tests all read from here.
 *
 * The height and weight ranges are also enforced by `CHECK` constraints in the `user_profile`
 * migration. SQL can't import this file, so if you change a range, add a migration that
 * changes the constraint too. `users-db-limits.e2e-spec.ts` (T015) fails if the two differ.
 */
export const PROFILE_LIMITS = {
  /** Height in centimetres, inclusive (`users_height_cm_range`). */
  heightCm: { min: 50, max: 272 },
  /** Weight in kilograms, inclusive (`users_weight_kg_range`). */
  weightKg: { min: 20, max: 500 },
  /** Decimal places allowed for height and weight; matches the columns' `numeric(4,1)`. */
  measurementDecimalPlaces: 1,
  /** Oldest allowed date of birth, in years before today (UTC). */
  dateOfBirthMaxAgeYears: 120,
  /** Longest `fullName` after trimming, in characters. Same rule as 001 registration. */
  fullNameMaxLength: 100,
} as const;
