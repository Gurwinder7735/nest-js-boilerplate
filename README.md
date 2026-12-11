# Enterprise NestJS + MongoDB (Prisma) Backend Boilerplate

Reusable, production-grade NestJS modular monolith backend engineered to pair seamlessly with the companion `next-js-boilerplate` frontend or any REST/OpenAPI client.

---

## Features

- **Core**: NestJS 11, strict TypeScript (`strict`, `noUncheckedIndexedAccess`), `/api/v1` versioning, Swagger/OpenAPI + `openapi:generate` export
- **Database**: MongoDB + Prisma ORM (`ObjectId`, `@map("_id")`, replica-set `$transaction` support, idempotent RBAC seeding)
- **Auth & RBAC**: Argon2id password hashing, JWT access/refresh tokens, SHA-256 refresh token rotation with **reuse detection**, `HttpOnly` cookie + Bearer dual extraction, `@Roles()` & `@RequirePermissions()` guards
- **Observability & Error Handling**: Pino structured logging with sensitive-field redaction, `x-correlation-id` propagation, global `GlobalExceptionFilter` mapping Prisma/validation/HTTP errors safely, `/api/v1/health{,/liveness,/readiness}`
- **Optional Infrastructure**: Redis caching (`REDIS_ENABLED`), BullMQ background jobs (`QUEUE_ENABLED`) with exponential backoff, Local/S3 file storage, Log/SMTP email templates, and resilient Axios HTTP client

---

## Prerequisites

- Node.js 20+ LTS (verified on Node 25)
- MongoDB 7/8 configured as a single-node replica set (`rs0`) — Prisma's MongoDB connector requires `rs0` for writes (`create` / `update` / `delete` / `$transaction`)
- Optional: Redis 7+ (for caching and BullMQ queues)
- Optional: Docker & Docker Compose

---

## Quick Start (Local)

```bash
cp .env.example .env
npm install
npm run prisma:generate
# Start MongoDB (rs0 initialized automatically) + Redis via Docker if not running locally:
docker-compose up -d mongodb redis
npm run db:push
npm run prisma:seed
npm run start:dev
```

Swagger UI runs at `http://localhost:4000/api/docs`.

> **Using local Homebrew `mongod` instead of Docker?**  
> Add `replication: { replSetName: "rs0" }` to `/opt/homebrew/etc/mongod.conf`, restart `mongodb-community`, run `mongosh --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "localhost:27017" }] })'` once, and set `DATABASE_URL="mongodb://localhost:27017/app_db?replicaSet=rs0&directConnection=true"` in `.env`.

## Quick Start (Docker Compose)

Starts MongoDB (`rs0` replica set initialized automatically), Redis, and the API container:

```bash
npm run docker:dev
```

---

## Available Scripts

| Script                                        | Description                                              |
| --------------------------------------------- | -------------------------------------------------------- |
| `npm run start:dev`                           | Start NestJS in watch mode                               |
| `npm run build`                               | Compile production bundle (`dist/`)                      |
| `npm run start:prod`                          | Run compiled production server                           |
| `npm run lint` / `npm run lint:fix`           | Run ESLint with Prettier                                 |
| `npm run typecheck`                           | Run `tsc --noEmit`                                       |
| `npm run test` / `npm run test:coverage`      | Run Jest unit tests with coverage thresholds             |
| `npm run test:int`                            | Run MongoDB + Prisma integration tests                   |
| `npm run test:e2e`                            | Run Supertest HTTP E2E tests                             |
| `npm run prisma:validate` / `prisma:generate` | Validate schema and generate Prisma Client               |
| `npm run db:push` / `npm run prisma:seed`     | Sync MongoDB schema/indexes and seed RBAC defaults       |
| `npm run openapi:generate`                    | Emit `openapi/openapi.json` for frontend type generation |

---

## Documentation Index

- [`docs/architecture/ARCHITECTURE.md`](./docs/architecture/ARCHITECTURE.md) — Modular monolith design, request lifecycle, and Mermaid diagrams
- [`docs/architecture/DATABASE.md`](./docs/architecture/DATABASE.md) — MongoDB + Prisma modeling, ObjectId, replica sets, seeding
- [`docs/api/API.md`](./docs/api/API.md) — REST contracts, pagination, error codes, Swagger, OpenAPI codegen for Next.js
- [`docs/development/DEVELOPMENT.md`](./docs/development/DEVELOPMENT.md) — Adding modules, endpoints, tests, and background jobs
- [`docs/architecture/SECURITY.md`](./docs/architecture/SECURITY.md) — Auth, refresh rotation, RBAC, OWASP API Top 10 alignment
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — Branching, commit conventions, PR checklist
