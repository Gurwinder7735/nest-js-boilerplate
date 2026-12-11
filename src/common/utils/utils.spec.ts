import { isValidObjectId } from '@/database/utils/object-id.util';
import { generateOpaqueToken, sha256Hex } from './crypto.util';
import { buildPaginationMeta, getSkipTake } from './pagination.util';
import { paginatedResponse, successResponse } from './response.util';

describe('Common Utilities', () => {
  it('crypto helpers hash consistently and generate random opaque tokens', () => {
    const t1 = generateOpaqueToken(16);
    const t2 = generateOpaqueToken(16);
    expect(t1).toHaveLength(32);
    expect(t1).not.toBe(t2);
    expect(sha256Hex('abc')).toBe(sha256Hex('abc'));
    expect(sha256Hex('abc')).not.toBe('abc');
  });

  it('pagination and response helpers calculate skip/take and envelopes', () => {
    expect(getSkipTake(3, 20)).toEqual({ skip: 40, take: 20 });
    const meta = buildPaginationMeta(2, 10, 25);
    expect(meta).toEqual({ page: 2, limit: 10, total: 25, totalPages: 3 });

    expect(successResponse({ id: '1' }, 'Loaded')).toEqual({
      success: true,
      message: 'Loaded',
      data: { id: '1' },
    });
    expect(paginatedResponse([{ id: '1' }], meta)).toEqual({
      success: true,
      message: 'Records retrieved successfully',
      data: [{ id: '1' }],
      meta,
    });
  });

  it('validates MongoDB ObjectId strings', () => {
    expect(isValidObjectId('507f1f77bcf86cd799439011')).toBe(true);
    expect(isValidObjectId('invalid')).toBe(false);
  });
});
