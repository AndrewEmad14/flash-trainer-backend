import { plainToInstance } from 'class-transformer';
import { OnboardingDto } from './dto/onboarding.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { Gender } from './gender.enum';
import { toProfileUpdate } from './profile-update.mapper';

/** Builds the DTO the way the ValidationPipe does, so absent fields exist as `undefined`. */
const dto = (body: object): OnboardingDto => plainToInstance(OnboardingDto, body);

describe('toProfileUpdate', () => {
  it('should map {} (Skip) to {}, writing no column', () => {
    expect(toProfileUpdate(dto({}))).toEqual({});
    expect(Object.keys(toProfileUpdate(dto({})))).toEqual([]);
  });

  it('should convert a full body, with the date at 00:00 UTC', () => {
    expect(
      toProfileUpdate(
        dto({ dateOfBirth: '2001-05-14', gender: Gender.FEMALE, heightCm: 178.5, weightKg: 72.3 }),
      ),
    ).toEqual({
      dateOfBirth: new Date('2001-05-14T00:00:00.000Z'),
      gender: 'FEMALE',
      heightCm: 178.5,
      weightKg: 72.3,
    });
  });

  it('should keep null as null, so the column is cleared', () => {
    expect(
      toProfileUpdate(dto({ dateOfBirth: null, gender: null, heightCm: null, weightKg: null })),
    ).toEqual({ dateOfBirth: null, gender: null, heightCm: null, weightKg: null });
  });

  it('should drop absent keys and keep the present ones', () => {
    const update = toProfileUpdate(dto({ weightKg: 80.4, gender: null }));

    expect(update).toEqual({ weightKg: 80.4, gender: null });
    expect(Object.keys(update).sort()).toEqual(['gender', 'weightKg']);
  });

  it('should throw if an invalid date ever skips validation, instead of clearing it', () => {
    expect(() => toProfileUpdate(dto({ dateOfBirth: '2001-02-30' }))).toThrow(
      'dateOfBirth reached the mapper unvalidated',
    );
  });

  describe('fullName (profile edit, T030)', () => {
    const edit = (body: object): UpdateProfileDto => plainToInstance(UpdateProfileDto, body);

    it('should carry a sent, already-trimmed fullName', () => {
      expect(toProfileUpdate(edit({ fullName: '  Ahmed A. Ali  ', weightKg: 70 }))).toEqual({
        fullName: 'Ahmed A. Ali',
        weightKg: 70,
      });
    });

    it('should leave fullName out when it was not sent', () => {
      const update = toProfileUpdate(edit({ heightCm: null }));

      expect(update).toEqual({ heightCm: null });
      expect(update).not.toHaveProperty('fullName');
    });

    it('should map {} to {} for the profile edit too', () => {
      expect(toProfileUpdate(edit({}))).toEqual({});
    });

    it('should never produce fullName from an onboarding body', () => {
      expect(toProfileUpdate(dto({ gender: 'MALE' }))).not.toHaveProperty('fullName');
    });
  });
});
