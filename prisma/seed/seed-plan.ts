import { DEV_ACCOUNTS, type DevAccount } from '../../src/dev/dev-accounts';
import { buildAuthSession, type AuthSessionSeedInput } from './factories/auth-session.factory';
import {
  buildEmailDispatch,
  type EmailDispatchSeedInput,
} from './factories/email-dispatch.factory';
import { resetFaker, seedFaker } from './factories/faker';
import { buildLoginAttempt, type LoginAttemptSeedInput } from './factories/login-attempt.factory';
import {
  buildPasswordReset,
  type PasswordResetSeedInput,
  type PasswordResetState,
} from './factories/password-reset.factory';
import { buildUser, type UserSeedInput } from './factories/user.factory';
import { SEED_MEMBER_COUNT, seedMemberEmail, seedMemberUsername } from './seed.constants';

/** A user and the rows that belong to it. */
export interface SeededAccount {
  user: UserSeedInput;
  sessions: AuthSessionSeedInput[];
  dispatches: EmailDispatchSeedInput[];
}

/** A reset link, attached to a sample member by email (the member's id is looked up on write). */
export interface SeededReset {
  memberEmail: string;
  reset: PasswordResetSeedInput;
}

/** Every row the seed may write, built before the database is read. */
export interface SeedPlan {
  devAccounts: SeededAccount[];
  members: SeededAccount[];
  resets: SeededReset[];
  loginAttempts: LoginAttemptSeedInput[];
}

/** Chance that an onboarded member answered each profile question. */
const ANSWER_PROBABILITY = 0.75;
/** Chance that a member hasn't verified their email. */
const UNVERIFIED_PROBABILITY = 0.15;
/** Chance that a member asked for a password reset email. */
const RESET_EMAIL_PROBABILITY = 0.2;
/** Sessions per member, picked evenly from this list: most have none, a few have 1–2. */
const MEMBER_SESSION_COUNTS = [0, 0, 1, 2] as const;
/** Which reset-link state goes to which member (data-model.md "Other models"). */
const RESET_STATES: readonly PasswordResetState[] = ['valid', 'used', 'expired'];

/** A dev account's user row and extras, exactly as `src/dev/dev-accounts.ts` defines it. */
function planDevAccount(account: DevAccount, passwordHash: string, now: Date): SeededAccount {
  const generated = buildUser(passwordHash, {
    email: account.email,
    username: account.username,
    fullName: account.fullName,
  });
  const user: UserSeedInput = {
    ...generated,
    emailVerifiedAt: account.emailVerified ? generated.createdAt : null,
    onboardingCompletedAt: account.onboarded ? generated.createdAt : null,
    dateOfBirth: account.profile ? new Date(account.profile.dateOfBirth) : null,
    gender: account.profile?.gender ?? null,
    heightCm: account.profile?.heightCm ?? null,
    weightKg: account.profile?.weightKg ?? null,
  };
  return {
    user,
    sessions: account.devices.map((device) => buildAuthSession(user.id, now, device)),
    dispatches: account.pendingVerificationEmail
      ? [buildEmailDispatch(user.id, now, 'VERIFY_EMAIL')]
      : [],
  };
}

/**
 * Sample member `n`: about half onboarded, profiles from empty to full, some unverified, a few
 * signed in on 1–2 devices (data-model.md "Sample members"). The same number of values is
 * drawn for every member, whatever the outcome, so one member's mix can't shift the next.
 */
function planMember(n: number, passwordHash: string, now: Date): SeededAccount {
  const generated = buildUser(passwordHash, {
    email: seedMemberEmail(n),
    username: seedMemberUsername(n),
  });
  const onboarded = seedFaker.datatype.boolean();
  const answered = {
    dateOfBirth: seedFaker.datatype.boolean({ probability: ANSWER_PROBABILITY }),
    gender: seedFaker.datatype.boolean({ probability: ANSWER_PROBABILITY }),
    heightCm: seedFaker.datatype.boolean({ probability: ANSWER_PROBABILITY }),
    weightKg: seedFaker.datatype.boolean({ probability: ANSWER_PROBABILITY }),
  };
  const verified = !seedFaker.datatype.boolean({ probability: UNVERIFIED_PROBABILITY });
  const sessionCount = seedFaker.helpers.arrayElement(MEMBER_SESSION_COUNTS);
  const askedForReset = seedFaker.datatype.boolean({ probability: RESET_EMAIL_PROBABILITY });

  // Not onboarded means the profile was never filled in; onboarded members answered some.
  const keep = (question: keyof typeof answered): boolean => onboarded && answered[question];
  const user: UserSeedInput = {
    ...generated,
    dateOfBirth: keep('dateOfBirth') ? generated.dateOfBirth : null,
    gender: keep('gender') ? generated.gender : null,
    heightCm: keep('heightCm') ? generated.heightCm : null,
    weightKg: keep('weightKg') ? generated.weightKg : null,
    onboardingCompletedAt: onboarded ? generated.createdAt : null,
    emailVerifiedAt: verified ? generated.createdAt : null,
  };

  const sessions = Array.from({ length: sessionCount }, () => buildAuthSession(user.id, now));
  const dispatches = [
    ...(verified ? [] : [buildEmailDispatch(user.id, now, 'VERIFY_EMAIL')]),
    ...(askedForReset ? [buildEmailDispatch(user.id, now, 'RESET_PASSWORD')] : []),
  ];
  return { user, sessions, dispatches };
}

/**
 * Builds every row of the seed from the fixed faker sequence (research D3, D4). Nothing here
 * reads the database: the values never depend on what already exists, so a rerun builds the
 * same rows and only the write rules decide what is stored.
 *
 * @param passwordHash - Hash of the shared dev password, used by every seeded user.
 * @param now - "Now" for this run; every relative time counts from it.
 */
export function buildSeedPlan(passwordHash: string, now: Date): SeedPlan {
  resetFaker();
  const devAccounts = DEV_ACCOUNTS.map((account) => planDevAccount(account, passwordHash, now));
  const members = Array.from({ length: SEED_MEMBER_COUNT }, (_, i) =>
    planMember(i + 1, passwordHash, now),
  );
  const resets = RESET_STATES.map((state, i) => {
    const memberEmail = seedMemberEmail(i + 1);
    const memberId = members[i]?.user.id ?? '';
    return { memberEmail, reset: buildPasswordReset(memberId, now, state) };
  });
  return { devAccounts, members, resets, loginAttempts: [buildLoginAttempt(now)] };
}
