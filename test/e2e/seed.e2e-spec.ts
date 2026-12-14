import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import request from 'supertest';
import { seedDatabase } from '../../prisma/seed/seed';
import {
  SEED_LOGIN_ATTEMPT_FAILURES,
  SEED_MEMBER_COUNT,
  seedMemberEmail,
  seedMemberUsername,
} from '../../prisma/seed/seed.constants';
import { DEV_ACCOUNT_PASSWORD, DEV_ACCOUNTS, type DevAccount } from '../../src/dev/dev-accounts';
import { RegisterDto } from '../../src/modules/auth/dto/register.dto';
import { UpdateProfileDto } from '../../src/modules/users/dto/update-profile.dto';
import type { User } from '../../src/generated/prisma/client';
import { PrismaService } from '../../src/prisma/prisma.service';
import { login, registerAndLogin, type AuthResult, type UserResponse } from '../utils/auth';
import { createTestApp, resetThrottling } from '../utils/create-test-app';
import { truncateAll } from '../utils/db';

const REPO_ROOT = resolve(__dirname, '../..');
const HEX_64 = /^[0-9a-f]{64}$/;

/** Validates like the global ValidationPipe; returns `property: rule` failures. */
const failures = async (cls: new () => object, input: object): Promise<string[]> => {
  const errors = await validate(plainToInstance(cls, input), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.flatMap((e) => Object.keys(e.constraints ?? {}).map((r) => `${e.property}: ${r}`));
};

/** The profile columns in the shape the API accepts, leaving out empty ones. */
const profileOf = (user: User): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries({
      dateOfBirth: user.dateOfBirth?.toISOString().slice(0, 10),
      gender: user.gender,
      heightCm: user.heightCm?.toNumber(),
      weightKg: user.weightKg?.toNumber(),
    }).filter(([, value]) => value !== null && value !== undefined),
  );

