import type { NestExpressApplication } from '@nestjs/platform-express';
import { Prisma } from '../../src/generated/prisma/client';
import { PROFILE_LIMITS } from '../../src/modules/users/profile.constants';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../utils/create-test-app';
import { truncateAll } from '../utils/db';

/** The smallest step `numeric(4,1)` can store. */
const STEP = new Prisma.Decimal('0.1');

const FIELDS = [
  { field: 'heightCm', constraint: 'users_height_cm_range', ...PROFILE_LIMITS.heightCm },
  { field: 'weightKg', constraint: 'users_weight_kg_range', ...PROFILE_LIMITS.weightKg },
] as const;

/**
 * Proves the migration's CHECK constraints and `PROFILE_LIMITS` agree (boundary value
 * analysis). Values are written straight through Prisma, skipping the DTO, so only the
 * database is tested. Every value comes from the constant: if either side changes without
 * the other, a test here fails.
 */
describe('users table limits match PROFILE_LIMITS (T015)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let userId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await truncateAll(app);
    ({ id: userId } = await prisma.user.create({
      data: { fullName: 'Ahmed Ali', username: 'db_limits', email: 'db.limits@mail.com' },
      select: { id: true },
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  /** Writes one measurement and returns what the database stored. */
  const write = async (
    field: 'heightCm' | 'weightKg',
    value: Prisma.Decimal,
  ): Promise<Prisma.Decimal | null> => {
    const saved = await prisma.user.update({
      where: { id: userId },
      data: { [field]: value },
      select: { heightCm: true, weightKg: true },
    });
    return saved[field];
  };

  describe.each(FIELDS)('$field ($constraint)', ({ field, constraint, min, max }) => {
    it.each([
      ['MIN', new Prisma.Decimal(min)],
      ['MAX', new Prisma.Decimal(max)],
    ])('should accept %s (%s) and store it unchanged', async (_label, value) => {
      const saved = await write(field, value);

      expect(saved?.equals(value)).toBe(true);
    });

    it.each([
      ['MIN - 0.1', new Prisma.Decimal(min).minus(STEP)],
      ['MAX + 0.1', new Prisma.Decimal(max).plus(STEP)],
    ])('should reject %s (%s) with the CHECK constraint', async (_label, value) => {
      await expect(write(field, value)).rejects.toThrow(constraint);
    });
  });
});
