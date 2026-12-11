import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from '../enums/error-code.enum';

export class AppException extends HttpException {
  readonly code: ErrorCode;
  readonly details?: Record<string, string[]> | unknown[];

  constructor(
    message: string,
    status: HttpStatus,
    code: ErrorCode,
    details?: Record<string, string[]> | unknown[],
  ) {
    super({ message, code, details }, status);
    this.code = code;
    this.details = details;
  }
}

export class BusinessConflictException extends AppException {
  constructor(message: string, details?: Record<string, string[]>) {
    super(message, HttpStatus.CONFLICT, ErrorCode.CONFLICT, details);
  }
}

export class EntityNotFoundException extends AppException {
  constructor(entity: string, identifier?: string) {
    const msg = identifier ? `${entity} (${identifier}) was not found` : `${entity} not found`;
    super(msg, HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND);
  }
}

export class ExternalServiceException extends AppException {
  constructor(serviceName: string, message = 'Upstream service request failed') {
    super(`${serviceName}: ${message}`, HttpStatus.BAD_GATEWAY, ErrorCode.EXTERNAL_SERVICE_ERROR);
  }
}
