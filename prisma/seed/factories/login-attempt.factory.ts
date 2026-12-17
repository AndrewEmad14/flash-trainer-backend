import type { Prisma } from '../../../src/generated/prisma/client';
import {
  SEED_LOGIN_ATTEMPT_FAILURES,
  SEED_MEMBER_EMAIL_DOMAIN,
  SEED_TIME_OFFSETS,
} from '../seed.constants';
import { seedFaker } from './faker';

/** A `LoginAttempt` row ready for `prisma.loginAttempt.create`. */
export type LoginAttemptSeedInput = Prisma.LoginAttemptCreateInput;

/**
 * Builds a throttle row for sign-in attempts with an identifier no account has
 * (`ident:<identifier>`, the key the API uses for unknown identifiers). It has
 * {@link SEED_LOGIN_ATTEMPT_FAILURES} failures in a window that is still open and no lock, so
 * the table shows the throttle at work without locking anyone (data-model.md "Other models").
 *
 * The identifier is `ghost_…@seed.flashtrainer.test`: lowercase like the API's keys, and unlike
 * any seeded email (`member…`) or username (`seed_…`).
 *
 * @param now - "Now" for this seed run (research D3).
 * @param overrides - Columns to set instead of the generated values.
 */
export function buildLoginAttempt(
  now: Date,
  overrides: Partial<LoginAttemptSeedInput> = {},
): LoginAttemptSeedInput {
  const ghost = seedFaker.string.alphanumeric({ length: 8, casing: 'lower' });

  return {
    throttleKey: `ident:ghost_${ghost}@${SEED_MEMBER_EMAIL_DOMAIN}`,
    failedCount: SEED_LOGIN_ATTEMPT_FAILURES,
    windowStartedAt: new Date(now.getTime() - SEED_TIME_OFFSETS.loginAttemptWindowStartedAgoMs),
    lockedUntil: null,
    ...overrides,
  };
}
