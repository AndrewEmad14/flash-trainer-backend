import { RETENTION } from '../../../src/modules/auth/cleanup/auth-cleanup.task';
import { EMAIL_DISPATCH_LIMITS } from '../../../src/modules/auth/email-dispatch/email-dispatch.service';
import { buildEmailDispatch } from './email-dispatch.factory';
import { resetFaker } from './faker';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2026-12-14T12:00:00.000Z');

describe('buildEmailDispatch', () => {
  beforeEach(() => {
    resetFaker();
  });

  it.each(['VERIFY_EMAIL', 'RESET_PASSWORD'] as const)(
    '%s: records the email for the user',
    (type) => {
      expect(buildEmailDispatch(USER_ID, NOW, type)).toMatchObject({ userId: USER_ID, type });
    },
  );

  it('should be old enough to resend at once, but still count today and survive cleanup', () => {
    const age =
      NOW.getTime() - buildEmailDispatch(USER_ID, NOW, 'VERIFY_EMAIL').createdAt.getTime();

    expect(age).toBeGreaterThan(EMAIL_DISPATCH_LIMITS.minIntervalMs);
    expect(age).toBeLessThan(EMAIL_DISPATCH_LIMITS.windowMs);
    expect(age).toBeLessThan(RETENTION.emailDispatchesMs);
  });

  it('should build the same rows after a reset (determinism)', () => {
    const first = buildEmailDispatch(USER_ID, NOW, 'RESET_PASSWORD');

    resetFaker();

    expect(buildEmailDispatch(USER_ID, NOW, 'RESET_PASSWORD')).toEqual(first);
  });
});
