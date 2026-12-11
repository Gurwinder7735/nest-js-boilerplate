import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AppModule } from '@/app.module';

/**
 * Generates openapi/openapi.json from NestJS Swagger decorators without starting the HTTP server.
 * Consuming Next.js frontends can run openapi-typescript against this artifact.
 */
async function generateOpenApi(): Promise<void> {
  process.env.DATABASE_URL =
    process.env.DATABASE_URL ?? 'mongodb://localhost:27017/openapi_gen?replicaSet=rs0';
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET ?? 'openapi-placeholder-access-secret-32chars';
  process.env.JWT_REFRESH_SECRET =
    process.env.JWT_REFRESH_SECRET ?? 'openapi-placeholder-refresh-secret-32char';
  process.env.REDIS_ENABLED = 'false';
  process.env.QUEUE_ENABLED = 'false';

  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1');

  const config = new DocumentBuilder()
    .setTitle('Enterprise NestJS API')
    .setDescription('Generated OpenAPI specification for frontend type generation')
    .setVersion('1.0.0')
    .addBearerAuth()
    .addCookieAuth('access_token')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  const outDir = resolve(process.cwd(), 'openapi');
  await mkdir(outDir, { recursive: true });
  await writeFile(
    resolve(outDir, 'openapi.json'),
    `${JSON.stringify(document, null, 2)}\n`,
    'utf8',
  );
  await app.close();
}

void generateOpenApi();
