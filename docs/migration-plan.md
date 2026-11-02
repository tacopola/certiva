# Certiva: migration plan

> Target: [target-architecture.md](target-architecture.md). Current state and decisions: [audit.md](audit.md) (decisions in §11).
> Status: **Phases 0, 1, 3, 4 and 5 done (2026-11-02). Next: Phase 2 (must land before Phase 7), then Phase 6.**
> Order changed (2026-11-01): 3 → 4 → 5 come before 2, because the service admin app (5) needs invites and MFA (3) and the new roles (4). Phase 2 only matters with several servers, and must land before Phase 7.

## Scope
- **Phases 0–12 build a local development prototype.** Nothing is deployed.
- The pilot company keeps using the original app (`../dashboard-company`, never modified) until the **Deployment phase (D)**. That phase is deferred; it moves the pilot's data into Certiva as tenant #1.

## Principles
1. **Tenant #1 keeps the pilot's experience.** Every phase keeps the 46 existing API tests green (run against tenant #1), unless a test change is a deliberate, documented behaviour change.
2. **Every migration must upgrade a pilot database.** The **pilot-upgrade test** is added in Phase 1 and must pass in every phase after it. It builds a database at the pilot's schema (migrations `0000`–`0014`) with fixture data, runs all Certiva migrations, and checks that every row arrived as tenant #1 with nothing lost. This is what keeps the Deployment phase safe.
3. **Migrations use expand, then contract.** Old columns and tables are dropped only in a later migration, after their replacement has been verified.
4. **Keep the stack.** Replacements are only the ones in [target §2](target-architecture.md#2-stack).
5. **Rollback in development:** revert the PR, then run `pnpm db:reset` (deletes the local Docker database volume, then re-runs migrations and seed). Production rollback is specified once, in the Deployment phase.
6. **Seed data:** `pnpm db:seed` creates tenant `pilot` (shaped like the pilot company: its branding, two teams, sites, assets, procurement categories) and tenant `demo` (a different industry). Cross-tenant tests always use both.

## Overview

| # | Phase | Size | Before tenant #2 |
|---|---|---|---|
| 0 | Baseline and monorepo restructure | M | ✓ |
| 1 | Multi-tenant foundation | L | ✓ |
| 2 | Stateless runtime (MinIO documents, worker, shared lockout) | M | ✓ |
| 3 | Auth hardening and MFA | L | ✓ |
| 4 | Roles, permissions and teams | M | ✓ |
| 5 | Service admin app and tenant lifecycle (core) | M | ✓ |
| 6 | Branding, terminology, feature toggles, de-hardcoding (procurement generalised) | M | ✓ |
| 7 | Configurable compliance model | L | ✓ |
| 8 | Units (sites), assets (equipment generalised) and requirements | M | ✓ |
| 9 | Approvals | M | recommended |
| 10 | Reminders and notifications | S | recommended |
| 11 | Audit completeness and tenant audit UI | M | recommended |
| 12 | Tenant export, PDPA deletion, support access | M | before first contract that needs it |
| D | **Deployment (deferred):** hosting, domain, TLS, backups, pilot data move | L | ✓ |
| later | Unit-scoped access, SSO, custom roles, IP allowlist, dedicated DB per tenant | | |

## Restructure first (Phase 0)

The restructure happens before the multi-tenant foundation, as a pure move with no behaviour change. Reasons:
1. Phase 1's security-critical code (RLS, DB roles, tenant context, schema lint) is written once, directly into `packages/db`. It is not built in `backend/src/db` and then moved.
2. A move is easy to verify: the unchanged test suite passes and `drizzle-kit generate` produces no diff. Mixing a move into the RLS diff would hide the part that matters.
3. Nothing depends on the layout yet: there is no deployment and there are no parallel branches.

Only `apps/api`, `apps/web` and `packages/db` are created in Phase 0. `apps/worker`, `packages/shared`, `apps/admin` and `packages/ui` arrive in Phases 2, 4 and 5.

---

## Phase 0: Baseline and monorepo restructure

**Goal.** `certiva/` holds the pilot app in the target layout, behaving exactly as before.

**Changes**
- Copy `../dashboard-company` at `ad5a0a5` into `certiva/`. Exclude `.git`, `.env`, `node_modules`, `certs` and `.claude`. Then `git init`, so history stays in the reference repo.
- pnpm workspace and Turborepo: `backend/` moves to `apps/api`, `frontend/` moves to `apps/web`, and `backend/src/db/*` plus `drizzle.config.ts` and `scripts/migrate.ts` move to `packages/db` (`@certiva/db`).
- Lint rule: `pg` and `drizzle-orm` may be imported only in `packages/db`.
- Pin Node everywhere (24 at Phase 0; moved to Node 26 LTS, pnpm 12 and the latest dependencies at the start of Phase 1).
- `docker-compose.yml` is reduced to local Postgres for development.
- CI keeps typecheck, lint, test and build. The image push and deploy jobs are removed. `deploy.sh`, `backup.sh`, the Dockerfiles and the nginx configs are not carried over; Phase D rebuilds them (the originals are in the baseline commit and in `../dashboard-company`).
- `.env.example` per app (names only).

**Migrations.** None. The migration files and the journal are byte-identical.

**Tests to add**
- CI check: `drizzle-kit generate` produces no diff.
- Import-boundary lint.

**Verify**
- All unit tests and the 46 API tests pass.
- `pnpm dev` runs the app at `localhost`.
- Manual smoke test: staff login, Overview, add a certificate with a file, download it, IT login with TOTP.

**Rollback.** Delete `certiva/` contents and copy again. The reference repo is untouched.

---

## Phase 1: Multi-tenant foundation

**Goal.** Every tenant-owned row has `tenant_id`, enforced by RLS. The tenant comes from the subdomain, and sessions are bound to it. Tenant #1 (`pilot`) behaves exactly like the old app.

**Changes**
- **`packages/db`:**
  - `withTenant(tenantId, fn)`: a transaction plus `set_config('app.tenant_id', …, true)`, held in `AsyncLocalStorage`. `db` resolves to the current transaction.
  - `withPlatform(fn)` for platform tables.
  - Separate connection URLs: `DATABASE_URL` connects as `certiva_app`; `MIGRATION_DATABASE_URL` connects as `certiva_owner`.
- **API:**
  - `resolveTenant` maps `Host` to a tenant. The local base domain is `certiva.localhost`, e.g. `pilot.certiva.localhost`.
  - Every `/api` request runs inside `withTenant`, including auth.
  - Unknown tenant: 404. Suspended tenant: 403.
- **Auth:**
  - The login lookup runs under RLS, which makes it effectively `(tenant, email)`.
  - The JWT gains a `tid` claim, and `authenticate` requires it to equal the resolved tenant. The `two_factor` token gets `tid` too.
- **Reminder cron** (still in the API until Phase 2): loops over active tenants with `withTenant`, uses per-tenant recipients, and runs under `pg_try_advisory_lock`.
- **Scripts** (`create-user`, `reset-2fa`, `seed`, `check-expiry`) take `--tenant`.
- The frontend is unchanged: it calls `/api` on its own host.

**Migrations (as `certiva_owner`)**
1. Create `tenants` and `tenant_settings`. Insert tenant #1 `pilot`.
2. Add `tenant_id` to all 15 current tables (list in [audit §5](audit.md#5-database-schema-and-mapping-to-the-target)): add as nullable, **backfill to 1**, then make it `NOT NULL` with an FK and an index. The backfill is what upgrades a pilot database in Phase D.
3. Make `tenant_id` default to `NULLIF(current_setting('app.tenant_id', true), '')::bigint`.
4. Per-tenant uniqueness: `UNIQUE (tenant_id, lower(email))` on users and `UNIQUE (tenant_id, code)` on projects. The migration fails loudly if any emails differ only by case.
5. `UNIQUE (tenant_id, id)` on parent tables, and composite FKs replace the single-column ones.
6. Roles `certiva_app` and `certiva_platform` (`NOBYPASSRLS`, no ownership) with grants.
7. `ENABLE` and `FORCE` RLS and the `tenant_isolation` policy on every tenant table. `certiva_app` gets SELECT only on `tenants`.

**Tests to add**
- **Schema lint:** every table outside the platform allowlist has `tenant_id NOT NULL`, RLS enabled and forced, and the policy.
- **Two-tenant API suite** (`pilot` and `demo` hosts):
  - No endpoint leaks the other tenant's rows.
  - Other-tenant IDs return 404 on GET, PATCH, DELETE and file download.
  - A cross-tenant `employeeId` or `projectId` on create is rejected.
  - A pilot cookie on the demo host gives 401.
  - Pilot credentials on the demo host fail.
  - The same email can exist in both tenants, and the same project code too.
  - The reminder scan emails each tenant's own recipients about their own records only (mocked `fetch`).
  - The audit log is tenant-scoped.
- **DB tests as `certiva_app`:** with no context, 0 rows and inserts fail. Switching tenant hides rows. `UPDATE tenant_id` fails `WITH CHECK`.
- **Pilot-upgrade test** (principle 2): row counts per table are equal, every `tenant_id = 1`, and the old IT TOTP secrets still verify.
- The existing 46 tests pass unchanged on the `pilot` host.

**Verify.** Run all suites. Open both tenants in two browser tabs, check that nothing crosses between them, and check that the pilot UI is unchanged.

**Rollback.** Revert, then `pnpm db:reset`.

**As built (2026-10-31).**
- Before the phase, the toolchain moved to Node 26 LTS, pnpm 12 and the latest dependencies, with no known vulnerabilities. TypeScript stays at 6.0 until typescript-eslint supports 7. pnpm's 24-hour minimum release age is kept on. Overrides for two vulnerable transitive dependencies are documented in `pnpm-workspace.yaml`.
- Migration `0015_multi_tenant_foundation` (hand-ordered from the drizzle-kit output) does the following:
  - creates `tenants` and inserts tenant #1 `pilot`
  - adds `tenant_id` (backfilled to 1) to all 15 tables
  - makes uniqueness per tenant (emails case-insensitive) and adds composite foreign keys; deleting a project clears only `project_id`, via `SET NULL (project_id)`
  - creates `certiva_app`, and applies RLS through `enable_tenant_rls()`
- Deferred, because nothing uses them yet:
  - `tenant_settings`: Phase 3 (MFA policy) or Phase 6 (branding)
  - the `certiva_platform` role: Phase 5
- The dev seed moved to `packages/db` (`pnpm db:seed`). It runs as the owner and creates tenant `demo`.
- The reminder job runs per tenant under an advisory lock, and email links come from `TENANT_URL`. Phase 6 still owns branded emails.
- Tests:
  - the original 50, adapted only to run as `pilot`
  - 2 for host parsing
  - 9 for two-tenant isolation (`apps/api/tests/tenancy.test.ts`)
  - 5 for RLS and the schema lint, plus the pilot-upgrade test (`packages/db/tests`)
- The tests need `TEST_DATABASE_URL` (as `certiva_app`) and `TEST_OWNER_DATABASE_URL` (the migration role).
- Rollback in production is part of Phase D.

---

## Phase 2: Stateless runtime (local)

**Goal.** API replicas share nothing. Files live in an S3-compatible store and jobs run in a worker.

**Changes**
- Docker Compose adds **MinIO**.
- A `documents` table (target §10). Uploads go to `tenants/{id}/documents/{uuid}.{ext}`, with an extension and content-type allowlist and a magic-byte check. Downloads use a 60-second presigned URL; the existing `/…/:id/file` routes redirect, so the UI is unchanged. No names in storage keys.
- `apps/worker` takes over the reminder job, and the API stops starting cron.
- Per-account and per-IP login counters in Postgres, so lockout holds across replicas.

**Migrations**
- Create `documents` and link it from the cert and equipment tables.
- The old `file_url` columns are kept until Phase 7.
- The pilot-upgrade path gets a file-import script (local `uploads/` to the bucket), which Phase D reuses.

**Tests to add**
- Upload rejects a bad extension, a content mismatch and oversized files.
- A cross-tenant document download returns 404.
- A presigned URL only covers its own key.
- Two workers produce one scan (advisory lock).
- Lockout holds across two API instances.
- The file-import script covers every file, with checksums.

**Verify.** Run two API processes plus the worker locally behind the Vite proxy; the flows still work.

**Rollback.** Revert, then `pnpm db:reset`.

---

## Phase 3: Auth hardening and MFA

**Goal.** Authentication reaches the target baseline (target §5).

**Changes**
- **Argon2id.** A dual verifier rehashes bcrypt hashes on login; this is needed for the pilot's users after Phase D.
- **Sessions:** a `sessions` table and the `__Host-certiva_session` cookie. Timeouts are 12 hours idle and 7 days absolute. The JWT session is removed.
- **Revocation** on password reset, role change, suspension, MFA reset and logout.
- **Tokens:** `auth_tokens` for reset links (30 minutes, single use) and invites (72 hours). Admin-set passwords are removed; the action becomes "send reset link".
- **MFA:**
  - TOTP for every user, with `MFA_ENCRYPTION_KEY` (with key ID). Existing secrets are re-encrypted by a migration script while both keys are loaded.
  - Replay protection.
  - Recovery codes.
  - `tenant_settings.mfa_policy`.
  - Mandatory for tenant admins, i.e. today's `it` users.
- **CSRF:** `Origin` check.
- **NRIC/FIN encryption and masking** (target §13.1):
  - a shared AES-GCM helper with key IDs, used by both MFA and PII
  - `PII_ENCRYPTION_KEY`
  - masked API responses, plus a reveal endpoint requiring `employees.read_sensitive` and writing an audit event
  - masked Excel exports
  - format and checksum validation on input
- **Passwords:** at least 12 characters for new passwords.
- **Local email:** Resend when a key is set; otherwise the email is logged to the console in development.

**Migrations**
- Create `sessions`, `auth_tokens` and `mfa_recovery_codes`.
- `users` gets `status` (backfilled from `active`), `mfa_last_step` and the lockout fields. `password_hash` becomes nullable.
- `employees.nric_fin_enc`. An idempotent data step in `pnpm db:migrate` (it needs the app key, so it can't be pure SQL) encrypts every `nric_fin`. A contract migration then drops the plaintext `nric_fin` column. Phase D runs the same step on the pilot database.

**Tests to add**
- Lockout, with the same response as a wrong password.
- A reset token works once and expires.
- Every revocation trigger.
- MFA enforced per role and policy.
- A recovery code works once.
- TOTP replay rejected.
- Invite → password → MFA.
- Cross-origin POST rejected.
- bcrypt → Argon2id rehash.
- Pilot-upgrade: the re-encrypted TOTP secrets still verify.
- Pilot-upgrade: every NRIC decrypts to its original value, and no plaintext column is left.
- NRIC never appears in list or detail responses, exports, logs or audit `changes`.
- A ciphertext moved to another tenant's row fails to decrypt.
- Reveal: Viewer gets 403; a reveal is audited.

**Verify.** Walk through every flow with Google and Microsoft Authenticator.

**Rollback.** Revert, then `pnpm db:reset`.

**As built (2026-11-01).**
- Migrations:
  - `0016_auth_hardening` creates `tenant_settings` (only `mfa_policy` so far), `sessions`, `auth_tokens` and `mfa_recovery_codes`, all under RLS.
  - It also adds `users.status` (backfilled from `active`), `mfa_last_step` and the lockout fields, and `employees.nric_fin_enc`.
  - `0017_drop_users_active` drops `active`.
- Removed instead of migrated:
  - JWT sessions are gone entirely (`jsonwebtoken` removed). Nothing was deployed, so no cookie exchange was needed.
  - A half-finished MFA sign-in is a `sessions` row with `mfa_pending`: 5 minutes, at most 5 wrong codes.
- Field encryption lives in `@certiva/db/crypto`. The data steps that `pnpm db:migrate` runs after the SQL use it:
  - encrypt plaintext NRIC/FIN
  - re-encrypt the pilot's TOTP secrets with `LEGACY_JWT_SECRET`
  - they refuse to run without keys, and running them twice is safe
- The plaintext `nric_fin` column stays (always NULL) until a contract migration in Phase D.
- NRIC/FIN:
  - Checksums are verified for S/T/F/G. M-series FINs are format-checked only.
  - Reveal needs `employees.read_sensitive` (Phase 4).
- Login protection: lockout per account is in Postgres. Per-IP limits stay at the edge (Phase D).
- Email:
  - Without `RESEND_API_KEY`, emails are printed to the console (development).
  - Tests route every email to an outbox and fail on any network call.
  - "Forgot password" doesn't wait for the email, so response time doesn't reveal whether an account exists.
- Still to do in later phases:
  - The CLI `create-user` still sets a password (operator bootstrap) until Phase 5.
- Tests: 76 API (12 in `tests/security.test.ts`) and 6 DB. Two mutations were checked to make sure tests fail: the replay check and server-side logout.

---

## Phase 4: Roles, permissions and teams

**Goal.** Permission strings enforced by the API, the system roles Tenant admin, User and Viewer, and teams for reminder routing.

**Changes**
- `packages/shared` holds permission constants.
- Add `roles`, `user_roles`, `teams` and `team_members`.
- `requirePermission` replaces `requireRole` and `requireDepartment`. The duplicated department maps are deleted. The frontend uses `me.permissions`; that is cosmetic only.
- The IT portal becomes the tenant admin's "Users and settings" area: users, roles, teams and the audit log. Tenant admins also get the main app.
- **Viewer:** dashboards and reports, with export. Nothing else.
- **Reminder routing:** HR gets employee certificates, work passes and passports. Administrative gets company certificates and equipment (target §6.3). Until Phase 7, this mapping of the old kinds to teams is configuration.
- You cannot demote or suspend yourself, and the last active tenant admin is protected.

**Migrations**
- Seed system roles per tenant.
- Map users: `it` → Tenant admin; `admin` → User plus the "Administrative" team; `hr` → User plus the "HR" team.
- Contract one release later: drop `users.role`, the `role` enum and `users.active`.

**Tests to add**
- Route lint: every route has a permission or is public.
- Role × endpoint matrix.
- Viewer cannot open record or employee endpoints but can export reports.
- Tenant admins are confined to their tenant.
- Last-admin protection.
- Reminders reach only the right team.
- Pilot-upgrade: role and team mapping.

**Verify.** A script calls every route as each pilot role; the only differences are the agreed ones (IT gains the main app).

**Rollback.** Revert, then `pnpm db:reset`.

**As built (2026-11-02).**
- `packages/shared` holds `PERMISSIONS`, `ROLE_KEYS` and `SYSTEM_ROLES`. System role permissions live in code, not in `roles`, so a new permission reaches every tenant without a data migration. `roles.permissions` is added with custom roles.
- Added `employees.read_sensitive` (NRIC/FIN reveal) for tenant admins and users.
- Migrations:
  - `0018` adds `roles`, `user_roles` (one role per user for now: `user_id` is the key), `teams`, `team_members` (all with RLS and composite FKs).
  - It also adds `tenant_settings.employee_team_id` and `company_team_id` (`ON DELETE SET NULL (col)`).
  - Backfill: system roles for every tenant; `it` → Tenant admin, `admin`/`hr` → User; teams "HR" and "Administrative" for every tenant, with members and routing set.
  - `0019` drops `users.role` and the `role` enum (contract in the same phase, like `0017`: nothing is deployed).
- Anything that creates a tenant inserts `systemRoleRows()` from `@certiva/db/roles` (seed, test helper; Phase 5's tenant creation).
- Every route has `requirePermission`. `app.ts` exports `MODULES`; `tests/routes.test.ts` fails on any route without one.
- One sign-in page for all roles (`/api/auth/it-login` removed). MFA is required for `tenant_admin`.
- Web: the IT portal became "Users & settings" (`/settings`, `/settings/users`, `/settings/audit-log`) inside the main app; old `/it/*` URLs redirect. The sidebar and pages follow `me.permissions` (cosmetic).
- Reminder routing: employee certificates, work passes and passports go to `employee_team_id`; company certificates and equipment to `company_team_id`. With no team, every active user whose role has `records.read` (never viewers). Team members also need `records.read`.
- Viewer: the Overview summary returns totals for every kind but `attention` (named items) only for kinds the user can see. Overview has an Excel export of the totals.
- Agreed differences from the pilot:
  - IT (tenant admins) gains the main app.
  - Certification types are managed by tenant admins only (`compliance_types.manage`, target §6.2). Users can still read them.
  - Deletes still need the module's write permission; `data.delete` arrives with soft delete (Phase 7).
  - Last-admin protection can only trigger for someone acting on another account, i.e. a service admin (Phase 5); a tenant admin already can't demote or suspend themselves.
- Fixed on the way: `PATCH /api/certification-types/:id` with an empty body returned 500 (now 400).
- Tests: 85 API (role × route matrix over every route in `tests/roles.test.ts`, route lint, team routing, viewer, last-admin) and 6 DB (pilot-upgrade checks the role and team mapping). Mutations checked: a route without a permission, ignoring the team setting, removing the last-admin check.

---

## Phase 5: Service admin app and tenant lifecycle (core)

**Goal.** From `admin.certiva.localhost`, a service admin can create, suspend and reactivate tenants and manage users in any tenant, with MFA and every action audited.

**Changes**
- `apps/admin` and `packages/ui` (shared with web). Admin routers in `apps/api`, chosen by Host.
- `platform_admins` and `platform_sessions`, using the `certiva_platform` DB role.
- **Create tenant** in one transaction (target §7.1). Starter packs come in Phase 7.
- Suspend and reactivate, which revokes sessions.
- Invite or manage the users of any tenant.
- A bootstrap CLI for the first platform admin replaces `create-user` and `reset-2fa`.

**Migrations.** `platform_admins`, `platform_sessions`; `tenants.status`; `audit_logs.actor_type`.

**Tests to add**
- Tenant creation is atomic.
- Reserved and invalid subdomains are rejected.
- Suspension blocks login and sessions, and the worker skips the tenant.
- Admin routes are unreachable from tenant hosts, and the reverse.
- Platform MFA is mandatory.
- Every admin action is audited.

**Verify.** Create a tenant end to end (invite → login → MFA), then suspend and reactivate it.

**Rollback.** Revert, then `pnpm db:reset`.

**As built (2026-11-02).**
- Migration `0020`:
  - `platform_admins`, `platform_sessions`, `platform_audit_log`, and `audit_log.actor_type` (`user` | `platform_admin` | `system`).
  - It creates `certiva_platform` (NOLOGIN; the password is set outside the repo, like `certiva_app`) with DML on all tables. It can only INSERT and SELECT on `platform_audit_log`.
  - It revokes everything on the platform tables from `certiva_app`.
  - `tenants.status` already existed (Phase 1). `pending_deletion` and the timestamps come with Phase 12.
- `packages/db`: `withPlatform(fn, tenantId?)` and `setTenant(id)` (lazy `PLATFORM_DATABASE_URL` pool); `withTenant` shares the transaction code.
- `packages/ui`: the shadcn primitives, `cn`, the fetch helper and the theme moved out of `apps/web`. `apps/admin` is a Vite SPA on port 5174.
- API:
  - `app.ts` dispatches `/api` by Host. Admin routes are in `modules/platform`: sign-in, then tenants, tenant users and the audit log.
  - Admin requests run in one held `certiva_platform` transaction (`heldTransaction`, shared with tenant hosts).
  - Tenant-user management reuses the tenant `userService` under `setTenant`. `Actor.platform` keeps a service admin's id from counting as "yourself", and writes `actor_type = platform_admin`.
- Create tenant: tenant, settings, system roles, invited tenant admin and invite token in one transaction. The invite email is also sent inside it until Phase 2 (same as tenant-host invites).
- Suspend: status plus every session of the tenant deleted. The expiry job already only runs active tenants.
- Lockout is shared via `lib/lockout.ts`. Service admin TOTP secrets use the context `totp:platform`.
- `platform-admin` CLI (`create`, `reset-2fa`) replaces `create-user` and `reset-2fa`. Tenant users are managed from the admin app.
- Tests: 94 API (9 in `tests/platform.test.ts`: MFA, reserved subdomains, atomic create, end-to-end invite, managing users of any tenant, suspension, audit, host separation, `certiva_app` denied platform tables) and 6 DB. Mutations checked: suspension without revoking sessions, and service admin actions logged as `user`.

---

## Phase 6: Branding, terminology, feature toggles, de-hardcoding

**Goal.** No company or industry names in code. The pilot's brand and wording become tenant #1 data, and procurement is generalised.

**Changes**
- **Branding and terminology:**
  - `tenant_settings`: branding (name, logo in MinIO, colours as CSS variables), terminology labels, feature toggles, and currency (default SGD).
  - A public branding endpoint drives the branded login page.
  - Self-hosted fonts.
  - Branded emails with tenant-subdomain links.
- **Procurement:**
  - A `procurement_categories` table replaces the four construction trades (seeded for the pilot), and the routes and UI become category-driven.
  - Gated by `features.procurement`.
- The remaining pilot-only screens (projects, equipment) are gated by toggles until Phase 8 generalises them.
- Remove all hardcoding listed in [audit §9.3](audit.md#93-hardcoded-company--and-industry-specific-logic).

**Migrations**
- `tenant_settings` columns.
- `procurement_categories`; `procurement_items.category_id` backfilled from the enum, then the enum is dropped in a contract step.
- Pilot branding, labels and toggles written to tenant #1.

**Tests to add**
- CI grep: fails on `OTCBC`, `Ong Teng` or `ong-teng` outside seed and fixtures.
- Disabled features return 404.
- Branding is tenant-scoped.
- Colour contrast check.
- Categories are tenant-scoped.

**Verify.** The `pilot` tenant looks unchanged (screenshot compare of login, shell and email). The `demo` tenant shows its own brand and no construction terms.

**Rollback.** Revert, then `pnpm db:reset`.

---

## Phase 7: Configurable compliance model

**Goal.** Tenants define their own compliance types with custom fields, records are unified, and status is computed (target §9). Soft delete applies everywhere, with a 90-day restore window.

**Changes**
- Tables: `compliance_types` (with `responsible_team_id`), `compliance_records` and `notifications`. `documents` links to records.
- Dynamic Zod field schemas in `packages/shared`.
- UI: a type editor for tenant admins, and a generic record list and form with renewal history.
- **Soft delete:**
  - `deleted_at` and `deleted_by` on all tenant tables.
  - Delete endpoints become soft deletes requiring `data.delete`.
  - Cascade FKs become `RESTRICT`.
  - A "Recently deleted" restore view.
  - A worker job purges records after 90 days.
- **Reminders:** they read `compliance_records` using each type's `reminder_days` and route to its `responsible_team_id`. Work passes and passports stay employee fields (decision 5) and are still scanned, with HR as their team.
- **Starter packs:** `starter_packs` and `starter_pack_types`, chosen on tenant create. Seeds: "Construction (SG)" (the pilot's current catalogue) and one non-construction pack.

**Migrations (with a reconciliation test)**
1. `certifications` → `compliance_types`: split into an employee type and/or a company type by usage; `fixed_period`, `reminder_days = {30,14,7,0}`; HR team for employee types, Administrative for company types.
2. `employee_certifications` and `company_certificates` → `compliance_records`, with `review_state = not_required`, keeping each expiry and document.
3. `notification_log` and `company_notification_log` → `notifications`, so no reminder is sent again. The work pass and passport logs move into `notifications` as well, with a `source` column.
4. Old tables stay read-only for one phase, then a contract migration drops them.

**Tests to add**
- Status function fixtures: every rule in target §9.4; the SQL view matches the TypeScript function; tenant time-zone boundaries.
- Field schemas: required, options, archived.
- Expiry never accepted from the client.
- A renewal supersedes the old record (fixes audit G17).
- Soft delete, restore, and the 90-day purge.
- No duplicate reminders after migration.
- Pilot-upgrade reconciliation: counts and expiries match per subject.

**Verify.** On the `pilot` seed, old and new compliance lists match 1:1, except superseded renewals, which correctly no longer show as expired.

**Rollback.** Revert, then `pnpm db:reset`.

---

## Phase 8: Units (sites), assets (equipment generalised) and requirements

**Goal.** Grouping by site, generic assets with inspection records, and missing items with a compliance %.

**Changes**
- `units` and `employee_units`: projects become units labelled "Site". The project-specific attributes (code, client, location, dates, status) go into unit columns or a `details` JSON, decided during the phase.
- `asset_categories` (tenant data) and `assets`. Inspections become compliance records (`subject = asset`, type "Inspection", `manual_expiry`, Administrative team).
- `compliance_requirements` with scopes `all_employees`, `unit` and `company`.
- The dashboard shows compliance % and missing items, filterable by site.
- The project report (Excel) is rebuilt on units.

**Migrations**
- `projects` → `units`; `employee_projects` → `employee_units`.
- `equipment` → `assets`, with the category enum becoming categories, and `next_inspection_date` plus the file becoming a record with a document.
- `equipment_notification_log` → `notifications`.
- `procurement_items.project_id` → `unit_id`.
- Contract the old tables in a later step.

**Tests to add**
- Missing detection per scope and the % calculation.
- Unit and asset tenant isolation.
- Asset inspection reminders go to Administrative.
- Pilot-upgrade reconciliation for projects and equipment.

**Verify.** The pilot seed's site stats (headcount, non-compliant workers, overdue equipment) match the old Projects page.

**Rollback.** Revert, then `pnpm db:reset`.

---

## Phase 9: Approvals (new feature)

**Goal.** Types with `requires_approval` send new records through approve or reject, and nobody approves their own submission.

**Changes**
- `approvals`, a pending queue and the `records.approve` permission.
- Self-approval check in the service plus a DB trigger.
- Decision emails go to the submitter.
- Off by default for every type.

**Migrations.** `approvals`; `compliance_records.submitted_by` and `submitted_at` (NULL for migrated records).

**Tests to add**
- Self-approval blocked, both in the API and by the trigger.
- Pending and rejected states in the status function.
- No cross-tenant approver.

**Verify.** Walk through with two users in the `demo` tenant.

**Rollback.** Revert, then `pnpm db:reset`.

---

## Phase 10: Reminders and notifications

**Goal.** Reminder routing and timing are fully configurable, and procurement reminders are added.

**Changes**
- Settings UI: each type's responsible team, the team for work passes and passports, and the procurement team.
- Each tenant's scan runs at its local time.
- **New:** procurement reminders, 7 days before `required_by` and when overdue, to Administrative **(proposed thresholds)**.
- Minimal personal data in emails.

**Migrations.** `tenant_settings` reminder fields.

**Tests to add**
- Routing per team.
- Each threshold sent once, with catch-up for missed days.
- Suspended tenant gets nothing.
- Time-zone scheduling.
- Procurement reminders.

**Verify.** Inspect the email output for the `pilot` seed.

**Rollback.** Revert, then `pnpm db:reset`.

---

## Phase 11: Audit completeness and tenant audit UI

**Goal.** Every write and auth event is audited in the same transaction, the log is append-only, and tenant admins can browse it.

**Changes**
- An in-transaction audit helper; a failed audit write rolls back the change.
- `changes` JSON with before and after values, secrets redacted. `request_id` and `user_agent`.
- Revoke UPDATE and DELETE on `audit_logs` from the app roles.
- Filters and export in the audit UI.

**Migrations.** New `audit_logs` columns; grant changes.

**Tests to add**
- Every mutating route writes an audit row.
- A failed audit write aborts the change.
- The app role cannot modify audit rows.
- Redaction.

**Verify.** Run through the pilot's workflows and check the log.

**Rollback.** Revert, then `pnpm db:reset`.

---

## Phase 12: Tenant export, PDPA deletion, support access

**Goal.** Complete the tenant lifecycle (target §7.2–7.3).

**Changes**
- Worker export: a ZIP of JSON and CSV plus documents, a 24-hour link, deleted after 7 days.
- `pending_deletion` with a **90-day** grace period, then a purge of rows and the bucket prefix.
- `support_sessions`: at most 60 minutes, read-only by default, audited, with a banner the tenant sees.

**Migrations.** `tenant_exports`, `support_sessions`; new `tenants` status values.

**Tests to add**
- An export contains only its own tenant's data.
- The purge removes every tenant row (driven by the schema) and the bucket prefix.
- A support session expires, is read-only and is visible to the tenant admin.

**Verify.** Export and purge the `demo` tenant, then check for leftovers with SQL and a bucket listing.

**Rollback.** Revert, then `pnpm db:reset`. A purge is irreversible by design; the grace period and a confirmation step guard it.

---

## Phase D: Deployment (deferred)

Starts when you decide to go live. It needs answers on the domain and the hosting provider.

**Changes**
- **Infrastructure:**
  - Singapore-region compute, managed Postgres 16 (point-in-time recovery, TLS, the DB roles from Phase 1) and the object store (AWS S3 `ap-southeast-1`).
  - Wildcard DNS and TLS. Secrets in a secret manager.
  - Staging and production.
- **CI/CD:** images per SHA, an approved deploy step, migrations run as `certiva_owner` before rollout, and rollback by redeploying an earlier SHA (the pilot's `deploy.sh` discipline, rebuilt).
- **Backups:** daily off-site dump plus point-in-time recovery, and a restore drill recorded in `docs/ops/restore-log.md`.
- **Pilot data move**, using the paths that the pilot-upgrade test has exercised in every phase:
  1. Take a `pg_dump` of the pilot database and restore it into staging.
  2. Run all Certiva migrations; the data becomes tenant #1.
  3. Import the uploads into the bucket.
  4. Reconcile: row counts, expiries and file checksums.
  5. Have pilot users accept the result in staging.
  6. Production cut-over within about a 1-hour window. The old URL redirects to `pilot.<domain>`.
- **Rollback:** the old app stays deployed and read-only for 7 days. Rolling back means pointing DNS back and re-enabling writes there.

---

## Later
- Unit-scoped access (role assignments per unit).
- SSO through the provider-neutral auth core.
- Custom tenant roles.
- IP allowlist on the admin host.
- Employee `department` field.
- Dedicated database per tenant.
