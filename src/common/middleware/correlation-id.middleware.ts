import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { HEADER_NAMES } from '@/common/constants/app.constants';
import { requestContextStorage } from '@/infrastructure/logger/request-context';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.headers[HEADER_NAMES.CORRELATION_ID];
    const correlationId =
      (Array.isArray(incoming) ? incoming[0] : incoming)?.trim() || randomUUID();

    req.headers[HEADER_NAMES.CORRELATION_ID] = correlationId;
    res.setHeader(HEADER_NAMES.CORRELATION_ID, correlationId);

    requestContextStorage.run({ correlationId }, () => {
      next();
    });
  }
}
