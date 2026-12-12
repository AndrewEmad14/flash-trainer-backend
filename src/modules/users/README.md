# Users module

Owns the `users` table: creating accounts, looking them up, the public account view, and the
member's profile and onboarding status (002). Other modules use `UsersService`, **never**
`UsersRepository` (constitution §I).

## Endpoints

| Endpoint                           | Auth   | Purpose                                                   |
| ---------------------------------- | ------ | --------------------------------------------------------- |
| `GET /api/v1/users/me`             | bearer | The signed-in user's account, incl. `isOnboarded`/profile |
| `POST /api/v1/users/me/onboarding` | bearer | Finish or skip onboarding (200, idempotent)               |
| `PATCH /api/v1/users/me/profile`   | bearer | Edit any subset of the profile, incl. `fullName`          |

None of them takes a user id: they only ever act on the caller's own account (002 FR-019).
`DELETE /users/me` is implemented in the auth module (`auth/account/`) because it needs
password checks from auth; Swagger still shows it under **Users**.

## Rules that aren't obvious

### Accounts (001)

- **Email** is stored trimmed and lowercased; **username** is `citext` (unique ignoring case,
  shown as typed, 3–30 chars also enforced by a DB `CHECK`); **phone** is optional, E.164,
  unique when present.
- **Identity conflicts** (`USER_IDENTITY_TAKEN`) are reported for every taken field at once,
  both from the pre-check and from a real DB unique violation (race between sign-ups). See
  `user-identity.errors.ts`.
- `toUserResponse()` never maps `passwordHash`; missing optional values are `null`.
- Deleting a user cascades to sessions, reset links and email dispatches at the DB level.
- `passwordHash` is nullable in the DB for future social sign-in; every current flow sets it.

### Profile and onboarding (002)

- **Absent vs `null`** (JSON Merge Patch rules) in both bodies: an absent field stays
  unchanged, `null` clears it. `fullName` is the exception: `null` → `FIELD_NOT_CLEARABLE`
  (`@ValidateIf(v !== undefined)` + `@IsNotNull()`, not `@IsOptional()`).
- **DTOs have every key at runtime.** ES2022 class fields set absent properties to
  `undefined`, so code must test `!== undefined`, never `in` alone. `toProfileUpdate()`
  (`profile-update.mapper.ts`) does this and returns only the columns to write.
- **Onboarding is atomic and idempotent.** `UsersRepository.completeOnboarding` runs one
  transaction: write the fields, set `onboardingCompletedAt` only `WHERE … IS NULL`, read back.
  A retry or two concurrent submits succeed, and the completion time is set once. Skip (`{}`)
  still writes, because it must mark the member.
- **The completion time is never exposed.** The API only returns `isOnboarded`
  (`onboardingCompletedAt !== null`). The profile edit never touches it.
- **An empty profile edit writes nothing.** `{}` returns `getMe()`, so `updated_at` doesn't
  move.
- **Height and weight** are `numeric(4,1)` (Prisma `Decimal`), returned as JSON numbers via
  `.toNumber()`. Ranges are DB `CHECK`s too; `users-db-limits.e2e-spec.ts` proves they match
  `PROFILE_LIMITS`.
- **Date of birth** is a `date` column, sent and returned as `YYYY-MM-DD` (UTC midnight
  internally; `common/utils/calendar-date.util.ts`).
- **Every limit** lives in `PROFILE_LIMITS` (`profile.constants.ts`): DTOs, Swagger and tests
  read it. Changing a height or weight range also needs a migration for its `CHECK`.
- **Gender**: the API enum (`gender.enum.ts`) is separate from Prisma's;
  `GenderMatchesPrisma` breaks `pnpm typecheck` if they drift.
- **Logs** never contain profile values (`REDACTED_PATHS`, checked by
  `logging.e2e-spec.ts`).
