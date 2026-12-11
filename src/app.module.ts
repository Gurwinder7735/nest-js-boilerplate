import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { GlobalExceptionFilter } from '@/common/filters/global-exception.filter';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/common/guards/permissions.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { LoggingInterceptor, TimeoutInterceptor } from '@/common/interceptors/http.interceptors';
import { CorrelationIdMiddleware } from '@/common/middleware/correlation-id.middleware';
import { ConfigurationModule } from '@/config/configuration.module';
import { DatabaseModule } from '@/database/database.module';
import { CacheModule } from '@/infrastructure/cache/cache.module';
import { EmailModule } from '@/infrastructure/email/email.module';
import { HttpClientModule } from '@/infrastructure/http/http-client.module';
import { LoggerModule } from '@/infrastructure/logger/logger.module';
import { QueueModule } from '@/infrastructure/queue/queue.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { FilesModule } from '@/modules/files/files.module';
import { HealthModule } from '@/modules/health/health.module';
import { JobsModule } from '@/modules/jobs/jobs.module';
import { PermissionsModule } from '@/modules/permissions/permissions.module';
import { RolesModule } from '@/modules/roles/roles.module';
import { UsersModule } from '@/modules/users/users.module';

@Module({
  imports: [
    ConfigurationModule,
    LoggerModule,
    DatabaseModule,
    CacheModule,
    QueueModule,
    EmailModule,
    HttpClientModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.get<number>('app.throttleTtlMs', 60_000),
          limit: config.get<number>('app.throttleLimit', 100),
        },
      ],
    }),
    AuthModule,
    UsersModule,
    RolesModule,
    PermissionsModule,
    HealthModule,
    FilesModule,
    JobsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    {
      provide: APP_INTERCEPTOR,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new TimeoutInterceptor(config.get<number>('app.requestTimeoutMs', 15_000)),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
