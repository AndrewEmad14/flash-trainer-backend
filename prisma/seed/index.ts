/* eslint-disable no-console -- the seed CLI reports to the terminal (contracts/seed-cli.md). */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { seedDatabase } from './seed';
import { seedRefusal } from './seed-guard';

/** Prisma's code for "the table does not exist": migrations haven't been applied. */
const TABLE_MISSING = 'P2021';

/** Error codes that mean the database couldn't be reached at all. */
const CONNECTION_FAILED = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'P1001']);

/** The error's code, e.g. `P2021` or `ECONNREFUSED`, when it has one. */
const codeOf = (error: unknown): string | undefined =>
  error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;

/**
 * Seed CLI, run by `prisma db seed` (`pnpm db:seed`), which loads `.env` through
 * `prisma.config.ts`. This file doesn't load `.env` itself: the opt-in must come from the
 * environment the command was given (research D2a).
 *
 * Exits 0 after printing a summary, or 1 with the reason (contracts/seed-cli.md).
 */
async function main(): Promise<number> {
  const refusal = seedRefusal(process.env);
  if (refusal) {
    console.error(refusal);
    return 1;
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('Refusing to seed: DATABASE_URL is not set.');
    return 1;
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const summary = await seedDatabase(prisma, { now: new Date() });
    console.info(`dev accounts: ${summary.devAccountsRestored} restored`);
    console.info(
      `members: ${summary.membersCreated} created, ${summary.membersAlreadyPresent} already present`,
    );
    console.info('extras: reset links and throttle row added if missing');
    return 0;
  } catch (error: unknown) {
    const code = codeOf(error);
    console.error(
      `Seeding failed${code ? ` (${code})` : ''}:`,
      error instanceof Error ? error.message : error,
    );
    if (code === TABLE_MISSING) {
      console.error('Run "pnpm prisma:deploy" (or prisma migrate dev) first.');
    } else if (code !== undefined && CONNECTION_FAILED.has(code)) {
      console.error('Could not reach the database: is it running, and is DATABASE_URL right?');
    }
    return 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main().then((code) => {
  process.exitCode = code;
});
