import { DEV_ACCOUNTS } from '../../src/dev/dev-accounts';
import { buildSeedPlan, type SeededAccount, type SeedPlan } from './seed-plan';
import { SEED_MEMBER_COUNT, seedMemberEmail } from './seed.constants';

const HASH = '$argon2id$v=19$m=19456,t=2,p=1$test$test';
const NOW = new Date('2026-12-14T12:00:00.000Z');
const PROFILE = ['dateOfBirth', 'gender', 'heightCm', 'weightKg'] as const;

const answered = ({ user }: SeededAccount): number =>
  PROFILE.filter((field) => user[field] !== null && user[field] !== undefined).length;

describe('buildSeedPlan', () => {
  let plan: SeedPlan;

  beforeAll(() => {
    plan = buildSeedPlan(HASH, NOW);
  });

  it('should plan every dev account, every member, three reset links and one throttle row', () => {
    expect(plan.devAccounts.map((a) => a.user.email)).toEqual(DEV_ACCOUNTS.map((a) => a.email));
    expect(plan.members.map((m) => m.user.email)).toEqual(
      Array.from({ length: SEED_MEMBER_COUNT }, (_, i) => seedMemberEmail(i + 1)),
    );
    expect(plan.resets).toHaveLength(3);
    expect(plan.loginAttempts).toHaveLength(1);
  });

  it('should build the same plan every time, whatever ran before (determinism)', () => {
    expect(buildSeedPlan(HASH, NOW)).toEqual(plan);
  });

  it('should give every row its own id', () => {
    const accounts = [...plan.devAccounts, ...plan.members];
    const ids = [
      ...accounts.map((a) => a.user.id),
      ...accounts.flatMap((a) => a.sessions.map((s) => s.id)),
      ...accounts.flatMap((a) => a.dispatches.map((d) => d.id)),
      ...plan.resets.map((r) => r.reset.id),
    ];

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('should attach every session and email to its own user', () => {
    for (const { user, sessions, dispatches } of [...plan.devAccounts, ...plan.members]) {
      for (const row of [...sessions, ...dispatches]) {
        expect(row.userId).toBe(user.id);
      }
    }
  });

  it('should attach the valid, used and expired links to members 01–03', () => {
    expect(plan.resets.map((r) => r.memberEmail)).toEqual([1, 2, 3].map(seedMemberEmail));
    plan.resets.forEach(({ reset }, i) => {
      expect(reset.userId).toBe(plan.members[i]?.user.id);
    });
  });

  describe('sample member mix (data-model.md "Sample members")', () => {
    it('should onboard some members but not all', () => {
      const onboarded = plan.members.filter((m) => m.user.onboardingCompletedAt !== null).length;

      expect(onboarded).toBeGreaterThan(0);
      expect(onboarded).toBeLessThan(SEED_MEMBER_COUNT);
    });

    it('should leave members who never onboarded with an empty profile', () => {
      for (const member of plan.members.filter((m) => m.user.onboardingCompletedAt === null)) {
        expect(answered(member)).toBe(0);
      }
    });

    it('should give onboarded members profiles that are not all complete', () => {
      const counts = plan.members
        .filter((m) => m.user.onboardingCompletedAt !== null)
        .map(answered);

      expect(counts).toContain(PROFILE.length);
      expect(Math.min(...counts)).toBeLessThan(PROFILE.length);
    });

    it('should leave some members unverified, each with a pending verification email', () => {
      const unverified = plan.members.filter((m) => m.user.emailVerifiedAt === null);

      expect(unverified.length).toBeGreaterThan(0);
      for (const member of unverified) {
        expect(member.dispatches.map((d) => d.type)).toContain('VERIFY_EMAIL');
      }
    });

    it('should sign some members in on 1–2 devices', () => {
      const counts = plan.members.map((m) => m.sessions.length);

      expect(counts.some((n) => n > 0)).toBe(true);
      expect(Math.max(...counts)).toBeLessThanOrEqual(2);
    });

    it('should record a reset email for some members', () => {
      expect(plan.members.some((m) => m.dispatches.some((d) => d.type === 'RESET_PASSWORD'))).toBe(
        true,
      );
    });
  });
});
