import type { Prisma } from '../../../src/generated/prisma/client';
import { Gender } from '../../../src/modules/users/gender.enum';
import { PROFILE_LIMITS } from '../../../src/modules/users/profile.constants';
import { SEED_MEMBER_AGE_YEARS, SEED_MEMBER_EMAIL_DOMAIN } from '../seed.constants';
import { seedFaker } from './faker';

const { heightCm, weightKg, measurementDecimalPlaces, fullNameMaxLength } = PROFILE_LIMITS;

/** A `User` row ready for `prisma.user.create`, with every column the seed controls set. */
export type UserSeedInput = Prisma.UserCreateInput & {
  id: string;
  createdAt: Date;
};

/** The calendar date of `date` (UTC) as a midnight `Date`, which is what a `@db.Date` column stores. */
const calendarDate = (date: Date): Date => new Date(date.toISOString().slice(0, 10));

/**
 * Builds a valid user: a full profile, email verified, not onboarded (data-model.md "Sample
 * members"). Every value passes the API's own rules (`PROFILE_LIMITS`, `Gender`). Pass
 * `overrides` to change any column, e.g. `{ heightCm: null }` for an unanswered question.
 *
 * Values come from the seeded faker in a fixed order, so the same call sequence after
 * `resetFaker()` gives the same users (research D3). The password is hashed by the seed, once
 * per run, and passed in, because argon2 is deliberately slow.
 *
 * @param passwordHash - An argon2 hash of the password this user signs in with.
 * @param overrides - Columns to set instead of the generated values.
 */
export function buildUser(
  passwordHash: string,
  overrides: Partial<UserSeedInput> = {},
): UserSeedInput {
  const id = seedFaker.string.uuid();
  const username = `seed_${seedFaker.string.alphanumeric({ length: 10, casing: 'lower' })}`;
  const createdAt = seedFaker.date.past({ years: 1 });

  return {
    id,
    fullName: seedFaker.person.fullName().trim().slice(0, fullNameMaxLength),
    username,
    email: `${username}@${SEED_MEMBER_EMAIL_DOMAIN}`,
    emailVerifiedAt: createdAt,
    dateOfBirth: calendarDate(
      seedFaker.date.birthdate({
        mode: 'age',
        min: SEED_MEMBER_AGE_YEARS.min,
        max: SEED_MEMBER_AGE_YEARS.max,
      }),
    ),
    gender: seedFaker.helpers.enumValue(Gender),
    heightCm: seedFaker.number.float({
      min: heightCm.min,
      max: heightCm.max,
      fractionDigits: measurementDecimalPlaces,
    }),
    weightKg: seedFaker.number.float({
      min: weightKg.min,
      max: weightKg.max,
      fractionDigits: measurementDecimalPlaces,
    }),
    passwordHash,
    onboardingCompletedAt: null,
    createdAt,
    ...overrides,
  };
}
