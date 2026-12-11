import { AppLoggerService } from './app-logger.service';
import { requestContextStorage } from './request-context';

describe('AppLoggerService', () => {
  it('logs all levels with request context metadata without throwing', () => {
    const logger = new AppLoggerService();
    requestContextStorage.run({ correlationId: 'corr-log', userId: 'u-1' }, () => {
      expect(() => {
        logger.log('info message', 'TestCtx', { extra: 1 });
        logger.warn('warn message', 'TestCtx');
        logger.error('error message', 'stack', 'TestCtx');
        logger.debug('debug message', 'TestCtx');
        logger.verbose('verbose message', 'TestCtx');
      }).not.toThrow();
    });
  });
});
