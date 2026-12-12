import { parseCalendarDate } from '../../common/utils/calendar-date.util';
import { Gender as PrismaGender } from '../../generated/prisma/client';
import type { OnboardingDto } from './dto/onboarding.dto';
import type { UpdateProfileDto } from './dto/update-profile.dto';

/**
 * The profile columns to write. A key that is absent means "leave unchanged"; `null` means
 * "clear" (research P3). Prisma reads `undefined` and `null` the same way, so this shape can
 * be passed straight to `data`.
 */
export interface ProfileUpdate {
  /** Profile edit only. Never `null`: validation rejects clearing it (FIELD_NOT_CLEARABLE). */
  fullName?: string;
  dateOfBirth?: Date | null;
  gender?: PrismaGender | null;
  heightCm?: number | null;
  weightKg?: number | null;
}

/**
 * Turns a validated body into the columns to write, keeping only the fields the client sent.
 * The check is `!== undefined`, never `in` alone: ES2022 class fields put every declared
 * property on the DTO, set to `undefined` when absent. (`'fullName' in dto` below only tells
 * TypeScript which body it has; `!== undefined` still decides.)
 *
 * Accepts both bodies: `OnboardingDto` (which has no `fullName`) and `UpdateProfileDto`.
 *
 * @param dto - A body that already passed validation.
 * @returns Only the keys present in the body; `null` stays `null`, dates become UTC midnight.
 * @throws Error if `dateOfBirth` isn't a calendar date, which validation should have caught.
 */
export function toProfileUpdate(dto: OnboardingDto | UpdateProfileDto): ProfileUpdate {
  const update: ProfileUpdate = {};
  if ('fullName' in dto && dto.fullName !== undefined) update.fullName = dto.fullName;
  if (dto.dateOfBirth !== undefined) update.dateOfBirth = toDate(dto.dateOfBirth);
  if (dto.gender !== undefined) update.gender = dto.gender && PrismaGender[dto.gender];
  if (dto.heightCm !== undefined) update.heightCm = dto.heightCm;
  if (dto.weightKg !== undefined) update.weightKg = dto.weightKg;
  return update;
}

function toDate(value: string | null): Date | null {
  if (value === null) return null;
  const date = parseCalendarDate(value);
  if (!date) throw new Error(`dateOfBirth reached the mapper unvalidated: ${value}`);
  return date;
}
