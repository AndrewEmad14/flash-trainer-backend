import { Gender } from '../modules/users/gender.enum';

/**
 * Fixed dev accounts: the single source for the seed, the seed README and the Swagger cheat
 * sheet (spec FR-010/FR-011, research D2, data-model.md "Dev accounts"). Nothing else may
 * repeat these values; `dev-accounts.spec.ts` and the seed e2e suite check every copy.
 *
 * These are **public, dev-only credentials**. They exist only where the seed ran, and the seed
 * refuses to run in production (research D2a).
 */

/**
 * The domain of every dev-account email. `.test` is reserved (RFC 2606), so it can never be a
 * real person's address, and sign-up rejects it while the email DNS check is on.
 */
export const DEV_ACCOUNT_EMAIL_DOMAIN = 'dev.flashtrainer.test';

/**
 * The one password shared by every dev account. Deliberately fake and unique to this project,
 * so it is never a password someone reuses elsewhere. It meets the API's password rule.
 */
export const DEV_ACCOUNT_PASSWORD = 'FlashTrainerDev1';

/** The four profile fields, in the shape the API accepts them (`dateOfBirth` as YYYY-MM-DD). */
export interface DevAccountProfile {
  readonly dateOfBirth: string;
  readonly gender: Gender;
  readonly heightCm: number;
  readonly weightKg: number;
}

/** A device the seed signs the account in on: one active session each. */
export interface DevAccountDevice {
  readonly deviceName: string;
  readonly deviceOs: string;
}

/** One fixed dev account and the app state it lets you see. */
export interface DevAccount {
  /** Short id, used in the email, the username and test names. */
  readonly key: string;
  readonly email: string;
  readonly username: string;
  readonly fullName: string;
  /** The app state this account shows, as written in the cheat sheet. */
  readonly shows: string;
  /** All four profile fields, or `null` for "none answered". */
  readonly profile: DevAccountProfile | null;
  readonly onboarded: boolean;
  readonly emailVerified: boolean;
  /** Seeded active sessions; empty for most accounts. */
  readonly devices: readonly DevAccountDevice[];
  /** Whether the seed leaves a pending email-verification dispatch for this account. */
  readonly pendingVerificationEmail: boolean;
}

/** Builds the fixed email for a dev-account key. */
const devEmail = (key: string): string => `${key}@${DEV_ACCOUNT_EMAIL_DOMAIN}`;

/** The dev accounts, in the order the cheat sheet lists them. */
export const DEV_ACCOUNTS: readonly DevAccount[] = [
  {
    key: 'new',
    email: devEmail('new'),
    username: 'dev_new',
    fullName: 'Dev New Member',
    shows: 'Just registered: not onboarded, no profile',
    profile: null,
    onboarded: false,
    emailVerified: true,
    devices: [],
    pendingVerificationEmail: false,
  },
  {
    key: 'onboarded',
    email: devEmail('onboarded'),
    username: 'dev_onboarded',
    fullName: 'Dev Onboarded Member',
    shows: 'Onboarded with a full profile',
    profile: { dateOfBirth: '1995-04-12', gender: Gender.FEMALE, heightCm: 165.5, weightKg: 61.2 },
    onboarded: true,
    emailVerified: true,
    devices: [],
    pendingVerificationEmail: false,
  },
  {
    key: 'skipped',
    email: devEmail('skipped'),
    username: 'dev_skipped',
    fullName: 'Dev Skipped Member',
    shows: 'Onboarded but skipped every question',
    profile: null,
    onboarded: true,
    emailVerified: true,
    devices: [],
    pendingVerificationEmail: false,
  },
  {
    key: 'unverified',
    email: devEmail('unverified'),
    username: 'dev_unverified',
    fullName: 'Dev Unverified Member',
    shows: 'Email not verified yet (a verification email is pending)',
    profile: null,
    onboarded: false,
    emailVerified: false,
    devices: [],
    pendingVerificationEmail: true,
  },
  {
    key: 'devices',
    email: devEmail('devices'),
    username: 'dev_devices',
    fullName: 'Dev Devices Member',
    shows: 'Signed in on three devices (session list, sign out others)',
    profile: { dateOfBirth: '1988-11-03', gender: Gender.MALE, heightCm: 182, weightKg: 84.7 },
    onboarded: true,
    emailVerified: true,
    devices: [
      { deviceName: 'Dev iPhone', deviceOs: 'iOS 19.1' },
      { deviceName: 'Dev Android', deviceOs: 'Android 16' },
      { deviceName: 'Dev iPad', deviceOs: 'iPadOS 19.1' },
    ],
    pendingVerificationEmail: false,
  },
];
