import { formatCalendarDate } from '../../common/utils/calendar-date.util';
import type { User } from '../../generated/prisma/client';
import type { UserResponseDto } from './dto/user-response.dto';
import { Gender } from './gender.enum';

/**
 * Maps a stored user to its public shape. `passwordHash` is deliberately never copied
 * (FR-015, FR-032). Missing optional values become `null` (constitution §III.4).
 *
 * Profile fields (data-model.md "Response mapping"): `dateOfBirth` comes from a `date` column
 * at 00:00 UTC and is sent as `YYYY-MM-DD`; height and weight are Prisma `Decimal`s, sent as
 * JSON numbers. `onboardingCompletedAt` is reduced to `isOnboarded` and never copied (FR-003).
 *
 * @param user - The Prisma user row.
 * @returns The API representation.
 */
export function toUserResponse(user: User): UserResponseDto {
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    isEmailVerified: user.emailVerifiedAt !== null,
    phone: user.phone ?? null,
    createdAt: user.createdAt.toISOString(),
    isOnboarded: user.onboardingCompletedAt !== null,
    dateOfBirth: user.dateOfBirth ? formatCalendarDate(user.dateOfBirth) : null,
    // The two enums hold the same values (GenderMatchesPrisma), so this is a plain lookup.
    gender: user.gender ? Gender[user.gender] : null,
    heightCm: user.heightCm?.toNumber() ?? null,
    weightKg: user.weightKg?.toNumber() ?? null,
  };
}