/** Runs the real seed CLI (`tsx prisma/seed/index.ts`) with the given environment changes. */
const runSeedCli = (env: Record<string, string | undefined>) => {
  const result = spawnSync(
    resolve(REPO_ROOT, 'node_modules/.bin/tsx'),
    [resolve(REPO_ROOT, 'prisma/seed/index.ts')],
    { cwd: REPO_ROOT, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60_000 },
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
};

/**
 * Seed data (spec US1, research D9). Calls the seed function directly with a fixed "now", runs
 * the CLI as a child process for the guard, and signs in through the real API.
 */
describe('seed (003 US1)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const now = new Date();

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await truncateAll(app);
    resetThrottling(app);
  });

  afterAll(async () => {
    await truncateAll(app);
    await app.close();
  });

  const userByEmail = (email: string): Promise<User> =>
    prisma.user.findUniqueOrThrow({ where: { email } });

  const signIn = async (identifier: string, deviceName = 'Seed Test Laptop') => {
    const response = await login(app, {
      identifier,
      password: DEV_ACCOUNT_PASSWORD,
      deviceName,
      deviceOs: 'macOS 26',
    });
    return { response, result: (response.body as { data?: AuthResult }).data };
  };

  /** Every table, ordered, without the values research D3 allows to differ. */
  const snapshot = async () => {
    const [users, sessions, resets, dispatches, attempts] = await Promise.all([
      prisma.user.findMany({
        orderBy: { id: 'asc' },
        omit: { passwordHash: true, updatedAt: true },
      }),
      prisma.authSession.findMany({ orderBy: { id: 'asc' } }),
      prisma.passwordReset.findMany({ orderBy: { id: 'asc' } }),
      prisma.emailDispatch.findMany({ orderBy: { id: 'asc' } }),
      prisma.loginAttempt.findMany({ orderBy: { throttleKey: 'asc' } }),
    ]);
    return JSON.parse(JSON.stringify({ users, sessions, resets, dispatches, attempts })) as unknown;
  };

  describe('a fresh database', () => {
    beforeEach(async () => {
      await seedDatabase(prisma, { now });
    });

    it('should put sample rows in every table', async () => {
      expect(await prisma.user.count()).toBe(DEV_ACCOUNTS.length + SEED_MEMBER_COUNT);
      expect(await prisma.authSession.count()).toBeGreaterThan(0);
      expect(await prisma.passwordReset.count()).toBeGreaterThan(0);
      expect(await prisma.emailDispatch.count()).toBeGreaterThan(0);
      expect(await prisma.loginAttempt.count()).toBeGreaterThan(0);
    });

    it.each(DEV_ACCOUNTS)('$key: stored exactly as documented', async (account: DevAccount) => {
      const user = await userByEmail(account.email);

      expect(user).toMatchObject({ username: account.username, fullName: account.fullName });
      expect(user.emailVerifiedAt !== null).toBe(account.emailVerified);
      expect(user.onboardingCompletedAt !== null).toBe(account.onboarded);
      expect(profileOf(user)).toEqual(account.profile ?? {});

      const sessions = await prisma.authSession.findMany({
        where: { userId: user.id, revokedAt: null, expiresAt: { gt: now } },
      });
      expect(sessions.map((s) => s.deviceName).sort()).toEqual(
        account.devices.map((d) => d.deviceName).sort(),
      );

      const pendingVerification = await prisma.emailDispatch.count({
        where: { userId: user.id, type: 'VERIFY_EMAIL' },
      });
      expect(pendingVerification).toBe(account.pendingVerificationEmail ? 1 : 0);
    });

    it.each(DEV_ACCOUNTS)(
      '$key: signs in with the shared password and the API shows its state',
      async (account: DevAccount) => {
        const byEmail = await signIn(account.email);
        const byUsername = await signIn(account.username);

        expect(byEmail.response.status).toBe(200);
        expect(byUsername.response.status).toBe(200);

        const me = await request(app.getHttpServer())
          .get('/api/v1/users/me')
          .set('Authorization', `Bearer ${String(byEmail.result?.tokens.accessToken)}`);
        const shown = (me.body as { data: UserResponse }).data;

        expect(me.status).toBe(200);
        expect(shown).toMatchObject({
          isOnboarded: account.onboarded,
          isEmailVerified: account.emailVerified,
          dateOfBirth: account.profile?.dateOfBirth ?? null,
          gender: account.profile?.gender ?? null,
          heightCm: account.profile?.heightCm ?? null,
          weightKg: account.profile?.weightKg ?? null,
        });
      },
    );

    it('should create the numbered sample members', async () => {
      const members = await prisma.user.findMany({
        where: { email: { endsWith: '@seed.flashtrainer.test' } },
        orderBy: { email: 'asc' },
      });

      expect(members.map((m) => m.email)).toEqual(
        Array.from({ length: SEED_MEMBER_COUNT }, (_, i) => seedMemberEmail(i + 1)),
      );
      expect(members.map((m) => m.username)).toEqual(
        Array.from({ length: SEED_MEMBER_COUNT }, (_, i) => seedMemberUsername(i + 1)),
      );
    });

    it('should seed one valid, one used and one expired reset link', async () => {
      const resets = await prisma.passwordReset.findMany();

      expect(resets.filter((r) => r.usedAt === null && r.expiresAt > now)).not.toHaveLength(0);
      expect(resets.filter((r) => r.usedAt !== null)).not.toHaveLength(0);
      expect(resets.filter((r) => r.usedAt === null && r.expiresAt <= now)).not.toHaveLength(0);
    });

    it('should seed a counting, unlocked throttle row for an unknown identifier only', async () => {
      const attempts = await prisma.loginAttempt.findMany();

      expect(attempts).toHaveLength(1);
      expect(attempts[0]).toMatchObject({
        failedCount: SEED_LOGIN_ATTEMPT_FAILURES,
        lockedUntil: null,
      });
      expect(attempts[0]?.throttleKey.startsWith('ident:')).toBe(true);
    });

    it('should only store values the API itself would accept (FR-008)', async () => {
      const users = await prisma.user.findMany();

      for (const user of users) {
        const identity = {
          fullName: user.fullName,
          username: user.username,
          email: user.email,
          password: DEV_ACCOUNT_PASSWORD,
          passwordConfirmation: DEV_ACCOUNT_PASSWORD,
        };
        expect({ email: user.email, failed: await failures(RegisterDto, identity) }).toEqual({
          email: user.email,
          failed: [],
        });
        expect({
          email: user.email,
          failed: await failures(UpdateProfileDto, profileOf(user)),
        }).toEqual({ email: user.email, failed: [] });
      }

      const sessions = await prisma.authSession.findMany();
      const resets = await prisma.passwordReset.findMany();
      for (const hash of [
        ...sessions.map((s) => s.refreshTokenHash),
        ...resets.map((r) => r.tokenHash),
      ]) {
        expect(hash).toMatch(HEX_64);
      }
    });
  });

  it('should produce identical data on an emptied database (determinism, SC-003)', async () => {
    await seedDatabase(prisma, { now });
    const first = await snapshot();

    await truncateAll(app);
    await seedDatabase(prisma, { now });

    expect(await snapshot()).toEqual(first);
  });

  it('should restore dev accounts on a rerun and leave everything else alone (FR-006, FR-007)', async () => {
    const first = await seedDatabase(prisma, { now });
    expect(first).toEqual({
      devAccountsRestored: DEV_ACCOUNTS.length,
      membersCreated: SEED_MEMBER_COUNT,
      membersAlreadyPresent: 0,
    });

    const newAccount = await userByEmail(DEV_ACCOUNTS[0]?.email ?? '');
    const onboarded = await userByEmail(DEV_ACCOUNTS[1]?.email ?? '');
    const devices = await userByEmail(DEV_ACCOUNTS[4]?.email ?? '');
    const member = await userByEmail(seedMemberEmail(1));
    const seededSessionIds = (
      await prisma.authSession.findMany({ where: { userId: devices.id }, select: { id: true } })
    ).map((s) => s.id);

    // Change dev accounts the way testers do.
    await prisma.user.update({
      where: { id: newAccount.id },
      data: { onboardingCompletedAt: now, weightKg: 70 },
    });
    await prisma.user.update({ where: { id: onboarded.id }, data: { weightKg: 99.9 } });
    await prisma.authSession.update({
      where: { id: seededSessionIds[0] ?? '' },
      data: { revokedAt: now },
    });
    await prisma.loginAttempt.create({
      data: {
        throttleKey: `user:${onboarded.id}`,
        failedCount: 5,
        windowStartedAt: now,
        lockedUntil: new Date(now.getTime() + 15 * 60_000),
      },
    });

    // Data the seed didn't create: a hand-made account, a changed member, a real session.
    const handMade = await registerAndLogin(app);
    await prisma.user.update({ where: { id: member.id }, data: { weightKg: 77.7 } });
    const real = await signIn(DEV_ACCOUNTS[4]?.email ?? '', 'Real Laptop');
    expect(real.response.status).toBe(200);
    const memberBefore = await userByEmail(member.email);

    const second = await seedDatabase(prisma, { now });

    expect(second).toEqual({
      devAccountsRestored: DEV_ACCOUNTS.length,
      membersCreated: 0,
      membersAlreadyPresent: SEED_MEMBER_COUNT,
    });

    // Dev accounts are back to their documented state.
    const newAfter = await userByEmail(newAccount.email);
    expect(newAfter.onboardingCompletedAt).toBeNull();
    expect(newAfter.weightKg).toBeNull();
    expect((await userByEmail(onboarded.email)).weightKg?.toNumber()).toBe(
      DEV_ACCOUNTS[1]?.profile?.weightKg,
    );
    const seededAfter = await prisma.authSession.findMany({
      where: { id: { in: seededSessionIds } },
    });
    expect(seededAfter).toHaveLength(seededSessionIds.length);
    expect(seededAfter.every((s) => s.revokedAt === null)).toBe(true);
    expect(
      await prisma.loginAttempt.count({ where: { throttleKey: `user:${onboarded.id}` } }),
    ).toBe(0);
    expect((await signIn(onboarded.email)).response.status).toBe(200);

    // Everything else is untouched.
    expect(await prisma.user.count({ where: { id: handMade.user.id } })).toBe(1);
    expect(await userByEmail(member.email)).toEqual(memberBefore);
    expect(
      await prisma.authSession.count({
        where: { userId: devices.id, deviceName: 'Real Laptop', revokedAt: null },
      }),
    ).toBe(1);

    // No duplicates: the two runs and the hand-made account, nothing more.
    expect(await prisma.user.count()).toBe(DEV_ACCOUNTS.length + SEED_MEMBER_COUNT + 1);
  });

  describe('the CLI guard (FR-009, research D2a)', () => {
    it.each([
      ['missing', undefined],
      ['not exactly "true"', 'TRUE'],
    ])('should refuse when ALLOW_DEV_SEED is %s, without touching the database', (_case, value) => {
      const run = runSeedCli({ ALLOW_DEV_SEED: value, NODE_ENV: 'development' });

      expect(run.status).toBe(1);
      expect(run.stderr).toContain(
        'Refusing to seed: set ALLOW_DEV_SEED=true to allow seeding this database (dev only).',
      );
    });

    it('should refuse in production even when allowed', () => {
      const run = runSeedCli({ ALLOW_DEV_SEED: 'true', NODE_ENV: 'production' });

      expect(run.status).toBe(1);
      expect(run.stderr).toContain(
        'Refusing to seed: NODE_ENV=production (constitution "Seed Data").',
      );
    });

    it('should leave the database empty after refusing', async () => {
      runSeedCli({ ALLOW_DEV_SEED: undefined });
      runSeedCli({ ALLOW_DEV_SEED: 'true', NODE_ENV: 'production' });

      expect(await prisma.user.count()).toBe(0);
    });

    it('should seed when allowed, and never print a hash', async () => {
      const run = runSeedCli({ ALLOW_DEV_SEED: 'true', NODE_ENV: 'development' });

      expect({ status: run.status, stderr: run.stderr }).toEqual({ status: 0, stderr: '' });
      expect(run.stdout).toContain('dev accounts');
      expect(run.stdout).not.toMatch(/\$argon2|[0-9a-f]{64}/);
      expect(await prisma.user.count()).toBe(DEV_ACCOUNTS.length + SEED_MEMBER_COUNT);
    });
  });

  it('should list every dev account in the seed README exactly as defined (FR-011)', () => {
    const readme = readFileSync(resolve(REPO_ROOT, 'prisma/seed/README.md'), 'utf8');

    expect(readme).toContain(DEV_ACCOUNT_PASSWORD);
    for (const account of DEV_ACCOUNTS) {
      const row = readme.split('\n').find((line) => line.includes(`\`${account.email}\``));
      expect({ key: account.key, row }).toEqual({
        key: account.key,
        row: expect.stringContaining(`\`${account.username}\``),
      });
    }
  });
});
