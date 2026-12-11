import { registerAs } from '@nestjs/config';

export const redisConfig = registerAs('redis', () => ({
  enabled: process.env.REDIS_ENABLED === 'true',
  queueEnabled: process.env.QUEUE_ENABLED === 'true',
  host: process.env.REDIS_HOST ?? 'localhost',
  port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
  password: process.env.REDIS_PASSWORD || undefined,
  db: parseInt(process.env.REDIS_DB ?? '0', 10),
  cacheTtlSeconds: parseInt(process.env.CACHE_TTL_SECONDS ?? '300', 10),
}));
