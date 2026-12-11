import { registerAs } from '@nestjs/config';

export const storageConfig = registerAs('storage', () => ({
  driver: (process.env.STORAGE_DRIVER as 'local' | 's3') ?? 'local',
  localPath: process.env.STORAGE_LOCAL_PATH ?? './uploads',
  maxFileSizeBytes: parseInt(process.env.STORAGE_MAX_FILE_SIZE_BYTES ?? '5242880', 10),
  allowedMimeTypes: (
    process.env.STORAGE_ALLOWED_MIME_TYPES ??
    'image/jpeg,image/png,image/webp,application/pdf,text/csv'
  )
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
  s3Bucket: process.env.S3_BUCKET ?? '',
  s3Region: process.env.S3_REGION ?? 'us-east-1',
  s3Endpoint: process.env.S3_ENDPOINT || undefined,
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID || undefined,
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY || undefined,
}));

export const mailConfig = registerAs('mail', () => ({
  driver: (process.env.MAIL_DRIVER as 'log' | 'smtp') ?? 'log',
  from: process.env.MAIL_FROM ?? 'no-reply@example.com',
  smtpHost: process.env.SMTP_HOST || undefined,
  smtpPort: parseInt(process.env.SMTP_PORT ?? '587', 10),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || undefined,
  smtpPassword: process.env.SMTP_PASSWORD || undefined,
}));
