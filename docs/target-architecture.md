# Certiva: target architecture

> **This is the source of truth for the architecture.** Any change to it goes through a reviewed change to this file before code is written.
> Items marked **(proposed)** are decisions the original brief did not cover. They stay proposals until the product owner confirms them. Confirmed decisions are logged in [audit.md §11](audit.md#11-decisions-and-open-questions).
> Related docs: [audit.md](audit.md) (what exists today) and [migration-plan.md](migration-plan.md) (how to get from there to here).
>
> **Current scope: a local development prototype.** Nothing is deployed yet. Production concerns (hosting, Singapore region, wildcard TLS, backups, moving the pilot's data across) are specified here but scheduled in the deferred Deployment phase of the migration plan.

## 1. Product

Certiva is a multi-tenant SaaS for tracking compliance: certifications, licences, permits, passes, inspections and any other item that has to be valid, documented and renewed. It is sold to companies in Singapore across industries.

It evolves from the single-company "OTCBC Certification Tracker" (`../dashboard-company`). That company stays as tenant #1, the pilot, for about 3 months before general sale.

## 2. Stack

The pilot app's stack is kept. Each change below fills a requirement the current stack cannot meet.

| Concern | Choice | Status |
|---|---|---|
| Language | TypeScript 6 (strict), Node.js 26 LTS | kept (TypeScript 7 waits for typescript-eslint support) |
| API | Express 5, modular monolith (`routes → controller → service → repository`) | kept |
| Validation | Zod 4 at every API boundary; schemas shared in `packages/shared` | kept, moved to a shared package |
| DB | PostgreSQL 16, Drizzle ORM, SQL migrations committed to the repo | kept, plus RLS |
| Web | React 19, Vite, React Router 7, TanStack Query 5, Tailwind 4, shadcn/Radix | kept |
| Tests | Vitest, Supertest, integration tests against a disposable Postgres | kept, plus RLS tests |
| Password hashing | Argon2id | **changed** from bcrypt (brief requirement) |
| Sessions | Opaque session ID in a `sessions` table, sent in an httpOnly cookie | **changed** from a stateless 7-day JWT, which cannot be revoked per session or carry time-limited support access |
| Files | S3-compatible private bucket with presigned URLs. MinIO locally (Docker); **AWS S3 in `ap-southeast-1` (Singapore)** in production. Same S3 API, so switching is configuration only | **changed** from a local disk volume (blocks horizontal scaling) |
| Scheduled jobs | `apps/worker` process | **changed** from `node-cron` inside the API (would run once per API replica) |
| Repo | pnpm workspaces + Turborepo | **changed** from two independent npm projects (brief requirement) |
| Email | Resend over its HTTPS API | kept (confirmed for now). If no API key is set, emails are skipped, as today |

## 3. Repository structure

```
apps/
  web/        React SPA for tenant users (served on <tenant>.<domain>)
  admin/      React SPA for service admins (served on admin.<domain>)
  api/        Express API. Routes tenant hosts to tenant routers and the admin host to admin routers
  worker/     Scheduled and queued jobs: expiry scans, reminder emails, exports, tenant purge
packages/
  db/         Drizzle schema, SQL migrations, RLS policies, DB roles, tenant-context helpers. The ONLY package that imports pg/drizzle
  shared/     Zod schemas, API types, permission constants, compliance status rules, dynamic field-schema builder
  ui/         shadcn/Radix primitives and shared components used by web and admin
```

Rules:
- Apps import the database only through `packages/db`. A lint rule forbids importing `pg` or `drizzle-orm` anywhere else. This keeps a later move to a dedicated database per tenant a change inside one package.
- `packages/shared` holds no secrets and no server-only code. It is imported by both the browser and Node.
- Apps and packages are added when a phase needs them, not before (see the migration plan).

## 4. Tenancy

### 4.1 Model
- Shared database, shared tables. Every tenant-owned table has `tenant_id bigint NOT NULL REFERENCES tenants(id)`.
- PostgreSQL Row-Level Security (RLS) enforces isolation. The API sets the current tenant per transaction. Application code filtering by tenant is defence in depth, not the main control.
- One deployment serves all tenants. The API is stateless and scales horizontally.

### 4.2 Tenant resolution
- Tenant users reach `https://<subdomain>.<domain>`, with wildcard DNS (`*.<domain>`) and a wildcard TLS certificate.
- The API reads the raw `Host` header (never `X-Forwarded-Host`; the proxy must pass `Host` through unchanged, which the dev Vite proxy does with `changeOrigin: false`). It must be one label under the configured base domain (`BASE_DOMAIN`); any other host gets a 404. The label is looked up in `tenants.subdomain` with one indexed query per request. Add an in-process cache only if that query shows up in measurements.
- Unknown subdomain: 404. Suspended tenant: login is refused and existing sessions are rejected, with a neutral message. Data is kept.
- Reserved subdomains, which can never be tenants: `admin, api, app, www, mail, static, assets, status, support, docs, auth, login` **(proposed)**.
- Subdomain format: `^[a-z][a-z0-9-]{1,38}[a-z0-9]$`, unique, and immutable after creation **(proposed; renaming breaks links and bookmarks)**.
- Links in emails are built from the tenant record, never from the request `Host`, so a forged Host header cannot change them.
- **Local development:** the base domain is `certiva.localhost`, so a tenant is reached at `http://<subdomain>.certiva.localhost:<port>`. Browsers resolve `*.localhost` to the local machine without DNS setup, and treat it as a secure context. Tests send an explicit `Host` header.
- How the pilot's current URL is handled (redirect or alias to its subdomain) is decided in the Deployment phase.

### 4.3 Database isolation (RLS)

**Database roles**
| Role | Used by | Rights |
|---|---|---|
| `certiva_owner` | migrations, data migrations, dev seed | owns all tables, runs DDL. May have `BYPASSRLS` (locally it is the compose superuser `certiva`), so it is never used by an app |
| `certiva_app` | `apps/api` (tenant routes), `apps/worker` | DML on tenant tables, `NOBYPASSRLS`. SELECT only on `tenants`. No access to platform tables |
| `certiva_platform` | `apps/api` (admin routes), `apps/worker` (lifecycle jobs). Created in Phase 5 | DML on platform tables (`tenants`, `platform_admins`, `starter_packs`, …). For tenant data it sets tenant context like `certiva_app` and stays under RLS. `NOBYPASSRLS` |

No application role owns tables or has `BYPASSRLS`. Every tenant table has both `ENABLE` and `FORCE ROW LEVEL SECURITY`.

**Tenant context.** It is a transaction-local setting, so it cannot leak between pooled connections:

```sql
SELECT set_config('app.tenant_id', $1, true);   -- true = local to this transaction
```

**Policy template.** It is applied to every tenant table by a migration helper in `packages/db`:

```sql
ALTER TABLE <t> ENABLE ROW LEVEL SECURITY;
ALTER TABLE <t> FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON <t>
  USING      (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::bigint)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::bigint);
```

- **SQL helpers** (migration 0015): `current_tenant_id()` reads the setting; `enable_tenant_rls('<table>')` applies `ENABLE` + `FORCE` + the policy and is what later migrations call for each new tenant table.
- **Fail closed.** If no tenant is set, the expression is NULL, so a query sees no rows and an insert fails.
- **Default from context.** `tenant_id` defaults to `NULLIF(current_setting('app.tenant_id', true), '')::bigint`. Inserts made under a tenant context get the right tenant without every repository passing it, and inserts without a context fail on `NOT NULL`.
- **Cross-tenant references are impossible.** Each tenant table has `UNIQUE (tenant_id, id)`, and child tables use composite foreign keys `(tenant_id, parent_id) REFERENCES parent(tenant_id, id)`. This matters because FK checks bypass RLS.
- **Uniqueness is per tenant**: `UNIQUE (tenant_id, lower(email))` on users, `UNIQUE (tenant_id, code)` on units, and so on. A global unique would reveal other tenants' data through 409 errors and block legitimate duplicates.
- Partial unique indexes ignore soft-deleted rows (`WHERE deleted_at IS NULL`).
- **IDs.** Keep `bigint` identity keys from shared sequences. They are globally unique, so moving one tenant's rows to a dedicated database later causes no key collisions. RLS makes guessable IDs harmless.

**Non-tenant (platform) tables:** `tenants`, `platform_admins`, `platform_sessions`, `platform_audit_log`, `starter_packs`, `starter_pack_types`, `support_sessions`. Platform events go to `platform_audit_log` (append-only, readable only by `certiva_platform`). A service admin's actions inside a tenant are also written to that tenant's `audit_log`, with `actor_type = platform_admin`, no `actor_id` and the admin's email, so the tenant's admins see them.

**Schema lint.** A CI test fails if any table outside the platform allowlist lacks `tenant_id`, `ENABLE`/`FORCE` RLS, or the `tenant_isolation` policy.

### 4.4 Request lifecycle (tenant host)

```
nginx/LB ─► resolveTenant(Host) ─► authenticate(session cookie; session.tenant_id must equal resolved tenant)
        ─► withTenantTransaction(tenant_id)  // BEGIN; set_config('app.tenant_id'); AsyncLocalStorage holds tx
        ─► requirePermission('records.write') ─► controller ─► service ─► repository (db = current tx) ─► COMMIT
```

- `packages/db` exports `db`, which resolves to the current tenant transaction from `AsyncLocalStorage` and throws outside one; `withTenant(id, fn)`, which opens that transaction; and `platformDb`, for platform tables only (tenant tables return no rows there). Repositories keep their current shape.
- The response is held until the transaction commits (`tenantTransaction` intercepts `res.end`), so the browser's next request always sees the writes. A failed `COMMIT` returns 500, never a false success.
- A transaction is one connection, which runs one query at a time, so `withTenant` queues the queries that services issue in parallel (`Promise.all`).
- Login and password-reset routes run in a tenant transaction too, so the user lookup is already scoped to the resolved tenant.
- Slow external calls (email, S3) are not made while holding the transaction. They happen after commit or in the worker. Exception until Phase 2: the reminder job still sends email inside each tenant's transaction.

### 4.5 Background jobs
- `apps/worker` loops over active tenants and runs each tenant's work in its own tenant transaction, with the same helper as the API.
- Jobs are idempotent. A Postgres advisory lock per job name ensures one active runner even if two workers start.
- Each tenant's schedules use that tenant's time zone (`tenant_settings.timezone`, default `Asia/Singapore`).

### 4.6 Files
- One private S3-compatible bucket: no public access, server-side encryption on, versioning on. Locally this is MinIO in Docker Compose, which uses the same S3 API and presigned URLs as production.
- Production: AWS S3 in `ap-southeast-1` (Singapore), chosen because the region guarantees Singapore data residency. Cloudflare R2 was considered but rejected: its location hints are best-effort, and its jurisdiction restrictions do not include Singapore.
- Keys: `tenants/{tenant_id}/{kind}/{uuid}.{ext}`, where kind is `documents`, `branding` or `exports`. Keys never contain personal data such as employee names. The original filename is stored in the `documents` row.
- Upload: the API checks size (≤ 10 MB), extension and content type against an allowlist (PDF, JPEG, PNG, WebP), checks magic bytes, and stores the file under a key the server generates.
- Download: the API loads the `documents` row inside the tenant transaction, so RLS proves ownership. It checks permission, then returns a presigned GET URL valid for 60 seconds with `response-content-disposition`. The bucket is never listed or reachable without a signature.
- Tenant logo for the pre-login page: a public branding endpoint resolves the tenant from Host and returns a short-lived presigned URL for that tenant's logo key only. Logos must be PNG, JPEG or WebP; SVG is not accepted (script risk).

### 4.7 Dedicated database per tenant (later)
Not built now. The design keeps it possible: all access goes through `packages/db`, IDs are globally unique, every row has `tenant_id`, and tenant context is already per transaction. A later `tenants.db_cluster` column would choose the connection pool.

## 5. Authentication

### 5.1 Tenant user login
1. The user opens `https://acme.<domain>/login`. The page shows the tenant's name, logo and colours from the public branding endpoint.
2. They enter email and password. The lookup is `(resolved tenant, email)` under RLS. Wrong email and wrong password get the same response with the same timing (dummy hash on a miss).
3. Checks: lockout, user status (`invited`/`suspended` cannot log in), tenant status.
4. If MFA is required for this user (§5.5) and not enrolled, they must enrol first. If enrolled, they must enter a TOTP or recovery code. Until then the session is `mfa_pending` and can only reach MFA endpoints.
5. On success, the session ID is rotated, `last_login_at` is set and the event is audited.

The auth module has a provider-neutral core: identity lookup, session issuing and MFA step-up. Password login is one provider. SSO (OIDC/SAML) can be added later as another provider without touching sessions, MFA policy or permissions.

### 5.2 Passwords
- Argon2id with OWASP parameters at minimum (m = 19 MiB, t = 2, p = 1), tuned to about 100 ms on production hardware. Parameters are stored in the encoded hash so they can be raised later.
- Existing bcrypt hashes are verified once and rehashed to Argon2id on the next successful login. After a set date, any hash still in bcrypt is forced through a reset.
- Policy: at least 12 characters, at most 128, no composition rules. Reject the user's email and the tenant name, and reject known-breached passwords (k-anonymity range check) **(proposed)**.
- Admins never set or see passwords. Accounts are created by invite (§5.4).

### 5.3 Password reset
- "Forgot password" always answers with the same generic message.
- The token is 32 random bytes; only its SHA-256 hash is stored. It is single-use and expires after 30 minutes **(proposed)**. Requesting a new token invalidates earlier ones.
- Using the token sets the password and revokes **all** of that user's sessions. It keeps MFA enrolment, sends a "your password was changed" email and writes an audit event.
- Requests are rate-limited per IP and per account.

### 5.4 Invites
- Tenant admins, or service admins for any tenant, invite by email and role. The user is created with `status = invited` and no password.
- The invite link carries a token with the same rules as §5.3 but expires after 72 hours **(proposed)**. The admin can resend; resending invalidates the old link.
- Accepting the invite sets the password, then enrols MFA if the role or tenant policy requires it, then activates the account.

### 5.5 MFA (TOTP)
- RFC 6238 TOTP: SHA-1, 6 digits, 30-second step, window ±1. This works with Google Authenticator, Microsoft Authenticator and similar apps.
- Enrolment: show a QR code (`otpauth://` URI, issuer = "Certiva – <tenant name>") and the base32 secret, then confirm with a valid code.
- Replay protection: store the last accepted time step and reject the same or an earlier step.
- Secrets are encrypted at rest with AES-256-GCM under `MFA_ENCRYPTION_KEY`. It is a dedicated key from the secret manager, never derived from another secret. Ciphertext carries a key ID so keys can be rotated.
- `@certiva/db/crypto` does the encryption for both TOTP secrets and NRIC/FIN, binding `purpose:tenant_id` as associated data, so a value copied to another row, tenant or column won't decrypt.
- Recovery codes: 10 codes, each about 50 bits of randomness, shown once and stored hashed. Each code works once. They can be regenerated, which voids the old set.
- Policy:
  - Service admins: always required.
  - Tenant admins: always required.
  - User and Viewer: `tenant_settings.mfa_policy` = `optional` | `required`.
- Lost device: a tenant admin can reset another user's MFA, and a service admin can reset any tenant user's or platform admin's MFA. A reset revokes that user's sessions and forces re-enrolment at the next login. Every reset is audited.

### 5.6 Sessions, cookies, CSRF
- `sessions` table: `id_hash`, `tenant_id`, `user_id`, `mfa_verified_at`, `created_at`, `last_seen_at`, `expires_at`, `ip`, `user_agent`, `revoked_at`. The cookie holds 32 random bytes; the database stores only their hash.
- Timeouts: 12 hours idle, 7 days absolute (confirmed).
- Cookie `__Host-certiva_session`: `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain`. Each cookie therefore stays on its own tenant host. Browsers only accept `__Host-` over HTTPS, so local http development (`COOKIE_SECURE=false`) uses `certiva_session`, still host-only.
- After the password, an account with MFA gets a pending session: the same table with `mfa_pending`, 5 minutes and at most 5 wrong codes. It reaches only the MFA endpoints.
- Sessions are revoked on:
  - password reset or change: all of the user's sessions
  - role change: all of the user's sessions
  - user suspension: all of the user's sessions
  - MFA reset: all of the user's sessions
  - tenant suspension: all sessions in the tenant
  - logout: the current session
- CSRF: `SameSite` does not separate sibling subdomains (`evil.<domain>` and `acme.<domain>` count as same-site). Every state-changing request must therefore carry an `Origin` header that exactly equals the resolved tenant origin, and JSON endpoints require `Content-Type: application/json`.
- Service admin sessions are a separate table and a separate cookie, valid only on `admin.<domain>`.

### 5.7 Rate limiting and lockout
- At the edge: per-IP limits on `/api/auth/*`, kept from the pilot's nginx `limit_req`.
- In the app, so it holds across replicas, with state in Postgres:
  - After 5 consecutive failures for an account, lock it for 15 minutes, doubling each time up to 24 hours. The counter resets on success.
  - The locked response is the same as a wrong password. The user gets an email notice, and an audit event is written.
- General API: per-session limits in the app; add Redis only if Postgres-backed limits measurably fall short.

### 5.8 Service admin authentication
Same mechanisms on `admin.<domain>`: Argon2id, mandatory TOTP and the same lockout. Accounts live in `platform_admins`, which tenant routes cannot query (`certiva_app` has no privileges on platform tables). An IP allowlist on the admin host is a later option, not planned now.
- The API picks the router by `Host`: the admin host only reaches admin routes, tenant hosts only tenant routes. `admin` is a reserved subdomain.
- Each admin request is one `certiva_platform` transaction. Work inside a tenant calls `setTenant(id)` in that transaction, so RLS applies exactly as on the tenant's host.
- No self-service reset or recovery codes for service admins (about 3 people): the `platform-admin` CLI creates admins and resets 2FA.

## 6. Roles and permissions

### 6.1 Platform level
**Service admin** (the platform owner and a small team, up to about 3 people). Stored in `platform_admins` and never a member of any tenant. MFA required; every action audited. A service admin can:
- create, update, suspend and reactivate tenants, and export or delete their data
- manage tenant settings and starter packs
- invite and manage users in any tenant: create, change role, suspend, reset MFA
- start time-limited, logged support access (§7.3)

### 6.2 Tenant level
Permissions are strings checked by the API in `requirePermission(...)`, always scoped to the request's tenant. Roles are rows in `roles` (per tenant). The three system roles are seeded for each tenant and cannot be edited; their permissions are defined in `packages/shared`, so new permissions reach every tenant without a data migration. Custom roles come later and add `roles.permissions text[]`.

| Permission | Tenant admin | User | Viewer |
|---|:-:|:-:|:-:|
| `dashboard.read`, `reports.read`, `reports.export` | ✓ | ✓ | ✓ |
| `employees.read`, `records.read`, `documents.read` | ✓ | ✓ | |
| `employees.read_sensitive` (full NRIC/FIN, audited) | ✓ | ✓ | |
| `employees.write` | ✓ | ✓ | |
| `records.write`, `documents.write` | ✓ | ✓ | |
| `records.approve` | ✓ | ✓ | |
| `assets.read`, `assets.write` | ✓ | ✓ | |
| `procurement.read`, `procurement.write` | ✓ | ✓ | |
| `units.manage` | ✓ | ✓ **(proposed)** | |
| `compliance_types.manage`, `requirements.manage` | ✓ | | |
| `users.manage` (invite, suspend, roles, teams, MFA reset) | ✓ | | |
| `settings.manage` | ✓ | | |
| `audit.read` | ✓ | | |
| `data.delete` (soft delete of any record) | ✓ | | |

Viewers see dashboards and aggregate reports only, and can export them (confirmed). They cannot open individual employee, asset or record pages, or documents.

Rules:
- **No self-approval.** An approval by the record's submitter is rejected in the service. A DB trigger on `approvals` enforces the same rule as a backstop.
- **Soft delete only.** Tenant records get `deleted_at` and `deleted_by`, and a tenant admin can restore them for **90 days** (confirmed). After that, the worker purges them permanently, and the audit log keeps the record of the deletion. The only other hard deletion is tenant purge (§7.2).
- **The API enforces permissions.** The UI hides what the user cannot do, but that is cosmetic. Every route declares its permission, and a test lists any route without one.
- **No privilege escalation.** A tenant admin cannot grant permissions outside the system roles and cannot remove or demote the last active tenant admin.
- Unit-scoped access is a later phase. Until then, units are for grouping and filtering only.

### 6.3 Teams (notification routing, not access)
Teams are tenant-defined groups of users, such as "HR" and "Administrative" for the pilot. **They grant no permissions**; roles do that. Teams only decide **who is notified**:
- Each compliance type has a `responsible_team_id`.
- Built-in employee items (work pass, passport) use a tenant setting for their team (`tenant_settings.employee_team_id`; until Phase 7 it also covers employee certificates, and `company_team_id` covers company certificates and equipment).
- The procurement module uses a tenant setting for its team.
- If no team is set, reminders go to all active tenant admins and users. Viewers never get record reminders, even in a team.

The pilot's mapping: HR is notified about employee certificates, work passes and passports. Administrative is notified about company certificates, asset inspections and procurement (confirmed).

## 7. Tenant lifecycle

### 7.1 Create (service admin)
The input is name, subdomain, branding, MFA policy, an optional starter pack, and the first tenant admin's name and email. One database transaction:
1. inserts `tenants` and `tenant_settings`
2. seeds the system roles
3. copies the starter pack's compliance types (and default requirements, if any) into the tenant as tenant-owned rows. Later starter-pack edits do not change existing tenants.
4. creates the first admin with `status = invited`, the tenant_admin role and an invite token
5. writes the audit event

The invite email is sent after commit. If sending fails, the service admin can resend it. **(Until Phase 2's worker, it is sent inside the transaction, like every invite today.)**

### 7.2 Suspend, reactivate, export, delete
- **Suspend:** `status = suspended`. Login is blocked, all sessions are revoked, the worker skips the tenant (no reminders), and data is kept. **Reactivate** reverses it.
- **Export (PDPA access and portability):** a worker job writes a ZIP to `tenants/{id}/exports/`. It holds one JSON (and CSV) file per table plus every document, and the service admin gets a presigned link valid for 24 hours. Exports are deleted after 7 days **(proposed)**.
- **Delete (PDPA):** two steps. First `status = pending_deletion`, which blocks login, for a 90-day grace period (confirmed). Then a worker purge deletes all tenant rows and the bucket prefix `tenants/{id}/`, and keeps a minimal platform audit record (tenant ID, name, date, who). Backups age out under the backup retention policy, which the customer contract must state.

### 7.3 Support access ("view as tenant")
- A service admin starts a `support_sessions` row with tenant, reason (required) and duration (≤ 60 minutes **proposed**). It is read-only by default; write access is a separate, explicit choice.
- The support session runs under the tenant's RLS context and identifies the actor as the platform admin, never as a tenant user.
- Start, end and every action are audited, and the audit rows are visible to the tenant's admins. The tenant UI shows a banner while a support session is active.

## 8. Industry-neutral design

- Core code has no industry-specific concepts. No construction trades, equipment categories, work-pass types or company names appear in code, enums or emails.
- **Units:** a generic, optional grouping (one level, flat **proposed**). Each tenant labels them, for example "Site", "Branch" or "Department". The pilot's projects and sites become units labelled "Site" (confirmed). Employees can belong to several units, and assets to one.
- **Assets:** generalised from the pilot's equipment and machines. Asset categories are tenant data, not an enum. Inspections are compliance records on an asset (`applies_to = asset`).
- **Procurement:** an optional module, generalised from the pilot's purchase register. Categories are tenant data, replacing the four construction trades, and the currency comes from tenant settings (default SGD). It is behind a feature toggle and is not part of the compliance model.
- **Singapore employee fields** (NRIC/FIN, FIN expiry, work pass type, number and expiry, passport details) stay as built-in employee fields, as in the pilot app (confirmed). They are country-specific rather than industry-specific, and a tenant can hide them with a feature toggle **(proposed)**. NRIC/FIN is encrypted and masked (§13.1).
- `employee_type` (office staff / worker) stays, with labels from terminology **(proposed default)**. The free-text `department` field is out of scope for now and kept for a future update (confirmed).
- **`tenant_settings`** (one row per tenant):
  - `terminology` (JSON): labels for unit, employee, record and similar nouns, singular and plural
  - `branding` (JSON): display name, logo document key, and primary and accent colours, applied at runtime as CSS variables. Contrast is validated on save.
  - `mfa_policy`: `optional` | `required`, for User and Viewer
  - `features` (JSON): feature toggles
  - `expiring_soon_days`: default 30
  - `timezone`: default `Asia/Singapore`
  - reminder recipient settings
- Layout is not customisable.
- **Industry presets exist only as data:** `starter_packs` with `starter_pack_types`, copied at tenant creation (§7.1). Examples: "Construction (SG)", "F&B", "Healthcare". Each is just compliance type definitions.
- Branding reaches emails too: tenant name, logo and colour in reminder and invite emails, and links to the tenant's own subdomain.

## 9. Compliance model

### 9.1 `compliance_types` (per tenant)
| Column | Notes |
|---|---|
| `name`, `description` | |
| `applies_to` | `employee` \| `company` \| `asset` |
| `responsible_team_id` | the team notified about this type (§6.3) |
| `validity_kind` | `fixed_period` (expiry = issue date + `validity_months`) \| `manual_expiry` (user enters the expiry) \| `none` (never expires) |
| `validity_months` | required if `fixed_period` |
| `reminder_days int[]` | for example `{30,14,7,0}`; 0 = on the expiry day |
| `requires_document` | the record cannot be saved without at least one document |
| `requires_approval` | new records start as `pending` |
| `fields jsonb` | array of `{ key, label, type, required, options?, archived }`. `type` is one of `text`, `textarea`, `number`, `date`, `select`, `multiselect`, `boolean` |
| `is_active` | inactive types can't take new records but keep their history |

Field definitions are **archived, never deleted**. A `key` is immutable once records use it. Archived fields stay readable on old records, are hidden from new-record forms and are not validated as required.

### 9.2 `compliance_records`
| Column | Notes |
|---|---|
| `compliance_type_id` | composite FK with `tenant_id` |
| `subject_type`, `employee_id`, `asset_id` | `employee` (with `employee_id`), `asset` (with `asset_id`) or `company` (neither); a CHECK constraint ties them together |
| `issue_date`, `expiry_date` | `expiry_date` is computed by the server for `fixed_period` and never accepted from the client; entered for `manual_expiry`; NULL for `none` |
| `field_values jsonb` | validated on every write by a Zod schema built at runtime from the type's active field definitions (`packages/shared`) |
| `review_state` | `not_required` \| `pending` \| `approved` \| `rejected` |
| `submitted_by`, `submitted_at` | used for the self-approval rule |
| `deleted_at`, `deleted_by` | soft delete |

A renewal is a new record. History is kept, and the latest record decides status (§9.4).

### 9.3 `compliance_requirements`
These say which types are required for whom. `scope` is `all_employees`, `unit` (with `unit_id`) or `company`. A requirement scoped to one employee comes later. Requirements drive "missing" detection and the compliance percentage.

### 9.4 Status (computed, never stored)
Status lives in one pure function in `packages/shared`, mirrored by one SQL view for lists and aggregates. A shared fixture suite keeps the two in step. "Today" is in the tenant's time zone.

For each (subject, required type):
1. If there is no non-deleted record, the status is **missing**.
2. Otherwise, take the latest non-deleted record. Call it L.
3. If L is `pending`, the status is **pending approval**.
4. If L is `rejected`, the status is **rejected**.
5. If an earlier approved record is still in date while L is pending or rejected, show that earlier record's validity instead, with a "renewal pending" or "renewal rejected" flag **(proposed)**.
6. If the type has validity `none`, the status is **valid**.
7. If `expiry_date` is before today, the status is **expired**.
8. If `expiry_date` is within today + `expiring_soon_days`, the status is **expiring soon**.
9. Otherwise, the status is **valid**.

Compliance % = requirements whose status is valid or expiring soon, divided by all requirements in scope.

## 10. Data model (core tables)

All tables have `created_at` and, where they can change, `updated_at`. Tenant tables have `tenant_id` and RLS (§4.3).

| Table | Key columns |
|---|---|
| `tenants` (platform) | `id`, `name`, `subdomain` (unique), `status` (`active`/`suspended`/`pending_deletion`), `suspended_at`, `deletion_requested_at` |
| `tenant_settings` | `tenant_id` PK, see §8 |
| `platform_admins` (platform) | `id`, `email` (unique), `name`, `password_hash`, `totp_secret`, `mfa_last_step`, `active`, lockout fields |
| `platform_audit_log` (platform) | `actor_id`, `actor_email`, `action`, `tenant_id` (no FK), `entity_type`, `entity_id`, `summary`, `ip_address` |
| `users` | `id`, `email` (unique per tenant), `name`, `password_hash` (NULL until invite accepted), `status` (`invited`/`active`/`suspended`), MFA fields, lockout fields, `last_login_at`, `deleted_at` |
| `roles` | `id`, `key`, `name`, `is_system` (`permissions text[]` with custom roles) |
| `user_roles` | `user_id`, `role_id` (one role per user until custom roles) |
| `units` | `id`, `name`, `code` (unique per tenant, optional), `is_active`, `deleted_at` |
| `teams` | `id`, `name` |
| `team_members` | `team_id`, `user_id` |
| `employees` | `id`, `name`, `email`, `employee_type`, Singapore fields (`nric_fin_enc`, `fin_expiry`, `work_pass_type`, `work_pass_number`, `work_pass_expiry`, `passport_*`), `status` (`active`/`left`), `deleted_at`. Tracked people; they do not log in. `department` is kept for a future update and not used |
| `employee_units` | `employee_id`, `unit_id` |
| `asset_categories` | `id`, `name` |
| `assets` | `id`, `name`, `category_id`, `identifier`, `unit_id`, `notes`, `deleted_at` |
| `procurement_categories` | `id`, `name` |
| `procurement_items` | `id`, `category_id`, `description`, `unit_id`, `supplier`, `quantity`, `unit_label`, `unit_price`, `po_number`, `required_by`, `delivered_on`, `status`, `notes`, `deleted_at` |
| `compliance_types` | §9.1 |
| `compliance_requirements` | §9.3 |
| `compliance_records` | §9.2 |
| `documents` | `id`, `record_id`, `storage_key`, `original_filename`, `content_type`, `size_bytes`, `sha256`, `uploaded_by`, `deleted_at` |
| `approvals` | `id`, `record_id`, `decision` (`approved`/`rejected`), `decided_by`, `comment`, `decided_at` |
| `notifications` | `id`, `record_id`, `channel`, `days_before` (0 = expiry day), `expiry_date`, `recipient_count`, `sent_at`. `UNIQUE (record_id, expiry_date, days_before)` |
| `audit_logs` | §12 |

Supporting tables:

| Table | Purpose |
|---|---|
| `sessions`, `platform_sessions` | §5.6 |
| `auth_tokens` | Reset and invite tokens; `purpose`, `token_hash`, `expires_at`, `used_at` |
| `mfa_recovery_codes` | §5.5 |
| `starter_packs`, `starter_pack_types` (platform) | §8 |
| `support_sessions` (platform) | §7.3 |
| `tenant_exports` | §7.2 |

## 11. Notifications and reminders
- The worker runs a daily scan per tenant at 08:00 tenant time **(proposed; same as today)**. Each record with an expiry is checked against its type's `reminder_days`. Missed days are caught up, and the `notifications` unique key ensures each (record, expiry date, threshold) is sent once. A renewal has a new expiry date, so it starts a new round.
- Built-in employee items (work pass and passport expiry) are scanned the same way, with the default thresholds `{30,14,7,0}`.
- Procurement items still open within 7 days of their `required_by` date, and again when overdue, notify the procurement team **(proposed thresholds; this is new, the pilot app sends no procurement reminders)**.
- Recipients are chosen by team (§6.3).
- Emails are tenant-branded and link to `https://<subdomain>.<domain>/…`. They contain the minimum personal data: name, item, date. They never include NRIC or document contents.
- Send first, then record. A failed send is retried on the next run (kept from the pilot).

## 12. Audit logging
- `audit_logs` columns:
  - who: `tenant_id` (NULL for platform events), `actor_type` (`user` | `platform_admin` | `system`), `actor_id`, `actor_email`
  - what: `action` (e.g. `record.update`), `entity_type`, `entity_id`, `summary`, `changes jsonb` (before and after, with secrets and password or MFA material redacted)
  - context: `ip`, `user_agent`, `request_id`, `support_session_id`, `created_at`
- What is logged:
  - **every write** to tenant data, settings, roles and users
  - **every auth event**: login success and failure, lockout, logout, MFA enrol, verify failure, reset and recovery-code use, password reset request and completion, invite sent and accepted, session revocation
  - **every service admin action** and support session
- Write audit rows **in the same transaction** as the change. If the audit row fails, the change fails. Auth failures, which have no business transaction, are written on their own.
- The table is append-only. App roles have INSERT and SELECT only; no UPDATE or DELETE. Retention is 7 years **(proposed)**, removed only by tenant purge.
- Tenant admins see their tenant's log, filterable and exportable. Service admins see platform events and, during support, the tenant's log.

## 13. Security baseline
- RLS on every tenant table, with a CI schema lint and cross-tenant tests (§15).
- Audit log of all writes and all auth events (§12).
- Encryption:
  - in transit: TLS 1.2+ everywhere, HSTS, and TLS from the app to the database
  - at rest: managed Postgres storage encryption, bucket SSE, and app-level AES-GCM for MFA secrets and NRIC/FIN
  - NRIC/FIN: application-level encryption and masking (§13.1, confirmed)
- Rate limiting and lockout (§5.7).
- OWASP Top 10, covered by these controls:

| OWASP area | Controls in this design |
|---|---|
| Broken access control | RLS, a permission check on every route, a route-permission lint |
| Cryptographic failures | §5.2, §5.5 |
| Injection | Drizzle with parameterised SQL only; `sql.raw` banned outside `packages/db` migrations |
| Insecure design | this document |
| Security misconfiguration | security headers and strict CSP from nginx; no stack traces in production |
| Vulnerable components | `pnpm audit` in CI; pnpm `minimumReleaseAge` (packages under 24 hours old are refused); overrides for vulnerable transitive deps, documented in `pnpm-workspace.yaml` |
| Identification and authentication failures | §5 |
| Data integrity | signed images built only by CI |
| Logging and monitoring failures | §12 and alerting |
| SSRF | no user-supplied URLs fetched server-side |

- Validation at every API boundary: Zod on params, query and body; dynamic field schemas for `field_values`; file checks (§4.6).
- No secrets in the repo. Production secrets live in the cloud secret manager and are injected at runtime. `.env.example` lists names only. Secrets must be at least 32 bytes and random, and the app refuses to start otherwise.
- Backups:
  - managed Postgres point-in-time recovery (7-day window **proposed**) plus a daily logical dump kept 30 days, stored in another account or project
  - bucket versioning
  - a restore drill at least quarterly, with the date, result and time to restore recorded in `docs/ops/restore-log.md`
- Data hosted in a Singapore region: database, bucket, compute and backups. Third-party processors such as email and error tracking are listed with their data location in `docs/ops/subprocessors.md`.

### 13.1 NRIC/FIN protection
- **Storage.** `employees.nric_fin_enc` holds AES-256-GCM ciphertext under `PII_ENCRYPTION_KEY`. This is a dedicated key, separate from `MFA_ENCRYPTION_KEY`. The format is `v1:<key_id>:<iv>:<tag>:<ciphertext>`, so keys can rotate. The tenant ID is bound in as associated data, so a ciphertext copied into another tenant's row fails to decrypt. No plaintext column exists.
- **Validation.** Format, plus the checksum for S/T/F/G. M-series FINs (2022+) are checked for format only.
- **Display.** Masked by default to the last 3 digits and the checksum letter (`*****567D`), as PDPC guidance accepts. The full value is shown only on an explicit "Reveal" action by a holder of `employees.read_sensitive` (Tenant admin and User; never Viewer). Each reveal writes the audit event `employee.nric_revealed`.
- **API.** List and detail responses carry only the masked value. Reveal is a separate endpoint. Imports and forms accept plaintext at the boundary, validate the NRIC/FIN format and checksum, and encrypt it before writing.
- **Exports and emails.** Excel exports show the masked value only. Emails, logs and audit `changes` never contain it.
- **Search.** There is no lookup or uniqueness check by NRIC today, so no blind index is built. Add an HMAC blind index only if search by NRIC becomes a requirement.

## 14. Infrastructure and operations

**Now (local development):** Docker Compose runs Postgres 16 and MinIO. `pnpm dev` runs the api, worker, web and admin apps. CI runs checks only; nothing is deployed and no images are pushed.

**Production (deferred to the Deployment phase):**
- **Runtime:** containers on a Singapore-region cloud. The provider is chosen in the Deployment phase.
- **Services:**
  - `api`: N replicas behind a load balancer
  - `worker`: 1 replica; the advisory locks make 2 safe
  - `web`: nginx serving the built `apps/web` and `apps/admin` and proxying `/api`, kept from the pilot
- **DNS and TLS:** `*.<domain>` and `<domain>` with a wildcard certificate, either managed by the load balancer or from Let's Encrypt through DNS-01. HTTP redirects to HTTPS.
- **Database:** managed PostgreSQL 16 in a Singapore region. It has separate roles (§4.3), TLS, point-in-time recovery and storage encryption.
- **CI/CD:** kept from the pilot. Every PR is checked (typecheck, lint, tests including RLS tests, build). Images are built per commit SHA and pushed to the registry. Deploys are approved, use expand/contract migrations, and roll back by redeploying an earlier SHA. Migrations run once per deploy as `certiva_owner` before the new app version starts.
- **Environments:** `local`, `staging` (anonymised or synthetic data, its own domain), `production`.
- **Observability:** structured JSON logs with `request_id`, `tenant_id` and `user_id`, never passwords, tokens, NRIC or document contents. Error tracking. Uptime checks per service. Alerts for job failures and repeated auth failures.

## 15. Testing strategy
- **Unit tests:** status computation, field-schema builder, permission matrix, TOTP replay window, token expiry.
- **API integration tests** (Supertest against disposable Postgres, kept from the pilot), run against at least two tenants.
- **Isolation suite** (must pass on every PR):
  - schema lint (§4.3)
  - every list and detail endpoint with tenant B's session returns none of tenant A's data
  - cross-tenant IDs return 404
  - cross-tenant FK inserts fail
  - a session from host A is rejected on host B
  - the app role with no tenant context sees 0 rows and cannot insert
  - the worker sends tenant A's reminders only to tenant A's recipients
- **Route lint:** every route declares a permission or is on the public allowlist.
- **Auth tests:** lockout, reset-token single use and expiry, session revocation triggers, MFA enforcement per role and policy, recovery codes, CSRF origin check.
