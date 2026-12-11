import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import Redis from 'ioredis';
import { redisConfig } from '@/config/redis.config';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private client: Redis | null = null;

  constructor(
    @Inject(redisConfig.KEY)
    private readonly config: ConfigType<typeof redisConfig>,
    private readonly logger: AppLoggerService,
  ) {}

  isEnabled(): boolean {
    return this.config.enabled;
  }

  async onModuleInit(): Promise<void> {
    if (!this.config.enabled) {
      this.logger.log('Redis cache disabled (REDIS_ENABLED=false)', CacheService.name);
      return;
    }

    this.client = new Redis({
      host: this.config.host,
      port: this.config.port,
      password: this.config.password,
      db: this.config.db,
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });

    this.client.on('error', (err) => {
      this.logger.error('Redis connection error', err.message, CacheService.name);
    });

    try {
      await this.client.connect();
      this.logger.log('Connected to Redis cache', CacheService.name);
    } catch (error) {
      this.logger.warn(
        `Redis unavailable at startup; continuing without cache (${error instanceof Error ? error.message : 'unknown error'})`,
        CacheService.name,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => this.client?.disconnect());
      this.client = null;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.client || this.client.status !== 'ready') return null;
    const raw = await this.client.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    if (!this.client || this.client.status !== 'ready') return;
    const ttl = ttlSeconds ?? this.config.cacheTtlSeconds;
    await this.client.set(key, JSON.stringify(value), 'EX', ttl);
  }

  async del(key: string): Promise<void> {
    if (!this.client || this.client.status !== 'ready') return;
    await this.client.del(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (!this.client || this.client.status !== 'ready') return;
    let cursor = '0';
    do {
      const [nextCursor, keys] = await this.client.scan(
        cursor,
        'MATCH',
        `${prefix}*`,
        'COUNT',
        100,
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } while (cursor !== '0');
  }

  async ping(): Promise<boolean> {
    if (!this.config.enabled) return true;
    if (!this.client) return false;
    const res = await this.client.ping();
    return res === 'PONG';
  }
}
