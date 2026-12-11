import type { NestExpressApplication } from '@nestjs/platform-express';
import request, { type Response } from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { expectErrorEnvelope, expectSuccessEnvelope } from '../utils/assertions';
import { registerAndLogin, type UserResponse } from '../utils/auth';
import { createTestApp, resetThrottling } from '../utils/create-test-app';
import { truncateAll } from '../utils/db';

interface ErrorDetail {
  field: string;
  code: string;
}

/** A calendar date `days` days from today in UTC, as `YYYY-MM-DD`. Never goes stale. */
const utcDay = (days = 0, years = 0): string => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear() + years, now.getUTCMonth(), now.getUTCDate() + days),
  )
    .toISOString()
    .slice(0, 10);
};

const FULL = { dateOfBirth: '2001-05-14', gender: 'MALE', heightCm: 178.5, weightKg: 72.3 };

describe('POST /api/v1/users/me/onboarding (002 US2)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await truncateAll(app);
    resetThrottling(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const submit = (token: string | undefined, body: object): Promise<Response> => {
    const req = request(app.getHttpServer()).post('/api/v1/users/me/onboarding');
    return (token ? req.set('Authorization', `Bearer ${token}`) : req).send(body).then((r) => r);
  };

  const me = async (token: string): Promise<UserResponse> =>
    expectSuccessEnvelope(
      await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${token}`),
    ) as UserResponse;

  const completedAt = async (userId: string): Promise<Date | null> =>
    (
      await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { onboardingCompletedAt: true },
      })
    ).onboardingCompletedAt;

  const details = (response: Response): ErrorDetail[] =>
    (response.body as { error: { details?: ErrorDetail[] } }).error.details ?? [];

  describe('success', () => {
    it('should save a full profile and mark onboarded, in the full envelope (US2-1)', async () => {
      const { tokens, user } = await registerAndLogin(app);

      const response = await submit(tokens.accessToken, FULL);

      const data = expectSuccessEnvelope(response, 200) as UserResponse;
      expect(data).toMatchObject({ id: user.id, isOnboarded: true, ...FULL });
      expect(data).not.toHaveProperty('onboardingCompletedAt');
      expect(await completedAt(user.id)).toBeInstanceOf(Date);
    });

    it('should save a partial profile and leave the rest null (US2-2)', async () => {
      const { tokens } = await registerAndLogin(app);

      const data = expectSuccessEnvelope(
        await submit(tokens.accessToken, { gender: 'FEMALE' }),
      ) as UserResponse;

      expect(data).toMatchObject({
        isOnboarded: true,
        gender: 'FEMALE',
        dateOfBirth: null,
        heightCm: null,
        weightKg: null,
      });
    });

    it('should accept a skip ({}) and mark onboarded with the profile unchanged (US2-3)', async () => {
      const { tokens } = await registerAndLogin(app);

      const data = expectSuccessEnvelope(await submit(tokens.accessToken, {})) as UserResponse;

      expect(data).toMatchObject({
        isOnboarded: true,
        dateOfBirth: null,
        gender: null,
        heightCm: null,
        weightKg: null,
      });
    });

    it('should keep a weight saved earlier when the member skips (US2-6)', async () => {
      const { tokens, user } = await registerAndLogin(app);
      await prisma.user.update({ where: { id: user.id }, data: { weightKg: 80.4 } });

      const data = expectSuccessEnvelope(await submit(tokens.accessToken, {})) as UserResponse;

      expect(data).toMatchObject({ isOnboarded: true, weightKg: 80.4 });
    });

    it('should clear a previously set field sent as null', async () => {
      const { tokens, user } = await registerAndLogin(app);
      await prisma.user.update({ where: { id: user.id }, data: { heightCm: 170 } });

      const data = expectSuccessEnvelope(
        await submit(tokens.accessToken, { heightCm: null }),
      ) as UserResponse;

      expect(data.heightCm).toBeNull();
    });

    it('should accept today as a date of birth (edge case)', async () => {
      const { tokens } = await registerAndLogin(app);

      const data = expectSuccessEnvelope(
        await submit(tokens.accessToken, { dateOfBirth: utcDay() }),
      ) as UserResponse;

      expect(data.dateOfBirth).toBe(utcDay());
    });
  });

  describe('idempotency and concurrency', () => {
    it('should give the same result on a retry and keep the first completion time (US2-4)', async () => {
      const { tokens, user } = await registerAndLogin(app);

      const first = expectSuccessEnvelope(await submit(tokens.accessToken, FULL));
      const firstCompletedAt = await completedAt(user.id);
      const second = expectSuccessEnvelope(await submit(tokens.accessToken, FULL));

      expect(second).toEqual(first);
      expect(await completedAt(user.id)).toEqual(firstCompletedAt);
    });

    it('should accept two concurrent submits and set the completion time once', async () => {
      const { tokens, user } = await registerAndLogin(app);

      const [a, b] = await Promise.all([
        submit(tokens.accessToken, { weightKg: 70 }),
        submit(tokens.accessToken, { weightKg: 71 }),
      ]);

      expect(a.status).toBe(200);
      expect(b.status).toBe(200);
      const once = await completedAt(user.id);
      expect(once).toBeInstanceOf(Date);
      expect([70, 71]).toContain((await me(tokens.accessToken)).weightKg);

      await submit(tokens.accessToken, {});
      expect(await completedAt(user.id)).toEqual(once);
    });
  });

  describe('validation (nothing is saved)', () => {
    it('should report both bad fields, save nothing and stay not onboarded (US2-5)', async () => {
      const { tokens } = await registerAndLogin(app);

      const response = await submit(tokens.accessToken, {
        heightCm: 300,
        gender: 'male',
        weightKg: 72.3,
      });

      expectErrorEnvelope(response, 400, 'VALIDATION_FAILED');
      expect(details(response)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'heightCm', code: 'FIELD_OUT_OF_RANGE' }),
          expect.objectContaining({ field: 'gender', code: 'FIELD_INVALID_OPTION' }),
        ]),
      );
      expect(details(response)).toHaveLength(2);
      expect(await me(tokens.accessToken)).toMatchObject({
        isOnboarded: false,
        weightKg: null,
        heightCm: null,
        gender: null,
      });
    });

    it.each([
      ['fullName', { fullName: 'New Name' }],
      ['email', { email: 'new@mail.com' }],
      ['username', { username: 'new_name' }],
      ['phone', { phone: '+201001234567' }],
      ['onboardingCompletedAt', { onboardingCompletedAt: '2026-01-01T00:00:00.000Z' }],
    ])('should reject %s with FIELD_NOT_ALLOWED', async (field, body) => {
      const { tokens } = await registerAndLogin(app);

      const response = await submit(tokens.accessToken, body);

      expectErrorEnvelope(response, 400, 'VALIDATION_FAILED');
      expect(details(response)).toEqual([
        expect.objectContaining({ field, code: 'FIELD_NOT_ALLOWED' }),
      ]);
    });

    it.each([
      ['heightCm', '180', 'FIELD_NOT_A_NUMBER'],
      ['weightKg', 180.25, 'FIELD_TOO_MANY_DECIMALS'],
      ['heightCm', 300, 'FIELD_OUT_OF_RANGE'],
      ['weightKg', 0, 'FIELD_OUT_OF_RANGE'],
      ['heightCm', -5, 'FIELD_OUT_OF_RANGE'],
      ['gender', 'male', 'FIELD_INVALID_OPTION'],
      ['dateOfBirth', '2001-02-30', 'FIELD_INVALID_FORMAT'],
      ['dateOfBirth', '2001-05-14T00:00:00.000Z', 'FIELD_INVALID_FORMAT'],
      ['dateOfBirth', utcDay(1), 'FIELD_DATE_IN_FUTURE'],
      ['dateOfBirth', utcDay(0, -121), 'FIELD_DATE_TOO_OLD'],
    ])('should reject %s = %j with %s', async (field, value, code) => {
      const { tokens } = await registerAndLogin(app);

      const response = await submit(tokens.accessToken, { [field]: value });

      expectErrorEnvelope(response, 400, 'VALIDATION_FAILED');
      expect(details(response)).toEqual([expect.objectContaining({ field, code })]);
      expect((await me(tokens.accessToken)).isOnboarded).toBe(false);
    });
  });

  describe('authentication', () => {
    it('should return AUTH_TOKEN_MISSING for a guest (US2-7)', async () => {
      expectErrorEnvelope(await submit(undefined, {}), 401, 'AUTH_TOKEN_MISSING');
    });

    it('should return AUTH_TOKEN_INVALID for a still-valid token of a deleted account', async () => {
      const { tokens, user } = await registerAndLogin(app);
      await prisma.user.delete({ where: { id: user.id } });

      expectErrorEnvelope(await submit(tokens.accessToken, {}), 401, 'AUTH_TOKEN_INVALID');
    });
  });
});
