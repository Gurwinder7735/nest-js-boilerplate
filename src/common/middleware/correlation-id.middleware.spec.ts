import type { Request, Response } from 'express';
import { HEADER_NAMES } from '@/common/constants/app.constants';
import { getCorrelationId, setContextUserId } from '@/infrastructure/logger/request-context';
import { CorrelationIdMiddleware } from './correlation-id.middleware';

describe('CorrelationIdMiddleware', () => {
  it('propagates incoming correlation id or generates one inside AsyncLocalStorage', () => {
    const middleware = new CorrelationIdMiddleware();
    const setHeader = jest.fn();
    const req = { headers: { [HEADER_NAMES.CORRELATION_ID]: 'corr-abc' } } as unknown as Request;
    const res = { setHeader } as unknown as Response;

    let observedId: string | undefined;
    middleware.use(req, res, () => {
      setContextUserId('user-1');
      observedId = getCorrelationId();
    });

    expect(setHeader).toHaveBeenCalledWith(HEADER_NAMES.CORRELATION_ID, 'corr-abc');
    expect(observedId).toBe('corr-abc');

    const req2 = { headers: {} } as unknown as Request;
    middleware.use(req2, res, () => {
      observedId = getCorrelationId();
    });
    expect(observedId).toBeTruthy();
  });
});
