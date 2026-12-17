import type { EmailDispatchType, Prisma } from '../../../src/generated/prisma/client';
import { SEED_TIME_OFFSETS } from '../seed.constants';
import { seedFaker } from './faker';

/** An `EmailDispatch` row ready for `prisma.emailDispatch.create`, with its time set. */
export type EmailDispatchSeedInput = Prisma.EmailDispatchUncheckedCreateInput & {
  id: string;
  createdAt: Date;
};

/**
 * Records one email of `type` sent to `userId`, {@link SEED_TIME_OFFSETS.dispatchSentAgoMs}
 * before `now`: past the one-minute resend gap and inside the 24-hour window, so "resend"
 * works at once and the daily count shows one email (data-model.md "Other models").
 *
 * @param userId - The user the email went to.
 * @param now - "Now" for this seed run (research D3).
 * @param type - Which email: `VERIFY_EMAIL` or `RESET_PASSWORD`.
 * @param overrides - Columns to set instead of the generated values.
 */
export function buildEmailDispatch(
  userId: string,
  now: Date,
  type: EmailDispatchType,
  overrides: Partial<EmailDispatchSeedInput> = {},
): EmailDispatchSeedInput {
  return {
    id: seedFaker.string.uuid(),
    userId,
    type,
    createdAt: new Date(now.getTime() - SEED_TIME_OFFSETS.dispatchSentAgoMs),
    ...overrides,
  };
}
