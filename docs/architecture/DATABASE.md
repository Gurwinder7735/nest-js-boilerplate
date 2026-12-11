# Database Architecture (MongoDB + Prisma)

## 1. Modeling Standards

- **Identifiers**: Every document uses `id String @id @default(auto()) @map("_id") @db.ObjectId`.
- **Route Validation**: All `:id` parameters validate via `ParseObjectIdPipe` before reaching Prisma.
- **Timestamps**: Every model includes `createdAt DateTime @default(now())` and (where mutable) `updatedAt DateTime @updatedAt`.
- **Soft Deletion**: `User` uses `deletedAt DateTime?` alongside `isActive Boolean @default(true)` with a compound index `@@index([isActive, deletedAt])`.
- **Document References & Hydration**: `User.roleIds` and `Role.permissionIds` use explicit `String[] @db.ObjectId` reference arrays (without bidirectional M:N `@relation` back-sync writes). `UsersRepository` and `RolesRepository` hydrate `roles` and `permissions` via batched `$in` queries, preserving strong TypeScript types (`UserWithRolesAndPermissions`, `RoleWithPermissions`) without multi-document relation write contention.

---

## 2. MongoDB Replica Set (`rs0`) & Transactions

Prisma's MongoDB query engine requires a **MongoDB Replica Set** (`rs0`) for write operations (`create`, `update`, `delete`, and explicit `$transaction` blocks such as `AuthRepository.rotateRefreshToken`):

- **Connection String**: Set `DATABASE_URL="mongodb://localhost:27017/app_db?replicaSet=rs0&directConnection=true"` for single-node local replica sets.
- **Local Docker**: `docker-compose.yml` starts MongoDB with `--replSet rs0` and runs `rs.initiate()` automatically in its healthcheck (`docker-compose up -d mongodb redis`).
- **Local Homebrew `mongod`**: Add `replication: { replSetName: "rs0" }` to `mongod.conf`, restart the service, and run `mongosh --eval "rs.initiate()"` once.
- **Fallback Behavior**: `UsersRepository.findManyPaginated` uses `Promise.all([findMany, count])` rather than `$transaction`, and `AuthRepository.rotateRefreshToken` checks for `replicaSet=` in `DATABASE_URL` before opening `$transaction`.

---

## 3. Schema Synchronization (No SQL Migrations)

MongoDB uses `prisma db push` instead of `prisma migrate`:

```bash
npm run prisma:validate   # Validate schema syntax & env
npm run prisma:generate   # Generate typed Prisma Client
npm run db:push           # Push collections and @@index / @unique indexes to MongoDB
npm run prisma:seed       # Idempotent RBAC permissions, roles, and dev admin bootstrap
```

---

## 4. Seeding Strategy (`prisma/seed.ts`)

- Idempotently finds/updates/creates baseline permissions (`users.*`, `roles.*`, `permissions.read`, `files.upload`, `jobs.manage`).
- Idempotently finds/updates/creates system roles (`admin`, `manager`, `user`) with mapped `permissionIds`.
- Bootstraps an optional dev admin user **only** when `NODE_ENV !== "production"` and `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` are set.
