import { BadRequestException, Injectable, PipeTransform, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { isValidObjectId } from '@/database/utils/object-id.util';
import { ErrorCode } from '../enums/error-code.enum';

@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isValidObjectId(value)) {
      throw new BadRequestException({
        code: ErrorCode.INVALID_OBJECT_ID,
        message: `Invalid ObjectId: "${value}"`,
      });
    }
    return value;
  }
}

function collectValidationDetails(
  errors: ValidationError[],
  parentPath = '',
  acc: Record<string, string[]> = {},
): Record<string, string[]> {
  for (const error of errors) {
    const field = parentPath ? `${parentPath}.${error.property}` : error.property;
    if (error.constraints) {
      acc[field] = Object.values(error.constraints);
    }
    if (error.children && error.children.length > 0) {
      collectValidationDetails(error.children, field, acc);
    }
  }
  return acc;
}

export function createGlobalValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
    exceptionFactory: (errors: ValidationError[]) => {
      const details = collectValidationDetails(errors);
      return new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details,
      });
    },
  });
}
