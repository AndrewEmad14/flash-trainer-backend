import { LOGIN_FAILURE_POLICY } from '../../src/modules/auth/login-throttle/login-throttle.service';
import { PASSWORD_RESET_TTL_MS } from '../../src/modules/auth/password-reset/password-reset.service';

/**
 * Fixed numbers for the seed (research D3, data-model.md "Sample members" and "Other models").
 * Limits that the API already defines are imported, never copied, so the seeded data follows
 * any change to them.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Faker's seed: the same number gives the same names, dates and ids on every run. */
export const SEED_FAKER_SEED = 20_261_214;

/**
 * Faker's "today" for absolute values such as dates of birth. Without it, faker's date helpers
 * use the real current time and the seeded data would change from day to day.
 */
export const SEED_REFERENCE_DATE = new Date('2026-01-01T00:00:00.000Z');

/** How many sample members the seed creates (`member01` … `member20`). */
export const SEED_MEMBER_COUNT = 20;

/** Sample members' ages on {@link SEED_REFERENCE_DATE}: well inside the API's date-of-birth rule. */
export const SEED_MEMBER_AGE_YEARS = { min: 16, max: 80 } as const;

/** Domain of sample-member emails; reserved like the dev accounts' domain (RFC 2606). */
export const SEED_MEMBER_EMAIL_DOMAIN = 'seed.flashtrainer.test';

/** Zero-padded member number, e.g. `7` → `07`. */
const memberNumber = (n: number): string => String(n).padStart(2, '0');

/** Email of sample member `n` (1-based), e.g. `member07@seed.flashtrainer.test`. */
export const seedMemberEmail = (n: number): string =>
  `member${memberNumber(n)}@${SEED_MEMBER_EMAIL_DOMAIN}`;

/** Username of sample member `n` (1-based), e.g. `seed_member_07`. */
export const seedMemberUsername = (n: number): string => `seed_member_${memberNumber(n)}`;

/**
 * Times relative to "now" (research D3). They aren't fixed dates, so a seeded session is always
 * active and a reset link always valid or expired as designed, whenever the seed runs.
 *
 * Expired and used rows stay inside the cleanup task's `RETENTION`, so they aren't deleted
 * as soon as the cleanup runs.
 */
export const SEED_TIME_OFFSETS = {
  /** Seeded sessions expire this long after the run, like a fresh sign-in (default refresh lifetime). */
  sessionExpiresInMs: 30 * DAY_MS,
  /** Seeded sessions were last used this long before the run. */
  sessionLastUsedAgoMs: 2 * HOUR_MS,
  /** The valid reset link was requested this long ago; it expires `PASSWORD_RESET_TTL_MS` after. */
  resetValidCreatedAgoMs: 10 * MINUTE_MS,
  /** The used reset link was requested this long ago … */
  resetUsedCreatedAgoMs: 3 * HOUR_MS,
  /** … and used this long after it was requested. */
  resetUsedAfterMs: 5 * MINUTE_MS,
  /** The expired reset link was requested this long ago, so it expired an hour later. */
  resetExpiredCreatedAgoMs: PASSWORD_RESET_TTL_MS + 2 * HOUR_MS,
  /**
   * Seeded emails were sent this long ago: after the 1-minute resend gap, inside the 24-hour
   * window, so "resend" works right away and the count shows one email.
   */
  dispatchSentAgoMs: 2 * HOUR_MS,
  /** The throttle row's window started this long ago, so it is still counting. */
  loginAttemptWindowStartedAgoMs: 5 * MINUTE_MS,
} as const;

/** Failed sign-ins on the seeded throttle row: shows the table in use without locking anyone. */
export const SEED_LOGIN_ATTEMPT_FAILURES = LOGIN_FAILURE_POLICY.maxFailures - 2;
