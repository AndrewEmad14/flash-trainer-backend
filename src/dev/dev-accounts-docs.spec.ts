import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from '../modules/auth/dto/login.dto';
import {
  buildDevAccountsMarkdown,
  buildDevLoginExamples,
  DEV_ACCOUNTS_HEADING,
  SWAGGER_DEVICE_NAME,
} from './dev-accounts-docs';
import { DEV_ACCOUNT_PASSWORD, DEV_ACCOUNTS } from './dev-accounts';

describe('buildDevAccountsMarkdown', () => {
  const markdown = buildDevAccountsMarkdown();
  const lines = markdown.split('\n');

  it('should start with the cheat-sheet heading and give the shared password', () => {
    expect(lines[0]).toBe(DEV_ACCOUNTS_HEADING);
    expect(markdown).toContain(`\`${DEV_ACCOUNT_PASSWORD}\``);
  });

  it('should have a header, a separator and one row per dev account', () => {
    const table = lines.filter((line) => line.startsWith('|'));

    expect(table).toHaveLength(2 + DEV_ACCOUNTS.length);
  });

  it.each(DEV_ACCOUNTS)('$key: has a row with its email, username and state', (account) => {
    expect(lines).toContain(`| ${account.email} | ${account.username} | ${account.shows} |`);
  });
});

describe('buildDevLoginExamples', () => {
  const examples = buildDevLoginExamples();

  it('should have one example per dev account, keyed by its key', () => {
    expect(Object.keys(examples)).toEqual(DEV_ACCOUNTS.map((a) => a.key));
  });

  it.each(DEV_ACCOUNTS)(
    '$key: signs in with its email, the shared password, and Swagger UI as the device',
    (account) => {
      expect(examples[account.key]).toEqual({
        summary: `Dev: ${account.shows}`,
        value: {
          identifier: account.email,
          password: DEV_ACCOUNT_PASSWORD,
          deviceName: SWAGGER_DEVICE_NAME,
        },
      });
    },
  );

  it.each(DEV_ACCOUNTS)('$key: example body passes LoginDto', async (account) => {
    const body = examples[account.key]?.value ?? {};
    const errors = await validate(plainToInstance(LoginDto, body), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    expect(errors).toEqual([]);
  });
});
