import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from '../../../src/modules/auth/dto/register.dto';
import { UpdateProfileDto } from '../../../src/modules/users/dto/update-profile.dto';
import { SEED_MEMBER_AGE_YEARS, SEED_REFERENCE_DATE } from '../seed.constants';
import { resetFaker } from './faker';
import { buildUser, type UserSeedInput } from './user.factory';

const HASH = '$argon2id$v=19$m=19456,t=2,p=1$test$test';
const SAMPLE_SIZE = 200;

/** Validates like the global ValidationPipe; returns `property: rule` failures. */
const failures = async (cls: new () => object, input: object): Promise<string[]> => {
  const errors = await validate(plainToInstance(cls, input), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.flatMap((e) => Object.keys(e.constraints ?? {}).map((r) => `${e.property}: ${r}`));
};

/** The user's profile columns in the shape the API accepts. */
const profileBody = (user: UserSeedInput) => ({
  dateOfBirth:
    user.dateOfBirth instanceof Date ? user.dateOfBirth.toISOString().slice(0, 10) : null,
  gender: user.gender,
  heightCm: user.heightCm,
  weightKg: user.weightKg,
  fullName: user.fullName,
});

const yearsBefore = (date: Date, years: number): Date => {
  const copy = new Date(date);
  copy.setUTCFullYear(copy.getUTCFullYear() - years);
  return copy;
};

describe('buildUser', () => {
  let users: UserSeedInput[];

  beforeAll(() => {
    resetFaker();
    users = Array.from({ length: SAMPLE_SIZE }, () => buildUser(HASH));
  });

  it('should build users that pass RegisterDto (identity) and UpdateProfileDto (profile)', async () => {
    for (const user of users) {
      const identity = {
        fullName: user.fullName,
        username: user.username,
        email: user.email,
        password: 'Passw0rdOnlyForThisTest',
        passwordConfirmation: 'Passw0rdOnlyForThisTest',
      };
      expect({ user: user.username, failed: await failures(RegisterDto, identity) }).toEqual({
        user: user.username,
        failed: [],
      });
      expect({
        user: user.username,
        failed: await failures(UpdateProfileDto, profileBody(user)),
      }).toEqual({ user: user.username, failed: [] });
    }
  });

  it('should give each user a unique id, username and email', () => {
    for (const key of ['id', 'username', 'email'] as const) {
      expect(new Set(users.map((u) => u[key].toLowerCase())).size).toBe(SAMPLE_SIZE);
    }
  });

  it('should keep birth dates within the seeded age range, at midnight UTC', () => {
    const oldest = yearsBefore(SEED_REFERENCE_DATE, SEED_MEMBER_AGE_YEARS.max + 1);
    const youngest = yearsBefore(SEED_REFERENCE_DATE, SEED_MEMBER_AGE_YEARS.min);

    for (const { dateOfBirth } of users) {
      expect(dateOfBirth).toBeInstanceOf(Date);
      const date = dateOfBirth as Date;
      expect(date.getTime()).toBeGreaterThan(oldest.getTime());
      expect(date.getTime()).toBeLessThanOrEqual(youngest.getTime());
      expect(date.toISOString().endsWith('T00:00:00.000Z')).toBe(true);
    }
  });

  it('should default to verified, not onboarded, with the given hash and a fixed past creation time', () => {
    for (const user of users) {
      expect(user.passwordHash).toBe(HASH);
      expect(user.onboardingCompletedAt).toBeNull();
      expect(user.emailVerifiedAt).toEqual(user.createdAt);
      expect(user.createdAt.getTime()).toBeLessThanOrEqual(SEED_REFERENCE_DATE.getTime());
    }
  });

  it('should build the same users after a reset (determinism)', () => {
    resetFaker();

    expect(Array.from({ length: SAMPLE_SIZE }, () => buildUser(HASH))).toEqual(users);
  });

  it('should let overrides replace any column, including clearing the profile', () => {
    resetFaker();
    const user = buildUser(HASH, {
      email: 'member01@seed.flashtrainer.test',
      heightCm: null,
      gender: null,
      onboardingCompletedAt: SEED_REFERENCE_DATE,
    });

    expect(user).toMatchObject({
      email: 'member01@seed.flashtrainer.test',
      heightCm: null,
      gender: null,
      onboardingCompletedAt: SEED_REFERENCE_DATE,
    });
  });
});
