import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PROFILE_LIMITS } from '../profile.constants';
import { OnboardingDto } from './onboarding.dto';

const { heightCm, weightKg } = PROFILE_LIMITS;

/** Validates like the global ValidationPipe; returns the DTO and `property: rule` failures. */
const check = async (input: object): Promise<{ dto: OnboardingDto; failed: string[] }> => {
  const dto = plainToInstance(OnboardingDto, input);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return {
    dto,
    failed: errors
      .flatMap((e) => Object.keys(e.constraints ?? {}).map((rule) => `${e.property}: ${rule}`))
      .sort(),
  };
};

describe('OnboardingDto', () => {
  afterEach(() => jest.useRealTimers());

  it('should accept a full valid body', async () => {
    const { failed } = await check({
      dateOfBirth: '2001-05-14',
      gender: 'PREFER_NOT_TO_SAY',
      heightCm: 178.5,
      weightKg: 72.3,
    });

    expect(failed).toEqual([]);
  });

  it('should accept {} (Skip) and leave every field undefined after transform', async () => {
    const { dto, failed } = await check({});

    expect(failed).toEqual([]);
    expect(dto.dateOfBirth).toBeUndefined();
    expect(dto.gender).toBeUndefined();
    expect(dto.heightCm).toBeUndefined();
    expect(dto.weightKg).toBeUndefined();
  });

  it('should accept null on every field (clear) and keep it null', async () => {
    const { dto, failed } = await check({
      dateOfBirth: null,
      gender: null,
      heightCm: null,
      weightKg: null,
    });

    expect(failed).toEqual([]);
    expect(dto).toMatchObject({ dateOfBirth: null, gender: null, heightCm: null, weightKg: null });
  });

  it.each([
    ['heightCm', heightCm.min],
    ['heightCm', heightCm.max],
    ['weightKg', weightKg.min],
    ['weightKg', weightKg.max],
  ])('should accept %s at its limit %p', async (field, value) => {
    expect((await check({ [field]: value })).failed).toEqual([]);
  });

  it.each([
    ['heightCm', '180', 'isNumber'],
    ['heightCm', Number.NaN, 'isNumber'],
    ['heightCm', heightCm.max + 0.1, 'max'],
    ['heightCm', heightCm.min - 0.1, 'min'],
    ['weightKg', 0, 'min'],
    ['weightKg', -5, 'min'],
    ['weightKg', 72.25, 'maxDecimalPlaces'],
  ])('should reject %s = %p with %s', async (field, value, rule) => {
    expect((await check({ [field]: value })).failed).toContain(`${field}: ${rule}`);
  });

  it.each(['male', 'Male', 'OTHER', 1])(
    'should reject gender %p with isEnum only',
    async (value) => {
      expect((await check({ gender: value })).failed).toEqual(['gender: isEnum']);
    },
  );

  describe('dateOfBirth on 2026-12-08 (UTC)', () => {
    beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-08T12:00:00.000Z') }));

    it.each([
      ['2001-02-30', ['dateOfBirth: isCalendarDate']],
      ['2001-05-14T00:00:00.000Z', ['dateOfBirth: isCalendarDate']],
      ['2026-12-09', ['dateOfBirth: dateNotInFuture']],
      ['1906-12-07', ['dateOfBirth: dateNotTooOld']],
    ])('should reject %j with only %j', async (value, expected) => {
      expect((await check({ dateOfBirth: value })).failed).toEqual(expected);
    });

    it('should reject a non-string with isString and isCalendarDate', async () => {
      expect((await check({ dateOfBirth: 20010514 })).failed).toEqual([
        'dateOfBirth: isCalendarDate',
        'dateOfBirth: isString',
      ]);
    });

    it('should accept today and exactly 120 years ago', async () => {
      expect((await check({ dateOfBirth: '2026-12-08' })).failed).toEqual([]);
      expect((await check({ dateOfBirth: '1906-12-08' })).failed).toEqual([]);
    });
  });

  it.each(['fullName', 'email', 'username', 'phone', 'onboardingCompletedAt'])(
    'should reject %s as not whitelisted',
    async (field) => {
      expect((await check({ [field]: 'x' })).failed).toEqual([`${field}: whitelistValidation`]);
    },
  );
});
