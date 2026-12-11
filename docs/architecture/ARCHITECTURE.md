# Architecture Overview

## 1. High-Level System Architecture

```mermaid
flowchart LR
  Browser["Browser / React Client"] -->|"Same-origin /api/auth/* & /api/proxy/*"| NextBFF["Next.js BFF Proxy"]
  NextBFF -->|"REST + Cookies / Bearer + x-correlation-id"| API["NestJS API (/api/v1)"]
  API --> Mongo[("MongoDB Replica Set rs0")]
  API -.->|"REDIS_ENABLED=true"| Redis[("Redis Cache & BullMQ")]
  API -.->|"STORAGE_DRIVER=local|s3"| Storage["Local Disk / S3"]
  API -.->|"MAIL_DRIVER=log|smtp"| Mail["SMTP / Logger"]
```

## 2. Module Responsibilities & Dependency Flow

- **`config/`**: Zod-validated startup environment configuration (`app`, `database`, `auth`, `redis`, `storage`, `mail`).
- **`common/`**: Cross-cutting `CorrelationIdMiddleware`, `GlobalExceptionFilter`, `createGlobalValidationPipe`, `ParseObjectIdPipe`, `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard`, `LoggingInterceptor`, `TimeoutInterceptor`.
- **`database/`**: Global `DatabaseService` wrapping `PrismaClient` with lifecycle hooks and graceful shutdown.
- **`infrastructure/`**: Global/reusable `LoggerModule` (Pino + AsyncLocalStorage), `CacheModule` (optional Redis), `QueueModule` (optional BullMQ), `StorageModule` (Local/S3), `EmailModule` (Log/SMTP), `HttpClientModule` (Axios retries).
- **`modules/`**: Feature modules (`auth`, `users`, `roles`, `permissions`, `health`, `files`, `jobs`) following a strict acyclic dependency graph (`Permissions` -> `Roles` -> `Users` -> `Auth`).

## 3. Request Lifecycle

```mermaid
sequenceDiagram
  participant C as Client / Next.js BFF
  participant M as CorrelationIdMiddleware
  participant G as Guards (Throttle -> JWT -> Roles -> Permissions)
  participant P as ValidationPipe / ParseObjectIdPipe
  participant Ctrl as Controller -> Service -> Repository
  participant F as GlobalExceptionFilter / LoggingInterceptor

  C->>M: HTTP Request
  M->>G: Attach x-correlation-id & AsyncLocalStorage context
  G->>P: Verify rate limit, JWT, roles, and permissions
  P->>Ctrl: Whitelist/transform DTO & validate ObjectIds
  Ctrl-->>F: Return data OR throw HttpException / Prisma error
  F-->>C: Standard ApiSuccessContract or ApiErrorContract + x-correlation-id
```

## 4. Authentication & Refresh Token Rotation Flow

```mermaid
sequenceDiagram
  participant Client
  participant Auth as AuthController / AuthService
  participant DB as MongoDB (RefreshToken)

  Client->>Auth: POST /api/v1/auth/login { email, password }
  Auth->>DB: Verify Argon2id hash & store SHA-256(refreshToken) with familyId
  Auth-->>Client: Set HttpOnly cookies + return { user, accessToken, refreshToken }

  Client->>Auth: POST /api/v1/auth/refresh (cookie or body)
  Auth->>DB: Verify JWT + lookup SHA-256(refreshToken)
  alt Token already revoked (REUSE DETECTED)
    Auth->>DB: Revoke entire familyId
    Auth-->>Client: 401 TOKEN_REUSE_DETECTED
  else Valid active token
    Auth->>DB: $transaction: revoke old token + create rotated token in same familyId
    Auth-->>Client: Set rotated cookies + new { accessToken, refreshToken }
  end
```

## 5. Authorization Flow

```mermaid
flowchart TD
  Req["Incoming Request"] --> Public{"@Public() metadata?"}
  Public -->|Yes| Controller
  Public -->|No| Jwt["JwtAuthGuard (Bearer OR access_token cookie)"]
  Jwt --> LoadUser["JwtStrategy loads active user + roles + permissions from DB"]
  LoadUser --> Roles["RolesGuard checks @Roles(...)"]
  Roles --> Perms["PermissionsGuard checks @RequirePermissions(...)"]
  Perms --> Controller["Execute Controller Handler"]
```

## 6. Database Access & Background Job Execution

```mermaid
flowchart LR
  Service --> Repo["Feature Repository (typed Prisma queries)"]
  Repo --> Prisma["DatabaseService (PrismaClient)"]
  Prisma --> Mongo[("MongoDB rs0")]

  Service2["Auth / Jobs Controller"] --> Queue["QueueService (BullMQ Producer)"]
  Queue --> Redis[("Redis")]
  Redis --> Worker["QueueService Worker (3 attempts, exponential backoff)"]
```

## 7. Frontend / Backend Integration

- **BFF Compatibility**: `next-js-boilerplate` proxies client calls to `/api/v1/*` and calls `GET /api/v1/auth/me` from server components using `HttpOnly` cookies.
- **Error Envelope Alignment**: `GlobalExceptionFilter` emits `error.code`, `error.message`, `error.details` (`Record<string, string[]>`), and `error.correlationId`, matching the frontend's `normalizeHttpError()` and `extractFieldValidationErrors()`.
