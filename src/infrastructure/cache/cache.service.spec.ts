import type { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { CacheService } from './cache.service';

const mockRedisInstance = {
  status: 'ready',
  on: jest.fn(),
  connect: jest.fn().mockResolvedValue(undefined),
  quit: jest.fn().mockResolvedValue('OK'),
  disconnect: jest.fn(),
  get: jest.fn(),
  set: jest.fn().mockResolvedValue('OK'),
  del: jest.fn().mockResolvedValue(1),
  scan: jest.fn(),
  ping: jest.fn().mockResolvedValue('PONG'),
};

jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn(() => mockRedisInstance),
}));

describe('CacheService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisInstance.status = 'ready';
    mockRedisInstance.connect.mockResolvedValue(undefined);
    mockRedisInstance.quit.mockResolvedValue('OK');
    mockRedisInstance.ping.mockResolvedValue('PONG');
  });

  it('behaves gracefully as no-op when REDIS_ENABLED=false', async () => {
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as AppLoggerService;
    const service = new CacheService(
      {
        enabled: false,
        queueEnabled: false,
        host: 'localhost',
        port: 6379,
        password: undefined,
        db: 0,
        cacheTtlSeconds: 300,
      },
      logger,
    );

    await service.onModuleInit();
    expect(service.isEnabled()).toBe(false);
    expect(await service.get('k')).toBeNull();
    await service.set('k', { a: 1 });
    await service.del('k');
    await service.delByPrefix('k:');
    expect(await service.ping()).toBe(true);
    await service.onModuleDestroy();
  });

  it('connects, reads/writes JSON, deletes by prefix, and shuts down when REDIS_ENABLED=true', async () => {
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as AppLoggerService;
    const service = new CacheService(
      {
        enabled: true,
        queueEnabled: false,
        host: 'localhost',
        port: 6379,
        password: undefined,
        db: 0,
        cacheTtlSeconds: 300,
      },
      logger,
    );

    expect(await service.ping()).toBe(false);
    await service.onModuleInit();
    expect(service.isEnabled()).toBe(true);

    mockRedisInstance.get.mockResolvedValueOnce(null);
    expect(await service.get('missing')).toBeNull();

    mockRedisInstance.get.mockResolvedValueOnce('{"ok":true}');
    expect(await service.get<{ ok: boolean }>('valid')).toEqual({ ok: true });

    mockRedisInstance.get.mockResolvedValueOnce('not-json');
    expect(await service.get('corrupt')).toBeNull();

    await service.set('valid', { ok: true }, 60);
    await service.del('valid');

    mockRedisInstance.scan
      .mockResolvedValueOnce(['1', ['k:1', 'k:2']])
      .mockResolvedValueOnce(['0', []]);
    await service.delByPrefix('k:');

    expect(await service.ping()).toBe(true);
    expect(mockRedisInstance.del).toHaveBeenCalledWith('k:1', 'k:2');

    mockRedisInstance.quit.mockRejectedValueOnce(new Error('quit failed'));
    await service.onModuleDestroy();
    expect(mockRedisInstance.disconnect).toHaveBeenCalled();
  });

  it('logs warning when Redis connection fails on startup', async () => {
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as AppLoggerService;
    mockRedisInstance.connect.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const service = new CacheService(
      {
        enabled: true,
        queueEnabled: false,
        host: 'localhost',
        port: 6379,
        password: undefined,
        db: 0,
        cacheTtlSeconds: 300,
      },
      logger,
    );

    await service.onModuleInit();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('ECONNREFUSED'),
      'CacheService',
    );
  });
});
