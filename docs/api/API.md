# API Standards & Frontend Integration

## 1. Versioning & Base URL

- Global prefix: `/api/v1` (configurable via `API_PREFIX`)
- Swagger UI: `/api/docs` (controlled by `SWAGGER_ENABLED`)

---

## 2. Response Contracts

### Success Response

```json
{
  "success": true,
  "message": "Users retrieved successfully",
  "data": [],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0
  }
}
```

### Error Response

```json
{
  "success": false,
  "message": "Validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": {
      "email": ["email must be an email"]
    },
    "correlationId": "550e8400-e29b-41d4-a716-446655440000"
  },
  "timestamp": "2026-12-12T00:00:00.000Z",
  "path": "/api/v1/users"
}
```

---

## 3. Pagination, Filtering & Sorting

Query endpoints extend `PaginationQueryDto`:

- `page` (default `1`, min `1`)
- `limit` (default `10`, min `1`, max `100`)
- `search` (case-insensitive substring match across indexed fields)
- `sortBy` (allowlisted column names per repository)
- `sortOrder` (`asc` | `desc`, default `desc`)

---

## 4. OpenAPI Type Generation for Next.js Frontend

Generate the backend OpenAPI artifact without starting a server:

```bash
npm run openapi:generate
```

This writes `openapi/openapi.json`. In the companion Next.js frontend (`next-js-boilerplate`), generate up-to-date TypeScript API contracts whenever backend DTOs or controllers change:

```bash
npx openapi-typescript ../nest-js-boilerplate/openapi/openapi.json -o src/types/openapi.generated.ts
```

Then configure the Next.js `.env.local` flags to enable full credential auth & `/auth/me`:

```env
BACKEND_API_URL="http://localhost:4000"
API_VERSION="v1"
BACKEND_SUPPORTS_CREDENTIALS_AUTH="true"
BACKEND_HAS_ME_ENDPOINT="true"
```
