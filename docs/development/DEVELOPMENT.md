# Development Guide

## Adding a New Feature Module

1. Create `src/modules/<feature>/` with `dto/`, `repositories/`, `services/`, `controllers/`, `__tests__/`, and `<feature>.module.ts`.
2. Define DTOs with `class-validator` and `@ApiProperty` / `@ApiPropertyOptional` Swagger decorators.
3. Protect endpoints with `@RequirePermissions('<feature>.<action>')` (or `@Roles(...)`) and validate `:id` params with `ParseObjectIdPipe`.
4. Return `successResponse(...)` or `paginatedResponse(...)`.
5. Register `<Feature>Module` in `src/app.module.ts`.
6. Add any new permission keys to `DEFAULT_PERMISSIONS` in `prisma/seed.ts`.
7. Write unit tests (`*.spec.ts`) and E2E tests (`test/e2e/`), then run `npm run openapi:generate` to refresh `openapi/openapi.json`.

## Adding a Prisma Model

1. Add the model in `prisma/schema.prisma` using `@id @default(auto()) @map("_id") @db.ObjectId`.
2. Add query-oriented `@@index([...])` definitions.
3. Run `npm run prisma:validate && npm run prisma:generate && npm run db:push`.

## Background Jobs & External Integrations

- Enqueue jobs via `QueueService.enqueueBackgroundJob(name, payload)` (`REDIS_ENABLED=true` & `QUEUE_ENABLED=true` in production; safe no-op fallback locally when disabled).
- Use `HttpClientService` (`src/infrastructure/http/http-client.service.ts`) for outbound API calls so correlation IDs, timeouts, and retries are consistent.
