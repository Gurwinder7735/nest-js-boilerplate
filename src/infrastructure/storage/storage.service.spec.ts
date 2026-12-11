import { BadRequestException } from '@nestjs/common';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseService } from '@/database/database.service';
import { LocalStorageAdapter } from './local-storage.adapter';
import { StorageService } from './storage.service';

describe('StorageService & LocalStorageAdapter', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'nest-storage-test-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('prevents directory traversal in LocalStorageAdapter and reads/writes safely', async () => {
    const adapter = new LocalStorageAdapter(tempDir);
    await expect(
      adapter.save({ key: '../../etc/passwd', buffer: Buffer.from('x'), mimeType: 'text/plain' }),
    ).rejects.toThrow(/traversal/i);

    await adapter.save({
      key: '2026/file.txt',
      buffer: Buffer.from('hello'),
      mimeType: 'text/plain',
    });
    expect((await adapter.read('2026/file.txt')).toString()).toBe('hello');
    await adapter.delete('2026/file.txt');
  });

  it('validates file size and MIME type before persisting metadata', async () => {
    const db = {
      storedFile: {
        create: jest.fn().mockResolvedValue({ id: 'f1', originalName: 'avatar.png' }),
        findUnique: jest.fn(),
        delete: jest.fn(),
      },
    } as unknown as DatabaseService;

    const service = new StorageService(
      {
        driver: 'local',
        localPath: tempDir,
        maxFileSizeBytes: 100,
        allowedMimeTypes: ['image/png'],
        s3Bucket: '',
        s3Region: 'us-east-1',
        s3Endpoint: undefined,
        s3AccessKeyId: undefined,
        s3SecretAccessKey: undefined,
      },
      db,
    );

    expect(() =>
      service.validateFile({
        originalname: 'bad.exe',
        mimetype: 'application/x-msdownload',
        size: 10,
        buffer: Buffer.from('abc'),
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.validateFile({
        originalname: 'big.png',
        mimetype: 'image/png',
        size: 101,
        buffer: Buffer.alloc(101),
      }),
    ).toThrow(BadRequestException);

    const saved = await service.uploadFile(
      {
        originalname: 'avatar.png',
        mimetype: 'image/png',
        size: 5,
        buffer: Buffer.from('12345'),
      },
      '507f1f77bcf86cd799439011',
    );
    expect(saved.id).toBe('f1');

    await expect(service.getFileContent('missing')).rejects.toThrow(/not found/i);
    await expect(service.deleteFile('missing')).rejects.toThrow(/not found/i);

    const savedKey = (db.storedFile.create as jest.Mock).mock.calls[0][0].data.storageKey as string;
    (db.storedFile.findUnique as jest.Mock).mockResolvedValue({
      id: 'f1',
      storageKey: savedKey,
      originalName: 'avatar.png',
      mimeType: 'image/png',
      sizeBytes: 5,
    });

    const content = await service.getFileContent('f1');
    expect(content.buffer.toString()).toBe('12345');

    await service.deleteFile('f1');
    expect(db.storedFile.delete).toHaveBeenCalledWith({ where: { id: 'f1' } });
  });

  it('validates S3 bucket requirement and supports S3 driver initialization', () => {
    const db = {} as DatabaseService;

    expect(
      () =>
        new StorageService(
          {
            driver: 's3',
            localPath: tempDir,
            maxFileSizeBytes: 100,
            allowedMimeTypes: ['image/png'],
            s3Bucket: '',
            s3Region: 'us-east-1',
            s3Endpoint: undefined,
            s3AccessKeyId: undefined,
            s3SecretAccessKey: undefined,
          },
          db,
        ),
    ).toThrow(/S3_BUCKET/);

    const s3Service = new StorageService(
      {
        driver: 's3',
        localPath: tempDir,
        maxFileSizeBytes: 100,
        allowedMimeTypes: ['image/png'],
        s3Bucket: 'app-bucket',
        s3Region: 'us-east-1',
        s3Endpoint: 'http://localhost:9000',
        s3AccessKeyId: 'key',
        s3SecretAccessKey: 'secret',
      },
      db,
    );
    expect(s3Service).toBeDefined();
  });
});
