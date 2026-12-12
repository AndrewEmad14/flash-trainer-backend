/**
 * Shared cases for the two profile-writing endpoints (002 US2 onboarding, US3 profile edit).
 * Both validate the four profile fields with the same rules and detail codes
 * (contracts/error-codes.md), so both e2e suites run the same table.
 */

/**
 * A calendar date relative to today in UTC, as `YYYY-MM-DD`. Tests built on it never go stale.
 *
 * @param days - Days to add (negative for the past).
 * @param years - Years to add (negative for the past).
 */
export const utcDay = (days = 0, years = 0): string => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear() + years, now.getUTCMonth(), now.getUTCDate() + days),
  )
    .toISOString()
    .slice(0, 10);
};

/** One invalid value per detail code: `[field, value, expected detail code]`. */
export const INVALID_PROFILE_VALUES: readonly (readonly [string, unknown, string])[] = [
  ['heightCm', '180', 'FIELD_NOT_A_NUMBER'],
  ['weightKg', 180.25, 'FIELD_TOO_MANY_DECIMALS'],
  ['heightCm', 300, 'FIELD_OUT_OF_RANGE'],
  ['weightKg', 0, 'FIELD_OUT_OF_RANGE'],
  ['heightCm', -5, 'FIELD_OUT_OF_RANGE'],
  ['gender', 'male', 'FIELD_INVALID_OPTION'],
  ['dateOfBirth', '2001-02-30', 'FIELD_INVALID_FORMAT'],
  ['dateOfBirth', '2001-05-14T00:00:00.000Z', 'FIELD_INVALID_FORMAT'],
  ['dateOfBirth', utcDay(1), 'FIELD_DATE_IN_FUTURE'],
  ['dateOfBirth', utcDay(0, -121), 'FIELD_DATE_TOO_OLD'],
];
