import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  RequestTimeoutException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { catchError, Observable, tap, throwError, timeout, TimeoutError } from 'rxjs';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { ErrorCode } from '../enums/error-code.enum';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: AppLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const startedAt = Date.now();

    return next.handle().pipe(
      tap(() => {
        const durationMs = Date.now() - startedAt;
        this.logger.log(`${req.method} ${req.url} ${res.statusCode} (${durationMs}ms)`, 'HTTP', {
          method: req.method,
          path: req.url,
          statusCode: res.statusCode,
          durationMs,
        });
      }),
    );
  }
}

@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  constructor(private readonly timeoutMs = 15_000) {}

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      timeout(this.timeoutMs),
      catchError((err: unknown) => {
        if (err instanceof TimeoutError) {
          return throwError(
            () =>
              new RequestTimeoutException({
                code: ErrorCode.REQUEST_TIMEOUT,
                message: 'Request timed out',
              }),
          );
        }
        return throwError(() => err);
      }),
    );
  }
}
