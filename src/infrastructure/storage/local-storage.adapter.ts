import { Injectable } from '@nestjs/common';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { StorageAdapter, UploadInput } from './storage.interface';

@Injectable()
export class LocalStorageAdapter implements StorageAdapter {
  constructor(private readonly baseDir: string) {}

  private resolveSafePath(key: string): string {
    const root = resolve(this.baseDir);
    const full = resolve(root, key);
    if (full !== root && !full.startsWith(`${root}${sep}`)) {
      throw new Error('Invalid storage key path traversal');
    }
    return full;
  }

  async save(input: UploadInput): Promise<void> {
    const fullPath = this.resolveSafePath(input.key);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, input.buffer);
  }

  async read(key: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(key);
    return readFile(fullPath);
  }

  async delete(key: string): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await unlink(fullPath).catch(() => undefined);
  }
}
