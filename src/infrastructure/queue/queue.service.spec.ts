import type { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { QueueService } from './queue.service';

const mockQueue = {
  add: jest.fn().mockResolvedValue({ id: 'job-1', name: 'welcome-email' }),
  getJob: jest.fn(),
  close: jest.fn().mockResolvedValue(undefined),
};

const mockWorker = {
  on: jest.fn(),
  close: jest.fn().mockResolvedValue(undefined),
};

let capturedProcessor:
  ((job: { id: string; name: string; data: { taskType: string } }) => Promise<void>) | undefined;

jest.mock('bullmq', () => ({
  Queue: jest.fn(() => mockQueue),
  Worker: jest.fn((_name, processor) => {
    capturedProcessor = processor;
    return mockWorker;
  }),
}));

describe('QueueService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    capturedProcessor = undefined;
  });

  it('handles disabled queue mode safely without Redis', async () => {
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as AppLoggerService;
    const service = new QueueService(
      {
        enabled: false,
        queueEnabled: false,
        host: 'localhost',
        port: 6379,
        password: undefined,
        db: 0,
        cacheTtlSeconds: 300,
      },
      logger,
    );

    service.onModuleInit();
    expect(service.isEnabled()).toBe(false);

    const job = await service.enqueueBackgroundJob('welcome-email', {
      taskType: 'welcome-email',
      recipientEmail: 'ada@example.com',
    });
    expect(job.mode).toBe('inline-disabled');
    expect(await service.getJobStatus(job.id)).toBeNull();
    await service.onModuleDestroy();
  });

  it('enqueues jobs, inspects status, processes jobs, and shuts down when enabled', async () => {
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as AppLoggerService;
    const service = new QueueService(
      {
        enabled: true,
        queueEnabled: true,
        host: 'localhost',
        port: 6379,
        password: undefined,
        db: 0,
        cacheTtlSeconds: 300,
      },
      logger,
    );

    service.onModuleInit();
    expect(service.isEnabled()).toBe(true);

    const info = await service.enqueueBackgroundJob('welcome-email', {
      taskType: 'welcome-email',
      recipientEmail: 'ada@example.com',
    });
    expect(info.mode).toBe('bullmq');
    expect(info.id).toBe('job-1');

    mockQueue.getJob.mockResolvedValueOnce(null);
    expect(await service.getJobStatus('missing')).toBeNull();

    mockQueue.getJob.mockResolvedValueOnce({
      id: 'job-1',
      name: 'welcome-email',
      attemptsMade: 1,
      failedReason: undefined,
      getState: jest.fn().mockResolvedValue('completed'),
    });
    expect(await service.getJobStatus('job-1')).toEqual({
      id: 'job-1',
      name: 'welcome-email',
      state: 'completed',
      attemptsMade: 1,
      failedReason: undefined,
    });

    await capturedProcessor?.({
      id: 'job-1',
      name: 'welcome-email',
      data: { taskType: 'welcome-email' },
    });

    await service.onModuleDestroy();
    expect(mockWorker.close).toHaveBeenCalled();
    expect(mockQueue.close).toHaveBeenCalled();
  });
});
