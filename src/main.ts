import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { createGlobalValidationPipe } from '@/common/pipes/validation.pipe';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const logger = app.get(AppLoggerService);
  app.useLogger(logger);

  const config = app.get(ConfigService);
  const port = config.get<number>('app.port', 4000);
  const apiPrefix = config.get<string>('app.apiPrefix', 'api/v1');
  const appName = config.get<string>('app.name', 'Enterprise NestJS API');
  const corsOrigins = config.get<string[]>('app.corsOrigins', ['http://localhost:3000']);
  const bodyLimit = config.get<string>('app.bodyLimit', '1mb');
  const swaggerEnabled = config.get<boolean>('app.swaggerEnabled', true);

  app.setGlobalPrefix(apiPrefix);
  app.enableShutdownHooks();

  app.use(helmet());
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: bodyLimit }));
  app.use(express.urlencoded({ extended: true, limit: bodyLimit }));

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-correlation-id', 'x-csrf-token'],
  });

  app.useGlobalPipes(createGlobalValidationPipe());

  if (swaggerEnabled) {
    const swaggerDocConfig = new DocumentBuilder()
      .setTitle(appName)
      .setDescription('Reusable Enterprise NestJS + MongoDB (Prisma) API')
      .setVersion('1.0.0')
      .addBearerAuth()
      .addCookieAuth('access_token')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerDocConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(port);
  logger.log(`Server listening on http://localhost:${port}/${apiPrefix}`, 'Bootstrap');
  if (swaggerEnabled) {
    logger.log(`Swagger UI available at http://localhost:${port}/api/docs`, 'Bootstrap');
  }
}

void bootstrap();
