import { RETENTION } from '../../../src/modules/auth/cleanup/auth-cleanup.task';
import { resetFaker } from './faker';
import { buildPasswordReset, type PasswordResetState } from './password-reset.factory';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2026-12-14T12:00:00.000Z');
const STATES: PasswordResetState[] = ['valid', 'used', 'expired'];

describe('buildPasswordReset', () => {
  beforeEach(() => {
    resetFaker();
  });

  it('should build a link that can still be used', () => {
    const link = buildPasswordReset(USER_ID, NOW, 'valid');

    expect(link.usedAt).toBeNull();
    expect(link.expiresAt.getTime()).toBeGreaterThan(NOW.getTime());
  });

  it('should build a link that was used before it expired', () => {
    const link = buildPasswordReset(USER_ID, NOW, 'used');
    const usedAt = link.usedAt as Date;

    expect(usedAt).toBeInstanceOf(Date);
    expect(usedAt.getTime()).toBeGreaterThan(link.createdAt.getTime());
    expect(usedAt.getTime()).toBeLessThan(link.expiresAt.getTime());
    expect(usedAt.getTime()).toBeLessThan(NOW.getTime());
  });

  it('should build a link that expired without being used', () => {
    const link = buildPasswordReset(USER_ID, NOW, 'expired');

    expect(link.usedAt).toBeNull();
    expect(link.expiresAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
  });

  it.each(STATES)('%s: belongs to the user, has a 64-hex hash, survives cleanup', (state) => {
    const link = buildPasswordReset(USER_ID, NOW, state);

    expect(link.userId).toBe(USER_ID);
    expect(link.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(NOW.getTime() - link.createdAt.getTime()).toBeLessThan(RETENTION.passwordResetsMs);
  });

  it('should build the same links after a reset (determinism)', () => {
    const first = STATES.map((state) => buildPasswordReset(USER_ID, NOW, state));

    resetFaker();

    expect(STATES.map((state) => buildPasswordReset(USER_ID, NOW, state))).toEqual(first);
  });
});
