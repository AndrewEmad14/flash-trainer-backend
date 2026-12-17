import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from '../../../src/modules/auth/dto/login.dto';
import { DEV_ACCOUNTS } from '../../../src/dev/dev-accounts';
import { SEED_TIME_OFFSETS } from '../seed.constants';
import { buildAuthSession, SEED_DEVICES, type AuthSessionSeedInput } from './auth-session.factory';
import { resetFaker } from './faker';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2026-12-14T12:00:00.000Z');
const SAMPLE_SIZE = 100;

describe('buildAuthSession', () => {
  let sessions: AuthSessionSeedInput[];

  beforeAll(() => {
    resetFaker();
    sessions = Array.from({ length: SAMPLE_SIZE }, () => buildAuthSession(USER_ID, NOW));
  });

  it('should build active, unrevoked sessions for the given user', () => {
    for (const session of sessions) {
      expect(session.userId).toBe(USER_ID);
      expect(session.revokedAt).toBeNull();
      expect(new Date(session.expiresAt).getTime()).toBeGreaterThan(NOW.getTime());
    }
  });

  it('should set every time relative to now', () => {
    for (const session of sessions) {
      expect(NOW.getTime() - session.lastUsedAt.getTime()).toBe(
        SEED_TIME_OFFSETS.sessionLastUsedAgoMs,
      );
      expect(new Date(session.expiresAt).getTime() - NOW.getTime()).toBe(
        SEED_TIME_OFFSETS.sessionExpiresInMs,
      );
      expect(session.createdAt.getTime()).toBeLessThanOrEqual(session.lastUsedAt.getTime());
    }
  });

  it('should give each session a unique id and a 64-hex refresh hash', () => {
    expect(new Set(sessions.map((s) => s.id)).size).toBe(SAMPLE_SIZE);
    expect(new Set(sessions.map((s) => s.refreshTokenHash)).size).toBe(SAMPLE_SIZE);
    for (const { refreshTokenHash } of sessions) {
      expect(refreshTokenHash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it.each([...SEED_DEVICES, ...DEV_ACCOUNTS.flatMap((a) => a.devices)])(
    '$deviceName / $deviceOs: fits the sign-in device rules',
    async ({ deviceName, deviceOs }) => {
      const dto = plainToInstance(LoginDto, {
        identifier: 'someone',
        password: 'Passw0rdOnlyForThisTest',
        deviceName,
        deviceOs,
      });

      expect(await validate(dto)).toEqual([]);
    },
  );

  it('should build the same sessions after a reset (determinism)', () => {
    resetFaker();

    expect(Array.from({ length: SAMPLE_SIZE }, () => buildAuthSession(USER_ID, NOW))).toEqual(
      sessions,
    );
  });

  it('should let overrides replace any column, such as a dev account device', () => {
    resetFaker();

    expect(
      buildAuthSession(USER_ID, NOW, { deviceName: 'Dev iPhone', deviceOs: 'iOS 19.1' }),
    ).toMatchObject({ deviceName: 'Dev iPhone', deviceOs: 'iOS 19.1', userId: USER_ID });
  });
});
