import type { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { DatabaseService } from './database.service';

describe('DatabaseService', () => {
  it('connects on init, pings, disconnects on destroy, and logs connection failures', async () => {
    const logger = { log: jest.fn(), error: jest.fn() } as unknown as AppLoggerService;
    const db = new DatabaseService(logger);

    const connectSpy = jest.spyOn(db, '$connect').mockResolvedValue(undefined);
    const disconnectSpy = jest.spyOn(db, '$disconnect').mockResolvedValue(undefined);
    const cmdSpy = jest.spyOn(db, '$runCommandRaw').mockResolvedValue({ ok: 1 });

    await db.onModuleInit();
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(await db.ping()).toBe(true);
    expect(cmdSpy).toHaveBeenCalledWith({ ping: 1 });

    await db.onModuleDestroy();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    connectSpy.mockRejectedValueOnce(new Error('Mongo unreachable'));
    await expect(db.onModuleInit()).rejects.toThrow('Mongo unreachable');
    expect(logger.error).toHaveBeenCalled();
  });
});
