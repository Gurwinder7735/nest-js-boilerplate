import type { PaginationMeta } from './pagination.util';

export interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export function successResponse<T>(data: T, message = 'Success'): ApiSuccessEnvelope<T> {
  return {
    success: true,
    message,
    data,
  };
}

export function paginatedResponse<T>(
  data: T[],
  meta: PaginationMeta,
  message = 'Records retrieved successfully',
): ApiSuccessEnvelope<T[]> {
  return {
    success: true,
    message,
    data,
    meta,
  };
}
