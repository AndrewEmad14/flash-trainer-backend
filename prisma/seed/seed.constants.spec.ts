import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RETENTION } from '../../src/modules/auth/cleanup/auth-cleanup.task';
import { RegisterDto } from '../../src/modules/auth/dto/register.dto';
import { EMAIL_DISPATCH_LIMITS as emailDispatch } from '../../src/modules/auth/email-dispatch/email-dispatch.service';
import { LOGIN_FAILURE_POLICY as loginFailure } from '../../src/modules/auth/login-throttle/login-throttle.service';
import { PASSWORD_RESET_TTL_MS as passwordResetTtlMs } from '../../src/modules/auth/password-reset/password-reset.service';
import { PROFILE_LIMITS } from '../../src/modules/users/profile.constants';
import {
  SEED_LOGIN_ATTEMPT_FAILURES,
  SEED_MEMBER_AGE_YEARS,
  SEED_MEMBER_COUNT,
  SEED_REFERENCE_DATE,
  SEED_TIME_OFFSETS as T,
  seedMemberEmail,
  seedMemberUsername,
} from './seed.constants';

const members = Array.from({ length: SEED_MEMBER_COUNT }, (_, i) => i + 1);

describe('seed constants', () => {
  describe('sample member identities', () => {
    it('should number members from 01 to the count', () => {
      expect(seedMemberEmail(1)).toBe('member01@seed.flashtrainer.test');
      expect(seedMemberUsername(SEED_MEMBER_COUNT)).toBe(
        `seed_member_${String(SEED_MEMBER_COUNT)}`,
      );
    });

    it('should give every member a unique email and username', () => {
      expect(new Set(members.map(seedMemberEmail)).size).toBe(SEED_MEMBER_COUNT);
      expect(new Set(members.map(seedMemberUsername)).size).toBe(SEED_MEMBER_COUNT);
    });

    it.each(members)('member %i: email and username pass RegisterDto', async (n) => {
      const dto = plainToInstance(RegisterDto, {
        fullName: 'Seed Member',
        username: seedMemberUsername(n),
        email: seedMemberEmail(n),
        password: 'Passw0rdOnlyForThisTest',
        passwordConfirmation: 'Passw0rdOnlyForThisTest',
      });

      expect(await validate(dto)).toEqual([]);
    });
  });

  describe('ages', () => {
    it('should stay inside the date-of-birth rule, away from both boundaries', () => {
      expect(SEED_MEMBER_AGE_YEARS.min).toBeGreaterThan(0);
      expect(SEED_MEMBER_AGE_YEARS.max).toBeLessThan(PROFILE_LIMITS.dateOfBirthMaxAgeYears);
    });

    it('should use a reference date in the past, so no birth date is in the future', () => {
      expect(SEED_REFERENCE_DATE.getTime()).toBeLessThan(Date.now());
    });
  });

  describe('time offsets keep each row in its designed state', () => {
    it('should keep seeded sessions active', () => {
      expect(T.sessionExpiresInMs).toBeGreaterThan(0);
      expect(T.sessionLastUsedAgoMs).toBeGreaterThan(0);
    });

    it('should make the valid reset link still valid', () => {
      expect(T.resetValidCreatedAgoMs).toBeLessThan(passwordResetTtlMs);
    });

    it('should use the used reset link before it expired', () => {
      expect(T.resetUsedAfterMs).toBeLessThan(passwordResetTtlMs);
      expect(T.resetUsedAfterMs).toBeLessThan(T.resetUsedCreatedAgoMs);
    });

    it('should make the expired reset link expired, but not old enough for cleanup', () => {
      expect(T.resetExpiredCreatedAgoMs).toBeGreaterThan(passwordResetTtlMs);
      expect(T.resetExpiredCreatedAgoMs).toBeLessThan(RETENTION.passwordResetsMs);
      expect(T.resetUsedCreatedAgoMs).toBeLessThan(RETENTION.passwordResetsMs);
    });

    it('should leave seeded emails outside the resend gap and inside the 24-hour window', () => {
      expect(T.dispatchSentAgoMs).toBeGreaterThan(emailDispatch.minIntervalMs);
      expect(T.dispatchSentAgoMs).toBeLessThan(emailDispatch.windowMs);
      expect(T.dispatchSentAgoMs).toBeLessThan(RETENTION.emailDispatchesMs);
    });

    it('should keep the throttle row counting, below the lock threshold', () => {
      expect(T.loginAttemptWindowStartedAgoMs).toBeLessThan(loginFailure.windowMs);
      expect(SEED_LOGIN_ATTEMPT_FAILURES).toBeGreaterThan(0);
      expect(SEED_LOGIN_ATTEMPT_FAILURES).toBeLessThan(loginFailure.maxFailures);
    });
  });
});
