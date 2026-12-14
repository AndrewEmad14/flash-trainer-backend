import { Controller, Get, Req } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request } from 'express';
import request from 'supertest';
import { applyTrustProxy } from '../../src/app.setup';
import { Public } from '../../src/common/decorators/public.decorator';
import { AUTH_THROTTLE } from '../../src/common/decorators/auth-throttle.decorator';
import { expectErrorEnvelope } from '../utils/assertions';
import { createTestApp, resetThrottling } from '../utils/create-test-app';
import { truncateAll } from '../utils/db';

/** Test-only route that echoes the client IP the app sees. Never part of the app. */
@Controller('test')
class ClientIpController {
  @Get('ip')
  @Public()
  ip(@Req() req: Request): { ip: string | undefined } {
    return { ip: req.ip };
  }
}

const FORGED = '1.1.1.1';

/**
 * Research D8: behind N proxies the app must see the client's address, never a value the
 * client wrote into X-Forwarded-For. The rate limit keys on that address.
 */
describe('trust proxy (003 research D8)', () => {
  let app: NestExpressApplication;

  const seenIp = async (forwardedFor: string): Promise<string> => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/test/ip')
      .set('X-Forwarded-For', forwardedFor)
      .expect(200);
    return (res.body as { data: { ip: string } }).data.ip;
  };
  let attempt = 0;
  /** A failed sign-in. Each uses a new identifier, so the per-account lockout never applies. */
  const login = (forwardedFor: string): request.Test => {
    attempt += 1;
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', forwardedFor)
      .send({
        identifier: `ghost${attempt}@example.com`,
        password: 'Wrong123',
        deviceName: 'test',
      });
  };

  beforeAll(async () => {
    app = await createTestApp({ controllers: [ClientIpController] });
  });

  beforeEach(() => {
    resetThrottling(app);
  });

  afterAll(async () => {
    await truncateAll(app);
    await app.close();
  });

  describe('with 0 hops (the default)', () => {
    beforeEach(() => {
      applyTrustProxy(app, 0);
    });

    it('should ignore X-Forwarded-For and use the connection address', async () => {
      const ip = await seenIp(`${FORGED}, 2.2.2.2`);

      expect(ip).not.toBe(FORGED);
      expect(ip).not.toBe('2.2.2.2');
      expect(ip).toMatch(/127\.0\.0\.1|::1/);
    });
  });

  describe('with 1 hop', () => {
    beforeEach(() => {
      applyTrustProxy(app, 1);
    });

    it('should see the entry the proxy added, never the forged leftmost one', async () => {
      await expect(seenIp(`${FORGED}, 2.2.2.2`)).resolves.toBe('2.2.2.2');
    });

    it('should give each client its own login limit, whatever it forges', async () => {
      for (let i = 0; i < AUTH_THROTTLE.limit; i += 1) {
        expectErrorEnvelope(await login(`9.9.9.${i}, 2.2.2.2`), 401, 'AUTH_INVALID_CREDENTIALS');
      }

      // Same client, new forged value: still limited.
      expectErrorEnvelope(await login(`${FORGED}, 2.2.2.2`), 429, 'RATE_LIMIT_EXCEEDED');
      // Another client behind the same proxy: its own limit.
      expectErrorEnvelope(await login('3.3.3.3'), 401, 'AUTH_INVALID_CREDENTIALS');
    });
  });

  describe('with 2 hops', () => {
    beforeEach(() => {
      applyTrustProxy(app, 2);
    });

    it('should read two entries back from the connection', async () => {
      await expect(seenIp(`${FORGED}, 2.2.2.2, 10.0.0.1`)).resolves.toBe('2.2.2.2');
    });
  });
});
