import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { AppModule } from '@/app.module';
import { createGlobalValidationPipe } from '@/common/pipes/validation.pipe';
import { DatabaseService } from '@/database/database.service';

export async function createTestApp(): Promise<{
  app: INestApplication;
  db: DatabaseService;
}> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.useGlobalPipes(createGlobalValidationPipe());
  await app.init();

  const db = app.get(DatabaseService);
  return { app, db };
}
