import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from '../modules/auth/dto/login.dto';
import { RegisterDto } from '../modules/auth/dto/register.dto';
import { UpdateProfileDto } from '../modules/users/dto/update-profile.dto';
import { DEV_ACCOUNT_EMAIL_DOMAIN, DEV_ACCOUNT_PASSWORD, DEV_ACCOUNTS } from './dev-accounts';

/** Validates like the global ValidationPipe; returns `property: rule` failures. */
const failures = async (cls: new () => object, input: object): Promise<string[]> => {
  const errors = await validate(plainToInstance(cls, input), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.flatMap((e) => Object.keys(e.constraints ?? {}).map((r) => `${e.property}: ${r}`));
};

const unique = (values: readonly string[]): boolean =>
  new Set(values.map((v) => v.toLowerCase())).size === values.length;

describe('DEV_ACCOUNTS', () => {
  it('should cover the five documented states', () => {
    expect(DEV_ACCOUNTS.map((a) => a.key)).toEqual([
      'new',
      'onboarded',
      'skipped',
      'unverified',
      'devices',
    ]);
  });

  it('should have unique keys, emails and usernames (ignoring case, like the database)', () => {
    expect(unique(DEV_ACCOUNTS.map((a) => a.key))).toBe(true);
    expect(unique(DEV_ACCOUNTS.map((a) => a.email))).toBe(true);
    expect(unique(DEV_ACCOUNTS.map((a) => a.username))).toBe(true);
  });

  it.each(DEV_ACCOUNTS)('$key: email is <key>@ the reserved dev domain', (account) => {
    expect(account.email).toBe(`${account.key}@${DEV_ACCOUNT_EMAIL_DOMAIN}`);
    expect(account.email.endsWith('.test')).toBe(true);
  });

  it.each(DEV_ACCOUNTS)('$key: username is dev_<key>', (account) => {
    expect(account.username).toBe(`dev_${account.key}`);
  });

  it.each(DEV_ACCOUNTS)('$key: identity and password pass RegisterDto', async (account) => {
    const body = {
      fullName: account.fullName,
      username: account.username,
      email: account.email,
      password: DEV_ACCOUNT_PASSWORD,
      passwordConfirmation: DEV_ACCOUNT_PASSWORD,
    };

    expect(await failures(RegisterDto, body)).toEqual([]);
  });

  it.each(DEV_ACCOUNTS)('$key: email and username are stored as typed', (account) => {
    // RegisterDto trims and lowercases the email; the constants must already be in that form,
    // or the seeded row would differ from what sign-in looks up.
    expect(account.email).toBe(account.email.trim().toLowerCase());
    expect(account.username).toBe(account.username.trim());
    expect(account.fullName).toBe(account.fullName.trim());
  });

  it.each(DEV_ACCOUNTS.filter((a) => a.profile !== null))(
    '$key: profile passes UpdateProfileDto',
    async (account) => {
      expect(await failures(UpdateProfileDto, { ...account.profile })).toEqual([]);
    },
  );

  it.each(DEV_ACCOUNTS.flatMap((a) => a.devices.map((d) => ({ key: a.key, ...d }))))(
    '$key / $deviceName: device fits the sign-in device rules',
    async ({ deviceName, deviceOs }) => {
      const body = {
        identifier: 'dev_devices',
        password: DEV_ACCOUNT_PASSWORD,
        deviceName,
        deviceOs,
      };

      expect(await failures(LoginDto, body)).toEqual([]);
    },
  );

  it('should show the states the data model lists', () => {
    const byKey = Object.fromEntries(DEV_ACCOUNTS.map((a) => [a.key, a]));

    expect(byKey.new).toMatchObject({ profile: null, onboarded: false, emailVerified: true });
    expect(byKey.onboarded?.profile).not.toBeNull();
    expect(byKey.onboarded).toMatchObject({ onboarded: true, emailVerified: true });
    expect(byKey.skipped).toMatchObject({ profile: null, onboarded: true, emailVerified: true });
    expect(byKey.unverified).toMatchObject({
      emailVerified: false,
      pendingVerificationEmail: true,
    });
    expect(byKey.devices?.devices).toHaveLength(3);
    expect(
      DEV_ACCOUNTS.filter((a) => a.key !== 'devices').every((a) => a.devices.length === 0),
    ).toBe(true);
    expect(DEV_ACCOUNTS.filter((a) => a.pendingVerificationEmail).map((a) => a.key)).toEqual([
      'unverified',
    ]);
  });
});
