import type { PrismaClient } from '../../src/generated/prisma/client';

/** Options for one seed run. */
export interface SeedOptions {
  /** "Now" for every time relative to the run (research D3); tests pass a fixed value. */
  now: Date;
}

/** What one run did, printed by the CLI (contracts/seed-cli.md step 7). */
export interface SeedSummary {
  /** Dev accounts restored to their documented state (always all of them). */
  devAccountsRestored: number;
  /** Sample members created by this run. */
  membersCreated: number;
  /** Sample members that already existed and were left untouched. */
  membersAlreadyPresent: number;
}

/**
 * Fills the database with the documented dev data (research D4).
 *
 * Placeholder written with the failing e2e suite (T006); implemented in T011.
 *
 * @throws Error always, until T011.
 */
export function seedDatabase(prisma: PrismaClient, options: SeedOptions): Promise<SeedSummary> {
  return Promise.reject(
    new Error(
      `seedDatabase is not implemented yet (T011); called for ${options.now.toISOString()} on ${typeof prisma}`,
    ),
  );
}
