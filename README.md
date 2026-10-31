# Certiva

A multi-tenant compliance-tracking SaaS (working name). This is a **local development prototype**; nothing is deployed.

- Architecture (source of truth): [docs/target-architecture.md](docs/target-architecture.md)
- Audit of the pilot app and decisions: [docs/audit.md](docs/audit.md)
- Phased plan: [docs/migration-plan.md](docs/migration-plan.md)
- Pilot app's feature and API reference: [docs/pilot-app-readme.md](docs/pilot-app-readme.md)

## Layout

```
apps/api      Express 5 API (modules: routes → controller → service → repository)
apps/web      React 19 + Vite SPA
packages/db   Drizzle schema, migrations, DB client. The only package that imports pg / drizzle-orm
```

## Setup

Needs Node 24 (`.nvmrc`), pnpm 10 (`corepack enable`) and Docker.

```bash
pnpm install
docker compose up -d                       # Postgres 16 on localhost:5432 (dbs: certiva, certiva_test)
cp packages/db/.env.example packages/db/.env
cp apps/api/.env.example apps/api/.env     # set JWT_SECRET
pnpm db:migrate
pnpm db:seed                               # sample certification types
pnpm --filter @certiva/api create-it -- "Full Name" it@example.com 'StrongPassword123!'
pnpm dev                                   # API :3000, web http://localhost:5173 (proxies /api)
```

## Commands

| Command | |
|---|---|
| `pnpm dev` | API (watch) and web |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | Checks, all packages |
| `TEST_DATABASE_URL=postgres://certiva:certiva@localhost:5432/certiva_test pnpm test` | Unit and API tests. The API tests need a disposable, migrated database (`DATABASE_URL=… pnpm db:migrate` first) |
| `pnpm db:generate` | New migration after editing `packages/db/src/schema/*` |
| `pnpm db:migrate` | Apply migrations (uses `packages/db/.env`) |
| `pnpm --filter @certiva/api <script>` | `create-it`, `create-admin`, `reset-2fa`, `check-expiry`, `db:seed` |
