import { Injectable } from '@nestjs/common';
import axios, { AxiosError, type AxiosInstance, type AxiosRequestConfig } from 'axios';
import { HEADER_NAMES } from '@/common/constants/app.constants';
import { ExternalServiceException } from '@/common/exceptions/app.exception';
import { getCorrelationId } from '@/infrastructure/logger/request-context';

export interface HttpRequestOptions extends AxiosRequestConfig {
  serviceName?: string;
  retries?: number;
}

@Injectable()
export class HttpClientService {
  private readonly client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      timeout: 10_000,
    });
  }

  async request<T>(options: HttpRequestOptions): Promise<T> {
    const { serviceName = 'ExternalService', retries = 1, headers, ...axiosConfig } = options;
    const method = (axiosConfig.method ?? 'GET').toUpperCase();
    const maxAttempts = method === 'GET' ? 1 + Math.max(0, retries) : 1;
    const correlationId = getCorrelationId();

    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await this.client.request<T>({
          ...axiosConfig,
          headers: {
            ...(correlationId ? { [HEADER_NAMES.CORRELATION_ID]: correlationId } : {}),
            ...(headers ?? {}),
          },
        });
        return res.data;
      } catch (err) {
        lastError = err;
        const shouldRetry =
          attempt < maxAttempts &&
          err instanceof AxiosError &&
          (!err.response || err.response.status >= 500);

        if (!shouldRetry) {
          break;
        }
      }
    }

    const message =
      lastError instanceof AxiosError
        ? lastError.response
          ? `HTTP ${lastError.response.status}`
          : lastError.message
        : 'Unexpected external request error';
    throw new ExternalServiceException(serviceName, message);
  }
}
