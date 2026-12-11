import { BadRequestException, HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '@/common/enums/error-code.enum';
import type { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { GlobalExceptionFilter } from './global-exception.filter';

describe('GlobalExceptionFilter', () => {
  const mockLogger = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  } as unknown as AppLoggerService;

  const createHost = () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const req = {
      method: 'POST',
      url: '/api/v1/users',
      headers: { 'x-correlation-id': 'corr-123' },
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;
    return { host, status, json };
  };

  it('formats HttpException with validation details and correlationId', () => {
    const filter = new GlobalExceptionFilter(mockLogger);
    const { host, status, json } = createHost();

    filter.catch(
      new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: { email: ['email must be an email'] },
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: 'Validation failed',
        error: expect.objectContaining({
          code: ErrorCode.VALIDATION_ERROR,
          details: { email: ['email must be an email'] },
          correlationId: 'corr-123',
        }),
        path: '/api/v1/users',
      }),
    );
  });

  it('maps Prisma known errors (P2002, P2025, P2023) safely', () => {
    const filter = new GlobalExceptionFilter(mockLogger);

    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
      code: 'P2002',
      clientVersion: '6.0.0',
      meta: { target: 'users_email_key' },
    });
    const h1 = createHost();
    filter.catch(p2002, h1.host);
    expect(h1.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(h1.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: ErrorCode.CONFLICT }),
      }),
    );

    const p2025 = new Prisma.PrismaClientKnownRequestError('Missing', {
      code: 'P2025',
      clientVersion: '6.0.0',
    });
    const h2 = createHost();
    filter.catch(p2025, h2.host);
    expect(h2.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);

    const p2023 = new Prisma.PrismaClientKnownRequestError('Bad id', {
      code: 'P2023',
      clientVersion: '6.0.0',
    });
    const h3 = createHost();
    filter.catch(p2023, h3.host);
    expect(h3.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(h3.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: ErrorCode.INVALID_OBJECT_ID }),
      }),
    );
  });

  it('suppresses internal error messages in production', () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const filter = new GlobalExceptionFilter(mockLogger);
    const { host, status, json } = createHost();

    filter.catch(new Error('mongodb://secret-connection-leak'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'An unexpected internal server error occurred.',
      }),
    );
    process.env.NODE_ENV = prevEnv;
  });

  it('handles string HttpException, PrismaClientValidationError, and HTTP 401/403/404/429', () => {
    const filter = new GlobalExceptionFilter(mockLogger);
    const { UnauthorizedException, ForbiddenException, NotFoundException } =
      jest.requireActual('@nestjs/common');

    const h1 = createHost();
    filter.catch(new UnauthorizedException('No token'), h1.host);
    expect(h1.status).toHaveBeenCalledWith(401);

    const h2 = createHost();
    filter.catch(new ForbiddenException('Forbidden'), h2.host);
    expect(h2.status).toHaveBeenCalledWith(403);

    const h3 = createHost();
    filter.catch(new NotFoundException('Missing'), h3.host);
    expect(h3.status).toHaveBeenCalledWith(404);

    const h4 = createHost();
    filter.catch(
      new Prisma.PrismaClientValidationError('Bad query', { clientVersion: '6.0.0' }),
      h4.host,
    );
    expect(h4.status).toHaveBeenCalledWith(400);

    const { ConflictException } = jest.requireActual('@nestjs/common');
    const h5 = createHost();
    filter.catch(new ConflictException('Already exists'), h5.host);
    expect(h5.status).toHaveBeenCalledWith(409);

    const p2003 = new Prisma.PrismaClientKnownRequestError('FK failed', {
      code: 'P2003',
      clientVersion: '6.0.0',
    });
    const h6 = createHost();
    filter.catch(p2003, h6.host);
    expect(h6.status).toHaveBeenCalledWith(400);

    const p9999 = new Prisma.PrismaClientKnownRequestError('Other', {
      code: 'P9999',
      clientVersion: '6.0.0',
    });
    const h7 = createHost();
    filter.catch(p9999, h7.host);
    expect(h7.status).toHaveBeenCalledWith(500);
  });
});
