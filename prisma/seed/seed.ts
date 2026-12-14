import type { Prisma, PrismaClient } from '../../src/generated/prisma/client';
import { DEV_ACCOUNT_PASSWORD } from '../../src/dev/dev-accounts';
import { PasswordHasherService } from '../../src/modules/auth/passwords/password-hasher.service';
import { buildSeedPlan, type SeededAccount } from './seed-plan';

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
 * Puts one dev account back exactly as documented, in one transaction (research D4): upsert
 * the user by email, recreate its seeded sessions and emails by their fixed ids, and delete its
 * sign-in throttle row so a locked account is unlocked. Rows the seed didn't create, such as a
 * real sign-in, aren't touched.
 */
async function restoreDevAccount(prisma: PrismaClient, account: SeededAccount): Promise<void> {
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const { id: userId } = await tx.user.upsert({
      where: { email: account.user.email },
      create: account.user,
      // Every column back to its documented value; the existing id is kept.
      update: { ...account.user, id: undefined },
      select: { id: true },
    });
    await tx.authSession.deleteMany({ where: { id: { in: account.sessions.map((s) => s.id) } } });
    await tx.emailDispatch.deleteMany({
      where: { id: { in: account.dispatches.map((d) => d.id) } },
    });
    await tx.authSession.createMany({ data: account.sessions.map((s) => ({ ...s, userId })) });
    await tx.emailDispatch.createMany({ data: account.dispatches.map((d) => ({ ...d, userId })) });
    await tx.loginAttempt.deleteMany({ where: { throttleKey: `user:${userId}` } });
  });
}

/**
 * Creates a sample member with its sessions and emails, unless a user with that email exists:
 * then nothing about the member is changed (FR-007).
 *
 * @returns `true` if the member was created.
 */
async function createMemberIfMissing(
  prisma: PrismaClient,
  member: SeededAccount,
): Promise<boolean> {
  const existing = await prisma.user.findUnique({
    where: { email: member.user.email },
    select: { id: true },
  });
  if (existing) {
    return false;
  }
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.user.create({ data: member.user });
    await tx.authSession.createMany({ data: member.sessions });
    await tx.emailDispatch.createMany({ data: member.dispatches });
  });
  return true;
}

/**
 * Fills the database with the documented dev data (research D4, contracts/seed-cli.md steps
 * 2–6). Safe to rerun: dev accounts are restored, missing members and extra rows are created,
 * and nothing the seed didn't create is changed.
 *
 * @param prisma - A connected client for the database to seed.
 * @param options - `now` for every relative time.
 * @returns How many dev accounts were restored and members created or left alone.
 * @throws Prisma errors (missing tables, connection, constraint) unchanged; each account's
 *   writes are all-or-nothing.
 */
export async function seedDatabase(
  prisma: PrismaClient,
  { now }: SeedOptions,
): Promise<SeedSummary> {
  // argon2 is slow on purpose: hash the shared password once, not once per user.
  const passwordHash = await new PasswordHasherService().hash(DEV_ACCOUNT_PASSWORD);
  const plan = buildSeedPlan(passwordHash, now);

  for (const account of plan.devAccounts) {
    await restoreDevAccount(prisma, account);
  }

  let membersCreated = 0;
  for (const member of plan.members) {
    if (await createMemberIfMissing(prisma, member)) {
      membersCreated += 1;
    }
  }

  // Extra rows: added if missing, attached to the member's actual id.
  const memberIds = new Map(
    (
      await prisma.user.findMany({
        where: { email: { in: plan.resets.map((r) => r.memberEmail) } },
        select: { id: true, email: true },
      })
    ).map((u) => [u.email, u.id]),
  );
  await prisma.passwordReset.createMany({
    data: plan.resets.flatMap(({ memberEmail, reset }) => {
      const userId = memberIds.get(memberEmail);
      return userId ? [{ ...reset, userId }] : [];
    }),
    skipDuplicates: true,
  });
  await prisma.loginAttempt.createMany({ data: plan.loginAttempts, skipDuplicates: true });

  return {
    devAccountsRestored: plan.devAccounts.length,
    membersCreated,
    membersAlreadyPresent: plan.members.length - membersCreated,
  };
}
