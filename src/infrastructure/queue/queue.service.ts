import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Queue, Worker, type Job } from 'bullmq';
import { redisConfig } from '@/config/redis.config';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { QUEUE_NAMES, type BackgroundJobPayload } from './queue.constants';

export interface EnqueuedJobInfo {
  id: string;
  name: string;
  queue: string;
  mode: 'bullmq' | 'inline-disabled';
}

export interface JobStatusInfo {
  id: string;
  name: string;
  state: string;
  attemptsMade: number;
  failedReason?: string;
}

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private queue: Queue<BackgroundJobPayload> | null = null;
  private worker: Worker<BackgroundJobPayload> | null = null;

  constructor(
    @Inject(redisConfig.KEY)
    private readonly config: ConfigType<typeof redisConfig>,
    private readonly logger: AppLoggerService,
  ) {}

  isEnabled(): boolean {
    return this.config.enabled && this.config.queueEnabled;
  }

  onModuleInit(): void {
    if (!this.isEnabled()) {
      this.logger.log(
        'BullMQ queue worker disabled (enable REDIS_ENABLED=true and QUEUE_ENABLED=true)',
        QueueService.name,
      );
      return;
    }

    const connection = {
      host: this.config.host,
      port: this.config.port,
      password: this.config.password,
      db: this.config.db,
      maxRetriesPerRequest: null,
    };

    this.queue = new Queue<BackgroundJobPayload>(QUEUE_NAMES.BACKGROUND_TASKS, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });

    this.worker = new Worker<BackgroundJobPayload>(
      QUEUE_NAMES.BACKGROUND_TASKS,
      async (job: Job<BackgroundJobPayload>) => {
        await this.processJob(job);
      },
      { connection },
    );

    this.worker.on('completed', (job) => {
      this.logger.log(`Job ${job.name} (${job.id}) completed`, QueueService.name);
    });

    this.worker.on('failed', (job, err) => {
      this.logger.error(
        `Job ${job?.name ?? 'unknown'} (${job?.id ?? 'n/a'}) failed: ${err.message}`,
        err.stack,
        QueueService.name,
      );
    });

    this.logger.log('BullMQ queue and worker initialized', QueueService.name);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
      this.worker = null;
    }
    if (this.queue) {
      await this.queue.close();
      this.queue = null;
    }
  }

  async enqueueBackgroundJob(
    name: string,
    payload: BackgroundJobPayload,
  ): Promise<EnqueuedJobInfo> {
    if (!this.queue) {
      this.logger.log(
        `Queue disabled — skipped enqueue for "${name}" (${payload.taskType})`,
        QueueService.name,
      );
      return {
        id: `disabled-${Date.now()}`,
        name,
        queue: QUEUE_NAMES.BACKGROUND_TASKS,
        mode: 'inline-disabled',
      };
    }

    const job = await this.queue.add(name, payload);
    return {
      id: String(job.id),
      name: job.name,
      queue: QUEUE_NAMES.BACKGROUND_TASKS,
      mode: 'bullmq',
    };
  }

  async getJobStatus(jobId: string): Promise<JobStatusInfo | null> {
    if (!this.queue) {
      return null;
    }
    const job = await this.queue.getJob(jobId);
    if (!job) return null;
    const state = await job.getState();
    return {
      id: String(job.id),
      name: job.name,
      state,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
    };
  }

  private async processJob(job: Job<BackgroundJobPayload>): Promise<void> {
    this.logger.log(
      `Processing background job ${job.name} (${job.id}) taskType=${job.data.taskType}`,
      QueueService.name,
    );
    await Promise.resolve();
  }
}
