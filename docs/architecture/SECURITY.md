# Security Architecture

## 1. Authentication & Token Security

- **Password Hashing**: `argon2` (`argon2id`) — memory-hard hashing immune to GPU brute-force attacks.
- **Short-Lived Access Tokens**: Signed with `JWT_ACCESS_SECRET` (default `15m`), extracted from `Authorization: Bearer` or `HttpOnly` `access_token` cookie.
- **Refresh Token Rotation + Reuse Detection**:
  - Refresh tokens are signed with a separate `JWT_REFRESH_SECRET` (`7d`) and stored in MongoDB strictly as **SHA-256 hashes** (`tokenHash`).
  - Each login creates a `familyId`. Refreshing atomically revokes the old token (`revokedAt`, `replacedByTokenHash`) and issues a new token in the same family.
  - Re-using an already revoked refresh token triggers `TOKEN_REUSE_DETECTED` and revokes the entire `familyId`.
- **Single-Use Action Tokens**: Email verification and password reset tokens are stored as SHA-256 hashes (`AuthActionToken`) with `expiresAt` and `usedAt` enforcement.

---

## 2. Authorization (RBAC + Permissions)

- Global guard chain in `AppModule`: `ThrottlerGuard` -> `JwtAuthGuard` -> `RolesGuard` -> `PermissionsGuard`.
- `JwtStrategy` reloads active user status, roles, and permissions from MongoDB on every authenticated request so deactivated accounts or revoked roles take effect immediately.
- Routes opt out only explicitly via `@Public()`.

---

## 3. OWASP API Security Top 10 Alignment

1. **BOLA / Broken Object Level Authorization**: Explicit ownership or `@RequirePermissions(...)` checks + `ParseObjectIdPipe`.
2. **Broken Authentication**: Argon2id, throttled login/register/forgot-password, refresh token rotation & reuse detection.
3. **Broken Object Property Level Authorization**: Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`) + explicit `SafeUserDto` mapping (never returning `passwordHash` or `tokenHash`).
4. **Unrestricted Resource Consumption**: `ThrottlerModule` rate limits, `BODY_LIMIT=1mb`, `TimeoutInterceptor`, max file size + MIME allowlist on uploads.
5. **Security Misconfiguration**: `helmet()`, explicit `CORS_ORIGINS`, Zod startup env validation, production stack trace suppression, Pino log redaction, non-root Docker execution.
