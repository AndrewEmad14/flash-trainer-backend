/** Shown when the database wasn't explicitly opted in (research D2a, contracts/seed-cli.md). */
export const SEED_NOT_ALLOWED_MESSAGE =
  'Refusing to seed: set ALLOW_DEV_SEED=true to allow seeding this database (dev only).';

/** Shown in production, even when opted in (constitution "Seed Data"). */
export const SEED_IN_PRODUCTION_MESSAGE =
  'Refusing to seed: NODE_ENV=production (constitution "Seed Data").';

/**
 * Decides whether the seed may run, before anything connects to the database (research D2a).
 * Seeding needs an explicit opt-in, `ALLOW_DEV_SEED` set to exactly `true`, so a database
 * nobody configured for seeding is never touched. Production is refused even when opted in.
 *
 * @param env - The environment to check, usually `process.env`.
 * @returns The reason to refuse, or `null` when seeding is allowed.
 */
export function seedRefusal(env: NodeJS.ProcessEnv): string | null {
  if (env.NODE_ENV === 'production') {
    return SEED_IN_PRODUCTION_MESSAGE;
  }
  if (env.ALLOW_DEV_SEED !== 'true') {
    return SEED_NOT_ALLOWED_MESSAGE;
  }
  return null;
}
