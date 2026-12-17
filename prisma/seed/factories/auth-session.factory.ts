import type { Prisma } from '../../../src/generated/prisma/client';
import { SEED_TIME_OFFSETS } from '../seed.constants';
import { fakeTokenHash, seedFaker } from './faker';

/** An `AuthSession` row ready for `prisma.authSession.create`, with every time the seed controls set. */
export type AuthSessionSeedInput = Prisma.AuthSessionUncheckedCreateInput & {
  id: string;
  createdAt: Date;
  lastUsedAt: Date;
};

/** Devices sample sessions are signed in on. Names and OS versions fit the API's 100/50 limits. */
export const SEED_DEVICES = [
  { deviceName: 'Pixel 9', deviceOs: 'Android 16' },
  { deviceName: 'Galaxy S25', deviceOs: 'Android 16' },
  { deviceName: 'iPhone 17', deviceOs: 'iOS 19.1' },
  { deviceName: 'iPad Air', deviceOs: 'iPadOS 19.1' },
] as const;

/**
 * Builds an active session for `userId` (data-model.md "Other models", `AuthSession` row):
 * not revoked, last used {@link SEED_TIME_OFFSETS.sessionLastUsedAgoMs} before `now`, expiring
 * {@link SEED_TIME_OFFSETS.sessionExpiresInMs} after it. The refresh-token hash is made up, so
 * the session shows in the device list but no refresh token can use it.
 *
 * @param userId - The user the session belongs to.
 * @param now - "Now" for this seed run; every time is relative to it (research D3).
 * @param overrides - Columns to set instead of the generated values, e.g. a dev account's device.
 */
export function buildAuthSession(
  userId: string,
  now: Date,
  overrides: Partial<AuthSessionSeedInput> = {},
): AuthSessionSeedInput {
  const lastUsedAt = new Date(now.getTime() - SEED_TIME_OFFSETS.sessionLastUsedAgoMs);

  return {
    id: seedFaker.string.uuid(),
    userId,
    refreshTokenHash: fakeTokenHash(),
    ...seedFaker.helpers.arrayElement(SEED_DEVICES),
    fcmToken: null,
    createdAt: lastUsedAt,
    lastUsedAt,
    expiresAt: new Date(now.getTime() + SEED_TIME_OFFSETS.sessionExpiresInMs),
    revokedAt: null,
    ...overrides,
  };
}
