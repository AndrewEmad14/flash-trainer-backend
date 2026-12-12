import { AppException } from '../../common/errors/app.exception';
import { DetailCode, ErrorCode } from '../../common/errors/error-codes';
import { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { UsersRepository } from './users.repository';

const data = {
  fullName: 'Ahmed Ali',
  username: 'Ahmed_A',
  email: 'ahmed@mail.com',
  phone: null,
  passwordHash: 'hash',
};

const uniqueError = (meta: Record<string, unknown>): Prisma.PrismaClientKnownRequestError =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '7.10.1',
    meta,
  });

describe('UsersRepository', () => {
  const user = {
    create: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  };
  const $transaction = jest.fn();
  const repository = new UsersRepository({ user, $transaction } as unknown as PrismaService);

  beforeEach(() => jest.resetAllMocks());

  describe('create', () => {
    it('should insert and return the user', async () => {
      user.create.mockResolvedValue({ id: 'u1', ...data });

      await expect(repository.create(data)).resolves.toMatchObject({ id: 'u1' });
      expect(user.create).toHaveBeenCalledWith({ data });
    });

    it.each([
      [{ target: ['email'] }, [DetailCode.USER_EMAIL_TAKEN]],
      [
        { driverAdapterError: { cause: { constraint: { fields: ['username'] } } } },
        [DetailCode.USER_USERNAME_TAKEN],
      ],
      [{ target: 'users_phone_key' }, [DetailCode.USER_PHONE_TAKEN]],
    ])('should map a unique violation %p to USER_IDENTITY_TAKEN', async (meta, codes) => {
      user.create.mockRejectedValue(uniqueError(meta));

      const error = await repository.create(data).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(AppException);
      expect(error).toMatchObject({ code: ErrorCode.USER_IDENTITY_TAKEN });
      expect((error as AppException).details?.map((d) => d.code)).toEqual(codes);
    });

    it('should rethrow other database errors untouched', async () => {
      const failure = new Error('connection lost');
      user.create.mockRejectedValue(failure);

      await expect(repository.create(data)).rejects.toBe(failure);
    });
  });

  describe('findById', () => {
    it('should look the user up by id', async () => {
      user.findUnique.mockResolvedValue(null);

      await expect(repository.findById('u1')).resolves.toBeNull();
      expect(user.findUnique).toHaveBeenCalledWith({ where: { id: 'u1' } });
    });
  });

  describe('findByEmail / findByUsername', () => {
    it('should look users up by their unique email or username', async () => {
      user.findUnique.mockResolvedValue(null);

      await repository.findByEmail('ahmed@mail.com');
      await repository.findByUsername('ahmed_a');

      expect(user.findUnique).toHaveBeenNthCalledWith(1, { where: { email: 'ahmed@mail.com' } });
      expect(user.findUnique).toHaveBeenNthCalledWith(2, { where: { username: 'ahmed_a' } });
    });
  });

  describe('findConflicts', () => {
    const lookup = { email: 'ahmed@mail.com', username: 'Ahmed_A', phone: '+201001234567' };

    it('should report every conflicting field, matching usernames case-insensitively', async () => {
      user.findMany.mockResolvedValue([
        { email: 'ahmed@mail.com', username: 'someone', phone: null },
        { email: 'other@mail.com', username: 'ahmed_a', phone: '+201001234567' },
      ]);

      await expect(repository.findConflicts(lookup)).resolves.toEqual([
        'email',
        'username',
        'phone',
      ]);
    });

    it('should return no conflicts when nothing matches', async () => {
      user.findMany.mockResolvedValue([]);

      await expect(repository.findConflicts(lookup)).resolves.toEqual([]);
    });

    it('should not query or report phone when none is given', async () => {
      user.findMany.mockResolvedValue([{ email: 'x@y.z', username: 'x', phone: null }]);

      await expect(repository.findConflicts({ ...lookup, phone: null })).resolves.toEqual([]);
      expect(user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { OR: [{ email: 'ahmed@mail.com' }, { username: 'Ahmed_A' }] },
        }),
      );
    });
  });

  describe('markEmailVerified', () => {
    it('should set emailVerifiedAt only when it is still empty', async () => {
      user.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

      await expect(repository.markEmailVerified('u1')).resolves.toBe(true);
      await expect(repository.markEmailVerified('u1')).resolves.toBe(false);
      expect(user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u1', emailVerifiedAt: null },
        data: { emailVerifiedAt: expect.any(Date) },
      });
    });
  });

  describe('updatePasswordHash', () => {
    it('should replace the password hash', async () => {
      await repository.updatePasswordHash('u1', 'new-hash');

      expect(user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { passwordHash: 'new-hash' },
      });
    });
  });

  describe('deleteById', () => {
    it('should delete the user and report whether it existed', async () => {
      user.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

      await expect(repository.deleteById('u1')).resolves.toBe(true);
      await expect(repository.deleteById('u1')).resolves.toBe(false);
      expect(user.deleteMany).toHaveBeenCalledWith({ where: { id: 'u1' } });
    });
  });

  describe('completeOnboarding (research P4)', () => {
    const update = { weightKg: 72.3, gender: null };
    const stored = { id: 'u1', weightKg: 72.3 };

    // The transaction runs the callback against the same mocked client, standing in for `tx`.
    beforeEach(() => {
      $transaction.mockImplementation((run: (tx: unknown) => Promise<unknown>) => run({ user }));
    });

    it('should save the fields, mark onboarding done once, then read back, in that order', async () => {
      user.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 1 });
      user.findUnique.mockResolvedValue(stored);

      await expect(repository.completeOnboarding('u1', update)).resolves.toBe(stored);

      expect($transaction).toHaveBeenCalledTimes(1);
      expect(user.updateMany).toHaveBeenNthCalledWith(1, { where: { id: 'u1' }, data: update });
      expect(user.updateMany).toHaveBeenNthCalledWith(2, {
        where: { id: 'u1', onboardingCompletedAt: null },
        data: { onboardingCompletedAt: expect.any(Date) },
      });
      expect(user.findUnique).toHaveBeenCalledWith({ where: { id: 'u1' } });
      const order = [
        ...user.updateMany.mock.invocationCallOrder,
        ...user.findUnique.mock.invocationCallOrder,
      ];
      expect(order).toEqual([...order].sort((a, b) => a - b));
    });

    it('should still succeed when already onboarded (step 2 matches 0 rows)', async () => {
      user.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
      user.findUnique.mockResolvedValue(stored);

      await expect(repository.completeOnboarding('u1', update)).resolves.toBe(stored);
    });

    it('should run step 1 even for a Skip ({}), to detect a missing user', async () => {
      user.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 1 });
      user.findUnique.mockResolvedValue(stored);

      await repository.completeOnboarding('u1', {});

      expect(user.updateMany).toHaveBeenNthCalledWith(1, { where: { id: 'u1' }, data: {} });
    });

    it('should return null and stop when the user is gone (count 0 in step 1)', async () => {
      user.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(repository.completeOnboarding('gone', update)).resolves.toBeNull();
      expect(user.updateMany).toHaveBeenCalledTimes(1);
      expect(user.findUnique).not.toHaveBeenCalled();
    });

    it('should reject when step 2 fails, so the transaction rolls step 1 back (FR-006)', async () => {
      const failure = new Error('connection lost');
      user.updateMany.mockResolvedValueOnce({ count: 1 }).mockRejectedValueOnce(failure);

      await expect(repository.completeOnboarding('u1', update)).rejects.toBe(failure);
      expect(user.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('updateProfile (002 US3)', () => {
    const update = { fullName: 'Ahmed A. Ali', heightCm: null };

    it('should write only the given fields, then return the stored row', async () => {
      const stored = { id: 'u1', fullName: 'Ahmed A. Ali', heightCm: null };
      user.updateMany.mockResolvedValue({ count: 1 });
      user.findUnique.mockResolvedValue(stored);

      await expect(repository.updateProfile('u1', update)).resolves.toBe(stored);
      expect(user.updateMany).toHaveBeenCalledWith({ where: { id: 'u1' }, data: update });
      expect(user.findUnique).toHaveBeenCalledWith({ where: { id: 'u1' } });
      expect(user.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        user.findUnique.mock.invocationCallOrder[0] ?? 0,
      );
    });

    it('should not use a transaction for a single write', async () => {
      user.updateMany.mockResolvedValue({ count: 1 });
      user.findUnique.mockResolvedValue({ id: 'u1' });

      await repository.updateProfile('u1', update);

      expect($transaction).not.toHaveBeenCalled();
    });

    it('should return null without reading when the user is gone', async () => {
      user.updateMany.mockResolvedValue({ count: 0 });

      await expect(repository.updateProfile('gone', update)).resolves.toBeNull();
      expect(user.findUnique).not.toHaveBeenCalled();
    });
  });
});
