import { Writable } from 'node:stream';
import pino from 'pino';
import { REDACTED_PATHS, redactUrl, resolveRequestId } from './redaction';

/** Logs `payload` through a real pino logger set up like `LoggerModule`, returns the JSON. */
const logged = (payload: object): Record<string, unknown> => {
  let line = '';
  const sink = new Writable({
    write(chunk: Buffer, _encoding, done) {
      line += chunk.toString();
      done();
    },
  });
  pino({ redact: { paths: [...REDACTED_PATHS], censor: '[REDACTED]' } }, sink).info(payload);
  return JSON.parse(line) as Record<string, unknown>;
};

describe('REDACTED_PATHS', () => {
  const profile = { dateOfBirth: '2001-05-14', gender: 'MALE', heightCm: 180.5, weightKg: 72.3 };

  it('should redact the 002 profile fields inside a logged object', () => {
    const line = logged({ dto: { ...profile, fullName: 'Ahmed Ali' } });

    expect(line.dto).toEqual({
      dateOfBirth: '[REDACTED]',
      gender: '[REDACTED]',
      heightCm: '[REDACTED]',
      weightKg: '[REDACTED]',
      fullName: 'Ahmed Ali',
    });
  });

  it('should leave no profile value anywhere in the log line', () => {
    const text = JSON.stringify(logged({ user: profile }));

    for (const value of Object.values(profile)) {
      expect(text).not.toContain(String(value));
    }
  });

  it('should still redact the 001 secrets', () => {
    expect(logged({ body: { password: 's3cretPass', refreshToken: 'abc' } }).body).toEqual({
      password: '[REDACTED]',
      refreshToken: '[REDACTED]',
    });
  });
});

describe('redactUrl', () => {
  it('should mask token query parameters', () => {
    expect(redactUrl('/api/v1/links/verify-email?token=abc.def&x=1')).toBe(
      '/api/v1/links/verify-email?token=[REDACTED]&x=1',
    );
    expect(redactUrl('/x?a=1&refreshToken=secret')).toBe('/x?a=1&refreshToken=[REDACTED]');
  });

  it('should leave URLs without tokens unchanged', () => {
    expect(redactUrl('/api/v1/health')).toBe('/api/v1/health');
  });
});

describe('resolveRequestId', () => {
  it('should reuse a safe incoming id', () => {
    expect(resolveRequestId('abc-123_X.y')).toBe('abc-123_X.y');
    expect(resolveRequestId(['first', 'second'])).toBe('first');
  });

  it('should generate a UUID for missing or unsafe ids', () => {
    expect(resolveRequestId(undefined)).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId('<script>')).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId('x'.repeat(200))).toMatch(/^[0-9a-f-]{36}$/);
  });
});
