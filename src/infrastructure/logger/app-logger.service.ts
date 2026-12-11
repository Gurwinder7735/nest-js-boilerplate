import { Injectable, LoggerService } from '@nestjs/common';
import pino, { type Logger } from 'pino';
import { getCorrelationId, requestContextStorage } from './request-context';

const REDACT_PATHS = [
  'password',
  'passwordHash',
  'pin',
  'token',
  'accessToken',
  'refreshToken',
  'req.headers.authorization',
  'req.headers.cookie',
  '*.password',
  '*.passwordHash',
  '*.accessToken',
  '*.refreshToken',
  '*.token',
];

@Injectable()
export class AppLoggerService implements LoggerService {
  private readonly logger: Logger;

  constructor() {
    const isDev = process.env.NODE_ENV === 'development';
    const level = process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info');

    this.logger = pino({
      level,
      redact: {
        paths: REDACT_PATHS,
        censor: '[REDACTED]',
      },
      mixin() {
        const store = requestContextStorage.getStore();
        return store
          ? {
              correlationId: store.correlationId,
              ...(store.userId ? { userId: store.userId } : {}),
            }
          : {};
      },
      transport: isDev
        ? {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss.l',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
    });
  }

  log(message: unknown, context?: string, meta?: Record<string, unknown>): void {
    this.logger.info({ context, ...meta, correlationId: getCorrelationId() }, String(message));
  }

  error(message: unknown, trace?: string, context?: string, meta?: Record<string, unknown>): void {
    this.logger.error(
      { context, ...(trace ? { trace } : {}), ...meta, correlationId: getCorrelationId() },
      String(message),
    );
  }

  warn(message: unknown, context?: string, meta?: Record<string, unknown>): void {
    this.logger.warn({ context, ...meta, correlationId: getCorrelationId() }, String(message));
  }

  debug(message: unknown, context?: string, meta?: Record<string, unknown>): void {
    this.logger.debug({ context, ...meta, correlationId: getCorrelationId() }, String(message));
  }

  verbose(message: unknown, context?: string, meta?: Record<string, unknown>): void {
    this.logger.trace({ context, ...meta, correlationId: getCorrelationId() }, String(message));
  }
}
