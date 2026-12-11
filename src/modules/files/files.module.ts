import { Module } from '@nestjs/common';
import { StorageModule } from '@/infrastructure/storage/storage.module';
import { FilesController } from './controllers/files.controller';

@Module({
  imports: [StorageModule],
  controllers: [FilesController],
})
export class FilesModule {}
