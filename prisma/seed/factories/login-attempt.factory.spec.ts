import type { LoginAttemptsRepository } from '../../../src/modules/auth/login-throttle/login-attempts.repository';
import {
  LOGIN_FAILURE_POLICY,
  LoginThrottleService,
} from '../../../src/modules/auth/login-throttle/login-throttle.service';
import { resetFaker } from './faker';
import { buildLoginAttempt } from './login-attempt.factory';

const NOW = new Date('2026-12-14T12:00:00.000Z');

describe('buildLoginAttempt', () => {
  beforeEach(() => {
    resetFaker();
  });

  it('should use the exact key the API builds for an unknown identifier', () => {
    const { throttleKey } = buildLoginAttempt(NOW);
    const identifier = throttleKey.replace(/^ident:/, '');
    const api = new LoginThrottleService({} as LoginAttemptsRepository);

    expect(throttleKey.startsWith('ident:')).toBe(true);
    expect(api.keyFor(null, identifier)).toBe(throttleKey);
  });

  it('should use an identifier no seeded account has', () => {
    expect(buildLoginAttempt(NOW).throttleKey).toMatch(
      /^ident:ghost_[a-z0-9]{8}@seed\.flashtrainer\.test$/,
    );
  });

  it('should be counting inside an open window, below the lock threshold, and unlocked', () => {
    const attempt = buildLoginAttempt(NOW);
    const windowStartedAt = attempt.windowStartedAt as Date;

    expect(attempt.lockedUntil).toBeNull();
    expect(attempt.failedCount).toBeGreaterThan(0);
    expect(attempt.failedCount).toBeLessThan(LOGIN_FAILURE_POLICY.maxFailures);
    expect(NOW.getTime() - windowStartedAt.getTime()).toBeLessThan(LOGIN_FAILURE_POLICY.windowMs);
  });

  it('should build the same row after a reset (determinism)', () => {
    const first = buildLoginAttempt(NOW);

    resetFaker();

    expect(buildLoginAttempt(NOW)).toEqual(first);
  });
});
