import { DEV_ACCOUNT_PASSWORD, DEV_ACCOUNTS } from './dev-accounts';

/**
 * Swagger text built from the dev accounts (contracts/swagger-dev-accounts.md, research D10).
 * Swagger is never enabled in production (`validateEnv`), so these never appear there.
 */

/** The heading of the cheat-sheet section, also used by tests to find it. */
export const DEV_ACCOUNTS_HEADING = '### Dev accounts (non-production only)';

/** Device name sent by the login examples, so these sessions stand out in the device list. */
export const SWAGGER_DEVICE_NAME = 'Swagger UI';

/** One named request-body example, in the OpenAPI `examples` shape Swagger UI shows as a picker. */
export interface DevLoginExample {
  summary: string;
  value: { identifier: string; password: string; deviceName: string };
}

/** Escapes a value for a Markdown table cell. */
const cell = (text: string): string => text.replaceAll('|', '\\|');

/**
 * The cheat-sheet section appended to the Swagger document description: the shared password
 * and one table row per dev account.
 */
export function buildDevAccountsMarkdown(): string {
  const rows = DEV_ACCOUNTS.map(
    (a) => `| ${cell(a.email)} | ${cell(a.username)} | ${cell(a.shows)} |`,
  );
  return [
    DEV_ACCOUNTS_HEADING,
    '',
    `All use the password \`${DEV_ACCOUNT_PASSWORD}\`. They're restored to this state every time ` +
      'the seed runs, which on the dev server is every deploy. Pick one from the examples on ' +
      '`POST /auth/login`.',
    '',
    '| Email | Username | Shows |',
    '|---|---|---|',
    ...rows,
  ].join('\n');
}

/** Named examples for the `POST /auth/login` request body, one per dev account, keyed by its key. */
export function buildDevLoginExamples(): Record<string, DevLoginExample> {
  return Object.fromEntries(
    DEV_ACCOUNTS.map((a) => [
      a.key,
      {
        summary: `Dev: ${a.shows}`,
        value: {
          identifier: a.email,
          password: DEV_ACCOUNT_PASSWORD,
          deviceName: SWAGGER_DEVICE_NAME,
        },
      },
    ]),
  );
}
