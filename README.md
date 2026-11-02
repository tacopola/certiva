# Certiva

A multi-tenant compliance-tracking SaaS (working name). This is a **local development prototype**; nothing is deployed.

- Architecture (source of truth): [docs/target-architecture.md](docs/target-architecture.md)
- Audit of the pilot app and decisions: [docs/audit.md](docs/audit.md)
- Phased plan: [docs/migration-plan.md](docs/migration-plan.md)
- Pilot app's feature and API reference: [docs/pilot-app-readme.md](docs/pilot-app-readme.md)

## Layout

```
apps/api        Express 5 API (modules: routes → controller → service → repository). The Host picks tenant or admin routes
apps/web        React 19 + Vite SPA for tenant users (<tenant>.certiva.localhost:5173)
apps/admin      React 19 + Vite SPA for service admins (admin.certiva.localhost:5174)
packages/db     Drizzle schema, migrations, DB client. The only package that imports pg / drizzle-orm
packages/shared Permissions and roles, shared by the API and both SPAs
packages/ui     shadcn/Radix primitives, theme and fetch helper, shared by both SPAs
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
pnpm --filter @certiva/api platform-admin -- create you@example.com "Full Name" 'a-long-password-12+'
pnpm dev
```

Sign in as a service admin at http://admin.certiva.localhost:5174 (two-factor is set up on the first sign-in). From there, create tenants or invite users into existing ones, such as a first tenant admin for `pilot`.

Open a tenant by its subdomain: http://pilot.certiva.localhost:5173 or http://demo.certiva.localhost:5173.
Chrome, Edge and Firefox resolve `*.localhost` to your machine with no DNS or hosts-file setup. Plain `localhost:5173` has no tenant, so the API answers "Unknown tenant".

Roles: **Tenant admin** (everything, plus Users & settings and the audit log), **User** (works with the records) and **Viewer** (dashboard totals only, with export). Teams (e.g. HR, Administrative) only decide who gets reminder emails; set them under Users & settings.

Signing in: tenant admins always set up two-factor sign-in (scan the QR with Google or Microsoft Authenticator). Users and viewers do so when a tenant admin sets two-factor to "required", or from the shield icon in the sidebar. Other accounts are invited from Users & settings → User accounts. Without `RESEND_API_KEY`, invite and reset emails, links included, are printed in the API's console.

`docker/postgres-init.sql` only runs on a new Postgres volume. On an older volume, run `pnpm db:reset`, which **deletes local data**, or after `pnpm db:migrate` give the roles their dev passwords by hand:
`docker compose exec postgres psql -U certiva -c "ALTER ROLE certiva_app LOGIN PASSWORD 'certiva_app'" -c "ALTER ROLE certiva_platform LOGIN PASSWORD 'certiva_platform'"`.

## Commands

| Command | |
|---|---|
| `pnpm dev` | API (watch), web and admin |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | Checks, all packages |
| `pnpm test` | Unit tests always. Database tests need the env vars below and a migrated `certiva_test` (`MIGRATION_DATABASE_URL=postgres://certiva:certiva@localhost:5432/certiva_test pnpm db:migrate`) |
| `pnpm db:generate` | New migration after editing `packages/db/src/schema/*`. New tenant tables must call `enable_tenant_rls()` in their migration |
| `pnpm db:migrate` / `pnpm db:seed` | Migrate / seed as the owner (`packages/db/.env`). Migrate then runs the data steps (encrypt NRIC/FIN, re-encrypt pilot TOTP secrets), which need the API's keys when there is data to convert |
| `pnpm db:reset` | **Deletes the local database volume**, then migrates and seeds again |
| `pnpm --filter @certiva/api <script> -- …` | `platform-admin create <email> "<name>" <password>`, `platform-admin reset-2fa <email>`; `check-expiry` runs every tenant |

Database tests:

```bash
export TEST_DATABASE_URL=postgres://certiva_app:certiva_app@localhost:5432/certiva_test   # app role: RLS applies
export TEST_PLATFORM_DATABASE_URL=postgres://certiva_platform:certiva_platform@localhost:5432/certiva_test   # admin host role
export TEST_OWNER_DATABASE_URL=postgres://certiva:certiva@localhost:5432/certiva_test     # owner: creates tenants and scratch DBs
pnpm test
```
