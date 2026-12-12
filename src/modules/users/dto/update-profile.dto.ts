import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';
import { trimString } from '../../../common/utils/normalize.util';
import { IsNotNull } from '../../../common/validators/is-not-null.validator';
import { PROFILE_LIMITS } from '../profile.constants';
import { OnboardingDto } from './onboarding.dto';

/**
 * Body of `PATCH /users/me/profile` (contracts/profile-api.md). The four profile fields and
 * their rules are inherited from {@link OnboardingDto}; this adds `fullName`.
 *
 * `fullName` may be left out but never cleared (research P3). `@ValidateIf(v !== undefined)`
 * skips its rules only when it's absent; `@IsOptional()` can't be used, because it would also
 * skip them for `null`. So `null` reaches `@IsNotNull()` and reports `FIELD_NOT_CLEARABLE`.
 */
export class UpdateProfileDto extends OnboardingDto {
  @ApiPropertyOptional({
    description: `Display name, 1–${String(PROFILE_LIMITS.fullNameMaxLength)} characters; surrounding spaces are removed. Can't be cleared: null is rejected.`,
    example: 'Ahmed A. Ali',
    minLength: 1,
    maxLength: PROFILE_LIMITS.fullNameMaxLength,
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsNotNull()
  @Transform(({ value }: { value: unknown }) => trimString(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(PROFILE_LIMITS.fullNameMaxLength)
  fullName?: string;
}
