import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { LOG_DESTINATION } from '../../src/common/logging/logger.module';
// Type-only: erased at runtime, so these modules still load only after LOG_LEVEL is switched on.
import type * as CreateTestAppModule from '../utils/create-test-app';
import type * as DbModule from '../utils/db';

/**
 * Constitution Observability / T120: logs must never contain passwords, tokens or the
 * Authorization header. Runs real requests with logging switched on and inspects every line
 * pino writes. The app's log destination is swapped for an in-memory stream (LOG_DESTINATION),
 * which works the same on every OS and CI runner.
 */
describe('Log redaction (T120)', () => {
  const lines: string[] = [];
  const capture = { write: (chunk: string): void => void lines.push(chunk) };
  let app: NestExpressApplication;
  let previousLogLevel: string | undefined;

  const PASSWORD = 'sup3rSecretPass';

  beforeAll(async () => {
    // e2e tests run with LOG_LEVEL=silent; this suite needs real log output. The env is read
    // when AppModule is first loaded, so the app is loaded only after switching it on.
    previousLogLevel = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = 'info';
    const { createTestApp } = jest.requireActual<typeof CreateTestAppModule>(
      '../utils/create-test-app',
    );
    const { truncateAll } = jest.requireActual<typeof DbModule>('../utils/db');
    app = await createTestApp({ providers: [{ provide: LOG_DESTINATION, useValue: capture }] });
    await truncateAll(app);
  });

  afterAll(async () => {
    await app.close();
    process.env.LOG_LEVEL = previousLogLevel;
  });

  it('should log requests without any password, token or Authorization header', async () => {
    const server = app.getHttpServer();
    const registered = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Log Check',
      username: 'log_check',
      email: 'log.check@gmail.com',
      password: PASSWORD,
      passwordConfirmation: PASSWORD,
    });
    const { accessToken, refreshToken } = (
      registered.body as { data: { tokens: { accessToken: string; refreshToken: string } } }
    ).data.tokens;
    await request(server)
      .post('/api/v1/auth/login')
      .send({ identifier: 'log_check', password: PASSWORD });
    await request(server)
      .post('/api/v1/auth/login')
      .send({ identifier: 'log_check', password: 'wrongPass1' });
    await request(server).post('/api/v1/auth/refresh').send({ refreshToken });
    await request(server).get('/api/v1/users/me').set('Authorization', `Bearer ${accessToken}`);
    await request(server).get('/api/v1/links/verify-email?token=LINK-TOKEN-SECRET-123');
    await request(server)
      .post('/api/v1/auth/email-verification/confirm')
      .send({ token: 'BODY-TOKEN-SECRET-456' });

    const output = lines.join('\n');
    expect(output).toContain('request completed');
    for (const secret of [
      PASSWORD,
      'wrongPass1',
      accessToken,
      refreshToken,
      'LINK-TOKEN-SECRET-123',
      'BODY-TOKEN-SECRET-456',
    ]) {
      expect(output).not.toContain(secret);
    }
    expect(output.toLowerCase()).not.toContain('"authorization"');
    expect(output).toContain('token=[REDACTED]');
  });

  it('should never log profile values, on success or on a validation error (002 FR-020)', async () => {
    const server = app.getHttpServer();
    const registered = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Profile Log Check',
      username: 'profile_log',
      email: 'profile.log@gmail.com',
      password: PASSWORD,
      passwordConfirmation: PASSWORD,
    });
    const { accessToken } = (registered.body as { data: { tokens: { accessToken: string } } }).data
      .tokens;
    const auth = { Authorization: `Bearer ${accessToken}` };
    const from = lines.length;

    const onboarded = await request(server)
      .post('/api/v1/users/me/onboarding')
      .set(auth)
      .send({ dateOfBirth: '1999-09-09', gender: 'PREFER_NOT_TO_SAY', heightCm: 199.9 });
    const edited = await request(server)
      .patch('/api/v1/users/me/profile')
      .set(auth)
      .send({ weightKg: 123.4 });
    const rejected = await request(server)
      .patch('/api/v1/users/me/profile')
      .set(auth)
      .send({ heightCm: 271.95, dateOfBirth: '1988-08-31T00:00:00Z' });

    // The requests really ran, so their log lines are in the captured output.
    expect([onboarded.status, edited.status, rejected.status]).toEqual([200, 200, 400]);
    const output = lines.slice(from).join('\n');
    expect(output).toContain('/users/me/onboarding');
    expect(output).toContain('/users/me/profile');
    for (const value of [
      '1999-09-09',
      'PREFER_NOT_TO_SAY',
      '199.9',
      '123.4',
      '271.95',
      '1988-08-31',
    ]) {
      expect(output).not.toContain(value);
    }
  });

  it('should write JSON lines with the Cloud Logging severity (003 T030)', async () => {
    lines.length = 0;
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    await request(app.getHttpServer()).get('/api/v1/does-not-exist').expect(404);

    const entries = lines.map((line) => JSON.parse(line) as { level: number; severity: string });

    expect(entries).toContainEqual(expect.objectContaining({ level: 30, severity: 'INFO' }));
    expect(entries).toContainEqual(expect.objectContaining({ level: 40, severity: 'WARNING' }));
  });

  it('should write the log text under `message`, the field Cloud Logging shows (003 T038)', async () => {
    lines.length = 0;
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    const entries = lines.map((line) => JSON.parse(line) as Record<string, unknown>);

    expect(entries).toContainEqual(expect.objectContaining({ message: 'request completed' }));
    expect(entries.filter((entry) => 'msg' in entry)).toEqual([]);
  });
});
