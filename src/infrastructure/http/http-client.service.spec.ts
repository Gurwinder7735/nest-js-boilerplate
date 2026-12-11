import axios, { AxiosError } from 'axios';
import { ExternalServiceException } from '@/common/exceptions/app.exception';
import { HttpClientService } from './http-client.service';

describe('HttpClientService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('retries idempotent GET once on 5xx and succeeds', async () => {
    const reqMock = jest
      .fn()
      .mockRejectedValueOnce(new AxiosError('Server error', 'ERR_BAD_RESPONSE'))
      .mockResolvedValueOnce({ data: { ok: true } });

    jest.spyOn(axios, 'create').mockReturnValue({ request: reqMock } as never);
    const service = new HttpClientService();

    const result = await service.request<{ ok: boolean }>({
      method: 'GET',
      url: 'https://api.example.com/status',
      serviceName: 'BillingAPI',
      retries: 1,
    });

    expect(result).toEqual({ ok: true });
    expect(reqMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry POST requests and throws ExternalServiceException', async () => {
    const reqMock = jest.fn().mockRejectedValue(new AxiosError('Down', 'ECONNREFUSED'));
    jest.spyOn(axios, 'create').mockReturnValue({ request: reqMock } as never);
    const service = new HttpClientService();

    await expect(
      service.request({
        method: 'POST',
        url: 'https://api.example.com/charge',
        serviceName: 'Payments',
        retries: 2,
      }),
    ).rejects.toBeInstanceOf(ExternalServiceException);
    expect(reqMock).toHaveBeenCalledTimes(1);
  });

  it('includes HTTP status in ExternalServiceException and does not retry 4xx', async () => {
    const err404 = new AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 404,
      statusText: 'Not Found',
      headers: {},
      config: {} as never,
      data: {},
    });
    const reqMock = jest.fn().mockRejectedValue(err404);
    jest.spyOn(axios, 'create').mockReturnValue({ request: reqMock } as never);
    const service = new HttpClientService();

    await expect(
      service.request({
        method: 'GET',
        url: 'https://api.example.com/missing',
        retries: 2,
      }),
    ).rejects.toThrow(/HTTP 404/);
    expect(reqMock).toHaveBeenCalledTimes(1);
  });
});
