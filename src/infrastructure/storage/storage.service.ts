import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { StorageAdapterType } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { ErrorCode } from '@/common/enums/error-code.enum';
import { EntityNotFoundException } from '@/common/exceptions/app.exception';
import { storageConfig } from '@/config/storage.config';
import { DatabaseService } from '@/database/database.service';
import { LocalStorageAdapter } from './local-storage.adapter';
import { S3StorageAdapter } from './s3-storage.adapter';
import type { StorageAdapter } from './storage.interface';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class StorageService {
  private readonly adapter: StorageAdapter;
  private readonly adapterType: StorageAdapterType;

  constructor(
    @Inject(storageConfig.KEY)
    private readonly config: ConfigType<typeof storageConfig>,
    private readonly db: DatabaseService,
  ) {
    if (config.driver === 's3') {
      if (!config.s3Bucket) {
        throw new Error('S3_BUCKET must be configured when STORAGE_DRIVER=s3');
      }
      this.adapterType = StorageAdapterType.S3;
      this.adapter = new S3StorageAdapter({
        bucket: config.s3Bucket,
        region: config.s3Region,
        endpoint: config.s3Endpoint,
        accessKeyId: config.s3AccessKeyId,
        secretAccessKey: config.s3SecretAccessKey,
      });
    } else {
      this.adapterType = StorageAdapterType.LOCAL;
      this.adapter = new LocalStorageAdapter(config.localPath);
    }
  }

  validateFile(file: UploadedFilePayload): void {
    if (!file || !file.buffer) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: 'No file provided',
      });
    }
    if (file.size > this.config.maxFileSizeBytes) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `File exceeds maximum allowed size (${this.config.maxFileSizeBytes} bytes)`,
      });
    }
    if (!this.config.allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `Unsupported file MIME type: ${file.mimetype}`,
      });
    }
  }

  async uploadFile(file: UploadedFilePayload, uploadedBy?: string) {
    this.validateFile(file);

    const safeExt = extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '');
    const storageKey = `${new Date().toISOString().slice(0, 10)}/${randomUUID()}${safeExt}`;

    await this.adapter.save({
      key: storageKey,
      buffer: file.buffer,
      mimeType: file.mimetype,
    });

    return this.db.storedFile.create({
      data: {
        originalName: file.originalname,
        storageKey,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        adapter: this.adapterType,
        uploadedBy,
      },
    });
  }

  async getFileContent(fileId: string) {
    const record = await this.db.storedFile.findUnique({ where: { id: fileId } });
    if (!record) {
      throw new EntityNotFoundException('File', fileId);
    }
    const buffer = await this.adapter.read(record.storageKey);
    return { record, buffer };
  }

  async deleteFile(fileId: string): Promise<void> {
    const record = await this.db.storedFile.findUnique({ where: { id: fileId } });
    if (!record) {
      throw new EntityNotFoundException('File', fileId);
    }
    await this.adapter.delete(record.storageKey);
    await this.db.storedFile.delete({ where: { id: fileId } });
  }
}
