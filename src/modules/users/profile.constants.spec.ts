import { PROFILE_LIMITS } from './profile.constants';

describe('PROFILE_LIMITS', () => {
  it('should hold the canonical values from data-model.md', () => {
    // Changing a value here is a spec change: update data-model.md (and, for height or weight,
    // add a migration for the CHECK constraint) in the same PR.
    expect(PROFILE_LIMITS).toEqual({
      heightCm: { min: 50, max: 272 },
      weightKg: { min: 20, max: 500 },
      measurementDecimalPlaces: 1,
      dateOfBirthMaxAgeYears: 120,
      fullNameMaxLength: 100,
    });
  });

  it.each([
    ['heightCm', PROFILE_LIMITS.heightCm],
    ['weightKg', PROFILE_LIMITS.weightKg],
  ])('should keep %s within what numeric(4,1) can store', (_field, { min, max }) => {
    expect(min).toBeLessThan(max);
    expect(min).toBeGreaterThan(0);
    // numeric(4,1) holds at most 3 digits before the point: 999.9.
    expect(max).toBeLessThan(1000);
  });
});
