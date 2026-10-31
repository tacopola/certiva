# Certiva

Certiva (working name) is a multi-tenant compliance-tracking SaaS for companies in Singapore across industries. It evolves from a single-company internal Compliance Dashboard. That company is the pilot and becomes tenant #1, with about 3 months of pilot use before general sale.

**Current scope: local development prototype only. Nothing is deployed.** Local stack: Docker Compose (Postgres 16, MinIO). Tenants are reached at `http://<subdomain>.certiva.localhost:<port>`. Email goes through Resend when a key is set. Deployment is the deferred Phase D in the migration plan.

## Commands
See [README.md](README.md). Node 26 (`.nvmrc`) and pnpm 12. Run `pnpm typecheck && pnpm lint && pnpm test` before committing (the database tests need `TEST_DATABASE_URL` and `TEST_OWNER_DATABASE_URL`; see the README).

## Docs (read before changing anything)
- [docs/target-architecture.md](docs/target-architecture.md): **the source of truth.** Change it through review before changing code that departs from it.
- [docs/audit.md](docs/audit.md): the existing app compared with the target, including gaps, risks and open questions.
- [docs/migration-plan.md](docs/migration-plan.md): the phased plan. Phase 0 is the restructure; Phase 1 is the multi-tenant foundation.

## Reference app
- `../dashboard-company` is the original pilot app. **Read-only reference: never modify it**, and never run commands in it that write (no installs, migrations, git commits or formatting).
- `../dashboard-company-vue` is not used. Certiva stays on React.

## Security rules (non-negotiable)
1. **Tenant isolation is enforced by PostgreSQL RLS.**
   - Every tenant-owned table has `tenant_id NOT NULL`, RLS `ENABLE` + `FORCE`, and the `tenant_isolation` policy.
   - Every tenant query runs inside a transaction with `app.tenant_id` set (`withTenant`).
   - Application code never relies on its own `WHERE tenant_id = …` as the only guard.
2. **All database access goes through `packages/db`.** Do not import `pg` or `drizzle-orm` anywhere else.
3. **The app never connects as the table owner or as a `BYPASSRLS` role.** Migrations run as `certiva_owner`; the app runs as `certiva_app` / `certiva_platform`.
4. **The tenant comes from the request Host (subdomain).**
   - A session is valid only on the tenant it was issued for.
   - Email links are built from the tenant record, never from the request Host.
5. **The API enforces permissions** with `requirePermission`, always scoped to the request's tenant. Hiding UI is cosmetic only.
6. **No self-approval and no hard deletes** of tenant data. Use soft delete only. Hard deletion happens only in the 90-day soft-delete purge job and the PDPA tenant purge job.
7. **Validate at every API boundary with Zod.** Compliance `field_values` are validated against the type's generated schema. Expiry dates are computed by the server.
8. **Files go in a private bucket** under `tenants/{tenant_id}/…`.
   - Download only through 60-second presigned URLs, issued after the API has loaded the record under RLS.
   - No personal data in storage keys.
9. **Auth:**
   - Argon2id password hashes.
   - Reset and invite tokens are single-use and expiring, stored only as hashes.
   - Sessions are revoked on password reset, role change, suspension and MFA reset.
   - TOTP secrets are encrypted with a dedicated key.
   - MFA is mandatory for service admins and tenant admins.
10. **Audit log every write and every auth event** in the same transaction. The audit log is append-only.
11. **NRIC/FIN is encrypted at the application level** (`PII_ENCRYPTION_KEY`) and masked everywhere. The full value is available only through the audited reveal endpoint.
12. **No secrets in the repo.** `.env.example` lists names only. Never log passwords, tokens, NRIC or document contents.
13. **No company- or industry-specific logic in core code.** Industry presets are starter-pack data; branding and terminology live in `tenant_settings`.
14. **Data stays in a Singapore region** once deployed (Phase D): AWS S3 `ap-southeast-1` for files.
15. **Every migration must upgrade a pilot-schema database to tenant #1.** The pilot-upgrade test must stay green.

## Working rules
- Keep the existing stack (Express 5, Drizzle, PostgreSQL 16, React 19/Vite, TanStack Query, Tailwind/shadcn, Zod 4, Vitest). Justify any change in `docs/target-architecture.md` first.
- Schema changes are expand, then contract, as reviewed migrations. Every data migration is rehearsed on a copy of production and ships with a rollback script.
- Every tenant-facing feature needs a cross-tenant test: tenant B must not see or change tenant A's data.
- Teams (e.g. HR, Administrative) only route notifications. Roles grant permissions.
