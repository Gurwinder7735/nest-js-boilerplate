import { appConfig } from './app.config';
import { authConfig } from './auth.config';
import { databaseConfig } from './database.config';
import { redisConfig } from './redis.config';
import { mailConfig, storageConfig } from './storage.config';

describe('Config Loaders', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('loads default values when optional env vars are omitted', () => {
    delete process.env.NODE_ENV;
    delete process.env.PORT;
    delete process.env.API_PREFIX;
    delete process.env.APP_NAME;
    delete process.env.APP_URL;
    delete process.env.CORS_ORIGINS;
    delete process.env.SWAGGER_ENABLED;
    delete process.env.REQUEST_TIMEOUT_MS;
    delete process.env.BODY_LIMIT;
    delete process.env.LOG_LEVEL;
    delete process.env.THROTTLE_TTL_MS;
    delete process.env.THROTTLE_LIMIT;
    delete process.env.AUTH_THROTTLE_LIMIT;
    delete process.env.DATABASE_URL;
    delete process.env.JWT_ACCESS_SECRET;
    delete process.env.JWT_REFRESH_SECRET;
    delete process.env.JWT_ACCESS_EXPIRES_IN;
    delete process.env.JWT_REFRESH_EXPIRES_IN;
    delete process.env.COOKIE_SECURE;
    delete process.env.COOKIE_SAME_SITE;
    delete process.env.REDIS_ENABLED;
    delete process.env.QUEUE_ENABLED;
    delete process.env.REDIS_HOST;
    delete process.env.REDIS_PORT;
    delete process.env.REDIS_PASSWORD;
    delete process.env.REDIS_DB;
    delete process.env.CACHE_TTL_SECONDS;
    delete process.env.STORAGE_DRIVER;
    delete process.env.STORAGE_LOCAL_PATH;
    delete process.env.STORAGE_MAX_FILE_SIZE_BYTES;
    delete process.env.STORAGE_ALLOWED_MIME_TYPES;
    delete process.env.S3_BUCKET;
    delete process.env.S3_REGION;
    delete process.env.S3_ENDPOINT;
    delete process.env.S3_ACCESS_KEY_ID;
    delete process.env.S3_SECRET_ACCESS_KEY;
    delete process.env.MAIL_DRIVER;
    delete process.env.MAIL_FROM;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_SECURE;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASSWORD;

    const app = appConfig();
    expect(app.nodeEnv).toBe('development');
    expect(app.port).toBe(4000);
    expect(app.apiPrefix).toBe('api/v1');
    expect(app.swaggerEnabled).toBe(true);

    const db = databaseConfig();
    expect(db.url).toBe('');

    const auth = authConfig();
    expect(auth.cookieSecure).toBe(false);
    expect(auth.cookieSameSite).toBe('lax');

    const redis = redisConfig();
    expect(redis.enabled).toBe(false);
    expect(redis.password).toBeUndefined();

    const storage = storageConfig();
    expect(storage.driver).toBe('local');
    expect(storage.allowedMimeTypes).toContain('application/pdf');

    const mail = mailConfig();
    expect(mail.driver).toBe('log');
  });

  it('parses custom production env overrides', () => {
    process.env.NODE_ENV = 'production';
    process.env.PORT = '5050';
    process.env.API_PREFIX = '/api/v2/';
    process.env.CORS_ORIGINS = 'https://a.test, https://b.test';
    process.env.SWAGGER_ENABLED = 'false';
    process.env.DATABASE_URL = 'mongodb://localhost:27017/custom';
    process.env.JWT_ACCESS_SECRET = 'sec-a';
    process.env.JWT_REFRESH_SECRET = 'sec-r';
    process.env.COOKIE_SAME_SITE = 'strict';
    process.env.REDIS_ENABLED = 'true';
    process.env.QUEUE_ENABLED = 'true';
    process.env.REDIS_PASSWORD = 'pw';
    process.env.STORAGE_DRIVER = 's3';
    process.env.STORAGE_ALLOWED_MIME_TYPES = 'image/png';
    process.env.S3_BUCKET = 'bucket';
    process.env.S3_ENDPOINT = 'http://minio:9000';
    process.env.S3_ACCESS_KEY_ID = 'key';
    process.env.S3_SECRET_ACCESS_KEY = 'secret';
    process.env.MAIL_DRIVER = 'smtp';
    process.env.SMTP_HOST = 'smtp.test';
    process.env.SMTP_SECURE = 'true';
    process.env.SMTP_USER = 'user';
    process.env.SMTP_PASSWORD = 'pass';

    const app = appConfig();
    expect(app.isProduction).toBe(true);
    expect(app.apiPrefix).toBe('api/v2');
    expect(app.corsOrigins).toEqual(['https://a.test', 'https://b.test']);
    expect(app.swaggerEnabled).toBe(false);

    expect(databaseConfig().url).toBe('mongodb://localhost:27017/custom');
    expect(authConfig().cookieSecure).toBe(true);
    expect(authConfig().cookieSameSite).toBe('strict');
    expect(redisConfig().password).toBe('pw');
    expect(storageConfig().s3Bucket).toBe('bucket');
    expect(mailConfig().smtpSecure).toBe(true);
  });
});
