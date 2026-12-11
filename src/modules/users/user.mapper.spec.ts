import { Prisma, type User } from '../../generated/prisma/client';
import { toUserResponse } from './user.mapper';

const user = (overrides: Partial<User> = {}): User => ({
  id: 'u-1',
  fullName: 'Ahmed Ali',
  username: 'Ahmed_A',
  email: 'ahmed@mail.com',
  emailVerifiedAt: null,
  phone: null,
  passwordHash: '$argon2id$secret',
  dateOfBirth: null,
  gender: null,
  heightCm: null,
  weightKg: null,
  onboardingCompletedAt: null,
  createdAt: new Date('2026-11-25T10:15:00.000Z'),
  updatedAt: new Date('2026-11-25T10:15:00.000Z'),
  ...overrides,
});

describe('toUserResponse', () => {
  it('should map public fields and never include the password hash', () => {
    expect(toUserResponse(user())).toEqual({
      id: 'u-1',
      fullName: 'Ahmed Ali',
      username: 'Ahmed_A',
      email: 'ahmed@mail.com',
      isEmailVerified: false,
      phone: null,
      createdAt: '2026-11-25T10:15:00.000Z',
      isOnboarded: false,
      dateOfBirth: null,
      gender: null,
      heightCm: null,
      weightKg: null,
    });
  });

  it('should report a verified email and keep the phone', () => {
    const mapped = toUserResponse(
      user({ emailVerifiedAt: new Date('2026-11-26T00:00:00Z'), phone: '+201001234567' }),
    );

    expect(mapped.isEmailVerified).toBe(true);
    expect(mapped.phone).toBe('+201001234567');
  });

  describe('002 profile fields (data-model.md "Response mapping")', () => {
    const full = user({
      onboardingCompletedAt: new Date('2026-12-01T10:00:00.000Z'),
      dateOfBirth: new Date('2001-05-14T00:00:00.000Z'),
      gender: 'PREFER_NOT_TO_SAY',
      heightCm: new Prisma.Decimal('178.5'),
      weightKg: new Prisma.Decimal('72.3'),
    });

    it('should map a full profile', () => {
      expect(toUserResponse(full)).toMatchObject({
        isOnboarded: true,
        dateOfBirth: '2001-05-14',
        gender: 'PREFER_NOT_TO_SAY',
        heightCm: 178.5,
        weightKg: 72.3,
      });
    });

    it('should report isOnboarded true with an empty profile after a skip', () => {
      expect(
        toUserResponse(user({ onboardingCompletedAt: new Date('2026-12-01T10:00:00.000Z') })),
      ).toMatchObject({
        isOnboarded: true,
        dateOfBirth: null,
        gender: null,
        heightCm: null,
        weightKg: null,
      });
    });

    it('should turn Decimal into a plain JSON number', () => {
      const mapped = toUserResponse(full);

      expect(typeof mapped.heightCm).toBe('number');
      expect(typeof mapped.weightKg).toBe('number');
      expect(JSON.stringify({ h: mapped.heightCm })).toBe('{"h":178.5}');
    });

    it('should format the date column as YYYY-MM-DD in UTC', () => {
      expect(
        toUserResponse(user({ dateOfBirth: new Date('1999-12-31T00:00:00.000Z') })).dateOfBirth,
      ).toBe('1999-12-31');
    });

    it('should never include onboardingCompletedAt or the password hash', () => {
      const keys = Object.keys(toUserResponse(full));

      expect(keys).not.toContain('onboardingCompletedAt');
      expect(keys).not.toContain('passwordHash');
      expect(keys).toHaveLength(12);
    });
  });
});
