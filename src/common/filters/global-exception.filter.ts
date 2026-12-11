import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { getCorrelationId } from '@/infrastructure/logger/request-context';
import { HEADER_NAMES } from '../constants/app.constants';
import { ErrorCode } from '../enums/error-code.enum';

interface StandardErrorResponse {
  success: false;
  message: string;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]> | unknown[];
    correlationId?: string;
  };
  timestamp: string;
  path: string;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const headerCorr = request.headers[HEADER_NAMES.CORRELATION_ID];
    const correlationId =
      getCorrelationId() ?? (Array.isArray(headerCorr) ? headerCorr[0] : headerCorr) ?? 'unknown';

    const { status, code, message, details } = this.resolveException(exception);
    const isProduction = process.env.NODE_ENV === 'production';

    if (status >= 500) {
      this.logger.error(
        `[${request.method}] ${request.url} -> ${status} (${code}): ${message}`,
        isProduction || !(exception instanceof Error) ? undefined : exception.stack,
        GlobalExceptionFilter.name,
        { status, code, path: request.url },
      );
    } else {
      this.logger.warn(
        `[${request.method}] ${request.url} -> ${status} (${code}): ${message}`,
        GlobalExceptionFilter.name,
        { status, code, path: request.url },
      );
    }

    const safeMessage =
      isProduction && status >= 500 ? 'An unexpected internal server error occurred.' : message;

    const payload: StandardErrorResponse = {
      success: false,
      message: safeMessage,
      error: {
        code,
        message: safeMessage,
        ...(details !== undefined ? { details } : {}),
        correlationId,
      },
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    response.status(status).json(payload);
  }

  private resolveException(exception: unknown): {
    status: number;
    code: string;
    message: string;
    details?: Record<string, string[]> | unknown[];
  } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();

      if (typeof rawResponse === 'string') {
        return {
          status,
          code: this.mapStatusToCode(status),
          message: rawResponse,
        };
      }

      if (typeof rawResponse === 'object' && rawResponse !== null) {
        const obj = rawResponse as Record<string, unknown>;
        const rawMessage = obj.message;
        const message = Array.isArray(rawMessage)
          ? rawMessage.map(String).join(', ')
          : typeof rawMessage === 'string'
            ? rawMessage
            : 'Request failed';

        return {
          status,
          code: typeof obj.code === 'string' ? obj.code : this.mapStatusToCode(status),
          message,
          details: (obj.details as Record<string, string[]> | unknown[] | undefined) ?? undefined,
        };
      }
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.mapPrismaKnownError(exception);
    }

    if (exception instanceof Prisma.PrismaClientValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Invalid database query parameters.',
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ErrorCode.INTERNAL_ERROR,
      message:
        exception instanceof Error && process.env.NODE_ENV !== 'production'
          ? exception.message
          : 'An unexpected internal server error occurred.',
    };
  }

  private mapPrismaKnownError(error: Prisma.PrismaClientKnownRequestError): {
    status: number;
    code: ErrorCode;
    message: string;
    details?: Record<string, string[]>;
  } {
    switch (error.code) {
      case 'P2002': {
        const target = error.meta?.target;
        const field = Array.isArray(target)
          ? String(target[0] ?? 'field')
          : typeof target === 'string'
            ? target.replace(/^.*_(.+)_key$/, '$1')
            : 'resource';
        return {
          status: HttpStatus.CONFLICT,
          code: ErrorCode.CONFLICT,
          message: `A record with this ${field} already exists.`,
          details: { [field]: [`Duplicate ${field} value.`] },
        };
      }
      case 'P2025':
        return {
          status: HttpStatus.NOT_FOUND,
          code: ErrorCode.NOT_FOUND,
          message: 'Requested record was not found.',
        };
      case 'P2023':
        return {
          status: HttpStatus.BAD_REQUEST,
          code: ErrorCode.INVALID_OBJECT_ID,
          message: 'Invalid MongoDB ObjectId format.',
        };
      case 'P2003':
        return {
          status: HttpStatus.BAD_REQUEST,
          code: ErrorCode.BAD_REQUEST,
          message: 'Referenced record constraint failed.',
        };
      case 'P2031':
        return {
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          code: ErrorCode.INTERNAL_ERROR,
          message:
            'MongoDB must be configured as a replica set (rs0) to support Prisma transactions.',
        };
      default:
        return {
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          code: ErrorCode.INTERNAL_ERROR,
          message: 'A database error occurred.',
        };
    }
  }

  private mapStatusToCode(status: number): ErrorCode {
    switch (status as HttpStatus) {
      case HttpStatus.BAD_REQUEST:
        return ErrorCode.BAD_REQUEST;
      case HttpStatus.UNAUTHORIZED:
        return ErrorCode.UNAUTHORIZED;
      case HttpStatus.FORBIDDEN:
        return ErrorCode.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ErrorCode.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ErrorCode.CONFLICT;
      case HttpStatus.TOO_MANY_REQUESTS:
        return ErrorCode.RATE_LIMITED;
      case HttpStatus.REQUEST_TIMEOUT:
        return ErrorCode.REQUEST_TIMEOUT;
      default:
        return status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST;
    }
  }
}
