import { RequestTimeoutException, type CallHandler, type ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError, TimeoutError } from 'rxjs';
import type { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { LoggingInterceptor, TimeoutInterceptor } from './http.interceptors';

describe('HTTP Interceptors', () => {
  it('LoggingInterceptor logs completed HTTP request', async () => {
    const logger = { log: jest.fn() } as unknown as AppLoggerService;
    const interceptor = new LoggingInterceptor(logger);
    const ctx = {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', url: '/api/v1/health' }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as unknown as ExecutionContext;
    const next: CallHandler = { handle: () => of({ ok: true }) };

    const result = await lastValueFrom(interceptor.intercept(ctx, next));
    expect(result).toEqual({ ok: true });
    expect(logger.log).toHaveBeenCalledWith(
      expect.stringContaining('GET /api/v1/health 200'),
      'HTTP',
      expect.objectContaining({ statusCode: 200 }),
    );
  });

  it('TimeoutInterceptor maps TimeoutError to RequestTimeoutException', async () => {
    const interceptor = new TimeoutInterceptor(50);
    const ctx = {} as ExecutionContext;
    const next: CallHandler = { handle: () => throwError(() => new TimeoutError()) };

    await expect(lastValueFrom(interceptor.intercept(ctx, next))).rejects.toBeInstanceOf(
      RequestTimeoutException,
    );
  });

  it('skips non-http LoggingInterceptor contexts and rethrows non-timeout errors', async () => {
    const logger = { log: jest.fn() } as unknown as AppLoggerService;
    const logging = new LoggingInterceptor(logger);
    const nonHttpCtx = { getType: () => 'rpc' } as unknown as ExecutionContext;
    const okRes = await lastValueFrom(
      logging.intercept(nonHttpCtx, { handle: () => of('rpc-ok') }),
    );
    expect(okRes).toBe('rpc-ok');
    expect(logger.log).not.toHaveBeenCalled();

    const timeoutInterceptor = new TimeoutInterceptor(50);
    await expect(
      lastValueFrom(
        timeoutInterceptor.intercept({} as ExecutionContext, {
          handle: () => throwError(() => new Error('boom')),
        }),
      ),
    ).rejects.toThrow('boom');
  });
});
