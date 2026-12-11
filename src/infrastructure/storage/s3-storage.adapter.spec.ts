import { S3StorageAdapter } from './s3-storage.adapter';

describe('S3StorageAdapter', () => {
  it('sends PutObject, GetObject, and DeleteObject commands', async () => {
    const adapter = new S3StorageAdapter({
      bucket: 'my-bucket',
      region: 'us-east-1',
      endpoint: 'http://localhost:9000',
      accessKeyId: 'ak',
      secretAccessKey: 'sk',
    });

    const sendMock = jest
      .fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: { transformToByteArray: () => Promise.resolve(new Uint8Array([104, 105])) },
      })
      .mockResolvedValueOnce({});

    (adapter as unknown as { client: { send: typeof sendMock } }).client.send = sendMock;

    await adapter.save({ key: 'k1', buffer: Buffer.from('hi'), mimeType: 'text/plain' });
    const content = await adapter.read('k1');
    await adapter.delete('k1');

    expect(content.toString()).toBe('hi');
    expect(sendMock).toHaveBeenCalledTimes(3);
  });
});
