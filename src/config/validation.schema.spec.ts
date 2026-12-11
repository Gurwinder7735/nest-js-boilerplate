import { validateEnv } from './validation.schema';

describe('envValidationSchema', () => {
  const validEnv = {
    DATABASE_URL: 'mongodb://localhost:27017/test?replicaSet=rs0',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
  };

  it('parses valid environment with sensible defaults', () => {
    const parsed = validateEnv(validEnv);
    expect(parsed.PORT).toBe(4000);
    expect(parsed.API_PREFIX).toBe('api/v1');
    expect(parsed.REDIS_ENABLED).toBe(false);
    expect(parsed.SWAGGER_ENABLED).toBe(true);
  });

  it('throws clear error when required secrets or DATABASE_URL are missing/short', () => {
    expect(() => validateEnv({ DATABASE_URL: '' })).toThrow(/Environment validation failed/);
    expect(() => validateEnv({ ...validEnv, JWT_ACCESS_SECRET: 'short' })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });
});
