import type { NestExpressApplication } from '@nestjs/platform-express';
import request, { type Response } from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { expectErrorEnvelope, expectSuccessEnvelope } from '../utils/assertions';
import { registerAndLogin, type UserResponse } from '../utils/auth';
import { createTestApp, resetThrottling } from '../utils/create-test-app';
import { truncateAll } from '../utils/db';
import { INVALID_PROFILE_VALUES } from '../utils/profile-cases';

interface ErrorDetail {
  field: string;
  code: string;
}

const SAVED = {
  dateOfBirth: new Date('2001-05-14T00:00:00.000Z'),
  gender: 'MALE',
  heightCm: 178.5,
  weightKg: 72.3,
} as const;

describe('PATCH /api/v1/users/me/profile (002 US3)', () => {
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

  const edit = (token: string | undefined, body: object): Promise<Response> => {
    const req = request(app.getHttpServer()).patch('/api/v1/users/me/profile');
    return (token ? req.set('Authorization', `Bearer ${token}`) : req).send(body).then((r) => r);
  };

  const me = async (token: string): Promise<UserResponse> =>
    expectSuccessEnvelope(
      await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${token}`),
    ) as UserResponse;

  const row = (id: string) =>
    prisma.user.findUniqueOrThrow({
      where: { id },
      select: { fullName: true, onboardingCompletedAt: true, updatedAt: true },
    });

  const details = (response: Response): ErrorDetail[] =>
    (response.body as { error: { details?: ErrorDetail[] } }).error.details ?? [];

  /** A member with every profile field saved. */
  const withProfile = async () => {
    const auth = await registerAndLogin(app);
    await prisma.user.update({ where: { id: auth.user.id }, data: SAVED });
    return auth;
  };

  describe('success', () => {
    it('should change only the weight and leave the rest unchanged, in the full envelope (US3-1)', async () => {
      const { tokens, user, payload } = await withProfile();

      const data = expectSuccessEnvelope(
        await edit(tokens.accessToken, { weightKg: 70 }),
      ) as UserResponse;

      expect(data).toMatchObject({
        id: user.id,
        fullName: payload.fullName,
        weightKg: 70,
        heightCm: 178.5,
        gender: 'MALE',
        dateOfBirth: '2001-05-14',
      });
    });

    it('should clear the height when sent as null (US3-2)', async () => {
      const { tokens } = await withProfile();

      const data = expectSuccessEnvelope(
        await edit(tokens.accessToken, { heightCm: null }),
      ) as UserResponse;

      expect(data).toMatchObject({ heightCm: null, weightKg: 72.3 });
    });

    it('should return the current account for {} without writing (US3-4, research P12)', async () => {
      const { tokens, user } = await withProfile();
      const before = await row(user.id);

      const data = expectSuccessEnvelope(await edit(tokens.accessToken, {})) as UserResponse;

      expect(data).toEqual(await me(tokens.accessToken));
      expect((await row(user.id)).updatedAt).toEqual(before.updatedAt);
    });

    it('should trim the full name (US3-5)', async () => {
      const { tokens, user } = await registerAndLogin(app);

      const data = expectSuccessEnvelope(
        await edit(tokens.accessToken, { fullName: '  Ahmed A. Ali  ' }),
      ) as UserResponse;

      expect(data.fullName).toBe('Ahmed A. Ali');
      expect((await row(user.id)).fullName).toBe('Ahmed A. Ali');
    });

    it('should accept a 100-character name, the registration limit (US3-5)', async () => {
      const { tokens } = await registerAndLogin(app);

      const data = expectSuccessEnvelope(
        await edit(tokens.accessToken, { fullName: 'a'.repeat(100) }),
      ) as UserResponse;

      expect(data.fullName).toHaveLength(100);
    });

    it('should save an edit but keep a not-onboarded member not onboarded (US3-6)', async () => {
      const { tokens, user } = await registerAndLogin(app);

      const data = expectSuccessEnvelope(
        await edit(tokens.accessToken, { gender: 'FEMALE' }),
      ) as UserResponse;

      expect(data).toMatchObject({ gender: 'FEMALE', isOnboarded: false });
      expect((await row(user.id)).onboardingCompletedAt).toBeNull();
    });

    it('should keep an onboarded member onboarded, with the completion time unchanged (US3-7)', async () => {
      const { tokens, user } = await registerAndLogin(app);
      const completedAt = new Date('2026-12-01T10:00:00.000Z');
      await prisma.user.update({
        where: { id: user.id },
        data: { onboardingCompletedAt: completedAt },
      });

      const data = expectSuccessEnvelope(
        await edit(tokens.accessToken, { heightCm: 180 }),
      ) as UserResponse;

      expect(data.isOnboarded).toBe(true);
      expect((await row(user.id)).onboardingCompletedAt).toEqual(completedAt);
    });
  });

  describe('full name rules (US3-3, US3-5)', () => {
    it.each([
      ['null', null, 'FIELD_NOT_CLEARABLE'],
      ['empty', '', 'FIELD_REQUIRED'],
      ['only spaces', '   ', 'FIELD_REQUIRED'],
      ['101 characters', 'a'.repeat(101), 'FIELD_TOO_LONG'],
    ])('should reject a %s name with %s and save nothing', async (_case, fullName, code) => {
      const { tokens, user, payload } = await withProfile();

      const response = await edit(tokens.accessToken, { fullName, weightKg: 70 });

      expectErrorEnvelope(response, 400, 'VALIDATION_FAILED');
      expect(details(response)).toEqual([expect.objectContaining({ field: 'fullName', code })]);
      expect((await row(user.id)).fullName).toBe(payload.fullName);
      expect((await me(tokens.accessToken)).weightKg).toBe(72.3);
    });
  });

  describe('validation (nothing is saved)', () => {
    it.each(['username', 'email', 'phone', 'onboardingCompletedAt', 'isOnboarded'])(
      'should reject %s with FIELD_NOT_ALLOWED (US3-8)',
      async (field) => {
        const { tokens } = await registerAndLogin(app);

        const response = await edit(tokens.accessToken, { [field]: 'x' });

        expectErrorEnvelope(response, 400, 'VALIDATION_FAILED');
        expect(details(response)).toEqual([
          expect.objectContaining({ field, code: 'FIELD_NOT_ALLOWED' }),
        ]);
      },
    );

    it.each(INVALID_PROFILE_VALUES)('should reject %s = %j with %s', async (field, value, code) => {
      const { tokens } = await withProfile();

      const response = await edit(tokens.accessToken, { [field]: value, fullName: 'New Name' });

      expectErrorEnvelope(response, 400, 'VALIDATION_FAILED');
      expect(details(response)).toEqual([expect.objectContaining({ field, code })]);
      expect((await me(tokens.accessToken)).fullName).not.toBe('New Name');
    });
  });

  describe('authentication', () => {
    it('should return AUTH_TOKEN_MISSING for a guest', async () => {
      expectErrorEnvelope(await edit(undefined, {}), 401, 'AUTH_TOKEN_MISSING');
    });

    it('should return AUTH_TOKEN_INVALID for a still-valid token of a deleted account', async () => {
      const { tokens, user } = await registerAndLogin(app);
      await prisma.user.delete({ where: { id: user.id } });

      expectErrorEnvelope(await edit(tokens.accessToken, {}), 401, 'AUTH_TOKEN_INVALID');
      expectErrorEnvelope(
        await edit(tokens.accessToken, { weightKg: 70 }),
        401,
        'AUTH_TOKEN_INVALID',
      );
    });
  });
});
