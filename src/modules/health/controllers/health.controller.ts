import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService, type HealthIndicatorResult } from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '@/common/decorators/auth.decorators';
import { DatabaseService } from '@/database/database.service';
import { CacheService } from '@/infrastructure/cache/cache.service';

@ApiTags('Health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: DatabaseService,
    private readonly cache: CacheService,
  ) {}

  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'Full dependency health check (MongoDB + optional Redis)' })
  check() {
    return this.health.check([() => this.checkMongo(), () => this.checkRedis()]);
  }

  @Get('liveness')
  @HealthCheck()
  @ApiOperation({ summary: 'Liveness probe' })
  liveness() {
    return this.health.check([]);
  }

  @Get('readiness')
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness probe checking MongoDB and Redis when enabled' })
  readiness() {
    return this.health.check([() => this.checkMongo(), () => this.checkRedis()]);
  }

  private async checkMongo(): Promise<HealthIndicatorResult> {
    try {
      await this.db.ping();
      return { mongodb: { status: 'up' } };
    } catch (error) {
      return {
        mongodb: {
          status: 'down',
          message: error instanceof Error ? error.message : 'MongoDB ping failed',
        },
      };
    }
  }

  private async checkRedis(): Promise<HealthIndicatorResult> {
    if (!this.cache.isEnabled()) {
      return { redis: { status: 'up', mode: 'disabled' } };
    }
    const ok = await this.cache.ping();
    return { redis: { status: ok ? 'up' : 'down' } };
  }
}
