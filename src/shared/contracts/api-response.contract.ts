export interface ApiPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessContract<T> {
  success: true;
  message: string;
  data: T;
  meta?: ApiPaginationMeta;
}

export interface ApiErrorContract {
  success: false;
  message: string;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]> | unknown[];
    correlationId?: string;
  };
  timestamp: string;
  path: string;
}
