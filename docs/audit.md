# Audit: existing app vs. target architecture

> Audited 2026-10-31. Target: [target-architecture.md](target-architecture.md). Plan: [migration-plan.md](migration-plan.md).

## 1. Scope and baseline

- **`certiva/` was empty when this audit started.** The "fresh copy" had not been made yet. The audit was therefore done read-only against the reference app `../dashboard-company`, which was not modified.
- Baseline commit: `ad5a0a5` on `main` ("refactor(frontend): central refresh map + useAction hook…"). It was committed during the audit and contains the same code that was read. The working tree was clean afterwards.
- `../dashboard-company-vue` (2 commits; a Vue SPA with shared types, Zod and TanStack Query) was **not audited**. It is a frontend rewrite experiment, and Certiva stays on React (decided).
- Link paths below are relative to this file and point into `../dashboard-company`.

## 2. Stack (actual)

| Layer | What is there |
|---|---|
| Backend | Node 24 (Docker) / Node 20 (CI). Express 5, TypeScript strict, run with `tsx` (no build step). Drizzle ORM 0.45, `pg`, Zod 4 |
| Auth | `jsonwebtoken` JWT in an httpOnly cookie. `bcryptjs` (cost 12). `otpauth` + `qrcode` TOTP for the IT role only |
| Jobs | `node-cron` inside the API process (daily 08:00 Asia/Singapore) |
| Email | Resend HTTPS API (`fetch`) |
| Files | `multer` memory storage, written to a local `UPLOADS_DIR` (Docker volume) |
| Frontend | React 19, Vite 8, React Router 7, TanStack Query 5, Tailwind 4, shadcn/Radix, `read-excel-file` / `write-excel-file` |
| DB | PostgreSQL 16 (Docker `postgres:16-alpine`) |
| Tests | Vitest. 2 unit test files. 1 API integration file, `backend/tests/api.test.ts`: 46 cases against a disposable database |
| Edge | nginx container: serves the SPA, proxies `/api`, adds security headers and CSP, rate-limits sign-in per IP, does HTTPS with Let's Encrypt (single domain) |

## 3. Folder structure

Two independent npm projects. No workspace tooling.

```
backend/   src/{app.ts, server.ts, config/env.ts, db/{index.ts, schema/*, migrations/*}, lib/*, middleware/*, modules/<domain>/*}
           scripts/{migrate, seed, create-user, reset-2fa, check-expiry}.ts   tests/api.test.ts
frontend/  src/{features/<domain>/, components/{ui,shared}/, layouts/, lib/, routes.tsx, main.tsx}  nginx*.conf  40-site.sh
docker-compose.yml  deploy.sh  backup.sh  .github/workflows/ci-cd.yml
```

The backend is a clean modular monolith (`routes → controller → service → repository`). The README documents it well. Cross-module calls go service-to-service or read another module's repository. **This layering is the main asset for the migration:** every query sits in a repository, so the tenant context can be added in one place.

## 4. Build, test, deploy, backups

- **CI** (GitHub Actions), on every PR:
  - backend: typecheck, lint, migrate, test (Postgres service container)
  - frontend: typecheck, lint, build
- **Images:** on merge to `main`, images are built for `ghcr.io/<repo>-{backend,frontend}` with the SHA and `latest` tags.
- **Deploy:** `deploy.sh [sha]` runs on the server. It refuses a dirty checkout, then `git reset --hard`, pulls the images CI built, runs `backup.sh pre-deploy`, then `compose up -d`, and waits for the "Listening" log line. An optional self-hosted runner can trigger it after approval. Rollback means deploying an older SHA.
- **Migrations:** run on container start (`npm run db:migrate && npm start`) with **the same DB user as the app**.
- **Backups:** `backup.sh` takes a `pg_dump` and a tarball of uploads into `backups/<label>/` on the same host, keeping the newest 30. Restore steps are in the header comments. Copying off the server is manual, and there is no evidence of a restore test.
- **Hosting:** a single server or NAS (the scripts mention NAS and Caddy setups). The provider and region are unknown. Certiva is a local development prototype for now, so hosting is deferred to the Deployment phase.

## 5. Database schema and mapping to the target

15 migrations (`0000`–`0014`). Several are hand-edited (enum swaps, data copy in `0012`). Every table has a `serial` primary key. **No table has a tenant column.**

