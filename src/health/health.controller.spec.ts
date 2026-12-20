import { ServiceUnavailableException } from '@nestjs/common';
import { HealthIndicatorService, PrismaHealthIndicator } from '@nestjs/terminus';
import type { HealthCheckService } from '@nestjs/terminus';
import type { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';
import { HEALTH_DB_PING_TIMEOUT_MS } from './health.constants';

describe('HealthController', () => {
  const prisma = {} as PrismaService;

  it('should ping the database through terminus', async () => {
    const withTimeout = jest.fn().mockResolvedValue({ database: { status: 'up' } });
    const pingCheck = jest.fn().mockReturnValue({ withTimeout });
    const check = jest.fn(async (indicators: (() => Promise<unknown>)[]) => {
      for (const indicator of indicators) await indicator();
      return { status: 'ok', info: { database: { status: 'up' } } };
    });
    const controller = new HealthController(
      { check } as unknown as HealthCheckService,
      { pingCheck } as unknown as PrismaHealthIndicator,
      prisma,
    );

    await expect(controller.check()).resolves.toMatchObject({ status: 'ok' });
    expect(pingCheck).toHaveBeenCalledWith('database', prisma);
    expect(withTimeout).toHaveBeenCalledWith(HEALTH_DB_PING_TIMEOUT_MS);
  });

  it('should propagate the 503 that terminus throws when the database is down', async () => {
    const check = jest
      .fn()
      .mockRejectedValue(new ServiceUnavailableException({ database: { status: 'down' } }));
    const controller = new HealthController(
      { check } as unknown as HealthCheckService,
      { pingCheck: jest.fn() } as unknown as PrismaHealthIndicator,
      prisma,
    );

    await expect(controller.check()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('should wait for a database that answers after more than terminus default 1 s (003 T028)', async () => {
    // A sleeping Neon database answers late on the first request after a long idle.
    const wakeDelayMs = 1200;
    const slowPrisma = {
      $runCommandRaw: () => Promise.reject(new Error('Use the mongodb provider')),
      $queryRawUnsafe: () => new Promise((resolve) => setTimeout(resolve, wakeDelayMs)),
    };
    // A real terminus indicator, so its timeout applies; the check service just runs it.
    const indicator = new PrismaHealthIndicator(new HealthIndicatorService());
    const check = jest.fn(async (indicators: (() => Promise<unknown>)[]) => {
      const results = await Promise.all(indicators.map((run) => run()));
      return { status: 'ok', info: Object.assign({}, ...results) as object };
    });
    const controller = new HealthController(
      { check } as unknown as HealthCheckService,
      indicator,
      slowPrisma as unknown as PrismaService,
    );

    await expect(controller.check()).resolves.toMatchObject({
      info: { database: { status: 'up' } },
    });
  });
});
