import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiEnvelopeResponse } from '../../common/decorators/api-envelope-response.decorator';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ErrorCode } from '../../common/errors/error-codes';
import type { AuthenticatedUser } from '../../common/http/authenticated-request';
import { OnboardingDto } from './dto/onboarding.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UsersService } from './users.service';

/** The signed-in user's own account. HTTP only; logic lives in UsersService. */
@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /**
   * GET /api/v1/users/me (US4).
   *
   * @throws AppException AUTH_TOKEN_MISSING, AUTH_TOKEN_INVALID, AUTH_TOKEN_EXPIRED.
   */
  @Get('me')
  @ApiOperation({
    summary: 'Get my account',
    description: `Returns the signed-in user's own account. Call it when the app starts: it answers both launch questions in one request.

- **Where to send the member:** \`isOnboarded\` is \`false\` → show onboarding; \`true\` → go straight into the app. It becomes \`true\` once onboarding is **finished or skipped**, and it's stored on the account, so a new device (or a reinstall) sees the same answer.
- **Banners:** \`isEmailVerified\` decides whether to show the "verify your email" banner.
- Profile: \`dateOfBirth\` (\`YYYY-MM-DD\`), \`gender\`, \`heightCm\` and \`weightKg\` (JSON numbers) are \`null\` when not given. \`isOnboarded: true\` with an empty profile means the member skipped.
- \`phone\` is \`null\` when not set. Every field is always present.
- Never contains the password or any token.
- Works for unverified accounts.
- \`AUTH_TOKEN_EXPIRED\` → refresh, then retry. Any other 401 → sign in again.`,
  })
  @ApiEnvelopeResponse(UserResponseDto, { description: 'The account.' })
  @ApiErrorResponses(
    ErrorCode.AUTH_TOKEN_MISSING,
    ErrorCode.AUTH_TOKEN_INVALID,
    ErrorCode.AUTH_TOKEN_EXPIRED,
    ErrorCode.RATE_LIMIT_EXCEEDED,
  )
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<UserResponseDto> {
    return this.users.getMe(user.userId);
  }

  /**
   * POST /api/v1/users/me/onboarding (002 US2, FR-005 to FR-008). Finish or Skip. The route
   * takes no id, so it can only change the caller's own account (FR-019).
   *
   * @throws AppException VALIDATION_FAILED, AUTH_TOKEN_MISSING, AUTH_TOKEN_INVALID,
   *   AUTH_TOKEN_EXPIRED.
   */
  @Post('me/onboarding')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Finish or skip onboarding',
    description: `Saves the onboarding answers and marks the member as onboarded, in one step: both are saved or neither is.

- **Idempotent, safe to retry:** sending the same request again (for example after a timeout) returns the same result. The completion time is recorded by the first successful call only.
- **Skip** = an empty body \`{}\`. The member is marked onboarded and the profile is unchanged.
- Every field is optional. **Absent** → unchanged. **\`null\`** → cleared.
- \`fullName\`, \`username\`, \`email\`, \`phone\` or any other field → \`FIELD_NOT_ALLOWED\`. Change the name through the profile edit.
- \`400 VALIDATION_FAILED\` lists every invalid field in \`details[]\`; nothing is saved and the member stays not onboarded.
- Returns the whole account, with \`isOnboarded: true\`.`,
  })
  @ApiEnvelopeResponse(UserResponseDto, { description: 'The updated account.' })
  @ApiErrorResponses(
    ErrorCode.VALIDATION_FAILED,
    ErrorCode.AUTH_TOKEN_MISSING,
    ErrorCode.AUTH_TOKEN_INVALID,
    ErrorCode.AUTH_TOKEN_EXPIRED,
    ErrorCode.RATE_LIMIT_EXCEEDED,
  )
  completeOnboarding(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: OnboardingDto,
  ): Promise<UserResponseDto> {
    return this.users.completeOnboarding(user.userId, dto);
  }

  /**
   * PATCH /api/v1/users/me/profile (002 US3, FR-009 to FR-013). The route takes no id, so it
   * can only change the caller's own account (FR-019).
   *
   * @throws AppException VALIDATION_FAILED, AUTH_TOKEN_MISSING, AUTH_TOKEN_INVALID,
   *   AUTH_TOKEN_EXPIRED.
   */
  @Patch('me/profile')
  @ApiOperation({
    summary: 'Edit my profile',
    description: `Changes any subset of the profile and returns the whole account.

- Every field is optional. **Absent** → unchanged. **\`null\`** → cleared.
- \`fullName\` **can't be cleared**: \`null\` → \`FIELD_NOT_CLEARABLE\`. It's trimmed and must be 1–100 characters, as at registration.
- An empty body \`{}\` changes nothing and returns the current account.
- **Never changes \`isOnboarded\`**, in either direction: a member who isn't onboarded stays that way, and an onboarded member stays onboarded.
- \`username\`, \`email\`, \`phone\` or any other field → \`FIELD_NOT_ALLOWED\`.
- \`400 VALIDATION_FAILED\` lists every invalid field in \`details[]\`; nothing is saved.`,
  })
  @ApiEnvelopeResponse(UserResponseDto, { description: 'The updated account.' })
  @ApiErrorResponses(
    ErrorCode.VALIDATION_FAILED,
    ErrorCode.AUTH_TOKEN_MISSING,
    ErrorCode.AUTH_TOKEN_INVALID,
    ErrorCode.AUTH_TOKEN_EXPIRED,
    ErrorCode.RATE_LIMIT_EXCEEDED,
  )
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserResponseDto> {
    return this.users.updateProfile(user.userId, dto);
  }
}
