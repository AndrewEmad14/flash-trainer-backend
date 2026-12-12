import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PROFILE_LIMITS } from '../profile.constants';
import { UpdateProfileDto } from './update-profile.dto';

/** Validates like the global ValidationPipe; returns the DTO and `property: rule` failures. */
const check = async (input: object): Promise<{ dto: UpdateProfileDto; failed: string[] }> => {
  const dto = plainToInstance(UpdateProfileDto, input);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return {
    dto,
    failed: errors
      .flatMap((e) => Object.keys(e.constraints ?? {}).map((rule) => `${e.property}: ${rule}`))
      .sort(),
  };
};

describe('UpdateProfileDto', () => {
  describe('fullName', () => {
    it('should pass when absent, and stay undefined', async () => {
      const { dto, failed } = await check({ weightKg: 70 });

      expect(failed).toEqual([]);
      expect(dto.fullName).toBeUndefined();
    });

    it('should fail null with isNotNull (FIELD_NOT_CLEARABLE wins by priority)', async () => {
      expect((await check({ fullName: null })).failed).toContain('fullName: isNotNull');
    });

    it('should trim surrounding spaces', async () => {
      const { dto, failed } = await check({ fullName: '  Ahmed A. Ali  ' });

      expect(failed).toEqual([]);
      expect(dto.fullName).toBe('Ahmed A. Ali');
    });

    it.each([
      ['empty', ''],
      ['only spaces', '   '],
    ])('should fail an %s name with isNotEmpty only', async (_case, fullName) => {
      expect((await check({ fullName })).failed).toEqual(['fullName: isNotEmpty']);
    });

    it('should accept the limit and fail one character over with maxLength', async () => {
      const max = PROFILE_LIMITS.fullNameMaxLength;

      expect((await check({ fullName: 'a'.repeat(max) })).failed).toEqual([]);
      expect((await check({ fullName: 'a'.repeat(max + 1) })).failed).toEqual([
        'fullName: maxLength',
      ]);
    });

    it('should fail a non-string with isString', async () => {
      expect((await check({ fullName: 42 })).failed).toContain('fullName: isString');
    });
  });

  describe('inherited from OnboardingDto', () => {
    it('should accept {} and a full body', async () => {
      expect((await check({})).failed).toEqual([]);
      expect(
        (
          await check({
            fullName: 'Ahmed A. Ali',
            dateOfBirth: '2001-05-14',
            gender: 'MALE',
            heightCm: 178.5,
            weightKg: 72.3,
          })
        ).failed,
      ).toEqual([]);
    });

    it('should still let null clear the profile fields', async () => {
      expect(
        (await check({ dateOfBirth: null, gender: null, heightCm: null, weightKg: null })).failed,
      ).toEqual([]);
    });

    it.each([
      [{ heightCm: 300 }, 'heightCm: max'],
      [{ weightKg: 72.25 }, 'weightKg: maxDecimalPlaces'],
      [{ gender: 'male' }, 'gender: isEnum'],
      [{ dateOfBirth: '2001-02-30' }, 'dateOfBirth: isCalendarDate'],
    ])('should still apply the inherited rules: %j → %s', async (body, rule) => {
      expect((await check(body)).failed).toContain(rule);
    });
  });

  it.each(['username', 'email', 'phone', 'isOnboarded'])(
    'should reject %s as not whitelisted',
    async (field) => {
      expect((await check({ [field]: 'x' })).failed).toEqual([`${field}: whitelistValidation`]);
    },
  );
});
