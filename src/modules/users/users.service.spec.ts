import { AppException } from '../../common/errors/app.exception';
import { DetailCode, ErrorCode } from '../../common/errors/error-codes';
import { plainToInstance } from 'class-transformer';
import { Prisma, type User } from '../../generated/prisma/client';
import { OnboardingDto } from './dto/onboarding.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import type { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

const data = {
  fullName: 'Ahmed Ali',
  username: 'Ahmed_A',
  email: 'ahmed@mail.com',
  phone: '+201001234567',
  passwordHash: 'hash',
};

describe('UsersService', () => {
  const repository = {
    findConflicts: jest.fn(),
    create: jest.fn(),
    findByEmail: jest.fn(),
    findByUsername: jest.fn(),
    findById: jest.fn(),
    markEmailVerified: jest.fn(),
    updatePasswordHash: jest.fn(),
    deleteById: jest.fn(),
    completeOnboarding: jest.fn(),
    updateProfile: jest.fn(),
  };
  const service = new UsersService(repository as unknown as UsersRepository);

  beforeEach(() => jest.resetAllMocks());

  describe('createUser', () => {
    it('should create the user when no identity field is taken', async () => {
      repository.findConflicts.mockResolvedValue([]);
      repository.create.mockResolvedValue({ id: 'u1', ...data });

      await expect(service.createUser(data)).resolves.toMatchObject({ id: 'u1' });
      expect(repository.findConflicts).toHaveBeenCalledWith({
        email: 'ahmed@mail.com',
        username: 'Ahmed_A',
        phone: '+201001234567',
      });
    });

    it('should throw USER_IDENTITY_TAKEN listing every conflict, in a fixed order', async () => {
      repository.findConflicts.mockResolvedValue(['phone', 'email']);

      const error = await service.createUser(data).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(AppException);
      expect(error).toMatchObject({ code: ErrorCode.USER_IDENTITY_TAKEN });
      expect((error as AppException).details?.map((d) => d.code)).toEqual([
        DetailCode.USER_EMAIL_TAKEN,
        DetailCode.USER_PHONE_TAKEN,
      ]);
      expect(repository.create).not.toHaveBeenCalled();
    });
  });

  describe('findByIdentifier', () => {
    it('should treat values with @ as an email, lowercased and trimmed', async () => {
      repository.findByEmail.mockResolvedValue({ id: 'u1' });

      await expect(service.findByIdentifier(' AHMED@Mail.com ')).resolves.toEqual({ id: 'u1' });
      expect(repository.findByEmail).toHaveBeenCalledWith('ahmed@mail.com');
      expect(repository.findByUsername).not.toHaveBeenCalled();
    });

    it('should treat other values as a username', async () => {
      repository.findByUsername.mockResolvedValue(null);

      await expect(service.findByIdentifier(' Ahmed_A ')).resolves.toBeNull();
      expect(repository.findByUsername).toHaveBeenCalledWith('Ahmed_A');
    });
  });

  describe('getMe', () => {
    it('should return the public view of the account', async () => {
      repository.findById.mockResolvedValue({
        id: 'u1',
        fullName: 'Ahmed Ali',
        username: 'Ahmed_A',
        email: 'ahmed@mail.com',
        emailVerifiedAt: null,
        phone: null,
        passwordHash: 'secret-hash',
        dateOfBirth: null,
        gender: null,
        heightCm: null,
        weightKg: null,
        onboardingCompletedAt: null,
        createdAt: new Date('2026-11-25T10:00:00.000Z'),
        updatedAt: new Date('2026-11-25T10:00:00.000Z'),
      });

      const me = await service.getMe('u1');

      expect(repository.findById).toHaveBeenCalledWith('u1');
      expect(me).toEqual({
        id: 'u1',
        fullName: 'Ahmed Ali',
        username: 'Ahmed_A',
        email: 'ahmed@mail.com',
        isEmailVerified: false,
        phone: null,
        createdAt: '2026-11-25T10:00:00.000Z',
        isOnboarded: false,
        dateOfBirth: null,
        gender: null,
        heightCm: null,
        weightKg: null,
      });
    });

    it('should throw AUTH_TOKEN_INVALID when the account no longer exists', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.getMe('gone')).rejects.toMatchObject({
        code: ErrorCode.AUTH_TOKEN_INVALID,
      });
    });
  });

  describe('findById / markEmailVerified', () => {
    it('should delegate to the repository', async () => {
      repository.findById.mockResolvedValue(null);
      repository.markEmailVerified.mockResolvedValue(true);

      await expect(service.findById('u1')).resolves.toBeNull();
      await expect(service.markEmailVerified('u1')).resolves.toBe(true);
      expect(repository.markEmailVerified).toHaveBeenCalledWith('u1');
    });
  });

  describe('findByEmail / updatePasswordHash', () => {
    it('should normalise the email before looking it up', async () => {
      repository.findByEmail.mockResolvedValue(null);

      await service.findByEmail(' Ahmed@Mail.COM ');

      expect(repository.findByEmail).toHaveBeenCalledWith('ahmed@mail.com');
    });

    it('should delegate the password hash update', async () => {
      await service.updatePasswordHash('u1', 'h');

      expect(repository.updatePasswordHash).toHaveBeenCalledWith('u1', 'h');
    });
  });

  describe('deleteUser', () => {
    it('should delete the user', async () => {
      repository.deleteById.mockResolvedValue(true);

      await service.deleteUser('u1');

      expect(repository.deleteById).toHaveBeenCalledWith('u1');
    });

    it('should throw AUTH_TOKEN_INVALID when the user is already gone', async () => {
      repository.deleteById.mockResolvedValue(false);

      await expect(service.deleteUser('u1')).rejects.toMatchObject({
        code: ErrorCode.AUTH_TOKEN_INVALID,
      });
    });
  });

  describe('completeOnboarding (002 US2)', () => {
    const onboarded: User = {
      id: 'u1',
      fullName: 'Ahmed Ali',
      username: 'Ahmed_A',
      email: 'ahmed@mail.com',
      emailVerifiedAt: null,
      phone: null,
      passwordHash: 'secret-hash',
      dateOfBirth: new Date('2001-05-14T00:00:00.000Z'),
      gender: 'MALE',
      heightCm: new Prisma.Decimal('178.5'),
      weightKg: null,
      onboardingCompletedAt: new Date('2026-12-01T10:00:00.000Z'),
      createdAt: new Date('2026-11-25T10:00:00.000Z'),
      updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    };
    const body = (input: object): OnboardingDto => plainToInstance(OnboardingDto, input);

    it('should pass only the sent fields to the repository and return the mapped account', async () => {
      repository.completeOnboarding.mockResolvedValue(onboarded);

      const result = await service.completeOnboarding(
        'u1',
        body({ dateOfBirth: '2001-05-14', gender: 'MALE', heightCm: 178.5 }),
      );

      expect(repository.completeOnboarding).toHaveBeenCalledWith('u1', {
        dateOfBirth: new Date('2001-05-14T00:00:00.000Z'),
        gender: 'MALE',
        heightCm: 178.5,
      });
      expect(result).toMatchObject({
        id: 'u1',
        isOnboarded: true,
        dateOfBirth: '2001-05-14',
        gender: 'MALE',
        heightCm: 178.5,
        weightKg: null,
      });
      expect(result).not.toHaveProperty('onboardingCompletedAt');
    });

    it('should still call the repository for a Skip ({}), so the member gets marked', async () => {
      repository.completeOnboarding.mockResolvedValue(onboarded);

      await service.completeOnboarding('u1', body({}));

      expect(repository.completeOnboarding).toHaveBeenCalledWith('u1', {});
    });

    it('should throw AUTH_TOKEN_INVALID when the account no longer exists', async () => {
      repository.completeOnboarding.mockResolvedValue(null);

      await expect(service.completeOnboarding('gone', body({}))).rejects.toMatchObject({
        code: ErrorCode.AUTH_TOKEN_INVALID,
      });
    });
  });

  describe('updateProfile (002 US3)', () => {
    const stored: User = {
      id: 'u1',
      fullName: 'Ahmed A. Ali',
      username: 'Ahmed_A',
      email: 'ahmed@mail.com',
      emailVerifiedAt: null,
      phone: null,
      passwordHash: 'secret-hash',
      dateOfBirth: null,
      gender: null,
      heightCm: null,
      weightKg: new Prisma.Decimal('70'),
      onboardingCompletedAt: null,
      createdAt: new Date('2026-11-25T10:00:00.000Z'),
      updatedAt: new Date('2026-12-12T10:00:00.000Z'),
    };
    const body = (input: object): UpdateProfileDto => plainToInstance(UpdateProfileDto, input);

    it('should write only the sent fields and return the mapped account', async () => {
      repository.updateProfile.mockResolvedValue(stored);

      const result = await service.updateProfile(
        'u1',
        body({ fullName: '  Ahmed A. Ali  ', weightKg: 70, heightCm: null }),
      );

      expect(repository.updateProfile).toHaveBeenCalledWith('u1', {
        fullName: 'Ahmed A. Ali',
        weightKg: 70,
        heightCm: null,
      });
      expect(result).toMatchObject({ fullName: 'Ahmed A. Ali', weightKg: 70, isOnboarded: false });
    });

    it('should never pass onboardingCompletedAt to the repository', async () => {
      repository.updateProfile.mockResolvedValue(stored);

      await service.updateProfile('u1', body({ gender: 'MALE' }));

      const [, update] = repository.updateProfile.mock.calls[0] as [string, object];
      expect(update).not.toHaveProperty('onboardingCompletedAt');
    });

    it('should return the current account for {} without writing (research P12)', async () => {
      repository.findById.mockResolvedValue(stored);

      const result = await service.updateProfile('u1', body({}));

      expect(repository.updateProfile).not.toHaveBeenCalled();
      expect(repository.findById).toHaveBeenCalledWith('u1');
      expect(result).toMatchObject({ id: 'u1', fullName: 'Ahmed A. Ali' });
    });

    it.each([
      ['an edit', { weightKg: 70 }],
      ['an empty edit', {}],
    ])('should throw AUTH_TOKEN_INVALID for %s on a deleted account', async (_case, input) => {
      repository.updateProfile.mockResolvedValue(null);
      repository.findById.mockResolvedValue(null);

      await expect(service.updateProfile('gone', body(input))).rejects.toMatchObject({
        code: ErrorCode.AUTH_TOKEN_INVALID,
      });
    });
  });
});
