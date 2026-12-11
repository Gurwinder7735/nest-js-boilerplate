import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';

@Injectable()
export class DatabaseService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(private readonly logger: AppLoggerService) {
    super({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log('Connected to MongoDB via Prisma', DatabaseService.name);
    } catch (error) {
      this.logger.error(
        'Failed to connect to MongoDB on startup',
        error instanceof Error ? error.stack : undefined,
        DatabaseService.name,
      );
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log('Disconnected from MongoDB', DatabaseService.name);
  }

  async ping(): Promise<boolean> {
    await this.$runCommandRaw({ ping: 1 });
    return true;
  }
}
