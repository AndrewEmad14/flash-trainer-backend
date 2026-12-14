import type { Prisma } from '../../../src/generated/prisma/client';
import { PASSWORD_RESET_TTL_MS } from '../../../src/modules/auth/password-reset/password-reset.service';
import { SEED_TIME_OFFSETS } from '../seed.constants';
import { fakeTokenHash, seedFaker } from './faker';

/** A `PasswordReset` row ready for `prisma.passwordReset.create`, with every time set. */
export type PasswordResetSeedInput = Prisma.PasswordResetUncheckedCreateInput & {
  id: string;
  createdAt: Date;
  expiresAt: Date;
};

/** The three states a reset link can be in, each seeded once (data-model.md "Other models"). */
export type PasswordResetState = 'valid' | 'used' | 'expired';

/** How long before `now` each kind of link was requested. */
const CREATED_AGO_MS: Record<PasswordResetState, number> = {
  valid: SEED_TIME_OFFSETS.resetValidCreatedAgoMs,
  used: SEED_TIME_OFFSETS.resetUsedCreatedAgoMs,
  expired: SEED_TIME_OFFSETS.resetExpiredCreatedAgoMs,
};

/**
 * Builds a reset link for `userId` in the given state, with times relative to `now`. Every
 * link expires {@link PASSWORD_RESET_TTL_MS} after it was requested, like a real one. The token
 * hash is made up, so the link can be seen but never used.
 *
 * @param userId - The user who asked for the link.
 * @param now - "Now" for this seed run (research D3).
 * @param state - `valid` (still usable), `used`, or `expired` (never used).
 * @param overrides - Columns to set instead of the generated values.
 */
export function buildPasswordReset(
  userId: string,
  now: Date,
  state: PasswordResetState,
  overrides: Partial<PasswordResetSeedInput> = {},
): PasswordResetSeedInput {
  const createdAt = new Date(now.getTime() - CREATED_AGO_MS[state]);

  return {
    id: seedFaker.string.uuid(),
    userId,
    tokenHash: fakeTokenHash(),
    createdAt,
    expiresAt: new Date(createdAt.getTime() + PASSWORD_RESET_TTL_MS),
    usedAt:
      state === 'used' ? new Date(createdAt.getTime() + SEED_TIME_OFFSETS.resetUsedAfterMs) : null,
    ...overrides,
  };
}
