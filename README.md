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

Needs Node 26 (`.nvmrc`), pnpm 12 (`npm i -g corepack && corepack enable`; Node 26 no longer bundles corepack) and Docker.

```bash
pnpm install
docker compose up -d                       # Postgres 16 on localhost:5432 (dbs: certiva, certiva_test; role certiva_app)
cp packages/db/.env.example packages/db/.env
cp apps/api/.env.example apps/api/.env     # set MFA_ENCRYPTION_KEY and PII_ENCRYPTION_KEY: openssl rand -base64 32 (two different keys)
pnpm db:migrate                            # as the owner; creates tenant "pilot"
pnpm db:seed                               # adds tenant "demo", system roles and sample certification types
pnpm --filter @certiva/api create-user -- tenant_admin pilot "Full Name" admin@example.com 'a-long-password-12+'
pnpm dev
```

Open a tenant by its subdomain: http://pilot.certiva.localhost:5173 or http://demo.certiva.localhost:5173.
Chrome, Edge and Firefox resolve `*.localhost` to your machine with no DNS or hosts-file setup. Plain `localhost:5173` has no tenant, so the API answers "Unknown tenant".

Roles: **Tenant admin** (everything, plus Users & settings and the audit log), **User** (works with the records) and **Viewer** (dashboard totals only, with export). Teams (e.g. HR, Administrative) only decide who gets reminder emails; set them under Users & settings.

Signing in: tenant admins always set up two-factor sign-in (scan the QR with Google or Microsoft Authenticator). Users and viewers do so when a tenant admin sets two-factor to "required", or from the shield icon in the sidebar. Other accounts are invited from Users & settings → User accounts. Without `RESEND_API_KEY`, invite and reset emails, links included, are printed in the API's console.

If your Postgres volume predates Phase 1, `docker/postgres-init.sql` never ran for it. Run `pnpm db:reset`, which **deletes local data**, or create the role by hand:
`docker compose exec postgres psql -U certiva -c "CREATE ROLE certiva_app LOGIN NOBYPASSRLS PASSWORD 'certiva_app'"`.

## Commands

| Command | |
|---|---|
| `pnpm dev` | API (watch) and web |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | Checks, all packages |
| `pnpm test` | Unit tests always. Database tests need the env vars below and a migrated `certiva_test` (`MIGRATION_DATABASE_URL=postgres://certiva:certiva@localhost:5432/certiva_test pnpm db:migrate`) |
| `pnpm db:generate` | New migration after editing `packages/db/src/schema/*`. New tenant tables must call `enable_tenant_rls()` in their migration |
| `pnpm db:migrate` / `pnpm db:seed` | Migrate / seed as the owner (`packages/db/.env`). Migrate then runs the data steps (encrypt NRIC/FIN, re-encrypt pilot TOTP secrets), which need the API's keys when there is data to convert |
| `pnpm db:reset` | **Deletes the local database volume**, then migrates and seeds again |
| `pnpm --filter @certiva/api <script> -- …` | `create-user <tenant_admin\|user\|viewer> <tenant> …`, `reset-2fa <tenant> <email>`; `check-expiry` runs every tenant |

Database tests:

```bash
export TEST_DATABASE_URL=postgres://certiva_app:certiva_app@localhost:5432/certiva_test   # app role: RLS applies
export TEST_OWNER_DATABASE_URL=postgres://certiva:certiva@localhost:5432/certiva_test     # owner: creates tenants and scratch DBs
pnpm test
```
