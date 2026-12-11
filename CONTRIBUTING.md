# Contributing Guidelines

## Branch & Commit Conventions

- Branches: `feat/<scope>`, `fix/<scope>`, `chore/<scope>`, `docs/<scope>`
- Conventional Commits: `feat(auth): add session revocation endpoint`, `fix(users): validate objectId param`

## Pull Request Checklist

Before opening a PR, verify locally:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run prisma:validate
npm run test:coverage
npm run build
```

Never commit `.env`, secrets, or `uploads/` artifacts.