| Current table | Purpose | Target mapping |
|---|---|---|
| `users` (`email` **globally unique**, `role` enum admin/hr/it, `active`, `totp_secret`, `totp_enabled`) | login accounts | `users` + `tenant_id`, unique `(tenant_id, email)`, `status`. Role moves to `roles` and `user_roles`. MFA fields are reworked |
| `employees` (name, free-text `department`, `employee_type` office_staff/worker, `work_pass_type` (SG enum), `nric_fin`, `fin_expiry`, work pass no./expiry, passport no./nationality/issue/expiry) | tracked people | `employees` + `tenant_id`. The NRIC/FIN, work pass and passport fields **stay as built-in employee fields** (decided). `employee_type` stays, with terminology labels. `department` is kept but unused, for a future update (decided) |
| `projects` (`code` **globally unique**, name, location, client, dates, status) | construction sites | `units`, labelled "Site" for the pilot (decided). Code, client, location, dates and status move into unit columns or a unit `details` JSON (decided in Phase 8) |
| `employee_projects` | employee ↔ site, many-to-many | `employee_units` |
| `equipment` (category enum: lifting/earthmoving/scaffolding…, identifier, project, inspection dates, file) | inspected machines | generalised (decided): `assets` with tenant-defined `asset_categories`. Inspections become `compliance_records` with `subject = asset` |
| `procurement_items` (trade enum architectural/structural/mechanical/electrical, qty, S$ unit price, PO, status) | purchase register | generalised (decided): an optional procurement module with tenant-defined `procurement_categories` and the currency from tenant settings; not part of the compliance model |
| `certifications` (name, issuing body, `validity_months`) | certification type catalogue, **shared by employee and company certs** | `compliance_types` (`validity_kind = fixed_period`). Split by usage into employee and company types |
| `employee_certifications` (employee, type, issue, expiry, `custom_validity_months`, `file_url`, stored `status`) | employee certs | `compliance_records` (`subject = employee`) plus `documents`. `review_state = not_required`: the pilot app has no approvals, so existing records need none |
| `company_certificates` (same shape, no employee) | company certs | `compliance_records` (`subject = company`) plus `documents` |
| `notification_log`, `company_notification_log`, `equipment_notification_log`, `work_pass_notification_log`, `passport_notification_log` | reminder dedupe (5 near-identical tables) | a single `notifications` table |
| `audit_log` (actor, action, entity, summary, IP) | audit | `audit_logs` + `tenant_id`, `actor_type`, `changes`, `request_id`. Append-only |
| — | | **missing:** `tenants`, `tenant_settings`, `platform_admins`, `roles`, `user_roles`, `units`, `compliance_requirements`, `approvals`, `sessions`, `auth_tokens`, `mfa_recovery_codes`, `starter_packs`, `support_sessions` |

Other schema facts:
- The `status` column on cert tables is refreshed daily by SQL `UPDATE` and **recomputed on every read anyway**. It is redundant; the target computes status and never stores it.
- Timestamps are `timestamp` without time zone.

## 6. Auth, sessions and roles (actual)

