export interface UploadInput {
  key: string;
  buffer: Buffer;
  mimeType: string;
}

export interface StorageAdapter {
  save(input: UploadInput): Promise<void>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}
