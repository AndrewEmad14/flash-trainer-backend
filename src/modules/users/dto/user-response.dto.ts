import { ApiProperty } from '@nestjs/swagger';
import { Gender, GENDER_ENUM_SCHEMA } from '../gender.enum';
import { PROFILE_LIMITS } from '../profile.constants';

/** Public view of an account (contracts/auth-api.md "UserResponse"). Never contains secrets. */
export class UserResponseDto {
  @ApiProperty({
    description: 'Account id (UUID).',
    example: '6f1c2b1e-8a4d-4c3e-9f1a-2b3c4d5e6f70',
  })
  id: string;

  @ApiProperty({ description: 'Display name.', example: 'Ahmed Ali' })
  fullName: string;

  @ApiProperty({ description: 'Unique handle, shown as typed.', example: 'Ahmed_A' })
  username: string;

  @ApiProperty({ description: 'Lowercased email address.', example: 'ahmed@mail.com' })
  email: string;

  @ApiProperty({ description: 'Whether the email address has been verified.', example: false })
  isEmailVerified: boolean;

  @ApiProperty({
    description: 'Phone in E.164 format, or null when not set.',
    example: null,
    nullable: true,
    type: String,
  })
  phone: string | null;

  @ApiProperty({
    description: 'When the account was created (ISO 8601, UTC).',
    example: '2026-11-25T10:15:00.000Z',
  })
  createdAt: string;

  @ApiProperty({
    description:
      'Whether the member has been through onboarding: true once they finished or skipped it, on any device. The app routes on this at launch.',
    example: false,
  })
  isOnboarded: boolean;

  @ApiProperty({
    description: 'Date of birth as a calendar date (YYYY-MM-DD, no time or zone), or null.',
    example: '2001-05-14',
    format: 'date',
    nullable: true,
    type: String,
  })
  dateOfBirth: string | null;

  @ApiProperty({
    description: 'Gender, or null when not answered. PREFER_NOT_TO_SAY is an answer.',
    example: Gender.MALE,
    enum: Gender,
    enumName: 'Gender',
    enumSchema: GENDER_ENUM_SCHEMA,
    nullable: true,
  })
  gender: Gender | null;

  @ApiProperty({
    description: 'Height in centimetres (at most 1 decimal place), or null.',
    example: 178.5,
    minimum: PROFILE_LIMITS.heightCm.min,
    maximum: PROFILE_LIMITS.heightCm.max,
    nullable: true,
    type: Number,
  })
  heightCm: number | null;

  @ApiProperty({
    description: 'Weight in kilograms (at most 1 decimal place), or null.',
    example: 72.3,
    minimum: PROFILE_LIMITS.weightKg.min,
    maximum: PROFILE_LIMITS.weightKg.max,
    nullable: true,
    type: Number,
  })
  weightKg: number | null;
}