**Flow**
- `POST /api/auth/login` (admin, hr):
  - looks up the user by email globally ([user.repository.ts:52](../../dashboard-company/backend/src/modules/users/user.repository.ts#L52))
  - compares with bcrypt, using a dummy hash on a miss (good)
  - writes `last_login_at` and an audit event
  - sets the `token` cookie: a JWT `{id, email, role}`, HS256 with `JWT_SECRET`, 7 days, httpOnly, SameSite=Lax, Secure unless `COOKIE_SECURE=false`
- `POST /api/auth/it-login`, then `/it-login/verify` (it): password first, then a 5-minute `two_factor` JWT cookie, then TOTP. First use enrols through a QR code.
- `authenticate` ([auth.middleware.ts:24](../../dashboard-company/backend/src/middleware/auth.middleware.ts#L24)) reloads the user from the DB on every request. Deactivation and role changes therefore apply immediately (good). Password reset does **not** invalidate existing tokens, and logout only clears the cookie, so a copied token stays valid for up to 7 days.
- Rate limiting: nginx only, 10 per minute per IP, burst 5, on the login and verify endpoints. There is no per-account lockout.
- Provisioning: IT creates users **with a password it chooses** and can reset any password. No invites, no email reset flow. Minimum password length is 8.

**Roles**
| Current | Can do | Target mapping |
|---|---|---|
| `admin` | Main app: every department (HR, Administrative, Procurement), Overview, Calendar, Reminder log | **User** (decided). Administrative staff, e.g. procurement tracking. Joins the "Administrative" team for reminders |
| `hr` | Same as admin today. A "TEMPORARY combined staff view" gives HR every department ([departments.ts:6](../../dashboard-company/backend/src/lib/departments.ts#L6)) | **User** (decided). Joins the "HR" team for reminders |
| `it` | IT portal only: user accounts and audit log. Mandatory TOTP. Cannot use the main app | **Tenant admin** (decided). This gains data access (Tenant admin includes all User permissions) |
| — | | **Viewer**: no equivalent today |
| — | | **Service admin**: no equivalent. Today the platform owner works through CLI scripts (`create-it`, `reset-2fa`) |

Access control is a role→department map duplicated in the backend and the frontend, plus `requireRole` / `requireDepartment` on routes. There are no permission strings.

## 7. Gaps vs. target

Rating: **critical** = must be fixed before a second tenant shares the deployment. **Important** = needed before general sale. **Later** = can follow.

| # | Area | Current | Target | Rating |
|---|---|---|---|---|
| G1 | Tenancy | No `tenants` table, no `tenant_id`, no RLS. All queries are global | Shared tables, `tenant_id`, RLS, per-transaction context | critical |
| G2 | Tenant resolution | Single domain; Host is ignored | Subdomain → tenant, wildcard DNS and TLS | critical |
| G3 | DB roles | App and migrations use the same, owning DB user (would bypass RLS) | `certiva_owner` / `certiva_app` / `certiva_platform` | critical |
| G4 | Session tenant binding | JWT has no tenant; login looks users up globally | Session bound to tenant and checked against Host | critical |
| G5 | Background job | Cron scans **all** rows and emails **all** admin/HR users | Per-tenant scan and per-tenant recipients | critical |
| G6 | Uniqueness | `users.email` and `projects.code` globally unique | Unique per tenant | critical |
| G7 | Branding | Company name, logo, colours, font, login copy and email template are hardcoded (§9.3) | `tenant_settings.branding`, CSS variables, branded emails | critical (tenant #2 would see the pilot's brand) |
| G8 | Hard deletes | Deleting a cert type cascades to every record of it. Deleting an employee cascades to their certs and reminder logs. Users are hard-deleted | Soft delete only | important (critical for a compliance product: silent loss of evidence) |
| G9 | Password hashing | bcrypt 12 | Argon2id, rehash on login | important |
| G10 | Sessions | Stateless JWT, 7 days; no revocation on password reset or logout | `sessions` table; revocation triggers | important |
| G11 | Password reset / invites | Admin sets passwords; no email flows | Single-use expiring links; invite flow | important |
| G12 | Lockout | nginx per-IP limit only (per instance; won't hold behind a load balancer with replicas) | Per-account lockout in the app plus edge limits | important |
| G13 | MFA | IT only. No recovery codes. Codes can be replayed within the window. Key derived from `JWT_SECRET` | All roles per policy, recovery codes, replay protection, dedicated key | important |
| G14 | Roles / permissions | 3 fixed roles, department map duplicated in 2 files | Permission strings, roles tables, Viewer, platform admins | important |
| G15 | Service admin | None (CLI scripts) | `platform_admins`, `apps/admin`, tenant lifecycle | important |
| G16 | Compliance model | Hardcoded kinds: employee cert, company cert, equipment, work pass, passport. Validity is months only. No custom fields | Configurable `compliance_types` with fields and validity kinds | important |
| G17 | Renewal semantics | Employee certs: renewing = adding a new record, but the old record stays **expired** in Renewals and Overview and counts as non-compliant on Projects until someone deletes it | "Latest record decides status" | important |
| G18 | Requirements / missing | None. "Non-compliant" on projects is an approximation | `compliance_requirements`, missing detection, compliance % | important |
| G19 | Approvals | None | `approvals`, self-approval rule | important |
| G20 | Files | Local disk, flat folder, **employee names in filenames**, streamed by the API | S3 bucket in Singapore, tenant prefix, presigned URLs, content checks | important (blocks horizontal scaling) |
| G21 | Jobs | `node-cron` in the API process; would run once per replica | `apps/worker` with advisory locks | important |
| G22 | Monorepo | Two npm projects | pnpm + Turborepo, apps/*, packages/* | important |
| G23 | Audit | Most service writes are logged with a summary only (no before/after). Logout is not logged. The insert is outside the change's transaction and **failures are swallowed**. Rows are mutable by the app user. Only IT can read it | Every write and auth event, in-transaction, append-only, tenant admin UI | important |
| G24 | Reminder config | Tiers 30/14/7/0 and the "expiring soon" 30-day threshold are hardcoded. Recipients are fixed | Per-type `reminder_days`, tenant threshold and recipients | important |
| G25 | Terminology / feature toggles | HR / Administrative / Procurement sections hardcoded in routes and nav | `tenant_settings.terminology` and `features` | important |
| G26 | Hosting / backups | Single host; backups on the same host; no restore drill; region unknown | Singapore region, PITR, off-site backups, quarterly restore test | important |
| G27 | Secrets hygiene | `JWT_SECRET` only needs 1 character. The compose file falls back to DB password `dashboard` | ≥ 32-byte secrets enforced; no defaults in production | important |
| G28 | CSRF across subdomains | SameSite=Lax only (enough for one domain; not across sibling subdomains) | `Origin` check, `__Host-` cookie | important (becomes critical with subdomains) |
| G29 | Time zone | `daysUntil` does day math in UTC. Between 00:00 and 08:00 SGT "today" is yesterday, so status and day counts are off by one in the UI | Tenant time zone | later |
| G30 | FIN expiry | `fin_expiry` is captured but never reminded or shown in Renewals | Becomes a compliance type if kept | later |
| G31 | Upload validation | Size limit only (10 MB). Any extension accepted. No magic-byte check | Allowlist plus magic bytes | important |
| G32 | Node version | CI uses Node 20, images use Node 24 | One version | later |
| G33 | Fonts / CSP | Google Fonts loaded from a third party (CSP allows it) | Self-hosted fonts | later |
| G34 | Unit-scoped access, SSO, custom roles, dedicated DB | none | later phases by design | later |
| G35 | Reminder routing | All admin and HR users get every reminder | Per-team routing: HR gets employee items, Administrative gets company, asset and procurement items | important |

## 8. What to keep
- The layered modules and Zod-at-controller pattern. Errors as `{ error, details }`. The `AppError` hierarchy.
- The audit-on-every-service-write habit. It needs hardening, not a rewrite.
- Server-computed expiry, which never trusts the client. Reminders are sent first and only then marked sent, with catch-up for missed days, deduped by expiry date (so a renewal restarts reminders).
- The 46 API integration tests, which make a strong regression net for Phase 0 and Phase 1.
- The deploy and rollback discipline: CI-built images by SHA, a pre-deploy backup, refusal to deploy a dirty checkout.
- nginx security headers and CSP. Timing-safe login with a dummy hash. Same error message for an unknown email and a wrong password.
- Excel import that is all-or-nothing with row-numbered errors, and in-browser Excel reports.

## 9. Risks

### 9.1 Cross-tenant data leakage (if a second tenant were added today)
1. **Every repository query is unscoped.** Lists, counts, compliance summaries, reminder log and audit log would return all companies' data. Fix: RLS (G1, G3).
2. **Login is global by email.** A user from company A could sign in on company B's host, and the JWT has no tenant to check. Fix: G4.
3. **The reminder job** would email company A's employee names and expiries to company B's admins ([user.repository.ts:74](../../dashboard-company/backend/src/modules/users/user.repository.ts#L74), [server.ts:11](../../dashboard-company/backend/src/server.ts#L11)). Fix: G5.
4. **Global unique constraints** (`users.email`, `projects.code`) reveal other tenants' data through 409 responses. Fix: G6.
5. **Foreign keys bypass RLS.** Without composite `(tenant_id, id)` FKs, a crafted request could attach a record to another tenant's employee if a service check were missed. Fix: composite FKs (target §4.3).
6. **Flat upload folder** with guessable, name-based filenames. Today downloads go through a record lookup, so this is safe only once that lookup is tenant-scoped. Fix: G20.
7. **The app's DB user owns the tables**, so even with RLS policies it bypasses them unless the roles are split and `FORCE` is set. Fix: G3.
8. **Shared JWT secret plus SameSite across subdomains.** With wildcard subdomains, a cookie scoped too broadly, or CSRF from a sibling subdomain, crosses tenants. Fix: G28, host-only `__Host-` cookie.

### 9.2 Security issues (today, single tenant)
| Issue | Where | Severity |
|---|---|---|
| Tokens not revocable: logout and password reset leave a copied JWT valid up to 7 days (deactivation and role change do apply) | `lib/session.ts`, `auth.controller.ts` | important |
| TOTP key derived from `JWT_SECRET`, so one secret protects two things, and rotating it breaks MFA | [totp.ts:12](../../dashboard-company/backend/src/lib/totp.ts#L12) | important |
| TOTP codes can be replayed within ~90 s (documented in the code) | [totp.ts:36](../../dashboard-company/backend/src/lib/totp.ts#L36) | important |
| No MFA for admin/hr, who hold all personal data | auth module | important |
| No per-account lockout. The IP limit is in nginx only | [nginx.conf:12](../../dashboard-company/frontend/nginx.conf#L12) | important |
| IT chooses and knows users' passwords; minimum length 8 | `user.service.ts`, `user.schema.ts` | important |
| `JWT_SECRET` accepts any length. The compose file falls back to DB password `dashboard` | `config/env.ts`, `docker-compose.yml` | important |
| Audit write failures are swallowed and audit rows are mutable | [audit.service.ts:15](../../dashboard-company/backend/src/modules/audit/audit.service.ts#L15) | important |
| Cascading hard deletes destroy compliance evidence (deleting a cert type deletes all its records) | `db/schema/*` `onDelete: "cascade"` | important |
| NRIC/FIN stored in plaintext, shown unmasked, exported to Excel (PDPA: NRIC advisory guidelines) | `employees.nric_fin`, `EmployeesTable.tsx`, `EmployeeProfilePage.tsx` | important. Fixed in Phase 3: encrypted and masked (target §13.1) |
| Employee names in upload filenames (personal data in storage keys and backups) | [uploads.ts:34](../../dashboard-company/backend/src/lib/uploads.ts#L34) | later |
| Uploads accept any extension with no content check (mitigated: served as `application/octet-stream` unless PDF or image, with `nosniff`) | `lib/uploads.ts` | important |
| Backups on the same host as the data; restore never tested | `backup.sh` | important |
| Third-party email processor (Resend) receives employee names and expiry data; data location unconfirmed | `email.client.ts` | important. Resend confirmed for now; check where it processes data before deployment |

No secrets are committed. `.env` files exist only locally and are gitignored; history checked.

### 9.3 Hardcoded company- and industry-specific logic

**Company (OTCBC / Ong Teng Chong Building Contractor)**
- `frontend/index.html` (title, description), `frontend/public/ong-teng-logo.png`, `layouts/AppShell.tsx` (logo, alt text), `features/auth/LoginPage.tsx` (logo, marketing copy "OTCBC transforms the Ordinary…", IT portal copy)
- [email-template.ts:4](../../dashboard-company/backend/src/modules/notifications/email-template.ts#L4): company name, "OTCBC Tracking System", brand colours `#F57E2A` etc., Barlow font
- `lib/totp.ts` issuer "OTCBC Tracker". `.env.example` `SMTP_FROM` "Ong Teng Chong Building Contractor"
- `frontend/src/index.css`: `--primary` orange, Barlow font from Google Fonts
- Image names `ghcr.io/tacopola/dashboard-otcbc-*`, deploy paths, the README

**Industry: construction**
- Projects / sites, with code, client, location and "workers on site"
- Equipment categories `lifting, earthmoving, vehicle, scaffolding, power_tool` (enum); inspections
- Procurement trades `architectural, structural, mechanical, electrical` (enum)
- `employee_type`: `office_staff` | `worker`, which splits routes and pages ("Worker certificates", "Office staff work passes")
- Department sections HR / Administrative / Procurement in `routes.tsx`, `AppLayout.tsx`, `lib/departments.ts` (both sides) and `KIND_DEPARTMENT`
- Seed data "OSHA 30", "First Aid / CPR"

**Country: Singapore** (fine as a default for a Singapore-only product, but it should be data, not code)
- `work_pass_type` enum (`work_permit`, `s_pass`, `employment_pass`, `local`) and `WORK_PASS_LABELS`
- NRIC/FIN field and FIN expiry
- S$ / GST in procurement
- `Asia/Singapore` cron time zone

**Fixed business rules**
- Reminder tiers 30/14/7/expired ([notification.service.ts:19](../../dashboard-company/backend/src/modules/notifications/notification.service.ts#L19))
- 30-day expiring-soon threshold ([cert-expiry.ts:6](../../dashboard-company/backend/src/lib/cert-expiry.ts#L6))
- Reminders go to all admin and HR users
- Excel import matches employees by name

## 10. Summary of top findings
1. **No tenant boundary exists anywhere.** Every query, unique constraint, login lookup and the reminder job are global. The DB user owns the tables, so RLS needs a role split, not just policies.
2. **The architecture is ready for the change.** The strict repository layer, the 46 integration tests and CI-built, SHA-tagged images make a mechanical, testable Phase 1 realistic.
3. **Branding and industry are hardwired.** OTCBC's name, logo, colours and copy, plus construction concepts (sites, equipment, procurement trades, worker/office staff), shape the routes, enums and emails.
4. **The compliance model is fixed and renewals are fragile.** There are five hardcoded kinds, of which work pass and passport are columns on `employees`. Renewing an employee cert leaves an expired record counting against the person. Cascading hard deletes can wipe evidence.
5. **Auth is below the SaaS baseline:** non-revocable 7-day JWTs, admin-set passwords, no reset or invite flow, MFA only for IT (replayable, key derived from `JWT_SECRET`), no lockout, and file storage and cron that prevent horizontal scaling.

## 11. Decisions and open questions

### Decisions (2026-10-31, product owner)
| # | Topic | Decision |
|---|---|---|
| 1 | Frontend | Stay on React. `../dashboard-company-vue` is not used |
| 2 | Roles | `admin` (administrative staff, e.g. procurement) becomes **User**. `hr` becomes **User**. `it` becomes **Tenant admin**. HR and Administrative stay distinct only as **teams** for reminder routing |
| 3 | Pilot-only modules | Procurement, Projects/Sites and Equipment are **generalised**: units, assets, and a procurement module with tenant-defined categories |
| 4 | Units / department | Projects become units labelled "Site". The free-text `department` field is out of scope for now (future update) |
| 5 | NRIC/FIN, work pass, passport | Keep them as built-in employee fields. **NRIC/FIN is encrypted at the application level and masked** (target §13.1) |
| 6 | Deployment | **No deployment now.** Local development prototype only. Hosting, domain and moving the pilot's URL are deferred to the Deployment phase |
| 7 | Files / email | MinIO locally. **AWS S3 `ap-southeast-1` (Singapore)** in production, for guaranteed residency; R2 rejected. Resend for now |
| 8 | Reminder recipients | By team: employee-related expiries go to **HR**; company certificates, asset inspections, procurement and other administrative work go to **Administrative** |
| 9 | Data / downtime | Still in development. Use seed data. A one-hour window will be assumed when the pilot's data is moved later |
| 10 | Approvals | The pilot app has none. Existing records migrate as `not_required`. Approvals are a new feature, off by default per type |
| 11 | Viewer | Dashboards and aggregate reports only, **with** export |
| 12 | Retention | **90 days**: soft-deleted records can be restored for 90 days, then they are purged. A tenant deletion also has a 90-day grace period |
| 13 | Same email in several tenants | Allowed |
| 14 | Service admins | The owner plus up to about 3 people. IP allowlist later |
| 15 | Sessions | 12 hours idle and 7 days absolute. No stricter needs |

### Defaults I applied (correct me if wrong)
- **Seeding:** `certiva/` gets a copy of the files at `ad5a0a5` and a fresh `git init`. History stays in `../dashboard-company`.
- **`employee_type`** (office staff / worker) is kept, with labels from terminology.
- **Audit log retention** is **not** covered by the 90 days. It stays at 7 years (proposed), because audit logs are evidence for compliance. Say if you meant 90 days for audit logs too.
- **Procurement reminders** are new (the pilot app has none): 7 days before `required_by` and when overdue, sent to Administrative.

### Still open (not blocking Phases 0–1)
None. Whether Resend's data location is acceptable is checked in Phase D.
