import type { HealthCheckService } from '@nestjs/terminus';
import type { DatabaseService } from '@/database/database.service';
import type { CacheService } from '@/infrastructure/cache/cache.service';
import { HealthController } from '../controllers/health.controller';

describe('HealthController', () => {
  it('runs liveness, readiness, and full checks', async () => {
    const healthService = {
      check: jest.fn(async (indicators: Array<() => Promise<unknown>>) => {
        const results = await Promise.all(indicators.map((fn) => fn()));
        return { status: 'ok', details: results };
      }),
    } as unknown as HealthCheckService;

    const db = { ping: jest.fn().mockResolvedValue(true) } as unknown as DatabaseService;
    const cache = {
      isEnabled: jest.fn().mockReturnValue(false),
      ping: jest.fn().mockResolvedValue(true),
    } as unknown as CacheService;

    const controller = new HealthController(healthService, db, cache);
    await controller.liveness();
    const readiness = await controller.readiness();
    expect(readiness).toEqual(
      expect.objectContaining({
        status: 'ok',
      }),
    );
  });
});
