import { registerAs } from '@nestjs/config';

export const appConfig = registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parseInt(process.env.PORT ?? '4000', 10),
  apiPrefix: (process.env.API_PREFIX ?? 'api/v1').replace(/^\/+|\/+$/g, ''),
  name: process.env.APP_NAME ?? 'Enterprise NestJS API',
  url: process.env.APP_URL ?? 'http://localhost:4000',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  swaggerEnabled: process.env.SWAGGER_ENABLED !== 'false',
  requestTimeoutMs: parseInt(process.env.REQUEST_TIMEOUT_MS ?? '15000', 10),
  bodyLimit: process.env.BODY_LIMIT ?? '1mb',
  logLevel: process.env.LOG_LEVEL ?? 'info',
  throttleTtlMs: parseInt(process.env.THROTTLE_TTL_MS ?? '60000', 10),
  throttleLimit: parseInt(process.env.THROTTLE_LIMIT ?? '100', 10),
  authThrottleLimit: parseInt(process.env.AUTH_THROTTLE_LIMIT ?? '10', 10),
}));
