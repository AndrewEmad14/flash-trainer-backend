import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import {
  IsCalendarDate,
  IsNotFutureDate,
  IsNotOlderThanYears,
} from '../../../common/validators/calendar-date.validators';
import { MaxDecimalPlaces } from '../../../common/validators/max-decimal-places.validator';
import { Gender, GENDER_ENUM_SCHEMA } from '../gender.enum';
import { PROFILE_LIMITS } from '../profile.constants';

const { heightCm, weightKg, measurementDecimalPlaces, dateOfBirthMaxAgeYears } = PROFILE_LIMITS;

/**
 * Body of `POST /users/me/onboarding` (contracts/profile-api.md). Every field is optional and
 * follows merge rules (research P3): absent → unchanged, `null` → cleared. `{}` is Skip.
 *
 * `@IsOptional()` skips the other rules for both `undefined` and `null`, which is what lets
 * `null` through as "clear". No property has an initialiser: a default would turn an absent
 * field into a present one. The service must test `!== undefined`, never `in`, because
 * ES2022 class fields make every declared property exist on the instance.
 */
export class OnboardingDto {
  @ApiPropertyOptional({
    description: `Calendar date YYYY-MM-DD (no time). Not in the future (UTC), not more than ${String(dateOfBirthMaxAgeYears)} years ago. null clears it.`,
    example: '2001-05-14',
    format: 'date',
    nullable: true,
    type: String,
  })
  @IsOptional()
  @IsString()
  @IsCalendarDate()
  @IsNotFutureDate()
  @IsNotOlderThanYears(dateOfBirthMaxAgeYears)
  dateOfBirth?: string | null;

  @ApiPropertyOptional({
    description: 'One of the listed values, case-sensitive. null clears it.',
    enum: Gender,
    enumName: 'Gender',
    enumSchema: GENDER_ENUM_SCHEMA,
    example: Gender.MALE,
    nullable: true,
  })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender | null;

  @ApiPropertyOptional({
    description: `Height in cm, a JSON number (not text), at most ${String(measurementDecimalPlaces)} decimal place. null clears it.`,
    example: 178.5,
    minimum: heightCm.min,
    maximum: heightCm.max,
    nullable: true,
    type: Number,
  })
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(heightCm.min)
  @Max(heightCm.max)
  @MaxDecimalPlaces(measurementDecimalPlaces)
  heightCm?: number | null;

  @ApiPropertyOptional({
    description: `Weight in kg, a JSON number (not text), at most ${String(measurementDecimalPlaces)} decimal place. null clears it.`,
    example: 72.3,
    minimum: weightKg.min,
    maximum: weightKg.max,
    nullable: true,
    type: Number,
  })
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(weightKg.min)
  @Max(weightKg.max)
  @MaxDecimalPlaces(measurementDecimalPlaces)
  weightKg?: number | null;
}
