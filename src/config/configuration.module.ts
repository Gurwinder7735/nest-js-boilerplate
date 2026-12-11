import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { appConfig } from './app.config';
import { authConfig } from './auth.config';
import { databaseConfig } from './database.config';
import { redisConfig } from './redis.config';
import { mailConfig, storageConfig } from './storage.config';
import { validateEnv } from './validation.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      load: [appConfig, databaseConfig, authConfig, redisConfig, storageConfig, mailConfig],
      validate: validateEnv,
    }),
  ],
})
export class ConfigurationModule {}
